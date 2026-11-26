# Sala de Jogos

Coleção de jogos multiplayer para jogar no navegador com os amigos na **mesma rede Wi-Fi**. Um computador roda o servidor e todo mundo entra pelo navegador, no PC ou no celular.

Não tem dependências nem etapa de build: só Node.js e HTML/JS puro.

## Jogos

| Jogo | Gênero | Jogadores |
|---|---|---|
| **Barões de Belém** | Tabuleiro 3D de compra e venda de imóveis em Belém do Pará | 2–6 + bots |
| **Ofensiva** | FPS tático em 3D (WebGL), com loja, bomba e rodadas | 1–16 + bots |
| **Tiro & Treta Online** | Briga de plataforma em 2D com armas | 2–4 + bots |
| **Batalha Minada Online** | Batalha naval com dicas de campo minado | 2 |

### Barões de Belém
Jogo de imóveis pelos pontos de Belém: da Ilha do Combu à Basílica de Nazaré, passando por Ver-o-Peso, Doca, Mangal das Garças e Theatro da Paz. Tabuleiro, peças (canoa, arara, jacaré, tracajá…), dados e cartas em 3D. Cartas de **Maré** e **Arraial**, prisão no Presídio São José, construção de casas e hotéis, hipoteca, leilão, negociação entre jogadores e falência. Bots completam a mesa e assumem quem cair da rede.

Arraste para girar a câmera, role/pinça para aproximar e clique numa casa para ver os detalhes.

### Ofensiva
Rebeldes contra Tática. Modos **Desarmar** (plantar/desarmar a bomba), **Mata-mata** e **Corrida armada**.

`WASD` anda · mouse mira · clique atira · `Espaço` pula · `C`/`Ctrl` agacha · `Shift` anda em silêncio · `R` recarrega · `1`–`5` armas · `B` loja · `E` (segure) planta/desarma · `G` larga a arma · `Tab` placar · `M` troca de time · `Y`/`U` chat geral/time

### Tiro & Treta Online
Pegue as armas que caem do céu, exploda barris e seja o último de pé.

Mouse mira e atira (direito: soco/pegar · meio: granada). Teclado: `A`/`D` ou setas movem · `W`/`↑` pula · `S`/`↓` agacha/desce da plataforma · `F`/`K` atira · `G`/`L` soco/pegar · `H`/`Ç` granada. Também funciona com controle e, no celular, com botões na tela.

### Batalha Minada Online
Batalha naval em que cada tiro na água mostra quantos navios estão ao redor, como no campo minado. Cada jogador usa o próprio aparelho.

## Como rodar

Precisa do [Node.js](https://nodejs.org) 18 ou mais novo.

```bash
node server.js
```

Abra **http://localhost:3000**. O terminal mostra também o endereço na rede local (ex.: `http://192.168.0.10:3000`), que é o que os outros aparelhos usam.

Para usar outra porta:

```bash
PORT=8080 node server.js
```

Cada jogo também roda sozinho, sem o hub e com uma sala só: `node baroes-de-belem/server.js`, `node ofensiva/server.js`, `node tiro-e-treta/server.js` ou `node batalha-online/server.js`.

## Salas

Pelo hub, cada jogo abre numa lista de salas. Lá dá para:

- **criar uma sala** com nome, máximo de jogadores (Barões 2–6, Ofensiva 2–16, Tiro & Treta 2–4; a Batalha Minada é sempre 2) e, se quiser, **privada** — não aparece na lista e só entra quem tiver o código;
- **entrar numa sala aberta**, vendo quantos jogadores tem e se está esperando ou em partida (no Barões e no Tiro & Treta dá para assistir a uma sala cheia);
- **entrar com o código** de 4 letras, que também aparece no endereço da sala (`/baroes-de-belem/s/ABCD/`) — dá para mandar o link direto.

No Barões, no Tiro & Treta e na Ofensiva o máximo conta os bots também. Cada sala é independente: tem seu próprio anfitrião, opções e partida. Uma sala fecha sozinha depois de 1 minuto e meio sem ninguém conectado, e cada jogo aceita até 12 salas ao mesmo tempo.

> Se os outros aparelhos não conseguirem conectar, libere a porta no firewall do computador que roda o servidor.

## Estrutura

```
server.js              servidor do hub: serve as páginas e monta cada jogo no seu caminho
salas.js               salas dos jogos online: cada sala é uma instância separada do servidor do jogo
salas.html             página de salas (criar, listar, entrar com código), igual para todos os jogos
ui/                    kit de interface comum (funciona sem internet)
  ui.css               cores, fontes e componentes (botões, campos, painéis, modais…)
  icones.js            ícones vetoriais Lucide; ui/ferramentas/gerar-icones.js gera ícones extras por jogo
  ui.js                avisos, copiar, cartões 3D e fundo 3D animado (WebGL)
  demo.html            catálogo do kit (abra /ui/demo.html com o servidor rodando)
index.html             página inicial com a lista de jogos
baroes-de-belem/       tabuleiro de imóveis em 3D
  tabuleiro.js         casas, grupos e peões (navegador + servidor)
  server.js            regras, bots, leilões e trocas (Server-Sent Events)
  render3d.js          tabuleiro, peças, dados e cartas em WebGL
  index.html           cliente
ofensiva/              FPS 3D
  shared.js            mapas, armas, movimento e colisão (navegador + servidor)
  bots.js              IA dos bots (A*)
  server.js            servidor autoritativo: tiros, rodadas, economia
  render.js            renderização WebGL e som
  index.html           cliente
tiro-e-treta/          jogo de plataforma
  motor.js             simulação (navegador + servidor)
  visual.js            desenho e som
  server.js            servidor autoritativo via WebSocket
  online.html          cliente
batalha-online/        batalha naval
  server.js            servidor (Server-Sent Events)
  public/index.html    cliente
```

O WebSocket é implementado na mão sobre o módulo `http` do Node, por isso o projeto não tem `package.json` nem `node_modules`.

## Segurança

O servidor foi feito para **rede local entre conhecidos**: não tem login nem senha, e qualquer pessoa que alcance a porta pode entrar nas salas. **Não exponha a porta na internet** (redirecionamento de porta no roteador, VPS etc.) sem colocar autenticação na frente.
