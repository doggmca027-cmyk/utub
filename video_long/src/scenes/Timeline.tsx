import React from "react";
import { AbsoluteFill } from "remotion";
import { C, FONT, SceneProps, eo, tw, useSec } from "../kit";

/** Линия времени: события появляются по очереди. data: {events:[{year, title, sub?, at, color?}]} */
export const Timeline: React.FC<{ scene: SceneProps }> = ({ scene }) => {
  const sec = useSec();
  const ev = scene.data.events as any[];
  const x0 = 340, x1 = 1580, y = 500;
  const lineP = tw(sec, 0.1, ev[ev.length - 1].at + 0.5, (x) => x);
  const step = (x1 - x0) / (ev.length - 1);
  return (
    <AbsoluteFill style={{ fontFamily: FONT }}>
      <svg width={1920} height={1080} style={{ position: "absolute" }}>
        <line x1={x0} y1={y} x2={x1} y2={y} stroke="rgba(120,160,230,0.25)" strokeWidth={8} strokeLinecap="round" />
        <line x1={x0} y1={y} x2={x0 + (x1 - x0) * lineP} y2={y} stroke={C.cyan} strokeWidth={8} strokeLinecap="round" style={{ filter: `drop-shadow(0 0 12px ${C.cyan}AA)` }} />
        {/* после отрисовки по линии пробегает световой импульс — шкала не замирает */}
        {lineP > 0.98 ? (() => {
          const f = ((sec - ev[ev.length - 1].at) * 0.22) % 1;
          return <circle cx={x0 + (x1 - x0) * f} cy={y} r={12} fill="#fff" opacity={0.85 * Math.sin(Math.PI * f)} style={{ filter: `drop-shadow(0 0 14px ${C.cyan})` }} />;
        })() : null}
      </svg>
      {ev.map((e, i) => {
        const a = tw(sec, e.at, e.at + 0.7, eo);
        const up = i % 2 === 0;
        const x = x0 + step * i;
        const col = e.color || C.amber;
        return (
          <div key={i} style={{ position: "absolute", left: x, top: y, opacity: a }}>
            <div style={{ position: "absolute", left: -20, top: -20, width: 40, height: 40, borderRadius: 20, background: col, boxShadow: `0 0 0 8px ${col}44, 0 0 30px ${col}`, transform: `scale(${a})` }} />
            <div style={{ position: "absolute", left: -2, top: up ? -150 * a : 24, width: 4, height: 150 * a, background: col, opacity: 0.7 }} />
            <div style={{ position: "absolute", left: -260, width: 520, textAlign: "center", top: up ? -330 + (1 - a) * 30 : 190 - (1 - a) * 30 }}>
              <div style={{ fontSize: 92, fontWeight: 800, color: col, lineHeight: 1 }}>{e.year}</div>
              <div style={{ fontSize: 34, fontWeight: 800, color: C.ink, marginTop: 8, lineHeight: 1.1 }}>{e.title}</div>
              {e.sub ? <div style={{ fontSize: 26, fontWeight: 700, color: C.mute, marginTop: 6 }}>{e.sub}</div> : null}
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
