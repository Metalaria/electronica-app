// Practice 2 of appendix M: the current-voltage curve of a part from one capture of the oscilloscope.
//
// The generator sweeps (a sine of 0 to 3 V), a resistor limits the current, CH1 looks at the generator's side of the
// resistor and CH2 at the part; the current is the drop across the resistor over its value. The method is the one the
// owner documented for his tool (Metalaria/fnirsi-2c53t-link, docs/curve.md); this is the app's own code:
//   - a point per level of CH1: all the samples of CH2 taken while CH1 was at one level (one count of the converter)
//     are averaged; a level seen fewer than eight times is left out;
//   - the reference, both probes on the generator's side, says what CH2 reads when CH1 is at each level and nothing
//     is between them. The drop across the resistor is CH2's mean there less CH2's mean across the part, at the same
//     level of CH1: two readings of one channel. It is taken level by level and not as a line because the levels are
//     not equally wide (the owner's unit: 75 levels with one signal, eleven with fewer than 20 samples);
//   - the app's choice: both the drop and the part's voltage are put on CH1's scale through the reference's line
//     (CH2 = gain·CH1 + offset), so that the voltages are those CH1 would read. CH2's own unevenness at the part's
//     voltage stays in the result, as the owner says of his;
//   - the voltage at a current is read between points averaged with their two neighbours.
// What it refuses, as the owner's tool does: a clipped record, no pairs of both channels, a CH1 that takes fewer than
// ten levels (no sweep), and a reference that leaves more than 0.1 V rms of CH2 unexplained by a line on CH1 (a true
// one leaves about 35 mV; a folder with two captures mixed gave 0.873 V at 1 mA for a 1N4148). A pair in which CH1
// does not sweep, among others in which it does, is left out and counted. And one of the app's own: a reference
// taken with another scale or position of either channel (the levels are counts of the converter).
//
// Limits measured by the owner (one unit, 1 V per division): a count is 40 mV; the two halves of one capture differ
// by up to 11 mV; against a multimeter the curve is within 15 mV from 500 µA up and 27 to 39 mV away at 100 µA. It
// serves to put parts in order, not to measure a slope. Plain TypeScript: it runs in Node too.

import { CUENTAS_POR_DIVISION, voltios, type Traza } from '../fnirsi-real/osciloscopio.ts';
import { RechazoBanco } from './comun-b.ts';
import type { ParRegistros } from './respuesta.ts';

/** A level of CH1 seen fewer times than this gives no point. */
export const MINIMO_POR_NIVEL = 8;
/** A CH1 with fewer levels than this does not sweep. */
export const MINIMO_NIVELES = 10;
/** A reference that leaves more than this (volts rms) after its line is not one signal on both channels. */
export const MAXIMO_RESTO_REFERENCIA = 0.1;

export interface Referencia {
  /** CH2 = ganancia·CH1 + desplazamiento (volts), and what that line leaves (volts rms). */
  ganancia: number;
  desplazamiento: number;
  resto: number;
  /** Mean of CH2 (volts) and samples at each level of CH1 (its sample value). */
  niveles: Map<number, { media: number; n: number }>;
  /** CH1 levels seen. */
  nivelesVistos: number;
  pares: number;
}

export interface PuntoCurva {
  /** CH1's level (sample value) and volts. */
  nivel: number;
  entrada: number;
  /** Volts across the part, amperes through it, samples averaged. */
  tension: number;
  corriente: number;
  n: number;
}

export interface Curva {
  puntos: PuntoCurva[];
  /** Pairs used, and pairs left out because CH1 did not sweep in them. */
  pares: number;
  sinBarrido: number;
  /** Levels with eight samples or more in the part's capture but not in the reference. */
  sinReferencia: number;
  /** The point of most current. */
  maximo: PuntoCurva | null;
}

function nivelesDe(t: Traza): number {
  return new Set(t.muestras).size;
}

function comprobar(pares: readonly ParRegistros[], que: string): { buenos: ParRegistros[]; sinBarrido: number } {
  if (!pares.length)
    throw new RechazoBanco('sin-pares', `En ${que} no hay parejas de registros de los dos canales: encienda CH1 y CH2 y deje el osciloscopio en marcha.`);
  for (const p of pares)
    for (const t of [p.ch1, p.ch2])
      if (t.saturada)
        throw new RechazoBanco(
          'recortado',
          `En ${que} un registro de CH${t.canal + 1} toca el tope del convertidor: la señal está recortada. Suba los voltios por división o centre la traza.`,
        );
  const buenos = pares.filter((p) => nivelesDe(p.ch1) >= MINIMO_NIVELES);
  if (!buenos.length)
    throw new RechazoBanco(
      'sin-barrido',
      `En ${que} CH1 no barre en ninguna de las ${pares.length} parejas (menos de ${MINIMO_NIVELES} niveles): el generador no está dando el seno, o CH1 no está en el lado del generador.`,
    );
  return { buenos, sinBarrido: pares.length - buenos.length };
}

function mismaEscala(a: Traza, b: Traza): boolean {
  const ca = a.ajustes.canales[a.canal];
  const cb = b.ajustes.canales[b.canal];
  return Math.abs(ca.voltiosDiv - cb.voltiosDiv) < 1e-12 && ca.cero === cb.cero;
}

/**
 * The reference: both probes on one point. Refused when it leaves more than 0.1 V rms of CH2 after its line on
 * CH1: then it is not one signal on both channels.
 */
export function referenciaCanales(pares: readonly ParRegistros[]): Referencia {
  const { buenos } = comprobar(pares, 'la referencia');
  const suma = new Map<number, { s: number; n: number }>();
  let n = 0;
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let sxy = 0;
  for (const p of buenos) {
    const m1 = p.ch1.muestras;
    const m2 = p.ch2.muestras;
    const largo = Math.min(m1.length, m2.length);
    for (let i = 0; i < largo; i++) {
      const x = voltios(p.ch1, m1[i]!);
      const y = voltios(p.ch2, m2[i]!);
      const e = suma.get(m1[i]!) ?? { s: 0, n: 0 };
      e.s += y;
      e.n++;
      suma.set(m1[i]!, e);
      n++;
      sx += x;
      sy += y;
      sxx += x * x;
      sxy += x * y;
    }
  }
  const ganancia = (n * sxy - sx * sy) / (n * sxx - sx * sx);
  const desplazamiento = (sy - ganancia * sx) / n;
  let r2 = 0;
  for (const p of buenos)
    for (let i = 0; i < Math.min(p.ch1.muestras.length, p.ch2.muestras.length); i++) {
      const x = voltios(p.ch1, p.ch1.muestras[i]!);
      const y = voltios(p.ch2, p.ch2.muestras[i]!);
      r2 += (y - ganancia * x - desplazamiento) ** 2;
    }
  const resto = Math.sqrt(r2 / n);
  if (resto > MAXIMO_RESTO_REFERENCIA)
    throw new RechazoBanco(
      'referencia-mezclada',
      `La referencia deja ${Math.round(resto * 1000)} mV eficaces de CH2 sin explicar por una recta sobre CH1 (con una sola señal en los dos canales quedan unos 35 mV; el límite es 100 mV): no es la misma señal en los dos canales. ¿Estaba ya CH2 en la pieza, o se mezclaron dos capturas? Repita la referencia.`,
    );
  const niveles = new Map<number, { media: number; n: number }>();
  for (const [k, e] of suma) niveles.set(k, { media: e.s / e.n, n: e.n });
  return { ganancia, desplazamiento, resto, niveles, nivelesVistos: niveles.size, pares: buenos.length };
}

/**
 * A point per level of CH1 of the part's capture (eight samples or more). With a reference, the drop across the
 * resistor is the reference's CH2 at that level less the part's CH2, and both it and the part's voltage are put on
 * CH1's scale by the reference's line; without one, CH1 less CH2 (and what the channels differ by comes out as
 * current).
 */
export function puntosCurva(pares: readonly ParRegistros[], ohmios: number, referencia: Referencia | null, referenciaPares?: readonly ParRegistros[]): Curva {
  if (!(ohmios > 0)) throw new RechazoBanco('resistencia', 'Escriba el valor de la resistencia, en ohmios, medido con el multímetro.');
  const { buenos, sinBarrido } = comprobar(pares, 'la medida');
  if (referenciaPares?.length) {
    const r = referenciaPares[0]!;
    const m = buenos[0]!;
    if (!mismaEscala(r.ch1, m.ch1) || !mismaEscala(r.ch2, m.ch2))
      throw new RechazoBanco(
        'escala-distinta',
        'La referencia se tomó con otros voltios por división o con otra posición vertical que la medida: los niveles no se pueden comparar. Repita la referencia sin tocar los canales.',
      );
  }
  const suma = new Map<number, { s: number; n: number; x: number }>();
  for (const p of buenos) {
    const m1 = p.ch1.muestras;
    const m2 = p.ch2.muestras;
    for (let i = 0; i < Math.min(m1.length, m2.length); i++) {
      const e = suma.get(m1[i]!) ?? { s: 0, n: 0, x: voltios(p.ch1, m1[i]!) };
      e.s += voltios(p.ch2, m2[i]!);
      e.n++;
      suma.set(m1[i]!, e);
    }
  }
  const puntos: PuntoCurva[] = [];
  let sinReferencia = 0;
  for (const nivel of [...suma.keys()].sort((a, b) => a - b)) {
    const e = suma.get(nivel)!;
    if (e.n < MINIMO_POR_NIVEL) continue;
    const ch2 = e.s / e.n;
    if (referencia) {
      const r = referencia.niveles.get(nivel);
      if (!r || r.n < MINIMO_POR_NIVEL) {
        sinReferencia++;
        continue;
      }
      const g = referencia.ganancia;
      const tension = (ch2 - referencia.desplazamiento) / g;
      puntos.push({ nivel, entrada: e.x, tension, corriente: (r.media - ch2) / g / ohmios, n: e.n });
    } else puntos.push({ nivel, entrada: e.x, tension: ch2, corriente: (e.x - ch2) / ohmios, n: e.n });
  }
  const maximo = puntos.reduce<PuntoCurva | null>((m, p) => (!m || p.corriente > m.corriente ? p : m), null);
  return { puntos, pares: buenos.length, sinBarrido, sinReferencia, maximo };
}

/** Each point averaged with its two neighbours (the ends with the one they have). */
export function suavizar(p: readonly PuntoCurva[]): { tension: number; corriente: number }[] {
  return p.map((_, k) => {
    const v = p.slice(Math.max(0, k - 1), k + 2);
    return { tension: v.reduce((s, x) => s + x.tension, 0) / v.length, corriente: v.reduce((s, x) => s + x.corriente, 0) / v.length };
  });
}

/** The voltage across the part at `amperios`, between smoothed points; null when the sweep does not reach it. */
export function tensionA(curva: Curva, amperios: number): number | null {
  const s = suavizar(curva.puntos);
  for (let k = 1; k < s.length; k++) {
    const a = s[k - 1]!;
    const b = s[k]!;
    if ((a.corriente - amperios) * (b.corriente - amperios) <= 0 && a.corriente !== b.corriente)
      return a.tension + ((b.tension - a.tension) * (amperios - a.corriente)) / (b.corriente - a.corriente);
  }
  return null;
}

/** The currents the owner's tables give. */
export const CORRIENTES_TABLA = [50e-6, 100e-6, 200e-6, 500e-6, 1e-3, 2e-3] as const;

/** Volts of one count of a channel at `voltiosDiv` (25 counts a division): 40 mV at 1 V per division. */
export function voltiosPorCuenta(voltiosDiv: number): number {
  return voltiosDiv / CUENTAS_POR_DIVISION;
}

/** Millivolts for a tenfold of current from 100 µA to 1 mA, when the sweep reaches both. */
export function milivoltiosPorDecada(curva: Curva): number | null {
  const a = tensionA(curva, 100e-6);
  const b = tensionA(curva, 1e-3);
  return a === null || b === null ? null : (b - a) * 1000;
}
