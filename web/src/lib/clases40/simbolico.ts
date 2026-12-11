// 4.0 (master classes): the symbolic check of a step of a guided derivation (CONTRATO_CLASES.md §3.4). Two
// expressions are equivalent when they agree at many random points of the variables' physical domains (a fixed seed
// per step, so every device and the compiler see the same points), after a dimensional check; a wrong answer is
// diagnosed in a fixed order — a typical wrong form of the class file, the sign, a variable left out that amounts to a
// limit (r_o → ∞), a constant factor — so that the explanation says what is wrong, not only that it is.
//
// The relations a derivation gives (`relaciones`: v_be = v_i from an earlier step, g_m = I_C/V_T from the title) bind
// variables: at every point a bound variable is not drawn but computed from its relation, so −g_m·v_i·(R_C ∥ r_o) and
// −g_m·v_be·(R_C ∥ r_o) agree, and a bound variable is never «sobra». The same rules are in the compiler's twin,
// contenido/clases40_expr.py. Pure.

import {
  MAX_LONGITUD,
  analizar,
  claveNombre,
  dimensionDe,
  dimensionDeUnidad,
  ErrorDimension,
  ErrorExpresion,
  escribir,
  evaluar,
  mismaDimension,
  quitarIzquierda,
  textoDimension,
  variablesDe,
  type Dimension,
  type Entorno,
  type Nodo,
} from './expresion.ts';

export interface DominioVariable {
  /** Symbol in the text markup («g_{m}»). */
  sim?: string;
  nombre?: string;
  /** SI unit ('' dimensionless). */
  unidad: string;
  min: number;
  max: number;
  /** log: sampled uniformly in its logarithm (min > 0). */
  escala?: 'lin' | 'log';
  /** Other names the learner may use. */
  alias?: string[];
}

export type Limite = 'infinito' | 'cero';

export interface ErrorTipico {
  expr: string;
  titulo?: string;
  explicacion: string;
  /** Id of the course's misconception catalogue. */
  error?: string;
}

export interface PasoSimbolico {
  /** Seed of the points (the step's id; an exam part's id). */
  id: string;
  pide?: string;
  unidad?: string;
  esperada: string;
  equivalentes?: string[];
  /** The form «equivale a …» shows when right (default the first equivalent, or the expected one). */
  muestra?: string;
  errores?: ErrorTipico[];
  limite?: Record<string, Limite>;
  /** Given relations: a variable → the expression it equals (computed at every point, never drawn). */
  relaciones?: Record<string, string>;
}

export { MAX_LONGITUD };

export const PUNTOS = 48;
export const MINIMO_PUNTOS = 16;
export const TOLERANCIA = 1e-7;
const GRANDE = 1e9;

/** A deterministic generator in [0, 1) from a string (FNV-1a for the seed, then mulberry32). */
export function azar(semilla: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < semilla.length; i++) {
    h ^= semilla.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The variables by comparison key (their aliases too) → the declared name. */
export function tablaNombres(vars: Record<string, DominioVariable>): Map<string, string> {
  const m = new Map<string, string>();
  for (const [n, d] of Object.entries(vars)) {
    m.set(claveNombre(n), n);
    for (const a of d.alias ?? []) m.set(claveNombre(a), n);
  }
  return m;
}

/** Rewrites the names of an expression to the declared ones (aliases resolved); unknown names are listed. */
function resolver(n: Nodo, tabla: Map<string, string>, desconocidos: Set<string>): Nodo {
  const r = (x: Nodo): Nodo => resolver(x, tabla, desconocidos);
  switch (n.t) {
    case 'var': {
      const d = tabla.get(n.n);
      if (!d) {
        desconocidos.add(n.n);
        return n;
      }
      return { t: 'var', n: d };
    }
    case 'num':
    case 'pi':
      return n;
    case 'neg':
      return { t: 'neg', a: r(n.a) };
    case 'fn':
      return { t: 'fn', f: n.f, a: r(n.a) };
    default:
      return { t: n.t, a: r(n.a), b: r(n.b) };
  }
}

export interface Lectura {
  nodo: Nodo;
  /** Declared names it uses. */
  usa: Set<string>;
}

/** Reads an expression against the step's variables; throws ErrorExpresion (unknown names included). */
export function leer(entrada: string, vars: Record<string, DominioVariable>, pide?: string): Lectura {
  const derecha = quitarIzquierda(entrada, pide);
  let crudo: Nodo;
  try {
    crudo = analizar(derecha);
  } catch (e) {
    // (a position in what the learner wrote, «v_o =» included)
    if (e instanceof ErrorExpresion && e.pos >= 0) e.pos += entrada.length - derecha.length;
    throw e;
  }
  const desconocidos = new Set<string>();
  const nodo = resolver(crudo, tablaNombres(vars), desconocidos);
  if (desconocidos.size) {
    const lista = Object.keys(vars).join(', ');
    const [x] = [...desconocidos];
    throw new ErrorExpresion(`No conozco «${x}»: use ${lista}.`);
  }
  return { nodo, usa: variablesDe(nodo) };
}

/** Whether a variable's domain is two finite numbers (a published file with «1e-16» as text is not). */
export function dominioNumerico(d: Pick<DominioVariable, 'min' | 'max'>): boolean {
  return typeof d.min === 'number' && typeof d.max === 'number' && Number.isFinite(d.min) && Number.isFinite(d.max);
}

/** The dimension of every declared variable (throws on an unknown unit: a fault of the class file). */
export function dimensiones(vars: Record<string, DominioVariable>): Record<string, Dimension> {
  const r: Record<string, Dimension> = {};
  for (const [n, d] of Object.entries(vars)) {
    const x = dimensionDeUnidad(d.unidad);
    if (!x) throw new Error(`unidad desconocida «${d.unidad}» de ${n}`);
    r[n] = x;
  }
  return r;
}

export type OrdenRelaciones = [string, Nodo][];

/**
 * The relations of a step in an order where each uses only the variables drawn or computed before it. Throws Error (in
 * Spanish, a fault of the class file) on an unknown variable, an expression that cannot be read or a cycle.
 */
export function ordenRelaciones(rel: Record<string, string> | undefined, vars: Record<string, DominioVariable>): OrdenRelaciones {
  const r = rel ?? {};
  const nodos = new Map<string, Nodo>();
  for (const [v, e] of Object.entries(r)) {
    if (!vars[v]) throw new Error(`relaciones: «${v}» no está en variables`);
    try {
      nodos.set(v, leer(e, vars).nodo);
    } catch (x) {
      throw new Error(`relaciones: «${v} = ${e}»: ${(x as Error).message}`);
    }
  }
  const out: OrdenRelaciones = [];
  const hechos = new Set<string>();
  let pendientes = [...nodos.keys()].sort();
  while (pendientes.length) {
    const listos = pendientes.filter((v) => [...variablesDe(nodos.get(v)!)].every((u) => !nodos.has(u) || hechos.has(u)));
    if (!listos.length) throw new Error(`relaciones: hay un ciclo entre ${pendientes.join(', ')}`);
    for (const v of listos) {
      out.push([v, nodos.get(v)!]);
      hechos.add(v);
    }
    pendientes = pendientes.filter((v) => !hechos.has(v));
  }
  return out;
}

/** The variables an expression depends on once each bound variable is replaced by its relation. */
export function variablesEfectivas(usa: Iterable<string>, orden: OrdenRelaciones): Set<string> {
  const rel = new Map(orden);
  const out = new Set<string>();
  const pila = [...usa];
  const vistos = new Set<string>();
  while (pila.length) {
    const v = pila.pop()!;
    if (vistos.has(v)) continue;
    vistos.add(v);
    const n = rel.get(v);
    if (n) pila.push(...variablesDe(n));
    else out.add(v);
  }
  return out;
}

/** The variables a relation binds: the bound ones and those their relations use. */
export function variablesLigadas(orden: OrdenRelaciones): Set<string> {
  const out = new Set<string>();
  for (const [v, n] of orden) {
    out.add(v);
    for (const u of variablesDe(n)) out.add(u);
  }
  return out;
}

/** The sample points of a step (the limits applied, then the relations computed). */
export function puntos(vars: Record<string, DominioVariable>, semilla: string, limite: Record<string, Limite> = {}, n = PUNTOS, relaciones: OrdenRelaciones = []): Entorno[] {
  const u = azar(semilla);
  const out: Entorno[] = [];
  const nombres = Object.keys(vars).sort();
  for (let k = 0; k < n; k++) {
    const e: Entorno = {};
    for (const v of nombres) {
      const d = vars[v]!;
      const x = u();
      if (limite[v] === 'infinito') e[v] = Math.max(Math.abs(d.max), Math.abs(d.min), 1) * GRANDE * (1 + x);
      else if (limite[v] === 'cero') e[v] = (Math.min(Math.abs(d.min) || 1, Math.abs(d.max) || 1) / GRANDE) * (1 + x);
      else if (d.escala === 'log') e[v] = Math.exp(Math.log(d.min) + x * (Math.log(d.max) - Math.log(d.min)));
      else e[v] = d.min + x * (d.max - d.min);
    }
    // (a bound variable: computed, after every drawn one, in the relations' order)
    for (const [v, nodo] of relaciones) e[v] = evaluar(nodo, e);
    out.push(e);
  }
  return out;
}

export interface Comparacion {
  equivalentes: boolean;
  /** Points where the reference is finite. */
  validos: number;
  /** A point where they differ (for the hint «con … la suya da …»). */
  ejemplo?: { punto: Entorno; suya: number; esperada: number };
}

/** Whether `a` equals the reference `ref` at the points (relative tolerance on the reference's scale). */
export function comparar(a: Nodo, ref: Nodo, pts: Entorno[], tol = TOLERANCIA): Comparacion {
  const vr = pts.map((p) => evaluar(ref, p));
  const finitos = vr.filter((x) => Number.isFinite(x)).map(Math.abs).sort((x, y) => x - y);
  const escala = finitos.length ? finitos[Math.floor(finitos.length / 2)]! : 1;
  let validos = 0;
  for (let k = 0; k < pts.length; k++) {
    const r = vr[k]!;
    if (!Number.isFinite(r)) continue;
    validos++;
    const x = evaluar(a, pts[k]!);
    const lim = tol * Math.max(Math.abs(r), Math.abs(x), escala * 1e-6, 1e-300);
    if (!Number.isFinite(x) || Math.abs(x - r) > lim) return { equivalentes: false, validos, ejemplo: { punto: pts[k]!, suya: x, esperada: r } };
  }
  return { equivalentes: validos >= MINIMO_PUNTOS, validos };
}

export type Veredicto = (
  | { tipo: 'bien'; forma: string }
  | { tipo: 'sintaxis'; mensaje: string; pos: number }
  | { tipo: 'dimension'; mensaje: string }
  | { tipo: 'tipico'; indice: number; titulo?: string; explicacion: string; error?: string }
  | { tipo: 'signo'; mensaje: string }
  | { tipo: 'falta'; variable: string; limite: Limite; mensaje: string }
  | { tipo: 'sobra'; variable: string; mensaje: string }
  | { tipo: 'factor'; factor: number; mensaje: string }
  | { tipo: 'distinta'; mensaje: string; ejemplo?: Comparacion['ejemplo']; variables?: string[] }
  // (the bare name of a variable a relation binds, given as the answer the relation defines: not an answer at all)
  | { tipo: 'circular'; variable: string; mensaje: string }
  // (the class file's step cannot be checked: never the learner's fault)
  | { tipo: 'interno'; mensaje: string }
) & {
  /** How the learner's expression was read, written for people («−g_{m}·v_{be}·(R_{C} ∥ r_{o})»). */
  leida?: string;
};

/**
 * Whether a verdict counts as a wrong answer (first try, XP, mastery). A form that cannot be read, a verdict that is
 * only a heuristic about which variables appear («sobra») and a fault of the class file do not: a form rejected that
 * way might still be right, and that must never cost the learner anything.
 */
export function penaliza(v: Veredicto): boolean {
  return v.tipo !== 'sintaxis' && v.tipo !== 'sobra' && v.tipo !== 'interno' && v.tipo !== 'circular' && v.tipo !== 'bien';
}

/** The declared name of the variable a step asks for (its `pide`, aliases resolved), or null when it is not one. */
export function variablePedida(paso: Pick<PasoSimbolico, 'pide'>, vars: Record<string, DominioVariable>): string | null {
  if (!paso.pide) return null;
  return tablaNombres(vars).get(claveNombre(paso.pide)) ?? null;
}

/**
 * The relations the checker binds in a step: every one but the relation of the variable the step asks for (second
 * review of 4.0: with g_m = I_C/V_T bound, the step «escriba g_m» took the bare «g_m» as right). The compiler refuses
 * such a relation; this keeps an older class file from giving the answer away.
 */
export function relacionesDelPaso(paso: PasoSimbolico, vars: Record<string, DominioVariable>): Record<string, string> | undefined {
  const pedida = variablePedida(paso, vars);
  if (!paso.relaciones || !pedida || !(pedida in paso.relaciones)) return paso.relaciones;
  const r = { ...paso.relaciones };
  delete r[pedida];
  return r;
}

const simDe = (vars: Record<string, DominioVariable>) => (n: string) => vars[n]?.sim ?? n;

/** «2», «1/2», «π», «−1»… for a constant factor; null when it is not a simple one. */
export function factorSencillo(k: number): string | null {
  const signo = k < 0 ? '−' : '';
  const a = Math.abs(k);
  for (let d = 1; d <= 12; d++) {
    const nn = a * d;
    if (Math.abs(nn - Math.round(nn)) < 1e-7 * Math.max(1, nn) && Math.round(nn) <= 100) return `${signo}${Math.round(nn)}${d > 1 ? `/${d}` : ''}`;
  }
  for (const [v, s] of [[Math.PI, 'π'], [2 * Math.PI, '2π'], [Math.SQRT2, '√2'], [1 / Math.PI, '1/π'], [1 / (2 * Math.PI), '1/(2π)'], [Math.SQRT1_2, '1/√2']] as const)
    if (Math.abs(a - v) < 1e-7 * v) return `${signo}${s}`;
  return null;
}

function mensajeDimension(e: unknown): string {
  return e instanceof ErrorDimension ? e.message : 'No cuadran las unidades.';
}

/** The form «equivale a …» shows: `muestra`, else the first equivalent, else the expected — not the one the learner wrote. */
function formaMostrada(paso: PasoSimbolico, vars: Record<string, DominioVariable>, sim: (n: string) => string, leida: string): string {
  const formas = [paso.muestra, ...(paso.equivalentes ?? []), paso.esperada].filter((x): x is string => !!x);
  const escritas: string[] = [];
  for (const f of formas) {
    try {
      const w = escribir(leer(f, vars).nodo, sim);
      if (!escritas.includes(w)) escritas.push(w);
    } catch {
      // (a form the compiler would have refused)
    }
  }
  return escritas.find((w) => w !== leida) ?? escritas[0] ?? leida;
}

/**
 * The verdict on what the learner wrote for a step: right (and which accepted form), or what is wrong, in the order
 * of the contract (§3.4 point 4). Every verdict but a syntax error says how the expression was read (`leida`).
 */
export function comprobarPaso(entrada: string, paso: PasoSimbolico, vars: Record<string, DominioVariable>): Veredicto {
  let suya: Lectura;
  try {
    suya = leer(entrada, vars, paso.pide);
  } catch (e) {
    if (e instanceof ErrorExpresion) return { tipo: 'sintaxis', mensaje: e.message, pos: e.pos };
    throw e;
  }
  const sim = simDe(vars);
  let dims: Record<string, Dimension>;
  let esperada: Nodo;
  let dimEsperada: Dimension;
  let orden: OrdenRelaciones;
  try {
    if (!Object.values(vars).every(dominioNumerico)) throw new Error('dominio');
    dims = dimensiones(vars);
    esperada = leer(paso.esperada, vars).nodo;
    dimEsperada = dimensionDe(esperada, dims);
    orden = ordenRelaciones(relacionesDelPaso(paso, vars), vars);
  } catch {
    return { tipo: 'interno', mensaje: 'Este paso de la clase no se puede comprobar ahora (su fichero tiene un fallo): siga con las pistas o la solución.' };
  }
  const leida = escribir(suya.nodo, sim);
  try {
    const d = dimensionDe(suya.nodo, dims);
    if (!mismaDimension(d, dimEsperada)) {
      const que = paso.pide ? `${vars[paso.pide]?.sim ?? paso.pide} ` : 'el resultado ';
      return { tipo: 'dimension', mensaje: `Su expresión da ${textoDimension(d)} y ${que}es ${textoDimension(dimEsperada)}: revise las unidades.`, leida };
    }
  } catch (e) {
    return { tipo: 'dimension', mensaje: mensajeDimension(e), leida };
  }
  const pts = puntos(vars, paso.id, paso.limite ?? {}, PUNTOS, orden);
  const c = comparar(suya.nodo, esperada, pts);
  // (the bare name of what the step asks for, or of a bound variable equal to the expected form: the relation
  // answers, not the learner)
  const pedida = variablePedida(paso, vars);
  if (suya.nodo.t === 'var' && (suya.nodo.n === pedida || (c.equivalentes && orden.some(([v]) => v === (suya.nodo as { n: string }).n)))) {
    const s = sim(suya.nodo.n);
    return { tipo: 'circular', variable: suya.nodo.n, mensaje: `Ha escrito solo ${s}: eso es lo que hay que hallar. Escríbalo en función de las demás variables.`, leida };
  }
  if (c.equivalentes) return { tipo: 'bien', forma: formaMostrada(paso, vars, sim, leida), leida };
  // a typical wrong form of the class file
  for (const [i, t] of (paso.errores ?? []).entries()) {
    let nodo: Nodo;
    try {
      nodo = leer(t.expr, vars).nodo;
    } catch {
      continue;
    }
    if (comparar(suya.nodo, nodo, pts).equivalentes) return { tipo: 'tipico', indice: i, titulo: t.titulo, explicacion: t.explicacion, error: t.error, leida };
  }
  // the sign
  if (comparar(suya.nodo, { t: 'neg', a: esperada }, pts).equivalentes) return { tipo: 'signo', mensaje: 'Está bien salvo el signo: piense en qué sentido va la corriente y qué le hace a la tensión.', leida };
  // (what each expression depends on once the relations are applied)
  const usaEsperada = variablesEfectivas(variablesDe(esperada), orden);
  const usaSuya = variablesEfectivas(suya.usa, orden);
  const ligadas = variablesLigadas(orden);
  // a variable left out that amounts to a limit of the expected form
  for (const v of [...usaEsperada].sort()) {
    if (usaSuya.has(v) || paso.limite?.[v]) continue;
    for (const lim of ['infinito', 'cero'] as const) {
      const p2 = puntos(vars, paso.id, { ...(paso.limite ?? {}), [v]: lim }, PUNTOS, orden);
      if (comparar(suya.nodo, esperada, p2, 1e-5).equivalentes) {
        const s = sim(v);
        return {
          tipo: 'falta',
          variable: v,
          limite: lim,
          mensaje: `Falta ${s}: su expresión equivale a suponer ${s} ${lim === 'infinito' ? '→ ∞' : '→ 0'}. Esa aproximación hay que decirla (y comprobarla), o dejar ${s} en la expresión.`,
          leida,
        };
      }
    }
  }
  // a variable the result does not depend on (never one a relation binds: it may stand for another)
  for (const v of [...usaSuya].sort()) {
    if (!usaEsperada.has(v) && !ligadas.has(v)) return { tipo: 'sobra', variable: v, mensaje: `Sobra ${sim(v)}: el resultado no depende de ${sim(v)}.`, leida };
  }
  // a constant factor
  const cocientes = pts
    .map((p) => evaluar(suya.nodo, p) / evaluar(esperada, p))
    .filter((x) => Number.isFinite(x) && x !== 0);
  if (cocientes.length >= MINIMO_PUNTOS) {
    const k = cocientes[0]!;
    if (cocientes.every((x) => Math.abs(x - k) <= 1e-7 * Math.abs(k))) {
      const f = factorSencillo(k);
      return { tipo: 'factor', factor: k, mensaje: f ? `Su expresión es ${f} veces la correcta: revise los factores constantes.` : 'Su expresión es proporcional a la correcta, con otro factor constante: revise los factores.', leida };
    }
  }
  const variables = [...new Set([...variablesDe(esperada), ...suya.usa])].sort();
  return { tipo: 'distinta', mensaje: 'No es equivalente a la correcta.', ejemplo: c.ejemplo, variables, leida };
}

/**
 * The hint with numbers of a «distinta» verdict: at one of the points, what theirs gives and what it should — naming
 * only the variables of the expected form and of the learner's (not every variable of the derivation).
 */
export function pistaNumerica(v: Extract<Veredicto, { tipo: 'distinta' }>, vars: Record<string, DominioVariable>, fmt: (x: number, unidad: string) => string): string | null {
  const e = v.ejemplo;
  if (!e) return null;
  const nombres = v.variables ?? Object.keys(e.punto);
  const partes = nombres
    .filter((n) => vars[n] && e.punto[n] !== undefined)
    .map((n) => `${vars[n]!.sim ?? n} = ${fmt(e.punto[n]!, vars[n]!.unidad)}`);
  if (!partes.length) return null;
  return `Con ${partes.join(', ')}, la suya da ${Number.isFinite(e.suya) ? fmt(e.suya, '') : 'un valor imposible'} y debería dar ${fmt(e.esperada, '')}.`;
}

/** Whether a value lies inside a declared domain (a relative slack of 1e-9 for rounding). */
export function dentroDominio(x: number, d: Pick<DominioVariable, 'min' | 'max'>): boolean {
  const h = 1e-9 * Math.max(Math.abs(d.min), Math.abs(d.max));
  return x >= d.min - h && x <= d.max + h;
}

export interface ProblemaPaso {
  mensaje: string;
}

/** The narrowest domain a variable may have: a factor 2 on a log scale, a tenth of its size on a linear one. */
export function dominioEstrecho(d: Pick<DominioVariable, 'min' | 'max' | 'escala'>): boolean {
  if (d.escala === 'log') return !(d.min > 0 && d.max / d.min >= 2 - 1e-12);
  return !(d.max - d.min >= 0.1 * Math.max(Math.abs(d.min), Math.abs(d.max)) - 1e-15);
}

/**
 * What the compiler checks of a step (also run by the unit tests on every compiled class): everything parses, the
 * domains are wide enough to tell expressions apart, the relations are coherent (known variables, no cycle, the bound
 * variable's unit, finite values inside the bound variable's own domain, no limit on a bound variable, no relation on
 * what the step asks for, an expected form that is not just a bound variable), the expected form and every equivalent agree and
 * have one dimension, no typical wrong form is accepted, they are told apart, and the domains leave enough finite
 * points.
 */
export function revisarPaso(paso: PasoSimbolico, vars: Record<string, DominioVariable>): ProblemaPaso[] {
  const out: ProblemaPaso[] = [];
  const err = (m: string) => out.push({ mensaje: m });
  let dims: Record<string, Dimension>;
  try {
    dims = dimensiones(vars);
  } catch (e) {
    err(String((e as Error).message));
    return out;
  }
  // (numbers only, as the compiler's twin: a domain written as text — «1e-16» from an old file — is the file's fault,
  // never compared as text; app40e, arreglo 1)
  const sinNumero = Object.entries(vars).filter(([, d]) => !dominioNumerico(d));
  if (sinNumero.length) {
    for (const [n] of sinNumero) err(`${n}: faltan min y max numéricos`);
    return out;
  }
  for (const [n, d] of Object.entries(vars)) {
    if (!(d.max > d.min)) err(`${n}: max debe ser mayor que min`);
    else if (d.escala === 'log' && !(d.min > 0)) err(`${n}: escala log pide min > 0`);
    else if (dominioEstrecho(d))
      err(`${n}: el dominio de ${d.min} a ${d.max} es demasiado estrecho para distinguir expresiones (pida al menos un factor 2 entre max y min con escala log, o una anchura del 10 %)`);
  }
  // (app40g, point 5: as the compiler's twin, every domain is said and then the check stops — points drawn from a
  // domain that is wrong would only add errors that are not the file's; both give the same list)
  if (out.length) return out;
  let orden: OrdenRelaciones = [];
  try {
    orden = ordenRelaciones(paso.relaciones, vars);
  } catch (e) {
    err((e as Error).message);
  }
  for (const [v, nodo] of orden) {
    try {
      const dv = dims[v]!;
      const de = dimensionDe(nodo, dims);
      if (!mismaDimension(dv, de)) err(`relaciones: «${v} = ${paso.relaciones![v]}» da ${textoDimension(de)} y ${v} es ${textoDimension(dv)}`);
    } catch (e) {
      err(`relaciones: «${v} = ${paso.relaciones![v]}»: ${mensajeDimension(e)}`);
    }
    if (paso.limite?.[v]) err(`relaciones: ${v} está ligada y no puede llevar limite`);
  }
  // (second review of 4.0) a relation must not give the step's answer away
  const pedida = variablePedida(paso, vars);
  if (pedida && paso.relaciones && pedida in paso.relaciones)
    err(`relaciones: «${pedida} = ${paso.relaciones[pedida]}» liga lo que este paso pide (${pedida}): escribir solo ${pedida} se daría por bueno. Quite esa relación de este paso (póngala en los pasos que la usan)`);
  const lee = (s: string, que: string): Nodo | null => {
    try {
      return leer(s, vars).nodo;
    } catch (e) {
      err(`${que} «${s}»: ${(e as Error).message}`);
      return null;
    }
  };
  const esperada = lee(paso.esperada, 'esperada');
  if (!esperada) return out;
  let dimE: Dimension | null = null;
  try {
    dimE = dimensionDe(esperada, dims);
  } catch (e) {
    err(`esperada: ${mensajeDimension(e)}`);
  }
  if (dimE && paso.unidad !== undefined) {
    const du = dimensionDeUnidad(paso.unidad);
    if (!du) err(`unidad desconocida «${paso.unidad}»`);
    else if (!mismaDimension(du, dimE)) err(`la esperada da ${textoDimension(dimE)}, no ${paso.unidad}`);
  }
  const pts = puntos(vars, paso.id, paso.limite ?? {}, PUNTOS, orden);
  const limitadas = new Set(Object.keys(paso.limite ?? {}));
  for (const [v, nodo] of orden) {
    const finitos = pts.filter((p) => Number.isFinite(p[v])).length;
    if (finitos < MINIMO_PUNTOS) err(`relaciones: ${v} solo es finita en ${finitos} de ${PUNTOS} puntos: revise la relación y los dominios`);
    // a bound variable takes values inside its own declared domain (else the relation stands for a limit or a wrong
    // scale: v_be = 1000·v_i, r_o = R_C·10⁹), unless it depends on a variable taken to a limit
    if ([...variablesEfectivas(variablesDe(nodo), orden)].some((u) => limitadas.has(u))) continue;
    const d = vars[v]!;
    const fuera = pts.find((p) => Number.isFinite(p[v]) && !dentroDominio(p[v]!, d));
    if (fuera) err(`relaciones: «${v} = ${paso.relaciones![v]}» da ${v} = ${Number(fuera[v]!.toPrecision(4))}, fuera de su dominio (${d.min} a ${d.max}): ajuste la relación o el dominio de ${v}`);
  }
  const c0 = comparar(esperada, esperada, pts);
  if (c0.validos < MINIMO_PUNTOS) err(`la esperada solo es finita en ${c0.validos} de ${PUNTOS} puntos: revise los dominios`);
  for (const [v] of orden)
    if (comparar({ t: 'var', n: v }, esperada, pts).equivalentes) err(`la esperada equivale a ${v}, que una relación liga: escribir solo ${v} se daría por bueno (quite la relación de ${v} de este paso)`);
  for (const q of paso.equivalentes ?? []) {
    const n = lee(q, 'equivalente');
    if (!n) continue;
    if (!comparar(n, esperada, pts).equivalentes) err(`la equivalente «${q}» no es equivalente a la esperada`);
    try {
      if (dimE && !mismaDimension(dimensionDe(n, dims), dimE)) err(`la equivalente «${q}» tiene otra dimensión`);
    } catch (e) {
      err(`equivalente «${q}»: ${mensajeDimension(e)}`);
    }
  }
  const tipicos: Nodo[] = [];
  for (const t of paso.errores ?? []) {
    const n = lee(t.expr, 'error típico');
    if (!n) continue;
    if (comparar(n, esperada, pts).equivalentes) err(`el error típico «${t.expr}» es equivalente a la esperada: se daría por bueno`);
    for (const [k, o] of tipicos.entries()) if (comparar(n, o, pts).equivalentes) err(`el error típico «${t.expr}» es el mismo que el ${k + 1}.º`);
    tipicos.push(n);
    // (app40e, arreglo 4) comprobarPaso checks the units BEFORE the typical forms (§3.4: point 2, then point 4): a
    // typical form of another dimension, or whose units do not add up, would always be answered «dimension» and its
    // explanation never shown — refused here and in the compiler's twin (clases40_expr.py revisar_paso) alike
    try {
      const dt = dimensionDe(n, dims);
      if (dimE && !mismaDimension(dt, dimE))
        err(`el error típico «${t.expr}» da ${textoDimension(dt)} y la esperada ${textoDimension(dimE)}: la app lo contesta antes por las unidades y nunca enseñaría su explicación (quítelo: la comprobación de unidades ya lo explica)`);
    } catch (e) {
      err(`el error típico «${t.expr}» no cuadra en unidades (${mensajeDimension(e)}): la app lo contesta antes por las unidades y nunca enseñaría su explicación (quítelo: la comprobación de unidades ya lo explica)`);
    }
    if (!t.explicacion?.trim()) err(`el error típico «${t.expr}» no tiene explicación`);
  }
  if (paso.limite) for (const v of Object.keys(paso.limite)) if (!vars[v]) err(`limite: ${v} no está en variables`);
  return out;
}
