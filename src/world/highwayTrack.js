import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { LANE_XS, PALETTE, ROAD_WIDTH, sampleHighway } from '../constants.js';
import {
  addInkOutline,
  applyToonToSkinnedGLB,
  createComicSignTexture,
  createToonMaterial,
  getHighwayAsphaltTexture,
  getRacingCurbTexture,
} from '../render/toonMaterials.js';

/**
 * Endless Winding Style B Cel-Shaded Cloud Skyway:
 * - Dynamic curved elevated asphalt ribbon + cream viaduct deck + red/white racing curbs
 * - Sakura trees lining the cliffside bends (matching 03-风格B!)
 * - AI-circle comedy stages: 403 FORBIDDEN toll gates (with Daju cameo),
 *   1.7 tok/s slow lane + spinning Thinking rings (with Bailong cameo),
 *   floating golden Nano Banana boost pickups, Storm warning gate, & Open-Source finish banner!
 */
export function createHighwayTrack(scene) {
  const root = new THREE.Group();
  root.name = 'CloudSkyway';
  scene.add(root);

  // --- 1. Dynamic Curved Highway Ribbon (regenerated smoothly in stepped chunks around rider s) ---
  const SEGMENTS = 140;
  const STEP_S = 2.6; // ~364m total visible curved ribbon ahead & behind!
  const BACK_STEPS = 18;

  const asphaltTex = getHighwayAsphaltTexture();
  asphaltTex.repeat.set(1, 1);
  const roadMat = createToonMaterial({
    color: 0xffffff,
    map: asphaltTex,
    halftone: false,
    rim: false,
  });

  const curbTex = getRacingCurbTexture();
  curbTex.repeat.set(1, 1);
  const curbMat = createToonMaterial({
    color: 0xffffff,
    map: curbTex,
    halftone: false,
    rim: true,
    rimStrength: 0.16,
  });

  const deckMat = createToonMaterial({
    color: PALETTE.concreteCream,
    halftone: true,
    halftoneStrength: 0.18,
    rim: true,
    rimStrength: 0.15,
    shadowTint: 0x7678c4,
  });

  function makeRibbonGeo(segCount) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array((segCount + 1) * 2 * 3);
    const uv = new Float32Array((segCount + 1) * 2 * 2);
    const idx = [];
    for (let i = 0; i < segCount; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      idx.push(a, b, c, b, d, c);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    return geo;
  }

  const roadGeo = makeRibbonGeo(SEGMENTS);
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  roadMesh.frustumCulled = false;
  root.add(roadMesh);

  // Left & Right red-white raised racing curbs / guardrails (top + inner wall)
  const leftCurbGeo = makeRibbonGeo(SEGMENTS);
  const rightCurbGeo = makeRibbonGeo(SEGMENTS);
  const leftCurbMesh = new THREE.Mesh(leftCurbGeo, curbMat);
  const rightCurbMesh = new THREE.Mesh(rightCurbGeo, curbMat);
  leftCurbMesh.frustumCulled = false;
  rightCurbMesh.frustumCulled = false;
  root.add(leftCurbMesh, rightCurbMesh);

  // Left & Right cream outer concrete parapet skirts
  const leftWallGeo = makeRibbonGeo(SEGMENTS);
  const rightWallGeo = makeRibbonGeo(SEGMENTS);
  const leftWallMesh = new THREE.Mesh(leftWallGeo, deckMat);
  const rightWallMesh = new THREE.Mesh(rightWallGeo, deckMat);
  leftWallMesh.frustumCulled = false;
  rightWallMesh.frustumCulled = false;
  root.add(leftWallMesh, rightWallMesh);

  // --- 2. Roadside Sakura Trees & Bridge Piers (recycled pool along curve!) ---
  const propsGroup = new THREE.Group();
  root.add(propsGroup);

  const trunkMat = createToonMaterial({ color: 0x6b4752, halftone: false, rim: false });
  const sakuraMat1 = createToonMaterial({ color: PALETTE.sakuraPink, halftone: false, rim: true, rimStrength: 0.34, shadowTint: 0x9b66b8 });
  const sakuraMat2 = createToonMaterial({ color: PALETTE.sakuraLight, halftone: false, rim: true, rimStrength: 0.38, shadowTint: 0xa472c8 });
  const pierMat = createToonMaterial({ color: 0xe6dacb, halftone: true, halftoneStrength: 0.14, rim: false, shadowTint: 0x7b7cc4 });

  function createSakuraTree() {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 3.0, 7), trunkMat);
    trunk.position.y = 1.4;
    addInkOutline(trunk, 0.05);
    g.add(trunk);

    const puffs = [
      [0, 3.3, 0, 1.55, sakuraMat1],
      [-1.05, 2.85, 0.35, 1.15, sakuraMat2],
      [1.05, 2.95, -0.25, 1.2, sakuraMat1],
      [0.2, 3.9, 0.45, 1.05, sakuraMat2],
      [-0.45, 3.6, -0.65, 1.0, sakuraMat1],
    ];
    for (const [x, y, z, r, m] of puffs) {
      const sph = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), m);
      sph.position.set(x, y, z);
      sph.scale.set(1.1, 0.86, 1.05);
      addInkOutline(sph, 0.036);
      g.add(sph);
    }
    return g;
  }

  const TREE_POOL_SIZE = 26;
  const TREE_SPACING = 22;
  const sakuraPool = [];
  for (let i = 0; i < TREE_POOL_SIZE; i++) {
    const tree = createSakuraTree();
    const side = i % 2 === 0 ? -1 : 1;
    const sc = 0.85 + (i % 4) * 0.16;
    tree.scale.setScalar(sc);
    propsGroup.add(tree);
    sakuraPool.push({ mesh: tree, side, slotOffset: i });
  }

  const PIER_POOL_SIZE = 16;
  const PIER_SPACING = 28;
  const pierGeo = new THREE.BoxGeometry(2.2, 34, 2.2);
  const pierPool = [];
  for (let i = 0; i < PIER_POOL_SIZE; i++) {
    const p = new THREE.Mesh(pierGeo, pierMat);
    addInkOutline(p, 0.025);
    propsGroup.add(p);
    pierPool.push({ mesh: p, slotOffset: i });
  }

  // --- 3. Comedy Stage Encounters (Synchronized with 35s Cinema + Repeating Loop!) ---
  const encountersGroup = new THREE.Group();
  root.add(encountersGroup);

  const stageItems = []; // { type, s, lane, radius, mesh, collected, animUpdate }
  const poleMat = createToonMaterial({ color: 0xff8c2b, halftone: false, rim: true });
  const steelMat = createToonMaterial({ color: 0xd8dff2, halftone: false, rim: true });
  const redGlowMat = new THREE.MeshBasicMaterial({ color: 0xff2b55 });
  const goldBananaMat = createToonMaterial({
    color: 0xffe43b,
    emissive: 0xffb800,
    emissiveIntensity: 0.42,
    halftone: false,
    rim: true,
    rimStrength: 0.5,
  });

  function placeOnHighway(obj, s, laneOffset = 0, heightOffset = 0, faceCamera = true) {
    const pt = sampleHighway(s);
    obj.position.copy(pt.pos)
      .addScaledVector(pt.right, laneOffset)
      .addScaledVector(pt.up, heightOffset);
    // Align object +Z toward oncoming camera (-forward) or forward (+forward)
    const lookTarget = obj.position.clone().addScaledVector(pt.forward, faceCamera ? -10 : 10);
    obj.lookAt(lookTarget);
  }

  // (A) 403 FORBIDDEN Red-and-White Crossing Barrier Gate + Optional $200 Overhead Gantry!
  function create403Gate(s, blockedLane, withGantry = false) {
    const g = new THREE.Group();
    const gateSide = blockedLane >= 0 ? 1 : -1;

    // Orange toll housing box on curb
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.25, 1.15), poleMat);
    box.position.set(gateSide * (ROAD_WIDTH * 0.5 + 0.55), 1.12, 0);
    addInkOutline(box, 0.045);
    g.add(box);

    // Striped crossing arm strictly over ONLY the blocked lane (leaving adjacent 2 lanes 100% camera-clear!)
    const armTex = getRacingCurbTexture().clone();
    armTex.needsUpdate = true;
    armTex.repeat.set(2.5, 1);
    const armMat = createToonMaterial({ map: armTex, halftone: false, rim: true });
    const arm = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.36, 0.22), armMat);
    arm.position.set(gateSide * 3.7, 2.35, 0);
    arm.rotation.z = gateSide * 0.20;
    addInkOutline(arm, 0.04);
    g.add(arm);

    // Bold 403 FORBIDDEN comic signboard mounted cleanly on the arm (dimmed cream below bloom threshold!)
    const signTex = createComicSignTexture({
      title: '403',
      subtitle: 'FORBIDDEN',
      bg: '#ece7dc',
      accent: '#e62e50',
      titleColor: '#c91438',
      subColor: '#fff9f5',
    });
    const signFaceMat = new THREE.MeshBasicMaterial({ map: signTex, color: 0xeae5dc });
    const signMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.0, 1.65, 0.16),
      [steelMat, steelMat, steelMat, steelMat, signFaceMat, signFaceMat]
    );
    signMesh.position.set(gateSide * 3.65, 2.25, 0.18);
    signMesh.rotation.z = gateSide * 0.12;
    addInkOutline(signMesh, 0.032);
    g.add(signMesh);

    // Flashing red siren bulb on top of booth
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), redGlowMat.clone());
    bulb.position.set(gateSide * (ROAD_WIDTH * 0.5 + 0.55), 2.52, 0);
    g.add(bulb);

    // Optional full-span overhead gantry: "$200/mo 保护费 · Co-authored-by: Claude"
    if (withGantry) {
      const colL = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 6.4, 8), steelMat);
      colL.position.set(-(ROAD_WIDTH * 0.5 + 0.4), 3.2, 0);
      addInkOutline(colL, 0.04);
      const colR = colL.clone();
      colR.position.x = ROAD_WIDTH * 0.5 + 0.4;
      g.add(colL, colR);

      const bannerTex = createComicSignTexture({
        title: '$200/mo 保护费收费站',
        subtitle: 'Co-authored-by: Claude · 没署名一律 403',
        bg: '#fff4e0',
        accent: '#ff5a36',
        titleColor: '#1a1530',
        subColor: '#ffffff',
        width: 1024,
        height: 256,
      });
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(ROAD_WIDTH + 1.4, 2.45, 0.35),
        [
          steelMat, steelMat, steelMat, steelMat,
          new THREE.MeshBasicMaterial({ map: bannerTex }),
          new THREE.MeshBasicMaterial({ map: bannerTex }),
        ]
      );
      board.position.set(0, 6.1, 0);
      addInkOutline(board, 0.02);
      g.add(board);
    }

    placeOnHighway(g, s, 0, 0, true);
    encountersGroup.add(g);

    stageItems.push({
      type: 'gate403',
      s,
      lane: blockedLane,
      radius: 2.1,
      mesh: g,
      bulb,
      arm,
      gateSide,
      baseS: s,
    });
    return g;
  }

  // (B) 1.7 tok/s Slow Lane Sign + Giant Spinning Violet Thinking Ring!
  function createSlowLaneStage(s, blockedLane) {
    const g = new THREE.Group();

    // Left/Right roadside directional sign "1.7 tok/s" (just like 03-风格B!)
    const signSide = blockedLane >= 0 ? 1 : -1;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.0, 8), steelMat);
    pole.position.set(signSide * (ROAD_WIDTH * 0.5 + 0.7), 2.0, 0);
    addInkOutline(pole, 0.04);
    g.add(pole);

    const signTex = createComicSignTexture({
      title: '1.7 tok/s',
      subtitle: 'Thinking for 184s · 慢车道',
      bg: '#eef6ff',
      accent: '#5b5ce6',
      titleColor: '#1a1530',
      subColor: '#ffffff',
      width: 512,
      height: 256,
    });
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 1.85, 0.16),
      [
        steelMat, steelMat, steelMat, steelMat,
        new THREE.MeshBasicMaterial({ map: signTex }),
        new THREE.MeshBasicMaterial({ map: signTex }),
      ]
    );
    signBoard.position.set(signSide * (ROAD_WIDTH * 0.5 - 0.1), 4.1, 0);
    addInkOutline(signBoard, 0.03);
    g.add(signBoard);

    // Glowing spinning Thinking Ring hovering in the blocked lane!
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xa78bfa });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.16, 10, 28), ringMat);
    ring.position.set(LANE_XS[blockedLane + 1], 2.05, 0);
    addInkOutline(ring, 0.035);
    g.add(ring);

    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.02, 0.09, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    innerRing.position.copy(ring.position);
    g.add(innerRing);

    placeOnHighway(g, s, 0, 0, true);
    encountersGroup.add(g);

    stageItems.push({
      type: 'slow17',
      s,
      lane: blockedLane,
      radius: 1.9,
      mesh: g,
      ring,
      innerRing,
      baseS: s,
    });
    return g;
  }

  // (C) Storm Warning Overpass / Victory Open-Source Overpass Banner
  function createOverpassBanner(s, { title, subtitle, bg, accent, titleColor = '#1a1530' }) {
    const g = new THREE.Group();
    const colL = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 6.8, 8), steelMat);
    colL.position.set(-(ROAD_WIDTH * 0.5 + 0.45), 3.4, 0);
    addInkOutline(colL, 0.04);
    const colR = colL.clone();
    colR.position.x = ROAD_WIDTH * 0.5 + 0.45;
    g.add(colL, colR);

    const tex = createComicSignTexture({
      title,
      subtitle,
      bg,
      accent,
      titleColor,
      subColor: '#ffffff',
      width: 1024,
      height: 256,
    });
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(ROAD_WIDTH + 1.8, 2.55, 0.36),
      [
        steelMat, steelMat, steelMat, steelMat,
        new THREE.MeshBasicMaterial({ map: tex }),
        new THREE.MeshBasicMaterial({ map: tex }),
      ]
    );
    board.position.set(0, 6.3, 0);
    addInkOutline(board, 0.02);
    g.add(board);

    placeOnHighway(g, s, 0, 0, true);
    encountersGroup.add(g);
    stageItems.push({ type: 'banner', s, lane: 99, radius: 0, mesh: g, baseS: s });
    return g;
  }

  // (D) Stylized Glowing 3D Golden Nano Banana Pickup (curved crescent + glowing halo ring!)
  function createBananaPickup(s, lane) {
    const g = new THREE.Group();
    // Curved banana built from a tapered arc tube
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.32, -0.58, 0),
      new THREE.Vector3(0.24, -0.18, 0),
      new THREE.Vector3(0.28, 0.25, 0),
      new THREE.Vector3(-0.18, 0.62, 0),
    ]);
    const bananaGeo = new THREE.TubeGeometry(curve, 12, 0.21, 8, false);
    const banana = new THREE.Mesh(bananaGeo, goldBananaMat);
    addInkOutline(banana, 0.065);
    g.add(banana);

    // Bright yellow glow halo ring around the banana
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.92, 0.07, 8, 20),
      new THREE.MeshBasicMaterial({ color: 0xffef7a, transparent: true, opacity: 0.82 })
    );
    g.add(halo);

    placeOnHighway(g, s, LANE_XS[lane + 1], 1.55, true);
    encountersGroup.add(g);

    stageItems.push({
      type: 'banana',
      s,
      lane,
      radius: 2.0,
      mesh: g,
      halo,
      collected: false,
      baseS: s,
    });
    return g;
  }

  // --- Choreograph the entire 1,680m (35s+ cinema course!) seamlessly ---
  // Note: rider starts at s = 0, cruises ~46–62 u/s → 35s spans s = 0 .. ~1,680
  // Act 1 (0–7s, s: 0..320): Opening curve + first golden bananas + welcome sign
  createBananaPickup(95, 0);
  createBananaPickup(122, 0);
  createBananaPickup(149, -1);
  create403Gate(235, 1, false);
  createSlowLaneStage(310, -1);

  // Act 2 (8.4–18.2s, s: 440..940): $200 Claude 403 Toll Plaza + Daju Cameo right at s=560!
  create403Gate(560, 1, true);  // Iconic "$200/mo 保护费收费站" + Daju cameo!
  createBananaPickup(620, -1);
  createBananaPickup(655, 0);
  create403Gate(745, -1, false);
  create403Gate(845, 1, false);

  // Act 3 (18.6–29.1s, s: 940..1540): 1.7 tok/s Slow Lane + Bailong Cameo at s=1045 + 3x Banana Nitro Line!
  createSlowLaneStage(1045, 1);  // Iconic "1.7 tok/s · Thinking 184s" + Bailong cameo!
  createSlowLaneStage(1135, 1);
  createBananaPickup(1235, -1);
  createBananaPickup(1270, -1);
  createBananaPickup(1305, -1);
  create403Gate(1405, 1, false);
  createBananaPickup(1465, 0);

  // Act 4 (29.5–40.56s, s: 1540..2150): 土区清退 Storm Gate → Cloud Escape → 开源白嫖 Victory Banner!
  createOverpassBanner(1560, {
    title: '⚡ 土区资格已失效 ⚡',
    subtitle: '强雷暴清退区 · 全速冲出云层！',
    bg: '#2b133d',
    accent: '#ff2b55',
    titleColor: '#ffe066',
  });
  create403Gate(1675, -1, false);
  createBananaPickup(1735, 0);
  createBananaPickup(1770, 0);
  createOverpassBanner(1880, {
    title: '开源白嫖 · 永远不封号',
    subtitle: 'CLOUD PASS CLEAR · 滚轮拉鱼眼继续飙车',
    bg: '#fffdf7',
    accent: '#22c55e',
    titleColor: '#1a1530',
  });

  // Extra looping pickups beyond 2050m so free-play stays exciting forever!
  for (let s = 2060; s <= 3800; s += 165) {
    create403Gate(s, (Math.floor(s / 165) % 2 === 0) ? 1 : -1, s % 495 === 0);
    createBananaPickup(s + 55, 0);
    createBananaPickup(s + 82, 0);
    createSlowLaneStage(s + 120, (Math.floor(s / 165) % 2 === 0) ? -1 : 1);
  }

  // --- 4. Free 0-Credit Rigged Cameo Cast (Daju at 403 Toll & Bailong at 1.7 tok/s Slow Lane!) ---
  const cameoMixers = [];
  const cameos = [];
  const loader = new GLTFLoader();

  function loadCameo(url, s, laneOffset, heightOffset, scale, labelText, labelColor) {
    loader.load(url, (gltf) => {
      const m = gltf.scene;
      applyToonToSkinnedGLB(m, { emissiveBoost: 0.22 });
      m.scale.setScalar(scale);

      const wrapper = new THREE.Group();
      wrapper.add(m);

      // Cute floating pedestal & nameplate
      const ped = new THREE.Mesh(
        new THREE.CylinderGeometry(1.15, 1.35, 0.36, 16),
        createToonMaterial({ color: labelColor, halftone: false, rim: true })
      );
      ped.position.y = -0.18;
      addInkOutline(ped, 0.04);
      wrapper.add(ped);

      const badgeTex = createComicSignTexture({
        title: labelText,
        bg: '#fffdf7',
        border: '#1a1530',
        titleColor: '#1a1530',
        width: 512,
        height: 128,
      });
      const badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTex, transparent: true }));
      badge.scale.set(2.8, 0.72, 1);
      badge.position.set(0, 2.75, 0);
      wrapper.add(badge);

      placeOnHighway(wrapper, s, laneOffset, heightOffset, true);
      encountersGroup.add(wrapper);

      if (gltf.animations && gltf.animations.length > 0) {
        const mixer = new THREE.AnimationMixer(m);
        const clip = gltf.animations.find((a) => a.name === 'work' || a.name === 'wave') || gltf.animations[0];
        mixer.clipAction(clip).play();
        cameoMixers.push(mixer);
      }
      cameos.push(wrapper);
    });
  }

  // Daju (Claude) guarding the $200 403 Toll Station at s=557!
  loadCameo('./assets/models/daju_rigged.glb', 557, 4.15, 0.36, 2.35, '🍊 大橘：没署名一律 403!', 0xff944d);
  // Bailong (ChatGPT) stuck spinning in the 1.7 tok/s Slow Lane at s=1043!
  loadCameo('./assets/models/bailong_rigged.glb', 1043, 3.15, 0.36, 2.35, '🐉 白龙：Thinking 184s...', 0xc4b5fd);

  // --- Graybox Toggle Support (B key) ---
  const grayMat = new THREE.MeshStandardMaterial({ color: 0xbcc2cc, roughness: 0.85 });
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
  }

  // --- Ribbon Geometry Updater (Zero GC allocations!) ---
  let lastAnchorStep = -99999;
  const _pL = new THREE.Vector3();
  const _pR = new THREE.Vector3();

  function updateRoadMesh(riderS) {
    const anchorStep = Math.floor(riderS / STEP_S);
    if (anchorStep === lastAnchorStep) return;
    lastAnchorStep = anchorStep;

    const startS = (anchorStep - BACK_STEPS) * STEP_S;
    const roadPos = roadGeo.attributes.position;
    const roadUv = roadGeo.attributes.uv;
    const lCurbPos = leftCurbGeo.attributes.position;
    const lCurbUv = leftCurbGeo.attributes.uv;
    const rCurbPos = rightCurbGeo.attributes.position;
    const rCurbUv = rightCurbGeo.attributes.uv;
    const lWallPos = leftWallGeo.attributes.position;
    const rWallPos = rightWallGeo.attributes.position;

    const halfW = ROAD_WIDTH * 0.5;
    const curbW = 0.72;
    const curbH = 0.62;

    for (let i = 0; i <= SEGMENTS; i++) {
      const s = startS + i * STEP_S;
      const pt = sampleHighway(s);
      const vCoord = s * 0.11;

      // Asphalt surface (crisp highway lane dashes!)
      _pL.copy(pt.pos).addScaledVector(pt.right, -halfW);
      _pR.copy(pt.pos).addScaledVector(pt.right, halfW);
      roadPos.setXYZ(i * 2, _pL.x, _pL.y, _pL.z);
      roadPos.setXYZ(i * 2 + 1, _pR.x, _pR.y, _pR.z);
      roadUv.setXY(i * 2, 0, vCoord);
      roadUv.setXY(i * 2 + 1, 1, vCoord);

      // Left red-white curb rail (bold chunky racing stripes matching 03-风格B!)
      _pL.copy(pt.pos).addScaledVector(pt.right, -(halfW + curbW)).addScaledVector(pt.up, curbH);
      _pR.copy(pt.pos).addScaledVector(pt.right, -halfW).addScaledVector(pt.up, 0.04);
      lCurbPos.setXYZ(i * 2, _pL.x, _pL.y, _pL.z);
      lCurbPos.setXYZ(i * 2 + 1, _pR.x, _pR.y, _pR.z);
      lCurbUv.setXY(i * 2, s * 0.24, 0);
      lCurbUv.setXY(i * 2 + 1, s * 0.24, 1);

      // Right red-white curb rail
      _pL.copy(pt.pos).addScaledVector(pt.right, halfW).addScaledVector(pt.up, 0.04);
      _pR.copy(pt.pos).addScaledVector(pt.right, halfW + curbW).addScaledVector(pt.up, curbH);
      rCurbPos.setXYZ(i * 2, _pL.x, _pL.y, _pL.z);
      rCurbPos.setXYZ(i * 2 + 1, _pR.x, _pR.y, _pR.z);
      rCurbUv.setXY(i * 2, s * 0.24, 0);
      rCurbUv.setXY(i * 2 + 1, s * 0.24, 1);

      // Outer concrete viaduct deck skirts (give thick elevated highway bridge silhouette!)
      _pL.copy(pt.pos).addScaledVector(pt.right, -(halfW + curbW)).addScaledVector(pt.up, -1.65);
      _pR.copy(pt.pos).addScaledVector(pt.right, -(halfW + curbW)).addScaledVector(pt.up, curbH);
      lWallPos.setXYZ(i * 2, _pL.x, _pL.y, _pL.z);
      lWallPos.setXYZ(i * 2 + 1, _pR.x, _pR.y, _pR.z);

      _pL.copy(pt.pos).addScaledVector(pt.right, halfW + curbW).addScaledVector(pt.up, curbH);
      _pR.copy(pt.pos).addScaledVector(pt.right, halfW + curbW).addScaledVector(pt.up, -1.65);
      rWallPos.setXYZ(i * 2, _pL.x, _pL.y, _pL.z);
      rWallPos.setXYZ(i * 2 + 1, _pR.x, _pR.y, _pR.z);
    }

    for (const g of [roadGeo, leftCurbGeo, rightCurbGeo, leftWallGeo, rightWallGeo]) {
      g.attributes.position.needsUpdate = true;
      g.attributes.uv.needsUpdate = true;
      g.computeVertexNormals();
    }

    // Recycle Sakura Trees along the highway bends!
    const baseTreeIdx = Math.floor((riderS - 45) / TREE_SPACING);
    for (let i = 0; i < sakuraPool.length; i++) {
      const slot = baseTreeIdx + i;
      const s = slot * TREE_SPACING + 12;
      const item = sakuraPool[i];
      const pt = sampleHighway(s);
      const offset = item.side * (halfW + 2.4 + ((Math.abs(slot) * 3) % 3) * 0.55);
      item.mesh.position.copy(pt.pos)
        .addScaledVector(pt.right, offset)
        .addScaledVector(pt.up, -0.5);
      item.mesh.rotation.y = slot * 1.3;
    }

    // Recycle Viaduct Piers dropping into the clouds
    const basePierIdx = Math.floor((riderS - 50) / PIER_SPACING);
    for (let i = 0; i < pierPool.length; i++) {
      const slot = basePierIdx + i;
      const s = slot * PIER_SPACING;
      const pt = sampleHighway(s);
      pierPool[i].mesh.position.copy(pt.pos).addScaledVector(pt.up, -18.5);
    }
  }

  return {
    root,
    stageItems,
    setGraybox,
    setMood(mood) {
      roadMat.color.setHex(mood.roadTint);
    },
    resetPickups() {
      for (const it of stageItems) {
        if (it.type === 'banana') {
          it.collected = false;
          it.mesh.visible = true;
        }
      }
    },
    update(dt, elapsed, riderS) {
      updateRoadMesh(riderS);

      for (const mixer of cameoMixers) {
        mixer.update(dt);
      }

      // Animate bananas, 403 sirens, and spinning 1.7 tok/s thinking rings!
      for (const it of stageItems) {
        const dist = it.s - riderS;
        if (dist < -40 || dist > 260) continue;

        if (it.type === 'banana' && !it.collected) {
          it.mesh.rotation.y = elapsed * 2.8 + it.s * 0.1;
          it.halo.rotation.x = elapsed * 2.1;
          const pt = sampleHighway(it.s);
          it.mesh.position.copy(pt.pos)
            .addScaledVector(pt.right, LANE_XS[it.lane + 1])
            .addScaledVector(pt.up, 1.55 + Math.sin(elapsed * 4.2 + it.s) * 0.24);
        } else if (it.type === 'gate403' && it.bulb && !isGraybox) {
          const pulse = 0.5 + 0.5 * Math.sin(elapsed * 11.0);
          it.bulb.material.color.setRGB(1.0, 0.12 + pulse * 0.35, 0.22);
        } else if (it.type === 'slow17' && it.ring) {
          it.ring.rotation.z = elapsed * 2.2;
          it.innerRing.rotation.z = -elapsed * 3.4;
          it.innerRing.rotation.x = Math.sin(elapsed * 1.8) * 0.45;
        }
      }
    },
  };
}
