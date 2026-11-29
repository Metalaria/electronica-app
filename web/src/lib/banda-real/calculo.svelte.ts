// 2.3: the tolerance band of a practice's bench, computed in the simulator's own Web Worker (simularTexto), one run
// per set of part values (variantes.ts), and kept for the panel (BandaReal.svelte) and for «Capturar para el libro».
//
// Each run is the bench's own netlist (the instruments' loads, probes, coupling and generator included) with the part
// values of its set, read the way the bench reads its instruments: a multimeter's exact value for its function and
// range (motor/dmm.ts valorExacto, before the display's digits), an oscilloscope channel's wave resampled at the
// screen's 25 samples per division. Plus, for voltages, one .tf per measured point on the circuit without
// instruments: its DC source resistance, for the «loading» cause (causas.ts).
//
// The simulator runs one netlist at a time and a new request replaces the running one: the band starts only when the
// bench has its result, and a run replaced by the bench (it changed: a lead, a setting) ends the band («de otro
// montaje»), while one replaced by anything else is tried again once the bench is idle.

import type { Banco, Datos } from '../../componentes/instrumentos/banco.svelte.ts';
import { leerDatos, senalDmmDe } from '../../componentes/instrumentos/banco.svelte.ts';
import { planificar } from '../../componentes/instrumentos/motor/montaje.ts';
import { valorExacto, type Funcion } from '../../componentes/instrumentos/motor/dmm.ts';
import { remuestrear } from '../../componentes/instrumentos/motor/senal.ts';
import { FORMAS } from '../../componentes/instrumentos/motor/generador.ts';
import { simularTexto, SimulacionCancelada } from '../../simulador/cliente.svelte';
import { bandaDe, medidasOnda, type BandaValor } from './banda.ts';
import { piezasDe, type Pieza } from './tolerancias.ts';
import { aplicarJuego, juegosDeValores } from './variantes.ts';
import type { GeneradorComparable } from './causas.ts';

export type Unidad = 'V' | 'A' | 'Ω' | 'F' | 'Hz';

export interface BandaMedidor {
  id: 'bm' | 'fn';
  nombre: 'Brymen' | 'FNIRSI';
  unidad: Unidad;
  /** The kind of value: DC, AC (RMS), AC+DC; null for Ω, F, Hz. */
  acdc: 'cc' | 'ca' | 'cacc' | null;
  banda: BandaValor;
  /** DC source resistance between its leads (voltage only, circuit powered), Ω. */
  rs: number | null;
}

export interface BandaCanal {
  canal: 0 | 1;
  /** Seconds per sample (the screen's: time per division / 25) and per division. */
  dt: number;
  sDiv: number;
  /** One wave per run (the nominal one first), volts at the probe tip, from the start of the screen's span. */
  corridas: Float64Array[];
  vpp: BandaValor;
  media: BandaValor;
  f: BandaValor | null;
  x10: boolean;
  ac: boolean;
  /** DC source resistance of the probed point (Ω), or null. */
  rs: number | null;
  /** The simulated FNIRSI's trigger on this channel: its level (V) and edge; level null when it triggers on the other. */
  disparo: { nivel: number | null; subida: boolean };
}

export interface ResultadoBanda {
  /** The bench netlist it belongs to (b.plan.netlist when it was computed). */
  clave: string;
  piezas: Pieza[];
  corridas: number;
  medidores: BandaMedidor[];
  canales: BandaCanal[];
  /** The simulated generator, when the practice drives the circuit with it. */
  generador: GeneradorComparable | null;
  ms: number;
}

/** What a function's value is (its unit and kind), or null for those the band does not cover (dBm, %, °C…). */
export function tipoDeMedida(fn: Funcion | null): { unidad: Unidad; acdc: BandaMedidor['acdc'] } | null {
  switch (fn?.medida) {
    case 'vdc':
    case 'diodo':
      return { unidad: 'V', acdc: 'cc' };
    case 'vac':
      return { unidad: 'V', acdc: 'ca' };
    case 'vacdc':
      return { unidad: 'V', acdc: 'cacc' };
    case 'idc':
      return { unidad: 'A', acdc: 'cc' };
    case 'iac':
      return { unidad: 'A', acdc: 'ca' };
    case 'iacdc':
      return { unidad: 'A', acdc: 'cacc' };
    case 'ohm':
    case 'cont':
      return { unidad: 'Ω', acdc: null };
    case 'cap':
      return { unidad: 'F', acdc: null };
    case 'hz':
      return { unidad: 'Hz', acdc: null };
    default:
      return null;
  }
}

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class BandaObsoleta extends Error {
  constructor() {
    super('El montaje ha cambiado mientras se calculaba la banda: vuelva a calcularla.');
  }
}

/** Waits until the bench has the result of its current netlist (at most `ms`). */
async function bancoQuieto(b: Banco, ms = 120_000): Promise<void> {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    if (!b.simulando && b.datos && b.datos.plan.netlist === b.plan.netlist) return;
    await espera(100);
  }
  throw new Error('El banco no termina de simular: vuelva a intentarlo.');
}

/** One run of the band: replaced by the bench (it changed) ends the band; replaced by anything else, tried again. */
async function correr(b: Banco, clave: string, texto: string) {
  for (let intento = 0; ; intento++) {
    try {
      return await simularTexto(texto);
    } catch (e) {
      if (!(e instanceof SimulacionCancelada)) throw e;
      if (b.plan.netlist !== clave) throw new BandaObsoleta();
      if (intento >= 5) throw new Error('El simulador estaba ocupado y no se ha podido calcular la banda: vuelva a intentarlo.');
      await espera(700);
      await bancoQuieto(b);
      if (b.plan.netlist !== clave) throw new BandaObsoleta();
    }
  }
}

/** The DC source resistance between `p` and `n` (Ω) of the circuit without instruments, with the nominal values. */
async function resistenciaFuente(b: Banco, clave: string, p: string, n: string): Promise<number | null> {
  const f = b.fnirsi;
  const plan = planificar({
    circuito: b.circuito,
    alimentado: b.alimentado,
    dmms: [],
    canales: [],
    osciloscopio: null,
    generador: b.fuenteGenerador ? { fuente: b.fuenteGenerador, dds: f.encendido ? f.dds : { ...f.dds, salida: false } } : null,
    asentamiento: 0,
    ventanaDmm: 0.2,
  });
  const cuerpo = plan.netlist
    .split('\n')
    .filter((l) => !/^\s*\.(save|op|tran|ac|end)\b/i.test(l))
    .join('\n')
    .replace(/\s+$/, '');
  const salida = n === '0' ? `v(${p})` : `v(${p},${n})`;
  const texto = `${cuerpo}\n* ---- resistencia de fuente (banda de tolerancias) ----\nV__tf __tf 0 DC 0\nR__tf __tf 0 1k\n.tf ${salida} V__tf\n.end\n`;
  try {
    const sim = await correr(b, clave, texto);
    for (const g of sim.ejecucion.graficas)
      for (const v of g.vectores) if (/^v?\(?output_impedance/i.test(v.nombre)) return Number.isFinite(v.re[0]) ? Math.abs(v.re[0]!) : null;
  } catch (e) {
    if (e instanceof BandaObsoleta) throw e;
  }
  return null;
}

/** The band of the bench as it is now. `alAvanzar(hechas, total)` reports progress. */
export async function calcularBanda(b: Banco, circuitoId: string, alAvanzar?: (hechas: number, total: number) => void): Promise<ResultadoBanda> {
  const t0 = performance.now();
  await bancoQuieto(b);
  const clave = b.plan.netlist;
  const plan = b.plan;
  const piezas = piezasDe(circuitoId, b.texto);
  const juegos = juegosDeValores(piezas);
  // the instruments as they are now (a reading must not move them: their own state is not touched)
  const bm = b.brymen;
  const fnI = b.fnirsi;
  const medidores: { id: 'bm' | 'fn'; nombre: 'Brymen' | 'FNIRSI'; fn: Funcion; opc: { rangoPrimario: number; dbmRef: number; modoTemp: number }; tipo: NonNullable<ReturnType<typeof tipoDeMedida>>; conexion: ReturnType<Banco['conexionDe']> }[] = [];
  const cbm = b.conexionDe(b.bm);
  const tbm = tipoDeMedida(bm.primaria);
  if (cbm && bm.primaria && tbm && bm.posicion.id !== 'off' && !(bm.esCorriente && bm.borne === 'V'))
    medidores.push({ id: 'bm', nombre: 'Brymen', fn: bm.primaria, opc: { rangoPrimario: bm.rango, dbmRef: 600, modoTemp: 0 }, tipo: tbm, conexion: cbm });
  const cfn = b.conexionDe(b.fn);
  const tfn = tipoDeMedida(fnI.funcionDmm);
  if (cfn && fnI.encendido && fnI.modo === 'dmm' && fnI.funcionDmm && tfn)
    medidores.push({ id: 'fn', nombre: 'FNIRSI', fn: fnI.funcionDmm, opc: { rangoPrimario: fnI.rangoDmm, dbmRef: 600, modoTemp: 0 }, tipo: tfn, conexion: cfn });
  const canales = ([0, 1] as const).filter((k) => fnI.encendido && fnI.modo === 'osc' && fnI.canales[k]!.on && plan.nodos[k === 0 ? 'ch1' : 'ch2']);
  const sDiv = fnI.sDiv;
  const dt = sDiv / 25;
  const valores: Record<string, (number | null)[]> = {};
  const ondas: Record<number, Float64Array[]> = { 0: [], 1: [] };
  const conRs = medidores.filter((m) => m.tipo.unidad === 'V' && m.conexion?.tipo === 'nodos' && b.alimentado);
  const total = juegos.length + conRs.length + (b.alimentado ? canales.length : 0);
  let hechas = 0;
  alAvanzar?.(hechas, total);
  for (const j of juegos) {
    const { texto } = aplicarJuego(clave, j);
    const sim = await correr(b, clave, texto);
    const d: Datos = leerDatos(sim, plan);
    for (const m of medidores) {
      const s = senalDmmDe(d, m.id, b.t1, b.t2);
      const v = s ? valorExacto(m.fn, s, m.opc).x : null;
      (valores[m.id] ??= []).push(v !== null && Number.isFinite(v) ? v : null);
    }
    for (const k of canales) {
      const nodo = plan.nodos[k === 0 ? 'ch1' : 'ch2']!;
      const y = d.t ? d.tran.get(`v(${nodo})`) : undefined;
      const span = 2.4 * 12 * sDiv;
      if (d.t && y && plan.tran) {
        const desde = Math.max(plan.tran.inicio, d.t[0]!);
        const hasta = Math.min(d.t[d.t.length - 1]!, desde + span);
        const n = Math.max(2, Math.floor((hasta - desde) / dt));
        ondas[k]!.push(remuestrear({ t: d.t, y }, desde, desde + n * dt, n));
      } else ondas[k]!.push(new Float64Array(Math.round(span / dt)).fill(d.op.get(`v(${nodo})`) ?? 0));
    }
    alAvanzar?.(++hechas, total);
  }
  const res: ResultadoBanda = { clave, piezas, corridas: juegos.length, medidores: [], canales: [], generador: null, ms: 0 };
  for (const m of medidores) {
    const banda = bandaDe(valores[m.id] ?? []);
    if (!banda) continue;
    let rs: number | null = null;
    if (conRs.includes(m) && m.conexion?.tipo === 'nodos') {
      rs = await resistenciaFuente(b, clave, m.conexion.rojo, m.conexion.negro);
      alAvanzar?.(++hechas, total);
    }
    res.medidores.push({ id: m.id, nombre: m.nombre, unidad: m.tipo.unidad, acdc: m.tipo.acdc, banda, rs });
  }
  for (const k of canales) {
    const corridas = ondas[k]!;
    const med = corridas.map((c) => medidasOnda(c, dt));
    const vpp = bandaDe(med.map((x) => x.vpp));
    const media = bandaDe(med.map((x) => x.media));
    if (!vpp || !media) continue;
    const f = bandaDe(med.map((x) => x.f));
    const ch = fnI.canales[k]!;
    let rs: number | null = null;
    if (b.alimentado) {
      const punta = b.sondas[k === 0 ? 'ch1' : 'ch2'];
      if (punta) rs = await resistenciaFuente(b, clave, punta, b.sondas.masa);
      alAvanzar?.(++hechas, total);
    }
    const dsp = fnI.disparo;
    res.canales.push({ canal: k, dt, sDiv, corridas, vpp, media, f, x10: ch.sondaX10, ac: ch.ac, rs, disparo: { nivel: dsp.fuente === k ? dsp.nivel : null, subida: dsp.subida } });
  }
  if (b.fuenteGenerador && fnI.encendido && fnI.dds.salida) {
    const i = FORMAS.findIndex((x) => x.id === fnI.dds.forma);
    res.generador = { indice: i, nombre: FORMAS[i]?.nombre ?? fnI.dds.forma, frecuencia: fnI.dds.frecuencia, amplitud: fnI.dds.amplitud };
  }
  res.ms = Math.round(performance.now() - t0);
  return res;
}

export interface ContextoBanda {
  practica: number;
  libro: string;
  banco: Banco;
  /** The circuit key (practicas/circuitos.ts) of the variant on the bench. */
  circuito: () => string;
}

/** The band of the practice on screen, shared by its panel and the real instruments' «Capturar para el libro». */
class EstadoBanda {
  contexto = $state.raw<ContextoBanda | null>(null);
  estado = $state<'nada' | 'calculando' | 'lista' | 'error'>('nada');
  hechas = $state(0);
  total = $state(0);
  mensaje = $state('');
  resultado = $state.raw<ResultadoBanda | null>(null);
  private enCurso: Promise<ResultadoBanda | null> | null = null;

  fijar(c: ContextoBanda): void {
    this.contexto = c;
    this.resultado = null;
    this.estado = 'nada';
    this.mensaje = '';
  }

  soltar(c: ContextoBanda): void {
    if (this.contexto !== c) return;
    this.contexto = null;
    this.resultado = null;
    this.estado = 'nada';
  }

  /** The band belongs to the bench as it is now. */
  get vigente(): boolean {
    const c = this.contexto;
    return !!c && !!this.resultado && this.resultado.clave === c.banco.plan.netlist;
  }

  /** Computes the band for the bench as it is (the running computation, when there is one). */
  calcular(): Promise<ResultadoBanda | null> {
    if (this.enCurso) return this.enCurso;
    const c = this.contexto;
    if (!c) return Promise.resolve(null);
    this.estado = 'calculando';
    this.mensaje = '';
    this.hechas = 0;
    this.total = 0;
    this.enCurso = calcularBanda(c.banco, c.circuito(), (h, t) => {
      this.hechas = h;
      this.total = t;
    })
      .then((r) => {
        if (this.contexto !== c) return null;
        this.resultado = r;
        this.estado = 'lista';
        return r;
      })
      .catch((e: unknown) => {
        if (this.contexto === c) {
          this.estado = 'error';
          this.mensaje = e instanceof Error ? e.message : String(e);
        }
        return null;
      })
      .finally(() => {
        this.enCurso = null;
      });
    return this.enCurso;
  }
}

export const bandaPractica = new EstadoBanda();
