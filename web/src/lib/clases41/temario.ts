// 4.1 (owner's point 11, the complete syllabus): a course's classes — its course class of 4.0 first (the opening
// class, its routes, ids and stored progress unchanged), then one class per chapter of the course in the order of
// lib/aprendizaje/cursos.ts (a part in two courses, cap49–cap52, is one class listed by both). A chapter's class is
// compiled from contenido/clases41/<parte>.yaml (contenido/clases40.py) to libro/clases41/<parte>.json, and its key
// — in the routes, the stores and the projection — is the part id, as a course class's is the course id.
// Pure: runs in Node.

import { CURSO, CURSOS, type Curso } from '../aprendizaje/cursos.ts';
import type { ItemClase } from '../clases40/progreso.ts';
import type { IndiceClases40, IndiceTemario41 } from '../clases40/tipos.ts';

export type EstadoClase = 'hecha' | 'empezada' | 'sin-empezar';

export interface ClaseDelTemario {
  /** The class key: the course id (the course class) or the part id (a chapter's class). */
  clave: string;
  tipo: 'curso' | 'capitulo';
  /** The part of the course (none for the course class). */
  parte?: string;
  /** The compiled class's title, or null when the part has no class yet. */
  titulo: string | null;
  minutos: number | null;
  estado: 'borrador' | 'final' | null;
  /** The other courses that list the same class (a chapter in two courses). */
  otrosCursos: string[];
}

/** Whether a key names a class of the syllabus (a part of some course) rather than a course. */
export function esClaveDeCapitulo(clave: string): boolean {
  return !CURSO.has(clave) && CURSOS.some((c) => c.partes.includes(clave));
}

/** The courses whose syllabus lists a part, in the table's order. */
export function cursosDeClase(parte: string): Curso[] {
  return CURSOS.filter((c) => c.partes.includes(parte));
}

/** A course's classes in order: its course class, then one per part (with or without a class yet). */
export function clasesDelCurso(curso: string, ind40: IndiceClases40 | null, ind41: IndiceTemario41 | null): ClaseDelTemario[] {
  const c = CURSO.get(curso);
  if (!c) return [];
  const e = ind40?.cursos[curso];
  const out: ClaseDelTemario[] = [{ clave: curso, tipo: 'curso', titulo: e?.titulo ?? null, minutos: e?.minutos ?? null, estado: e?.estado ?? null, otrosCursos: [] }];
  for (const p of c.partes) {
    const x = ind41?.clases[p];
    out.push({
      clave: p,
      tipo: 'capitulo',
      parte: p,
      titulo: x?.titulo ?? null,
      minutos: x?.minutos ?? null,
      estado: x?.estado ?? null,
      otrosCursos: cursosDeClase(p)
        .map((y) => y.id)
        .filter((y) => y !== curso),
    });
  }
  return out;
}

/** Where the learner is in a class, from the store `clases` (its item «<clave>» and its cards «<clave>/<id>»). */
export function estadoClase(items: Record<string, unknown>, clave: string): { estado: EstadoClase; tarjetas: number } {
  const it = items[clave] as ItemClase | undefined;
  let tarjetas = 0;
  const pre = `${clave}/`;
  for (const [k, v] of Object.entries(items)) if (k.startsWith(pre) && v && typeof v === 'object' && (v as { hecho?: unknown }).hecho) tarjetas++;
  const estado: EstadoClase = it?.completada ? 'hecha' : it?.iniciada || tarjetas ? 'empezada' : 'sin-empezar';
  return { estado, tarjetas };
}

/** A course's classes done, of those written (the course class and the chapters' that exist). */
export function avanceTemario(items: Record<string, unknown>, clases: ClaseDelTemario[]): { hechas: number; escritas: number; total: number } {
  const escritas = clases.filter((c) => c.titulo !== null);
  return { hechas: escritas.filter((c) => estadoClase(items, c.clave).estado === 'hecha').length, escritas: escritas.length, total: clases.length };
}
