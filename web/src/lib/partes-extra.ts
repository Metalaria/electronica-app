// 1.2 (consolas-A): the parts that are not in the book — the «Consolas por dentro» course, one part «consola-<maquina>»
// per console of the «Consolas» explorer — published by scripts/lecciones11.mjs as libro/lecciones11/partes.json
// (scripts/consolas11.mjs) and merged into the book's index when the app starts (lib/datos.ts iniciar) and by
// scripts/conceptos11.mjs. Pure (no DOM, no fetch): the unit tests import it.

import type { Indice, InfoParte } from './tipos';

export const TIPO_CONSOLA = 'consola';
/**
 * 2.3 (brymen23): the hands-on lessons of the bench instruments, one part per instrument (scripts/instrumentos11.mjs):
 * «Aprenda a usar el Brymen BM869s» (brymen) and the FNIRSI's (fnirsi), in the course «Taller e instrumentos».
 */
export const TIPO_INSTRUMENTO = 'instrumento';
export const PARTES_INSTRUMENTO = ['brymen', 'fnirsi'];

/** A part that is not in the book (a console's or an instrument's lessons): no page to read, only lessons. */
export function esParteExtra(info: { tipo?: string } | null | undefined): boolean {
  return info?.tipo === TIPO_CONSOLA || info?.tipo === TIPO_INSTRUMENTO;
}

/**
 * The book's index with the extra parts added after its own, with tipo «consola» (or «instrumento» when the file says
 * so); a book part is never replaced, and an entry without a title or a list of sections is ignored. They are in no
 * volume, so the reader's contents and its reading order (lib/datos.ts ordenLectura) leave them out; courses, lessons,
 * progress and mastery see them like chapters.
 */
export function mezclarPartes(i: Indice, extra: Record<string, InfoParte> | null | undefined): Indice {
  if (!extra || typeof extra !== 'object') return i;
  const partes = { ...i.partes };
  for (const [p, info] of Object.entries(extra))
    if (!partes[p] && info && typeof info.titulo === 'string' && Array.isArray(info.secciones)) partes[p] = { ...info, tipo: info.tipo === TIPO_INSTRUMENTO ? TIPO_INSTRUMENTO : TIPO_CONSOLA };
  return { ...i, partes };
}
