import React from "react";
import { AbsoluteFill } from "remotion";
import { C, FONT, SceneProps, eo, fmtIt, mix, tw, useSec } from "../kit";

/** Большое число с кольцом-долей. data: {value, from?, dec, prefix?, suffix?, caption, sub?, ring?:0..1, color?, t0?, t1?} */
export const BigNumber: React.FC<{ scene: SceneProps }> = ({ scene }) => {
  const sec = useSec();
  const d = scene.data;
  const col = d.color || C.amber;
  const p = tw(sec, d.t0 ?? 0.4, d.t1 ?? 2.6, eo);
  const v = mix(d.from ?? 0, d.value, p);
  const appear = tw(sec, 0.1, 0.8, eo);
  const R = 300, circ = 2 * Math.PI * R;
  const ring = d.ring ?? 0;
  return (
    <AbsoluteFill style={{ fontFamily: FONT, alignItems: "center", justifyContent: "center" }}>
      <svg width={760} height={760} style={{ position: "absolute", left: d.left ? 160 : 580, top: 130, opacity: appear }}>
        <circle cx={380} cy={380} r={R} fill="none" stroke="rgba(120,160,230,0.18)" strokeWidth={26} />
        {ring > 0 ? <circle cx={380} cy={380} r={R} fill="none" stroke={col} strokeWidth={26} strokeLinecap="round" strokeDasharray={`${circ * ring * p} ${circ}`} transform="rotate(-90 380 380)" style={{ filter: `drop-shadow(0 0 16px ${col}99)` }} /> : null}
      </svg>
      <div style={{ position: "absolute", left: d.left ? 160 : 580, top: 130, width: 760, height: 760, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", opacity: appear, transform: `scale(${0.92 + 0.08 * appear})` }}>
        <div style={{ fontSize: d.size ?? 168, fontWeight: 800, color: C.ink, lineHeight: 1, textShadow: `0 0 40px ${col}66` }}>
          {d.text != null ? d.text : <>{d.prefix ?? ""}{fmtIt(v, d.dec ?? 0)}<span style={{ color: col }}>{d.suffix ?? ""}</span></>}
        </div>
        <div style={{ marginTop: 22, fontSize: 34, fontWeight: 700, color: C.mute, textAlign: "center", maxWidth: 440, lineHeight: 1.2 }}>{d.caption}</div>
      </div>
      {d.sub ? <div style={{ position: "absolute", left: d.left ? 980 : 1360, top: 380, width: 500, fontSize: 40, fontWeight: 700, color: C.ink, lineHeight: 1.25, opacity: tw(sec, d.sub_at ?? 1.5, (d.sub_at ?? 1.5) + 0.6, eo), transform: `translateX(${(1 - tw(sec, d.sub_at ?? 1.5, (d.sub_at ?? 1.5) + 0.6, eo)) * 50}px)` }}>{d.sub}</div> : null}
    </AbsoluteFill>
  );
};
