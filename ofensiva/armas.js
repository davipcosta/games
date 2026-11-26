// Ofensiva — silhuetas vetoriais das armas e equipamentos (desenho próprio) e emblemas.
// Armas.svg("fuzilR", { altura: 20, classe: "", titulo: "" }) -> string <svg> (preenchido com currentColor)
// Armas.emblema("r" | "t" | "logo", tamanho) -> string <svg>
// Todas as armas apontam para a direita (cano à direita).
(function (root) {
"use strict";
// [largura, altura, caminho] — caminhos com fill-rule evenodd (furos = guarda-mato, janelas etc.)
const A = {
  faca: [60, 20, "M3 8.2Q3 7 4.2 7H17v6H4.2Q3 13 3 11.8Z M5.5 8.6v2.8h1V8.6Z M9 8.6v2.8h1V8.6Z M12.5 8.6v2.8h1V8.6Z" +
    "M17.5 4.5h2.6v11h-2.6Z M20.1 7.2H47l10 2.2Q52 13.4 43 13.8H20.1Z M23 9.4h20v1.3H23Z"],
  glock: [52, 26, "M9 5.5h34.5l.8 1v5.3H9Z M37 6.6h5v1.2h-5Z M10 11.8h33v2.2H28.5Q27.6 18.6 23 18.6h-1.2l-1.6-4.6h-6.6L12.5 24H5.2l3.6-12.2Z" +
    "M20.6 14l1.3 3.4h1.1q3.4 0 4.1-3.4Z M17.2 14v3.2h1.2V14Z"],
  usp: [72, 26, "M7 5.5h32.5l.8 1v5.3H7Z M8 11.8h31v2.2H26.5Q25.6 18.6 21 18.6h-1.2l-1.6-4.6h-6.6L10.5 24H3.2l3.6-12.2Z" +
    "M18.6 14l1.3 3.4h1.1q3.4 0 4.1-3.4Z M40.3 6.2h27.2q1.3 0 1.3 1.3v3.2q0 1.3-1.3 1.3H40.3Z M44 7.6v3h.9v-3Z M48 7.6v3h.9v-3Z M52 7.6v3h.9v-3Z"],
  magnum: [60, 28, "M7 4h44q1.6 0 1.6 1.6v6.8H7Z M10 6.2h30v1.4H10Z M44 6.2h6v1.4h-6Z M9 12.4h37v2.4H30Q29 20 24 20h-1.4l-1.7-5.2h-7.5L12.8 26.5H4.4l4-14.1Z" +
    "M22.1 14.8l1.4 3.8h1.2q3.8 0 4.6-3.8Z M5 2.6h3.2V4H5Z M49 2.4h2.2V4H49Z"],
  escopeta: [104, 28, "M2 10.6q0-1.4 1.4-1.6L26 8v7.3l-6.8 1.4L6 22.5H3.2q-1.2 0-1.2-1.2Z M26 7.4h20v8.2H26Z M46 8.4h53.5v3.2H46Z M46 12.4h42v3H46Z" +
    "M56 11.4h20q1.2 0 1.2 1.2v4.2q0 1.2-1.2 1.2H56q-1.2 0-1.2-1.2v-4.2q0-1.2 1.2-1.2Z M58.5 13v3.2h1V13Z M62 13v3.2h1V13Z M65.5 13v3.2h1V13Z M69 13v3.2h1V13Z" +
    "M28 15.6h9.5Q36.6 21 32 21h-1.6l-.8-3.4h-1.4Z M30.6 15.6l.6 2.6h.6q2.4 0 3.2-2.6Z M96.5 6.6h1.6v1.8h-1.6Z"],
  smg: [72, 28, "M2 8.4h11v2.2H6.2v3.6H13v2.2H2Z M13 7.2h33v8.2H13Z M15 5.4h26v1.8H15Z M46 8.6h14v5.2H46Z M60 9.6h9.4v3.2H60Z" +
    "M31 15.4h6.2l1.4 10.6h-6.2Z M17 15.4h6.6l-2 8.6h-6.6Z M23.6 15.4h6Q29 20.2 25.6 20.2h-1.8l.6-1.5h1.2q1.6 0 2.2-1.9h-4.4Z M48.5 9.8v2.8h1V9.8Z M52 9.8v2.8h1V9.8Z M55.5 9.8v2.8h1V9.8Z"],
  fuzilR: [108, 30, "M2 11.2q0-1.2 1.2-1.4L19 8.6v7.6l-5.4 1.4L4.6 23H3.2Q2 23 2 21.8Z M19 7.6h37v8.4H19Z M24 9.4h20v1.6H24Z M40 5.8h6v1.8h-6Z" +
    "M56 8.4h19v7H56Z M56 5.8h24v1.8H56Z M75 10.4h28v2.6H75Z M97 6.6h1.8v3.8H97Z M101.6 9.6h4v4.2h-4Z M59 10v3.8h1.2V10Z M63 10v3.8h1.2V10Z M67 10v3.8h1.2V10Z" +
    "M42 16h8.5Q51 22.6 56.5 27.6l-6 1.6Q44 23.4 42 16Z M27 16h6.6l-2.4 9h-6.6Z M33.6 16h6.4Q39.4 21 35.6 21h-2l.5-1.6h1.4q1.8 0 2.4-1.8h-4.6Z"],
  fuzilT: [108, 30, "M2 8.6h12.4v7.6H8.2L3.6 20H2Z M4.6 10.6v3.6h6.6v-3.6Z M14.4 10.4H22v3.6h-7.6Z M22 7.6h31v8.4H22Z M24 4.2h30v2.4H24Z M26 3h2v1.2h-2Z M30 3h2v1.2h-2Z M34 3h2v1.2h-2Z M38 3h2v1.2h-2Z M42 3h2v1.2h-2Z M46 3h2v1.2h-2Z" +
    "M53 7.8h23v7.6H53Z M56 9.8h17v1H56Z M56 12.2h17v1H56Z M76 10.2h24v2.6H76Z M70 3.6h2.4v4.2H70Z M100 9.4h5v4.2h-5Z" +
    "M39.5 16h7.4l.6 10.4h-7.4Z M28 16h6.6l-2.4 9h-6.6Z M34.6 16h4.6Q38.4 21 34.8 21h-1.4l.4-1.6h1q1.6 0 2.1-1.8h-3.2Z"],
  sniper: [124, 30, "M2 12q0-2.6 3-2.6h24v6.2l-6 1.2L13 23.6H3.4Q2 23.6 2 22.2Z M6 12.4v4h9.6l3.6-4Z M29 10h30v6.4H29Z M59 11.4h60l.8.6v1.4l-.8.6H59Z" +
    "M114 9.6h4.6v5.8H114Z M33 4.2h22v4.4H33Z M28 3.4h6v6h-6Z M54 2.6h8q1 0 1 1v5.6q0 1-1 1h-8Z M37 8.6h2.4V10H37Z M48 8.6h2.4V10H48Z" +
    "M33 16.4h6.4l-2.2 7.6h-6.4Z M39.4 16.4h5.4Q44 21.4 40.4 21.4h-1.6l.4-1.5h1.1q1.6 0 2.1-2h-4.1Z M46 16.4h6v3.6h-6Z M48 6.4v.8h4V6.4Z M66 15.2l-4 10.4h1.6l4.4-10.4Z M70 15.2l4 10.4h-1.6l-4.4-10.4Z"],
  he: [28, 32, "M14 10.4c6 0 9.6 4.6 9.6 10.2S19.6 30.4 14 30.4 4.4 26.2 4.4 20.6 8 10.4 14 10.4Z M7.6 18.4h12.8v1.4H7.6Z M7.6 22.4h12.8v1.4H7.6Z" +
    "M10.2 5.8h7.6v4.8h-7.6Z M17.8 6.4l4.4 1.6v1.6l-4.4-1Z M21 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z M21 3.4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2Z"],
  flash: [26, 32, "M6 10.4h14q1.4 0 1.4 1.4v17.4q0 1.4-1.4 1.4H6q-1.4 0-1.4-1.4V11.8q0-1.4 1.4-1.4Z M6.4 14v1.2h13.2V14Z M7.4 17.2v9.4h1.6v-9.4Z M11 17.2v9.4h1.6v-9.4Z M14.6 17.2v9.4h1.6v-9.4Z" +
    "M9 5.8h8v4.6H9Z M17 6.4l4.2 1.4v1.6L17 8.6Z M20 1.8a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z M20 3.2a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2Z"],
  smoke: [26, 32, "M5.4 10.4h15.2q1.2 0 1.2 1.2v18q0 1.2-1.2 1.2H5.4q-1.2 0-1.2-1.2v-18q0-1.2 1.2-1.2Z M4.2 14.4h17.6v2.4H4.2Z M4.2 24.4h17.6v2.4H4.2Z M8 18.4h1.6v4.4H8Z M12.2 18.4h1.6v4.4h-1.6Z M16.4 18.4H18v4.4h-1.6Z" +
    "M9 5.8h8v4.6H9Z M17 6.4l4.2 1.4v1.6L17 8.6Z M20 1.8a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z M20 3.2a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2Z"],
  bomba: [44, 30, "M3.4 9h37.2q1.4 0 1.4 1.4v15.2q0 1.4-1.4 1.4H3.4Q2 27 2 25.6V10.4Q2 9 3.4 9Z M6 12.4v6.2h14.6v-6.2Z M24 12.4h3v3h-3Z M28.6 12.4h3v3h-3Z M33.2 12.4h3v3h-3Z M24 17h3v3h-3Z M28.6 17h3v3h-3Z M33.2 17h3v3h-3Z M6 21.6v2.2h30.2v-2.2Z" +
    "M8 9V4.2q0-1.2 1.2-1.2h4.4v1.6h-4V9Z M30 9V6.4q0-1.6 1.6-1.6h5.2v1.6h-5.2V9Z"],
  colete: [36, 34, "M8.6 2.6h5.6l2 4.6q1.8 1.2 3.6 0l2-4.6h5.6l2.4 7.4 3.6 2.4v17.4q0 2.2-2.2 2.2H6.6q-2.2 0-2.2-2.2V12.4L8 10Z M8.6 15v4.6h7.8V15Z M19.6 15v4.6h7.8V15Z M8.6 22.4v1.6h18.8v-1.6Z"],
  capacete: [40, 30, "M20 3.6C29.6 3.6 35.4 10.4 35.8 19.4h2.6q1.4 0 1.4 1.4v1.6q0 1.4-1.4 1.4H24.4l-2.2-3H6.8l-3 3H1.6Q.4 24.2.4 23v-2.2q0-1.4 1.4-1.4h2.4C4.6 10.4 10.4 3.6 20 3.6Z M8.4 15.4v1.6h23.2v-1.6Z M18 7v6h4V7Z"],
  kit: [36, 30, "M6 9.4h24q2 0 2 2V25q0 2-2 2H6q-2 0-2-2V11.4q0-2 2-2Z M13 9.4V6.2Q13 4 15.2 4h5.6Q23 4 23 6.2v3.2h-2.4V6.4h-5.2v3Z M16.4 13.4h3.2v3.6h3.6v3.2h-3.6v3.6h-3.2v-3.6h-3.6V17h3.6Z"],
};
const ALIAS = { capacete2: "capacete" };

function svg(nome, o = {}) {
  const a = A[ALIAS[nome] || nome];
  if (!a) return "";
  const h = o.altura || 20, w = Math.round(h * a[0] / a[1] * 10) / 10;
  const t = o.titulo ? `<title>${String(o.titulo).replace(/[<>&"]/g, "")}</title>` : "";
  const aria = o.titulo ? `role="img" aria-label="${String(o.titulo).replace(/[<>&"]/g, "")}"` : `aria-hidden="true"`;
  return `<svg class="of-arma${o.classe ? " " + o.classe : ""}" width="${w}" height="${h}" viewBox="0 0 ${a[0]} ${a[1]}" ${aria}>${t}` +
    `<path fill="currentColor" fill-rule="evenodd" d="${a[2]}"/></svg>`;
}

// Emblemas dos times e marca do jogo (desenho próprio)
const E = {
  // Rebeldes: chama estilizada dentro de um escudo pontudo
  r: `<path d="M16 2 28 7v9.5C28 23.4 22.8 28 16 30 9.2 28 4 23.4 4 16.5V7Z" fill="currentColor" opacity=".18"/>` +
     `<path d="M16 2 28 7v9.5C28 23.4 22.8 28 16 30 9.2 28 4 23.4 4 16.5V7Z" fill="none" stroke="currentColor" stroke-width="2"/>` +
     `<path d="M16.6 8.5c.6 3 3.6 4.8 3.6 8.8a4.4 4.4 0 0 1-8.8.3c0-1.8.9-3.1 1.8-3.9.1 1.3.8 2.2 1.7 2.4-.6-2.8.4-5.6 1.7-7.6Z" fill="currentColor"/>`,
  // Tática: escudo com divisas
  t: `<path d="M16 2 28 6.5V15c0 7.6-5 12.6-12 15C9 27.6 4 22.6 4 15V6.5Z" fill="currentColor" opacity=".18"/>` +
     `<path d="M16 2 28 6.5V15c0 7.6-5 12.6-12 15C9 27.6 4 22.6 4 15V6.5Z" fill="none" stroke="currentColor" stroke-width="2"/>` +
     `<path d="m9.5 12.5 6.5 4 6.5-4v3.2l-6.5 4-6.5-4Z M9.5 18.2l6.5 4 6.5-4v3.2l-6.5 4-6.5-4Z" fill="currentColor"/>`,
  // Livre (mata-mata): mira
  f: `<circle cx="16" cy="16" r="10" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="16" cy="16" r="2.4" fill="currentColor"/>` +
     `<path d="M16 2v8M16 22v8M2 16h8M22 16h8" stroke="currentColor" stroke-width="2"/>`,
  // Marca: losango com mira e seta (ponta de lança)
  logo: `<path d="M16 1.5 30.5 16 16 30.5 1.5 16Z" fill="currentColor"/>` +
        `<path d="M16 7.5 24.5 16 16 24.5 7.5 16Z" fill="none" stroke="var(--of-logo-fundo, #111)" stroke-width="2.2"/>` +
        `<path d="M16 12v8M12 16h8" stroke="var(--of-logo-fundo, #111)" stroke-width="2.2" stroke-linecap="square"/>`,
};
function emblema(nome, t = 24, classe = "") {
  return `<svg class="of-emb${classe ? " " + classe : ""}" width="${t}" height="${t}" viewBox="0 0 32 32" aria-hidden="true">${E[nome] || E.f}</svg>`;
}

root.Armas = { svg, emblema, tem: n => !!A[ALIAS[n] || n], nomes: () => Object.keys(A) };
})(typeof window !== "undefined" ? window : globalThis);
