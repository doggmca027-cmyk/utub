import React from "react";
import { AbsoluteFill } from "remotion";
import { C, FONT, SceneProps, eo, fmtIt, mix, tw, useSec } from "../kit";

/** Большое число с кольцом-долей и наглядным сравнением. data: {value, from?, dec, prefix?, suffix?, caption, sub?, ring?:0..1, color?, t0?, t1?, blocks?:number, block_label?:string, pills?:[{label,value,color?,at?}]} */
export const BigNumber: React.FC<{ scene: SceneProps }> = ({ scene }) => {
  const sec = useSec();
  const d = scene.data;
  const col = d.color || C.amber;
  const p = tw(sec, d.t0 ?? 0.4, d.t1 ?? 2.6, eo);
  const v = mix(d.from ?? 0, d.value, p);
  const appear = tw(sec, 0.1, 0.8, eo);
  const R = 280, circ = 2 * Math.PI * R;
  const ring = d.ring ?? 0;
  const hasExtra = Boolean(d.blocks || (d.pills && d.pills.length));
  const circleLeft = d.left ? 160 : (hasExtra ? 180 : 580);
  const rightLeft = d.left ? 980 : (hasExtra ? 980 : 1360);
  return (
    <AbsoluteFill style={{ fontFamily: FONT, alignItems: "center", justifyContent: "center" }}>
      <svg width={760} height={760} style={{ position: "absolute", left: circleLeft, top: 130, opacity: appear }}>
        <circle cx={380} cy={380} r={R} fill="none" stroke="rgba(120,160,230,0.18)" strokeWidth={26} />
        {ring > 0 ? <circle cx={380} cy={380} r={R} fill="none" stroke={col} strokeWidth={26} strokeLinecap="round" strokeDasharray={`${circ * ring * p} ${circ}`} transform="rotate(-90 380 380)" style={{ filter: `drop-shadow(0 0 16px ${col}99)` }} /> : null}
      </svg>
      <div style={{ position: "absolute", left: circleLeft, top: 130, width: 760, height: 760, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", opacity: appear, transform: `scale(${0.92 + 0.08 * appear})` }}>
        <div style={{ fontSize: d.size ?? 168, fontWeight: 800, color: C.ink, lineHeight: 1, textShadow: `0 0 40px ${col}66` }}>
          {d.text != null ? d.text : <>{d.prefix ?? ""}{fmtIt(v, d.dec ?? 0)}<span style={{ color: col }}>{d.suffix ?? ""}</span></>}
        </div>
        <div style={{ marginTop: 22, fontSize: 34, fontWeight: 700, color: C.mute, textAlign: "center", maxWidth: 440, lineHeight: 1.2 }}>{d.caption}</div>
      </div>
      {(d.sub || hasExtra) ? (
        <div style={{ position: "absolute", left: rightLeft, top: hasExtra ? 240 : 380, width: 780 }}>
          {d.sub ? <div style={{ fontSize: 42, fontWeight: 800, color: C.ink, lineHeight: 1.22, opacity: tw(sec, d.sub_at ?? 0.9, (d.sub_at ?? 0.9) + 0.6, eo), transform: `translateX(${(1 - tw(sec, d.sub_at ?? 0.9, (d.sub_at ?? 0.9) + 0.6, eo)) * 50}px)` }}>{d.sub}</div> : null}
          {d.blocks ? (
            <div style={{ marginTop: 32 }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 82px)", gap: 14 }}>
                {Array.from({ length: d.blocks }).map((_, idx) => {
                  const ba = tw(sec, 0.8 + idx * 0.14, 1.15 + idx * 0.14, eo);
                  return (
                    <div key={idx} style={{ width: 82, height: 82, borderRadius: 14, background: idx === 0 ? col : "rgba(63,208,224,0.22)", border: `3px solid ${idx === 0 ? col : C.cyan}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24, fontWeight: 800, color: idx === 0 ? "#08101F" : C.ink, opacity: ba, transform: `scale(${0.75 + 0.25 * ba})` }}>
                      {idx + 1}
                    </div>
                  );
                })}
              </div>
              {d.block_label ? <div style={{ marginTop: 18, fontSize: 28, fontWeight: 700, color: C.mute, opacity: tw(sec, 1.4, 2.0, eo) }}>{d.block_label}</div> : null}
            </div>
          ) : null}
          {d.pills?.length ? (
            <div style={{ marginTop: 28, display: "flex", flexDirection: "column", gap: 14, maxWidth: 680 }}>
              {d.pills.map((pl: any, idx: number) => {
                const pa = tw(sec, pl.at ?? 0.5 + idx * 0.45, (pl.at ?? 0.5 + idx * 0.45) + 0.5, eo);
                const pcol = pl.color || col;
                return (
                  <div key={idx} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 24px", borderRadius: 14, background: "rgba(14,26,52,0.88)", border: `2px solid ${pcol}`, opacity: pa, transform: `translateX(${(1 - pa) * 32}px)` }}>
                    <span style={{ fontSize: 30, fontWeight: 700, color: C.ink }}>{pl.label}</span>
                    <span style={{ fontSize: 34, fontWeight: 800, color: pcol }}>{pl.value}</span>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
