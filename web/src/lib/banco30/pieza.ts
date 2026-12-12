// 4.1 (owner, 11-dic-2026, ENCARGO_41 point 5): «¿Qué pieza es?» — what a part is, from captures of the FNIRSI's two
// channels in the circuit of `curve`. Written for this app from the METHOD of the link's docs/component.md and
// docs/curve.md (github.com/Metalaria/fnirsi-2c53t-link; its code is GPL-3.0 and none of it is used here), and checked
// against the owner's bench captures of 11-dic-2026 (sessions/2026-12-11_component and _transistors, kept as test data)
// with the figures of its test/test_component.py as the reference. Pure: runs in Node.
//
// The circuit (one line per clip and probe, montaje()): the generator's sine of 100 Hz and 3,0 V → a series resistor
// R → the part → the generator's ground; CH1 on the generator's end of R, CH2 on the part's end; 2 ms and 1 V per
// division, both channels in DC. A capture is several pairs of records (CH1 and CH2 of one acquisition).
//
// How it decides (component.md, «How it decides»):
//   1. Does the part remember? For each level of CH1 (a sample value) seen 8 times or more each way, CH2's mean while
//      CH1 goes up less its mean while CH1 goes down; their rms over the levels, each level weighed by its samples
//      («el lazo»). Over 25 mV it remembers (a capacitor). A part that keeps its mean voltage while the generator
//      sweeps (its mean over the generator's, less its swing over the generator's, over 0,5) remembers too; when its
//      sinusoid is under 60 mV (a count and a half) it is only bounded: a capacitor too large to read at 100 Hz
//      («más de»).
//   2. A capacitor, with one tone on CH1: the generator's phasor over the part's is 1 + R/Rp + j·2πf·R·C, so C comes
//      from the imaginary part (and a resistance Rp across it from the real part). One value per pair; the median and
//      the range over the pairs. Without one tone: it remembers, and no value is given.
//   3. A part that does not remember is read off the curve: one point per level of CH1 seen 8 times or more, the drop
//      across R (with the reference capture: CH2's mean there less CH2's mean across the part, two readings of one
//      channel; without it CH1 less CH2) over R as the current, and the part's voltage CH2's mean (with the reference,
//      said in CH1's volts by the reference's line of CH2 on CH1; without it the two channels are taken to agree; this
//      app's own choice, which gives the reference figures of 11-dic-2026 within a few millivolts: tests/pieza41).
//      Both are said in CH1's volts (with the reference, the drop is two readings of CH2 brought to CH1's volts by the
//      reference's gain). The line through the points is a total least squares fit of the drop against the part's
//      voltage (both volts read by the oscilloscope), each point weighed by its samples (from 8 to a few hundred), as
//      the method of reference does. Under 0,15 V across R over the top quarter of the sweep
//      (0,06 V with the reference): nothing flows. Under 0,12 V across the part there: a short. A straight line through
//      the points with under 50 mV rms left and crossing zero within 0,12 V (the part's voltage with the generator at
//      0 V): a resistor (CH2's 1 MΩ taken off), its range the line's slope moved by 0,02 of the generator's voltage
//      (the two channels may differ that much) and the series resistor's tolerance. Else, if
//      the current at half the top voltage is under a fifth of the top current: a knee, of the family its voltage at
//      1 mA says (or at 500, 200 or 100 µA, 0,1 V added per decade to choose the row).
// And: the E24 values that fit a resistor's range; a silicon junction's size (with the reference); the frequency at
// which a capacitor would read best; two captures of one part, the second turned round (diode, zener, …; a resistor or
// a capacitor read both ways is one value only when the two agree within 15 %); six
// captures of a part of three legs (NPN or PNP, its base, Darlington, the collector when the two junctions differ
// 15 mV or more at one current).
//
// What is and is not checked is said with every answer (the owner's note of 11-dic-2026, §5): the zener, the Schottky
// and germanium row, the LEDs' colour split, the advised frequency of a capacitor, BC337/BC327/BD139/BD140 and a
// resistor of 10 Ω (a short to it) were not captured on the unit.

import { CUENTAS_POR_DIVISION, leerAjustes, segundosPorDivision, subidas, type AjustesOsciloscopio, type Traza } from '../fnirsi-real/osciloscopio.ts';

// ------------------------------------------------------------------ the circuit

/** The capture's settings (curve.md): the generator's sine of 100 Hz and 3,0 V, 2 ms and 1 V per division. */
export const FRECUENCIA_CURVA = 100;
export const AMPLITUD_CURVA = 3.0;
export const TIEMPO_DIV_CURVA = 2e-3;
export const VOLTIOS_DIV_CURVA = 1;
/** Pairs of records a capture takes (`fnlink.py scope --count 12`). */
export const PARES_CAPTURA = 12;
/** CH2's own input resistance (component.md: «the megohm of CH2's own input»). */
export const ENTRADA_CH2 = 1e6;
// The figures of the method (the link's docs/component.md and its constants; review, I3 to I6 and M7).
/** Samples a level needs (each way, for the loop) to count. */
export const MINIMO_NIVEL = 8;
/** The part's mean over the generator's less its swing over the generator's: over it, it keeps its voltage. */
export const RETIENE = 0.5;
/** Volts: a sinusoid of the part under a count and a half (of 40 mV) is only bounded, not measured. */
export const PLANA = 0.06;
/** A capacitor's real part of the generator's phasor over the part's, less 1, over it: a steady current through it. */
export const FUGA = 0.15;
/** A resistor's range: its share of the generator's voltage moved by this (the two channels may differ that much). */
export const MARGEN_PENDIENTE = 0.02;
/** Two values of one resistor or capacitor read both ways round agree when they differ by less than this. */
export const CONCORDANCIA = 0.15;

/**
 * The least series resistor the tool lets a capture go with (Ω; review, M8): 1 kΩ less 1 % — the link's captures used
 * 995,9 Ω (measured) and 2 kΩ (marked). With less, a part in short leaves the generator almost shorted.
 */
export const MINIMO_SERIE = 990;
/** Why a series resistor is refused ('' when it serves). */
export function serieMal(ohmios: number): string {
  if (!(ohmios > 0)) return 'Escriba el valor de la resistencia en serie, en ohmios.';
  if (ohmios < MINIMO_SERIE) return 'La resistencia en serie tiene que ser de 1 kΩ o más: con menos, una pieza en corto dejaría el generador del FNIRSI casi en cortocircuito. Las capturas del autor se hicieron con 1 kΩ y con 2 kΩ.';
  return '';
}

/** The electrolytic's warning (component.md: its negative lead on the generator's ground; review, I8). */
export const AVISO_ELECTROLITICO =
  'Un condensador electrolítico se monta con su pata negativa (la marcada con «−») a la pinza negra del generador, y no se gira: girado quedaría con la tensión del generador, hasta 3 V, al revés.';

/** The assembly, one line per clip and probe (ENCARGO_41 point 5). `r`: the series resistor in words («2 kΩ»). */
export function montaje(r: string): string[] {
  return [
    `Pinza roja del generador del FNIRSI a un extremo de la resistencia de ${r}.`,
    'Del otro extremo de la resistencia, la pieza; la otra pata de la pieza a la pinza negra del generador.',
    `Sonda de CH1 al extremo de la resistencia donde está la pinza roja del generador.`,
    'Sonda de CH2 al otro extremo de la resistencia, el que va a la pieza.',
    // (review, I7: the owner measured, 10-dic-2026, with the FNIRSI off, no USB and no probes, OL between the
    // generator's black clip and CH1's BNC outer ring; CH2's was not measured)
    'Las sondas no llevan pinza de masa: la única masa que se conecta en el montaje es la pinza negra del generador, como en las capturas del autor. Con el FNIRSI apagado, sin USB y sin sondas, el autor midió circuito abierto (OL) entre esa pinza y el anillo exterior del BNC de CH1; el de CH2 no se midió.',
    AVISO_ELECTROLITICO,
    'Generador: seno de 100 Hz y 3,0 V. Osciloscopio: 2 ms por división, CH1 y CH2 a 1 V por división, en DC y X1, en RUN y en Y-T.',
  ];
}

// ------------------------------------------------------------------ records

/** One record as the link sends it, or as `fnlink.py scope` keeps it: the 56 settings bytes and the 1024 samples. */
export function trazaDeRegistro(canal: 0 | 1, tick: number, ajustes: ArrayLike<number>, datos: ArrayLike<number>): Traza | null {
  const a = leerAjustes(ajustes);
  if (!a || datos.length < 2) return null;
  // (the first sample is a filler byte of the acquisition: dropped, as osciloscopio.ts does)
  const muestras = Uint8Array.from({ length: datos.length - 1 }, (_, k) => datos[k + 1] ?? 0);
  let min = 255;
  let max = 0;
  for (const m of muestras) {
    if (m < min) min = m;
    if (m > max) max = m;
  }
  return { canal, secuencia: 0, tick, ajustes: a, muestras, saturada: min <= 5 || max >= 244 };
}

/** CH1 and CH2 of one acquisition. */
export interface Par {
  ch1: Traza;
  ch2: Traza;
}

/** Pairs CH1 with the CH2 taken with it (ticks within 5 ms; the link sends them one or two ms apart), each record once. */
export function emparejar(trazas: readonly Traza[]): Par[] {
  const ch1 = trazas.filter((t) => t.canal === 0).sort((a, b) => a.tick - b.tick);
  const ch2 = trazas.filter((t) => t.canal === 1).sort((a, b) => a.tick - b.tick);
  const usadas = new Set<Traza>();
  const pares: Par[] = [];
  for (const a of ch1) {
    let mejor: Traza | null = null;
    for (const b of ch2) if (!usadas.has(b) && Math.abs(b.tick - a.tick) <= 5 && (!mejor || Math.abs(b.tick - a.tick) < Math.abs(mejor.tick - a.tick))) mejor = b;
    if (mejor) {
      usadas.add(mejor);
      pares.push({ ch1: a, ch2: mejor });
    }
  }
  return pares;
}

// ------------------------------------------------------------------ the verdicts

export type FamiliaCodo = 0 | 1 | 2 | 3 | 4;

/** The rows of the knees by the voltage at 1 mA (component.md), with what is not checked on real parts. */
export const FAMILIAS: readonly { desde: number; hasta: number; texto: string; sinComprobar?: string }[] = [
  { desde: 0.12, hasta: 0.42, texto: 'un diodo Schottky o de germanio', sinComprobar: 'Esta fila no se ha comprobado con piezas reales: no hay captura de un Schottky ni de un diodo de germanio.' },
  { desde: 0.42, hasta: 0.85, texto: 'una unión de silicio: un diodo, o dos patas de un transistor' },
  { desde: 0.85, hasta: 1.45, texto: 'dos uniones de silicio en serie, o un LED infrarrojo' },
  { desde: 1.45, hasta: 2.3, texto: 'un LED rojo, naranja, amarillo o verde antiguo', sinComprobar: 'Solo se ha comprobado con un LED rojo: el color no se distingue en esta fila y las otras no se han capturado.' },
  { desde: 2.3, hasta: Infinity, texto: 'un LED azul, blanco o verde moderno, o un zener de menos de 3 V puesto al revés', sinComprobar: 'Esta fila no se ha comprobado con piezas reales: no hay captura de un LED azul o blanco ni de un zener.' },
];

/** The E24 decade (IEC 60063; the book's cap02, sec-2.5). */
const E24 = [1.0, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2.0, 2.2, 2.4, 2.7, 3.0, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1];

/** The E24 values from `desde` to `hasta` (ohms), the nearest to `valor` first (by ratio). */
export function e24Entre(desde: number, hasta: number, valor = Math.sqrt(desde * hasta)): number[] {
  const v: number[] = [];
  if (!(desde > 0) || !(hasta >= desde)) return v;
  for (let e = Math.floor(Math.log10(desde)) - 1; e <= Math.ceil(Math.log10(hasta)); e++)
    for (const m of E24) {
      const x = Number((m * 10 ** e).toPrecision(3));
      if (x >= desde * (1 - 1e-9) && x <= hasta * (1 + 1e-9) && !v.includes(x)) v.push(x);
    }
  return v.sort((a, b) => Math.abs(Math.log(a / valor)) - Math.abs(Math.log(b / valor)) || a - b);
}

/** What the measurement rests on (shown under the answer, and kept by the tests). */
export interface Medida {
  /** Pairs used, and pairs left out because CH1 did not sweep. */
  pares: number;
  descartados: number;
  /** The rms of CH2's up-minus-down over the levels (V). */
  lazo: number;
  /** CH1's swing: lowest and highest volts. */
  generador: [number, number];
  /** One tone on CH1: its frequency (Hz); null when the signal is not one tone. */
  tono: number | null;
  /** The reference capture was used. */
  conReferencia: boolean;
  /** Points of the curve. */
  puntos: number;
}

export interface Veredicto {
  tipo: 'abierto' | 'corto' | 'resistencia' | 'condensador' | 'retiene' | 'memoria' | 'adelanta' | 'codo' | 'desconocida';
  /** What it says, line by line (Spanish, «usted»). */
  lineas: string[];
  /** What it rests on that is not checked on real parts ('' when everything is). */
  sinComprobar: string[];
  medida: Medida;
  /** Ohms of a resistor, and its range; ohms an open circuit is at least, a short at most. */
  ohmios?: number;
  desde?: number;
  hasta?: number;
  e24?: number[];
  alMenos?: number;
  comoMucho?: number;
  /** Farads of a capacitor (median over the pairs), and the range; the resistance across it when there is one. */
  faradios?: number;
  paralelo?: number;
  /** The frequency at which a capacitor would read best, and the time base for it (s/div). */
  frecuenciaMejor?: number;
  baseMejor?: number;
  /** A knee: its family, the voltage read and at which current (A); with the reference, a silicon junction's size. */
  familia?: FamiliaCodo;
  voltios?: number;
  amperios?: number;
  tamano?: 'pequena' | 'mediana' | 'grande';
  /** A knee's points as (V across the part, A), for the comparison of two junctions at one current. */
  curva?: [number, number][];
}

// ------------------------------------------------------------------ numbers in words

const coma = (x: number, d: number) => x.toFixed(d).replace('.', ',');
const PREFIJOS: [number, string][] = [
  [1e6, 'M'],
  [1e3, 'k'],
  [1, ''],
  [1e-3, 'm'],
  [1e-6, 'µ'],
  [1e-9, 'n'],
  [1e-12, 'p'],
];

/** «326 Ω», «4,82 kΩ», «101 nF», «2,24 µF» (three significant figures). */
export function conPrefijo(v: number, unidad: string): string {
  const [k, p] = PREFIJOS.find(([e]) => Math.abs(v) >= e * 0.9995) ?? PREFIJOS[PREFIJOS.length - 1]!;
  return `${String(Number((v / k).toPrecision(3))).replace('.', ',')} ${p}${unidad}`;
}
const voltiosTexto = (v: number) => `${coma(v, 3)} V`;
const corrienteTexto = (a: number) => (a >= 1e-3 ? `${String(Number((a * 1e3).toPrecision(3))).replace('.', ',')} mA` : `${String(Number((a * 1e6).toPrecision(3))).replace('.', ',')} µA`);

// ------------------------------------------------------------------ the analysis

/** Volts of a sample value of one channel. */
function voltiosDe(a: AjustesOsciloscopio, canal: 0 | 1, m: number): number {
  const c = a.canales[canal];
  return ((m - c.cero) / CUENTAS_POR_DIVISION) * c.voltiosDiv;
}

/** Least-squares a·cos + b·sin + c at frequency f (samples dt apart): the phasor a − jb, the mean and the rms left. */
function ajusteSeno(x: ArrayLike<number>, f: number, dt: number): { re: number; im: number; media: number; resto: number } {
  const n = x.length;
  const w = 2 * Math.PI * f * dt;
  let scc = 0, sss = 0, scs = 0, sc = 0, ss = 0, sxc = 0, sxs = 0, sx = 0;
  for (let k = 0; k < n; k++) {
    const c = Math.cos(w * k);
    const s = Math.sin(w * k);
    const v = x[k]!;
    scc += c * c;
    sss += s * s;
    scs += c * s;
    sc += c;
    ss += s;
    sxc += v * c;
    sxs += v * s;
    sx += v;
  }
  // (the 3×3 normal equations, solved by Cramer's rule)
  const M = [
    [scc, scs, sc],
    [scs, sss, ss],
    [sc, ss, n],
  ];
  const y = [sxc, sxs, sx];
  const det = (m: number[][]) => m[0]![0]! * (m[1]![1]! * m[2]![2]! - m[1]![2]! * m[2]![1]!) - m[0]![1]! * (m[1]![0]! * m[2]![2]! - m[1]![2]! * m[2]![0]!) + m[0]![2]! * (m[1]![0]! * m[2]![1]! - m[1]![1]! * m[2]![0]!);
  const D = det(M);
  const col = (j: number) => M.map((fila, i) => fila.map((v, k) => (k === j ? y[i]! : v)));
  const a = det(col(0)) / D;
  const b = det(col(1)) / D;
  const c = det(col(2)) / D;
  let r = 0;
  for (let k = 0; k < n; k++) r += (x[k]! - (a * Math.cos(w * k) + b * Math.sin(w * k) + c)) ** 2;
  return { re: a, im: -b, media: c, resto: Math.sqrt(r / n) };
}

/** The frequency of a channel from its rising crossings of the middle (null: fewer than two periods). */
function frecuenciaDe(t: Traza): number | null {
  let min = 255;
  let max = 0;
  for (const m of t.muestras) {
    if (m < min) min = m;
    if (m > max) max = m;
  }
  if (max - min < 8) return null;
  const s = subidas(t.muestras, (max + min) / 2, Math.max(2, (max - min) / 8));
  if (s.length < 3) return null;
  return 1 / (((s[s.length - 1]! - s[0]!) / (s.length - 1)) * t.ajustes.periodoMuestra);
}

/** What a reference capture (no part: both channels on one signal) gives: CH2 by CH1 level, and CH2's gain against CH1. */
export interface Referencia {
  porNivel: Map<number, number>;
  ganancia: number;
  desplazamiento: number;
  /** The rms left of CH2 after its line on CH1 (V). */
  resto: number;
}

/** The levels of CH1 in a set of pairs: CH2's mean (all samples, going up, going down) and how many. */
interface Nivel {
  v1: number;
  suma: number;
  n: number;
  sumaSube: number;
  nSube: number;
  sumaBaja: number;
  nBaja: number;
}

function niveles(pares: readonly Par[]): Map<number, Nivel> {
  const m = new Map<number, Nivel>();
  for (const { ch1, ch2 } of pares) {
    const a = ch1.muestras;
    const b = ch2.muestras;
    const n = Math.min(a.length, b.length);
    for (let k = 0; k < n; k++) {
      const l = a[k]!;
      let x = m.get(l);
      if (!x) m.set(l, (x = { v1: voltiosDe(ch1.ajustes, 0, l), suma: 0, n: 0, sumaSube: 0, nSube: 0, sumaBaja: 0, nBaja: 0 }));
      const v2 = voltiosDe(ch2.ajustes, 1, b[k]!);
      x.suma += v2;
      x.n++;
      // (the sweep's way at this sample, from CH1 three samples either side)
      if (k >= 3 && k + 3 < n) {
        const d = a[k + 3]! - a[k - 3]!;
        if (d > 0) {
          x.sumaSube += v2;
          x.nSube++;
        } else if (d < 0) {
          x.sumaBaja += v2;
          x.nBaja++;
        }
      }
    }
  }
  return m;
}

/** CH1 takes at least ten levels in the pair (the generator sweeps). */
function barre(p: Par): boolean {
  return new Set(p.ch1.muestras).size >= 10;
}

/** The reference capture: refused (a sentence) when it is not one signal on both channels (over 0,1 V rms left). */
export function referencia(pares: readonly Par[]): Referencia | string {
  const validos = pares.filter((p) => barre(p) && !p.ch1.saturada && !p.ch2.saturada);
  if (!validos.length) return 'La captura de referencia no tiene pares en los que barra el generador.';
  let sx = 0, sy = 0, sxx = 0, sxy = 0, n = 0;
  for (const { ch1, ch2 } of validos)
    for (let k = 0; k < Math.min(ch1.muestras.length, ch2.muestras.length); k++) {
      const x = voltiosDe(ch1.ajustes, 0, ch1.muestras[k]!);
      const y = voltiosDe(ch2.ajustes, 1, ch2.muestras[k]!);
      sx += x;
      sy += y;
      sxx += x * x;
      sxy += x * y;
      n++;
    }
  const g = (n * sxy - sx * sy) / (n * sxx - sx * sx);
  const o = (sy - g * sx) / n;
  let r = 0;
  for (const { ch1, ch2 } of validos)
    for (let k = 0; k < Math.min(ch1.muestras.length, ch2.muestras.length); k++) {
      const x = voltiosDe(ch1.ajustes, 0, ch1.muestras[k]!);
      const y = voltiosDe(ch2.ajustes, 1, ch2.muestras[k]!);
      r += (y - (g * x + o)) ** 2;
    }
  const resto = Math.sqrt(r / n);
  if (resto > 0.1) return `La captura de referencia no es la misma señal en los dos canales (quedan ${coma(resto * 1000, 0)} mV eficaces de CH2 fuera de su recta sobre CH1, y con una buena quedan unos 35 mV): repítala sin pieza.`;
  const porNivel = new Map<number, number>();
  for (const [l, x] of niveles(validos)) if (x.n >= 8) porNivel.set(l, x.suma / x.n);
  return { porNivel, ganancia: g, desplazamiento: o, resto };
}

export interface OpcionesPieza {
  /** The series resistor (Ω) and its tolerance (fraction: 0,05 for a resistor only marked, 0,01 for one measured). */
  ohmios: number;
  tolerancia?: number;
  referencia?: Referencia | null;
}

/** The capacitor's best frequency (2πfRC = 1), rounded to one significant figure and kept in 1…50 000 Hz. */
export function frecuenciaAconsejada(R: number, C: number): number {
  const f = 1 / (2 * Math.PI * R * C);
  const e = 10 ** Math.floor(Math.log10(f));
  return Math.min(50_000, Math.max(1, Math.round(f / e) * e));
}

/** The time base (s/div, 1-2-5) that puts about five divisions to a period of `f`. */
export function baseAconsejada(f: number): number {
  const quiere = 1 / f / 5;
  let mejor = segundosPorDivision(0)!;
  for (let i = 0; i <= 32; i++) {
    const t = segundosPorDivision(i)!;
    if (Math.abs(Math.log(t / quiere)) < Math.abs(Math.log(mejor / quiere))) mejor = t;
  }
  return mejor;
}

/** A time base in words: «2 ms», «200 µs». */
export function textoBase(s: number): string {
  return s >= 1 ? `${coma(s, 0)} s` : s >= 1e-3 ? `${String(Number((s * 1e3).toPrecision(3))).replace('.', ',')} ms` : `${String(Number((s * 1e6).toPrecision(3))).replace('.', ',')} µs`;
}

/** The voltage across a knee at current `i`, read on the curve smoothed by three points; null when it does not reach it. */
export function voltiosA(curva: readonly [number, number][], i: number): number | null {
  // (points in CH1's order: each averaged with its two neighbours; the highest crossing of `i` read between two)
  const s = curva.map((_, k) => {
    const a = curva[Math.max(0, k - 1)]!;
    const b = curva[k]!;
    const c = curva[Math.min(curva.length - 1, k + 1)]!;
    return [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3] as [number, number];
  });
  for (let k = s.length - 1; k > 0; k--) {
    const [v0, i0] = s[k - 1]!;
    const [v1, i1] = s[k]!;
    if ((i0 - i) * (i1 - i) <= 0 && i1 !== i0) return v0 + ((i - i0) / (i1 - i0)) * (v1 - v0);
  }
  return null;
}

/** The family of a knee from its voltage at 1 mA (or at a lower current with 0,1 V per decade added to choose the row). */
function familiaDe(v: number, i: number): FamiliaCodo | null {
  const x = v + 0.1 * Math.log10(1e-3 / i);
  const k = FAMILIAS.findIndex((f) => x >= f.desde && x < f.hasta);
  return k < 0 ? null : (k as FamiliaCodo);
}

/** What the part is, from the pairs of its capture (component.md, «How it decides»). */
export function analizarPieza(paresTodos: readonly Par[], o: OpcionesPieza): Veredicto | string {
  const R = o.ohmios;
  if (!(R > 0)) return 'Diga el valor de la resistencia en serie.';
  if (!paresTodos.length) return 'La captura no tiene pares de los dos canales.';
  if (paresTodos.some((p) => p.ch1.saturada || p.ch2.saturada)) return 'Un registro toca los topes del osciloscopio: suba los voltios por división o baje la amplitud del generador.';
  if (paresTodos.some((p) => p.ch1.ajustes.canales[0].acoplamiento === 'CA' || p.ch2.ajustes.canales[1].acoplamiento === 'CA'))
    return 'Un canal está en acoplamiento AC: póngalos los dos en DC.';
  const pares = paresTodos.filter(barre);
  const descartados = paresTodos.length - pares.length;
  if (!pares.length) return 'CH1 no se mueve en ningún par: el generador no barre. Compruebe la pinza roja del generador, la sonda de CH1 y que la salida está encendida.';
  const ref = o.referencia ?? null;
  const tol = o.tolerancia ?? 0.05;
  // 1. the levels, and the loop
  const nv = niveles(pares);
  // (review, M7: a level counts with 8 samples or more each way, weighed by the fewer of the two, as in the method)
  let sumaLazo = 0;
  let pesoLazo = 0;
  for (const x of nv.values())
    if (x.nSube >= MINIMO_NIVEL && x.nBaja >= MINIMO_NIVEL) {
      const d = x.sumaSube / x.nSube - x.sumaBaja / x.nBaja;
      const w = Math.min(x.nSube, x.nBaja);
      sumaLazo += w * d * d;
      pesoLazo += w;
    }
  const lazo = pesoLazo ? Math.sqrt(sumaLazo / pesoLazo) : 0;
  const v1s = [...nv.values()].filter((x) => x.n >= 8).map((x) => x.v1);
  // one tone? its frequency from CH1, each pair fitted at it
  const f0 = pares.map((p) => frecuenciaDe(p.ch1)).filter((x): x is number => x !== null);
  const fMedia = f0.length ? f0.reduce((a, b) => a + b, 0) / f0.length : null;
  const ajustes = fMedia
    ? pares.map((p) => {
        const dt = p.ch1.ajustes.periodoMuestra;
        const v1 = Array.from(p.ch1.muestras, (m) => voltiosDe(p.ch1.ajustes, 0, m));
        const v2 = Array.from(p.ch2.muestras, (m) => voltiosDe(p.ch2.ajustes, 1, m));
        return { a: ajusteSeno(v1, fMedia, dt), b: ajusteSeno(v2, fMedia, dt) };
      })
    : [];
  const unTono = ajustes.length > 0 && ajustes.every(({ a }) => a.resto < 0.1 * Math.hypot(a.re, a.im));
  const medida: Medida = {
    pares: pares.length,
    descartados,
    lazo,
    generador: [Math.min(...v1s), Math.max(...v1s)],
    tono: unTono ? fMedia : null,
    conReferencia: !!ref,
    puntos: 0,
  };
  const base = (tipo: Veredicto['tipo'], lineas: string[], sinComprobar: string[] = []): Veredicto => ({ tipo, lineas, sinComprobar, medida });
  // (the reference's gain corrects CH2's phasor: the two channels do not read alike)
  const g = ref?.ganancia ?? 1;
  const w = 2 * Math.PI * (fMedia ?? FRECUENCIA_CURVA);

  // 1b. a part that keeps its mean voltage while the generator sweeps (review, M7, as the method decides it): its mean
  // over the generator's, less its swing (rms about the mean) over the generator's, over RETIENE; the part's voltage
  // in CH1's volts (with the reference, by its line)
  let mu = 0, mp = 0, vu = 0, vp = 0;
  for (const { ch1, ch2 } of pares) {
    const u = Array.from(ch1.muestras, (m) => voltiosDe(ch1.ajustes, 0, m));
    const q = Array.from(ch2.muestras, (m) => {
      const v2 = voltiosDe(ch2.ajustes, 1, m);
      return ref ? (v2 - ref.desplazamiento) / ref.ganancia : v2;
    });
    const n = Math.min(u.length, q.length);
    let su = 0, sp = 0;
    for (let k = 0; k < n; k++) (su += u[k]!), (sp += q[k]!);
    const au = su / n, ap = sp / n;
    let du = 0, dp = 0;
    for (let k = 0; k < n; k++) (du += (u[k]! - au) ** 2), (dp += (q[k]! - ap) ** 2);
    mu += au;
    mp += ap;
    vu += du / n;
    vp += dp / n;
  }
  const retiene = mu > 0 && vu > 0 && mp / mu - Math.sqrt(vp / vu) > RETIENE;
  // 2. a part that remembers
  if (lazo > 0.025 || retiene) {
    // (a sinusoid of the part under a count and a half is not measured: bounded. The generator's phasor over the
    // part's is 1 + jωRC for a capacitor alone, so |that| ≥ A1/A2 gives C ≥ √((A1/A2)² − 1)/(ωR))
    const a2 = unTono ? ajustes.reduce((s, { b }) => s + Math.hypot(b.re, b.im) / g, 0) / ajustes.length : null;
    if (unTono && a2 !== null && a2 < PLANA) {
      const a1 = Math.min(...ajustes.map(({ a }) => Math.hypot(a.re, a.im)));
      const alMenos = Math.sqrt(Math.max(0, (a1 / PLANA) ** 2 - 1)) / (w * R);
      return {
        ...base('retiene', [
          `La pieza retiene su tensión mientras el generador barre: un condensador de más de ${conPrefijo(alMenos, 'F')}, demasiado grande para leerlo a ${coma(fMedia!, 0)} Hz con ${conPrefijo(R, 'Ω')}, o algo que guarda carga.`,
          'Una frecuencia más baja o una resistencia en serie mayor lo ponen a su alcance.',
        ]),
        alMenos,
      };
    }
    if (!unTono) return base('memoria', ['La pieza recuerda (su tensión no es la misma al subir que al bajar el generador): almacena carga.', 'La señal del generador no es un solo tono: la aplicación no le da valor.']);
    const valores = ajustes.map(({ a, b }) => {
      const p2 = { re: b.re / g, im: b.im / g };
      const d = p2.re * p2.re + p2.im * p2.im;
      // H = V1 / V2
      return { re: (a.re * p2.re + a.im * p2.im) / d, im: (a.im * p2.re - a.re * p2.im) / d };
    });
    const im = valores.map((h) => h.im).sort((x, y) => x - y);
    if (im[Math.floor(im.length / 2)]! < 0)
      return base('adelanta', ['La tensión de la pieza va por delante de la del generador: no es un condensador (quizá una bobina). La aplicación no le da valor.'], ['Con una bobina no se ha probado.']);
    const cs = valores.map((h) => h.im / (w * R)).sort((x, y) => x - y);
    const C = cs.length % 2 ? cs[(cs.length - 1) / 2]! : (cs[cs.length / 2 - 1]! + cs[cs.length / 2]!) / 2;
    const reH = valores.reduce((s, h) => s + h.re, 0) / valores.length;
    const lineas = [`Un condensador de ${conPrefijo(C, 'F')} (de ${conPrefijo(cs[0]!, 'F')} a ${conPrefijo(cs[cs.length - 1]!, 'F')} entre los pares).`];
    const sinComprobar: string[] = [];
    let paralelo: number | undefined;
    // (review, I6: the method's threshold; under it the real electrolytic of 11-dic-2026 would be said to leak)
    if (reH - 1 > FUGA) {
      const rp = R / (reH - 1);
      // (CH2's own megohm is across the part too: taken off)
      paralelo = rp < ENTRADA_CH2 ? 1 / (1 / rp - 1 / ENTRADA_CH2) : undefined;
      if (paralelo !== undefined && paralelo < 200 * R) lineas.push(`Deja pasar corriente continua: como una resistencia de ${conPrefijo(paralelo, 'Ω')} en paralelo con él.`);
      else paralelo = undefined;
    }
    const x = w * R * C;
    let frecuenciaMejor: number | undefined;
    let baseMejor: number | undefined;
    if (x < 0.3 || x > 3) {
      frecuenciaMejor = frecuenciaAconsejada(R, C);
      baseMejor = baseAconsejada(frecuenciaMejor);
      lineas.push(`Se leería mejor cerca de ${frecuenciaMejor.toLocaleString('es-ES')} Hz, con ${textoBase(baseMejor)} por división.`);
      sinComprobar.push('La frecuencia aconsejada no se ha probado capturando a esa frecuencia.');
    }
    if (medida.generador[1] < 0.75 * AMPLITUD_CURVA) lineas.push(`El extremo del generador de la resistencia solo sube a ${coma(medida.generador[1], 2)} V: compruebe el generador y repita la captura.`);
    return { ...base('condensador', lineas, sinComprobar), faradios: C, desde: cs[0]!, hasta: cs[cs.length - 1]!, ...(paralelo !== undefined ? { paralelo } : {}), ...(frecuenciaMejor ? { frecuenciaMejor, baseMejor } : {}) };
  }
  // 3. the curve
  const curva: [number, number][] = [];
  const v1c: number[] = [];
  /** Each point's samples: its weight in the line (review, I3). */
  const pesos: number[] = [];
  for (const [l, x] of [...nv.entries()].sort((a, b) => a[0] - b[0])) {
    if (x.n < 8) continue;
    const v2 = x.suma / x.n;
    let caida: number;
    let parte = v2;
    if (ref) {
      const r = ref.porNivel.get(l);
      if (r === undefined) continue;
      // (review, I3: two readings of CH2, said in CH1's volts as the part's voltage is)
      caida = (r - v2) / ref.ganancia;
      // (the part's voltage read by CH2, said in CH1's volts by the reference's line of CH2 on CH1)
      parte = (v2 - ref.desplazamiento) / ref.ganancia;
    } else caida = x.v1 - v2;
    curva.push([parte, caida / R]);
    v1c.push(x.v1);
    pesos.push(x.n);
  }
  medida.puntos = curva.length;
  if (curva.length < 10) return 'La captura tiene muy pocos puntos de la curva: CH1 barre menos de diez niveles vistos ocho veces.';
  const v1min = Math.min(...v1c);
  const v1max = Math.max(...v1c);
  const arriba = curva.filter((_, k) => v1c[k]! >= v1min + 0.75 * (v1max - v1min));
  const caidaArriba = (arriba.reduce((s, p) => s + p[1], 0) / arriba.length) * R;
  const vArriba = arriba.reduce((s, p) => s + p[0], 0) / arriba.length;
  const umbral = ref ? 0.06 : 0.15;
  if (caidaArriba < umbral) {
    const alMenos = (R * vArriba) / umbral;
    return {
      ...base('abierto', [`No pasa corriente que se pueda ver: un circuito abierto (más de ${conPrefijo(alMenos, 'Ω')}), o un diodo puesto al revés: gire la pieza y capture otra vez.`]),
      alMenos,
    };
  }
  if (vArriba < 0.12) {
    const comoMucho = (R * 0.12) / caidaArriba;
    return { ...base('corto', [`Un cortocircuito (menos de ${conPrefijo(comoMucho, 'Ω')}).`], ['Una resistencia de 10 Ω, que es un corto para este montaje, no se ha capturado.']), comoMucho };
  }
  // a straight line through the points: the drop across R (I·R, volts) against the part's voltage, d = α + β·V; its
  // rms left in volts, and the part's voltage with the generator at 0 V (generator = V + d = 0: V = −α/(1 + β), as the
  // method of reference has it; review, I4: −α/β, the voltage at zero current, multiplies the channels' offset)
  // (total least squares: both are volts read by the oscilloscope, each with its own noise; the rms left is the
  // distance of the points to the line; each point weighed by its samples, review I3)
  const n = pesos.reduce((s, x) => s + x, 0);
  const mv = curva.reduce((s, p, k) => s + pesos[k]! * p[0], 0) / n;
  const md = curva.reduce((s, p, k) => s + pesos[k]! * p[1] * R, 0) / n;
  const cvv = curva.reduce((s, p, k) => s + pesos[k]! * (p[0] - mv) ** 2, 0);
  const cdd = curva.reduce((s, p, k) => s + pesos[k]! * (p[1] * R - md) ** 2, 0);
  const cvd = curva.reduce((s, p, k) => s + pesos[k]! * (p[0] - mv) * (p[1] * R - md), 0);
  const beta = cvd !== 0 ? (cdd - cvv + Math.sqrt((cdd - cvv) ** 2 + 4 * cvd * cvd)) / (2 * cvd) : 0;
  const alfa = md - beta * mv;
  const menor = (cvv + cdd - Math.sqrt((cvv - cdd) ** 2 + 4 * cvd * cvd)) / 2;
  const resto = Math.sqrt(Math.max(0, menor) / n);
  const cero = beta > 0 ? -alfa / (1 + beta) : Infinity;
  if (resto < 0.05 && Math.abs(cero) < 0.12 && beta > 0) {
    const sinEntrada = (x: number) => (x < ENTRADA_CH2 ? 1 / (1 / x - 1 / ENTRADA_CH2) : Infinity);
    // (the part's share of the generator's voltage, k = V / (V + d) = 1/(1 + β), and the ohms it means: R·k/(1 − k))
    const k = 1 / (1 + beta);
    const deK = (x: number, r: number) => sinEntrada((r * x) / (1 - x));
    const ohmios = deK(k, R);
    // (review, I5: its range around the line's own slope, as the method has it — k moved by 0,02 of the generator's
    // voltage, what the two channels may differ — and the series resistor's tolerance; the value is always inside)
    const lo = deK(Math.max(k - MARGEN_PENDIENTE, 1e-3), R * (1 - tol));
    const hi = deK(Math.min(k + MARGEN_PENDIENTE, 0.999), R * (1 + tol));
    if (!Number.isFinite(ohmios)) return { ...base('abierto', [`No pasa corriente que se pueda ver: un circuito abierto (más de ${conPrefijo(lo, 'Ω')}).`]), alMenos: lo };
    const e24 = Number.isFinite(hi) ? e24Entre(lo, hi, ohmios) : [];
    const lineas = [`Una resistencia de ${conPrefijo(ohmios, 'Ω')} (entre ${conPrefijo(lo, 'Ω')} y ${Number.isFinite(hi) ? conPrefijo(hi, 'Ω') : 'más'}).`];
    if (e24.length) lineas.push(`Valores de la serie E24 que caben: ${e24.map((x) => conPrefijo(x, 'Ω')).join(', ')}; el más cercano, ${conPrefijo(e24[0]!, 'Ω')}.`);
    lineas.push(`El margen cuenta la tolerancia de la resistencia en serie (± ${coma(tol * 100, 0)} %) y que los dos canales lean distinto hasta un 2 % de la tensión del generador.`);
    return { ...base('resistencia', lineas), ohmios, desde: lo, hasta: hi, e24 };
  }
  // a knee?
  const iMax = Math.max(...curva.map((p) => p[1]));
  const vMax = Math.max(...curva.map((p) => p[0]));
  let iMedio: number | null = null;
  const porV = [...curva].sort((x, y) => x[0] - y[0]);
  for (let k = 1; k < porV.length; k++) {
    const [va, ia] = porV[k - 1]!;
    const [vb, ib] = porV[k]!;
    if (va <= vMax / 2 && vb >= vMax / 2) {
      iMedio = vb === va ? ia : ia + ((vMax / 2 - va) / (vb - va)) * (ib - ia);
      break;
    }
  }
  if (iMedio === null || iMedio >= iMax / 5)
    return base('desconocida', ['La pieza no es una resistencia ni conduce con un codo: la aplicación no sabe decir qué es. Compruebe el montaje y capture otra vez.']);
  let amperios: number | null = null;
  let voltios: number | null = null;
  for (const i of [1e-3, 500e-6, 200e-6, 100e-6]) {
    const v = voltiosA(curva, i);
    if (v !== null && iMax >= i) {
      amperios = i;
      voltios = v;
      break;
    }
  }
  if (amperios === null || voltios === null)
    return base('desconocida', [`Conduce con un codo, pero la corriente no llega a 100 µA (como mucho ${corrienteTexto(iMax)}): use una resistencia en serie menor.`]);
  const familia = familiaDe(voltios, amperios);
  if (familia === null) return base('desconocida', [`Conduce con un codo a ${voltiosTexto(voltios)}, por debajo de lo que la aplicación sabe nombrar.`]);
  const fila = FAMILIAS[familia]!;
  const lineas = [
    `Conduce con un codo: ${fila.texto}. ${voltiosTexto(voltios)} a ${corrienteTexto(amperios)}${amperios < 1e-3 ? ` (la corriente no llega a 1 mA: como mucho ${corrienteTexto(iMax)})` : ''}.`,
  ];
  const sinComprobar = fila.sinComprobar ? [fila.sinComprobar] : [];
  let tamano: Veredicto['tamano'];
  if (familia === 1 && ref && amperios === 1e-3) {
    tamano = voltios >= 0.593 ? 'pequena' : voltios >= 0.532 ? 'mediana' : 'grande';
    lineas.push(
      tamano === 'pequena'
        ? 'Por su tamaño, como los diodos y transistores pequeños (1N4148, BC547B).'
        : tamano === 'mediana'
          ? 'Por su tamaño, como un rectificador de unos pocos amperios (1N5408).'
          : 'Por su tamaño, como un rectificador grande (6A6).',
    );
  }
  lineas.push('Si conduce en un sentido, gírela y capture otra vez: con las dos capturas la aplicación dice si es un diodo, un zener u otra cosa.');
  return { ...base('codo', lineas, sinComprobar), familia, voltios, amperios, ...(tamano ? { tamano } : {}), curva };
}

// ------------------------------------------------------------------ both ways round

export interface VeredictoDos {
  tipo: 'diodo' | 'zener' | 'codos' | 'resistencia' | 'abierto' | 'corto' | 'condensador' | 'dos';
  lineas: string[];
  sinComprobar: string[];
  /** A diode or a zener: which capture shows it conducting ('como-esta': the first; 'girada': the second). */
  sentido?: 'como-esta' | 'girada';
  familia?: FamiliaCodo;
  voltios?: number;
  /** A zener: the forward voltage of its junction. */
  directa?: number;
  ohmios?: number;
  faradios?: number;
  /** A capacitor that lets a steady current through one way only: which. */
  fuga?: 'como-esta' | 'girada';
  tamano?: Veredicto['tamano'];
}

/** Two captures of one part, the second turned round (component.md, `--reverse`). */
export function analizarDos(a: Veredicto, b: Veredicto): VeredictoDos {
  const sc = [...a.sinComprobar, ...b.sinComprobar].filter((x, k, v) => v.indexOf(x) === k);
  const t = (x: Veredicto) => x.tipo;
  if (t(a) === 'codo' && t(b) === 'abierto') return diodo(a, 'como-esta', sc);
  if (t(a) === 'abierto' && t(b) === 'codo') return diodo(b, 'girada', sc);
  if (t(a) === 'codo' && t(b) === 'codo') {
    const [si, otro, sentido] = a.familia === 1 && b.voltios! - a.voltios! >= 0.3 ? [a, b, 'girada' as const] : b.familia === 1 && a.voltios! - b.voltios! >= 0.3 ? [b, a, 'como-esta' as const] : [null, null, null];
    if (si && otro && sentido)
      return {
        tipo: 'zener',
        lineas: [`Un zener: una unión de silicio de ${voltiosTexto(si.voltios!)} en directa y ${voltiosTexto(otro.voltios!)} al revés (la tensión de zener la da ${sentido === 'girada' ? 'la pieza girada' : 'la pieza como está'}).`],
        sinComprobar: [...sc, 'El zener no se ha comprobado con piezas reales.'],
        sentido,
        voltios: otro.voltios!,
        directa: si.voltios!,
      };
    return { tipo: 'codos', lineas: ['Conduce con un codo en los dos sentidos: dos uniones enfrentadas.'], sinComprobar: sc };
  }
  // (review, M7: one value only when the two agree within 15 %, as the method has it)
  const concuerdan = (x: number, y: number) => Math.abs(x - y) <= CONCORDANCIA * Math.max(x, y);
  if (t(a) === 'resistencia' && t(b) === 'resistencia') {
    if (!concuerdan(a.ohmios!, b.ohmios!))
      return { tipo: 'dos', lineas: [`Conduce en los dos sentidos como una resistencia, pero no lo mismo: ${conPrefijo(a.ohmios!, 'Ω')} como está y ${conPrefijo(b.ohmios!, 'Ω')} girada.`], sinComprobar: sc };
    const ohmios = (a.ohmios! + b.ohmios!) / 2;
    return { tipo: 'resistencia', lineas: [`Una resistencia de ${conPrefijo(ohmios, 'Ω')} en los dos sentidos (${conPrefijo(a.ohmios!, 'Ω')} como está y ${conPrefijo(b.ohmios!, 'Ω')} girada).`], sinComprobar: sc, ohmios };
  }
  if (t(a) === 'abierto' && t(b) === 'abierto') return { tipo: 'abierto', lineas: ['No pasa corriente en ningún sentido: un circuito abierto. No es un diodo puesto al revés.'], sinComprobar: sc };
  if (t(a) === 'corto' && t(b) === 'corto') return { tipo: 'corto', lineas: ['Un cortocircuito en los dos sentidos.'], sinComprobar: sc };
  if (t(a) === 'condensador' && t(b) === 'condensador') {
    if (!concuerdan(a.faradios!, b.faradios!))
      return { tipo: 'dos', lineas: [`Se lee como un condensador en los dos sentidos, pero no el mismo valor: ${conPrefijo(a.faradios!, 'F')} como está y ${conPrefijo(b.faradios!, 'F')} girado. Repita las capturas.`], sinComprobar: sc };
    const faradios = (a.faradios! + b.faradios!) / 2;
    const lineas = [`Un condensador de ${conPrefijo(faradios, 'F')} (${conPrefijo(a.faradios!, 'F')} como está y ${conPrefijo(b.faradios!, 'F')} girado).`];
    const fa = a.paralelo !== undefined;
    const fb = b.paralelo !== undefined;
    if (fa !== fb) {
      lineas.push(`Deja pasar corriente continua en un solo sentido (${fa ? 'como está' : 'girado'}): tiene polaridad; el negativo de un electrolítico va a la masa del generador.`);
      return { tipo: 'condensador', lineas, sinComprobar: sc, faradios, fuga: fa ? 'como-esta' : 'girada' };
    }
    return { tipo: 'condensador', lineas, sinComprobar: sc, faradios };
  }
  return { tipo: 'dos', lineas: [`Como está: ${a.lineas[0] ?? ''}`, `Girada: ${b.lineas[0] ?? ''}`], sinComprobar: sc };
}

function diodo(c: Veredicto, sentido: 'como-esta' | 'girada', sc: string[]): VeredictoDos {
  const fila = FAMILIAS[c.familia!]!;
  return {
    tipo: 'diodo',
    lineas: [
      `Conduce en un solo sentido: un diodo (${fila.texto}), ${voltiosTexto(c.voltios!)} a ${corrienteTexto(c.amperios!)}. Conduce ${sentido === 'como-esta' ? 'como está: su ánodo en el lado de la resistencia' : 'girado: su ánodo en el lado de la masa del generador tal como lo puso primero'}.`,
      ...(c.tamano ? [c.lineas.find((l) => l.startsWith('Por su tamaño')) ?? ''] : []),
    ],
    sinComprobar: sc,
    sentido,
    familia: c.familia!,
    voltios: c.voltios!,
    ...(c.tamano ? { tamano: c.tamano } : {}),
  };
}

// ------------------------------------------------------------------ three legs

/** The six ways of a part of three legs: the first digit on the resistor's side, the second on the generator's ground. */
export const MANERAS = ['12', '21', '13', '31', '23', '32'] as const;
export type Manera = (typeof MANERAS)[number];

export interface VeredictoTres {
  tipo: 'npn' | 'pnp' | 'union' | 'desconocida';
  lineas: string[];
  sinComprobar: string[];
  base?: string;
  darlington?: boolean;
  colector?: string | null;
  emisor?: string | null;
  /** The two junctions' voltages, keyed by the leg that is not the base, at the current each was read. */
  voltios?: Record<string, number>;
  amperios?: Record<string, number>;
  /** A junction alone: the leg that conducts to neither (may make no contact). */
  tercera?: string;
}

/** What BC337, BC327, BD139 and BD140 leave unchecked (owner's note of 11-dic-2026, §5). */
export const TRANSISTORES_SIN_CAPTURA = 'Comprobado en banco con BC547B, BC557B, BC517 y BC516; BC337, BC327, BD139 y BD140 no se han capturado.';

/** A part of three legs from its six captures (component.md, «A part of three legs»). No gain is given. */
export function analizarTres(v: Readonly<Record<Manera, Veredicto>>): VeredictoTres {
  const sc = [TRANSISTORES_SIN_CAPTURA];
  const resistencia = MANERAS.find((m) => v[m].tipo === 'resistencia');
  if (resistencia) return { tipo: 'desconocida', lineas: [`Entre las patas ${resistencia[0]} y ${resistencia[1]} se lee una resistencia: no es un transistor bipolar.`], sinComprobar: sc };
  const codos = MANERAS.filter((m) => v[m].tipo === 'codo');
  const resto = MANERAS.filter((m) => !codos.includes(m));
  if (!codos.length) return { tipo: 'desconocida', lineas: ['No conduce entre ninguna pareja de patas: compruebe que las tres hacen contacto.'], sinComprobar: sc };
  if (codos.length === 1) {
    const m = codos[0]!;
    const tercera = ['1', '2', '3'].find((x) => !m.includes(x))!;
    const sola = MANERAS.filter((x) => x.includes(tercera)).every((x) => v[x].tipo === 'abierto');
    if (sola && resto.every((x) => v[x].tipo === 'abierto'))
      return {
        tipo: 'union',
        lineas: [`Una sola unión, de la pata ${m[0]} a la pata ${m[1]} (${voltiosTexto(v[m].voltios!)} a ${corrienteTexto(v[m].amperios!)}); la pata ${tercera} no conduce con ninguna: quizá no hace contacto. Vuelva a ponerla y capture otra vez.`],
        sinComprobar: sc,
        tercera,
      };
  }
  if (codos.length !== 2 || !resto.every((x) => v[x].tipo === 'abierto'))
    return { tipo: 'desconocida', lineas: ['No son dos uniones con una pata en común y nada más: no es un transistor bipolar que la aplicación sepa leer.'], sinComprobar: sc };
  const [m1, m2] = codos as [Manera, Manera];
  let base: string;
  let tipo: 'npn' | 'pnp';
  if (m1[0] === m2[0]) [base, tipo] = [m1[0]!, 'npn'];
  else if (m1[1] === m2[1]) [base, tipo] = [m1[1]!, 'pnp'];
  else return { tipo: 'desconocida', lineas: ['No son dos uniones con una pata en común: no es un transistor bipolar que la aplicación sepa leer.'], sinComprobar: sc };
  const otra = (m: Manera) => (m[0] === base ? m[1]! : m[0]!);
  const [a, b] = [v[m1], v[m2]];
  const voltios: Record<string, number> = { [otra(m1)]: a.voltios!, [otra(m2)]: b.voltios! };
  const amperios: Record<string, number> = { [otra(m1)]: a.amperios!, [otra(m2)]: b.amperios! };
  const nombre = tipo === 'npn' ? 'NPN' : 'PNP';
  // a Darlington: two junctions in series on one side (the third row) and one on the other: the first is the emitter's
  const dar = (a.familia === 2 && b.familia === 1) || (a.familia === 1 && b.familia === 2);
  if (dar) {
    const emisor = a.familia === 2 ? otra(m1) : otra(m2);
    const colector = a.familia === 2 ? otra(m2) : otra(m1);
    return {
      tipo,
      lineas: [`Un transistor ${nombre} Darlington: base en la pata ${base}, colector en la pata ${colector}, emisor en la pata ${emisor}.`, ...uniones(tipo, base, voltios, amperios)],
      sinComprobar: sc,
      base,
      darlington: true,
      colector,
      emisor,
      voltios,
      amperios,
    };
  }
  // the collector: the larger junction reads a little lower at one current; named only from 15 mV
  let colector: string | null = null;
  let emisor: string | null = null;
  const comun = [1e-3, 500e-6, 200e-6, 100e-6].find((i) => voltiosA(a.curva ?? [], i) !== null && voltiosA(b.curva ?? [], i) !== null && Math.max(...(a.curva ?? []).map((p) => p[1])) >= i && Math.max(...(b.curva ?? []).map((p) => p[1])) >= i);
  let lineaColector = 'Cuál es el colector no se sabe: sus dos uniones no se diferencian lo bastante (hacen falta 15 mV a la misma corriente).';
  if (comun !== undefined) {
    const va = voltiosA(a.curva!, comun)!;
    const vb = voltiosA(b.curva!, comun)!;
    const d = Math.abs(va - vb);
    if (d >= 0.015) {
      colector = va < vb ? otra(m1) : otra(m2);
      emisor = va < vb ? otra(m2) : otra(m1);
      lineaColector = `Colector en la pata ${colector} y emisor en la pata ${emisor}: su unión es ${coma(d * 1000, 0)} mV más baja a ${corrienteTexto(comun)}.`;
    } else lineaColector = `Cuál es el colector no se sabe: sus dos uniones se diferencian ${coma(d * 1000, 0)} mV a ${corrienteTexto(comun)} y hacen falta 15 mV (dos capturas de una misma unión han llegado a diferir 11 mV).`;
  }
  return {
    tipo,
    lineas: [`Un transistor ${nombre}: base en la pata ${base}.`, lineaColector, ...uniones(tipo, base, voltios, amperios)],
    sinComprobar: sc,
    base,
    darlington: false,
    colector,
    emisor,
    voltios,
    amperios,
  };
}

function uniones(tipo: 'npn' | 'pnp', base: string, voltios: Record<string, number>, amperios: Record<string, number>): string[] {
  return Object.keys(voltios)
    .sort()
    .map((p) => `Unión de la base ${tipo === 'npn' ? 'a' : 'desde'} la pata ${p}: ${voltiosTexto(voltios[p]!)} a ${corrienteTexto(amperios[p]!)}.`)
    .concat(base ? ['La ganancia no se mide con este montaje.'] : []);
}
