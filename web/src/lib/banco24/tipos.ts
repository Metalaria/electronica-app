// Shared types for the "Caracterizar el banco" page (appendix M of the book).
// app24a owns this file; app24b imports it for practices 1-4.
import type { Component } from 'svelte';

/** Practice number, same order as the table in appendix M, section 10. */
export type IdPractica = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

/** Book label of each practice: `pracM-1` ... `pracM-10`. */
export type EtiquetaPractica = `pracM-${IdPractica}`;

/** Instruments a practice can need. */
export type Aparato =
  | 'fnirsi-multimetro'
  | 'fnirsi-generador'
  | 'fnirsi-osciloscopio'
  | 'brymen'
  | 'arduino'
  | 'otro';

/**
 * What one instrument must be doing before the practice starts
 * (e.g. the FNIRSI meter in DC volts, the generator on «USB Wave»).
 * `funcion` is machine-readable when the app can check it:
 *  - fnirsi-multimetro: a FuncionFnirsi ('vdc', 'vac', 'ohm', ...)
 *  - fnirsi-generador: 'usb-wave' or 'dc'
 *  - brymen: a position id like 'vdc', 'vac', 'ohm'
 * and free text (or absent) otherwise.
 */
export interface RequisitoAparato {
  aparato: Aparato;
  /** Shown to the user, in Spanish with «usted». */
  texto: string;
  funcion?: string;
}

/** A small table of reference results. Cells are already-formatted Spanish text. */
export interface TablaReferencia {
  columnas: string[];
  filas: string[][];
}

/** One block of the author's reference results (one instrument of each kind). */
export interface ResultadoReferencia {
  titulo: string;
  /** Day the owner measured it, e.g. '2-dic-2026'. */
  fecha: string;
  tabla?: TablaReferencia;
  puntos?: string[];
}

/** Props every practice component receives. */
export interface PropsPractica {
  practica: PracticaBanco;
}

export interface PracticaBanco {
  id: IdPractica;
  etiqueta: EtiquetaPractica;
  titulo: string;
  /** "Qué enseña", one line (table of section 10 of appendix M). */
  ensena: string;
  /** Short paragraph: what the app does in this practice. */
  resumen: string;
  material: string[];
  /** Assembly, step by step. The drawing lives in the component. */
  montaje: string[];
  requisitos: RequisitoAparato[];
  /**
   * 2.4 (owner, 2-dic 17:29): the author's figures are NOT written in the app. The page shows them from
   * libro/banco-referencia.json (the book's Fuentes/datos/banco-referencia.json, copied by contenido/generar.py; see
   * referencia.ts): the practice's tables and figures under its label. This field is only for text without figures
   * that the file does not have; leave it out.
   */
  referencia?: ResultadoReferencia[];
  /**
   * What the app itself adds as not checked (e.g. «the app's own method was not run by the author»). The owner's list
   * comes from the file (`no_comprobado` of the practice). No figures here either.
   */
  noComprobado?: string[];
  /** Assembly faults the owner saw and how they show in the data. */
  fallos?: { seVe: string; era: string }[];
  /** Lazy loader of the practice's own component (drawing, execution, results). */
  componente: () => Promise<{ default: Component<PropsPractica> }>;
}

export const FECHA_1DIC = '1-dic-2026';
export const FECHA_2DIC = '2-dic-2026';
export const FECHA_30NOV = '30-nov-2026';

/** Sentence every reference block carries: data of one instrument of each kind. */
export const UN_EJEMPLAR =
  'Medidas del autor con un ejemplar de cada instrumento (FNIRSI 2C53T con firmware V1.2.0 y el enlace USB, Brymen BM869s con su cable BU-86X). No son especificaciones del fabricante.';

export function etiquetaDe(id: IdPractica): EtiquetaPractica {
  return `pracM-${id}`;
}
