# Redesenho de interface — regras comuns a todos os agentes

Projeto: `/home/davipcosta/games` — hub de jogos de navegador para rede local (LAN), tudo em **português do Brasil**,
Node puro sem dependências, sem build. Leia `/home/davipcosta/games/README.md` para entender a estrutura.

## O que o usuário pediu
"Melhorar menus, se possível 3D, interface melhor, **sem emojis que fica feio**, pode usar esses sites de UI se necessário."
Ou seja: menus/lobbies/telas de jogo mais bonitos e profissionais, com toques 3D onde fizer sentido, e **nenhum emoji**
visível em lugar nenhum (HTML, textos gerados em JS, textos desenhados em canvas/WebGL, mensagens vindas do servidor
como logs/avisos/feeds). Troque emojis por ícones vetoriais, ilustrações próprias (SVG/canvas/3D) ou texto.

## Kit comum (JÁ EXISTE — use, NÃO edite nada dentro de `/home/davipcosta/games/ui/`)
Abra `/home/davipcosta/games/ui/demo.html` (via servidor: `http://localhost:PORTA/ui/demo.html`) para ver tudo.
- `/ui/ui.css` — tokens `--ui-*` (cada jogo sobrescreve no seu `:root` para ter identidade própria), fontes Inter (texto)
  e Bricolage Grotesque (títulos) já embutidas, componentes com prefixo `ui-` (botões com profundidade 3D `ui-btn`,
  `ui-btn--pri/--ok/--perigo/--fantasma/--contorno/--p/--g/--bloco/--icone`, `ui-input`, `ui-select`, `ui-check`,
  `ui-alternar`, `ui-segmentos`, `ui-cartao`, `ui-painel` (vidro), `ui-selo`, `ui-avatar`, `ui-lista/ui-linha`, `ui-abas`,
  `ui-contador`, `ui-fundo-modal/ui-modal`, `ui-toast`, `ui-kbd`, `ui-vazio`, `ui-entra` (entrada escalonada com `--i`),
  `data-dica` (tooltip), `ui-inclina` (cartão 3D)). Leia o arquivo inteiro antes de usar.
- `/ui/icones.js` — `Icones.svg(nome, {tamanho, classe, traco, titulo})`, `<i data-icone="nome"></i>` montado sozinho,
  `Icones.desenhar(ctx, nome, x, y, tamanho, {cor, traco, preencher})` para canvas (síncrono — serve para texturas 3D),
  `Icones.imagem(...)`, `Icones.registrar(...)`. Núcleo com ~160 ícones Lucide. Precisa de outros? Gere um arquivo do
  seu jogo: `node ui/ferramentas/gerar-icones.js nome1 nome2 > SUAPASTA/icones-extra.js` (nomes em https://lucide.dev/icons;
  o catálogo completo está em `ui/fonte/lucide.json`) e carregue depois de `/ui/icones.js`.
- `/ui/ui.js` — `UI.toast`, `UI.copiar`, `UI.inclinar(el)`, `UI.modal(html)`, `UI.fundo3d({cores, fundo, quantidade,
  formas: ["ico","octa","cubo","dado","prisma","anel"], intensidade, velocidade, alvo})` (fundo WebGL animado).
- Caminhos ABSOLUTOS `/ui/...` (funcionam em qualquer sala do hub). Para o jogo continuar funcionando quando roda sozinho
  (`node SEUJOGO/server.js`), adicione no `handle` do servidor do seu jogo uma rota que sirva `/ui/*` a partir de
  `path.join(__dirname, "../ui")` (com proteção contra `..`, só GET, tipos css/js/woff2/json). Dentro do hub essa rota nem é
  chamada (o hub serve `/ui/`).
- Achou bug ou falta algo no kit? Contorne no CSS do seu jogo e RELATE no relatório final (não edite `ui/`; outros
  agentes usam ao mesmo tempo).
- Pode baixar recursos de "sites de UI" (fontes do Google Fonts, ícones, texturas livres) se realmente precisar, mas
  SALVE-OS DENTRO DA PASTA DO SEU JOGO (o jogo roda sem internet na LAN), só com licença livre (OFL, ISC, MIT, CC0) e
  registre a licença num `LICENCAS.md` na pasta do jogo. Nada de CDN em runtime. Nada de frameworks.

## Não quebre nada
- Cada jogo roda em salas: `/<jogo>/s/<CÓDIGO>/` (ver `salas.js` na raiz). Mantenha: caminhos relativos para os
  endpoints do jogo, link de voltar "Salas" apontando para `../../`, tokens no localStorage/sessionStorage com chave por
  `location.pathname`, e no servidor os exports `configure({port, base, max})`, `info()`, `destruir()`, `handle`, `upgrade`.
- Não mude regras do jogo nem o protocolo cliente/servidor, a não ser o mínimo necessário (ex.: tirar emojis de mensagens
  do servidor). Se mudar o protocolo, ajuste os dois lados e teste.
- Não edite arquivos fora do seu escopo (listado no seu prompt). Outros agentes estão editando os outros jogos AO MESMO
  TEMPO. Não faça commits no git.
- A porta 3000 tem um servidor do usuário rodando: NÃO mexa nela. Use só a sua porta de teste (no seu prompt).

## Qualidade visual
- Identidade própria para cada jogo (paleta, tipografia, ilustração), coerente com o kit (mesmos componentes, mesma
  sensação de "família" entre os jogos). Original: nada copiado de jogos comerciais.
- 3D onde agrega: fundos animados nos menus, cartões que inclinam, prévias 3D (ex.: peças/armas/mapas), transições.
  Leve e fluido no celular. Respeite `prefers-reduced-motion`.
- Responsivo: celular a partir de 360 px (em pé e deitado quando o jogo é de ação) e desktop. Sem rolagem horizontal.
- Acessível: contraste bom, foco visível, botões com rótulo (aria-label/title quando só ícone), áreas de toque ≥ 40 px.

## Teste (obrigatório)
- Suba o hub na SUA porta: `cd /home/davipcosta/games && PORT=SUAPORTA node server.js` (em segundo plano) e mate pelo
  PID exato no fim (`ss -ltnp | grep :SUAPORTA`). Crie salas com `curl -XPOST localhost:SUAPORTA/<jogo>/salas -d '{"max":4}'`.
- Screenshots: `CDP_PORT=SUAPORTA_CDP node /tmp/claude-1001/-home-davipcosta-games/7ea6e9d6-00ac-46f7-ae0e-46daf6d58cef/scratchpad/shot.js URL SAIDA.png LARGURA ALTURA ESPERA_MS`
  (Chromium headless com WebGL por swiftshader; mostra exceções do console). Para fluxos com cliques, copie esse script
  para um arquivo SEU no scratchpad e estenda (Runtime.evaluate). Salve screenshots e scripts em uma subpasta SUA do
  scratchpad `/tmp/claude-1001/-home-davipcosta-games/7ea6e9d6-00ac-46f7-ae0e-46daf6d58cef/scratchpad/<seu-nome>/`,
  nunca no projeto. Olhe as imagens com a ferramenta Read e itere até ficar realmente bom, em 1280×800 e 390×844.
- Confirme zero emojis nos seus arquivos:
  `grep -nP '[\x{1F300}-\x{1FAFF}\x{2600}-\x{27BF}\x{2B50}\x{2B55}\x{1F000}-\x{1F2FF}\x{FE0F}]' ARQUIVOS`
  (setas e símbolos tipográficos como "←", "·", "—", "×" são aceitáveis, mas prefira ícones nos botões).
- Jogue/simule uma partida até o fim com bots pelo navegador (ou via protocolo) para garantir que nada quebrou; sem erros
  no console nem no log do servidor.

## Relatório final
Resumo do que mudou, arquivos tocados, decisões de design, caminhos dos screenshots finais (desktop e celular),
problemas encontrados no kit, e qualquer pendência.
