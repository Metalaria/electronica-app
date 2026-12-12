// 4.0 (app40b, owner's point 3): the ladder of models — the same quantity with ever more real models: the steps the
// class computes with its own model (ideal, with second-order effects, with the load: expressions over the lessons'
// model), then the in-app SPICE simulation of the circuit (sim.ts), then the learner's bench measurement with its
// uncertainty (banco.ts, incertidumbre.ts). It shows where each model breaks: the step where the jump is (the largest
// relative change from one step to the next, unless the class names it), the learner's prediction placed among the
// steps, «¿La diferencia es real?» between the simulation and the bench, and «Rompa el último supuesto»: a value of
// the model (the signal's amplitude) moved by the learner, the simulation run again, the gain of the fundamental, the
// distortion and the two half cycles. Every number is the model's, the simulator's or the bench's. Pure: runs in Node.

import { compilar } from '../../../componentes/calculadoras/expresion.ts';
import type { EsquemaClase, TransitorioClase } from './sim.ts';
import type { MedidaBanco } from './banco.ts';
import { compararConReferencia, type Comparacion } from './incertidumbre.ts';

export interface EscalonModelo {
  id: string;
  /** «1 · Ideal» */
  titulo: string;
  /** «−g_{m}·R_{C}, del bloque 2» */
  detalle?: string;
  /** A calculation (or value) of the class's model, or an expression of its names. */
  calculo?: string;
  expr?: string;
  /** The book's blocks it comes from. */
  libro?: string[];
}

export interface DatosEscalera {
  /** What the ladder computes: «Ganancia», its SI unit and its significant figures. */
  magnitud: { rotulo: string; unidad: string; cifras?: number };
  escalones: EscalonModelo[];
  simulacion?: {
    titulo: string;
    detalle?: string;
    esquema: EsquemaClase;
    /** The schematic's curves (observables `tran`) of the input and the output (default «entrada» and «salida»). */
    entrada?: string;
    salida?: string;
    /**
     * 4.1 (app41-motor4): a circuit that is not periodic (an RC or RL switched at t = 0, a step into an RLC): the row
     * is ONE value of the transient from t = 0 (sim.ts simularMedidaTransitoria) — the time to a level, the value at a
     * time or the peak —, not the gain of the fundamentals. Never with `entrada`/`salida` nor with `romper`.
     */
    transitorio?: TransitorioClase;
  };
  banco?: { titulo: string; detalle?: string; medida: MedidaBanco };
  /** The index (from 0, over all the rows) of the step where the jump is; default: found. */
  salto?: number;
  /** What the class says about a prediction between two rows (indices from 0): the first that fits. */
  comentarios?: { entre: [number, number]; texto: string }[];
  /** «Rompa el último supuesto»: the model's value that moves (the source's amplitude), its range and texts. */
  romper?: {
    titulo: string;
    texto: string;
    valor: string;
    min: number;
    max: number;
    paso: number;
    rotulo: string;
    /** How unequal the half cycles may be before the class says «ya no son iguales» (fraction), and its texts. */
    umbral?: number;
    iguales?: string;
    distintos?: string;
    /** A misconception of the course's catalogue to note when the learner breaks it (ENCARGO point 6). */
    error?: string;
  };
}

export type OrigenFila = 'modelo' | 'simulacion' | 'banco';

export interface FilaEscalera {
  id: string;
  titulo: string;
  detalle: string;
  origen: OrigenFila;
  /** null: not there yet (the simulation running, the bench not measured) or failed (`error`). */
  valor: number | null;
  /** The bench's expanded uncertainty (U), when it is the bench's row. */
  U?: number | null;
  error?: string;
}

/** The model's rows of the ladder, with the class's values (its `fijar` included). */
export function filasModelo(d: DatosEscalera, valores: Readonly<Record<string, number>>): FilaEscalera[] {
  return d.escalones.map((e) => {
    let valor: number | null = null;
    let error: string | undefined;
    try {
      const v = e.calculo ? valores[e.calculo] : e.expr ? compilar(e.expr)(valores as Record<string, number>) : undefined;
      if (v !== undefined && Number.isFinite(v)) valor = v;
      else error = 'El modelo no da un número en este escalón.';
    } catch (x) {
      error = x instanceof Error ? x.message : String(x);
    }
    return { id: e.id, titulo: e.titulo, detalle: e.detalle ?? '', origen: 'modelo', valor, ...(error ? { error } : {}) };
  });
}

/**
 * Where the jump is: the row whose value changes most from the one before it (relative to the larger of the two),
 * among the rows with a value; the class may name it instead. −1 with fewer than two values.
 */
export function salto(filas: readonly FilaEscalera[], forzado?: number): number {
  if (forzado !== undefined && forzado >= 0 && forzado < filas.length) return forzado;
  let mejor = -1;
  let cambio = -1;
  let previo: number | null = null;
  filas.forEach((f, i) => {
    if (f.valor === null) return;
    if (previo !== null) {
      const den = Math.max(Math.abs(previo), Math.abs(f.valor)) || 1;
      const c = Math.abs(f.valor - previo) / den;
      if (c > cambio) {
        cambio = c;
        mejor = i;
      }
    }
    previo = f.valor;
  });
  return mejor;
}

/** The bars' lengths: each row's |value| over the largest |value| of the ladder (0..1). */
export function anchos(filas: readonly FilaEscalera[]): number[] {
  const m = Math.max(0, ...filas.map((f) => (f.valor === null ? 0 : Math.abs(f.valor))));
  return filas.map((f) => (f.valor === null || m === 0 ? 0 : Math.abs(f.valor) / m));
}

export interface Situacion {
  /** Between rows i and j (consecutive rows with values), or at the nearest row when outside them all. */
  entre: [number, number] | null;
  cercana: number;
  comentario: string | null;
}

/** The learner's prediction among the rows: between which consecutive ones it falls, and the class's comment. */
export function situarPrediccion(p: number, filas: readonly FilaEscalera[], d: DatosEscalera): Situacion | null {
  const con = filas.map((f, i) => ({ v: f.valor, i })).filter((x): x is { v: number; i: number } => x.v !== null);
  if (!con.length || !Number.isFinite(p)) return null;
  let entre: [number, number] | null = null;
  for (let k = 0; k + 1 < con.length; k++) {
    const a = con[k]!;
    const b = con[k + 1]!;
    if ((p - a.v) * (p - b.v) <= 0) {
      entre = [a.i, b.i];
      break;
    }
  }
  const cercana = con.reduce((m, x) => (Math.abs(x.v - p) < Math.abs(con[m]!.v - p) ? con.indexOf(x) : m), 0);
  const ci = con[cercana]!.i;
  const comentario = entre ? (d.comentarios?.find((c) => c.entre[0] === entre![0] && c.entre[1] === entre![1])?.texto ?? null) : null;
  return { entre, cercana: ci, comentario };
}

/** «¿La diferencia es real?» between the simulation and the bench (the simulation taken as exact). */
export function diferenciaReal(sim: number | null, banco: number | null, U: number | null, unidad = ''): Comparacion | null {
  if (sim === null || banco === null) return null;
  return compararConReferencia(banco, U, sim, 0, { medido: 'su banco', referencia: 'la simulación' }, unidad);
}

/** The text of the half cycles' verdict: the class's sentence for its threshold, or null without one. */
export function textoSemiciclos(d: DatosEscalera['romper'], asimetria: number): string | null {
  if (!d || d.umbral === undefined) return null;
  return Math.abs(asimetria) > d.umbral ? (d.distintos ?? null) : (d.iguales ?? null);
}
