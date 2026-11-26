// Salas — cada jogo online pode ter várias salas ao mesmo tempo.
//
// Cada sala é uma instância isolada do servidor do jogo: o arquivo do jogo (e os módulos
// relativos que ele usa, como motor.js) é carregado de novo para cada sala, então o estado
// global de cada servidor fica separado sem precisar reescrever os jogos.
//
// Rotas, relativas ao prefixo do jogo (ex.: /baroes-de-belem/):
//   GET  /              página de salas (salas.html)
//   GET  /salas         lista de salas públicas (JSON)
//   POST /salas         cria sala {nome, max, privada} -> {codigo}
//   /s/CODIGO/...       tudo da sala é repassado para a instância do jogo
//
// O módulo de cada jogo deve exportar handle(req, res, pathname), configure({port, base, max}),
// e, opcionalmente, upgrade (WebSocket), info() -> {jogadores, conectados, fase} e destruir().

const fs = require("fs");
const path = require("path");
const os = require("os");
const Module = require("module");

const PAGINA = path.join(__dirname, "salas.html");
const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // sem I e O, para não confundir com 1 e 0
const MAX_SALAS = 12;            // por jogo
const VAZIA_MS = Number(process.env.SALAS_VAZIA_MS) || 90 * 1000; // sala sem ninguém conectado por esse tempo é fechada

function lanAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    if (/^(docker|br-|veth|virbr|lo)/.test(name)) continue;
    for (const a of list || []) if (a.family === "IPv4" && !a.internal) out.push(a.address);
  }
  return out;
}

// Carrega um arquivo como módulo novo, com cópias novas dos módulos relativos que ele exige.
function instanciar(arquivo, cache = new Map()) {
  arquivo = require.resolve(arquivo);
  if (cache.has(arquivo)) return cache.get(arquivo).exports;
  const m = new Module(arquivo, module);
  m.filename = arquivo;
  m.paths = Module._nodeModulePaths(path.dirname(arquivo));
  cache.set(arquivo, m);
  m.require = id => (/^\.\.?\//.test(id) ? instanciar(path.resolve(path.dirname(arquivo), id), cache) : require(id));
  m._compile(fs.readFileSync(arquivo, "utf8"), arquivo);
  m.loaded = true;
  return m.exports;
}

function limparNome(s) {
  return String(s ?? "").replace(/[\u0000-\u001f\u007f<>&"]/g, "").replace(/\s+/g, " ").trim().slice(0, 30);
}

function lerJson(req) {
  return new Promise(resolve => {
    let body = "";
    req.on("data", c => { body += c; if (body.length > 4000) req.destroy(); });
    req.on("end", () => { try { resolve(JSON.parse(body || "{}")); } catch { resolve({}); } });
    req.on("error", () => resolve({}));
  });
}

function json(res, status, obj) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(obj));
}

/**
 * jogo({ id, nome, arquivo, min, max, padrao, espectadores, cor, emoji })
 * Devolve um módulo no formato que o server.js do hub monta (handle/upgrade/configure) + resumo().
 */
function jogo(def) {
  let PORT = 3000, BASE = "/" + def.id + "/";
  const salas = new Map(); // codigo -> sala
  let seqSala = 0;

  function novoCodigo() {
    for (;;) {
      let c = "";
      for (let k = 0; k < 4; k++) c += LETRAS[Math.floor(Math.random() * LETRAS.length)];
      if (!salas.has(c)) return c;
    }
  }

  function infoSala(s) {
    let i = {};
    try { i = s.mod.info ? s.mod.info() : {}; } catch (e) { console.error(e); }
    return {
      codigo: s.codigo, nome: s.nome, privada: s.privada, max: s.max,
      jogadores: i.jogadores ?? 0, bots: i.bots ?? 0,
      conectados: Math.max(i.conectados ?? 0, s.conexoes.size),
      fase: i.fase || "espera", criada: s.criada,
    };
  }

  function criarSala({ nome, max, privada }) {
    if (salas.size >= MAX_SALAS) return { erro: `Já existem ${MAX_SALAS} salas abertas deste jogo. Espere alguma fechar.` };
    max = Number(max);
    if (!Number.isInteger(max) || max < def.min || max > def.max) max = def.padrao;
    const codigo = novoCodigo();
    nome = limparNome(nome) || `Sala ${++seqSala}`;
    let mod;
    try { mod = instanciar(def.arquivo); }
    catch (e) { console.error(e); return { erro: "Não foi possível abrir a sala." }; }
    const s = { codigo, nome, max, privada: !!privada, mod, conexoes: new Set(), criada: Date.now(), vaziaDesde: Date.now() };
    mod.configure?.({ port: PORT, base: `${BASE}s/${codigo}/`, max, nomeSala: nome });
    salas.set(codigo, s);
    console.log(`[${def.id}] sala ${codigo} "${nome}" criada (máx. ${max}${s.privada ? ", privada" : ""})`);
    return { codigo };
  }

  function fecharSala(s, motivo) {
    salas.delete(s.codigo);
    try { s.mod.destruir?.(); } catch (e) { console.error(e); }
    for (const c of s.conexoes) { try { c.destroy ? c.destroy() : c.end(); } catch {} }
    console.log(`[${def.id}] sala ${s.codigo} fechada (${motivo})`);
  }

  // Fecha salas vazias.
  setInterval(() => {
    const agora = Date.now();
    for (const s of [...salas.values()]) {
      if (infoSala(s).conectados > 0) { s.vaziaDesde = agora; continue; }
      if (agora - s.vaziaDesde > VAZIA_MS) fecharSala(s, "vazia");
    }
  }, 5000).unref();

  // Guarda conexões longas (SSE e WebSocket) para poder fechá-las junto com a sala.
  function rastrear(s, alvo) {
    s.conexoes.add(alvo);
    alvo.once("close", () => { s.conexoes.delete(alvo); if (!s.conexoes.size) s.vaziaDesde = Date.now(); });
  }

  function paginaSemSala(res, codigo) {
    const hub = "../../" + "../".repeat(BASE.split("/").filter(Boolean).length);
    const cor = def.cor || "#ff5a3c", cor2 = def.cor2 || "#5aa9ff", n = parseInt(cor.slice(1), 16);
    const textoAcento = (.299 * (n >> 16 & 255) + .587 * (n >> 8 & 255) + .114 * (n & 255)) / 255 > .55 ? "#17110a" : "#fff";
    res.writeHead(404, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sala não encontrada · ${def.nome}</title><link rel="stylesheet" href="/ui/ui.css"><style>
:root{--ui-acento:${cor};--ui-acento-texto:${textoAcento}}
body{min-height:100vh;display:grid;place-items:center;padding:16px;background:radial-gradient(700px 400px at 50% 0,color-mix(in srgb,var(--ui-acento) 16%,transparent),transparent 70%),var(--ui-fundo)}
.caixa{width:min(100%,440px);text-align:center;padding:32px 24px}
.orbe{width:84px;height:84px;margin:0 auto 18px;border-radius:50%;display:grid;place-items:center;color:var(--ui-acento);
background:radial-gradient(circle at 35% 30%,color-mix(in srgb,var(--ui-acento) 30%,var(--ui-painel-3)),var(--ui-painel-2) 70%);
box-shadow:0 0 0 9px color-mix(in srgb,var(--ui-acento) 8%,transparent),0 0 0 18px color-mix(in srgb,var(--ui-acento) 4%,transparent)}
.cod{font-family:var(--ui-fonte-mono);letter-spacing:.12em;color:var(--ui-acento)}
.ui-sub{margin:10px 0 22px}.ui-grupo-btn{justify-content:center}
</style></head><body class="ui"><main class="ui-painel caixa ui-entra">
<div class="orbe"><i data-icone="door-open" data-tamanho="36"></i></div>
<div class="ui-sobretitulo">${def.nome}</div>
<h1 class="ui-titulo ui-titulo--l" style="margin-top:6px">Sala <span class="cod">${codigo}</span> não existe mais</h1>
<p class="ui-sub">Ela pode ter fechado por ficar vazia, ou o código está errado.</p>
<div class="ui-grupo-btn"><a class="ui-btn ui-btn--pri" href="../../"><i data-icone="layout-grid" data-tamanho="18"></i>Ver as salas abertas</a>
<a class="ui-btn ui-btn--fantasma" href="${hub}"><i data-icone="house" data-tamanho="18"></i>Hub</a></div>
</main><script src="/ui/icones.js"></script><script src="/ui/ui.js"></script>
<script>UI.fundo3d({cores:${JSON.stringify([cor, cor2])},formas:${JSON.stringify(def.formas || ["ico", "octa"])},quantidade:10,intensidade:.4,velocidade:.6})</script>
</body></html>`);
  }

  async function handle(req, res, pathname) {
    if (pathname === "/" || pathname === "/index.html") {
      if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405); return res.end(); }
      return fs.readFile(PAGINA, (err, data) => {
        if (err) { res.writeHead(500); return res.end("salas.html não encontrado"); }
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
        res.end(data);
      });
    }

    if (pathname === "/salas") {
      if (req.method === "GET") {
        const nivel = BASE.split("/").filter(Boolean).length;
        return json(res, 200, {
          jogo: { id: def.id, nome: def.nome, min: def.min, max: def.max, padrao: def.padrao,
                  espectadores: !!def.espectadores, cor: def.cor, cor2: def.cor2, icone: def.icone, formas: def.formas,
                  hub: "../".repeat(nivel) },
          salas: [...salas.values()].filter(s => !s.privada).map(infoSala).sort((a, b) => b.criada - a.criada),
          enderecos: lanAddresses().map(ip => `http://${ip}:${PORT}${BASE}`),
        });
      }
      if (req.method === "POST") {
        const r = criarSala(await lerJson(req));
        return r.erro ? json(res, 409, { error: r.erro }) : json(res, 200, r);
      }
      res.writeHead(405); return res.end();
    }

    // /s/CODIGO/resto
    const m = /^\/s\/([A-Za-z]{4})(\/.*)?$/.exec(pathname);
    if (m) {
      const codigo = m[1].toUpperCase();
      const s = salas.get(codigo);
      if (m[1] !== codigo || !m[2]) {  // normaliza: maiúsculas e barra no fim
        res.writeHead(301, { Location: `${BASE}s/${codigo}${m[2] || "/"}` });
        return res.end();
      }
      if (!s) {
        if (m[2] === "/" || m[2] === "/index.html") return paginaSemSala(res, codigo);
        return json(res, 404, { error: "Esta sala não existe mais." });
      }
      if (req.method === "GET" && /event/i.test(m[2])) rastrear(s, res); // SSE
      s.vaziaDesde = Date.now();
      return s.mod.handle(req, res, m[2]);
    }
    if (pathname === "/s" || pathname === "/s/") { res.writeHead(302, { Location: BASE }); return res.end(); }

    res.writeHead(404); res.end("Não encontrado");
  }

  function upgrade(req, socket, head, pathname) {
    const m = /^\/s\/([A-Z]{4})(\/.*)$/.exec(pathname);
    const s = m && salas.get(m[1]);
    if (!s || !s.mod.upgrade) return socket.destroy();
    rastrear(s, socket);
    s.mod.upgrade(req, socket, head, m[2]);
  }

  return {
    handle,
    upgrade,
    configure({ port, base } = {}) { if (port) PORT = port; if (base) BASE = base; },
    resumo() {
      const lista = [...salas.values()].map(infoSala);
      return { salas: lista.length, publicas: lista.filter(s => !s.privada).length,
               jogadores: lista.reduce((n, s) => n + s.jogadores, 0) };
    },
    _salas: salas, // para testes
  };
}

module.exports = { jogo, instanciar };
