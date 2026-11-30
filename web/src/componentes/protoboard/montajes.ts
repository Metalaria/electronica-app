// 2.3 (montajes23): the twelve practices of printed chapter 21 (cap22.typ, «Práctica 1 … 12») laid out by hand on the
// owner's breadboard, an ELEGOO board of 830 points (placa.ts MODELOS_PLACA.elegoo830). ONE plan per practice feeds
// three things: the virtual guide «Monta este circuito» (guia.ts, the same engine as the built-in circuits), the real
// guide «Montar en su protoboard» (instrumentos/practicas/MontajeReal.svelte: one step per screen, the hole in the
// board's printed notation, Brymen checks before power and readings after it) and the book's layout figures (the
// plan exported as JSON, scripts/exportar-montajes.mjs → Fuentes/montajes/, drawn by herramientas/montaje_protoboard.py).
//
// Where the holes are, in the board's printed notation: a strip hole is its letter and row («c10»); a rail hole is
// «L+@10» (left pair, «+» at the edge), «L−@10» (left pair, «−» inside), «R+@10» (right pair, «+» inside) or «R−@10»
// (right pair, «−» at the edge), «@n» being the row it is level with (rail holes are not numbered on the board). Held
// upright with row 1 at the top as in the owner's photo, the left pair is next to a–e and the right pair next to f–j.
//
// Each layout keeps to the practice's netlist (instrumentos/practicas/circuitos.ts, the bench's): the same parts with
// the same designators between the same nodes, once the netlist's modelling elements are taken out — a source's or a
// transformer's internal resistance, an inductor's copper, a capacitor's ESR and ESL, a gate's output resistance, and
// the 1 MΩ that only give a behavioural source a DC path (the same list as lib/banda-real/tolerancias.ts). What the
// board adds that the netlist does not hold is listed in `extras` with the book's reason (the 555's control capacitor,
// sección 22.7; a 100 nF decoupling capacitor next to each chip, sección 15.7; the 74AC04's spare inputs tied to ground).
// tests/montajes23-unidad.spec.ts proves every layout gives its practice's netlist connectivity.
// Plain TypeScript (Node runs it in the tests and in the export script).

import { TIPO } from '../editor/catalogo.ts';
import { analisisPorDefecto, type Componente } from '../editor/tipos.ts';
import { CABLE, bandas } from './colores.ts';
import { piezaDe } from './edicion.ts';
import { encapsuladoDe, patasDip } from './encapsulados.ts';
import { crearPlan, nombrePieza, type PasoGuia, type PlanGuia } from './guia.ts';
import { leerValor } from '../editor/valores.ts';
import type { CableProto, DocumentoProtoboard, Pieza, Pt } from './tipos.ts';

export const MODELO_MONTAJES = 'elegoo830';
export const NOMBRE_PLACA = 'protoboard ELEGOO de 830 puntos';
/** From the board's box (owner's photo of 28-11): the jumper wire it takes. */
export const CABLE_PLACA = 'cable de 20 a 29 AWG (0,3 a 0,8 mm)';

// ------------------------------------------------------------------ holes

/** Rows of the strips from the board's top edge in this picture (placa.ts: j…f above the channel, e…a below). */
const Y_LETRA: Record<string, number> = { j: 3, i: 4, h: 5, g: 6, f: 7, e: 10, d: 11, c: 12, b: 13, a: 14 };
const Y_RIEL: Record<string, number> = { 'L+': 17, 'L−': 16, 'R+': 1, 'R−': 0 };

/** A hole from its name: «c10», «L+@10», «L−@10» (or «L-@10»), «R+@10», «R−@10». */
export function hueco(nombre: string): Pt {
  const n = nombre.replace('-', '−');
  const r = /^([LR][+−])@(\d+)$/.exec(n);
  if (r) return [Number(r[2]), Y_RIEL[r[1]!]!];
  const m = /^([a-j])(\d+)$/.exec(n);
  if (!m) throw new Error(`Agujero desconocido: ${nombre}`);
  return [Number(m[2]), Y_LETRA[m[1]!]!];
}

/** The name of a hole («c10», «L+@10»), the inverse of `hueco`. */
export function nombreDeHueco(q: Pt): string {
  const [x, y] = q;
  for (const [k, v] of Object.entries(Y_RIEL)) if (v === y) return `${k}@${x}`;
  for (const [k, v] of Object.entries(Y_LETRA)) if (v === y) return `${k}${x}`;
  return `(${x}, ${y})`;
}

/** Which rail a hole is in («L+», «R−»), or null for a strip. */
export function rielDe(q: Pt): 'L+' | 'L−' | 'R+' | 'R−' | null {
  for (const [k, v] of Object.entries(Y_RIEL)) if (v === q[1]) return k as 'L+' | 'L−' | 'R+' | 'R−';
  return null;
}

const DESCRIPCION_RIEL: Record<string, string> = {
  'L+': 'el carril + izquierdo (línea roja, junto al borde)',
  'L−': 'el carril − izquierdo (línea azul, el de dentro)',
  'R+': 'el carril + derecho (línea roja, el de dentro)',
  'R−': 'el carril − derecho (línea azul, junto al borde)',
};

/** A rail in words, as printed on the board. */
export const textoRiel = (r: string): string => DESCRIPCION_RIEL[r] ?? r;

/** A hole in words for the real guide: «c10», «el carril + izquierdo (…), a la altura de la fila 10». */
export function textoHueco(q: Pt): string {
  const r = rielDe(q);
  return r ? `${DESCRIPCION_RIEL[r]}, a la altura de la fila ${q[0]}` : nombreDeHueco(q);
}

/** «a c10», «al carril + izquierdo (…)». */
export const aHueco = (q: Pt): string => `a ${textoHueco(q)}`.replace(/^a el /, 'al ');

/** A short name: «c10», «carril + izq. (fila 10)». */
export function textoCorto(q: Pt): string {
  const r = rielDe(q);
  if (!r) return nombreDeHueco(q);
  return `carril ${r[1]} ${r[0] === 'L' ? 'izq.' : 'dcho.'} (fila ${q[0]})`;
}

// ------------------------------------------------------------------ plan data

export type Equipo = 'fuente' | 'generador' | 'transformador' | 'generador-am' | 'arduino';

interface PiezaDef {
  tipo: string;
  nombre: string;
  campos: Record<string, string>;
  /** Net of each pin (names the board's nets as the practice's netlist does). */
  redes: Record<string, string>;
  /** Holes of the legs, in the order of the package's legs. */
  patas: string[];
  porQue: string;
}

interface EquipoDef {
  equipo: Equipo;
  tipo: string;
  nombre: string;
  campos: Record<string, string>;
  redes: { end: string; start: string };
  /** The two leads: signal or + (end) and common or − (start), each with its step key and hole. */
  cables: [{ clave: string; a: string }, { clave: string; a: string }];
  porQue: [string, string];
}

interface CableDef {
  clave: string;
  de: string;
  a: string;
  color: string;
  porQue: string;
}

/** A 74-series chip whose model the virtual board does not simulate: its legs only (net membership, positions). */
interface ChipDef {
  nombre: string;
  modelo: string;
  marca: string;
  /** Pin 1's hole (pins 1…n/2 along the row, the others across the channel). */
  pin1: string;
  /** Role and name of each leg (1-based order). */
  patas: { rol: 'in' | 'out' | 'vcc' | 'gnd'; nombre: string }[];
  /** The legs the circuit uses; the other inputs are tied to ground by wires of the board (as logica.ts ties them). */
  usadas: string[];
  porQue: string;
}

export type TipoComprobacion = 'continuidad' | 'resistencia' | 'abierto' | 'diodo' | 'capacidad' | 'bobina';

export interface ComprobacionDef {
  id: string;
  tipo: TipoComprobacion;
  /** Red and black probe: a hole, or the leg of a part in that hole. */
  roja: string;
  negra: string;
  /** What is checked, in a few words («R1», «el carril + izquierdo»). */
  que: string;
  /** When it is done: after this mounting step (default: when everything is mounted, before power). */
  antesDe?: string;
  /** What to look at when it fails (one sentence per failure kind). */
  siFalla: string;
}

export interface MedidaDef {
  id: string;
  /** Red and black probes. */
  roja: string;
  negra: string;
  /** The practice's circuit (CIRCUITOS key) and its nodes, for the tolerance band (null: the supply itself). */
  variante: string | null;
  nodo: string;
  ref: string;
  que: string;
  /** A change of the assembly before this reading (a wire moved). */
  cambio?: { clave: string; de: string; a: string; texto: string };
  siFuera: string;
}

export interface MontajePractica {
  n: number;
  /** Book label of the practice (sec-22.x) and the app's practice label. */
  label: string;
  titulo: string;
  /** The bench circuit the layout is (practicas/circuitos.ts key). */
  variante: string;
  piezas: PiezaDef[];
  chip?: ChipDef;
  equipos: EquipoDef[];
  cables: CableDef[];
  /** Mounting order (parts and wires; the equipment's leads go last, at «Alimentar»). */
  orden: string[];
  comprobaciones: ComprobacionDef[];
  medidas: MedidaDef[];
  /** Probe points of the oscilloscope for the bench («CH1 en b15»). */
  sondas: { canal: 'CH1' | 'CH2'; hueco: string; nodo: string }[];
  /** What the bench shows that the meters cannot (the oscilloscope part of the practice). */
  banco: string;
  /** Equivalence with the netlist (tests). */
  equivalencia: {
    /** Modelling elements merged (a series one: its two nodes are one) or dropped (a shunt one). */
    unir?: [string, string][];
    quitar?: string[];
    /** Netlist element → board designator. */
    alias?: Record<string, string>;
    /** Elements a chip models: its pins (leg indices, 0-based) for each netlist node. */
    chip?: { pieza: string; modela: string[]; nodos: Record<string, number[]> };
    /** Board parts that are not in the netlist, and why. */
    extras: Record<string, string>;
  };
  /** Analysis for the virtual board's own simulation. */
  tran?: { paso: string; fin: string };
  /** Said at the end of the virtual guide. */
  aviso?: string;
  /** Said in the real guide when the first lead of the practice's instrument (transformer, generator) goes in. */
  avisoReal?: string;
}

const LLEVA_MAS = 'Este cable lleva el + de la fuente (carril rojo) a la tira donde empieza el circuito.';
const A_MASA = 'Este cable lleva el final del circuito al carril − (azul), la masa común de la fuente y de los instrumentos.';
const FUENTE: [string, string] = ['El cable rojo de la fuente, al carril +: alimenta todo el circuito.', 'El cable negro de la fuente, al carril −: la masa.'];
const GENERADOR: [string, string] = [
  'La señal del generador del FNIRSI entra en la tira donde empieza el circuito.',
  'La masa del generador, al carril −: es la misma masa que la de las sondas del osciloscopio.',
];
const fuente = (v: string, mas = 'L+@3', menos = 'L−@3', red = 'vcc'): EquipoDef => ({
  equipo: 'fuente',
  tipo: 'V',
  nombre: 'V1',
  campos: { forma: 'dc', dc: v },
  redes: { end: red, start: '0' },
  cables: [{ clave: 'f+', a: mas }, { clave: 'f−', a: menos }],
  porQue: FUENTE,
});
/**
 * 2.3 (owner's decision for practice 10): a digital output of an Arduino UNO, a square from 0 to 5 V (the book, 17.4:
 * at least 4,2 V high at 20 mA), as the 74AC04's input needs: the 2C53T's generator gives 3 V at most, under the
 * 3,5 V a CMOS input at 5 V needs (the book, 9.7).
 */
const arduino = (red: string, a: string, masa: string): EquipoDef => ({
  equipo: 'arduino',
  tipo: 'VPULSE',
  nombre: 'VA',
  campos: { forma: 'pulse', v1: '0', v2: '5', td: '0', tr: '10n', tf: '10n', pw: '0,5m', per: '1m' },
  redes: { end: red, start: '0' },
  cables: [{ clave: 'g~', a }, { clave: 'g⏚', a: masa }],
  porQue: [
    'El pin 8 del Arduino, con tone(8, 1000), da una cuadrada de 0 a 5 V y 1 kHz: va a la entrada del primer inversor.',
    'Un GND del Arduino al carril −: el Arduino, la puerta y el osciloscopio comparten la masa.',
  ],
});
const generador = (red: string, campos: Record<string, string>, tipo = 'VPULSE', a = 'a10', nombre = 'VG'): EquipoDef => ({
  equipo: 'generador',
  tipo,
  nombre,
  campos,
  redes: { end: red, start: '0' },
  cables: [{ clave: 'g~', a }, { clave: 'g⏚', a: 'L−@5' }],
  porQue: GENERADOR,
});
const CUADRADA_100 = { forma: 'pulse', v1: '0', v2: '3', td: '0', tr: '1µ', tf: '1µ', pw: '5m', per: '10m' };
const SENO = (f: string, va = '1', vo = '0') => ({ forma: 'sin', vo, va, freq: f, ac: '1' });

export const MONTAJES: MontajePractica[] = [
  // ------------------------------------------------------------------ 1
  {
    n: 1,
    label: 'sec-22.1',
    titulo: 'Ley de Ohm y divisor de tensión',
    variante: 'p1',
    piezas: [
      { tipo: 'R', nombre: 'R1', campos: { valor: '10k' }, redes: { start: 'a', end: 'out' }, patas: ['c10', 'c14'], porQue: 'R1, de 10 kΩ, va de la tira de la alimentación (10) a la del punto medio (14).' },
      { tipo: 'R', nombre: 'R2', campos: { valor: '4,7k' }, redes: { start: 'out', end: '0' }, patas: ['d14', 'd18'], porQue: 'R2, de 4,7 kΩ, del punto medio (tira 14) a la tira 18, que irá a masa. La salida del divisor es la tira 14.' },
    ],
    equipos: [fuente('9', 'L+@3', 'L−@3', 'a')],
    cables: [
      { clave: 'c+', de: 'L+@10', a: 'a10', color: CABLE.rojo, porQue: LLEVA_MAS },
      { clave: 'c−', de: 'a18', a: 'L−@18', color: CABLE.negro, porQue: A_MASA },
    ],
    orden: ['c+', 'R1', 'R2', 'c−'],
    comprobaciones: [
      { id: 'r1', tipo: 'resistencia', roja: 'c10', negra: 'c14', que: 'R1', siFalla: 'Revise que R1 sea la de 10 kΩ (marrón, negro, naranja) y que sus patas estén en las tiras 10 y 14.' },
      { id: 'r2', tipo: 'resistencia', roja: 'd14', negra: 'd18', que: 'R2', siFalla: 'Revise que R2 sea la de 4,7 kΩ (amarillo, violeta, rojo) y que sus patas estén en las tiras 14 y 18.' },
      { id: 'serie', tipo: 'resistencia', roja: 'L+@7', negra: 'L−@7', que: 'R1 + R2 entre los dos carriles (sin cortocircuito)', siFalla: 'Si marca casi 0 Ω hay un cortocircuito entre carriles; si marca OL, falta un cable (a10 o a18) o una pata no entra en su agujero.' },
    ],
    medidas: [
      { id: 'vin', roja: 'L+@7', negra: 'L−@7', variante: null, nodo: 'a', ref: '0', que: 'la alimentación real', siFuera: 'Es la tensión de su fuente: la banda de las demás medidas se calcula con este valor.' },
      { id: 'vout', roja: 'b14', negra: 'L−@7', variante: 'p1', nodo: 'out', ref: '0', que: 'V<sub>out</sub> en el punto medio', siFuera: 'Mire R1 y R2 (valores y tiras 10, 14 y 18) y el cable a18 al carril −.' },
    ],
    sondas: [],
    banco: 'En el banco de la práctica están los pasos siguientes: la corriente, la impedancia de salida y el divisor de 1 MΩ.',
    equivalencia: { extras: {} },
  },
  // ------------------------------------------------------------------ 2
  {
    n: 2,
    label: 'sec-22.2',
    titulo: 'Carga y descarga de un condensador (RC)',
    variante: 'p2',
    piezas: [
      { tipo: 'R', nombre: 'R1', campos: { valor: '10k' }, redes: { start: 'g', end: 'c' }, patas: ['c10', 'c15'], porQue: 'R1, de 10 kΩ, del generador (tira 10) al condensador (tira 15): con C1 fija τ = R·C = 1 ms.' },
      { tipo: 'C', nombre: 'C1', campos: { valor: '100n' }, redes: { start: 'c', end: '0' }, patas: ['e15', 'e17'], porQue: 'C1, de 100 nF, de la tira 15 a la 17, que irá a masa. La tensión de C1 (tira 15) es la que se mide.' },
    ],
    equipos: [generador('g', CUADRADA_100)],
    cables: [{ clave: 'c−', de: 'a17', a: 'L−@17', color: CABLE.negro, porQue: A_MASA }],
    orden: ['R1', 'C1', 'c−'],
    comprobaciones: [
      { id: 'r1', tipo: 'resistencia', roja: 'c10', negra: 'c15', que: 'R1', siFalla: 'Revise que R1 sea la de 10 kΩ (marrón, negro, naranja) y que sus patas estén en las tiras 10 y 15.' },
      { id: 'c1', tipo: 'capacidad', roja: 'b15', negra: 'L−@15', que: 'C1 (con el Brymen en capacidad)', siFalla: 'Revise que C1 sea el de 100 nF (marcado 104) y que esté entre las tiras 15 y 17, y el cable a17 al carril −.' },
    ],
    medidas: [],
    sondas: [
      { canal: 'CH1', hueco: 'b15', nodo: 'c' },
      { canal: 'CH2', hueco: 'b10', nodo: 'g' },
    ],
    banco: 'CH1 en b15 (el condensador) y CH2 en b10 (el generador), las dos masas al carril −: en el banco, la curva real del FNIRSI sobre la banda de las tolerancias y τ con los cursores.',
    equivalencia: { extras: {} },
    tran: { paso: '10u', fin: '20m' },
  },
  // ------------------------------------------------------------------ 3
  {
    n: 3,
    label: 'sec-22.3',
    titulo: 'Característica I-V de un diodo',
    variante: 'p3',
    piezas: [
      { tipo: 'R', nombre: 'R1', campos: { valor: '1k' }, redes: { start: 's', end: 'a' }, patas: ['c10', 'c14'], porQue: 'R1, de 1 kΩ, limita la corriente del diodo: de la tira 10 (la fuente) a la 14 (el ánodo).' },
      { tipo: 'D', nombre: 'D1', campos: { modelo: 'D1N4148' }, redes: { start: 'a', end: '0' }, patas: ['e14', 'e18'], porQue: 'El 1N4148 conduce de ánodo a cátodo: la franja (cátodo) hacia la tira 18, que irá a masa.' },
    ],
    equipos: [fuente('5', 'L+@3', 'L−@3', 's')],
    cables: [
      { clave: 'c+', de: 'L+@10', a: 'a10', color: CABLE.rojo, porQue: LLEVA_MAS },
      { clave: 'c−', de: 'a18', a: 'L−@18', color: CABLE.negro, porQue: A_MASA },
    ],
    orden: ['c+', 'R1', 'D1', 'c−'],
    comprobaciones: [
      { id: 'r1', tipo: 'resistencia', roja: 'c10', negra: 'c14', que: 'R1', siFalla: 'Revise que R1 sea la de 1 kΩ (marrón, negro, rojo) y que esté entre las tiras 10 y 14.' },
      { id: 'd1', tipo: 'diodo', roja: 'd14', negra: 'd18', que: 'D1 en directa (Brymen en prueba de diodos)', siFalla: 'Con OL el diodo está al revés (la franja va hacia la tira 18) o una pata no entra; con casi 0 V, está en cortocircuito o mal colocado.' },
    ],
    medidas: [
      { id: 'vin', roja: 'L+@7', negra: 'L−@7', variante: null, nodo: 's', ref: '0', que: 'la alimentación real', siFuera: 'Es la tensión de su fuente: la banda se calcula con este valor.' },
      { id: 'vd', roja: 'b14', negra: 'L−@7', variante: 'p3', nodo: 'a', ref: '0', que: 'la tensión del diodo', siFuera: 'Mire D1 (la franja hacia la tira 18), R1 y el cable a18. El modelo del diodo no varía en la banda: un 1N4148 real puede salirse unas decenas de mV.' },
    ],
    sondas: [],
    banco: 'En el banco de la práctica: el barrido punto a punto de la fuente y el trazador X-Y.',
    equivalencia: { alias: {}, extras: {} },
  },
  // ------------------------------------------------------------------ 4
  {
    n: 4,
    label: 'sec-22.4',
    titulo: 'Rectificación de media onda y rizado',
    variante: 'p4',
    piezas: [
      { tipo: 'D', nombre: 'D1', campos: { modelo: 'D1N4007' }, redes: { start: 'x', end: 'out' }, patas: ['c10', 'c15'], porQue: 'El 1N4007 rectifica: ánodo en la tira 10 (el secundario), franja (cátodo) hacia la tira 15, la salida.' },
      { tipo: 'R', nombre: 'RL', campos: { valor: '110' }, redes: { start: 'out', end: '0' }, patas: ['b15', 'b18'], porQue: 'La carga, de 110 Ω, de la salida (tira 15) a masa (tira 18). Disipa unos 1,2 W (12 V² / 110 Ω): tiene que ser de 2 W o más, no de ¼ W.' },
      { tipo: 'C', nombre: 'C1', campos: { valor: '1000µ' }, redes: { start: 'out', end: '0' }, patas: ['e15', 'e18'], porQue: 'El electrolítico de 1000 µF, + en la tira 15 y la franja (−) hacia la 18. Con 12,7 V de pico, de 25 V o más.' },
    ],
    equipos: [
      {
        equipo: 'transformador',
        tipo: 'VSIN',
        nombre: 'VS',
        campos: { forma: 'sin', vo: '0', va: '12,728', freq: '50', ac: '1' },
        redes: { end: 'x', start: '0' },
        cables: [{ clave: 's1', a: 'a10' }, { clave: 's2', a: 'L−@5' }],
        porQue: ['Un cable del secundario de 9 V a la tira 10, el ánodo del diodo.', 'El otro cable del secundario, al carril −: la masa de la salida.'],
      },
    ],
    cables: [{ clave: 'c−', de: 'a18', a: 'L−@18', color: CABLE.negro, porQue: A_MASA }],
    orden: ['D1', 'RL', 'C1', 'c−'],
    comprobaciones: [
      { id: 'd1', tipo: 'diodo', roja: 'b10', negra: 'a15', que: 'D1 en directa (Brymen en prueba de diodos)', siFalla: 'Con OL el diodo está al revés (la franja hacia la tira 15) o no entra; con casi 0 V, cortocircuito.' },
      { id: 'rl', tipo: 'resistencia', roja: 'a15', negra: 'L−@15', que: 'RL (con C1 en paralelo: la lectura sube unos instantes)', siFalla: 'Revise RL (110 Ω: marrón, marrón, marrón), sus tiras 15 y 18 y el cable a18. Casi 0 Ω: C1 está en cortocircuito o al revés.' },
    ],
    medidas: [],
    sondas: [{ canal: 'CH1', hueco: 'a15', nodo: 'out' }],
    banco: 'Brymen en V⎓ entre a15 y el carril − (la salida con su rizado) y la sonda en a15 en acoplamiento CA: en el banco, la banda del rizado y el pico.',
    equivalencia: { unir: [['s', 'x']], quitar: ['RS'], extras: {} },
    avisoReal: 'El primario del transformador es de red: va dentro de su caja, nunca en la protoboard. Solo el secundario de 9 V llega a la placa (sección 22.4).',
    tran: { paso: '50u', fin: '200m' },
  },
  // ------------------------------------------------------------------ 5
  {
    n: 5,
    label: 'sec-22.5',
    titulo: 'Filtro RC paso bajo y diagrama de Bode',
    variante: 'p5',
    piezas: [
      { tipo: 'R', nombre: 'R1', campos: { valor: '1,6k' }, redes: { start: 'in', end: 'out' }, patas: ['c10', 'c15'], porQue: 'R1, de 1,6 kΩ, de la entrada (tira 10) a la salida (tira 15): con C1, el corte en 995 Hz.' },
      { tipo: 'C', nombre: 'C1', campos: { valor: '100n' }, redes: { start: 'out', end: '0' }, patas: ['e15', 'e17'], porQue: 'C1, de 100 nF, de la salida (tira 15) a la tira 17, que irá a masa.' },
    ],
    equipos: [generador('in', SENO('1k'), 'VSIN')],
    cables: [{ clave: 'c−', de: 'a17', a: 'L−@17', color: CABLE.negro, porQue: A_MASA }],
    orden: ['R1', 'C1', 'c−'],
    comprobaciones: [
      { id: 'r1', tipo: 'resistencia', roja: 'c10', negra: 'c15', que: 'R1', siFalla: 'Revise que R1 sea la de 1,6 kΩ (marrón, azul, rojo) y que esté entre las tiras 10 y 15.' },
      { id: 'c1', tipo: 'capacidad', roja: 'b15', negra: 'L−@15', que: 'C1 (con el Brymen en capacidad)', siFalla: 'Revise que C1 sea el de 100 nF (104), entre las tiras 15 y 17, y el cable a17.' },
    ],
    medidas: [],
    sondas: [
      { canal: 'CH1', hueco: 'b10', nodo: 'in' },
      { canal: 'CH2', hueco: 'b15', nodo: 'out' },
    ],
    banco: 'CH1 en b10 (la entrada) y CH2 en b15 (la salida): en el banco, el Bode punto a punto con la banda de las tolerancias.',
    equivalencia: { extras: {} },
    tran: { paso: '5u', fin: '5m' },
  },
  // ------------------------------------------------------------------ 6
  {
    n: 6,
    label: 'sec-22.6',
    titulo: 'Formas de onda y armónicos con la FFT',
    variante: 'p6',
    piezas: [],
    equipos: [generador('g', { ...CUADRADA_100, pw: '0,5m', per: '1m' })],
    cables: [],
    orden: [],
    comprobaciones: [],
    medidas: [],
    sondas: [{ canal: 'CH1', hueco: 'b10', nodo: 'g' }],
    banco: 'La sonda de CH1 en b10 y su masa al carril −: la placa solo une el generador y la sonda. En el banco, la FFT y el tercer armónico a −9,5 dB.',
    equivalencia: { quitar: ['RL'], extras: {} },
    tran: { paso: '2u', fin: '5m' },
  },
  // ------------------------------------------------------------------ 7
  {
    n: 7,
    label: 'sec-22.7',
    titulo: 'Oscilador astable con el 555',
    variante: 'p7',
    piezas: [
      { tipo: 'R', nombre: 'RA', campos: { valor: '10k' }, redes: { start: 'vcc', end: 'dis' }, patas: ['R+@23', 'h23'], porQue: '«El condensador se carga a través de RA + RB» (sección 22.7): RA, de 10 kΩ, del carril + derecho a la tira de la patilla 7 (descarga).' },
      { tipo: 'R', nombre: 'RB', campos: { valor: '47k' }, redes: { start: 'dis', end: 'thr' }, patas: ['g23', 'g24'], porQue: 'RB, de 47 kΩ, de la patilla 7 a la 6 (umbral), en dos tiras vecinas: va de pie.' },
      { tipo: 'C', nombre: 'C1', campos: { valor: '1µ' }, redes: { start: 'thr', end: '0' }, patas: ['b23', 'L−@23'], porQue: 'El condensador temporizador, de 1 µF, de la patilla 2 (unida a la 6) al carril −: el + en b23, la franja (−) al carril.' },
      { tipo: 'C', nombre: 'C2', campos: { valor: '10n' }, redes: { start: 'ctl', end: '0' }, patas: ['h25', 'R−@25'], porQue: '«Cuando no se usa, [el pin 5] debe llevar un condensador de 10 nF a masa» (sección 22.7): de la patilla 5 al carril − derecho.' },
      { tipo: 'C', nombre: 'C3', campos: { valor: '100n' }, redes: { start: 'vcc', end: '0' }, patas: ['R+@24', 'R−@24'], porQue: '«Desacoplo generoso junto al chip» (sección 22.7): 100 nF entre los dos carriles derechos, junto a la patilla 8 (sección 15.7).' },
      {
        tipo: 'T555',
        nombre: 'U1',
        campos: { modelo: 'ne555' },
        redes: { gnd: '0', trig: 'thr', out: 'out', reset: 'vcc', ctrl: 'ctl', thres: 'thr', dis: 'dis', vcc: 'vcc' },
        patas: ['e22', 'e23', 'e24', 'e25', 'f25', 'f24', 'f23', 'f22'],
        porQue: 'El 555 va el último: así las comprobaciones del Brymen miden RA, RB y C1 sin el chip, que cambiaría sus lecturas.',
      },
    ],
    equipos: [fuente('9', 'L+@19', 'L−@19')],
    cables: [
      { clave: 'p+', de: 'L+@30', a: 'R+@30', color: CABLE.rojo, porQue: 'Une el carril + izquierdo con el + derecho: en esta placa el + derecho es el de dentro.' },
      { clave: 'p−', de: 'L−@31', a: 'R−@31', color: CABLE.negro, porQue: 'Une el carril − izquierdo con el − derecho: en esta placa el − derecho es el del borde.' },
      { clave: 'vcc', de: 'j22', a: 'R+@22', color: CABLE.rojo, porQue: 'La patilla 8 (Vcc) del 555, al carril + derecho.' },
      { clave: 'masa', de: 'a22', a: 'L−@22', color: CABLE.negro, porQue: 'La patilla 1 (GND) del 555, al carril − izquierdo.' },
      { clave: 'reset', de: 'a25', a: 'L+@25', color: CABLE.rojo, porQue: 'La patilla 4 (reset) a +: el 555 funciona mientras esté alta.' },
      { clave: 'umbral', de: 'i24', a: 'c23', color: CABLE.amarillo, porQue: 'Une la patilla 6 (umbral) con la 2 (disparo): en el astable las dos miran la tensión del condensador.' },
    ],
    orden: ['p+', 'p−', 'vcc', 'masa', 'reset', 'RA', 'RB', 'umbral', 'C1', 'C2', 'C3', 'U1'],
    comprobaciones: [
      { id: 'puente+', tipo: 'continuidad', roja: 'L+@3', negra: 'R+@61', que: 'el puente entre los dos carriles +', antesDe: 'U1', siFalla: 'Revise el cable de la fila 30 entre los dos carriles + (el + derecho es el de dentro).' },
      { id: 'puente−', tipo: 'continuidad', roja: 'L−@3', negra: 'R−@61', que: 'el puente entre los dos carriles −', antesDe: 'U1', siFalla: 'Revise el cable de la fila 31 entre los dos carriles − (el − derecho es el del borde).' },
      { id: 'ra', tipo: 'resistencia', roja: 'R+@21', negra: 'h23', que: 'RA', antesDe: 'U1', siFalla: 'Revise RA (10 kΩ: marrón, negro, naranja), del carril + derecho a h23.' },
      { id: 'rb', tipo: 'resistencia', roja: 'g23', negra: 'g24', que: 'RB', antesDe: 'U1', siFalla: 'Revise RB (47 kΩ: amarillo, violeta, naranja), de pie entre g23 y g24.' },
      { id: 'c1', tipo: 'capacidad', roja: 'b23', negra: 'L−@21', que: 'C1 (con el Brymen en capacidad)', antesDe: 'C2', siFalla: 'Revise C1 (1 µF) entre b23 y el carril −, el + en b23.' },
      { id: 'corto', tipo: 'abierto', roja: 'L+@7', negra: 'L−@7', que: 'que no hay cortocircuito entre + y − (sin el 555)', antesDe: 'U1', siFalla: 'Con pocos ohmios hay un cable o una pata que une + y −: revise los cables de la fila 30 y 31 y C3.' },
    ],
    medidas: [
      { id: 'vin', roja: 'L+@7', negra: 'L−@7', variante: null, nodo: 'vcc', ref: '0', que: 'la alimentación real', siFuera: 'Es la tensión de su fuente.' },
      { id: 'v8', roja: 'i22', negra: 'L−@7', variante: null, nodo: 'vcc', ref: '0', que: 'la alimentación en la patilla 8', siFuera: 'Si no coincide con la de la fuente, revise el cable j22 al carril + derecho y el puente de la fila 30.' },
    ],
    sondas: [
      { canal: 'CH1', hueco: 'b24', nodo: 'out' },
      { canal: 'CH2', hueco: 'j24', nodo: 'thr' },
    ],
    banco: 'CH1 en b24 (la salida, patilla 3) y CH2 en j24 (el condensador, patilla 6): en el banco, la frecuencia y los umbrales de 1/3 y 2/3 de V<sub>CC</sub> con su banda.',
    equivalencia: {
      alias: { VCC: 'V1' },
      chip: { pieza: 'U1', modela: ['S1', 'BOUT', 'ROUT'], nodos: { vcc: [7, 3], '0': [0], dis: [6], thr: [5, 1], out: [2] } },
      extras: {
        C2: 'el condensador de 10 nF del pin de control que pide la sección 22.7',
        C3: 'el desacoplo de 100 nF junto al chip (secciones 22.7 y 15.7)',
      },
    },
    tran: { paso: '0,1m', fin: '0,3' },
  },
  // ------------------------------------------------------------------ 8
  {
    n: 8,
    label: 'sec-22.8',
    titulo: 'El transistor BJT como interruptor',
    variante: 'p8_0',
    piezas: [
      { tipo: 'R', nombre: 'RL', campos: { valor: '330' }, redes: { start: 'vcc', end: 'a' }, patas: ['c10', 'c14'], porQue: 'La resistencia del LED, de 330 Ω, del + (tira 10) a la tira 14.' },
      { tipo: 'R', nombre: 'RB', campos: { valor: '10k' }, redes: { start: '0', end: 'b' }, patas: ['d21', 'd16'], porQue: 'RB, de 10 kΩ, de la tira de control (21) a la base (tira 16): fija la corriente de base.' },
      { tipo: 'LED', nombre: 'DL', campos: { modelo: 'LEDR' }, redes: { start: 'a', end: 'c' }, patas: ['d14', 'd15'], porQue: 'El LED, pata larga (ánodo) en d14 y corta (cátodo) en d15, la tira del colector.' },
      { tipo: 'QN', nombre: 'Q1', campos: { modelo: 'Q2N3904' }, redes: { emitter: '0', base: 'b', collector: 'c' }, patas: ['b17', 'b16', 'b15'], porQue: 'El 2N3904: emisor en b17, base en b16 y colector en b15.' },
    ],
    equipos: [fuente('5')],
    cables: [
      { clave: 'c+', de: 'L+@10', a: 'a10', color: CABLE.rojo, porQue: LLEVA_MAS },
      { clave: 'ctl', de: 'a21', a: 'L−@21', color: CABLE.amarillo, porQue: 'El control: este cable lleva la tira 21 (el extremo de RB) a masa, base a 0 V. Más adelante se cambia al carril +.' },
      { clave: 'cE', de: 'a17', a: 'L−@17', color: CABLE.negro, porQue: 'El emisor, a masa.' },
    ],
    orden: ['c+', 'RL', 'RB', 'ctl', 'cE', 'DL', 'Q1'],
    comprobaciones: [
      { id: 'rl', tipo: 'resistencia', roja: 'c10', negra: 'c14', que: 'RL', antesDe: 'DL', siFalla: 'Revise RL (330 Ω: naranja, naranja, marrón) entre las tiras 10 y 14.' },
      { id: 'rb', tipo: 'resistencia', roja: 'c16', negra: 'L−@21', que: 'RB hasta masa (por el cable de control)', antesDe: 'DL', siFalla: 'Revise RB (10 kΩ) entre d16 y d21 y el cable a21 al carril −.' },
      { id: 'corto', tipo: 'abierto', roja: 'L+@7', negra: 'L−@7', que: 'que no hay cortocircuito entre + y − (sin el LED ni el transistor)', antesDe: 'DL', siFalla: 'Con pocos ohmios hay un cable que une + y −: revise a10, a17 y a21.' },
    ],
    medidas: [
      { id: 'vin', roja: 'L+@7', negra: 'L−@7', variante: null, nodo: 'vcc', ref: '0', que: 'la alimentación real', siFuera: 'Es la tensión de su fuente: la banda se calcula con este valor.' },
      { id: 'vce0', roja: 'e15', negra: 'L−@7', variante: 'p8_0', nodo: 'c', ref: '0', que: 'V<sub>CE</sub> con la base a 0 V (corte, LED apagado)', siFuera: 'Mire el LED (pata larga en d14), Q1 (E, B, C en b17, b16, b15) y el cable a21 al carril −.' },
      {
        id: 'vce5',
        roja: 'e15',
        negra: 'L−@7',
        variante: 'p8_5',
        nodo: 'c',
        ref: '0',
        que: 'V<sub>CE</sub> con la base a la alimentación (saturación, LED encendido)',
        cambio: { clave: 'ctl', de: 'L−@21', a: 'L+@21', texto: 'Mueva el extremo del cable de control del carril − al carril +, en la misma fila 21: la base recibe la alimentación a través de RB.' },
        siFuera: 'Si el LED no se enciende, mire Q1 (la base en b16) y el cable a21, que ahora va al carril +.',
      },
    ],
    sondas: [{ canal: 'CH1', hueco: 'e15', nodo: 'c' }],
    banco: 'Con el control en el generador (una cuadrada de 2 Hz en a21 en lugar del cable) y CH1 en e15, en el banco se ve V<sub>CE</sub> conmutar.',
    equivalencia: { unir: [['ctl', '0']], quitar: ['VB'], alias: { VCC: 'V1' }, extras: {} },
  },
  // ------------------------------------------------------------------ 9
  {
    n: 9,
    label: 'sec-22.9',
    titulo: 'Resonancia de un circuito RLC y factor Q',
    variante: 'p9',
    piezas: [
      { tipo: 'L', nombre: 'L1', campos: { valor: '10m' }, redes: { start: 'in', end: 'n1' }, patas: ['c10', 'c15'], porQue: 'La bobina de 10 mH, de la entrada (tira 10) a la tira 15.' },
      { tipo: 'C', nombre: 'C1', campos: { valor: '100n' }, redes: { start: 'n1', end: 'n2' }, patas: ['e15', 'e17'], porQue: 'C1, de 100 nF, de la tira 15 a la 17: L y C en serie fijan la resonancia, unos 5 kHz.' },
      { tipo: 'R', nombre: 'R1', campos: { valor: '100' }, redes: { start: 'n2', end: '0' }, patas: ['c17', 'c21'], porQue: 'R1, de 100 Ω, de la tira 17 a la 21 (masa): su tensión es proporcional a la corriente.' },
    ],
    equipos: [generador('in', SENO('5k'), 'VSIN')],
    cables: [{ clave: 'c−', de: 'a21', a: 'L−@21', color: CABLE.negro, porQue: A_MASA }],
    orden: ['L1', 'C1', 'R1', 'c−'],
    comprobaciones: [
      { id: 'l1', tipo: 'bobina', roja: 'b10', negra: 'b15', que: 'L1 (su resistencia de cobre: anótela)', siFalla: 'OL: la bobina está abierta o una pata no entra en su agujero.' },
      { id: 'c1', tipo: 'capacidad', roja: 'd15', negra: 'd17', que: 'C1 (con el Brymen en capacidad)', siFalla: 'Revise C1 (100 nF, 104) entre las tiras 15 y 17.' },
      { id: 'r1', tipo: 'resistencia', roja: 'b17', negra: 'b21', que: 'R1', siFalla: 'Revise R1 (100 Ω: marrón, negro, marrón) entre las tiras 17 y 21.' },
    ],
    medidas: [],
    sondas: [
      { canal: 'CH1', hueco: 'b10', nodo: 'in' },
      { canal: 'CH2', hueco: 'd17', nodo: 'n2' },
    ],
    banco: 'CH1 en b10 (el generador) y CH2 en d17 (la tensión de R1): en el banco, la curva de resonancia con su banda; recalcule Q con la resistencia de L1 que anotó.',
    equivalencia: { unir: [['nl', 'n1']], quitar: ['RCU'], extras: {} },
    tran: { paso: '2u', fin: '4m' },
  },
  // ------------------------------------------------------------------ 10
  {
    n: 10,
    label: 'sec-22.11',
    titulo: 'Tiempo de subida y ancho de banda',
    variante: 'p10',
    piezas: [
      { tipo: 'C', nombre: 'C3', campos: { valor: '100n' }, redes: { start: 'vcc', end: '0' }, patas: ['R+@23', 'R−@23'], porQue: '100 nF entre los carriles derechos, junto a la patilla 14: «en un protoboard el desacoplo es más necesario, no menos» (sección 15.7).' },
    ],
    chip: {
      nombre: 'U1',
      modelo: '74HC04',
      marca: '74AC04',
      pin1: 'e21',
      patas: [
        { rol: 'in', nombre: '1A' }, { rol: 'out', nombre: '1Y' }, { rol: 'in', nombre: '2A' }, { rol: 'out', nombre: '2Y' }, { rol: 'in', nombre: '3A' }, { rol: 'out', nombre: '3Y' }, { rol: 'gnd', nombre: 'GND' },
        { rol: 'out', nombre: '4Y' }, { rol: 'in', nombre: '4A' }, { rol: 'out', nombre: '5Y' }, { rol: 'in', nombre: '5A' }, { rol: 'out', nombre: '6Y' }, { rol: 'in', nombre: '6A' }, { rol: 'vcc', nombre: 'VCC' },
      ],
      usadas: ['1A', '1Y'],
      porQue: 'El chip va el último, después de comprobar los cables. Tiene el mismo patillaje que el 74HC04 que dibuja la placa virtual: la patilla 1 es la entrada del primer inversor y la 2 su salida.',
    },
    equipos: [fuente('5', 'L+@19', 'L−@19'), arduino('in', 'a21', 'L−@18')],
    cables: [
      { clave: 'p+', de: 'L+@30', a: 'R+@30', color: CABLE.rojo, porQue: 'Une el carril + izquierdo con el + derecho (el de dentro en esta placa).' },
      { clave: 'p−', de: 'L−@31', a: 'R−@31', color: CABLE.negro, porQue: 'Une el carril − izquierdo con el − derecho (el del borde en esta placa).' },
      { clave: 'vcc', de: 'j21', a: 'R+@21', color: CABLE.rojo, porQue: 'La patilla 14 (VCC) al carril + derecho.' },
      { clave: 'masa', de: 'a27', a: 'L−@27', color: CABLE.negro, porQue: 'La patilla 7 (GND) al carril − izquierdo.' },
      { clave: 'e3', de: 'a23', a: 'L−@23', color: CABLE.negro, porQue: 'Una entrada CMOS sin usar no se deja al aire: la 3, a masa.' },
      { clave: 'e5', de: 'a25', a: 'L−@25', color: CABLE.negro, porQue: 'La entrada 5, sin usar, a masa.' },
      { clave: 'e9', de: 'j26', a: 'R−@27', color: CABLE.negro, porQue: 'La entrada 9, sin usar, a masa (el cable va en diagonal: la fila 26 no tiene agujero de carril).' },
      { clave: 'e11', de: 'j24', a: 'R−@24', color: CABLE.negro, porQue: 'La entrada 11, sin usar, a masa.' },
      { clave: 'e13', de: 'j22', a: 'R−@22', color: CABLE.negro, porQue: 'La entrada 13, sin usar, a masa.' },
    ],
    orden: ['p+', 'p−', 'vcc', 'masa', 'e3', 'e5', 'e9', 'e11', 'e13', 'C3', 'U1'],
    comprobaciones: [
      { id: 'puente+', tipo: 'continuidad', roja: 'L+@3', negra: 'R+@61', que: 'el puente entre los dos carriles +', antesDe: 'U1', siFalla: 'Revise el cable de la fila 30 entre los dos carriles + (el + derecho es el de dentro).' },
      { id: 'puente−', tipo: 'continuidad', roja: 'L−@3', negra: 'R−@61', que: 'el puente entre los dos carriles −', antesDe: 'U1', siFalla: 'Revise el cable de la fila 31 entre los dos carriles − (el − derecho es el del borde).' },
      { id: 'corto', tipo: 'abierto', roja: 'L+@7', negra: 'L−@7', que: 'que no hay cortocircuito entre + y − (sin el chip)', antesDe: 'U1', siFalla: 'Con pocos ohmios algún cable une + y −: revise los de las entradas sin usar (van todos al −) y C3.' },
      { id: 'c3', tipo: 'capacidad', roja: 'L+@7', negra: 'L−@7', que: 'C3 entre los carriles (con el Brymen en capacidad)', antesDe: 'U1', siFalla: 'Revise C3 (100 nF, 104) entre el carril + derecho y el − derecho, fila 23.' },
    ],
    medidas: [
      { id: 'vin', roja: 'L+@7', negra: 'L−@7', variante: null, nodo: 'vcc', ref: '0', que: 'la alimentación real', siFuera: 'Es la tensión de su fuente: el 74AC04 va a 5 V.' },
      { id: 'v14', roja: 'i21', negra: 'L−@7', variante: null, nodo: 'vcc', ref: '0', que: 'la alimentación en la patilla 14', siFuera: 'Si no coincide con la de la fuente, revise el cable j21 y el puente de la fila 30.' },
    ],
    sondas: [{ canal: 'CH1', hueco: 'b22', nodo: 'out' }],
    // (TI SCAS519G, recommended operating conditions: VIH min 3,15 V at VCC = 4,5 V, 3,85 V at 5,5 V; the FNIRSI's
    // generator gives 3 V at most, so 2.3 drives the gate from the Arduino, as the book's practice 10 now says)
    avisoReal:
      'Cargue antes en el Arduino un programa con tone(8, 1000); en setup(): saca por el pin 8 una cuadrada de 0 a 5 V. El generador del FNIRSI no sirve aquí: da como mucho 3 V, y el 74AC04 a 5 V necesita en la entrada al menos 3,15 V (a 4,5 V) o 3,85 V (a 5,5 V) para leer un 1, según la hoja de datos de TI.',
    banco: 'La sonda ×10 compensada en b22 (la salida, patilla 2) con el muelle de masa al carril −: en el banco, el tiempo de subida y el ancho de banda que deduce.',
    equivalencia: {
      chip: { pieza: 'U1', modela: ['VP', 'RO'], nodos: { out: [1], '0': [6] } },
      unir: [['g', 'out']],
      extras: {
        V1: 'la alimentación de 5 V del 74AC04 (sección 22.11)',
        VA: 'la salida del Arduino que excita al inversor, de 0 a 5 V (sección 22.11)',
        C3: 'el desacoplo de 100 nF junto al chip (sección 15.7)',
      },
    },
  },
  // ------------------------------------------------------------------ 11
  {
    n: 11,
    label: 'sec-22.12',
    titulo: 'Ver y demodular una señal modulada en AM',
    variante: 'p11',
    piezas: [
      { tipo: 'D', nombre: 'D1', campos: { modelo: 'D1N4148' }, redes: { start: 'am', end: 'o1' }, patas: ['c10', 'c15'], porQue: 'El diodo rectifica la señal de AM: ánodo en la tira 10, franja (cátodo) hacia la 15.' },
      { tipo: 'R', nombre: 'R1', campos: { valor: '10k' }, redes: { start: 'o1', end: '0' }, patas: ['b15', 'b18'], porQue: 'R1, de 10 kΩ, y C1 siguen la envolvente: τ = 100 µs, mucho mayor que 10 µs (la portadora) y mucho menor que 1 ms (el tono).' },
      { tipo: 'C', nombre: 'C1', campos: { valor: '10n' }, redes: { start: 'o1', end: '0' }, patas: ['e15', 'e18'], porQue: 'C1, de 10 nF, en paralelo con R1 (tiras 15 y 18).' },
    ],
    equipos: [
      {
        equipo: 'generador-am',
        tipo: 'VSIN',
        nombre: 'VAM',
        campos: SENO('100k', '2'),
        redes: { end: 'am', start: '0' },
        cables: [{ clave: 'g~', a: 'a10' }, { clave: 'g⏚', a: 'L−@5' }],
        porQue: ['La salida del generador de banco con modulación (el DDS del 2C53T no modula) a la tira 10.', 'Su masa al carril −.'],
      },
    ],
    cables: [{ clave: 'c−', de: 'a18', a: 'L−@18', color: CABLE.negro, porQue: A_MASA }],
    orden: ['D1', 'R1', 'C1', 'c−'],
    comprobaciones: [
      { id: 'd1', tipo: 'diodo', roja: 'b10', negra: 'a15', que: 'D1 en directa (Brymen en prueba de diodos)', siFalla: 'Con OL el diodo está al revés (la franja hacia la tira 15); con casi 0 V, cortocircuito.' },
      { id: 'r1', tipo: 'resistencia', roja: 'a15', negra: 'L−@15', que: 'R1 (con C1 en paralelo)', siFalla: 'Revise R1 (10 kΩ: marrón, negro, naranja) entre las tiras 15 y 18 y el cable a18.' },
    ],
    medidas: [],
    sondas: [
      { canal: 'CH1', hueco: 'b10', nodo: 'am' },
      { canal: 'CH2', hueco: 'd15', nodo: 'o1' },
    ],
    banco: 'CH1 en b10 (la AM) y CH2 en d15 (la salida del demodulador): en el banco, el índice de modulación y el tono recuperado.',
    equivalencia: { quitar: ['RAM'], alias: { BAM: 'VAM' }, extras: {} },
    aviso: 'La placa virtual da una portadora sin modular: la modulación está en el banco de la práctica.',
    tran: { paso: '0,2u', fin: '2m' },
  },
  // ------------------------------------------------------------------ 12
  {
    n: 12,
    label: 'sec-22.13',
    titulo: 'Medir L y C: el condensador real por divisor',
    variante: 'p12',
    piezas: [
      { tipo: 'R', nombre: 'R1', campos: { valor: '100' }, redes: { start: 'in', end: 'c' }, patas: ['c10', 'c15'], porQue: 'R1, de 100 Ω y valor conocido, en serie con el condensador: el divisor que mide su impedancia (sección 22.13).' },
      { tipo: 'C', nombre: 'C1', campos: { valor: '100µ' }, redes: { start: 'c', end: '0' }, patas: ['e15', 'e17'], porQue: 'El electrolítico de 100 µF, + en la tira 15 y franja (−) hacia la 17, que irá a masa: la salida del generador es siempre positiva.' },
    ],
    equipos: [generador('in', SENO('1k', '1', '1,5'), 'VSIN')],
    cables: [{ clave: 'c−', de: 'a17', a: 'L−@17', color: CABLE.negro, porQue: A_MASA }],
    orden: ['R1', 'C1', 'c−'],
    comprobaciones: [
      { id: 'r1', tipo: 'resistencia', roja: 'b10', negra: 'b15', que: 'R1', siFalla: 'Revise R1 (100 Ω: marrón, negro, marrón) entre las tiras 10 y 15.' },
      { id: 'c1', tipo: 'capacidad', roja: 'b15', negra: 'L−@15', que: 'C1 (con el Brymen en capacidad)', siFalla: 'Revise C1 (100 µF), el + en la tira 15, y el cable a17 al carril −.' },
    ],
    medidas: [],
    sondas: [
      { canal: 'CH1', hueco: 'b10', nodo: 'in' },
      { canal: 'CH2', hueco: 'd15', nodo: 'c' },
    ],
    banco: 'CH1 en b10 (la entrada) y CH2 en d15 (el condensador): en el banco, la relación de amplitudes y el desfase de los que sale su impedancia.',
    equivalencia: { unir: [['c', 'e1'], ['e1', 'e2']], quitar: ['RESR', 'LESL'], extras: {} },
    tran: { paso: '2u', fin: '5m' },
  },
];

export const MONTAJE = new Map(MONTAJES.map((m) => [m.n, m]));

// ------------------------------------------------------------------ the board

const TITULO = (m: MontajePractica) => `Práctica ${m.n}: ${m.titulo}`;

function comp(id: string, tipo: string, nombre: string, campos: Record<string, string>): Componente {
  const t = TIPO.get(tipo);
  return { id, tipo, nombre, x: 0, y: 0, o: t?.o ?? 0, campos: { ...(t?.inicial ?? {}), ...campos } };
}

/** The 74-series chip of a layout (its legs only: the netlist part is the practice's own, on the bench). */
function piezaChip(c: ChipDef): Pieza {
  const n = c.patas.length;
  const pos = patasDip(hueco(c.pin1), [1, 0], n);
  return {
    id: c.nombre.toLowerCase(),
    comp: { id: c.nombre.toLowerCase(), tipo: 'CHIP', nombre: c.nombre, x: 0, y: 0, o: 0, campos: { modelo: c.modelo } },
    enc: 'dip',
    pos,
    patas: c.patas.map((p) => (c.usadas.includes(p.nombre) ? `${c.nombre.toLowerCase()}|${p.nombre}` : null)),
    chip: { comps: [], roles: c.patas.map((p) => p.rol), ataduras: Object.fromEntries(c.patas.flatMap((p, i) => (p.rol === 'in' && !c.usadas.includes(p.nombre) ? [[i, '-' as const]] : []))) },
  };
}

/** The finished board of practice `n` (the target of both guides). */
export function objetivoPractica(n: number): DocumentoProtoboard {
  const m = MONTAJE.get(n);
  if (!m) throw new Error(`No hay montaje para la práctica ${n}`);
  const analisis = analisisPorDefecto();
  if (m.tran) analisis.tran = { activo: true, paso: m.tran.paso, fin: m.tran.fin, inicio: '0', uic: false };
  const doc: DocumentoProtoboard = {
    version: 1,
    titulo: TITULO(m),
    placas: 1,
    columnas: 63,
    modelo: MODELO_MONTAJES,
    piezas: [],
    cables: [],
    analisis,
    directivas: '',
    origen: { tipo: 'propio' },
    refs: [m.label],
  };
  const original: Record<string, string> = {};
  m.equipos.forEach((e, i) => {
    const c = comp(e.nombre.toLowerCase(), e.tipo, e.nombre, e.campos);
    const x = 3 + 9 * i;
    doc.piezas.push({ id: c.id, comp: c, enc: encapsuladoDe(c).id, pos: [[x, -3], [x + 3, -3]], patas: ['end', 'start'] });
    original[`${c.id}.end`] = e.redes.end;
    original[`${c.id}.start`] = e.redes.start;
  });
  for (const p of m.piezas) {
    const c = comp(p.nombre.toLowerCase(), p.tipo, p.nombre, p.campos);
    const pieza = piezaDe(doc, c, p.patas.map(hueco));
    if (!pieza) throw new Error(`No hay pieza para ${p.nombre}`);
    doc.piezas.push(pieza);
    for (const [pin, red] of Object.entries(p.redes)) original[`${c.id}.${pin}`] = red;
  }
  if (m.chip) doc.piezas.push(piezaChip(m.chip));
  for (const w of m.cables) doc.cables.push({ id: `g:${w.clave}`, a: hueco(w.de), b: hueco(w.a), color: w.color });
  for (const e of m.equipos) {
    const p = doc.piezas.find((x) => x.comp.nombre === e.nombre)!;
    e.cables.forEach((w, i) => {
      const color = i === 0 ? (e.equipo === 'fuente' ? CABLE.rojo : CABLE.amarillo) : CABLE.negro;
      doc.cables.push({ id: `g:${w.clave}`, a: p.pos[i]!, b: hueco(w.a), color });
    });
  }
  doc.original = original;
  return doc;
}

/** Step keys of the equipment's leads (they go at «Alimentar», after the checks). */
export function clavesEquipos(m: MontajePractica): string[] {
  return m.equipos.flatMap((e) => e.cables.map((w) => w.clave));
}

/** «¿Por qué?» of a step of practice `m`. */
function porQueDe(m: MontajePractica, clave: string): string {
  const p = m.piezas.find((x) => x.nombre === clave);
  if (p) return p.porQue;
  if (m.chip && m.chip.nombre === clave) return m.chip.porQue;
  const w = m.cables.find((x) => x.clave === clave);
  if (w) return w.porQue;
  for (const e of m.equipos) {
    const i = e.cables.findIndex((x) => x.clave === clave);
    if (i >= 0) return e.porQue[i]!;
  }
  return '';
}

/**
 * The virtual guide's plan of practice `n`: the same engine as the built-in circuits, on the ELEGOO board, every
 * part, wire and lead a step (leads last, as on the bench: first the circuit, then the power). No «Simular» step: when
 * the board is complete the guide sends the user to the practice's bench («Ir al banco»), where banco23's tolerance
 * band is.
 */
export function planPractica(n: number): PlanGuia {
  const m = MONTAJE.get(n);
  if (!m) throw new Error(`No hay montaje para la práctica ${n}`);
  const objetivo = objetivoPractica(n);
  const orden = [...m.orden, ...clavesEquipos(m)];
  const plan = crearPlan(`prac-${n}`, TITULO(m), objetivo, orden, (k) => porQueDe(m, k), `El montaje de la práctica ${n} está completo. En el banco se mide como en su protoboard.${m.aviso ? ` ${m.aviso}` : ''}`, {});
  plan.pasos = plan.pasos.filter((p) => p.tipo !== 'simular');
  return plan;
}

// ------------------------------------------------------------------ words for the real board

/** «la resistencia R1 de 10 kΩ (marrón, negro, naranja, oro)». */
export function nombreReal(m: MontajePractica, clave: string): string {
  const p = m.piezas.find((x) => x.nombre === clave);
  if (m.chip && m.chip.nombre === clave) return `el chip ${m.chip.marca} (${m.chip.nombre})`;
  if (!p) return clave;
  const pieza = objetivoPractica(m.n).piezas.find((x) => x.comp.nombre === clave)!;
  let t = nombrePieza(pieza);
  if (p.tipo === 'T555') t = `el 555 (${p.nombre})`;
  if (p.tipo === 'R') {
    const v = leerValor(p.campos['valor'] ?? '', 'Ω');
    const b = v.ok && v.v != null ? bandas(v.v) : null;
    if (b) t += ` (${b.nombres.slice(0, -1).join(', ')})`;
  }
  return t;
}

/** Which way a TO-92 faces on the upright board: its flat face towards column a or j, or towards row 1 or 63. */
function caraPlana(pos: Pt[]): string {
  const u: Pt = [Math.sign(pos[pos.length - 1]![0] - pos[0]![0]), Math.sign(pos[pos.length - 1]![1] - pos[0]![1])];
  // legs read left to right with the flat face towards the reader: the face is a quarter turn clockwise from u
  // (y down in this picture). Then this picture's +y is column a's side and −y column j's on the upright board.
  const cara: Pt = [-u[1], u[0]];
  if (cara[1] > 0) return 'la cara plana mirando hacia la columna a';
  if (cara[1] < 0) return 'la cara plana mirando hacia la columna j';
  return cara[0] > 0 ? 'la cara plana mirando hacia la fila 63' : 'la cara plana mirando hacia la fila 1';
}

/** What to do for a mounting step on the real board (one sentence, «usted»). */
export function textoRealPieza(m: MontajePractica, clave: string): string {
  if (m.chip && m.chip.nombre === clave) {
    const pos = patasDip(hueco(m.chip.pin1), [1, 0], m.chip.patas.length);
    const h = m.chip.patas.length / 2;
    return `Coloque el ${m.chip.marca} a caballo del canal central, con la muesca hacia la fila 1: patillas 1 a ${h} en ${nombreDeHueco(pos[0]!)}–${nombreDeHueco(pos[h - 1]!)} y ${h + 1} a ${2 * h} en ${nombreDeHueco(pos[h]!)}–${nombreDeHueco(pos[2 * h - 1]!)}.`;
  }
  const p = m.piezas.find((x) => x.nombre === clave);
  if (p) {
    const q = p.patas.map(hueco);
    const nom = nombreReal(m, clave);
    if (p.tipo === 'T555')
      return `Coloque el 555 (${p.nombre}) a caballo del canal central, con la muesca hacia la fila 1: patillas 1 a 4 en ${p.patas[0]}–${p.patas[3]} y 5 a 8 en ${p.patas[4]}–${p.patas[7]}.`;
    if (p.tipo === 'LED') return `Coloque ${nom}: la pata larga (ánodo) en ${textoHueco(q[0]!)} y la corta (cátodo) en ${textoHueco(q[1]!)}.`;
    if (p.tipo === 'D') return `Coloque ${nom}: el ánodo en ${textoHueco(q[0]!)} y la franja (cátodo) en ${textoHueco(q[1]!)}.`;
    if (p.tipo === 'C' && encapsuladoDe(comp('x', 'C', 'x', p.campos)).polar)
      return `Coloque ${nom}: la pata + en ${textoHueco(q[0]!)} y la de la franja (−) en ${textoHueco(q[1]!)}.`;
    if (p.tipo === 'QN' || p.tipo === 'QP') {
      const e = encapsuladoDe(comp('x', p.tipo, 'x', p.campos));
      const nombres = e.nombres.map((x) => ({ E: 'emisor', B: 'base', C: 'colector' })[x] ?? x);
      return `Coloque ${nom} con ${caraPlana(q)}: ${nombres.map((x, i) => `${x} en ${textoHueco(q[i]!)}`).join(', ')}.`;
    }
    return `Coloque ${nom} con las patas en ${textoHueco(q[0]!)} y ${textoHueco(q[1]!)}.`;
  }
  const w = m.cables.find((x) => x.clave === clave);
  if (w) return `Tienda un cable desde ${textoHueco(hueco(w.de))}${rielDe(hueco(w.de)) ? ',' : ''} hasta ${textoHueco(hueco(w.a))}.`;
  for (const e of m.equipos) {
    const i = e.cables.findIndex((x) => x.clave === clave);
    if (i < 0) continue;
    const a = aHueco(hueco(e.cables[i]!.a));
    if (e.equipo === 'fuente') return i === 0 ? `Con la fuente apagada, lleve su cable + (rojo) ${a}.` : `Lleve el cable − (negro) de la fuente ${a}.`;
    if (e.equipo === 'transformador') return i === 0 ? `Con el transformador desenchufado, lleve un cable de su secundario de 9 V ${a}.` : `Lleve el otro cable del secundario ${a}.`;
    if (e.equipo === 'generador-am') return i === 0 ? `Lleve la salida del generador de banco (con la AM apagada) ${a}.` : `Lleve la masa del generador de banco ${a}.`;
    if (e.equipo === 'arduino') return i === 0 ? `Con el Arduino desconectado del USB, lleve un cable desde su pin 8 ${a}.` : `Lleve un cable desde un GND del Arduino ${a}.`;
    return i === 0 ? `Lleve la salida de señal del generador del FNIRSI (apagada) ${a}.` : `Lleve la masa del generador ${a}.`;
  }
  return clave;
}

/** Holes a mounting step uses (for the drawing). */
export function huecosPaso(m: MontajePractica, clave: string): Pt[] {
  if (m.chip && m.chip.nombre === clave) return patasDip(hueco(m.chip.pin1), [1, 0], m.chip.patas.length);
  const p = m.piezas.find((x) => x.nombre === clave);
  if (p) return p.patas.map(hueco);
  const w = m.cables.find((x) => x.clave === clave);
  if (w) return [hueco(w.de), hueco(w.a)];
  for (const e of m.equipos) for (const w2 of e.cables) if (w2.clave === clave) return [hueco(w2.a)];
  return [];
}

/** Rails a layout uses (they are checked end to end first). */
export function rielesUsados(m: MontajePractica): ('L+' | 'L−' | 'R+' | 'R−')[] {
  const s = new Set<string>();
  const ver = (h: string) => {
    const r = rielDe(hueco(h));
    if (r) s.add(r);
  };
  for (const p of m.piezas) p.patas.forEach(ver);
  for (const w of m.cables) [w.de, w.a].forEach(ver);
  for (const e of m.equipos) e.cables.forEach((w) => ver(w.a));
  for (const c of m.comprobaciones) [c.roja, c.negra].forEach(ver);
  for (const x of m.medidas) [x.roja, x.negra].forEach(ver);
  return (['L+', 'L−', 'R+', 'R−'] as const).filter((r) => s.has(r));
}

/** Material of a practice: parts with values, equipment and wire. */
export function materialDe(m: MontajePractica): string[] {
  const res = m.piezas.map((p) => nombreReal(m, p.nombre).replace(/^(el|la|los|las) /, ''));
  if (m.chip) res.push(`un ${m.chip.marca}`);
  if (m.cables.length) res.push(`${m.cables.length} cables de puente (${CABLE_PLACA})`);
  for (const e of m.equipos) {
    if (e.equipo === 'fuente') res.push(`una fuente de ${e.campos['dc']} V con sus dos cables`);
    else if (e.equipo === 'transformador') res.push('un transformador con secundario de 9 V eficaces, con su primario dentro de su caja');
    else if (e.equipo === 'generador-am') res.push('un generador de banco con modulación de AM (el DDS del 2C53T no modula)');
    else if (e.equipo === 'arduino') res.push('un Arduino UNO con tone(8, 1000) cargado: cuadrada de 0 a 5 V por el pin 8');
    else res.push('el generador del FNIRSI 2C53T con su cable');
  }
  res.push('el Brymen BM869s con sus puntas');
  if (m.sondas.length) res.push(`el FNIRSI 2C53T con ${m.sondas.length === 1 ? 'una sonda' : 'sus dos sondas'}`);
  return res;
}

// ------------------------------------------------------------------ export (book figures)

export interface MontajeExportado {
  formato: 'epa-montaje-1';
  practica: number;
  label: string;
  titulo: string;
  placa: { modelo: string; nombre: string; filas: number; letras: string; rieles: Record<string, string> };
  piezas: { nombre: string; tipo: string; valor: string; marca: string; patas: string[]; nombresPatas: string[] }[];
  cables: { clave: string; de: string; a: string; color: string }[];
  equipos: { nombre: string; equipo: Equipo; cables: { clave: string; a: string; borne: string }[] }[];
  sondas: { canal: string; hueco: string }[];
  orden: string[];
}

/** The plan of practice `n` as data for the book's figure (Fuentes/montajes/prac-<n>.json). */
export function exportarMontaje(n: number): MontajeExportado {
  const m = MONTAJE.get(n)!;
  const doc = objetivoPractica(n);
  const piezas: MontajeExportado['piezas'] = m.piezas.map((p) => {
    const pieza = doc.piezas.find((x) => x.comp.nombre === p.nombre)!;
    const e = encapsuladoDe(pieza.comp);
    const valor = ['R', 'C', 'L'].includes(p.tipo) ? (p.campos['valor'] ?? '') : '';
    const marca = p.tipo === 'D' ? (p.campos['modelo'] ?? '').replace(/^D/, '') : p.tipo === 'QN' ? (p.campos['modelo'] ?? '').replace(/^Q/, '') : p.tipo === 'T555' ? 'NE555' : p.tipo === 'LED' ? 'LED rojo' : '';
    return { nombre: p.nombre, tipo: p.tipo === 'C' && e.polar ? 'C+' : p.tipo, valor, marca, patas: p.patas, nombresPatas: e.nombres };
  });
  if (m.chip) {
    const pos = patasDip(hueco(m.chip.pin1), [1, 0], m.chip.patas.length);
    piezas.push({ nombre: m.chip.nombre, tipo: 'DIP', valor: '', marca: m.chip.marca, patas: pos.map(nombreDeHueco), nombresPatas: m.chip.patas.map((_, i) => String(i + 1)) });
  }
  const color = (c: string) => Object.entries(CABLE).find(([, v]) => v === c)?.[0] ?? 'amarillo';
  return {
    formato: 'epa-montaje-1',
    practica: n,
    label: `prac-${n}`,
    titulo: m.titulo,
    placa: {
      modelo: MODELO_MONTAJES,
      nombre: NOMBRE_PLACA,
      filas: 63,
      letras: 'abcde|fghij',
      rieles: { 'L+': '+ izquierdo, junto al borde', 'L−': '− izquierdo, el de dentro', 'R+': '+ derecho, el de dentro', 'R−': '− derecho, junto al borde' },
    },
    piezas,
    cables: m.cables.map((w) => ({ clave: w.clave, de: w.de, a: w.a, color: color(w.color) })),
    equipos: m.equipos.map((e) => ({
      nombre: e.nombre,
      equipo: e.equipo,
      cables: e.cables.map((w, i) => ({ clave: w.clave, a: w.a, borne: e.equipo === 'arduino' ? (i === 0 ? 'pin 8' : 'GND') : i === 0 ? (e.equipo === 'fuente' ? '+' : 'señal') : e.equipo === 'fuente' ? '−' : 'masa' })),
    })),
    sondas: m.sondas.map((s) => ({ canal: s.canal, hueco: s.hueco })),
    orden: [...m.orden, ...clavesEquipos(m)],
  };
}

/** Wires of a target board that are a step's (their id is «g:<clave>»). */
export const cablesDe = (d: DocumentoProtoboard): CableProto[] => d.cables.filter((w) => w.id.startsWith('g:'));
export type { PasoGuia };
