import React from "react";
import { AbsoluteFill } from "remotion";
import { C, FONT, SceneProps, eo, fmtIt, keyed, tw, useSec } from "../kit";

/**
 * График по формуле: во сколько раз Меркатор раздувает длины (1/cos φ) и площади (1/cos² φ) на широте φ.
 * data: {t0, t1, ymax, marks:[{lat, at}]}
 */
const f = (lat: number, kind: "len" | "area") => {
  const c = Math.cos((lat * Math.PI) / 180);
  return kind === "len" ? 1 / c : 1 / (c * c);
};
export const LineChart: React.FC<{ scene: SceneProps }> = ({ scene }) => {
  const sec = useSec();
  const d = scene.data;
  const L = 220, R = 1500, T = 170, B = 800;
  const xmax = 82, ymax = d.ymax ?? 36;
  const X = (lat: number) => L + (lat / xmax) * (R - L);
  const Y = (v: number) => B - ((v - 1) / (ymax - 1)) * (B - T);
  // кривая рисуется так, чтобы в момент названия широты линия как раз доходила до неё
  const marks = (d.marks ?? []) as { lat: number; at: number }[];
  const kf = [{ t: d.t0 ?? 0.5, v: 0 }, ...marks.map((m) => ({ t: m.at, v: m.lat })), { t: d.t1 ?? 6, v: xmax }].filter((k, i, a) => i === 0 || k.t > a[i - 1].t);
  const p = keyed(sec, kf, (x) => x) / xmax;
  const path = (kind: "len" | "area") => {
    const pts: string[] = [];
    for (let lat = 0; lat <= xmax * p; lat += 0.5) pts.push(`${X(lat).toFixed(1)},${Y(Math.min(f(lat, kind), ymax)).toFixed(1)}`);
    return "M" + pts.join(" L");
  };
  return (
    <AbsoluteFill style={{ fontFamily: FONT }}>
      <svg width={1920} height={1080} style={{ position: "absolute" }}>
        {[1, 10, 20, 30].filter((v) => v <= ymax).map((v) => (
          <g key={v}>
            <line x1={L} x2={R} y1={Y(v)} y2={Y(v)} stroke="rgba(120,160,230,0.18)" strokeWidth={2} />
            <text x={L - 18} y={Y(v) + 10} textAnchor="end" fontSize={28} fontWeight={700} fill={C.mute}>×{v}</text>
          </g>
        ))}
        {[0, 20, 40, 60, 80].map((l) => (
          <g key={l}>
            <line x1={X(l)} x2={X(l)} y1={T} y2={B} stroke="rgba(120,160,230,0.12)" strokeWidth={2} />
            <text x={X(l)} y={B + 46} textAnchor="middle" fontSize={28} fontWeight={700} fill={C.mute}>{l}°</text>
          </g>
        ))}
        <text x={(L + R) / 2} y={B + 96} textAnchor="middle" fontSize={30} fontWeight={800} fill={C.ink}>latitudine</text>
        <path d={path("len")} fill="none" stroke={C.cyan} strokeWidth={9} strokeLinecap="round" style={{ filter: `drop-shadow(0 0 10px ${C.cyan}99)` }} />
        <path d={path("area")} fill="none" stroke={C.amber} strokeWidth={11} strokeLinecap="round" style={{ filter: `drop-shadow(0 0 12px ${C.amber}99)` }} />
        {(d.marks ?? []).map((m: any, i: number) => {
          const a = tw(sec, m.at, m.at + 0.5, eo);
          if (a <= 0.01) return null;
          const v = f(m.lat, "area");
          return (
            <g key={i} opacity={a}>
              <line x1={X(m.lat)} x2={X(m.lat)} y1={Y(v)} y2={B} stroke={C.amber} strokeWidth={3} strokeDasharray="8 8" />
              <circle cx={X(m.lat)} cy={Y(v)} r={14} fill={C.amber} />
              <text x={X(m.lat) - 18} y={Y(v) - 22} textAnchor="end" fontSize={40} fontWeight={800} fill={C.ink}>×{fmtIt(v, v < 10 ? 1 : 0)}</text>
              <text x={X(m.lat)} y={B + 46} textAnchor="middle" fontSize={34} fontWeight={800} fill={C.amber}>{m.lat}°</text>
            </g>
          );
        })}
        <g transform={`translate(${R + 60},${T + 40})`}>
          <rect width={14} height={48} y={-34} fill={C.amber} rx={6} />
          <text x={34} y={0} fontSize={32} fontWeight={800} fill={C.ink}>area</text>
          <text x={34} y={36} fontSize={26} fontWeight={700} fill={C.mute}>1 / cos²φ</text>
          <rect width={14} height={48} y={106} fill={C.cyan} rx={6} />
          <text x={34} y={140} fontSize={32} fontWeight={800} fill={C.ink}>lunghezze</text>
          <text x={34} y={176} fontSize={26} fontWeight={700} fill={C.mute}>1 / cos φ</text>
        </g>
      </svg>
    </AbsoluteFill>
  );
};
