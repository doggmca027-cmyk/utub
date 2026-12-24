import React from "react";
import { AbsoluteFill } from "remotion";
import { C, FONT, SceneProps, eo, tw, useSec } from "../kit";

/** Схема из узлов и стрелок, которые появляются по очереди. data: {nodes:[{id,label,sub?,x,y,w?,color,at}], edges:[{from,to,at,label?}]} */
export const Diagram: React.FC<{ scene: SceneProps }> = ({ scene }) => {
  const sec = useSec();
  const { nodes, edges } = scene.data;
  const byId: Record<string, any> = {};
  nodes.forEach((n: any) => (byId[n.id] = { w: 380, h: 170, ...n }));
  return (
    <AbsoluteFill style={{ fontFamily: FONT }}>
      <svg width={1920} height={1080} style={{ position: "absolute" }}>
        <defs>
          <marker id="ah" markerUnits="userSpaceOnUse" markerWidth="26" markerHeight="26" refX="22" refY="13" orient="auto"><path d="M0,0 L26,13 L0,26 z" fill={C.mute} /></marker>
        </defs>
        {edges.map((e: any, i: number) => {
          const a = byId[e.from], b = byId[e.to];
          const p = tw(sec, e.at, e.at + 0.7, eo);
          if (p <= 0.01) return null;
          const horiz = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
          const x1 = horiz ? a.x + Math.sign(b.x - a.x) * a.w / 2 : a.x, y1 = horiz ? a.y : a.y + Math.sign(b.y - a.y) * a.h / 2;
          const x2 = horiz ? b.x - Math.sign(b.x - a.x) * (b.w / 2 + 16) : b.x, y2 = horiz ? b.y : b.y - Math.sign(b.y - a.y) * (b.h / 2 + 16);
          return (
            <g key={i}>
              <line x1={x1} y1={y1} x2={x1 + (x2 - x1) * p} y2={y1 + (y2 - y1) * p} stroke={C.mute} strokeWidth={6} markerEnd={p > 0.98 ? "url(#ah)" : undefined} strokeLinecap="round" />
              {e.label ? <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 24} textAnchor="middle" fontSize={28} fontWeight={800} fill={C.amber} opacity={p}>{e.label}</text> : null}
              {/* когда стрелка нарисована, по ней бегут огоньки: схема не замирает, пока диктор договаривает */}
              {p > 0.98 ? [0, 1].map((k) => {
                const f = (((sec - e.at) * 0.42 + k * 0.5) % 1 + 1) % 1;
                return <circle key={k} cx={x1 + (x2 - x1) * f} cy={y1 + (y2 - y1) * f} r={9} fill={C.amber} opacity={0.9 * Math.sin(Math.PI * f)} style={{ filter: `drop-shadow(0 0 8px ${C.amber})` }} />;
              }) : null}
            </g>
          );
        })}
      </svg>
      {nodes.map((n0: any, i: number) => {
        const n = byId[n0.id];
        const a = tw(sec, n.at, n.at + 0.6, eo);
        const vis = Math.max(0.14, a);
        const breath = a > 0.98 ? Math.sin(sec * 2.2 + i * 1.3) : 0; // «дыхание» уже показанных блоков
        return (
          <div key={i} style={{ position: "absolute", left: n.x - n.w / 2, top: n.y - n.h / 2 + breath * 4, width: n.w, height: n.h, opacity: vis, transform: `scale(${0.92 + 0.08 * a + breath * 0.008})`, background: a > 0.05 ? "rgba(14,26,52,0.92)" : "rgba(14,26,52,0.4)", border: `4px ${a > 0.05 ? "solid" : "dashed"} ${n.color}`, borderRadius: 24, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", boxShadow: a > 0.05 ? `0 0 ${36 + breath * 12}px ${n.color}${breath > 0 ? "66" : "44"}` : "none", padding: 14, textAlign: "center" }}>
            <div style={{ fontSize: 40, fontWeight: 800, color: C.ink, lineHeight: 1.1 }}>{n.label}</div>
            {n.sub ? <div style={{ marginTop: 8, fontSize: 26, fontWeight: 700, color: n.color }}>{n.sub}</div> : null}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
