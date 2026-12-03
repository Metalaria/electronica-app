// 2.4: the author's reference figures of appendix M, from ONE file shared with the book: the book's
// Fuentes/datos/banco-referencia.json (schema «epa-banco-referencia-1», scratchpad ESQUEMA_REFERENCIA.md of 2-dic-2026),
// copied to web/public/libro/banco-referencia.json by contenido/banco_referencia.py (run by contenido/generar.py).
// The app does not carry those figures written by hand: the practices' sheets show the file's tables and figures, and
// the calculations that need an author's figure (the generator's line, its output resistance, the FNIRSI's AC
// response) take it from here by id (CIFRAS_MOTOR). Pure, except `cargarReferencia` (fetch through lib/datos.ts).

export interface CifraRef {
  /** Text with «.» as the decimal point and its sign: "0.8010", "-0.73". */
  valor: string;
  hasta?: string | null;
  unidad: string;
  que: string;
  /** AAAA-MM-DD, two of them joined by «/», or null (a manufacturer's manual). */
  fecha: string | null;
  fuente?: string[];
  seccion?: string | null;
  practica?: string | null;
  /** The figure of appendix M whose caption gives it (optional). */
  figura?: string;
}

export interface TablaRef {
  titulo: string;
  columnas: string[];
  filas: string[][];
  fecha: string;
  fuente?: string[];
  seccion?: string | null;
  practica?: string | null;
}

export interface PracticaRef {
  n: number;
  titulo: string;
  ensena: string;
  fecha: string;
  fuente?: string[];
  cifras: string[];
  tablas: string[];
  no_comprobado: string[];
}

export interface BancoReferencia {
  version: number;
  formato: 'epa-banco-referencia-1';
  ejemplar: string;
  repositorio?: { nombre: string; rama: string; commit: string; titulo: string };
  cifras: Record<string, CifraRef>;
  tablas: Record<string, TablaRef>;
  secciones?: Record<string, { titulo: string; cifras: string[]; tablas: string[] }>;
  practicas: Record<string, PracticaRef>;
}

export const FICHERO_REFERENCIA = 'banco-referencia.json';

export function referenciaValida(d: unknown): d is BancoReferencia {
  if (!d || typeof d !== 'object') return false;
  const x = d as Record<string, unknown>;
  return x.formato === 'epa-banco-referencia-1' && !!x.cifras && typeof x.cifras === 'object' && !!x.tablas && typeof x.tablas === 'object' && !!x.practicas && typeof x.practicas === 'object';
}

let carga: Promise<BancoReferencia | null> | null = null;

/** The file, once (null when this content has none: the sheets say so). */
export function cargarReferencia(): Promise<BancoReferencia | null> {
  carga ??= import('../datos')
    .then((m) => m.leerJSON<unknown>(FICHERO_REFERENCIA))
    .then((d) => (referenciaValida(d) ? d : null))
    .catch(() => null);
  return carga;
}

// ------------------------------------------------------------------ text in Spanish

/** "0.8010" → "0,8010"; "-0.73" → "−0,73"; thousands with a thin space from 10 000 on. Other text as it is. */
export function numeroES(t: string): string {
  return t.replace(/([-+]?)(\d+)(\.\d+)?/g, (_, s: string, ent: string, dec?: string) => {
    const e = ent.length > 4 ? ent.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : ent;
    return `${s === '-' ? '−' : s}${e}${dec ? ',' + dec.slice(1) : ''}`;
  });
}

/** A cell or a header of a table, as the app shows it. */
export function celdaES(t: string): string {
  // (only the numbers: «1N4148», «BD139» and «pracM-8» keep their digits as they are)
  return t.replace(/(^|[\s(])([-+]?\d+(?:\.\d+)?)(?=$|[\s%)])/g, (_, a: string, n: string) => a + numeroES(n));
}

/** «0,8010 mV» or «0,055 a 0,067 %». */
export function textoCifra(c: CifraRef): string {
  // (a non-breaking space: the unit never wraps away from its number; degrees go right after it, as in the book's
  // plantilla/banco.typ)
  const u = c.unidad === '°' ? '°' : c.unidad ? `\u00a0${c.unidad}` : '';
  return c.hasta != null ? `${numeroES(c.valor)} a ${numeroES(c.hasta)}${u}` : `${numeroES(c.valor)}${u}`;
}

/** «2-dic-2026» from «2026-12-02»; «30-nov-2026 a 2-dic-2026» from a range; «manual» for null. */
export function fechaRef(f: string | null): string {
  if (!f) return 'del manual';
  return f
    .split('/')
    .map((x) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(x);
      if (!m) return x;
      const mes = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][Number(m[2]) - 1];
      return `${Number(m[3])}-${mes}-${m[1]}`;
    })
    .join(' a ');
}

/** The number of a figure in SI-free terms: its value as written, as a number (null when missing). */
export function numeroCifra(r: BancoReferencia | null, id: string): number | null {
  const c = r?.cifras[id];
  if (!c) return null;
  const v = Number(c.valor);
  return Number.isFinite(v) ? v : null;
}

const ESCALA_UNIDAD: Record<string, number> = { V: 1, mV: 1e-3, µV: 1e-6, A: 1, mA: 1e-3, µA: 1e-6, Ω: 1, kΩ: 1e3, MΩ: 1e6, Hz: 1, kHz: 1e3, '%': 1 };

/** A figure in SI units (V, A, Ω, Hz; % stays %), or null when missing or of an unknown unit. */
export function siCifra(r: BancoReferencia | null, id: string): number | null {
  const c = r?.cifras[id];
  const v = numeroCifra(r, id);
  if (v === null || !c) return null;
  const k = ESCALA_UNIDAD[c.unidad];
  return k === undefined ? null : v * k;
}

/** The practice's tables and figures, in the file's order. */
export function deLaPractica(r: BancoReferencia | null, etiqueta: string): { practica: PracticaRef; cifras: [string, CifraRef][]; tablas: [string, TablaRef][] } | null {
  const p = r?.practicas[etiqueta];
  if (!r || !p) return null;
  return {
    practica: p,
    cifras: p.cifras.filter((id) => r.cifras[id]).map((id) => [id, r.cifras[id]!]),
    tablas: p.tablas.filter((id) => r.tablas[id]).map((id) => [id, r.tablas[id]!]),
  };
}

/** A number from a cell («-0.51 %» → −0.51; «(referencia)» → null). */
export function numeroCelda(t: string): number | null {
  const m = /^\s*([-+]?\d+(?:\.\d+)?)/.exec(t);
  return m ? Number(m[1]) : null;
}

// ------------------------------------------------------------------ 2.5: figures inside the practices' text

/** The text of a figure of the file («104,8 µF»), or null when the file does not have it. */
export function cifraTexto(r: BancoReferencia | null, id: string): string | null {
  const c = r?.cifras[id];
  return c ? textoCifra(c) : null;
}

/**
 * A cell of a table of the file, as the app shows it: the row whose first cell matches `fila` and the column whose
 * header matches `columna` (the file's own words). Null when the table, the row or the column is missing.
 */
export function celdaRef(r: BancoReferencia | null, tabla: string, fila: RegExp, columna: RegExp): string | null {
  const t = r?.tablas[tabla];
  if (!t) return null;
  const k = t.columnas.findIndex((c) => columna.test(c));
  const f = t.filas.find((x) => fila.test(x[0] ?? ''));
  const v = k < 0 || !f ? undefined : f[k];
  return v === undefined || v === '' ? null : celdaES(v);
}

/**
 * A sentence of the app's text with the author's figures taken from the file (2.5, owner's point 8: no figure of his
 * written by hand). `{id}` is a figure of the file, `{que:id}` what it is in the file's words, and
 * `{tabla:<table>|<row>|<column>}` a cell (row and column are case-insensitive patterns of the file's words). A part inside `[[…]]` is left out whole when a figure in it is
 * missing from the file, so a sentence still reads when the book does not have the figure yet; a figure missing
 * outside such a part leaves «(cifra pendiente)», so it never passes unnoticed.
 */
export function conCifras(texto: string, r: BancoReferencia | null): string {
  const sustituir = (s: string, falta: { v: boolean }) =>
    s.replace(/\{([^{}]+)\}/g, (_, x: string) => {
      let v: string | null;
      if (x.startsWith('tabla:')) {
        const [tabla, fila, col] = x.slice(6).split('|');
        v = tabla && fila && col ? celdaRef(r, tabla, new RegExp(fila, 'i'), new RegExp(col, 'i')) : null;
      } else if (x.startsWith('que:')) {
        // (what the figure is, in the file's words: «de ellos, con menos de 20 muestras»)
        const c = r?.cifras[x.slice(4)];
        v = c ? celdaES(c.que) : null;
      } else v = cifraTexto(r, x);
      if (v === null) falta.v = true;
      return v ?? '(cifra pendiente)';
    });
  const sinPartes = texto.replace(/\[\[([\s\S]*?)\]\]/g, (_, parte: string) => {
    const falta = { v: false };
    const t = sustituir(parte, falta);
    return falta.v ? '' : t;
  });
  // (a part left out may leave a space before a stop or two spaces together)
  return sustituir(sinPartes, { v: false }).replace(/ +([.,;:)])/g, '$1').replace(/ {2,}/g, ' ').trim();
}

/** The ids a text cites (for the tests and the list of figures still missing from the book). */
export function cifrasCitadas(texto: string): string[] {
  return [...texto.matchAll(/\{(?:que:)?([^{}|:]+)\}/g)].map((m) => m[1]!);
}
