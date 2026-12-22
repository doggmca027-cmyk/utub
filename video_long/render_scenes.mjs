// Рендер сцен Long: node video_long/render_scenes.mjs <plan.json> <outdir> [--only id1,id2] [--stills-frac f] [--range a-b]
// plan.json: [{id, props:{scene:{...}}, out?, render?:{scale, everyNthFrame, crf, x264Preset}}]. Какие сцены рендерить, решает Python (кэш по
// содержимому, scripts/long_cache.py): сюда приходят только недостающие. Один бандл и один браузер на все сцены этого запуска.
// Запись атомарная: сначала <out>.part.mp4, после успеха — переименование (оборванный рендер не оставляет «готового» файла).
// Переменные: LONG_GL (angle | swangle | swiftshader; в облаке Linux — swangle), LONG_CHROME (путь к браузеру, иначе Remotion скачает сам),
//             LONG_CONCURRENCY (число потоков, по умолчанию авто), LONG_CRF (по умолчанию 16, если не задано в плане).
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";
import { bundle } from "@remotion/bundler";
import { ensureBrowser, openBrowser, renderMedia, renderStill, selectComposition } from "@remotion/renderer";

const findFfmpeg = () => {
  if (process.env.LONG_FFMPEG) return process.env.LONG_FFMPEG;
  if (process.platform === "win32" && !spawnSync("ffmpeg", ["-version"]).error) return "ffmpeg";
  return undefined;
};
const ffmpegExecutable = findFfmpeg();

const here = path.dirname(fileURLToPath(import.meta.url));
const [planPath, outDir, ...rest] = process.argv.slice(2);
if (!planPath || !outDir) {
  console.error("usage: render_scenes.mjs <plan.json> <outdir> [--only ids] [--stills-frac f] [--range a-b]");
  process.exit(2);
}
const opt = (name) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : null);
const only = opt("--only") ? opt("--only").split(",") : null;
const stillFrac = opt("--stills-frac") != null ? Number(opt("--stills-frac")) : null; // кадр на доле длительности каждой сцены (проверка вида)
const stillSec = opt("--stills") != null ? Number(opt("--stills")) : null;
// --range a-b: только кадры a..b включительно (бенчмарк); результат пишется в <outdir>/<id>.range.mp4
const rangeArg = opt("--range") ? opt("--range").split("-").map(Number) : null;
const plan = JSON.parse(fs.readFileSync(planPath, "utf8")).filter((s) => !only || only.includes(s.id));
fs.mkdirSync(outDir, { recursive: true });

const gl = process.env.LONG_GL || (process.platform === "linux" ? "swangle" : "angle");
const concurrency = process.env.LONG_CONCURRENCY ? Number(process.env.LONG_CONCURRENCY) : undefined;
const t0 = Date.now();
console.log(`сцен: ${plan.length}, gl=${gl}, потоков=${concurrency ?? "авто"}`);
// Кэш сборки (бандла): ключ = package-lock + файлы src/ и public/ (путь, размер, время изменения). Изменился любой файл — ключ другой,
// чужая сборка не берётся. LONG_BUNDLE_CACHE=0 — как раньше (сборка с нуля при каждом запуске).
const BUNDLE_CACHE = process.env.LONG_BUNDLE_CACHE !== "0";
const sourceKey = () => {
  const h = crypto.createHash("sha1");
  h.update("long-bundle-v1|");
  for (const f of ["package.json", "package-lock.json"]) if (fs.existsSync(path.join(here, f))) h.update(fs.readFileSync(path.join(here, f)));
  const walk = (dir) => {
    for (const f of fs.readdirSync(dir).sort()) {
      const p = path.join(dir, f);
      const st = fs.statSync(p);
      if (st.isDirectory()) walk(p);
      else h.update(path.relative(here, p) + ":" + st.size + ":" + Math.round(st.mtimeMs) + ";");
    }
  };
  walk(path.join(here, "src"));
  walk(path.join(here, "public"));
  return h.digest("hex").slice(0, 16);
};
const bundleDir = path.join(here, "..", "out", "long", ".bundle_cache", sourceKey());
let serveUrl;
let bundleCached = false;
const tb = Date.now();
if (BUNDLE_CACHE && fs.existsSync(path.join(bundleDir, "index.html"))) {
  serveUrl = bundleDir;
  bundleCached = true;
} else {
  serveUrl = await bundle({ entryPoint: path.join(here, "src", "index.ts"), publicDir: path.join(here, "public"), ...(BUNDLE_CACHE ? { outDir: bundleDir } : {}) });
}
console.log(`сборка: ${((Date.now() - tb) / 1000).toFixed(1)} с${bundleCached ? " (из кэша)" : ""}`);
if (!process.env.LONG_CHROME) await ensureBrowser(); // в облаке: скачать Chrome Headless Shell для Remotion (бесплатно, без ключей)
const browser = await openBrowser("chrome", {
  browserExecutable: process.env.LONG_CHROME || null,
  chromiumOptions: { gl },
  chromeMode: "headless-shell",
});
let done = 0;
const times = {};
for (const s of plan) {
  const r = s.render || {};
  const final = s.out ? path.resolve(s.out) : path.join(outDir, s.id + (rangeArg ? ".range" : "") + ".mp4");
  fs.mkdirSync(path.dirname(final), { recursive: true });
  const part = final.replace(/\.mp4$/, ".part.mp4");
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
    composition: comp, serveUrl, codec: "h264", pixelFormat: "yuv420p", crf: r.crf ?? Number(process.env.LONG_CRF || 16), x264Preset: r.x264Preset || "fast", muted: true,
    inputProps: s.props, outputLocation: part, puppeteerInstance: browser, concurrency, timeoutInMilliseconds: 120000,
    ...(ffmpegExecutable ? { ffmpegExecutable } : {}),
    ...(r.scale && r.scale !== 1 ? { scale: r.scale } : {}),
    ...(r.everyNthFrame && r.everyNthFrame > 1 ? { everyNthFrame: r.everyNthFrame } : {}),
    ...(rangeArg ? { frameRange: [rangeArg[0], rangeArg[1]] } : {}),
    ...(process.env.LONG_LOG_LEVEL ? { logLevel: process.env.LONG_LOG_LEVEL } : {}),
  });
  fs.renameSync(part, final);
  const nFr = rangeArg ? rangeArg[1] - rangeArg[0] + 1 : comp.durationInFrames;
  const secs = (Date.now() - ts) / 1000;
  times[s.id] = { frames: nFr, sec: Math.round(secs * 10) / 10 };
  done++;
  console.log(`✔ ${s.id} ${nFr} кадров за ${secs.toFixed(1)} с (${(nFr / secs).toFixed(2)} кадр/с)`);
}
await browser.close({ silent: true });
fs.writeFileSync(path.join(outDir, "render_times.json"), JSON.stringify(times, null, 1));
console.log(`готово: отрендерено ${done}, всего ${((Date.now() - t0) / 60000).toFixed(1)} мин`);
