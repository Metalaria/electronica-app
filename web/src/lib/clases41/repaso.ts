// 4.1 (owner's point 10): the spaced review of the misconceptions. A misconception the learner showed (a wrong option
// of a concept question or of the diagnostic test, a typical wrong form of a derivation, a broken assumption: the
// store `clases-errores`) comes back as a question on later days until it is mastered.
//
// The calendar (a Leitner box, in calendar days of the device's time zone):
//   - the day after the misconception was shown, it is due;
//   - each right answer moves it on: due again 3, 7 and 14 days after the answer (DIAS_REPASO);
//   - the fourth right answer in a row masters it: it is not asked again;
//   - a wrong answer, or the misconception shown again anywhere (even when mastered), starts over: due the next day.
// So mastering takes four right answers spread over at least 1 + 3 + 7 + 14 = 25 days. A right answer before its day
// (another device not yet synchronised that answered the same day, or a clock behind) does not count — it neither
// moves the calendar on nor starts it over (review, finding 7) —; a wrong one always starts over. The calendar is
// replayed from the events, never stored. Only a misconception of a class that loads and is still in its catalogue is
// reviewed or counted (erroresRepasables: the same in «#/clases» and in the review; finding 4).
//
// Synchronised as store `clases-repaso` (new, only adds): «<clave>/<error>» → the review's answers (time, right or
// not, which question). The misconception's own events stay in `clases-errores`; the state is derived from both by
// replaying them in time order, so the merge is the union of answers — commutative, associative and idempotent.
// Pure: runs in Node.

import type { EventoError } from '../clases40/progreso.ts';
import type { Bloque40, CursoClases40, ModeloClase, TarjetaConcepto } from '../clases40/tipos.ts';

export const CLAVE_REPASO = 'clases-repaso';
/** Days until the next question after 0, 1, 2 and 3 right answers in a row. */
export const DIAS_REPASO = [1, 3, 7, 14] as const;
/** Right answers in a row that master a misconception. */
export const ACIERTOS_PARA_DOMINAR = 4;
/** Answers kept per misconception (the newest). */
export const MAXIMO_RESPUESTAS = 60;

const DIA_MS = 86_400_000;

export interface RespuestaRepaso {
  t: number;
  bien: boolean;
  /** The question asked («clase:<tarjeta>», «diagnostico:<pregunta>», «recordar»). */
  p: string;
}

export interface ItemRepaso {
  t: number;
  respuestas: RespuestaRepaso[];
}

const esTiempo = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

export function itemRepasoValido(v: unknown): v is ItemRepaso {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const x = v as Record<string, unknown>;
  return (
    esTiempo(x.t) &&
    Array.isArray(x.respuestas) &&
    x.respuestas.length <= MAXIMO_RESPUESTAS * 2 &&
    x.respuestas.every((r) => !!r && typeof r === 'object' && esTiempo((r as RespuestaRepaso).t) && typeof (r as RespuestaRepaso).bien === 'boolean' && typeof (r as RespuestaRepaso).p === 'string' && (r as RespuestaRepaso).p.length < 200)
  );
}

const claveRespuesta = (r: RespuestaRepaso) => `${r.t}|${r.bien ? 1 : 0}|${r.p}`;

/** The union of two versions' answers (each once), in time order, the newest MAXIMO_RESPUESTAS. */
export function unirItemRepaso(a: ItemRepaso, b: ItemRepaso): ItemRepaso {
  const m = new Map<string, RespuestaRepaso>();
  for (const r of [...a.respuestas, ...b.respuestas]) m.set(claveRespuesta(r), { t: r.t, bien: r.bien, p: r.p });
  const respuestas = [...m.values()].sort((x, y) => x.t - y.t || (claveRespuesta(x) < claveRespuesta(y) ? -1 : claveRespuesta(x) > claveRespuesta(y) ? 1 : 0)).slice(-MAXIMO_RESPUESTAS);
  return { t: Math.max(a.t, b.t), respuestas };
}

/** The item with one more answer. */
export function anotarRespuesta(item: ItemRepaso | undefined, r: RespuestaRepaso): ItemRepaso {
  const base: ItemRepaso = item ?? { t: 0, respuestas: [] };
  return unirItemRepaso(base, { t: Math.max(r.t, base.t + 1), respuestas: [r] });
}

/** The local calendar day of a time, as a day count (the device's time zone). */
export function diaLocal(t: number): number {
  const f = new Date(t);
  return Math.round(Date.UTC(f.getFullYear(), f.getMonth(), f.getDate()) / DIA_MS);
}

/** The time (ms) of the local midnight that starts a day count. */
export function inicioDia(dia: number): number {
  const f = new Date(dia * DIA_MS);
  return new Date(f.getUTCFullYear(), f.getUTCMonth(), f.getUTCDate()).getTime();
}

export interface EstadoRepaso {
  /** Right answers in a row since the last failure or showing. */
  aciertos: number;
  /** The local day it is due (dia local), meaningless once mastered. */
  proximo: number;
  dominado: boolean;
  /** When the misconception was last shown. */
  ultimoError: number;
  /** Answers given in the review. */
  respuestas: number;
}

/**
 * The calendar of one misconception, replayed from the times it was shown (store `clases-errores`) and the review's
 * answers, in time order (a showing before an answer at the same millisecond). Null when it was never shown.
 */
export function calendarioRepaso(errores: readonly EventoError[], respuestas: readonly RespuestaRepaso[]): EstadoRepaso | null {
  if (!errores.length) return null;
  const evs = [...errores.map((e) => ({ t: e.t, k: 0 as const, bien: false })), ...respuestas.map((r) => ({ t: r.t, k: 1 as const, bien: r.bien }))].sort((a, b) => a.t - b.t || a.k - b.k || Number(a.bien) - Number(b.bien));
  const s: EstadoRepaso = { aciertos: 0, proximo: 0, dominado: false, ultimoError: 0, respuestas: respuestas.length };
  let empezado = false;
  for (const e of evs) {
    if (e.k === 0) {
      empezado = true;
      s.aciertos = 0;
      s.dominado = false;
      s.ultimoError = e.t;
      s.proximo = diaLocal(e.t) + DIAS_REPASO[0];
      continue;
    }
    // (an answer before the first showing kept in `clases-errores` — its oldest events were trimmed — is history)
    if (!empezado || s.dominado) continue;
    if (e.bien) {
      // (an answer before its day — two devices on the same day, a clock behind — does not count: finding 7)
      if (diaLocal(e.t) < s.proximo) continue;
      s.aciertos++;
      if (s.aciertos >= ACIERTOS_PARA_DOMINAR) s.dominado = true;
      else s.proximo = diaLocal(e.t) + DIAS_REPASO[s.aciertos]!;
    } else {
      s.aciertos = 0;
      s.proximo = diaLocal(e.t) + DIAS_REPASO[0];
    }
  }
  return s;
}

/** Whether it is due on this day (not mastered, its day reached). */
export const pendienteHoy = (s: EstadoRepaso | null, hoy: number) => !!s && !s.dominado && s.proximo <= hoy;

export type ErrorDelCatalogo = NonNullable<CursoClases40['errores']>['errores'][number];

/**
 * The misconceptions the review can ask, each with its class and its catalogue entry: those of a class that loads and
 * still in its catalogue. One whose class was replaced (the example class cap01) or whose id changed is left out —
 * in the count of «#/clases» as in the review page, which both use this (finding 4).
 */
export function erroresRepasables<T extends { clave: string; error: string }>(cal: readonly T[], clases: Readonly<Record<string, CursoClases40 | null | undefined>>): (T & { d: CursoClases40; e: ErrorDelCatalogo })[] {
  const r: (T & { d: CursoClases40; e: ErrorDelCatalogo })[] = [];
  for (const x of cal) {
    const d = clases[x.clave];
    const e = d?.errores?.errores.find((y) => y.id === x.error);
    if (d && e) r.push({ ...x, d, e });
  }
  return r;
}

// ------------------------------------------------------------------ the questions

export interface PreguntaRepaso {
  /** «clase:<tarjeta>» or «diagnostico:<pregunta>». */
  id: string;
  tarjeta: TarjetaConcepto;
  modelo: ModeloClase;
  fijar?: Record<string, number>;
}

/**
 * The questions that can bring a misconception back: the class's concept cards and the diagnostic test's concept
 * questions that have it as a wrong option (and a right one). A misconception that only a derivation's typical wrong
 * form or a broken assumption shows has none: the review then recalls it (its name and explanation) and the learner
 * says whether it is clear.
 */
export function preguntasDeError(d: CursoClases40, error: string): PreguntaRepaso[] {
  const r: PreguntaRepaso[] = [];
  const sirve = (t: TarjetaConcepto) => t.opciones.some((o) => o.error === error) && t.opciones.some((o) => o.bien);
  for (const b of d.clase.bloques) {
    if (b.id === 'cierre') continue;
    for (const t of (b as Bloque40).tarjetas) if (t.tipo === 'concepto' && sirve(t)) r.push({ id: `clase:${t.id}`, tarjeta: t, modelo: d.clase.modelo, fijar: t.fijar });
  }
  for (const q of d.diagnostico?.preguntas ?? []) if (q.tipo === 'concepto' && sirve(q)) r.push({ id: `diagnostico:${q.id}`, tarjeta: q, modelo: d.diagnostico!.modelo, fijar: q.fijar });
  return r;
}

/** The question of this round: the next one in turn (so the same one does not come back every time). */
export function preguntaDeRonda(preguntas: readonly PreguntaRepaso[], respuestas: number): PreguntaRepaso | null {
  return preguntas.length ? preguntas[respuestas % preguntas.length]! : null;
}

/** The options' order of this round (seeded: the same on every device, another each round): indices of the original. */
export function ordenOpciones(n: number, semilla: string): number[] {
  let h = 2166136261;
  for (const c of semilla) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const r = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    const j = h % (i + 1);
    [r[i], r[j]] = [r[j]!, r[i]!];
  }
  return r;
}
