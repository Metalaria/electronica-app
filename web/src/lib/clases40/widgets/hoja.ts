// 4.0 (app40b, owner's point 7): reading a datasheet — a component's key parameters as FACTS with their source
// (manufacturer, document, revision, page) and a link to the manufacturer's official PDF. The datasheet itself is never
// copied or embedded (copyright): the card shows the few figures the class quotes (each one also in a cited block of
// the book: the class compiler checks it, contenido/clases40_widgets.py) and opens the PDF in the browser. Where the
// bench has a value of the same parameter, it is set beside the maker's range: the author's figure of appendix M
// (banco-referencia.json, one unit) or the learner's own measurement on another card of the class. Pure: runs in Node.

import { numeroCelda, siCifra, type BancoReferencia } from '../../banco24/referencia.ts';

export interface ParametroHoja {
  id: string;
  /** «h_{FE} con I_{C} = 2 mA y V_{CE} = 5 V» */
  nombre: string;
  /** SI unit without prefix ('' for none). */
  unidad: string;
  /** The page of the document. */
  pagina: number;
  min?: number;
  tip?: number;
  max?: number;
  condiciones?: string;
  /** Added by the compiler: each figure as the cited block writes it («0,55 V», «1,7 pF»), shown so on the card. */
  escritos?: Partial<Record<'min' | 'tip' | 'max', string>>;
  /** A bench value of the same parameter: a figure of banco-referencia.json, or the result of a card of this class. */
  banco?: { cifra?: string; tarjeta?: string };
  libro?: string[];
}

export interface DatosHoja {
  componente: string;
  fuente: { fabricante: string; documento: string; revision: string; url: string; fecha?: string };
  parametros: ParametroHoja[];
}

export interface ValorBanco {
  /** SI; an interval when the figure is a range (`hasta`). */
  valor: number;
  hasta: number | null;
  /** The bench value's expanded uncertainty, when it is the learner's measurement with one. */
  U: number | null;
  de: 'autor' | 'suyo';
  /** Where it comes from, in words. */
  fuente: string;
}

/** A card's published result (the class engine keeps it: completar's valor / incertidumbre / unidad). */
export interface ResultadoTarjeta {
  valor?: number;
  incertidumbre?: number;
  unidad?: string;
}

const ESCALA: Record<string, number> = { '': 1, V: 1, mV: 1e-3, µV: 1e-6, A: 1, mA: 1e-3, µA: 1e-6, Ω: 1, kΩ: 1e3, MΩ: 1e6, F: 1, µF: 1e-6, nF: 1e-9, Hz: 1, kHz: 1e3 };

/** The bench's value of a parameter, or null when there is none (or it is not known yet). */
export function valorBanco(p: ParametroHoja, ref: BancoReferencia | null, resultados?: Readonly<Record<string, ResultadoTarjeta>> | null): ValorBanco | null {
  const b = p.banco;
  if (!b) return null;
  if (b.tarjeta) {
    const r = resultados?.[b.tarjeta];
    if (!r || r.valor === undefined || !Number.isFinite(r.valor)) return null;
    return { valor: r.valor, hasta: null, U: r.incertidumbre ?? null, de: 'suyo', fuente: 'su medida en esta clase' };
  }
  if (b.cifra) {
    const c = ref?.cifras[b.cifra];
    const v = siCifra(ref, b.cifra);
    if (!c || v === null) return null;
    const k = ESCALA[c.unidad];
    const h = c.hasta ? numeroCelda(c.hasta) : null;
    return { valor: v, hasta: h !== null && k !== undefined ? h * k : null, U: null, de: 'autor', fuente: `el banco del autor (apéndice M, un ejemplar): ${c.que}` };
  }
  return null;
}

export type Contraste = 'dentro' | 'fuera' | 'en-el-borde' | 'sin-rango';

/**
 * The bench value against the maker's range [min, max]: inside, outside, or on the edge (its interval or its ± U
 * overlaps an end). No verdict without both a range and a value.
 */
export function contrastar(p: ParametroHoja, v: ValorBanco): Contraste {
  if (p.min === undefined && p.max === undefined) return 'sin-rango';
  const lo = Math.min(v.valor, v.hasta ?? v.valor) - (v.U ?? 0);
  const hi = Math.max(v.valor, v.hasta ?? v.valor) + (v.U ?? 0);
  const min = p.min ?? -Infinity;
  const max = p.max ?? Infinity;
  if (lo >= min && hi <= max) return 'dentro';
  if (hi < min || lo > max) return 'fuera';
  return 'en-el-borde';
}

export const TEXTO_CONTRASTE: Record<Contraste, string> = {
  dentro: 'Dentro de lo que garantiza el fabricante.',
  fuera: 'Fuera de lo que garantiza el fabricante: compruebe la medida y las condiciones (no son siempre las de la hoja).',
  'en-el-borde': 'En el borde de lo que garantiza el fabricante: con la incertidumbre, no se puede decir si está dentro.',
  'sin-rango': 'La hoja da un valor típico, no un margen: no hay nada que garantizar.',
};

/** The link is the manufacturer's PDF over https (the compiler checks it too; the card never embeds it). */
export function enlaceValido(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}
