// 2.3 (montajes23): the owner's ELEGOO board drawn upright, as in his photo (row 1 at the top, a–e on the left,
// f–j on the right, the left rails «+» at the edge and «−» inside, the right rails «+» inside and «−» at the edge),
// with what is mounted so far and the holes of the current step highlighted. SVG markup (strings), the real guide's
// big picture. The board stays light in every theme: it is a physical object (as dibujo.ts).
//
// From this module's coordinates (montajes.ts, placa.ts: x = row, y from the top of the turned board) to the upright
// picture: column u = 17 − y (u 0 = the left edge «+», u 17 = the right edge «−»), row v = x.

import { MODELOS_PLACA } from './placa.ts';
import { encapsuladoDe } from './encapsulados.ts';
import { textoValor } from '../editor/catalogo.ts';
import { MODELO_MONTAJES, objetivoPractica, type MontajePractica } from './montajes.ts';
import type { Pt } from './tipos.ts';

const P = 20;
const f = (v: number) => (Math.round(v * 100) / 100).toString();
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Picture point of a hole. */
export const punto = (q: Pt): [number, number] => [(17 - q[1]) * P + P, q[0] * P];

const ROJO = '#d23a2c';
const AZUL = '#2d5bc4';

/** Colour of a part body by kind. */
function colorCuerpo(tipo: string, polar: boolean): string {
  if (tipo === 'R') return '#d9c39a';
  if (tipo === 'C') return polar ? '#2f4f8a' : '#e0b84c';
  if (tipo === 'L') return '#5e7d4a';
  if (tipo === 'D') return '#c96a3a';
  if (tipo === 'LED') return '#e0362c';
  return '#333';
}

export interface OpcionesVertical {
  /** Steps already done (parts by designator, wires and leads by their key). */
  hechos: Set<string>;
  /** Holes to highlight (the current step's). */
  resaltar: Pt[];
  /** Rows shown (inclusive); the whole board by default. */
  filas?: [number, number];
  /** A wire drawn where it goes now instead of its plan's place (a change of the assembly). */
  movido?: { clave: string; a: Pt };
}

/** The rows to show around some holes (at least `minimo` rows, inside 1…63). */
export function ventanaFilas(qs: Pt[], minimo = 18, margen = 4): [number, number] {
  if (!qs.length) return [1, 63];
  let a = Math.max(1, Math.min(...qs.map((q) => q[0])) - margen);
  let b = Math.min(63, Math.max(...qs.map((q) => q[0])) + margen);
  while (b - a + 1 < minimo && (a > 1 || b < 63)) {
    if (a > 1) a--;
    if (b - a + 1 < minimo && b < 63) b++;
  }
  return [a, b];
}

/** The upright board of practice `m` with what is mounted. */
export function svgVertical(m: MontajePractica, o: OpcionesVertical): { svg: string; viewBox: string; ancho: number; alto: number } {
  const modelo = MODELOS_PLACA[MODELO_MONTAJES]!;
  const [r0, r1] = o.filas ?? [1, 63];
  const doc = objetivoPractica(m.n);
  const W = 19 * P;
  const y0 = (r0 - 1) * P;
  const y1 = (r1 + 1) * P;
  const s: string[] = [];
  // body, rail strips and channel
  s.push(`<rect x="2" y="${y0 - 6}" width="${W - 4}" height="${y1 - y0 + 12}" rx="10" fill="#f4f2ec" stroke="#d6d1c3"/>`);
  s.push(`<rect x="${f(9.5 * P)}" y="${y0 - 6}" width="${f(P * 1.0)}" height="${y1 - y0 + 12}" fill="#e4e0d4"/>`);
  for (const [u, c] of [[0, ROJO], [1, AZUL], [16, ROJO], [17, AZUL]] as [number, string][]) {
    const x = (u + 1) * P + (u === 0 || u === 16 ? -P * 0.45 : P * 0.45);
    s.push(`<rect x="${f(x - 1)}" y="${y0}" width="2" height="${y1 - y0}" fill="${c}"/>`);
  }
  s.push(`<rect x="${f(2.6 * P)}" y="${y0 - 6}" width="2" height="${y1 - y0 + 12}" fill="#d8d3c5"/><rect x="${f(16.3 * P)}" y="${y0 - 6}" width="2" height="${y1 - y0 + 12}" fill="#d8d3c5"/>`);
  // holes
  let d = '';
  const h = (x: number, y: number) => (d += `M${f(x - 3.5)} ${f(y - 3.5)}h7v7h-7z`);
  for (let r = r0; r <= r1; r++) {
    for (const u of [3, 4, 5, 6, 7, 10, 11, 12, 13, 14]) h((u + 1) * P, r * P);
    if (modelo.rielCol.includes(r)) for (const u of [0, 1, 16, 17]) h((u + 1) * P, r * P);
  }
  s.push(`<path d="${d}" fill="#45443f"/>`);
  // labels: letters at the top and bottom of the window, row numbers as printed (1, 5, 10…)
  const t: string[] = [];
  'abcde'.split('').forEach((l, i) => t.push(`<text x="${(i + 4) * P}" y="${y0 + 4}">${l}</text>`));
  'fghij'.split('').forEach((l, i) => t.push(`<text x="${(i + 11) * P}" y="${y0 + 4}">${l}</text>`));
  for (let r = r0; r <= r1; r++) if (r === 1 || r % 5 === 0) t.push(`<text x="${f(3.35 * P)}" y="${r * P + 4}">${r}</text><text x="${f(15.65 * P)}" y="${r * P + 4}">${r}</text>`);
  t.push(`<text x="${P}" y="${y0 + 4}" fill="${ROJO}" font-weight="700">+</text><text x="${2 * P}" y="${y0 + 4}" fill="${AZUL}" font-weight="700">−</text>`);
  t.push(`<text x="${17 * P}" y="${y0 + 4}" fill="${ROJO}" font-weight="700">+</text><text x="${18 * P}" y="${y0 + 4}" fill="${AZUL}" font-weight="700">−</text>`);
  s.push(`<g font-size="11" fill="#8b8676" text-anchor="middle" font-family="Source Sans 3, sans-serif">${t.join('')}</g>`);
  // wires (and equipment leads, to the edge with a tag)
  for (const w of doc.cables) {
    const clave = w.id.slice(2);
    if (!o.hechos.has(clave)) continue;
    const enPlaca = (q: Pt) => q[1] >= 0;
    let a = w.a;
    let b = w.b;
    if (o.movido && o.movido.clave === clave) b = o.movido.a;
    if (enPlaca(a) && enPlaca(b)) {
      const [xa, ya] = punto(a);
      const [xb, yb] = punto(b);
      s.push(`<line x1="${f(xa)}" y1="${f(ya)}" x2="${f(xb)}" y2="${f(yb)}" stroke="#0004" stroke-width="7" stroke-linecap="round"/><line x1="${f(xa)}" y1="${f(ya)}" x2="${f(xb)}" y2="${f(yb)}" stroke="${w.color}" stroke-width="5" stroke-linecap="round"/>`);
    } else {
      const q = enPlaca(a) ? a : b;
      const [x, y] = punto(q);
      const eq = m.equipos.find((e) => e.cables.some((c) => c.clave === clave));
      const i = eq ? eq.cables.findIndex((c) => c.clave === clave) : 0;
      const rotulo = eq ? `${eq.nombre} ${eq.equipo === 'fuente' ? (i === 0 ? '+' : '−') : i === 0 ? 'señal' : 'masa'}` : clave;
      s.push(`<line x1="${f(x)}" y1="${f(y)}" x2="${f(x - 26)}" y2="${f(y - 14)}" stroke="${w.color}" stroke-width="5" stroke-linecap="round"/>`);
      s.push(`<text x="${f(x - 28)}" y="${f(y - 18)}" font-size="11" font-weight="700" fill="#333" text-anchor="end" font-family="Source Sans 3, sans-serif">${esc(rotulo)}</text>`);
    }
  }
  // parts
  for (const p of doc.piezas) {
    if (p.pos.some((q) => q[1] < 0) || !o.hechos.has(p.comp.nombre)) continue;
    const pts = p.pos.map(punto);
    if (p.enc === 'dip') {
      const xs = pts.map((q) => q[0]);
      const ys = pts.map((q) => q[1]);
      const xa = Math.min(...xs) + 4;
      const xb = Math.max(...xs) - 4;
      const ya = Math.min(...ys) - 8;
      const yb = Math.max(...ys) + 8;
      const marca = m.chip?.nombre === p.comp.nombre ? m.chip.marca : 'NE555';
      s.push(`<rect x="${f(xa)}" y="${f(ya)}" width="${f(xb - xa)}" height="${f(yb - ya)}" rx="3" fill="#2b2b2b"/><path d="M${f((xa + xb) / 2 - 6)} ${f(ya)}a6 6 0 0 0 12 0z" fill="#555"/>`);
      s.push(`<circle cx="${f(xa + 6)}" cy="${f(ya + 9)}" r="2.5" fill="#888"/>`);
      s.push(`<text x="${f((xa + xb) / 2)}" y="${f((ya + yb) / 2)}" font-size="10" fill="#eee" text-anchor="middle" transform="rotate(90 ${f((xa + xb) / 2)} ${f((ya + yb) / 2)})" font-family="Source Sans 3, sans-serif">${esc(`${p.comp.nombre} ${marca}`)}</text>`);
      continue;
    }
    for (const q of pts) s.push(`<circle cx="${f(q[0])}" cy="${f(q[1])}" r="3" fill="#8d939a"/>`);
    if (pts.length === 3) {
      // TO-92: legs and a half-round body
      s.push(`<polyline points="${pts.map((q) => `${f(q[0])},${f(q[1])}`).join(' ')}" fill="none" stroke="#8d939a" stroke-width="2"/>`);
      const c = pts[1]!;
      s.push(`<circle cx="${f(c[0])}" cy="${f(c[1])}" r="12" fill="#333"/><text x="${f(c[0] + 16)}" y="${f(c[1] + 4)}" font-size="11" font-weight="700" fill="#222" font-family="Source Sans 3, sans-serif">${esc(p.comp.nombre)}</text>`);
      const nombres = encapsuladoDe(p.comp).nombres;
      pts.forEach((q, i) => s.push(`<text x="${f(q[0] - 15)}" y="${f(q[1] + 4)}" font-size="9" fill="#555" text-anchor="middle">${esc(nombres[i] ?? '')}</text>`));
      continue;
    }
    const [a, b] = [pts[0]!, pts[1]!];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
    const cx = (a[0] + b[0]) / 2;
    const cy = (a[1] + b[1]) / 2;
    const polar = !!encapsuladoDe(p.comp).polar;
    const largo = Math.max(10, Math.min(L - 8, 34));
    s.push(`<line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" stroke="#8d939a" stroke-width="2"/>`);
    s.push(`<g transform="translate(${f(cx)} ${f(cy)}) rotate(${f(ang)})"><rect x="${f(-largo / 2)}" y="-6" width="${f(largo)}" height="12" rx="5" fill="${colorCuerpo(p.comp.tipo, polar)}" stroke="#0003"/>`);
    // the cathode band (diode) or the − stripe (electrolytic) on the second leg's side; the LED's cathode too
    if (p.comp.tipo === 'D' || polar || p.comp.tipo === 'LED') s.push(`<rect x="${f(largo / 2 - 5)}" y="-6" width="3" height="12" fill="${polar ? '#ddd' : '#222'}"/>`);
    s.push('</g>');
    const valor = ['R', 'C', 'L'].includes(p.comp.tipo) ? ` ${textoValor(p.comp)}` : '';
    s.push(`<text x="${f(cx + 10)}" y="${f(cy - 9)}" font-size="11" font-weight="700" fill="#222" font-family="Source Sans 3, sans-serif">${esc(p.comp.nombre + valor)}</text>`);
  }
  // highlighted holes (larger when the whole board is shown, so they still stand out)
  const k = Math.max(1, (r1 - r0 + 1) / 24);
  for (const q of o.resaltar) {
    const [x, y] = punto(q);
    s.push(`<circle class="mv-luz" cx="${f(x)}" cy="${f(y)}" r="${f(9 * k)}" fill="none" stroke="#f0a020" stroke-width="${f(3.5 * k)}"/>`);
  }
  return { svg: s.join(''), viewBox: `0 ${y0 - 8} ${W} ${y1 - y0 + 16}`, ancho: W, alto: y1 - y0 + 16 };
}
