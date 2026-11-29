// 2.3: the sets of part values the band is simulated with, and a netlist with one set applied.
//
// Run 0 is the nominal circuit. Then every corner of the tolerance box (each part at −tol or +tol: 2^k runs, where a
// response that only rises or only falls with each part has its extremes) and a few draws inside the box (uniform,
// from a fixed seed so that the same bench gives the same band), for responses that peak in between (a resonance
// read at a fixed frequency). With more than MAX_VERTICES parts the corners would be too many: then each part alone at
// both ends and more draws.
// Plain TypeScript (no Svelte): it runs in Node too.

import type { Pieza } from './tolerancias.ts';

/** Up to this many parts, every corner is run (2^4 = 16). */
export const MAX_VERTICES = 4;
/** Draws inside the box, besides the corners. */
export const SORTEOS = 6;
/** The fixed seed of the draws. */
export const SEMILLA = 0x2023;

export type Juego = Record<string, number>;

/** A small seeded generator (mulberry32): the same sequence on every run and platform. */
export function generador(semilla: number): () => number {
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The value sets: the nominal one first, then corners (or each part alone at both ends) and seeded draws. */
export function juegosDeValores(piezas: readonly Pieza[], sorteos = SORTEOS, semilla = SEMILLA): Juego[] {
  const nominal: Juego = Object.fromEntries(piezas.map((p) => [p.nombre, p.nominal]));
  const juegos: Juego[] = [nominal];
  if (!piezas.length) return juegos;
  const k = piezas.length;
  if (k <= MAX_VERTICES) {
    for (let m = 0; m < 1 << k; m++) {
      const j: Juego = {};
      piezas.forEach((p, i) => (j[p.nombre] = p.nominal * (1 + ((m >> i) & 1 ? p.tol : -p.tol))));
      juegos.push(j);
    }
  } else {
    for (const p of piezas)
      for (const s of [-1, 1]) juegos.push({ ...nominal, [p.nombre]: p.nominal * (1 + s * p.tol) });
  }
  const azar = generador(semilla);
  const n = k <= MAX_VERTICES ? sorteos : sorteos * 2;
  for (let d = 0; d < n; d++) {
    const j: Juego = {};
    for (const p of piezas) j[p.nombre] = p.nominal * (1 + (2 * azar() - 1) * p.tol);
    juegos.push(j);
  }
  return juegos;
}

/** A value as ngspice reads it, with enough figures (a 5 % change must not be lost to rounding). */
const numero = (v: number) => v.toExponential(6);

/**
 * The netlist with the value of each part of `juego` replaced: the fourth token of the first line that starts with
 * that name (R, C and L lines: name, two nodes, value, then anything such as «IC=…»). Names are compared without case,
 * as ngspice does. A part that is not found is reported, never guessed.
 */
export function aplicarJuego(netlist: string, juego: Juego): { texto: string; faltan: string[] } {
  const lineas = netlist.split('\n');
  const faltan: string[] = [];
  for (const [nombre, valor] of Object.entries(juego)) {
    const re = new RegExp(`^(\\s*${nombre.replace(/[^A-Za-z0-9_]/g, '')}\\s+\\S+\\s+\\S+\\s+)(\\S+)(.*)$`, 'i');
    const i = lineas.findIndex((l) => {
      const m = re.exec(l);
      return !!m && m[1]!.trim().split(/\s+/)[0]!.toLowerCase() === nombre.toLowerCase();
    });
    if (i < 0) {
      faltan.push(nombre);
      continue;
    }
    lineas[i] = lineas[i]!.replace(re, (_t, a: string, _v: string, resto: string) => `${a}${numero(valor)}${resto}`);
  }
  return { texto: lineas.join('\n'), faltan };
}
