// 4.0 (app40b, owner's point 4): design with specifications — the block «diseno» of a class. The learner chooses each
// position of the circuit (R₁, R_C…) as a combination of up to N parts of HIS inventory (inventario.ts,
// combinaciones.ts); the app checks the specification with the nominal values (the class's model, the book's), then
// builds a thousand copies of his circuit with every real part and every transistor parameter drawn within what the
// class file says varies (a resistor's tolerance, an hFE range, a V_BE spread, a capacitor's tolerance…): a seeded
// Monte Carlo, the same boards on every device and in the tests. «Céntrelo» searches the inventory's combinations for
// the design whose nominal sits nearest the centre of the specification (one position changed, else two), and the
// learner can then build it and measure it (the bench recipe of escalera.ts / banco.ts).
//
// Distributions (the book's GUM section, sec-new-47-gum, and lib/leccion12/tolerancias.ts): a manufacturer's tolerance
// is rectangular (uniform in ± tol); a range «de 200 a 450» uniform inside it; an absolute spread «± 20 mV»
// rectangular; a standard deviation, normal. Pure: runs in Node.

import { generador, semillaDe } from '../../leccion12/azar.ts';
import { Buscador, combinacionDeRed, hojas, toleranciaPeor, valorConHojas, LIMITE_NIVEL, type Combinacion, type Red } from './combinaciones.ts';
import { disponibles, type ItemInventario, type PiezaDisponible, type SerieE, TOLERANCIA_SERIE } from './inventario.ts';
import { compilarLigero, type ModeloLigero, type Valores } from './modelo.ts';
import { histograma, media, desviacionTipica, normalDe, cuantil, type Histograma } from './estadistica.ts';
import type { MedidaBanco } from './banco.ts';

// ------------------------------------------------------------------ the class file's `datos`

export interface Especificacion {
  /** A value or calculation of the model. */
  valor: string;
  min?: number;
  max?: number;
  rotulo: string;
  /** The quantity «Céntrelo» brings to the centre of its band (one per design; default the first with both ends). */
  centrar?: boolean;
  /**
   * How the band is centred (app40e, arreglo 6): `log` for a quantity the book centres on a logarithmic scale — a
   * frequency: «centrado en escala logarítmica, √(196 × 503) = 314 Hz» (sección N.2) — at the geometric mean of its
   * ends, and the distance to the centre measured in the logarithm; `lin` (by default) at the arithmetic mean. It
   * changes only «Céntrelo» and the centre shown: the Monte Carlo and the verdict use the ends as they are.
   */
  escala?: 'lin' | 'log';
  /**
   * app40f: a quantity the book wants «lo más baja posible» (`minimo`) or as high as possible (`maximo`) — the
   * inverter's V_IH, apN#151 —, with or without ends: the design must reach the best value the learner's inventory
   * gives among the designs that meet the other specifications (optimoDiseno; one position only).
   */
  optimo?: 'minimo' | 'maximo';
}

export interface Posicion {
  /** The model's value the position sets (R_C…). */
  valor: string;
  tipo: 'resistencia' | 'condensador';
  rotulo: string;
  /** Where it goes on the board («entre V_{CC} y el colector»): the build list. */
  donde?: string;
  /** Capacitors: the series of values inside a range item of the inventory (the electrolytics), and the least rated voltage. */
  serie?: SerieE;
  tension_minima?: number;
}

/** What varies in the copies: a relative tolerance (rectangular), an interval, an absolute spread or a standard deviation. */
export type Variacion = number | { min: number; max: number } | { mas_menos: number } | { sigma: number } | { sigma_rel: number };

export interface DatosDiseno {
  especificaciones: Especificacion[];
  posiciones: Posicion[];
  /** Most parts per position (1..4; the mockup: three). */
  max_partes: number;
  /**
   * The design shown first: per position, one value, a list in series or `{ paralelo: [...] }` (app40f: the book's
   * 100 Ω ∥ 100 Ω), values the inventory has.
   */
  inicio?: Record<string, Inicio>;
  variaciones: {
    /** Tolerance of a resistor whose inventory item has none (the class's, from the book). */
    resistencias?: number;
    condensadores?: number;
    /** The model's other values that vary (beta, V_BE…). */
    valores?: Record<string, Variacion>;
  };
  /** `false` (app40f): no Monte Carlo — as apN#152, where the worst case decides; the verdict is nominal. */
  montecarlo?: { muestras?: number; semilla?: number } | false;
  /** Fraction of the copies that must meet the specification for «cumple» (default the nominal only). */
  exigir?: number;
  histograma?: { valor?: string; barras?: number };
  /** «Montarlo y medirlo»: the measurement of the learner's copy on his bench (banco.ts). */
  banco?: MedidaBanco;
  /**
   * 4.1 (app41-motor4): the design stays on paper (the inventory has no such parts, or the class does not build it on
   * this bench): the card offers neither building nor measuring it, and says so. Never together with `banco`.
   */
  sobre_el_papel?: true;
}

export const MAX_MUESTRAS = 5000;
export const MUESTRAS_DEFECTO = 1000;

// ------------------------------------------------------------------ a design: one combination per position

export interface EleccionPosicion {
  /** The available parts of the position's kind (inventario.ts disponibles) and the chosen network over them. */
  partes: PiezaDisponible[];
  combinacion: Combinacion;
}

export type Diseno = Record<string, EleccionPosicion>;

export interface Exceso {
  tipo: Posicion['tipo'];
  valor: number;
  usadas: number;
  tiene: number;
}

/**
 * The parts the whole design uses more of than the learner has: counted across every position (two positions taking
 * the one 10 kΩ he has are two parts), per kind and value; a part not counted (`cantidad: null`) never runs out.
 */
export function excesoCantidades(d: Diseno, posiciones: readonly Posicion[]): Exceso[] {
  const cuenta = new Map<string, Exceso>();
  for (const p of posiciones) {
    const e = d[p.valor];
    if (!e) continue;
    for (const i of hojas(e.combinacion.red)) {
      const parte = e.partes[i]!;
      if (parte.cantidad === null) continue;
      const k = `${p.tipo}:${Number(parte.valor.toPrecision(9))}`;
      const x = cuenta.get(k) ?? { tipo: p.tipo, valor: parte.valor, usadas: 0, tiene: parte.cantidad };
      x.usadas++;
      cuenta.set(k, x);
    }
  }
  return [...cuenta.values()].filter((x) => x.usadas > x.tiene);
}

/** The model's values with each position at its network's nominal value. */
export function valoresDiseno(d: Diseno, base: Valores): Valores {
  const v: Valores = { ...base };
  for (const [id, e] of Object.entries(d)) v[id] = e.combinacion.valor;
  return v;
}

export interface Cumplimiento {
  especificacion: Especificacion;
  valor: number;
  cumple: boolean;
}

/** The centre of a specification's band: the geometric mean of its ends on a log scale (both of one sign), else the mean. */
export function centroEspecificacion(e: Pick<Especificacion, 'min' | 'max' | 'escala'>): number {
  const lo = e.min!;
  const hi = e.max!;
  if (e.escala === 'log' && lo * hi > 0) return Math.sign(lo) * Math.sqrt(lo * hi);
  return (lo + hi) / 2;
}

/**
 * How far a value is from the band's centre, in half widths of the band (0: at the centre; 1: at an end): on a log
 * scale |ln(x/centre)| over half of ln(max/min), else |x − centre| over half of max − min.
 */
export function distanciaAlCentro(e: Pick<Especificacion, 'min' | 'max' | 'escala'>, x: number): number {
  const lo = e.min!;
  const hi = e.max!;
  const c = centroEspecificacion(e);
  if (e.escala === 'log' && lo * hi > 0) {
    if (!(x / c > 0)) return Infinity;
    return Math.abs(Math.log(x / c)) / (Math.abs(Math.log(hi / lo)) / 2 || 1);
  }
  return Math.abs(x - c) / ((hi - lo) / 2 || 1);
}

export function cumple(e: Especificacion, x: number): boolean {
  return Number.isFinite(x) && (e.min === undefined || x >= e.min - 1e-12 * Math.abs(e.min)) && (e.max === undefined || x <= e.max + 1e-12 * Math.abs(e.max));
}

/** The nominal checks: each specification with the design's value. */
export function comprobarNominal(m: ModeloLigero, d: Diseno, base: Valores, especs: readonly Especificacion[]): Cumplimiento[] {
  const r = compilarLigero(m).evaluar(valoresDiseno(d, base));
  return especs.map((e) => ({ especificacion: e, valor: r[e.valor]!, cumple: cumple(e, r[e.valor]!) }));
}

// ------------------------------------------------------------------ the Monte Carlo

export interface InformeMonteCarlo {
  muestras: number;
  semilla: number;
  /** Copies that meet every specification. */
  cumplen: number;
  fraccion: number;
  /** Per specification: copies that meet it. */
  porEspecificacion: number[];
  /** The histogram's quantity: its values (all), statistics and histogram. */
  valor: string;
  valores: number[];
  media: number;
  desviacion: number;
  min: number;
  max: number;
  p025: number;
  p975: number;
  histograma: Histograma;
}

/** The tolerance a part varies by: its own (the inventory's), else the class's for its kind. */
export function toleranciaDe(p: PiezaDisponible, tipo: Posicion['tipo'], v: DatosDiseno['variaciones']): number {
  return p.tolerancia ?? (tipo === 'resistencia' ? (v.resistencias ?? 0) : (v.condensadores ?? 0));
}

function sortear(x0: number, v: Variacion, rnd: () => number): number {
  if (typeof v === 'number') return x0 * (1 + v * (2 * rnd() - 1));
  if ('min' in v) return v.min + rnd() * (v.max - v.min);
  if ('mas_menos' in v) return x0 + v.mas_menos * (2 * rnd() - 1);
  if ('sigma' in v) return x0 + v.sigma * normalDe(rnd);
  return x0 * (1 + v.sigma_rel * normalDe(rnd));
}

/** Capacitors: series and parallel swap (combinaciones.ts). */
function invertir(r: Red): Red {
  return r.t === 'pieza' ? r : { t: r.t === 'serie' ? 'paralelo' : 'serie', h: r.h.map(invertir) };
}

/**
 * `muestras` copies of the design: every leaf of every position's network (each a physical part) drawn uniformly
 * within its tolerance, every varying value of the model drawn as the class says, the model evaluated, the
 * specifications checked. The draws go in a fixed order (positions in the class's order, leaves in order, then the
 * values in the class's order), so one seed gives the same copies everywhere.
 */
export function monteCarlo(m: ModeloLigero, d: Diseno, base: Valores, datos: DatosDiseno, semilla: number, muestras = (datos.montecarlo || undefined)?.muestras ?? MUESTRAS_DEFECTO): InformeMonteCarlo {
  const n = Math.max(1, Math.min(MAX_MUESTRAS, Math.round(muestras)));
  const ev = compilarLigero(m);
  const rnd = generador(semilla);
  const especs = datos.especificaciones;
  const cual = datos.histograma?.valor ?? especs.find((e) => e.centrar)?.valor ?? especs[0]?.valor ?? '';
  const variables = Object.entries(datos.variaciones.valores ?? {});
  const pos = datos.posiciones.filter((p) => d[p.valor]);
  const valores: number[] = [];
  const porEspecificacion = especs.map(() => 0);
  let cumplen = 0;
  for (let k = 0; k < n; k++) {
    const v: Valores = { ...base };
    for (const p of pos) {
      const e = d[p.valor]!;
      const hs = hojas(e.combinacion.red);
      const xs = hs.map((i) => {
        const parte = e.partes[i]!;
        const t = toleranciaDe(parte, p.tipo, datos.variaciones);
        return parte.valor * (1 + t * (2 * rnd() - 1));
      });
      v[p.valor] = valorConHojas(p.tipo === 'condensador' ? invertir(e.combinacion.red) : e.combinacion.red, xs);
    }
    for (const [id, va] of variables) v[id] = sortear(base[id] ?? 0, va, rnd);
    const r = ev.evaluar(v);
    let todas = true;
    especs.forEach((e, i) => {
      if (cumple(e, r[e.valor]!)) porEspecificacion[i]!++;
      else todas = false;
    });
    if (todas) cumplen++;
    valores.push(r[cual]!);
  }
  const ord = valores.filter(Number.isFinite).sort((a, b) => a - b);
  const barras = datos.histograma?.barras ?? 12;
  return {
    muestras: n,
    semilla,
    cumplen,
    fraccion: cumplen / n,
    porEspecificacion,
    valor: cual,
    valores,
    media: media(ord),
    desviacion: desviacionTipica(ord),
    min: ord[0] ?? NaN,
    max: ord[ord.length - 1] ?? NaN,
    p025: cuantil(ord, 0.025),
    p975: cuantil(ord, 0.975),
    histograma: histograma(ord, barras),
  };
}

/** The seed of a design block: the class file's, else its card's id (the same on every device). */
export function semillaDiseno(datos: DatosDiseno, idTarjeta: string): number {
  return (datos.montecarlo || undefined)?.semilla ?? semillaDe(`diseno:${idTarjeta}`);
}

/** Whether the card runs its Monte Carlo (app40f: `montecarlo: false` turns it off). */
export const conMonteCarlo = (datos: Pick<DatosDiseno, 'montecarlo'>): boolean => datos.montecarlo !== false;

/**
 * 4.1 (app41-motor5): the line of the specifications that says how many parts a position takes: «Una pieza de su
 * inventario por posición» with `max_partes: 1` (one part is neither in series nor in parallel), else «Hasta N piezas de
 * su inventario por posición, en serie y en paralelo».
 */
export function textoMaxPartes(maxPartes: number): string {
  return maxPartes <= 1 ? 'Una pieza de su inventario por posición' : `Hasta ${maxPartes} piezas de su inventario por posición, en serie y en paralelo`;
}

/**
 * 4.1 (app41-motor5): the note under the design on what decides the verdict. Without a Monte Carlo it is neutral — the
 * nominal decides — and never says that the book says so: most classes turn it off without the book saying anything
 * (only apN#152 does, and the class's own text says it there).
 */
export function notaVeredicto(muestras: number | null): string {
  return `Lo nominal de su diseño: el modelo de la clase.${muestras !== null ? ` El histograma: el mismo modelo con ${muestras} copias de sus piezas.` : ' Esta tarjeta no hace Monte Carlo: el veredicto es el del diseño nominal.'}`;
}

// ------------------------------------------------------------------ «lo más baja posible» (app40f)

export interface OptimoDiseno {
  especificacion: Especificacion;
  /** The best value the inventory gives with the other specifications met, and its network. */
  mejor: number;
  combinacion: Combinacion;
  /** The catalogue held every network of the inventory (else the best of those listed). */
  exacto: boolean;
}

/**
 * For a specification with `optimo`: the best value the position's networks give (the lowest for `minimo`), among
 * those that meet every other specification nominally and fit the inventory's quantities. One position (the
 * compiler's rule): null otherwise, without a catalogue, or when no network meets the other specifications.
 */
export function optimoDiseno(m: ModeloLigero, base: Valores, datos: DatosDiseno, catalogos: Readonly<Record<string, Catalogo>>): OptimoDiseno | null {
  const e = datos.especificaciones.find((x) => x.optimo);
  if (!e || datos.posiciones.length !== 1) return null;
  const p = datos.posiciones[0]!;
  const cat = catalogos[p.valor];
  if (!cat) return null;
  const ev = compilarLigero(m);
  const otras = datos.especificaciones.filter((x) => x !== e);
  const signo = e.optimo === 'maximo' ? -1 : 1;
  let mejor: { v: number; c: Combinacion } | null = null;
  for (const c of cat.combinaciones) {
    const dis: Diseno = { [p.valor]: { partes: cat.partes, combinacion: c } };
    if (excesoCantidades(dis, datos.posiciones).length) continue;
    const r = ev.evaluar(valoresDiseno(dis, base));
    if (!otras.every((x) => cumple(x, r[x.valor]!)) || !cumple(e, r[e.valor]!)) continue;
    const v = r[e.valor]!;
    if (!Number.isFinite(v)) continue;
    if (!mejor || signo * v < signo * mejor.v - 1e-12 * Math.abs(mejor.v) || (Math.abs(v - mejor.v) <= 1e-12 * Math.abs(mejor.v) && c.n < mejor.c.n)) mejor = { v, c };
  }
  if (!mejor) return null;
  return { especificacion: e, mejor: mejor.v, combinacion: mejor.c, exacto: !!cat.buscador?.listaCompleta };
}

/** Whether a design's value reaches the best one (to a part in 10⁹). */
export function alcanzaOptimo(o: OptimoDiseno, x: number): boolean {
  if (!Number.isFinite(x)) return false;
  const tol = 1e-9 * Math.abs(o.mejor);
  return o.especificacion.optimo === 'maximo' ? x >= o.mejor - tol : x <= o.mejor + tol;
}

// ------------------------------------------------------------------ the positions' choices

export interface Catalogo {
  partes: PiezaDisponible[];
  /** The networks listed (near the targets it was built for; every one for a small inventory). */
  combinaciones: Combinacion[];
  /** Capacitors (series and parallel swap). */
  capacidad?: boolean;
  /** The search over the parts: the networks nearest any value, beyond the list (combinaciones.ts). */
  buscador?: Buscador;
}

/**
 * The parts and the networks a position may take from the inventory, listed near the targets (the position's nominal,
 * the value that centres the specification: objetivosPosicion).
 */
export function catalogoPosicion(items: readonly ItemInventario[], p: Posicion, maxPartes: number, objetivos?: number | readonly number[], buscadores?: Map<string, Buscador>): Catalogo {
  const partes = disponibles(items, p.tipo, { serieEnRango: p.serie ?? null, tensionMinima: p.tension_minima ?? null });
  // (positions with the same parts share one search: built once per design)
  const clave = `${p.tipo}|${maxPartes}|${partes.map((x) => `${x.valor}:${x.cantidad}`).join(',')}`;
  const buscador = buscadores?.get(clave) ?? new Buscador(partes, { maxPartes, capacidad: p.tipo === 'condensador' });
  buscadores?.set(clave, buscador);
  const ts = objetivos === undefined ? [] : typeof objetivos === 'number' ? [objetivos] : [...objetivos];
  return { partes, combinaciones: buscador.lista(ts, LIMITE_NIVEL), capacidad: p.tipo === 'condensador', buscador };
}

/** The k networks of a position nearest a value (the search when there is one, else the list), nearest first. */
export function cercanas(cat: Catalogo, valor: number, k: number): Combinacion[] {
  if (cat.buscador) return cat.buscador.cerca(valor, k);
  const d = (c: Combinacion) => Math.abs(Math.log(c.valor / valor));
  return [...cat.combinaciones].sort((a, b) => d(a) - d(b) || a.n - b.n).slice(0, k);
}

/** The values a position may take: from its smallest part shared N ways to its largest N times over. */
function rangoPosicion(cat: Catalogo, maxPartes: number): [number, number] | null {
  const vs = cat.partes.map((p) => p.valor).filter((v) => v > 0 && Number.isFinite(v));
  if (!vs.length) return null;
  return [Math.min(...vs) / maxPartes, Math.max(...vs) * maxPartes];
}

/**
 * The values of one position (the others as in `d`, or at the base values) that put the quantity to centre at the
 * centre of its band: a scan of the model over the position's range (log-spaced), then a bisection at every change of
 * sign; with none, the value of the scan that comes nearest. Empty when the model cannot be evaluated.
 */
export function valoresQueCentran(m: ModeloLigero | ReturnType<typeof compilarLigero>, d: Diseno, base: Valores, datos: DatosDiseno, id: string, rango: [number, number]): number[] {
  const e = especificacionCentrar(datos.especificaciones);
  if (!e || !(rango[0] > 0) || !(rango[1] > rango[0])) return [];
  const ev = 'evaluar' in m ? m : compilarLigero(m);
  const centro = centroEspecificacion(e);
  const vals = valoresDiseno(d, base);
  const f = (lv: number) => {
    const r = ev.evaluar({ ...vals, [id]: Math.exp(lv) })[e.valor];
    return typeof r === 'number' && Number.isFinite(r) ? r - centro : NaN;
  };
  const a = Math.log(rango[0]);
  const b = Math.log(rango[1]);
  const M = 64;
  const xs = Array.from({ length: M + 1 }, (_, k) => a + ((b - a) * k) / M);
  const fs = xs.map(f);
  const out: number[] = [];
  for (let k = 0; k < M; k++) {
    let lo = xs[k]!;
    let hi = xs[k + 1]!;
    let flo = fs[k]!;
    const fhi = fs[k + 1]!;
    if (!Number.isFinite(flo) || !Number.isFinite(fhi)) continue;
    if (flo === 0) {
      out.push(Math.exp(lo));
      continue;
    }
    if (Math.sign(flo) === Math.sign(fhi)) continue;
    for (let it = 0; it < 60; it++) {
      const mid = (lo + hi) / 2;
      const fm = f(mid);
      if (!Number.isFinite(fm)) break;
      if (Math.sign(fm) === Math.sign(flo)) (lo = mid), (flo = fm);
      else hi = mid;
    }
    out.push(Math.exp((lo + hi) / 2));
  }
  if (!out.length) {
    let mejor = -1;
    fs.forEach((y, k) => {
      if (Number.isFinite(y) && (mejor < 0 || Math.abs(y) < Math.abs(fs[mejor]!))) mejor = k;
    });
    if (mejor >= 0) out.push(Math.exp(xs[mejor]!));
  }
  return out.slice(0, 4);
}

/**
 * The values a position's catalogue is listed near: its nominal value in the model and the values that centre the
 * specification with the other positions at theirs (second review of 4.0: near the nominal only, the list missed what
 * «Céntrelo» needed).
 */
export function objetivosPosicion(m: ModeloLigero, base: Valores, datos: DatosDiseno, p: Posicion, partes: readonly PiezaDisponible[]): number[] {
  const out: number[] = [];
  const nominal = base[p.valor];
  if (typeof nominal === 'number' && nominal > 0 && Number.isFinite(nominal)) out.push(nominal);
  const vs = partes.map((x) => x.valor).filter((v) => v > 0 && Number.isFinite(v));
  if (vs.length) out.push(...valoresQueCentran(m, {}, base, datos, p.valor, [Math.min(...vs) / datos.max_partes, Math.max(...vs) * datos.max_partes]));
  return out;
}

/** Every position's catalogue, listed near its nominal value and the values that centre the specification. */
export function catalogosDiseno(items: readonly ItemInventario[], m: ModeloLigero, base: Valores, datos: DatosDiseno): Record<string, Catalogo> {
  const r: Record<string, Catalogo> = {};
  const buscadores = new Map<string, Buscador>();
  for (const p of datos.posiciones) {
    const partes = disponibles(items, p.tipo, { serieEnRango: p.serie ?? null, tensionMinima: p.tension_minima ?? null });
    r[p.valor] = catalogoPosicion(items, p, datos.max_partes, objetivosPosicion(m, base, datos, p, partes), buscadores);
  }
  return r;
}

/** A position's starting design: one value, a list (in series) or the parts in parallel (app40f). */
export type Inicio = number | number[] | { paralelo: number[] };

/**
 * The network for a starting value (one value: a single part; a list: those parts in series; `{ paralelo }`: those
 * parts in parallel), or null.
 */
export function combinacionInicial(cat: Catalogo, inicio: Inicio | undefined): Combinacion | null {
  if (inicio === undefined) return null;
  const enParalelo = !Array.isArray(inicio) && typeof inicio === 'object';
  const vs = Array.isArray(inicio) ? inicio : typeof inicio === 'object' ? inicio.paralelo : [inicio];
  if (!vs.length) return null;
  const idx = vs.map((v) => cat.partes.findIndex((p) => Math.abs(p.valor / v - 1) < 1e-9));
  if (idx.some((i) => i < 0)) return null;
  const sorted = [...idx].sort((a, b) => a - b).join(',');
  const union: 'serie' | 'paralelo' = enParalelo ? 'paralelo' : 'serie';
  return (
    cat.combinaciones.find((c) => {
      const hs = hojas(c.red);
      return hs.length === idx.length && [...hs].sort((a, b) => a - b).join(',') === sorted &&
        // a start given as a list is its parts in series (or, with `paralelo`, in parallel): a series holding a
        // parallel branch is another network
        (hs.length === 1 || (c.red.t === union && c.red.h.every((x) => x.t === 'pieza')));
    }) ??
    // (the bounded search keeps one network per value: the class's start is built from its parts all the same)
    combinacionDeRed(idx.length === 1 ? { t: 'pieza', i: idx[0]! } : { t: union, h: idx.map((i) => ({ t: 'pieza', i })) }, cat.partes, cat.capacidad)
  );
}

/** The network of a position nearest a value (the default when the class gives no start). */
export function combinacionMasCercana(cat: Catalogo, valor: number, maxPartes = 1): Combinacion | null {
  let mejor: Combinacion | null = null;
  for (const c of cat.combinaciones) {
    if (c.n > maxPartes) continue;
    if (!mejor || Math.abs(Math.log(c.valor / valor)) < Math.abs(Math.log(mejor.valor / valor))) mejor = c;
  }
  return mejor;
}

// ------------------------------------------------------------------ «Céntrelo»

export interface Sugerencia {
  /** The positions that change and their new networks. */
  cambios: { posicion: string; antes: Combinacion; despues: Combinacion }[];
  diseno: Diseno;
  /** The centred quantity's new nominal value and the centre of its band. */
  valor: number;
  centro: number;
  /** How far from the centre, in half widths of the band (0: at the centre; distanciaAlCentro, log or linear). */
  distancia: number;
  /** Every specification met with the nominal values. */
  nominal: boolean;
}

/** The specification «Céntrelo» works on: the one marked `centrar`, else the first with both ends. */
export function especificacionCentrar(especs: readonly Especificacion[]): Especificacion | null {
  return especs.find((e) => e.centrar && e.min !== undefined && e.max !== undefined) ?? especs.find((e) => e.min !== undefined && e.max !== undefined) ?? null;
}

/** Two networks over the same parts are the same network when they have the same value and the same leaves. */
function mismaRed(a: Combinacion, b: Combinacion): boolean {
  if (Math.abs(a.valor / b.valor - 1) > 1e-12 || a.n !== b.n) return false;
  const ha = hojas(a.red).sort((x, y) => x - y).join(',');
  return ha === hojas(b.red).sort((x, y) => x - y).join(',') && a.red.t === b.red.t;
}

/** Networks the search adds near each value that centres (per value, and when two positions change). */
const CERCA_CENTRO = 24;
const CERCA_PAR = 8;

/**
 * The design nearest the centre of the specification to centre, among the inventory's combinations: one position
 * changed first (the networks listed, and those nearest the values that centre it, found by a bisection of the
 * model), then — only if no single change meets every specification nominally — two positions: the 16 best changes
 * of each crossed (those failing fewer of the other specifications first), and for the 4 best of one and 8 spread over
 * its values the networks of the other nearest what then centres it. Ties
 * go to fewer parts. Null when nothing meets the specification nominally or the design is already the nearest.
 */
export function centrar(m: ModeloLigero, d: Diseno, base: Valores, datos: DatosDiseno, catalogos: Record<string, Catalogo>): Sugerencia | null {
  const e = especificacionCentrar(datos.especificaciones);
  if (!e) return null;
  const ev = compilarLigero(m);
  const centro = centroEspecificacion(e);
  const dist = (x: number) => distanciaAlCentro(e, x);
  const medir = (dd: Diseno) => {
    const r = ev.evaluar(valoresDiseno(dd, base));
    // (a design that needs more parts than the learner has, across all its positions, is not offered)
    const exceso = excesoCantidades(dd, datos.posiciones).length ? 1 : 0;
    const centrada = cumple(e, r[e.valor]!) ? 0 : 1;
    // (`fallan`: the OTHER specifications it fails, and running out of parts — how far a single change is from usable)
    const fallan = datos.especificaciones.filter((s) => s !== e && !cumple(s, r[s.valor]!)).length + exceso;
    return { x: r[e.valor]!, ok: fallan + centrada === 0, fallan };
  };
  const actual = medir(d);
  const dist0 = dist(actual.x);
  const partes = (dd: Diseno) => Object.values(dd).reduce((s, x) => s + x.combinacion.n, 0);
  type Cand = { dd: Diseno; x: number; dist: number; n: number; cambios: Sugerencia['cambios']; fallan: number };
  let mejor: Cand | null = null;
  const mejorQue = (a: Cand, b: Cand | null) => !b || a.dist < b.dist - 1e-9 || (Math.abs(a.dist - b.dist) <= 1e-9 && (a.cambios.length < b.cambios.length || (a.cambios.length === b.cambios.length && a.n < b.n)));
  const ids = datos.posiciones.map((p) => p.valor).filter((id) => d[id] && catalogos[id]);
  const rangos = Object.fromEntries(ids.map((id) => [id, rangoPosicion(catalogos[id]!, datos.max_partes)]));
  /** The networks of a position worth trying with the others as in `dd`: the list and those nearest what centres. */
  const opciones = (id: string, dd: Diseno, k: number, conLista: boolean): Combinacion[] => {
    const cat = catalogos[id]!;
    const r = rangos[id];
    const out: Combinacion[] = conLista ? [...cat.combinaciones] : [];
    if (r) for (const v of valoresQueCentran(ev, dd, base, datos, id, r)) out.push(...cercanas(cat, v, k));
    return out;
  };
  const porPosicion: Record<string, Cand[]> = {};
  /** Per position, the changes spread over its values among those that fail fewest other specifications. */
  const repartidos: Record<string, Set<Cand>> = {};
  for (const id of ids) {
    const lista: Cand[] = [];
    for (const c of opciones(id, d, CERCA_CENTRO, true)) {
      if (mismaRed(c, d[id]!.combinacion)) continue;
      const dd: Diseno = { ...d, [id]: { partes: catalogos[id]!.partes, combinacion: c } };
      const r = medir(dd);
      if (!Number.isFinite(r.x)) continue;
      const cand: Cand = { dd, x: r.x, dist: dist(r.x), n: partes(dd), cambios: [{ posicion: id, antes: d[id]!.combinacion, despues: c }], fallan: r.fallan };
      lista.push(cand);
      if (r.ok && mejorQue(cand, mejor)) mejor = cand;
    }
    // (for two changes: first those that fail fewer other specifications, then the nearest the centre; and 8 spread
    // over the values of the least failing, so that a partner that must move the other way is tried too)
    const orden = [...lista].sort((a, b) => a.fallan - b.fallan || a.dist - b.dist);
    const pocos = orden.length ? orden.filter((c) => c.fallan === orden[0]!.fallan) : [];
    // (spread in the logarithm of the position's value: the nearest to 8 points evenly between its ends)
    const lv = (c: Cand) => Math.log(c.cambios[0]!.despues.valor);
    const rep = new Set<Cand>();
    if (pocos.length) {
      const lo = Math.min(...pocos.map(lv));
      const hi = Math.max(...pocos.map(lv));
      for (let k = 0; k < 8; k++) {
        const z = lo + ((hi - lo) * (k + 0.5)) / 8;
        rep.add(pocos.reduce((m, c) => (Math.abs(lv(c) - z) < Math.abs(lv(m) - z) ? c : m)));
      }
    }
    porPosicion[id] = [...new Set([...orden.slice(0, 16), ...rep])];
    repartidos[id] = rep;
  }
  if (!mejor)
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++)
        for (const [p, q] of [
          [ids[i]!, ids[j]!],
          [ids[j]!, ids[i]!],
        ] as const)
          for (const [k, a] of porPosicion[p]!.entries()) {
            const ca = a.cambios[0]!;
            // (the other position: its 16 best alone and, for the 4 best changes of this one, the networks nearest
            // what centres with it — a search per change, bounded for a large inventory)
            const otras: Combinacion[] = [...(k < 4 || repartidos[p]!.has(a) ? opciones(q, a.dd, CERCA_PAR, false) : []), ...porPosicion[q]!.map((b) => b.cambios[0]!.despues)];
            for (const c of otras) {
              if (mismaRed(c, d[q]!.combinacion)) continue;
              const dd: Diseno = { ...d, [ca.posicion]: a.dd[ca.posicion]!, [q]: { partes: catalogos[q]!.partes, combinacion: c } };
              const r = medir(dd);
              if (!r.ok || !Number.isFinite(r.x)) continue;
              const cb = { posicion: q, antes: d[q]!.combinacion, despues: c };
              const cambios = ids.indexOf(p) < ids.indexOf(q) ? [ca, cb] : [cb, ca];
              const cand: Cand = { dd, x: r.x, dist: dist(r.x), n: partes(dd), cambios, fallan: 0 };
              if (mejorQue(cand, mejor)) mejor = cand;
            }
          }
  const elegido = mejor as Cand | null;
  if (!elegido || (actual.ok && elegido.dist >= dist0 - 1e-9)) return null;
  return { cambios: elegido.cambios, diseno: elegido.dd, valor: elegido.x, centro, distancia: elegido.dist, nominal: true };
}

/** The worst-case band of one position's network (for the list «Su diseño»). */
export function bandaPosicion(e: EleccionPosicion, p: Posicion, v: DatosDiseno['variaciones']): { arriba: number; abajo: number } {
  return toleranciaPeor(e.combinacion, e.partes, (x) => toleranciaDe(x, p.tipo, v), p.tipo === 'condensador');
}

/** The tolerance of an E series (the book's table, cap02 sec-2.5), for a part the learner wrote with its series. */
export function toleranciaDeSerie(s: SerieE): number {
  return TOLERANCIA_SERIE[s];
}

// ------------------------------------------------------------------ the saved state

/** A design as the card saves it: per position, the leaves' values and the network's shape. */
export interface DisenoGuardado {
  posiciones: Record<string, { valores: number[]; red: Red }>;
  /** The learner's measurement of his copy, when he measured it. */
  medida?: { valor: number; U: number | null; unidad: string; fecha: number };
}

export function guardarDiseno(d: Diseno): DisenoGuardado['posiciones'] {
  const r: DisenoGuardado['posiciones'] = {};
  for (const [id, e] of Object.entries(d)) r[id] = { valores: e.partes.map((p) => p.valor), red: e.combinacion.red };
  return r;
}

/** A saved network rebuilt on today's parts (the bounded search may not list it): null if a part is gone. */
function reconstruir(red: Red, valores: readonly number[], cat: Catalogo): Combinacion | null {
  // (saved data from the store: checked as it is read)
  const mapa = (r: Red, prof: number): Red | null => {
    if (!r || typeof r !== 'object' || prof > 8) return null;
    if (r.t === 'pieza') {
      const v = valores[r.i];
      const i = typeof v !== 'number' ? -1 : cat.partes.findIndex((p) => Math.abs(p.valor / v - 1) < 1e-9);
      return i < 0 ? null : { t: 'pieza', i };
    }
    if ((r.t !== 'serie' && r.t !== 'paralelo') || !Array.isArray(r.h) || r.h.length < 2) return null;
    const h = r.h.map((x) => mapa(x, prof + 1));
    return h.every((x) => x) ? { t: r.t, h: h as Red[] } : null;
  };
  const r = mapa(red, 0);
  return r ? combinacionDeRed(r, cat.partes, cat.capacidad) : null;
}

/** A saved design back on today's catalogues (a part no longer in the inventory drops the position: null). */
export function recuperarDiseno(g: DisenoGuardado['posiciones'] | undefined, catalogos: Record<string, Catalogo>): Diseno {
  const d: Diseno = {};
  if (!g) return d;
  const clave = (r: Red, vs: readonly number[]): string => (r.t === 'pieza' ? String(Number(vs[r.i]!.toPrecision(9))) : `${r.t}(${r.h.map((h) => clave(h, vs)).sort().join(',')})`);
  for (const [id, x] of Object.entries(g)) {
    const cat = catalogos[id];
    if (!cat || !x || !Array.isArray(x.valores)) continue;
    const k = clave(x.red, x.valores);
    const vs = cat.partes.map((p) => p.valor);
    const c = cat.combinaciones.find((cc) => clave(cc.red, vs) === k) ?? reconstruir(x.red, x.valores, cat);
    if (c) d[id] = { partes: cat.partes, combinacion: c };
  }
  return d;
}
