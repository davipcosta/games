// Barões de Belém — servidor para rede local (sem dependências).
// Regras completas, bots, HTTP + SSE. Uso: node baroes-de-belem/server.js (porta 3000 ou PORT=8080).
// Dentro do hub é montado em /baroes-de-belem/ (handle/configure, como batalha-online/server.js).
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");
const { GRUPOS, ESPACOS, COMPRAVEL, PRISAO, PEOES } = require("./tabuleiro.js");

let PORT = Number(process.env.PORT) || 3000;
let BASE = "/";
let agora = () => Date.now(); // relógio substituível (testes)

let MAX_JOG = 6; // lugares na mesa (humanos + bots); a sala pode limitar a menos
const SALARIO = 200;
const FIANCA = 50;
const DINHEIROS = [1000, 1500, 2000, 2500];
const LEILAO_INICIAL = 12000, LEILAO_MIN = 7000;
const AUSENTE_AUTO = 30000, AUSENTE_LOBBY = 20000;
const COMPRAVEIS = ESPACOS.filter(e => COMPRAVEL(e.tipo)).map(e => e.i);
const TRANSPORTES = ESPACOS.filter(e => e.tipo === "transporte").map(e => e.i);
const SERVICOS = ESPACOS.filter(e => e.tipo === "servico").map(e => e.i);
const BOT_NOMES = ["Seu Raimundo", "Dona Benedita", "Tio Chico", "Dona Socorro", "Seu Manel", "Dona Graça",
  "Seu Zé Maria", "Dona Nazica"];

const R = v => "R$ " + Math.round(v).toLocaleString("pt-BR");
const NOME_DECK = { mare: "Maré", arraial: "Arraial" };

/* ---------- Cartas ---------- */

const CARTAS = {
  mare: [
    { txt: "Vento a favor na baía! Avance até a Partida e receba R$ 200.", ir: 0 },
    { txt: "Promessa cumprida: avance até a Basílica de Nazaré.", ir: 39 },
    { txt: "Ingresso de cortesia: avance até o Theatro da Paz. Se passar pela Partida, receba R$ 200.", ir: 34 },
    { txt: "Avance até a Av. Almirante Barroso. Se passar pela Partida, receba R$ 200.", ir: 21 },
    { txt: "Bateu vontade de tacacá: avance até o Mercado de São Brás. Se passar pela Partida, receba R$ 200.", ir: 18 },
    { txt: "Corre que o barco vai sair! Avance até o transporte mais próximo. Se tiver dono, pague o dobro do aluguel.", prox: "transporte" },
    { txt: "Corre que o barco vai sair! Avance até o transporte mais próximo. Se tiver dono, pague o dobro do aluguel.", prox: "transporte" },
    { txt: "Faltou luz no bairro: avance até o serviço mais próximo. Se tiver dono, jogue os dados e pague 10× o resultado.", prox: "servico" },
    { txt: "Vendeu uma rasa de açaí no Ver-o-Peso: receba R$ 50.", recebe: 50 },
    { txt: "Habeas corpus! Saia livre do São José. Guarde esta carta até usar ou negociar.", livre: true },
    { txt: "Pegou a chuva das três da tarde: volte 3 casas.", volta: 3 },
    { txt: "Foi pego pescando no defeso: vá direto para o São José, sem passar pela Partida.", preso: true },
    { txt: "O telhado não aguentou o inverno amazônico: pague R$ 25 por casa e R$ 100 por hotel.", reparos: [25, 100] },
    { txt: "Multa por excesso de velocidade na Av. Pedro Miranda: pague R$ 15.", paga: 15 },
    { txt: "Passeio de barco: avance até o Terminal Hidroviário. Se passar pela Partida, receba R$ 200.", ir: 5 },
    { txt: "Você virou patrono do arraial do bairro: pague R$ 50 a cada jogador.", pagaCada: 50 },
  ],
  arraial: [
    { txt: "A quadrilha puxou você até a Partida: receba R$ 200.", ir: 0 },
    { txt: "O banco errou a conta a seu favor: receba R$ 200.", recebe: 200 },
    { txt: "Comeu maniçoba demais: consulta médica, pague R$ 50.", paga: 50 },
    { txt: "Vendeu cerâmica marajoara em Icoaraci: receba R$ 50.", recebe: 50 },
    { txt: "Seu primo é advogado: saia livre do São José. Guarde esta carta até usar ou negociar.", livre: true },
    { txt: "Soltou rojão na hora errada: vá direto para o São José, sem passar pela Partida.", preso: true },
    { txt: "É seu aniversário! Cada jogador lhe dá R$ 10 de presente.", recebeCada: 10 },
    { txt: "Restituição do imposto de renda: receba R$ 20.", recebe: 20 },
    { txt: "Seu seguro de vida rendeu: receba R$ 100.", recebe: 100 },
    { txt: "Plano de saúde: pague R$ 100.", paga: 100 },
    { txt: "Material escolar das crianças: pague R$ 50.", paga: 50 },
    { txt: "Deu consultoria de açaí para turistas: receba R$ 25.", recebe: 25 },
    { txt: "Mutirão de reparos no bairro: pague R$ 40 por casa e R$ 115 por hotel.", reparos: [40, 115] },
    { txt: "Segundo lugar no concurso de melhor tacacá: receba R$ 10.", recebe: 10 },
    { txt: "Herança da tia de Bragança: receba R$ 100.", recebe: 100 },
    { txt: "Ganhou a rifa da quermesse: receba R$ 100.", recebe: 100 },
  ],
};
const LIVRE = { mare: CARTAS.mare.findIndex(c => c.livre), arraial: CARTAS.arraial.findIndex(c => c.livre) };

/* ---------- Estado ---------- */

function propsVazias() {
  const o = {};
  for (const i of COMPRAVEIS) o[i] = { dono: null, casas: 0, hip: false };
  return o;
}

function novoEstado() {
  return {
    fase: "lobby", partida: 0, opcoes: { dinheiro: 1500, pote: false },
    jogadores: [], props: propsVazias(), vez: null, etapa: null, pendente: null, leilao: null,
    dividas: [], depois: null, trocas: [], estoque: { casas: 32, hoteis: 12 }, pote: 0, dados: [1, 1],
    duplas: 0, ultimaDupla: false, turno: 0, eventos: [], log: [], vencedor: null, ranking: null,
    ocupadoAte: 0, botEm: 0, baralhos: { mare: [], arraial: [] }, seqFal: 0, trocaTentada: -1,
    estat: { hotelSemEstoque: 0, errosBot: 0 },
  };
}

let seqEv = 0, seqId = 0, seqTroca = 0;
let G = novoEstado();
let dadosForcados = []; // só para testes

const jog = id => G.jogadores.find(p => p.id === id);
const ativos = () => G.jogadores.filter(p => !p.falido);
const auto = p => p.bot || (p.clientes === 0 && agora() - p.vistoEm > AUSENTE_AUTO);
const anfitriao = () => { const h = G.jogadores.find(p => !p.bot); return h ? h.id : null; };
const taxa = () => (G.opcoes.pote ? "pote" : null);
const nomeDe = para => (para === null ? "o banco" : para === "pote" ? "a Praça da República" : (jog(para) || {}).nome || "?");
const ehInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const dentro = (lista, v) => lista.includes(v);

// Registro da partida: { t: tipo (o cliente desenha o ícone), x: texto }.
function log(txt, tipo) {
  G.log.push({ t: tipo || "", x: txt });
  if (G.log.length > 60) G.log.shift();
}

function duracao(e) {
  if (e.tipo === "dado") return 900;
  if (e.tipo === "mover") return e.andar ? e.passos * 170 + 300 : 600;
  if (e.tipo === "carta") return 2800;
  return 0;
}

function ev(e) {
  const x = { n: ++seqEv, ...e };
  G.eventos.push(x);
  if (G.eventos.length > 40) G.eventos.shift();
  const d = duracao(x);
  if (d) G.ocupadoAte = Math.max(G.ocupadoAte, agora()) + d;
}

function embaralhar(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function rolarDados() {
  if (dadosForcados.length) return dadosForcados.shift().slice();
  return [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
}

/* ---------- Consultas de tabuleiro ---------- */

const grupoDe = casa => ESPACOS[casa].grupo ? GRUPOS[ESPACOS[casa].grupo].casas : null;
const grupoCompleto = (id, g) => id !== null && GRUPOS[g].casas.every(c => G.props[c].dono === id);
const temObraNoGrupo = casa => { const g = grupoDe(casa); return !!g && g.some(c => G.props[c].casas > 0); };
const propsDe = id => COMPRAVEIS.filter(c => G.props[c].dono === id);

function aluguel(casa, soma) {
  const e = ESPACOS[casa], pr = G.props[casa], dono = pr.dono;
  if (e.tipo === "rua") {
    if (pr.casas > 0) return e.aluguel[pr.casas];
    return e.aluguel[0] * (grupoCompleto(dono, e.grupo) ? 2 : 1);
  }
  const n = (e.tipo === "transporte" ? TRANSPORTES : SERVICOS).filter(c => G.props[c].dono === dono).length;
  if (e.tipo === "transporte") return 25 * 2 ** (n - 1);
  return soma * (n >= 2 ? 10 : 4);
}

function patrimonio(p) {
  if (p.falido) return 0;
  let v = p.dinheiro;
  for (const c of propsDe(p.id)) {
    const e = ESPACOS[c], pr = G.props[c];
    v += pr.hip ? e.preco / 2 : e.preco;
    v += pr.casas * e.casa; // hotel = 5 obras
  }
  return Math.round(v);
}

// Quanto o jogador consegue levantar vendendo tudo e hipotecando tudo.
function valorLiquidacao(p) {
  let v = 0;
  for (const c of propsDe(p.id)) {
    const e = ESPACOS[c], pr = G.props[c];
    if (pr.casas) v += pr.casas * e.casa / 2;
    if (!pr.hip) v += e.preco / 2;
  }
  return v;
}

/* ---------- Pagamentos (fila de dívidas) ---------- */

function cobrar(p, valor, para, motivo) {
  valor = Math.round(valor);
  if (!(valor > 0) || para === p.id) return;
  G.dividas.push({ p: p.id, valor, para, motivo });
}

function creditar(para, valor) {
  if (para === "pote") G.pote += valor;
  else if (para !== null) { const q = jog(para); if (q) q.dinheiro += valor; }
}

function seguir(cont) {
  G.depois = cont;
  fluxo();
}

function fluxo() {
  while (G.dividas.length) {
    const d = G.dividas[0];
    const p = jog(d.p);
    if (!p || p.falido) { G.dividas.shift(); continue; }
    if (d.para !== null && d.para !== "pote" && (!jog(d.para) || jog(d.para).falido)) d.para = null;
    if (p.dinheiro < d.valor) {
      G.etapa = "divida";
      if (!d.avisado) {
        d.avisado = true;
        log(`${p.nome} precisa de ${R(d.valor)} (${d.motivo}) e tem ${R(p.dinheiro)}: venda, hipoteque, negocie ou declare falência.`, "divida");
      }
      return;
    }
    p.dinheiro -= d.valor;
    creditar(d.para, d.valor);
    G.dividas.shift();
    log(`${p.nome} pagou ${R(d.valor)} a ${nomeDe(d.para)} (${d.motivo}).`, "dinheiro");
  }
  if (G.fase !== "jogando") return;
  const v = jog(G.vez);
  if (!v || v.falido) { G.depois = null; proximaVez(); return; }
  const c = G.depois;
  G.depois = null;
  if (c) c();
  else if (G.etapa === "divida") G.etapa = "fim";
}

/* ---------- Turno ---------- */

function posMovimento() {
  const p = jog(G.vez);
  G.pendente = null;
  G.etapa = G.ultimaDupla && p && !p.preso ? "rolar" : "fim";
}

function proximaVez() {
  if (verificarFim()) return;
  const ord = G.jogadores;
  let i = ord.findIndex(p => p.id === G.vez);
  do { i = (i + 1) % ord.length; } while (ord[i].falido);
  G.vez = ord[i].id;
  G.etapa = "rolar";
  G.pendente = null;
  G.duplas = 0;
  G.ultimaDupla = false;
  G.turno++;
}

function verificarFim() {
  const a = ativos();
  if (G.fase === "jogando" && a.length <= 1) { terminar(a.length ? a[0].id : null); return true; }
  return false;
}

function terminar(vencedor) {
  G.fase = "fim";
  G.etapa = "fim";
  G.leilao = null; G.pendente = null; G.dividas = []; G.depois = null; G.trocas = [];
  G.ranking = G.jogadores
    .map(p => ({ id: p.id, patrimonio: patrimonio(p), f: p.falido ? p.falidoEm : Infinity }))
    .sort((a, b) => b.patrimonio - a.patrimonio || b.f - a.f)
    .map(({ id, patrimonio }) => ({ id, patrimonio }));
  G.vencedor = vencedor !== null && vencedor !== undefined ? vencedor : (G.ranking[0] ? G.ranking[0].id : null);
  const w = jog(G.vencedor);
  log(w ? `${w.nome} é o grande Barão de Belém!` : "Partida encerrada.", "vitoria");
}

function andar(p, passos, dir = 1) {
  const de = p.pos;
  p.pos = (((de + dir * passos) % 40) + 40) % 40;
  ev({ tipo: "mover", p: p.id, de, para: p.pos, andar: true, passos, dir });
  if (dir === 1 && de + passos >= 40) {
    p.dinheiro += SALARIO;
    log(`${p.nome} passou pela Partida e recebeu ${R(SALARIO)}.`, "dinheiro");
  }
}

function irPreso(p) {
  ev({ tipo: "mover", p: p.id, de: p.pos, para: PRISAO, andar: false });
  p.pos = PRISAO;
  p.preso = true;
  p.tentativas = 0;
  G.ultimaDupla = false;
  log(`${p.nome} foi levado para o São José.`, "preso");
}

function cair(p, o = {}) {
  const casa = p.pos, e = ESPACOS[casa];
  if (COMPRAVEL(e.tipo)) {
    const pr = G.props[casa];
    if (pr.dono === null) {
      G.etapa = "comprar";
      G.pendente = { casa };
      return;
    }
    if (pr.dono !== p.id) {
      const dono = jog(pr.dono);
      if (pr.hip) log(`${e.nome} está hipotecado: ${p.nome} não paga aluguel.`, "hipoteca");
      else {
        let v;
        if (e.tipo === "servico" && o.servMult) {
          const d = rolarDados();
          G.dados = d;
          ev({ tipo: "dado", p: p.id, d });
          v = (d[0] + d[1]) * o.servMult;
          log(`${p.nome} jogou ${d[0]} + ${d[1]} e paga ${o.servMult}× o resultado.`, "aluguel");
        } else v = aluguel(casa, G.dados[0] + G.dados[1]) * (o.mult || 1);
        log(`${p.nome} caiu em ${e.nome}, de ${dono.nome}: aluguel de ${R(v)}.`, "aluguel");
        cobrar(p, v, dono.id, `aluguel de ${e.nome}`);
      }
    }
    return seguir(posMovimento);
  }
  switch (e.tipo) {
    case "imposto":
      log(`${p.nome} caiu em ${e.nome}: ${R(e.valor)}.`, "imposto");
      cobrar(p, e.valor, taxa(), e.nome);
      break;
    case "mare":
    case "arraial":
      return tirarCarta(p, e.tipo);
    case "vaprisao":
      irPreso(p);
      break;
    case "descanso":
      if (G.opcoes.pote && G.pote > 0) {
        log(`${p.nome} descansou na Praça da República e recolheu o pote de ${R(G.pote)}!`, "pote");
        p.dinheiro += G.pote;
        G.pote = 0;
      }
      break;
  }
  seguir(posMovimento);
}

function tirarCarta(p, deck) {
  const bar = G.baralhos[deck];
  if (!bar.length) return seguir(posMovimento);
  const k = bar.shift();
  const c = CARTAS[deck][k];
  if (!c.livre) bar.push(k);
  ev({ tipo: "carta", p: p.id, deck, txt: c.txt });
  log(`${p.nome} tirou ${NOME_DECK[deck]}: “${c.txt}”`, deck);
  if (c.ir !== undefined) {
    andar(p, (c.ir - p.pos + 40) % 40);
    return cair(p);
  }
  if (c.prox) {
    const lista = c.prox === "transporte" ? TRANSPORTES : SERVICOS;
    const alvo = lista.find(x => x > p.pos) ?? lista[0];
    andar(p, (alvo - p.pos + 40) % 40);
    return cair(p, c.prox === "transporte" ? { mult: 2 } : { servMult: 10 });
  }
  if (c.volta) {
    andar(p, c.volta, -1);
    return cair(p);
  }
  if (c.recebe) p.dinheiro += c.recebe;
  else if (c.paga) cobrar(p, c.paga, taxa(), "carta " + NOME_DECK[deck]);
  else if (c.livre) p.cartas.push(deck);
  else if (c.preso) irPreso(p);
  else if (c.reparos) {
    let casas = 0, hoteis = 0;
    for (const x of propsDe(p.id)) {
      const n = G.props[x].casas;
      if (n === 5) hoteis++; else casas += n;
    }
    const v = casas * c.reparos[0] + hoteis * c.reparos[1];
    if (v) cobrar(p, v, taxa(), "reparos");
    else log(`${p.nome} não tem construções: não paga nada.`, "obra");
  } else if (c.pagaCada) {
    for (const o of ativos()) if (o !== p) cobrar(p, c.pagaCada, o.id, "patrono do arraial");
  } else if (c.recebeCada) {
    for (const o of ativos()) if (o !== p) cobrar(o, c.recebeCada, p.id, `aniversário de ${p.nome}`);
  }
  seguir(posMovimento);
}

/* ---------- Leilão ---------- */

function iniciarLeilao(casa) {
  G.etapa = "leilao";
  G.pendente = null;
  G.leilao = { casa, lance: 0, lider: null, fora: [], fimEm: agora() + LEILAO_INICIAL };
  log(`Leilão de ${ESPACOS[casa].nome} (preço ${R(ESPACOS[casa].preco)}). Deem seus lances!`, "leilao");
}

function checarLeilao() {
  const L = G.leilao;
  if (!L) return;
  const resta = ativos().filter(x => !L.fora.includes(x.id));
  if ((L.lider === null && resta.length === 0) || (L.lider !== null && resta.every(x => x.id === L.lider))) fecharLeilao();
}

function fecharLeilao() {
  const L = G.leilao;
  G.leilao = null;
  const e = ESPACOS[L.casa];
  const w = L.lider !== null ? jog(L.lider) : null;
  if (w && !w.falido) {
    G.props[L.casa].dono = w.id;
    ev({ tipo: "compra", p: w.id, casa: L.casa });
    log(`${w.nome} arrematou ${e.nome} por ${R(L.lance)}.`, "leilao");
    cobrar(w, L.lance, null, `leilão de ${e.nome}`);
    seguir(posMovimento);
  } else {
    log(`Ninguém deu lance: ${e.nome} continua com o banco.`, "leilao");
    posMovimento();
  }
}

/* ---------- Falência ---------- */

function falir(p) {
  const d = G.dividas.find(x => x.p === p.id);
  const para = d ? d.para : null;
  const credor = typeof para === "number" ? jog(para) : null;
  for (const c of propsDe(p.id)) {
    const pr = G.props[c];
    if (!pr.casas) continue;
    if (pr.casas === 5) G.estoque.hoteis++; else G.estoque.casas += pr.casas;
    p.dinheiro += pr.casas * ESPACOS[c].casa / 2;
    pr.casas = 0;
  }
  if (credor && !credor.falido) {
    credor.dinheiro += p.dinheiro;
    for (const c of propsDe(p.id)) G.props[c].dono = credor.id;
    credor.cartas.push(...p.cartas);
    log(`${p.nome} faliu! ${credor.nome} fica com ${R(p.dinheiro)}, os imóveis e as cartas.`, "falencia");
  } else {
    if (para === "pote") G.pote += p.dinheiro;
    for (const c of propsDe(p.id)) Object.assign(G.props[c], { dono: null, casas: 0, hip: false });
    for (const k of p.cartas) G.baralhos[k].push(LIVRE[k]);
    log(`${p.nome} faliu! Os imóveis voltam para o banco.`, "falencia");
  }
  p.dinheiro = 0;
  p.cartas = [];
  p.falido = true;
  p.preso = false;
  p.tentativas = 0;
  p.falidoEm = ++G.seqFal;
  G.dividas = G.dividas.filter(x => x.p !== p.id);
  for (const x of G.dividas) if (x.para === p.id) x.para = null;
  G.trocas = G.trocas.filter(t => t.de !== p.id && t.para !== p.id);
  if (G.leilao) {
    if (!G.leilao.fora.includes(p.id)) G.leilao.fora.push(p.id);
    if (G.leilao.lider === p.id) { G.leilao.lider = null; G.leilao.lance = 0; }
  }
  ev({ tipo: "falencia", p: p.id });
  if (!verificarFim() && G.leilao) checarLeilao();
}

/* ---------- Trocas ---------- */

function validaTroca(t) {
  const a = jog(t.de), b = jog(t.para);
  if (!a || !b || a.falido || b.falido) return "Jogador inválido.";
  if (a.dinheiro < t.daDinheiro) return `${a.nome} não tem ${R(t.daDinheiro)}.`;
  if (b.dinheiro < t.pedeDinheiro) return `${b.nome} não tem ${R(t.pedeDinheiro)}.`;
  for (const c of t.daProps) {
    if (G.props[c].dono !== a.id) return `${ESPACOS[c].nome} não é de ${a.nome}.`;
    if (temObraNoGrupo(c)) return `${ESPACOS[c].nome} tem construções no grupo.`;
  }
  for (const c of t.pedeProps) {
    if (G.props[c].dono !== b.id) return `${ESPACOS[c].nome} não é de ${b.nome}.`;
    if (temObraNoGrupo(c)) return `${ESPACOS[c].nome} tem construções no grupo.`;
  }
  if (a.cartas.length < t.daCartas) return `${a.nome} não tem essas cartas.`;
  if (b.cartas.length < t.pedeCartas) return `${b.nome} não tem essas cartas.`;
  return null;
}

function podarTrocas() {
  G.trocas = G.trocas.filter(t => !validaTroca(t));
}

function listaProps(v) {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > COMPRAVEIS.length) return null;
  const s = new Set();
  for (const c of v) {
    if (!Number.isInteger(c) || !G.props[c] || s.has(c)) return null;
    s.add(c);
  }
  return [...s];
}

function descreveLado(din, props, cartas) {
  const partes = [];
  if (din) partes.push(R(din));
  for (const c of props) partes.push(ESPACOS[c].nome);
  if (cartas) partes.push(cartas === 1 ? "1 carta de saída livre" : `${cartas} cartas de saída livre`);
  return partes.length ? partes.join(", ") : "nada";
}

function executarTroca(t) {
  const a = jog(t.de), b = jog(t.para);
  a.dinheiro += t.pedeDinheiro - t.daDinheiro;
  b.dinheiro += t.daDinheiro - t.pedeDinheiro;
  for (const c of t.daProps) G.props[c].dono = b.id;
  for (const c of t.pedeProps) G.props[c].dono = a.id;
  for (let i = 0; i < t.daCartas; i++) b.cartas.push(a.cartas.pop());
  for (let i = 0; i < t.pedeCartas; i++) a.cartas.push(b.cartas.pop());
  log(`Negócio fechado: ${a.nome} deu ${descreveLado(t.daDinheiro, t.daProps, t.daCartas)} e ${b.nome} deu ${descreveLado(t.pedeDinheiro, t.pedeProps, t.pedeCartas)}.`, "troca");
}

/* ---------- Lobby ---------- */

function limparNome(s) {
  return String(s ?? "").replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 16);
}

function peaoLivre(pref) {
  const usados = new Set(G.jogadores.map(p => p.peao));
  if (ehInt(pref, 0, PEOES.length - 1) && !usados.has(pref)) return pref;
  for (let i = 0; i < PEOES.length; i++) if (!usados.has(i)) return i;
  return 0;
}

function novoJogador(nome, peao, bot) {
  const p = {
    id: ++seqId, nome, peao: peaoLivre(peao), bot, token: bot ? null : crypto.randomUUID(),
    dinheiro: 0, pos: 0, preso: false, tentativas: 0, cartas: [], falido: false, falidoEm: 0,
    clientes: 0, vistoEm: agora(), propostas: {},
  };
  G.jogadores.push(p);
  return p;
}

function entrar(token, nome, peao) {
  const p = token ? G.jogadores.find(x => x.token === token) : null;
  if (p) { p.vistoEm = agora(); return { token: p.token, id: p.id }; }
  if (G.fase !== "lobby") return { espectador: true };
  if (G.jogadores.length >= MAX_JOG) return { erro: `Sala cheia: a mesa é de ${MAX_JOG} jogadores.` };
  const q = novoJogador(limparNome(nome) || `Jogador ${seqId + 1}`, peao, false);
  log(`${q.nome} entrou na sala.`, "sala");
  return { token: q.token, id: q.id };
}

function addBot() {
  if (G.jogadores.length >= MAX_JOG) return "A sala já está cheia.";
  const usados = new Set(G.jogadores.map(p => p.nome));
  const nome = BOT_NOMES.find(n => !usados.has(n)) || `Bot ${seqId + 1}`;
  const b = novoJogador(nome, undefined, true);
  log(`${b.nome} entrou na sala.`, "bot");
  return null;
}

function iniciar() {
  if (G.jogadores.length < 2) return "São precisos pelo menos 2 jogadores.";
  embaralhar(G.jogadores);
  for (const p of G.jogadores)
    Object.assign(p, { dinheiro: G.opcoes.dinheiro, pos: 0, preso: false, tentativas: 0, cartas: [], falido: false, falidoEm: 0, propostas: {} });
  Object.assign(G, {
    fase: "jogando", partida: G.partida + 1, props: propsVazias(), vez: G.jogadores[0].id, etapa: "rolar",
    pendente: null, leilao: null, dividas: [], depois: null, trocas: [], estoque: { casas: 32, hoteis: 12 },
    pote: 0, dados: [1, 1], duplas: 0, ultimaDupla: false, turno: 1, eventos: [], log: [], vencedor: null,
    ranking: null, ocupadoAte: agora(), botEm: agora() + 1200, seqFal: 0, trocaTentada: -1,
    baralhos: { mare: embaralhar([...CARTAS.mare.keys()]), arraial: embaralhar([...CARTAS.arraial.keys()]) },
  });
  log(`Partida ${G.partida} começou! Ordem: ${G.jogadores.map(p => p.nome).join(", ")}.`, "inicio");
  return null;
}

function voltarAoLobby() {
  Object.assign(G, {
    fase: "lobby", props: propsVazias(), vez: null, etapa: null, pendente: null, leilao: null, dividas: [],
    depois: null, trocas: [], estoque: { casas: 32, hoteis: 12 }, pote: 0, vencedor: null, ranking: null,
  });
  for (const p of G.jogadores) Object.assign(p, { dinheiro: 0, pos: 0, preso: false, tentativas: 0, cartas: [], falido: false });
  log("De volta à sala. O anfitrião pode iniciar uma nova partida.", "sala");
}

/* ---------- Ações ---------- */

function minhaVez(p, etapa) {
  if (G.fase !== "jogando") return "A partida não está em andamento.";
  if (G.vez !== p.id) return "Não é a sua vez.";
  if (G.etapa !== etapa) return "Agora não é hora disso.";
  return null;
}

function meuImovel(p, casa) {
  if (!Number.isInteger(casa) || !G.props[casa]) return "Casa inválida.";
  if (G.props[casa].dono !== p.id) return "Esse imóvel não é seu.";
  return null;
}

const ACOES = {
  /* lobby */
  nome(p, b) {
    if (G.fase !== "lobby") return "Só dá para mudar o nome na sala.";
    const n = limparNome(b.nome);
    if (!n) return "Nome inválido.";
    p.nome = n;
    return null;
  },
  peao(p, b) {
    if (G.fase !== "lobby") return "Só dá para trocar de peão na sala.";
    if (!ehInt(b.peao, 0, PEOES.length - 1)) return "Peão inválido.";
    if (G.jogadores.some(x => x !== p && x.peao === b.peao)) return "Esse peão já está em uso.";
    p.peao = b.peao;
    return null;
  },
  sair(p) {
    if (G.fase !== "lobby") return "Não dá para sair no meio da partida.";
    G.jogadores = G.jogadores.filter(x => x !== p);
    log(`${p.nome} saiu da sala.`, "sala");
    return null;
  },
  addBot(p) {
    if (G.fase !== "lobby") return "Só na sala.";
    if (anfitriao() !== p.id) return "Só o anfitrião pode adicionar bots.";
    return addBot();
  },
  removerBot(p, b) {
    if (G.fase !== "lobby") return "Só na sala.";
    if (anfitriao() !== p.id) return "Só o anfitrião pode remover bots.";
    const q = jog(b.id);
    if (!q || !q.bot) return "Bot não encontrado.";
    G.jogadores = G.jogadores.filter(x => x !== q);
    log(`${q.nome} saiu da sala.`, "bot");
    return null;
  },
  opcoes(p, b) {
    if (G.fase !== "lobby") return "Só na sala.";
    if (anfitriao() !== p.id) return "Só o anfitrião muda as opções.";
    if (!DINHEIROS.includes(b.dinheiro)) return "Dinheiro inicial inválido.";
    if (typeof b.pote !== "boolean") return "Opção do pote inválida.";
    G.opcoes = { dinheiro: b.dinheiro, pote: b.pote };
    return null;
  },
  iniciar(p) {
    if (G.fase !== "lobby") return "A partida já começou.";
    if (anfitriao() !== p.id) return "Só o anfitrião pode iniciar.";
    return iniciar();
  },

  /* turno */
  rolar(p) {
    const e = minhaVez(p, "rolar");
    if (e) return e;
    const d = rolarDados();
    G.dados = d;
    ev({ tipo: "dado", p: p.id, d });
    const soma = d[0] + d[1], dupla = d[0] === d[1];
    if (p.preso) {
      G.ultimaDupla = false;
      if (dupla) {
        p.preso = false;
        p.tentativas = 0;
        log(`${p.nome} tirou ${d[0]} + ${d[1]}: dupla! Saiu do São José e foi para ${ESPACOS[(p.pos + soma) % 40].nome}.`, "dado");
        andar(p, soma);
        cair(p);
        return null;
      }
      p.tentativas++;
      if (p.tentativas >= 3) {
        p.preso = false;
        p.tentativas = 0;
        log(`${p.nome} tirou ${d[0]} + ${d[1]} na 3ª tentativa: paga a fiança de ${R(FIANCA)} e anda ${soma} casas.`, "dado");
        cobrar(p, FIANCA, taxa(), "fiança");
        seguir(() => { andar(p, soma); cair(p); });
        return null;
      }
      log(`${p.nome} tirou ${d[0]} + ${d[1]} e continua no São José (tentativa ${p.tentativas} de 3).`, "dado");
      G.etapa = "fim";
      return null;
    }
    G.ultimaDupla = dupla;
    if (dupla && ++G.duplas >= 3) {
      log(`${p.nome} tirou ${d[0]} + ${d[1]}: terceira dupla seguida!`, "dado");
      irPreso(p);
      G.etapa = "fim";
      return null;
    }
    log(`${p.nome} tirou ${d[0]} + ${d[1]}${dupla ? " (dupla, joga de novo)" : ""} e foi para ${ESPACOS[(p.pos + soma) % 40].nome}.`, "dado");
    andar(p, soma);
    cair(p);
    return null;
  },
  pagarFianca(p) {
    const e = minhaVez(p, "rolar");
    if (e) return e;
    if (!p.preso) return "Você não está preso.";
    if (p.dinheiro < FIANCA) return `A fiança custa ${R(FIANCA)}.`;
    p.dinheiro -= FIANCA;
    creditar(taxa(), FIANCA);
    p.preso = false;
    p.tentativas = 0;
    log(`${p.nome} pagou a fiança de ${R(FIANCA)} e saiu do São José.`, "livre");
    return null;
  },
  usarCarta(p) {
    const e = minhaVez(p, "rolar");
    if (e) return e;
    if (!p.preso) return "Você não está preso.";
    if (!p.cartas.length) return "Você não tem carta de saída livre.";
    const k = p.cartas.pop();
    G.baralhos[k].push(LIVRE[k]);
    p.preso = false;
    p.tentativas = 0;
    log(`${p.nome} usou a carta de saída livre e deixou o São José.`, "livre");
    return null;
  },
  comprar(p) {
    const e = minhaVez(p, "comprar");
    if (e) return e;
    const casa = G.pendente.casa, x = ESPACOS[casa];
    if (p.dinheiro < x.preco) return `Você não tem ${R(x.preco)}. Hipoteque algo ou leve a leilão.`;
    p.dinheiro -= x.preco;
    G.props[casa].dono = p.id;
    ev({ tipo: "compra", p: p.id, casa });
    log(`${p.nome} comprou ${x.nome} por ${R(x.preco)}.`, "compra");
    posMovimento();
    return null;
  },
  recusar(p) {
    const e = minhaVez(p, "comprar");
    if (e) return e;
    iniciarLeilao(G.pendente.casa);
    return null;
  },
  lance(p, b) {
    if (G.fase !== "jogando" || G.etapa !== "leilao") return "Não há leilão agora.";
    const L = G.leilao;
    if (L.fora.includes(p.id)) return "Você já desistiu deste leilão.";
    if (!ehInt(b.valor, 1, 1e7)) return "Lance inválido.";
    if (b.valor <= L.lance) return `O lance precisa ser maior que ${R(L.lance)}.`;
    if (b.valor > p.dinheiro) return "Você não tem esse dinheiro.";
    L.lance = b.valor;
    L.lider = p.id;
    L.fimEm = Math.max(L.fimEm, agora() + LEILAO_MIN);
    checarLeilao();
    return null;
  },
  desistir(p) {
    if (G.fase !== "jogando" || G.etapa !== "leilao") return "Não há leilão agora.";
    const L = G.leilao;
    if (L.fora.includes(p.id)) return "Você já desistiu.";
    if (L.lider === p.id) return "Você está na frente; espere o leilão acabar.";
    L.fora.push(p.id);
    checarLeilao();
    return null;
  },
  encerrarVez(p) {
    const e = minhaVez(p, "fim");
    if (e) return e;
    proximaVez();
    return null;
  },

  /* imóveis */
  construir(p, b) {
    if (G.fase !== "jogando") return "A partida não está em andamento.";
    const e = meuImovel(p, b.casa);
    if (e) return e;
    const x = ESPACOS[b.casa], pr = G.props[b.casa];
    if (x.tipo !== "rua") return "Só dá para construir em ruas.";
    if (G.dividas.some(d => d.p === p.id)) return "Pague suas dívidas antes de construir.";
    if (!grupoCompleto(p.id, x.grupo)) return `Você precisa de todo o grupo ${GRUPOS[x.grupo].nome}.`;
    const g = GRUPOS[x.grupo].casas;
    if (g.some(c => G.props[c].hip)) return "Há imóvel hipotecado no grupo.";
    if (pr.casas >= 5) return "Já tem hotel.";
    if (pr.casas > Math.min(...g.map(c => G.props[c].casas))) return "Construa por igual: primeiro nos outros imóveis do grupo.";
    if (p.dinheiro < x.casa) return `A obra custa ${R(x.casa)}.`;
    if (pr.casas === 4) {
      if (G.estoque.hoteis < 1) return "O banco não tem hotéis disponíveis.";
      G.estoque.hoteis--;
      G.estoque.casas += 4;
    } else {
      if (G.estoque.casas < 1) return "O banco não tem casas disponíveis.";
      G.estoque.casas--;
    }
    pr.casas++;
    p.dinheiro -= x.casa;
    ev({ tipo: "obra", casa: b.casa });
    log(`${p.nome} construiu ${pr.casas === 5 ? "um hotel" : "uma casa"} em ${x.nome} (${R(x.casa)}).`, "obra");
    return null;
  },
  vender(p, b) {
    if (G.fase !== "jogando") return "A partida não está em andamento.";
    const e = meuImovel(p, b.casa);
    if (e) return e;
    const x = ESPACOS[b.casa], pr = G.props[b.casa];
    if (!pr.casas) return "Não há construções aqui.";
    if (pr.casas < Math.max(...GRUPOS[x.grupo].casas.map(c => G.props[c].casas))) return "Venda por igual: primeiro nos imóveis com mais construções.";
    const meio = x.casa / 2;
    if (pr.casas === 5) {
      G.estoque.hoteis++;
      if (G.estoque.casas >= 4) {
        G.estoque.casas -= 4;
        pr.casas = 4;
        p.dinheiro += meio;
        log(`${p.nome} vendeu o hotel de ${x.nome} por ${R(meio)} (ficam 4 casas).`, "obra");
      } else {
        const k = G.estoque.casas;
        G.estoque.casas = 0;
        pr.casas = k;
        p.dinheiro += (5 - k) * meio;
        G.estat.hotelSemEstoque++;
        log(`${p.nome} vendeu o hotel de ${x.nome}; faltam casas no banco, ficam ${k} e recebe ${R((5 - k) * meio)}.`, "obra");
      }
    } else {
      pr.casas--;
      G.estoque.casas++;
      p.dinheiro += meio;
      log(`${p.nome} vendeu uma casa de ${x.nome} por ${R(meio)}.`, "obra");
    }
    return null;
  },
  hipotecar(p, b) {
    if (G.fase !== "jogando") return "A partida não está em andamento.";
    const e = meuImovel(p, b.casa);
    if (e) return e;
    const x = ESPACOS[b.casa], pr = G.props[b.casa];
    if (pr.hip) return "Já está hipotecado.";
    if (temObraNoGrupo(b.casa)) return "Venda as construções do grupo antes de hipotecar.";
    pr.hip = true;
    p.dinheiro += x.preco / 2;
    log(`${p.nome} hipotecou ${x.nome} e recebeu ${R(x.preco / 2)}.`, "hipoteca");
    return null;
  },
  resgatar(p, b) {
    if (G.fase !== "jogando") return "A partida não está em andamento.";
    const e = meuImovel(p, b.casa);
    if (e) return e;
    const x = ESPACOS[b.casa], pr = G.props[b.casa];
    if (!pr.hip) return "Esse imóvel não está hipotecado.";
    const custo = Math.round(x.preco * 0.55);
    if (p.dinheiro < custo) return `O resgate custa ${R(custo)}.`;
    p.dinheiro -= custo;
    pr.hip = false;
    log(`${p.nome} resgatou a hipoteca de ${x.nome} (${R(custo)}).`, "hipoteca");
    return null;
  },
  falir(p) {
    if (G.fase !== "jogando" || G.etapa !== "divida" || !G.dividas.length || G.dividas[0].p !== p.id)
      return "Você não está devendo agora.";
    falir(p);
    return null;
  },

  /* negociação */
  proporTroca(p, b) {
    if (G.fase !== "jogando") return "A partida não está em andamento.";
    const q = jog(b.para);
    if (!q || q === p || q.falido) return "Escolha outro jogador ativo.";
    const t = {
      id: 0, de: p.id, para: q.id,
      daDinheiro: b.daDinheiro ?? 0, daProps: listaProps(b.daProps), daCartas: b.daCartas ?? 0,
      pedeDinheiro: b.pedeDinheiro ?? 0, pedeProps: listaProps(b.pedeProps), pedeCartas: b.pedeCartas ?? 0,
    };
    if (!ehInt(t.daDinheiro, 0, 1e7) || !ehInt(t.pedeDinheiro, 0, 1e7)) return "Valor em dinheiro inválido.";
    if (!ehInt(t.daCartas, 0, 2) || !ehInt(t.pedeCartas, 0, 2)) return "Número de cartas inválido.";
    if (!t.daProps || !t.pedeProps) return "Lista de imóveis inválida.";
    if (!t.daDinheiro && !t.pedeDinheiro && !t.daProps.length && !t.pedeProps.length && !t.daCartas && !t.pedeCartas)
      return "A proposta está vazia.";
    const err = validaTroca(t);
    if (err) return err;
    G.trocas = G.trocas.filter(x => !(x.de === p.id && x.para === q.id));
    if (G.trocas.length >= 40) return "Há propostas demais em aberto.";
    t.id = ++seqTroca;
    G.trocas.push(t);
    log(`${p.nome} propôs um negócio a ${q.nome}.`, "troca");
    return null;
  },
  responderTroca(p, b) {
    if (G.fase !== "jogando") return "A partida não está em andamento.";
    const t = G.trocas.find(x => x.id === b.id);
    if (!t) return "Proposta não encontrada.";
    if (t.para !== p.id) return "Essa proposta não é para você.";
    if (typeof b.aceitar !== "boolean") return "Resposta inválida.";
    G.trocas = G.trocas.filter(x => x !== t);
    const a = jog(t.de);
    if (!b.aceitar) {
      log(`${p.nome} recusou a proposta de ${a ? a.nome : "?"}.`, "troca");
      return null;
    }
    const err = validaTroca(t);
    if (err) return "A proposta não vale mais: " + err;
    executarTroca(t);
    return null;
  },
  cancelarTroca(p, b) {
    if (G.fase !== "jogando") return "A partida não está em andamento.";
    const t = G.trocas.find(x => x.id === b.id);
    if (!t) return "Proposta não encontrada.";
    if (t.de !== p.id) return "Essa proposta não é sua.";
    G.trocas = G.trocas.filter(x => x !== t);
    return null;
  },

  /* anfitrião */
  encerrarPartida(p) {
    if (G.fase !== "jogando") return "Não há partida em andamento.";
    if (anfitriao() !== p.id) return "Só o anfitrião pode encerrar a partida.";
    log(`${p.nome} encerrou a partida. Vence quem tem mais patrimônio.`, "vitoria");
    terminar(null);
    return null;
  },
  novaPartida(p) {
    if (G.fase !== "fim") return "A partida ainda não terminou.";
    if (anfitriao() !== p.id) return "Só o anfitrião pode começar outra partida.";
    voltarAoLobby();
    return null;
  },
};

// Ponto único de entrada das ações (clientes e bots).
function acao(id, b, doBot = false) {
  const p = jog(id);
  if (!p) return "Jogador não encontrado.";
  if (!b || typeof b !== "object" || typeof b.tipo !== "string" || !Object.hasOwn(ACOES, b.tipo)) return "Ação desconhecida.";
  if (!doBot) p.vistoEm = agora();
  if (p.falido && G.fase === "jogando" && !["encerrarPartida"].includes(b.tipo)) return "Você faliu; agora é só torcer.";
  const ev0 = seqEv;
  const err = ACOES[b.tipo](p, b);
  if (err) return err;
  if (G.fase === "jogando") {
    if (G.etapa === "divida") fluxo();
    podarTrocas();
  }
  const pensar = 450 + Math.random() * 500;
  if (doBot) G.botEm = Math.max(G.ocupadoAte, agora()) + pensar;
  else if (seqEv !== ev0) G.botEm = Math.max(G.botEm, G.ocupadoAte + pensar);
  return null;
}

/* ---------- Bots ---------- */

const valorImovel = c => ESPACOS[c].preco * (G.props[c].hip ? 0.55 : 1);

// Completaria o grupo de `id` se o dono de cada casa fosse donoApos(casa)?
function completaGrupo(id, c, donoApos) {
  const g = grupoDe(c);
  if (!g) return false;
  return g.every(x => donoApos(x) === id) && !g.every(x => G.props[x].dono === id);
}

function avaliaTroca(b, t) {
  const donoApos = c => (t.daProps.includes(c) ? b.id : t.pedeProps.includes(c) ? t.de : G.props[c].dono);
  let ganho = t.daDinheiro + t.daCartas * 50, perda = t.pedeDinheiro + t.pedeCartas * 50;
  for (const c of t.daProps) ganho += valorImovel(c) * (completaGrupo(b.id, c, donoApos) ? 2.2 : 1);
  for (const c of t.pedeProps) perda += valorImovel(c) * (completaGrupo(t.de, c, donoApos) ? 2.5 : 1);
  return ganho >= perda * 1.1 + 10;
}

function limiteLeilao(p, casa) {
  const e = ESPACOS[casa];
  let lim = e.preco;
  const g = grupoDe(casa);
  if (g) {
    const outros = g.filter(c => c !== casa).map(c => G.props[c].dono);
    if (outros.every(d => d === p.id)) lim *= 1.6;
    else if (outros[0] !== null && outros.every(d => d === outros[0])) lim *= 1.3;
  } else {
    const lista = e.tipo === "transporte" ? TRANSPORTES : SERVICOS;
    if (lista.some(c => G.props[c].dono === p.id)) lim *= 1.2;
  }
  return Math.min(Math.floor(lim), p.dinheiro - 100);
}

function incremento(lance) {
  return lance < 100 ? 10 : lance < 250 ? 20 : 50;
}

// Uma ação para levantar dinheiro (ou falir).
function acaoDivida(p, valor) {
  if (p.dinheiro + valorLiquidacao(p) < valor) return { tipo: "falir" };
  const meus = propsDe(p.id).sort((a, b) => ESPACOS[a].preco - ESPACOS[b].preco);
  const emGrupoCompleto = c => ESPACOS[c].grupo && grupoCompleto(p.id, ESPACOS[c].grupo);
  // 1) hipoteca imóveis soltos (fora de grupo completo)
  let c = meus.find(c => !G.props[c].hip && !temObraNoGrupo(c) && !emGrupoCompleto(c));
  if (c !== undefined) return { tipo: "hipotecar", casa: c };
  // 2) vende construções mantendo a uniformidade (do grupo mais barato)
  c = meus.filter(c => G.props[c].casas > 0)
    .find(c => G.props[c].casas >= Math.max(...grupoDe(c).map(x => G.props[x].casas)));
  if (c !== undefined) return { tipo: "vender", casa: c };
  // 3) hipoteca o resto, do mais barato
  c = meus.find(c => !G.props[c].hip && !temObraNoGrupo(c));
  if (c !== undefined) return { tipo: "hipotecar", casa: c };
  return { tipo: "falir" };
}

// Uma ação de gestão no próprio turno (ou null).
function gerenciar(p) {
  const meus = propsDe(p.id);
  const hip = meus.filter(c => G.props[c].hip);
  // resgata hipoteca de grupo completo (habilita obras) ou qualquer uma se estiver rico
  for (const c of hip) {
    const custo = Math.round(ESPACOS[c].preco * 0.55);
    const completo = ESPACOS[c].grupo && grupoCompleto(p.id, ESPACOS[c].grupo);
    if (p.dinheiro - custo >= (completo ? 250 : 500)) return { tipo: "resgatar", casa: c };
  }
  // constrói por igual em grupos completos sem hipoteca
  const grupos = Object.keys(GRUPOS)
    .filter(g => grupoCompleto(p.id, g) && !GRUPOS[g].casas.some(c => G.props[c].hip))
    .sort((a, b) => ESPACOS[GRUPOS[b].casas[0]].casa - ESPACOS[GRUPOS[a].casas[0]].casa);
  for (const g of grupos) {
    const cs = GRUPOS[g].casas;
    const min = Math.min(...cs.map(c => G.props[c].casas));
    if (min >= 5) continue;
    const c = cs.filter(x => G.props[x].casas === min).pop();
    const custo = ESPACOS[c].casa;
    if (p.dinheiro - custo < 250) continue;
    if (min === 4 ? G.estoque.hoteis < 1 : G.estoque.casas < 1) continue;
    return { tipo: "construir", casa: c };
  }
  return null;
}

// Proposta de compra do imóvel que falta para completar um grupo.
function propostaBot(p) {
  const n = ativos().length;
  for (const g of Object.keys(GRUPOS)) {
    const cs = GRUPOS[g].casas;
    const meus = cs.filter(c => G.props[c].dono === p.id);
    const faltam = cs.filter(c => G.props[c].dono !== p.id);
    if (!meus.length || !faltam.length || faltam.length > 2) continue;
    const dono = G.props[faltam[0]].dono;
    if (dono === null || !faltam.every(c => G.props[c].dono === dono)) continue;
    const o = jog(dono);
    if (!o || o.falido || cs.some(c => G.props[c].casas > 0)) continue;
    const chave = faltam.join(",");
    if (p.propostas[chave] && G.turno - p.propostas[chave] < 8 * n) continue;
    const preco = faltam.reduce((s, c) => s + valorImovel(c), 0);
    const oferta = Math.ceil((preco * (auto(o) ? 3 : 2)) / 10) * 10;
    if (p.dinheiro - oferta < 150) continue;
    p.propostas[chave] = G.turno;
    return { tipo: "proporTroca", para: o.id, daDinheiro: oferta, daProps: [], daCartas: 0, pedeDinheiro: 0, pedeProps: faltam, pedeCartas: 0 };
  }
  return null;
}

function fazer(p, b) {
  const err = acao(p.id, b, true);
  if (err && b.tipo !== "responderTroca") {
    G.estat.errosBot++;
    console.error(`[baroes] ação de bot falhou (${p.nome}, ${JSON.stringify(b)}): ${err}`);
    const reserva = { rolar: "rolar", comprar: "recusar", fim: "encerrarVez", leilao: "desistir", divida: "falir" }[G.etapa];
    if (reserva && reserva !== b.tipo) acao(p.id, { tipo: reserva }, true);
    G.botEm = agora() + 700;
  }
  return true;
}

function passoBot() {
  // 1) propostas de troca para jogadores automáticos
  for (const t of G.trocas) {
    const q = jog(t.para);
    if (q && !q.falido && auto(q)) return fazer(q, { tipo: "responderTroca", id: t.id, aceitar: avaliaTroca(q, t) });
  }
  // 2) dívida
  if (G.etapa === "divida") {
    const d = G.dividas[0];
    const p = d && jog(d.p);
    if (p && auto(p)) return fazer(p, acaoDivida(p, d.valor));
    return false;
  }
  // 3) leilão
  if (G.etapa === "leilao") {
    const L = G.leilao;
    const ord = G.jogadores;
    const ini = Math.max(0, ord.findIndex(x => x.id === L.lider));
    for (let k = 1; k <= ord.length; k++) {
      const p = ord[(ini + k) % ord.length];
      if (p.falido || !auto(p) || L.fora.includes(p.id) || L.lider === p.id) continue;
      const lance = L.lance === 0 ? Math.max(10, Math.round(ESPACOS[L.casa].preco / 20) * 10) : L.lance + incremento(L.lance);
      if (lance <= limiteLeilao(p, L.casa)) return fazer(p, { tipo: "lance", valor: lance });
      return fazer(p, { tipo: "desistir" });
    }
    return false;
  }
  // 4) jogador da vez
  const v = jog(G.vez);
  if (!v || v.falido || !auto(v)) return false;
  if (G.etapa === "rolar") {
    const g = gerenciar(v);
    if (g) return fazer(v, g);
    if (v.preso) {
      if (v.cartas.length) return fazer(v, { tipo: "usarCarta" });
      const livres = COMPRAVEIS.filter(c => G.props[c].dono === null).length;
      if (livres >= 10 && v.dinheiro >= FIANCA + 200) return fazer(v, { tipo: "pagarFianca" });
    }
    return fazer(v, { tipo: "rolar" });
  }
  if (G.etapa === "comprar") {
    const c = G.pendente.casa, e = ESPACOS[c];
    const g = grupoDe(c);
    const completa = !!g && g.every(x => x === c || G.props[x].dono === v.id);
    const ok = v.dinheiro >= e.preco && (v.dinheiro - e.preco >= 150 || completa);
    return fazer(v, { tipo: ok ? "comprar" : "recusar" });
  }
  if (G.etapa === "fim") {
    const g = gerenciar(v);
    if (g) return fazer(v, g);
    if (G.trocaTentada !== G.turno) {
      G.trocaTentada = G.turno;
      const t = propostaBot(v);
      if (t) return fazer(v, t);
    }
    return fazer(v, { tipo: "encerrarVez" });
  }
  return false;
}

let assinatura = "";
function tick() {
  const t = agora();
  let mudou = false;
  if (G.fase === "lobby") {
    const antes = G.jogadores.length;
    G.jogadores = G.jogadores.filter(p => p.bot || p.clientes > 0 || t - p.vistoEm <= AUSENTE_LOBBY);
    if (G.jogadores.length !== antes) mudou = true;
  }
  if (G.fase === "jogando") {
    if (G.etapa === "leilao" && G.leilao && t >= G.leilao.fimEm) { fecharLeilao(); podarTrocas(); mudou = true; }
    if (G.fase === "jogando" && t >= G.ocupadoAte && t >= G.botEm && passoBot()) {
      if (G.botEm < t) G.botEm = Math.max(G.ocupadoAte, t) + 450 + Math.random() * 500;
      mudou = true;
    }
  }
  const sig = G.fase + G.jogadores.map(p => `${p.id}:${p.bot || p.clientes > 0 ? 1 : 0}${auto(p) ? 1 : 0}`).join();
  if (sig !== assinatura) { assinatura = sig; mudou = true; }
  if (mudou) transmitir();
}

/* ---------- Visão (estado enviado aos clientes) ---------- */

let enderecosCache = { em: 0, v: [] };
function enderecos() {
  const t = Date.now();
  if (t - enderecosCache.em > 10000) enderecosCache = { em: t, v: lanAddresses().map(ip => `http://${ip}:${PORT}${BASE}`) };
  return enderecosCache.v;
}

function vista() {
  const L = G.leilao;
  return {
    fase: G.fase,
    max: MAX_JOG,
    partida: G.partida,
    anfitriao: anfitriao(),
    opcoes: { ...G.opcoes },
    jogadores: G.jogadores.map(p => ({
      id: p.id, nome: p.nome, peao: p.peao, bot: p.bot, dinheiro: p.dinheiro, pos: p.pos, preso: p.preso,
      tentativas: p.tentativas, cartas: p.cartas.length, falido: p.falido,
      online: p.bot || p.clientes > 0, auto: !p.bot && auto(p),
    })),
    props: G.props,
    vez: G.vez,
    etapa: G.etapa,
    pendente: G.pendente,
    leilao: L ? { casa: L.casa, lance: L.lance, lider: L.lider, fora: L.fora, restanteMs: Math.max(0, L.fimEm - agora()) } : null,
    dividas: G.dividas.map(({ p, valor, para, motivo }) => ({ p, valor, para, motivo })),
    trocas: G.trocas,
    estoque: G.estoque,
    pote: G.pote,
    dados: G.dados,
    eventos: G.eventos,
    seqEv,
    log: G.log,
    vencedor: G.vencedor,
    ranking: G.ranking,
    enderecos: enderecos(),
  };
}

/* ---------- HTTP + SSE ---------- */

const clientes = new Set(); // { res, id }

function transmitir() {
  if (!clientes.size) return;
  const corpo = JSON.stringify(vista()).slice(1);
  for (const c of clientes) {
    const eu = c.id !== null && jog(c.id) ? c.id : null;
    c.res.write(`data: {"eu":${eu},${corpo}\n\n`);
  }
}

function lanAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    if (/^(docker|br-|veth|virbr|lo)/.test(name)) continue;
    for (const a of list || []) if (a.family === "IPv4" && !a.internal) out.push(a.address);
  }
  return out;
}

function lerJson(req) {
  return new Promise(resolve => {
    let body = "", grande = false;
    req.on("data", chunk => {
      if (grande) return;
      body += chunk;
      if (body.length > 10240) { grande = true; body = ""; resolve(null); }
    });
    req.on("end", () => {
      if (grande) return;
      try {
        const v = JSON.parse(body || "{}");
        resolve(v && typeof v === "object" && !Array.isArray(v) ? v : {});
      } catch { resolve({}); }
    });
    req.on("error", () => resolve(null));
  });
}

function enviar(res, status, obj) {
  if (res.headersSent || res.destroyed) return;
  const h = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
  if (status === 413) h.Connection = "close";
  res.writeHead(status, h);
  res.end(JSON.stringify(obj));
}

const ARQUIVOS = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/index.html": ["index.html", "text/html; charset=utf-8"],
  "/tabuleiro.js": ["tabuleiro.js", "text/javascript; charset=utf-8"],
  "/render3d.js": ["render3d.js", "text/javascript; charset=utf-8"],
  "/icones-extra.js": ["icones-extra.js", "text/javascript; charset=utf-8"],
  "/demo3d.html": ["demo3d.html", "text/html; charset=utf-8"],
  "/fontes/fontes.css": ["fontes/fontes.css", "text/css; charset=utf-8"],
};
for (const f of ["fraunces-latin", "fraunces-italico-latin", "barlow-condensed-600-latin", "barlow-condensed-700-latin"])
  ARQUIVOS[`/fontes/${f}.woff2`] = [`fontes/${f}.woff2`, "font/woff2"];

// Kit de interface comum (/ui/...). No hub quem serve é o servidor do hub; isto só vale com o jogo rodando sozinho.
const TIPOS_UI = { ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".woff2": "font/woff2", ".json": "application/json; charset=utf-8" };
const PASTA_UI = path.join(__dirname, "../ui");
function servirUi(res, pathname) {
  let rel; try { rel = decodeURIComponent(pathname.slice(4)); } catch { rel = ""; }
  const arq = path.normalize(path.join(PASTA_UI, rel)), tipo = TIPOS_UI[path.extname(arq).toLowerCase()];
  if (!rel || !tipo || !arq.startsWith(PASTA_UI + path.sep) || rel.split(/[\\/]/).some(p => p.startsWith("."))) { res.writeHead(404); return res.end(); }
  fs.readFile(arq, (err, data) => {
    if (err) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": tipo, "Cache-Control": "no-store" });
    res.end(data);
  });
}

const porToken = tok => (typeof tok === "string" && tok ? G.jogadores.find(p => p.token === tok) : null);

// pathname: caminho relativo ao prefixo (o hub passa "/entrar", "/eventos"...)
async function handle(req, res, pathname) {
  const url = new URL(req.url, "http://x");
  if (pathname === undefined) pathname = url.pathname;

  if (req.method === "GET" && pathname.startsWith("/ui/")) return servirUi(res, pathname);

  if (req.method === "GET" && Object.hasOwn(ARQUIVOS, pathname)) {
    const [arq, tipo] = ARQUIVOS[pathname];
    fs.readFile(path.join(__dirname, arq), (err, data) => {
      if (err) { res.writeHead(404); return res.end(arq + " não encontrado"); }
      res.writeHead(200, { "Content-Type": tipo, "Cache-Control": "no-store" });
      res.end(data);
    });
    return;
  }

  if (req.method === "POST" && pathname === "/entrar") {
    const b = await lerJson(req);
    if (!b) return enviar(res, 413, { error: "Pedido grande demais." });
    const r = entrar(b.token, b.nome, b.peao);
    if (r.erro) return enviar(res, 409, { error: r.erro });
    if (r.token) console.log(`[baroes] jogador ${r.id} entrou (${req.socket.remoteAddress})`);
    transmitir();
    return enviar(res, 200, r);
  }

  if (req.method === "GET" && pathname === "/eventos") {
    if (clientes.size >= 100) { res.writeHead(503); return res.end(); }
    const p = porToken(url.searchParams.get("token"));
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-store",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    res.write("retry: 1500\n\n");
    const c = { res, id: p ? p.id : null };
    clientes.add(c);
    if (p) { p.clientes++; p.vistoEm = agora(); }
    transmitir();
    const ping = setInterval(() => res.write(": ping\n\n"), 20000);
    req.on("close", () => {
      clearInterval(ping);
      clientes.delete(c);
      const q = c.id !== null ? jog(c.id) : null;
      if (q) { q.clientes = Math.max(0, q.clientes - 1); q.vistoEm = agora(); }
      transmitir();
    });
    return;
  }

  if (req.method === "POST" && pathname === "/acao") {
    const b = await lerJson(req);
    if (!b) return enviar(res, 413, { error: "Pedido grande demais." });
    const p = porToken(b.token);
    if (!p) return enviar(res, 403, { error: "Sessão inválida. Recarregue a página." });
    const err = acao(p.id, b);
    if (err) return enviar(res, 400, { error: err });
    transmitir();
    return enviar(res, 200, { ok: true });
  }

  res.writeHead(404);
  res.end("Não encontrado");
}

const relogioTick = setInterval(tick, 250);
relogioTick.unref();

module.exports = {
  handle,
  configure({ port, base, max } = {}) {
    if (port) PORT = port;
    if (base) BASE = base;
    if (Number.isInteger(max) && max >= 2 && max <= 6) MAX_JOG = max;
    enderecosCache.em = 0;
  },
  // Usado pela lista de salas do hub.
  info() {
    return {
      jogadores: G.jogadores.filter(p => !p.bot).length,
      bots: G.jogadores.filter(p => p.bot).length,
      conectados: clientes.size,
      fase: G.fase === "jogando" ? "jogando" : G.fase === "fim" ? "fim" : "espera",
    };
  },
  destruir() {
    clearInterval(relogioTick);
    for (const c of [...clientes]) c.res.end();
  },
  lanAddresses,
  // Internos para testes (não usados pelo hub).
  _teste: {
    get G() { return G; },
    get seqEv() { return seqEv; },
    acao, tick, vista, entrar, addBot, iniciar, passoBot, falir, avaliaTroca,
    CARTAS, LIVRE, COMPRAVEIS,
    setRelogio(fn) { agora = fn; },
    forcarDados(...lista) { dadosForcados.push(...lista); },
    forcarCarta(deck, k) {
      const bar = G.baralhos[deck];
      const i = bar.indexOf(k);
      if (i >= 0) bar.splice(i, 1);
      bar.unshift(k);
    },
    resetar() { G = novoEstado(); dadosForcados = []; assinatura = ""; },
  },
};

if (require.main === module) http.createServer((req, res) => handle(req, res)).listen(PORT, "0.0.0.0", () => {
  console.log("Barões de Belém rodando!");
  console.log("Abra no navegador (mesma rede Wi-Fi):");
  console.log(`  http://localhost:${PORT}`);
  lanAddresses().forEach(ip => console.log(`  http://${ip}:${PORT}`));
  console.log("Ctrl+C para encerrar.");
});
