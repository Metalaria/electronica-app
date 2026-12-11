// 4.0 (master classes): the expression language of the guided derivations — what the learner writes as the next step
// of a derivation, and what a class file writes as the expected form, its accepted equivalents and its typical wrong
// forms (contract CONTRATO_CLASES.md §3.4). Own code, no library, nothing passed to eval() or Function(). The same
// grammar is implemented in Python for the compiler (contenido/clases40_expr.py); tests/clases40-unidad.spec.ts runs
// the same cases through both.
//
//   sum   := par (('+' | '-') par)*
//   par   := prod ('||' prod)*                       a||b = a·b/(a + b); lower than the product, higher than the sum
//   prod  := unary (('*' | '/' | implicit) unary)*   implicit: 2R, (a)(b), g_m v_be
//   unary := ('-' | '+') unary | power
//   power := atom ('^' unary)?                        right associative; -x^2 = -(x^2)
//   atom  := number | name | function '(' sum ')' | '(' sum ')'
//
// Names are compared without «_», «{», «}» and case-sensitively (R_C = R_{C} = RC; v_be ≠ V_BE); Unicode subscript
// digits are written out (R₁ = R_1). Pure (no DOM): runs in Node.

export type Nodo =
  | { t: 'num'; v: number }
  | { t: 'var'; n: string }
  | { t: 'pi' }
  | { t: 'neg'; a: Nodo }
  | { t: '+' | '-' | '*' | '/' | '^' | 'par'; a: Nodo; b: Nodo }
  | { t: 'fn'; f: NombreFuncion; a: Nodo };

export type NombreFuncion = 'sqrt' | 'exp' | 'ln' | 'log10' | 'abs';
export const FUNCIONES: readonly NombreFuncion[] = ['sqrt', 'exp', 'ln', 'log10', 'abs'];

export class ErrorExpresion extends Error {
  /** Position (in the text as written: analizar maps it back from the normalised text) of the problem; -1: the whole expression. */
  pos: number;
  constructor(mensaje: string, pos = -1) {
    super(mensaje);
    this.pos = pos;
  }
}

const SUBINDICES: Record<string, string> = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9' };
const SUPERINDICES: Record<string, string> = { '²': '2', '³': '3' };

/** The text with the typographic signs written as the grammar's (−, ·, ×, ‖, ∥, [ ], R₁, x²). */
export function normalizar(s: string): string {
  return normalizarConMapa(s).texto;
}

/** normalizar, and for each character of the result the index of the character of `s` it comes from. */
export function normalizarConMapa(s: string): { texto: string; origen: number[] } {
  let r = '';
  const origen: number[] = [];
  const poner = (x: string, i: number) => {
    r += x;
    for (let k = 0; k < x.length; k++) origen.push(i);
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (c === '\u2212' || c === '\u2013') poner('-', i);
    else if (c === '\u00b7' || c === '\u00d7' || c === '\u22c5' || c === '\u2219') poner('*', i);
    else if (c === '\u2016' || c === '\u2225') poner('||', i);
    else if (c === '[') poner('(', i);
    else if (c === ']') poner(')', i);
    else if (SUBINDICES[c] !== undefined) {
      // R₁₂ → R_12
      if (!(r.endsWith('_') || /[₀-₉]/.test(s[i - 1] ?? ''))) poner('_', i);
      poner(SUBINDICES[c]!, i);
    } else if (SUPERINDICES[c] !== undefined) poner(`^${SUPERINDICES[c]}`, i);
    // (no-break, thin and narrow no-break spaces)
    else if (c === '\u00a0' || c === '\u2009' || c === '\u202f') poner(' ', i);
    else poner(c, i);
  }
  return { texto: r, origen };
}

/** The comparison key of a name: without «_», «{», «}» (case kept). */
export function claveNombre(n: string): string {
  return normalizar(n).replace(/[_{}]/g, '');
}

type Token =
  | { k: 'num'; v: number; pos: number }
  | { k: 'nom'; s: string; pos: number }
  | { k: 'op'; s: '+' | '-' | '*' | '/' | '^' | '||' | '(' | ')'; pos: number };

const esLetra = (c: string) => /[A-Za-zÀ-ÖØ-öø-ÿα-ωΑ-Ω]/.test(c);
const esCifra = (c: string) => c >= '0' && c <= '9';

function tokens(s: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i]!;
    if (c === ' ' || c === '\t' || c === '\n') {
      i++;
      continue;
    }
    if (esCifra(c) || (c === '.' && esCifra(s[i + 1] ?? ''))) {
      const ini = i;
      while (esCifra(s[i] ?? '')) i++;
      if ((s[i] === '.' || s[i] === ',') && esCifra(s[i + 1] ?? '') && (s[i] === '.' || i > ini)) {
        i++;
        while (esCifra(s[i] ?? '')) i++;
      }
      if ((s[i] === 'e' || s[i] === 'E') && (esCifra(s[i + 1] ?? '') || ((s[i + 1] === '-' || s[i + 1] === '+') && esCifra(s[i + 2] ?? '')))) {
        i += 2;
        while (esCifra(s[i] ?? '')) i++;
      }
      const v = Number(s.slice(ini, i).replace(',', '.'));
      if (!Number.isFinite(v)) throw new ErrorExpresion(`El número «${s.slice(ini, i)}» no se entiende.`, ini);
      out.push({ k: 'num', v, pos: ini });
      continue;
    }
    if (esLetra(c)) {
      const ini = i;
      let nombre = '';
      while (i < s.length) {
        const d = s[i]!;
        if (esLetra(d) || esCifra(d)) {
          nombre += d;
          i++;
        } else if (d === '_') {
          nombre += d;
          i++;
          if (s[i] === '{') {
            const f = s.indexOf('}', i);
            if (f < 0) throw new ErrorExpresion('Falta cerrar la llave «}» del subíndice.', i);
            nombre += s.slice(i, f + 1);
            i = f + 1;
          }
        } else break;
      }
      out.push({ k: 'nom', s: nombre, pos: ini });
      continue;
    }
    if (c === '|') {
      if (s[i + 1] !== '|') throw new ErrorExpresion('Para «en paralelo» escriba dos barras: ||.', i);
      out.push({ k: 'op', s: '||', pos: i });
      i += 2;
      continue;
    }
    if (c === '+' || c === '-' || c === '*' || c === '/' || c === '^' || c === '(' || c === ')') {
      out.push({ k: 'op', s: c, pos: i });
      i++;
      continue;
    }
    if (c === '=') throw new ErrorExpresion('Escriba solo el lado derecho (sin «=»).', i);
    throw new ErrorExpresion(`No se entiende el signo «${c}».`, i);
  }
  return out;
}

/** The longest expression read (characters) and the deepest nesting (brackets, functions, signs, powers). */
export const MAX_LONGITUD = 300;
export const MAX_PROFUNDIDAD = 40;

/**
 * Parses an expression; throws ErrorExpresion (in Spanish, with the position) when it cannot be read. Hostile input is
 * an ErrorExpresion too: longer than MAX_LONGITUD, nested deeper than MAX_PROFUNDIDAD, or anything that would
 * overflow the stack.
 */
export function analizar(entrada: string): Nodo {
  if (entrada.length > MAX_LONGITUD) throw new ErrorExpresion(`La expresión es demasiado larga: escriba como mucho ${MAX_LONGITUD} signos.`, MAX_LONGITUD);
  const { texto, origen } = normalizarConMapa(entrada);
  try {
    return analizarTexto(texto);
  } catch (e) {
    if (e instanceof RangeError) throw new ErrorExpresion('La expresión es demasiado complicada para leerla: simplifíquela.', -1);
    // (the position in the text as the learner wrote it)
    if (e instanceof ErrorExpresion && e.pos >= 0) e.pos = e.pos < origen.length ? origen[e.pos]! : entrada.length;
    throw e;
  }
}

function analizarTexto(s: string): Nodo {
  const tk = tokens(s);
  if (!tk.length) throw new ErrorExpresion('Escriba una expresión.', 0);
  let i = 0;
  let profundidad = 0;
  const entrar = (pos: number) => {
    if (++profundidad > MAX_PROFUNDIDAD) throw new ErrorExpresion(`Hay demasiados paréntesis, signos o potencias unos dentro de otros (más de ${MAX_PROFUNDIDAD}).`, pos);
  };
  const ver = () => tk[i];
  const esOp = (t: Token | undefined, o: string) => !!t && t.k === 'op' && t.s === o;
  const fin = () => (tk.length ? (tk[tk.length - 1]!.pos + 1) : 0);

  const suma = (): Nodo => {
    let a = par();
    for (;;) {
      const t = ver();
      if (esOp(t, '+') || esOp(t, '-')) {
        i++;
        const b = par();
        a = { t: (t as { s: '+' | '-' }).s, a, b };
      } else return a;
    }
  };
  const par = (): Nodo => {
    let a = prod();
    while (esOp(ver(), '||')) {
      i++;
      a = { t: 'par', a, b: prod() };
    }
    return a;
  };
  const empiezaAtomo = (t: Token | undefined) => !!t && (t.k === 'num' || t.k === 'nom' || esOp(t, '('));
  const prod = (): Nodo => {
    let a = unario();
    for (;;) {
      const t = ver();
      if (esOp(t, '*') || esOp(t, '/')) {
        i++;
        const b = unario();
        a = { t: (t as { s: '*' | '/' }).s, a, b };
      } else if (empiezaAtomo(t)) {
        const previo = tk[i - 1];
        if (t!.k === 'num' && previo && (previo.k === 'num' || previo.k === 'nom')) throw new ErrorExpresion('Falta un signo entre dos números (o entre un nombre y un número).', t!.pos);
        a = { t: '*', a, b: potencia() };
      } else return a;
    }
  };
  const unario = (): Nodo => {
    const t = ver();
    if (esOp(t, '-') || esOp(t, '+')) {
      i++;
      entrar(t!.pos);
      const a = unario();
      profundidad--;
      return esOp(t, '-') ? { t: 'neg', a } : a;
    }
    return potencia();
  };
  const potencia = (): Nodo => {
    const a = atomo();
    const t = ver();
    if (esOp(t, '^')) {
      i++;
      entrar(t!.pos);
      const b = unario();
      profundidad--;
      return { t: '^', a, b };
    }
    return a;
  };
  const atomo = (): Nodo => {
    const t = ver();
    if (!t) throw new ErrorExpresion('La expresión acaba antes de tiempo: falta algo detrás del último signo.', fin());
    if (t.k === 'num') {
      i++;
      return { t: 'num', v: t.v };
    }
    if (t.k === 'nom') {
      i++;
      const n = t.s;
      if (n === 'log') throw new ErrorExpresion('«log» es ambiguo: escriba ln (neperiano) o log10 (decimal).', t.pos);
      if ((FUNCIONES as readonly string[]).includes(n)) {
        if (!esOp(ver(), '(')) throw new ErrorExpresion(`Detrás de ${n} va su argumento entre paréntesis: ${n}(…).`, t.pos + n.length);
        i++;
        entrar(t.pos);
        const a = suma();
        if (!esOp(ver(), ')')) throw new ErrorExpresion('Falta cerrar un paréntesis.', ver()?.pos ?? fin());
        i++;
        profundidad--;
        return { t: 'fn', f: n as NombreFuncion, a };
      }
      if (n === 'pi' || n === 'π') return { t: 'pi' };
      return { t: 'var', n: claveNombre(n) };
    }
    if (esOp(t, '(')) {
      i++;
      if (esOp(ver(), ')')) throw new ErrorExpresion('Hay un paréntesis vacío.', ver()!.pos);
      entrar(t.pos);
      const a = suma();
      if (!esOp(ver(), ')')) throw new ErrorExpresion('Falta cerrar un paréntesis.', ver()?.pos ?? fin());
      i++;
      profundidad--;
      return a;
    }
    if (esOp(t, ')')) throw new ErrorExpresion('Sobra un paréntesis de cierre.', t.pos);
    throw new ErrorExpresion(`Falta algo antes de «${t.s}».`, t.pos);
  };

  const n = suma();
  if (i < tk.length) {
    const t = tk[i]!;
    throw new ErrorExpresion(t.k === 'op' && t.s === ')' ? 'Sobra un paréntesis de cierre.' : 'Sobra algo al final de la expresión.', t.pos);
  }
  return n;
}

/** Removes a leading «<pide> =» (the learner may write the whole equation). */
export function quitarIzquierda(entrada: string, pide: string | undefined): string {
  const k = entrada.indexOf('=');
  if (k < 0) return entrada;
  const izq = entrada.slice(0, k).trim();
  if (pide && izq && claveNombre(izq) === claveNombre(pide)) return entrada.slice(k + 1);
  if (!izq) return entrada.slice(k + 1);
  return entrada;
}

/** The names an expression uses (comparison keys). */
export function variablesDe(n: Nodo, out = new Set<string>()): Set<string> {
  switch (n.t) {
    case 'var':
      out.add(n.n);
      break;
    case 'neg':
    case 'fn':
      variablesDe(n.a, out);
      break;
    case 'num':
    case 'pi':
      break;
    default:
      variablesDe(n.a, out);
      variablesDe(n.b, out);
  }
  return out;
}

export type Entorno = Record<string, number>;

export function paralelo(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return (a * b) / (a + b);
}

/** Evaluates at a point (keys as claveNombre gives them); an unknown name is NaN. */
export function evaluar(n: Nodo, e: Entorno): number {
  switch (n.t) {
    case 'num':
      return n.v;
    case 'pi':
      return Math.PI;
    case 'var':
      return e[n.n] ?? NaN;
    case 'neg':
      return -evaluar(n.a, e);
    case '+':
      return evaluar(n.a, e) + evaluar(n.b, e);
    case '-':
      return evaluar(n.a, e) - evaluar(n.b, e);
    case '*':
      return evaluar(n.a, e) * evaluar(n.b, e);
    case '/':
      return evaluar(n.a, e) / evaluar(n.b, e);
    case '^':
      return Math.pow(evaluar(n.a, e), evaluar(n.b, e));
    case 'par':
      return paralelo(evaluar(n.a, e), evaluar(n.b, e));
    case 'fn': {
      const x = evaluar(n.a, e);
      switch (n.f) {
        case 'sqrt':
          return Math.sqrt(x);
        case 'exp':
          return Math.exp(x);
        case 'ln':
          return Math.log(x);
        case 'log10':
          return Math.log10(x);
        case 'abs':
          return Math.abs(x);
      }
    }
  }
}

// ------------------------------------------------------------------ dimensions

/** Exponents of kg, m, s, A, K. */
export type Dimension = readonly [number, number, number, number, number];
export const SIN_DIMENSION: Dimension = [0, 0, 0, 0, 0];

const UNIDADES: Record<string, Dimension> = {
  '': SIN_DIMENSION,
  '1': SIN_DIMENSION,
  '%': SIN_DIMENSION,
  rad: SIN_DIMENSION,
  '°': SIN_DIMENSION,
  dB: SIN_DIMENSION,
  V: [1, 2, -3, -1, 0],
  A: [0, 0, 0, 1, 0],
  Ω: [1, 2, -3, -2, 0],
  S: [-1, -2, 3, 2, 0],
  F: [-1, -2, 4, 2, 0],
  H: [1, 2, -2, -2, 0],
  s: [0, 0, 1, 0, 0],
  Hz: [0, 0, -1, 0, 0],
  W: [1, 2, -3, 0, 0],
  C: [0, 0, 1, 1, 0],
  J: [1, 2, -2, 0, 0],
  K: [0, 0, 0, 0, 1],
  m: [0, 1, 0, 0, 0],
  kg: [1, 0, 0, 0, 0],
};

const sumar = (a: Dimension, b: Dimension, k = 1): Dimension => a.map((x, i) => x + k * b[i]!) as unknown as Dimension;
const escalar = (a: Dimension, k: number): Dimension => a.map((x) => x * k) as unknown as Dimension;
export const mismaDimension = (a: Dimension, b: Dimension) => a.every((x, i) => Math.abs(x - b[i]!) < 1e-9);
export const sinDimension = (a: Dimension) => mismaDimension(a, SIN_DIMENSION);

/** A unit as the class files write it: V, Ω, A/V, A·s, V^2, 1/s, Ω·m… (null: unknown unit). */
export function dimensionDeUnidad(u: string): Dimension | null {
  const s = u.trim().replace(/\s+/g, '').replace(/[·*×]/g, '·').replace('Ohm', 'Ω').replace('ohm', 'Ω');
  if (s in UNIDADES) return UNIDADES[s]!;
  let d: Dimension = SIN_DIMENSION;
  let signo = 1;
  let i = 0;
  while (i < s.length) {
    if (s[i] === '/') {
      signo = -1;
      i++;
      continue;
    }
    if (s[i] === '·') {
      i++;
      continue;
    }
    const m = /^([A-Za-zΩ°%]+|1)(\^(-?\d+(?:\.\d+)?))?/.exec(s.slice(i));
    if (!m) return null;
    const base = UNIDADES[m[1]!];
    if (!base) return null;
    d = sumar(d, base, signo * (m[3] ? Number(m[3]) : 1));
    i += m[0].length;
  }
  return d;
}

const NOMBRES_BASE = ['kg', 'm', 's', 'A', 'K'];
/** A dimension in words for the messages: V, A, Ω… when it is one, otherwise kg·m²… */
export function textoDimension(d: Dimension): string {
  if (sinDimension(d)) return 'adimensional';
  for (const u of ['V', 'A', 'Ω', 'S', 'F', 'H', 's', 'Hz', 'W', 'C', 'J', 'K', 'm']) if (mismaDimension(d, UNIDADES[u]!)) return u;
  // V·s, A/V, V/s… (one or two named units)
  for (const a of ['V', 'A', 'Ω', 's', 'F', 'W']) for (const b of ['V', 'A', 'Ω', 's', 'F', 'W']) {
    if (a !== b && mismaDimension(d, sumar(UNIDADES[a]!, UNIDADES[b]!))) return `${a}·${b}`;
    if (a !== b && mismaDimension(d, sumar(UNIDADES[a]!, UNIDADES[b]!, -1))) return `${a}/${b}`;
  }
  return d
    .map((x, i) => (Math.abs(x) < 1e-9 ? '' : `${NOMBRES_BASE[i]}${x === 1 ? '' : `^${Math.round(x * 100) / 100}`}`))
    .filter(Boolean)
    .join('·');
}

export class ErrorDimension extends Error {}

/** The dimension of an expression, given each variable's; throws ErrorDimension (in Spanish) when it does not add up. */
export function dimensionDe(n: Nodo, dims: Record<string, Dimension>): Dimension {
  const d = (x: Nodo): Dimension => dimensionDe(x, dims);
  switch (n.t) {
    case 'num':
    case 'pi':
      return SIN_DIMENSION;
    case 'var': {
      const r = dims[n.n];
      if (!r) throw new ErrorDimension(`No se sabe la unidad de ${n.n}.`);
      return r;
    }
    case 'neg':
      return d(n.a);
    case '+':
    case '-':
    case 'par': {
      const a = d(n.a);
      const b = d(n.b);
      if (!mismaDimension(a, b)) {
        const que = n.t === 'par' ? 'pone en paralelo' : n.t === '+' ? 'suma' : 'resta';
        throw new ErrorDimension(`No cuadran las unidades: ${que} ${textoDimension(a)} con ${textoDimension(b)}.`);
      }
      return a;
    }
    case '*':
      return sumar(d(n.a), d(n.b));
    case '/':
      return sumar(d(n.a), d(n.b), -1);
    case '^': {
      const a = d(n.a);
      const b = d(n.b);
      if (!sinDimension(b)) throw new ErrorDimension('Un exponente no puede tener unidades.');
      if (sinDimension(a)) return a;
      if (variablesDe(n.b).size) throw new ErrorDimension('Algo con unidades solo se eleva a un número fijo.');
      return escalar(a, evaluar(n.b, {}));
    }
    case 'fn': {
      const a = d(n.a);
      if (n.f === 'sqrt') return escalar(a, 0.5);
      if (n.f === 'abs') return a;
      if (!sinDimension(a)) throw new ErrorDimension(`Lo que va dentro de ${n.f} no puede tener unidades (tiene ${textoDimension(a)}).`);
      return SIN_DIMENSION;
    }
  }
}

// ------------------------------------------------------------------ printing

const PRIORIDAD: Record<string, number> = { '+': 1, '-': 1, par: 2, '*': 3, '/': 3, neg: 4, '^': 5 };

/**
 * The expression written for people, in the lessons' text markup (lib/leccion11/texto.ts: «g_{m}»): «−», «·», «∥»,
 * with each variable's symbol (`sim`, by comparison key) when given.
 */
export function escribir(n: Nodo, sim: (clave: string) => string = (k) => k): string {
  const num = (v: number) => {
    const s = Number.isInteger(v) ? String(v) : String(Number(v.toPrecision(6)));
    return s.replace('.', ',').replace(/e([+-]?\d+)/, (_, x: string) => `·10^{${Number(x)}}`);
  };
  const w = (x: Nodo, padre: number, derecha = false): string => {
    const p = x.t === 'num' || x.t === 'var' || x.t === 'pi' || x.t === 'fn' ? 9 : PRIORIDAD[x.t]!;
    const s = cuerpo(x);
    return p < padre || (derecha && p === padre && (x.t === '-' || x.t === '/' || x.t === '+' || x.t === '*')) ? `(${s})` : s;
  };
  const cuerpo = (x: Nodo): string => {
    switch (x.t) {
      case 'num':
        return x.v < 0 ? `−${num(-x.v)}` : num(x.v);
      case 'pi':
        return 'π';
      case 'var':
        return sim(x.n);
      case 'neg':
        return `−${w(x.a, 4)}`;
      case 'fn':
        return x.f === 'sqrt' ? `√(${cuerpo(x.a)})` : x.f === 'abs' ? `|${cuerpo(x.a)}|` : `${x.f}(${cuerpo(x.a)})`;
      case '^':
        return `${w(x.a, 6)}^{${cuerpo(x.b)}}`;
      case '+':
        return `${w(x.a, 1)} + ${w(x.b, 1, true)}`;
      case '-':
        return `${w(x.a, 1)} − ${w(x.b, 1, true)}`;
      case 'par':
        return `${w(x.a, 2)} ∥ ${w(x.b, 2)}`;
      case '*':
        return `${w(x.a, 3)}·${w(x.b, 3, true)}`;
      case '/':
        return `${w(x.a, 3)}/${w(x.b, 3, true)}`;
    }
  };
  return cuerpo(n);
}
