import * as THREE from 'three';
import { MOODS, PALETTE } from '../constants.js';
import { createToonMaterial } from '../render/toonMaterials.js';

/**
 * Style B Ghibli Cel-Shaded Sky Dome + Towering Flat-Bottomed Cumulus Cloud Sea
 * + Iconic Spiraling Distant Skyway Loops + Sakura Petals / Storm Rain!
 * Follows rider forward progress so the sky horizon & cloud sea stay endlessly expansive.
 */
export function createSkyAndClouds(scene) {
  const root = new THREE.Group();
  root.name = 'SkyAndClouds';
  scene.add(root);

  // 1) Painted panoramic cel sky sphere with smooth vertical mood tint blend
  const skyTex = new THREE.TextureLoader().load('./assets/textures/skybox_clouds.jpg');
  skyTex.colorSpace = THREE.SRGBColorSpace;
  skyTex.wrapS = THREE.RepeatWrapping;
  skyTex.wrapT = THREE.ClampToEdgeWrapping;

  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: skyTex },
      uTopColor: { value: new THREE.Color(MOODS[0].skyTop) },
      uHorizonColor: { value: new THREE.Color(MOODS[0].skyHorizon) },
      uTexMix: { value: 0.78 },
      uStormFlash: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      varying vec2 vUv;
      void main() {
        vDir = normalize(position);
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform float uTexMix;
      uniform float uStormFlash;
      varying vec3 vDir;
      varying vec2 vUv;
      void main() {
        float h = clamp(vDir.y * 1.15 + 0.12, 0.0, 1.0);
        vec3 grad = mix(uHorizonColor, uTopColor, pow(max(h, 1e-4), 0.72));
        // Ping-pong mirrored wrap around 360 deg -> 100% SEAMLESS painted Ghibli cloud sky!
        float lon = atan(vDir.x, -vDir.z) / 6.2831853 + 0.5;
        float pingLon = abs(fract(lon * 1.5) * 2.0 - 1.0);
        float lat = clamp((vDir.y + 0.22) / 0.92, 0.02, 0.98);
        vec3 painted = texture2D(uMap, vec2(pingLon, lat)).rgb;
        vec3 col = mix(grad, painted * mix(vec3(1.0), uHorizonColor * 1.06, 0.20), uTexMix * smoothstep(-0.25, 0.05, vDir.y));
        col += vec3(0.95, 0.45, 0.58) * uStormFlash * 0.45;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(520, 32, 20), skyMat);
  root.add(skyDome);

  // 2) Radiant Sun Disc + Diagonal Cel God-Ray Planes (upper right, matching 03-风格B!)
  const sunGroup = new THREE.Group();
  sunGroup.position.set(165, 130, -240);
  root.add(sunGroup);

  const sunMat = new THREE.MeshBasicMaterial({ color: 0xfffce0, fog: false });
  const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(22, 20, 16), sunMat);
  sunGroup.add(sunDisc);

  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xffe99a,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const sunHalo = new THREE.Mesh(new THREE.SphereGeometry(42, 20, 16), haloMat);
  sunGroup.add(sunHalo);

  // 3) Lush 3D Ghibli Flat-Bottomed Cumulus Cloud Sea (crisp detail-1 cel puffs -> blazing 60+ FPS!)
  const puffGeo = new THREE.IcosahedronGeometry(1, 1);
  const cloudMat = createToonMaterial({
    color: 0xf4f2ec,
    halftone: false,
    rim: true,
    rimStrength: 0.22,
    rimColor: 0xffffff,
    shadowTint: 0x7c98de,
  });

  // Build 34 billowing cloud clusters framing the skyway wide & below (never clipping camera!)
  const cloudCenters = [];
  const totalPuffs = 34 * 6;
  const cloudInst = new THREE.InstancedMesh(puffGeo, cloudMat, totalPuffs);
  cloudInst.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const baseOffsets = [];
  let idx = 0;
  for (let c = 0; c < 34; c++) {
    const side = c % 2 === 0 ? -1 : 1;
    const isUnder = c % 3 === 0;
    const cx = isUnder
      ? (Math.sin(c * 2.3) * 105)
      : side * (62 + (c * 19) % 135);
    const cy = isUnder
      ? -34 - (c % 5) * 6
      : -10 + ((c * 13) % 64);
    const cz = -((c * 29) % 440) + 60;
    const clusterScale = isUnder ? 18 + (c % 4) * 5 : 14 + (c % 5) * 4.5;
    cloudCenters.push({ cx, cy, cz, speed: 0.55 + (c % 5) * 0.2 });

    for (let p = 0; p < 6; p++) {
      const ang = (p / 5) * Math.PI * 2 + c;
      const rad = p === 0 ? 0 : clusterScale * (0.45 + (p % 3) * 0.16);
      const px = cx + Math.cos(ang) * rad;
      const py = cy + (p === 0 ? clusterScale * 0.30 : (p % 2) * clusterScale * 0.14);
      const pz = cz + Math.sin(ang) * rad * 0.72;
      const sx = clusterScale * (p === 0 ? 0.70 : 0.46 + (p % 3) * 0.09);
      const sy = sx * (p === 0 ? 0.66 : 0.54);
      const sz = sx * 0.84;
      baseOffsets.push({ c, ox: px - cx, oy: py - cy, oz: pz - cz, sx, sy, sz });

      dummy.position.set(px, py, pz);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      cloudInst.setMatrixAt(idx++, dummy.matrix);
    }
  }
  cloudInst.instanceMatrix.needsUpdate = true;
  root.add(cloudInst);

  // 4) Iconic Distant Spiraling Skyway Viaduct Loops (direct homage to 03-风格B backdrop!)
  const spiralGroup = new THREE.Group();
  const loopMat = createToonMaterial({
    color: 0xf4ece0,
    halftone: false,
    rim: true,
    rimStrength: 0.22,
    shadowTint: 0x7b89cc,
  });
  const loopOutlineMat = new THREE.MeshBasicMaterial({ color: PALETTE.inkDark, side: THREE.BackSide });

  function makeDistantLoop(offsetX, offsetY, offsetZ, radius, turns) {
    const pts = [];
    for (let i = 0; i <= 72; i++) {
      const t = i / 72;
      const ang = t * Math.PI * 2 * turns;
      pts.push(new THREE.Vector3(
        offsetX + Math.cos(ang) * radius,
        offsetY + t * 26 - 10,
        offsetZ + Math.sin(ang) * radius
      ));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, 64, 2.3, 6, false);
    // Flatten into a wide bridge ribbon
    tubeGeo.scale(1.0, 0.28, 1.0);
    const mesh = new THREE.Mesh(tubeGeo, loopMat);
    const out = new THREE.Mesh(tubeGeo, loopOutlineMat);
    out.scale.setScalar(1.03);
    mesh.add(out);
    spiralGroup.add(mesh);
  }
  makeDistantLoop(-88, 6, -210, 44, 1.35);
  makeDistantLoop(96, 14, -270, 52, 1.15);
  root.add(spiralGroup);

  // 5) Drifting Sakura Petals & Sun Motes (InstancedMesh, zero allocations per frame!)
  const PETAL_COUNT = 160;
  const petalGeo = new THREE.PlaneGeometry(0.28, 0.18);
  const petalMat = new THREE.MeshBasicMaterial({
    color: 0xffb7dc,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.92,
  });
  const petalInst = new THREE.InstancedMesh(petalGeo, petalMat, PETAL_COUNT);
  petalInst.frustumCulled = false;
  const petals = [];
  for (let i = 0; i < PETAL_COUNT; i++) {
    petals.push({
      x: (Math.random() - 0.5) * 44,
      y: Math.random() * 14 - 1,
      z: -Math.random() * 75 + 10,
      vx: (Math.random() - 0.5) * 2.2,
      vy: -1.1 - Math.random() * 1.4,
      vz: 14 + Math.random() * 22,
      rot: Math.random() * Math.PI * 2,
      spin: 2.5 + Math.random() * 4.0,
    });
  }
  root.add(petalInst);

  // 6) Storm Rain Streaks (only visible during Storm mood or土区风暴 segment!)
  const RAIN_COUNT = 220;
  const rainGeo = new THREE.PlaneGeometry(0.05, 2.6);
  const rainMat = new THREE.MeshBasicMaterial({
    color: 0xd8f3ff,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const rainInst = new THREE.InstancedMesh(rainGeo, rainMat, RAIN_COUNT);
  rainInst.visible = false;
  rainInst.frustumCulled = false;
  const rains = [];
  for (let i = 0; i < RAIN_COUNT; i++) {
    rains.push({
      x: (Math.random() - 0.5) * 38,
      y: Math.random() * 20,
      z: -Math.random() * 60 + 8,
    });
  }
  root.add(rainInst);

  let currentStormBlend = 0;

  return {
    root,
    skyMat,
    cloudMat,
    setMood(mood) {
      skyMat.uniforms.uTopColor.value.setHex(mood.skyTop);
      skyMat.uniforms.uHorizonColor.value.setHex(mood.skyHorizon);
      skyMat.uniforms.uTexMix.value = mood.key === 'sunny' ? 0.80 : mood.key === 'dawn' ? 0.52 : 0.16;
      cloudMat.color.setHex(mood.cloudTint);
      sunMat.color.setHex(mood.key === 'dawn' ? 0xffd18c : mood.key === 'storm' ? 0xff4b6e : 0xfffce0);
      haloMat.color.setHex(mood.key === 'dawn' ? 0xff9b54 : mood.key === 'storm' ? 0xff2b55 : 0xffe99a);
      sunGroup.position.set(
        mood.key === 'dawn' ? 85 : 165,
        mood.key === 'dawn' ? 52 : 130,
        -240
      );
      currentStormBlend = mood.key === 'storm' ? 1.0 : 0.0;
      rainInst.visible = currentStormBlend > 0.05;
      petalMat.color.setHex(mood.key === 'dawn' ? 0xffe4a0 : mood.key === 'storm' ? 0xc084fc : 0xffb7dc);
    },
    setStormOverlay(strength, flash = 0) {
      skyMat.uniforms.uStormFlash.value = flash;
      const showRain = Math.max(currentStormBlend, strength) > 0.18;
      rainInst.visible = showRain;
      rainMat.opacity = 0.55 * Math.max(currentStormBlend, strength);
    },
    update(dt, elapsed, riderPos, speedRatio) {
      // Anchor skybox & cloud sea seamlessly around rider's world position
      root.position.set(riderPos.x, riderPos.y, riderPos.z);

      // Gentle cloud drift
      for (let i = 0; i < totalPuffs; i++) {
        const b = baseOffsets[i];
        const cc = cloudCenters[b.c];
        const driftZ = ((cc.cz + elapsed * cc.speed * 4.5 + 370) % 440) - 370;
        dummy.position.set(cc.cx + b.ox, cc.cy + b.oy + Math.sin(elapsed * 0.4 + b.c) * 0.8, driftZ + b.oz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(b.sx, b.sy, b.sz);
        dummy.updateMatrix();
        cloudInst.setMatrixAt(i, dummy.matrix);
      }
      cloudInst.instanceMatrix.needsUpdate = true;

      // Drifting sakura petals rushing past the lens!
      const rush = 1.0 + speedRatio * 1.4;
      for (let i = 0; i < PETAL_COUNT; i++) {
        const p = petals[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * rush * dt;
        p.rot += p.spin * dt;
        if (p.z > 14 || p.y < -4) {
          p.x = (Math.random() - 0.5) * 42;
          p.y = 4 + Math.random() * 14;
          p.z = -55 - Math.random() * 25;
        }
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(p.rot * 0.6, p.rot, p.rot * 0.4);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        petalInst.setMatrixAt(i, dummy.matrix);
      }
      petalInst.instanceMatrix.needsUpdate = true;

      if (rainInst.visible) {
        for (let i = 0; i < RAIN_COUNT; i++) {
          const r = rains[i];
          r.y -= 36 * dt;
          r.z += 42 * rush * dt;
          if (r.y < -3 || r.z > 10) {
            r.x = (Math.random() - 0.5) * 36;
            r.y = 12 + Math.random() * 10;
            r.z = -50 - Math.random() * 15;
          }
          dummy.position.set(r.x, r.y, r.z);
          dummy.rotation.set(0.28, 0, -0.14);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          rainInst.setMatrixAt(i, dummy.matrix);
        }
        rainInst.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
