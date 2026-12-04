import * as THREE from 'three';
import { PALETTE } from '../constants.js';

let cachedGradientMap = null;
let cachedAsphaltTex = null;
let cachedCurbTex = null;

export function getToonGradientMap() {
  if (cachedGradientMap) return cachedGradientMap;
  const data = new Uint8Array([
    158, 158, 158, 255,
    228, 228, 228, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedGradientMap = tex;
  return tex;
}

/**
 * Cel-shaded Anime MeshToonMaterial with subtle Ben-Day halftone dots in shadow zones
 * and sunlit Fresnel rim light. Fully supports GPU Skinning and Cast/Receive Shadows!
 */
export function createToonMaterial(opts = {}) {
  const {
    color = 0xffffff,
    map = null,
    emissive = 0x000000,
    emissiveIntensity = 0,
    side = THREE.FrontSide,
    transparent = false,
    opacity = 1,
    halftone = true,
    rim = true,
    halftoneStrength = 0.20,
    rimStrength = 0.28,
    rimColor = 0xfff8e6,
    shadowTint = 0x6258c4,
  } = opts;

  const mat = new THREE.MeshToonMaterial({
    color,
    map,
    gradientMap: getToonGradientMap(),
    emissive,
    emissiveIntensity,
    side,
    transparent,
    opacity,
  });

  if (!halftone && !rim) return mat;

  const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  const uRimCol = new THREE.Color(rimColor);
  const uShadowTint = new THREE.Color(shadowTint);

  mat.customProgramCacheKey = () => `b10-cel-h${halftone ? 1 : 0}-r${rim ? 1 : 0}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uHalftoneStrength = { value: halftone ? halftoneStrength : 0.0 };
    shader.uniforms.uRimStrength = { value: rim ? rimStrength : 0.0 };
    shader.uniforms.uRimColor = { value: uRimCol };
    shader.uniforms.uHalftoneTint = { value: uShadowTint };
    shader.uniforms.uPixelRatio = { value: dpr };
    mat.userData.shaderUniforms = shader.uniforms;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
      uniform float uHalftoneStrength;
      uniform float uRimStrength;
      uniform vec3 uRimColor;
      uniform vec3 uHalftoneTint;
      uniform float uPixelRatio;`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;',
      `vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
      {
        float maxAlb = max(max(diffuseColor.r, diffuseColor.g), max(diffuseColor.b, 0.05));
        float directPeak = max(reflectedLight.directDiffuse.r, max(reflectedLight.directDiffuse.g, reflectedLight.directDiffuse.b));
        float directRatio = directPeak / maxAlb;

        if (uHalftoneStrength > 0.001) {
          float shadowMask = 1.0 - smoothstep(0.24, 0.44, directRatio);
          if (shadowMask > 0.01) {
            float cellPx = 7.0 * max(uPixelRatio, 1.0);
            vec2 p = gl_FragCoord.xy / cellPx;
            vec2 rotP = vec2(p.x * 0.70710678 - p.y * 0.70710678, p.x * 0.70710678 + p.y * 0.70710678);
            vec2 cellUv = fract(rotP) - 0.5;
            float dist = length(cellUv);
            float radius = mix(0.14, 0.36, shadowMask) * smoothstep(0.0, 0.24, shadowMask);
            float dotMask = smoothstep(radius + 0.085, radius - 0.085, dist) * shadowMask;
            vec3 inkedShadow = outgoingLight * mix(vec3(0.58), uHalftoneTint * 0.78, 0.60);
            outgoingLight = mix(outgoingLight, inkedShadow, dotMask * clamp(uHalftoneStrength * 1.9, 0.0, 0.65));
          }
        }

        if (uRimStrength > 0.001) {
          float ndv = clamp(dot(geometryNormal, geometryViewDir), 0.0, 1.0);
          float fresnel = smoothstep(0.38, 0.88, 1.0 - ndv);
          float sunGate = smoothstep(0.14, 0.48, directRatio);
          vec3 rimAdd = uRimColor * (fresnel * sunGate * uRimStrength);
          outgoingLight = min(outgoingLight + rimAdd, vec3(1.12));
        }
      }`
    );
  };

  return mat;
}

export function addInkOutline(mesh, thickness = 0.032, color = PALETTE.inkDark) {
  if (!mesh || !mesh.geometry) return null;
  const outline = new THREE.Mesh(
    mesh.geometry,
    new THREE.MeshBasicMaterial({ color, side: THREE.BackSide })
  );
  outline.scale.setScalar(1 + thickness);
  outline.userData.isOutline = true;
  mesh.add(outline);
  return outline;
}

/**
 * Unify static Tripo GLB (sidecar_moto.glb) into crisp cel-shading + BackSide ink contour!
 */
export function applyToonToStaticGLB(root, { outlineScale = 0.012, outlineColor = 0x1a1530 } = {}) {
  const meshes = [];
  root.traverse((obj) => {
    if (obj.isMesh && !obj.userData.isOutline) meshes.push(obj);
  });

  for (const m of meshes) {
    const src = m.material;
    const map = src?.map || null;
    if (map) {
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
    }

    const celMat = createToonMaterial({
      color: map ? 0xffffff : (src?.color || 0xffffff),
      map,
      halftone: true,
      halftoneStrength: 0.16,
      rim: true,
      rimStrength: 0.34,
      rimColor: 0xfff8ff,
      shadowTint: 0x6f5ec8,
    });
    m.material = celMat;
    m.castShadow = true;
    m.receiveShadow = true;

    const outlineMat = new THREE.ShaderMaterial({
      uniforms: {
        uThickness: { value: outlineScale },
        uColor: { value: new THREE.Color(outlineColor) },
      },
      vertexShader: /* glsl */ `
        uniform float uThickness;
        void main() {
          vec3 n = length(normal) > 1e-4 ? normalize(normal) : vec3(0.0, 1.0, 0.0);
          vec3 pos = position + n * uThickness;
          vec4 clip = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
          clip.z += 0.0012 * clip.w;
          gl_Position = clip;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        void main() {
          gl_FragColor = vec4(uColor, 1.0);
        }
      `,
      side: THREE.BackSide,
    });
    const outlineMesh = new THREE.Mesh(m.geometry, outlineMat);
    outlineMesh.userData.isOutline = true;
    m.add(outlineMesh);
  }
}

/**
 * Apply luminous anime cel-shading to SkinnedMesh rigged AI girls while keeping
 * GPU skeleton weights 100% intact and keeping their faces bright & crisp!
 */
export function applyToonToSkinnedGLB(root, { emissiveBoost = 0.16 } = {}) {
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    const src = obj.material;
    const map = src?.map || null;
    if (map) {
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      map.generateMipmaps = false;
      map.minFilter = THREE.LinearFilter;
    }
    const celMat = createToonMaterial({
      color: 0xffffff,
      map,
      emissive: 0xffffff,
      emissiveIntensity: 0, // driven via map tint below
      halftone: false, // keep cute faces 100% spotless!
      rim: true,
      rimStrength: 0.32,
      rimColor: 0xfff8ff,
    });
    // Subtle self-illumination using the albedo map so faces never darken under backlight
    if (map) {
      celMat.emissiveMap = map;
      celMat.emissive = new THREE.Color(0xffffff);
      celMat.emissiveIntensity = emissiveBoost;
    }
    obj.material = celMat;
    obj.castShadow = true;
    obj.receiveShadow = false;
    obj.frustumCulled = false;
  });
}

// Style B Crisp Anime Highway Asphalt Texture (Double-cream center lines + lane dashes + rubber skid arcs)
export function getHighwayAsphaltTexture() {
  if (cachedAsphaltTex) return cachedAsphaltTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Warm violet-slate anime asphalt (never muddy pitch-black!)
  ctx.fillStyle = '#4e4a62';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle longitudinal wheel-wear tracks in all 3 lanes
  const wearCols = [90, 256, 422];
  for (const cx of wearCols) {
    const grad = ctx.createLinearGradient(cx - 46, 0, cx + 46, 0);
    grad.addColorStop(0, 'rgba(30,26,48,0)');
    grad.addColorStop(0.5, 'rgba(28,24,46,0.22)');
    grad.addColorStop(1, 'rgba(30,26,48,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - 46, 0, 92, 512);
  }

  // Fine stylized pavement aggregate grain
  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,250,240,0.06)' : 'rgba(22,18,38,0.10)';
    ctx.fillRect((i * 173) % 512, (i * 293) % 512, 2, 4);
  }

  // Outer crisp white edge lines
  ctx.fillStyle = '#fff9ec';
  ctx.fillRect(18, 0, 12, 512);
  ctx.fillRect(482, 0, 12, 512);

  // Crisp double-cream/gold center-left & center-right lane dividers (3 lanes!)
  ctx.fillStyle = '#fff3c4';
  for (let y = 16; y < 512; y += 96) {
    ctx.fillRect(170, y, 10, 54);
    ctx.fillRect(332, y, 10, 54);
  }

  // Subtle horizontal concrete bridge deck expansion seams
  ctx.strokeStyle = 'rgba(26, 21, 48, 0.30)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 2); ctx.lineTo(512, 2);
  ctx.moveTo(0, 256); ctx.lineTo(512, 256);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedAsphaltTex = tex;
  return tex;
}

// Style B Iconic Red-and-White Racing Curb / Guardrail Stripe Texture!
export function getRacingCurbTexture() {
  if (cachedCurbTex) return cachedCurbTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fffdf8';
  ctx.fillRect(0, 0, 256, 64);

  // Bold diagonal red-white anime racing stripes
  ctx.fillStyle = '#ff3b5c';
  for (let x = -64; x < 320; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 32, 0);
    ctx.lineTo(x + 14, 64);
    ctx.lineTo(x - 18, 64);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = '#1a1530';
  ctx.lineWidth = 5;
  ctx.strokeRect(0, 2, 256, 60);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedCurbTex = tex;
  return tex;
}

// Crisp Comic Highway Signboard Texture Generator (Zero blurry text!)
export function createComicSignTexture({
  title,
  subtitle = '',
  bg = '#fffdf7',
  border = '#1a1530',
  accent = '#ff3b5c',
  titleColor = '#1a1530',
  subColor = '#ffffff',
  width = 512,
  height = 256,
}) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');

  // Outer card with bold comic ink outline
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Top accent ribbon if subtitle exists
  if (subtitle) {
    ctx.fillStyle = accent;
    ctx.fillRect(10, height * 0.58, width - 20, height * 0.36);
    ctx.strokeStyle = border;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(10, height * 0.58);
    ctx.lineTo(width - 10, height * 0.58);
    ctx.stroke();
  }

  ctx.strokeStyle = border;
  ctx.lineWidth = 16;
  ctx.strokeRect(8, 8, width - 16, height - 16);

  // Main headline
  ctx.fillStyle = titleColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const titleSize = title.length > 10 ? 52 : title.length > 6 ? 66 : 86;
  ctx.font = `900 ${titleSize}px "PingFang SC", "Inter", sans-serif`;
  ctx.fillText(title, width / 2, subtitle ? height * 0.32 : height * 0.50, width - 52);

  if (subtitle) {
    ctx.fillStyle = subColor;
    const subSize = subtitle.length > 18 ? 30 : 38;
    ctx.font = `900 ${subSize}px "PingFang SC", "Inter", sans-serif`;
    ctx.fillText(subtitle, width / 2, height * 0.76, width - 48);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Floating Pop-Art Comic Callout Sprite ("+300 🍌", "403 DODGED!", "NITRO FISHEYE!")
export function createComicPopupTexture(text, bgColor = '#ffdf3b', textColor = '#1a1530') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 150;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 150);

  ctx.save();
  ctx.translate(256, 76);
  ctx.rotate(-0.04);

  ctx.fillStyle = '#1a1530';
  ctx.beginPath();
  ctx.roundRect(-216, -42, 438, 88, 24);
  ctx.fill();

  ctx.fillStyle = bgColor;
  ctx.strokeStyle = '#1a1530';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.roundRect(-224, -50, 438, 88, 24);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.font = '900 44px "PingFang SC", "Inter", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, -4, -4, 400);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
