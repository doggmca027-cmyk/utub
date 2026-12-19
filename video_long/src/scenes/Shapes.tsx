import React, { useLayoutEffect, useMemo, useRef } from "react";
import { geoAzimuthalEqualArea, geoCentroid, geoPath } from "d3-geo";
import { AbsoluteFill } from "remotion";
import { C, FONT, Flag, H, SceneProps, W, eo, fmtIt, tw, useSec, useWorld } from "../kit";

/**
 * Формы стран в ОДНОМ реальном масштабе (равновеликая проекция с центром в каждой стране): можно честно сравнить размер.
 * data: {items:[{iso3|group, label, iso2?, color, at, value_text?}], y?}
 */
export const Shapes: React.FC<{ scene: SceneProps }> = ({ scene }) => {
  const sec = useSec();
  const d = scene.data;
  const world = useWorld();
  const cv = useRef<HTMLCanvasElement>(null);

  const lay = useMemo(() => {
    if (!world) return null;
    const items = d.items.map((it: any) => {
      const polys = world.filter((c) => (it.iso3 && c.iso3 === it.iso3) || (it.group === "AFRICA" && c.continent === "Africa")).flatMap((c) => c.polys);
      const feat: any = { type: "MultiPolygon", coordinates: polys };
      const cen = geoCentroid(feat);
      const proj0 = geoAzimuthalEqualArea().rotate([-cen[0], -cen[1]]).scale(1).translate([0, 0]);
      const b = geoPath(proj0).bounds(feat);
      return { it, feat, cen, w0: b[1][0] - b[0][0], h0: b[1][1] - b[0][1], cx0: (b[0][0] + b[1][0]) / 2, cy0: (b[0][1] + b[1][1]) / 2 };
    });
    const gap = 40, availW = 1720, availH = d.max_h ?? 520, minSlot = 330;
    const maxH = Math.max(...items.map((i: any) => i.h0));
    const slotW = (K: number) => items.reduce((a: number, b: any) => a + Math.max(b.w0 * K, minSlot), 0) + gap * (items.length - 1);
    let K = availH / maxH;
    while (slotW(K) > availW && K > 1e-6) K *= 0.97;
    let x = (W - slotW(K)) / 2;
    return items.map((e: any) => {
      const slot = Math.max(e.w0 * K, minSlot);
      const o = { ...e, K, left: x, w: slot, cxs: x + slot / 2 };
      x += slot + gap;
      return o;
    });
  }, [world, d]);

  const cy = d.y ?? 470;
  useLayoutEffect(() => {
    const ctx = cv.current?.getContext("2d", { willReadFrequently: true });
    if (!ctx || !lay) return;
    ctx.clearRect(0, 0, W, H);
    for (const e of lay) {
      const a = tw(sec, e.it.at, e.it.at + 0.9, eo);
      if (a <= 0.01) continue;
      const s = 0.9 + 0.1 * a;
      const proj = geoAzimuthalEqualArea().rotate([-e.cen[0], -e.cen[1]]).scale(e.K * s).translate([e.cxs - e.cx0 * e.K * s, cy - e.cy0 * e.K * s]);
      ctx.globalAlpha = a;
      ctx.beginPath();
      geoPath(proj, ctx)(e.feat);
      ctx.fillStyle = e.it.color;
      ctx.fill("evenodd");
      ctx.strokeStyle = "rgba(255,255,255,0.8)";
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  });

  return (
    <AbsoluteFill style={{ fontFamily: FONT }}>
      <canvas ref={cv} width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }} />
      {lay?.map((e: any, i: number) => {
        const a = tw(sec, e.it.at + 0.3, e.it.at + 1.0, eo);
        return (
          <div key={i} style={{ position: "absolute", left: e.cxs - 165, top: cy + (d.max_h ?? 520) / 2 + 40, width: 330, textAlign: "center", opacity: a, transform: `translateY(${(1 - a) * 24}px)` }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 14 }}>
              {e.it.iso2 ? <Flag iso2={e.it.iso2} w={54} /> : null}
              <div style={{ fontSize: 38, fontWeight: 800, color: C.ink }}>{e.it.label}</div>
            </div>
            {e.it.value_text ? <div style={{ marginTop: 6, fontSize: 40, fontWeight: 800, color: e.it.color }}>{e.it.value_text}</div> : null}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
