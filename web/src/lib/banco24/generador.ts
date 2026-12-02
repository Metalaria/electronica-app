// The FNIRSI 2C53T's generator as a programmable source (appendix M, practices 6, 8 and 10).
//
// The link writes one thing in the instrument: the generator's table of 100 samples (order 0x04, lib/fnirsi-real/
// ondas.ts and conexion.svelte.ts). A flat table is a DC voltage, a small sine a small AC voltage, a pulse a pulse.
// This module builds those tables and says what the owner measured of the output, ONE unit, 2-dic-2026, generator on
// «USB Wave» at 3.0 V (Metalaria/fnirsi-2c53t-link, docs/hardware_results_2026-11-25.md, «The generator as a source»;
// docs/junction.md). Nothing here is a manufacturer's figure.
//
// Tables are built here from their definition (a flat level, a sine of a given part of the full scale, a pulse of a
// given width with the height that keeps an RMS, a sine of n periods); no code of that repository is used.

import { FONDO_ONDA, PUNTOS_ONDA, guardadas } from '../fnirsi-real/ondas.ts';

/**
 * The generator's line: output volts for a stored count of the table, and the offset at none. 2.4: the author's line
 * (one unit, 2-dic-2026) comes from libro/banco-referencia.json (parametros.ts), or the reader's from his bench profile
 * (perfil.ts): never written here.
 */
export interface RectaGenerador {
  pendiente: number;
  desplazamiento: number;
}

/** Lowest stored count (an empty sample is stored as 20). */
export const CUENTA_MINIMA = 20;

/** Stored count of the table for a sample at an amplitude in tenths of a volt (the link's own scaling). */
export function cuentaGuardada(muestra: number, amplitudDecimas: number): number {
  return guardadas([muestra], amplitudDecimas)[0]!;
}

/** Highest stored count at an amplitude (tenths of a volt). */
export function cuentaMaxima(amplitudDecimas: number): number {
  return cuentaGuardada(FONDO_ONDA, amplitudDecimas);
}

/** Output (open circuit) for a stored count, by a line. */
export function voltiosDeCuenta(cuenta: number, recta: RectaGenerador): number {
  return recta.pendiente * cuenta + recta.desplazamiento;
}

/** Sample (0..4094) whose stored count is closest to `cuenta` at that amplitude. */
export function muestraParaCuenta(cuenta: number, amplitudDecimas: number): number {
  let mejor = 0;
  let distancia = Infinity;
  // (the scaling is monotonic: a binary search, then the neighbours)
  let lo = 0;
  let hi = FONDO_ONDA;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cuentaGuardada(mid, amplitudDecimas) < cuenta) lo = mid + 1;
    else hi = mid;
  }
  for (const m of [lo - 1, lo, lo + 1]) {
    if (m < 0 || m > FONDO_ONDA) continue;
    const d = Math.abs(cuentaGuardada(m, amplitudDecimas) - cuenta);
    if (d < distancia) {
      distancia = d;
      mejor = m;
    }
  }
  return mejor;
}

// ------------------------------------------------------------------ statistics of a table

export interface FormaTabla {
  minimo: number;
  maximo: number;
  media: number;
  /** RMS about the mean (what an AC voltmeter measures), in counts. */
  eficaz: number;
  /** Peak about the mean over the RMS (0 for a flat table). */
  cresta: number;
}

export function formaTabla(t: ArrayLike<number>): FormaTabla {
  const v = Array.from(t, Number);
  const n = v.length;
  const media = v.reduce((s, x) => s + x, 0) / n;
  const eficaz = Math.sqrt(v.reduce((s, x) => s + (x - media) ** 2, 0) / n);
  const minimo = Math.min(...v);
  const maximo = Math.max(...v);
  return { minimo, maximo, media, eficaz, cresta: eficaz ? Math.max(maximo - media, media - minimo) / eficaz : 0 };
}

// ------------------------------------------------------------------ the tables of each sweep

export interface PasoTabla {
  /** What the step is, in Spanish («nivel plano», «seno al 40 %», «pulso de 5 muestras»…). */
  nombre: string;
  /** 100 samples, 0..4094, as ondas.ts sends them. */
  muestras: number[];
}

const plano = (m: number): number[] => Array.from({ length: PUNTOS_ONDA }, () => m);
const MITAD = FONDO_ONDA / 2;

/**
 * Flat tables from `desde` to `hasta` volts in `puntos` levels (by the owner's line), at an amplitude in tenths of a
 * volt; `vuelta` adds the same levels coming back. Throws when a level is out of the generator's reach.
 */
export function tablasContinua(
  amplitudDecimas: number,
  recta: RectaGenerador,
  opciones: { desde?: number; hasta?: number; puntos?: number; vuelta?: boolean } = {},
): PasoTabla[] {
  if (!(amplitudDecimas > 0)) throw new Error('La amplitud del generador es 0 V: súbala en el FNIRSI.');
  const alcance = [voltiosDeCuenta(CUENTA_MINIMA, recta), voltiosDeCuenta(cuentaMaxima(amplitudDecimas), recta)] as const;
  const desde = opciones.desde ?? alcance[0];
  const hasta = opciones.hasta ?? alcance[1];
  const puntos = opciones.puntos ?? 61;
  if (!Number.isInteger(puntos) || puntos < 2) throw new Error('Un barrido necesita dos pasos o más.');
  if (!(desde >= alcance[0] - 1e-6 && hasta <= alcance[1] + 1e-6 && desde < hasta))
    throw new Error(`Con esta amplitud el generador va de ${alcance[0].toFixed(3).replace('.', ',')} a ${alcance[1].toFixed(3).replace('.', ',')} V.`);
  const pasos: PasoTabla[] = [];
  for (let k = 0; k < puntos; k++) {
    const v = desde + ((hasta - desde) * k) / (puntos - 1);
    const cuenta = Math.round((v - recta.desplazamiento) / recta.pendiente);
    pasos.push({ nombre: 'nivel plano', muestras: plano(muestraParaCuenta(cuenta, amplitudDecimas)) });
  }
  return opciones.vuelta ? [...pasos, ...pasos.slice(0, -1).reverse()] : pasos;
}

/** Flat tables at `puntos` stored counts evenly spread over the generator's whole reach (no line needed). */
export function tablasContinuaCuentas(amplitudDecimas: number, puntos = 61): PasoTabla[] {
  if (!(amplitudDecimas > 0)) throw new Error('La amplitud del generador es 0 V: súbala en el FNIRSI.');
  if (!Number.isInteger(puntos) || puntos < 2) throw new Error('Un barrido necesita dos pasos o más.');
  const alto = cuentaMaxima(amplitudDecimas);
  return Array.from({ length: puntos }, (_, k) => ({
    nombre: 'nivel plano',
    muestras: plano(muestraParaCuenta(Math.round(CUENTA_MINIMA + ((alto - CUENTA_MINIMA) * k) / (puntos - 1)), amplitudDecimas)),
  }));
}

/** A sine about mid scale at 1/puntos, 2/puntos … of the full scale (and back with `vuelta`). */
export function tablasAmplitud(puntos = 10, vuelta = false): PasoTabla[] {
  if (!Number.isInteger(puntos) || puntos < 2) throw new Error('Un barrido necesita dos pasos o más.');
  const pasos = Array.from({ length: puntos }, (_, j) => {
    const parte = (j + 1) / puntos;
    return {
      nombre: `seno al ${Math.round(parte * 100)} %`,
      muestras: Array.from({ length: PUNTOS_ONDA }, (_, i) => Math.round(MITAD + MITAD * parte * Math.sin((2 * Math.PI * i) / PUNTOS_ONDA))),
    };
  });
  return vuelta ? [...pasos, ...pasos.slice(0, -1).reverse()] : pasos;
}

/** Widths of the pulses of the crest sweep, in samples of the hundred (owner, 2-dic-2026). */
export const ANCHOS_PULSO = [50, 20, 10, 5, 3, 2, 1] as const;

/**
 * A sine, pulses of 50, 20, 10, 5, 3, 2 and 1 samples whose height keeps the sine's RMS, and the sine again. The
 * RMS is that of a pulse of one sample at full scale, the most a pulse of one sample can have.
 */
export function tablasCresta(): PasoTabla[] {
  const eficaz = FONDO_ONDA * Math.sqrt(0.01 * 0.99);
  const pico = eficaz * Math.SQRT2;
  const seno: PasoTabla = { nombre: 'seno', muestras: Array.from({ length: PUNTOS_ONDA }, (_, i) => Math.round(pico + pico * Math.sin((2 * Math.PI * i) / PUNTOS_ONDA))) };
  const pulsos = ANCHOS_PULSO.map((ancho) => {
    const d = ancho / PUNTOS_ONDA;
    const alto = Math.min(Math.round(eficaz / Math.sqrt(d * (1 - d))), FONDO_ONDA);
    return { nombre: `pulso de ${ancho} muestra${ancho === 1 ? '' : 's'}`, muestras: Array.from({ length: PUNTOS_ONDA }, (_, i) => (i < ancho ? alto : 0)) };
  });
  return [seno, ...pulsos, { ...seno }];
}

/** Periods in the table of each tone (owner, 2-dic-2026), and the first again at the end. */
export const PERIODOS_TONO = [1, 2, 3, 4, 5, 7, 10] as const;

/** A full-scale sine of 1, 2, 3, 4, 5, 7 and 10 periods in the table, and of 1 again: that many times the generator's frequency. */
export function tablasTonos(): PasoTabla[] {
  return [...PERIODOS_TONO, 1].map((n) => ({
    nombre: `seno de ${n} periodo${n === 1 ? '' : 's'}`,
    muestras: Array.from({ length: PUNTOS_ONDA }, (_, i) => Math.round(MITAD + MITAD * Math.sin((2 * Math.PI * n * i) / PUNTOS_ONDA))),
  }));
}

// ------------------------------------------------------------------ what goes through a meter's response

/** A response as (Hz, reading over the true value) points, ascending in frequency. */
export type Respuesta = readonly (readonly [number, number])[];

/** The response at a frequency, interpolated between its points on logarithmic axes (1 below the first point). */
export function respuestaEn(r: Respuesta, hz: number): number {
  if (!r.length || hz <= r[0]![0]) return r.length ? r[0]![1] : 1;
  let k = r.findIndex(([f]) => f >= hz);
  if (k < 0) k = r.length - 1;
  const [f0, h0] = r[k - 1] ?? r[0]!;
  const [f1, h1] = r[k]!;
  if (f1 === f0) return h1;
  const x = (Math.log(hz) - Math.log(f0)) / (Math.log(f1) - Math.log(f0));
  return Math.exp(Math.log(h0) + x * (Math.log(h1) - Math.log(h0)));
}

/** Frequency at which the response first falls to 1/√2 (−3 dB), or null. */
export function caidaTresDb(r: Respuesta): number | null {
  const objetivo = Math.SQRT1_2;
  for (let k = 1; k < r.length; k++) {
    const [f0, h0] = r[k - 1]!;
    const [f1, h1] = r[k]!;
    if (h0 >= objetivo && h1 < objetivo) {
      const x = (Math.log(objetivo) - Math.log(h0)) / (Math.log(h1) - Math.log(h0));
      return Math.exp(Math.log(f0) + x * (Math.log(f1) - Math.log(f0)));
    }
  }
  return null;
}

/**
 * What is left of the RMS of a table played in steps at `hz` (the table's repetition rate) after a meter with the
 * response `r`: the table's harmonics (a DFT of its 100 samples about the mean), each held for a sample (a zero-order
 * hold weights harmonic h by sinc(h/100)), through the response at h·hz, summed in power. `armonicos`: how far up.
 */
export function eficazTrasRespuesta(tabla: ArrayLike<number>, hz: number, r: Respuesta, armonicos = 3000): number {
  const v = Array.from(tabla, Number);
  const n = v.length;
  const media = v.reduce((s, x) => s + x, 0) / n;
  const potencia: number[] = [];
  for (let k = 0; k < n; k++) {
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i++) {
      const a = (2 * Math.PI * k * i) / n;
      re += (v[i]! - media) * Math.cos(a);
      im += (v[i]! - media) * Math.sin(a);
    }
    potencia.push(re * re + im * im);
  }
  let total = 0;
  let queda = 0;
  for (let h = 1; h < armonicos; h++) {
    const x = (Math.PI * h) / n;
    const p = potencia[h % n]! * (Math.sin(x) / x) ** 2;
    total += p;
    queda += p * respuestaEn(r, h * hz) ** 2;
  }
  return total ? Math.sqrt(queda / total) : 1;
}

/**
 * For each pulse of the crest sweep, the change of reading against the sine's (in %) that the response alone gives:
 * the «calculado» row of the comparison (appendix M, 4.4).
 */
export function crestaCalculada(r: Respuesta, hz = 50, amplitudDecimas = 30): number[] {
  const t = tablasCresta();
  const seno = eficazTrasRespuesta(guardadas(t[0]!.muestras, amplitudDecimas), hz, r);
  return t.slice(1, 1 + ANCHOS_PULSO.length).map((p) => 100 * (eficazTrasRespuesta(guardadas(p.muestras, amplitudDecimas), hz, r) / seno - 1));
}

/** The resistance a source has, from two loads: R = (V1 − V2) / (I2 − I1). */
export function resistenciaSalida(v1: number, i1: number, v2: number, i2: number): number {
  if (i2 === i1) throw new Error('Las dos corrientes son iguales: hacen falta dos cargas distintas.');
  return (v1 - v2) / (i2 - i1);
}

/** What a source would give with nothing drawn, from the same two points. */
export function tensionEnVacio(v1: number, i1: number, v2: number, i2: number): number {
  return v1 + resistenciaSalida(v1, i1, v2, i2) * i1;
}
