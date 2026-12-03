// 2.5 (owner's point 7): the reader's results of each practice of appendix M next to the author's reference results,
// row by row, with the difference and NO verdict: the author's are of one unit of each instrument, and how much they
// vary from one unit to another is not known, so a difference says nothing about whether an instrument is right.
// The author's figures come from the shared file (referencia.ts); nothing of his is written here. Each `filasMn`
// builds the rows of practice M.n from what its page computed; a row the file does not have is left out.
// Pure: it runs in Node too.
import { celdaES, fechaRef, numeroES, type BancoReferencia } from './referencia.ts';

/** The author's value of a row, in the row's unit. `hasta`: the top of an interval (the file's «a»). */
export interface ValorAutor {
  valor: number;
  hasta: number | null;
  /** As the file writes it (Spanish numbers). */
  texto: string;
  /** «1-dic-2026» */
  fecha: string;
}

export interface FilaComparada {
  /** What is compared, in Spanish. */
  que: string;
  /** The reader's value in the row's unit (null: he has none yet). */
  suyo: number | null;
  unidad: string;
  /** Decimals the reader's value and the difference are written with. */
  decimales: number;
  autor: ValorAutor;
}

export interface Diferencia {
  /** Reader minus author, in the row's unit (to the nearer end when the author's is an interval; 0 inside it). */
  absoluta: number;
  /** The same over the author's value, % (null: an interval, a % row, or an author's value of 0). */
  relativa: number | null;
  /** The reader's value lies inside the author's interval. */
  dentro: boolean;
}

const UNIDADES: Record<string, [string, number]> = {
  V: ['V', 1], mV: ['V', 1e-3], µV: ['V', 1e-6],
  A: ['A', 1], mA: ['A', 1e-3], µA: ['A', 1e-6],
  Ω: ['Ω', 1], kΩ: ['Ω', 1e3], MΩ: ['Ω', 1e6],
  Hz: ['Hz', 1], kHz: ['Hz', 1e3],
  F: ['F', 1], mF: ['F', 1e-3], µF: ['F', 1e-6], nF: ['F', 1e-9], pF: ['F', 1e-12],
  s: ['s', 1], ms: ['s', 1e-3],
};

/** The factor from unit `de` to unit `a` (null: different magnitudes or unknown). Equal units (or none) give 1. */
export function factorUnidad(de: string, a: string): number | null {
  if (de === a) return 1;
  const x = UNIDADES[de];
  const y = UNIDADES[a];
  return x && y && x[0] === y[0] ? x[1] / y[1] : null;
}

/** A figure of the file in unit `unidad` (its own when not given); null when missing or of another magnitude. */
export function autorDeCifra(r: BancoReferencia | null, id: string, unidad?: string): ValorAutor | null {
  const c = r?.cifras[id];
  if (!c) return null;
  const k = factorUnidad(c.unidad, unidad ?? c.unidad);
  const v = Number(c.valor);
  const h = c.hasta != null ? Number(c.hasta) : null;
  if (k === null || !Number.isFinite(v) || (h !== null && !Number.isFinite(h))) return null;
  const u = c.unidad ? ` ${c.unidad}` : '';
  return { valor: v * k, hasta: h === null ? null : h * k, texto: `${numeroES(c.valor)}${c.hasta != null ? ` a ${numeroES(c.hasta)}` : ''}${u}`, fecha: fechaRef(c.fecha) };
}

/**
 * A cell of a table of the file in unit `unidad`: «0.6122», «-0.51 %», «1.8680 a 4.9727 V», «+0.055 a +0.067 %».
 * The cell's own unit, when it has one, is converted; a bare number is taken in `unidad`. Null when the table, row
 * or column is missing, or the cell is not a number («(referencia)», «(acaba en 1.11 mA)»).
 */
export function autorDeCelda(r: BancoReferencia | null, tabla: string, fila: RegExp, columna: RegExp, unidad: string): ValorAutor | null {
  const t = r?.tablas[tabla];
  if (!t) return null;
  const k = t.columnas.findIndex((c) => columna.test(c));
  const f = t.filas.find((x) => fila.test(x[0] ?? ''));
  const celda = k < 0 || !f ? undefined : f[k];
  if (!celda) return null;
  const m = /^\s*([-+]?\d+(?:\.\d+)?)(?:\s+a\s+([-+]?\d+(?:\.\d+)?))?\s*([^\d\s()]*)\s*$/.exec(celda);
  if (!m) return null;
  const factor = m[3] ? factorUnidad(m[3], unidad) : 1;
  if (factor === null) return null;
  return { valor: Number(m[1]) * factor, hasta: m[2] !== undefined ? Number(m[2]) * factor : null, texto: celdaES(celda), fecha: fechaRef(t.fecha) };
}

export function diferencia(f: FilaComparada): Diferencia | null {
  if (f.suyo === null || !Number.isFinite(f.suyo)) return null;
  const a = f.autor;
  if (a.hasta !== null) {
    const lo = Math.min(a.valor, a.hasta);
    const hi = Math.max(a.valor, a.hasta);
    const absoluta = f.suyo < lo ? f.suyo - lo : f.suyo > hi ? f.suyo - hi : 0;
    return { absoluta, relativa: null, dentro: absoluta === 0 };
  }
  const absoluta = f.suyo - a.valor;
  // (no relative difference of a percentage or of an angle)
  const relativa = f.unidad !== '%' && f.unidad !== '°' && a.valor !== 0 ? (100 * absoluta) / Math.abs(a.valor) : null;
  return { absoluta, relativa, dentro: false };
}

const coma = (v: number, d: number) => {
  const t = v.toFixed(d);
  return (Number(t) === 0 ? t.replace('-', '') : t).replace('.', ',').replace('-', '−');
};
const conSigno = (v: number, d: number) => (Number(v.toFixed(d)) > 0 ? '+' : '') + coma(v, d);
const conUnidad = (t: string, u: string) => (u === '°' ? `${t}°` : u ? `${t} ${u}` : t);

export function textoSuyo(f: FilaComparada): string {
  return f.suyo === null || !Number.isFinite(f.suyo) ? '—' : conUnidad(coma(f.suyo, f.decimales), f.unidad);
}

/** «+0,012 V (+1,23 %)», «dentro de su intervalo», «−0,40 % por debajo de su intervalo»; '—' without a value. */
export function textoDiferencia(f: FilaComparada): string {
  const d = diferencia(f);
  if (!d) return '—';
  if (f.autor.hasta !== null) {
    if (d.dentro) return 'dentro de su intervalo';
    return `${conUnidad(conSigno(d.absoluta, f.decimales), f.unidad)} ${d.absoluta > 0 ? 'por encima' : 'por debajo'} de su intervalo`;
  }
  const abs = conUnidad(conSigno(d.absoluta, f.decimales), f.unidad === '%' ? 'puntos' : f.unidad);
  return d.relativa === null ? abs : `${abs} (${conSigno(d.relativa, 2)} %)`;
}

/** A row, or null when the author has no value for it. */
export function fila(que: string, suyo: number | null, unidad: string, decimales: number, autor: ValorAutor | null): FilaComparada | null {
  return autor ? { que, suyo, unidad, decimales, autor } : null;
}

const solo = (v: (FilaComparada | null)[]) => v.filter((x): x is FilaComparada => x !== null);

/** «1 kHz», «2,2 Hz» as a table's header might carry them, as a number of hertz (null: not a frequency). */
function hzDe(t: string): number | null {
  const m = /([\d.]+)\s*(k?Hz)/.exec(t);
  return m ? Number(m[1]) * (m[2] === 'kHz' ? 1000 : 1) : null;
}

const cerca = (a: number, b: number, tol = 0.02) => Math.abs(a - b) <= tol * Math.abs(b);

// ------------------------------------------------------------------ one function per practice

/** M.1: each tone against the author's tone of the same frequency (±2 %), and the capacitor fitted. */
export function filasM1(r: BancoReferencia | null, tonos: { frecuencia: number; ganancia: number; fase: number }[], faradios: number | null): FilaComparada[] {
  const t = r?.tablas['p1_filtro'];
  const out: (FilaComparada | null)[] = [];
  if (t) {
    for (const x of tonos) {
      const filaAutor = t.filas.find((f) => {
        const hz = hzDe(f[0] ?? '');
        return hz !== null && cerca(x.frecuencia, hz);
      });
      if (!filaAutor) continue;
      const re = new RegExp(`^${filaAutor[0]!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
      const nombre = celdaES(filaAutor[0]!);
      out.push(fila(`Ganancia a ${nombre}`, x.ganancia, '', 3, autorDeCelda(r, 'p1_filtro', re, /^ganancia/i, '')));
      out.push(fila(`Fase a ${nombre}`, x.fase, '°', 1, autorDeCelda(r, 'p1_filtro', re, /^fase/i, '°')));
    }
  }
  out.push(fila('Condensador ajustado', faradios === null ? null : faradios * 1e6, 'µF', 1, autorDeCifra(r, 'p1_electrolitico_ajuste', 'µF')));
  return solo(out);
}

/** M.2: the part's voltage at each current of the author's table, in the column the reader chose (LED, 1N4148…). */
export function filasM2(r: BancoReferencia | null, pieza: string, tensionA: (amperios: number) => number | null): FilaComparada[] {
  const t = r?.tablas['p2_curvas'];
  if (!t || !pieza) return [];
  const col = new RegExp(`^${pieza.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
  return solo(
    t.filas.map((f) => {
      const m = /^\s*([\d.]+)\s*(µA|mA|A)\s*$/.exec(f[0] ?? '');
      if (!m) return null;
      const amperios = Number(m[1]) * (factorUnidad(m[2]!, 'A') ?? NaN);
      const re = new RegExp(`^${f[0]!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
      return fila(`Tensión a ${celdaES(f[0]!)}`, tensionA(amperios), 'V', 3, autorDeCelda(r, 'p2_curvas', re, col, 'V'));
    }),
  );
}

/** The parts of the author's curves of M.2 (the columns after «Corriente»). */
export function piezasM2(r: BancoReferencia | null): string[] {
  return r?.tablas['p2_curvas']?.columnas.slice(1) ?? [];
}

/** M.3: the four readings of the check against the author's. */
export function filasM3(r: BancoReferencia | null, e: { resistencia: number | null; fuente: number | null; corriente: number | null }): FilaComparada[] {
  return solo([
    fila('Resistencia', e.resistencia, 'Ω', 0, autorDeCifra(r, 'p3_resistencia', 'Ω')),
    fila('Tensión de la fuente', e.fuente, 'V', 3, autorDeCifra(r, 'p3_tension', 'V')),
    fila('Corriente', e.corriente === null ? null : e.corriente * 1000, 'mA', 2, autorDeCifra(r, 'p3_corriente', 'mA')),
  ]);
}

/** The author's row of each of the generator's waveforms in the tables of M.4. */
const FORMA_M4: Record<string, RegExp> = {
  'Sine Wave': /^seno/i,
  'Square Wave': /^cuadrada/i,
  'Sawtooth wave': /^triangular/i,
  'Half-wave': /^media onda/i,
  'Full Wave': /^onda completa/i,
};

/** M.4: per waveform, the Brymen over its own sine reading and the FNIRSI against the Brymen. */
export function filasM4(r: BancoReferencia | null, formas: { nombre: string; brymenRel: number | null; fnirsiFrenteBrymen: number | null }[], nombres: Record<string, string>): FilaComparada[] {
  const out: (FilaComparada | null)[] = [];
  for (const f of formas) {
    const re = FORMA_M4[f.nombre];
    if (!re) continue;
    const nombre = nombres[f.nombre] ?? f.nombre;
    out.push(fila(`${nombre}: Brymen / su lectura del seno`, f.brymenRel, '', 4, autorDeCelda(r, 'formas_onda', re, /^brymen/i, '')));
    out.push(fila(`${nombre}: FNIRSI respecto al Brymen`, f.fnirsiFrenteBrymen, '%', 2, autorDeCelda(r, 'formas_onda_lecturas', re, /^fnirsi/i, '%')));
  }
  return solo(out);
}

/** M.5: the FNIRSI against the Brymen, in the author's row of the same function (and, in AC, frequency). */
export function filasM5(r: BancoReferencia | null, funcion: 'vdc' | 'vac', dif: number | null, frecuencias: number[]): FilaComparada[] {
  const t = r?.tablas['p5_dos_multimetros'];
  if (!t) return [];
  let re: RegExp | null = null;
  if (funcion === 'vdc') re = /^V continua/i;
  else {
    const f = frecuencias.length === 1 ? frecuencias[0]! : null;
    const filaAutor = f === null ? undefined : t.filas.find((x) => /^V alterna/i.test(x[0] ?? '') && hzDe(x[0] ?? '') !== null && cerca(f, hzDe(x[0]!)!));
    if (filaAutor) re = new RegExp(`^${filaAutor[0]!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
  }
  if (!re) return [];
  const nombre = t.filas.find((x) => re!.test(x[0] ?? ''))?.[0] ?? '';
  return solo([fila(`FNIRSI respecto al Brymen (${celdaES(nombre)})`, dif, '%', 2, autorDeCelda(r, 'p5_dos_multimetros', re, /^diferencia/i, '%'))]);
}

/** M.6 and M.8: the generator's line (mV per count, offset in mV) and, M.6, its output resistance. */
export function filasRecta(r: BancoReferencia | null, recta: { pendiente: number; ordenada: number } | null, rSalida: number | null = null): FilaComparada[] {
  return solo([
    fila('Recta del generador: por cada cuenta', recta ? recta.pendiente * 1000 : null, 'mV', 4, autorDeCifra(r, 'generador_mv_por_cuenta', 'mV')),
    fila('Recta del generador: desplazamiento', recta ? recta.ordenada * 1000 : null, 'mV', 2, autorDeCifra(r, 'generador_desplazamiento', 'mV')),
    ...(rSalida !== null ? [fila('Resistencia de salida del generador', rSalida, 'Ω', 1, autorDeCifra(r, 'generador_r_salida', 'Ω'))] : []),
  ]);
}

const DECIMALES_TXT: Record<number, RegExp> = { 3: /^tres decimales/i, 4: /^cuatro decimales/i };

/** M.7: the FNIRSI against the Brymen, mean of each display (three or four decimals), in the author's staircase. */
export function filasM7(r: BancoReferencia | null, grupos: { d: number; media: number }[]): FilaComparada[] {
  return solo(grupos.map((g) => (DECIMALES_TXT[g.d] ? fila(`FNIRSI respecto al Brymen, ${g.d} decimales (media)`, g.media, '%', 3, autorDeCelda(r, 'escalera', DECIMALES_TXT[g.d]!, /^media/i, '%')) : null)));
}

/** M.8: the line, each display's mean against the author's interval, and the FNIRSI's AC response at the author's tones. */
export function filasM8(
  r: BancoReferencia | null,
  recta: { pendiente: number; ordenada: number } | null,
  escalas: { decimales: number; media: number }[],
  tonos: { hz: number; fnirsiPct: number | null }[],
): FilaComparada[] {
  const out: (FilaComparada | null)[] = [...filasRecta(r, recta)];
  for (const g of escalas)
    if (DECIMALES_TXT[g.decimales]) out.push(fila(`FNIRSI respecto al Brymen, ${g.decimales} decimales (media)`, g.media, '%', 3, autorDeCelda(r, 'escalas_continua', DECIMALES_TXT[g.decimales]!, /respecto/i, '%')));
  const t = r?.tablas['tonos'];
  if (t)
    for (const x of tonos) {
      const k = t.columnas.findIndex((c) => hzDe(c) !== null && cerca(x.hz, hzDe(c)!));
      if (k < 0) continue;
      const col = new RegExp(`^${t.columnas[k]!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
      out.push(fila(`FNIRSI respecto al Brymen en alterna a ${celdaES(t.columnas[k]!)}`, x.fnirsiPct, '%', 2, autorDeCelda(r, 'tonos', /^fnirsi/i, col, '%')));
    }
  return solo(out);
}

/** M.9: the FNIRSI's AC input (median, MΩ) and the series ratio (FNIRSI over Brymen). */
export function filasM9(r: BancoReferencia | null, mediana: number | null, cociente: number | null): FilaComparada[] {
  return solo([
    fila('Entrada del FNIRSI en alterna (mediana)', mediana === null ? null : mediana / 1e6, 'MΩ', 2, autorDeCifra(r, 'entrada_fnirsi_alterna_mediana', 'MΩ')),
    fila('En serie: FNIRSI entre Brymen (media)', cociente, '', 3, autorDeCifra(r, 'serie_cociente', '')),
  ]);
}

/** The parts of the author's table of M.10 (its first column). */
export function piezasM10(r: BancoReferencia | null): string[] {
  return r?.tablas['uniones']?.filas.map((f) => f[0] ?? '').filter(Boolean) ?? [];
}

/** M.10: the fit and the voltage at three currents, against the author's row of the part the reader chose. */
export function filasM10(
  r: BancoReferencia | null,
  pieza: string,
  ajuste: { mvDecada: number; n25: number; r: number } | null,
  tensionA: (amperios: number) => number | null,
): FilaComparada[] {
  if (!pieza) return [];
  const re = new RegExp(`^${pieza.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
  const celda = (col: RegExp, u: string) => autorDeCelda(r, 'uniones', re, col, u);
  return solo([
    fila('Tensión a 100 µA', tensionA(100e-6), 'V', 4, celda(/^a 100 µA/i, 'V')),
    fila('Tensión a 1 mA', tensionA(1e-3), 'V', 4, celda(/^a 1 mA/i, 'V')),
    fila('Tensión a 2 mA', tensionA(2e-3), 'V', 4, celda(/^a 2 mA/i, 'V')),
    fila('mV por década', ajuste?.mvDecada ?? null, 'mV', 1, celda(/^mV por década/i, 'mV')),
    fila('n a 25 °C', ajuste?.n25 ?? null, '', 2, celda(/^n a 25/i, '')),
    fila('r en serie', ajuste?.r ?? null, 'Ω', 1, celda(/^r \(Ω\)/i, 'Ω')),
  ]);
}
