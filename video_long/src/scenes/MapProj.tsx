import React, { useLayoutEffect, useMemo, useRef } from "react";
import { geoCentroid, geoEqualEarthRaw, geoRotation, geoArea } from "d3-geo";
import { AbsoluteFill } from "remotion";
import { C, Country, FONT, H, SceneProps, W, clamp, eo, fmtIt, keyed, mix, tw, useSec, useWorld } from "../kit";

/**
 * Плоская карта мира с плавным переходом проекции Меркатор → Equal Earth (равновеликая), на реальных полигонах.
 * data: {
 *   cam:   [{t, lon, lat, k}]               центр и масштаб (k — пикселей на ширину мира)
 *   morph: [{t, v}]                         0 = Меркатор, 1 = Equal Earth
 *   highlights: [{iso3|group, color, from, to?}]
 *   labels: [{iso3|group, text, sub?, at, until?, color?, lon?, lat?, dx?, dy?}]
 *   tissot: {from, to?, radius, step_lon, step_lat, lat_max}   круги одинакового реального размера
 *   graticule: true
 *   drag: {iso3, color, lon:[{t,v}], lat:[{t,v}], from, to?, label?}   страна «переезжает» по карте с реальным размером
 * }
 */
const RAD = Math.PI / 180;
const LAT_DRAW = 84;
const EE_W = geoEqualEarthRaw(Math.PI, 0)[0] * 2;

const mercN = (lon: number, lat: number): [number, number] => {
  const p = clamp(lat, -LAT_DRAW, LAT_DRAW) * RAD;
  return [(lon * RAD) / (2 * Math.PI), Math.log(Math.tan(Math.PI / 4 + p / 2)) / (2 * Math.PI)];
};
const eeN = (lon: number, lat: number): [number, number] => {
  const r = geoEqualEarthRaw(lon * RAD, clamp(lat, -90, 90) * RAD);
  return [r[0] / EE_W, r[1] / EE_W];
};

type Ring = { a: Float32Array; b: Float32Array };
const mkRing = (pts: number[][]): Ring => {
  const a = new Float32Array(pts.length * 2), b = new Float32Array(pts.length * 2);
  pts.forEach((p, i) => {
    const m = mercN(p[0], p[1]), e = eeN(p[0], p[1]);
    a[i * 2] = m[0]; a[i * 2 + 1] = m[1]; b[i * 2] = e[0]; b[i * 2 + 1] = e[1];
  });
  return { a, b };
};

const shoelaceN = (arr: Float32Array) => {
  let s = 0;
  const n = arr.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    s += arr[i * 2] * arr[j * 2 + 1] - arr[j * 2] * arr[i * 2 + 1];
  }
  return Math.abs(s) / 2;
};

const matchHl = (c: Country, h: { iso3?: string; group?: string }) =>
  (h.iso3 && c.iso3 === h.iso3) || (h.group === "AFRICA" && c.continent === "Africa") || (h.group === "EUROPE" && c.continent === "Europe");

const centroidOf = (cs: Country[], h: { iso3?: string; group?: string }): [number, number] => {
  const polys = cs.filter((c) => matchHl(c, h)).flatMap((c) => c.polys);
  if (!polys.length) return [0, 0];
  const g = geoCentroid({ type: "MultiPolygon", coordinates: polys } as any);
  return [g[0], g[1]];
};

export const MapProj: React.FC<{ scene: SceneProps }> = ({ scene }) => {
  const sec = useSec();
  const d = scene.data;
  const world = useWorld();
  const cv = useRef<HTMLCanvasElement>(null);

  const rings = useMemo(() => (world ? world.map((c) => {
    const polys = c.polys.map((poly) => poly.map(mkRing));
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; // рамка по обеим проекциям (Меркатор и Equal Earth)
    for (const poly of polys) for (const r of poly) for (const arr of [r.a, r.b]) for (let i = 0; i < arr.length; i += 2) {
      if (arr[i] < x0) x0 = arr[i]; if (arr[i] > x1) x1 = arr[i];
      if (arr[i + 1] < y0) y0 = arr[i + 1]; if (arr[i + 1] > y1) y1 = arr[i + 1];
    }
    return { c, polys, bb: [x0, x1, y0, y1] as [number, number, number, number] };
  }) : []), [world]);
  const grat = useMemo(() => {
    const lines: Ring[] = [];
    for (let lat = -75; lat <= 75; lat += 15) lines.push(mkRing(Array.from({ length: 73 }, (_, i) => [-180 + i * 5, lat])));
    for (let lon = -180; lon <= 180; lon += 30) lines.push(mkRing(Array.from({ length: 65 }, (_, i) => [lon, -80 + i * 2.5])));
    return lines;
  }, []);
  const tis = useMemo(() => {
    if (!d.tissot) return [] as Ring[];
    const t = d.tissot, out: Ring[] = [];
    for (let lat = -t.lat_max; lat <= t.lat_max; lat += t.step_lat)
      for (let lon = -150; lon <= 150; lon += t.step_lon) {
        const pts: number[][] = [];
        for (let i = 0; i < 40; i++) {
          const br = (i / 40) * 2 * Math.PI, r = t.radius * RAD, la1 = lat * RAD, lo1 = lon * RAD;
          const la2 = Math.asin(Math.sin(la1) * Math.cos(r) + Math.cos(la1) * Math.sin(r) * Math.cos(br));
          const lo2 = lo1 + Math.atan2(Math.sin(br) * Math.sin(r) * Math.cos(la1), Math.cos(r) - Math.sin(la1) * Math.sin(la2));
          pts.push([lo2 / RAD, la2 / RAD]);
        }
        out.push(mkRing(pts));
      }
    return out;
  }, [d.tissot]);

  const morph = d.morph ? keyed(sec, d.morph) : 0;
  const cam = (() => {
    const lon = keyed(sec, d.cam.map((k: any) => ({ t: k.t, v: k.lon }))), lat = keyed(sec, d.cam.map((k: any) => ({ t: k.t, v: k.lat }))), k = keyed(sec, d.cam.map((q: any) => ({ t: q.t, v: q.k })));
    const m = mercN(lon, lat), e = eeN(lon, lat);
    return { cx: mix(m[0], e[0], morph), cy: mix(m[1], e[1], morph), k };
  })();
  const toScr = (nx: number, ny: number): [number, number] => [W / 2 + (nx - cam.cx) * cam.k, H / 2 - (ny - cam.cy) * cam.k];
  const lonlatScr = (lon: number, lat: number): [number, number] => {
    const m = mercN(lon, lat), e = eeN(lon, lat);
    return toScr(mix(m[0], e[0], morph), mix(m[1], e[1], morph));
  };

  // «переезжающая» страна
  const dragState = useMemo(() => {
    if (!d.drag || !world) return null;
    const polys = world.filter((c) => matchHl(c, d.drag)).flatMap((c) => c.polys);
    const cen = geoCentroid({ type: "MultiPolygon", coordinates: polys } as any);
    const trueKm2 = (geoArea({ type: "MultiPolygon", coordinates: polys } as any) * 6371.0088 ** 2);
    return { polys, cen, trueKm2 };
  }, [d.drag, world]);

  const dragLon = d.drag && dragState ? keyed(sec, d.drag.lon.map((k: any) => ({ t: k.t, v: k.v === "home" ? dragState.cen[0] : k.v }))) : 0;
  const dragLat = d.drag && dragState ? keyed(sec, d.drag.lat.map((k: any) => ({ t: k.t, v: k.v === "home" ? dragState.cen[1] : k.v }))) : 0;

  useLayoutEffect(() => {
    // willReadFrequently: программный (CPU) растр холста; без него Chrome на раннере без видеокарты растрирует через эмуляцию GPU, это в разы медленнее
    const ctx = cv.current?.getContext("2d", { willReadFrequently: true });
    if (!ctx || !world) return;
    ctx.clearRect(0, 0, W, H);
    // без временных массивов; вершины ближе 0,5 px к предыдущей не добавляют ничего видимого и пропускаются
    const sx0 = W / 2 - cam.cx * cam.k, sy0 = H / 2 + cam.cy * cam.k, kk = cam.k;
    const drawRing = (r: Ring) => {
      const A = r.a, B = r.b, n = A.length / 2;
      let lx = 1e9, ly = 1e9;
      for (let i = 0; i < n; i++) {
        const j = i * 2;
        const x = sx0 + (A[j] + (B[j] - A[j]) * morph) * kk;
        const y = sy0 - (A[j + 1] + (B[j + 1] - A[j + 1]) * morph) * kk;
        if (i === 0) { ctx.moveTo(x, y); lx = x; ly = y; continue; }
        if (Math.abs(x - lx) + Math.abs(y - ly) < 0.5 && i < n - 1) continue;
        ctx.lineTo(x, y); lx = x; ly = y;
      }
      ctx.closePath();
    };
    // «рамка» мира в Equal Earth — овал-контур при morph>0 не рисуем: страны сами показывают форму
    if (d.graticule) {
      ctx.strokeStyle = "rgba(120,160,230,0.22)";
      ctx.lineWidth = 1.2;
      for (const g of grat) {
        ctx.beginPath();
        const n = g.a.length / 2;
        for (let i = 0; i < n; i++) {
          const j = i * 2;
          const x = sx0 + (g.a[j] + (g.b[j] - g.a[j]) * morph) * kk;
          const y = sy0 - (g.a[j + 1] + (g.b[j + 1] - g.a[j + 1]) * morph) * kk;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
    // страны
    ctx.lineJoin = "round";
    for (const { c, polys, bb } of rings) {
      // страна целиком за кадром (с запасом): не рисуем; рамка охватывает обе проекции, значит любая промежуточная форма внутри неё
      const x1 = sx0 + bb[0] * kk, x2 = sx0 + bb[1] * kk, y1 = sy0 - bb[3] * kk, y2 = sy0 - bb[2] * kk;
      if (x2 < -40 || x1 > W + 40 || y2 < -40 || y1 > H + 40) continue;
      ctx.beginPath();
      for (const poly of polys) for (const r of poly) drawRing(r);
      ctx.fillStyle = C.land;
      ctx.fill("evenodd");
      let hlA = 0, hlColor = C.cyan;
      for (const h of d.highlights ?? []) {
        if (!matchHl(c, h)) continue;
        const a = tw(sec, h.from, h.from + 0.8, eo) * (h.to != null ? 1 - tw(sec, h.to - 0.5, h.to) : 1);
        if (a > hlA) { hlA = a; hlColor = h.color; }
      }
      if (hlA > 0.01) {
        ctx.globalAlpha = 0.85 * hlA;
        ctx.fillStyle = hlColor;
        ctx.fill("evenodd");
        ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = C.landLine;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
    // круги Тиссо
    if (d.tissot) {
      const a = tw(sec, d.tissot.from, d.tissot.from + 1.0, eo) * (d.tissot.to != null ? 1 - tw(sec, d.tissot.to - 0.6, d.tissot.to) : 1);
      if (a > 0.01) {
        ctx.fillStyle = `rgba(255,194,75,${0.42 * a})`;
        ctx.strokeStyle = `rgba(255,194,75,${0.95 * a})`;
        ctx.lineWidth = 2;
        for (const r of tis) {
          ctx.beginPath();
          drawRing(r);
          ctx.fill();
          ctx.stroke();
        }
      }
    }
    // переезд страны
    if (d.drag && dragState) {
      const g = d.drag;
      const a = tw(sec, g.from, g.from + 0.6, eo) * (g.to != null ? 1 - tw(sec, g.to - 0.5, g.to) : 1);
      if (a > 0.01) {
        const lon = dragLon, lat = dragLat;
        const toCentered = geoRotation([-dragState.cen[0], -dragState.cen[1]]);
        const place = geoRotation([-lon, -lat]);
        ctx.fillStyle = g.color;
        ctx.strokeStyle = "#FFFFFF";
        ctx.globalAlpha = 0.9 * a;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        for (const poly of dragState.polys)
          for (const ring of poly) {
            const pts = ring.map((p: number[]) => place.invert!(toCentered(p as [number, number])));
            const r = mkRing(pts as number[][]);
            drawRing(r);
          }
        ctx.fill("evenodd");
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  });

  // подписи (DOM — шрифт точно загружен)
  const labels = (d.labels ?? []).map((l: any, i: number) => {
    const a = tw(sec, l.at, l.at + 0.5, eo) * (l.until != null ? 1 - tw(sec, l.until - 0.4, l.until) : 1);
    if (a <= 0.01 || !world) return null;
    const [lon, lat] = l.lon != null ? [l.lon, l.lat] : centroidOf(world, l);
    const [x, y] = lonlatScr(lon, lat);
    const col = l.color || C.ink;
    return (
      <div key={i} style={{ position: "absolute", left: x + (l.dx ?? 0), top: y + (l.dy ?? 0), transform: `translate(-50%,-50%) scale(${0.85 + 0.15 * a})`, opacity: a, textAlign: "center", fontFamily: FONT }}>
        <div style={{ display: "inline-block", background: "rgba(6,11,23,0.80)", border: `2px solid ${col}`, borderRadius: 12, padding: "6px 18px", color: col, fontWeight: 800, fontSize: l.size ?? 32, whiteSpace: "nowrap" }}>
          {l.text}
          {l.sub ? <div style={{ color: C.mute, fontSize: (l.size ?? 32) * 0.72, fontWeight: 700 }}>{l.sub}</div> : null}
        </div>
      </div>
    );
  });

  // подпись «переезжающей» страны: во сколько раз она кажется больше (Меркатор) против настоящей
  let dragLabel: React.ReactNode = null;
  if (d.drag && dragState && world) {
    const g = d.drag;
    const a = tw(sec, g.from, g.from + 0.6, eo) * (g.to != null ? 1 - tw(sec, g.to - 0.5, g.to) : 1);
    const lon = dragLon, lat = dragLat;
    const toCentered = geoRotation([-dragState.cen[0], -dragState.cen[1]]);
    const place = geoRotation([-lon, -lat]);
    let app = 0;
    for (const poly of dragState.polys) {
      let s = shoelaceN(mkRing(poly[0].map((p: number[]) => place.invert!(toCentered(p as [number, number])) as number[])).a);
      for (const h of poly.slice(1)) s -= shoelaceN(mkRing(h.map((p: number[]) => place.invert!(toCentered(p as [number, number])) as number[])).a);
      app += s;
    }
    const apparentKm2 = app * (2 * Math.PI) ** 2 * 6371.0088 ** 2;
    const ratio = apparentKm2 / dragState.trueKm2;
    const [x, y] = lonlatScr(lon, lat);
    if (a > 0.01)
      dragLabel = (
        <div style={{ position: "absolute", left: x, top: y - (g.dy ?? 150), transform: "translate(-50%,-50%)", opacity: a, fontFamily: FONT, textAlign: "center" }}>
          <div style={{ background: "rgba(6,11,23,0.86)", border: `2px solid ${g.color}`, borderRadius: 14, padding: "8px 22px", color: C.ink, fontWeight: 800, fontSize: 34, whiteSpace: "nowrap" }}>
            {g.label ?? ""} <span style={{ color: g.color }}>×{fmtIt(ratio, 1)}</span>
            <div style={{ color: C.mute, fontSize: 24, fontWeight: 700 }}>lat. {fmtIt(Math.abs(lat), 0)}°{lat >= 0 ? " N" : " S"} · {fmtIt(dragState.trueKm2 / 1000, 0)} mila km² reali</div>
          </div>
        </div>
      );
  }

  return (
    <AbsoluteFill>
      <canvas ref={cv} width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }} />
      <AbsoluteFill>{labels}{dragLabel}</AbsoluteFill>
    </AbsoluteFill>
  );
};
