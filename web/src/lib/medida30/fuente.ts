// 3.0 (owner's point 2): where the circuit of «Del esquema a la medida» comes from, by its route:
//   #/banco/circuito                      the chooser (the editor's circuits and the practices of chapter 21)
//   #/banco/circuito/editor[/<id>]        the drawing handed over by the editor's «Medir con su banco» (its working
//                                         draft, or a saved circuit of «Mis circuitos»)
//   #/banco/circuito/practica/<n>         the bench circuit of practice n (practicas/circuitos.ts, the 2.3 montage's)
// The editor's drawing goes to its own netlist writer (componentes/editor/netlist.ts), the same text it simulates.

import { generarNetlist } from '../../componentes/editor/netlist.ts';
import type { DocumentoEsquema } from '../../componentes/editor/tipos.ts';
import { cargarCircuitos, circuito, leerBorrador } from '../../componentes/editor/circuitos.svelte.ts';
import { CIRCUITOS } from '../../componentes/instrumentos/practicas/circuitos.ts';
import { MONTAJE } from '../../componentes/protoboard/montajes.ts';
import { circuitoDeTexto, type CircuitoMedible } from './circuito.ts';

const CLAVE_TRASPASO = 'epa:medida30-editor';
const memoria: { traspaso: { doc: DocumentoEsquema; id: string | null } | null } = { traspaso: null };

/** The editor hands its drawing over (as it is now, saved or not). */
export function dejarCircuitoEditor(doc: DocumentoEsquema, id: string | null): void {
  const t = { doc, id };
  memoria.traspaso = t;
  try {
    sessionStorage.setItem(CLAVE_TRASPASO, JSON.stringify(t));
  } catch {
    /* private mode: the memory copy serves this page */
  }
}

function leerTraspaso(): { doc: DocumentoEsquema; id: string | null } | null {
  try {
    const t = sessionStorage.getItem(CLAVE_TRASPASO);
    if (t) return JSON.parse(t) as { doc: DocumentoEsquema; id: string | null };
  } catch {
    /* fall through */
  }
  return memoria.traspaso;
}

export type CircuitoCargado = { circuito: CircuitoMedible; doc: DocumentoEsquema | null } | { error: string } | null;

/** A circuit of the editor: its netlist, or why it cannot be measured. */
export function circuitoDeEsquema(doc: DocumentoEsquema, id: string | null): CircuitoCargado {
  if (!doc.componentes.length) return { error: 'El circuito del editor está vacío.' };
  const nl = generarNetlist(doc);
  if (nl.errores.length) return { error: `El circuito del editor tiene errores: ${nl.errores.map((e) => e.texto).join(' ')} Corríjalos en el editor.` };
  return { circuito: circuitoDeTexto(nl.texto, doc.titulo || 'Circuito del editor', id ? { tipo: 'editor', id } : { tipo: 'editor' }), doc };
}

/** The bench circuit of practice `n` (its 2.3 montage's circuit). */
export function circuitoDePractica(n: number): CircuitoCargado {
  const m = MONTAJE.get(n);
  const texto = m ? CIRCUITOS[m.variante] : undefined;
  if (!m || !texto) return { error: `No hay ninguna práctica ${n}.` };
  return { circuito: circuitoDeTexto(texto, `Práctica ${n}: ${m.titulo}`, { tipo: 'practica', n, clave: m.variante }), doc: null };
}

/** The circuit of a route's anchor («circuito/…»); null: the chooser. */
export async function circuitoDeRuta(ancla: string): Promise<CircuitoCargado> {
  const partes = ancla.split('/').slice(1);
  if (!partes.length || !partes[0]) return null;
  if (partes[0] === 'practica') return circuitoDePractica(Number(partes[1]));
  if (partes[0] === 'editor') {
    const id = partes[1] ? decodeURIComponent(partes[1]) : null;
    const t = leerTraspaso();
    if (t && t.id === id) return circuitoDeEsquema(t.doc, id);
    if (!id) {
      const b = leerBorrador();
      return b ? circuitoDeEsquema(b, null) : { error: 'No hay ningún circuito en el editor: dibuje uno y pulse «Medir con su banco».' };
    }
    await cargarCircuitos();
    const c = circuito(id);
    return c ? circuitoDeEsquema(c.doc, id) : { error: 'Ese circuito ya no está guardado en este dispositivo.' };
  }
  return null;
}
