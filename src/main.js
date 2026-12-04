import './style.css';
import * as THREE from 'three';
import {
  BASE_SPEED,
  BOOST_SPEED,
  CINEMA_DURATION,
  DIALOGUE_LINES,
  LANE_XS,
  MOODS,
  sampleHighway,
} from './constants.js';
import { createPostPipeline } from './render/fisheyePost.js';
import { createComicPopupTexture } from './render/toonMaterials.js';
import { createSkyAndClouds } from './world/skyClouds.js';
import { createHighwayTrack } from './world/highwayTrack.js';
import { createHeroVehicle } from './world/heroVehicle.js';
import { createFisheyeCameraRig } from './world/cameraRig.js';
import { createRacingAudio } from './audio/racingAudio.js';

const runtimeErrors = [];
window.addEventListener('error', (e) => runtimeErrors.push(e.message || String(e)));
window.addEventListener('unhandledrejection', (e) => runtimeErrors.push(String(e.reason)));

async function bootstrap() {
  const container = document.getElementById('canvas-root');

  // --- Renderer (preserveDrawingBuffer for crisp Dream Loop screenshots & video capture!) ---
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(MOODS[0].skyHorizon);
  scene.fog = new THREE.FogExp2(MOODS[0].fogColor, MOODS[0].fogDensity);

  const camera = new THREE.PerspectiveCamera(
    58,
    window.innerWidth / Math.max(window.innerHeight, 1),
    0.15,
    900
  );

  // --- Lighting Rig (Bright Style B Sunlit Anime Lighting!) ---
  const hemiLight = new THREE.HemisphereLight(MOODS[0].hemiSky, MOODS[0].hemiGround, MOODS[0].hemiIntensity);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(MOODS[0].sunColor, MOODS[0].sunIntensity);
  sunLight.position.set(42, 68, 34);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = 180;
  const sc = 36;
  sunLight.shadow.camera.left = -sc;
  sunLight.shadow.camera.right = sc;
  sunLight.shadow.camera.top = sc;
  sunLight.shadow.camera.bottom = -sc;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Soft pastel front-fill so Hakimi & Dafeiyu's faces stay vibrant from every orbit angle!
  const faceFillLight = new THREE.DirectionalLight(0xfff5ff, 0.72);
  faceFillLight.position.set(-28, 24, -40);
  scene.add(faceFillLight);

  // --- World Modules ---
  const post = createPostPipeline(renderer, scene, camera);
  const sky = createSkyAndClouds(scene);
  const track = createHighwayTrack(scene);
  const hero = await createHeroVehicle(scene);
  const camRig = createFisheyeCameraRig(camera, renderer.domElement);
  const audio = createRacingAudio();

  // --- Floating Comic Popup Sprites Pool (+300 🍌, 403 DODGED!, NITRO!) ---
  const popups = [];
  const popupTexCache = new Map();
  function spawnPopup(text, bgColor, worldPos) {
    const key = `${text}|${bgColor}`;
    if (!popupTexCache.has(key)) {
      popupTexCache.set(key, createComicPopupTexture(text, bgColor, '#1a1530'));
    }
    const spr = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: popupTexCache.get(key), transparent: true, depthTest: false })
    );
    spr.position.copy(worldPos).add(new THREE.Vector3(0, 2.35, 0));
    spr.scale.set(2.9, 0.85, 1);
    spr.renderOrder = 25;
    scene.add(spr);
    popups.push({ spr, age: 0, maxAge: 1.05 });
  }

  // --- Game & Cinema State ---
  const state = {
    started: false,
    cinemaMode: false,
    cinemaTime: 0,
    cinemaFinished: false,
    moodIdx: 0,
    graybox: false,
    hudHidden: false,
    riderS: 0,
    lanePos: 0,      // smooth lateral position in world units (-3.1 .. +3.1)
    targetLane: 0,   // -1, 0, +1
    steer: 0,
    speed: BASE_SPEED,
    boostTimer: 0,
    jumpY: 0,
    jumpVel: 0,
    bananas: 0,
    score: 0,
    maxSpeed: 168,
    maxFov: 58,
    elapsed: 0,
    activeLineId: null,
    spokenLines: new Set(),
    passedGates: new Set(),
    hitstopTimer: 0,
    fpsSamples: [],
  };

  // --- UI Elements ---
  const elSplash = document.getElementById('splash-overlay');
  const elActTag = document.getElementById('hud-act-tag');
  const elFov = document.getElementById('hud-fov');
  const elSpeed = document.getElementById('hud-speed');
  const elBananas = document.getElementById('hud-bananas');
  const elScore = document.getElementById('hud-score');
  const elGaugeFill = document.getElementById('gauge-fill');
  const elGaugeThumb = document.getElementById('gauge-thumb');
  const elSubBox = document.getElementById('subtitle-box');
  const elSubSpeaker = document.getElementById('sub-speaker');
  const elSubText = document.getElementById('sub-text');
  const elFinish = document.getElementById('finish-card');
  const btnCinema = document.getElementById('btn-cinema');
  const btnCam = document.getElementById('btn-cam');
  const btnMood = document.getElementById('btn-mood');
  const btnGray = document.getElementById('btn-gray');
  const btnVoice = document.getElementById('btn-voice');
  const btnMute = document.getElementById('btn-mute');
  const btnHide = document.getElementById('btn-hide');

  function applyMood(idx) {
    state.moodIdx = ((idx % MOODS.length) + MOODS.length) % MOODS.length;
    const m = MOODS[state.moodIdx];
    scene.background.setHex(m.skyHorizon);
    scene.fog.color.setHex(m.fogColor);
    scene.fog.density = m.fogDensity;
    hemiLight.color.setHex(m.hemiSky);
    hemiLight.groundColor.setHex(m.hemiGround);
    hemiLight.intensity = m.hemiIntensity;
    sunLight.color.setHex(m.sunColor);
    sunLight.intensity = m.sunIntensity;
    sky.setMood(m);
    track.setMood(m);
    post.setMood(m);
    btnMood.textContent = `${m.label} (1-3)`;
  }

  function showSubtitle(line) {
    if (!line) {
      elSubBox.classList.add('hidden');
      return;
    }
    elSubSpeaker.textContent = line.speakerLabel;
    elSubSpeaker.className = `sub-speaker ${line.speaker}`;
    elSubText.textContent = line.text;
    elSubBox.classList.remove('hidden');
    if (line.actTag) elActTag.textContent = line.actTag;
  }

  function startCinema() {
    audio.ensureInit();
    elSplash.classList.add('hidden');
    elFinish.classList.add('hidden');
    state.started = true;
    state.cinemaMode = true;
    state.cinemaTime = 0;
    state.cinemaFinished = false;
    state.riderS = 0;
    state.lanePos = 0;
    state.targetLane = 0;
    state.speed = BASE_SPEED;
    state.boostTimer = 0;
    state.jumpY = 0;
    state.jumpVel = 0;
    state.bananas = 0;
    state.score = 0;
    state.maxSpeed = 168;
    state.maxFov = 58;
    state.activeLineId = null;
    state.spokenLines.clear();
    state.passedGates.clear();
    track.resetPickups();
    camRig.reset();
    applyMood(0);
    btnCinema.classList.add('active');
    btnCinema.textContent = '■ 停止大片 (P)';
    const pt = sampleHighway(0);
    hero.resetTrails(pt.pos, pt.right);
  }

  function startFreePlay() {
    audio.ensureInit();
    elSplash.classList.add('hidden');
    elFinish.classList.add('hidden');
    state.started = true;
    state.cinemaMode = false;
    btnCinema.classList.remove('active');
    btnCinema.textContent = '▶ 导演大片 (P)';
    showSubtitle(null);
    elActTag.textContent = '自由飙车 · 滚轮拉鱼眼';
  }

  function toggleGraybox(force) {
    state.graybox = force != null ? !!force : !state.graybox;
    track.setGraybox(state.graybox);
    hero.setGraybox(state.graybox);
    btnGray.classList.toggle('active', state.graybox);
  }

  function toggleHud(force) {
    state.hudHidden = force != null ? !!force : !state.hudHidden;
    document.body.classList.toggle('hud-hidden', state.hudHidden);
    btnHide.classList.toggle('active', state.hudHidden);
  }

  function triggerBoost(duration = 1.9) {
    state.boostTimer = Math.max(state.boostTimer, duration);
    audio.playNitroWhoosh();
    camRig.addShake(0.26);
  }

  function triggerJump() {
    if (state.jumpY <= 0.05) {
      state.jumpVel = 12.2;
      camRig.addShake(0.16);
    }
  }

  // --- Wire UI & Keyboard ---
  document.getElementById('btn-start-cinema').addEventListener('click', startCinema);
  document.getElementById('btn-start-free').addEventListener('click', startFreePlay);
  document.getElementById('btn-replay-cinema').addEventListener('click', startCinema);
  document.getElementById('btn-continue-play').addEventListener('click', startFreePlay);

  btnCinema.addEventListener('click', () => (state.cinemaMode ? startFreePlay() : startCinema()));
  btnCam.addEventListener('click', () => {
    const p = camRig.cyclePreset();
    btnCam.textContent = `🎥 ${p.name} (C)`;
  });
  btnMood.addEventListener('click', () => applyMood(state.moodIdx + 1));
  document.getElementById('btn-boost').addEventListener('click', () => {
    audio.ensureInit();
    triggerBoost(2.0);
  });
  btnGray.addEventListener('click', () => toggleGraybox());
  btnVoice.addEventListener('click', () => {
    const next = !audio.isVoiceEnabled();
    audio.setVoiceEnabled(next);
    btnVoice.classList.toggle('active', next);
  });
  btnMute.addEventListener('click', () => {
    const next = !audio.isMuted();
    audio.setMuted(next);
    btnMute.textContent = next ? '🔇 静音中 (M)' : '🔊 音效 (M)';
    btnMute.classList.toggle('active', next);
  });
  btnHide.addEventListener('click', () => toggleHud());

  const keys = {};
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    keys[k] = true;
    if (k === 'a' || k === 'arrowleft') {
      if (state.cinemaMode) startFreePlay();
      state.targetLane = Math.max(-1, state.targetLane - 1);
    } else if (k === 'd' || k === 'arrowright') {
      if (state.cinemaMode) startFreePlay();
      state.targetLane = Math.min(1, state.targetLane + 1);
    } else if (k === 'shift') {
      audio.ensureInit();
      triggerBoost(1.8);
    } else if (k === ' ') {
      e.preventDefault();
      triggerJump();
    } else if (k === 'p') {
      state.cinemaMode ? startFreePlay() : startCinema();
    } else if (k === 'c') {
      const p = camRig.cyclePreset();
      btnCam.textContent = `🎥 ${p.name} (C)`;
    } else if (k === '1') {
      applyMood(0);
    } else if (k === '2') {
      applyMood(1);
    } else if (k === '3') {
      applyMood(2);
    } else if (k === 'b') {
      toggleGraybox();
    } else if (k === 'h') {
      toggleHud();
    } else if (k === 'v') {
      const next = !audio.isVoiceEnabled();
      audio.setVoiceEnabled(next);
      btnVoice.classList.toggle('active', next);
    } else if (k === 'm') {
      const next = !audio.isMuted();
      audio.setMuted(next);
      btnMute.textContent = next ? '🔇 静音中 (M)' : '🔊 音效 (M)';
    }
  });
  window.addEventListener('keyup', (e) => {
    keys[e.key.toLowerCase()] = false;
  });

  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = Math.max(window.innerHeight, 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    post.setSize(w, h);
  });

  // --- 35s Director Cinema Choreography (Smooth Curve -> Exact Landmark Timing!) ---
  function lerpKeyframes(t, kfs) {
    if (t <= kfs[0][0]) return kfs[0][1];
    for (let i = 0; i < kfs.length - 1; i++) {
      const [t0, v0] = kfs[i];
      const [t1, v1] = kfs[i + 1];
      if (t <= t1) {
        const u = (t - t0) / Math.max(t1 - t0, 1e-4);
        const s = u * u * (3 - 2 * u);
        return v0 + (v1 - v0) * s;
      }
    }
    return kfs[kfs.length - 1][1];
  }

  // Choreographed lane dodging synced to 40.56s master course!
  function getCinemaTargetLane(s) {
    if (s < 135) return 0;      // scoop first 2 bananas
    if (s < 260) return -1;     // scoop banana @149 + dodge 403 @235 (right lane)
    if (s < 370) return 1;      // dodge 1.7 slow lane @310 (left lane)
    if (s < 640) return -0.85;  // pass right by Daju + $200 Claude 403 Toll @560 (right) + scoop banana @620!
    if (s < 785) return 0.7;    // scoop banana @655 + dodge 403 @745 (left)
    if (s < 900) return -0.8;   // dodge 403 @845 (right)
    if (s < 1345) return -1;    // zoom right past Bailong 1.7 tok/s slow lane @1045/@1135 + scoop 3x NITRO BANANAS!
    if (s < 1495) return -0.35; // dodge right 403 @1405 + scoop banana @1465
    if (s < 1715) return 0.85;  // storm gate @1560 + dodge 403 @1675 (left)
    return 0;                   // hero center approach under 开源白嫖 Victory Banner @1880!
  }

  // Choreographed 40.56s Fisheye Dolly Zoom Camera Curve (Front Close-up -> Violent Fisheye Launch -> Daju 403 -> Bailong 1.7 -> 104° Nitro -> Storm Escape -> Front Hero Finale!)
  const CINEMA_FOV = [
    [0.0, 44], [2.0, 46], [4.2, 98], [7.8, 64],
    [11.8, 86], [16.5, 60], [20.5, 68], [24.6, 104],
    [28.5, 98], [31.5, 76], [34.8, 48], [37.8, 90], [40.56, 52],
  ];
  const CINEMA_YAW = [
    [0.0, -2.76], [2.4, -2.62], [4.6, -0.30], [10.0, -0.36],
    [14.2, 0.28], [19.0, -0.24], [24.2, -0.34], [28.6, 0.26],
    [33.2, -0.20], [35.6, -2.68], [40.56, -2.84],
  ];
  const CINEMA_PITCH = [
    [0.0, 0.23], [2.6, 0.23], [4.6, 0.25], [14.2, 0.22],
    [24.2, 0.22], [29.8, 0.24], [35.6, 0.23], [40.56, 0.24],
  ];
  const CINEMA_DIST = [
    [0.0, 3.65], [2.4, 3.70], [4.6, 5.15], [14.2, 4.95],
    [24.2, 5.10], [31.5, 5.10], [35.6, 3.85], [40.56, 3.70],
  ];

  // --- Main Simulation Step (Separated so deterministic video capture can also step cleanly!) ---
  const _lookAheadPt = new THREE.Vector3();

  function stepSimulation(dt) {
    // Micro hitstop freeze-frame juice (on dramatic 403 near-miss!)
    if (state.hitstopTimer > 0) {
      state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
      dt *= 0.18;
    }

    state.elapsed += dt;
    let cinemaOverride = null;
    let stormStrength = 0;
    let stormFlash = 0;

    if (state.cinemaMode) {
      state.cinemaTime += dt;
      const t = state.cinemaTime;

      // Keep exact distance pacing across 35s (~1,640m total!)
      const desiredTargetLane = getCinemaTargetLane(state.riderS);
      state.targetLane = desiredTargetLane;

      // Auto-trigger Nitro Boost on opening punch (t=2.8) and Act 3 triple-banana stretch (t=24.2)
      if (t > 2.6 && t < 4.6) state.boostTimer = Math.max(state.boostTimer, 0.25);
      if (t > 24.0 && t < 28.6) state.boostTimer = Math.max(state.boostTimer, 0.3);
      // Dramatic cloud leap at t=31.0 (bursting out of 土区风暴!)
      if (t > 30.8 && t < 31.1 && state.jumpY <= 0.05) triggerJump();

      // Brief dramatic storm cloud & crimson lightning pulse as we pass 土区资格已失效 (t=28.6..32.4)
      if (t > 28.6 && t < 32.4) {
        const u = 1.0 - Math.abs((t - 30.5) / 1.9);
        stormStrength = THREE.MathUtils.clamp(u * 1.15, 0, 1);
        stormFlash = Math.sin(t * 28) > 0.86 ? 0.9 : 0.0;
      }

      // Trigger synced Qwen3-TTS voice lines & subtitles!
      let activeLine = null;
      for (const ln of DIALOGUE_LINES) {
        if (t >= ln.start && t <= ln.end) {
          activeLine = ln;
          if (!state.spokenLines.has(ln.id)) {
            state.spokenLines.add(ln.id);
            audio.playVoiceLine(ln.id);
          }
          break;
        }
      }
      if (activeLine?.id !== state.activeLineId) {
        state.activeLineId = activeLine?.id || null;
        showSubtitle(activeLine);
      }

      cinemaOverride = {
        fov: lerpKeyframes(t, CINEMA_FOV),
        yaw: lerpKeyframes(t, CINEMA_YAW),
        pitch: lerpKeyframes(t, CINEMA_PITCH),
        baseDist: lerpKeyframes(t, CINEMA_DIST),
        lookAhead: t < 3.0 || t > 34.8 ? 0.0 : 1.75,
        targetY: 1.08,
      };

      if (t >= CINEMA_DURATION && !state.cinemaFinished) {
        state.cinemaFinished = true;
        document.getElementById('fin-speed').textContent = `${Math.round(state.maxSpeed)} KM/H`;
        document.getElementById('fin-fov').textContent = `${Math.round(state.maxFov)}°`;
        document.getElementById('fin-bananas').textContent = `${state.bananas} 🍌`;
        elFinish.classList.remove('hidden');
      }
    }

    // Update speed & boost decay
    state.boostTimer = Math.max(0, state.boostTimer - dt);
    const boosting = state.boostTimer > 0;
    const targetSpeed = state.started
      ? (boosting ? BOOST_SPEED : BASE_SPEED + (state.cinemaMode ? 4 : 0))
      : 22; // gentle scenic cruise behind splash screen!
    state.speed = THREE.MathUtils.lerp(state.speed, targetSpeed, Math.min(1, dt * 4.5));
    const speedRatio = (state.speed - 20) / (BOOST_SPEED - 20);

    // Advance forward along endless curved mountain skyway
    state.riderS += state.speed * dt;
    state.score += Math.round(state.speed * dt * (boosting ? 3.2 : 1.4));

    // Smooth lane carving & steering bank
    const desiredX = state.targetLane * 3.1;
    const prevLane = state.lanePos;
    state.lanePos = THREE.MathUtils.lerp(state.lanePos, desiredX, Math.min(1, dt * 6.8));
    const lateralVel = (state.lanePos - prevLane) / Math.max(dt, 1e-4);

    // Jump arc physics
    if (state.jumpY > 0 || state.jumpVel !== 0) {
      state.jumpY += state.jumpVel * dt;
      state.jumpVel -= 32 * dt;
      if (state.jumpY <= 0) {
        state.jumpY = 0;
        state.jumpVel = 0;
        camRig.addShake(0.18);
      }
    }

    // Place hero rig onto the curved highway frame
    const pt = sampleHighway(state.riderS);
    const riderWorldPos = pt.pos.clone().addScaledVector(pt.right, state.lanePos);
    hero.root.position.copy(riderWorldPos);
    _lookAheadPt.copy(riderWorldPos).addScaledVector(pt.forward, 12);
    hero.root.lookAt(_lookAheadPt);

    const combinedSteer = THREE.MathUtils.clamp(lateralVel * 0.085 + pt.curvature * 14.0, -1.2, 1.2);
    state.steer = THREE.MathUtils.lerp(state.steer, combinedSteer, Math.min(1, dt * 10));

    // Check pickups (Golden Nano Bananas) & near-miss 403 gates!
    let panicLevel = stormStrength * 0.8;
    for (const it of track.stageItems) {
      const ds = it.s - state.riderS;
      if (Math.abs(ds) > 4.5) continue;
      if (it.type === 'banana' && !it.collected) {
        const laneX = LANE_XS[it.lane + 1];
        if (Math.abs(state.lanePos - laneX) < 2.25) {
          it.collected = true;
          it.mesh.visible = false;
          state.bananas += 1;
          state.score += 300;
          triggerBoost(1.65);
          audio.playBananaPickup();
          hero.spawnBurstSparks(riderWorldPos, pt.forward, 16);
          spawnPopup('+300 🍌 NITRO!', '#ffdf3b', riderWorldPos);
        }
      } else if ((it.type === 'gate403' || it.type === 'slow17') && !state.passedGates.has(it.baseS) && ds < 0.8) {
        state.passedGates.add(it.baseS);
        const blockedX = LANE_XS[it.lane + 1];
        const clearance = Math.abs(state.lanePos - blockedX);
        if (clearance >= 1.8) {
          state.score += 500;
          state.hitstopTimer = 0.036; // crisp 36ms anime dodge hitstop!
          audio.play403Warning();
          hero.spawnBurstSparks(riderWorldPos, pt.forward, 12);
          spawnPopup(
            it.type === 'gate403' ? '403 DODGED! +500' : '甩开 1.7 tok/s!',
            it.type === 'gate403' ? '#ff5ca8' : '#38bdf8',
            riderWorldPos
          );
          panicLevel = 1.0;
        } else {
          camRig.addShake(0.45);
          audio.play403Warning();
          panicLevel = 1.0;
        }
      }
    }

    // Update Hero vehicle, rigged bones, speed ribbons & smoke
    const curLine = DIALOGUE_LINES.find((l) => l.id === state.activeLineId);
    hero.update(dt, state.elapsed, {
      steer: state.steer,
      speedRatio,
      boosting,
      jumpY: state.jumpY,
      hakimiTalking: curLine?.speaker === 'hakimi',
      dafeiyuTalking: curLine?.speaker === 'dafeiyu',
      panicLevel,
      forward: pt.forward,
      right: pt.right,
    });

    // Update Track, Cameos, Sky & Cloud Sea
    track.update(dt, state.elapsed, state.riderS);
    sky.setStormOverlay(stormStrength, stormFlash);
    sky.update(dt, state.elapsed, riderWorldPos, speedRatio);

    // Keep shadow frustum anchored on the motorcycle!
    sunLight.position.copy(riderWorldPos).add(new THREE.Vector3(38, 64, 28));
    sunLight.target.position.copy(riderWorldPos);
    sunLight.target.updateMatrixWorld();

    // Update Fisheye Dolly Zoom Camera & Post-Processing
    const boostRatio = THREE.MathUtils.clamp(state.boostTimer / 1.4, 0, 1);
    const camStats = camRig.update(dt, state.elapsed, {
      riderPos: riderWorldPos,
      forward: pt.forward,
      right: pt.right,
      up: pt.up,
      steer: state.steer,
      boostRatio,
      cinemaOverride,
    });

    post.update({
      fisheye: state.graybox ? 0.02 : camStats.fisheye,
      speedLines: state.graybox ? 0.0 : camStats.speedLines,
      elapsed: state.elapsed,
    });

    // Animate & retire floating comic popups
    for (let i = popups.length - 1; i >= 0; i--) {
      const p = popups[i];
      p.age += dt;
      p.spr.position.y += 2.6 * dt;
      p.spr.material.opacity = 1.0 - Math.pow(p.age / p.maxAge, 2);
      if (p.age >= p.maxAge) {
        scene.remove(p.spr);
        p.spr.material.dispose();
        popups.splice(i, 1);
      }
    }

    // Audio & Telemetry HUD
    audio.update(dt, speedRatio, boosting);
    const displayKmh = Math.round(state.speed * 4.0);
    if (displayKmh > state.maxSpeed) state.maxSpeed = displayKmh;
    if (camStats.fov > state.maxFov) state.maxFov = camStats.fov;

    elFov.textContent = `${Math.round(camStats.fov)}°`;
    elSpeed.innerHTML = `${displayKmh} <small>KM/H</small>`;
    elBananas.textContent = String(state.bananas);
    elScore.textContent = state.score.toLocaleString();
    const pct = Math.round(camStats.fovNorm * 100);
    elGaugeFill.style.height = `${pct}%`;
    elGaugeThumb.style.bottom = `${pct}%`;
  }

  // --- Animation Loop ---
  let lastTime = performance.now();
  let manualStepping = false;

  function renderFrame() {
    post.composer.render();
  }

  function loop(now) {
    requestAnimationFrame(loop);
    if (manualStepping) return;
    const rawDt = (now - lastTime) / 1000;
    lastTime = now;
    const dt = Math.min(rawDt, 0.05);
    if (rawDt > 0.001) {
      state.fpsSamples.push(1 / rawDt);
      if (state.fpsSamples.length > 60) state.fpsSamples.shift();
    }
    stepSimulation(dt);
    renderFrame();
  }

  // Initial warm render before splash dismissed
  stepSimulation(0.016);
  renderFrame();
  requestAnimationFrame(loop);

  // --- Diagnostic & Automated Capture Handle (for Dream Loop & Video Recorder) ---
  window.__B10 = {
    state,
    errors: runtimeErrors,
    startCinema,
    startFreePlay,
    applyMood,
    toggleGraybox,
    toggleHud,
    setPreset: (i) => camRig.setPreset(i),
    setFov: (f) => camRig.setUserFov(f),
    seekCinema(targetSec) {
      startCinema();
      elSplash.style.transition = 'none';
      elSplash.classList.add('hidden');
      elFinish.classList.add('hidden');
      const step = 1 / 30;
      const steps = Math.max(1, Math.round(targetSec / step));
      for (let i = 0; i < steps; i++) stepSimulation(step);
      renderFrame();
    },
    setManualStepping(enabled) {
      manualStepping = !!enabled;
    },
    syncDialogueCues(cues) {
      if (!cues) return;
      for (const ln of DIALOGUE_LINES) {
        if (cues[ln.id]) {
          ln.start = cues[ln.id].start;
          ln.end = cues[ln.id].end;
        }
      }
    },
    stepAndRender(dt) {
      stepSimulation(dt);
      renderFrame();
    },
    getMetrics() {
      const fps = state.fpsSamples.length
        ? Math.round(state.fpsSamples.reduce((a, b) => a + b, 0) / state.fpsSamples.length)
        : 60;
      return {
        fps,
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        fov: Math.round(camRig.getCurrentFov()),
        riderS: Math.round(state.riderS),
        cinemaTime: Number(state.cinemaTime.toFixed(2)),
        voicesLoaded: audio.getVoiceCount(),
        errors: runtimeErrors,
      };
    },
  };
}

bootstrap().catch((err) => {
  runtimeErrors.push(String(err));
  console.error('B10 bootstrap failed:', err);
});
