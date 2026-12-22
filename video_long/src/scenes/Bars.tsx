import React from "react";
import { AbsoluteFill } from "remotion";
import { C, FONT, Flag, SceneProps, eo, fmtIt, tw, useSec } from "../kit";

/** Рейтинг: горизонтальные столбцы растут по очереди, число считается вверх.
 * data: {divisor, dec, unit, items:[{label, iso2?, value, at, color?}], emph?: [label]} */
export const Bars: React.FC<{ scene: SceneProps }> = ({ scene }) => {
  const sec = useSec();
  const d = scene.data;
  const n = d.items.length;
  const top = 175, rowH = Math.min(78, 700 / n);
  const x0 = 640, xMax = 1720;
  const max = Math.max(...d.items.map((i: any) => i.value));
  return (
    <AbsoluteFill style={{ fontFamily: FONT }}>
      {d.title ? <div style={{ position: "absolute", left: 96, top: 118, fontSize: 34, fontWeight: 700, color: C.mute }}>{d.title}</div> : null}
      {d.items.map((it: any, i: number) => {
        const a = tw(sec, it.at, it.at + 0.5, eo);
        const g = tw(sec, it.at + 0.1, it.at + 1.5, eo);
        const emph = d.emph?.includes(it.label);
        const col = it.color || (emph ? C.amber : C.cyan);
        const y = top + i * rowH;
        return (
          <div key={i} style={{ position: "absolute", left: 0, top: y, width: 1920, height: rowH, opacity: a, transform: `translateX(${(1 - a) * -60}px)` }}>
            <div style={{ position: "absolute", left: 96, top: 0, height: rowH - 10, display: "flex", alignItems: "center", gap: 18, width: 520 }}>
              <div style={{ fontSize: 28, fontWeight: 800, color: C.mute, width: 40, textAlign: "right" }}>{i + 1}</div>
              {it.iso2 ? <Flag iso2={it.iso2} w={64} /> : null}
              <div style={{ fontSize: 34, fontWeight: 800, color: emph ? C.amber : C.ink, whiteSpace: "nowrap" }}>{it.label}</div>
            </div>
            <div style={{ position: "absolute", left: x0, top: 8, height: rowH - 26, width: Math.max(4, ((it.value / max) * (xMax - x0 - 250)) * g), background: `linear-gradient(90deg, ${col}AA, ${col})`, borderRadius: 8, boxShadow: `0 0 28px ${col}55` }} />
            <div style={{ position: "absolute", left: x0 + ((it.value / max) * (xMax - x0 - 250)) * g + 18, top: 0, height: rowH - 10, display: "flex", alignItems: "center", fontSize: 32, fontWeight: 800, color: C.ink, whiteSpace: "nowrap" }}>
              {fmtIt((it.value / d.divisor) * g, d.dec ?? 1)} <span style={{ color: C.mute, marginLeft: 10, fontSize: 24 }}>{d.unit}</span>
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
