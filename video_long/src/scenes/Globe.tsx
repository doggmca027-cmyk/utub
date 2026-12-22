import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { geoEquirectangular, geoPath } from "d3-geo";
import { AbsoluteFill, continueRender, delayRender, staticFile } from "remotion";
import { C, FONT, H, SceneProps, W, clamp, keyed, tw, useSec, useWorld, mix, eo, Country } from "../kit";

/**
 * 3D-глобус на Three.js: настоящая текстура NASA Blue Marble (общественное достояние) + границы и подсветка стран.
 * Тот же меш «разворачивается» в карту Меркатора (morph 0→1) — так видно, откуда берётся искажение.
 * data: {
 *   cam: [{t, lon, lat, dist}]            ключевые кадры камеры
 *   morph?: [{t, v}]                      0 = шар, 1 = плоская карта Меркатора
 *   morph_center?: lon                    центральный меридиан плоской карты (по умолчанию 10)
 *   highlights?: [{iso3|group, color, from, to?}]   group: "AFRICA"
 *   pins?: [{lon, lat, label, at, until?, color?}]
 *   rotate?: градусов в секунду (дополнительное вращение долготы камеры)
 * }
 */
const LAT_CUT = 80;
const RAD = Math.PI / 180;
const NX = 240;
const NY = 120;

const mercY = (latDeg: number) => Math.log(Math.tan(Math.PI / 4 + (latDeg * RAD) / 2));
const MERC_SCALE = 1.0; // единиц на радиан: шар радиуса 1 ↔ плоскость шириной 2π

const spherePos = (lonDeg: number, latDeg: number, r = 1) => {
  const l = lonDeg * RAD, p = latDeg * RAD;
  return new THREE.Vector3(r * Math.cos(p) * Math.sin(l), r * Math.sin(p), r * Math.cos(p) * Math.cos(l));
};

const buildGeometry = (latCut: number, lon0: number) => {
  const nv = (NX + 1) * (NY + 1);
  const pos = new Float32Array(nv * 3), plane = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
  let k = 0;
  for (let j = 0; j <= NY; j++) {
    const lat = -latCut + (2 * latCut * j) / NY;
    for (let i = 0; i <= NX; i++) {
      const rel = -180 + (360 * i) / NX; // долгота относительно центрального меридиана
      const lon = lon0 + rel;
      const s = spherePos(rel, lat);
      pos.set([s.x, s.y, s.z], k * 3);
      plane.set([rel * RAD * MERC_SCALE, mercY(Math.max(-85, Math.min(85, lat))) * MERC_SCALE, 0], k * 3);
      uv.set([(lon + 180) / 360, (lat + 90) / 180], k * 2);
      k++;
    }
  }
  const idx: number[] = [];
  for (let j = 0; j < NY; j++)
    for (let i = 0; i < NX; i++) {
      const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("planePos", new THREE.BufferAttribute(plane, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(pos.slice(), 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
};

const VERT = `
attribute vec3 planePos;
uniform float uMorph;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vView;
void main(){
  vUv = uv;
  vec3 p = mix(position, planePos, uMorph);
  vN = normalize(normalMatrix * mix(normal, vec3(0.0,0.0,1.0), uMorph));
  vec4 mv = modelViewMatrix * vec4(p,1.0);
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `
uniform sampler2D uMap;
uniform sampler2D uOver;
uniform vec3 uLight;
uniform float uMorph;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vView;
void main(){
  vec3 base = texture2D(uMap, vUv).rgb;
  vec4 ov = texture2D(uOver, vUv);
  float lam = clamp(dot(normalize(vN), normalize(uLight)), 0.0, 1.0);
  float light = mix(0.62 + 0.70*lam, 1.12, uMorph);
  base = pow(base, vec3(0.68)) * light;
  vec3 col = mix(base, ov.rgb, ov.a);
  float rim = pow(1.0 - clamp(dot(normalize(vN), normalize(vView)), 0.0, 1.0), 3.0) * (1.0-uMorph);
  col += vec3(0.20,0.50,0.95) * rim * 0.55;
  gl_FragColor = vec4(col, 1.0);
}`;
const ATMO_VERT = `varying vec3 vN; varying vec3 vView; void main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vView=-mv.xyz; gl_Position = projectionMatrix*mv; }`;
const ATMO_FRAG = `uniform float uAlpha; varying vec3 vN; varying vec3 vView; void main(){ float i = pow(0.72 - dot(normalize(vN), normalize(vView)), 2.6); gl_FragColor = vec4(0.30,0.62,1.0, 1.0) * clamp(i,0.0,1.0) * uAlpha; }`;

type Hl = { iso3?: string; group?: string; color: string; from: number; to?: number };

const drawOverlay = (ctx: CanvasRenderingContext2D, world: Country[], hl: Hl[], sec: number, lon0: number) => {
  const cw = 2048, ch = 1024;
  ctx.clearRect(0, 0, cw, ch);
  const proj = geoEquirectangular().scale(cw / (2 * Math.PI)).translate([cw / 2, ch / 2]);
  const path = geoPath(proj, ctx);
  const feat = (c: Country) => ({ type: "MultiPolygon", coordinates: c.polys } as any);
  // заливка подсвеченных
  for (const h of hl) {
    const a = tw(sec, h.from, h.from + 0.8, eo) * (h.to != null ? 1 - tw(sec, h.to - 0.5, h.to) : 1);
    if (a <= 0.01) continue;
    ctx.globalAlpha = 0.78 * a;
    ctx.fillStyle = h.color;
    for (const c of world) {
      const hit = (h.iso3 && c.iso3 === h.iso3) || (h.group === "AFRICA" && c.continent === "Africa") || (h.group && h.group !== "AFRICA" && c.continent === h.group);
      if (!hit) continue;
      ctx.beginPath();
      path(feat(c));
      ctx.fill();
    }
  }
  // границы
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = "#CFE6FF";
  ctx.lineWidth = 1.1;
  for (const c of world) {
    ctx.beginPath();
    path(feat(c));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
};

const camAt = (d: any, sec: number, morph: number, lon0: number) => {
  const lon = keyed(sec, d.cam.map((k: any) => ({ t: k.t, v: k.lon }))) + (d.rotate ? d.rotate * sec : 0);
  const lat = keyed(sec, d.cam.map((k: any) => ({ t: k.t, v: k.lat })));
  const dist = keyed(sec, d.cam.map((k: any) => ({ t: k.t, v: k.dist })));
  const cam = new THREE.PerspectiveCamera(34, W / H, 0.05, 60);
  const relLon = lon - lon0;
  const dirS = spherePos(relLon, lat, 1);
  const planePt = new THREE.Vector3(relLon * RAD * MERC_SCALE, mercY(clamp(lat, -LAT_CUT, LAT_CUT)) * MERC_SCALE, 0);
  const posS = dirS.clone().multiplyScalar(dist);
  const posP = planePt.clone().add(new THREE.Vector3(0, 0, dist));
  cam.position.copy(posS.lerp(posP, morph));
  const target = new THREE.Vector3(0, 0, 0).lerp(planePt, morph);
  cam.up.set(0, 1, 0);
  cam.lookAt(target);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  return { cam, dirS };
};

export const Globe: React.FC<{ scene: SceneProps }> = ({ scene }) => {
  const sec = useSec();
  const d = scene.data;
  const world = useWorld();
  const lon0 = d.morph_center ?? 10;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const three = useRef<any>(null);
  const [ready, setReady] = useState(false);
  const [handle] = useState(() => delayRender("globe-init"));
  const morph = d.morph ? keyed(sec, d.morph) : 0;

  // инициализация один раз: текстура Земли, меш, оверлей
  useEffect(() => {
    if (!world || !canvasRef.current) return;
    const renderer = new THREE.WebGLRenderer({ canvas: canvasRef.current, antialias: true, preserveDrawingBuffer: true, alpha: true });
    renderer.setSize(W, H, false);
    renderer.setClearColor(0x000000, 0);
    const scn = new THREE.Scene();
    const ocv = document.createElement("canvas");
    ocv.width = 2048; ocv.height = 1024;
    const oTex = new THREE.CanvasTexture(ocv);
    oTex.wrapS = THREE.RepeatWrapping;
    oTex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      uniforms: { uMap: { value: null }, uOver: { value: oTex }, uLight: { value: new THREE.Vector3(-0.6, 0.35, 0.8) }, uMorph: { value: 0 } },
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(buildGeometry(d.morph ? LAT_CUT : 90, lon0), mat);
    scn.add(mesh);
    const atmo = new THREE.Mesh(new THREE.SphereGeometry(1.06, 96, 64), new THREE.ShaderMaterial({ vertexShader: ATMO_VERT, fragmentShader: ATMO_FRAG, uniforms: { uAlpha: { value: 1 } }, side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    scn.add(atmo);
    // звёзды
    const sp = new Float32Array(1400 * 3);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 1400; i++) {
      const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, r = 30;
      sp.set([r * Math.sqrt(1 - u * u) * Math.cos(th), r * u, r * Math.sqrt(1 - u * u) * Math.sin(th)], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
    const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xbfd8ff, size: 0.06, sizeAttenuation: true, transparent: true, opacity: 0.8 }));
    scn.add(stars);
    const h2 = delayRender("globe-texture");
    new THREE.TextureLoader().load(staticFile("tex/earth.jpg"), (tx) => {
      tx.wrapS = THREE.RepeatWrapping;
      tx.colorSpace = THREE.SRGBColorSpace;
      tx.anisotropy = 4;
      mat.uniforms.uMap.value = tx;
      three.current = { renderer, scn, mat, atmo, stars, oTex, ocv, key: "" };
      setReady(true);
      continueRender(h2);
      continueRender(handle);
    });
    return () => renderer.dispose();
  }, [world]);

  // отрисовка кадра
  useLayoutEffect(() => {
    const t = three.current;
    if (!ready || !t || !world) return;
    const hl: Hl[] = d.highlights ?? [];
    const key = hl.map((h) => Math.round(tw(sec, h.from, h.from + 0.8) * 20) + "_" + (h.to != null ? Math.round(tw(sec, h.to - 0.5, h.to) * 20) : 0)).join("|");
    if (key !== t.key) {
      t.key = key;
      drawOverlay(t.ocv.getContext("2d", { willReadFrequently: true })!, world, hl, sec, lon0);
      t.oTex.needsUpdate = true;
    }
    t.mat.uniforms.uMorph.value = morph;
    t.atmo.material.uniforms.uAlpha.value = 1 - clamp(morph * 1.6);
    t.atmo.visible = morph < 0.6;
    t.stars.visible = true;
    const { cam } = camAt(d, sec, morph, lon0);
    t.renderer.render(t.scn, cam);
  });

  // булавки (подписи) — экранные координаты из той же камеры
  const pins = useMemo(() => d.pins ?? [], [d]);
  const { cam, dirS } = camAt(d, sec, morph, lon0);
  return (
    <AbsoluteFill>
      <canvas ref={canvasRef} width={W} height={H} style={{ position: "absolute", left: 0, top: 0, width: W, height: H }} />
      <AbsoluteFill style={{ fontFamily: FONT }}>
        {pins.map((p: any, i: number) => {
          const a = tw(sec, p.at, p.at + 0.5, eo) * (p.until != null ? 1 - tw(sec, p.until - 0.4, p.until) : 1);
          if (a <= 0.01) return null;
          const rel = p.lon - lon0;
          const s = spherePos(rel, p.lat, 1.004);
          const pl = new THREE.Vector3(rel * RAD * MERC_SCALE, mercY(clamp(p.lat, -LAT_CUT, LAT_CUT)) * MERC_SCALE, 0.004);
          const wp = s.clone().lerp(pl, morph);
          const facing = morph > 0.5 ? 1 : wp.clone().normalize().dot(cam.position.clone().normalize());
          if (facing < 0.08) return null;
          const v = wp.clone().project(cam);
          const x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H;
          if (x < 120 || x > W - 260 || y < 130 || y > H - 140) return null; // подпись не должна обрезаться краем кадра
          const col = p.color || C.amber;
          return (
            <div key={i} style={{ position: "absolute", left: x, top: y, opacity: a }}>
              <div style={{ position: "absolute", left: -9, top: -9, width: 18, height: 18, borderRadius: 9, background: col, boxShadow: `0 0 0 6px ${col}55, 0 0 24px ${col}` }} />
              <div style={{ position: "absolute", left: p.dx ?? 26, top: p.dy ?? -62, background: "rgba(8,14,30,0.85)", border: `2px solid ${col}`, borderRadius: 12, padding: "6px 16px", color: C.ink, fontWeight: 800, fontSize: 30, whiteSpace: "nowrap" }}>
                {p.label}
                {p.sub ? <span style={{ color: C.mute, fontSize: 24, marginLeft: 10 }}>{p.sub}</span> : null}
              </div>
            </div>
          );
        })}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
