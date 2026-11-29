// 2.3 (brymen23): the lesson widget «instrumento» — a simulated bench instrument (the Brymen BM869s; fnirsi23 adds the
// FNIRSI 2C53T) inside a lesson card, on a signal the card sets, with a goal checked on the instrument's state: the
// selector position, the function, an annunciator lit, a control used, a reading in a band (GUIA §14). Each instrument
// is an «aparato»: a pure description of what a goal may ask of it (`claves`) and of the card's signal and starting
// state, registered in aparatos.ts, plus a view (componentes/leccion12/instrumento/vistas.ts) that runs the simulated
// instrument and publishes its state as the variables «inst:…». Pure (types only).

import type { Mando } from '../../leccion11/tipos';

/** What a goal condition may look at on an instrument. */
export interface ClaveEstado {
  /**
   * «opcion»: one value out of `valores` (the selector position, the function…); «marca»: any number of `valores` at
   * once (the annunciators lit, the modes on); «accion»: a control used at least once (`valores`: the controls);
   * «numero»: a number (a reading, in SI units).
   */
  tipo: 'opcion' | 'marca' | 'accion' | 'numero';
  valores?: string[];
  /** What it is, for the authors' errors and the guide (Spanish). */
  texto: string;
}

export interface AparatoLeccion {
  /** «brymen», «fnirsi»: `widget.aparato`. */
  id: string;
  /** «Brymen BM869s». */
  nombre: string;
  claves: Record<string, ClaveEstado>;
  /** Checks and normalises `widget.senal` (what is between the leads or at the probe); errors through `e`. */
  senal(x: unknown, e: (m: string) => void): Record<string, unknown> | null;
  /** Checks and normalises `widget.inicial` (the starting state; absent: the instrument as it starts on the bench). */
  inicial(x: unknown, e: (m: string) => void): Record<string, unknown> | null;
  /** The variables of the starting state that can be known without running the instrument (the goal must not hold). */
  variablesIniciales?(inicial: Record<string, unknown> | null): Record<string, number>;
}

export interface WidgetInstrumento {
  tipo: 'instrumento';
  aparato: string;
  senal: Record<string, unknown>;
  inicial: Record<string, unknown> | null;
  mandos: Mando[];
  ocultar: false;
}

/** The prefix of the instrument's variables in a card's values. */
export const PREFIJO_INSTRUMENTO = 'inst:';

/** The variable of a key («inst:lectura») or of one of its values («inst:posicion:vdc»). */
export function variableInstrumento(clave: string, valor?: string): string {
  return valor == null ? `${PREFIJO_INSTRUMENTO}${clave}` : `${PREFIJO_INSTRUMENTO}${clave}:${valor}`;
}

/**
 * The variables of an instrument's state, from a plain snapshot: every value of an «opcion», «marca» or «accion» key is
 * 1 or 0, a «numero» key its number (NaN when there is none, so no band holds). Shared by every instrument.
 */
export function variablesDeFoto(a: AparatoLeccion, foto: { opciones: Record<string, string | null>; marcas: Record<string, string[]>; acciones: Record<string, number>; numeros: Record<string, number | null> }): Record<string, number> {
  const v: Record<string, number> = {};
  for (const [clave, c] of Object.entries(a.claves)) {
    if (c.tipo === 'numero') {
      const x = foto.numeros[clave];
      v[variableInstrumento(clave)] = x == null || !Number.isFinite(x) ? Number.NaN : x;
      continue;
    }
    for (const valor of c.valores ?? []) {
      const si = c.tipo === 'opcion' ? foto.opciones[clave] === valor : c.tipo === 'marca' ? !!foto.marcas[clave]?.includes(valor) : (foto.acciones[valor] ?? 0) > 0;
      v[variableInstrumento(clave, valor)] = si ? 1 : 0;
    }
  }
  return v;
}
