// 2.3 (montajes23): the checks of a real assembly with a meter, before power and after it.
//
// Before power (the supply's and the generators' leads not in yet), each check of a layout (montajes.ts
// `comprobaciones`) is a reading between two holes: continuity, a resistance, «open» (no short), a diode's forward
// voltage, a capacitance or an inductor's copper. What it should read is computed here from the plan itself, on the
// board as it is at that moment (the parts and wires mounted before the check): the equivalent resistance between the
// two holes from the resistors' values, capacitors open, inductors and wires shorts. A check is only kept when no part
// the meter could not see through decides its result: the same value with every diode, LED, transistor and chip taken
// out and with each of them shorted (the meter's ohms function drives up to a few volts and may turn a junction on);
// a capacitance is read only where nothing else joins the two holes; a diode only where it is the one path. The tests
// (tests/montajes23-unidad.spec.ts) hold every check of the twelve layouts to that.
//
// The range of a resistance comes from the parts' tolerances (lib/banda-real/tolerancias.ts defaults: 5 % for a
// resistor; 10 % for a film or ceramic capacitor and 20 % for an electrolytic, the usual figure of one): an equivalent
// resistance only rises when a resistor rises (Rayleigh's monotonicity), so every resistor at its low end gives the
// bottom and every one at its high end the top. Plus a margin for the meter and the contacts.
//
// A reading (the real Brymen's or the real FNIRSI's multimeter) is judged here too, and a check confirms itself after
// a few readings in a row agree, so a reading taken while the probes were still moving does not count.
// Plain TypeScript (Node runs it in the tests).

import { leerValor } from '../editor/valores.ts';
import { conductorEn, conexiones } from './conexiones.ts';
import { encapsuladoDe } from './encapsulados.ts';
import { hueco, MONTAJE, objetivoPractica, type ComprobacionDef, type MontajePractica } from './montajes.ts';
import type { DocumentoProtoboard, Pt } from './tipos.ts';
import type { PantallaReal } from '../../lib/brymen-real/protocolo.ts';
import { altoPantalla } from '../../lib/guarda-medidor.ts';

export const TOL_R = 0.05;
export const TOL_C = 0.1;
export const TOL_ELECTROLITICO = 0.2;
/** Meter and contacts: relative and absolute margin on a resistance. */
export const MARGEN_R = { rel: 0.01, abs: 0.5 };
/** A continuity: a wire and two spring contacts. */
export const MAX_CONTINUIDAD = 3;
/** «Open»: what still counts as no short (a capacitor being charged by the meter climbs to OL). */
export const MIN_ABIERTO = 1e6;
/** Forward voltage of a silicon diode in a multimeter's diode test (book: 0,38 V at 10 µA to 0,69 V at 10 mA). */
export const DIODO = { min: 0.3, max: 0.9 };
/** An inductor's copper that still counts as «not open» (the book: 20 or 50 Ω for 10 mH). */
export const MAX_BOBINA = 1000;
/** Readings in a row that confirm a check. */
export const LECTURAS_SEGUIDAS = 3;

// ------------------------------------------------------------------ the board at the moment of a check

/** Keys mounted before a check (all of the order when it has no `antesDe`). */
export function montadoAntes(m: MontajePractica, c: { antesDe?: string }): string[] {
  const i = c.antesDe ? m.orden.indexOf(c.antesDe) : -1;
  return i >= 0 ? m.orden.slice(0, i) : [...m.orden];
}

/** The board with only those parts and wires (no equipment lead: nothing is powered). */
export function placaParcial(m: MontajePractica, claves: string[]): DocumentoProtoboard {
  const d = objetivoPractica(m.n);
  const k = new Set(claves);
  d.piezas = d.piezas.filter((p) => k.has(p.comp.nombre));
  d.cables = d.cables.filter((w) => k.has(w.id.slice(2)));
  return d;
}

type Modo = 'quitar' | 'corto';

interface Elemento {
  nombre: string;
  tipo: 'R' | 'C' | 'L' | 'NL';
  /** Net index of each leg. */
  redes: number[];
  valor: number;
  electrolitico: boolean;
}

function valorDe(campo: string | undefined, unidad: string): number {
  const l = leerValor(campo ?? '', unidad);
  return l.ok && l.v != null ? l.v : NaN;
}

/** The elements of a (partial) board, on its nets. */
function elementos(doc: DocumentoProtoboard): { lista: Elemento[]; red: (q: Pt) => number; nRedes: number } {
  const con = conexiones(doc);
  let n = con.redes.length;
  const extra = new Map<string, number>();
  const red = (q: Pt): number => {
    const c = conductorEn(doc, q[0], q[1]);
    const i = c != null ? con.redDeConductor.get(c) : undefined;
    if (i != null) return i;
    const k = c ?? `${q[0]},${q[1]}`;
    let j = extra.get(k);
    if (j == null) extra.set(k, (j = n++));
    return j;
  };
  const lista: Elemento[] = [];
  for (const p of doc.piezas) {
    const redes = p.pos.map((q) => red(q));
    const t = p.comp.tipo;
    if (t === 'R') lista.push({ nombre: p.comp.nombre, tipo: 'R', redes, valor: valorDe(p.comp.campos['valor'], 'Ω'), electrolitico: false });
    else if (t === 'C') lista.push({ nombre: p.comp.nombre, tipo: 'C', redes, valor: valorDe(p.comp.campos['valor'], 'F'), electrolitico: !!encapsuladoDe(p.comp).polar });
    else if (t === 'L') lista.push({ nombre: p.comp.nombre, tipo: 'L', redes, valor: valorDe(p.comp.campos['valor'], 'H'), electrolitico: false });
    else lista.push({ nombre: p.comp.nombre, tipo: 'NL', redes: p.patas.map((pin, i) => (pin || p.chip ? redes[i]! : -1)).filter((x) => x >= 0), valor: NaN, electrolitico: false });
  }
  return { lista, red, nRedes: n + 64 };
}

/** Union-find over nets. */
class Uniones {
  padre: number[];
  constructor(n: number) {
    this.padre = Array.from({ length: n }, (_, i) => i);
  }
  raiz(i: number): number {
    while (this.padre[i] !== i) i = this.padre[i] = this.padre[this.padre[i]!]!;
    return i;
  }
  unir(a: number, b: number) {
    this.padre[this.raiz(a)] = this.raiz(b);
  }
}

/**
 * Equivalent resistance between nets a and b (Ω; Infinity when no DC path; 0 when joined). Resistors scaled by
 * `escala`, capacitors open (or shorted with `cortoC`), inductors shorts, non-linear parts taken out or shorted.
 */
export function resistenciaEntre(lista: Elemento[], nRedes: number, a: number, b: number, modo: Modo, escala = 1, opciones: { cortoC?: boolean; sin?: string[] } = {}): number {
  const u = new Uniones(nRedes);
  const sin = new Set(opciones.sin ?? []);
  const rs: [number, number, number][] = [];
  for (const e of lista) {
    if (sin.has(e.nombre)) continue;
    if (e.tipo === 'L' || (e.tipo === 'C' && opciones.cortoC)) u.unir(e.redes[0]!, e.redes[1]!);
    else if (e.tipo === 'NL' && modo === 'corto') for (const r of e.redes.slice(1)) u.unir(e.redes[0]!, r);
    else if (e.tipo === 'R') rs.push([e.redes[0]!, e.redes[1]!, e.valor * escala]);
  }
  const ra = u.raiz(a);
  const rb = u.raiz(b);
  if (ra === rb) return 0;
  // the nets reachable from a through resistors
  const ady = new Map<number, [number, number][]>();
  for (const [x, y, r] of rs) {
    const p = u.raiz(x);
    const q = u.raiz(y);
    if (p === q) continue;
    (ady.get(p) ?? ady.set(p, []).get(p)!).push([q, r]);
    (ady.get(q) ?? ady.set(q, []).get(q)!).push([p, r]);
  }
  const vistos = new Set([ra]);
  const cola = [ra];
  while (cola.length) for (const [q] of ady.get(cola.shift()!) ?? []) if (!vistos.has(q)) (vistos.add(q), cola.push(q));
  if (!vistos.has(rb)) return Infinity;
  // nodal analysis: 1 A into a, b grounded
  const nodos = [...vistos].filter((x) => x !== rb);
  const idx = new Map(nodos.map((x, i) => [x, i]));
  const N = nodos.length;
  const G = Array.from({ length: N }, () => new Float64Array(N));
  for (const [x, y, r] of rs) {
    const p = u.raiz(x);
    const q = u.raiz(y);
    if (p === q || !vistos.has(p)) continue;
    const g = 1 / r;
    const i = idx.get(p);
    const j = idx.get(q);
    if (i != null) G[i]![i]! += g;
    if (j != null) G[j]![j]! += g;
    if (i != null && j != null) {
      G[i]![j]! -= g;
      G[j]![i]! -= g;
    }
  }
  const I = new Float64Array(N);
  I[idx.get(ra)!] = 1;
  // Gaussian elimination with partial pivoting
  for (let k = 0; k < N; k++) {
    let piv = k;
    for (let i = k + 1; i < N; i++) if (Math.abs(G[i]![k]!) > Math.abs(G[piv]![k]!)) piv = i;
    [G[k], G[piv]] = [G[piv]!, G[k]!];
    [I[k], I[piv]] = [I[piv]!, I[k]!];
    for (let i = k + 1; i < N; i++) {
      const f = G[i]![k]! / G[k]![k]!;
      if (!f) continue;
      for (let j = k; j < N; j++) G[i]![j]! -= f * G[k]![j]!;
      I[i]! -= f * I[k]!;
    }
  }
  const V = new Float64Array(N);
  for (let i = N - 1; i >= 0; i--) {
    let s = I[i]!;
    for (let j = i + 1; j < N; j++) s -= G[i]![j]! * V[j]!;
    V[i] = s / G[i]![i]!;
  }
  return V[idx.get(ra)!]!;
}

export type Unidad = 'Ω' | 'V' | 'F';

/** What a check expects: the meter's function and unit, and the range that passes. */
export interface Esperado {
  funcion: 'continuidad' | 'ohmios' | 'diodo' | 'capacidad';
  unidad: Unidad;
  min: number;
  max: number;
  /** OL passes (open checks). */
  olVale: boolean;
  /** Nominal value (for the text). */
  nominal: number | null;
  /** The check is sound on this board (no part the meter cannot see through decides it); else why not. */
  valida: true | string;
}

/** The expected reading of check `c` of practice `m`, computed from the plan. */
export function esperado(m: MontajePractica, c: ComprobacionDef): Esperado {
  const d = placaParcial(m, montadoAntes(m, c));
  const { lista, red, nRedes } = elementos(d);
  const a = red(hueco(c.roja));
  const b = red(hueco(c.negra));
  const R = (modo: Modo, escala = 1, o = {}) => resistenciaEntre(lista, nRedes, a, b, modo, escala, o);
  const mismo = (x: number, y: number) => (x === y || (Number.isFinite(x) && Number.isFinite(y) && Math.abs(x - y) <= 1e-9 * Math.max(1, x)) ? true : false);
  const robusto = mismo(R('quitar'), R('corto')) ? true : 'un semiconductor o un chip entre las dos puntas cambiaría la lectura';
  switch (c.tipo) {
    case 'continuidad': {
      const v = R('quitar');
      return { funcion: 'continuidad', unidad: 'Ω', min: 0, max: MAX_CONTINUIDAD, olVale: false, nominal: 0, valida: v === 0 ? robusto : 'las dos puntas no están unidas en el plan' };
    }
    case 'resistencia': {
      const v = R('quitar');
      if (!Number.isFinite(v) || v === 0) return { funcion: 'ohmios', unidad: 'Ω', min: 0, max: 0, olVale: false, nominal: null, valida: 'no hay una resistencia entre las dos puntas' };
      const lo = R('quitar', 1 - TOL_R);
      const hi = R('quitar', 1 + TOL_R);
      return { funcion: 'ohmios', unidad: 'Ω', min: lo * (1 - MARGEN_R.rel) - MARGEN_R.abs, max: hi * (1 + MARGEN_R.rel) + MARGEN_R.abs, olVale: false, nominal: v, valida: robusto };
    }
    case 'abierto': {
      const ok = R('quitar') === Infinity && R('corto') === Infinity;
      return { funcion: 'ohmios', unidad: 'Ω', min: MIN_ABIERTO, max: Infinity, olVale: true, nominal: null, valida: ok ? true : 'hay un camino de continua entre las dos puntas' };
    }
    case 'diodo': {
      // the diode is the only path between the probes (taking it out leaves them apart, whatever the rest does)
      const diodos = lista.filter((e) => e.tipo === 'NL' && e.redes.length === 2 && ((e.redes[0] === a && e.redes[1] === b) || (e.redes[0] === b && e.redes[1] === a)));
      const sin = diodos.map((e) => e.nombre);
      const ok = diodos.length === 1 && diodos[0]!.redes[0] === a && R('quitar', 1, { sin }) === Infinity && R('corto', 1, { sin }) === Infinity;
      return { funcion: 'diodo', unidad: 'V', min: DIODO.min, max: DIODO.max, olVale: false, nominal: null, valida: ok ? true : 'el diodo no es el único camino entre las puntas, o la roja no está en su ánodo' };
    }
    case 'capacidad': {
      const directos = lista.filter((e) => e.tipo === 'C' && ((e.redes[0] === a && e.redes[1] === b) || (e.redes[0] === b && e.redes[1] === a)));
      const C = directos.reduce((s, e) => s + e.valor, 0);
      const sin = directos.map((e) => e.nombre);
      const otro = R('corto', 1, { cortoC: true, sin });
      const tol = directos.some((e) => e.electrolitico) ? TOL_ELECTROLITICO : TOL_C;
      const ok = directos.length > 0 && otro === Infinity;
      return { funcion: 'capacidad', unidad: 'F', min: C * (1 - tol) * 0.98, max: C * (1 + tol) * 1.02, olVale: false, nominal: C, valida: ok ? true : 'otro camino une las dos puntas y falsearía la capacidad' };
    }
    case 'bobina': {
      const bobinas = lista.filter((e) => e.tipo === 'L' && ((e.redes[0] === a && e.redes[1] === b) || (e.redes[0] === b && e.redes[1] === a)));
      const ok = bobinas.length === 1 && R('corto', 1, { sin: [bobinas[0]!.nombre] }) === Infinity;
      return { funcion: 'ohmios', unidad: 'Ω', min: 0, max: MAX_BOBINA, olVale: false, nominal: null, valida: ok ? true : 'la bobina no es el único camino entre las puntas' };
    }
  }
}

/** Every check of practice n with its expectation. */
export function comprobacionesDe(n: number): { def: ComprobacionDef; esp: Esperado }[] {
  const m = MONTAJE.get(n)!;
  return m.comprobaciones.map((def) => ({ def, esp: esperado(m, def) }));
}

/** The rail checks of a layout: first and last hole of each rail it uses, in continuity. */
export function comprobacionesRiel(rieles: string[]): ComprobacionDef[] {
  return rieles.map((r) => ({
    id: `riel${r}`,
    tipo: 'continuidad' as const,
    roja: `${r}@3`,
    negra: `${r}@61`,
    que: `el carril ${r[1]} ${r[0] === 'L' ? 'izquierdo' : 'derecho'} de punta a punta`,
    siFalla:
      'Si marca más de unos ohmios u OL, ese carril no está unido en toda su longitud en su placa: pruebe por tramos de cinco agujeros para encontrar el corte y, si lo hay, úselo como dos carriles o puentéelo con un cable.',
  }));
}

// ------------------------------------------------------------------ judging a reading

/** A reading of a real meter, reduced to what the checks look at (the real Brymen's or the FNIRSI's multimeter). */
export interface LecturaMedidor {
  pantalla: PantallaReal;
  diodo: boolean;
  continuidad: boolean;
  hold: boolean;
  /** The FNIRSI marks readings around a change of range as not reliable; the Brymen's always are. */
  fiable: boolean;
  /** 2.3.1: why the display is not the live reading (the Brymen in CREST, or in REC showing MAX, MIN or AVG). */
  noEnVivo?: string | null;
}

export type EstadoLectura = 'sin-lectura' | 'funcion' | 'hold' | 'ok' | 'mal';

export interface Juicio {
  estado: EstadoLectura;
  texto: string;
  /** The reading in SI, when there is a number (Infinity for OL). */
  valor: number | null;
}

const FUNCION_TEXTO: Record<Esperado['funcion'], string> = {
  continuidad: 'continuidad (o Ω)',
  ohmios: 'Ω',
  diodo: 'prueba de diodos',
  capacidad: 'capacidad',
};

/** Formats a value with its unit, Spanish style («10,02 kΩ»). */
export function textoValor(v: number, u: string): string {
  if (!Number.isFinite(v)) return 'OL';
  const a = Math.abs(v);
  const pref: [number, string][] = [[1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']];
  const [f, p] = pref.find(([k]) => a >= k) ?? [1e-12, 'p'];
  const x = v / f;
  const t = x >= 100 ? x.toFixed(1) : x >= 10 ? x.toFixed(2) : x.toFixed(3);
  return `${t.replace('.', ',')} ${p}${u}`;
}

/** The expected range in words: «entre 9,4 kΩ y 10,6 kΩ», «OL (o más de 1 MΩ)». */
export function textoEsperado(e: Esperado): string {
  if (e.olVale) return `OL (o más de ${textoValor(e.min, e.unidad)})`;
  if (e.funcion === 'continuidad') return `menos de ${textoValor(e.max, 'Ω')}`;
  if (e.min <= 0) return `menos de ${textoValor(e.max, e.unidad)} (y no OL)`;
  return `entre ${textoValor(e.min, e.unidad)} y ${textoValor(e.max, e.unidad)}`;
}

/** Judges one reading against what a check expects. */
export function juzgar(e: Esperado, l: LecturaMedidor | null): Juicio {
  if (!l) return { estado: 'sin-lectura', texto: 'Esperando una lectura del aparato…', valor: null };
  if (l.hold) return { estado: 'hold', texto: 'El aparato está en HOLD: la pantalla está congelada. Quite el HOLD.', valor: null };
  if (l.noEnVivo) return { estado: 'hold', texto: l.noEnVivo, valor: null };
  if (!l.fiable) return { estado: 'sin-lectura', texto: 'El aparato está cambiando de escala…', valor: null };
  const p = l.pantalla;
  const unidadOk = p.unidad === e.unidad && (e.funcion !== 'diodo' || l.diodo) && (e.funcion === 'diodo' || !l.diodo);
  // (2.5: the safety guard of the real meters, lib/guarda-medidor.ts: current for a voltage, or the other way round)
  const alto = altoPantalla(p.unidad, e.unidad);
  if (alto) return { estado: 'funcion', texto: alto, valor: null };
  if (!unidadOk) return { estado: 'funcion', texto: `Ponga el selector en ${FUNCION_TEXTO[e.funcion]}.`, valor: null };
  if (p.ol) {
    if (e.olVale) return { estado: 'ok', texto: 'OL: no hay camino entre las puntas.', valor: Infinity };
    return { estado: 'mal', texto: 'OL: no hay unión entre las dos puntas.', valor: Infinity };
  }
  if (p.valor === null) return { estado: 'sin-lectura', texto: 'El aparato no muestra un número.', valor: null };
  const v = p.valor;
  const dentro = v >= e.min && v <= e.max;
  return { estado: dentro ? 'ok' : 'mal', texto: `${textoValor(v, e.unidad)}: ${dentro ? 'bien' : `se esperaba ${textoEsperado(e)}`}.`, valor: v };
}

/**
 * Confirms a check after LECTURAS_SEGUIDAS readings in a row with the same verdict (ok or wrong): a reading taken
 * while a probe was still moving does not decide. Each new packet is one reading (`id`: the packet count).
 */
export class Confirmador {
  private ultimo = -1;
  private racha: { estado: EstadoLectura; n: number } = { estado: 'sin-lectura', n: 0 };
  decidido: 'ok' | 'mal' | null = null;
  readonly seguidas: number;
  constructor(seguidas = LECTURAS_SEGUIDAS) {
    this.seguidas = seguidas;
  }
  /** Feeds one judged reading (`id` increases with each packet); returns the decision, if any. */
  anotar(id: number, j: Juicio): 'ok' | 'mal' | null {
    if (id === this.ultimo) return this.decidido;
    this.ultimo = id;
    if (j.estado !== 'ok' && j.estado !== 'mal') {
      this.racha = { estado: j.estado, n: 0 };
      return this.decidido;
    }
    this.racha = this.racha.estado === j.estado ? { estado: j.estado, n: this.racha.n + 1 } : { estado: j.estado, n: 1 };
    if (this.racha.n >= this.seguidas) this.decidido = j.estado;
    else if (this.decidido && this.decidido !== j.estado) this.decidido = null;
    return this.decidido;
  }
  reiniciar() {
    this.ultimo = -1;
    this.racha = { estado: 'sin-lectura', n: 0 };
    this.decidido = null;
  }
}

// ------------------------------------------------------------------ after power: a DC voltage

/** A DC voltage reading from a real meter (null when it is not one). */
export function voltiosCC(l: LecturaMedidor | null): { v: number | null; texto: string } {
  if (!l) return { v: null, texto: 'Esperando una lectura del aparato…' };
  if (l.hold) return { v: null, texto: 'El aparato está en HOLD: quítelo.' };
  if (l.noEnVivo) return { v: null, texto: l.noEnVivo };
  if (!l.fiable) return { v: null, texto: 'El aparato está cambiando de escala…' };
  const p = l.pantalla;
  if (p.unidad !== 'V' || p.ac || l.diodo) return { v: null, texto: 'Ponga el selector en V⎓ (tensión continua).' };
  if (p.ol || p.valor === null) return { v: null, texto: 'OL: cambie de escala o revise las puntas.' };
  return { v: p.valor, texto: textoValor(p.valor, 'V') };
}
