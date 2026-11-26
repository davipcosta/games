// Comportamentos do kit de interface (ver ui.css). Carregue depois de /ui/icones.js.
//
//   UI.toast(texto, { tipo: "ok" | "erro" | "alerta" | "info", icone, ms })
//   UI.copiar(texto) -> Promise<boolean>            (com aviso "Copiado")
//   UI.inclinar(el | seletor, { max: 8, escala: 1.02 })   cartão que inclina em 3D com o mouse
//   UI.fundo3d({ cores, fundo, quantidade, formas, velocidade, alvo }) -> { parar(), cores(lista) }
//        fundo animado em WebGL com formas low-poly flutuando (atrás do conteúdo).
//        formas: "ico" "octa" "cubo" "dado" "prisma" "anel"; intensidade 0..1 (padrão .55: discreto,
//        não compete com a interface); respeita "reduzir movimento"
//   UI.modal(html, { aoFechar }) -> { el, fechar() }   (Esc e clique fora fecham)
//   Ícones com data-icone são montados sozinhos ao carregar a página (Icones.montar).
(function () {
  const doc = document;

  /* ---------- avisos ---------- */
  let caixa = null;
  function toast(texto, o = {}) {
    if (!caixa) { caixa = doc.createElement("div"); caixa.className = "ui-toasts"; caixa.setAttribute("role", "status"); doc.body.append(caixa); }
    const tipo = o.tipo || "info";
    const icone = o.icone || { ok: "circle-check", erro: "circle-alert", alerta: "triangle-alert", info: "info" }[tipo];
    const el = doc.createElement("div");
    el.className = "ui-toast ui-toast--" + tipo;
    el.innerHTML = (window.Icones ? Icones.svg(icone, { tamanho: 18 }) : "") + `<span></span>`;
    el.querySelector("span").textContent = texto;
    caixa.append(el);
    setTimeout(() => { el.classList.add("sai"); setTimeout(() => el.remove(), 300); }, o.ms || 2600);
    return el;
  }

  async function copiar(texto) {
    let ok = false;
    try { await navigator.clipboard.writeText(texto); ok = true; } catch {
      const t = doc.createElement("textarea"); t.value = texto; t.style.position = "fixed"; t.style.opacity = "0";
      doc.body.append(t); t.select(); try { ok = doc.execCommand("copy"); } catch {} t.remove();
    }
    toast(ok ? "Copiado" : "Não deu para copiar", { tipo: ok ? "ok" : "erro", icone: ok ? "copy" : undefined, ms: 1600 });
    return ok;
  }

  /* ---------- cartão 3D ---------- */
  const semMovimento = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  function inclinar(alvo, o = {}) {
    const els = typeof alvo === "string" ? doc.querySelectorAll(alvo) : alvo.length !== undefined ? alvo : [alvo];
    const max = o.max ?? 8, escala = o.escala ?? 1.02;
    for (const el of els) {
      if (el.__inclina) continue;
      el.__inclina = true;
      el.classList.add("ui-inclina");
      if (!el.querySelector(":scope > .ui-brilho")) { const b = doc.createElement("span"); b.className = "ui-brilho"; el.append(b); }
      if (getComputedStyle(el).position === "static") el.style.position = "relative";
      el.addEventListener("pointermove", e => {
        if (e.pointerType !== "mouse" || semMovimento()) return;
        const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        el.style.transform = `perspective(900px) rotateX(${(0.5 - y) * max}deg) rotateY(${(x - 0.5) * max}deg) scale(${escala})`;
        el.style.setProperty("--mx", x * 100 + "%"); el.style.setProperty("--my", y * 100 + "%");
      });
      el.addEventListener("pointerleave", () => { el.style.transform = ""; });
    }
  }

  /* ---------- modal ---------- */
  function modal(html, o = {}) {
    const fundo = doc.createElement("div");
    fundo.className = "ui-fundo-modal";
    fundo.innerHTML = `<div class="ui-modal" role="dialog" aria-modal="true">${html}</div>`;
    const fechar = () => { fundo.remove(); doc.removeEventListener("keydown", tecla); o.aoFechar && o.aoFechar(); };
    const tecla = e => { if (e.key === "Escape") fechar(); };
    fundo.addEventListener("pointerdown", e => { if (e.target === fundo) fechar(); });
    doc.addEventListener("keydown", tecla);
    doc.body.append(fundo);
    window.Icones && Icones.montar(fundo);
    const foco = fundo.querySelector("[autofocus], input, button");
    foco && foco.focus();
    return { el: fundo.firstElementChild, fechar };
  }

  /* ---------- fundo 3D (WebGL) ---------- */
  const hex = h => { h = String(h).replace("#", ""); if (h.length === 3) h = h.replace(/./g, c => c + c); const n = parseInt(h, 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

  function geometria(tipo) {
    const t = (1 + Math.sqrt(5)) / 2;
    let V, F;
    if (tipo === "cubo" || tipo === "dado") {
      V = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
      F = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [2, 3, 7], [2, 7, 6], [1, 2, 6], [1, 6, 5], [0, 4, 7], [0, 7, 3]];
    } else if (tipo === "octa") {
      V = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
      F = [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]];
    } else if (tipo === "prisma") {
      V = []; F = [];
      for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2; V.push([Math.cos(a), -0.7, Math.sin(a)], [Math.cos(a), 0.7, Math.sin(a)]); }
      F.push([0, 2, 4], [1, 5, 3]);
      for (let k = 0; k < 3; k++) { const a = k * 2, b = (k * 2 + 2) % 6; F.push([a, a + 1, b + 1], [a, b + 1, b]); }
    } else if (tipo === "anel") {
      V = []; F = []; const n = 10, m = 5, R = 1, r = 0.35;
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
        const u = i / n * Math.PI * 2, v = j / m * Math.PI * 2;
        V.push([(R + r * Math.cos(v)) * Math.cos(u), r * Math.sin(v), (R + r * Math.cos(v)) * Math.sin(u)]);
      }
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
        const a = i * m + j, b = ((i + 1) % n) * m + j, c = ((i + 1) % n) * m + (j + 1) % m, d = i * m + (j + 1) % m;
        F.push([a, b, c], [a, c, d]);
      }
    } else { // icosaedro
      V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]]
        .map(v => { const l = Math.hypot(...v); return v.map(x => x / l); });
      F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
        [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    }
    const pos = [], nor = [];
    for (const [a, b, c] of F) {
      const A = V[a], B = V[b], C = V[c];
      const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
      let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const l = Math.hypot(...n) || 1; n = n.map(x => x / l);
      const cen = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3, (A[2] + B[2] + C[2]) / 3];
      if (n[0] * cen[0] + n[1] * cen[1] + n[2] * cen[2] < 0 && tipo !== "anel") { n = n.map(x => -x); pos.push(...A, ...C, ...B); }
      else pos.push(...A, ...B, ...C);
      nor.push(...n, ...n, ...n);
    }
    return { pos: new Float32Array(pos), nor: new Float32Array(nor), n: pos.length / 3 };
  }

  function fundo3d(o = {}) {
    const alvo = o.alvo || doc.body;
    const canvas = doc.createElement("canvas");
    canvas.className = "ui-fundo3d";
    if (o.alvo) canvas.style.position = "absolute";
    alvo.prepend(canvas);
    const gl = canvas.getContext("webgl", { antialias: true, alpha: false, powerPreference: "low-power" });
    if (!gl) { canvas.remove(); return { parar() {}, cores() {} }; }

    const vs = `attribute vec3 p; attribute vec3 n; uniform mat4 M, PV; uniform mat3 N; varying vec3 vn; varying float vz;
      void main(){ vec4 w = M * vec4(p,1.); vn = normalize(N * n); vec4 c = PV * w; vz = c.w; gl_Position = c; }`;
    const fs = `precision mediump float; uniform vec3 cor, fundo; uniform float neb, forca; varying vec3 vn; varying float vz;
      void main(){ vec3 n = normalize(vn);
        float l = .38 + .62 * max(dot(n, normalize(vec3(.4,.8,.6))), 0.) + .25 * max(dot(n, normalize(vec3(-.7,-.2,.4))), 0.);
        float aro = pow(1. - abs(n.z), 3.) * .35;
        vec3 c = mix(fundo, cor * l + aro * mix(cor, vec3(1.), .5), forca);
        float f = clamp((vz - 9.) / neb, 0., 1.);
        gl_FragColor = vec4(mix(c, fundo, f), 1.); }`;
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
    gl.useProgram(pr);
    const U = n => gl.getUniformLocation(pr, n);
    const aP = gl.getAttribLocation(pr, "p"), aN = gl.getAttribLocation(pr, "n");

    const tipos = o.formas || ["ico", "octa", "cubo", "prisma"];
    const geos = {};
    for (const t of new Set(tipos)) {
      const g = geometria(t);
      g.bp = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, g.bp); gl.bufferData(gl.ARRAY_BUFFER, g.pos, gl.STATIC_DRAW);
      g.bn = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, g.bn); gl.bufferData(gl.ARRAY_BUFFER, g.nor, gl.STATIC_DRAW);
      geos[t] = g;
    }
    gl.enableVertexAttribArray(aP); gl.enableVertexAttribArray(aN);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE);

    let paleta = (o.cores || ["#ff5a3c", "#ffb03c", "#5aa9ff", "#3ccf91"]).map(hex);
    const fundo = hex(o.fundo || getComputedStyle(doc.documentElement).getPropertyValue("--ui-fundo").trim() || "#0b0d12");
    const N = o.quantidade || 16, vel = o.velocidade ?? 1;
    const rnd = (a, b) => a + Math.random() * (b - a);
    const objs = Array.from({ length: N }, (_, i) => ({
      tipo: tipos[i % tipos.length], cor: i % paleta.length,
      x: rnd(-14, 14), y: rnd(-8, 8), z: rnd(-28, -10), s: rnd(.4, .95),
      rx: rnd(0, 6), ry: rnd(0, 6), vx: rnd(-.25, .25), vy: rnd(-.35, .35), fase: rnd(0, 6), flut: rnd(.15, .4),
    }));

    let w = 0, h = 0, mx = 0, my = 0, tmx = 0, tmy = 0, raf = 0, vivo = true;
    const dpr = Math.min(1.5, devicePixelRatio || 1);
    function tamanho() {
      const r = canvas.getBoundingClientRect();
      w = Math.max(1, Math.round(r.width * dpr)); h = Math.max(1, Math.round(r.height * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
    }
    const mover = e => { tmx = e.clientX / innerWidth - .5; tmy = e.clientY / innerHeight - .5; };
    addEventListener("pointermove", mover, { passive: true });
    addEventListener("resize", tamanho);

    function quadro(ms) {
      if (!vivo) return;
      const t = ms / 1000 * vel;
      tamanho();
      mx += (tmx - mx) * .04; my += (tmy - my) * .04;
      gl.clearColor(...fundo, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const asp = w / h, f = 1 / Math.tan(0.5 * 0.9), n = .1, far = 60;
      // perspectiva * vista (câmera levemente deslocada pelo mouse)
      const cx = mx * 1.6, cy = -my * 1.1;
      const PV = new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + n) / (n - far), -1, -cx * f / asp, -cy * f, 2 * far * n / (n - far), 0]);
      gl.uniformMatrix4fv(U("PV"), false, PV);
      gl.uniform3fv(U("fundo"), fundo);
      gl.uniform1f(U("neb"), 22);
      gl.uniform1f(U("forca"), o.intensidade ?? .55);
      for (const ob of objs) {
        const a = ob.rx + t * ob.vx, b = ob.ry + t * ob.vy, s = ob.s;
        const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
        // R = Ry(b) * Rx(a)
        const R = [cb, 0, -sb, sb * sa, ca, cb * sa, sb * ca, -sa, cb * ca];
        const y = ob.y + Math.sin(t * .6 + ob.fase) * ob.flut * 2;
        const M = new Float32Array([R[0] * s, R[1] * s, R[2] * s, 0, R[3] * s, R[4] * s, R[5] * s, 0, R[6] * s, R[7] * s, R[8] * s, 0, ob.x, y, ob.z, 1]);
        gl.uniformMatrix4fv(U("M"), false, M);
        gl.uniformMatrix3fv(U("N"), false, new Float32Array(R));
        gl.uniform3fv(U("cor"), paleta[ob.cor % paleta.length]);
        const g = geos[ob.tipo];
        gl.bindBuffer(gl.ARRAY_BUFFER, g.bp); gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, g.bn); gl.vertexAttribPointer(aN, 3, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.TRIANGLES, 0, g.n);
      }
      if (!semMovimento() && !doc.hidden) raf = requestAnimationFrame(quadro);
    }
    const voltar = () => { if (!doc.hidden && vivo && !semMovimento()) { cancelAnimationFrame(raf); raf = requestAnimationFrame(quadro); } };
    doc.addEventListener("visibilitychange", voltar);
    raf = requestAnimationFrame(quadro);

    return {
      canvas,
      cores(lista) { paleta = lista.map(hex); if (semMovimento()) requestAnimationFrame(quadro); },
      parar() {
        vivo = false; cancelAnimationFrame(raf);
        removeEventListener("pointermove", mover); removeEventListener("resize", tamanho);
        doc.removeEventListener("visibilitychange", voltar);
        canvas.remove();
      },
    };
  }

  window.UI = { toast, copiar, inclinar, modal, fundo3d };
  const montar = () => window.Icones && Icones.montar();
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", montar); else montar();
})();
