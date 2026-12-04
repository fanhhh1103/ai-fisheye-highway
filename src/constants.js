import * as THREE from 'three';

export const PALETTE = {
  inkDark: 0x1a1530,
  roadAsphalt: 0x4b475e,
  roadStripe: 0xfff8e6,
  curbRed: 0xff3b5c,
  curbWhite: 0xfffdf8,
  concreteCream: 0xf4e4c9,
  purpleMain: 0x9b5cff,
  pinkNeon: 0xff5ca8,
  cyanNeon: 0x22d3ee,
  goldBanana: 0xffdf3b,
  sakuraPink: 0xffa6d0,
  sakuraLight: 0xffd1e8,
  cloudWhite: 0xfffdf8,
  cloudShadow: 0x8ea9e6,
};

export const LANE_WIDTH = 3.1;
export const LANE_XS = [-LANE_WIDTH, 0, LANE_WIDTH];
export const ROAD_WIDTH = 11.4;
export const BASE_SPEED = 42; // world units/sec (~168 km/h visual)
export const BOOST_SPEED = 74; // world units/sec (~296 km/h visual)
export const CINEMA_DURATION = 40.56;

// 3 套丝滑天色时段（默认 1 晴空云海 · 风格 B 主调！）
export const MOODS = [
  {
    id: 0,
    key: 'sunny',
    label: '☀️ 晴空云海',
    skyTop: 0x1680eb,
    skyHorizon: 0x9ee7ff,
    fogColor: 0x9de4ff,
    fogDensity: 0.0022,
    sunColor: 0xfff6dc,
    sunIntensity: 2.35,
    hemiSky: 0xa8e8ff,
    hemiGround: 0x8678c4,
    hemiIntensity: 1.05,
    roadTint: 0xffffff,
    bloomStrength: 0.44,
    bloomThreshold: 0.92,
    cloudTint: 0xffffff,
  },
  {
    id: 1,
    key: 'dawn',
    label: '🌅 绯金破晓',
    skyTop: 0x4c2c7a,
    skyHorizon: 0xffb37a,
    fogColor: 0xffb88c,
    fogDensity: 0.0026,
    sunColor: 0xffc67c,
    sunIntensity: 2.65,
    hemiSky: 0xffd0a6,
    hemiGround: 0x5c3e82,
    hemiIntensity: 0.95,
    roadTint: 0xffe2cc,
    bloomStrength: 0.62,
    bloomThreshold: 0.85,
    cloudTint: 0xffe0c4,
  },
  {
    id: 2,
    key: 'storm',
    label: '⚡ 暴雨夜战',
    skyTop: 0x100c24,
    skyHorizon: 0x5c1848,
    fogColor: 0x261238,
    fogDensity: 0.0038,
    sunColor: 0x9cd8ff,
    sunIntensity: 1.45,
    hemiSky: 0x7a5cff,
    hemiGround: 0x28143e,
    hemiIntensity: 0.85,
    roadTint: 0x8ea0c8,
    bloomStrength: 0.86,
    bloomThreshold: 0.72,
    cloudTint: 0x62306a,
  },
];

// 无尽蜿蜒云端盘山高速数学曲线（平滑 S 弯 + 起伏坡度，全程可解析求切线与弯度）
export function sampleHighway(s) {
  const x =
    Math.sin(s * 0.0115) * 28.0 +
    Math.sin(s * 0.026 + 0.9) * 11.5;
  const y =
    Math.sin(s * 0.009) * 5.8 +
    Math.cos(s * 0.021 + 0.4) * 2.2;
  const z = -s;

  const dx =
    Math.cos(s * 0.0115) * (28.0 * 0.0115) +
    Math.cos(s * 0.026 + 0.9) * (11.5 * 0.026);
  const dy =
    Math.cos(s * 0.009) * (5.8 * 0.009) -
    Math.sin(s * 0.021 + 0.4) * (2.2 * 0.021);
  const dz = -1.0;

  // 二阶导数估算弯道曲率（供机车压弯与镜头侧倾）
  const ddx =
    -Math.sin(s * 0.0115) * (28.0 * 0.0115 * 0.0115) -
    Math.sin(s * 0.026 + 0.9) * (11.5 * 0.026 * 0.026);

  const forward = new THREE.Vector3(dx, dy, dz).normalize();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(forward, worldUp).normalize();
  const up = new THREE.Vector3().crossVectors(right, forward).normalize();

  return {
    pos: new THREE.Vector3(x, y, z),
    forward,
    right,
    up,
    curvature: ddx,
  };
}

// 8 句有声剧场台词表（与 Colab Qwen3-TTS 实测时长 + 1.16x 动感节奏毫秒对齐！）
export const DIALOGUE_LINES = [
  {
    id: 'line_01',
    start: 0.45,
    end: 4.89,
    speaker: 'hakimi',
    speakerLabel: '🐱 哈基米 · Gemini',
    text: '抓紧饭碗喵！再晚一秒土区号要清退，403 就要追上来了！',
    actTag: '第一幕 · 抢跑发车',
  },
  {
    id: 'line_02',
    start: 5.20,
    end: 8.03,
    speaker: 'dafeiyu',
    speakerLabel: '🐳 大肥鱼 · DeepSeek',
    text: '慢点开慢点开！我这碗白米饭都要飞出挎斗了！',
    actTag: '第一幕 · 抢跑发车',
  },
  {
    id: 'line_03',
    start: 8.40,
    end: 13.98,
    speaker: 'daju',
    speakerLabel: '🍊 大橘 · Claude',
    text: '前方两百美元收费站，没署名请出示额度，否则一律 403！',
    actTag: '第二幕 · 403 收费战',
  },
  {
    id: 'line_04',
    start: 14.30,
    end: 18.19,
    speaker: 'hakimi',
    speakerLabel: '🐱 哈基米 · Gemini',
    text: '区区保护费拦不住本喵！看我一个鱼眼压弯白嫖过去喵！',
    actTag: '第二幕 · 403 收费战',
  },
  {
    id: 'line_05',
    start: 18.60,
    end: 23.65,
    speaker: 'bailong',
    speakerLabel: '🐉 白龙 · ChatGPT',
    text: '别超车……我正在深度思考变道逻辑，当前时速一点七个字……',
    actTag: '第三幕 · 1.7 字慢车道',
  },
  {
    id: 'line_06',
    start: 24.00,
    end: 29.13,
    speaker: 'hakimi',
    speakerLabel: '🐱 哈基米 · Gemini',
    text: '白龙又把思考强度拉满了喵！连吃三根金香蕉，反重力全速超车！',
    actTag: '第三幕 · 1.7 字慢车道',
  },
  {
    id: 'line_07',
    start: 29.50,
    end: 34.79,
    speaker: 'dafeiyu',
    speakerLabel: '🐳 大肥鱼 · DeepSeek',
    text: '冲出雷暴云了！还是咱们开源白嫖加白米饭吃着最踏实！',
    actTag: '第四幕 · 冲破云海',
  },
  {
    id: 'line_08',
    start: 35.10,
    end: 38.76,
    speaker: 'hakimi',
    speakerLabel: '🐱 哈基米 · Gemini',
    text: '跑分第一，车速也第一！试试滚动滚轮拉拉鱼眼玩玩喵！',
    actTag: '第四幕 · 云端定格',
  },
];
