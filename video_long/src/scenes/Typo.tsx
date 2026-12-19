import React from "react";
import { AbsoluteFill } from "remotion";
import { C, FONT, SceneProps, eo, tw, useSec } from "../kit";

/**
 * Динамическая типографика: заголовок главы, хук и финал.
 * data: {mode:"chapter"|"hook"|"outro", number?:"02", lines:[{text, at, color?, size?}]}
 */
export const Typo: React.FC<{ scene: SceneProps }> = ({ scene }) => {
  const sec = useSec();
  const d = scene.data;
  const chapter = d.mode === "chapter";
  return (
    <AbsoluteFill style={{ fontFamily: FONT, justifyContent: "center", alignItems: chapter ? "flex-start" : "center", padding: chapter ? "0 140px" : "0 160px" }}>
      {chapter && d.number ? (
        <div style={{ position: "absolute", right: 120, top: 120, fontSize: 520, fontWeight: 800, color: "rgba(63,208,224,0.10)", lineHeight: 1, transform: `translateX(${(1 - tw(sec, 0, 1.2, eo)) * 200}px)` }}>{d.number}</div>
      ) : null}
      <div style={{ display: "flex", flexDirection: "column", alignItems: chapter ? "flex-start" : "center", gap: 10 }}>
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
      {chapter ? <div style={{ position: "absolute", left: 140, top: 700, height: 8, width: 520 * tw(sec, 0.6, 1.6, eo), background: C.amber, borderRadius: 4 }} /> : null}
    </AbsoluteFill>
  );
};
