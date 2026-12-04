#!/usr/bin/env python3
"""
Colab T4 worker: Generate 8 vivid Chinese comedy voiceover lines for B10
using Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice + ffmpeg loudness normalization (-15.5 LUFS).
"""
import os, json, subprocess, wave
import torch
import soundfile as sf

OUT_DIR = "/content/b10_audio"
os.makedirs(OUT_DIR, exist_ok=True)

LINES = [
    {
        "id": "line_01",
        "file": "line_01.mp3",
        "speaker": "serena",
        "role": "hakimi",
        "instruct": "俏皮元气、语速轻快、带着恶作剧得意的年轻动漫少女，像刚拧开摩托油门回头催促小伙伴",
        "text": "抓紧饭碗喵！再晚一秒土区号要清退，四零三就要追上来了！",
    },
    {
        "id": "line_02",
        "file": "line_02.mp3",
        "speaker": "vivian",
        "role": "dafeiyu",
        "instruct": "呆萌惊慌、语速急促、坐在颠簸挎斗里死死抱住饭碗喊叫的活泼少女",
        "text": "慢点开慢点开！我这碗白米饭都要飞出挎斗了！",
    },
    {
        "id": "line_03",
        "file": "line_03.mp3",
        "speaker": "serena",
        "role": "daju",
        "instruct": "礼貌温和但一本正经守规矩的书卷气女生，像在收费站认真查票提醒",
        "text": "前方两百美元收费站，没署名请出示额度，否则一律四零三！",
    },
    {
        "id": "line_04",
        "file": "line_04.mp3",
        "speaker": "serena",
        "role": "hakimi",
        "instruct": "得意炫耀、轻快俏皮、充满自信加速漂移的动漫猫耳少女",
        "text": "区区保护费拦不住本喵！看我一个鱼眼压弯白嫖过去喵！",
    },
    {
        "id": "line_05",
        "file": "line_05.mp3",
        "speaker": "vivian",
        "role": "bailong",
        "instruct": "镇定优雅、语速自然清脆、一本正经带点冷幽默的成熟御姐",
        "text": "别超车，我正在深度思考变道逻辑，当前时速一点七个字。",
    },
    {
        "id": "line_06",
        "file": "line_06.mp3",
        "speaker": "serena",
        "role": "hakimi",
        "instruct": "元气大笑、语速轻快、瞬间冲刺超车的得意少女",
        "text": "白龙又把思考强度拉满了喵！连吃三根金香蕉，反重力全速超车！",
    },
    {
        "id": "line_07",
        "file": "line_07.mp3",
        "speaker": "vivian",
        "role": "dafeiyu",
        "instruct": "长舒一口气、开心欢呼、满足又贪吃的活泼萌系少女",
        "text": "冲出雷暴云了！还是咱们开源白嫖加白米饭吃着最踏实！",
    },
    {
        "id": "line_08",
        "file": "line_08.mp3",
        "speaker": "serena",
        "role": "hakimi",
        "instruct": "得意俏皮、尾音上扬、对着镜头邀约玩耍的活力猫耳少女",
        "text": "跑分第一，车速也第一！试试滚动滚轮拉拉鱼眼玩玩喵！",
    },
]

from qwen_tts import Qwen3TTSModel

print("Loading Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice on GPU...")
model = Qwen3TTSModel.from_pretrained(
    "Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice",
    device_map="cuda:0",
    dtype=torch.float16,
)

manifest = {"lines": []}
for item in LINES:
    print(f"Synthesizing {item['id']} ({item['role']} / {item['speaker']})...")
    wavs, sr = model.generate_custom_voice(
        text=item["text"],
        language="Chinese",
        speaker=item["speaker"],
        instruct=item["instruct"],
    )
    raw_wav = os.path.join(OUT_DIR, f"{item['id']}_raw.wav")
    out_mp3 = os.path.join(OUT_DIR, item["file"])
    sf.write(raw_wav, wavs[0], sr)

    # Trim silence + broadcast loudnorm to -15.5 LUFS + encode 160k MP3
    subprocess.run([
        "ffmpeg", "-y", "-i", raw_wav,
        "-af", "silenceremove=start_periods=1:start_silence=0.05:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_silence=0.06:start_threshold=-45dB,areverse,loudnorm=I=-15.5:TP=-1.5:LRA=8",
        "-ar", "48000", "-ac", "1", "-b:a", "160k", out_mp3
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    os.remove(raw_wav)

    probe = subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1", out_mp3
    ]).decode().strip()
    dur = round(float(probe), 3)
    print(f"  -> {item['file']}: {dur:.3f}s")
    manifest["lines"].append({
        "id": item["id"],
        "file": item["file"],
        "role": item["role"],
        "speaker": item["speaker"],
        "duration": dur,
        "text": item["text"],
    })

with open(os.path.join(OUT_DIR, "manifest.json"), "w", encoding="utf-8") as f:
    json.dump(manifest, f, ensure_ascii=False, indent=2)

subprocess.run(["tar", "-czf", "/content/b10_audio.tar.gz", "-C", OUT_DIR, "."], check=True)
print("ALL 8 VOICE LINES COMPLETE -> /content/b10_audio.tar.gz")
