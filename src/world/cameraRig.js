import * as THREE from 'three';

/**
 * @MengTo "Scroll Fisheye Dolly Zoom" Camera Controller (Zero-Lag Moving-Frame Lock!)
 * Smooths ONLY relative spherical angles & focal distance (never lags behind riderPos in world space),
 * so Hakimi & Dafeiyu stay 100% ROCK-SOLID locked in frame center at 300 KM/H across Front-3/4,
 * Rear-3/4 Fisheye Pursuit, 360° Orbit, and Finale Hero Close-ups!
 */
export function createFisheyeCameraRig(camera, domElement) {
  const MIN_FOV = 38;
  const MAX_FOV = 104;
  const BASE_FOV = 54;

  const PRESETS = [
    { name: '追尾鱼眼', yaw: -0.26, pitch: 0.25, baseDist: 5.1, lookAhead: 1.8, targetY: 1.08 },
    { name: '贴脸回眸', yaw: -2.74, pitch: 0.22, baseDist: 3.55, lookAhead: 0.0, targetY: 1.10 },
    { name: '贴地极广', yaw: -0.44, pitch: 0.14, baseDist: 4.4, lookAhead: 2.2, targetY: 0.94 },
    { name: '360° 环视', yaw: -2.55, pitch: 0.23, baseDist: 4.1, lookAhead: 0.0, targetY: 1.08 },
  ];

  let presetIdx = 0;
  let userFov = 58;
  let currentFov = 58;
  let smoothYaw = PRESETS[0].yaw;
  let smoothPitch = PRESETS[0].pitch;
  let smoothDist = PRESETS[0].baseDist;
  let smoothLookAhead = PRESETS[0].lookAhead;
  let smoothTargetY = PRESETS[0].targetY;

  let yawOffset = 0;
  let pitchOffset = 0;
  let shakeAmp = 0;
  let initialized = false;

  let isDragging = false;
  let lastX = 0;
  let lastY = 0;

  domElement.addEventListener('wheel', (e) => {
    e.preventDefault();
    userFov = THREE.MathUtils.clamp(userFov + e.deltaY * 0.055, MIN_FOV, MAX_FOV);
  }, { passive: false });

  domElement.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    isDragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
  });

  window.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    yawOffset -= dx * 0.0065;
    pitchOffset = THREE.MathUtils.clamp(pitchOffset + dy * 0.0045, -0.14, 0.55);
  });

  window.addEventListener('pointerup', () => {
    isDragging = false;
  });

  const _camPos = new THREE.Vector3();
  const _lookPos = new THREE.Vector3();

  return {
    PRESETS,
    getPresetIndex: () => presetIdx,
    getCurrentFov: () => currentFov,
    getUserFov: () => userFov,
    setUserFov(v) {
      userFov = THREE.MathUtils.clamp(v, MIN_FOV, MAX_FOV);
    },
    cyclePreset() {
      presetIdx = (presetIdx + 1) % PRESETS.length;
      yawOffset = 0;
      pitchOffset = 0;
      return PRESETS[presetIdx];
    },
    setPreset(idx) {
      presetIdx = ((idx % PRESETS.length) + PRESETS.length) % PRESETS.length;
      yawOffset = 0;
      pitchOffset = 0;
    },
    addShake(amount) {
      shakeAmp = Math.min(0.65, shakeAmp + amount);
    },
    reset() {
      initialized = false;
      yawOffset = 0;
      pitchOffset = 0;
      userFov = 58;
      currentFov = 58;
    },
    update(dt, elapsed, {
      riderPos,
      forward,
      right,
      up,
      steer = 0,
      boostRatio = 0,
      cinemaOverride = null,
    }) {
      const p = PRESETS[presetIdx];
      const targetFov = cinemaOverride?.fov != null
        ? cinemaOverride.fov
        : THREE.MathUtils.clamp(userFov + boostRatio * 20, MIN_FOV, MAX_FOV);

      const baseDist = cinemaOverride?.baseDist ?? p.baseDist;
      const targetYaw = (cinemaOverride?.yaw ?? (p.yaw + (presetIdx === 3 ? elapsed * 0.55 : 0))) + yawOffset;
      const targetPitch = THREE.MathUtils.clamp((cinemaOverride?.pitch ?? p.pitch) + pitchOffset, 0.06, 0.72);
      const targetLookAhead = cinemaOverride?.lookAhead ?? p.lookAhead;
      const targetY = cinemaOverride?.targetY ?? p.targetY;

      if (!initialized) {
        currentFov = targetFov;
        smoothYaw = targetYaw;
        smoothPitch = targetPitch;
        smoothDist = baseDist;
        smoothLookAhead = targetLookAhead;
        smoothTargetY = targetY;
        initialized = true;
      } else {
        const k = Math.min(1, dt * 8.5);
        currentFov = THREE.MathUtils.lerp(currentFov, targetFov, k);
        smoothYaw = THREE.MathUtils.lerp(smoothYaw, targetYaw, k);
        smoothPitch = THREE.MathUtils.lerp(smoothPitch, targetPitch, k);
        smoothDist = THREE.MathUtils.lerp(smoothDist, baseDist, k);
        smoothLookAhead = THREE.MathUtils.lerp(smoothLookAhead, targetLookAhead, k);
        smoothTargetY = THREE.MathUtils.lerp(smoothTargetY, targetY, k);
      }

      camera.fov = currentFov;
      camera.updateProjectionMatrix();

      // Exact subject-locked Dolly Zoom formula anchored directly in rider's moving frame (ZERO speed lag!)
      const tanBase = Math.tan(THREE.MathUtils.degToRad(BASE_FOV * 0.5));
      const tanCur = Math.tan(THREE.MathUtils.degToRad(currentFov * 0.5));
      const dist = THREE.MathUtils.clamp(smoothDist * (tanBase / Math.max(tanCur, 0.15)), 2.45, 8.6);

      const horizDist = dist * Math.cos(smoothPitch);
      const vertDist = dist * Math.sin(smoothPitch);
      const backWeight = Math.cos(smoothYaw);
      const sideWeight = Math.sin(smoothYaw);

      _camPos.copy(riderPos)
        .addScaledVector(forward, -backWeight * horizDist)
        .addScaledVector(right, sideWeight * horizDist)
        .addScaledVector(up, smoothTargetY + vertDist);

      _lookPos.copy(riderPos)
        .addScaledVector(forward, smoothLookAhead)
        .addScaledVector(up, smoothTargetY);

      shakeAmp = Math.max(0, shakeAmp - dt * 1.9);
      camera.position.copy(_camPos);
      if (shakeAmp > 0.002) {
        camera.position.x += (Math.random() - 0.5) * shakeAmp * 0.30;
        camera.position.y += (Math.random() - 0.5) * shakeAmp * 0.24;
      }

      camera.lookAt(_lookPos);
      camera.rotation.z += -steer * 0.06;

      const fovNorm = THREE.MathUtils.clamp((currentFov - MIN_FOV) / (MAX_FOV - MIN_FOV), 0, 1);
      const fisheye = 0.06 + Math.pow(fovNorm, 1.18) * 0.56;
      const speedLines = THREE.MathUtils.clamp(boostRatio * 0.85 + Math.max(0, fovNorm - 0.60) * 0.72, 0, 1);

      return { fov: currentFov, fovNorm, fisheye, speedLines };
    },
  };
}
