// 3.0 (owner's point 2): the simulation of the flow, on the app's own SPICE path (simulador/cliente.svelte.ts
// simularTexto, the WebAssembly ngspice of the editor and of the bench; the tests pass the same engine run in Node), and
// the tolerance band of 2.3 (lib/banda-real: the same sets of part values, variantes.ts juegosDeValores, applied with
// aplicarJuego, and bandaDe): one run per set, the nominal one first.
//
//   - DC: an operating point (.op) per set; the reader's supplies at the value he MEASURED when he has measured them
//     (else at the value written in the circuit, and the page says so): the node voltages and the current through each
//     resistor ((V(a) − V(b)) / R of the same run).
//   - AC: an AC sweep (.ac, 100 points per decade) per set with the generator's source at «AC 1» (and no other source
//     with an AC value): the gain |V(node)| / |V(input)| of each node. The comparison scales it by the input the reader
//     MEASURED, and reads it at the REAL frequency of each point (the one the FNIRSI's divider makes, not the one asked
//     for) by interpolating the sweep (linear in log f; the sweep is dense enough that the curve between two of its points
//     is a straight line to far better than the instruments read).
// Pure TypeScript: runs in Node (the simulator is a parameter).

import type { Simulacion } from '../../simulador/motor/simular.ts';
import { bandaDe, type BandaValor } from '../banda-real/banda.ts';
import { aplicarJuego, juegosDeValores, type Juego } from '../banda-real/variantes.ts';
import type { CircuitoMedible, FuenteCircuito } from './circuito.ts';
import type { PuntoMedida } from './puntos.ts';

export type Simulador = (texto: string) => Promise<Simulacion>;

/** Points per decade of the AC sweep. */
export const PUNTOS_DECADA = 100;

/** The netlist with the line of element `nombre` (and its «+» continuations) replaced by `nueva`. */
export function sustituirLinea(texto: string, nombre: string, nueva: string): string {
  const lineas = texto.split('\n');
  const re = new RegExp(`^\\s*${nombre.replace(/[^A-Za-z0-9_]/g, '')}\\s`, 'i');
  const i = lineas.findIndex((l) => re.test(l));
  if (i < 0) return texto;
  let j = i + 1;
  while (j < lineas.length && /^\s*\+/.test(lineas[j]!)) j++;
  lineas.splice(i, j - i, nueva);
  return lineas.join('\n');
}

const num = (v: number) => v.toExponential(6);

/** A source line at a DC value only. */
export const lineaContinua = (f: FuenteCircuito, v: number) => `${f.nombre} ${f.mas} ${f.menos} DC ${num(v)}`;

/** The circuit's text for one set of part values, with the supplies at `alimentacion` (name → V) where given. */
export function textoJuego(c: CircuitoMedible, juego: Juego, alimentacion: Record<string, number> = {}): string {
  let t = aplicarJuego(c.texto, juego).texto;
  for (const f of c.alimentaciones) if (alimentacion[f.nombre] !== undefined) t = sustituirLinea(t, f.nombre, lineaContinua(f, alimentacion[f.nombre]!));
  return t.replace(/\s+$/, '');
}

/** The DC netlist of one set (an operating point). */
export function netlistDc(c: CircuitoMedible, juego: Juego, alimentacion: Record<string, number> = {}): string {
  // (the generator gives no DC on the bench: its table is a sine about the middle, and its own offset is not modelled)
  let t = textoJuego(c, juego, alimentacion);
  if (c.generador) t = sustituirLinea(t, c.generador.nombre, lineaContinua(c.generador, 0));
  return `${t}\n.op\n.end\n`;
}

/** The AC netlist of one set: the generator's source at AC 1, the other sources without their AC value. */
export function netlistAc(c: CircuitoMedible, juego: Juego, fmin: number, fmax: number): string {
  const g = c.generador;
  if (!g) throw new Error('El circuito no tiene una fuente para el generador.');
  let t = textoJuego(c, juego);
  // (another source's «AC magnitude [phase]» would add to the response: removed, its DC and shape kept)
  const NUMERO = String.raw`[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?[a-zA-Zµ]*`;
  const AC = new RegExp(String.raw`\s+AC\s+${NUMERO}(?:\s+${NUMERO})?(?=\s|$)`, 'i');
  for (const f of c.fuentes) {
    if (f === g) continue;
    const sinAc = f.linea.replace(AC, '');
    if (sinAc !== f.linea) t = sustituirLinea(t, f.nombre, sinAc);
  }
  t = sustituirLinea(t, g.nombre, `${g.nombre} ${g.mas} ${g.menos} DC 0 AC 1`);
  return `${t}\n.ac dec ${PUNTOS_DECADA} ${num(fmin)} ${num(fmax)}\n.end\n`;
}

/** A node's vector among a plot's: «v(out)» or «out», any case. */
function vector<T extends { nombre: string }>(vs: readonly T[], nodo: string): T | undefined {
  const n = nodo.toLowerCase();
  return vs.find((v) => v.nombre.toLowerCase() === `v(${n})`) ?? vs.find((v) => v.nombre.toLowerCase() === n);
}

export interface ValoresDc {
  /** Node voltages (lower-case node → V). */
  v: Record<string, number>;
}

/** The operating point of a run, or the reason it has none. */
export function leerDc(sim: Simulacion, nodos: readonly string[]): ValoresDc | string {
  if (sim.ejecucion.fallo) return sim.ejecucion.fallo;
  const g = sim.ejecucion.graficas.find((x) => x.analisis.toLowerCase().startsWith('operating') || x.id.toLowerCase().startsWith('op'));
  if (!g) return sim.salida.errores.join(' ') || 'El simulador no ha dado el punto de trabajo.';
  const v: Record<string, number> = {};
  for (const n of nodos) {
    const x = vector(g.vectores, n);
    if (x && Number.isFinite(x.re[0])) v[n.toLowerCase()] = x.re[0]!;
  }
  return { v };
}

export interface CurvaAc {
  /** Frequencies of the sweep (Hz). */
  f: number[];
  /** |V(node)| / |V(input)| at each, per node (lower case). */
  ganancia: Record<string, number[]>;
}

export function leerAc(sim: Simulacion, nodos: readonly string[], entrada: string): CurvaAc | string {
  if (sim.ejecucion.fallo) return sim.ejecucion.fallo;
  const g = sim.ejecucion.graficas.find((x) => x.analisis.toLowerCase().startsWith('ac'));
  if (!g || !g.vectores.length) return sim.salida.errores.join(' ') || 'El simulador no ha dado el barrido de alterna.';
  const f = Array.from(g.vectores[0]!.re);
  const mod = (x: { re: Float64Array; im: Float64Array | null }, k: number) => Math.hypot(x.re[k] ?? 0, x.im?.[k] ?? 0);
  const vin = vector(g.vectores, entrada);
  const ganancia: Record<string, number[]> = {};
  for (const n of nodos) {
    const x = vector(g.vectores, n);
    if (!x) continue;
    ganancia[n.toLowerCase()] = f.map((_, k) => {
      const d = vin ? mod(vin, k) : 1;
      return d > 0 ? mod(x, k) / d : NaN;
    });
  }
  return { f, ganancia };
}

/** The band of the DC values: per node («v:<node>»), per resistor current («i:<R>»). */
export type BandasDc = Record<string, BandaValor>;

export interface BandaAc {
  f: number[];
  /** Per node (lower case): the nominal gain and its band at each frequency. */
  nodos: Record<string, { nominal: number[]; min: number[]; max: number[] }>;
}

export interface SimulacionCircuito {
  /** Sets of part values run (the nominal one first). */
  corridas: number;
  dc: BandasDc | null;
  /** The supplies the DC runs used (V) and whether they were measured. */
  alimentacion: Record<string, { v: number; medida: boolean }>;
  ac: BandaAc | null;
  /** Runs that failed (their reason), in Spanish. */
  errores: string[];
  ms: number;
}

export interface OpcionesSimulacion {
  /** Measured supplies (name → V); the others at the circuit's value. */
  alimentacion?: Record<string, number>;
  /** Range of the AC sweep (Hz). */
  fmin?: number;
  fmax?: number;
  /** DC and AC wanted (default: what the points need). */
  dc?: boolean;
  ac?: boolean;
  alAvanzar?: (hechas: number, total: number) => void;
}

/** What the points need: an operating point (DC points) and/or an AC sweep (AC points). */
export function necesita(puntos: readonly PuntoMedida[]): { dc: boolean; ac: boolean } {
  return { dc: puntos.some((p) => p.tipo === 'vdc' || p.tipo === 'idc'), ac: puntos.some((p) => p.tipo === 'vac') };
}

/** The circuit simulated over its tolerance band. */
export async function simularCircuito(c: CircuitoMedible, puntos: readonly PuntoMedida[], simular: Simulador, o: OpcionesSimulacion = {}): Promise<SimulacionCircuito> {
  const t0 = Date.now();
  const n = necesita(puntos);
  const quiereDc = o.dc ?? n.dc;
  const quiereAc = (o.ac ?? n.ac) && !!c.generador && c.lineal;
  const juegos = juegosDeValores(c.piezas);
  const total = juegos.length * ((quiereDc ? 1 : 0) + (quiereAc ? 1 : 0));
  let hechas = 0;
  o.alAvanzar?.(0, total);
  const errores: string[] = [];
  const alimentacion: SimulacionCircuito['alimentacion'] = {};
  for (const f of c.alimentaciones) alimentacion[f.nombre] = o.alimentacion?.[f.nombre] !== undefined ? { v: o.alimentacion[f.nombre]!, medida: true } : { v: f.dc, medida: false };
  let dc: BandasDc | null = null;
  if (quiereDc) {
    const vals: Record<string, (number | null)[]> = {};
    const push = (k: string, v: number | null) => (vals[k] ??= []).push(v);
    for (const j of juegos) {
      let r: ValoresDc | string;
      try {
        r = leerDc(await simular(netlistDc(c, j, o.alimentacion)), c.nodos);
      } catch (e) {
        r = e instanceof Error ? e.message : String(e);
      }
      if (typeof r === 'string') {
        if (!errores.includes(r)) errores.push(r);
        for (const nd of c.nodos) push(`v:${nd.toLowerCase()}`, null);
        for (const R of c.resistencias) push(`i:${R.nombre}`, null);
      } else {
        for (const nd of c.nodos) push(`v:${nd.toLowerCase()}`, r.v[nd.toLowerCase()] ?? null);
        for (const R of c.resistencias) {
          const va = /^(0|gnd)$/i.test(R.a) ? 0 : r.v[R.a.toLowerCase()];
          const vb = /^(0|gnd)$/i.test(R.b) ? 0 : r.v[R.b.toLowerCase()];
          const valor = j[R.nombre] ?? R.valor;
          push(`i:${R.nombre}`, va !== undefined && vb !== undefined ? (va - vb) / valor : null);
        }
      }
      o.alAvanzar?.(++hechas, total);
    }
    dc = {};
    for (const [k, v] of Object.entries(vals)) {
      const b = bandaDe(v);
      if (b) dc[k] = b;
    }
  }
  let ac: BandaAc | null = null;
  if (quiereAc) {
    const fmin = Math.max(0.5, o.fmin ?? 10);
    const fmax = Math.max(fmin * 10, o.fmax ?? 100_000);
    const curvas: CurvaAc[] = [];
    for (const j of juegos) {
      let r: CurvaAc | string;
      try {
        r = leerAc(await simular(netlistAc(c, j, fmin, fmax)), c.nodos, c.generador!.mas);
      } catch (e) {
        r = e instanceof Error ? e.message : String(e);
      }
      if (typeof r === 'string') {
        if (!errores.includes(r)) errores.push(r);
      } else curvas.push(r);
      o.alAvanzar?.(++hechas, total);
    }
    // (the nominal run is the first; without it there is no band)
    const nom = curvas[0];
    if (nom && curvas.length === juegos.length) {
      ac = { f: nom.f, nodos: {} };
      for (const nodo of Object.keys(nom.ganancia)) {
        const nominal = nom.ganancia[nodo]!;
        const min = nominal.map((_, k) => Math.min(...curvas.map((cv) => cv.ganancia[nodo]?.[k] ?? NaN).filter(Number.isFinite)));
        const max = nominal.map((_, k) => Math.max(...curvas.map((cv) => cv.ganancia[nodo]?.[k] ?? NaN).filter(Number.isFinite)));
        ac.nodos[nodo] = { nominal, min, max };
      }
    }
  }
  return { corridas: juegos.length, dc, alimentacion, ac, errores, ms: Date.now() - t0 };
}

/** Linear interpolation in log f of `y` (sampled at `f`, rising) at `x`; null outside the sweep. */
export function interpolarLog(f: readonly number[], y: readonly number[], x: number): number | null {
  if (!(x > 0) || f.length < 2 || x < f[0]! * (1 - 1e-9) || x > f[f.length - 1]! * (1 + 1e-9)) return null;
  let k = 0;
  while (k < f.length - 2 && f[k + 1]! < x) k++;
  const a = Math.log10(f[k]!);
  const b = Math.log10(f[k + 1]!);
  const t = b > a ? (Math.log10(x) - a) / (b - a) : 0;
  const r = y[k]! + Math.max(0, Math.min(1, t)) * (y[k + 1]! - y[k]!);
  return Number.isFinite(r) ? r : null;
}

/** The AC band of `nodo` at the frequency `f` (Hz), for an input of `vin` (V rms): the expected V rms and its band. */
export function bandaAcEn(ac: BandaAc, nodo: string, f: number, vin: number): BandaValor | null {
  const n = ac.nodos[nodo.toLowerCase()];
  if (!n) return null;
  const nominal = interpolarLog(ac.f, n.nominal, f);
  const min = interpolarLog(ac.f, n.min, f);
  const max = interpolarLog(ac.f, n.max, f);
  if (nominal === null || min === null || max === null) return null;
  return { nominal: nominal * vin, min: Math.min(min, nominal) * vin, max: Math.max(max, nominal) * vin, n: 0 };
}
