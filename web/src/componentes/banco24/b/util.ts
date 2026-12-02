// 2.4: small helpers of the components of practices 1 to 4 of «Caracterizar el banco».

import { numeroCelda, type BancoReferencia, type TablaRef } from '../../../lib/banco24/referencia';

/** A number typed in Spanish style: «995,9», «0,9959 k», «1k», «104,9 µ». Null when it is not one. */
export function leerNumero(t: string): number | null {
  const m = /^\s*([-+]?\d+(?:[.,]\d+)?)\s*([pnuµmkM]?)\s*[A-Za-zΩ]*\s*$/.exec(t);
  if (!m) return null;
  const v = Number(m[1]!.replace(',', '.'));
  const k = { '': 1, p: 1e-12, n: 1e-9, u: 1e-6, µ: 1e-6, m: 1e-3, k: 1e3, M: 1e6 }[m[2] as '' | 'p'] ?? 1;
  return Number.isFinite(v) ? v * k : null;
}

/** The first table of a practice whose headers match every expression given (the file's own words, any case). */
export function tablaConColumnas(r: BancoReferencia | null, etiqueta: string, columnas: RegExp[]): TablaRef | null {
  const p = r?.practicas[etiqueta];
  if (!r || !p) return null;
  for (const id of p.tablas) {
    const t = r.tablas[id];
    if (t && columnas.every((re) => t.columnas.some((c) => re.test(c)))) return t;
  }
  return null;
}

/** A column of a reference table as numbers (cells that are not numbers give null). */
export function columna(t: TablaRef, re: RegExp): (number | null)[] {
  const k = t.columnas.findIndex((c) => re.test(c));
  return k < 0 ? [] : t.filas.map((f) => (f[k] === undefined ? null : numeroCelda(f[k]!)));
}

/** «12,3 %» style progress of a gathering. */
export function textoPares(n: number, de: number): string {
  return `${n} de ${de} parejas`;
}

const PREFIJO_SI: Record<string, number> = { '': 1, p: 1e-12, n: 1e-9, u: 1e-6, µ: 1e-6, m: 1e-3, k: 1e3, M: 1e6 };

/** A cell with a number and a unit («50 µA», «1.696 V», «2 mA») in SI units; null when it is not one. */
export function siCelda(t: string): number | null {
  const m = /^\s*([-+]?\d+(?:\.\d+)?)\s*([pnuµmkM]?)(V|A|Ω|F|Hz)(?![A-Za-z])/.exec(t);
  if (!m) return null;
  return Number(m[1]) * (PREFIJO_SI[m[2]!] ?? 1);
}
