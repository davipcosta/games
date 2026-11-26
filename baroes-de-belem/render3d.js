// Barões de Belém — renderizador 3D do tabuleiro (WebGL puro, sem bibliotecas).
// Uso: const r = Render3D.criar(div, { tabuleiro: TABULEIRO, aoClicarCasa: i => {} });  (API no CONTRATO §6)
(function () {
"use strict";

/* ======================= matemática ======================= */
const PI = Math.PI, TAU = PI * 2;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
const suave = t => t * t * (3 - 2 * t);
const easeInOut = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scl = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const angDif = (a, b) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; };

function m4() { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; }
function mul(a, b) {
  const r = new Float32Array(16);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; r[i * 4 + j] = s;
  }
  return r;
}
function M(...ms) { let r = ms[0]; for (let i = 1; i < ms.length; i++) r = mul(r, ms[i]); return r; }
function T(x, y, z) { const m = m4(); m[12] = x; m[13] = y; m[14] = z; return m; }
function Tv(p) { return T(p[0], p[1], p[2]); }
function S(x, y = x, z = x) { const m = m4(); m[0] = x; m[5] = y; m[10] = z; return m; }
function RX(a) { const m = m4(), c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; }
function RY(a) { const m = m4(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; }
function RZ(a) { const m = m4(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; }
function ap(m, p) {
  const x = p[0], y = p[1], z = p[2];
  return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
}
function ap4(m, p) {
  const x = p[0], y = p[1], z = p[2];
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, (m[2] * x + m[6] * y + m[10] * z + m[14]) / w, w];
}
function persp(fovy, asp, n, f) {
  const t = 1 / Math.tan(fovy / 2), m = new Float32Array(16);
  m[0] = t / asp; m[5] = t; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = 2 * f * n / (n - f); return m;
}
function lookAt(e, t, up) {
  const z = norm(sub(e, t)), x = norm(cross(up, z)), y = cross(z, x), m = m4();
  m[0] = x[0]; m[1] = y[0]; m[2] = z[0]; m[4] = x[1]; m[5] = y[1]; m[6] = z[1]; m[8] = x[2]; m[9] = y[2]; m[10] = z[2];
  m[12] = -dot(x, e); m[13] = -dot(y, e); m[14] = -dot(z, e); return m;
}
function inv(m) {
  const a = m, o = new Float32Array(16);
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3], a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11], a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!det) return m4();
  det = 1 / det;
  o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det; o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det; o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det; o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det; o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det; o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det; o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det; o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det; o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return o;
}
// quaternions [x, y, z, w]
const qId = () => [0, 0, 0, 1];
function qAx(ax, a) { const s = Math.sin(a / 2), n = norm(ax); return [n[0] * s, n[1] * s, n[2] * s, Math.cos(a / 2)]; }
function qMul(a, b) {
  return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
}
function qSlerp(a, b, t) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  if (d < 0) { b = b.map(x => -x); d = -d; }
  if (d > 0.9995) { const r = a.map((x, i) => x + (b[i] - x) * t), l = Math.hypot(...r); return r.map(x => x / l); }
  const th = Math.acos(d), s = Math.sin(th), wa = Math.sin((1 - t) * th) / s, wb = Math.sin(t * th) / s;
  return a.map((x, i) => x * wa + b[i] * wb);
}
function qM(q) {
  const [x, y, z, w] = q, m = m4();
  m[0] = 1 - 2 * (y * y + z * z); m[1] = 2 * (x * y + w * z); m[2] = 2 * (x * z - w * y);
  m[4] = 2 * (x * y - w * z); m[5] = 1 - 2 * (x * x + z * z); m[6] = 2 * (y * z + w * x);
  m[8] = 2 * (x * z + w * y); m[9] = 2 * (y * z - w * x); m[10] = 1 - 2 * (x * x + y * y);
  return m;
}
function qBase(X, Y, Z) { // colunas da matriz de rotação -> quaternion
  const m00 = X[0], m10 = X[1], m20 = X[2], m01 = Y[0], m11 = Y[1], m21 = Y[2], m02 = Z[0], m12 = Z[1], m22 = Z[2];
  const tr = m00 + m11 + m22;
  let q;
  if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); q = [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s]; }
  else if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); q = [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
  else if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); q = [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s]; }
  else { const s = 2 * Math.sqrt(1 + m22 - m00 - m11); q = [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s]; }
  const l = Math.hypot(...q); return q.map(v => v / l);
}
// matriz que leva o eixo +Y local para a direção d
function alinharY(d) {
  d = norm(d); const y = [0, 1, 0], c = dot(y, d);
  if (c > 0.9999) return m4();
  if (c < -0.9999) return RX(PI);
  return qM(qAx(cross(y, d), Math.acos(c)));
}

/* ======================= cores ======================= */
function hex(h) {
  h = String(h || "#888").replace("#", "");
  if (h.length === 3) h = h.split("").map(c => c + c).join("");
  const n = parseInt(h, 16) || 0;
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
}
const shade = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];
const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const BRANCO = [0.97, 0.96, 0.92], PRETO = [0.05, 0.04, 0.05], OURO = [0.86, 0.68, 0.26], MADEIRA = [0.55, 0.36, 0.2];
const CREME = [0.95, 0.87, 0.7];

/* ======================= geometria ======================= */
// vértice: posição(3) normal(3) cor(3) uv(2) = 11 floats
class Geo {
  constructor() { this.d = []; }
  v(p, n, c, t) { this.d.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], t ? t[0] : 0, t ? t[1] : 0); }
  tri(a, b, c, col, ta, tb, tc) {
    let n = cross(sub(b, a), sub(c, a)); const l = len(n);
    if (l < 1e-12) return;
    n = scl(n, 1 / l);
    this.v(a, n, col, ta); this.v(b, n, col, tb); this.v(c, n, col, tc);
  }
  quad(a, b, c, d, col, uv) {
    this.tri(a, b, c, col, uv && uv[0], uv && uv[1], uv && uv[2]);
    this.tri(a, c, d, col, uv && uv[0], uv && uv[2], uv && uv[3]);
  }
}
const corDe = (col, ...a) => typeof col === "function" ? col(...a) : col;

function box(g, m, col) {
  const P = [];
  for (let i = 0; i < 8; i++) P.push(ap(m, [(i & 1) - 0.5, (i >> 1 & 1) - 0.5, (i >> 2 & 1) - 0.5]));
  const F = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]];
  F.forEach((f, k) => g.quad(P[f[0]], P[f[1]], P[f[2]], P[f[3]], corDe(col, k)));
}
function lathe(g, m, prof, seg, col, a0 = 0) {
  for (let j = 0; j < seg; j++) {
    const a = a0 + j / seg * TAU, b = a0 + (j + 1) / seg * TAU, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    for (let i = 0; i < prof.length - 1; i++) {
      const [r0, y0] = prof[i], [r1, y1] = prof[i + 1];
      const p00 = ap(m, [r0 * ca, y0, r0 * sa]), p01 = ap(m, [r0 * cb, y0, r0 * sb]);
      const p10 = ap(m, [r1 * ca, y1, r1 * sa]), p11 = ap(m, [r1 * cb, y1, r1 * sb]);
      const c = corDe(col, i, j);
      g.tri(p00, p10, p11, c); g.tri(p00, p11, p01, c);
    }
  }
}
function esfera(g, m, seg, aneis, col) {
  const prof = [];
  for (let k = 0; k <= aneis; k++) { const th = k / aneis * PI; prof.push([Math.sin(th), -Math.cos(th)]); }
  lathe(g, m, prof, seg, col);
}
function cil(g, m, seg, r0, r1, h, col) { lathe(g, m, [[0, 0], [r0, 0], [r1, h], [0, h]], seg, col); }
function triangular(pts) {
  const n = pts.length; let idx = pts.map((_, i) => i);
  let area = 0; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  if (area < 0) idx.reverse();
  const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const res = []; let guard = 0;
  while (idx.length > 3 && guard++ < 2000) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const ia = idx[(i + idx.length - 1) % idx.length], ib = idx[i], ic = idx[(i + 1) % idx.length];
      const A = pts[ia], B = pts[ib], C = pts[ic];
      if (cr(A, B, C) <= 1e-12) continue;
      let dentro = false;
      for (const k of idx) {
        if (k === ia || k === ib || k === ic) continue;
        const p = pts[k];
        if (cr(A, B, p) >= 0 && cr(B, C, p) >= 0 && cr(C, A, p) >= 0) { dentro = true; break; }
      }
      if (dentro) continue;
      res.push([ia, ib, ic]); idx.splice(i, 1); cut = true; break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) res.push(idx.slice());
  return res;
}
function extrudar(g, m, pts, prof, col, colLado) {
  const h = prof / 2, tris = triangular(pts);
  const F = pts.map(p => ap(m, [p[0], p[1], h])), B = pts.map(p => ap(m, [p[0], p[1], -h]));
  for (const [a, b, c] of tris) { g.tri(F[a], F[b], F[c], col); g.tri(B[a], B[c], B[b], col); }
  for (let i = 0; i < pts.length; i++) { const j = (i + 1) % pts.length; g.quad(F[i], B[i], B[j], F[j], colLado || col); }
}
function tubo(g, m, path, rad, seg, col, tampa = true) {
  const n = path.length, aneis = [];
  let nrm = null;
  for (let i = 0; i < n; i++) {
    const t = norm(sub(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)]));
    if (!nrm) { const ref = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; nrm = norm(cross(t, ref)); }
    else nrm = norm(sub(nrm, scl(t, dot(nrm, t))));
    const b = cross(t, nrm), r = typeof rad === "function" ? rad(i / (n - 1)) : rad, ring = [];
    for (let k = 0; k < seg; k++) { const a = k / seg * TAU; ring.push(ap(m, add(path[i], add(scl(nrm, Math.cos(a) * r), scl(b, Math.sin(a) * r))))); }
    aneis.push(ring);
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) {
    const k2 = (k + 1) % seg; g.quad(aneis[i][k], aneis[i + 1][k], aneis[i + 1][k2], aneis[i][k2], corDe(col, i, k));
  }
  if (tampa) {
    const c0 = ap(m, path[0]), c1 = ap(m, path[n - 1]);
    for (let k = 0; k < seg; k++) { const k2 = (k + 1) % seg; g.tri(c0, aneis[0][k2], aneis[0][k], corDe(col, 0, k)); g.tri(c1, aneis[n - 1][k], aneis[n - 1][k2], corDe(col, n - 2, k)); }
  }
}
function loft(g, secs, col, fechado = true, tampas = true) {
  const n = secs.length, k = secs[0].length, lim = fechado ? k : k - 1;
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < lim; j++) {
    const j2 = (j + 1) % k; g.quad(secs[i][j], secs[i + 1][j], secs[i + 1][j2], secs[i][j2], corDe(col, i, j));
  }
  if (tampas && fechado) for (const [s, ii] of [[secs[0], 0], [secs[n - 1], n - 2]]) {
    const c = s.reduce((a, p) => add(a, p), [0, 0, 0]).map(v => v / k);
    for (let j = 0; j < k; j++) g.tri(c, s[j], s[(j + 1) % k], corDe(col, ii, j));
  }
}

/* ======================= peões 3D ======================= */
const Y0 = 0.055; // topo da base
const ESC_PECA = 1.3; // escala das peças no tabuleiro

function base(g, P) {
  const D = shade(P, 0.45), topo = mixc(shade(P, 0.8), [0.2, 0.15, 0.12], 0.15);
  lathe(g, m4(), [[0, 0], [0.2, 0], [0.214, 0.01], [0.214, 0.036], [0.204, 0.05], [0.19, Y0], [0, Y0]], 24,
    i => i === 3 ? OURO : i === 5 ? topo : i === 4 ? shade(OURO, 0.8) : D);
}

const PECAS = [
  // 0 canoa
  function (g, P) {
    const L = mixc(P, BRANCO, 0.6), D = shade(P, 0.55), W = [0.6, 0.38, 0.2], Wd = [0.42, 0.25, 0.13];
    cil(g, T(0, Y0, 0), 18, 0.185, 0.185, 0.008, [0.3, 0.62, 0.78]);
    const n = 10, segs = 8, out = [], inn = [];
    for (let k = 0; k <= n; k++) {
      const t = -1 + 2 * k / n, z = t * 0.26;
      const w = 0.105 * Math.pow(Math.max(0, 1 - t * t), 0.55) + 0.005;
      const dd = 0.075 * Math.pow(Math.max(0, 1 - Math.pow(t, 4)), 0.5) + 0.01;
      const yt = 0.165 + 0.08 * Math.pow(t, 4);
      const so = [], si = [];
      for (let j = 0; j <= segs; j++) {
        const f = j / segs * PI;
        so.push([w * Math.cos(f), yt - dd * Math.sin(f), z]);
        si.push([w * 0.8 * Math.cos(f), yt - 0.01 - dd * 0.8 * Math.sin(f), z]);
      }
      out.push(so); inn.push(si);
    }
    loft(g, out, (i, j) => j === 0 || j === segs - 1 ? L : P, false);
    loft(g, inn, Wd, false);
    for (let k = 0; k < n; k++) for (const j of [0, segs]) g.quad(out[k][j], out[k + 1][j], inn[k + 1][j], inn[k][j], D);
    for (const z of [-0.09, 0.09]) box(g, M(T(0, 0.135, z), S(0.15, 0.012, 0.035)), W);
    for (const z of [-0.12, 0.12]) box(g, M(T(0, 0.075, z), S(0.08, 0.04, 0.03)), Wd);
    // remo apoiado na canoa
    const a = [0.035, 0.11, -0.15], b = [-0.03, 0.47, 0.1], d = norm(sub(b, a));
    tubo(g, m4(), [a, b], 0.011, 6, W);
    esfera(g, M(Tv(add(b, scl(d, 0.075))), alinharY(d), S(0.045, 0.09, 0.012)), 8, 5, P);
    box(g, M(Tv(a), alinharY(d), S(0.06, 0.016, 0.016)), Wd);
  },
  // 1 arara
  function (g, P) {
    const W = [0.45, 0.29, 0.16], Am = [0.98, 0.8, 0.18], D = shade(P, 0.5), Bico = [0.93, 0.89, 0.8];
    cil(g, T(0, Y0, -0.02), 7, 0.03, 0.022, 0.09, W);
    cil(g, M(T(0.14, Y0 + 0.11, -0.02), RZ(PI / 2)), 7, 0.022, 0.022, 0.28, W);
    for (const sx of [-1, 1]) esfera(g, M(T(sx * 0.03, Y0 + 0.135, 0.005), S(0.018, 0.014, 0.024)), 6, 4, [0.25, 0.25, 0.27]);
    esfera(g, M(T(0, Y0 + 0.23, 0), RX(-0.25), S(0.072, 0.115, 0.078)), 8, 6, P);
    esfera(g, M(T(0, Y0 + 0.215, 0.035), RX(-0.25), S(0.05, 0.08, 0.05)), 8, 5, shade(P, 1.12));
    esfera(g, M(T(0, Y0 + 0.355, 0.022), S(0.062)), 8, 6, P);
    for (const sx of [-1, 1]) {
      esfera(g, M(T(sx * 0.04, Y0 + 0.355, 0.05), S(0.024, 0.034, 0.03)), 6, 4, BRANCO);
      esfera(g, M(T(sx * 0.058, Y0 + 0.37, 0.05), S(0.012)), 5, 4, PRETO);
      // asa
      const asa = [[0.05, 0.06], [0.06, -0.02], [0.0, -0.12], [-0.08, -0.2], [-0.07, -0.1], [-0.03, 0.05]];
      const mA = M(T(sx * 0.07, Y0 + 0.26, 0.005), RZ(sx * 0.12), RY(-PI / 2));
      extrudar(g, mA, asa, 0.022, P, D);
      extrudar(g, M(mA, T(0, 0, sx * -0.013)), [[0.035, -0.04], [0.0, -0.12], [-0.07, -0.19], [-0.05, -0.09], [0.0, -0.03]], 0.008, Am);
      extrudar(g, M(mA, T(0, 0, sx * -0.017)), [[-0.02, -0.14], [-0.075, -0.195], [-0.065, -0.13]], 0.008, [0.18, 0.35, 0.85]);
    }
    // bico curvo
    tubo(g, m4(), [[0, Y0 + 0.365, 0.075], [0, Y0 + 0.37, 0.105], [0, Y0 + 0.35, 0.125], [0, Y0 + 0.32, 0.12]], t => 0.028 * (1 - t) + 0.005, 7, Bico);
    esfera(g, M(T(0, Y0 + 0.328, 0.088), S(0.022, 0.02, 0.024)), 6, 4, [0.2, 0.2, 0.22]);
    // cauda longa
    const mC = M(T(0, Y0 + 0.17, -0.07), RX(1.0));
    extrudar(g, mC, [[0.03, 0], [-0.03, 0], [-0.04, -0.2], [0, -0.27], [0.04, -0.2]], 0.014, P, D);
    extrudar(g, M(mC, T(0, 0, -0.01)), [[0.012, -0.05], [-0.012, -0.05], [-0.018, -0.2], [0, -0.25], [0.018, -0.2]], 0.006, [0.18, 0.35, 0.85]);
  },
  // 2 jacaré
  function (g, P) {
    const Bar = mixc(P, [0.95, 0.9, 0.62], 0.6), D = shade(P, 0.55), Am = [1, 0.85, 0.25];
    const perfil = [[-0.27, 0.008, 0.008, 0.08], [-0.2, 0.024, 0.022, 0.085], [-0.12, 0.045, 0.036, 0.093], [-0.04, 0.072, 0.052, 0.103],
      [0.03, 0.083, 0.058, 0.108], [0.09, 0.068, 0.05, 0.11], [0.125, 0.05, 0.042, 0.115], [0.155, 0.058, 0.046, 0.123],
      [0.195, 0.046, 0.032, 0.118], [0.235, 0.035, 0.022, 0.112], [0.265, 0.022, 0.016, 0.108]];
    const K = 10, xo = z => z < -0.04 ? 0.075 * Math.pow((-0.04 - z) / 0.23, 1.6) : 0;
    const secs = perfil.map(([z, w, h, yc]) => {
      const s = [];
      for (let k = 0; k < K; k++) { const a = k / K * TAU, sa = Math.sin(a); s.push([xo(z) + w * Math.cos(a), yc + h * (sa < 0 ? 0.7 * sa : sa), z]); }
      return s;
    });
    loft(g, secs, (i, j) => { const a = (j + 0.5) / K * TAU, sa = Math.sin(a); return sa < -0.3 ? Bar : sa > 0.9 ? D : P; });
    for (let z = -0.19; z <= 0.1; z += 0.036) {
      const pi = perfil.findIndex(p => p[0] >= z), p = perfil[Math.max(0, pi)];
      for (const sx of p[1] > 0.04 ? [-1, 1] : [0]) cil(g, T(xo(z) + sx * 0.024, p[3] + p[2] * 0.85, z), 4, 0.011, 0, 0.022, D);
    }
    for (const sx of [-1, 1]) {
      esfera(g, M(T(sx * 0.03, 0.166, 0.145), S(0.021)), 6, 4, P);
      esfera(g, M(T(sx * 0.034, 0.172, 0.156), S(0.012)), 6, 4, Am);
      esfera(g, M(T(sx * 0.036, 0.174, 0.166), S(0.006)), 4, 3, PRETO);
      esfera(g, M(T(sx * 0.012, 0.128, 0.258), S(0.007)), 4, 3, D);
      for (const z of [0.17, 0.195, 0.22, 0.245]) {
        const w = z < 0.2 ? 0.044 : z < 0.235 ? 0.036 : 0.026;
        cil(g, M(T(sx * w, 0.108, z), RX(PI)), 4, 0.007, 0, 0.016, BRANCO);
      }
      for (const zz of [0.065, -0.07]) {
        box(g, M(T(sx * 0.09, 0.075, zz), RZ(sx * 0.6), S(0.03, 0.06, 0.035)), P);
        box(g, M(T(sx * 0.115, Y0 + 0.01, zz + 0.012), S(0.045, 0.016, 0.045)), D);
      }
    }
  },
  // 3 tracajá
  function (g, P) {
    const Esc = shade(P, 0.72), Pele = [0.24, 0.3, 0.24], Am = [0.98, 0.84, 0.2], Borda = mixc(P, BRANCO, 0.35);
    for (const sx of [-1, 1]) for (const sz of [1, -1]) esfera(g, M(T(sx * 0.14, Y0 + 0.03, sz * 0.1), RY(sx * sz * 0.6), S(0.065, 0.016, 0.032)), 7, 4, Pele);
    tubo(g, m4(), [[0, Y0 + 0.05, 0.14], [0, Y0 + 0.07, 0.19]], 0.028, 7, Pele);
    esfera(g, M(T(0, Y0 + 0.075, 0.22), S(0.045, 0.04, 0.056)), 8, 5, Pele);
    for (const [x, y, z, r] of [[-0.02, 0.112, 0.225, 0.011], [0.02, 0.112, 0.225, 0.011], [0, 0.114, 0.205, 0.009], [-0.033, 0.095, 0.245, 0.009], [0.033, 0.095, 0.245, 0.009]])
      esfera(g, M(T(x, Y0 + y - 0.035, z), S(r)), 5, 3, Am);
    for (const sx of [-1, 1]) esfera(g, M(T(sx * 0.036, Y0 + 0.085, 0.245), S(0.008)), 4, 3, PRETO);
    cil(g, M(T(0, Y0 + 0.03, -0.19), RX(-PI / 2)), 5, 0.02, 0, 0.05, Pele);
    const mS = M(T(0, Y0 - 0.005, -0.01), S(1, 1, 1.2));
    cil(g, mS, 9, 0.168, 0.172, 0.03, Borda);
    lathe(g, mS, [[0.165, 0.03], [0.158, 0.065], [0.135, 0.105], [0.095, 0.14], [0.048, 0.157], [0, 0.162]], 9, (i, j) => (i + j) % 2 ? P : Esc, 0.3);
  },
  // 4 caranguejo
  function (g, P) {
    const L = mixc(P, BRANCO, 0.25), D = shade(P, 0.6), Ponta = [0.96, 0.9, 0.8];
    esfera(g, M(T(0, 0.15, 0), S(0.14, 0.06, 0.105)), 10, 6, P);
    esfera(g, M(T(0, 0.172, -0.006), S(0.11, 0.032, 0.08)), 10, 4, L);
    for (const sx of [-1, 1]) {
      cil(g, T(sx * 0.035, 0.18, 0.075), 5, 0.008, 0.008, 0.07, D);
      esfera(g, M(T(sx * 0.035, 0.255, 0.075), S(0.019)), 6, 4, PRETO);
      esfera(g, M(T(sx * 0.04, 0.265, 0.09), S(0.006)), 4, 3, BRANCO);
      for (const zz of [-0.075, -0.03, 0.015]) tubo(g, m4(), [[sx * 0.11, 0.14, zz], [sx * 0.21, 0.19, zz * 1.4 - 0.01], [sx * 0.27, Y0 + 0.008, zz * 1.8 - 0.02]], t => 0.014 - t * 0.006, 5, D);
      tubo(g, m4(), [[sx * 0.1, 0.15, 0.06], [sx * 0.2, 0.2, 0.1], [sx * 0.16, 0.26, 0.15]], 0.021, 6, P);
      esfera(g, M(T(sx * 0.15, 0.28, 0.19), RY(sx * 0.25), S(0.05, 0.05, 0.075)), 8, 5, L);
      const fA = [sx * 0.15 - sx * 0.01, 0.3, 0.245], fB = [sx * 0.15, 0.255, 0.245];
      cil(g, M(Tv(fA), alinharY([sx * -0.15, 0.35, 1])), 6, 0.024, 0.004, 0.085, Ponta);
      cil(g, M(Tv(fB), alinharY([sx * -0.1, -0.3, 1])), 6, 0.02, 0.004, 0.07, shade(Ponta, 0.85));
    }
  },
  // 5 macaco
  function (g, P) {
    const Cara = [0.95, 0.8, 0.6], D = shade(P, 0.6);
    esfera(g, M(T(0, 0.19, 0), S(0.095, 0.12, 0.085)), 8, 6, P);
    esfera(g, M(T(0, 0.18, 0.055), S(0.065, 0.085, 0.04)), 8, 5, Cara);
    esfera(g, M(T(0, 0.36, 0.01), S(0.083)), 9, 7, P);
    esfera(g, M(T(0, 0.34, 0.068), S(0.055, 0.042, 0.035)), 8, 5, Cara);
    for (const sx of [-1, 1]) {
      esfera(g, M(T(sx * 0.03, 0.377, 0.06), S(0.032, 0.03, 0.025)), 7, 5, Cara);
      esfera(g, M(T(sx * 0.03, 0.38, 0.083), S(0.012)), 5, 4, PRETO);
      esfera(g, M(T(sx * 0.088, 0.37, 0.0), S(0.022, 0.038, 0.036)), 6, 4, P);
      esfera(g, M(T(sx * 0.094, 0.37, 0.006), S(0.012, 0.026, 0.024)), 6, 4, Cara);
      tubo(g, m4(), [[sx * 0.075, 0.26, 0.02], [sx * 0.115, 0.2, 0.06], [sx * 0.065, 0.14, 0.1]], 0.024, 6, P);
      esfera(g, M(T(sx * 0.06, 0.135, 0.11), S(0.026, 0.02, 0.026)), 6, 4, Cara);
      tubo(g, m4(), [[sx * 0.05, 0.11, 0.02], [sx * 0.09, 0.12, 0.1], [sx * 0.06, Y0 + 0.02, 0.13]], 0.03, 6, P);
      esfera(g, M(T(sx * 0.06, Y0 + 0.012, 0.15), S(0.028, 0.014, 0.036)), 6, 4, Cara);
    }
    esfera(g, M(T(0, 0.345, 0.104), S(0.012, 0.008, 0.006)), 5, 3, D);
    tubo(g, m4(), [[0, 0.1, -0.07], [0, 0.1, -0.16], [0, 0.17, -0.22], [0, 0.29, -0.22], [0, 0.38, -0.17], [0, 0.4, -0.11], [0, 0.36, -0.08], [0, 0.32, -0.1], [0, 0.33, -0.135]],
      t => 0.018 - t * 0.006, 6, P);
  },
  // 6 peixe filhote (bagre saltando da água)
  function (g, P) {
    const Bar = [0.94, 0.92, 0.86], D = shade(P, 0.6), Agua = [0.42, 0.76, 0.9], Gota = [0.78, 0.94, 1];
    cil(g, T(0, Y0, 0), 16, 0.175, 0.16, 0.014, Agua);
    for (let k = 0; k < 9; k++) {
      const a = k / 9 * TAU + 0.3, r = 0.12 + (k % 3) * 0.02;
      esfera(g, M(T(Math.cos(a) * r, Y0 + 0.02 + (k % 2) * 0.03, Math.sin(a) * r), S(0.018 + (k % 3) * 0.006)), 5, 3, Gota);
    }
    cil(g, T(0, Y0, -0.14), 7, 0.06, 0.025, 0.07, Gota);
    const B = [[0, 0.1, -0.15], [0, 0.31, -0.18], [0, 0.46, 0.0], [0, 0.37, 0.17]];
    const bz = (s, i) => { const u = 1 - s; return u * u * u * B[0][i] + 3 * u * u * s * B[1][i] + 3 * u * s * s * B[2][i] + s * s * s * B[3][i]; };
    const pt = s => [0, bz(s, 1), bz(s, 2)];
    const tg = s => norm(sub(pt(Math.min(1, s + 0.01)), pt(Math.max(0, s - 0.01))));
    const X = [1, 0, 0], N = 12, K = 10, secs = [], quadro = [];
    for (let i = 0; i <= N; i++) {
      const s = i / N, c = pt(s), t = tg(s), n = [0, t[2], -t[1]];
      const r = Math.max(0.012, 0.085 * Math.pow(Math.sin(PI * (0.08 + 0.84 * s)), 0.7) * (0.6 + 0.4 * s));
      const wx = r * (1 + 0.45 * s), hy = r * (1 - 0.2 * s), sec = [];
      for (let k = 0; k < K; k++) { const a = k / K * TAU; sec.push(add(c, add(scl(X, wx * Math.cos(a)), scl(n, hy * Math.sin(a))))); }
      secs.push(sec); quadro.push({ c, t, n, wx, hy });
    }
    loft(g, secs, (i, j) => { const sa = Math.sin((j + 0.5) / K * TAU); return sa > 0.55 ? D : sa < -0.3 ? Bar : P; });
    const base3 = (f, x, y, z) => { const m = m4(); m[0] = x[0]; m[1] = x[1]; m[2] = x[2]; m[4] = y[0]; m[5] = y[1]; m[6] = y[2]; m[8] = z[0]; m[9] = z[1]; m[10] = z[2]; m[12] = f[0]; m[13] = f[1]; m[14] = f[2]; return m; };
    const q0 = quadro[0];
    extrudar(g, base3(q0.c, scl(q0.t, -1), q0.n, X), [[-0.01, 0.015], [0.1, 0.09], [0.065, 0], [0.1, -0.09], [-0.01, -0.015]], 0.012, D);
    const qd = quadro[7];
    extrudar(g, base3(add(qd.c, scl(qd.n, qd.hy * 0.8)), qd.t, qd.n, X), [[-0.05, 0], [0.035, 0], [-0.03, 0.065]], 0.01, D);
    const qp = quadro[10];
    for (const sx of [-1, 1]) {
      extrudar(g, M(base3(add(qp.c, add(scl(X, sx * qp.wx * 0.8), scl(qp.n, -qp.hy * 0.5))), qp.t, X, qp.n), RX(sx * 0.6)), [[0.0, 0], [-0.07, sx * 0.05], [-0.05, 0]], 0.008, D);
      const qe = quadro[11], e = add(qe.c, add(scl(X, sx * qe.wx * 0.78), scl(qe.n, qe.hy * 0.35)));
      esfera(g, M(Tv(e), S(0.015)), 6, 4, BRANCO);
      esfera(g, M(Tv(add(e, [sx * 0.008, 0, 0.004])), S(0.009)), 5, 3, PRETO);
      const bo = add(quadro[12].c, add(scl(X, sx * 0.02), scl(quadro[12].n, -0.008)));
      tubo(g, m4(), [bo, add(bo, [sx * 0.07, 0.0, -0.02]), add(bo, [sx * 0.12, -0.05, -0.08]), add(bo, [sx * 0.13, -0.11, -0.13])], 0.006, 4, [0.18, 0.16, 0.16]);
      tubo(g, m4(), [bo, add(bo, [sx * 0.02, -0.045, 0.0]), add(bo, [sx * 0.03, -0.08, -0.015])], 0.005, 4, [0.18, 0.16, 0.16]);
    }
  },
  // 7 flor (hibisco)
  function (g, P) {
    const Verde = [0.2, 0.55, 0.25], Folha = [0.27, 0.64, 0.3], Mancha = mixc(shade(P, 0.45), [0.5, 0.05, 0.15], 0.4), Am = [0.98, 0.84, 0.25];
    tubo(g, m4(), [[0, Y0, 0], [0.012, 0.16, -0.012], [0, 0.31, 0.02]], 0.017, 6, Verde);
    const folha = []; for (let k = 0; k <= 8; k++) { const t = k / 8; folha.push([t * 0.15, 0.035 * Math.sin(PI * t)]); }
    for (let k = 8; k >= 0; k--) { const t = k / 8; folha.push([t * 0.15, -0.035 * Math.sin(PI * t)]); }
    folha.pop(); folha.shift();
    extrudar(g, M(T(0.008, 0.13, 0), RY(0.4), RZ(0.45), RX(0.4)), folha, 0.008, Folha);
    extrudar(g, M(T(-0.008, 0.19, 0), RY(PI + 0.5), RZ(0.35), RX(-0.4)), folha, 0.008, Folha);
    const C = [0, 0.32, 0.03], inc = 0.35, eixo = [0, Math.cos(inc), Math.sin(inc)];
    cil(g, M(Tv(C), RX(inc), T(0, -0.045, 0)), 6, 0.016, 0.034, 0.05, Verde);
    const petala = [], mancha = [];
    const wf = t => 0.06 * Math.pow(Math.sin(PI * Math.pow(t, 0.7)), 0.6);
    for (let k = 0; k <= 10; k++) { const t = k / 10; petala.push([wf(t), t * 0.15]); mancha.push([wf(t) * 0.55, t * 0.06]); }
    for (let k = 9; k >= 1; k--) { const t = k / 10; petala.push([-wf(t), t * 0.15]); mancha.push([-wf(t) * 0.55, t * 0.06]); }
    for (let k = 0; k < 5; k++) {
      const mp = M(Tv(C), RX(inc), RY(k * TAU / 5 + 0.3), RX(1.0));
      extrudar(g, mp, petala, 0.01, P, shade(P, 0.8));
      extrudar(g, M(mp, T(0, 0.004, -0.007)), mancha, 0.003, Mancha);
    }
    const ponta = add(C, add(scl(eixo, 0.13), [0, 0, 0.02]));
    tubo(g, m4(), [C, add(C, scl(eixo, 0.07)), ponta], 0.008, 5, Am);
    for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; esfera(g, M(Tv(add(ponta, [Math.cos(a) * 0.014, 0.004, Math.sin(a) * 0.014])), S(0.009)), 4, 3, k % 2 ? Am : [0.85, 0.15, 0.15]); }
  },
];

function geoPeca(tipo, cor) {
  const g = new Geo(), P = hex(cor);
  base(g, P);
  (PECAS[tipo] || PECAS[0])(g, P);
  return g;
}

function geoCasa() {
  const g = new Geo();
  box(g, M(T(0, 0.055, 0), S(0.14, 0.11, 0.12)), [0.96, 0.92, 0.8]);
  extrudar(g, T(0, 0.106, 0), [[-0.088, 0], [0.088, 0], [0, 0.075]], 0.145, [0.17, 0.62, 0.3], [0.13, 0.5, 0.24]);
  box(g, M(T(-0.02, 0.032, 0.061), S(0.036, 0.062, 0.006)), [0.12, 0.4, 0.22]);
  box(g, M(T(0.038, 0.066, 0.061), S(0.03, 0.028, 0.006)), [0.62, 0.84, 0.94]);
  box(g, M(T(0.042, 0.16, -0.025), S(0.022, 0.05, 0.022)), [0.7, 0.34, 0.24]);
  return g;
}
function geoHotel() {
  const g = new Geo(), J = [1, 0.9, 0.62];
  box(g, M(T(0, 0.1, 0), S(0.36, 0.2, 0.17)), [0.8, 0.17, 0.16]);
  extrudar(g, T(0, 0.198, 0), [[-0.19, 0], [0.19, 0], [0.13, 0.075], [-0.13, 0.075]], 0.19, [0.55, 0.1, 0.1], [0.45, 0.08, 0.08]);
  for (const x of [-0.12, -0.04, 0.04, 0.12]) for (const y of [0.075, 0.145]) {
    if (y < 0.1 && Math.abs(x) < 0.05) continue;
    box(g, M(T(x, y, 0.086), S(0.04, 0.036, 0.006)), J);
    box(g, M(T(0.181, y, x * 0.6), S(0.006, 0.036, 0.034)), J);
    box(g, M(T(-0.181, y, x * 0.6), S(0.006, 0.036, 0.034)), J);
  }
  box(g, M(T(0, 0.04, 0.086), S(0.06, 0.08, 0.008)), [0.35, 0.07, 0.07]);
  box(g, M(T(0, 0.24, 0.09), RX(-0.3), S(0.15, 0.04, 0.01)), OURO);
  return g;
}

// cubo de cantos arredondados (dado) com UV por face num atlas 4x2
function geoDado(h, r) {
  const g = new Geo(), k = r / h;
  const vals = [-1, -1 + k * 0.25, -1 + k * 0.6, -1 + k, 1 - k, 1 - k * 0.6, 1 - k * 0.25, 1];
  // face: [normal, eixoU, eixoV, valor]
  const faces = [[[0, 1, 0], [1, 0, 0], [0, 0, 1], 1], [[0, -1, 0], [1, 0, 0], [0, 0, -1], 6], [[1, 0, 0], [0, 0, -1], [0, -1, 0], 2],
    [[-1, 0, 0], [0, 0, 1], [0, -1, 0], 5], [[0, 0, 1], [1, 0, 0], [0, -1, 0], 3], [[0, 0, -1], [-1, 0, 0], [0, -1, 0], 4]];
  const inner = h - r;
  for (const [n, U, V, val] of faces) {
    const tx = (val - 1) % 4, ty = (val - 1) >> 2;
    const P = (s, t) => {
      const p = add(scl(n, h), add(scl(U, s * h), scl(V, t * h)));
      const c = [clamp(p[0], -inner, inner), clamp(p[1], -inner, inner), clamp(p[2], -inner, inner)];
      let d = sub(p, c); if (len(d) < 1e-9) d = n.slice();
      d = norm(d);
      return { p: add(c, scl(d, r)), n: d, uv: [(tx + 0.04 + 0.92 * (s + 1) / 2) / 4, (ty + 0.04 + 0.92 * (t + 1) / 2) / 2] };
    };
    for (let i = 0; i < vals.length - 1; i++) for (let j = 0; j < vals.length - 1; j++) {
      const a = P(vals[i], vals[j]), b = P(vals[i + 1], vals[j]), c = P(vals[i + 1], vals[j + 1]), d = P(vals[i], vals[j + 1]);
      for (const q of [a, b, c, a, c, d]) g.v(q.p, q.n, [1, 1, 1], q.uv);
    }
  }
  return g;
}
// orientação que deixa a face v para cima
const FACE_Q = { 1: qId(), 6: qAx([1, 0, 0], PI), 2: qAx([0, 0, 1], PI / 2), 5: qAx([0, 0, 1], -PI / 2), 3: qAx([1, 0, 0], -PI / 2), 4: qAx([1, 0, 0], PI / 2) };

function geoCarta() {
  const hw = CARTA_W / 2, hd = CARTA_D / 2, e = CARTA_E / 2, r = 0.09, pts = [];
  for (const [cx, cz, a0] of [[hw - r, hd - r, 0], [-hw + r, hd - r, PI / 2], [-hw + r, -hd + r, PI], [hw - r, -hd + r, PI * 1.5]])
    for (let k = 0; k <= 5; k++) { const a = a0 + k / 5 * PI / 2; pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
  const tris = triangular(pts), frente = new Geo(), verso = new Geo(), borda = new Geo();
  const uv = (p, esp) => [esp ? 0.5 - p[0] / CARTA_W : 0.5 + p[0] / CARTA_W, 0.5 + p[1] / CARTA_D];
  for (const [a, b, c] of tris) {
    const A = pts[a], B = pts[b], C = pts[c];
    frente.tri([A[0], e, A[1]], [B[0], e, B[1]], [C[0], e, C[1]], [1, 1, 1], uv(A), uv(B), uv(C));
    verso.tri([A[0], -e, A[1]], [B[0], -e, B[1]], [C[0], -e, C[1]], [1, 1, 1], uv(A, 1), uv(B, 1), uv(C, 1));
  }
  for (let i = 0; i < pts.length; i++) { const A = pts[i], B = pts[(i + 1) % pts.length]; borda.quad([A[0], e, A[1]], [B[0], e, B[1]], [B[0], -e, B[1]], [A[0], -e, A[1]], [0.93, 0.9, 0.8]); }
  return { frente, verso, borda, pts };
}

/* ======================= geometria do tabuleiro ======================= */
const CH = 1.6, CWc = 1, HALF = CH + 4.5 * CWc; // 6.1
const PH = 6.62, PL = PH * 2, ESP_PLACA = 0.34;
const CARTA_W = 1.9, CARTA_D = 1.2, CARTA_E = 0.016;
const DECKS = { mare: { x: -2.2, z: -3.0, rot: 0.04 }, arraial: { x: 2.2, z: -3.0, rot: -0.04 } };
const DADO_H = 0.2, DADO_R = 0.05;

function celula(i) {
  let cx, cz, ang, w = CWc, h = CH, lado = Math.floor(i / 10);
  if (i === 0) { cx = HALF - CH / 2; cz = HALF - CH / 2; ang = 0; w = CH; }
  else if (i < 10) { cx = HALF - CH - (i - 0.5) * CWc; cz = HALF - CH / 2; ang = 0; }
  else if (i === 10) { cx = -HALF + CH / 2; cz = HALF - CH / 2; ang = 0; w = CH; }
  else if (i < 20) { cx = -HALF + CH / 2; cz = HALF - CH - (i - 10.5) * CWc; ang = PI / 2; }
  else if (i === 20) { cx = -HALF + CH / 2; cz = -HALF + CH / 2; ang = PI; w = CH; }
  else if (i < 30) { cx = -HALF + CH + (i - 20.5) * CWc; cz = -HALF + CH / 2; ang = PI; }
  else if (i === 30) { cx = HALF - CH / 2; cz = -HALF + CH / 2; ang = PI; w = CH; }
  else { cx = HALF - CH / 2; cz = -HALF + CH + (i - 30.5) * CWc; ang = -PI / 2; }
  const angLado = [0, PI / 2, PI, -PI / 2][lado];
  return { cx, cz, ang, w, h, canto: i % 10 === 0, right: [Math.cos(ang), Math.sin(ang)], out: [-Math.sin(ang), Math.cos(ang)], angLado };
}
const CEL = Array.from({ length: 40 }, (_, i) => celula(i));
function local(i, u, v, y = 0) { const c = CEL[i]; return [c.cx + c.right[0] * u + c.out[0] * v, y, c.cz + c.right[1] * u + c.out[1] * v]; }
function casaEm(x, z) {
  const ax = Math.abs(x), az = Math.abs(z);
  if (ax > HALF || az > HALF) return null;
  const inn = HALF - CH;
  if (ax <= inn && az <= inn) return null;
  if (z > inn) { if (x > inn) return 0; if (x < -inn) return 10; return 1 + Math.floor((inn - x) / CWc); }
  if (z < -inn) { if (x < -inn) return 20; if (x > inn) return 30; return 21 + Math.floor((x + inn) / CWc); }
  if (x < -inn) return 11 + Math.floor((inn - z) / CWc);
  return 31 + Math.floor((z + inn) / CWc);
}

/* ======================= texturas (canvas 2D) ======================= */
// Fontes: Fraunces e Barlow Condensed vêm de fontes/fontes.css (pasta do jogo); Inter de /ui/ui.css. As texturas
// são redesenhadas quando as fontes terminam de carregar (ver esperarFontes).
const F_COND = '"Barlow Condensed","DejaVu Sans Condensed","Roboto Condensed","Arial Narrow","Liberation Sans Narrow",sans-serif';
const F_SANS = 'Inter,"DejaVu Sans","Noto Sans",Roboto,"Segoe UI",Arial,sans-serif';
const F_SERIF = 'Fraunces,Georgia,"DejaVu Serif","Noto Serif","Times New Roman",serif';
const FONTES = ['700 40px "Barlow Condensed"', '600 40px "Barlow Condensed"', "800 40px Fraunces", "italic 600 40px Fraunces", "700 40px Inter"];
function fontesProntas() { try { return !document.fonts || FONTES.every(f => document.fonts.check(f)); } catch (e) { return true; } }
function esperarFontes() {
  if (!document.fonts || !document.fonts.load) return Promise.resolve(false);
  return Promise.all(FONTES.map(f => document.fonts.load(f).catch(() => []))).then(l => l.some(x => x && x.length));
}
// Ícones vetoriais (Lucide, via /ui/icones.js + icones-extra.js) centrados em (cx, cy). Sem o kit, não desenha nada.
function icone2d(c, nome, cx, cy, tam, o) {
  o = o || {};
  const I = window.Icones;
  if (!nome || !I || !I.tem || !I.tem(nome)) return false;
  const x = cx - tam / 2, y = cy - tam / 2;
  if (o.relevo) I.desenhar(c, nome, x + tam * 0.025, y + tam * 0.035, tam, { cor: o.relevo, traco: o.traco || 2 });
  return I.desenhar(c, nome, x, y, tam, { cor: o.cor || "#2a1a12", traco: o.traco || 2 });
}
const rgbCss = (c, a) => `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${a == null ? 1 : a})`;
const misturar = (h1, h2, t, a) => rgbCss(mixc(hex(h1), hex(h2), t), a);
let semente = 1;
const rnd = () => { semente = (semente * 16807) % 2147483647; return (semente - 1) / 2147483646; };

function quebrar(c, txt, maxW) {
  const ps = String(txt).split(/\s+/).filter(Boolean), ls = []; let cur = "";
  for (const p of ps) { const t = cur ? cur + " " + p : p; if (!cur || c.measureText(t).width <= maxW) cur = t; else { ls.push(cur); cur = p; } }
  if (cur) ls.push(cur);
  return ls;
}
function caber(c, textos, maxW, maxL, pxMax, pxMin, peso, fam) {
  for (const s of textos) for (let px = pxMax; px >= pxMin; px -= Math.max(1, pxMax * 0.04)) {
    c.font = `${peso} ${px}px ${fam}`;
    const ls = quebrar(c, s, maxW);
    if (ls.length <= maxL && ls.every(l => c.measureText(l).width <= maxW)) return { px, ls };
  }
  const s = textos[textos.length - 1]; c.font = `${peso} ${pxMin}px ${fam}`;
  return { px: pxMin, ls: quebrar(c, s, maxW).slice(0, maxL) };
}
function linhas(c, ls, x, y, px, entre = 1.08) {
  const y0 = y - (ls.length - 1) * px * entre / 2;
  ls.forEach((l, k) => c.fillText(l, x, y0 + k * px * entre));
}
function rrect(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function bandeirinhas(c, x0, x1, y, tam, cores) {
  c.strokeStyle = "rgba(60,30,20,.7)"; c.lineWidth = Math.max(1, tam * 0.06);
  const n = Math.max(3, Math.round((x1 - x0) / (tam * 0.9))), dx = (x1 - x0) / n;
  c.beginPath(); c.moveTo(x0, y);
  for (let k = 0; k <= n; k++) c.lineTo(x0 + k * dx, y + Math.sin(k / n * PI) * tam * 0.25);
  c.stroke();
  for (let k = 0; k < n; k++) {
    const xa = x0 + k * dx + dx * 0.12, xb = x0 + (k + 1) * dx - dx * 0.12;
    const ya = y + Math.sin((k + 0.12) / n * PI) * tam * 0.25, yb = y + Math.sin((k + 0.88) / n * PI) * tam * 0.25;
    c.fillStyle = cores[k % cores.length];
    c.beginPath(); c.moveTo(xa, ya); c.lineTo(xb, yb); c.lineTo((xa + xb) / 2, (ya + yb) / 2 + tam * 0.7); c.closePath(); c.fill();
  }
}
function ondas(c, x0, x1, y, amp, comp, n, esp) {
  for (let k = 0; k < n; k++) {
    c.beginPath();
    for (let x = x0; x <= x1; x += comp / 12) { const yy = y + k * esp + Math.sin((x - x0) / comp * TAU + k * 1.3) * amp; x === x0 ? c.moveTo(x, yy) : c.lineTo(x, yy); }
    c.stroke();
  }
}
function palmeira(c, x, yb, h, incl, cor, cacho) {
  c.strokeStyle = cor; c.fillStyle = cor; c.lineCap = "round";
  const tx = x + incl * h, ty = yb - h;
  c.lineWidth = h * 0.035;
  c.beginPath(); c.moveTo(x, yb); c.quadraticCurveTo(x + incl * h * 0.2, yb - h * 0.6, tx, ty); c.stroke();
  for (let k = 0; k < 9; k++) {
    const a = -PI / 2 + (k - 4) * 0.42 + incl, L = h * (0.45 + (k % 2) * 0.08);
    const ex = tx + Math.cos(a) * L, ey = ty + Math.sin(a) * L * 0.75 + L * 0.35 * Math.abs(Math.cos(a));
    c.lineWidth = h * 0.018;
    c.beginPath(); c.moveTo(tx, ty); c.quadraticCurveTo(tx + Math.cos(a) * L * 0.5, ty + Math.sin(a) * L * 0.5 - L * 0.12, ex, ey); c.stroke();
    for (let f = 1; f <= 6; f++) {
      const t = f / 7, px = lerp(tx, ex, t), py = lerp(ty, ey, t) - Math.sin(t * PI) * L * 0.1;
      c.lineWidth = h * 0.01;
      c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(a + 1.2) * L * 0.18, py + Math.sin(a + 1.2) * L * 0.18 + L * 0.08); c.stroke();
      c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(a - 1.2) * L * 0.18, py + Math.sin(a - 1.2) * L * 0.18 + L * 0.08); c.stroke();
    }
  }
  if (cacho) { c.fillStyle = cacho; for (let k = 0; k < 14; k++) { c.beginPath(); c.arc(tx + (rnd() - 0.5) * h * 0.1, ty + h * 0.04 + rnd() * h * 0.1, h * 0.014, 0, TAU); c.fill(); } }
}

function desenharTabuleiro(TAB, tam) {
  const cv = document.createElement("canvas"); cv.width = cv.height = tam;
  const c = cv.getContext("2d");
  const P = tam / PL, X = x => (x + PH) * P, Z = z => (z + PH) * P, U = u => u * P;
  const ESP = TAB.ESPACOS, GR = TAB.GRUPOS;
  semente = 7;
  c.textAlign = "center"; c.textBaseline = "middle";
  // moldura laqueada (açaí) com veios
  let g = c.createLinearGradient(0, 0, tam, tam);
  g.addColorStop(0, "#3d1631"); g.addColorStop(0.5, "#4b1c3b"); g.addColorStop(1, "#33122a");
  c.fillStyle = g; c.fillRect(0, 0, tam, tam);
  c.lineWidth = Math.max(1, U(0.006));
  for (let k = 0; k < 160; k++) {
    c.strokeStyle = `rgba(${rnd() < 0.5 ? "20,5,15" : "120,60,90"},${0.08 + rnd() * 0.12})`;
    const y = rnd() * tam; c.beginPath(); c.moveTo(0, y);
    for (let x = 0; x <= tam; x += tam / 20) c.lineTo(x, y + Math.sin(x / tam * 9 + k) * U(0.05));
    c.stroke();
  }
  c.strokeStyle = "#d9b45a"; c.lineWidth = U(0.03);
  c.strokeRect(X(-HALF - 0.1), Z(-HALF - 0.1), U(2 * HALF + 0.2), U(2 * HALF + 0.2));
  c.lineWidth = U(0.01); c.strokeRect(X(-HALF - 0.17), Z(-HALF - 0.17), U(2 * HALF + 0.34), U(2 * HALF + 0.34));
  // letreiro na moldura (cada lado virado para fora)
  for (let s = 0; s < 4; s++) {
    c.save(); c.translate(X(0), Z(0)); c.rotate(s * PI / 2); c.translate(0, U(HALF + 0.26));
    c.fillStyle = "#e7c56d"; c.font = `bold ${U(0.13)}px ${F_SERIF}`;
    const txt = "B A R Õ E S   D E   B E L É M"; c.fillText(txt, 0, 0);
    const w = c.measureText(txt).width;
    for (const sx of [-1, 1]) { c.save(); c.translate(sx * (w / 2 + U(0.25)), 0); c.rotate(PI / 4); c.fillRect(-U(0.035), -U(0.035), U(0.07), U(0.07)); c.restore(); }
    c.restore();
  }
  // papel das casas
  c.fillStyle = "#f4ead2"; c.fillRect(X(-HALF), Z(-HALF), U(2 * HALF), U(2 * HALF));
  for (let k = 0; k < 2500; k++) { c.fillStyle = `rgba(${rnd() < 0.5 ? "120,90,50" : "255,255,240"},${0.05 + rnd() * 0.08})`; const r = U(0.01 + rnd() * 0.02); c.fillRect(X(-HALF) + rnd() * U(2 * HALF), Z(-HALF) + rnd() * U(2 * HALF), r, r); }

  for (let i = 0; i < 40; i++) {
    const e = ESP[i], ce = CEL[i], w = U(ce.w), h = U(ce.h);
    c.save(); c.translate(X(ce.cx), Z(ce.cz)); c.rotate(ce.ang);
    const y = v => U(v); // coordenada local (v positivo = para fora)
    c.textAlign = "center"; c.textBaseline = "middle";
    const preco = (v, yy) => { c.fillStyle = "#2a1a12"; c.font = `bold ${U(0.15)}px ${F_COND}`; c.fillText("R$ " + v, 0, y(yy)); };
    const icone = (ic, yy, px, cor, traco) => icone2d(c, ic, 0, y(yy), U(px), { cor, traco: traco || 1.9, relevo: "rgba(255,250,236,.6)" });
    if (e.tipo === "rua") {
      const cor = GR[e.grupo].cor;
      c.fillStyle = cor; c.fillRect(-w / 2, -h / 2, w, U(0.34));
      g = c.createLinearGradient(0, -h / 2, 0, -h / 2 + U(0.34));
      g.addColorStop(0, "rgba(255,255,255,.35)"); g.addColorStop(0.5, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(0,0,0,.18)");
      c.fillStyle = g; c.fillRect(-w / 2, -h / 2, w, U(0.34));
      c.fillStyle = "rgba(40,20,10,.85)"; c.fillRect(-w / 2, -h / 2 + U(0.34), w, U(0.014));
      const r = caber(c, [e.nome, e.curto], U(0.9), 2, U(0.165), U(0.12), "bold", F_COND);
      c.fillStyle = "#24160f"; c.font = `bold ${r.px}px ${F_COND}`; linhas(c, r.ls, 0, y(-0.26), r.px);
      // medalhão com o ícone do lugar, na cor do grupo
      c.beginPath(); c.arc(0, y(0.17), U(0.245), 0, TAU);
      c.fillStyle = misturar(cor, "#f4ead2", 0.8); c.fill();
      c.lineWidth = U(0.014); c.strokeStyle = misturar(cor, "#2a1a12", 0.2, 0.8); c.stroke();
      c.beginPath(); c.arc(0, y(0.17), U(0.205), 0, TAU); c.lineWidth = U(0.005); c.strokeStyle = misturar(cor, "#f4ead2", 0.3, 0.6); c.stroke();
      icone(e.ic, 0.17, 0.27, misturar(cor, "#24160f", 0.55), 2);
      preco(e.preco, 0.58);
    } else if (e.tipo === "transporte" || e.tipo === "servico") {
      const r = caber(c, [e.nome, e.curto], U(0.9), 2, U(0.15), U(0.11), "bold", F_COND);
      c.fillStyle = "#24160f"; c.font = `bold ${r.px}px ${F_COND}`; linhas(c, r.ls, 0, y(-0.52), r.px);
      c.fillStyle = e.tipo === "servico" ? "rgba(70,130,190,.13)" : "rgba(40,120,90,.13)";
      c.beginPath(); c.arc(0, y(0.08), U(0.34), 0, TAU); c.fill();
      icone(e.ic, 0.08, 0.4, e.tipo === "servico" ? "#5b4714" : "#1b4f5e", 1.8);
      preco(e.preco, 0.58);
    } else if (e.tipo === "mare") {
      c.fillStyle = "#d8efee"; c.fillRect(-w / 2, -h / 2, w, h);
      c.strokeStyle = "rgba(20,120,130,.45)"; c.lineWidth = U(0.025); ondas(c, -w / 2, w / 2, y(0.42), U(0.04), U(0.35), 3, U(0.1));
      c.fillStyle = "#0f6f78"; c.font = `bold ${U(0.22)}px ${F_SERIF}`; c.fillText("MARÉ", 0, y(-0.5));
      icone(e.ic, 0.0, 0.42, "#0f6f78", 1.9);
      c.fillStyle = "#145a60"; c.font = `bold ${U(0.1)}px ${F_COND}`; c.fillText("tire uma carta", 0, y(0.68));
    } else if (e.tipo === "arraial") {
      c.fillStyle = "#fbe3c4"; c.fillRect(-w / 2, -h / 2, w, h);
      bandeirinhas(c, -w / 2, w / 2, y(-0.72), U(0.13), ["#e23b3b", "#2f9ad6", "#f2c12e", "#33a853", "#e86fb0"]);
      c.fillStyle = "#c8501a"; c.font = `bold ${U(0.19)}px ${F_SERIF}`; c.fillText("ARRAIAL", 0, y(-0.36));
      icone(e.ic, 0.12, 0.4, "#c0501a", 1.9);
      c.fillStyle = "#8a3a12"; c.font = `bold ${U(0.1)}px ${F_COND}`; c.fillText("tire uma carta", 0, y(0.62));
    } else if (e.tipo === "imposto") {
      const r = caber(c, [e.nome], U(0.9), 2, U(0.15), U(0.11), "bold", F_COND);
      c.fillStyle = "#24160f"; c.font = `bold ${r.px}px ${F_COND}`; linhas(c, r.ls, 0, y(-0.5), r.px);
      icone(e.ic, 0.06, 0.4, "#7a1f1f", 1.9);
      c.fillStyle = "#7a1f1f"; c.font = `bold ${U(0.12)}px ${F_COND}`; c.fillText("Pague", 0, y(0.44));
      preco(e.valor, 0.6);
    } else if (e.tipo === "partida") {
      g = c.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, "#f8e7a6"); g.addColorStop(1, "#efc95f");
      c.fillStyle = g; c.fillRect(-w / 2, -h / 2, w, h);
      c.fillStyle = "#5a2a0e"; c.font = `bold ${U(0.27)}px ${F_SERIF}`; c.fillText("PARTIDA", 0, y(-0.56));
      icone(e.ic, -0.15, 0.46, "#6a3410", 1.8);
      c.fillStyle = "#3a1a0a"; c.font = `bold ${U(0.13)}px ${F_COND}`; c.fillText("Receba R$ 200", 0, y(0.2));
      c.font = `${U(0.11)}px ${F_COND}`; c.fillText("ao passar", 0, y(0.34));
      // seta no sentido do jogo (para a casa 1)
      c.fillStyle = "#b3263e"; c.strokeStyle = "#5a1020"; c.lineWidth = U(0.02);
      c.beginPath(); c.moveTo(U(0.62), y(0.54)); c.lineTo(U(-0.3), y(0.54)); c.lineTo(U(-0.3), y(0.44)); c.lineTo(U(-0.64), y(0.6));
      c.lineTo(U(-0.3), y(0.76)); c.lineTo(U(-0.3), y(0.66)); c.lineTo(U(0.62), y(0.66)); c.closePath(); c.fill(); c.stroke();
    } else if (e.tipo === "prisao") {
      c.fillStyle = "#ead9b5"; c.fillRect(-w / 2, -h / 2, w, h);
      c.save(); c.beginPath(); c.rect(-w / 2, -h / 2, w, h); c.clip();
      c.strokeStyle = "rgba(150,110,60,.18)"; c.lineWidth = U(0.04);
      for (let k = -4; k < 8; k++) { c.beginPath(); c.moveTo(U(-0.8 + k * 0.22), y(0.8)); c.lineTo(U(-0.8 + k * 0.22 + 1.6), y(-0.8)); c.stroke(); }
      c.restore();
      const cx0 = U(-0.38), cy0 = y(-0.8), cw = U(1.18), chh = U(1.18);
      g = c.createLinearGradient(0, cy0, 0, cy0 + chh); g.addColorStop(0, "#5d6874"); g.addColorStop(1, "#46505b");
      c.fillStyle = g; c.fillRect(cx0, cy0, cw, chh);
      c.strokeStyle = "rgba(255,255,255,.12)"; c.lineWidth = U(0.012);
      for (let r = 0; r < 8; r++) { const yy = cy0 + r * chh / 8; c.beginPath(); c.moveTo(cx0, yy); c.lineTo(cx0 + cw, yy); c.stroke();
        for (let q = 0; q < 5; q++) { const xx = cx0 + (q + (r % 2) * 0.5) * cw / 5; c.beginPath(); c.moveTo(xx, yy); c.lineTo(xx, yy + chh / 8); c.stroke(); } }
      c.fillStyle = "#f5efe2"; c.font = `bold ${U(0.13)}px ${F_COND}`; c.fillText("PRESÍDIO", U(0.21), y(-0.66));
      c.font = `bold ${U(0.17)}px ${F_SERIF}`; c.fillText("SÃO JOSÉ", U(0.21), y(-0.5));
      c.globalAlpha = 0.55; icone2d(c, e.ic, U(0.21), y(-0.18), U(0.36), { cor: "#f5efe2", traco: 1.8 }); c.globalAlpha = 1;
      c.fillStyle = "#6a4423"; c.font = `bold ${U(0.115)}px ${F_COND}`;
      c.fillText("SÓ VISITANDO", U(0.21), y(0.6));
      c.save(); c.translate(U(-0.59), y(-0.21)); c.rotate(PI / 2); c.fillText("SÓ VISITANDO", 0, 0); c.restore();
    } else if (e.tipo === "descanso") {
      c.fillStyle = "#b9dc98"; c.fillRect(-w / 2, -h / 2, w, h);
      c.strokeStyle = "#e9dcb4"; c.lineWidth = U(0.12);
      c.beginPath(); c.arc(0, 0, U(0.5), 0, TAU); c.stroke();
      c.beginPath(); c.moveTo(-w / 2, -h / 2); c.lineTo(w / 2, h / 2); c.moveTo(w / 2, -h / 2); c.lineTo(-w / 2, h / 2); c.stroke();
      c.fillStyle = "#8fc1e0"; c.beginPath(); c.arc(0, 0, U(0.16), 0, TAU); c.fill();
      c.strokeStyle = "#f3f0e4"; c.lineWidth = U(0.03); c.stroke();
      c.fillStyle = "rgba(248,242,225,.85)"; rrect(c, U(-0.72), y(-0.78), U(1.44), U(0.42), U(0.06)); c.fill();
      c.fillStyle = "#1f4a1e"; c.font = `bold ${U(0.13)}px ${F_COND}`; c.fillText("PRAÇA DA", 0, y(-0.67));
      c.font = `bold ${U(0.17)}px ${F_SERIF}`; c.fillText("REPÚBLICA", 0, y(-0.5));
      c.fillStyle = "#3f7a34"; c.beginPath(); c.arc(0, 0, U(0.13), 0, TAU); c.fill();
      icone2d(c, e.ic, 0, 0, U(0.17), { cor: "#f3f0e4", traco: 2.2 });
      c.fillStyle = "rgba(248,242,225,.85)"; rrect(c, U(-0.72), y(0.42), U(1.44), U(0.3), U(0.06)); c.fill();
      c.fillStyle = "#2c4a1e"; c.font = `bold ${U(0.1)}px ${F_COND}`; c.fillText("Descanso", 0, y(0.5));
      c.font = `${U(0.09)}px ${F_COND}`; c.fillText("à sombra da mangueira", 0, y(0.63));
    } else if (e.tipo === "vaprisao") {
      g = c.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, "#f2c2b4"); g.addColorStop(1, "#e59a86");
      c.fillStyle = g; c.fillRect(-w / 2, -h / 2, w, h);
      c.fillStyle = "#5a1a12"; c.font = `bold ${U(0.14)}px ${F_COND}`; c.fillText("VÁ PARA O", 0, y(-0.62));
      c.font = `bold ${U(0.24)}px ${F_SERIF}`; c.fillText("SÃO JOSÉ", 0, y(-0.42));
      icone(e.ic, 0.1, 0.46, "#5a1a12", 1.9);
      c.font = `bold ${U(0.1)}px ${F_COND}`; c.fillText("Direto, sem passar", 0, y(0.53)); c.fillText("pela Partida", 0, y(0.66));
    }
    c.restore();
  }
  // linhas das casas
  c.strokeStyle = "#3a281c"; c.lineWidth = U(0.018);
  c.strokeRect(X(-HALF), Z(-HALF), U(2 * HALF), U(2 * HALF));
  const inn = HALF - CH;
  c.strokeRect(X(-inn), Z(-inn), U(2 * inn), U(2 * inn));
  c.beginPath();
  for (let k = 0; k <= 9; k++) {
    const t = -inn + k * CWc;
    c.moveTo(X(t), Z(inn)); c.lineTo(X(t), Z(HALF)); c.moveTo(X(t), Z(-HALF)); c.lineTo(X(t), Z(-inn));
    c.moveTo(X(-HALF), Z(t)); c.lineTo(X(-inn), Z(t)); c.moveTo(X(inn), Z(t)); c.lineTo(X(HALF), Z(t));
  }
  c.stroke();
  desenharCentro(c, X, Z, U);
  return cv;
}

function desenharCentro(c, X, Z, U) {
  const inn = HALF - CH, x0 = X(-inn), z0 = Z(-inn), w = U(2 * inn), hz = Z(0.55);
  semente = 99;
  c.save(); c.beginPath(); c.rect(x0, z0, w, w); c.clip();
  // céu do entardecer sobre a baía
  let g = c.createLinearGradient(0, z0, 0, hz);
  g.addColorStop(0, "#160a26"); g.addColorStop(0.3, "#3b1248"); g.addColorStop(0.58, "#8a2a5c"); g.addColorStop(0.8, "#d8603b"); g.addColorStop(1, "#f6b54a");
  c.fillStyle = g; c.fillRect(x0, z0, w, hz - z0);
  for (let k = 0; k < 140; k++) {
    const sy = z0 + Math.pow(rnd(), 1.6) * (hz - z0) * 0.55;
    c.fillStyle = `rgba(255,240,220,${0.25 + rnd() * 0.6})`; c.beginPath(); c.arc(x0 + rnd() * w, sy, U(0.006 + rnd() * 0.012), 0, TAU); c.fill();
  }
  // sol
  g = c.createRadialGradient(X(0), hz, 0, X(0), hz, U(2.6));
  g.addColorStop(0, "rgba(255,226,140,.9)"); g.addColorStop(0.3, "rgba(255,170,70,.35)"); g.addColorStop(1, "rgba(255,120,60,0)");
  c.fillStyle = g; c.fillRect(x0, z0, w, hz - z0);
  g = c.createLinearGradient(0, hz - U(0.8), 0, hz); g.addColorStop(0, "#fff1b3"); g.addColorStop(1, "#ffb43c");
  c.fillStyle = g; c.beginPath(); c.arc(X(0), hz, U(0.72), PI, TAU); c.fill();
  // ilhas distantes
  c.fillStyle = "#4a1c3c";
  c.beginPath(); c.moveTo(x0, hz);
  for (let x = -inn; x <= inn; x += 0.15) c.lineTo(X(x), hz - U(0.06 + 0.05 * Math.abs(Math.sin(x * 2.1)) + 0.04 * Math.sin(x * 5.3)));
  c.lineTo(x0 + w, hz); c.closePath(); c.fill();
  // silhueta da cidade
  const sil = "#2a0e28";
  c.fillStyle = sil;
  // Ver-o-Peso: galpão de ferro com quatro torrinhas
  const vb = hz;
  c.fillRect(X(-2.0), vb - U(0.36), U(1.8), U(0.36));
  for (const tx of [-1.95, -1.48, -0.72, -0.25]) {
    c.fillRect(X(tx) - U(0.09), vb - U(0.62), U(0.18), U(0.62));
    c.beginPath(); c.moveTo(X(tx) - U(0.12), vb - U(0.6)); c.lineTo(X(tx), vb - U(0.92)); c.lineTo(X(tx) + U(0.12), vb - U(0.6)); c.closePath(); c.fill();
    c.fillRect(X(tx) - U(0.008), vb - U(1.04), U(0.016), U(0.14));
  }
  c.fillStyle = "rgba(255,190,110,.55)";
  for (let k = 0; k < 7; k++) { c.beginPath(); c.arc(X(-1.7 + k * 0.21), vb - U(0.2), U(0.05), PI, TAU); c.fill(); c.fillRect(X(-1.7 + k * 0.21) - U(0.05), vb - U(0.2), U(0.1), U(0.12)); }
  c.fillStyle = sil;
  // Catedral (duas torres)
  c.fillRect(X(0.75), vb - U(0.62), U(0.9), U(0.62));
  c.beginPath(); c.moveTo(X(0.75), vb - U(0.62)); c.lineTo(X(1.2), vb - U(0.88)); c.lineTo(X(1.65), vb - U(0.62)); c.fill();
  for (const tx of [0.72, 1.68]) {
    c.fillRect(X(tx) - U(0.12), vb - U(1.2), U(0.24), U(1.2));
    c.beginPath(); c.arc(X(tx), vb - U(1.2), U(0.12), PI, TAU); c.fill();
    c.fillRect(X(tx) - U(0.01), vb - U(1.5), U(0.02), U(0.2)); c.fillRect(X(tx) - U(0.06), vb - U(1.44), U(0.12), U(0.02));
  }
  // prédios com janelas acesas
  const predios = [[2.05, 0.8], [2.35, 1.35], [2.62, 1.0], [2.92, 1.6], [3.22, 1.15], [3.5, 0.7], [-2.6, 0.9], [-2.9, 1.3], [-3.25, 0.75]];
  for (const [px, ph] of predios) {
    c.fillStyle = sil; c.fillRect(X(px) - U(0.14), vb - U(ph), U(0.28), U(ph));
    c.fillStyle = "rgba(255,210,120,.75)";
    for (let wy = 0.12; wy < ph - 0.08; wy += 0.12) for (const wx of [-0.07, 0.03]) if (rnd() < 0.5) c.fillRect(X(px + wx), vb - U(ph - wy), U(0.04), U(0.05));
  }
  // açaizeiros
  for (const [px, ph, inc] of [[-3.75, 1.7, -0.08], [-3.45, 1.3, 0.06], [3.85, 1.6, 0.07], [-0.5 + 0.0, 0, 0]]) if (ph) palmeira(c, X(px), vb, U(ph), inc, sil, "#5b1a52");
  // rio (baía do Guajará)
  g = c.createLinearGradient(0, hz, 0, z0 + w);
  g.addColorStop(0, "#2c6f7c"); g.addColorStop(0.25, "#16505e"); g.addColorStop(1, "#08262f");
  c.fillStyle = g; c.fillRect(x0, hz, w, z0 + w - hz);
  // reflexo do sol
  for (let k = 0; k < 46; k++) {
    const t = k / 46, yy = hz + U(0.05) + t * t * U(4.2), ww = U(0.9 * (1 - t * 0.6)) * (0.4 + rnd() * 0.8);
    c.fillStyle = `rgba(255,${190 + rnd() * 50 | 0},90,${0.55 * (1 - t) + 0.08})`;
    c.fillRect(X(0) - ww / 2 + (rnd() - 0.5) * U(0.3), yy, ww, U(0.025 + t * 0.03));
  }
  c.strokeStyle = "rgba(160,220,230,.16)"; c.lineWidth = U(0.015);
  for (let k = 0; k < 60; k++) { const yy = hz + U(0.1) + rnd() * (z0 + w - hz), xx = x0 + rnd() * w, ll = U(0.2 + rnd() * 0.6); c.beginPath(); c.moveTo(xx, yy); c.lineTo(xx + ll, yy); c.stroke(); }
  // reflexo da cidade
  c.fillStyle = "rgba(30,10,30,.28)";
  c.fillRect(X(-2.0), hz, U(1.8), U(0.3)); c.fillRect(X(0.6), hz, U(1.1), U(0.5));
  // barco regatão
  const bx = X(2.3), by = Z(1.55);
  c.fillStyle = "#1a0d18";
  c.beginPath(); c.moveTo(bx - U(0.65), by - U(0.08)); c.lineTo(bx + U(0.7), by - U(0.08)); c.lineTo(bx + U(0.5), by + U(0.1)); c.lineTo(bx - U(0.5), by + U(0.1)); c.closePath(); c.fill();
  c.fillRect(bx - U(0.42), by - U(0.34), U(0.7), U(0.26));
  c.fillRect(bx - U(0.5), by - U(0.4), U(0.86), U(0.06));
  c.fillStyle = "rgba(255,200,110,.85)"; for (let k = 0; k < 5; k++) c.fillRect(bx - U(0.36) + k * U(0.13), by - U(0.28), U(0.07), U(0.08));
  c.fillStyle = "rgba(20,10,20,.3)"; c.fillRect(bx - U(0.5), by + U(0.1), U(1), U(0.12));
  // canoa com remador
  const kx = X(-2.5), ky = Z(3.0);
  c.fillStyle = "#12080f";
  c.beginPath(); c.moveTo(kx - U(0.5), ky - U(0.05)); c.quadraticCurveTo(kx, ky + U(0.12), kx + U(0.5), ky - U(0.05)); c.closePath(); c.fill();
  c.beginPath(); c.arc(kx, ky - U(0.17), U(0.05), 0, TAU); c.fill(); c.fillRect(kx - U(0.04), ky - U(0.13), U(0.08), U(0.14));
  c.strokeStyle = "#12080f"; c.lineWidth = U(0.02); c.beginPath(); c.moveTo(kx + U(0.18), ky - U(0.3)); c.lineTo(kx + U(0.3), ky + U(0.1)); c.stroke();
  // folhagem nas laterais
  semente = 5;
  for (const [fx, fy, a, s] of [[-inn, Z(-inn) + w * 0.62, 0.3, 1], [inn, Z(-inn) + w * 0.6, PI - 0.3, 1], [-inn, z0 + w, -0.4, 1.2], [inn, z0 + w, PI + 0.4, 1.2]]) {
    for (let k = 0; k < 4; k++) {
      const aa = a + (k - 1.5) * 0.28 * s, L = U(1.1 + rnd() * 0.5) * s;
      const ex = X(fx) + Math.cos(aa) * L, ey = fy - Math.sin(aa) * L * 0.6 * (fy > hz ? 1 : -0.6);
      c.strokeStyle = "rgba(10,40,24,.95)"; c.fillStyle = "rgba(14,58,32,.95)"; c.lineWidth = U(0.03);
      c.beginPath(); c.moveTo(X(fx), fy); c.lineTo(ex, ey); c.stroke();
      for (let f = 1; f < 9; f++) {
        const t = f / 9, px = lerp(X(fx), ex, t), py = lerp(fy, ey, t), fl = U(0.28) * Math.sin(PI * t) * s;
        for (const sd of [1, -1]) { c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(aa + sd * 1.1) * fl, py - Math.sin(aa + sd * 1.1) * fl); c.lineTo(lerp(X(fx), ex, t + 0.07), lerp(fy, ey, t + 0.07)); c.fill(); }
      }
    }
  }
  // vinheta e moldura dourada
  g = c.createRadialGradient(X(0), Z(0), U(3), X(0), Z(0), U(6.6));
  g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.45)");
  c.fillStyle = g; c.fillRect(x0, z0, w, w);
  c.restore();
  c.strokeStyle = "#d9b45a"; c.lineWidth = U(0.04); rrect(c, X(-inn + 0.16), Z(-inn + 0.16), U(2 * inn - 0.32), U(2 * inn - 0.32), U(0.25)); c.stroke();
  c.lineWidth = U(0.012); rrect(c, X(-inn + 0.24), Z(-inn + 0.24), U(2 * inn - 0.48), U(2 * inn - 0.48), U(0.2)); c.stroke();
  // lugares dos montes
  for (const [k, d] of Object.entries(DECKS)) {
    c.save(); c.translate(X(d.x), Z(d.z)); c.rotate(-d.rot);
    c.strokeStyle = "rgba(240,210,130,.7)"; c.lineWidth = U(0.018); c.setLineDash([U(0.07), U(0.05)]);
    rrect(c, U(-CARTA_W / 2 - 0.08), U(-CARTA_D / 2 - 0.08), U(CARTA_W + 0.16), U(CARTA_D + 0.16), U(0.1)); c.stroke(); c.setLineDash([]);
    c.fillStyle = "#f3dca0"; c.font = `bold ${U(0.17)}px ${F_SERIF}`; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText(k === "mare" ? "MARÉ" : "ARRAIAL", 0, U(CARTA_D / 2 + 0.26));
    c.restore();
  }
  // título
  c.save(); c.textAlign = "center"; c.textBaseline = "alphabetic";
  let px = U(0.92); c.font = `bold ${px}px ${F_SERIF}`;
  const tit = "BARÕES DE BELÉM", tw = c.measureText(tit).width, maxW = U(7.9);
  if (tw > maxW) { px *= maxW / tw; c.font = `bold ${px}px ${F_SERIF}`; }
  const ty = Z(-0.95);
  c.shadowColor = "rgba(0,0,0,.6)"; c.shadowBlur = U(0.12); c.shadowOffsetY = U(0.05);
  c.lineJoin = "round"; c.strokeStyle = "#2a0b22"; c.lineWidth = U(0.11); c.strokeText(tit, X(0), ty);
  c.shadowColor = "transparent";
  g = c.createLinearGradient(0, ty - px * 0.8, 0, ty);
  g.addColorStop(0, "#fff4c2"); g.addColorStop(0.45, "#f3c652"); g.addColorStop(1, "#b4791c");
  c.fillStyle = g; c.fillText(tit, X(0), ty);
  c.strokeStyle = "rgba(255,248,220,.5)"; c.lineWidth = U(0.012); c.strokeText(tit, X(0), ty);
  c.font = `italic ${U(0.25)}px ${F_SERIF}`; c.fillStyle = "#ffe6b0";
  c.fillText("Belém do Pará  ·  Baía do Guajará", X(0), Z(-0.45));
  c.fillStyle = "#f3c652";
  for (const sx of [-1, 1]) { c.save(); c.translate(X(sx * 3.05), Z(-0.53)); c.rotate(PI / 4); c.fillRect(-U(0.045), -U(0.045), U(0.09), U(0.09)); c.restore(); }
  c.restore();
}

function desenharCarta(deck, txt, frente) {
  const W = 1024, H = 648, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const c = cv.getContext("2d"), mare = deck === "mare";
  const cor = mare ? "#0f6f78" : "#d0561c", cor2 = mare ? "#19a3a0" : "#f39a1e";
  c.textAlign = "center"; c.textBaseline = "middle";
  if (frente) {
    c.fillStyle = cor; c.fillRect(0, 0, W, H);
    c.fillStyle = "#fbf3de"; rrect(c, 16, 16, W - 32, H - 32, 34); c.fill();
    c.lineWidth = 3; rrect(c, 30, 30, W - 60, H - 60, 22); c.stroke();
    c.save(); rrect(c, 30, 30, W - 60, 170, 22); c.clip();
    const g = c.createLinearGradient(0, 30, W, 200); g.addColorStop(0, cor); g.addColorStop(1, cor2);
    c.fillStyle = g; c.fillRect(30, 30, W - 60, 170);
    if (mare) { c.strokeStyle = "rgba(255,255,255,.28)"; c.lineWidth = 5; ondas(c, 30, W - 30, 150, 10, 120, 3, 18); }
    else bandeirinhas(c, 30, W - 30, 42, 46, ["#ffe14d", "#2f9ad6", "#ffffff", "#33a853", "#e23b3b", "#b04fd0"]);
    c.restore();
    c.fillStyle = "#fff"; c.font = `bold 96px ${F_SERIF}`;
    c.shadowColor = "rgba(0,0,0,.35)"; c.shadowBlur = 8; c.shadowOffsetY = 4;
    c.fillText(mare ? "MARÉ" : "ARRAIAL", W / 2, mare ? 112 : 130);
    c.shadowColor = "transparent";
    const yi = mare ? 112 : 130;
    icone2d(c, mare ? "sailboat" : "wheat", 112, yi, 84, { cor: "#fff", traco: 2.1, relevo: "rgba(0,0,0,.25)" });
    icone2d(c, mare ? "fish" : "flame", W - 112, yi, 84, { cor: "#fff", traco: 2.1, relevo: "rgba(0,0,0,.25)" });
    const r = caber(c, [txt], 860, 5, 58, 30, "bold", F_SANS);
    c.fillStyle = "#2a1a14"; c.font = `bold ${r.px}px ${F_SANS}`; linhas(c, r.ls, W / 2, 392, r.px, 1.22);
    c.fillStyle = cor; c.font = `bold 24px ${F_SERIF}`; c.fillText("B A R Õ E S   D E   B E L É M", W / 2, H - 62);
  } else {
    const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, cor); g.addColorStop(1, cor2);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    if (mare) { c.strokeStyle = "rgba(255,255,255,.18)"; c.lineWidth = 6; for (let k = 0; k < 9; k++) ondas(c, 0, W, 40 + k * 72, 12, 160, 1, 0); }
    else for (let k = 0; k < 4; k++) bandeirinhas(c, -20, W + 20, 30 + k * 160, 54, ["#ffe14d", "#2f9ad6", "#ffffff", "#33a853", "#b04fd0"]);
    c.strokeStyle = "#fbf3de"; c.lineWidth = 16; rrect(c, 22, 22, W - 44, H - 44, 30); c.stroke();
    c.fillStyle = "rgba(20,10,10,.35)"; rrect(c, W / 2 - 300, H / 2 - 110, 600, 220, 110); c.fill();
    c.strokeStyle = "#f3d27a"; c.lineWidth = 6; rrect(c, W / 2 - 300, H / 2 - 110, 600, 220, 110); c.stroke();
    c.fillStyle = "#fff6dc"; c.font = `bold 120px ${F_SERIF}`; c.fillText(mare ? "MARÉ" : "ARRAIAL", W / 2, H / 2 + 6);
    icone2d(c, mare ? "waves" : "party-popper", W / 2, H / 2 - 180, 78, { cor: "#fff6dc", traco: 2.2, relevo: "rgba(0,0,0,.3)" });
    c.fillStyle = "#fff6dc"; c.font = `bold 30px ${F_SERIF}`; c.fillText("B A R Õ E S   D E   B E L É M", W / 2, H / 2 + 190);
  }
  return cv;
}

function desenharDados() {
  const cv = document.createElement("canvas"); cv.width = 1024; cv.height = 512;
  const c = cv.getContext("2d"), T = 256;
  const pips = { 1: [[0.5, 0.5]], 2: [[0.27, 0.27], [0.73, 0.73]], 3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]], 4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
    5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]], 6: [[0.27, 0.23], [0.73, 0.23], [0.27, 0.5], [0.73, 0.5], [0.27, 0.77], [0.73, 0.77]] };
  for (let v = 1; v <= 8; v++) {
    const ox = ((v - 1) % 4) * T, oy = ((v - 1) >> 2) * T;
    const g = c.createRadialGradient(ox + T / 2, oy + T / 2, T * 0.2, ox + T / 2, oy + T / 2, T * 0.75);
    g.addColorStop(0, "#fbf6ea"); g.addColorStop(1, "#e4d8bf");
    c.fillStyle = g; c.fillRect(ox, oy, T, T);
    if (!pips[v]) continue;
    for (const [px, py] of pips[v]) {
      const r = v === 1 ? T * 0.13 : T * 0.085, x = ox + px * T, y = oy + py * T;
      c.fillStyle = "rgba(255,255,255,.8)"; c.beginPath(); c.arc(x + r * 0.12, y + r * 0.14, r * 1.05, 0, TAU); c.fill();
      const pg = c.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
      pg.addColorStop(0, v === 1 ? "#b0244a" : "#5a1a50"); pg.addColorStop(1, v === 1 ? "#6e0e2a" : "#2a0826");
      c.fillStyle = pg; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    }
  }
  return cv;
}
function canvasSimples(w, h, f) { const cv = document.createElement("canvas"); cv.width = w; cv.height = h; f(cv.getContext("2d"), w, h); return cv; }

/* ======================= shaders ======================= */
const VS = `attribute vec3 aP; attribute vec3 aN; attribute vec3 aC; attribute vec2 aT;
uniform mat4 uVP; uniform mat4 uM;
varying vec3 vN; varying vec3 vC; varying vec2 vT; varying vec3 vW;
void main(){ vec4 w = uM * vec4(aP, 1.0); vW = w.xyz; vN = (uM * vec4(aN, 0.0)).xyz; vC = aC; vT = aT; gl_Position = uVP * w; }`;
const FS = `precision mediump float;
uniform sampler2D uTex; uniform float uUseTex; uniform vec4 uTint; uniform vec3 uL; uniform vec3 uEye;
uniform float uFlat; uniform float uSpec; uniform vec3 uEmit;
varying vec3 vN; varying vec3 vC; varying vec2 vT; varying vec3 vW;
void main(){
  vec4 t = uUseTex > 0.5 ? texture2D(uTex, vT) : vec4(1.0);
  vec3 base = vC * uTint.rgb * t.rgb;
  vec3 n = normalize(vN); vec3 v = normalize(uEye - vW);
  if (dot(n, v) < 0.0) n = -n;
  float d = max(dot(n, uL), 0.0);
  vec3 amb = mix(vec3(0.30, 0.27, 0.31), vec3(0.50, 0.52, 0.58), n.y * 0.5 + 0.5);
  vec3 c = base * (amb + vec3(0.66, 0.6, 0.52) * d);
  if (uSpec > 0.0) { vec3 h = normalize(uL + v); c += vec3(1.0, 0.96, 0.9) * pow(max(dot(n, h), 0.0), 36.0) * uSpec * step(0.001, d); }
  c = mix(c, base, uFlat);
  gl_FragColor = vec4(c + uEmit, t.a * uTint.a);
}`;

function programa(gl) {
  const mk = (tp, src) => { const s = gl.createShader(tp); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const p = gl.createProgram();
  gl.attachShader(p, mk(gl.VERTEX_SHADER, VS)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, FS));
  ["aP", "aN", "aC", "aT"].forEach((n, i) => gl.bindAttribLocation(p, i, n));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}, nu = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < nu; i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
  return { p, u };
}

/* ======================= renderizador ======================= */
function stub() {
  const nada = () => Promise.resolve();
  return { ok: false, definirJogadores() {}, posicionar() {}, andar: nada, pular: nada, rolarDados: nada, mostrarCarta: nada, sincronizarDados() {},
    atualizarImoveis() {}, destacar() {}, focar() {}, margens() {}, girar() {}, camera() { return {}; }, destruir() {} };
}

function criar(container, opts) {
  opts = opts || {};
  const TAB = opts.tabuleiro || window.TABULEIRO;
  if (!TAB || !container) return stub();
  const ESP = TAB.ESPACOS, PRIS = TAB.PRISAO != null ? TAB.PRISAO : 10;
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "display:block;width:100%;height:100%;touch-action:none;outline:none;-webkit-tap-highlight-color:transparent;user-select:none";
  container.appendChild(canvas);
  const glo = { antialias: true, alpha: false, depth: true, premultipliedAlpha: false, powerPreference: "high-performance" };
  let gl = null, gl2 = false;
  try { gl = canvas.getContext("webgl2", glo); gl2 = !!gl; if (!gl) gl = canvas.getContext("webgl", glo) || canvas.getContext("experimental-webgl", glo); } catch (e) { gl = null; }
  if (!gl) { canvas.remove(); return stub(); }

  const movel = (window.matchMedia && matchMedia("(pointer: coarse)").matches) && Math.min(screen.width, screen.height) < 900;
  const L = norm([-0.42, 0.85, 0.32]);
  let prog, aniso, recursos = null, vivo = true, perdido = false;

  /* ---------- recursos GL ---------- */
  const compilar = () => programa(gl);
  const pot = n => (n & (n - 1)) === 0;
  function textura(cv, mip = true, tex) {
    const t = tex || gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    const podeMip = mip && (gl2 || (pot(cv.width) && pot(cv.height)));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (podeMip) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); }
    else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return t;
  }
  // tabuleiro, versos das cartas e carimbo: dependem das fontes (redesenhados quando elas carregam)
  function texturasComTexto(R) {
    const cvTab = desenharTabuleiro(TAB, R.tamTab);
    R.texTab = textura(cvTab, true, R.texTab); cvTab.width = cvTab.height = 1;
    R.texVerso = R.texVerso || {};
    for (const d of ["mare", "arraial"]) R.texVerso[d] = textura(desenharCarta(d, "", false), true, R.texVerso[d]);
    R.texCarimbo = textura(canvasSimples(512, 160, (c, w, h) => {
      c.strokeStyle = "rgba(200,30,40,.92)"; c.lineWidth = 12; rrect(c, 10, 10, w - 20, h - 20, 22); c.stroke();
      c.fillStyle = "rgba(200,30,40,.92)"; let px = 92; c.font = `bold ${px}px ${F_COND}`;
      const tw = c.measureText("HIPOTECADO").width; if (tw > w - 70) { px *= (w - 70) / tw; c.font = `bold ${px}px ${F_COND}`; }
      c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("HIPOTECADO", w / 2, h / 2 + 4);
    }), true, R.texCarimbo);
  }
  function malha(g) { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(g.d), gl.STATIC_DRAW); return { b, n: g.d.length / 11 }; }
  function apagar(m) { if (m && m.b) gl.deleteBuffer(m.b); }

  function geoQuadXZ(x0, z0, x1, z1, y, cor, uv) {
    const g = new Geo();
    uv = uv || [[0, 0], [1, 0], [1, 1], [0, 1]];
    g.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], cor || [1, 1, 1], uv);
    return g;
  }

  function montar() {
    prog = compilar();
    aniso = gl.getExtension("EXT_texture_filter_anisotropic") || gl.getExtension("WEBKIT_EXT_texture_filter_anisotropic");
    const maxT = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    const tamTab = Math.min(maxT, opts.textura || (movel ? 2048 : 4096));
    const R = {};
    R.tamTab = tamTab;
    texturasComTexto(R);
    R.texDados = textura(desenharDados());
    R.texFrente = gl.createTexture();
    R.frenteDe = null;
    R.texFundo = textura(canvasSimples(512, 512, (c, w, h) => {
      const g = c.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h / 2, w * 0.72);
      g.addColorStop(0, "#25463d"); g.addColorStop(0.55, "#132a25"); g.addColorStop(1, "#060e0c");
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    }));
    R.texBlob = textura(canvasSimples(128, 128, (c, w) => {
      const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(0.45, "rgba(0,0,0,.65)"); g.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = g; c.fillRect(0, 0, w, w);
    }));
    R.texSombraTab = textura(canvasSimples(256, 256, (c, w) => {
      c.filter = "blur(14px)"; c.fillStyle = "#000"; c.fillRect(40, 40, w - 80, w - 80);
    }));
    R.texBrilho = textura(canvasSimples(256, 256, (c, w) => {
      c.strokeStyle = "rgba(255,255,255,1)"; c.shadowColor = "#fff"; c.shadowBlur = 18; c.lineWidth = 16;
      rrect(c, 28, 28, w - 56, w - 56, 26); c.stroke(); c.shadowBlur = 0; c.lineWidth = 6; c.stroke();
    }));
    R.branco = textura(canvasSimples(4, 4, (c) => { c.fillStyle = "#fff"; c.fillRect(0, 0, 4, 4); }), false);
    // placa
    let g = geoQuadXZ(-PH, -PH, PH, PH, 0, [1, 1, 1]);
    R.topo = malha(g);
    g = new Geo();
    const Mad = [0.24, 0.1, 0.19], MadE = [0.16, 0.06, 0.12];
    box(g, M(T(0, -ESP_PLACA / 2 - 0.001, 0), S(PL, ESP_PLACA, PL)), Mad);
    box(g, M(T(0, -ESP_PLACA - 0.03, 0), S(PL - 0.3, 0.06, PL - 0.3)), MadE);
    const rimW = 0.2, rimH = 0.08, ri = PH - rimW / 2;
    for (const [x, z, sx, sz] of [[0, ri, PL, rimW], [0, -ri, PL, rimW], [ri, 0, rimW, PL - 2 * rimW], [-ri, 0, rimW, PL - 2 * rimW]]) {
      box(g, M(T(x, rimH / 2, z), S(sx, rimH, sz)), [0.3, 0.12, 0.23]);
    }
    const gi = PH - rimW - 0.012;
    for (const [x, z, sx, sz] of [[0, gi, 2 * gi, 0.024], [0, -gi, 2 * gi, 0.024], [gi, 0, 0.024, 2 * gi], [-gi, 0, 0.024, 2 * gi]]) box(g, M(T(x, 0.035, z), S(sx, 0.07, sz)), OURO);
    // cela do São José (grades)
    const ferro = [0.17, 0.18, 0.2];
    const grade = (a, b) => { // a, b em coordenadas locais (u, v) da casa 10
      const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.13));
      for (let k = 0; k <= n; k++) { const u = lerp(a[0], b[0], k / n), v = lerp(a[1], b[1], k / n), p = local(PRIS, u, v); cil(g, T(p[0], 0, p[2]), 5, 0.011, 0.011, 0.24, ferro); }
      const pa = local(PRIS, a[0], a[1]), pb = local(PRIS, b[0], b[1]), mid = lerp3(pa, pb, 0.5), dx = pb[0] - pa[0], dz = pb[2] - pa[2], l = Math.hypot(dx, dz);
      for (const y of [0.24, 0.12]) box(g, M(T(mid[0], y, mid[2]), RY(-Math.atan2(dz, dx)), S(l + 0.02, 0.022, 0.022)), ferro);
    };
    grade([-0.36, -0.78], [-0.36, 0.36]); grade([-0.36, 0.36], [0.78, 0.36]); grade([0.78, 0.36], [0.78, -0.78]); grade([0.78, -0.78], [-0.36, -0.78]);
    // mangueira da Praça da República
    const pm = local(20, 0.6, 0.6);
    cil(g, T(pm[0], 0, pm[2]), 6, 0.045, 0.035, 0.28, [0.4, 0.26, 0.15]);
    for (const [dx, dy, dz, r] of [[0, 0.36, 0, 0.17], [0.09, 0.3, 0.05, 0.12], [-0.08, 0.31, -0.06, 0.12], [0.02, 0.45, -0.02, 0.11]]) esfera(g, M(T(pm[0] + dx, dy, pm[2] + dz), S(r)), 7, 5, [0.16 + dx, 0.45, 0.2]);
    // montes de cartas
    for (const d of Object.values(DECKS)) {
      for (let k = 0; k < 8; k++) {
        const j = Math.sin(k * 12.9 + d.x) * 0.012;
        box(g, M(T(d.x + j, 0.009 + k * 0.018, d.z - j * 0.7), RY(d.rot + j * 1.5), S(CARTA_W, 0.018, CARTA_D)), k % 2 ? [0.9, 0.85, 0.74] : [0.98, 0.95, 0.86]);
      }
    }
    R.estatico = malha(g);
    R.alturaMonte = 8 * 0.018;
    R.montes = {};
    for (const [k, d] of Object.entries(DECKS)) {
      const gg = new Geo(), hw = CARTA_W / 2 - 0.01, hd = CARTA_D / 2 - 0.01, mR = M(T(d.x, R.alturaMonte + 0.001, d.z), RY(d.rot));
      gg.quad(ap(mR, [-hw, 0, -hd]), ap(mR, [hw, 0, -hd]), ap(mR, [hw, 0, hd]), ap(mR, [-hw, 0, hd]), [1, 1, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
      R.montes[k] = malha(gg);
    }
    // carta (frente +Y, verso -Y) com cantos arredondados
    const cg = geoCarta(); R.cartaFrente = malha(cg.frente); R.cartaVerso = malha(cg.verso); R.cartaBorda = malha(cg.borda);
    R.casa = malha(geoCasa()); R.hotel = malha(geoHotel());
    R.dado = malha(geoDado(DADO_H, DADO_R));
    R.quadUnit = malha(geoQuadXZ(-0.5, -0.5, 0.5, 0.5, 0));
    g = new Geo(); g.quad([-1, -1, 0.5], [1, -1, 0.5], [1, 1, 0.5], [-1, 1, 0.5], [1, 1, 1], [[0, 1], [1, 1], [1, 0], [0, 0]]); R.tela = malha(g);
    R.pecas = {};
    R.imoveis = null; R.hip = null; R.carimbos = null;
    recursos = R;
    reconstruirImoveis();
  }

  /* ---------- estado ---------- */
  const pecas = new Map(); // id -> peça
  let ordem = [];
  let props = {}, coresDono = {}, primeiraAtualizacao = true;
  const construcoes = new Map(); // "casa:k" -> {casa, k, hotel, t0, saindo}
  let destaque = null, tDestaque = 0, giro = 0;
  let dados = null, animDados = null;
  let carta = null;
  let margem = { topo: 0, base: 0, esq: 0, dir: 0 };
  const cam = { yaw: 0, pitch: 1.0, zoom: 1, alvo: [0, 0, 0], dist: 22, ox: 0, oy: 0, foco: null, ajuste: { d: 22, ox: 0, oy: 0 }, chave: "", iniciada: false, pe: 1.0 };
  let W = 1, H = 1, dpr = 1, precisa = true;
  let ultimo = performance.now();
  const timers = new Set();

  function seguro(fn, ms) { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; }
  function cancelar(t) { if (t) { clearTimeout(t); timers.delete(t); } }

  /* ---------- layout das peças ---------- */
  function slotsLocais(casa, preso, n) {
    const e = ESP[casa];
    if (casa === PRIS) {
      if (preso) {
        const c = [0.21, -0.21];
        const L1 = [[0, 0]], L2 = [[-0.26, 0], [0.26, 0]], L4 = [[-0.26, -0.24], [0.26, -0.24], [-0.26, 0.24], [0.26, 0.24]];
        const L6 = [[-0.37, -0.24], [0, -0.24], [0.37, -0.24], [-0.37, 0.24], [0, 0.24], [0.37, 0.24]];
        return (n <= 1 ? L1 : n === 2 ? L2 : n <= 4 ? L4 : L6).map(([u, v]) => [c[0] + u, c[1] + v]);
      }
      return [[-0.6, 0.6], [-0.16, 0.6], [-0.6, 0.16], [0.28, 0.6], [-0.6, -0.28], [0.68, 0.6], [-0.6, -0.68], [0.68, 0.6]];
    }
    if (casa % 10 === 0) {
      if (n <= 1) return [[0, -0.05]];
      if (n === 2) return [[-0.3, 0], [0.3, 0]];
      if (n <= 4) return [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]];
      return [[-0.45, -0.3], [0, -0.3], [0.45, -0.3], [-0.45, 0.3], [0, 0.3], [0.45, 0.3], [-0.45, 0], [0.45, 0]];
    }
    const v0 = e.tipo === "rua" ? 0.16 : 0.08;
    if (n <= 1) return [[0, v0]];
    if (n === 2) return [[-0.24, v0], [0.24, v0]];
    if (n === 3) return [[-0.24, v0 - 0.22], [0.24, v0 - 0.22], [0, v0 + 0.24]];
    if (n === 4) return [[-0.24, v0 - 0.22], [0.24, v0 - 0.22], [-0.24, v0 + 0.24], [0.24, v0 + 0.24]];
    return [[-0.24, v0 - 0.36], [0.24, v0 - 0.36], [-0.24, v0], [0.24, v0], [-0.24, v0 + 0.36], [0.24, v0 + 0.36], [0, v0 - 0.18], [0, v0 + 0.18]];
  }
  function yawRepouso(casa) {
    const c = CEL[casa], a = c.angLado, right = [Math.cos(a), Math.sin(a)], out = [-Math.sin(a), Math.cos(a)];
    const f = [-right[0] * 0.8 + out[0] * 0.6, -right[1] * 0.8 + out[1] * 0.6];
    return Math.atan2(f[0], f[1]);
  }
  function posSalto(casa) { const s = slotsLocais(casa, false, 1)[0]; return local(casa, s[0], s[1]); }
  function relayout() {
    const grupos = new Map();
    for (const id of ordem) { const p = pecas.get(id); if (!p) continue; const k = p.casa + (p.casa === PRIS && p.preso ? "p" : ""); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(p); }
    for (const lista of grupos.values()) {
      const n = lista.length, p0 = lista[0], sl = slotsLocais(p0.casa, p0.preso && p0.casa === PRIS, n);
      const esc = ESC_PECA * (n <= 1 ? 1 : n === 2 ? (p0.casa % 10 === 0 ? 0.92 : 0.82) : n <= 4 ? 0.74 : 0.6);
      lista.forEach((p, k) => {
        const s = sl[k % sl.length];
        p.rest = local(p.casa, s[0], s[1]); p.restYaw = yawRepouso(p.casa); p.restEsc = esc;
      });
    }
    precisa = true;
  }

  function criarPeca(j) {
    return { id: j.id, peao: j.peao | 0, cor: j.cor || (TAB.PEOES[j.peao] || {}).cor || "#ccc", casa: 0, preso: false,
      pos: [0, 0, 0], yaw: 0, esc: 1, sq: 1, rest: [0, 0, 0], restYaw: 0, restEsc: 1, anim: null, novo: true };
  }
  function malhaPeca(p) {
    const k = p.peao + "|" + p.cor;
    if (!recursos.pecas[k]) recursos.pecas[k] = malha(geoPeca(p.peao, p.cor));
    return recursos.pecas[k];
  }

  function concluir(p) {
    const a = p.anim; if (!a) return;
    p.anim = null; cancelar(a.timer);
    p.pos = p.rest.slice(); p.yaw = p.restYaw; p.esc = p.restEsc; p.sq = 1;
    precisa = true;
    a.res();
  }
  function iniciar(p, a) {
    return new Promise(res => {
      a.res = res; a.t0 = performance.now();
      a.timer = seguro(() => concluir(p), a.dur + 40);
      p.anim = a; precisa = true;
    });
  }

  /* ---------- imóveis ---------- */
  function reconstruirImoveis() {
    if (!recursos) return;
    apagar(recursos.imoveis); apagar(recursos.hip); apagar(recursos.carimbos);
    const g = new Geo(), gh = new Geo(), gc = new Geo();
    for (const [k, pr] of Object.entries(props)) {
      const i = +k, e = ESP[i]; if (!e || !pr || pr.dono == null) continue;
      const ce = CEL[i], cor = hex(coresDono[pr.dono] || "#ffffff"), corM = pr.hip ? shade(cor, 0.45) : cor;
      const yaw = -ce.ang, hw = ce.w / 2, hh = ce.h / 2, rua = e.tipo === "rua";
      const peca = (u, v, su, sv) => { const p = local(i, u, v); box(g, M(T(p[0], 0.007, p[2]), RY(yaw), S(su, 0.014, sv)), corM); };
      const topo = rua ? -hh + 0.36 : -hh + 0.02;
      peca(-hw + 0.03, (topo + hh) / 2, 0.04, hh - topo);
      peca(hw - 0.03, (topo + hh) / 2, 0.04, hh - topo);
      peca(0, hh - 0.055, ce.w - 0.02, 0.09);
      if (!rua) peca(0, topo + 0.015, ce.w - 0.02, 0.04);
      // bandeirinha do dono na borda externa
      const pf = local(i, hw - 0.12, hh - 0.055);
      cil(g, T(pf[0], 0.012, pf[2]), 5, 0.008, 0.008, 0.2, [0.85, 0.85, 0.8]);
      box(g, M(T(pf[0], 0.18, pf[2]), RY(yaw), T(-0.05, 0, 0), S(0.1, 0.055, 0.01)), corM);
      if (pr.hip) {
        const cs = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([u, v]) => local(i, u, v, 0.004));
        const uv = cs.map(p => [(p[0] + PH) / PL, (p[2] + PH) / PL]);
        gh.quad(cs[0], cs[1], cs[2], cs[3], [0.42, 0.42, 0.48], uv);
        const a = -0.5, ca = Math.cos(a), sa = Math.sin(a), sw = ce.w * 0.4, sh = sw * 0.31;
        const ks = [[-sw, -sh], [sw, -sh], [sw, sh], [-sw, sh]].map(([u, v]) => local(i, u * ca - v * sa, 0.08 + u * sa + v * ca, 0.006));
        gc.quad(ks[0], ks[1], ks[2], ks[3], [1, 1, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
      }
    }
    recursos.imoveis = g.d.length ? malha(g) : null;
    recursos.hip = gh.d.length ? malha(gh) : null;
    recursos.carimbos = gc.d.length ? malha(gc) : null;
  }
  function posConstrucao(c) {
    const ce = CEL[c.casa], v = -ce.h / 2 + 0.17;
    const u = c.hotel ? 0 : (c.k - 1.5) * 0.225;
    const p = local(c.casa, u, v);
    return { p, yaw: -ce.ang };
  }

  /* ---------- câmera ---------- */
  function safe() {
    const x0 = -1 + 2 * margem.esq / W, x1 = 1 - 2 * margem.dir / W, y0 = -1 + 2 * margem.base / H, y1 = 1 - 2 * margem.topo / H;
    return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, sx: Math.max(0.2, (x1 - x0) / 2), sy: Math.max(0.2, (y1 - y0) / 2) };
  }
  const FOV = 0.62;
  function direcao(yaw, pitch) { return [Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw)]; }
  function matrizes(alvo, dist, yaw, pitch, near) {
    const eye = add(alvo, scl(direcao(yaw, pitch), dist)), asp = W / H, s = safe();
    const P = persp(FOV, asp, near || Math.max(0.2, dist * 0.04), dist + 40);
    const sh = m4(); sh[12] = s.cx + cam.ox; sh[13] = s.cy + cam.oy; // deslocamento de lente (centraliza o enquadramento)
    const V = lookAt(eye, alvo, [0, 1, 0]);
    return { eye, V, P: mul(sh, P), VP: mul(mul(sh, P), V) };
  }
  // menor distância que enquadra os pontos na área útil; devolve também o deslocamento de lente que os centraliza
  function enquadrar(pts, alvo) {
    const s = safe(), dir = direcao(cam.yaw, cam.pe);
    let lo = 1.5, hi = 200, ox = 0, oy = 0;
    for (let it = 0; it < 24; it++) {
      const d = (lo + hi) / 2, eye = add(alvo, scl(dir, d));
      const VP = mul(persp(FOV, W / H, 0.2, d + 40), lookAt(eye, alvo, [0, 1, 0]));
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, ok = true;
      for (const p of pts) {
        const q = ap4(VP, p); if (q[3] <= 0) { ok = false; break; }
        x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]);
      }
      if (ok && (x1 - x0) / 2 <= s.sx * 0.96 && (y1 - y0) / 2 <= s.sy * 0.94) { hi = d; ox = -(x0 + x1) / 2; oy = -(y0 + y1) / 2; }
      else lo = d;
    }
    return { d: hi, ox, oy };
  }
  function ajustar() {
    const s = safe(), chave = [W, H, cam.yaw.toFixed(3), cam.pe.toFixed(3), s.sx, s.sy].join();
    if (chave === cam.chave) return cam.ajuste;
    cam.chave = chave;
    const pts = [];
    for (const x of [-PH, PH]) for (const z of [-PH, PH]) for (const y of [0.1, -ESP_PLACA]) pts.push([x, y, z]);
    cam.ajuste = enquadrar(pts, [0, 0, 0]);
    return cam.ajuste;
  }
  // janela retangular do tabuleiro em volta da peça, alinhada à câmera e com a proporção do container
  function enquadrarPeca(pf) {
    const asp = W / H, a = asp >= 1 ? 4.2 : 3.2;
    const b = clamp(a / (asp * Math.sin(cam.pe)), 2.3, 6.3);
    const rx = [Math.cos(cam.yaw), -Math.sin(cam.yaw)], fz = [-Math.sin(cam.yaw), -Math.cos(cam.yaw)];
    const ex = Math.abs(a * rx[0]) + Math.abs(b * fz[0]), ez = Math.abs(a * rx[1]) + Math.abs(b * fz[1]);
    const lim = PH - 0.05;
    const cx = ex >= lim ? 0 : clamp(pf.pos[0], -lim + ex, lim - ex), cz = ez >= lim ? 0 : clamp(pf.pos[2], -lim + ez, lim - ez);
    const pts = [];
    for (const su of [-1, 1]) for (const sv of [-1, 1]) pts.push([cx + rx[0] * a * su + fz[0] * b * sv, 0, cz + rx[1] * a * su + fz[1] * b * sv]);
    pts.push([pf.pos[0], 0.75 * ESC_PECA, pf.pos[2]]);
    const alvo = [cx, 0, cz], r = enquadrar(pts, alvo);
    return { alvo, d: r.d, ox: r.ox, oy: r.oy };
  }

  /* ---------- atualização por quadro ---------- */
  function atualizar(agora, dt) {
    let mexe = false;
    const k = 1 - Math.exp(-dt * 10);
    for (const p of pecas.values()) {
      if (p.novo) { p.pos = p.rest.slice(); p.yaw = p.restYaw; p.esc = p.restEsc; p.novo = false; }
      const a = p.anim;
      if (a) {
        mexe = true;
        const e = agora - a.t0;
        if (e >= a.dur) { concluir(p); continue; }
        if (a.tipo === "andar") {
          const pre = 120, hop = 170, n = a.path.length - 1;
          if (e < pre || n === 0) { p.pos = a.path[0].slice(); p.sq = 1 - 0.12 * Math.sin(PI * clamp(e / pre, 0, 1)); }
          else if (e < pre + n * hop) {
            const f0 = (e - pre) / hop, i = Math.min(n - 1, Math.floor(f0)), f = f0 - i, A = a.path[i], B = a.path[i + 1];
            p.pos = lerp3(A, B, f); p.pos[1] = 0.34 * 4 * f * (1 - f);
            p.sq = 1 + 0.08 * Math.sin(PI * f);
            const dx = B[0] - A[0], dz = B[2] - A[2];
            if (dx * dx + dz * dz > 1e-6) p.yaw += angDif(p.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 18);
            p.esc += (p.restEsc - p.esc) * k;
          } else {
            const f = clamp((e - pre - n * hop) / (a.dur - pre - n * hop), 0, 1);
            p.pos = a.path[n].slice(); p.sq = 1 - 0.14 * Math.sin(PI * f);
            p.yaw += angDif(p.yaw, p.restYaw) * Math.min(1, dt * 10);
          }
        } else if (a.tipo === "pular") {
          const f = clamp(e / a.dur, 0, 1), s = easeInOut(f);
          p.pos = lerp3(a.de, p.rest, s); p.pos[1] = a.alt * 4 * s * (1 - s);
          p.yaw = a.yaw0 + angDif(a.yaw0, p.restYaw) * s + TAU * s;
          p.esc = lerp(a.esc0, p.restEsc, s);
          p.sq = 1 + 0.1 * Math.sin(PI * f);
        }
      } else {
        const d = sub(p.rest, p.pos);
        if (len(d) > 0.002 || Math.abs(angDif(p.yaw, p.restYaw)) > 0.005 || Math.abs(p.esc - p.restEsc) > 0.003) {
          mexe = true;
          p.pos = add(p.pos, scl(d, k)); p.yaw += angDif(p.yaw, p.restYaw) * k; p.esc += (p.restEsc - p.esc) * k;
        } else { p.pos = p.rest.slice(); p.yaw = p.restYaw; p.esc = p.restEsc; }
        p.sq = 1;
      }
    }
    if (animDados) {
      mexe = true;
      const e = agora - animDados.t0;
      if (e >= animDados.dur) concluirDados(); else poseDados(clamp(e / animDados.dur, 0, 1));
    }
    if (carta) {
      mexe = true;
      if (agora - carta.t0 >= carta.dur) concluirCarta();
    }
    for (const [key, c] of construcoes) {
      if (c.saindo != null) { if (agora - c.saindo > 260) construcoes.delete(key); mexe = true; }
      else if (agora - c.t0 < 520) mexe = true;
    }
    if (destaque != null) mexe = true;
    if (giro) { cam.yaw += giro * dt; mexe = true; }
    // câmera (no celular em pé, seguindo uma peça, a câmera sobe para o tabuleiro preencher a altura)
    const kc0 = cam.iniciada ? 1 - Math.exp(-dt * 4.5) : 1;
    const seguindo = cam.foco != null && pecas.has(cam.foco), asp = W / H;
    const peD = Math.min(1.42, cam.pitch + (seguindo && asp < 1 ? 0.55 * (1 - asp) : 0));
    if (Math.abs(peD - cam.pe) > 0.0005) { cam.pe += (peD - cam.pe) * kc0; mexe = true; } else cam.pe = peD;
    const fit = ajustar();
    let alvoD = [0, 0, 0], distD = fit.d * cam.zoom, oxD = fit.ox, oyD = fit.oy;
    const pf = cam.foco != null ? pecas.get(cam.foco) : null;
    if (pf) { // com zoom (<1) o alvo desliza da janela para a própria peça
      const e = enquadrarPeca(pf), z = clamp(cam.zoom, 0, 1);
      alvoD = lerp3([pf.pos[0], 0, pf.pos[2]], e.alvo, z); distD = Math.max(2.2, e.d * cam.zoom); oxD = e.ox * z; oyD = e.oy * z;
    }
    const kc = cam.iniciada ? 1 - Math.exp(-dt * 4.5) : 1;
    cam.iniciada = true;
    const dA = sub(alvoD, cam.alvo);
    if (len(dA) > 0.002 || Math.abs(distD - cam.dist) > 0.005 || Math.abs(oxD - cam.ox) + Math.abs(oyD - cam.oy) > 0.001) {
      mexe = true; cam.alvo = add(cam.alvo, scl(dA, kc)); cam.dist += (distD - cam.dist) * kc;
      cam.ox += (oxD - cam.ox) * kc; cam.oy += (oyD - cam.oy) * kc;
    } else { cam.alvo = alvoD; cam.dist = distD; cam.ox = oxD; cam.oy = oyD; }
    return mexe;
  }

  /* ---------- dados ---------- */
  function poseDados(u) {
    for (const d of dados) {
      const a = d.anim;
      const eh = 1 - Math.pow(1 - u, 2.2);
      const x = lerp(a.s[0], a.e[0], eh), z = lerp(a.s[2], a.e[2], eh);
      let y;
      if (u < 0.36) { const f = u / 0.36; y = a.s[1] * (1 - f * f); }
      else if (u < 0.6) { const f = (u - 0.36) / 0.24; y = 0.38 * 4 * f * (1 - f); }
      else if (u < 0.76) { const f = (u - 0.6) / 0.16; y = 0.1 * 4 * f * (1 - f); }
      else y = 0;
      const er = 1 - Math.pow(1 - u, 3);
      const q = qMul(qAx(a.eixo, -a.voltas * (1 - er)), qMul(qAx(a.wob, a.wobA * Math.pow(1 - u, 2)), a.qf));
      const R = qM(q);
      let menor = 0;
      const h = DADO_H - DADO_R;
      for (let i = 0; i < 8; i++) { const c = ap(R, [(i & 1 ? 1 : -1) * h, (i & 2 ? 1 : -1) * h, (i & 4 ? 1 : -1) * h]); menor = Math.min(menor, c[1]); }
      d.pos = [x, Math.max(y, 0) + (-menor + DADO_R), z]; d.q = q;
    }
  }
  function concluirDados() {
    const a = animDados; if (!a) return;
    animDados = null; cancelar(a.timer);
    for (const d of dados) { d.q = d.anim.qf; d.pos = [d.anim.e[0], DADO_H, d.anim.e[2]]; }
    precisa = true; a.res();
  }

  /* ---------- carta ---------- */
  function concluirCarta() {
    const c = carta; if (!c) return;
    carta = null; cancelar(c.timer); precisa = true; c.res();
  }

  /* ---------- desenho ---------- */
  let u = null;
  function usar(tex) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex || recursos.branco); }
  function desenhar(m, Mm, o) {
    if (!m || !m.n) return;
    o = o || {};
    gl.bindBuffer(gl.ARRAY_BUFFER, m.b);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 44, 0);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 44, 12);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 44, 24);
    gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 44, 36);
    gl.uniformMatrix4fv(u.uM, false, Mm || IDENT);
    const t = o.tint || [1, 1, 1, 1];
    gl.uniform4f(u.uTint, t[0], t[1], t[2], t[3] == null ? 1 : t[3]);
    gl.uniform1f(u.uUseTex, o.tex ? 1 : 0);
    if (o.tex) usar(o.tex);
    gl.uniform1f(u.uFlat, o.flat || 0);
    gl.uniform1f(u.uSpec, o.spec || 0);
    const em = o.emit || [0, 0, 0]; gl.uniform3f(u.uEmit, em[0], em[1], em[2]);
    gl.drawArrays(gl.TRIANGLES, 0, m.n);
  }
  const IDENT = m4();
  function sombra(x, z, r, a) {
    desenhar(recursos.quadUnit, M(T(x, 0.003, z), S(r * 2, 1, r * 2)), { tex: recursos.texBlob, tint: [0, 0, 0, a], flat: 1 });
  }

  function render(agora) {
    const R = recursos;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.04, 0.08, 0.07, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(prog.p); u = prog.u;
    for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
    gl.uniform1i(u.uTex, 0);
    gl.disable(gl.CULL_FACE);
    // fundo
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    gl.uniformMatrix4fv(u.uVP, false, IDENT); gl.uniform3f(u.uEye, 0, 0, 5); gl.uniform3f(u.uL, 0, 0, 1);
    desenhar(R.tela, IDENT, { tex: R.texFundo, flat: 1 });
    const mt = matrizes(cam.alvo, cam.dist, cam.yaw, cam.pe);
    camAtual = mt;
    gl.uniformMatrix4fv(u.uVP, false, mt.VP);
    gl.uniform3f(u.uEye, mt.eye[0], mt.eye[1], mt.eye[2]);
    gl.uniform3f(u.uL, L[0], L[1], L[2]);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    desenhar(R.quadUnit, M(T(0.5, -ESP_PLACA - 0.06, -0.35), S(PL * 1.32, 1, PL * 1.32)), { tex: R.texSombraTab, tint: [0, 0, 0, 0.75], flat: 1 });
    gl.depthMask(true); gl.disable(gl.BLEND);
    desenhar(R.topo, IDENT, { tex: R.texTab });
    desenhar(R.estatico, IDENT, { spec: 0.15 });
    for (const k of Object.keys(R.montes)) desenhar(R.montes[k], IDENT, { tex: R.texVerso[k] });
    // camadas sobre o tabuleiro
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -4);
    if (R.hip) desenhar(R.hip, IDENT, { tex: R.texTab });
    gl.enable(gl.BLEND); gl.depthMask(false);
    if (R.carimbos) desenhar(R.carimbos, IDENT, { tex: R.texCarimbo, flat: 0.6 });
    if (destaque != null) {
      const ce = CEL[destaque], pul = 0.5 + 0.5 * Math.sin((agora - tDestaque) / 1000 * 5);
      const Mc = M(T(ce.cx, 0.005, ce.cz), RY(-ce.ang), S(ce.w, 1, ce.h));
      desenhar(R.quadUnit, Mc, { tint: [1, 0.85, 0.3, 0.12 + 0.18 * pul], flat: 1 });
    }
    gl.depthMask(true); gl.disable(gl.BLEND);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    if (R.imoveis) desenhar(R.imoveis, IDENT, { spec: 0.2 });
    // casas e hotéis
    const sombras = [];
    for (const c of construcoes.values()) {
      const { p, yaw } = posConstrucao(c);
      let s = 1, dy = 0;
      if (c.saindo != null) s = Math.max(0.001, 1 - (agora - c.saindo) / 260);
      else { const f = clamp((agora - c.t0) / 520, 0, 1); if (f < 1) { dy = (1 - f) * (1 - f) * 0.9; s = f < 0.85 ? 1 : 1 + 0.12 * Math.sin((f - 0.85) / 0.15 * PI); } }
      desenhar(c.hotel ? R.hotel : R.casa, M(T(p[0], dy, p[2]), RY(yaw), S(s)), { spec: 0.25 });
      sombras.push([p[0] + 0.03, p[2] - 0.02, c.hotel ? 0.26 : 0.13, 0.35]);
    }
    // peças
    for (const id of ordem) {
      const p = pecas.get(id); if (!p) continue;
      const esc = p.esc, sq = p.sq;
      desenhar(malhaPeca(p), M(Tv(p.pos), RY(p.yaw), S(esc / Math.sqrt(sq), esc * sq, esc / Math.sqrt(sq))), { spec: 0.45 });
      const h = p.pos[1];
      sombras.push([p.pos[0] + 0.04 + h * 0.3, p.pos[2] - 0.03 - h * 0.2, 0.27 * esc * (1 + h * 0.5), 0.55 / (1 + h * 2)]);
    }
    // dados
    if (dados) for (const d of dados) {
      desenhar(R.dado, M(Tv(d.pos), qM(d.q)), { tex: R.texDados, spec: 0.6 });
      const h = d.pos[1] - DADO_H;
      sombras.push([d.pos[0] + 0.05 + h * 0.3, d.pos[2] - 0.04 - h * 0.2, 0.3 * (1 + h * 0.4), 0.5 / (1 + h * 2.5)]);
    }
    gl.enable(gl.BLEND); gl.depthMask(false);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-3, -6);
    for (const s of sombras) sombra(s[0], s[1], s[2], s[3]);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    if (destaque != null) {
      const ce = CEL[destaque], pul = 0.5 + 0.5 * Math.sin((agora - tDestaque) / 1000 * 5);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      desenhar(R.quadUnit, M(T(ce.cx, 0.02 + 0.02 * pul, ce.cz), RY(-ce.ang), S(ce.w + 0.16, 1, ce.h + 0.16)), { tex: R.texBrilho, tint: [1, 0.82, 0.3, 0.55 + 0.45 * pul], flat: 1 });
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    }
    gl.depthMask(true); gl.disable(gl.BLEND);
    if (carta) desenharCartaAnim(agora, mt);
  }

  function poseCarta(agora, mt) {
    const c = carta, d = DECKS[c.deck], e = agora - c.t0;
    const fOut = Math.min(600, c.dur * 0.2), fIn = Math.min(600, c.dur * 0.2);
    const pDeck = [d.x, recursos.alturaMonte + CARTA_E / 2 + 0.003, d.z];
    const qDeck = qMul(qAx([0, 1, 0], d.rot), qAx([0, 0, 1], PI));
    const V = mt.V, right = [V[0], V[4], V[8]], up = [V[1], V[5], V[9]], back = [V[2], V[6], V[10]];
    const fwd = scl(back, -1), s = safe(), tn = Math.tan(FOV / 2), asp = W / H;
    const dist = Math.max(CARTA_W / 2 / (tn * asp * 0.88 * s.sx), CARTA_D / 2 / (tn * 0.56 * s.sy));
    const pHeld = add(add(mt.eye, scl(fwd, dist)), add(scl(right, -cam.ox * dist * tn * asp), scl(up, -cam.oy * dist * tn)));
    const qHeld = qBase(right, back, scl(up, -1));
    let f, dentro;
    if (e < fOut) { f = easeInOut(e / fOut); dentro = 0; }
    else if (e > c.dur - fIn) { f = easeInOut(clamp((c.dur - e) / fIn, 0, 1)); dentro = 1; }
    else f = 1;
    const bob = f === 1 ? Math.sin(e / 1000 * 2.4) * 0.004 * dist : 0;
    const pos = add(lerp3(pDeck, pHeld, f), [0, Math.sin(PI * f) * 0.9 + bob, 0]);
    const q = qSlerp(qDeck, qHeld, clamp(f * 1.12, 0, 1));
    return { pos, q, f };
  }
  function desenharCartaAnim(agora, mt) {
    const R = recursos, pc = poseCarta(agora, mt);
    if (pc.f > 0.02) {
      gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND);
      gl.uniformMatrix4fv(u.uVP, false, IDENT);
      desenhar(R.tela, IDENT, { tint: [0.02, 0.03, 0.05, 0.42 * pc.f], flat: 1 });
      gl.uniformMatrix4fv(u.uVP, false, mt.VP);
      gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
    }
    if (pc.f > 0.3) gl.clear(gl.DEPTH_BUFFER_BIT);
    const Mc = M(Tv(pc.pos), qM(pc.q));
    const flat = suave(clamp((pc.f - 0.5) * 2, 0, 1)) * 0.9;
    desenhar(R.cartaBorda, Mc, { flat });
    desenhar(R.cartaVerso, Mc, { tex: R.texVerso[carta.deck], flat });
    desenhar(R.cartaFrente, Mc, { tex: R.texFrente, flat, spec: 0.1 * (1 - flat) });
  }

  /* ---------- laço ---------- */
  let raf = 0, camAtual = null;
  function quadro() {
    raf = requestAnimationFrame(quadro);
    const agora = performance.now(); // (o timestamp do rAF pode divergir do relógio das animações)
    if (perdido || !recursos) return;
    const dt = Math.min(0.5, Math.max(0, (agora - ultimo) / 1000)); ultimo = agora;
    const mexe = atualizar(agora, dt);
    if (!mexe && !precisa && !arrastando) return;
    precisa = false;
    render(agora);
  }

  /* ---------- tamanho ---------- */
  function redimensionar() {
    const r = container.getBoundingClientRect();
    dpr = Math.min(opts.dpr || 2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; cam.iniciada = false; } // novo tamanho: câmera vai direto ao enquadramento
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    precisa = true;
  }
  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(redimensionar) : null;
  if (ro) ro.observe(container); else window.addEventListener("resize", redimensionar);

  /* ---------- entrada ---------- */
  const ptrs = new Map();
  let arrastando = false, toque = null, pinca = 0;
  function raioCasa(cx, cy) {
    const r = canvas.getBoundingClientRect();
    const nx = (cx - r.left) / r.width * 2 - 1, ny = 1 - (cy - r.top) / r.height * 2;
    const mt = camAtual || matrizes(cam.alvo, cam.dist, cam.yaw, cam.pe);
    const iv = inv(mt.VP), a = ap4(iv, [nx, ny, -1]), b = ap4(iv, [nx, ny, 1]);
    const d = sub(b, a); if (Math.abs(d[1]) < 1e-6) return null;
    const t = -a[1] / d[1]; if (t < 0) return null;
    return casaEm(a[0] + d[0] * t, a[2] + d[2] * t);
  }
  function onDown(e) {
    canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 1) toque = { x: e.clientX, y: e.clientY, movido: false };
    else { if (toque) toque.movido = true; pinca = distPinca(); }
  }
  function distPinca() { const v = [...ptrs.values()]; return v.length < 2 ? 0 : Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y); }
  function onMove(e) {
    const p = ptrs.get(e.pointerId);
    if (!p) { // hover
      if (e.pointerType === "mouse") { const c = raioCasa(e.clientX, e.clientY); canvas.style.cursor = c != null && opts.aoClicarCasa ? "pointer" : "grab"; }
      return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 1 && toque) {
      if (!toque.movido && Math.hypot(e.clientX - toque.x, e.clientY - toque.y) > 7) toque.movido = true;
      if (toque.movido) {
        arrastando = true; canvas.style.cursor = "grabbing";
        cam.yaw -= dx * 0.0075; cam.pitch = clamp(cam.pitch + dy * 0.005, 0.5, 1.45); precisa = true;
      }
    } else if (ptrs.size === 2) {
      const d = distPinca();
      if (pinca > 0 && d > 0) { cam.zoom = clamp(cam.zoom * pinca / d, 0.25, 1.5); precisa = true; }
      pinca = d;
    }
  }
  function onUp(e) {
    const tinha = ptrs.has(e.pointerId);
    ptrs.delete(e.pointerId);
    if (ptrs.size < 2) pinca = 0;
    if (!tinha) return;
    if (ptrs.size === 0) {
      if (toque && !toque.movido && e.type === "pointerup" && opts.aoClicarCasa) {
        const c = raioCasa(e.clientX, e.clientY);
        if (c != null) try { opts.aoClicarCasa(c); } catch (err) { setTimeout(() => { throw err; }); }
      }
      toque = null; arrastando = false; canvas.style.cursor = "";
    }
  }
  function onWheel(e) { e.preventDefault(); cam.zoom = clamp(cam.zoom * Math.exp(e.deltaY * (e.deltaMode ? 0.05 : 0.0012)), 0.25, 1.5); precisa = true; }
  function onDbl() { cam.yaw = 0; cam.pitch = 1.0; cam.zoom = 1; precisa = true; }
  if (opts.interativo === false) canvas.style.pointerEvents = "none";
  else {
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("dblclick", onDbl);
    canvas.addEventListener("contextmenu", e => e.preventDefault());
  }
  canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); perdido = true; });
  canvas.addEventListener("webglcontextrestored", () => { perdido = false; try { montar(); for (const p of pecas.values()) p.malha = null; precisa = true; } catch (err) { console.error(err); } });

  try { montar(); } catch (err) { console.error("Render3D:", err); canvas.remove(); if (ro) ro.disconnect(); return stub(); }
  redimensionar();
  raf = requestAnimationFrame(quadro);
  if (!fontesProntas()) esperarFontes().then(ok => { if (ok && vivo && recursos && !perdido) { try { texturasComTexto(recursos); precisa = true; } catch (e) { console.warn(e); } } });

  /* ======================= API ======================= */
  const api = {
    ok: true,
    canvas,
    definirJogadores(lista) {
      lista = lista || [];
      const ids = new Set(lista.map(j => j.id));
      for (const id of [...pecas.keys()]) if (!ids.has(id)) { const p = pecas.get(id); concluir(p); pecas.delete(id); }
      for (const j of lista) {
        let p = pecas.get(j.id);
        const cor = j.cor || (TAB.PEOES[j.peao] || {}).cor || "#ccc";
        if (!p) { p = criarPeca(j); pecas.set(j.id, p); }
        else { p.peao = j.peao | 0; p.cor = cor; }
      }
      ordem = lista.map(j => j.id);
      if (cam.foco != null && !pecas.has(cam.foco)) cam.foco = null;
      relayout();
    },
    posicionar(id, casa, o) {
      const p = pecas.get(id); if (!p) return;
      concluir(p);
      p.casa = ((casa | 0) % 40 + 40) % 40; p.preso = !!(o && o.preso) && p.casa === PRIS;
      relayout();
      p.pos = p.rest.slice(); p.yaw = p.restYaw; p.esc = p.restEsc; p.novo = false;
    },
    andar(id, de, passos, dir) {
      const p = pecas.get(id); if (!p) return Promise.resolve();
      concluir(p);
      passos = Math.max(0, passos | 0); dir = dir < 0 ? -1 : 1; de = ((de | 0) % 40 + 40) % 40;
      if (p.casa !== de) { p.casa = de; p.preso = false; relayout(); p.pos = p.rest.slice(); }
      const path = [p.pos.slice()];
      for (let k = 1; k < passos; k++) path.push(posSalto(((de + dir * k) % 40 + 40) % 40));
      p.casa = ((de + dir * passos) % 40 + 40) % 40; p.preso = false;
      relayout();
      if (passos > 0) path.push(p.rest.slice());
      return iniciar(p, { tipo: "andar", path, dur: passos * 170 + 300 });
    },
    pular(id, para, o) {
      const p = pecas.get(id); if (!p) return Promise.resolve();
      concluir(p);
      const de = p.pos.slice(), yaw0 = p.yaw, esc0 = p.esc;
      p.casa = ((para | 0) % 40 + 40) % 40; p.preso = !!(o && o.preso) && p.casa === PRIS;
      relayout();
      const dist = Math.hypot(p.rest[0] - de[0], p.rest[2] - de[2]);
      return iniciar(p, { tipo: "pular", de, yaw0, esc0, alt: 0.7 + dist * 0.12, dur: 600 });
    },
    rolarDados(v) {
      concluirDados();
      const vals = [clamp((v && v[0]) | 0 || 1, 1, 6), clamp((v && v[1]) | 0 || 1, 1, 6)];
      dados = vals.map((val, k) => {
        const sx = k ? 1 : -1;
        const e = [sx * 0.42 + (Math.random() - 0.5) * 0.25, 0, 2.35 + (Math.random() - 0.5) * 0.4];
        const s = [e[0] * 1.5 + (Math.random() - 0.5) * 0.4, 1.7 + Math.random() * 0.3, 4.6 + Math.random() * 0.5];
        const vel = norm([e[0] - s[0], 0, e[2] - s[2]]);
        const qf = qMul(qAx([0, 1, 0], Math.random() * TAU), FACE_Q[val]);
        return { pos: s, q: qf, anim: { s, e, qf, eixo: norm(cross([0, 1, 0], vel)), voltas: TAU * (2 + Math.random() * 1.2),
          wob: norm([Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5]), wobA: 1 + Math.random() * 1.5 } };
      });
      return new Promise(res => {
        animDados = { t0: performance.now(), dur: 900, res };
        animDados.timer = seguro(concluirDados, 940);
        poseDados(0); precisa = true;
      });
    },
    // dados parados mostrando os valores, sem animação (ex.: ao entrar no meio da partida)
    sincronizarDados(v) {
      if (!v || !v[0] || !v[1]) return;
      concluirDados();
      dados = [0, 1].map(k => {
        const val = clamp(v[k] | 0, 1, 6), e = [(k ? 1 : -1) * 0.45, 0, 2.4 + (k ? 0.12 : -0.1)];
        const qf = qMul(qAx([0, 1, 0], k ? 0.35 : -0.25), FACE_Q[val]);
        return { pos: [e[0], DADO_H, e[2]], q: qf, anim: { s: e, e, qf } };
      });
      precisa = true;
    },
    mostrarCarta(deck, txt, o) {
      concluirCarta();
      deck = deck === "arraial" ? "arraial" : "mare";
      const dur = Math.max(800, (o && o.ms) || 2800);
      if (recursos) textura(desenharCarta(deck, txt || "", true), true, recursos.texFrente);
      return new Promise(res => {
        carta = { deck, txt, t0: performance.now(), dur, res };
        carta.timer = seguro(concluirCarta, dur + 40);
        precisa = true;
      });
    },
    atualizarImoveis(pr, cores) {
      props = pr || {}; coresDono = cores || {};
      const agora = performance.now(), quer = new Map();
      for (const [k, v] of Object.entries(props)) {
        if (!v || v.dono == null || !v.casas) continue;
        const i = +k;
        if (v.casas >= 5) quer.set(i + ":h", { casa: i, k: 0, hotel: true });
        else for (let n = 0; n < Math.min(4, v.casas); n++) quer.set(i + ":" + n, { casa: i, k: n, hotel: false });
      }
      for (const [key, c] of construcoes) if (!quer.has(key) && c.saindo == null) c.saindo = primeiraAtualizacao ? agora - 1000 : agora;
      for (const [key, c] of quer) {
        const ex = construcoes.get(key);
        if (!ex || ex.saindo != null) construcoes.set(key, { ...c, t0: primeiraAtualizacao ? agora - 1000 : agora, saindo: null });
      }
      primeiraAtualizacao = false;
      reconstruirImoveis(); precisa = true;
    },
    destacar(casa) { destaque = casa == null || casa < 0 ? null : (casa | 0) % 40; tDestaque = performance.now(); precisa = true; },
    focar(id) { cam.foco = id == null ? null : id; precisa = true; },
    camera(o) {
      o = o || {};
      if (o.yaw != null) cam.yaw = +o.yaw; if (o.pitch != null) cam.pitch = clamp(+o.pitch, 0.5, 1.45); if (o.zoom != null) cam.zoom = clamp(+o.zoom, 0.25, 1.5);
      precisa = true; return { yaw: cam.yaw, pitch: cam.pitch, zoom: cam.zoom };
    },
    // gira a câmera devagar (rad/s; 0 para); usado no fundo do lobby
    girar(v) { giro = +v || 0; precisa = true; },
    margens(m) { margem = { topo: 0, base: 0, esq: 0, dir: 0, ...(m || {}) }; cam.chave = ""; precisa = true; },
    destruir() {
      if (!vivo) return; vivo = false;
      cancelAnimationFrame(raf);
      for (const p of pecas.values()) concluir(p);
      concluirDados(); concluirCarta();
      for (const t of timers) clearTimeout(t); timers.clear();
      if (ro) ro.disconnect(); else window.removeEventListener("resize", redimensionar);
      const lose = gl.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext();
      canvas.remove();
      api.ok = false;
    },
  };
  return api;
}

/* ======================= miniaturas e vitrine dos peões ======================= */
// Mini-cena com um peão só: usada para gerar retratos (imagens) e para a vitrine giratória do lobby.
function miniCena(canvas, glo) {
  let gl = null;
  try { gl = canvas.getContext("webgl", glo) || canvas.getContext("experimental-webgl", glo); } catch (e) { gl = null; }
  if (!gl) return null;
  const prog = programa(gl), cache = new Map();
  const malhaDe = g => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(g.d), gl.STATIC_DRAW); return { b, n: g.d.length / 11 }; };
  function limites(g) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < g.d.length; i += 11) for (let k = 0; k < 3; k++) { const v = g.d[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
    const c = lerp3(lo, hi, 0.5); let r = 0;
    for (let i = 0; i < g.d.length; i += 11) r = Math.max(r, Math.hypot(g.d[i] - c[0], g.d[i + 1] - c[1], g.d[i + 2] - c[2]));
    return { c, r, lo, hi };
  }
  function peca(peao, cor) {
    const k = peao + "|" + cor;
    if (!cache.has(k)) { const g = geoPeca(peao | 0, cor); cache.set(k, { ...malhaDe(g), lim: limites(g) }); }
    return cache.get(k);
  }
  function pedestal() {
    if (cache.has("pedestal")) return cache.get("pedestal");
    const g = new Geo(), Mad = [0.24, 0.1, 0.19];
    lathe(g, m4(), [[0, -0.09], [0.36, -0.09], [0.4, -0.075], [0.4, -0.03], [0.385, -0.012], [0.37, 0], [0, 0]], 48,
      i => i === 2 ? OURO : i === 3 ? shade(OURO, 0.75) : i === 5 ? [0.3, 0.13, 0.24] : Mad);
    const m = malhaDe(g); cache.set("pedestal", m); return m;
  }
  function quadro(w, h, eye, alvo, fov, itens, fundo) {
    gl.viewport(0, 0, w, h);
    const f = fundo || [0, 0, 0, 0];
    gl.clearColor(f[0], f[1], f[2], f[3]); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    gl.useProgram(prog.p); const u = prog.u;
    for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
    const VP = mul(persp(fov, w / h, 0.05, 30), lookAt(eye, alvo, [0, 1, 0]));
    gl.uniformMatrix4fv(u.uVP, false, VP);
    gl.uniform3f(u.uEye, eye[0], eye[1], eye[2]);
    const L = norm(add(scl(norm(sub(eye, alvo)), 0.6), [-0.55, 0.9, 0]));
    gl.uniform3f(u.uL, L[0], L[1], L[2]);
    gl.uniform1f(u.uUseTex, 0); gl.uniform1i(u.uTex, 0); gl.uniform1f(u.uFlat, 0); gl.uniform3f(u.uEmit, 0, 0, 0);
    for (const it of itens) {
      gl.bindBuffer(gl.ARRAY_BUFFER, it.m.b);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 44, 0); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 44, 12);
      gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 44, 24); gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 44, 36);
      gl.uniformMatrix4fv(u.uM, false, it.M);
      gl.uniform4f(u.uTint, 1, 1, 1, 1);
      gl.uniform1f(u.uSpec, it.spec == null ? 0.45 : it.spec);
      gl.drawArrays(gl.TRIANGLES, 0, it.m.n);
    }
  }
  function soltar() { const x = gl.getExtension("WEBGL_lose_context"); if (x) x.loseContext(); }
  return { gl, peca, pedestal, quadro, soltar };
}

// Retratos dos peões como imagens PNG (data URL), com fundo transparente, em 3/4.
// lista: [{ peao, cor }]; devolve um array de strings (ou null sem WebGL).
function retratos(lista, tam) {
  tam = tam || 160;
  const cv = document.createElement("canvas"); cv.width = cv.height = tam;
  const cena = miniCena(cv, { antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
  if (!cena) return null;
  const fov = 0.42, out = [];
  try {
    for (const j of lista) {
      const m = cena.peca(j.peao, j.cor || "#ccc"), { c, r } = m.lim, ang = j.yaw != null ? j.yaw : -0.62, pitch = 0.36;
      const d = r / Math.sin(fov / 2) * 0.98, alvo = [c[0], c[1], c[2]];
      const eye = add(alvo, [0, Math.sin(pitch) * d, Math.cos(pitch) * d]);
      cena.quadro(tam, tam, eye, alvo, fov, [{ m, M: M(Tv(alvo), RY(ang), T(-c[0], -c[1], -c[2])) }]);
      out.push(cv.toDataURL("image/png"));
    }
  } catch (e) { console.warn("Render3D.retratos", e); return null; }
  finally { cena.soltar(); }
  return out;
}

// Vitrine: um peão girando num pedestal (arraste para girar). Devolve { ok, definir(peao, cor), destruir() }.
function vitrine(container, o) {
  o = o || {};
  const nada = { ok: false, definir() {}, destruir() {} };
  if (!container) return nada;
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "display:block;width:100%;height:100%;touch-action:pan-y;cursor:grab;-webkit-tap-highlight-color:transparent";
  container.appendChild(canvas);
  const cena = miniCena(canvas, { antialias: true, alpha: true, premultipliedAlpha: true });
  if (!cena) { canvas.remove(); return nada; }
  const semMov = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let peao = o.peao | 0, cor = o.cor || "#ccc", t0 = performance.now(), yaw = -0.5, arrasto = null, vivo = true, raf = 0, ultimo = performance.now(), precisa = true;
  function tamanho() {
    const r = container.getBoundingClientRect(), dp = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width * dp)), h = Math.max(1, Math.round(r.height * dp));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; precisa = true; }
  }
  function quadro() {
    if (!vivo) return;
    raf = requestAnimationFrame(quadro);
    const agora = performance.now(), dt = Math.min(0.1, (agora - ultimo) / 1000); ultimo = agora;
    const anim = agora - t0 < 700, gira = !semMov() && !arrasto && !document.hidden;
    if (gira) yaw += dt * 0.65;
    if (!gira && !anim && !precisa) return;
    precisa = false;
    tamanho();
    const m = cena.peca(peao, cor), f = clamp((agora - t0) / 520, 0, 1);
    const pop = f < 1 ? 1 - Math.pow(1 - f, 3) * Math.cos(f * 9) * 0.35 : 1, hop = f < 1 ? Math.sin(PI * f) * 0.12 : 0;
    const fov = 0.5, alvo = [0, 0.2, 0], d = 0.5 / Math.sin(fov / 2), pitch = 0.3;
    const eye = [0, alvo[1] + Math.sin(pitch) * d, Math.cos(pitch) * d];
    const esc = 0.33 / Math.max(0.3, m.lim.r) * pop;
    cena.quadro(canvas.width, canvas.height, eye, alvo, fov, [
      { m: cena.pedestal(), M: RY(yaw * 0.25), spec: 0.3 },
      { m, M: M(T(0, hop, 0), RY(yaw), S(Math.min(1.5, esc))) },
    ]);
  }
  canvas.addEventListener("pointerdown", e => { arrasto = { x: e.clientX }; canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId); canvas.style.cursor = "grabbing"; });
  canvas.addEventListener("pointermove", e => { if (!arrasto) return; yaw += (e.clientX - arrasto.x) * 0.012; arrasto.x = e.clientX; precisa = true; });
  const solta = () => { arrasto = null; canvas.style.cursor = "grab"; };
  canvas.addEventListener("pointerup", solta); canvas.addEventListener("pointercancel", solta);
  raf = requestAnimationFrame(quadro);
  return {
    ok: true, canvas,
    definir(p, c) { p = p | 0; c = c || cor; if (p === peao && c === cor) return; peao = p; cor = c; t0 = performance.now(); precisa = true; },
    destruir() { if (!vivo) return; vivo = false; cancelAnimationFrame(raf); cena.soltar(); canvas.remove(); },
  };
}

window.Render3D = { criar, retratos, vitrine, versao: 2 };
})();
