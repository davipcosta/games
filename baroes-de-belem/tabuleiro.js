// Barões de Belém — dados do tabuleiro (usado pelo servidor e pelo navegador).
(function (root) {
  const GRUPOS = {
    ilhas:    { nome: "Ilhas",          cor: "#8a5a3c" },
    praias:   { nome: "Praias de rio",  cor: "#5fb8d6" },
    historia: { nome: "Cidade Velha",   cor: "#c95c9b" },
    mercados: { nome: "Mercados",       cor: "#e8862b" },
    avenidas: { nome: "Avenidas",       cor: "#d6413a" },
    orla:     { nome: "Orla",           cor: "#e6bf2e" },
    cultura:  { nome: "Cultura",        cor: "#2f9a5a" },
    nobres:   { nome: "Nazaré",         cor: "#4152b0" },
  };

  // ic: nome do ícone Lucide (ui/icones.js + icones-extra.js), desenhado nas texturas e na interface.
  // tipo: partida | rua | transporte | servico | mare | arraial | imposto | prisao | descanso | vaprisao
  const rua = (nome, curto, grupo, preco, casa, aluguel, ic) => ({ tipo: "rua", nome, curto, grupo, preco, casa, aluguel, ic });
  const transp = (nome, curto, ic) => ({ tipo: "transporte", nome, curto, preco: 200, ic });
  const serv = (nome, curto, ic) => ({ tipo: "servico", nome, curto, preco: 150, ic });
  const MARE = { tipo: "mare", nome: "Maré", curto: "Maré", ic: "waves" };
  const ARRAIAL = { tipo: "arraial", nome: "Arraial", curto: "Arraial", ic: "party-popper" };

  const ESPACOS = [
    { tipo: "partida", nome: "Partida", curto: "Partida", ic: "sailboat", desc: "Receba R$ 200 ao passar" },
    rua("Ilha do Combu", "Combu", "ilhas", 60, 50, [2, 10, 30, 90, 160, 250], "tree-palm"),
    ARRAIAL,
    rua("Outeiro", "Outeiro", "ilhas", 60, 50, [4, 20, 60, 180, 320, 450], "shell"),
    { tipo: "imposto", nome: "Imposto de Renda", curto: "Imposto", valor: 200, ic: "hand-coins" },
    transp("Terminal Hidroviário", "Hidroviário", "ship"),
    rua("Cotijuba", "Cotijuba", "praias", 100, 50, [6, 30, 90, 270, 400, 550], "umbrella"),
    MARE,
    rua("Icoaraci", "Icoaraci", "praias", 100, 50, [6, 30, 90, 270, 400, 550], "amphora"),
    rua("Mosqueiro", "Mosqueiro", "praias", 120, 50, [8, 40, 100, 300, 450, 600], "sunset"),
    { tipo: "prisao", nome: "Presídio São José", curto: "São José", ic: "lock", desc: "Só visitando" },
    rua("Forte do Presépio", "Presépio", "historia", 140, 100, [10, 50, 150, 450, 625, 750], "castle"),
    serv("Usina de Tucuruí", "Tucuruí", "zap"),
    rua("Casa das Onze Janelas", "11 Janelas", "historia", 140, 100, [10, 50, 150, 450, 625, 750], "palette"),
    rua("Catedral da Sé", "Sé", "historia", 160, 100, [12, 60, 180, 500, 700, 900], "bell"),
    transp("Rodoviária de Belém", "Rodoviária", "bus"),
    rua("Feira do Açaí", "F. do Açaí", "mercados", 180, 100, [14, 70, 200, 550, 750, 950], "grape"),
    ARRAIAL,
    rua("Mercado de São Brás", "São Brás", "mercados", 180, 100, [14, 70, 200, 550, 750, 950], "store"),
    rua("Ver-o-Peso", "Ver-o-Peso", "mercados", 200, 100, [16, 80, 220, 600, 800, 1000], "fish"),
    { tipo: "descanso", nome: "Praça da República", curto: "Praça", ic: "tree-deciduous", desc: "Descanso: sombra de mangueira" },
    rua("Av. Almirante Barroso", "Alm. Barroso", "avenidas", 220, 150, [18, 90, 250, 700, 875, 1050], "traffic-cone"),
    MARE,
    rua("Av. Presidente Vargas", "Pres. Vargas", "avenidas", 220, 150, [18, 90, 250, 700, 875, 1050], "building-2"),
    rua("Doca de Souza Franco", "Doca", "avenidas", 240, 150, [20, 100, 300, 750, 925, 1100], "wine"),
    transp("Aeroporto Val-de-Cans", "Aeroporto", "plane"),
    rua("Mangal das Garças", "Mangal", "orla", 260, 150, [22, 110, 330, 800, 975, 1150], "bird"),
    rua("Portal da Amazônia", "Portal", "orla", 260, 150, [22, 110, 330, 800, 975, 1150], "footprints"),
    serv("Águas do Utinga", "Utinga", "droplet"),
    rua("Estação das Docas", "Est. Docas", "orla", 280, 150, [24, 120, 360, 850, 1025, 1200], "anchor"),
    { tipo: "vaprisao", nome: "Vá para o São José", curto: "Vá preso", ic: "siren", desc: "Direto, sem passar na Partida" },
    rua("Bosque Rodrigues Alves", "Bosque", "cultura", 300, 200, [26, 130, 390, 900, 1100, 1275], "trees"),
    rua("Museu Goeldi", "Goeldi", "cultura", 300, 200, [26, 130, 390, 900, 1100, 1275], "paw-print"),
    ARRAIAL,
    rua("Theatro da Paz", "Theatro", "cultura", 320, 200, [28, 150, 450, 1000, 1200, 1400], "drama"),
    transp("Estação do BRT", "BRT", "bus-front"),
    MARE,
    rua("Praça Batista Campos", "B. Campos", "nobres", 350, 200, [35, 175, 500, 1100, 1300, 1500], "flower-2"),
    { tipo: "imposto", nome: "Taxa de Luxo", curto: "Luxo", valor: 100, ic: "gem" },
    rua("Basílica de Nazaré", "Basílica", "nobres", 400, 200, [50, 200, 600, 1400, 1700, 2000], "church"),
  ].map((e, i) => ({ ...e, i }));

  for (const g of Object.keys(GRUPOS)) GRUPOS[g].casas = ESPACOS.filter(e => e.grupo === g).map(e => e.i);

  const COMPRAVEL = t => t === "rua" || t === "transporte" || t === "servico";
  const PRISAO = 10;
  // ic do peão: ícone de reserva (sem WebGL); com WebGL a interface mostra miniaturas 3D (Render3D.retratos).
  const PEOES = [
    { ic: "sailboat", nome: "Canoa", cor: "#e5484d" },
    { ic: "bird", nome: "Arara", cor: "#3e8cff" },
    { ic: "paw-print", nome: "Jacaré", cor: "#2fc27f" },
    { ic: "turtle", nome: "Tracajá", cor: "#f5b83d" },
    { ic: "shell", nome: "Caranguejo", cor: "#b07cff" },
    { ic: "banana", nome: "Macaco", cor: "#ff8a3c" },
    { ic: "fish", nome: "Filhote", cor: "#33d1c5" },
    { ic: "flower", nome: "Flor", cor: "#f06fb0" },
  ];

  const api = { GRUPOS, ESPACOS, COMPRAVEL, PRISAO, PEOES };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.TABULEIRO = api;
})(this);
