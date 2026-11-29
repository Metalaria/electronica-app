// 2.3: the parts of each practice's circuit that have a tolerance, for the band of expected results (banda.ts).
//
// Only real parts are drawn within a tolerance: resistors, capacitors and inductors that the reader puts on the
// breadboard. What the book's netlists add to model something else is left at its value: a source's or a
// transformer's internal resistance (RS of practice 4), an inductor's copper (RCU of practice 9), a capacitor's ESR and
// ESL (practice 12), a gate's output resistance (RO of practice 10), and the 1 MΩ that only give a behavioural source
// a DC path (RL of practice 6, RAM of practice 11, ROUT of practice 7). Diodes, LEDs and transistors are models, not
// a value with a tolerance: they are not varied either (said on screen).
//
// The tolerance of each part is the book's where the book gives it (chapter 22: «Con tolerancia del 5 %» in practice
// 1; «un 10 % de tolerancia en C» in practice 9), and otherwise the default of the brief: 5 % for resistors and 10 %
// for capacitors. The book gives no figure for inductors: 10 % is assumed, as for capacitors, and said on screen.
// Plain TypeScript (no Svelte): it runs in Node too.

import { leerCircuito } from '../../componentes/instrumentos/motor/circuito.ts';
import { numeroSpice } from '../../simulador/motor/netlist.ts';

export type TipoPieza = 'R' | 'C' | 'L';

/** Default tolerances (fraction), said on screen. */
export const TOLERANCIA_DEFECTO: Record<TipoPieza, number> = { R: 0.05, C: 0.1, L: 0.1 };

export interface Pieza {
  /** Element name as written in the netlist (R1, C1, L1…). */
  nombre: string;
  tipo: TipoPieza;
  /** Nominal value (Ω, F, H). */
  nominal: number;
  /** Relative tolerance (0.05 = ±5 %). */
  tol: number;
  /** Where the tolerance comes from: the book (with the section that says it) or the default. */
  origen: { libro: string } | 'defecto';
}

/** The parts with a tolerance in each circuit of practicas/circuitos.ts (by key), and the book's own figures. */
export const PIEZAS: Record<string, { nombre: string; tol?: number; libro?: string }[]> = {
  p1: [{ nombre: 'R1', tol: 0.05, libro: 'sec-22.1' }, { nombre: 'R2', tol: 0.05, libro: 'sec-22.1' }],
  p1_alta: [{ nombre: 'R1', tol: 0.05, libro: 'sec-22.1' }, { nombre: 'R2', tol: 0.05, libro: 'sec-22.1' }],
  p1_led: [{ nombre: 'R1', tol: 0.05, libro: 'sec-22.1' }, { nombre: 'R2', tol: 0.05, libro: 'sec-22.1' }, { nombre: 'RL', tol: 0.05, libro: 'sec-22.1' }],
  p2: [{ nombre: 'R1' }, { nombre: 'C1' }],
  p2_lenta: [{ nombre: 'R1' }, { nombre: 'C1' }],
  p3: [{ nombre: 'R1' }],
  p3_suelto: [],
  p3_xy: [{ nombre: 'R1' }],
  p4: [{ nombre: 'C1' }, { nombre: 'RL' }],
  p4_sinC: [{ nombre: 'RL' }],
  p5: [{ nombre: 'R1' }, { nombre: 'C1' }],
  p6: [],
  p7: [{ nombre: 'RA' }, { nombre: 'RB' }, { nombre: 'C1' }],
  p8_0: [{ nombre: 'RL' }, { nombre: 'RB' }],
  p8_5: [{ nombre: 'RL' }, { nombre: 'RB' }],
  p8_gen: [{ nombre: 'RL' }, { nombre: 'RB' }],
  p9: [{ nombre: 'L1' }, { nombre: 'C1', tol: 0.1, libro: 'sec-22.9' }, { nombre: 'R1' }],
  p10: [],
  p11: [{ nombre: 'R1' }, { nombre: 'C1' }],
  p12: [{ nombre: 'R1' }, { nombre: 'C1' }],
};

/** The value token of an R, C or L line: the fourth (name, two nodes, value). */
export function valorDeLinea(linea: string): number | null {
  const t = linea.trim().split(/\s+/);
  return t.length >= 4 ? numeroSpice(t[3]!) : null;
}

/**
 * The parts of circuit `id` with their nominal values as they are in `texto` (the bench's netlist, which a step may
 * have changed); a part whose value is not a plain number (a parameter in braces) is left out.
 */
export function piezasDe(id: string, texto: string): Pieza[] {
  const lista = PIEZAS[id] ?? [];
  const c = leerCircuito(texto);
  const res: Pieza[] = [];
  for (const x of lista) {
    const e = c.elementos.find((el) => el.nombre.toLowerCase() === x.nombre.toLowerCase());
    if (!e) continue;
    const tipo = e.tipo as TipoPieza;
    if (tipo !== 'R' && tipo !== 'C' && tipo !== 'L') continue;
    const nominal = valorDeLinea(e.linea);
    if (nominal === null || !(nominal > 0)) continue;
    res.push({ nombre: e.nombre, tipo, nominal, tol: x.tol ?? TOLERANCIA_DEFECTO[tipo], origen: x.libro ? { libro: x.libro } : 'defecto' });
  }
  return res;
}
