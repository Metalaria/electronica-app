// Practice 1 of appendix M: the frequency response of a circuit from one capture.
//
// The generator plays seven tones at once from its table (order 0x04, lib/fnirsi-real/ondas.ts), the oscilloscope
// records the circuit's input (CH1) and output (CH2), and each tone is fitted in both channels. The method is the one
// the owner documented for his tool (Metalaria/fnirsi-2c53t-link, docs/response.md); this is the app's own code:
//   - in each pair of records a mean and a sinusoid at every tone are fitted by least squares to the 1023 samples of
//     CH1, the fundamental being let move by up to half a percent to where least is left over; the same frequencies
//     are then fitted to CH2. The answer at a tone is CH2's amplitude over CH1's, as a complex number;
//   - a reference capture, both probes on one point, gives the channels' own difference at each tone (the mean ratio
//     over its pairs), which is divided out;
//   - a resistor and a capacitor to ground: the capacitor is fitted to the corrected ratios, as an ideal one and with
//     a loss tangent.
// What it refuses, as the owner's tool does: records shorter than one period (it says which time base it takes), a
// fundamental at the edge of the ±0.5 % search (it says whether the real one is higher or lower), tones that leave
// more than half of CH1 unexplained (17 to 19 % is left with the right ones: the table's steps), a clipped record, a
// reference taken at another time base. And one of the app's: a capture without pairs of both channels.
//
// Facts of the owner's unit used here (one unit, 1-dic-2026): set to 1 Hz with its «USB Wave» entry the generator
// plays 2.2035 Hz (2.2020 to 2.2045 Hz in 24 records); at 2, 3 and 5 Hz it plays what is set. The square wave of the
// factory list at 1 Hz was not measured. 2.5 (owner, 3-dic): that is FNIRSI's factory firmware; with the owner's
// link image built with --generator-1hz, 1 Hz set with the keys plays 1.0000 Hz (1.00005 and 1.00002 Hz in two
// logs of a Brymen, 2-dic-2026). The app cannot know which one an instrument carries, so at 1 Hz the reader says it
// (fundamentalDeAjuste); a frequency set from the app with order 0x05 needs nothing of this: the link answers with the
// divider, and the frequency it makes is the one fitted. Plain TypeScript: it runs in Node too.

import { formaOnda, type Armonico } from '../fnirsi-real/ondas.ts';
import { voltios, type Traza } from '../fnirsi-real/osciloscopio.ts';
import { formatoCorto, formatoSI } from '../../componentes/grafica/formato.ts';
import {
  RechazoBanco,
  complejo,
  dividir,
  faseGrados,
  media,
  minimoDorado,
  modulo,
  num,
  resolver,
  type Complejo,
} from './comun-b.ts';

/** The owner's odd tones (multiples of the generator's frequency) and their phases in degrees (1-dic-2026). */
export const TONOS_IMPARES = [1, 3, 5, 7, 11, 15, 21] as const;
export const FASES_TONOS = [0, -165, -100, -175, -55, 60, 10] as const;
export const ARMONICOS_TONOS: Armonico[] = TONOS_IMPARES.map((orden, k) => ({ orden, nivel: 1, fase: FASES_TONOS[k]! }));
/** The line of the owner's tool that writes the same table. */
export const LINEA_TONOS = '1:1:0,3:1:-165,5:1:-100,7:1:-175,11:1:-55,15:1:60,21:1:10';
/** The 100 samples (0 to 4094) the app sends to the generator's table. */
export function tablaTonos(): number[] {
  return formaOnda('armonicos', 50, ARMONICOS_TONOS);
}

/** How far the fundamental may move from the frequency given (±0.5 %). */
export const BUSQUEDA = 0.005;
/** Tones that leave more than this fraction of CH1's rms unexplained are not the ones played. */
export const MAXIMO_SIN_EXPLICAR = 0.5;
/** What the owner's generator plays when set to 1 Hz with «USB Wave» (mean of 24 records, 1-dic-2026). */
export const FRECUENCIA_REAL_1HZ = 2.2035;

/** 2.5: what an instrument set to 1 Hz with its keys carries: FNIRSI's factory firmware, or the owner's link image built with --generator-1hz. */
export type Firmware1Hz = 'fabrica' | 'generador-1hz';

/**
 * 2.5: the advice at 1 Hz, both cases (owner, 3-dic). The author's figures are `{id}` of the shared file
 * (referencia.ts conCifras fills them; a part in `[[…]]` is left out while the file lacks one).
 */
export const AVISO_1HZ =
  'Puesto en 1 Hz con las teclas, el generador no da lo mismo con un firmware que con otro, y la aplicación no puede saber cuál lleva su FNIRSI: con el firmware de fábrica no da 1 Hz[[: el del autor reproduce {generador_1hz} con la entrada «USB Wave» (de {generador_1hz_intervalo} en {generador_1hz_registros} registros)]]; con la imagen del enlace hecha con la opción --generator-1hz, da 1 Hz[[ ({generador_1hz_imagen} en el del autor, medido con un Brymen)]]. Un solo ejemplar. Diga abajo cuál lleva el suyo, o ponga la frecuencia con el enlace (parche 7): entonces la aplicación sabe la que da.';

/**
 * The frequency to fit for a setting of the generator, and what to tell the reader about it. 2.5: at 1 Hz it takes
 * what the instrument carries (`firmware`; null: the reader has not said, and there is no frequency to fit), and a
 * frequency set from the app (`real`, from the link's divider) is fitted as it is.
 */
export function fundamentalDeAjuste(puesta: number, firmware: Firmware1Hz | null = null, real: number | null = null): { f0: number; aviso: string | null } {
  if (real !== null && Number.isFinite(real) && real > 0) return { f0: real, aviso: null };
  if (puesta === 1) return { f0: firmware === 'fabrica' ? FRECUENCIA_REAL_1HZ : firmware === 'generador-1hz' ? 1 : NaN, aviso: AVISO_1HZ };
  return { f0: puesta, aviso: null };
}

// ------------------------------------------------------------------ the fit

export interface AjusteTonos {
  media: number;
  /** Complex amplitude of each tone (v = Re(A·e^{jωt})), in the order given. */
  amplitudes: Complejo[];
  /** Rms of what the fit leaves, volts. */
  resto: number;
  /** That over the rms of the record about its mean (0 to 1). */
  sinExplicar: number;
}

/**
 * Mean and one sinusoid per tone, by least squares, on samples `v` (volts) taken every `periodo` seconds, the tones
 * being `ordenes` times `f0`. Refused when there are fewer samples than unknowns.
 */
export function ajustarTonos(v: ArrayLike<number>, periodo: number, f0: number, ordenes: readonly number[]): AjusteTonos {
  const n = v.length;
  const m = 1 + 2 * ordenes.length;
  if (n < m) throw new RechazoBanco('pocas-muestras', `Hay ${n} muestras para ${m} incógnitas: el registro es demasiado corto para ajustar los tonos.`);
  const ata = new Float64Array(m * m);
  const atb = new Float64Array(m);
  const fila = new Float64Array(m);
  const w = ordenes.map((k) => 2 * Math.PI * k * f0 * periodo);
  let suma = 0;
  for (let i = 0; i < n; i++) {
    fila[0] = 1;
    for (let k = 0; k < w.length; k++) {
      fila[1 + 2 * k] = Math.cos(w[k]! * i);
      fila[2 + 2 * k] = Math.sin(w[k]! * i);
    }
    const y = v[i]!;
    suma += y;
    for (let a = 0; a < m; a++) {
      const fa = fila[a]!;
      atb[a] = atb[a]! + fa * y;
      for (let b = a; b < m; b++) ata[a * m + b] = ata[a * m + b]! + fa * fila[b]!;
    }
  }
  for (let a = 0; a < m; a++) for (let b = 0; b < a; b++) ata[a * m + b] = ata[b * m + a]!;
  const x = resolver(ata, atb, m);
  if (!x) throw new RechazoBanco('pocas-muestras', 'Los tonos no se pueden separar con este registro: es demasiado corto.');
  const promedio = suma / n;
  let resto2 = 0;
  let ac2 = 0;
  for (let i = 0; i < n; i++) {
    let p = x[0]!;
    for (let k = 0; k < w.length; k++) p += x[1 + 2 * k]! * Math.cos(w[k]! * i) + x[2 + 2 * k]! * Math.sin(w[k]! * i);
    const y = v[i]!;
    resto2 += (y - p) ** 2;
    ac2 += (y - promedio) ** 2;
  }
  const resto = Math.sqrt(resto2 / n);
  const ac = Math.sqrt(ac2 / n);
  return {
    media: x[0]!,
    amplitudes: ordenes.map((_, k) => complejo(x[1 + 2 * k]!, -x[2 + 2 * k]!)),
    resto,
    sinExplicar: ac > 0 ? resto / ac : 1,
  };
}

/** Points of the coarse search across ±0.5 %. */
const REJILLA = 41;

/**
 * The fundamental within ±0.5 % of `f0` that leaves least of `v` unexplained. Refused when the best one is at the
 * edge of the search, saying whether the real one is higher or lower.
 */
export function afinarFundamental(v: ArrayLike<number>, periodo: number, f0: number, ordenes: readonly number[]): number {
  const desde = f0 * (1 - BUSQUEDA);
  const paso = (2 * BUSQUEDA * f0) / (REJILLA - 1);
  const resto = (f: number) => ajustarTonos(v, periodo, f, ordenes).resto;
  let mejor = 0;
  let valor = Infinity;
  for (let k = 0; k < REJILLA; k++) {
    const r = resto(desde + k * paso);
    if (r < valor) {
      valor = r;
      mejor = k;
    }
  }
  if (mejor === 0 || mejor === REJILLA - 1)
    throw new RechazoBanco(
      'borde',
      `La fundamental no está a menos del 0,5 % de ${formatoSI(f0, 'Hz', 5)}: es más ${mejor === 0 ? 'baja' : 'alta'}. Compruebe la frecuencia puesta en el generador${
        (f0 > 0.99 && f0 < 1.01) || Math.abs(f0 - FRECUENCIA_REAL_1HZ) < 0.02
          ? ` (puesto en 1 Hz con las teclas, el firmware de fábrica da ${formatoSI(FRECUENCIA_REAL_1HZ, 'Hz', 5)} y la imagen hecha con --generator-1hz, 1 Hz: compruebe cuál ha elegido)`
          : ''
      }.`,
    );
  return minimoDorado(resto, desde + (mejor - 1) * paso, desde + (mejor + 1) * paso, 40);
}

// ------------------------------------------------------------------ pairs of records

export interface ParRegistros {
  ch1: Traza;
  ch2: Traza;
}

/** Most milliseconds between the CH1 and the CH2 record of one acquisition (the owner's: 1 or 2 ms). */
const SEPARACION_PAR_MS = 50;

/**
 * Pairs of the two channels' records, in the order of the instrument's clock: each CH1 record with the CH2 record
 * of the same acquisition (its tick within a few milliseconds). Records without a partner are left out.
 */
export function emparejar(trazas: readonly Traza[]): ParRegistros[] {
  const unos = trazas.filter((t) => t.canal === 0).sort((a, b) => a.tick - b.tick);
  const dos = trazas.filter((t) => t.canal === 1).sort((a, b) => a.tick - b.tick);
  const usados = new Set<Traza>();
  const pares: ParRegistros[] = [];
  for (const ch1 of unos) {
    const ch2 = dos.find((t) => !usados.has(t) && Math.abs(t.tick - ch1.tick) <= SEPARACION_PAR_MS);
    if (!ch2) continue;
    usados.add(ch2);
    pares.push({ ch1, ch2 });
  }
  return pares;
}

/** A record in volts. */
export function enVoltios(t: Traza): Float64Array {
  return Float64Array.from(t.muestras, (m) => voltios(t, m));
}

function duracion(t: Traza): number {
  return t.muestras.length * t.ajustes.periodoMuestra;
}

/** Refuses what cannot be fitted: no pairs, a clipped record, records shorter than one period of `f0`. */
export function comprobarPares(pares: readonly ParRegistros[], f0: number, que: string): void {
  if (!pares.length)
    throw new RechazoBanco('sin-pares', `En ${que} no hay parejas de registros de los dos canales: encienda CH1 y CH2 y deje el osciloscopio en marcha.`);
  for (const p of pares)
    for (const t of [p.ch1, p.ch2])
      if (t.saturada)
        throw new RechazoBanco(
          'recortado',
          `En ${que} un registro de CH${t.canal + 1} toca el tope del convertidor: la señal no cabe y está recortada. Suba los voltios por división o centre la traza.`,
        );
  const t = pares[0]!.ch1;
  const dura = duracion(t);
  if (dura * f0 < 1) {
    const hace = (1 / f0 / t.muestras.length) * 25;
    throw new RechazoBanco(
      'corto',
      `En ${que} cada registro dura ${formatoSI(dura, 's', 3)} y un periodo de ${formatoSI(f0, 'Hz', 5)} dura ${formatoSI(1 / f0, 's', 3)}: hace falta una base de tiempos de ${formatoSI(hace, 's', 3)} por división o más lenta.`,
    );
  }
}

export interface RazonesPar {
  /** The fundamental found in CH1. */
  f0: number;
  /** CH2 over CH1 at each tone. */
  h: Complejo[];
  /** What the tones leave of CH1 (0 to 1). */
  sinExplicar: number;
  /** The tones' amplitudes in CH2, volts. */
  amplitudCh2: number[];
}

/** One pair: the fundamental found in CH1, then CH2 over CH1 at each tone. */
export function razonesPar(par: ParRegistros, f0: number, ordenes: readonly number[]): RazonesPar {
  const v1 = enVoltios(par.ch1);
  const v2 = enVoltios(par.ch2);
  const periodo = par.ch1.ajustes.periodoMuestra;
  const f = afinarFundamental(v1, periodo, f0, ordenes);
  const a1 = ajustarTonos(v1, periodo, f, ordenes);
  if (a1.sinExplicar > MAXIMO_SIN_EXPLICAR)
    throw new RechazoBanco(
      'sin-explicar',
      `Los tonos dejan sin explicar el ${Math.round(a1.sinExplicar * 100)} % de CH1 (con los tonos impares que envía la aplicación queda del 17 al 19 %, por los escalones de la tabla): el generador no está reproduciendo esa tabla, o su frecuencia no es la indicada. Compruebe que está en «USB Wave».`,
    );
  const a2 = ajustarTonos(v2, periodo, f, ordenes);
  return { f0: f, h: a1.amplitudes.map((a, k) => dividir(a2.amplitudes[k]!, a)), sinExplicar: a1.sinExplicar, amplitudCh2: a2.amplitudes.map(modulo) };
}

// ------------------------------------------------------------------ the response

export interface TonoMedido {
  orden: number;
  /** Hz: the order times the mean fundamental found. */
  frecuencia: number;
  /** The corrected ratio (mean over the pairs, divided by the reference's mean). */
  h: Complejo;
  ganancia: number;
  /** Degrees. */
  fase: number;
  /** Lowest and highest gain of a single pair, corrected. */
  gananciaMin: number;
  gananciaMax: number;
  /** Mean amplitude of the tone in CH2, volts. */
  amplitudCh2: number;
}

export interface Respuesta {
  tonos: TonoMedido[];
  pares: number;
  paresReferencia: number;
  /** The fundamentals found in CH1 (measurement), Hz. */
  fundamentales: number[];
  /** What the tones left of CH1, lowest and highest (0 to 1). */
  sinExplicar: [number, number];
  /** Tones of the table's images that fall on a measured tone (none with the odd tones). */
  imagenes: ImagenTabla[];
  /** Seconds per sample and per division of the measurement. */
  periodoMuestra: number;
  tiempoDiv: number;
}

/**
 * The response from the measurement's pairs and, if given, the reference's (both probes on one point). `f0` is the
 * frequency the generator plays (fundamentalDeAjuste: at 1 Hz, by what the instrument carries).
 */
export function calcularRespuesta(
  medida: readonly ParRegistros[],
  referencia: readonly ParRegistros[] | null,
  f0: number,
  ordenes: readonly number[] = TONOS_IMPARES,
): Respuesta {
  comprobarPares(medida, f0, 'la medida');
  let base: Complejo[] | null = null;
  let paresReferencia = 0;
  if (referencia) {
    comprobarPares(referencia, f0, 'la referencia');
    const pm = medida[0]!.ch1.ajustes;
    const pr = referencia[0]!.ch1.ajustes;
    if (Math.abs(pm.periodoMuestra - pr.periodoMuestra) > 1e-12)
      throw new RechazoBanco(
        'base-distinta',
        `La referencia se tomó a ${formatoCorto(pr.tiempoDiv, 's')} por división y la medida a ${formatoCorto(pm.tiempoDiv, 's')}: repita la referencia con la misma base de tiempos.`,
      );
    const r = referencia.map((p) => razonesPar(p, f0, ordenes));
    base = ordenes.map((_, k) => media(r.map((x) => x.h[k]!)));
    paresReferencia = r.length;
  }
  const r = medida.map((p) => razonesPar(p, f0, ordenes));
  const fundamentales = r.map((x) => x.f0);
  const fMedia = fundamentales.reduce((s, x) => s + x, 0) / fundamentales.length;
  const tonos = ordenes.map((orden, k): TonoMedido => {
    const una = r.map((x) => (base ? dividir(x.h[k]!, base[k]!) : x.h[k]!));
    const h = base ? dividir(media(r.map((x) => x.h[k]!)), base[k]!) : media(una);
    const g = una.map(modulo);
    return {
      orden,
      frecuencia: orden * fMedia,
      h,
      ganancia: modulo(h),
      fase: faseGrados(h),
      gananciaMin: Math.min(...g),
      gananciaMax: Math.max(...g),
      amplitudCh2: r.reduce((s, x) => s + x.amplitudCh2[k]!, 0) / r.length,
    };
  });
  const se = r.map((x) => x.sinExplicar);
  const aj = medida[0]!.ch1.ajustes;
  return {
    tonos,
    pares: r.length,
    paresReferencia,
    fundamentales,
    sinExplicar: [Math.min(...se), Math.max(...se)],
    imagenes: imagenesTabla(ordenes, fMedia, aj.periodoMuestra, medida[0]!.ch1.muestras.length),
    periodoMuestra: aj.periodoMuestra,
    tiempoDiv: aj.tiempoDiv,
  };
}

// ------------------------------------------------------------------ the table's images

export interface ImagenTabla {
  /** The tone whose image it is, and the measured tone it lands on. */
  de: number;
  sobre: number;
}

/**
 * A table of 100 steps a period puts an image of tone k at 100·m − k and 100·m + k times the fundamental; sampled
 * every `periodo` seconds they fold down. The images that land on another measured tone (within half a frequency
 * bin of a record of `n` samples); one that lands on the tone it comes from is not another tone and is not listed.
 * With odd tones they land on even ones: never on a measured tone.
 */
export function imagenesTabla(ordenes: readonly number[], f0: number, periodo: number, n = 1023): ImagenTabla[] {
  const fs = 1 / periodo;
  const bin = 1 / (n * periodo);
  const v: ImagenTabla[] = [];
  for (const k of ordenes)
    for (let m = 1; m <= 8; m++)
      for (const s of [-1, 1]) {
        const f = (100 * m + s * k) * f0;
        let a = f % fs;
        if (a > fs / 2) a = fs - a;
        for (const j of ordenes)
          if (j !== k && Math.abs(a - j * f0) < bin / 2 && !v.some((x) => x.de === k && x.sobre === j)) v.push({ de: k, sobre: j });
      }
  return v;
}

// ------------------------------------------------------------------ a resistor and a capacitor

/** The ratio of a series resistor and a capacitor to ground (with a loss tangent `tan`), at `f` Hz. */
export function pasoBajo(f: number, ohmios: number, faradios: number, tan = 0): Complejo {
  // 1 / (1 + jωRC(1 − j·tan)) = 1 / (1 + ωRC·tan + jωRC)
  const x = 2 * Math.PI * f * ohmios * faradios;
  return dividir(complejo(1), complejo(1 + x * tan, x));
}

export interface AjusteCondensador {
  faradios: number;
  tan: number;
  /** Rms of the difference over the complex ratios. */
  rms: number;
}

function rmsPasoBajo(fs: readonly number[], h: readonly Complejo[], ohmios: number, c: number, tan: number): number {
  let s = 0;
  for (let k = 0; k < fs.length; k++) {
    const p = pasoBajo(fs[k]!, ohmios, c, tan);
    s += (h[k]!.re - p.re) ** 2 + (h[k]!.im - p.im) ** 2;
  }
  return Math.sqrt(s / fs.length);
}

function mediana(v: number[]): number {
  const s = [...v].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/**
 * The capacitor of a series resistor `ohmios` and a capacitor to ground that best gives the ratios `h` at the
 * frequencies `fs`: as an ideal capacitor, and with a loss tangent (0 to 1).
 */
export function ajustarCondensador(fs: readonly number[], h: readonly Complejo[], ohmios: number): { ideal: AjusteCondensador; conPerdidas: AjusteCondensador } {
  if (!(ohmios > 0)) throw new RechazoBanco('resistencia', 'Escriba el valor de la resistencia, en ohmios, medido con el multímetro.');
  // (a first guess from each tone: 1/H − 1 = ωRC·tan + jωRC)
  const c0 = mediana(
    fs.map((f, k) => {
      const z = dividir(complejo(1), h[k]!);
      return (z.im / (2 * Math.PI * f * ohmios)) || 1e-9;
    }).map((c) => Math.abs(c)),
  );
  const lc0 = Math.log(c0 > 0 ? c0 : 1e-9);
  const mejorC = (tan: number) => Math.exp(minimoDorado((lc) => rmsPasoBajo(fs, h, ohmios, Math.exp(lc), tan), lc0 - 2.5, lc0 + 2.5, 70));
  const ci = mejorC(0);
  const ideal = { faradios: ci, tan: 0, rms: rmsPasoBajo(fs, h, ohmios, ci, 0) };
  const tan = minimoDorado((t) => {
    const c = mejorC(t);
    return rmsPasoBajo(fs, h, ohmios, c, t);
  }, 0, 1, 50);
  const cp = mejorC(tan);
  return { ideal, conPerdidas: { faradios: cp, tan, rms: rmsPasoBajo(fs, h, ohmios, cp, tan) } };
}

/** «0,564» and «−54,6°» as the owner's tables give them. */
export function textoGanancia(g: number): string {
  return num(g, 3);
}
export function textoFase(f: number): string {
  return `${num(f, 1)}°`;
}
