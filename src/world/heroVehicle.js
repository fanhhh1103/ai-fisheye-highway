import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { PALETTE } from '../constants.js';
import {
  addInkOutline,
  applyToonToSkinnedGLB,
  applyToonToStaticGLB,
  createToonMaterial,
} from '../render/toonMaterials.js';

/**
 * Star Hero Assembly:
 * - Tripo H3.5 purple-white sidecar motorcycle (sidecar_moto.glb, cel-shaded + ink outline)
 * - Reused B08 13-bone rigged Hakimi (hakimi_rigged.glb) dynamically posed gripping handlebars,
 *   leaning into turns, glancing back when speaking, hair & cat tail whipping at 200km/h!
 * - Reused B08 13-bone rigged Dafeiyu (dafeiyu_rigged.glb) seated inside the round sidecar
 *   hugging a steaming blue-and-white porcelain rice bowl!
 * - Dual cyan + hot-pink anime speed ribbons, chunky manga smoke puffs, and golden drift sparks!
 */
export async function createHeroVehicle(scene) {
  const root = new THREE.Group();
  root.name = 'HeroSidecarRig';
  scene.add(root);

  // Inner tilt/suspension rig so banking & bumps animate cleanly on top of highway orientation
  const chassis = new THREE.Group();
  chassis.name = 'MotoChassis';
  // Note: GLB faces +Z; highway travels along +forward. We rotate inner chassis 180 deg around Y
  // ONLY if needed — actually THREE.Object3D.lookAt(+forward) aligns +Z toward +forward!
  // Let's keep GLB +Z = Forward so root.lookAt(aheadPoint) points the headlight straight down the highway!
  root.add(chassis);

  // Crisp grounded cel contact shadow beneath the bike & sidecar
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(1.65, 24),
    new THREE.MeshBasicMaterial({
      color: 0x1a1530,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.set(0.05, 0.05, -0.05);
  shadowDisc.scale.set(1.15, 1.35, 1);
  root.add(shadowDisc);

  const loader = new GLTFLoader();
  const loadGLB = (url) =>
    new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));

  const [motoGltf, hakimiGltf, dafeiyuGltf] = await Promise.all([
    loadGLB('./assets/models/sidecar_moto.glb'),
    loadGLB('./assets/models/hakimi_rigged.glb'),
    loadGLB('./assets/models/dafeiyu_rigged.glb'),
  ]);

  // --- 1. Sidecar Motorcycle ---
  const motoMesh = motoGltf.scene;
  applyToonToStaticGLB(motoMesh, { outlineScale: 0.011, outlineColor: PALETTE.inkDark });
  chassis.add(motoMesh);

  // Ruby taillights on rear fenders (Tripo's native front headlights are already crisp & flush!)
  const tailGlowMat = new THREE.MeshBasicMaterial({ color: 0xff3b7f });
  const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.10, 0.06), tailGlowMat);
  tailL.position.set(-0.44, 0.72, -1.04);
  const tailR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.06), tailGlowMat);
  tailR.position.set(0.45, 0.58, -0.84);
  chassis.add(tailL, tailR);

  // --- 2. Hakimi (Driver on main saddle, lifted cleanly above handlebars so full face & heterochromia shine!) ---
  const hakimiRoot = hakimiGltf.scene;
  applyToonToSkinnedGLB(hakimiRoot, { emissiveBoost: 0.24 });
  hakimiRoot.position.set(-0.44, 0.94, -0.22);
  hakimiRoot.scale.setScalar(1.26);
  chassis.add(hakimiRoot);

  const hBones = {};
  hakimiRoot.traverse((o) => {
    if (o.isBone) hBones[o.name] = o;
  });
  const hRest = {};
  for (const [k, b] of Object.entries(hBones)) {
    hRest[k] = b.quaternion.clone();
  }

  // --- 3. Dafeiyu (Co-pilot tucked cleanly in the round sidecar with full face unobstructed above cute rice bowl!) ---
  const dafeiyuRoot = dafeiyuGltf.scene;
  applyToonToSkinnedGLB(dafeiyuRoot, { emissiveBoost: 0.24 });
  dafeiyuRoot.position.set(0.42, 0.58, -0.20);
  dafeiyuRoot.scale.setScalar(1.16);
  chassis.add(dafeiyuRoot);

  const dBones = {};
  dafeiyuRoot.traverse((o) => {
    if (o.isBone) dBones[o.name] = o;
  });
  const dRest = {};
  for (const [k, b] of Object.entries(dBones)) {
    dRest[k] = b.quaternion.clone();
  }

  // Cute compact porcelain steaming white rice bowl right below Dafeiyu's chin (0% eye/face occlusion!)
  const riceBowlGroup = new THREE.Group();
  riceBowlGroup.position.set(0.42, 0.62, 0.12);
  riceBowlGroup.scale.setScalar(0.62);
  const bowlOuter = new THREE.Mesh(
    new THREE.LatheGeometry([
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.11, 0.0),
      new THREE.Vector2(0.18, 0.07),
      new THREE.Vector2(0.22, 0.18),
      new THREE.Vector2(0.19, 0.18),
      new THREE.Vector2(0.14, 0.06),
      new THREE.Vector2(0.0, 0.05),
    ], 16),
    createToonMaterial({ color: 0xf0f8ff, halftone: false, rim: true })
  );
  addInkOutline(bowlOuter, 0.05);
  const blueStripe = new THREE.Mesh(
    new THREE.TorusGeometry(0.205, 0.018, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0x2563eb })
  );
  blueStripe.rotation.x = Math.PI / 2;
  blueStripe.position.y = 0.13;

  const riceMound = new THREE.Mesh(
    new THREE.SphereGeometry(0.195, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    createToonMaterial({ color: 0xfffef8, halftone: false, rim: true, rimStrength: 0.4 })
  );
  riceMound.position.y = 0.14;
  riceMound.scale.set(1.0, 0.85, 1.0);
  addInkOutline(riceMound, 0.045);

  // Pair of cute wooden chopsticks stuck slightly askew
  const chopMat = createToonMaterial({ color: 0xd99b52, halftone: false, rim: false });
  const ch1 = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.013, 0.34, 6), chopMat);
  ch1.position.set(0.06, 0.27, 0.02);
  ch1.rotation.set(0.18, 0, -0.35);
  const ch2 = ch1.clone();
  ch2.position.set(0.09, 0.26, -0.02);
  ch2.rotation.set(-0.1, 0, -0.45);

  riceBowlGroup.add(bowlOuter, blueStripe, riceMound, ch1, ch2);
  chassis.add(riceBowlGroup);

  // --- 4. Iconic Dual Cyan & Hot-Pink Anime Speed Ribbons (matching 03-风格B!) ---
  const TRAIL_LEN = 36;
  function createSpeedRibbon(colorHex, width) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(TRAIL_LEN * 2 * 3);
    const col = new Float32Array(TRAIL_LEN * 2 * 3);
    const idx = [];
    const baseC = new THREE.Color(colorHex);
    for (let i = 0; i < TRAIL_LEN; i++) {
      const fade = 1.0 - i / (TRAIL_LEN - 1);
      for (let side = 0; side < 2; side++) {
        const vi = (i * 2 + side) * 3;
        col[vi] = baseC.r * (0.4 + 0.6 * fade);
        col[vi + 1] = baseC.g * (0.4 + 0.6 * fade);
        col[vi + 2] = baseC.b * (0.4 + 0.6 * fade);
      }
      if (i < TRAIL_LEN - 1) {
        const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
        idx.push(a, b, c, b, d, c);
      }
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    scene.add(mesh);

    const history = Array.from({ length: TRAIL_LEN }, () => ({
      pos: new THREE.Vector3(),
      right: new THREE.Vector3(1, 0, 0),
    }));
    return { mesh, geo, history, width };
  }

  const cyanRibbon = createSpeedRibbon(0x10e8ff, 0.28);
  const pinkRibbon = createSpeedRibbon(0xff2fa8, 0.28);
  const goldRibbon = createSpeedRibbon(0xffd92e, 0.14);

  // --- 5. Chunky Cel-Shaded White Manga Exhaust Smoke Puffs + Golden Drift Sparks ---
  const SMOKE_COUNT = 34;
  const smokeGeo = new THREE.IcosahedronGeometry(0.55, 1);
  const smokeMat = createToonMaterial({
    color: 0xf4f0e8,
    halftone: false,
    rim: true,
    rimStrength: 0.18,
    shadowTint: 0x8a95c4,
  });
  const smokeInst = new THREE.InstancedMesh(smokeGeo, smokeMat, SMOKE_COUNT);
  smokeInst.frustumCulled = false;
  scene.add(smokeInst);
  const smokes = Array.from({ length: SMOKE_COUNT }, () => ({
    pos: new THREE.Vector3(0, -100, 0),
    vel: new THREE.Vector3(),
    age: 99,
    maxAge: 0.75,
    scale: 0.3,
  }));
  let smokeCursor = 0;
  let smokeTimer = 0;

  const SPARK_COUNT = 42;
  const sparkGeo = new THREE.BoxGeometry(0.09, 0.09, 0.55);
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffdf3b });
  const sparkInst = new THREE.InstancedMesh(sparkGeo, sparkMat, SPARK_COUNT);
  sparkInst.frustumCulled = false;
  scene.add(sparkInst);
  const sparks = Array.from({ length: SPARK_COUNT }, () => ({
    pos: new THREE.Vector3(0, -100, 0),
    vel: new THREE.Vector3(),
    age: 99,
    maxAge: 0.42,
  }));
  let sparkCursor = 0;

  // Graybox support (B key)
  const grayMat = new THREE.MeshStandardMaterial({ color: 0xc2c7d0, roughness: 0.85 });
  const savedMats = new Map();
  let isGraybox = false;

  function setGraybox(enabled) {
    if (enabled === isGraybox) return;
    isGraybox = enabled;
    root.traverse((obj) => {
      if (!obj.isMesh || obj.userData.isOutline) return;
      if (enabled) {
        if (!savedMats.has(obj)) savedMats.set(obj, obj.material);
        obj.material = grayMat;
      } else if (savedMats.has(obj)) {
        obj.material = savedMats.get(obj);
      }
    });
    cyanRibbon.mesh.visible = !enabled;
    pinkRibbon.mesh.visible = !enabled;
    goldRibbon.mesh.visible = !enabled;
  }

  // Reusable math temporaries
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _v1 = new THREE.Vector3();
  const _v2 = new THREE.Vector3();
  const _dummy = new THREE.Object3D();

  function applyBoneOffset(bones, rest, name, rx, ry, rz) {
    const b = bones[name];
    if (!b || !rest[name]) return;
    _e.set(rx, ry, rz, 'XYZ');
    _q.setFromEuler(_e);
    b.quaternion.copy(rest[name]).multiply(_q);
  }

  function pushRibbon(ribbon, worldPos, worldRight, widthScale = 1.0) {
    for (let i = TRAIL_LEN - 1; i > 0; i--) {
      ribbon.history[i].pos.copy(ribbon.history[i - 1].pos);
      ribbon.history[i].right.copy(ribbon.history[i - 1].right);
    }
    ribbon.history[0].pos.copy(worldPos);
    ribbon.history[0].right.copy(worldRight);

    const attr = ribbon.geo.attributes.position;
    for (let i = 0; i < TRAIL_LEN; i++) {
      const t = 1.0 - i / (TRAIL_LEN - 1);
      const hw = ribbon.width * widthScale * (0.2 + 0.8 * t);
      const h = ribbon.history[i];
      _v1.copy(h.pos).addScaledVector(h.right, -hw);
      _v2.copy(h.pos).addScaledVector(h.right, hw);
      attr.setXYZ(i * 2, _v1.x, _v1.y, _v1.z);
      attr.setXYZ(i * 2 + 1, _v2.x, _v2.y, _v2.z);
    }
    attr.needsUpdate = true;
  }

  let trailInitialized = false;

  return {
    root,
    chassis,
    hakimiRoot,
    dafeiyuRoot,
    setGraybox,
    resetTrails(worldPos, worldRight) {
      trailInitialized = false;
      for (const rb of [cyanRibbon, pinkRibbon, goldRibbon]) {
        for (const h of rb.history) {
          h.pos.copy(worldPos);
          h.right.copy(worldRight);
        }
      }
    },
    spawnBurstSparks(worldPos, forward, count = 14) {
      for (let i = 0; i < count; i++) {
        const sp = sparks[sparkCursor++ % SPARK_COUNT];
        sp.pos.copy(worldPos);
        sp.vel.set(
          (Math.random() - 0.5) * 9.0,
          2.5 + Math.random() * 5.0,
          (Math.random() - 0.5) * 6.0
        ).addScaledVector(forward, -12);
        sp.age = 0;
        sp.maxAge = 0.35 + Math.random() * 0.25;
      }
    },
    update(dt, elapsed, {
      steer = 0,          // -1 (left) .. +1 (right)
      speedRatio = 0.5,   // 0..1.5
      boosting = false,
      jumpY = 0,
      hakimiTalking = false,
      dafeiyuTalking = false,
      panicLevel = 0,
      forward,
      right,
    }) {
      // 1. Dynamic chassis banking, wheelie pitch during boost, and engine suspension bounce!
      const targetBank = -steer * 0.36;
      chassis.rotation.z = THREE.MathUtils.lerp(chassis.rotation.z, targetBank, Math.min(1, dt * 10));
      const targetPitch = boosting ? -0.11 : (jumpY > 0.1 ? -0.14 : 0.02);
      chassis.rotation.x = THREE.MathUtils.lerp(chassis.rotation.x, targetPitch, Math.min(1, dt * 8));
      chassis.position.y = jumpY + Math.sin(elapsed * 26.0) * 0.022 * (0.6 + speedRatio);

      // Keep shadow flat on highway
      shadowDisc.position.y = 0.05;
      const shScale = Math.max(0.55, 1.0 - jumpY * 0.12);
      shadowDisc.scale.set(1.15 * shScale, 1.35 * shScale, 1);

      // 2. Drive Hakimi's 13 bones dynamically (arms reaching forward to grips + wind-swept hair/tail!)
      const wind = 0.35 + speedRatio * 0.75 + (boosting ? 0.55 : 0);
      const flutter = Math.sin(elapsed * (16 + wind * 8)) * 0.14 * wind;
      const flutter2 = Math.cos(elapsed * (19 + wind * 7)) * 0.12 * wind;

      // Lean torso slightly forward over handlebars, bank head against turn, glance toward camera when speaking!
      applyBoneOffset(hBones, hRest, 'Spine', 0.16 + (boosting ? 0.14 : 0), steer * 0.12, -steer * 0.16);
      applyBoneOffset(hBones, hRest, 'Chest', 0.12, steer * 0.08, 0);
      const hHeadYaw = hakimiTalking ? Math.sin(elapsed * 5.2) * 0.24 - 0.18 : -steer * 0.22;
      const hHeadPitch = hakimiTalking ? -0.10 + Math.sin(elapsed * 11) * 0.06 : -0.12;
      applyBoneOffset(hBones, hRest, 'Head', hHeadPitch, hHeadYaw, steer * 0.14);

      // Reach both chibi arms forward (+X rot pitches forward in rig space) onto the handlebars!
      applyBoneOffset(hBones, hRest, 'LeftArm', -0.92, 0.22 - steer * 0.18, 0.28);
      applyBoneOffset(hBones, hRest, 'RightArm', -0.92, -0.22 - steer * 0.18, -0.28);
      // Legs slightly spread straddling the motorcycle frame
      applyBoneOffset(hBones, hRest, 'LeftLeg', -0.45, 0.0, -0.32);
      applyBoneOffset(hBones, hRest, 'RightLeg', -0.45, 0.0, 0.32);
      // Wild 200km/h wind-blown purple twin waves & fluffy cat tail!
      applyBoneOffset(hBones, hRest, 'Hair_L', 0.32 * wind + flutter, -0.25 * wind, -0.22 - flutter2);
      applyBoneOffset(hBones, hRest, 'Hair_R', 0.32 * wind + flutter2, 0.25 * wind, 0.22 + flutter);
      applyBoneOffset(hBones, hRest, 'Hair_Back', 0.42 * wind + flutter, 0, flutter2 * 0.6);
      applyBoneOffset(hBones, hRest, 'Tail', 0.28 * wind + flutter * 1.4, Math.sin(elapsed * 9) * 0.26, 0);

      // 3. Drive Dafeiyu's 13 bones in the sidecar (hugging rice bowl + panic shake on drifts!)
      const pShake = (panicLevel + (dafeiyuTalking ? 0.55 : 0) + Math.abs(steer) * 0.6);
      const bob = Math.sin(elapsed * 14) * 0.06 * (0.4 + pShake);
      applyBoneOffset(dBones, dRest, 'Spine', -0.05 + bob, 0, -steer * 0.24);
      applyBoneOffset(dBones, dRest, 'Head',
        -0.06 + (dafeiyuTalking ? Math.sin(elapsed * 13) * 0.09 : 0),
        Math.sin(elapsed * 4.5) * 0.18 + (dafeiyuTalking ? 0.18 : 0),
        Math.sin(elapsed * 16) * 0.08 * pShake
      );
      // Little arms curved forward embracing the porcelain rice bowl!
      applyBoneOffset(dBones, dRest, 'LeftArm', -0.78 + bob * 1.5, 0.38, 0.18);
      applyBoneOffset(dBones, dRest, 'RightArm', -0.78 + bob * 1.5, -0.38, -0.18);
      applyBoneOffset(dBones, dRest, 'Hair_L', 0.28 * wind + flutter2, -0.2 * wind, -0.18);
      applyBoneOffset(dBones, dRest, 'Hair_R', 0.28 * wind + flutter, 0.2 * wind, 0.18);
      applyBoneOffset(dBones, dRest, 'Hair_Back', 0.35 * wind + flutter, 0, 0);
      applyBoneOffset(dBones, dRest, 'Tail', 0.22 * wind + flutter, Math.sin(elapsed * 10) * 0.22, 0);

      // Bob rice bowl slightly with Dafeiyu's panic (keeps full face 100% clear!)
      riceBowlGroup.position.y = 0.62 + Math.abs(Math.sin(elapsed * 16)) * 0.032 * (0.3 + pShake);
      riceBowlGroup.rotation.z = Math.sin(elapsed * 14) * 0.08 * pShake;

      // 4. Update Speed Ribbons behind rear & sidecar wheels (crisp parallel cyan + hot-pink anime streams!)
      chassis.updateWorldMatrix(true, false);
      _v1.set(-0.56, 0.24, -1.06).applyMatrix4(chassis.matrixWorld);
      _v2.set(0.56, 0.24, -0.86).applyMatrix4(chassis.matrixWorld);
      if (!trailInitialized) {
        for (const h of cyanRibbon.history) { h.pos.copy(_v2); h.right.copy(right); }
        for (const h of pinkRibbon.history) { h.pos.copy(_v1); h.right.copy(right); }
        for (const h of goldRibbon.history) { h.pos.copy(_v1); h.right.copy(right); }
        trailInitialized = true;
      }
      const wScale = boosting ? 1.38 : 1.0;
      pushRibbon(cyanRibbon, _v2, right, wScale);
      pushRibbon(pinkRibbon, _v1, right, wScale);
      goldRibbon.mesh.visible = !isGraybox && boosting;
      if (goldRibbon.mesh.visible) {
        _v1.set(0.0, 0.34, -1.04).applyMatrix4(chassis.matrixWorld);
        pushRibbon(goldRibbon, _v1, right, 1.15);
      }

      // 5. Spawn & animate chunky manga exhaust smoke plume strictly BEHIND rear exhaust (never in front of sidecar!)
      smokeTimer += dt * (boosting ? 38 : 26);
      while (smokeTimer >= 1) {
        smokeTimer -= 1;
        const sm = smokes[smokeCursor++ % SMOKE_COUNT];
        sm.pos.set(-0.46 + (Math.random() - 0.5) * 0.24, 0.34, -1.32).applyMatrix4(chassis.matrixWorld);
        sm.vel.copy(forward).multiplyScalar(14.0 + Math.random() * 5.0);
        sm.vel.y += 1.4 + Math.random() * 1.1;
        sm.vel.addScaledVector(right, -0.4 + (Math.random() - 0.5) * 1.4);
        sm.age = 0;
        sm.maxAge = 0.45 + Math.random() * 0.20;
        sm.scale = 0.36 + Math.random() * 0.20;
      }

      for (let i = 0; i < SMOKE_COUNT; i++) {
        const sm = smokes[i];
        sm.age += dt;
        if (sm.age < sm.maxAge) {
          sm.pos.addScaledVector(sm.vel, dt);
          const p = sm.age / sm.maxAge;
          const sc = sm.scale * (0.5 + p * 2.0) * (1.0 - p * 0.85);
          _dummy.position.copy(sm.pos);
          _dummy.rotation.set(elapsed + i, elapsed * 0.7 + i, 0);
          _dummy.scale.setScalar(Math.max(0.001, sc));
        } else {
          _dummy.position.set(0, -100, 0);
          _dummy.scale.setScalar(0.001);
        }
        _dummy.updateMatrix();
        smokeInst.setMatrixAt(i, _dummy.matrix);
      }
      smokeInst.instanceMatrix.needsUpdate = true;

      // 6. Golden drift sparks spraying from wheels on tight curves or boost!
      if ((Math.abs(steer) > 0.32 || boosting) && Math.random() < 0.72) {
        _v1.set(steer > 0 ? -0.44 : 0.46, 0.14, -0.55).applyMatrix4(chassis.matrixWorld);
        const sp = sparks[sparkCursor++ % SPARK_COUNT];
        sp.pos.copy(_v1);
        sp.vel.copy(forward).multiplyScalar(-16).addScaledVector(right, (Math.random() - 0.5) * 8);
        sp.vel.y = 2.4 + Math.random() * 4.5;
        sp.age = 0;
        sp.maxAge = 0.28 + Math.random() * 0.22;
      }

      for (let i = 0; i < SPARK_COUNT; i++) {
        const sp = sparks[i];
        sp.age += dt;
        if (sp.age < sp.maxAge) {
          sp.vel.y -= 16 * dt;
          sp.pos.addScaledVector(sp.vel, dt);
          _dummy.position.copy(sp.pos);
          _dummy.lookAt(sp.pos.clone().add(sp.vel));
          const fade = 1.0 - sp.age / sp.maxAge;
          _dummy.scale.set(fade, fade, 0.7 + fade * 1.1);
        } else {
          _dummy.position.set(0, -100, 0);
          _dummy.scale.setScalar(0.001);
        }
        _dummy.updateMatrix();
        sparkInst.setMatrixAt(i, _dummy.matrix);
      }
      sparkInst.instanceMatrix.needsUpdate = true;
    },
  };
}
