// 4.0 (app40b, owner's point 4): a value made of up to N parts of the learner's inventory, in series and in parallel.
// Every series–parallel network of k parts is a series or a parallel join of two smaller ones, so the networks of
// 1 … N parts are built level by level from the inventory's values (inventario.ts disponibles), each with the parts it
// uses (counted against the quantity the learner wrote, when he wrote one). A network keeps its leaves, so the Monte
// Carlo of a design varies each real part on its own (diseno.ts), and its worst-case tolerance is the network's value
// with every part at the end of its band that moves it most (a series sum and a parallel join both move monotonically
// with each part).
//
// The search (second review of 4.0: the pruning centred on the position's nominal value missed the value «Céntrelo»
// or the learner wanted — 3,9 % off where 0,31 % existed):
// - a level is built COMPLETE (every join, as numbers in flat arrays; a network object only for what is returned)
//   while the joins it needs fit a budget (MAX_EXHAUSTIVO, counted over all levels): the owner's nine resistors give
//   every network of four parts, so any value asked for gets the true nearest;
// - a level beyond the budget is never stored: it is SEARCHED for each value asked for (`cerca`). A join is monotonic
//   in each side, so for each network x of a complete level the best partner is next to the value the join needs
//   (a binary search in a complete level, or the same search one level down for a level that is not complete);
// - one network per value (the fewest parts), except with counted quantities: then up to ALTERNATIVAS networks of the
//   same value made of different parts are kept, so that a feasible equivalent is not thrown away for one that runs
//   out (two positions sharing the one 10 kΩ the learner has).
// The texts are written at the end, for the networks returned. Pure: runs in Node.

import { textoValor, type PiezaDisponible } from './inventario.ts';

/** A network: one part, or a series / parallel join of networks. */
export type Red = { t: 'pieza'; i: number } | { t: 'serie' | 'paralelo'; h: Red[] };

export interface Combinacion {
  red: Red;
  /** The parts (indices into the available parts) and how many of each. */
  usos: Map<number, number>;
  /** How many parts in all. */
  n: number;
  /** The nominal equivalent value (SI). */
  valor: number;
  /** «2 kΩ + 330 Ω» */
  texto: string;
}

/** The value of a network with the parts at `v` (one value per leaf, in leaf order) or at their nominal values. */
export function valorRed(r: Red, partes: readonly number[]): number {
  if (r.t === 'pieza') return partes[r.i]!;
  const vs = r.h.map((h) => valorRed(h, partes));
  return r.t === 'serie' ? vs.reduce((s, x) => s + x, 0) : 1 / vs.reduce((s, x) => s + 1 / x, 0);
}

/** The leaves of a network, in order (the part index of each). */
export function hojas(r: Red, out: number[] = []): number[] {
  if (r.t === 'pieza') out.push(r.i);
  else for (const h of r.h) hojas(h, out);
  return out;
}

/** Evaluates a network with one value per LEAF (two leaves of the same part are two physical parts). */
export function valorConHojas(r: Red, valoresHojas: readonly number[]): number {
  let k = 0;
  const ir = (x: Red): number => {
    if (x.t === 'pieza') return valoresHojas[k++]!;
    const vs = x.h.map(ir);
    return x.t === 'serie' ? vs.reduce((s, y) => s + y, 0) : 1 / vs.reduce((s, y) => s + 1 / y, 0);
  };
  return ir(r);
}

/** «2 kΩ + 330 Ω», «(2 kΩ + 330 Ω) ∥ 10 kΩ» (the larger first); `unidad` Ω or F. */
export function textoRed(r: Red, partes: readonly PiezaDisponible[], unidad: string, dentro = false): string {
  if (r.t === 'pieza') return textoValor(partes[r.i]!.valor, unidad);
  const vs = partes.map((p) => p.valor);
  const hijos = [...r.h].sort((a, b) => valorRed(b, vs) - valorRed(a, vs));
  const t = hijos.map((h) => textoRed(h, partes, unidad, true)).join(r.t === 'serie' ? ' + ' : ' ∥ ');
  return dentro ? `(${t})` : t;
}

/** Joins two networks of the same kind into one (a + (b + c) is a + b + c). */
function unir(t: 'serie' | 'paralelo', a: Red, b: Red): Red {
  const hijos = (x: Red) => (x.t === t ? x.h : [x]);
  return { t, h: [...hijos(a), ...hijos(b)] };
}

/** The capacitors' series and parallel are the resistors' parallel and series. */
function valorDe(r: Red, partes: readonly PiezaDisponible[], capacidad: boolean): number {
  if (!capacidad) return valorRed(r, partes.map((p) => p.valor));
  const inv = (x: Red): Red => (x.t === 'pieza' ? x : { t: x.t === 'serie' ? 'paralelo' : 'serie', h: x.h.map(inv) });
  return valorRed(inv(r), partes.map((p) => p.valor));
}

/** A network as a combination (its uses, parts, value and text), e.g. one saved by the learner. */
export function combinacionDeRed(red: Red, partes: readonly PiezaDisponible[], capacidad = false): Combinacion | null {
  const hs = hojas(red);
  if (!hs.length || hs.some((i) => !partes[i])) return null;
  const usos = new Map<number, number>();
  for (const i of hs) usos.set(i, (usos.get(i) ?? 0) + 1);
  const valor = valorDe(red, partes, capacidad);
  if (!(valor > 0) || !Number.isFinite(valor)) return null;
  return { red, usos, n: hs.length, valor, texto: textoRed(red, partes, capacidad ? 'F' : 'Ω') };
}

export interface OpcionesCombinar {
  /** Most parts per position (1..4). */
  maxPartes: number;
  /** Capacitors: series and parallel swap their arithmetic. */
  capacidad?: boolean;
  /** Most networks returned per number of parts (shared among the targets; default LIMITE_NIVEL). */
  limite?: number;
  /** A value the networks are wanted near (kept for older callers: one more target). */
  objetivo?: number;
  /** The values the networks are wanted near: the position's nominal, the value that centres the specification… */
  objetivos?: number[];
  /** Joins allowed to build complete levels (tests force the searched levels with a small one). */
  presupuesto?: number;
}

/** Networks returned per level, the joins spent on complete levels, and a complete catalogue's largest size. */
export const LIMITE_NIVEL = 2000;
export const MAX_EXHAUSTIVO = 200_000;
export const LISTA_COMPLETA = 6000;
/** Networks of the same value kept when the quantities are counted. */
export const ALTERNATIVAS = 3;
/** Partners tried on each side of the value a join needs (a complete level), and nets asked of a searched level. */
const VENTANA = 2;
const VENTANA_BUSCADA = 4;
/** Networks a searched level adds to a catalogue per target. */
const BUSCADAS_LISTA = 40;

/** A network found: its value, its leaves (part indices) and how it is built (a complete level's entry, or a join). */
interface Hallada {
  valor: number;
  hojas: number[];
  arbol: Arbol;
}
type Arbol = { t: 'nivel'; n: number; k: number } | { t: 'serie' | 'paralelo'; x: Arbol; y: Arbol };

/** A complete level: every network of exactly n parts kept, sorted by value, in flat arrays. */
interface Nivel {
  n: number;
  valor: Float64Array;
  /** n leaves per network. */
  hojas: Int32Array;
  /** How each is built: the smaller side's size (0 for a single part), the two entries and the join (0 series). */
  a: Uint8Array;
  ia: Int32Array;
  ib: Int32Array;
  t: Uint8Array;
}

/** The value of joining two networks: a sum (resistors in series, capacitors in parallel) or a reciprocal sum. */
const juntar = (t: 'serie' | 'paralelo', capacidad: boolean, x: number, y: number) => ((t === 'serie') !== capacidad ? x + y : (x * y) / (x + y));
/** The value y must have so that joining it to x gives T (NaN: no y does; the join stays on one side of T). */
function necesario(t: 'serie' | 'paralelo', capacidad: boolean, x: number, T: number): number {
  if ((t === 'serie') !== capacidad) return T > x ? T - x : NaN;
  return x > T ? 1 / (1 / T - 1 / x) : NaN;
}
const TIPOS = ['serie', 'paralelo'] as const;

/**
 * The networks of 1 … maxPartes of some parts: complete levels while the budget lasts, searched ones beyond (see the
 * header). Build it once per position; `cerca` and `lista` are then cheap for a complete inventory.
 */
export class Buscador {
  readonly partes: readonly PiezaDisponible[];
  readonly N: number;
  readonly capacidad: boolean;
  readonly niveles: Nivel[] = [];
  /** The highest level built complete (≥ 1). */
  readonly completos: number;
  private readonly contadas: boolean;
  private readonly clave = (v: number) => Math.round(Math.log(v) * 1e10);

  constructor(partes: readonly PiezaDisponible[], o: Pick<OpcionesCombinar, 'maxPartes' | 'capacidad' | 'presupuesto'>) {
    this.partes = partes;
    this.N = Math.max(1, Math.min(4, Math.round(o.maxPartes)));
    this.capacidad = !!o.capacidad;
    this.contadas = partes.some((p) => p.cantidad !== null);
    let presupuesto = Math.max(0, o.presupuesto ?? MAX_EXHAUSTIVO);
    // (value key → the leaf signatures kept with it, or the fewest parts when quantities are not counted)
    const vistos = new Map<number, string[] | number>();
    // level 1: one entry per part (two items of one value are already one part: inventario.ts disponibles)
    const uno: { v: number; i: number }[] = [];
    partes.forEach((p, i) => {
      if (!(p.valor > 0) || !Number.isFinite(p.valor) || p.cantidad === 0) return;
      const k = this.clave(p.valor);
      if (vistos.has(k)) return;
      vistos.set(k, this.contadas ? [String(i)] : 1);
      uno.push({ v: p.valor, i });
    });
    uno.sort((x, y) => x.v - y.v);
    this.niveles[1] = {
      n: 1,
      valor: Float64Array.from(uno, (x) => x.v),
      hojas: Int32Array.from(uno, (x) => x.i),
      a: new Uint8Array(uno.length),
      ia: new Int32Array(uno.length),
      ib: new Int32Array(uno.length),
      t: new Uint8Array(uno.length),
    };
    let completos = 1;
    for (let n = 2; n <= this.N; n++) {
      let pares = 0;
      for (let a = 1; a <= n / 2; a++) {
        const A = this.niveles[a]!.valor.length;
        const B = this.niveles[n - a]!.valor.length;
        pares += 2 * (a === n - a ? (A * (A + 1)) / 2 : A * B);
      }
      // (two parts are always built complete for an inventory of a few hundred values: the searched levels lean on it)
      if (pares > presupuesto && !(n === 2 && pares <= 4 * MAX_EXHAUSTIVO)) break;
      presupuesto = Math.max(0, presupuesto - pares);
      this.niveles[n] = this.construir(n, vistos, pares);
      completos = n;
    }
    this.completos = completos;
  }

  /** Every join of two complete levels into level n (deduplicated by value, the counts respected). */
  private construir(n: number, vistos: Map<number, string[] | number>, pares: number): Nivel {
    // (flat typed arrays sized for every join: no object per network)
    const cap = Math.max(1, pares);
    const val = new Float64Array(cap);
    const hs = new Int32Array(cap * n);
    const as = new Uint8Array(cap);
    const ias = new Int32Array(cap);
    const ibs = new Int32Array(cap);
    const ts = new Uint8Array(cap);
    let m = 0;
    const tmp: number[] = new Array(n).fill(0);
    for (let a = 1; a <= n / 2; a++) {
      const A = this.niveles[a]!;
      const B = this.niveles[n - a]!;
      const b = n - a;
      const mismo = a === b;
      for (let i = 0; i < A.valor.length; i++) {
        const x = A.valor[i]!;
        for (let j = mismo ? i : 0; j < B.valor.length; j++) {
          const y = B.valor[j]!;
          for (let q = 0; q < 2; q++) {
            const v = (q === 0) !== this.capacidad ? x + y : (x * y) / (x + y);
            if (!(v > 0) || !Number.isFinite(v)) continue;
            const k = this.clave(v);
            const previo = vistos.get(k);
            if (previo !== undefined && (!this.contadas || (previo as string[]).length >= ALTERNATIVAS)) continue;
            for (let u = 0; u < a; u++) tmp[u] = A.hojas[i * a + u]!;
            for (let u = 0; u < b; u++) tmp[a + u] = B.hojas[j * b + u]!;
            if (this.contadas) {
              if (!this.cabe(tmp)) continue;
              const firma = [...tmp].sort((p, r) => p - r).join(',');
              const l = (previo as string[] | undefined) ?? [];
              if (l.includes(firma)) continue;
              l.push(firma);
              vistos.set(k, l);
            } else vistos.set(k, n);
            val[m] = v;
            for (let u = 0; u < n; u++) hs[m * n + u] = tmp[u]!;
            as[m] = a;
            ias[m] = i;
            ibs[m] = j;
            ts[m] = q;
            m++;
          }
        }
      }
    }
    const orden = new Uint32Array(m);
    for (let k = 0; k < m; k++) orden[k] = k;
    orden.sort((x, y) => val[x]! - val[y]! || x - y);
    const L: Nivel = { n, valor: new Float64Array(m), hojas: new Int32Array(m * n), a: new Uint8Array(m), ia: new Int32Array(m), ib: new Int32Array(m), t: new Uint8Array(m) };
    for (let r = 0; r < m; r++) {
      const k = orden[r]!;
      L.valor[r] = val[k]!;
      L.a[r] = as[k]!;
      L.ia[r] = ias[k]!;
      L.ib[r] = ibs[k]!;
      L.t[r] = ts[k]!;
      for (let u = 0; u < n; u++) L.hojas[r * n + u] = hs[k * n + u]!;
    }
    return L;
  }

  /** Whether these leaves fit the quantities the learner wrote (a part not counted never runs out). */
  private cabe(h: readonly number[]): boolean {
    if (!this.contadas) return true;
    for (let u = 0; u < h.length; u++) {
      const c = this.partes[h[u]!]!.cantidad;
      if (c === null) continue;
      let k = 0;
      for (let w = 0; w < h.length; w++) if (h[w] === h[u]) k++;
      if (k > c) return false;
    }
    return true;
  }

  private hojasDe(L: Nivel, k: number): number[] {
    return Array.from(L.hojas.subarray(k * L.n, (k + 1) * L.n));
  }

  private entrada(L: Nivel, k: number): Hallada {
    return { valor: L.valor[k]!, hojas: this.hojasDe(L, k), arbol: { t: 'nivel', n: L.n, k } };
  }

  /** The first index of a complete level whose value is ≥ y. */
  private static indice(v: Float64Array, y: number): number {
    let lo = 0;
    let hi = v.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (v[m]! < y) lo = m + 1;
      else hi = m;
    }
    return lo;
  }

  /** The k entries of a complete level nearest y (in its logarithm). */
  private vecinosCompleto(L: Nivel, y: number, k: number): number[] {
    const v = L.valor;
    if (!v.length) return [];
    if (!(y > 0) || !Number.isFinite(y)) {
      // (below every value: the smallest; above: the largest)
      const out: number[] = [];
      if (y === Infinity) for (let j = v.length - 1; j >= 0 && out.length < k; j--) out.push(j);
      else for (let j = 0; j < v.length && out.length < k; j++) out.push(j);
      return out;
    }
    let d = Buscador.indice(v, y);
    let i = d - 1;
    const out: number[] = [];
    while (out.length < k && (i >= 0 || d < v.length)) {
      if (d >= v.length || (i >= 0 && Math.log(y / v[i]!) <= Math.log(v[d]! / y))) out.push(i--);
      else out.push(d++);
    }
    return out;
  }

  /** Whether the leaves of entry i of X and of entry j of Y (or of a found network) fit the quantities. */
  private cabenJuntas(X: Nivel, i: number, Y: Nivel | null, j: number, h: Hallada | null): boolean {
    if (!this.contadas) return true;
    const tmp: number[] = [];
    for (let u = 0; u < X.n; u++) tmp.push(X.hojas[i * X.n + u]!);
    if (h) tmp.push(...h.hojas);
    else for (let u = 0; u < Y!.n; u++) tmp.push(Y!.hojas[j * Y!.n + u]!);
    return this.cabe(tmp);
  }

  /** The networks of exactly n parts nearest T: a complete level's neighbours, or the search of the header. */
  private buscarNivel(n: number, T: number, k: number): Hallada[] {
    const L = this.niveles[n];
    if (L) return this.vecinosCompleto(L, T, k).map((j) => this.entrada(L, j));
    // (what is kept while searching is plain numbers; the networks are built for the k kept)
    const mejores = new Mejores<{ t: 0 | 1; a: number; i: number; j: number; h: Hallada | null; v: number }>(k);
    const lT = Math.log(T);
    for (let a = 1; a <= n / 2; a++) {
      const b = n - a;
      // (the side iterated is a complete level; the other is searched next to the value the join needs)
      const X = this.niveles[a];
      if (!X) continue;
      const Y = this.niveles[b] ?? null;
      for (let i = 0; i < X.valor.length; i++) {
        const x = X.valor[i]!;
        for (let q = 0 as 0 | 1; q < 2; q = (q + 1) as 0 | 1) {
          const t = TIPOS[q]!;
          const y = necesario(t, this.capacidad, x, T);
          // (no partner reaches T: the nearest is the smallest partner for a sum, the largest for a reciprocal sum)
          const yy = Number.isNaN(y) ? ((t === 'serie') !== this.capacidad ? 0 : Infinity) : y;
          // (a bound: a series join is above x, a parallel one below it — no partner brings it nearer than x itself)
          const cota = (t === 'serie') !== this.capacidad ? (x > T ? Math.log(x) - lT : 0) : x < T ? lT - Math.log(x) : 0;
          if (!mejores.cabe(cota)) continue;
          if (Y) {
            const d0 = yy === Infinity ? Y.valor.length : yy === 0 ? 0 : Buscador.indice(Y.valor, yy);
            for (let j = Math.max(0, d0 - VENTANA); j < Math.min(Y.valor.length, d0 + VENTANA); j++) {
              const v = juntar(t, this.capacidad, x, Y.valor[j]!);
              if (!(v > 0) || !Number.isFinite(v)) continue;
              const dist = Math.abs(Math.log(v) - lT);
              if (!mejores.cabe(dist) || !this.cabenJuntas(X, i, Y, j, null)) continue;
              mejores.poner(dist, { t: q, a, i, j, h: null, v });
            }
          } else {
            for (const h of this.buscarNivel(b, yy === 0 ? Number.MIN_VALUE : yy === Infinity ? Number.MAX_VALUE : yy, VENTANA_BUSCADA)) {
              const v = juntar(t, this.capacidad, x, h.valor);
              if (!(v > 0) || !Number.isFinite(v)) continue;
              const dist = Math.abs(Math.log(v) - lT);
              if (!mejores.cabe(dist) || !this.cabenJuntas(X, i, null, 0, h)) continue;
              mejores.poner(dist, { t: q, a, i, j: 0, h, v });
            }
          }
        }
      }
    }
    return mejores.lista().map((m) => {
      const X = this.niveles[m.a]!;
      const b = n - m.a;
      const y: Hallada = m.h ?? this.entrada(this.niveles[b]!, m.j);
      return { valor: m.v, hojas: [...this.hojasDe(X, m.i), ...y.hojas], arbol: { t: TIPOS[m.t]!, x: { t: 'nivel', n: m.a, k: m.i }, y: y.arbol } };
    });
  }

  /** Builds the network of a found one. */
  red(h: Hallada | Arbol): Red {
    const ar = 'arbol' in h ? h.arbol : h;
    if (ar.t === 'nivel') {
      const L = this.niveles[ar.n]!;
      if (ar.n === 1) return { t: 'pieza', i: L.hojas[ar.k]! };
      const a = L.a[ar.k]!;
      return unir(L.t[ar.k] ? 'paralelo' : 'serie', this.red({ t: 'nivel', n: a, k: L.ia[ar.k]! }), this.red({ t: 'nivel', n: ar.n - a, k: L.ib[ar.k]! }));
    }
    return unir(ar.t, this.red(ar.x), this.red(ar.y));
  }

  private combinacion(h: Hallada): Combinacion {
    const usos = new Map<number, number>();
    for (const i of h.hojas) usos.set(i, (usos.get(i) ?? 0) + 1);
    const red = this.red(h);
    return { red, usos, n: h.hojas.length, valor: h.valor, texto: textoRed(red, this.partes, this.capacidad ? 'F' : 'Ω') };
  }

  /** Found networks, deduplicated (one per value — the fewest parts —, or alternatives of other parts when counted). */
  private unicas(hs: Hallada[]): Hallada[] {
    const por = new Map<number, Hallada[]>();
    const out: Hallada[] = [];
    for (const h of [...hs].sort((x, y) => x.hojas.length - y.hojas.length)) {
      const k = this.clave(h.valor);
      const l = por.get(k) ?? [];
      if (l.length && (!this.contadas || l.length >= ALTERNATIVAS)) continue;
      const firma = [...h.hojas].sort((x, y) => x - y).join(',');
      if (l.some((o) => [...o.hojas].sort((x, y) => x - y).join(',') === firma)) continue;
      l.push(h);
      por.set(k, l);
      out.push(h);
    }
    return out;
  }

  /** Whether every level up to N is complete (the networks returned are then the true nearest). */
  get exhaustivo(): boolean {
    return this.completos === this.N;
  }

  /** Whether `lista` gives every network of the inventory (app40f: an `optimo` over it is then the true one). */
  get listaCompleta(): boolean {
    return this.exhaustivo && this.total <= LISTA_COMPLETA;
  }

  /** Every network of the complete levels. */
  get total(): number {
    let s = 0;
    for (let n = 1; n <= this.completos; n++) s += this.niveles[n]!.valor.length;
    return s;
  }

  /** The k networks of 1 … N parts nearest T (by the ratio), nearest first; ties: fewer parts. */
  cerca(T: number, k: number): Combinacion[] {
    if (!(T > 0) || !Number.isFinite(T) || k < 1) return [];
    const hs: Hallada[] = [];
    for (let n = 1; n <= this.N; n++) hs.push(...this.buscarNivel(n, T, k));
    const d = (h: Hallada) => Math.abs(Math.log(h.valor / T));
    return this.unicas(hs)
      .sort((x, y) => d(x) - d(y) || x.hojas.length - y.hojas.length || x.valor - y.valor)
      .slice(0, k)
      .map((h) => this.combinacion(h));
  }

  /**
   * The catalogue of a position: every network when the inventory is searched completely and they are not too many;
   * else, per number of parts, the `limite` nearest the targets (shared among them; an even sample of a complete level
   * without targets). Sorted by value.
   */
  lista(objetivos: readonly number[], limite = LIMITE_NIVEL): Combinacion[] {
    const T = objetivos.filter((x) => x > 0 && Number.isFinite(x));
    const hs: Hallada[] = [];
    if (this.exhaustivo && this.total <= LISTA_COMPLETA) {
      for (let n = 1; n <= this.N; n++) for (let j = 0; j < this.niveles[n]!.valor.length; j++) hs.push(this.entrada(this.niveles[n]!, j));
    } else {
      const uno = this.niveles[1]!;
      for (let j = 0; j < uno.valor.length; j++) hs.push(this.entrada(uno, j));
      for (let n = 2; n <= this.N; n++) {
        const L = this.niveles[n];
        if (!T.length) {
          if (!L) continue;
          const paso = Math.max(1, L.valor.length / limite);
          for (let j = 0; j < L.valor.length && j / paso < limite; j = Math.floor(j + paso)) hs.push(this.entrada(L, j));
          continue;
        }
        const k = Math.max(1, Math.floor(limite / T.length));
        // (a searched level gives fewer: the position's card asks `cerca` for the value wanted)
        for (const t of T) hs.push(...this.buscarNivel(n, t, L ? k : Math.min(k, BUSCADAS_LISTA)));
      }
    }
    return this.unicas(hs)
      .sort((x, y) => x.valor - y.valor || x.hojas.length - y.hojas.length)
      .map((h) => this.combinacion(h));
  }
}

/** The k smallest distances seen, with their payloads (a bounded list kept sorted lazily). */
class Mejores<T> {
  private d: number[] = [];
  private x: T[] = [];
  private umbral = Infinity;
  private readonly k: number;
  constructor(k: number) {
    this.k = k;
  }
  cabe(dist: number): boolean {
    return dist <= this.umbral;
  }
  poner(dist: number, v: T): void {
    this.d.push(dist);
    this.x.push(v);
    if (this.d.length >= 4 * this.k + 16) this.recortar();
  }
  private recortar(): void {
    const ord = this.d.map((_, i) => i).sort((p, q) => this.d[p]! - this.d[q]!);
    const keep = ord.slice(0, this.k);
    this.d = keep.map((i) => this.d[i]!);
    this.x = keep.map((i) => this.x[i]!);
    if (this.d.length >= this.k) this.umbral = this.d[this.d.length - 1]!;
  }
  lista(): T[] {
    this.recortar();
    return this.x;
  }
}

/**
 * The networks of 1 … maxPartes of the available parts whose counts fit what the learner has (a part not counted,
 * `cantidad: null`, may be used up to maxPartes times), as the header says; sorted by value.
 */
export function combinaciones(partes: readonly PiezaDisponible[], o: OpcionesCombinar): Combinacion[] {
  const objetivos = [...(o.objetivos ?? []), ...(o.objetivo !== undefined ? [o.objetivo] : [])];
  return new Buscador(partes, o).lista(objetivos, Math.max(1, o.limite ?? LIMITE_NIVEL));
}

/**
 * The worst-case relative deviation of a network's value with each part within ± its tolerance (`tol(i)`: the part's
 * own, or the class's default): every part at the end that moves the value most, up and then down.
 */
export function toleranciaPeor(c: Combinacion, partes: readonly PiezaDisponible[], tol: (p: PiezaDisponible) => number, capacidad = false): { arriba: number; abajo: number } {
  const hs = hojas(c.red);
  const val = (s: number) => {
    const vs = hs.map((i) => partes[i]!.valor * (1 + s * tol(partes[i]!)));
    if (!capacidad) return valorConHojas(c.red, vs);
    const inv = (x: Red): Red => (x.t === 'pieza' ? x : { t: x.t === 'serie' ? 'paralelo' : 'serie', h: x.h.map(inv) });
    return valorConHojas(inv(c.red), vs);
  };
  return { arriba: val(1) / c.valor - 1, abajo: val(-1) / c.valor - 1 };
}

/** The network for an exact value written by hand (one part of the inventory of that value), or null. */
export function combinacionDeValor(todas: readonly Combinacion[], valor: number): Combinacion | null {
  return todas.find((c) => c.n === 1 && Math.abs(c.valor / valor - 1) < 1e-9) ?? null;
}
