// 4.0 (app40b): the statistics the measurement-and-design blocks share — Student's t (the coverage factor of the
// book's GUM section, cap47 «Evaluar la incertidumbre: el método de la GUM», label sec-new-47-gum, printed 48.4:
// «el factor de cobertura k es el valor de la t de Student para ese número de grados de libertad y un 95,45 %»), the
// mean and the standard deviation with n − 1 (its type A evaluation), percentiles and a histogram (the Monte Carlo of
// a design). Pure: runs in Node.


/** ln Γ(x), Lanczos (g = 7, n = 9): far better than the 4 significant figures any k is written with. */
export function lnGamma(x: number): number {
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lnGamma(1 - x);
  x -= 1;
  let a = c[0]!;
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += c[i]! / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

/** Continued fraction of the regularised incomplete beta (modified Lentz). */
function fraccionBeta(a: number, b: number, x: number): number {
  const TINY = 1e-300;
  let c = 1;
  let d = 1 - ((a + b) * x) / (a + 1);
  if (Math.abs(d) < TINY) d = TINY;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 300; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((a + m2 - 1) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + m2 + 1));
    d = 1 + aa * d;
    if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-15) break;
  }
  return h;
}

/** I_x(a, b), the regularised incomplete beta function. */
export function betaIncompleta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const ln = lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x);
  const bt = Math.exp(ln);
  return x < (a + 1) / (a + b + 2) ? (bt * fraccionBeta(a, b, x)) / a : 1 - (bt * fraccionBeta(b, a, 1 - x)) / b;
}

/** P(|T| ≤ t) for Student's t with ν degrees of freedom (ν may be fractional; Infinity: the normal). */
export function probabilidadCentralT(t: number, nu: number): number {
  if (!(t > 0)) return 0;
  if (!Number.isFinite(nu)) return erf(t / Math.SQRT2);
  return 1 - betaIncompleta(nu / (nu + t * t), nu / 2, 0.5);
}

/** erf(x) (Abramowitz–Stegun 7.1.26 is too coarse for k: a series and a continued fraction instead). */
export function erf(x: number): number {
  const s = Math.sign(x);
  const z = Math.abs(x);
  if (z < 3) {
    // Taylor series, alternating: converges quickly for |x| < 3
    let suma = z;
    let termino = z;
    for (let n = 1; n < 200; n++) {
      termino *= (-z * z) / n;
      const t = termino / (2 * n + 1);
      suma += t;
      if (Math.abs(t) < 1e-17 * Math.abs(suma)) break;
    }
    return (s * 2 * suma) / Math.sqrt(Math.PI);
  }
  // complementary continued fraction for the tail
  let f = 0;
  for (let n = 60; n >= 1; n--) f = n / 2 / (z + f);
  const erfc = Math.exp(-z * z) / Math.sqrt(Math.PI) / (z + f);
  return s * (1 - erfc);
}

/**
 * The coverage probability of the book's k = 2 with infinitely many degrees of freedom: «95,45 %, con más precisión»,
 * that is P(|Z| ≤ 2) = erf(√2) = 0,954 50 (so that ν = ∞ gives k = 2 exactly).
 */
export const P_COBERTURA = erf(Math.SQRT2);

/**
 * The coverage factor k: the t of Student with ν degrees of freedom whose central interval holds `p` (the book's
 * 95,45 %). ν = Infinity gives 2,00; the book's table (block after the Welch–Satterthwaite formula) is 4,53 for ν = 2,
 * 3,31 for 3, 2,87 for 4, 2,65 for 5, 2,37 for 8, 2,28 for 10, 2,13 for 20 and 2,05 for 50.
 */
export function factorCobertura(nu: number, p = P_COBERTURA): number {
  if (!(nu > 0)) return NaN;
  let lo = 0;
  let hi = 1;
  while (probabilidadCentralT(hi, nu) < p && hi < 1e7) hi *= 2;
  for (let i = 0; i < 200; i++) {
    const m = (lo + hi) / 2;
    if (probabilidadCentralT(m, nu) < p) lo = m;
    else hi = m;
    if (hi - lo < 1e-12 * hi) break;
  }
  return (lo + hi) / 2;
}

export function media(xs: readonly number[]): number {
  return xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : NaN;
}

/** The standard deviation with n − 1 (the book's s, the type A evaluation). NaN with fewer than two values. */
export function desviacionTipica(xs: readonly number[]): number {
  if (xs.length < 2) return NaN;
  const m = media(xs);
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1));
}

/** The p-quantile (0..1) of sorted values, linear between neighbours. */
export function cuantil(ordenados: readonly number[], p: number): number {
  if (!ordenados.length) return NaN;
  const h = (ordenados.length - 1) * Math.min(1, Math.max(0, p));
  const i = Math.floor(h);
  const a = ordenados[i]!;
  const b = ordenados[Math.min(ordenados.length - 1, i + 1)]!;
  return a + (h - i) * (b - a);
}

/** The shortest interval that holds a fraction `p` of sorted values (GUM Supplement 1, as the book's code does). */
export function intervaloMasCorto(ordenados: readonly number[], p = P_COBERTURA): [number, number] {
  const n = ordenados.length;
  if (!n) return [NaN, NaN];
  const m = Math.max(1, Math.min(n - 1, Math.round(p * n)));
  let mejor = 0;
  for (let i = 1; i + m < n; i++) if (ordenados[i + m]! - ordenados[i]! < ordenados[mejor + m]! - ordenados[mejor]!) mejor = i;
  return [ordenados[mejor]!, ordenados[Math.min(n - 1, mejor + m)]!];
}

export interface Histograma {
  /** Edges of the bins (n + 1 values, increasing). */
  bordes: number[];
  cuentas: number[];
  /** Values below the first edge or above the last one (none when the edges come from the data). */
  fuera: number;
}

/** A histogram of `xs` in `n` equal bins from `min` to `max` (by default the data's own). */
export function histograma(xs: readonly number[], n: number, min?: number, max?: number): Histograma {
  const finitos = xs.filter(Number.isFinite);
  let lo = min ?? Math.min(...finitos);
  let hi = max ?? Math.max(...finitos);
  if (!finitos.length || !Number.isFinite(lo) || !Number.isFinite(hi)) return { bordes: [], cuentas: [], fuera: 0 };
  if (hi === lo) {
    const d = Math.abs(lo) * 1e-6 || 1e-12;
    lo -= d;
    hi += d;
  }
  const k = Math.max(1, Math.round(n));
  const ancho = (hi - lo) / k;
  const bordes = Array.from({ length: k + 1 }, (_, i) => lo + i * ancho);
  const cuentas = new Array<number>(k).fill(0);
  let fuera = 0;
  for (const x of finitos) {
    if (x < lo || x > hi) {
      fuera++;
      continue;
    }
    const i = Math.min(k - 1, Math.floor((x - lo) / ancho));
    cuentas[i]!++;
  }
  return { bordes, cuentas, fuera };
}

/** A standard normal draw from a uniform generator (Box–Muller; one of the pair). */
export function normalDe(rnd: () => number): number {
  let u = 0;
  while (u <= 0) u = rnd();
  const v = rnd();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
