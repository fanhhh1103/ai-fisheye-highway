/**
 * B10 Racing Audio & Qwen3-TTS Comedy Voiceover Engine:
 * - Procedural high-energy Anime City-Pop / Synthwave driving beat (128 BPM)
 * - Velocity-modulated retro motorcycle engine hum
 * - Crisp arcade SFX: banana pickup chime, nitro whoosh, 403 dodge swoosh, drift screech
 * - Qwen3-TTS 8-line multi-character voiceover playback with automatic BGM sidechain ducking!
 */
export function createRacingAudio() {
  let ctx = null;
  let masterGain = null;
  let musicGain = null;
  let sfxGain = null;
  let voiceGain = null;
  let engineOsc = null;
  let engineGain = null;

  let muted = false;
  let voiceEnabled = true;
  let started = false;

  // Cached Qwen3-TTS AudioBuffers (loaded lazily from ./assets/audio/line_01.mp3 .. line_08.mp3)
  const voiceBuffers = new Map();
  let activeVoiceSource = null;
  let voiceDuckTarget = 1.0;

  let beatTimer = 0;
  let stepIdx = 0;
  const BPM = 128;
  const STEP_SEC = 60 / BPM / 4; // 16th-note pulse

  // Bright anime racing chord progression (Fmaj7 -> G6 -> Em7 -> Am7)
  const BASS_NOTES = [
    174.61, 174.61, 220.0, 174.61,
    196.0, 196.0, 246.94, 196.0,
    164.81, 164.81, 196.0, 164.81,
    220.0, 220.0, 261.63, 246.94,
  ];
  const LEAD_NOTES = [
    523.25, 0, 659.25, 783.99,
    587.33, 0, 783.99, 880.0,
    659.25, 0, 783.99, 987.77,
    880.0, 783.99, 659.25, 587.33,
  ];

  async function loadVoiceTracks() {
    if (!ctx) return;
    try {
      const resp = await fetch('./assets/audio/manifest.json');
      if (!resp.ok) return;
      const manifest = await resp.json();
      await Promise.all(
        (manifest.lines || []).map(async (item) => {
          try {
            const r = await fetch(`./assets/audio/${item.file}`);
            if (!r.ok) return;
            const buf = await r.arrayBuffer();
            const decoded = await ctx.decodeAudioData(buf);
            voiceBuffers.set(item.id, decoded);
          } catch (_) {
            // Silently ignore missing individual clips
          }
        })
      );
    } catch (_) {
      // Manifest optional before Colab TTS generation
    }
  }

  function ensureInit() {
    if (started && ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();

    masterGain = ctx.createGain();
    masterGain.gain.value = muted ? 0 : 0.72;
    masterGain.connect(ctx.destination);

    musicGain = ctx.createGain();
    musicGain.gain.value = 0.38;
    musicGain.connect(masterGain);

    sfxGain = ctx.createGain();
    sfxGain.gain.value = 0.55;
    sfxGain.connect(masterGain);

    voiceGain = ctx.createGain();
    voiceGain.gain.value = 1.0;
    voiceGain.connect(masterGain);

    // Subtle retro motorcycle engine purr
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 72;
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 260;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0.08;
    engineOsc.connect(engFilter);
    engFilter.connect(engineGain);
    engineGain.connect(musicGain);
    engineOsc.start();

    started = true;
    loadVoiceTracks();
  }

  function playNote(freq, dur, type, vol, target = musicGain) {
    if (!ctx || muted || !freq) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(vol, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(target);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function playKick() {
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(musicGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  function playBananaPickup() {
    if (!ctx || muted) return;
    playNote(880, 0.09, 'triangle', 0.28, sfxGain);
    setTimeout(() => playNote(1174.66, 0.14, 'triangle', 0.30, sfxGain), 60);
    setTimeout(() => playNote(1567.98, 0.20, 'sine', 0.25, sfxGain), 120);
  }

  function playNitroWhoosh() {
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.35);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(g);
    g.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.45);
  }

  function play403Warning() {
    if (!ctx || muted) return;
    playNote(520, 0.09, 'square', 0.14, sfxGain);
    setTimeout(() => playNote(390, 0.12, 'square', 0.14, sfxGain), 100);
  }

  function playVoiceLine(lineId) {
    if (!ctx || muted || !voiceEnabled) return false;
    const buf = voiceBuffers.get(lineId);
    if (!buf) return false;
    try {
      if (activeVoiceSource) {
        try { activeVoiceSource.stop(); } catch (_) {}
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = 1.12;
      src.connect(voiceGain);
      voiceDuckTarget = 0.26; // Sidechain duck BGM while AI girl talks!
      src.onended = () => {
        if (activeVoiceSource === src) {
          activeVoiceSource = null;
          voiceDuckTarget = 1.0;
        }
      };
      src.start();
      activeVoiceSource = src;
      return true;
    } catch (_) {
      return false;
    }
  }

  function stopVoice() {
    if (activeVoiceSource) {
      try { activeVoiceSource.stop(); } catch (_) {}
      activeVoiceSource = null;
    }
    voiceDuckTarget = 1.0;
  }

  return {
    ensureInit,
    playBananaPickup,
    playNitroWhoosh,
    play403Warning,
    playVoiceLine,
    stopVoice,
    getVoiceCount: () => voiceBuffers.size,
    setMuted(val) {
      muted = !!val;
      if (masterGain && ctx) {
        masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, ctx.currentTime, 0.04);
      }
    },
    isMuted: () => muted,
    setVoiceEnabled(val) {
      voiceEnabled = !!val;
      if (!voiceEnabled) stopVoice();
    },
    isVoiceEnabled: () => voiceEnabled,
    update(dt, speedRatio, boosting) {
      if (!started || !ctx || muted) return;

      // Smooth BGM sidechain ducking
      const targetMusic = 0.38 * voiceDuckTarget;
      musicGain.gain.setTargetAtTime(targetMusic, ctx.currentTime, 0.08);

      // Engine frequency scales with speed & boost
      if (engineOsc) {
        const targetHz = 66 + speedRatio * 56 + (boosting ? 38 : 0);
        engineOsc.frequency.setTargetAtTime(targetHz, ctx.currentTime, 0.06);
        engineGain.gain.setTargetAtTime(0.06 + speedRatio * 0.05, ctx.currentTime, 0.08);
      }

      // 128 BPM Bright Anime Racing Beat
      beatTimer += dt;
      while (beatTimer >= STEP_SEC) {
        beatTimer -= STEP_SEC;
        const idx16 = stepIdx % 16;
        if (idx16 % 4 === 0) playKick();
        if (idx16 % 2 === 0) {
          playNote(BASS_NOTES[Math.floor(stepIdx / 2) % BASS_NOTES.length], STEP_SEC * 1.6, 'sawtooth', 0.12);
        }
        const lead = LEAD_NOTES[idx16];
        if (lead && (stepIdx % 32 < 16 || boosting)) {
          playNote(lead, STEP_SEC * 1.8, 'triangle', boosting ? 0.11 : 0.075);
        }
        stepIdx++;
      }
    },
  };
}
