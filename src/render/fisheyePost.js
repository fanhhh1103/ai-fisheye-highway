import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

/**
 * Zero-Smear True Convex Fisheye Barrel Distortion + Edge Chromatic Split + Anime Speed-Lines!
 * Mathematically normalized at the 16:9 corner (r2Max = aspect^2 + 1) so warped UVs NEVER exit [0, 1],
 * eliminating all edge-clamping streaks while bulging the center hero & curving highway edges!
 */
const FisheyeAnimeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uFisheye: { value: 0.14 },      // 0.0 (normal) -> 0.58 (dramatic convex fisheye dolly zoom)
    uChromatic: { value: 0.0018 },  // subtle edge RGB split on wide lens
    uSpeedLines: { value: 0.0 },    // 0.0 -> 1.0 anime radial speed lines during boost
    uTime: { value: 0.0 },
    uAspect: { value: 16 / 9 },
    uVignette: { value: 0.12 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uFisheye;
    uniform float uChromatic;
    uniform float uSpeedLines;
    uniform float uTime;
    uniform float uAspect;
    uniform float uVignette;
    varying vec2 vUv;

    float hash11(float p) {
      p = fract(p * 0.1031);
      p *= p + 33.33;
      p *= p + p;
      return fract(p);
    }

    // Strict corner-normalized convex barrel warp:
    // At center (r=0): magnified gently; at 16:9 corner (r2=r2Max): factor == 1.0 -> ZERO edge clamp smearing!
    vec2 barrelWarp(vec2 uv, float k) {
      vec2 p = uv * 2.0 - 1.0;
      vec2 pa = vec2(p.x * uAspect, p.y);
      float r2 = dot(pa, pa);
      float r2Max = uAspect * uAspect + 1.0;
      float strength = k * 0.24;
      float factor = (1.0 + strength * r2) / max(1.0 + strength * r2Max, 1.0);
      vec2 warped = p * factor;
      return warped * 0.5 + 0.5;
    }

    void main() {
      float k = clamp(uFisheye, 0.0, 0.72);
      vec2 baseUv = barrelWarp(vUv, k);

      vec2 centered = vUv * 2.0 - 1.0;
      float edgeDist = length(vec2(centered.x * 0.85, centered.y));
      float ca = uChromatic * (0.20 + k * 2.0) * smoothstep(0.32, 1.25, edgeDist);

      vec2 dir = edgeDist > 1e-4 ? (centered / edgeDist) : vec2(0.0);
      vec2 uvR = clamp(baseUv + dir * ca, vec2(0.001), vec2(0.999));
      vec2 uvG = clamp(baseUv, vec2(0.001), vec2(0.999));
      vec2 uvB = clamp(baseUv - dir * ca, vec2(0.001), vec2(0.999));

      vec3 col = vec3(
        texture2D(tDiffuse, uvR).r,
        texture2D(tDiffuse, uvG).g,
        texture2D(tDiffuse, uvB).b
      );
      col = max(col, vec3(0.0));

      // Crisp anime speed lines strictly around screen edges during boost / extreme fisheye
      if (uSpeedLines > 0.02) {
        float angle = atan(centered.y, centered.x * uAspect);
        float sector = floor((angle + 3.14159265) * 30.0);
        float rnd = hash11(sector + floor(uTime * 18.0) * 13.7);
        float streak = smoothstep(0.78, 0.96, rnd);
        float radialMask = smoothstep(0.68, 1.22, edgeDist);
        float lineAlpha = streak * radialMask * clamp(uSpeedLines, 0.0, 1.0) * 0.52;
        vec3 streakCol = mix(vec3(1.0, 0.98, 0.92), vec3(0.55, 0.95, 1.0), hash11(sector * 3.1));
        col = mix(col, streakCol, lineAlpha);
      }

      float vig = smoothstep(0.78, 1.50, edgeDist) * (uVignette + k * 0.14);
      col *= (1.0 - clamp(vig, 0.0, 0.28));

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export function createPostPipeline(renderer, scene, camera) {
  const width = window.innerWidth || 1280;
  const height = window.innerHeight || 720;
  const rt = new THREE.WebGLRenderTarget(width, height, {
    type: THREE.HalfFloatType,
    samples: 2,
  });

  const composer = new EffectComposer(renderer, rt);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  // Selective HDR bloom (> 1.06 threshold) so sunlit white clouds & comic signs stay razor-crisp!
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(width, height),
    0.34,
    0.38,
    1.06
  );
  composer.addPass(bloomPass);

  const fisheyePass = new ShaderPass(FisheyeAnimeShader);
  fisheyePass.uniforms.uAspect.value = width / Math.max(height, 1);
  composer.addPass(fisheyePass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  return {
    composer,
    renderPass,
    bloomPass,
    fisheyePass,
    setSize(w, h) {
      composer.setSize(w, h);
      bloomPass.resolution.set(w, h);
      fisheyePass.uniforms.uAspect.value = w / Math.max(h, 1);
    },
    setMood(mood) {
      bloomPass.strength = mood.key === 'storm' ? 0.58 : mood.key === 'dawn' ? 0.42 : 0.32;
      bloomPass.threshold = mood.key === 'storm' ? 0.94 : 1.06;
    },
    update({ fisheye, speedLines, elapsed, chromatic = 0.0018 }) {
      fisheyePass.uniforms.uFisheye.value = fisheye;
      fisheyePass.uniforms.uSpeedLines.value = speedLines;
      fisheyePass.uniforms.uTime.value = elapsed;
      fisheyePass.uniforms.uChromatic.value = chromatic;
    },
  };
}
