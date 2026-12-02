// 2.3: the book's permanent labels and printed short codes (shared format 1 with the book, edition 4.2):
//   - a QR / PDF link of the book opens https://metalaria.github.io/electronica-app/a/#<label> (docs/a/index.html),
//     which hands the label to the app as epa://abrir/<label> (lib/enlaces.ts → #/abrir/<label>, AbrirEtiqueta);
//   - beside the QR the book prints a short code with the CURRENT edition's numbers: «F 5.3» (figure), «S 12.4»
//     (section or subsection), «E 13.1» (exercise), «E 14» (the exercise block of printed chapter 14), «P 3» (practice 3
//     of printed chapter 21); the app's search accepts them (Busqueda.svelte).
// Labels: fig-<…>, sec-<…>, ej-<…>, tab-<…>, prob-<…>, cap-<…>, ap-<…> are keys of refs.json (permanent: their printed
// number is refs[label].num, never parsed out of the label; the book's alias files are folded into refs.json by the
// content pipeline, old label → copy of the new one's entry); ejs-<x> is the exercise block of the part whose label is
// cap-<x> or ap-<x>; prac-<n> is practice n (componentes/instrumentos/practicas/mapa.ts); 2.4: pracM-<n> (1 … 10) is
// practice M.n of appendix M, «Caracterizar el banco» (#/instrumentos/caracterizar/<n>; printed code «P M.n»). Provisional ids of edition 4.0
// (sec-new-automatas.3) are renamed as everywhere else (renombrar41). Pure: the tests run it in Node.

import { renombrar41 } from './esquemas';
import type { Refs } from './tipos';

export type TipoDestino = 'figura' | 'seccion' | 'ejercicio' | 'ejercicios' | 'practica' | 'tabla' | 'problema' | 'capitulo';

export interface Destino {
  /** The label as the book writes it (refs.json key, or ejs-<x> / prac-<n>). */
  label: string;
  tipo: TipoDestino;
  /** The part of the book it is in (for a practice: the part of its section). */
  parte: string;
  /** The current printed number (chapter number for «ejercicios», practice number for «practica»). */
  num: string;
  /** The app's hash route. */
  ruta: string;
  /** The printed short code («F 5.3»…), or null for kinds the book prints no code for. */
  codigo: string | null;
  /** The section of a practice (its title is shown), else undefined. */
  seccion?: string;
}

/** Longer than any real label (the longest refs.json key has 27 characters). */
export const LARGO_ETIQUETA = 60;

const ETIQUETA = /^(fig|sec|ej|ejs|prac|pracm|tab|prob|cap|ap)-[a-z0-9][a-z0-9.-]*$/;

/**
 * A label in lower case (as it is compared), or null when it cannot be one: only the known kinds, [a-z0-9.-], no «..»,
 * ending in a letter or digit, at most LARGO_ETIQUETA characters. Case does not matter (readers and platforms change
 * it); a percent-encoded label is decoded once.
 */
export function normalizarEtiqueta(texto: unknown): string | null {
  if (typeof texto !== 'string') return null;
  let t = texto.trim();
  if (t.includes('%')) {
    try {
      t = decodeURIComponent(t);
    } catch {
      return null;
    }
  }
  t = t.trim().toLowerCase();
  if (!t || t.length > LARGO_ETIQUETA || t.includes('..') || !/[a-z0-9]$/.test(t)) return null;
  return ETIQUETA.test(t) ? t : null;
}

interface Indices {
  /** lower-case key → the key as in refs.json */
  claves: Map<string, string>;
  /** «tipo num» → first key with that type and number (refs order: the canonical label before its aliases) */
  porNumero: Map<string, string>;
  /** part → its exercises (ej-…) in printed order */
  ejercicios: Map<string, string[]>;
}

const cache = new WeakMap<Refs, Indices>();

/** Orders printed numbers «13.2» < «13.10», «A.1» < «A.2». */
function compararNum(a: string, b: string): number {
  const x = a.split('.');
  const y = b.split('.');
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const p = x[i] ?? '';
    const q = y[i] ?? '';
    if (p === q) continue;
    const np = Number(p);
    const nq = Number(q);
    if (Number.isFinite(np) && Number.isFinite(nq) && p !== '' && q !== '') return np - nq;
    return p < q ? -1 : 1;
  }
  return 0;
}

function indices(refs: Refs): Indices {
  let i = cache.get(refs);
  if (i) return i;
  i = { claves: new Map(), porNumero: new Map(), ejercicios: new Map() };
  for (const [k, r] of Object.entries(refs)) {
    if (!r || typeof r !== 'object') continue;
    const l = k.toLowerCase();
    if (!i.claves.has(l)) i.claves.set(l, k);
    const tipo = r.tipo === 'subsec' ? 'sec' : r.tipo;
    const n = `${tipo} ${r.num}`;
    if (!i.porNumero.has(n)) i.porNumero.set(n, k);
    if (r.tipo === 'ej' && !r.retirada) {
      const lista = i.ejercicios.get(r.parte) ?? [];
      // (an alias has the same number as its object: one entry per printed number)
      if (!lista.some((x) => refs[x]?.num === r.num)) lista.push(k);
      i.ejercicios.set(r.parte, lista);
    }
  }
  for (const l of i.ejercicios.values()) l.sort((a, b) => compararNum(refs[a]!.num, refs[b]!.num));
  cache.set(refs, i);
  return i;
}

const TIPOS: Readonly<Record<string, TipoDestino>> = {
  fig: 'figura',
  sec: 'seccion',
  subsec: 'seccion',
  ej: 'ejercicio',
  tab: 'tabla',
  prob: 'problema',
  cap: 'capitulo',
  ap: 'capitulo',
};

function codigoDe(tipo: string, num: string): string | null {
  if (tipo === 'fig') return `F ${num}`;
  if (tipo === 'sec' || tipo === 'subsec') return `S ${num}`;
  if (tipo === 'ej') return `E ${num}`;
  return null;
}

/**
 * Where a label leads in this edition (the app's route, its printed number and short code), or null when this edition
 * has nothing under it. `practicas`: section label → practice number (mapa.ts PRACTICA_DE_SECCION).
 */
export function resolverEtiqueta(texto: unknown, refs: Refs | null | undefined, practicas: Readonly<Record<string, number>>): Destino | null {
  const label = normalizarEtiqueta(texto);
  if (!label || !refs) return null;
  const ix = indices(refs);
  // 2.4: the ten practices of appendix M (lib/banco24/practicas.ts), whether or not this content has the appendix yet
  const pm = /^pracm-(10|[1-9])$/.exec(label);
  if (pm) {
    const n = Number(pm[1]);
    const r = refs[ix.claves.get(label) ?? ''];
    return { label: `pracM-${n}`, tipo: 'practica', parte: r?.parte ?? '', num: `M.${n}`, ruta: `#/instrumentos/caracterizar/${n}`, codigo: `P M.${n}` };
  }
  const m = /^(ejs|prac)-(.+)$/.exec(label);
  if (m?.[1] === 'prac') {
    if (!/^[1-9]\d{0,2}$/.test(m[2]!)) return null;
    const n = Number(m[2]);
    const seccion = Object.keys(practicas).find((s) => practicas[s] === n);
    if (!seccion) return null;
    const r = refs[seccion];
    return { label: `prac-${n}`, tipo: 'practica', parte: r?.parte ?? '', num: String(n), ruta: `#/instrumentos/practica/${n}`, codigo: `P ${n}`, seccion };
  }
  if (m?.[1] === 'ejs') {
    const x = m[2]!;
    const clave = ix.claves.get(`cap-${x}`) ?? ix.claves.get(`ap-${x}`) ?? ix.claves.get(renombrar41(`cap-${x}`));
    const r = clave ? refs[clave] : undefined;
    if (!r) return null;
    const primero = ix.ejercicios.get(r.parte)?.[0];
    if (!primero) return null;
    const sufijo = clave!.replace(/^(cap|ap)-/, '');
    return { label: `ejs-${sufijo}`, tipo: 'ejercicios', parte: r.parte, num: r.num, ruta: `#/${r.parte}/${encodeURIComponent(primero)}`, codigo: `E ${r.num}` };
  }
  const clave = ix.claves.get(label) ?? ix.claves.get(renombrar41(label));
  const r = clave ? refs[clave] : undefined;
  if (!r || !TIPOS[r.tipo]) return null;
  // (a label an expansion retired leads where its content went: lib/datos.ts destinoRetirado)
  const ancla = r.retirada && r.label ? r.label : clave!;
  const ruta = r.tipo === 'cap' || r.tipo === 'ap' ? `#/${r.parte}` : `#/${r.parte}/${encodeURIComponent(ancla)}`;
  return { label: clave!, tipo: TIPOS[r.tipo]!, parte: r.parte, num: r.num, ruta, codigo: codigoDe(r.tipo, r.num) };
}

export interface CodigoCorto {
  letra: 'F' | 'S' | 'E' | 'P';
  num: string;
}

// «F 5.3», «f5.3», «S 12.4.2», «E 13.1», «E 14», «E K», «P 3»; a comma as the decimal separator is taken too («F 5,3»)
const CODIGO = /^\s*([fsep])\s*\.?\s*([0-9a-z]{1,3}(?:[.,][0-9a-z]{1,3}){0,2})\s*$/i;

/** The short code a query is, or null (anything else is searched as words). */
export function leerCodigoCorto(q: string): CodigoCorto | null {
  const m = CODIGO.exec(q);
  if (!m) return null;
  const letra = m[1]!.toUpperCase() as CodigoCorto['letra'];
  const num = m[2]!.replace(/,/g, '.').toUpperCase();
  const partes = num.split('.');
  // (2.4: «P M.3», practice 3 of appendix M)
  if (letra === 'P') return /^[1-9]\d{0,2}$/.test(num) || /^M\.(10|[1-9])$/.test(num) ? { letra, num } : null;
  // chapter: digits; appendix: one letter
  if (!/^(\d{1,2}|[A-Z])$/.test(partes[0]!)) return null;
  if (partes.slice(1).some((p) => !/^(\d{1,3}|[A-Z])$/.test(p))) return null;
  // a figure or a section always has a number inside its chapter; «E <n>» alone is the chapter's exercises
  if ((letra === 'F' || letra === 'S') && partes.length < 2) return null;
  if (letra === 'E' && partes.length > 2) return null;
  return { letra, num };
}

/** Where a short code leads in this edition, or null. */
export function resolverCodigo(c: CodigoCorto, refs: Refs | null | undefined, practicas: Readonly<Record<string, number>>): Destino | null {
  if (!refs) return null;
  if (c.letra === 'P') return resolverEtiqueta(c.num.startsWith('M.') ? `pracM-${c.num.slice(2)}` : `prac-${c.num}`, refs, practicas);
  const ix = indices(refs);
  if (c.letra === 'E' && !c.num.includes('.')) {
    const clave = ix.porNumero.get(`cap ${c.num}`) ?? ix.porNumero.get(`ap ${c.num}`);
    return clave ? resolverEtiqueta(`ejs-${clave.replace(/^(cap|ap)-/, '')}`, refs, practicas) : null;
  }
  const tipo = c.letra === 'F' ? 'fig' : c.letra === 'S' ? 'sec' : 'ej';
  const clave = ix.porNumero.get(`${tipo} ${c.num}`);
  return clave ? resolverEtiqueta(clave, refs, practicas) : null;
}

/** A query as a short code or as a label («fig-5.3»): where it leads, or null. */
export function resolverConsulta(q: string, refs: Refs | null | undefined, practicas: Readonly<Record<string, number>>): Destino | null {
  const c = leerCodigoCorto(q);
  if (c) return resolverCodigo(c, refs, practicas);
  return normalizarEtiqueta(q) ? resolverEtiqueta(q, refs, practicas) : null;
}

/** Spanish name of a destination: «Figura 5.3», «Sección 12.4», «Ejercicios del capítulo 14», «Práctica 3». */
export function nombreDestino(d: Destino): string {
  switch (d.tipo) {
    case 'figura':
      return `Figura ${d.num}`;
    case 'seccion':
      return `Sección ${d.num}`;
    case 'ejercicio':
      return `Ejercicio ${d.num}`;
    case 'ejercicios':
      return /^[A-Z]$/.test(d.num) ? `Ejercicios del apéndice ${d.num}` : `Ejercicios del capítulo ${d.num}`;
    case 'practica':
      return `Práctica ${d.num}`;
    case 'tabla':
      return `Tabla ${d.num}`;
    case 'problema':
      return `Problema ${d.num}`;
    case 'capitulo':
      return /^[A-Z]$/.test(d.num) ? `Apéndice ${d.num}` : `Capítulo ${d.num}`;
  }
}
