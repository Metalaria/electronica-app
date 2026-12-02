#!/usr/bin/env node
// 2.3: writes the table of short codes into docs/a/index.html, the GitHub Pages page that the book's QR codes open
// (https://metalaria.github.io/electronica-app/a/#<label>, shared format 1). The page hands the label to the app
// (epa://abrir/<label>) and shows the printed short code («F 5.3») with a plain explanation when the app does not
// open; it is self-contained, so the codes of the current edition are written into it, between the markers
//   /*TABLA-INICIO*/ … /*TABLA-FIN*/
// from the app's generated content (web/public/libro/refs.json and indice.json) and the practices' map
// (src/componentes/instrumentos/practicas/mapa.ts). The rules are those of src/lib/etiquetas-libro.ts
// (resolverEtiqueta); tests/enlaces23-unidad.spec.ts checks that every code in the page is the one the app gives.
// Run it after regenerating the content (contenido/generar.py), from web/:
//   node scripts/pagina-enlaces.mjs            (writes the page)
//   node scripts/pagina-enlaces.mjs --comprobar (exit 1 if the page is not up to date)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGINA = path.join(web, '..', 'docs', 'a', 'index.html');
const INICIO = '/*TABLA-INICIO*/';
const FIN = '/*TABLA-FIN*/';

/** section label → practice number, read from mapa.ts (a plain object literal). */
export function practicasDeMapa(texto) {
  const m = /PRACTICA_DE_SECCION[^=]*=\s*\{([^}]*)\}/.exec(texto);
  if (!m) throw new Error('mapa.ts: no se encuentra PRACTICA_DE_SECCION');
  const r = {};
  for (const [, k, n] of m[1].matchAll(/'([^']+)'\s*:\s*(\d+)/g)) r[k] = Number(n);
  return r;
}

/** { label (lower case) → short code } for every label the book can print a code for. */
export function tablaCodigos(refs, practicas) {
  const t = {};
  const conEjercicios = new Set();
  for (const r of Object.values(refs)) if (r && r.tipo === 'ej' && !r.retirada) conEjercicios.add(r.parte);
  for (const [k, r] of Object.entries(refs)) {
    if (!r || typeof r !== 'object') continue;
    const l = k.toLowerCase();
    if (l in t) continue;
    if (r.tipo === 'fig') t[l] = `F ${r.num}`;
    else if (r.tipo === 'sec' || r.tipo === 'subsec') t[l] = `S ${r.num}`;
    else if (r.tipo === 'ej') t[l] = `E ${r.num}`;
    else if ((r.tipo === 'cap' || r.tipo === 'ap') && conEjercicios.has(r.parte)) {
      const e = `ejs-${l.replace(/^(cap|ap)-/, '')}`;
      if (!(e in t)) t[e] = `E ${r.num}`;
    }
  }
  for (const n of Object.values(practicas)) t[`prac-${n}`] = `P ${n}`;
  // 2.4: the ten practices of appendix M (pracM-<n>, «Caracterizar el banco»), as lib/etiquetas-libro.ts resolves them
  for (let n = 1; n <= 10; n++) t[`pracm-${n}`] = `P M.${n}`;
  return t;
}

export function bloqueTabla(edicion, tabla) {
  return `${INICIO}{"edicion":${JSON.stringify(edicion)},"codigos":${JSON.stringify(tabla)}}${FIN}`;
}

export function conTabla(html, bloque) {
  const i = html.indexOf(INICIO);
  const j = html.indexOf(FIN);
  if (i < 0 || j < i) throw new Error('docs/a/index.html: faltan las marcas de la tabla');
  return html.slice(0, i) + bloque + html.slice(j + FIN.length);
}

function principal() {
  const libro = path.join(web, 'public', 'libro');
  const refs = JSON.parse(fs.readFileSync(path.join(libro, 'refs.json'), 'utf8'));
  const edicion = JSON.parse(fs.readFileSync(path.join(libro, 'indice.json'), 'utf8')).edicion ?? '';
  const practicas = practicasDeMapa(fs.readFileSync(path.join(web, 'src', 'componentes', 'instrumentos', 'practicas', 'mapa.ts'), 'utf8'));
  const antes = fs.readFileSync(PAGINA, 'utf8');
  const tabla = tablaCodigos(refs, practicas);
  const despues = conTabla(antes, bloqueTabla(edicion, tabla));
  if (process.argv.includes('--comprobar')) {
    if (despues !== antes) {
      console.error('pagina-enlaces: docs/a/index.html no está al día con web/public/libro; ejecute node scripts/pagina-enlaces.mjs');
      process.exit(1);
    }
    console.log(`pagina-enlaces: al día (edición ${edicion}, ${Object.keys(tabla).length} códigos).`);
    return;
  }
  if (despues !== antes) fs.writeFileSync(PAGINA, despues);
  console.log(`pagina-enlaces: ${despues !== antes ? 'escrita' : 'sin cambios'} (edición ${edicion}, ${Object.keys(tabla).length} códigos, ${Math.round(Buffer.byteLength(despues) / 1024)} KB).`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) principal();
