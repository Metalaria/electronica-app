// Small shared pieces of practices 1 to 4 of the «Caracterizar el banco» page (appendix M of the book): complex
// numbers, a refusal with a reason the reader can act on, a small least-squares solver and Spanish number text.
// Plain TypeScript (no Svelte): it runs in Node too.

/** A complex number. */
export interface Complejo {
  re: number;
  im: number;
}

export const complejo = (re: number, im = 0): Complejo => ({ re, im });
export const modulo = (z: Complejo): number => Math.hypot(z.re, z.im);
/** Argument in degrees, (−180, 180]. */
export const faseGrados = (z: Complejo): number => (Math.atan2(z.im, z.re) * 180) / Math.PI;
export const sumar = (a: Complejo, b: Complejo): Complejo => ({ re: a.re + b.re, im: a.im + b.im });
export const restar = (a: Complejo, b: Complejo): Complejo => ({ re: a.re - b.re, im: a.im - b.im });
export const escalar = (a: Complejo, k: number): Complejo => ({ re: a.re * k, im: a.im * k });
export function multiplicar(a: Complejo, b: Complejo): Complejo {
  return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re };
}
export function dividir(a: Complejo, b: Complejo): Complejo {
  const d = b.re * b.re + b.im * b.im;
  return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
}
export function polar(r: number, grados: number): Complejo {
  const a = (grados * Math.PI) / 180;
  return { re: r * Math.cos(a), im: r * Math.sin(a) };
}
export function media(z: readonly Complejo[]): Complejo {
  const s = z.reduce(sumar, complejo(0));
  return escalar(s, 1 / z.length);
}

/**
 * Why the app does not give a result: the same refusals the owner's tool makes (and a few of the app's own),
 * each with a sentence in Spanish («usted») that says what to change. `tipo` is for tests and for the page.
 */
export class RechazoBanco extends Error {
  readonly tipo: string;
  constructor(tipo: string, mensaje: string) {
    super(mensaje);
    this.tipo = tipo;
    this.name = 'RechazoBanco';
  }
}

/**
 * Solves the square system A·x = b in place by Gaussian elimination with partial pivoting. A is n×n, row-major.
 * Null when it is singular (fewer independent samples than unknowns).
 */
export function resolver(a: Float64Array, b: Float64Array, n: number): Float64Array | null {
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let f = c + 1; f < n; f++) if (Math.abs(a[f * n + c]!) > Math.abs(a[p * n + c]!)) p = f;
    const piv = a[p * n + c]!;
    if (!Number.isFinite(piv) || Math.abs(piv) < 1e-12) return null;
    if (p !== c) {
      for (let k = 0; k < n; k++) {
        const t = a[c * n + k]!;
        a[c * n + k] = a[p * n + k]!;
        a[p * n + k] = t;
      }
      const t = b[c]!;
      b[c] = b[p]!;
      b[p] = t;
    }
    for (let f = c + 1; f < n; f++) {
      const m = a[f * n + c]! / piv;
      if (m === 0) continue;
      for (let k = c; k < n; k++) a[f * n + k] = a[f * n + k]! - m * a[c * n + k]!;
      b[f] = b[f]! - m * b[c]!;
    }
  }
  const x = new Float64Array(n);
  for (let f = n - 1; f >= 0; f--) {
    let s = b[f]!;
    for (let k = f + 1; k < n; k++) s -= a[f * n + k]! * x[k]!;
    x[f] = s / a[f * n + f]!;
  }
  return x;
}

/** The minimum of f on [a, b] by golden-section search (f is assumed to have one minimum there). */
export function minimoDorado(f: (x: number) => number, a: number, b: number, pasos = 80): number {
  const g = (Math.sqrt(5) - 1) / 2;
  let x1 = b - g * (b - a);
  let x2 = a + g * (b - a);
  let f1 = f(x1);
  let f2 = f(x2);
  for (let k = 0; k < pasos; k++) {
    if (f1 <= f2) {
      b = x2;
      x2 = x1;
      f2 = f1;
      x1 = b - g * (b - a);
      f1 = f(x1);
    } else {
      a = x1;
      x1 = x2;
      f1 = f2;
      x2 = a + g * (b - a);
      f2 = f(x2);
    }
  }
  return (a + b) / 2;
}

/** A number with `decimales` decimals, decimal comma and a true minus sign: «−54,6». */
export function num(v: number, decimales: number): string {
  const t = v.toFixed(decimales);
  return (Number(t) === 0 ? t.replace('-', '') : t).replace('-', '−').replace('.', ',');
}

/** A signed percentage: «+0,04 %», «−9,96 %». */
export function porcentaje(v: number, decimales = 2): string {
  const t = num(v, decimales);
  return `${v > 0 && Number(v.toFixed(decimales)) !== 0 ? '+' : ''}${t} %`;
}
