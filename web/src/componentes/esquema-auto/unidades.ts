// The units of one connected circuit before placement (split out of colocacion.ts in 2.3, no change): pins and
// their geometry, the reference and value labels, the ground and supply stubs, every symbol variant with its
// cost, the template rules and crearUnidades. colocacion.ts re-exports what it always exported.

import type { Dispositivo, Riel } from './modelo.ts';
import { esTierra } from './modelo.ts';
import { anchoTexto, girar, girarRect, simboloDe, variantes, type DefSimbolo, type Pt, type Rect } from './simbolos.ts';

export const TAM_ETQ = 0.42;
export const ALTO_LINEA = 0.5;

export type TipoPin = 'red' | 'tierra' | 'riel' | 'puerto';

export interface PinU {
  nombre: string;
  nodo: string;
  /** Index of the signal net in the component (−1 for ground and rails). */
  red: number;
  tipo: TipoPin;
  riel: Riel | null;
}

export interface PinGeo {
  x: number;
  y: number;
  dx: number;
  dy: number;
}

export interface Talon {
  /** Pin index in the unit. */
  pin: number;
  tipo: 'tierra' | 'riel';
  /** Polyline of the lead from the pin to the symbol (relative to the unit origin). */
  pata: Pt[];
  /** Attach point of the symbol (end of the lead) and the direction the symbol points to. */
  punto: Pt;
  dir: Pt;
  rect: Rect;
  etq: Rect | null;
}

export interface VarU {
  def: DefSimbolo;
  o: number;
  coste: number;
  pines: PinGeo[];
  /** Body without clearance (wires must not cross it). */
  cuerpo: Rect;
  /** Clearance rectangles: inflated body, label, stubs. */
  rects: Rect[];
  /** Leads as thin segments (pin end excluded). */
  patas: [Pt, Pt][];
  etq: { rect: Rect; lineas: string[]; ancla: 'start' | 'middle' | 'end'; x: number; y: number } | null;
  talones: Talon[];
  // Flat copies for the hot loops of the annealing.
  /** Bounding box of rects and pins. */
  caja: Rect;
  /** Clearance rectangles, 4 numbers each. */
  rf: Float64Array;
  /** Lead rectangles (thin), 4 numbers each. */
  pf: Float64Array;
  /** Pins: x, y, dx, dy, net (−1 ground/rail). */
  qf: Float64Array;
  /** Wire obstacles for the cost: body, label, stubs (4 numbers each) and their weights. */
  of: Float64Array;
  ow: Float64Array;
}

export interface Unidad {
  id: number;
  disp: Dispositivo | null;
  /** Port / terminal marker (one pin, a net name). */
  puerto: string | null;
  pines: PinU[];
  vars: VarU[];
  x: number;
  y: number;
  v: number;
}

export interface Componente {
  unidades: Unidad[];
  redes: string[];
  /** Pins of each net: [unit, pin]. */
  pinesRed: [number, number][][];
  rango: number[];
}

// ------------------------------------------------------------------ labels

/** Reference designator split for display: «R1» → R + sub 1. */
export function partesRef(n: string): { base: string; sub: string } {
  const m = /^([A-Za-z])([A-Za-z0-9_]{1,5})$/.exec(n);
  if (m && !/^[A-Za-z]$/.test(n)) return { base: m[1]!, sub: m[2]! };
  return { base: n, sub: '' };
}

/** Width of a reference rendered with its subscript. */
function anchoRef(n: string): number {
  const p = partesRef(n);
  return anchoTexto(p.base, TAM_ETQ) + anchoTexto(p.sub, TAM_ETQ * 0.72);
}

/** Width reserved for a value: every number counts as «8,88» so that a slider never changes the layout. */
function anchoReservado(s: string): number {
  let w = reservados.get(s);
  if (w === undefined) {
    w = anchoTexto(s.replace(/[0-9]+(?:[,.][0-9]+)?(\s?)[pnµumkMGT]?(?=[A-Za-zΩ])/g, '8,88$1k').replace(/[0-9]+(?:[,.][0-9]+)?/g, '8,88'), TAM_ETQ);
    if (reservados.size > 4000) reservados.clear();
    reservados.set(s, w);
  }
  return w;
}
const reservados = new Map<string, number>();

export function lineasEtiqueta(d: Dispositivo, horizontal: boolean): { lineas: string[]; ancho: number } {
  const ref = d.nombre;
  const lineas: string[] = [];
  let ancho = 0;
  const v = d.valor;
  const extra = d.extra;
  if (d.simbolo === 'PUENTE') {
    if (d.modelo) lineas.push(d.modelo);
    return { lineas, ancho: d.modelo ? anchoTexto(d.modelo, TAM_ETQ) : 0 };
  }
  if (d.simbolo === 'OPAMP' || d.simbolo === 'CAJA' || d.simbolo === 'PUERTA') {
    lineas.push(ref);
    ancho = anchoRef(ref);
    if (d.simbolo === 'OPAMP' && d.modelo) {
      lineas.push(d.modelo);
      ancho = Math.max(ancho, anchoTexto(d.modelo, TAM_ETQ));
    } else if (d.simbolo === 'OPAMP' && v) {
      lineas.push(v);
      ancho = Math.max(ancho, anchoReservado(v));
    }
    return { lineas, ancho };
  }
  if (horizontal) {
    const t = v ? `${ref} ${v}` : ref;
    lineas.push(t);
    ancho = anchoRef(ref) + (v ? anchoTexto(' ', TAM_ETQ) + anchoReservado(v) : 0);
    if (extra && d.letra !== 'D') {
      lineas.push(extra);
      ancho = Math.max(ancho, anchoReservado(extra));
    }
  } else {
    lineas.push(ref);
    ancho = anchoRef(ref);
    if (v) {
      lineas.push(v);
      ancho = Math.max(ancho, anchoReservado(v));
    }
    if (extra && d.letra !== 'D') {
      lineas.push(extra);
      ancho = Math.max(ancho, anchoReservado(extra));
    }
  }
  return { lineas, ancho };
}

// ------------------------------------------------------------------ geometry of a variant

const HOLGURA = 0.4; // clearance around bodies
const GRUESO = 0.04; // half thickness of leads

function inflar(r: Rect, m: number): Rect {
  return [r[0] - m, r[1] - m, r[2] + m, r[3] + m];
}

function rectLinea(a: Pt, b: Pt, m = GRUESO): Rect {
  return [Math.min(a[0], b[0]) - m, Math.min(a[1], b[1]) - m, Math.max(a[0], b[0]) + m, Math.max(a[1], b[1]) + m];
}

/** Lead from `a` (pin) to `b` (body) shortened at the pin end so pins can touch. */
function sinPunta(a: Pt, b: Pt): [Pt, Pt] {
  const dx = Math.sign(b[0] - a[0]);
  const dy = Math.sign(b[1] - a[1]);
  return [[a[0] + dx * 0.06, a[1] + dy * 0.06], b];
}

function rectEtiqueta(x: number, y: number, dx: number, dy: number, ancho: number, n: number): { rect: Rect; ancla: 'start' | 'middle' | 'end'; x: number; y: number } {
  const alto = n * ALTO_LINEA;
  const g = 0.1;
  let x0: number;
  let ancla: 'start' | 'middle' | 'end';
  if (dx > 0) {
    x0 = x + g;
    ancla = 'start';
  } else if (dx < 0) {
    x0 = x - g - ancho;
    ancla = 'end';
  } else {
    x0 = x - ancho / 2;
    ancla = 'middle';
  }
  let y0: number;
  if (dy < 0) y0 = y - g - alto;
  else if (dy > 0) y0 = y + g;
  else y0 = y - alto / 2;
  const tx = ancla === 'start' ? x0 : ancla === 'end' ? x0 + ancho : x0 + ancho / 2;
  return { rect: [x0, y0, x0 + ancho, y0 + alto], ancla, x: tx, y: y0 };
}

/** Ground / supply symbol hanging from a pin. */
function talon(pin: number, p: PinGeo, tipo: 'tierra' | 'riel', riel: Riel | null): Talon {
  const { x, y, dx, dy } = p;
  if (tipo === 'tierra') {
    if (dy !== 0) {
      // Straight on (down, or up for the rare upward pin).
      const s = dy;
      const punto: Pt = [x, y + s * 0.45];
      return { pin, tipo, pata: [[x, y], punto], punto, dir: [0, s], rect: [x - 0.34, Math.min(y, y + s * 0.75), x + 0.34, Math.max(y, y + s * 0.75)], etq: null };
    }
    // Sideways: one unit out, then down.
    const ex = x + dx * 1;
    const punto: Pt = [ex, y + 0.45];
    return {
      pin,
      tipo,
      pata: [[x, y], [ex, y], punto],
      punto,
      dir: [0, 1],
      rect: [Math.min(x, ex - 0.34), y - 0.05, Math.max(x, ex + 0.34), y + 0.75],
      etq: null,
    };
  }
  // Supply rail: a T bar with its name beyond.
  const nombre = riel?.texto ?? '';
  const ancho = anchoTexto(nombre, TAM_ETQ) + 0.1;
  const punto: Pt = [x + dx * 0.5, y + dy * 0.5];
  let etq: Rect;
  if (dy < 0) etq = [x - ancho / 2, y - 0.55 - ALTO_LINEA, x + ancho / 2, y - 0.55];
  else if (dy > 0) etq = [x - ancho / 2, y + 0.55, x + ancho / 2, y + 0.55 + ALTO_LINEA];
  else if (dx > 0) etq = [x + 0.6, y - ALTO_LINEA / 2, x + 0.6 + ancho, y + ALTO_LINEA / 2];
  else etq = [x - 0.6 - ancho, y - ALTO_LINEA / 2, x - 0.6, y + ALTO_LINEA / 2];
  const barra = dy !== 0 ? [x - 0.3, punto[1] - 0.05, x + 0.3, punto[1] + 0.05] : [punto[0] - 0.05, y - 0.3, punto[0] + 0.05, y + 0.3];
  const rect: Rect = [Math.min(barra[0]!, etq[0], x), Math.min(barra[1]!, etq[1], y), Math.max(barra[2]!, etq[2], x), Math.max(barra[3]!, etq[3], y)];
  return { pin, tipo, pata: [[x, y], punto], punto, dir: [dx, dy], rect, etq };
}

function costeTalon(t: Talon, riel: Riel | null): number {
  const [dx, dy] = [t.pata[1]![0] - t.pata[0]![0], t.pata[1]![1] - t.pata[0]![1]];
  if (t.tipo === 'tierra') {
    if (dy > 0) return 0;
    if (dy < 0) return 14;
    void dx;
    return 5;
  }
  const s = riel?.signo ?? 1;
  if (dy !== 0) return Math.sign(dy) === -s ? 0 : 9;
  return 4;
}

/** Port marker: an open terminal with the net name. */
export function defPuerto(nombre: string): DefSimbolo {
  return {
    pines: { start: { x: 1, y: 0, dx: 1, dy: 0 } },
    cuerpo: [-0.12, -0.12, 0.12, 0.12],
    patas: [[[1, 0], [0.1, 0]]],
    prims: [
      { t: 'l', p: [[0.1, 0], [1, 0]] },
      { t: 'c', c: [0, 0], r: 0.1, relleno: 'fondo' },
    ],
    etq: { x: -0.15, y: 0, dx: -1, dy: 0 },
    dos: false,
  };
  void nombre;
}

export function construirVariante(u: Unidad, def: DefSimbolo, o: number, coste: number): VarU {
  const pines: PinGeo[] = u.pines.map((p) => {
    const pd = def.pines[p.nombre];
    if (!pd) throw new Error(`símbolo sin terminal ${p.nombre}`);
    const [x, y] = girar(o, pd.x, pd.y);
    const [dx, dy] = girar(o, pd.dx, pd.dy);
    return { x, y, dx, dy };
  });
  const cuerpo = girarRect(o, def.cuerpo);
  const rects: Rect[] = [inflar(cuerpo, HOLGURA)];
  const patas: [Pt, Pt][] = def.patas.map(([a, b]) => sinPunta(girar(o, a[0], a[1]), girar(o, b[0], b[1])));
  for (const [a, b] of patas) rects.push(rectLinea(a, b));
  // Label.
  let etq: VarU['etq'] = null;
  const [ex, ey] = girar(o, def.etq.x, def.etq.y);
  const [edx, edy] = girar(o, def.etq.dx, def.etq.dy);
  if (u.disp) {
    const horizontal = def.dos ? edy !== 0 : true;
    const { lineas, ancho } = lineasEtiqueta(u.disp, horizontal);
    if (lineas.length) {
      const e = rectEtiqueta(ex, ey, edx, edy, ancho, lineas.length);
      etq = { ...e, lineas };
      rects.push(inflar(e.rect, 0.05));
    }
  } else if (u.puerto) {
    const ancho = anchoTexto(u.puerto, TAM_ETQ);
    const e = rectEtiqueta(ex, ey, edx, edy, ancho, 1);
    etq = { ...e, lineas: [u.puerto] };
    rects.push(inflar(e.rect, 0.05));
  }
  // Stubs.
  const talones: Talon[] = [];
  let extra = 0;
  u.pines.forEach((p, i) => {
    if (p.tipo !== 'tierra' && p.tipo !== 'riel') return;
    const t = talon(i, pines[i]!, p.tipo, p.riel);
    talones.push(t);
    rects.push(t.rect);
    if (t.etq) rects.push(inflar(t.etq, 0.05));
    extra += costeTalon(t, p.riel);
  });
  // Flat arrays (filled by hand: Array.prototype.flat/flatMap were a good part of the live layout's time).
  const rf = new Float64Array(4 * rects.length);
  rects.forEach((r, i) => rf.set(r, 4 * i));
  const pf = new Float64Array(4 * patas.length);
  patas.forEach(([a, b], i) => pf.set(rectLinea(a, b, 0.02), 4 * i));
  const qf = new Float64Array(5 * pines.length);
  pines.forEach((g, i) => {
    qf[5 * i] = g.x;
    qf[5 * i + 1] = g.y;
    qf[5 * i + 2] = g.dx;
    qf[5 * i + 3] = g.dy;
    qf[5 * i + 4] = u.pines[i]!.red;
  });
  const nObst = 1 + (etq ? 1 : 0) + talones.length;
  const of = new Float64Array(4 * nObst);
  const ow = new Float64Array(nObst);
  of.set(cuerpo, 0);
  ow[0] = 1;
  let iObst = 1;
  if (etq) {
    of.set(etq.rect, 4 * iObst);
    ow[iObst++] = 0.35;
  }
  for (const t of talones) {
    of.set(t.rect, 4 * iObst);
    ow[iObst++] = 0.6;
  }
  let cx0 = Infinity;
  let cy0 = Infinity;
  let cx1 = -Infinity;
  let cy1 = -Infinity;
  for (const r of rects) {
    cx0 = Math.min(cx0, r[0]);
    cy0 = Math.min(cy0, r[1]);
    cx1 = Math.max(cx1, r[2]);
    cy1 = Math.max(cy1, r[3]);
  }
  for (const g of pines) {
    cx0 = Math.min(cx0, g.x);
    cy0 = Math.min(cy0, g.y);
    cx1 = Math.max(cx1, g.x);
    cy1 = Math.max(cy1, g.y);
  }
  return { def, o, coste: coste + extra, pines, cuerpo, rects, patas, etq, talones, caja: [cx0, cy0, cx1, cy1], rf, pf, qf, of, ow };
}

// ------------------------------------------------------------------ layout rules (recognised topologies)

/** A point of a placed unit: one of its pins, or its body's centre or edges. */
export interface RefRegla {
  u: number;
  p: number | 'c' | 'x0' | 'x1' | 'y0' | 'y1';
}

/**
 * Layout rules of the topologies recognised in a component (plantillas.ts): how a textbook draws an H bridge,
 * a converter, a Wien oscillator, a regulator or a logic circuit. Orientations are folded into the variant
 * costs; what is left are soft constraints between units, added to the annealing cost.
 */
export interface Reglas {
  /** Families recognised (part of the layout's cache key). */
  familias: string[];
  /** coord(a) + min ≤ coord(b) along `eje` (0 = x, 1 = y). */
  orden: { a: RefRegla; b: RefRegla; eje: 0 | 1; min: number; peso: number }[];
  /** coord(a) = coord(b) along `eje`. */
  alin: { a: RefRegla; b: RefRegla; eje: 0 | 1; peso: number }[];
  /** Nets drawn with net labels at every pin instead of wires. */
  etiquetar: Set<number>;
  /** Single pins («unit,pin») joined to their net by a label while the net's other pins are wired. */
  etiquetarPines?: Set<string>;
  /** Flow rank of each unit (replaces the one derived from the nets), e.g. logic depth. */
  rangoU?: number[];
  /** Row of each unit for the layered start (a chain of a logic circuit), −1 none. */
  fila?: number[];
  /** A drawn start for the topology: pin `pin` of unit `u` at (x, y), in its cheapest variant. */
  anclas?: { u: number; pin: number; x: number; y: number }[];
}

export function reglasVacias(familia: string): Reglas {
  return { familias: [familia], orden: [], alin: [], etiquetar: new Set() };
}

// ------------------------------------------------------------------ units of a component

export function crearUnidades(
  disps: Dispositivo[],
  rieles: Map<string, Riel>,
  puertos: string[],
): Componente {
  const redes: string[] = [];
  const idx = new Map<string, number>();
  const red = (n: string) => {
    if (!idx.has(n)) {
      idx.set(n, redes.length);
      redes.push(n);
    }
    return idx.get(n)!;
  };
  const unidades: Unidad[] = [];
  for (const d of disps) {
    const pines: PinU[] = d.pines.map((p) => {
      if (esTierra(p.nodo)) return { nombre: p.nombre, nodo: p.nodo, red: -1, tipo: 'tierra', riel: null };
      const r = rieles.get(p.nodo);
      if (r) return { nombre: p.nombre, nodo: p.nodo, red: -1, tipo: 'riel', riel: r };
      return { nombre: p.nombre, nodo: p.nodo, red: red(p.nodo), tipo: 'red', riel: null };
    });
    const u: Unidad = { id: unidades.length, disp: d, puerto: null, pines, vars: [], x: 0, y: 0, v: 0 };
    // One symbol definition per drawing variant (they are read only; up to eight orientations share it).
    const defs = new Map<number, DefSimbolo>();
    for (const vv of variantes(d)) {
      let def = defs.get(vv.v);
      if (!def) defs.set(vv.v, (def = simboloDe(d, vv.v)));
      u.vars.push(construirVariante(u, def, vv.o, vv.coste));
    }
    unidades.push(u);
  }
  for (const p of puertos) {
    if (!idx.has(p)) continue;
    const u: Unidad = {
      id: unidades.length,
      disp: null,
      puerto: p,
      pines: [{ nombre: 'start', nodo: p, red: idx.get(p)!, tipo: 'red', riel: null }],
      vars: [],
      x: 0,
      y: 0,
      v: 0,
    };
    const def = defPuerto(p);
    for (const o of [0, 2, 1, 3]) u.vars.push(construirVariante(u, def, o, o === 0 || o === 2 ? 0 : 1));
    unidades.push(u);
  }
  const pinesRed: [number, number][][] = redes.map(() => []);
  for (const u of unidades) u.pines.forEach((p, i) => p.red >= 0 && pinesRed[p.red]!.push([u.id, i]));
  return { unidades, redes, pinesRed, rango: rangos(unidades, redes.length) };
}

/** Signal-flow rank of each net: 0 at the inputs (sources to ground, input ports), +1 per part crossed. */
function rangos(us: Unidad[], n: number): number[] {
  const r = new Array<number>(n).fill(-1);
  const cola: number[] = [];
  const marcar = (i: number, v: number) => {
    if (i >= 0 && r[i]! < 0) {
      r[i] = v;
      cola.push(i);
    }
  };
  for (const u of us) {
    const d = u.disp;
    if (d && (d.letra === 'V' || d.letra === 'I') && u.pines.some((p) => p.tipo === 'tierra' || p.tipo === 'riel'))
      for (const p of u.pines) if (p.red >= 0) marcar(p.red, 0);
    if (u.puerto && /^(in|ent|vin|e|i|a|x|inp|inn|ip|im|clk|t|p)\w*$/i.test(u.puerto) && !/^(out|o)/i.test(u.puerto)) marcar(u.pines[0]!.red, 0);
  }
  if (!cola.length) {
    // Floating sources (a bridge rectifier's transformer): both nets are inputs.
    for (const u of us) if (u.disp && (u.disp.letra === 'V' || u.disp.letra === 'I')) for (const p of u.pines) marcar(p.red, 0);
  }
  if (!cola.length && n) marcar(0, 0);
  const porRed: number[][] = Array.from({ length: n }, () => []);
  us.forEach((u) => u.pines.forEach((p) => p.red >= 0 && porRed[p.red]!.push(u.id)));
  for (let k = 0; k < cola.length; k++) {
    const i = cola[k]!;
    for (const uid of porRed[i]!) for (const p of us[uid]!.pines) marcar(p.red, r[i]! + 1);
    if (k === cola.length - 1) {
      // Disconnected leftovers (should not happen inside a component).
      const resto = r.findIndex((x) => x < 0);
      if (resto >= 0) marcar(resto, Math.max(...r) + 1);
    }
  }
  return r.map((x) => (x < 0 ? 0 : x));
}
