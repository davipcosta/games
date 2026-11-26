// Gera um arquivo de ícones a partir do Lucide (ui/fonte/lucide.json).
//
//   node ui/ferramentas/gerar-icones.js --nucleo              -> reescreve ui/icones.js (núcleo comum)
//   node ui/ferramentas/gerar-icones.js nome1 nome2 ... > meujogo/icones-extra.js
//
// O arquivo extra chama Icones.registrar({...}); carregue-o DEPOIS de /ui/icones.js.
// Lista de nomes: https://lucide.dev/icons (use o nome em kebab-case, ex.: "dice-5").
const fs = require("fs");
const path = require("path");

const TODOS = JSON.parse(fs.readFileSync(path.join(__dirname, "../fonte/lucide.json"), "utf8"));

// Núcleo: ícones de interface usados por todos os jogos.
const NUCLEO = `
arrow-left arrow-right arrow-up arrow-down chevron-left chevron-right chevron-up chevron-down chevrons-right
x check plus minus copy link share-2 external-link qr-code hash key-round
users user user-plus user-minus user-x user-check bot crown lock lock-open eye eye-off globe wifi wifi-off
volume-2 volume-x volume-1 settings sliders-horizontal play pause rotate-ccw refresh-cw log-out log-in door-open
house info circle-help triangle-alert circle-alert circle-check circle-x loader-circle search list layout-grid
maximize minimize camera video trophy medal award timer clock hourglass swords sword crosshair target shield
skull heart zap bomb flag map map-pin gamepad-2 keyboard mouse smartphone monitor
dice-1 dice-2 dice-3 dice-4 dice-5 dice-6 dices coins banknote wallet landmark building building-2 hotel
handshake gavel scroll-text receipt piggy-bank hand-coins circle-dollar-sign trending-up trending-down
ship anchor waves sailboat plane bus train-front sparkles party-popper megaphone message-circle send
sun moon star trash-2 pencil ban radio signal activity gauge rocket flame wind cloud-rain umbrella
footprints tree-palm trees fish flower-2 bird church drama castle droplet tent store utensils
mountain tower-control fence siren hand sparkle ellipsis grip-vertical menu panel-right-open panel-right-close
`.trim().split(/\s+/);

function gerar(nomes) {
  const falta = nomes.filter(n => !TODOS[n]);
  if (falta.length) {
    console.error("Ícones inexistentes: " + falta.join(", ") + "\nVeja os nomes em https://lucide.dev/icons");
    process.exit(1);
  }
  const obj = {};
  for (const n of nomes) obj[n] = TODOS[n];
  return obj;
}

const args = process.argv.slice(2);
if (args[0] === "--nucleo") {
  const alvo = path.join(__dirname, "../icones.js");
  const base = fs.readFileSync(alvo, "utf8");
  const json = JSON.stringify(gerar(NUCLEO), null, 0).replace(/","/g, '",\n"');
  const novo = base.replace(/\/\*<NUCLEO>\*\/[\s\S]*?\/\*<\/NUCLEO>\*\//, `/*<NUCLEO>*/${json}/*</NUCLEO>*/`);
  fs.writeFileSync(alvo, novo);
  console.error(`ui/icones.js: ${NUCLEO.length} ícones no núcleo.`);
} else if (args.length) {
  process.stdout.write(`// Gerado por ui/ferramentas/gerar-icones.js — ícones Lucide (ISC), ver ui/LICENCAS.md\n` +
    `Icones.registrar(${JSON.stringify(gerar(args), null, 0).replace(/","/g, '",\n"')});\n`);
} else {
  console.error("uso: node ui/ferramentas/gerar-icones.js --nucleo | nome1 nome2 ...");
  process.exit(1);
}
