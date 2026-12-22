import React from "react";
import { AbsoluteFill } from "remotion";
import { C, FONT, Flag, SceneProps, eo, tw, useSec } from "../kit";

/**
 * Динамическая типографика: заголовок главы, хук и финал.
 * data: {mode:"chapter"|"hook"|"outro", number?:"02", lines:[{text, at, color?, size?}], badge?, summary?:[{label,value,color,iso2?,at?}]}
 */
export const Typo: React.FC<{ scene: SceneProps }> = ({ scene }) => {
  const sec = useSec();
  const d = scene.data;
  const chapter = d.mode === "chapter";
  const summary = (d.summary ?? []) as any[];
  const ringRot = sec * 6;
  return (
    <AbsoluteFill style={{ fontFamily: FONT, justifyContent: "center", alignItems: chapter ? "flex-start" : "center", padding: chapter ? "0 140px" : "0 140px" }}>
      {/* геометрический декоративный фон-меридианы, чтобы экран не выглядел пустым */}
      <svg width={1920} height={1080} style={{ position: "absolute", left: 0, top: 0, opacity: chapter ? 0.22 : 0.18, pointerEvents: "none" }}>
        <g transform={`translate(${chapter ? 1480 : 960}, 540) rotate(${ringRot})`}>
          <circle r={420} fill="none" stroke={C.cyan} strokeWidth={2} strokeDasharray="10 14" />
          <circle r={310} fill="none" stroke={C.amber} strokeWidth={1.5} strokeDasharray="4 10" />
          <ellipse rx={420} ry={170} fill="none" stroke={C.line} strokeWidth={2} />
          <ellipse rx={170} ry={420} fill="none" stroke={C.line} strokeWidth={2} />
        </g>
      </svg>
      {chapter && d.number ? (
        <div style={{ position: "absolute", right: 120, top: 120, fontSize: 520, fontWeight: 800, color: "rgba(63,208,224,0.11)", lineHeight: 1, transform: `translateX(${(1 - tw(sec, 0, 1.2, eo)) * 200}px)` }}>{d.number}</div>
      ) : null}
      {summary.length > 0 ? (
        <div style={{ display: "flex", gap: 28, marginBottom: 44, zIndex: 1 }}>
          {summary.map((card: any, idx: number) => {
            const a = tw(sec, card.at ?? 0.2 + idx * 0.25, (card.at ?? 0.2 + idx * 0.25) + 0.55, eo);
            const col = card.color || C.cyan;
            return (
              <div key={idx} style={{ minWidth: 320, padding: "20px 28px", borderRadius: 20, background: "rgba(14,26,52,0.90)", border: `3px solid ${col}`, boxShadow: `0 0 32px ${col}33`, opacity: a, transform: `translateY(${(1 - a) * 28}px)` }}>
                <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                  {card.iso2 ? <Flag iso2={card.iso2} w={52} /> : null}
                  <div style={{ fontSize: 28, fontWeight: 800, color: C.mute }}>{card.label}</div>
                </div>
                <div style={{ marginTop: 10, fontSize: 44, fontWeight: 800, color: col }}>{card.value}</div>
              </div>
            );
          })}
        </div>
      ) : null}
      <div style={{ display: "flex", flexDirection: "column", alignItems: chapter ? "flex-start" : "center", gap: 10, zIndex: 1 }}>
        {d.lines.map((l: any, i: number) => {
          const words = l.text.split(" ");
          return (
            <div key={i} style={{ display: "flex", flexWrap: "wrap", justifyContent: chapter ? "flex-start" : "center", gap: "0 22px" }}>
              {words.map((w: string, k: number) => {
                const a = tw(sec, l.at + k * 0.09, l.at + k * 0.09 + 0.6, eo);
                return (
                  <div key={k} style={{ overflow: "hidden", paddingBottom: 10 }}>
                    <div style={{ fontSize: l.size ?? (chapter ? 118 : 104), fontWeight: 800, lineHeight: 1.08, color: l.color || C.ink, transform: `translateY(${(1 - a) * 115}%)`, opacity: a, textShadow: "0 6px 34px rgba(0,0,0,0.55)" }}>{w}</div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      {d.badge ? (
        <div style={{ marginTop: 34, padding: "12px 30px", borderRadius: 999, background: "rgba(255,194,75,0.16)", border: `2px solid ${C.amber}`, fontSize: 30, fontWeight: 800, color: C.amber, opacity: tw(sec, 0.8, 1.4, eo), zIndex: 1 }}>{d.badge}</div>
      ) : null}
      {chapter ? <div style={{ position: "absolute", left: 140, top: 700, height: 8, width: 520 * tw(sec, 0.6, 1.6, eo), background: C.amber, borderRadius: 4 }} /> : null}
    </AbsoluteFill>
  );
};
