// Batalha Minada — cliente. Mares em 3D (CSS 3D + água em WebGL), posicionamento, batalha e fim de partida.
// Protocolo: POST join -> {token, seat}; GET events (SSE) -> estado; POST action {type: place|shoot|restart}.
"use strict";

const N = 10;
const LETRAS = "ABCDEFGHIJ";
const idx = (r, c) => r * N + c;
const rc = i => [Math.floor(i / N), i % N];
const coord = i => LETRAS[i % N] + (Math.floor(i / N) + 1);
const $ = (s, r = document) => r.querySelector(s);
const ic = (nome, tamanho = 18, o = {}) => Icones.svg(nome, { tamanho, ...o });
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const semMovimento = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const celular = () => matchMedia("(max-width: 819px)").matches;
const guardar = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };
const ler = k => { try { return localStorage.getItem(k); } catch { return null; } };

let S = null;          // estado vindo do servidor
let token = null;
let es = null;
let local = null;      // posicionamento local + marcações
let flagMode = false;  // celular/qualquer: toque marca em vez de atirar
let anterior = null;   // estado anterior (para animar o que mudou)

const ui = {
  aba: "inimigo",
  esperaFechada: false,
  fimVisto: null,
  vista: ler("bm-vista") === "plana" ? "plana" : "3d",
  conectado: false,
};

function resetLocal() {
  local = { gameId: S ? S.gameId : null, ships: [null, null, null], sel: 0, hor: true, hover: null, arrasto: null, flags: new Set() };
}
resetLocal();

/* =====================================================================
   Rede
   ===================================================================== */

async function join() {
  let saved = null;
  try { saved = sessionStorage.getItem("bm-token:" + location.pathname); } catch {}
  try {
    const r = await fetch("join", { method: "POST", body: JSON.stringify({ token: saved }) });
    const data = await r.json();
    if (!r.ok) {
      telaCheia(data.error || "Tente novamente mais tarde.");
      setTimeout(join, 5000);
      return;
    }
    token = data.token;
    try { sessionStorage.setItem("bm-token:" + location.pathname, token); } catch {}
    listen();
  } catch {
    setVez("off", "wifi-off", "Sem conexão", "Não foi possível falar com o servidor. Tentando de novo…");
    setTimeout(join, 2000);
  }
}

function listen() {
  if (es) es.close();
  es = new EventSource("events?token=" + encodeURIComponent(token));
  es.onmessage = e => {
    const novo = JSON.parse(e.data);
    anterior = S;
    S = novo;
    ui.conectado = true;
    if (local.gameId !== S.gameId) { resetLocal(); local.gameId = S.gameId; flagMode = false; }
    eventos(anterior, S);
    render();
  };
  es.onerror = () => {
    ui.conectado = false;
    setVez("off", "wifi-off", "Conexão perdida", "Reconectando…");
    if (es.readyState === EventSource.CLOSED) setTimeout(join, 1500); // servidor reiniciou: entra de novo
  };
}

async function action(payload) {
  try {
    const r = await fetch("action", { method: "POST", body: JSON.stringify({ token, ...payload }) });
    if (!r.ok) toast((await r.json()).error || "Erro", "erro");
    return r.ok;
  } catch { toast("Sem conexão com o servidor", "erro"); return false; }
}

function toast(msg, tipo = "info", icone) { UI.toast(msg, { tipo, icone }); }

/* =====================================================================
   Água (WebGL): um plano animado por tabuleiro. Sem WebGL, fica o gradiente do CSS.
   ===================================================================== */

const Agua = (() => {
  const todas = new Set();
  const VS = "attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }";
  const FS = `precision mediump float;
    uniform vec2 r; uniform float t; uniform vec3 c1, c2, c3;
    void main(){
      vec2 uv = gl_FragCoord.xy / r;
      vec2 q = uv * 6.5;
      float w = 0.;
      for (int i = 0; i < 3; i++) {
        float fi = float(i);
        q += vec2(sin(q.y * 1.25 + t * .55 + fi * 1.7), cos(q.x * 1.1 - t * .5 + fi * 2.3)) * .38;
        w += sin(q.x * .9 + q.y * .7 + t * .35 + fi);
      }
      w /= 3.;
      float k = pow(1. - abs(sin((q.x - q.y) * 1.5 + t * .45)), 10.) + pow(1. - abs(sin((q.x * .8 + q.y * 1.2) * 1.3 - t * .4)), 10.);
      vec3 col = mix(c1, c2, smoothstep(-1., 1., w));
      col += c3 * k * .16;
      col += c3 * smoothstep(.55, 1., w) * .06;
      vec2 d = uv - .5;
      col *= 1. - dot(d, d) * .7;
      gl_FragColor = vec4(col, 1.);
    }`;
  const hex = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

  class A {
    constructor(canvas, cores) {
      this.canvas = canvas;
      this.cores = cores.map(hex);
      const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" });
      this.gl = gl;
      if (!gl) { canvas.classList.add("sem-gl"); return; }
      const sh = (tipo, src) => { const s = gl.createShader(tipo); gl.shaderSource(s, src); gl.compileShader(s); return s; };
      const pr = gl.createProgram();
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { this.gl = null; canvas.classList.add("sem-gl"); return; }
      gl.useProgram(pr);
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(pr, "p");
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      this.u = n => gl.getUniformLocation(pr, n);
      this.uR = this.u("r"); this.uT = this.u("t");
      gl.uniform3fv(this.u("c1"), this.cores[0]); gl.uniform3fv(this.u("c2"), this.cores[1]); gl.uniform3fv(this.u("c3"), this.cores[2]);
      canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); this.gl = null; canvas.classList.add("sem-gl"); });
      todas.add(this);
    }
    tamanho(px) {
      if (!this.gl) return;
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      const n = Math.max(64, Math.min(720, Math.round(px * dpr * .75)));
      if (this.canvas.width !== n) { this.canvas.width = this.canvas.height = n; this.desenhar(performance.now()); }
    }
    desenhar(ms) {
      const gl = this.gl;
      if (!gl) return;
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.uniform2f(this.uR, this.canvas.width, this.canvas.height);
      gl.uniform1f(this.uT, (ms / 1000) % 1000);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  let ultimo = 0;
  function quadro(ms) {
    requestAnimationFrame(quadro);
    if (document.hidden || semMovimento() || ms - ultimo < 33) return; // ~30 qps basta para a água
    ultimo = ms;
    for (const a of todas) if (a.canvas.offsetParent) a.desenhar(ms);
  }
  requestAnimationFrame(quadro);
  return A;
})();

/* =====================================================================
   Modelos dos navios (camadas empilhadas em 3D com SVG: casco, convés, superestrutura)
   ===================================================================== */

const MODELOS = [
  { // Porta-aviões (5)
    W: 500,
    casco: "M22 30 Q10 50 22 70 L380 77 Q466 72 488 50 Q466 28 380 23 Z",
    conves: "M10 19 L392 14 L470 31 Q490 50 470 69 L332 86 L10 81 Q4 50 10 19 Z",
    det: `<path class="c-marca" d="M30 50H452" stroke-dasharray="16 11"/>
      <path class="c-marca2" d="M48 76 L404 26" stroke-dasharray="10 8"/>
      <path class="c-borda" d="M10 19 L392 14 L470 31 Q490 50 470 69 L332 86 L10 81 Q4 50 10 19 Z"/>
      <rect class="c-acento" x="18" y="44" width="10" height="12" rx="2"/>
      <path class="c-elev" d="M140 22h40v10h-40zM210 74h36v9h-36z"/>`,
    sup: "M282 66 L356 66 L360 86 L286 86 Z",
    supDet: `<rect class="c-vidro" x="292" y="69" width="58" height="5" rx="2"/><circle class="c-detalhe" cx="336" cy="80" r="4"/><path class="c-marca" d="M300 80h24"/>`,
    zc: [0, 1, 2], zd: 3, zs: [3.8, 4.6, 5.4, 6.2], zt: 6.8,
  },
  { // Cruzador (3)
    W: 300,
    casco: "M16 33 Q10 50 16 67 L196 75 Q262 70 294 50 Q262 30 196 25 Z",
    conves: "M20 35 Q15 50 20 65 L196 72 Q256 68 286 50 Q256 32 196 28 Z",
    det: `<path class="c-borda" d="M20 35 Q15 50 20 65 L196 72 Q256 68 286 50 Q256 32 196 28 Z"/>
      <path class="c-tabua" d="M28 42H250M28 50H270M28 58H250"/>
      <g class="c-canhao"><rect x="236" y="45" width="40" height="3.4" rx="1.5"/><rect x="236" y="51.6" width="40" height="3.4" rx="1.5"/>
      <rect x="22" y="45" width="40" height="3.4" rx="1.5"/><rect x="22" y="51.6" width="40" height="3.4" rx="1.5"/></g>
      <circle class="c-torre" cx="232" cy="50" r="12"/><circle class="c-torre" cx="66" cy="50" r="12"/>
      <circle class="c-detalhe" cx="232" cy="50" r="4"/><circle class="c-detalhe" cx="66" cy="50" r="4"/>`,
    sup: "M102 37 L178 38 Q190 50 178 62 L102 63 Q96 50 102 37 Z",
    supDet: `<rect class="c-vidro" x="162" y="42" width="6" height="16" rx="2"/><ellipse class="c-chamine" cx="128" cy="50" rx="11" ry="8"/>
      <ellipse class="c-detalhe" cx="128" cy="50" rx="6" ry="4"/><path class="c-marca" d="M146 44v12"/>`,
    zc: [0, 1, 2], zd: 2.8, zs: [3.6, 4.4, 5.2], zt: 5.8,
  },
  { // Submarino (2)
    W: 200,
    casco: "M12 50 Q12 32 42 30 L150 31 Q186 36 193 50 Q186 64 150 69 L42 70 Q12 68 12 50 Z",
    conves: "M16 50 Q16 35 44 33 L150 34 Q182 39 188 50 Q182 61 150 66 L44 67 Q16 65 16 50 Z",
    det: `<path class="c-borda" d="M16 50 Q16 35 44 33 L150 34 Q182 39 188 50 Q182 61 150 66 L44 67 Q16 65 16 50 Z"/>
      <path class="c-tabua" d="M40 50H170"/><path class="c-leme" d="M14 50 L3 41 L3 59 Z"/>
      <circle class="c-detalhe" cx="60" cy="50" r="3"/><circle class="c-detalhe" cx="160" cy="50" r="3"/>`,
    sup: "M86 40 L124 41 Q135 50 124 59 L86 60 Q80 50 86 40 Z",
    supDet: `<path class="c-leme" d="M98 40 L104 30 L110 40 Z M98 60 L104 70 L110 60 Z"/><circle class="c-vidro" cx="114" cy="50" r="3"/><path class="c-marca" d="M92 50h12"/>`,
    zc: [0, 1], zd: 1.7, zs: [2.4, 3.1, 3.8, 4.5], zt: 5,
  },
];

function svgCamada(m, corpo) {
  return `<svg viewBox="0 0 ${m.W} 100" preserveAspectRatio="none" aria-hidden="true">${corpo}</svg>`;
}

// HTML do modelo 3D (deitado na horizontal, proa para a direita). As cores vêm de variáveis CSS.
function modeloHTML(k) {
  const m = MODELOS[k];
  let h = `<div class="navio t${k}">`;
  h += `<div class="navio-sombra">${svgCamada(m, `<path d="${m.casco}"/>`)}</div>`;
  m.zc.forEach((z, j) => { h += `<div class="camada" style="--z:${z}">${svgCamada(m, `<path class="${j ? (j === 1 ? "c-casco-esc" : "c-casco") : "c-quilha"}" d="${m.casco}"/>`)}</div>`; });
  h += `<div class="camada" style="--z:${m.zd}">${svgCamada(m, `<path class="c-conves" d="${m.conves}"/>${m.det}`)}</div>`;
  m.zs.forEach(z => { h += `<div class="camada" style="--z:${z}">${svgCamada(m, `<path class="c-sup-lado" d="${m.sup}"/>`)}</div>`; });
  h += `<div class="camada" style="--z:${m.zt}">${svgCamada(m, `<path class="c-sup" d="${m.sup}"/>${m.supDet}`)}</div>`;
  return h + "</div>";
}

// Ícone plano (vista de cima) para listas.
function navioIcone(k, cls = "") {
  const m = MODELOS[k];
  return `<svg class="navio-icone ${cls}" viewBox="0 0 ${m.W} 100" aria-hidden="true"><path class="i-casco" d="${m.conves}"/><path class="i-sup" d="${m.sup}"/></svg>`;
}

/* =====================================================================
   Tabuleiro 3D
   ===================================================================== */

const INCLINA = { "3d": 40, cel: 32, plana: 0 };
const MARGEM = 0.72;          // moldura, em casas
const LADO = 10 + 2 * MARGEM; // lado do palco, em casas
const PERSP = 2.5;            // perspectiva = PERSP × lado do palco

class Mar {
  constructor(lado) {
    this.lado = lado;
    this.objs = new Map();
    this.h = {};
    const el = document.createElement("div");
    el.className = "mar-wrap mar-" + lado;
    el.innerHTML = `
      <div class="mar-cab">
        <h2>${lado === "inimigo" ? ic("crosshair", 18) + "Mar inimigo" : ic("shield", 18) + "Sua frota"}</h2>
        <div class="mar-cab-dir"></div>
      </div>
      <div class="mar">
        <div class="mar-palco">
          <div class="mar-moldura">
            <div class="rot-col">${[...LETRAS].map(l => `<span>${l}</span>`).join("")}</div>
            <div class="rot-lin">${Array.from({ length: N }, (_, r) => `<span>${r + 1}</span>`).join("")}</div>
            <div class="mar-area">
              <canvas class="agua" aria-hidden="true"></canvas>
              <div class="grade" role="grid" aria-label="${lado === "inimigo" ? "Mar inimigo" : "Sua frota"}"></div>
              <div class="objetos"></div>
            </div>
          </div>
          <div class="mar-frente"></div>
        </div>
        <div class="mar-aviso" hidden></div>
      </div>
      <div class="mar-rodape"></div>`;
    this.el = el;
    this.cena = $(".mar", el);
    this.palco = $(".mar-palco", el);
    this.grade = $(".grade", el);
    this.objetos = $(".objetos", el);
    this.aviso = $(".mar-aviso", el);
    this.cabDir = $(".mar-cab-dir", el);
    this.rodape = $(".mar-rodape", el);
    this.casas = [];
    for (let i = 0; i < N * N; i++) {
      const b = document.createElement("button");
      b.className = "casa";
      b.type = "button";
      b.dataset.i = i;
      b.setAttribute("aria-label", coord(i));
      this.grade.appendChild(b);
      this.casas.push({ el: b, cls: "", txt: "" });
    }
    this.agua = new Agua($("canvas", el), lado === "inimigo" ? ["#06202b", "#0f4656", "#ffb48a"] : ["#05282f", "#0d5a66", "#8ff0f5"]);

    const casaDe = e => { const c = e.target.closest && e.target.closest(".casa"); return c && this.grade.contains(c) ? +c.dataset.i : null; };
    this.grade.addEventListener("click", e => { const i = casaDe(e); if (i != null) this.h.clique?.(i, e); });
    this.grade.addEventListener("contextmenu", e => { const i = casaDe(e); if (i != null && this.h.direito) { e.preventDefault(); this.h.direito(i, e); } });
    this.grade.addEventListener("pointerdown", e => { const i = casaDe(e); if (i != null) this.h.baixo?.(i, e); });
    this.grade.addEventListener("pointermove", e => { if (e.pointerType === "mouse" && !local.arrasto) this.h.passa?.(casaDe(e)); });
    this.grade.addEventListener("pointerleave", e => { if (e.pointerType === "mouse" && !local.arrasto) this.h.passa?.(null); });

    new ResizeObserver(() => this.ajustar()).observe(this.cena);
  }

  // Casa sob um ponto da tela (funciona com o tabuleiro inclinado em 3D).
  casaEm(x, y) {
    const e = document.elementFromPoint(x, y);
    const c = e && e.closest && e.closest(".casa");
    return c && this.grade.contains(c) ? +c.dataset.i : null;
  }

  inclinacao() { return ui.vista === "plana" ? INCLINA.plana : celular() ? INCLINA.cel : INCLINA["3d"]; }

  // Calcula o tamanho da casa para o tabuleiro inclinado caber na área disponível.
  ajustar() {
    const w = this.cena.clientWidth, h = this.cena.clientHeight;
    if (!w || !h) return;
    const t = this.inclinacao() * Math.PI / 180, s = Math.sin(t) / 2;
    const sN = PERSP / (PERSP - s), sF = PERSP / (PERSP + s);
    const fW = sN, fH = Math.cos(t) / 2 * (sN + sF) + .06 * Math.sin(t) + .04;
    const lado = Math.min(w / fW, h / fH) * .97;
    const casa = Math.max(16, Math.min(64, lado / LADO));
    this.el.style.setProperty("--casa", casa.toFixed(2) + "px");
    this.el.style.setProperty("--inclina", this.inclinacao() + "deg");
    this.el.style.setProperty("--persp", (casa * LADO * PERSP).toFixed(0) + "px");
    this.agua.tamanho(casa * N);
  }

  // dados: { celulas: [{cls, txt, rotulo}], objetos: [{chave, criar()}], modo }
  atualizar(d) {
    this.grade.className = "grade" + (d.modo ? " modo-" + d.modo : "");
    d.celulas.forEach((c, i) => {
      const atual = this.casas[i];
      if (atual.cls !== c.cls) { atual.el.className = "casa " + c.cls; atual.cls = c.cls; }
      if (atual.txt !== c.txt) { atual.el.innerHTML = c.txt; atual.txt = c.txt; }
      const rot = coord(i) + (c.rotulo ? ", " + c.rotulo : "");
      if (atual.rot !== rot) { atual.el.setAttribute("aria-label", rot); atual.rot = rot; }
    });
    const vivos = new Set();
    for (const o of d.objetos) {
      vivos.add(o.chave);
      if (!this.objs.has(o.chave)) {
        const el = o.criar();
        this.objetos.appendChild(el);
        this.objs.set(o.chave, el);
      }
    }
    for (const [k, el] of this.objs) if (!vivos.has(k)) { el.remove(); this.objs.delete(k); }
  }

  // Efeito passageiro (respingo, explosão).
  efeito(el, ms) {
    if (semMovimento()) return;
    this.objetos.appendChild(el);
    setTimeout(() => el.remove(), ms);
  }

  tremer() {
    if (semMovimento()) return;
    this.cena.classList.remove("tremor");
    void this.cena.offsetWidth;
    this.cena.classList.add("tremor");
  }

  setAviso(html) {
    this.aviso.hidden = !html;
    if (html && this.aviso.__html !== html) { this.aviso.innerHTML = html; this.aviso.__html = html; }
    if (!html) this.aviso.__html = "";
  }
}

/* ---------- objetos da cena ---------- */

const posCasa = (el, i) => { const [r, c] = rc(i); el.style.setProperty("--c", c); el.style.setProperty("--r", r); return el; };
const div = (cls, html = "") => { const e = document.createElement("div"); e.className = cls; e.innerHTML = html; return e; };

function objNavio(n) {
  const el = div(`obj navio-pos est-${n.estado}${n.hor ? "" : " vertical"}${n.fantasma ? " fantasma " + (n.ok ? "f-ok" : "f-ruim") : ""}`, modeloHTML(n.k));
  el.style.setProperty("--tam", MODELOS[n.k].W / 100);
  return posCasa(el, n.anchor);
}
function objFogo(i, alto) {
  const el = div("obj bb fogo" + (alto ? " alto" : ""),
    `<span class="chama c1"></span><span class="chama c2"></span><span class="chama c3"></span><span class="fumaca f1"></span><span class="fumaca f2"></span>`);
  return posCasa(el, i);
}
function objFumaca(i) { return posCasa(div("obj bb fumaceira", `<span class="fumaca f1"></span><span class="fumaca f2"></span>`), i); }
function objDestroco(i) {
  return posCasa(div("obj destroco", `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M30 38 L58 30 L70 52 L48 66 L28 58 Z"/><path class="d2" d="M62 64 L76 60 L74 74 L60 76 Z"/><path class="d2" d="M22 26 L32 24 L30 33 Z"/></svg>`), i);
}
function objBoia(i) {
  return posCasa(div("obj bb boia", `<svg viewBox="0 0 40 60" aria-hidden="true"><path class="b-mastro" d="M20 8V46"/><path class="b-bandeira" d="M21 8 L36 14 L21 20 Z"/><ellipse class="b-base" cx="20" cy="48" rx="11" ry="6"/><path class="b-faixa" d="M9 47 Q20 52 31 47"/></svg>`), i);
}
function objUltimo(i) { return posCasa(div("obj ultimo-anel"), i); }

function efRespingo(i) {
  const el = posCasa(div("obj efeito"), i);
  el.innerHTML = `<span class="onda o1"></span><span class="onda o2"></span>`;
  const bb = posCasa(div("obj bb respingo"), i);
  for (let k = 0; k < 9; k++) {
    const g = document.createElement("span");
    g.className = "gota";
    g.style.setProperty("--dx", ((k - 4) * .09 + (Math.random() * .06 - .03)).toFixed(3));
    g.style.setProperty("--dy", (-.45 - Math.random() * .55).toFixed(3));
    g.style.animationDelay = (Math.random() * 80).toFixed(0) + "ms";
    bb.appendChild(g);
  }
  return [el, bb];
}
function efExplosao(i, grande, atraso = 0) {
  const bb = posCasa(div("obj bb explosao" + (grande ? " grande" : ""), `<span class="clarao"></span><span class="bola"></span>`), i);
  for (let k = 0; k < 10; k++) {
    const f = document.createElement("span");
    const a = Math.random() * Math.PI - Math.PI, d = .35 + Math.random() * .7;
    f.className = "faisca";
    f.style.setProperty("--dx", (Math.cos(a) * d).toFixed(3));
    f.style.setProperty("--dy", (Math.sin(a) * d).toFixed(3));
    bb.appendChild(f);
  }
  const anel = posCasa(div("obj efeito choque", `<span class="onda o1"></span>`), i);
  if (atraso) [bb, anel].forEach(e => e.style.setProperty("--atraso", atraso + "ms"));
  return [bb, anel];
}

/* =====================================================================
   Frota: posicionamento local e leitura do tabuleiro
   ===================================================================== */

function celulasNavio(anchor, size, hor) {
  const [r, c] = rc(anchor), out = [];
  for (let k = 0; k < size; k++) {
    const rr = hor ? r : r + k, cc = hor ? c + k : c;
    if (rr >= N || cc >= N) return null;
    out.push(idx(rr, cc));
  }
  return out;
}

function ocupacao() {
  const g = Array(N * N).fill(-1);
  local.ships.forEach((s, k) => s && s.cells.forEach(i => (g[i] = k)));
  return g;
}

// Encaixa o navio k com a casa `i` sob o ponteiro (deslocada por `off` casas), sem sair do mar.
function encaixe(k, i, hor, off = 0) {
  const size = S.ships[k].size;
  let [r, c] = rc(i);
  if (hor) c = Math.max(0, Math.min(N - size, c - off)); else r = Math.max(0, Math.min(N - size, r - off));
  const anchor = idx(r, c);
  const cells = celulasNavio(anchor, size, hor);
  const g = ocupacao();
  return { k, anchor, hor, cells, ok: cells.every(x => g[x] === -1 || g[x] === k) };
}

function proximoLivre() {
  const k = local.ships.findIndex(s => !s);
  return k === -1 ? null : k;
}

function colocar(p) {
  local.ships[p.k] = { cells: p.cells, anchor: p.anchor, hor: p.hor };
  local.sel = proximoLivre();
}

function frotaAleatoria() {
  local.ships = [null, null, null];
  S.ships.forEach((t, k) => {
    let p;
    do p = encaixe(k, Math.floor(Math.random() * N * N), Math.random() < .5);
    while (!p.ok);
    colocar(p);
  });
  local.sel = null;
  local.arrasto = null;
}

function girar() {
  if (!S || S.phase !== "setup" || S.me.ready) return;
  const a = local.arrasto;
  if (a || local.sel != null) {
    local.hor = !local.hor;
    atualizarMares();
    renderLateral();
    return;
  }
  // nada selecionado: gira o navio sob o mouse
  const g = ocupacao();
  const k = local.hover != null ? g[local.hover] : -1;
  if (k >= 0) girarNoLugar(k);
}

function girarNoLugar(k) {
  const s = local.ships[k];
  local.ships[k] = null;
  const p = encaixe(k, s.anchor, !s.hor);
  if (p.ok) colocar(p);
  else { local.ships[k] = s; toast("Sem espaço para girar aqui", "alerta"); }
  local.sel = proximoLivre();
  render();
}

function salvarFrota() {
  try { sessionStorage.setItem("bm-frota:" + location.pathname, JSON.stringify({ gameId: S.gameId, ships: local.ships })); } catch {}
}

// Separa casas de navio em navios inteiros (os tipos dados), em linha reta. Devolve null se não der.
function decompor(celulas, tipos) {
  const resto = new Set(celulas), out = [];
  if (tipos.reduce((a, t) => a + t.size, 0) !== resto.size) return null;
  function rec(lista) {
    if (!resto.size) return !lista.length;
    const i0 = Math.min(...resto);
    for (let j = 0; j < lista.length; j++) {
      for (const hor of [true, false]) {
        const cells = celulasNavio(i0, lista[j].size, hor);
        if (!cells || !cells.every(x => resto.has(x))) continue;
        cells.forEach(x => resto.delete(x));
        out.push({ k: lista[j].k, cells, hor, anchor: i0 });
        if (rec(lista.filter((_, q) => q !== j))) return true;
        out.pop();
        cells.forEach(x => resto.add(x));
      }
    }
    return false;
  }
  return rec(tipos) ? out : null;
}

function naviosDoTabuleiro(view, tipos, guardada) {
  if (guardada && guardada.every((s, k) => !tipos.some(t => t.k === k) || (s && s.cells.every(i => view[i])))) {
    return tipos.map(t => ({ k: t.k, ...guardada[t.k] }));
  }
  const cel = [];
  view.forEach((v, i) => { if (v === "S" || v === "H" || v === "X") cel.push(i); });
  return decompor(cel, tipos) || [];
}

function frotaGuardada() {
  try {
    const g = JSON.parse(sessionStorage.getItem("bm-frota:" + location.pathname) || "null");
    return g && g.gameId === S.gameId ? g.ships : null;
  } catch { return null; }
}

/* =====================================================================
   Montagem dos dados de cada mar
   ===================================================================== */

function celulaDe(v, flag) {
  if (v === "H") return { cls: "acerto", txt: "", rotulo: "acerto" };
  if (v === "X") return { cls: "afundada", txt: "", rotulo: "navio afundado" };
  if (v && v[0] === "M") {
    const n = +v.slice(1);
    return { cls: "aberta n" + n, txt: n ? `<span class="num">${n}</span>` : "", rotulo: n ? `água, ${n} ao redor` : "água, nada ao redor" };
  }
  if (v === "S") return { cls: "ocupada", txt: "", rotulo: "seu navio" };
  if (flag) return { cls: "marcada", txt: "", rotulo: "marcada" };
  return { cls: "", txt: "", rotulo: "" };
}

function dadosMeu() {
  const objetos = [];
  if (S.phase === "setup" && !S.me.ready) {
    const g = ocupacao();
    const celulas = g.map(k => ({ cls: k >= 0 ? "ocupada" : "", txt: "", rotulo: k >= 0 ? S.ships[k].name : "" }));
    local.ships.forEach((s, k) => s && objetos.push({ chave: `n${k}:${s.anchor}:${s.hor}`, criar: () => objNavio({ k, ...s, estado: "ok" }) }));
    const sel = local.arrasto ? local.arrasto.k : local.sel;
    if (sel != null && local.hover != null) {
      const p = encaixe(sel, local.hover, local.hor, local.arrasto ? local.arrasto.off : 0);
      objetos.push({ chave: `f${sel}:${p.anchor}:${p.hor}:${p.ok}`, criar: () => objNavio({ ...p, estado: "ok", fantasma: true }) });
    }
    return { celulas, objetos, modo: "posicionar" };
  }
  const view = S.me.board;
  const tipos = S.ships.map((t, k) => ({ k, size: t.size }));
  for (const n of naviosDoTabuleiro(view, tipos, frotaGuardada())) {
    const atingidas = n.cells.filter(i => view[i] === "H" || view[i] === "X");
    const estado = atingidas.length === n.cells.length ? "afundado" : atingidas.length ? "avariado" : "ok";
    objetos.push({ chave: `n${n.k}:${n.anchor}:${n.hor}:${estado}`, criar: () => objNavio({ ...n, estado }) });
  }
  view.forEach((v, i) => {
    if (v === "H") objetos.push({ chave: "fogo" + i, criar: () => objFogo(i, true) });
    if (v === "X") objetos.push({ chave: "fuma" + i, criar: () => objFumaca(i) });
  });
  const ult = S.lastShot && S.lastShot.by !== S.seat ? S.lastShot.i : null;
  if (ult != null && S.phase !== "setup") objetos.push({ chave: "ult" + ult, criar: () => objUltimo(ult) });
  return { celulas: view.map(v => celulaDe(v)), objetos, modo: "" };
}

function dadosInimigo() {
  const view = S.enemy.board, over = S.phase === "over";
  const objetos = [];
  const tipos = S.ships.map((t, k) => ({ k, size: t.size })).filter(t => over || S.enemy.fleet[t.k].sunk);
  const navios = tipos.length ? naviosDoTabuleiro(view, tipos, null) : [];
  const noNavio = new Set();
  for (const n of navios) {
    const atingidas = n.cells.filter(i => view[i] === "H" || view[i] === "X");
    const estado = atingidas.length === n.cells.length ? "afundado" : atingidas.length ? "avariado" : "revelado";
    n.cells.forEach(i => noNavio.add(i));
    objetos.push({ chave: `n${n.k}:${n.anchor}:${n.hor}:${estado}`, criar: () => objNavio({ ...n, estado }) });
  }
  view.forEach((v, i) => {
    if (v === "H") {
      if (!noNavio.has(i)) objetos.push({ chave: "dest" + i, criar: () => objDestroco(i) });
      objetos.push({ chave: "fogo" + i + noNavio.has(i), criar: () => objFogo(i, noNavio.has(i)) });
    }
    if (v === "X") objetos.push({ chave: "fuma" + i, criar: () => objFumaca(i) });
    if (!v && local.flags.has(i)) objetos.push({ chave: "boia" + i, criar: () => objBoia(i) });
  });
  const ult = S.lastShot && S.lastShot.by === S.seat ? S.lastShot.i : null;
  if (ult != null && S.phase !== "setup") objetos.push({ chave: "ult" + ult, criar: () => objUltimo(ult) });
  const minhaVez = S.phase === "battle" && S.current === S.seat;
  return {
    celulas: view.map((v, i) => celulaDe(v, !v && local.flags.has(i))),
    objetos,
    modo: S.phase !== "battle" ? "" : flagMode ? "marcar" : minhaVez ? "mira" : "espera",
  };
}

/* =====================================================================
   Interação com os mares
   ===================================================================== */

const marInimigo = new Mar("inimigo");
const marMeu = new Mar("meu");
$("#mares").append(marInimigo.el, marMeu.el);

function alternarMarca(i) {
  if (!S || S.phase !== "battle" || S.enemy.board[i]) return;
  local.flags.has(i) ? local.flags.delete(i) : local.flags.add(i);
  atualizarMares();
}

marInimigo.h.clique = i => {
  if (!S || S.phase !== "battle") return;
  if (flagMode) return alternarMarca(i);
  if (S.enemy.board[i]) return;
  if (S.current !== S.seat) return toast("Aguarde sua vez", "alerta", "hourglass");
  if (local.flags.has(i)) { local.flags.delete(i); }
  action({ type: "shoot", cell: i });
};
marInimigo.h.direito = i => alternarMarca(i);

// --- posicionamento (mouse, toque e arrasto) ---
function emPosicionamento() { return S && S.phase === "setup" && !S.me.ready; }

marMeu.h.passa = i => {
  if (!emPosicionamento()) return;
  if (local.hover !== i) { local.hover = i; atualizarMares(); }
};
marMeu.h.direito = i => { if (emPosicionamento()) { local.hover = i; girar(); } };
marMeu.h.baixo = (i, e) => {
  if (!emPosicionamento() || e.button > 0) return;
  e.preventDefault();
  const k = ocupacao()[i];
  if (k >= 0) {
    const s = local.ships[k];
    local.arrasto = { k, orig: s, off: s.cells.indexOf(i), inicio: i, moveu: false };
    local.ships[k] = null;
    local.hor = s.hor;
  } else if (local.sel != null) {
    local.arrasto = { k: local.sel, off: 0, inicio: i, moveu: false };
  } else return;
  local.hover = i;
  iniciarArrasto(e);
};

function iniciarArrasto(e) {
  const x0 = e.clientX, y0 = e.clientY;
  const mover = ev => {
    const a = local.arrasto;
    if (!a) return;
    if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 6) a.moveu = true;
    const i = marMeu.casaEm(ev.clientX, ev.clientY);
    if (i !== local.hover) { local.hover = i; atualizarMares(); }
  };
  const soltar = ev => {
    removeEventListener("pointermove", mover);
    removeEventListener("pointerup", soltar);
    removeEventListener("pointercancel", soltar);
    const a = local.arrasto;
    local.arrasto = null;
    if (!a || !emPosicionamento()) return;
    const i = ev.type === "pointercancel" ? null : marMeu.casaEm(ev.clientX, ev.clientY);
    if (a.orig && !a.moveu) { // toque num navio do mar: gira no lugar
      local.ships[a.k] = a.orig;
      girarNoLugar(a.k);
      return;
    }
    if (i == null) {
      if (a.orig) local.ships[a.k] = a.orig;
      else if (a.daDoca && !a.moveu) local.sel = a.k;
    } else {
      const p = encaixe(a.k, i, local.hor, a.off);
      if (p.ok) colocar(p);
      else {
        if (a.orig) local.ships[a.k] = a.orig;
        toast("Não cabe aí", "alerta");
      }
    }
    if (ev.pointerType !== "mouse") local.hover = null;
    render();
  };
  addEventListener("pointermove", mover);
  addEventListener("pointerup", soltar);
  addEventListener("pointercancel", soltar);
  atualizarMares();
}

// Arrastar da doca (cartões dos navios).
document.addEventListener("pointerdown", e => {
  const cartao = e.target.closest && e.target.closest(".doca-navio");
  if (!cartao || !emPosicionamento() || e.button > 0) return;
  e.preventDefault();
  const k = +cartao.dataset.k;
  if (local.ships[k]) { local.hor = local.ships[k].hor; local.ships[k] = null; }
  local.sel = k;
  local.arrasto = { k, off: Math.floor(S.ships[k].size / 2), daDoca: true, moveu: false };
  local.hover = null;
  iniciarArrasto(e);
  renderLateral();
});

/* =====================================================================
   Renderização
   ===================================================================== */

function setVez(estado, icone, titulo, sub) {
  const v = $("#vez");
  v.className = "vez vez--" + estado;
  const html = `<span class="vez-ic">${ic(icone, 22, { classe: icone === "loader-circle" ? "ui-girando" : "" })}</span>
    <div class="vez-txt"><b>${esc(titulo)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</div>`;
  if (v.__html !== html) { v.innerHTML = html; v.__html = html; }
}

function notaAdversario() {
  const e = S.enemy;
  if (!e.joined) return "Aguardando o adversário entrar";
  if (!e.connected) return "Adversário desconectado — aguardando ele voltar";
  return "";
}

function renderVez() {
  const opp = notaAdversario();
  if (S.phase === "setup") {
    if (!S.me.ready) {
      const n = local.ships.filter(Boolean).length;
      setVez("setup", "anchor", "Posicione sua frota",
        opp || (S.enemy.ready ? "O adversário já está pronto" : `${n} de ${S.ships.length} navios no mar`));
    } else setVez("espera", "hourglass", "Frota pronta", opp || "Aguardando o adversário posicionar a frota");
    document.title = "Batalha Minada";
    return;
  }
  if (S.phase === "over") {
    const won = S.winner === S.seat;
    setVez(won ? "vitoria" : "derrota", won ? "trophy" : "skull", won ? "Você venceu!" : "Você perdeu", "Fim de partida · peça a revanche");
    document.title = (won ? "Vitória" : "Derrota") + " · Batalha Minada";
    return;
  }
  const minha = S.current === S.seat;
  if (minha) setVez("minha", "crosshair", "Sua vez", opp || (flagMode ? "Modo marcar ligado: toque para pôr boias" : "Atire no mar inimigo. Acertou? Atira de novo."));
  else setVez("deles", "hourglass", "Vez do adversário", opp || "Ele está mirando no seu mar…");
  document.title = (minha ? "Sua vez · " : "") + "Batalha Minada";
}

function renderTopo() {
  const eu = $("#eu");
  const html = `${ic("user", 12)}Jogador ${S.seat + 1}`;
  if (eu.__html !== html) { eu.innerHTML = html; eu.__html = html; eu.className = "ui-selo selo-eu"; }
  const bv = $("#btn-vista");
  const nome = ui.vista === "plana" ? "square" : "box";
  if (bv.__ic !== nome) { bv.innerHTML = ic(nome, 18); bv.__ic = nome; }
  bv.setAttribute("aria-pressed", ui.vista === "3d");
}

function atualizarMares() {
  if (!S) return;
  marMeu.atualizar(dadosMeu());
  marInimigo.atualizar(dadosInimigo());
}

function renderMares() {
  const fase = S.phase, pronto = S.me.ready;
  const minha = fase === "battle" && S.current === S.seat;
  const posicionando = fase === "setup" && !pronto;
  let ativo = posicionando ? "meu" : fase === "battle" ? (minha ? "inimigo" : "meu") : fase === "setup" ? "meu" : "nenhum";
  document.body.dataset.fase = fase;
  document.body.dataset.ativo = ativo;
  document.body.classList.toggle("posicionando", posicionando);
  document.body.classList.toggle("marcando", flagMode);

  // abas (celular)
  if (posicionando) ui.aba = "meu";
  marInimigo.el.classList.toggle("oculto-cel", ui.aba !== "inimigo");
  marMeu.el.classList.toggle("oculto-cel", ui.aba !== "meu");
  marInimigo.el.hidden = posicionando;
  document.querySelectorAll("#abas [data-aba]").forEach(b => {
    b.setAttribute("aria-selected", b.dataset.aba === ui.aba);
    b.classList.toggle("tem-acao", b.dataset.aba === ativo && b.dataset.aba !== ui.aba);
  });

  // cabeçalhos dos mares
  const inimigosVivos = S.enemy.fleet.filter(f => !f.sunk).length;
  const meusVivos = S.ships.filter((t, k) => S.me.fleet[k].hits < t.size).length;
  marInimigo.cabDir.innerHTML = (minha ? `<span class="ui-selo ui-selo--acento selo-alvo">${ic("crosshair", 12)}Alvo</span>` : "") +
    `<span class="ui-selo">${ic("ship", 12)}${inimigosVivos}/${S.ships.length} navios</span>`;
  marMeu.cabDir.innerHTML = posicionando ? `<span class="ui-selo">${ic("anchor", 12)}${local.ships.filter(Boolean).length}/${S.ships.length} no mar</span>` :
    (fase === "battle" && !minha ? `<span class="ui-selo ui-selo--perigo">${ic("siren", 12)}Sob ataque</span>` : "") +
    `<span class="ui-selo">${ic("ship", 12)}${meusVivos}/${S.ships.length} navios</span>`;

  // avisos sobre os mares
  if (fase === "setup" && pronto) {
    marInimigo.setAviso(`<div class="aviso-radar">${radarMini()}</div><b>${S.enemy.joined ? "Adversário posicionando a frota" : "Aguardando adversário"}</b><small>A batalha começa quando os dois confirmarem.</small>`);
  } else marInimigo.setAviso("");
  marMeu.setAviso("");

  // barra de ferramentas do mar inimigo
  const rod = fase === "battle" ? `
    <div class="ui-segmentos modo-tiro" role="group" aria-label="Ação ao tocar no mar inimigo">
      <button data-acao="modo" data-modo="tiro" aria-pressed="${!flagMode}">${ic("crosshair", 16)}Atirar</button>
      <button data-acao="modo" data-modo="marca" aria-pressed="${flagMode}">${ic("flag", 16)}Marcar</button>
    </div>
    <span class="rodape-dica">${ic("mouse-pointer-click", 14)}Botão direito marca uma boia</span>` : "";
  if (marInimigo.rodape.__html !== rod) { marInimigo.rodape.innerHTML = rod; marInimigo.rodape.__html = rod; }

  [marMeu, marInimigo].forEach(m => m.ajustar());
  atualizarMares();
}

function radarMini() {
  return `<svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="27" class="rm-fundo"/><circle cx="30" cy="30" r="17" class="rm-linha"/><circle cx="30" cy="30" r="7" class="rm-linha"/><g class="radar-varredura"><path d="M30 30 L57 30 A27 27 0 0 0 49.1 10.9 Z" class="rm-varre"/></g></svg>`;
}

/* ---------- painel lateral ---------- */

function pips(n, cheios, cls = "") {
  let h = `<span class="pips ${cls}">`;
  for (let j = 0; j < n; j++) h += `<i class="${j < cheios ? "cheio" : ""}"></i>`;
  return h + "</span>";
}

function linkConvite() { return (S && S.addresses && S.addresses[0]) || location.href; }
function codigoSala() { const m = /\/s\/([A-Z]{4})\//.exec(location.pathname); return m ? m[1] : ""; }

function cartaoConvite() {
  return `<section class="ui-painel cartao convite-cartao">
    <div class="cartao-cab"><h3>${ic("user-plus", 18)}Convide o adversário</h3>${codigoSala() ? `<span class="ui-selo ui-selo--info">${ic("hash", 12)}${codigoSala()}</span>` : ""}</div>
    <div class="convite">
      <span class="ui-input-icone convite-campo"><i data-icone="link"></i><input class="ui-input" id="lat-link" readonly value="${esc(linkConvite())}" aria-label="Link da sala"></span>
      <button class="ui-btn ui-btn--icone" data-acao="copiar" data-alvo="lat-link" aria-label="Copiar link" data-dica="Copiar">${ic("copy", 18)}</button>
    </div>
  </section>`;
}

function cartaoAdversario() {
  const e = S.enemy;
  const [cor, icone, txt] = !e.joined ? ["var(--ui-suave)", "hourglass", "Ainda não entrou"] :
    !e.connected ? ["var(--ui-alerta)", "wifi-off", "Desconectado"] :
    S.phase === "setup" ? (e.ready ? ["var(--ui-ok)", "circle-check", "Frota pronta"] : ["var(--ui-info)", "anchor", "Posicionando a frota"]) :
    ["var(--ui-ok)", "wifi", "Conectado"];
  return `<div class="adv-linha" style="--p-cor:${cor}"><span class="ui-avatar ui-avatar--p avatar-inimigo">${2 - S.seat}</span>
    <div class="ui-cresce"><b>Adversário</b><small>${ic(icone, 13)}${txt}</small></div><span class="ui-ponto${e.connected ? " ui-ponto--pulsa" : ""}"></span></div>`;
}

function painelPosicionamento() {
  const n = local.ships.filter(Boolean).length, total = S.ships.length;
  const sel = local.arrasto ? local.arrasto.k : local.sel;
  const cartoes = S.ships.map((t, k) => {
    const posto = !!local.ships[k], ativo = sel === k;
    return `<button class="doca-navio${posto ? " posto" : ""}${ativo ? " ativo" : ""}" data-k="${k}" aria-pressed="${ativo}"
        aria-label="${esc(t.name)}, ${t.size} casas${posto ? ", no mar" : ""}">
      <span class="doca-palco"><span class="doca-agua"></span><span class="doca-modelo" style="--tam:${t.size}">${modeloHTML(k)}</span></span>
      <span class="doca-info"><b>${esc(t.name)}</b>${pips(t.size, t.size, "pips-navio")}</span>
      <span class="doca-estado">${posto ? ic("circle-check", 18) : ativo ? ic("mouse-pointer-click", 18) : ic("grip-vertical", 18)}</span>
    </button>`;
  }).join("");
  return `<section class="ui-painel cartao doca">
    <div class="cartao-cab"><h3>${ic("anchor", 18)}Sua frota</h3><span class="ui-selo ${n === total ? "ui-selo--ok" : ""}">${n}/${total} no mar</span></div>
    <div class="doca-lista">${cartoes}</div>
    <div class="doca-acoes">
      <button class="ui-btn" data-acao="girar" aria-label="Girar navio (tecla R)">${ic("rotate-cw", 18)}<span>${local.hor ? "Horizontal" : "Vertical"}</span><span class="ui-kbd">R</span></button>
      <button class="ui-btn" data-acao="aleatorio">${ic("shuffle", 18)}<span>Aleatório</span></button>
      <button class="ui-btn ui-btn--fantasma ui-btn--icone" data-acao="limpar" aria-label="Tirar todos do mar" data-dica="Limpar"${n ? "" : " disabled"}>${ic("eraser", 18)}</button>
    </div>
    <button class="ui-btn ui-btn--pri ui-btn--g ui-btn--bloco confirmar" data-acao="confirmar"${n === total ? "" : " disabled"}>${ic("check", 20)}Confirmar frota</button>
    <ul class="dicas">
      <li>${ic("mouse-pointer-click", 15)}Clique no mar ou arraste um navio da lista.</li>
      <li>${ic("move", 15)}Arraste um navio no mar para mudar de lugar; toque nele para girar.</li>
      <li>${ic("rotate-cw", 15)}<span class="ui-kbd">R</span> ou botão direito gira o navio.</li>
    </ul>
  </section>`;
}

function iconeLog(m) {
  if (/venceu/.test(m)) return ["trophy", "l-vitoria"];
  if (/afundado/.test(m)) return ["skull", "l-afundou"];
  if (/acertou/.test(m)) return ["flame", "l-acerto"];
  if (/água/.test(m)) return ["droplet", "l-agua"];
  if (/posicionou/.test(m)) return ["anchor", "l-info"];
  if (/Revanche/.test(m)) return ["refresh-cw", "l-info"];
  if (/iniciada/.test(m)) return ["swords", "l-info"];
  return ["info", "l-info"];
}

function textoLog(m) {
  const eu = `Jogador ${S.seat + 1}`, ele = `Jogador ${2 - S.seat}`;
  let t = esc(m).split(eu).join("Você").split(ele).join("Adversário");
  t = t.replace(/Você → /, "Você atirou em ").replace(/Adversário → /, "Adversário atirou em ");
  return t.replace(/\b([A-J](?:10|[1-9])):/, "<b>$1</b>:");
}

function painelRegistro() {
  const itens = S.log.slice(-7).reverse().map((m, j) => {
    const [nome, cls] = iconeLog(m);
    return `<li class="${cls}${j === 0 ? " recente" : ""}"><span class="log-ic">${ic(nome, 15)}</span><span>${textoLog(m)}</span></li>`;
  }).join("");
  return `<section class="ui-painel cartao registro">
    <div class="cartao-cab"><h3>${ic("scroll-text", 18)}Registro</h3></div>
    <ul class="log">${itens || `<li class="l-info"><span class="log-ic">${ic("info", 15)}</span><span>Nada ainda.</span></li>`}</ul>
  </section>`;
}

function painelPlacar() {
  const meusAcertos = S.enemy.board.filter(v => v === "H" || v === "X").length;
  const delesAcertos = S.me.board.filter(v => v === "H" || v === "X").length;
  const prec = (a, t) => t ? Math.round(a / t * 100) + "%" : "—";
  const afundei = S.enemy.fleet.filter(f => f.sunk).length;
  const perdi = S.ships.filter((t, k) => S.me.fleet[k].hits >= t.size).length;
  const minha = S.phase === "battle" && S.current === S.seat, deles = S.phase === "battle" && !minha;
  const col = (quem, cls, tiros, acertos, afund, ativo, av) => `
    <div class="placar-col ${cls}${ativo ? " ativo" : ""}">
      <div class="placar-quem"><span class="ui-avatar ui-avatar--p ${av}">${quem === "Você" ? S.seat + 1 : 2 - S.seat}</span><b>${quem}</b>${ativo ? `<span class="placar-vez">${ic("crosshair", 12)}vez</span>` : ""}</div>
      <div class="placar-num"><b>${afund}</b><small>afundados</small></div>
      <dl><div><dt>Tiros</dt><dd>${tiros}</dd></div><div><dt>Acertos</dt><dd>${acertos}</dd></div><div><dt>Precisão</dt><dd>${prec(acertos, tiros)}</dd></div></dl>
    </div>`;
  return `<section class="ui-painel cartao placar">
    ${col("Você", "voce", S.me.fired, meusAcertos, afundei, minha, "avatar-eu")}
    <div class="placar-vs">×</div>
    ${col("Adversário", "ele", S.enemy.fired, delesAcertos, perdi, deles, "avatar-inimigo")}
  </section>`;
}

function painelFrotas() {
  const inimiga = S.ships.map((t, k) => {
    const sunk = S.enemy.fleet[k].sunk;
    return `<li class="${sunk ? "afundado" : ""}">${navioIcone(k)}<span class="fr-nome">${esc(t.name)}</span>
      ${sunk ? `<span class="ui-selo ui-selo--acento">${ic("skull", 12)}afundado</span>` : `<span class="fr-tam">${t.size} casas</span>`}</li>`;
  }).join("");
  const minha = S.ships.map((t, k) => {
    const h = S.me.fleet[k].hits, sunk = h >= t.size;
    return `<li class="${sunk ? "afundado" : h ? "avariado" : ""}">${navioIcone(k)}<span class="fr-nome">${esc(t.name)}</span>${pips(t.size, h, "pips-dano")}</li>`;
  }).join("");
  return `<section class="ui-painel cartao frotas">
    <div class="cartao-cab"><h3>${ic("crosshair", 18)}Frota inimiga</h3></div>
    <ul class="frota">${inimiga}</ul>
    <div class="cartao-cab"><h3>${ic("shield", 18)}Sua frota</h3></div>
    <ul class="frota">${minha}</ul>
  </section>`;
}

function painelFim() {
  const won = S.winner === S.seat;
  return `<section class="ui-painel cartao fim-lateral ${won ? "vitoria" : "derrota"}">
    <div class="cartao-cab"><h3>${ic(won ? "trophy" : "skull", 18)}${won ? "Vitória" : "Derrota"}</h3></div>
    <button class="ui-btn ui-btn--pri ui-btn--g ui-btn--bloco" data-acao="revanche">${ic("refresh-cw", 20)}Revanche</button>
  </section>`;
}

function renderLateral() {
  if (!S) return;
  const lat = $("#lateral");
  let h = "";
  if (S.phase === "setup") {
    if (!S.me.ready) h += painelPosicionamento();
    else h += `<section class="ui-painel cartao pronto-cartao"><div class="aviso-radar">${radarMini()}</div>
      <div><h3>Frota confirmada</h3><p class="ui-sub">${S.enemy.ready ? "Começando…" : "Aguardando o adversário posicionar a frota."}</p></div></section>`;
    h += `<section class="ui-painel cartao">${cartaoAdversario()}</section>`;
    if (!S.enemy.joined) h += cartaoConvite();
    h += painelRegistro();
  } else {
    if (S.phase === "over") h += painelFim();
    h += painelPlacar() + painelFrotas() + painelRegistro();
    h += `<p class="legenda">${ic("info", 14)}Cada água mostra quantas partes de navio há nas 8 casas vizinhas.${S.expandir ? " Zero abre a área ao redor." : ""}</p>`;
  }
  if (lat.__html !== h) {
    const foco = document.activeElement && lat.contains(document.activeElement) ? document.activeElement.dataset.acao : null;
    lat.innerHTML = h;
    lat.__html = h;
    Icones.montar(lat);
    if (foco) { const f = lat.querySelector(`[data-acao="${foco}"]`); f && f.focus(); }
  }
}

/* ---------- sobreposições: espera, fim, sala cheia ---------- */

function renderSobreposicoes() {
  const espera = $("#espera");
  const mostrarEspera = !S.enemy.joined && !ui.esperaFechada;
  if (mostrarEspera) {
    $("#espera-codigo").textContent = codigoSala() || "local";
    const link = linkConvite();
    if ($("#espera-link").value !== link) $("#espera-link").value = link;
    const extras = (S.addresses || []).slice(1);
    $("#espera-extra").innerHTML = extras.length ? `<small>Outros endereços: ${extras.map(a => `<code>${esc(a)}</code>`).join(" ")}</small>` : "";
  }
  espera.hidden = !mostrarEspera;

  const fim = $("#fim");
  if (S.phase === "over" && ui.fimVisto !== S.gameId) {
    if (fim.hidden) {
      const won = S.winner === S.seat;
      const acertos = S.enemy.board.filter(v => v === "H" || v === "X").length;
      const afund = S.enemy.fleet.filter(f => f.sunk).length;
      $("#fim-caixa").className = "ui-modal fim-caixa " + (won ? "vitoria" : "derrota");
      $("#fim-caixa").innerHTML = `
        <div class="fim-emblema">${won ? emblemaVitoria() : emblemaDerrota()}</div>
        <div class="ui-sobretitulo">Fim de partida</div>
        <h2 class="ui-titulo ui-titulo--xl" id="fim-titulo">${won ? "Vitória!" : "Derrota"}</h2>
        <p class="ui-sub">${won ? "Você mandou a frota inimiga inteira para o fundo do mar." : "Sua frota foi a pique. Os navios inimigos que sobraram aparecem no mapa."}</p>
        <div class="fim-numeros">
          <div><b>${S.me.fired}</b><small>tiros</small></div>
          <div><b>${acertos}</b><small>acertos</small></div>
          <div><b>${S.me.fired ? Math.round(acertos / S.me.fired * 100) : 0}%</b><small>precisão</small></div>
          <div><b>${afund}/${S.ships.length}</b><small>afundados</small></div>
        </div>
        <div class="fim-acoes">
          <button class="ui-btn ui-btn--fantasma" data-acao="ver-mares">${ic("eye", 18)}Ver os mares</button>
          <button class="ui-btn ui-btn--pri ui-btn--g" data-acao="revanche" autofocus>${ic("refresh-cw", 20)}Revanche</button>
        </div>`;
      fim.hidden = false;
      setTimeout(() => { const b = fim.querySelector('[data-acao="revanche"]'); b && b.focus(); }, 50);
    }
  } else fim.hidden = true;
}

function emblemaVitoria() {
  return `<svg viewBox="0 0 120 120" aria-hidden="true">
    <defs><linearGradient id="emb-v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd27a"/><stop offset="1" stop-color="#ff7043"/></linearGradient></defs>
    <circle cx="60" cy="60" r="54" fill="#0f2b34" stroke="url(#emb-v)" stroke-width="4"/>
    <g class="emb-raios" stroke="#ffd27a" stroke-width="3" stroke-linecap="round" opacity=".7"><path d="M60 14v10M60 96v10M14 60h10M96 60h10M27 27l7 7M86 86l7 7M93 27l-7 7M34 86l-7 7"/></g>
    <path d="M42 36h36v12a18 18 0 0 1-36 0z" fill="url(#emb-v)"/><path d="M42 40h-8a8 8 0 0 0 10 12M78 40h8a8 8 0 0 1-10 12" fill="none" stroke="url(#emb-v)" stroke-width="4"/>
    <path d="M55 66h10v10h-10zM46 78h28v7H46z" fill="url(#emb-v)"/>
  </svg>`;
}
function emblemaDerrota() {
  return `<svg viewBox="0 0 120 120" aria-hidden="true">
    <circle cx="60" cy="60" r="54" fill="#0a2028" stroke="#3a6371" stroke-width="4"/>
    <g class="emb-afunda"><path d="M30 56 L82 44 L90 52 L36 70 Z" fill="#4f6570"/><path d="M48 48 L64 44 L66 52 L50 56 Z" fill="#a7b6bd"/><path d="M36 70 L90 52 L88 60 L40 76 Z" fill="#8a3b32"/></g>
    <path d="M14 74c8 0 8-5 16-5s8 5 16 5 8-5 16-5 8 5 16 5 8-5 16-5 8 5 12 5" fill="none" stroke="#43c6dc" stroke-width="4" stroke-linecap="round"/>
    <path d="M14 86c8 0 8-5 16-5s8 5 16 5 8-5 16-5 8 5 16 5 8-5 16-5 8 5 12 5" fill="none" stroke="#2a8a9c" stroke-width="4" stroke-linecap="round"/>
    <g fill="#7fe6ef" opacity=".7"><circle cx="70" cy="34" r="3"/><circle cx="78" cy="24" r="2"/><circle cx="64" cy="22" r="2.5"/></g>
  </svg>`;
}

function telaCheia(msg) {
  ui.conectado = false;
  setVez("off", "user-x", "Sala cheia", "Tentando de novo em instantes…");
  $("#eu").innerHTML = `${ic("eye", 12)}fora da sala`;
  $("#lateral").innerHTML = "";
  $("#mares").innerHTML = `<div class="ui-vazio cheia">${ic("users", 32)}<b>Sala cheia</b><span>${esc(msg)}</span>
    <div style="margin-top:16px"><a class="ui-btn ui-btn--pri" href="../../">${ic("arrow-left", 18)}Escolher outra sala</a></div></div>`;
}

function render() {
  if (!S) return;
  renderTopo();
  renderVez();
  renderMares();
  renderLateral();
  renderSobreposicoes();
}

/* =====================================================================
   Eventos entre estados: efeitos e avisos
   ===================================================================== */

function eventos(A, B) {
  if (!A || A.gameId !== B.gameId) {
    if (A && A.gameId !== B.gameId) toast("Revanche! Posicione a frota de novo.", "info", "refresh-cw");
    return;
  }
  if (!A.enemy.joined && B.enemy.joined) toast("O adversário entrou na sala", "ok", "user-check");
  else if (A.enemy.connected && !B.enemy.connected && B.enemy.joined) toast("Adversário desconectado", "alerta", "wifi-off");
  else if (!A.enemy.connected && B.enemy.connected && A.enemy.joined) toast("Adversário voltou", "ok", "wifi");
  if (A.phase === "setup" && B.phase === "battle") toast(B.current === B.seat ? "Batalha iniciada! Você começa." : "Batalha iniciada! O adversário começa.", "info", "swords");

  const efeitosEm = (mar, va, vb, quemAtirou) => {
    const tiro = B.lastShot && B.lastShot.by === quemAtirou ? B.lastShot.i : null;
    const afundou = [];
    for (let i = 0; i < N * N; i++) {
      const a = va[i], b = vb[i];
      if (a === b) continue;
      if (b[0] === "M" && !(a && a[0] === "M")) {
        if (i === tiro) efRespingo(i).forEach(e => mar.efeito(e, 1300));
        const casa = mar.casas[i].el;
        casa.classList.add("nova");
        setTimeout(() => casa.classList.remove("nova"), 1400);
      } else if (b === "H" && a !== "H") {
        efExplosao(i, false).forEach(e => mar.efeito(e, 1400));
        if (mar === marMeu) mar.tremer();
      } else if (b === "X" && a !== "X") afundou.push(i);
    }
    if (afundou.length) {
      afundou.sort((x, y) => (x === tiro ? -1 : y === tiro ? 1 : 0));
      afundou.forEach((i, j) => efExplosao(i, j === 0, j * 140).forEach(e => mar.efeito(e, 1600 + j * 140)));
      mar.tremer();
    }
  };
  efeitosEm(marInimigo, A.enemy.board, B.enemy.board, B.seat);
  efeitosEm(marMeu, A.me.board, B.me.board, 1 - B.seat);

  B.ships.forEach((t, k) => {
    if (!A.enemy.fleet[k].sunk && B.enemy.fleet[k].sunk) toast(`Você afundou o ${t.name} inimigo!`, "ok", "skull");
    if (A.me.fleet[k].hits < t.size && B.me.fleet[k].hits >= t.size) toast(`Seu ${t.name} foi afundado`, "erro", "skull");
  });

  // celular: mostra o mar certo quando a vez muda
  const vezMudou = A.current !== B.current || A.phase !== B.phase;
  if (vezMudou && B.phase === "battle") {
    const alvo = B.current === B.seat ? "inimigo" : "meu";
    clearTimeout(eventos.troca);
    eventos.troca = setTimeout(() => { if (ui.aba !== alvo && S.phase === "battle") { ui.aba = alvo; render(); } }, alvo === "meu" ? 1300 : 250);
  }
  if (B.phase === "over" && A.phase !== "over") ui.aba = "inimigo";
}

/* =====================================================================
   Ações de botões, teclado
   ===================================================================== */

document.addEventListener("click", e => {
  const b = e.target.closest("[data-acao]");
  if (!b || b.disabled) return;
  const a = b.dataset.acao;
  if (a === "girar") girar();
  else if (a === "aleatorio") { frotaAleatoria(); render(); }
  else if (a === "limpar") { local.ships = [null, null, null]; local.sel = 0; render(); }
  else if (a === "confirmar") {
    if (local.ships.some(s => !s)) return toast("Posicione todos os navios", "alerta");
    salvarFrota();
    action({ type: "place", ships: local.ships.map(s => s.cells) });
  }
  else if (a === "revanche") action({ type: "restart" });
  else if (a === "modo") { flagMode = b.dataset.modo === "marca"; render(); }
  else if (a === "aba") { ui.aba = b.dataset.aba; render(); }
  else if (a === "copiar") { const inp = document.getElementById(b.dataset.alvo); if (inp) { inp.select(); UI.copiar(inp.value); } }
  else if (a === "fechar-espera") { ui.esperaFechada = true; render(); }
  else if (a === "ver-mares") { ui.fimVisto = S.gameId; $("#fim").hidden = true; }
  else if (a === "vista") { ui.vista = ui.vista === "3d" ? "plana" : "3d"; guardar("bm-vista", ui.vista); render(); }
  else if (a === "ajuda") ajuda();
});

// Fecha as sobreposições clicando fora (o kit não controla estas, que são fixas na página).
$("#espera").addEventListener("pointerdown", e => { if (e.target.id === "espera") { ui.esperaFechada = true; render(); } });
$("#fim").addEventListener("pointerdown", e => { if (e.target.id === "fim") { ui.fimVisto = S.gameId; $("#fim").hidden = true; } });

document.addEventListener("keydown", e => {
  if (e.target.matches && e.target.matches("input, textarea")) return;
  if (e.key === "Escape") {
    if (!$("#espera").hidden) { ui.esperaFechada = true; render(); }
    if (!$("#fim").hidden && S) { ui.fimVisto = S.gameId; $("#fim").hidden = true; }
    return;
  }
  if (!S || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === "r" || e.key === "R") girar();
  if ((e.key === "m" || e.key === "M") && S.phase === "battle") { flagMode = !flagMode; render(); }
});

function ajuda() {
  UI.modal(`
    <div class="ui-cabecalho"><h2 class="ui-titulo ui-titulo--m">Como jogar</h2>
      <button class="ui-btn ui-btn--fantasma ui-btn--icone" onclick="this.closest('.ui-fundo-modal').remove()" aria-label="Fechar">${ic("x", 18)}</button></div>
    <ul class="ajuda">
      <li>${ic("anchor", 20)}<div><b>Posicione 3 navios</b>Porta-aviões (5), Cruzador (3) e Submarino (2), em linha reta. Ninguém vê a frota do outro.</div></li>
      <li>${ic("crosshair", 20)}<div><b>Atire no mar inimigo</b>Na sua vez, toque numa casa. Acertou? Você atira de novo.</div></li>
      <li>${ic("radar", 20)}<div><b>Água com número</b>Como no campo minado: o número diz quantas partes de navio há nas 8 casas vizinhas.</div></li>
      <li>${ic("flag", 20)}<div><b>Marque suspeitas</b>Botão direito, tecla <span class="ui-kbd">M</span> ou o modo <i>Marcar</i> põe uma boia na casa.</div></li>
      <li>${ic("trophy", 20)}<div><b>Afunde tudo</b>Quem afundar a frota inteira do outro primeiro vence.</div></li>
    </ul>`);
}

addEventListener("resize", () => { if (S) render(); });

join();
