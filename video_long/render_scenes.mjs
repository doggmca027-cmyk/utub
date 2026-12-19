// Рендер сцен Long: node video_long/render_scenes.mjs <plan.json> <outdir> [--only id1,id2] [--stills sec]
// plan.json: [{id, hash, props:{scene:{...}}}]. Один бандл и один браузер на все сцены; готовые сцены (тот же hash) пропускаются.
// Переменные: LONG_GL (angle | swangle | swiftshader; в облаке Linux — swangle), LONG_CHROME (путь к браузеру, иначе Remotion скачает сам),
//             LONG_CONCURRENCY (число потоков), LONG_CRF (по умолчанию 16).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { ensureBrowser, openBrowser, renderMedia, renderStill, selectComposition } from "@remotion/renderer";

const here = path.dirname(fileURLToPath(import.meta.url));
const [planPath, outDir, ...rest] = process.argv.slice(2);
if (!planPath || !outDir) {
  console.error("usage: render_scenes.mjs <plan.json> <outdir> [--only ids] [--stills sec]");
  process.exit(2);
}
const only = rest.includes("--only") ? rest[rest.indexOf("--only") + 1].split(",") : null;
const stillFrac = rest.includes("--stills-frac") ? Number(rest[rest.indexOf("--stills-frac") + 1]) : null; // кадр на доле длительности каждой сцены (проверка вида)
let stillSec = rest.includes("--stills") ? Number(rest[rest.indexOf("--stills") + 1]) : null;
const plan = JSON.parse(fs.readFileSync(planPath, "utf8")).filter((s) => !only || only.includes(s.id));
fs.mkdirSync(outDir, { recursive: true });

const gl = process.env.LONG_GL || (process.platform === "linux" ? "swangle" : "angle");
const concurrency = process.env.LONG_CONCURRENCY ? Number(process.env.LONG_CONCURRENCY) : undefined;
const crf = Number(process.env.LONG_CRF || 16);
const t0 = Date.now();
console.log(`сцен: ${plan.length}, gl=${gl}, потоков=${concurrency ?? "авто"}`);
const serveUrl = await bundle({ entryPoint: path.join(here, "src", "index.ts"), publicDir: path.join(here, "public") });
if (!process.env.LONG_CHROME) await ensureBrowser(); // в облаке: скачать Chrome Headless Shell для Remotion (бесплатно, без ключей)
const browser = await openBrowser("chrome", {
  browserExecutable: process.env.LONG_CHROME || null,
  chromiumOptions: { gl },
  chromeMode: "headless-shell",
});
let done = 0, skipped = 0;
for (const s of plan) {
  const out = path.join(outDir, s.id + ".mp4");
  const hf = path.join(outDir, s.id + ".hash");
  if (stillSec == null && stillFrac == null && fs.existsSync(out) && fs.existsSync(hf) && fs.readFileSync(hf, "utf8") === s.hash) {
    skipped++;
    continue;
  }
  const ts = Date.now();
  const comp = await selectComposition({ serveUrl, id: "Scene", inputProps: s.props, puppeteerInstance: browser, timeoutInMilliseconds: 120000 });
  if (stillSec != null || stillFrac != null) {
    const sec = stillSec != null ? stillSec : (stillFrac * comp.durationInFrames) / comp.fps;
    const frame = Math.min(comp.durationInFrames - 1, Math.round(sec * comp.fps));
    await renderStill({ composition: comp, serveUrl, inputProps: s.props, frame, output: path.join(outDir, `${s.id}_still.png`), puppeteerInstance: browser, timeoutInMilliseconds: 120000 });
    console.log(`кадр ${s.id}@${sec.toFixed(1)}s`);
    continue;
  }
  await renderMedia({
    composition: comp, serveUrl, codec: "h264", pixelFormat: "yuv420p", crf, x264Preset: "fast", muted: true,
    inputProps: s.props, outputLocation: out, puppeteerInstance: browser, concurrency, timeoutInMilliseconds: 120000,
  });
  fs.writeFileSync(hf, s.hash);
  done++;
  console.log(`✔ ${s.id} ${comp.durationInFrames} кадров за ${((Date.now() - ts) / 1000).toFixed(1)} с`);
}
await browser.close({ silent: true });
console.log(`готово: отрендерено ${done}, пропущено (кэш) ${skipped}, всего ${((Date.now() - t0) / 60000).toFixed(1)} мин`);
