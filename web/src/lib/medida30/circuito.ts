// 3.0 (owner's point 2, «del esquema a la medida»): a circuit as the flow measures it — from the schematic editor (its
// own netlist writer, componentes/editor/netlist.ts) or one of the circuits the app already has for the practices of
// printed chapter 21 (componentes/instrumentos/practicas/circuitos.ts, the same netlists the bench and the 2.3 guided
// assemblies use). The circuit is read as the bench reads it (instrumentos/motor/circuito.ts leerCircuito: no analyses,
// no .control); what this module adds is what the flow needs to know of it:
//   - its nodes (ground left out: every measuring point is taken against ground, see puntos.ts);
//   - the source the FNIRSI's generator stands for (a source named VG, as the practices name it, or else the first
//     voltage source with an AC value or a SIN), and the DC supplies (the reader's own bench supply: the app cannot set
//     it, so it is a manual step and its value is measured);
//   - whether it is linear (only R, C, L and independent sources): only then is a small-signal AC sweep its response;
//   - the parts with a tolerance (lib/banda-real/tolerancias.ts: the book's figure for a practice, else the default).
// Pure TypeScript: runs in Node.

import { esMasa, leerCircuito, type Circuito, type Elemento } from '../../componentes/instrumentos/motor/circuito.ts';
import { numeroSpice } from '../../simulador/motor/netlist.ts';
import { piezasDe, TOLERANCIA_DEFECTO, valorDeLinea, type Pieza } from '../banda-real/tolerancias.ts';

export type OrigenCircuito =
  /** A drawing of the schematic editor: a saved circuit (its id) or the working draft (no id). */
  | { tipo: 'editor'; id?: string }
  /** A practice of printed chapter 21: its number and the bench circuit's key (practicas/circuitos.ts). */
  | { tipo: 'practica'; n: number; clave: string };

export interface FuenteCircuito {
  /** Element name (VG, V1…). */
  nombre: string;
  /** Its + and − nodes. */
  mas: string;
  menos: string;
  /** DC value written in its line (V; 0 when none). */
  dc: number;
  /** It has an AC value or a periodic shape (SIN, PULSE): a candidate for the generator. */
  alterna: boolean;
  /** The whole line, as written. */
  linea: string;
}

export interface CircuitoMedible {
  titulo: string;
  origen: OrigenCircuito;
  /** The circuit only (lib leerCircuito's text): no analyses, no .control, no .end. */
  texto: string;
  /** Every node but ground, in order of first appearance. */
  nodos: string[];
  fuentes: FuenteCircuito[];
  /** The source the FNIRSI's generator drives, or null. */
  generador: FuenteCircuito | null;
  /** DC supplies with a value (not the generator), the reader's bench supply. */
  alimentaciones: FuenteCircuito[];
  /** Only R, C, L and independent sources: the AC sweep is its response. */
  lineal: boolean;
  /** Parts drawn within their tolerance for the band. */
  piezas: Pieza[];
  /** Resistors (name, nodes, nominal Ω): the DC current through one is (V(a) − V(b)) / R. */
  resistencias: { nombre: string; a: string; b: string; valor: number }[];
  /** What the reader must know about how it was read (a part whose value is a parameter…). */
  notas: string[];
}

const LINEALES = new Set(['R', 'C', 'L', 'V', 'I']);

/** The value tokens of a source line (after its name and two nodes), with the brackets split off. */
function resto(e: Elemento): string[] {
  const t = e.linea.trim().split(/\s+/);
  return t.slice(3);
}

export function leerFuente(e: Elemento): FuenteCircuito | null {
  if (e.tipo !== 'V' || e.terminales.length < 2) return null;
  const r = resto(e);
  let dc = 0;
  const k = r.findIndex((x) => x.toUpperCase() === 'DC');
  if (k >= 0 && r[k + 1] !== undefined) dc = numeroSpice(r[k + 1]!) ?? 0;
  else if (r[0] !== undefined && !/[(=]/.test(r[0]) && r[0].toUpperCase() !== 'AC') dc = numeroSpice(r[0]) ?? 0;
  const texto = r.join(' ').toUpperCase();
  const alterna = /\bAC\b/.test(texto) || /\b(SIN|PULSE)\s*\(/.test(texto);
  return { nombre: e.nombre, mas: e.terminales[0]!.nodo, menos: e.terminales[1]!.nodo, dc, alterna, linea: e.linea.trim() };
}

/** A circuit of the flow from a netlist text. `clave`: the practice's circuit, for the book's tolerances. */
export function circuitoDeTexto(netlist: string, titulo: string, origen: OrigenCircuito): CircuitoMedible {
  const c: Circuito = leerCircuito(netlist);
  const notas: string[] = [];
  const fuentes = c.elementos.map(leerFuente).filter((x): x is FuenteCircuito => !!x);
  // (the practices call the generator's source VG; else the first source with an AC value or a periodic shape, from a
  // node to ground)
  const generador =
    fuentes.find((f) => f.nombre.toUpperCase() === 'VG' && esMasa(f.menos)) ?? fuentes.find((f) => f.alterna && esMasa(f.menos)) ?? null;
  const alimentaciones = fuentes.filter((f) => f !== generador && f.dc !== 0);
  const lineal = c.elementos.every((e) => LINEALES.has(e.tipo));
  let piezas: Pieza[];
  if (origen.tipo === 'practica') piezas = piezasDe(origen.clave, c.texto);
  else {
    piezas = [];
    for (const e of c.elementos) {
      if (e.tipo !== 'R' && e.tipo !== 'C' && e.tipo !== 'L') continue;
      const v = valorDeLinea(e.linea);
      if (v === null || !(v > 0)) {
        notas.push(`${e.nombre} no tiene un valor numérico (es un parámetro o una expresión): no se varía en la banda.`);
        continue;
      }
      piezas.push({ nombre: e.nombre, tipo: e.tipo, nominal: v, tol: TOLERANCIA_DEFECTO[e.tipo], origen: 'defecto' });
    }
  }
  const resistencias: CircuitoMedible['resistencias'] = [];
  for (const e of c.elementos) {
    if (e.tipo !== 'R' || e.terminales.length < 2) continue;
    const v = valorDeLinea(e.linea);
    if (v !== null && v > 0) resistencias.push({ nombre: e.nombre, a: e.terminales[0]!.nodo, b: e.terminales[1]!.nodo, valor: v });
  }
  return { titulo: titulo || c.titulo || 'Circuito', origen, texto: c.texto, nodos: c.nodos.filter((n) => !esMasa(n)), fuentes, generador, alimentaciones, lineal, piezas, resistencias, notas };
}

/** The tolerance of each part, said once (the book's figure with its section, or the default). */
export function textoTolerancias(c: Pick<CircuitoMedible, 'piezas'>): string {
  if (!c.piezas.length) return 'El circuito no tiene resistencias, condensadores ni bobinas con un valor que variar: la banda es solo el valor nominal.';
  const libro = c.piezas.filter((p) => p.origen !== 'defecto');
  const defecto = c.piezas.filter((p) => p.origen === 'defecto');
  const pct = (p: Pieza) => `${String(Math.round(p.tol * 1000) / 10).replace('.', ',')} %`;
  const partes: string[] = [];
  if (libro.length) partes.push(`${libro.map((p) => `${p.nombre} ± ${pct(p)}`).join(', ')}, como dice el libro`);
  if (defecto.length)
    partes.push(
      `${defecto.map((p) => `${p.nombre} ± ${pct(p)}`).join(', ')} (el libro no lo dice: ${TOLERANCIA_DEFECTO.R * 100} % en las resistencias, ${TOLERANCIA_DEFECTO.C * 100} % en los condensadores y ${TOLERANCIA_DEFECTO.L * 100} % en las bobinas)`,
    );
  return `Tolerancias: ${partes.join('; ')}. Los diodos, transistores y chips son modelos y no se varían.`;
}
