// 2.3: the band of expected results of a practice, from its parts' tolerances, against what the real instruments read.
//
// The band is what the simulated instrument would read, the bench as it is now (its loads, probes and coupling
// included), across the runs of variantes.ts. For a multimeter it is a range of values; for an oscilloscope channel,
// one waveform per run, which is aligned on the trigger in the same way as the real trace (the crossing of the same
// level with the same edge in the middle of a screen of 300 samples, as lib/fnirsi-real/osciloscopio.ts `ventana`
// does), and the envelope of those windows is the band the real trace is drawn over.
// Plain TypeScript (no Svelte): it runs in Node too.

import { formatoSI } from '../../componentes/grafica/formato.ts';

export interface BandaValor {
  nominal: number;
  min: number;
  max: number;
  /** Runs it was computed from. */
  n: number;
}

/** The band of a set of values, the first being the nominal one; null when none is a number. */
export function bandaDe(valores: readonly (number | null)[]): BandaValor | null {
  const v = valores.filter((x): x is number => x !== null && Number.isFinite(x));
  const nominal = valores[0];
  if (!v.length || nominal === null || nominal === undefined || !Number.isFinite(nominal)) return null;
  return { nominal, min: Math.min(...v), max: Math.max(...v), n: v.length };
}

export type Posicion = 'dentro' | 'exactitud' | 'encima' | 'debajo';

/**
 * Where a reading falls: inside the band, inside it only once the instrument's own error `u` (its accuracy, ± SI) is
 * counted, or above / below.
 */
export function situar(x: number, b: BandaValor, u: number | null = null): Posicion {
  if (x >= b.min && x <= b.max) return 'dentro';
  const e = u ?? 0;
  if (e > 0 && x >= b.min - e && x <= b.max + e) return 'exactitud';
  return x > b.max ? 'encima' : 'debajo';
}

const f4 = (v: number, u: string) => formatoSI(v, u, 4);

/** «[2,741 V; 3,026 V]». */
export function textoBanda(b: BandaValor, unidad: string): string {
  return `[${f4(b.min, unidad)}; ${f4(b.max, unidad)}]`;
}

/** The one line that says where a reading falls (`de`: «su Brymen», «su FNIRSI»). */
export function lineaValor(x: number, b: BandaValor, unidad: string, de: string, u: number | null, instrumento: string): string {
  const p = situar(x, b, u);
  const lectura = `La lectura de ${de}, ${f4(x, unidad)},`;
  if (p === 'dentro') return `${lectura} cae dentro de la banda de las tolerancias ${textoBanda(b, unidad)}.`;
  if (p === 'exactitud')
    return `${lectura} cae dentro de la banda de las tolerancias ${textoBanda(b, unidad)} contando lo que el propio ${instrumento} puede equivocarse (± ${f4(u!, unidad)}).`;
  return `${lectura} cae fuera de la banda de las tolerancias ${textoBanda(b, unidad)}, por ${p === 'encima' ? 'encima' : 'debajo'}.`;
}

// ------------------------------------------------------------------ traces

/** The screen of the 2C53T: 12 divisions of 25 samples; the trigger in the middle. */
export const ANCHO_PANTALLA = 300;

/**
 * Where `v` crosses `nivel` with the edge `subida` (fractional sample index, interpolated), the first crossing that
 * leaves `ancho/2` samples on each side; the hysteresis is an eighth of the wave's size (as `ventana`). Null when
 * there is none.
 */
export function cruce(v: ArrayLike<number>, nivel: number, subida: boolean, ancho = ANCHO_PANTALLA): number | null {
  let min = Infinity;
  let max = -Infinity;
  for (let k = 0; k < v.length; k++) {
    const x = v[k]!;
    if (x < min) min = x;
    if (x > max) max = x;
  }
  if (!(max > min)) return null;
  const h = (max - min) / 8;
  const s = subida ? 1 : -1;
  const medio = Math.floor(ancho / 2);
  let preparado = false;
  for (let k = 0; k < v.length; k++) {
    const x = s * v[k]!;
    const l = s * nivel;
    if (x <= l - h) preparado = true;
    else if (preparado && x >= l + h) {
      preparado = false;
      let j = k;
      while (j > 0 && s * v[j - 1]! >= l) j--;
      const a = j > 0 ? s * v[j - 1]! : x;
      const b = s * v[j]!;
      const p = j > 0 && b !== a ? j - 1 + (l - a) / (b - a) : j;
      if (p >= medio && p <= v.length - (ancho - medio)) return p;
    }
  }
  return null;
}

/** The level a trace is aligned on: `nivel` when the wave crosses it, else the middle of the wave. */
export function nivelDentro(v: ArrayLike<number>, nivel: number | null): number {
  let min = Infinity;
  let max = -Infinity;
  for (let k = 0; k < v.length; k++) {
    const x = v[k]!;
    if (x < min) min = x;
    if (x > max) max = x;
  }
  const margen = (max - min) / 50;
  return nivel !== null && nivel > min + margen && nivel < max - margen ? nivel : (max + min) / 2;
}

/**
 * `ancho` samples of `v` with the crossing of the level (nivelDentro) at the middle, interpolated at the crossing's
 * fraction; the start of `v` when there is no crossing (`alineada` false).
 */
export function alinear(v: ArrayLike<number>, nivel: number | null, subida: boolean, ancho = ANCHO_PANTALLA): { muestras: Float64Array; alineada: boolean } {
  const out = new Float64Array(ancho);
  const l = nivelDentro(v, nivel);
  const p = v.length >= ancho ? cruce(v, l, subida, ancho) : null;
  const inicio = p === null ? 0 : p - Math.floor(ancho / 2);
  for (let k = 0; k < ancho; k++) {
    const x = inicio + k;
    const i = Math.floor(x);
    const fr = x - i;
    const a = v[Math.max(0, Math.min(v.length - 1, i))] ?? 0;
    const b = v[Math.max(0, Math.min(v.length - 1, i + 1))] ?? a;
    out[k] = a + fr * (b - a);
  }
  return { muestras: out, alineada: p !== null };
}

export interface Envolvente {
  nominal: Float64Array;
  min: Float64Array;
  max: Float64Array;
  /** Runs aligned on their crossing (the others are left at their start). */
  alineadas: number;
  n: number;
}

/** The envelope of the runs (the first being the nominal one), each aligned on its own crossing of the same level. */
export function envolvente(corridas: readonly Float64Array[], nivel: number | null, subida: boolean, ancho = ANCHO_PANTALLA): Envolvente | null {
  if (!corridas.length) return null;
  const min = new Float64Array(ancho).fill(Infinity);
  const max = new Float64Array(ancho).fill(-Infinity);
  let nominal: Float64Array | null = null;
  let alineadas = 0;
  for (const c of corridas) {
    const a = alinear(c, nivel, subida, ancho);
    if (a.alineada) alineadas++;
    nominal ??= a.muestras;
    for (let k = 0; k < ancho; k++) {
      const x = a.muestras[k]!;
      if (x < min[k]!) min[k] = x;
      if (x > max[k]!) max[k] = x;
    }
  }
  return { nominal: nominal!, min, max, alineadas, n: corridas.length };
}

/**
 * The fraction of the real trace's points inside the envelope, allowing `tolV` volts (the instrument's resolution)
 * and one sample of time on each side (the alignment is to a fraction of a sample, the real one to the sample).
 */
export function cobertura(real: ArrayLike<number>, env: Envolvente, tolV: number): number {
  const n = Math.min(real.length, env.min.length);
  if (!n) return 0;
  let dentro = 0;
  for (let k = 0; k < n; k++) {
    let lo = Infinity;
    let hi = -Infinity;
    for (let j = Math.max(0, k - 1); j <= Math.min(n - 1, k + 1); j++) {
      lo = Math.min(lo, env.min[j]!);
      hi = Math.max(hi, env.max[j]!);
    }
    const x = real[k]!;
    if (x >= lo - tolV && x <= hi + tolV) dentro++;
  }
  return dentro / n;
}

/** A trace is inside the band when at least this fraction of its points is. */
export const COBERTURA_DENTRO = 0.9;

/** Peak to peak, mean and frequency (rising crossings of the middle level) of a uniformly sampled wave. */
export function medidasOnda(v: ArrayLike<number>, dt: number): { vpp: number; media: number; f: number | null } {
  let min = Infinity;
  let max = -Infinity;
  let s = 0;
  for (let k = 0; k < v.length; k++) {
    const x = v[k]!;
    if (x < min) min = x;
    if (x > max) max = x;
    s += x;
  }
  const vpp = max - min;
  const media = v.length ? s / v.length : 0;
  let f: number | null = null;
  if (vpp > 0) {
    const nivel = (max + min) / 2;
    const h = vpp / 8;
    const sub: number[] = [];
    let abajo = false;
    for (let k = 0; k < v.length; k++) {
      const x = v[k]!;
      if (x <= nivel - h) abajo = true;
      else if (abajo && x >= nivel + h) {
        abajo = false;
        let j = k;
        while (j > 0 && v[j - 1]! >= nivel) j--;
        const a = j > 0 ? v[j - 1]! : x;
        const b = v[j]!;
        sub.push(j > 0 && b !== a ? j - 1 + (nivel - a) / (b - a) : j);
      }
    }
    if (sub.length >= 3) {
      const T = ((sub[sub.length - 1]! - sub[0]!) / (sub.length - 1)) * dt;
      if (T > 0) f = 1 / T;
    }
  }
  return { vpp, media, f };
}
