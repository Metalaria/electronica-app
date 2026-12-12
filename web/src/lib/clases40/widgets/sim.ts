// 4.0 (app40b): the in-app SPICE simulation of a class's circuit — a schematic of the lessons 1.1 (GUIA §5.4,
// lib/leccion11/esquemas/<nombre>/esquema.ts: its pieces, its netlist, its observables) with the model's values, run on
// the app's own WebAssembly ngspice (simulador/cliente.svelte.ts simularTexto, passed in as `Simulador`, so the tests
// run the same engine in Node). Two things are read from it:
//   - a reading at the operating point (.op) or at the source's frequency (.ac at one point), as the lessons'
//     «Prediga y simule» does (lib/leccion12/simulacion.ts);
//   - a transient over whole periods once the couplings have settled (the schematic's own `tran.periodos`), with the
//     fundamental of the input and of the output (a discrete Fourier sum over whole periods of the resampled curve),
//     their ratio as a signed gain, the harmonics and how unequal the two half cycles are: what «Rompa el último
//     supuesto» shows when the signal is no longer small.
// The transistor model can be given more parameters of the class's model (its Early voltage VAF…), appended to the
// schematic's own `.model` line. Pure: runs in Node.

import { contextoNetlist, terminos } from '../../leccion11/spice.ts';
import { num } from '../../leccion11/esquemas/comun.ts';
import type { DefinicionEsquema } from '../../leccion11/esquemas/tipos.ts';
import type { Simulacion } from '../../../simulador/motor/simular.ts';

export type Simulador = (texto: string) => Promise<Simulacion>;
export type Valores = Record<string, number>;

export interface EsquemaClase {
  /** A schematic of lib/leccion11/esquemas. */
  nombre: string;
  /** Schematic piece → value or calculation of the model (as the lessons' widget). */
  piezas: Record<string, string>;
  /** More parameters for the transistor's `.model` line: SPICE name → value or calculation of the model (VAF: V_A). */
  modelo_transistor?: Record<string, string>;
}

/** The schematic's netlist lines with the extra transistor parameters appended to its `.model … NPN(…)` / PNP line. */
export function lineasConModelo(def: DefinicionEsquema, e: EsquemaClase, v: Valores): string[] {
  const c = contextoNetlist({ piezas: e.piezas }, v);
  const lineas = def.netlist(c, 'tran');
  const extra = Object.entries(e.modelo_transistor ?? {})
    .filter(([k]) => /^[A-Za-z][A-Za-z0-9]*$/.test(k))
    .map(([k, id]) => `${k.toUpperCase()}=${num(v[id] ?? NaN)}`)
    .filter((s) => !s.endsWith('=0') && !/NaN/.test(s));
  if (!extra.length) return lineas;
  return lineas.map((l) => (/^\s*\.model\s+\S+\s+(NPN|PNP)\s*\(/i.test(l) ? l.replace(/\)\s*$/, ` ${extra.join(' ')})`) : l));
}

/** The value of a measure («v(out)», «v(a)-v(b)», «i(vm)») at point k of a plot, real part. */
function medirEn(g: Simulacion['ejecucion']['graficas'][number], medida: string, k: number): number | null {
  const ts = terminos(medida);
  if (!ts) return null;
  let s = 0;
  for (const t of ts) {
    const v = g.vectores.find((x) => x.nombre.toLowerCase() === t.vector);
    if (!v) return null;
    s += t.signo * (v.re[k] ?? NaN);
  }
  return s;
}

export interface LecturaSimulada {
  valor: number | null;
  unidad: string;
  error?: string;
}

/** A DC reading (.op) or an AC one at the piece «f» (.ac at one point; its magnitude) of an observable. */
export async function simularLectura(sim: Simulador, def: DefinicionEsquema, e: EsquemaClase, v: Valores, observable: string): Promise<LecturaSimulada> {
  const ob = def.observables[observable];
  if (!ob || ob.analisis === 'tran') return { valor: null, unidad: '', error: `El esquema «${def.nombre}» no tiene la lectura «${observable}».` };
  const c = contextoNetlist({ piezas: e.piezas }, v);
  const tarjeta = ob.analisis === 'op' ? '.op' : `.ac lin 1 ${num(c.p('f'))} ${num(c.p('f'))}`;
  const texto = [`* clases40 ${def.nombre}`, ...lineasConModelo(def, e, v), tarjeta, '.end'].join('\n');
  try {
    const s = await sim(texto);
    if (s.ejecucion.fallo) return { valor: null, unidad: ob.unidad, error: String(s.ejecucion.fallo) };
    const g = s.ejecucion.graficas.find((x) => (ob.analisis === 'op' ? /operating/i : /\bac\b/i).test(x.analisis));
    const ts = terminos(ob.medida);
    if (!g || !ts) return { valor: null, unidad: ob.unidad, error: 'El simulador no ha dado esa lectura.' };
    let re = 0;
    let im = 0;
    for (const t of ts) {
      const vec = g.vectores.find((x) => x.nombre.toLowerCase() === t.vector);
      if (!vec) return { valor: null, unidad: ob.unidad, error: 'El simulador no ha dado esa lectura.' };
      re += t.signo * (vec.re[0] ?? NaN);
      im += t.signo * (vec.im?.[0] ?? 0);
    }
    const valor = !ob.ac ? re : ob.ac === 'fase' ? (Math.atan2(im, re) * 180) / Math.PI : ob.ac === 'db' ? 20 * Math.log10(Math.hypot(re, im)) : Math.hypot(re, im);
    return { valor, unidad: ob.unidad };
  } catch (x) {
    return { valor: null, unidad: ob.unidad, error: x instanceof Error ? x.message : String(x) };
  }
}

// ------------------------------------------------------------------ the transient and its fundamental

/** Whole periods analysed after the settling (and points per period of the resampling). */
export const PERIODOS_MEDIDA = 4;
export const PUNTOS_PERIODO = 256;

/** The transient card: the schematic's settling periods, then `periodos` more, a step of a 400th of a period. */
export function tarjetaTransitorio(def: DefinicionEsquema, e: EsquemaClase, v: Valores, periodos = PERIODOS_MEDIDA): { tarjeta: string; desde: number; hasta: number; f: number } {
  const c = contextoNetlist({ piezas: e.piezas }, v);
  const f = c.p('f');
  const asentar = def.tran?.periodos?.(c) ?? 0;
  const T = 1 / f;
  const desde = asentar * T;
  const hasta = desde + periodos * T;
  const paso = T / 400;
  return { tarjeta: `.tran ${num(paso)} ${num(hasta)} ${num(desde)} ${num(paso)} uic`, desde, hasta, f };
}

export interface Armonicos {
  /** Mean (DC) over the whole periods. */
  media: number;
  /** Amplitude and phase (rad, of a cosine at t = desde) of harmonics 1 … 5. */
  amplitud: number[];
  fase: number[];
  max: number;
  min: number;
}

/** Linear interpolation of a curve (t increasing) at x. */
function interpolar(t: ArrayLike<number>, y: ArrayLike<number>, x: number, desdeK: { k: number }): number {
  let k = desdeK.k;
  while (k + 1 < t.length && t[k + 1]! < x) k++;
  desdeK.k = k;
  const t0 = t[k]!;
  const t1 = t[Math.min(t.length - 1, k + 1)]!;
  const y0 = y[k]!;
  const y1 = y[Math.min(t.length - 1, k + 1)]!;
  return t1 > t0 ? y0 + ((x - t0) / (t1 - t0)) * (y1 - y0) : y0;
}

/** The harmonics of a curve over [desde, desde + periodos/f], resampled at PUNTOS_PERIODO per period. */
export function armonicos(t: ArrayLike<number>, y: ArrayLike<number>, f: number, desde: number, periodos = PERIODOS_MEDIDA): Armonicos {
  const M = periodos * PUNTOS_PERIODO;
  const dt = periodos / f / M;
  const xs = new Float64Array(M);
  const cursor = { k: 0 };
  let max = -Infinity;
  let min = Infinity;
  for (let i = 0; i < M; i++) {
    const v = interpolar(t, y, desde + i * dt, cursor);
    xs[i] = v;
    if (v > max) max = v;
    if (v < min) min = v;
  }
  const media = xs.reduce((s, v) => s + v, 0) / M;
  const amplitud: number[] = [];
  const fase: number[] = [];
  for (let h = 1; h <= 5; h++) {
    let a = 0;
    let b = 0;
    for (let i = 0; i < M; i++) {
      const w = (2 * Math.PI * h * i) / PUNTOS_PERIODO;
      a += xs[i]! * Math.cos(w);
      b += xs[i]! * Math.sin(w);
    }
    a *= 2 / M;
    b *= 2 / M;
    amplitud.push(Math.hypot(a, b));
    fase.push(Math.atan2(-b, a));
  }
  return { media, amplitud, fase, max, min };
}

export interface Transitorio {
  /** The signed gain of the fundamentals: |out₁|/|in₁| with the sign of cos(Δφ) (an inverting stage: negative). */
  ganancia: number;
  /** Δφ, degrees in (−180, 180]. */
  desfase: number;
  /** THD of the output: √(Σ_{h=2..5} A_h²)/A₁. */
  thd: number;
  /** Positive and negative half cycles of the output about its mean (V), and how unequal: (pos − neg)/(pos + neg)·2. */
  semiciclos: { positivo: number; negativo: number; asimetria: number };
  /** The input's and output's fundamentals (V peak). */
  entrada: number;
  salida: number;
  /** The output curve over the analysed periods (for the drawing): time from 0, volts about the mean. */
  curva: { t: number[]; v: number[] };
}

/** The transient analysed from its plot: `entrada` and `salida` are measures («v(s)», «v(out)»). */
export function analizarTransitorio(g: Simulacion['ejecucion']['graficas'][number], entrada: string, salida: string, f: number, desde: number, periodos = PERIODOS_MEDIDA): Transitorio | null {
  const t = g.vectores[0]?.re;
  if (!t || t.length < 4) return null;
  const serie = (m: string) => {
    const out = new Float64Array(t.length);
    for (let k = 0; k < t.length; k++) {
      const v = medirEn(g, m, k);
      if (v === null) return null;
      out[k] = v;
    }
    return out;
  };
  const vi = serie(entrada);
  const vo = serie(salida);
  if (!vi || !vo) return null;
  const a = armonicos(t, vi, f, desde, periodos);
  const b = armonicos(t, vo, f, desde, periodos);
  if (!(a.amplitud[0]! > 0)) return null;
  let d = ((b.fase[0]! - a.fase[0]!) * 180) / Math.PI;
  while (d <= -180) d += 360;
  while (d > 180) d -= 360;
  const signo = Math.cos((d * Math.PI) / 180) >= 0 ? 1 : -1;
  const pos = b.max - b.media;
  const neg = b.media - b.min;
  const curva = { t: [] as number[], v: [] as number[] };
  const cursor = { k: 0 };
  const N = 2 * PUNTOS_PERIODO;
  for (let i = 0; i <= N; i++) {
    const x = desde + (i / N) * (2 / f);
    curva.t.push(x - desde);
    curva.v.push(interpolar(t, vo, x, cursor) - b.media);
  }
  return {
    ganancia: (signo * b.amplitud[0]!) / a.amplitud[0]!,
    desfase: d,
    thd: Math.sqrt(b.amplitud.slice(1).reduce((s, x) => s + x * x, 0)) / (b.amplitud[0]! || 1),
    semiciclos: { positivo: pos, negativo: neg, asimetria: pos + neg > 0 ? (2 * (pos - neg)) / (pos + neg) : 0 },
    entrada: a.amplitud[0]!,
    salida: b.amplitud[0]!,
    curva,
  };
}

/** The class's circuit in a transient with the model's values `v`; its input and output observables (tran). */
export async function simularTransitorio(sim: Simulador, def: DefinicionEsquema, e: EsquemaClase, v: Valores, entrada = 'entrada', salida = 'salida'): Promise<{ resultado: Transitorio | null; error?: string; netlist: string }> {
  const oi = def.observables[entrada];
  const oo = def.observables[salida];
  if (!oi || !oo || oi.analisis !== 'tran' || oo.analisis !== 'tran') return { resultado: null, error: `El esquema «${def.nombre}» no tiene las curvas «${entrada}» y «${salida}».`, netlist: '' };
  const { tarjeta, desde, f } = tarjetaTransitorio(def, e, v);
  const netlist = [`* clases40 ${def.nombre}`, ...lineasConModelo(def, e, v), tarjeta, '.end'].join('\n');
  try {
    const s = await sim(netlist);
    if (s.ejecucion.fallo) return { resultado: null, error: String(s.ejecucion.fallo), netlist };
    const g = s.ejecucion.graficas.find((x) => /transient/i.test(x.analisis));
    if (!g) return { resultado: null, error: 'El simulador no ha dado el transitorio.', netlist };
    const r = analizarTransitorio(g, oi.medida, oo.medida, f, desde);
    return r ? { resultado: r, netlist } : { resultado: null, error: 'El transitorio no tiene las curvas de entrada y salida.', netlist };
  } catch (x) {
    return { resultado: null, error: x instanceof Error ? x.message : String(x), netlist };
  }
}


// ------------------------------------------------------------------ 4.1: one value of a transient from t = 0

/**
 * 4.1 (app41-motor4): the ladder's simulation row of a circuit that is not periodic — an RC or RL switched at t = 0, a
 * step into an RLC —: the schematic's transient from its initial state («IC=», «uic»; as lib/leccion11/spice.ts
 * tarjetaGrafica runs the lessons' curves) over `hasta` seconds, and ONE value read from one curve: the time it first
 * reaches a level (`nivel`), its value at a time (`tiempo`) or its peak over the span (`pico`). `hasta`, `nivel` and
 * `tiempo` are values or calculations of the class's model (contenido/clases40_widgets.py checks them).
 */
export interface TransitorioClase {
  /** An observable `tran` of the schematic («vc»). */
  curva: string;
  /** The simulated span, s (a value or calculation of the model). */
  hasta: string;
  nivel?: string;
  tiempo?: string;
  pico?: 'maximo' | 'minimo';
}

/** Points of the transient over its span (its step is hasta / PUNTOS_TRANSITORIO). */
export const PUNTOS_TRANSITORIO = 2000;

/** What is read from the curve, with the model's numbers. */
export type LecturaTransitoria = { nivel: number } | { tiempo: number } | { pico: 'maximo' | 'minimo' };

/**
 * One value of a curve sampled at increasing times `t`: the first time it reaches `nivel` (linear interpolation
 * between the two samples around it; 0 if it starts there), its value at `tiempo` (interpolated), or its maximum or
 * minimum. Null when the curve never reaches the level, or the time is outside it.
 */
export function leerTransitorio(t: ArrayLike<number>, y: ArrayLike<number>, l: LecturaTransitoria): number | null {
  const n = Math.min(t.length, y.length);
  if (n < 2) return null;
  if ('pico' in l) {
    let m = y[0]!;
    for (let k = 1; k < n; k++) m = l.pico === 'maximo' ? Math.max(m, y[k]!) : Math.min(m, y[k]!);
    return Number.isFinite(m) ? m : null;
  }
  if ('tiempo' in l) {
    const x = l.tiempo;
    if (!(x >= t[0]!) || !(x <= t[n - 1]! * (1 + 1e-9))) return null;
    return interpolar(t, y, x, { k: 0 });
  }
  const L = l.nivel;
  if (y[0] === L) return t[0]!;
  for (let k = 1; k < n; k++) {
    const a = y[k - 1]! - L;
    const b = y[k]! - L;
    if (a === 0) return t[k - 1]!;
    if ((a < 0 && b >= 0) || (a > 0 && b <= 0)) return t[k - 1]! + ((t[k]! - t[k - 1]!) * a) / (a - b);
  }
  return null;
}

/** The transient's analysis card: from 0 to `hasta`, from the elements' initial conditions. */
export function tarjetaTransitorioDesdeCero(hasta: number): string {
  const paso = hasta / PUNTOS_TRANSITORIO;
  return `.tran ${num(paso)} ${num(hasta)} 0 ${num(paso)} uic`;
}

/** The class's circuit from t = 0 and the value of `tr` read from its curve (and the curve, for the drawing). */
export async function simularMedidaTransitoria(
  sim: Simulador,
  def: DefinicionEsquema,
  e: EsquemaClase,
  v: Valores,
  tr: TransitorioClase,
): Promise<{ valor: number | null; error?: string; netlist: string; curva?: { t: number[]; v: number[] } }> {
  const ob = def.observables[tr.curva];
  if (!ob || ob.analisis !== 'tran') return { valor: null, error: `El esquema «${def.nombre}» no tiene la curva «${tr.curva}».`, netlist: '' };
  const hasta = v[tr.hasta];
  if (hasta === undefined || !(hasta > 0) || !Number.isFinite(hasta)) return { valor: null, error: 'La clase no dice hasta cuándo se simula.', netlist: '' };
  const lectura: LecturaTransitoria | null =
    tr.pico !== undefined ? { pico: tr.pico } : tr.nivel !== undefined ? { nivel: v[tr.nivel] ?? NaN } : tr.tiempo !== undefined ? { tiempo: v[tr.tiempo] ?? NaN } : null;
  if (!lectura || ('nivel' in lectura && !Number.isFinite(lectura.nivel)) || ('tiempo' in lectura && !Number.isFinite(lectura.tiempo)))
    return { valor: null, error: 'La clase no dice qué se lee de la curva.', netlist: '' };
  const netlist = [`* clases41 ${def.nombre}`, ...lineasConModelo(def, e, v), tarjetaTransitorioDesdeCero(hasta), '.end'].join('\n');
  try {
    const s = await sim(netlist);
    if (s.ejecucion.fallo) return { valor: null, error: String(s.ejecucion.fallo), netlist };
    const g = s.ejecucion.graficas.find((x) => /transient/i.test(x.analisis));
    const t = g?.vectores[0]?.re;
    if (!g || !t || t.length < 2) return { valor: null, error: 'El simulador no ha dado el transitorio.', netlist };
    const y = new Float64Array(t.length);
    for (let k = 0; k < t.length; k++) {
      const x = medirEn(g, ob.medida, k);
      if (x === null) return { valor: null, error: `El transitorio no tiene la curva «${tr.curva}».`, netlist };
      y[k] = x;
    }
    // (the curve for the drawing: about 400 points of the span)
    const salto = Math.max(1, Math.floor(t.length / 400));
    const curva = { t: [] as number[], v: [] as number[] };
    for (let k = 0; k < t.length; k += salto) {
      curva.t.push(t[k]!);
      curva.v.push(y[k]!);
    }
    const valor = leerTransitorio(t, y, lectura);
    if (valor === null)
      return { valor: null, error: 'nivel' in lectura ? 'La curva simulada no llega a ese nivel en el tiempo simulado.' : 'El instante pedido está fuera del tiempo simulado.', netlist, curva };
    return { valor, netlist, curva };
  } catch (x) {
    return { valor: null, error: x instanceof Error ? x.message : String(x), netlist };
  }
}
