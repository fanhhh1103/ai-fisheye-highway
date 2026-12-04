// ego-browser nodejs script: Deterministic 24fps 1280x720 HD video capture for B10《AI 娘鱼眼狂飙》
// Uses exact 1/24s manual Three.js stepping -> 100% smooth, zero-drop frames synced to master audio!
const fs = await import("node:fs/promises");
const path = await import("node:path");

const WORK_DIR = "/Users/evan/.gemini/antigravity-cli/brain/5901f276-fef0-442f-ba42-7f06c7338776/scratch/video_build_b10";
const FRAMES_DIR = path.join(WORK_DIR, "frames");
await fs.rm(FRAMES_DIR, { recursive: true, force: true });
await fs.mkdir(FRAMES_DIR, { recursive: true });

const timeline = JSON.parse(await fs.readFile(path.join(WORK_DIR, "timeline.json"), "utf8"));
const FPS = timeline.fps || 24;
const TOTAL_FRAMES = Math.ceil(timeline.total_dur * FPS);
const DT = 1.0 / FPS;

const task = await taskSpace("B10 Deterministic HD Video Capture");
const page = task.page("p1");

await page.cdp("Emulation.setDeviceMetricsOverride", {
  width: 1280,
  height: 720,
  deviceScaleFactor: 1,
  mobile: false,
});

await page.goto("http://127.0.0.1:5182/", { timeout: 30000 });
await page.waitForFunction(() => !!window.__B10, undefined, { timeout: 30000 });
await page.waitForTimeout(1600); // Ensure all GLB models & textures are loaded

// Start deterministic clean-HUD cinema recording (bottom control bar hidden via H, subtitles kept crystal clear!)
await page.evaluate((cues) => {
  const b = window.__B10;
  b.setManualStepping(true);
  b.startCinema();
  // Patch dialogue timing dynamically to exact millisecond cues from Qwen3-TTS master audio!
  if (b.syncDialogueCues) b.syncDialogueCues(cues);
  b.toggleHud(true);
  const sp = document.getElementById("splash-overlay");
  if (sp) { sp.style.transition = "none"; sp.classList.add("hidden"); }
  b.stepAndRender(0.001);
}, timeline.cues);

const t0 = Date.now();
console.log(`Capturing ${TOTAL_FRAMES} HD frames @ ${FPS}fps (${timeline.total_dur}s)...`);

for (let f = 0; f < TOTAL_FRAMES; f++) {
  await page.evaluate((dt) => window.__B10.stepAndRender(dt), DT);
  const shot = await page.cdp("Page.captureScreenshot", {
    format: "jpeg",
    quality: 92,
  });
  await fs.writeFile(
    path.join(FRAMES_DIR, `frame_${String(f).padStart(5, "0")}.jpg`),
    Buffer.from(shot.data, "base64")
  );
  if ((f + 1) % 180 === 0 || f === TOTAL_FRAMES - 1) {
    const el = ((Date.now() - t0) / 1000).toFixed(1);
    console.log(`  Captured ${f + 1}/${TOTAL_FRAMES} frames (${el}s elapsed)`);
  }
}

await task.finish({ keep: [] });
console.log("ALL B10 VIDEO FRAMES CAPTURED!");
