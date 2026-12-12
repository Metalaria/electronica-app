// 4.0 (app40b, owner's point 5): measurement uncertainty — every bench result as value ± U and the verdict «¿La
// diferencia es real?» against the model or the simulation. It follows the book's GUM section (cap47, label
// sec-new-47-gum, printed 48.4, «Evaluar la incertidumbre: el método de la GUM») and its notation:
//   - the model of the measurement Y = f(X₁, X₂, …), corrections included even when they are zero;
//   - each input as a value and its standard uncertainty u(xᵢ): type A from repeated readings (s/√n, ν = n − 1),
//     type B from anything else (a limit ±a with no preference inside: a/√3; with the centre more likely: a/√6; a
//     certificate's U with its k: U/k; a digital resolution δr not already in the specification: δr/(2·√3)), with
//     ν = ∞ for a type B with sure limits;
//   - u_c²(y) = Σ (cᵢ·u(xᵢ))², cᵢ = ∂f/∂xᵢ, plus 2·cᵢ·cⱼ·u(xᵢ, xⱼ) for correlated inputs (two readings on the same
//     instrument and range: «su error de ganancia se cancela casi entero»);
//   - ν_ef by Welch–Satterthwaite, rounded down; k the t of Student for ν_ef and 95,45 % (estadistica.ts); U = k·u_c;
//   - the result with U rounded to two significant figures and the value at the same position.
// Several terms of one input (its scatter and its specification) are separate rows of the balance, each with the
// input's sensitivity, as the book's table does. Pure: runs in Node.
//
// The instruments' terms (lecturaMultimetro, lecturaCanal, factorCanales) say in comments and in `fuente` which data
// each one uses: the makers' accuracy tables the app already has (componentes/instrumentos/motor/dmm.ts, from the
// Brymen's and the FNIRSI's manuals), the learner's bench profile (lib/perfil30: what his notebook taught), and the
// author's figures of appendix M (web/public/libro/banco-referencia.json, one unit of each instrument).

import { BM_FUNCIONES, FN_FUNCIONES, rangosCorriente, rangosCorrienteFn, type Rango } from '../../../componentes/instrumentos/motor/dmm.ts';
import { CUENTAS_POR_DIVISION } from '../../fnirsi-real/osciloscopio.ts';
import { corregirAprendido, type CorreccionAprendida, type FuncionAprendida, type PerfilAprendido } from '../../perfil30/aprendizaje.ts';
import { numeroCelda, siCifra, type BancoReferencia } from '../../banco24/referencia.ts';
import { cuantil, desviacionTipica, factorCobertura, media, normalDe } from './estadistica.ts';
import { generador, semillaDe } from '../../leccion12/azar.ts';
import { compilarLigero, type ModeloLigero, type Valores } from './modelo.ts';
import type { Variacion } from './diseno.ts';

// ------------------------------------------------------------------ terms and inputs

export type Evaluacion = 'A' | 'B';

/** One row of the balance: a contribution to an input's standard uncertainty. */
export interface Termino {
  id: string;
  /** What it is, for the table («Dispersión de las lecturas», «Especificación del Brymen, escala de 5 V»). */
  que: string;
  /** How u was obtained, in the book's words («A: s/√5», «B: rectangular, a = 0,0801 mV»). */
  como: string;
  /** The data it rests on (which table, which entry of the profile, which figure of banco-referencia.json). */
  fuente: string;
  evaluacion: Evaluacion;
  /** u(xᵢ) of this term, in the input's unit (≥ 0). */
  u: number;
  /** Degrees of freedom νᵢ (Infinity for a type B with sure limits). */
  nu: number;
  /**
   * Terms of different inputs with the same key are fully correlated (r = 1): the proportional part of one
   * instrument's specification on one range, read twice (the book: «al medir el cociente de dos tensiones parecidas con
   * el mismo multímetro, su error de ganancia se cancela casi entero»).
   */
  correlado?: string;
}

export interface Entrada {
  id: string;
  /** «V₁ (entrada)», for the table. */
  nombre: string;
  /** The input's value (best estimate, corrections applied), SI. */
  valor: number;
  unidad: string;
  terminos: Termino[];
  /** What could not be quantified (said with the result, never filled in). */
  avisos?: string[];
}

const RAIZ3 = Math.sqrt(3);
const RAIZ6 = Math.sqrt(6);

/** Type A: n repeated readings → the mean and u = s/√n with ν = n − 1 (null with fewer than two). */
export function tipoA(id: string, que: string, fuente: string, lecturas: readonly number[]): { media: number; termino: Termino } | null {
  const xs = lecturas.filter(Number.isFinite);
  if (xs.length < 2) return null;
  const s = desviacionTipica(xs);
  const n = xs.length;
  return { media: media(xs), termino: { id, que, como: `A: s/√${n}`, fuente, evaluacion: 'A', u: s / Math.sqrt(n), nu: n - 1 } };
}

/** Type B: limits ±a with no preference inside (a specification, a tolerance): u = a/√3. */
export function rectangular(id: string, que: string, fuente: string, a: number, unidad = '', correlado?: string): Termino {
  return { id, que, como: `B: rectangular, a = ${cifrasES(Math.abs(a), 3)}${unidad ? ` ${unidad}` : ''}`, fuente, evaluacion: 'B', u: Math.abs(a) / RAIZ3, nu: Infinity, ...(correlado ? { correlado } : {}) };
}

/** Type B: limits ±a with the centre more likely: u = a/√6. */
export function triangular(id: string, que: string, fuente: string, a: number, unidad = ''): Termino {
  return { id, que, como: `B: triangular, a = ${cifrasES(Math.abs(a), 3)}${unidad ? ` ${unidad}` : ''}`, fuente, evaluacion: 'B', u: Math.abs(a) / RAIZ6, nu: Infinity };
}

/** Type B: a certificate's U with its coverage factor k: u = U/k. */
export function certificado(id: string, que: string, fuente: string, U: number, k: number): Termino {
  return { id, que, como: `B: U/k = ${cifrasES(U, 3)}/${cifrasES(k, 3)}`, fuente, evaluacion: 'B', u: Math.abs(U / k), nu: Infinity };
}

/** Type B: the resolution δr of a digital reading, when it is not already in the specification: u = δr/(2·√3). */
export function resolucion(id: string, que: string, fuente: string, dr: number, unidad = ''): Termino {
  return { id, que, como: `B: resolución δr = ${cifrasES(Math.abs(dr), 3)}${unidad ? ` ${unidad}` : ''}, δr/(2·√3)`, fuente, evaluacion: 'B', u: Math.abs(dr) / (2 * RAIZ3), nu: Infinity };
}

/** An input known only to lie between two limits: its centre, with the rectangular term of half the width. */
export function entradaIntervalo(id: string, nombre: string, unidad: string, min: number, max: number, que: string, fuente: string): Entrada {
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  return { id, nombre, valor: (lo + hi) / 2, unidad, terminos: [rectangular(`${id}-intervalo`, que, fuente, (hi - lo) / 2, unidad)] };
}

/** u(x) of an input: the terms combined (they are independent within one input). */
export function uEntrada(e: Entrada): number {
  return Math.sqrt(e.terminos.reduce((s, t) => s + t.u * t.u, 0));
}

// ------------------------------------------------------------------ the model and the propagation

export type Modelo = (x: Readonly<Record<string, number>>) => number;

export interface FilaBalance {
  entrada: string;
  nombreEntrada: string;
  termino: Termino;
  /** cᵢ = ∂f/∂xᵢ at the inputs' values. */
  c: number;
  /** |cᵢ·u(xᵢ)|, in the result's unit. */
  cu: number;
  /** Its part of u_c² (0..1), its own square over the sum of the squares (the correlations are not shared out). */
  parte: number;
}

export interface Balance {
  /** y = f(x̄). */
  valor: number;
  unidad: string;
  uc: number;
  /** ν_ef by Welch–Satterthwaite, rounded down (Infinity when every term is type B). */
  nuEf: number;
  k: number;
  U: number;
  filas: FilaBalance[];
  /** The row that weighs most. */
  dominante: FilaBalance | null;
  /** Everything the inputs could not quantify. */
  avisos: string[];
}

/** ∂f/∂xᵢ by central differences, the step a small fraction of the input's uncertainty (or of its value). */
export function sensibilidad(f: Modelo, x: Readonly<Record<string, number>>, id: string, escala: number): number {
  const v = x[id]!;
  const h = escala > 0 ? escala * 1e-3 : Math.abs(v) > 0 ? Math.abs(v) * 1e-6 : 1e-9;
  const mas = f({ ...x, [id]: v + h });
  const menos = f({ ...x, [id]: v - h });
  return (mas - menos) / (2 * h);
}

/** The GUM propagation of the inputs through the model (independent, but for terms that share a `correlado` key). */
export function propagar(f: Modelo, entradas: readonly Entrada[], unidad: string, p?: number): Balance {
  const x: Record<string, number> = {};
  for (const e of entradas) x[e.id] = e.valor;
  const valor = f(x);
  const filas: FilaBalance[] = [];
  for (const e of entradas) {
    const c = sensibilidad(f, x, e.id, uEntrada(e));
    for (const t of e.terminos) filas.push({ entrada: e.id, nombreEntrada: e.nombre, termino: t, c, cu: Math.abs(c * t.u), parte: 0 });
  }
  let uc2 = filas.reduce((s, r) => s + r.cu * r.cu, 0);
  // (fully correlated terms of different inputs: 2·cᵢ·cⱼ·u(xᵢ)·u(xⱼ), with the signs of the sensitivities)
  for (let i = 0; i < filas.length; i++)
    for (let j = i + 1; j < filas.length; j++) {
      const a = filas[i]!;
      const b = filas[j]!;
      if (a.termino.correlado && a.termino.correlado === b.termino.correlado && a.entrada !== b.entrada) uc2 += 2 * a.c * a.termino.u * b.c * b.termino.u;
    }
  const uc = Math.sqrt(Math.max(0, uc2));
  const suma2 = filas.reduce((s, r) => s + r.cu * r.cu, 0);
  for (const r of filas) r.parte = suma2 > 0 ? (r.cu * r.cu) / suma2 : 0;
  const den = filas.reduce((s, r) => (Number.isFinite(r.termino.nu) && r.termino.nu > 0 ? s + r.cu ** 4 / r.termino.nu : s), 0);
  const nuEf = den > 0 ? Math.max(1, Math.floor(uc ** 4 / den)) : Infinity;
  const k = factorCobertura(nuEf, p);
  const dominante = filas.reduce<FilaBalance | null>((m, r) => (!m || r.cu > m.cu ? r : m), null);
  return { valor, unidad, uc, nuEf, k, U: k * uc, filas, dominante, avisos: entradas.flatMap((e) => e.avisos ?? []) };
}

// ------------------------------------------------------------------ writing the result

const MENOS = '−';

/** «0,0801», «2,11»: n significant figures, decimal comma, true minus. */
export function cifrasES(v: number, n: number): string {
  if (!Number.isFinite(v)) return '—';
  if (v === 0) return '0';
  const t = Number(v.toPrecision(n));
  const dec = Math.max(0, n - 1 - Math.floor(Math.log10(Math.abs(t))));
  return t.toFixed(Math.min(12, dec)).replace('.', ',').replace('-', MENOS);
}

const PREFIJOS: [number, string][] = [
  [1e6, 'M'],
  [1e3, 'k'],
  [1, ''],
  [1e-3, 'm'],
  [1e-6, 'µ'],
  [1e-9, 'n'],
  [1e-12, 'p'],
];

export interface Resultado {
  /** The value and U rounded: U to two significant figures, the value at the same decimal position (book, 48.4). */
  valor: number;
  U: number;
  /** In the display's prefix: «9,998», «0,015», «A» (prefix + unit). */
  textoValor: string;
  textoU: string;
  unidad: string;
  /** «9,998 A ± 0,015 A» */
  texto: string;
  /** «k = 2,11, nivel de confianza del 95 % aproximadamente» */
  cobertura: string;
}

/** The result as the book writes it: «I = 9,998 A ± 0,015 A (k = 2,11, nivel de confianza del 95 % aproximadamente)». */
export function resultado(valor: number, U: number, unidad: string, k: number): Resultado {
  const ref = Math.max(Math.abs(valor), Math.abs(U));
  const [escala, prefijo] = unidad && ref > 0 ? (PREFIJOS.find(([e]) => ref >= e * 0.9995) ?? PREFIJOS[PREFIJOS.length - 1]!) : [1, ''];
  const u = U / escala;
  const v = valor / escala;
  // (two significant figures of U set the decimal position)
  const pos = u > 0 ? 1 - Math.floor(Math.log10(Number(u.toPrecision(2)))) : 3;
  const dec = Math.max(0, pos);
  const fac = 10 ** pos;
  const vr = Math.round(v * fac) / fac;
  const ur = Math.round(u * fac) / fac;
  const fmt = (z: number) => {
    const s = z.toFixed(Math.min(12, dec)).replace('.', ',');
    return (Number(s.replace(',', '.')) === 0 ? s.replace('-', '') : s).replace('-', MENOS);
  };
  const un = `${prefijo}${unidad}`;
  const conUnidad = (s: string) => (un ? `${s} ${un}` : s);
  return {
    valor: vr * escala,
    U: ur * escala,
    textoValor: fmt(vr),
    textoU: fmt(ur),
    unidad: un,
    texto: `${conUnidad(fmt(vr))} ± ${conUnidad(fmt(ur))}`,
    cobertura: `k = ${cifrasES(k, 3)}, nivel de confianza del 95 % aproximadamente`,
  };
}

// ------------------------------------------------------------------ «¿La diferencia es real?»

/** «−77», «7», «3,3»: n significant figures without trailing zeros, decimal comma, true minus. */
export function breveES(v: number, n: number): string {
  if (!Number.isFinite(v)) return '—';
  return String(Number(v.toPrecision(n))).replace('.', ',').replace('-', MENOS);
}

export type Veredicto = 'cabe' | 'real' | 'sin-incertidumbre';

export interface Comparacion {
  veredicto: Veredicto;
  /** medido − referencia. */
  diferencia: number;
  /** U of the difference: √(U² + U_ref²). */
  Ud: number;
  /** |d| / U_d (the normalised error: ≤ 1 fits). */
  En: number;
  texto: string;
}

/**
 * The verdict: the bench's value ± U against the reference (the model, the simulation) with its own U when it has one
 * (0 for a model taken as exact). The difference fits when |d| ≤ √(U² + U_ref²): then there is nothing to explain;
 * when it does not, the difference is real and something the reference leaves out is in the circuit or the bench.
 */
/**
 * «¿La diferencia es real?»: |d| against √(U² + U_ref²). With U_ref = 0 the reference is taken as exact, and the text
 * says so (a simulation of the nominal values, or a model value whose inputs the class does not say how they vary).
 */
export function compararConReferencia(medido: number, U: number | null, referencia: number, Uref = 0, nombres = { medido: 'su banco', referencia: 'la referencia' }, unidad = '', cifrasReferencia = 3): Comparacion {
  const d = medido - referencia;
  const un = unidad ? ` ${unidad}` : '';
  // (the reference with the figures its value asks for — the book's 0,6649 V keeps its four; app40e, arreglo 9)
  const dif = `Entre ${nombres.referencia} (${breveES(referencia, cifrasReferencia)}${un}${Uref > 0 ? ` ± ${breveES(Uref, 2)}${un}` : ''}) y ${nombres.medido} (${breveES(medido, 3)}${un}) hay ${breveES(Math.abs(d), 2)}${un}.`;
  const exacta = Uref > 0 ? '' : ` (${nombres.referencia} se toma como exacta: solo cuenta la incertidumbre de ${nombres.medido})`;
  if (U === null || !Number.isFinite(U)) return { veredicto: 'sin-incertidumbre', diferencia: d, Ud: NaN, En: NaN, texto: `${dif} Sin la incertidumbre de la medida no se puede decir si la diferencia es real.` };
  const Ud = Math.sqrt(U * U + Uref * Uref);
  const En = Ud > 0 ? Math.abs(d) / Ud : Math.abs(d) > 0 ? Infinity : 0;
  if (En <= 1) return { veredicto: 'cabe', diferencia: d, Ud, En, texto: `${dif} Cabe en la incertidumbre (± ${breveES(Ud, 2)}${un}${exacta}): no hay nada que explicar.` };
  return { veredicto: 'real', diferencia: d, Ud, En, texto: `${dif} Es mayor que la incertidumbre (± ${breveES(Ud, 2)}${un}${exacta}): la diferencia es real; algo que ${nombres.referencia} no tiene está en el circuito o en el banco.` };
}

/** Copies of the model a reference's Monte Carlo draws (seeded: the same on every device). */
export const MUESTRAS_REFERENCIA = 4000;

/** How a reference's U was found: the GUM linearised at the nominal values, or the spread of a Monte Carlo. */
export type BalanceReferencia = Balance & { metodo: 'gum' | 'montecarlo'; muestras?: number };

/**
 * The uncertainty of a model value used as a reference, from the inputs the class says vary (`variaciones`, as a
 * design card writes them: a relative tolerance, an interval, a ± spread, a standard deviation). Null without them.
 *
 * - Small variations (tolerances, ± spreads, standard deviations): the GUM (propagar) at the nominal values. A relative
 *   tolerance and a ± spread are rectangular (a/√3, the book's rule for limits with no preference inside); a standard
 *   deviation is u itself.
 * - With an INTERVAL (β from 50 to 300: second review of 4.0) the model is far from linear across it and a slope at the
 *   nominal (150) says little: the U is then the spread of a seeded Monte Carlo of the model — every input drawn as the
 *   design cards draw it (diseno.ts), half the width of the central 95 % of the copies —, and `metodo` says so.
 */
export function incertidumbreDeCalculo(m: ModeloLigero, valores: Readonly<Valores>, calculo: string, variaciones: Readonly<Record<string, Variacion>> | undefined, unidad: string): BalanceReferencia | null {
  const vs = Object.entries(variaciones ?? {});
  if (!vs.length) return null;
  const ev = compilarLigero(m);
  const fuente = 'las variaciones que da la clase (del libro)';
  const entradas: Entrada[] = vs.map(([id, v]) => {
    const x0 = valores[id] ?? 0;
    const un = ev.unidad(id);
    let t: Termino;
    if (typeof v === 'number') t = rectangular(`${id}-tol`, `Tolerancia de ${id} (± ${cifrasES(100 * v, 2)} %)`, fuente, v * Math.abs(x0), un);
    else if ('min' in v) t = rectangular(`${id}-int`, `${id} entre ${cifrasES(v.min, 3)} y ${cifrasES(v.max, 3)}`, fuente, (v.max - v.min) / 2, un);
    else if ('mas_menos' in v) t = rectangular(`${id}-mm`, `${id} ± ${cifrasES(v.mas_menos, 3)}${un ? ` ${un}` : ''}`, fuente, v.mas_menos, un);
    else {
      const u = 'sigma' in v ? v.sigma : v.sigma_rel * Math.abs(x0);
      t = { id: `${id}-sigma`, que: `Desviación típica de ${id}`, como: `B: normal, u = σ = ${cifrasES(u, 3)}${un ? ` ${un}` : ''}`, fuente, evaluacion: 'B', u, nu: Infinity };
    }
    return { id, nombre: id, valor: x0, unidad: un, terminos: [t] };
  });
  const f = (x: Record<string, number>) => ev.evaluar({ ...valores, ...x })[calculo]!;
  const gum = propagar(f, entradas, unidad);
  if (!vs.some(([, v]) => typeof v === 'object' && 'min' in v)) return { ...gum, metodo: 'gum' };
  // (an interval: the Monte Carlo of the model, draws in the class's order as diseno.ts sortear does)
  const rnd = generador(semillaDe(`referencia:${calculo}`));
  const ys: number[] = [];
  for (let k = 0; k < MUESTRAS_REFERENCIA; k++) {
    const x: Record<string, number> = {};
    for (const [id, v] of vs) {
      const x0 = valores[id] ?? 0;
      if (typeof v === 'number') x[id] = x0 * (1 + v * (2 * rnd() - 1));
      else if ('min' in v) x[id] = v.min + rnd() * (v.max - v.min);
      else if ('mas_menos' in v) x[id] = x0 + v.mas_menos * (2 * rnd() - 1);
      else if ('sigma' in v) x[id] = x0 + v.sigma * normalDe(rnd);
      else x[id] = x0 * (1 + v.sigma_rel * normalDe(rnd));
    }
    const y = f(x);
    if (Number.isFinite(y)) ys.push(y);
  }
  if (ys.length < MUESTRAS_REFERENCIA / 2) return { ...gum, metodo: 'gum' };
  ys.sort((a, b) => a - b);
  const U = (cuantil(ys, 0.975) - cuantil(ys, 0.025)) / 2;
  return { ...gum, uc: desviacionTipica(ys), k: 2, U, nuEf: Infinity, metodo: 'montecarlo', muestras: ys.length };
}

/**
 * 4.0 (app40f): a model value of a reference that is the learner's own measurement on another card of the class (the
 * pilot's gain predicted «con tu VC», apN#110: V_Cm is what card «banco-vc» measured). The compiler publishes, for
 * each, the value, the card and its title; and (app40g, I3) the value's unit and symbol, and the domain where the
 * model holds for that measurement (`min`, `max`, numbers) with what to say outside it (`mensaje`).
 */
export interface MedidaDeTarjeta {
  valor: string;
  tarjeta: string;
  titulo?: string;
  /** The model value's unit: the card's result must come in it. */
  unidad?: string;
  /** The model value's symbol («V_{C}»), for the generic sentence. */
  rotulo?: string;
  min?: number;
  max?: number;
  /** What the class says when the measurement leaves the model's domain (the pilot: the transistor not in active). */
  mensaje?: string;
}

/**
 * What a card published with `completar` (its value, U and coverage factor k; app40g: whether it came from the
 * simulated bench, and the effective degrees of freedom of its U when known).
 */
export type ResultadoPublicado = { valor?: number; incertidumbre?: number; unidad?: string; k?: number; nuEf?: number; simulado?: boolean };

export interface ValoresConMedidas {
  /** The model's values with each measured one put in. */
  valores: Valores;
  /** The measured values as inputs of the reference's uncertainty: σ = U/k (normal). */
  variaciones: Record<string, Variacion>;
  /**
   * The measurements that are not there yet, or not usable (app40g: those of `fuera` too, so that a caller that only
   * looks here never computes the reference with the model's nominal value in their place).
   */
  faltan: MedidaDeTarjeta[];
  /**
   * The ones used, with the value, U and k taken (k = 2 when the card did not publish it: `kSupuesto`), the degrees of
   * freedom of that U when the card gave them, and whether it came from the simulated bench of the tests.
   */
  usadas: { medida: MedidaDeTarjeta; valor: number; U: number; k: number; kSupuesto: boolean; nuEf?: number; simulado: boolean }[];
  /**
   * app40g (I3): why a measurement cannot be used for this reference — its unit is not the value's, or it is outside
   * the domain the class gives (the pilot: V_C outside the active region). Empty when all are usable.
   */
  fuera: { medida: MedidaDeTarjeta; valor: number | null; motivo: string }[];
}

const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** «0,36 V»: a domain end as the sentences say it. */
function textoExtremo(v: number, unidad: string): string {
  return `${String(Number(v.toPrecision(3))).replace('.', ',')}${unidad ? ` ${unidad}` : ''}`;
}

/** What the class says when its measurement cannot feed the reference (its own `mensaje`, else a generic sentence). */
export function textoFuera(m: MedidaDeTarjeta, causa: 'dominio' | 'unidad' | 'resultado', unidad?: string): string {
  const rotulo = m.rotulo ?? m.valor;
  if (causa === 'unidad') return `Su medida de ${rotulo} viene en «${unidad ?? 'sin unidad'}» y aquí hace falta en «${m.unidad ?? ''}»: mídala otra vez en su tarjeta.`;
  if (m.mensaje) return m.mensaje;
  if (causa === 'resultado') return `Con su ${rotulo}, el modelo de esta referencia no da un número de su signo: la predicción con su medida no vale; revise el montaje.`;
  const u = m.unidad ?? '';
  const rango = num(m.min) && num(m.max) ? `de ${textoExtremo(m.min, u)} a ${textoExtremo(m.max, u)}` : num(m.min) ? `por encima de ${textoExtremo(m.min, u)}` : `por debajo de ${textoExtremo(m.max!, u)}`;
  return `Su ${rotulo} está fuera de lo que admite el modelo de esta referencia (${rango}): la predicción con su medida no vale; revise el montaje.`;
}

/**
 * The model's values for a reference that depends on measurements of other cards (`medidas`): each value replaced by
 * what its card published, its uncertainty added as a normal input of standard deviation U/k (the card's own k; 2,
 * and said, if it did not publish one). The calculations are recomputed by whoever evaluates the model with them.
 * app40g (I3): a result in another unit than the value's, or outside the domain the class gives, is not put in: it goes
 * to `fuera` with the sentence to show.
 */
export function valoresConMedidas(valores: Readonly<Valores>, medidas: readonly MedidaDeTarjeta[] | undefined, resultados: Readonly<Record<string, ResultadoPublicado>> | undefined): ValoresConMedidas {
  const v: Valores = { ...valores };
  const variaciones: Record<string, Variacion> = {};
  const faltan: MedidaDeTarjeta[] = [];
  const usadas: ValoresConMedidas['usadas'] = [];
  const fuera: ValoresConMedidas['fuera'] = [];
  for (const m of medidas ?? []) {
    const r = resultados?.[m.tarjeta];
    if (!r || !num(r.valor)) {
      faltan.push(m);
      continue;
    }
    if (m.unidad !== undefined && r.unidad !== m.unidad) {
      fuera.push({ medida: m, valor: r.valor, motivo: textoFuera(m, 'unidad', r.unidad) });
      faltan.push(m);
      continue;
    }
    if ((num(m.min) && r.valor < m.min) || (num(m.max) && r.valor > m.max)) {
      fuera.push({ medida: m, valor: r.valor, motivo: textoFuera(m, 'dominio') });
      faltan.push(m);
      continue;
    }
    const U = num(r.incertidumbre) && r.incertidumbre > 0 ? r.incertidumbre : 0;
    const kSupuesto = !(num(r.k) && r.k > 0);
    const k = kSupuesto ? 2 : r.k!;
    v[m.valor] = r.valor;
    if (U > 0) variaciones[m.valor] = { sigma: U / k };
    usadas.push({ medida: m, valor: r.valor, U, k, kSupuesto, ...(num(r.nuEf) ? { nuEf: r.nuEf } : {}), simulado: r.simulado === true });
  }
  return { valores: v, variaciones, faltan, usadas, fuera };
}

/**
 * app40g (I3): the reference computed with the measurements is not usable when it is not finite or its sign is not the
 * nominal's (the pilot: a V_C above V_CC gives a negative I_C and a positive gain). The sentence to show, or ''.
 */
export function referenciaInvalida(c: Pick<ValoresConMedidas, 'usadas'>, nominal: number | undefined, valor: number | null | undefined): string {
  if (!c.usadas.length) return '';
  const mal = !num(valor) || (num(nominal) && nominal !== 0 && Math.sign(valor) !== Math.sign(nominal));
  return mal ? textoFuera(c.usadas[0]!.medida, 'resultado') : '';
}

// ------------------------------------------------------------------ the bench's instruments

export type AparatoMedida = 'brymen' | 'fnirsi';

const PREFIJO_FACTOR: Record<string, number> = { '': 1, n: 1e-9, µ: 1e-6, m: 1e-3, k: 1e3, M: 1e6 };

/** «V/3» → the display's prefix, unit and resolution (SI); null when the scale is not written. */
export function leerEscala(escala: string | undefined | null): { prefijo: string; unidad: string; decimales: number; resolucion: number } | null {
  const m = /^([nµmkM]?)([A-Za-zΩ°]+)\/(\d)$/.exec(escala ?? '');
  if (!m) return null;
  const k = PREFIJO_FACTOR[m[1]!] ?? 1;
  return { prefijo: m[1]!, unidad: m[2]!, decimales: Number(m[3]), resolucion: 10 ** -Number(m[3]) * k };
}

/**
 * A multimeter function a class's bench measurement reads: DC or AC volts, and (4.1, app41-motor4) DC or AC amperes —
 * the Brymen in series, banco.ts `tipo: corriente`.
 */
export type FuncionLectura = 'V DC' | 'V AC' | 'A DC' | 'A AC';
const esCorriente = (f: FuncionLectura) => f === 'A DC' || f === 'A AC';
const unidadFuncion = (f: FuncionLectura) => (esCorriente(f) ? 'A' : 'V');
const esAC = (f: FuncionLectura) => f === 'V AC' || f === 'A AC';

/** The ranges of the makers' tables (dmm.ts) for a DC or AC voltage or (4.1) current. */
function rangosDe(aparato: AparatoMedida, funcion: FuncionLectura): Rango[] {
  // (a current: the Brymen's µA position and its A·mA position on the µA·mA jack, and the A jack; the FNIRSI's mA and A
  // jacks. The range a reading was on is told by its display's last digit, as for the volts)
  if (esCorriente(funcion)) {
    const ac = funcion === 'A AC';
    return aparato === 'brymen' ? [...rangosCorriente('ua', 'mA', ac), ...rangosCorriente('amA', 'mA', ac), ...rangosCorriente('amA', 'A', ac)] : [...rangosCorrienteFn('mA', ac), ...rangosCorrienteFn('A', ac)];
  }
  if (aparato === 'brymen') return funcion === 'V DC' ? [...BM_FUNCIONES.mvdc!.rangos, ...BM_FUNCIONES.vdc!.rangos] : [...BM_FUNCIONES.mvac!.rangos, ...BM_FUNCIONES.vac!.rangos];
  return funcion === 'V DC' ? FN_FUNCIONES.vdc!.rangos : FN_FUNCIONES.vac!.rangos;
}

/**
 * The range a reading was on: the one whose resolution is the display's last digit (as brymen-real/comparar.ts and
 * registro-real/comparar.ts find it); without the display, the lowest range that holds the value.
 */
export function rangoDeLectura(aparato: AparatoMedida, funcion: FuncionLectura, valor: number, escala?: string | null): Rango | null {
  const rs = rangosDe(aparato, funcion);
  const e = leerEscala(escala);
  if (e) {
    const r = rs.find((x) => Math.abs(x.res - e.resolucion) <= e.resolucion * 1e-6 && Math.abs(valor) <= x.max * 1.0001);
    if (r) return r;
  }
  return [...rs].sort((a, b) => a.max - b.max).find((x) => Math.abs(valor) <= x.max * 1.0001) ?? null;
}

const NOMBRE_APARATO: Record<AparatoMedida, string> = { brymen: 'Brymen', fnirsi: 'multímetro del FNIRSI' };
// (the tables are componentes/instrumentos/motor/dmm.ts BM_FUNCIONES and FN_FUNCIONES; the reader is told their origin)
const MANUAL: Record<AparatoMedida, string> = {
  brymen: 'manual del Brymen BM869s, tabla de exactitud',
  fnirsi: 'datos del fabricante del FNIRSI 2C53T',
};

/** «5 V», «500 mV»: a range by its full scale. */
function textoRango(r: Rango): string {
  const m = Number((r.max / r.escala).toPrecision(2));
  return `${String(m).replace('.', ',')} ${r.unidad}`;
}

/**
 * The maker's accuracy ± (a % of the reading + b digits) on the reading's range, as two rectangular terms (book: a
 * limit, not a standard deviation, «antes de combinarla hay que dividirla por √3»): the proportional part, correlated
 * with any other reading of the same instrument on the same range (its gain), and the fixed part (digits). Null when
 * the table has no figure for that range and frequency.
 */
export function especificacion(aparato: AparatoMedida, funcion: FuncionLectura, valor: number, frecuencia: number | null, escala: string | null, prefijoId: string): { terminos: Termino[]; rango: Rango } | null {
  const r = rangoDeLectura(aparato, funcion, valor, escala);
  if (!r) return null;
  const ex = r.exactitud(esAC(funcion) ? frecuencia : null);
  if (!ex) return null;
  const [pct, dig] = ex;
  const unidad = unidadFuncion(funcion);
  const que = `Especificación del ${NOMBRE_APARATO[aparato]}, escala de ${textoRango(r)}${esAC(funcion) && frecuencia ? ` a ${cifrasES(frecuencia, 4)} Hz` : ''}`;
  const fuente = `${MANUAL[aparato]}: ± (${String(pct).replace('.', ',')} % de la lectura + ${dig} dígitos)`;
  const clave = `${aparato}|${funcion}|${r.max}|${r.res}`;
  return {
    rango: r,
    terminos: [
      rectangular(`${prefijoId}-espec-prop`, `${que}: parte proporcional`, fuente, (pct / 100) * Math.abs(valor), unidad, clave),
      rectangular(`${prefijoId}-espec-dig`, `${que}: ${dig} dígitos`, fuente, dig * r.res, unidad),
    ],
  };
}

/** The scatter of the stable readings the recipe kept (lib/banco30 PuntoSerie.lecturas), or the resolution when they all agree. */
function dispersion(prefijoId: string, lecturas: readonly number[], dr: number | null, quien: string, unidad = 'V'): Termino[] {
  const a = tipoA(`${prefijoId}-a`, `Dispersión de las lecturas del ${quien}`, `las ${lecturas.length} lecturas estables que guardó la receta`, lecturas);
  if (a && a.termino.u > 0) return [a.termino];
  // (all equal, or a single reading: the scatter is below the last digit — the book counts the resolution then, and
  // only then, so that it is not counted twice)
  return dr && dr > 0 ? [resolucion(`${prefijoId}-res`, `Resolución de la pantalla del ${quien} (las lecturas no se movieron)`, 'la escala de la lectura', dr, unidad)] : [];
}

export interface LecturaBanco {
  aparato: AparatoMedida;
  funcion: FuncionLectura;
  /** The median the recipe kept (SI) and its readings. */
  valor: number;
  lecturas: readonly number[];
  /** «V/3» (PuntoSerie.escala), when known. */
  escala?: string | null;
  /** AC: the frequency (the real one of the divider), Hz. */
  frecuencia?: number | null;
}

/**
 * A multimeter reading as an input of the model, value corrected and its terms:
 *   - with a correction the learner's bench profile learnt (lib/perfil30 corregirAprendido: his notebook's paired
 *     measurements, by instrument, function, range and AC band), the reading is divided by (1 + mean/100); its own
 *     uncertainty is the scatter between the contributions (type A with ν = contributions − 1) or, with a single one
 *     that summarises several steps, half the width between its lowest and highest deviation (rectangular); when the
 *     reference was the Brymen, the Brymen's own specification at that value takes the place of the FNIRSI's;
 *   - without a correction, the maker's specification on that range (especificacion);
 *   - the FNIRSI's AC volts uncorrected at a frequency of the author's response table (banco-referencia.json table
 *     «tonos», one unit, appendix M, practice M.8): its deviation there as a further rectangular term, and a warning
 *     that practice M.8 measures his own;
 *   - and the scatter of the readings (type A), or the resolution when they did not move.
 */
export function lecturaMultimetro(id: string, nombre: string, l: LecturaBanco, perfil: PerfilAprendido | null | undefined, ref: BancoReferencia | null): Entrada {
  const avisos: string[] = [];
  const e = leerEscala(l.escala);
  const f = esAC(l.funcion) ? (l.frecuencia ?? null) : null;
  const terminos: Termino[] = [];
  let valor = l.valor;
  const quien = NOMBRE_APARATO[l.aparato];
  const u = unidadFuncion(l.funcion);
  const corr = corregirAprendido(perfil, l.valor, {
    aparato: l.aparato,
    funcion: l.funcion as FuncionAprendida,
    unidad: e ? `${e.prefijo}${e.unidad}` : u,
    decimales: e ? e.decimales : null,
    frecuencia: f,
  });
  if (corr) {
    valor = corr.valor;
    terminos.push(...terminosCorreccion(id, corr.correccion, valor, u));
    if (corr.correccion.referencia === 'brymen') {
      const esp = especificacion('brymen', l.funcion, valor, f, null, `${id}-ref`);
      if (esp) terminos.push(...esp.terminos.map((t) => ({ ...t, que: t.que.replace('Especificación del Brymen', 'Especificación del Brymen (la referencia de su perfil)') })));
      else avisos.push(`El manual del Brymen no da la exactitud de esa escala a esa frecuencia: la referencia de su perfil queda sin incertidumbre en ${nombre}.`);
    } else avisos.push(`La corrección de ${nombre} es frente a un valor conocido cuya incertidumbre la aplicación no sabe: no se cuenta.`);
  } else {
    const esp = especificacion(l.aparato, l.funcion, l.valor, f, l.escala ?? null, id);
    if (esp) terminos.push(...esp.terminos);
    else avisos.push(`La aplicación no tiene la exactitud del ${quien} para la escala de ${nombre}${f ? ` a ${cifrasES(f, 4)} Hz` : ''}: falta ese término.`);
    if (l.aparato === 'fnirsi' && l.funcion === 'V AC' && f) {
      const d = desvioAutorFnirsiAlterna(ref, f);
      if (d !== null && Math.abs(d) > 0) {
        terminos.push(
          rectangular(
            `${id}-sesgo`,
            `Respuesta en frecuencia del FNIRSI sin corregir (${cifrasES(d, 2)} % a ${cifrasES(f, 4)} Hz en el ejemplar del autor)`,
            'banco-referencia.json, tabla «tonos» (práctica M.8, apéndice M; un ejemplar)',
            (Math.abs(d) / 100) * Math.abs(l.valor),
            'V',
          ),
        );
        avisos.push('Su perfil del banco no tiene la respuesta en alterna de su FNIRSI a esa frecuencia: la práctica M.8 la mide y la corrige.');
      }
    }
  }
  terminos.push(...dispersion(id, l.lecturas, e?.resolucion ?? null, quien, u));
  return { id, nombre, valor, unidad: u, terminos, avisos };
}

/** The uncertainty of a learnt correction (lib/perfil30): its contributions' scatter, or one summary's spread. */
export function terminosCorreccion(id: string, c: CorreccionAprendida, valor: number, unidad = 'V'): Termino[] {
  const base = `su perfil del banco: ${c.lecturas} ${c.lecturas === 1 ? 'lectura' : 'lecturas'} de ${c.entradas.length} ${c.entradas.length === 1 ? 'entrada' : 'entradas'} del cuaderno`;
  const k = c.aportes.length;
  if (k >= 2 && c.desviacion !== null && c.desviacion > 0) {
    const u = (c.desviacion / 100 / Math.sqrt(k)) * Math.abs(valor);
    return [{ id: `${id}-corr`, que: `Corrección de su perfil (${pctES(c.media)})`, como: `A: s/√${k} entre aportes`, fuente: base, evaluacion: 'A', u, nu: k - 1 }];
  }
  if (c.maximo > c.minimo) return [rectangular(`${id}-corr`, `Corrección de su perfil (${pctES(c.media)}), entre su desvío más bajo y el más alto`, base, (((c.maximo - c.minimo) / 2) / 100) * Math.abs(valor), unidad)];
  return [];
}

const pctES = (v: number) => `${v > 0 ? '+' : v < 0 ? MENOS : ''}${cifrasES(Math.abs(v), 2)} %`;

/**
 * The author's FNIRSI AC deviation (%) at `f` from the table «tonos» of banco-referencia.json (columns «1 kHz» … «10
 * kHz», row «FNIRSI»), interpolated in log f; 0 below its first column only from 200 Hz down (the figure
 * «tonos_200hz»: up to 200 Hz within 0,1 % of the Brymen, which the caller's specification covers); null elsewhere.
 */
export function desvioAutorFnirsiAlterna(ref: BancoReferencia | null, f: number): number | null {
  const t = ref?.tablas['tonos'];
  if (!t) return null;
  const fila = t.filas.find((r) => /FNIRSI/i.test(r[0] ?? ''));
  if (!fila) return null;
  const puntos: [number, number][] = [];
  t.columnas.forEach((c, i) => {
    const m = /^([\d.,]+)\s*(k?)Hz$/.exec(c.trim());
    const v = numeroCelda(fila[i] ?? '');
    if (m && v !== null) puntos.push([Number(m[1]!.replace(',', '.')) * (m[2] ? 1000 : 1), v]);
  });
  if (!puntos.length) return null;
  puntos.sort((a, b) => a[0] - b[0]);
  const hasta200 = siCifra(ref, 'tonos_200hz');
  if (f <= 200 && hasta200 !== null) return 0;
  if (f < puntos[0]![0] || f > puntos[puntos.length - 1]![0]) return null;
  for (let i = 0; i + 1 < puntos.length; i++) {
    const [f0, d0] = puntos[i]!;
    const [f1, d1] = puntos[i + 1]!;
    if (f >= f0 && f <= f1) {
      const s = (Math.log(f) - Math.log(f0)) / (Math.log(f1) - Math.log(f0));
      return d0 + s * (d1 - d0);
    }
  }
  return puntos[puntos.length - 1]![1];
}

export interface LecturaCanal {
  canal: 1 | 2;
  /** Vrms, Vpp or Vfund (the rms of the fundamental, app40f) the recipe kept (SI) and its readings. */
  valor: number;
  lecturas: readonly number[];
  /** The channel's volts per division, for its resolution (one sample: 1/25 of a division). */
  voltiosDiv: number | null;
  magnitud: 'Vrms' | 'Vpp' | 'Vfund';
}

/**
 * One channel of the FNIRSI's oscilloscope as an input: the scatter of its readings (type A) or, when they did not
 * move, its sample's resolution (1/25 of a division, lib/fnirsi-real/osciloscopio.ts CUENTAS_POR_DIVISION, the figure
 * «osciloscopio_cuenta» of banco-referencia.json: 40 mV at 1 V per division); a peak to peak is a maximum minus a
 * minimum, two samples. The channels' gains are not in any table the app has: for a ratio CH2/CH1 the factor between
 * them is factorCanales.
 */
export function lecturaCanal(id: string, nombre: string, l: LecturaCanal): Entrada {
  const muestra = l.voltiosDiv && l.voltiosDiv > 0 ? l.voltiosDiv / CUENTAS_POR_DIVISION : null;
  const a = tipoA(`${id}-a`, `Dispersión de las lecturas de CH${l.canal}`, `las ${l.lecturas.length} lecturas estables que guardó la receta`, l.lecturas);
  const terminos: Termino[] = [];
  const avisos: string[] = [];
  if (a && a.termino.u > 0) terminos.push(a.termino);
  else if (muestra) {
    const t = resolucion(`${id}-res`, `Resolución de CH${l.canal}: una muestra, 1/${CUENTAS_POR_DIVISION} de división (las lecturas no se movieron)`, 'lib/fnirsi-real/osciloscopio.ts y la cifra «osciloscopio_cuenta» del apéndice M', muestra, 'V');
    terminos.push(l.magnitud === 'Vpp' ? { ...t, u: t.u * Math.SQRT2, como: `${t.como}, por dos muestras (máximo y mínimo)` } : t);
  } else avisos.push(`Sin los voltios por división de CH${l.canal} ni lecturas que se muevan, la resolución de ${nombre} no se cuenta.`);
  return { id, nombre, valor: l.valor, unidad: 'V', terminos, avisos };
}

/**
 * The factor between the two channels, κ = CH2/CH1 with the same signal on both, as an input of a ratio CH2/CH1: the
 * figure «p1_misma_senal_ganancia» of banco-referencia.json (practice M.1, appendix M, sec-M.10: 0,990 to 1,001 in the
 * author's unit, odd tones, generator on «1 Hz»), taken as an interval: its centre and a rectangular term of half its
 * width. Null without the file or the figure. One unit of the author's, at low frequency: the class says so.
 */
export function factorCanales(ref: BancoReferencia | null): Entrada | null {
  const c = ref?.cifras['p1_misma_senal_ganancia'];
  if (!c) return null;
  const lo = numeroCelda(c.valor);
  const hi = c.hasta ? numeroCelda(c.hasta) : lo;
  if (lo === null || hi === null) return null;
  const e = entradaIntervalo('kappa', 'κ, CH2/CH1 con la misma señal', '', lo, hi, 'Ganancia de CH2 respecto a CH1', 'banco-referencia.json, cifra «p1_misma_senal_ganancia» (práctica M.1, apéndice M; un ejemplar del autor, a baja frecuencia)');
  return { ...e, avisos: ['El factor entre los dos canales es el del FNIRSI del autor (práctica M.1, a baja frecuencia): la práctica M.1 mide el suyo.'] };
}

/** The ratio of two readings, y = a/b (a gain), or with the channels' factor, y = a/(b·κ). */
export const cociente: (a: string, b: string, kappa?: string) => Modelo = (a, b, kappa) => (x) => x[a]! / (x[b]! * (kappa ? x[kappa]! : 1));
