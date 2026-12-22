import React from "react";
import { AbsoluteFill } from "remotion";
import { C, FONT, Flag, SceneProps, eo, fmtIt, tw, useSec } from "../kit";

/** Площади как плитки: все Страны внутри контура континента в масштабе площадей (treemap).
 * data: {container:{label, value}, items:[{label, iso2?, value, at, color}], unit_div, free_label}
 */
type R = { x: number; y: number; w: number; h: number };
const worst = (row: number[], side: number) => {
  const s = row.reduce((a, b) => a + b, 0);
  const mx = Math.max(...row), mn = Math.min(...row);
  return Math.max((side * side * mx) / (s * s), (s * s) / (side * side * mn));
};
export const squarify = (vals: number[], rect: R): R[] => {
  const total = vals.reduce((a, b) => a + b, 0);
  const areas = vals.map((v) => (v / total) * rect.w * rect.h);
  const out: R[] = new Array(vals.length);
  let r = { ...rect }, i = 0;
  while (i < areas.length) {
    const side = Math.min(r.w, r.h);
    let row = [areas[i]], j = i + 1;
    while (j < areas.length && worst([...row, areas[j]], side) <= worst(row, side)) row.push(areas[j++]);
    const rs = row.reduce((a, b) => a + b, 0);
    if (r.w >= r.h) {
      const cw = rs / r.h;
      let y = r.y;
      row.forEach((a, k) => { const h = a / cw; out[i + k] = { x: r.x, y, w: cw, h }; y += h; });
      r = { x: r.x + cw, y: r.y, w: r.w - cw, h: r.h };
    } else {
      const ch = rs / r.w;
      let x = r.x;
      row.forEach((a, k) => { const w = a / ch; out[i + k] = { x, y: r.y, w, h: ch }; x += w; });
      r = { x: r.x, y: r.y + ch, w: r.w, h: r.h - ch };
    }
    i = j;
  }
  return out;
};

export const Blocks: React.FC<{ scene: SceneProps }> = ({ scene }) => {
  const sec = useSec();
  const d = scene.data;
  const cw = 1180, ch = 720, cx0 = 96, cy0 = 150;
  const sum = d.items.reduce((a: number, b: any) => a + b.value, 0);
  const left = d.container.value - sum;
  const vals = [...d.items.map((i: any) => i.value), Math.max(left, d.container.value * 0.001)];
  const rects = squarify(vals, { x: cx0, y: cy0, w: cw, h: ch });
  const shown = d.items.filter((i: any) => sec >= i.at + 0.6).reduce((a: number, b: any) => a + b.value, 0);
  const freeNow = d.container.value - shown;
  const cont = tw(sec, 0, 0.8, eo);
  return (
    <AbsoluteFill style={{ fontFamily: FONT }}>
      <div style={{ position: "absolute", left: cx0, top: cy0, width: cw, height: ch, border: `3px dashed ${C.landLine}`, borderRadius: 18, background: "rgba(20,36,70,0.45)", opacity: cont }} />
      <div style={{ position: "absolute", left: cx0, top: cy0 - 46, fontSize: 30, fontWeight: 800, color: C.mute, opacity: cont }}>{d.container.label} — {fmtIt(d.container.value / d.unit_div, 1)} mln km²</div>
      {d.items.map((it: any, i: number) => {
        const r = rects[i];
        const a = tw(sec, it.at, it.at + 0.6, eo);
        if (a <= 0.01) return null;
        const big = r.w > 150 && r.h > 100;
        return (
          <div key={i} style={{ position: "absolute", left: r.x + 3, top: r.y + 3, width: r.w - 6, height: r.h - 6, opacity: a, transform: `translateY(${(1 - a) * -80}px)`, background: `linear-gradient(135deg, ${it.color}EE, ${it.color}AA)`, borderRadius: 10, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", overflow: "hidden", boxShadow: "0 6px 24px rgba(0,0,0,0.45)" }}>
            {big && it.iso2 ? <Flag iso2={it.iso2} w={Math.min(70, r.w * 0.34)} style={{ marginBottom: 6 }} /> : null}
            <div style={{ fontSize: big ? Math.min(40, r.w * 0.16) : 18, fontWeight: 800, color: "#08101F", textAlign: "center", lineHeight: 1.05 }}>{big ? it.label : ""}</div>
            {big ? <div style={{ fontSize: Math.min(26, r.w * 0.1), fontWeight: 700, color: "#08101FCC" }}>{fmtIt(it.value / d.unit_div, 1)} mln</div> : null}
          </div>
        );
      })}
      {/* список маленьких стран, которым не хватило места для подписи */}
      <div style={{ position: "absolute", left: 1340, top: 190, width: 500, fontSize: 30, fontWeight: 700, color: C.mute, lineHeight: 1.5 }}>
        {d.items.map((it: any, i: number) => {
          const r = rects[i];
          if (r.w > 150 && r.h > 100) return null;
          const a = tw(sec, it.at, it.at + 0.6, eo);
          return <div key={i} style={{ opacity: a, display: "flex", alignItems: "center", gap: 12 }}><div style={{ width: 22, height: 22, borderRadius: 5, background: it.color }} />{it.label} <span style={{ color: C.ink }}>{fmtIt(it.value / d.unit_div, 1)} mln</span></div>;
        })}
      </div>
      <div style={{ position: "absolute", left: 1340, top: 640, width: 500, opacity: tw(sec, d.items[d.items.length - 1].at + 0.8, d.items[d.items.length - 1].at + 1.6, eo) }}>
        <div style={{ fontSize: 28, fontWeight: 700, color: C.mute }}>{d.free_label}</div>
        <div style={{ fontSize: 76, fontWeight: 800, color: C.green }}>{fmtIt(freeNow / d.unit_div, 1)} <span style={{ fontSize: 34 }}>mln km²</span></div>
      </div>
    </AbsoluteFill>
  );
};
