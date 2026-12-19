import React, { useEffect, useState } from "react";
import { AbsoluteFill, Easing, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from "remotion";

// ---- единый визуальный стиль канала it («Mondo a Confronto»): тёмный «картографический» фон, янтарь + бирюза
export const C = {
  bg0: "#060B17",
  bg1: "#0E1A33",
  panel: "#12203F",
  line: "#2A3C66",
  ink: "#F4F7FB",
  mute: "#93A4C3",
  amber: "#FFC24B",
  cyan: "#3FD0E0",
  coral: "#FF6B5E",
  green: "#5BE3A0",
  violet: "#9C8CFF",
  land: "#1C2D52",
  landLine: "#3A5287",
};
export const FONT = "Montserrat, 'Segoe UI', sans-serif";
export const W = 1920;
export const H = 1080;

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const eo = Easing.bezier(0.16, 1, 0.3, 1);
export const eio = Easing.bezier(0.65, 0, 0.35, 1);
export const lin = (x: number) => x;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** прогресс 0..1 между секундами a и b сцены, с плавностью */
export const tw = (sec: number, a: number, b: number, ease: (x: number) => number = eio) =>
  ease(clamp((sec - a) / Math.max(1e-6, b - a)));

export const useSec = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return f / fps;
};

/** итальянский формат числа: 17.098.246 / 14,0 */
export const fmtIt = (n: number, dec = 0) => {
  const neg = n < 0;
  const s = Math.abs(n).toFixed(dec);
  const [i, d] = s.split(".");
  const g = i.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return (neg ? "-" : "") + g + (d ? "," + d : "");
};

/** значение по ключевым кадрам [{t, v}] с плавностью между ними */
export const keyed = (sec: number, kf: { t: number; v: number }[], ease = eio) => {
  if (!kf.length) return 0;
  if (sec <= kf[0].t) return kf[0].v;
  for (let i = 1; i < kf.length; i++) {
    if (sec <= kf[i].t) {
      const span = kf[i].t - kf[i - 1].t;
      return span <= 1e-6 ? kf[i].v : mix(kf[i - 1].v, kf[i].v, ease(clamp((sec - kf[i - 1].t) / span)));
    }
  }
  return kf[kf.length - 1].v;
};

// ---- шрифты
export const useFonts = () => {
  const [h] = useState(() => delayRender("fonts"));
  useEffect(() => {
    const mk = (file: string, weight: string) => new FontFace("Montserrat", `url(${staticFile("fonts/" + file)})`, { weight }).load();
    Promise.all([mk("Montserrat-Bold.ttf", "700"), mk("Montserrat-ExtraBold.ttf", "800")])
      .then((fs) => {
        fs.forEach((f) => (document.fonts as any).add(f));
        continueRender(h);
      })
      .catch(() => continueRender(h));
  }, [h]);
};

// ---- карта мира (Natural Earth 50m, сжатая)
export type Country = { iso3: string; iso2: string; name_it: string; name_en: string; continent: string; pop: number; area_sphere_km2: number; polys: number[][][][] };
let worldP: Promise<Country[]> | null = null;
export const loadWorld = () => (worldP ??= fetch(staticFile("geo/world.json")).then((r) => r.json()).then((j) => j.countries as Country[]));
export const useWorld = () => {
  const [w, setW] = useState<Country[] | null>(null);
  const [h] = useState(() => delayRender("world"));
  useEffect(() => {
    loadWorld().then((c) => {
      setW(c);
      continueRender(h);
    });
  }, [h]);
  return w;
};

// ---- фон: единый для всех сцен (меняется только лёгкий оттенок)
export const Background: React.FC<{ tint?: string }> = ({ tint = C.cyan }) => {
  const sec = useSec();
  const drift = (sec * 6) % 120;
  return (
    <AbsoluteFill style={{ background: `radial-gradient(1400px 900px at 72% 28%, #16305E 0%, ${C.bg1} 38%, ${C.bg0} 78%)` }}>
      <svg width={W} height={H} style={{ position: "absolute", opacity: 0.09 }}>
        {Array.from({ length: 18 }).map((_, i) => (
          <line key={"v" + i} x1={i * 120 + drift - 120} y1={0} x2={i * 120 + drift - 120} y2={H} stroke={tint} strokeWidth={1} />
        ))}
        {Array.from({ length: 10 }).map((_, i) => (
          <line key={"h" + i} x1={0} y1={i * 120 - (drift % 120) + 60} x2={W} y2={i * 120 - (drift % 120) + 60} stroke={tint} strokeWidth={1} />
        ))}
      </svg>
    </AbsoluteFill>
  );
};

/** тень снизу — читаемость субтитров, поверх всего содержимого */
export const BottomShade: React.FC = () => (
  <AbsoluteFill style={{ background: "linear-gradient(0deg, rgba(3,6,14,0.78) 0%, rgba(3,6,14,0.0) 24%)", pointerEvents: "none" }} />
);

// ---- экранный текст: только то, что задано по смыслу в сценарии
export type TextItem = {
  kind: "title" | "kicker" | "stat" | "callout" | "label";
  text: string;
  sub?: string;
  at: number;
  until?: number;
  x?: number;
  y?: number;
  color?: string;
  align?: "left" | "right" | "center";
};

const appear = (sec: number, at: number, until?: number) => {
  const a = tw(sec, at, at + 0.55, eo);
  const o = until != null ? 1 - tw(sec, until - 0.4, until, eio) : 1;
  return { a, o: Math.min(a, o) };
};

export const Overlay: React.FC<{ texts: TextItem[]; chapter?: string }> = ({ texts, chapter }) => {
  const sec = useSec();
  return (
    <AbsoluteFill style={{ fontFamily: FONT, color: C.ink, pointerEvents: "none" }}>
      {chapter ? (
        <div style={{ position: "absolute", left: 96, top: 62, display: "flex", alignItems: "center", gap: 16, opacity: tw(sec, 0.1, 0.7, eo) }}>
          <div style={{ width: 44, height: 5, background: C.amber, borderRadius: 3 }} />
          <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: 4, color: C.amber, textTransform: "uppercase" }}>{chapter}</div>
        </div>
      ) : null}
      <div style={{ position: "absolute", right: 96, top: 66, fontSize: 22, fontWeight: 800, letterSpacing: 5, color: C.mute, opacity: 0.8 }}>MONDO A CONFRONTO</div>
      {texts.map((t, i) => {
        const { a, o } = appear(sec, t.at, t.until);
        if (o <= 0.001) return null;
        const col = t.color || C.ink;
        if (t.kind === "title") {
          return (
            <div key={i} style={{ position: "absolute", left: t.x ?? 96, top: t.y ?? 690, maxWidth: 1250, opacity: o, transform: `translateY(${(1 - a) * 34}px)` }}>
              <div style={{ fontSize: 76, fontWeight: 800, lineHeight: 1.05, color: col, textShadow: "0 4px 24px rgba(0,0,0,0.65)" }}>{t.text}</div>
              {t.sub ? <div style={{ marginTop: 14, fontSize: 36, fontWeight: 700, color: C.mute, textShadow: "0 3px 16px rgba(0,0,0,0.7)" }}>{t.sub}</div> : null}
            </div>
          );
        }
        if (t.kind === "stat") {
          return (
            <div key={i} style={{ position: "absolute", right: t.align === "left" ? undefined : t.x ?? 96, left: t.align === "left" ? t.x ?? 96 : undefined, top: t.y ?? 250, opacity: o, transform: `translateX(${(1 - a) * 60}px)`, textAlign: t.align === "left" ? "left" : "right", background: "rgba(6,11,23,0.78)", border: `2px solid ${col}66`, borderRadius: 18, padding: "14px 26px", boxShadow: "0 10px 30px rgba(0,0,0,0.55)" }}>
              <div style={{ fontSize: 108, fontWeight: 800, color: col, lineHeight: 1, textShadow: "0 6px 30px rgba(0,0,0,0.6)" }}>{t.text}</div>
              {t.sub ? <div style={{ marginTop: 10, fontSize: 32, fontWeight: 700, color: C.ink }}>{t.sub}</div> : null}
            </div>
          );
        }
        if (t.kind === "callout" || t.kind === "label") {
          return (
            <div key={i} style={{ position: "absolute", left: (t.x ?? 960) - 0, top: t.y ?? 540, transform: `translate(-50%, -50%) scale(${0.85 + 0.15 * a})`, opacity: o }}>
              <div style={{ display: "inline-flex", alignItems: "center", gap: 12, background: "rgba(8,14,30,0.82)", border: `2px solid ${col}`, borderRadius: 14, padding: "10px 22px", fontSize: t.kind === "label" ? 30 : 36, fontWeight: 800, color: col, whiteSpace: "nowrap" }}>
                {t.text}
                {t.sub ? <span style={{ color: C.mute, fontSize: 28 }}>{t.sub}</span> : null}
              </div>
            </div>
          );
        }
        return null;
      })}
    </AbsoluteFill>
  );
};

export const Flag: React.FC<{ iso2: string; w?: number; style?: React.CSSProperties }> = ({ iso2, w = 78, style }) => (
  <img src={staticFile(`flags/${iso2.toLowerCase()}.svg`)} style={{ width: w, height: (w * 3) / 4, objectFit: "cover", borderRadius: 8, boxShadow: "0 4px 16px rgba(0,0,0,0.5)", ...style }} />
);

// ---- общие типы сцены
export type SceneProps = {
  id: string;
  type: string;
  duration: number; // секунды клипа (с хвостом на переход)
  chapter?: string;
  data: any;
  texts: TextItem[];
};
