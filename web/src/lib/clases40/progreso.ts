// 4.0 (master classes): the learner's data of the classes, in five synchronised stores (lib/esquemas.ts,
// lib/sincronizacion/registro.svelte.ts; all new keys, so no migration and FORMATO_DATOS unchanged):
//
//   clases               «<curso>» → the class (prediction, where the learner is, first completion);
//                        «<curso>/<tarjeta>» → a card (done, first try, attempts, hints, solution seen, its state)
//   clases-errores       «<curso>/<error>» → the times a misconception was shown, and where
//   clases-examenes      «<curso>/<intento>» → an attempt of the exam simulation
//   clases-proyectos     «<curso>/<etapa>» → the checks and the measurement of a stage of the course project
//   clases-diagnosticos  «<curso>» → the diagnostic test
//
// Every item carries its time `t`; two devices' versions of an item are merged without loss where it matters (union of
// misconception events, earliest first answer and completion, newest state), so the merges are commutative,
// associative and idempotent (sincronizacion/registro.svelte.ts `unir`): each field is merged on its own, by an order
// that depends only on that field's own value and time (never on the item's `t`, which the merge itself changes), with
// a deterministic tie-break, so three devices give the same result in any order. Pure: runs in Node.
//
// The closing problem of a class is an attempt of `clases-examenes` too, under «<curso>/cierre» (never an exam
// simulation's id, which is a time in base 36): so its «solution seen» is merged like the exam's and never lost.

import type { Bloque40, Cierre40, ClaseCompilada, CriterioRubrica, ParteExamen } from './tipos.ts';

export const CLAVE_CLASES = 'clases';
export const CLAVE_ERRORES = 'clases-errores';
export const CLAVE_EXAMENES = 'clases-examenes';
export const CLAVE_PROYECTOS = 'clases-proyectos';
export const CLAVE_DIAGNOSTICOS = 'clases-diagnosticos';

/** The largest state a card may keep (JSON characters). */
export const MAXIMO_ESTADO = 16_384;
/** Misconception events kept per item (the newest). */
export const MAXIMO_EVENTOS = 40;

const esObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const esTiempo = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const opTiempo = (v: unknown) => v === undefined || esTiempo(v);
const esNumero = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const minimo = (a: number | undefined, b: number | undefined) => (a === undefined ? b : b === undefined ? a : Math.min(a, b));
const maximo = (a: number | undefined, b: number | undefined) => (a === undefined ? b : b === undefined ? a : Math.max(a, b));
const json = (v: unknown) => JSON.stringify(v) ?? '';
/** Of two versions the newer; on a tie, the larger serialisation (deterministic). */
const masNuevo = <T extends { t: number }>(a: T, b: T): T => (a.t !== b.t ? (a.t > b.t ? a : b) : json(a) >= json(b) ? a : b);
/** Of two values with their own times (undefined: older than any), the newer; on a tie, the larger serialisation. */
const masNuevoCon = <T>(a: T, ta: number | undefined, b: T, tb: number | undefined): 'a' | 'b' => {
  const x = ta ?? -1;
  const y = tb ?? -1;
  return x !== y ? (x > y ? 'a' : 'b') : json(a) >= json(b) ? 'a' : 'b';
};

/** The id of the closing problem's attempt in `clases-examenes`. */
export const idCierre = (curso: string) => `${curso}/cierre`;

// ------------------------------------------------------------------ clases

export interface Prediccion {
  valor?: number;
  opcion?: number;
  texto?: string;
  t: number;
  /** When the class began on the device that wrote it (from then it is the class's prediction and does not change). */
  fijada?: number;
}

export interface ItemClase {
  t: number;
  prediccion?: Prediccion;
  /** When block 1 was first opened: from then the prediction is kept as it was. */
  iniciada?: number;
  /** Where the learner is: the block and the card's index in it. */
  ultimo?: { bloque: string; n: number; t: number };
  /** First completion of the class (the closing block delivered). */
  completada?: number;
  /** When the diagnostic test was offered and skipped (not asked again). */
  diagnosticoSaltado?: number;
}

export interface ItemTarjeta {
  t: number;
  /** First completion (right, or closed after seeing the solution). */
  hecho?: number;
  /** The first graded answer: its time and whether it was right (XP, mastery and the misconceptions count it). */
  primera?: { t: number; bien: boolean };
  intentos?: number;
  pistas?: number;
  /** When the solution was first seen (no XP for the card). */
  solucion?: number;
  /** The card's own state (opaque; < MAXIMO_ESTADO): the derivation's steps, an example's phase, a widget's state. */
  estado?: unknown;
  estadoT?: number;
  /** The result a widget published (the class question compares it), and when it was published. */
  resultado?: { valor?: number; incertidumbre?: number; k?: number; nuEf?: number; simulado?: boolean; unidad?: string; resumen?: string; bien?: boolean };
  resultadoT?: number;
}

export function itemClaseValido(v: unknown): v is ItemClase {
  if (!esObjeto(v) || !esTiempo(v.t)) return false;
  if (v.prediccion !== undefined) {
    const p = v.prediccion;
    if (!esObjeto(p) || !esTiempo(p.t)) return false;
    if (p.valor !== undefined && !esNumero(p.valor)) return false;
    if (p.opcion !== undefined && !(Number.isInteger(p.opcion) && (p.opcion as number) >= 0)) return false;
    if (p.texto !== undefined && (typeof p.texto !== 'string' || p.texto.length > 2000)) return false;
    if (!opTiempo(p.fijada)) return false;
  }
  if (v.ultimo !== undefined) {
    const u = v.ultimo;
    if (!esObjeto(u) || typeof u.bloque !== 'string' || !Number.isInteger(u.n) || (u.n as number) < 0 || !esTiempo(u.t)) return false;
  }
  return opTiempo(v.iniciada) && opTiempo(v.completada) && opTiempo(v.diagnosticoSaltado);
}

export function itemTarjetaValido(v: unknown): v is ItemTarjeta {
  if (!esObjeto(v) || !esTiempo(v.t)) return false;
  if (v.primera !== undefined && !(esObjeto(v.primera) && esTiempo(v.primera.t) && typeof v.primera.bien === 'boolean')) return false;
  for (const k of ['intentos', 'pistas'] as const) if (v[k] !== undefined && !(Number.isInteger(v[k]) && (v[k] as number) >= 0)) return false;
  if (v.estado !== undefined && json(v.estado).length > MAXIMO_ESTADO) return false;
  if (v.resultado !== undefined && !esObjeto(v.resultado)) return false;
  return opTiempo(v.hecho) && opTiempo(v.solucion) && opTiempo(v.estadoT) && opTiempo(v.resultadoT);
}

/** An item of the store `clases`: a class («<curso>») or a card («<curso>/<tarjeta>»). */
export function itemClasesValido(id: string, v: unknown): boolean {
  return id.includes('/') ? itemTarjetaValido(v) : itemClaseValido(v);
}

/**
 * Of two predictions, the one the class keeps: a locked one (written before the class began on its device) over an
 * open one, the earliest lock between two locked ones, the newest between two open ones; ties by the serialisation.
 * A total order on the prediction alone, so the merge is associative.
 */
export function prediccionQueQueda(a: Prediccion, b: Prediccion): Prediccion {
  const fa = a.fijada !== undefined;
  const fb = b.fijada !== undefined;
  if (fa !== fb) return fa ? a : b;
  if (fa && a.fijada !== b.fijada) return a.fijada! < b.fijada! ? a : b;
  if (!fa && a.t !== b.t) return a.t > b.t ? a : b;
  return json(a) >= json(b) ? a : b;
}

export function unirItemClase(a: ItemClase, b: ItemClase): ItemClase {
  const r: ItemClase = { t: Math.max(a.t, b.t) };
  const p = a.prediccion && b.prediccion ? prediccionQueQueda(a.prediccion, b.prediccion) : (a.prediccion ?? b.prediccion);
  if (p) r.prediccion = p;
  const iniciada = minimo(a.iniciada, b.iniciada);
  if (iniciada !== undefined) r.iniciada = iniciada;
  const ultimo = a.ultimo && b.ultimo ? masNuevo(a.ultimo, b.ultimo) : (a.ultimo ?? b.ultimo);
  if (ultimo) r.ultimo = ultimo;
  const completada = minimo(a.completada, b.completada);
  if (completada !== undefined) r.completada = completada;
  const saltado = minimo(a.diagnosticoSaltado, b.diagnosticoSaltado);
  if (saltado !== undefined) r.diagnosticoSaltado = saltado;
  return r;
}

export function unirItemTarjeta(a: ItemTarjeta, b: ItemTarjeta): ItemTarjeta {
  const r: ItemTarjeta = { t: Math.max(a.t, b.t) };
  const hecho = minimo(a.hecho, b.hecho);
  if (hecho !== undefined) r.hecho = hecho;
  const primera = a.primera && b.primera ? (a.primera.t !== b.primera.t ? (a.primera.t < b.primera.t ? a.primera : b.primera) : a.primera.bien ? b.primera : a.primera) : (a.primera ?? b.primera);
  if (primera) r.primera = primera;
  const intentos = maximo(a.intentos, b.intentos);
  if (intentos !== undefined) r.intentos = intentos;
  const pistas = maximo(a.pistas, b.pistas);
  if (pistas !== undefined) r.pistas = pistas;
  const solucion = minimo(a.solucion, b.solucion);
  if (solucion !== undefined) r.solucion = solucion;
  // the newest state and the newest result, each by its own time (estadoT, resultadoT)
  const conEstado = [a, b].filter((x) => x.estado !== undefined);
  if (conEstado.length) {
    const x = conEstado.length === 2 ? (masNuevoCon(a.estado, a.estadoT, b.estado, b.estadoT) === 'a' ? a : b) : conEstado[0]!;
    r.estado = x.estado;
    if (x.estadoT !== undefined) r.estadoT = x.estadoT;
  }
  const conResultado = [a, b].filter((x) => x.resultado !== undefined);
  if (conResultado.length) {
    const x = conResultado.length === 2 ? (masNuevoCon(a.resultado, a.resultadoT, b.resultado, b.resultadoT) === 'a' ? a : b) : conResultado[0]!;
    r.resultado = x.resultado;
    if (x.resultadoT !== undefined) r.resultadoT = x.resultadoT;
  }
  return r;
}

export function unirItemClases(id: string, a: unknown, b: unknown): unknown {
  if (id.includes('/')) {
    if (!itemTarjetaValido(a)) return b;
    if (!itemTarjetaValido(b)) return a;
    return unirItemTarjeta(a, b);
  }
  if (!itemClaseValido(a)) return b;
  if (!itemClaseValido(b)) return a;
  return unirItemClase(a, b);
}

const CAMPOS_TARJETA = ['hecho', 'primera', 'intentos', 'pistas', 'solucion', 'estado', 'estadoT', 'resultado', 'resultadoT'];
const CAMPOS_CLASE = ['prediccion', 'iniciada', 'ultimo', 'completada', 'diagnosticoSaltado'];
const tiene = (v: unknown, campos: string[]) => esObjeto(v) && campos.some((k) => k in v);

/**
 * The merge of the synchronisation file, which does not give the item's id: a card and a class are told apart by
 * their fields (they share only `t`); two bare {t} merge to the newer time either way.
 */
export function unirItemClasesSinId(a: unknown, b: unknown): unknown {
  const tarjeta = tiene(a, CAMPOS_TARJETA) || tiene(b, CAMPOS_TARJETA);
  const clase = tiene(a, CAMPOS_CLASE) || tiene(b, CAMPOS_CLASE);
  if (tarjeta && !clase) return unirItemClases('x/y', a, b);
  if (clase && !tarjeta) return unirItemClases('x', a, b);
  if (!tarjeta && !clase) return esObjeto(a) && esObjeto(b) && esTiempo(a.t) && esTiempo(b.t) ? (a.t >= b.t ? a : b) : esObjeto(a) ? a : b;
  // (fields of both kinds: a damaged item; the newer one, the same on every device)
  if (!esObjeto(a) || !esObjeto(b)) return esObjeto(a) ? a : b;
  return Number(a.t) !== Number(b.t) ? (Number(a.t) > Number(b.t) ? a : b) : json(a) >= json(b) ? a : b;
}

// ------------------------------------------------------------------ clases-errores

export interface EventoError {
  /** Where it was shown: «clase:analogica/concepto-ce», «diagnostico:analogica/diag-1», «examen:…». */
  o: string;
  t: number;
}

export interface ItemError {
  t: number;
  eventos: EventoError[];
}

export function itemErrorValido(v: unknown): v is ItemError {
  return esObjeto(v) && esTiempo(v.t) && Array.isArray(v.eventos) && v.eventos.length <= MAXIMO_EVENTOS * 2 && v.eventos.every((e) => esObjeto(e) && typeof e.o === 'string' && e.o.length < 200 && esTiempo(e.t));
}

export function unirItemError(a: ItemError, b: ItemError): ItemError {
  const m = new Map<string, EventoError>();
  for (const e of [...a.eventos, ...b.eventos]) m.set(`${e.t}|${e.o}`, { o: e.o, t: e.t });
  const eventos = [...m.values()].sort((x, y) => x.t - y.t || (x.o < y.o ? -1 : x.o > y.o ? 1 : 0)).slice(-MAXIMO_EVENTOS);
  return { t: Math.max(a.t, b.t), eventos };
}

/** The item with one more event (at most one per place and millisecond). */
export function anotarEvento(item: ItemError | undefined, o: string, t: number): ItemError {
  const base: ItemError = item ?? { t: 0, eventos: [] };
  return unirItemError(base, { t: Math.max(t, base.t + 1), eventos: [{ o, t }] });
}

// ------------------------------------------------------------------ clases-examenes

export interface ParteIntento {
  /** Last change of the part's answers (its approach, number, self-assessment): the newest part wins a merge. */
  t?: number;
  /** The learner's approach (free text). */
  planteamiento?: string;
  /** The number or expression written. */
  respuesta?: string;
  /** The solution was opened before delivering (no XP for this part). */
  solucion?: number;
  /** Self-assessment of each criterion that is not automatic: 0 no, 0.5 partly, 1 yes. */
  autoevaluacion?: Record<string, 0 | 0.5 | 1>;
  /** The automatic criteria's verdict at delivery. */
  auto?: Record<string, boolean>;
}

export interface ItemExamen {
  t: number;
  /** Start (ms) and the time allowed (min). */
  inicio: number;
  limite: number;
  partes: Record<string, ParteIntento>;
  /** Delivered (ms); after it only the self-assessment changes. */
  entregado?: number;
  /** Delivered after the time ran out. */
  fueraDeTiempo?: boolean;
  /** Self-assessment finished (the mark is final). */
  evaluado?: number;
}

export function itemExamenValido(v: unknown): v is ItemExamen {
  if (!esObjeto(v) || !esTiempo(v.t) || !esTiempo(v.inicio) || !esNumero(v.limite) || !esObjeto(v.partes)) return false;
  for (const p of Object.values(v.partes)) {
    if (!esObjeto(p)) return false;
    if (p.planteamiento !== undefined && (typeof p.planteamiento !== 'string' || p.planteamiento.length > 8000)) return false;
    if (p.respuesta !== undefined && (typeof p.respuesta !== 'string' || p.respuesta.length > 500)) return false;
    if (!opTiempo(p.solucion) || !opTiempo(p.t)) return false;
    if (p.autoevaluacion !== undefined && (!esObjeto(p.autoevaluacion) || !Object.values(p.autoevaluacion).every((x) => x === 0 || x === 0.5 || x === 1))) return false;
    if (p.auto !== undefined && (!esObjeto(p.auto) || !Object.values(p.auto).every((x) => typeof x === 'boolean'))) return false;
  }
  return opTiempo(v.entregado) && opTiempo(v.evaluado) && (v.fueraDeTiempo === undefined || typeof v.fueraDeTiempo === 'boolean');
}

const sinSolucion = (p: ParteIntento): ParteIntento => {
  const { solucion: _s, ...resto } = p;
  return resto;
};

/**
 * Two versions of a part: the one written at delivery first (second review of 4.0: it carries `auto`, the automatic
 * criteria's verdict, which delivery writes on every part — a later edit of the answer from a device that had not
 * seen the delivery has no `auto` and must not wipe those points), else the newer answers (by the part's own time);
 * with equal rank and time, field by field (each the larger serialisation, so nothing written is dropped for a tie);
 * the earliest «solution seen» (it is never lost). The self-assessment, written after delivery, goes with the part
 * delivered (that device has `auto`), so the newest of those wins. A lexicographic choice: commutative, associative
 * and idempotent.
 */
export function unirParteIntento(a: ParteIntento, b: ParteIntento): ParteIntento {
  const ra = a.auto ? 1 : 0;
  const rb = b.auto ? 1 : 0;
  const ta = a.t ?? -1;
  const tb = b.t ?? -1;
  let p: ParteIntento;
  if (ra !== rb) p = sinSolucion(ra > rb ? a : b);
  else if (ta !== tb) p = sinSolucion(ta > tb ? a : b);
  else {
    const x = sinSolucion(a) as Record<string, unknown>;
    const y = sinSolucion(b) as Record<string, unknown>;
    const r: Record<string, unknown> = {};
    for (const k of [...new Set([...Object.keys(x), ...Object.keys(y)])].sort())
      r[k] = k in x && k in y ? (json(x[k]) >= json(y[k]) ? x[k] : y[k]) : k in x ? x[k] : y[k];
    p = r as ParteIntento;
  }
  const s = minimo(a.solucion, b.solucion);
  if (s !== undefined) p.solucion = s;
  return p;
}

/**
 * Two versions of an attempt, field by field: each part by unirParteIntento, the earliest start, delivery and end of
 * the self-assessment, «out of time» if either says so, the longest time allowed.
 */
export function unirItemExamen(a: ItemExamen, b: ItemExamen): ItemExamen {
  const partes: Record<string, ParteIntento> = {};
  for (const id of [...new Set([...Object.keys(a.partes), ...Object.keys(b.partes)])].sort()) {
    const x = a.partes[id];
    const y = b.partes[id];
    partes[id] = x && y ? unirParteIntento(x, y) : { ...(x ?? y)! };
  }
  const r: ItemExamen = { t: Math.max(a.t, b.t), inicio: Math.min(a.inicio, b.inicio), limite: Math.max(a.limite, b.limite), partes };
  const ent = minimo(a.entregado, b.entregado);
  if (ent !== undefined) r.entregado = ent;
  if (a.fueraDeTiempo || b.fueraDeTiempo) r.fueraDeTiempo = true;
  else if (a.fueraDeTiempo === false || b.fueraDeTiempo === false) r.fueraDeTiempo = false;
  const ev = minimo(a.evaluado, b.evaluado);
  if (ev !== undefined) r.evaluado = ev;
  return r;
}

/** The points of one part: automatic criteria by the verdict, the others by the self-assessment. */
export function puntosParte(rubrica: CriterioRubrica[], p: ParteIntento | undefined): number {
  let s = 0;
  for (const c of rubrica) {
    if (c.auto) s += p?.auto?.[c.id] ? c.puntos : 0;
    else s += c.puntos * (p?.autoevaluacion?.[c.id] ?? 0);
  }
  return s;
}

export function notaExamen(partes: ParteExamen[], it: ItemExamen): { puntos: number; total: number } {
  let puntos = 0;
  let total = 0;
  for (const p of partes) {
    total += p.puntos;
    puntos += puntosParte(p.rubrica, it.partes[p.id]);
  }
  return { puntos: Math.round(puntos * 100) / 100, total };
}

/** Every non-automatic criterion of every part has a self-assessment. */
export function autoevaluacionCompleta(partes: ParteExamen[], it: ItemExamen): boolean {
  return partes.every((p) => p.rubrica.every((c) => c.auto || it.partes[p.id]?.autoevaluacion?.[c.id] !== undefined));
}

// ------------------------------------------------------------------ clases-proyectos

export interface ItemEtapa {
  t: number;
  /** Each check: ticked or not, and when it last changed. */
  marcas: Record<string, { v: boolean; t: number }>;
  medida?: { valor: number; t: number };
}

export function itemEtapaValido(v: unknown): v is ItemEtapa {
  return (
    esObjeto(v) &&
    esTiempo(v.t) &&
    esObjeto(v.marcas) &&
    Object.values(v.marcas).every((m) => esObjeto(m) && typeof m.v === 'boolean' && esTiempo(m.t)) &&
    (v.medida === undefined || (esObjeto(v.medida) && esNumero(v.medida.valor) && esTiempo(v.medida.t)))
  );
}

export function unirItemEtapa(a: ItemEtapa, b: ItemEtapa): ItemEtapa {
  const marcas: ItemEtapa['marcas'] = {};
  for (const id of new Set([...Object.keys(a.marcas), ...Object.keys(b.marcas)])) {
    const x = a.marcas[id];
    const y = b.marcas[id];
    marcas[id] = x && y ? (x.t !== y.t ? (x.t > y.t ? x : y) : x.v ? x : y) : (x ?? y)!;
  }
  const r: ItemEtapa = { t: Math.max(a.t, b.t), marcas };
  const m = a.medida && b.medida ? masNuevo(a.medida, b.medida) : (a.medida ?? b.medida);
  if (m) r.medida = m;
  return r;
}

// ------------------------------------------------------------------ clases-diagnosticos

export interface ItemDiagnostico {
  t: number;
  respuestas: Record<string, { opcion?: number; estimacion?: number; bien: boolean }>;
  terminado?: number;
}

export function itemDiagnosticoValido(v: unknown): v is ItemDiagnostico {
  return (
    esObjeto(v) &&
    esTiempo(v.t) &&
    esObjeto(v.respuestas) &&
    Object.values(v.respuestas).every((r) => esObjeto(r) && typeof r.bien === 'boolean' && (r.opcion === undefined || Number.isInteger(r.opcion)) && (r.estimacion === undefined || esNumero(r.estimacion))) &&
    opTiempo(v.terminado)
  );
}

export function unirItemDiagnostico(a: ItemDiagnostico, b: ItemDiagnostico): ItemDiagnostico {
  return masNuevo(a, b);
}

// ------------------------------------------------------------------ what an answer does (XP, done)

/**
 * What a widget's `completar` does to its card (CONTRATO_CLASES.md §5.2): `bien: false` is a wrong answer (counted;
 * the card stays open, so a later right answer is still graded); `bien: true` is right (done; XP once, none after the
 * solution); no `bien` is a card that is only read, or a result published (done, never XP); `solucion: true` alone is
 * a solution seen (no XP from then; not done by that).
 */
export function efectoCompletar(r: { bien?: boolean; solucion?: boolean; conResultado: boolean }): { responder: boolean | null; hecha: boolean; solucion: boolean } {
  const hecha = r.bien === true || (r.bien === undefined && (r.conResultado || !r.solucion));
  return { responder: r.bien === undefined ? null : r.bien, hecha, solucion: !!r.solucion };
}

/**
 * What checking an estimate does: the first check is graded; a wrong one shows the result and its decades, so it is
 * the card's solution (done, no XP); any later check (another device, a lost state) never grades again.
 */
export function efectoEstimar(yaRespondida: boolean, bien: boolean): { responder: boolean | null; solucion: boolean; hecha: boolean } {
  if (yaRespondida) return { responder: null, solucion: false, hecha: true };
  return { responder: bien, solucion: !bien, hecha: true };
}

// ------------------------------------------------------------------ derived (the map, resuming)

export type EstadoBloque = 'hecho' | 'en-curso' | 'pendiente';

const tarjetaDe = (items: Record<string, unknown>, curso: string, id: string) => items[`${curso}/${id}`] as ItemTarjeta | undefined;

/** A block is done when its checking card is done; the closing block when its problem was delivered. */
export function bloqueHecho(items: Record<string, unknown>, curso: string, b: Bloque40 | Cierre40): boolean {
  if (b.id === 'cierre') return !!tarjetaDe(items, curso, 'cierre')?.hecho;
  return !!tarjetaDe(items, curso, (b as Bloque40).comprobacion)?.hecho;
}

/** The cards of a block done, and how many it has («Paso n de m»). */
export function avanceBloque(items: Record<string, unknown>, curso: string, b: Bloque40 | Cierre40): { hechas: number; total: number } {
  if (b.id === 'cierre') return { hechas: bloqueHecho(items, curso, b) ? 1 : 0, total: 1 };
  const ts = (b as Bloque40).tarjetas;
  return { hechas: ts.filter((t) => tarjetaDe(items, curso, t.id)?.hecho).length, total: ts.length };
}

export function estadoBloque(items: Record<string, unknown>, curso: string, b: Bloque40 | Cierre40): EstadoBloque {
  if (bloqueHecho(items, curso, b)) return 'hecho';
  const c = items[curso] as ItemClase | undefined;
  const a = avanceBloque(items, curso, b);
  return a.hechas > 0 || c?.ultimo?.bloque === b.id ? 'en-curso' : 'pendiente';
}

/**
 * Whether the class's question is compared with a measurement of the learner's bench (app40e, arreglo 8): one of its
 * `comparar` is a card that publishes a bench measurement — an «incertidumbre» card, or an «escalera» or «diseno» with
 * its bench row (`datos.banco`). The map says «la compara con su medida» only then.
 */
export function comparaConMedida(clase: ClaseCompilada): boolean {
  const tarjetas = new Map(clase.bloques.flatMap((b) => (b.id === 'cierre' ? [] : (b as Bloque40).tarjetas)).map((t) => [t.id, t]));
  return (clase.pregunta_inicial?.comparar ?? []).some((c) => {
    const t = 'tarjeta' in c ? tarjetas.get(c.tarjeta) : undefined;
    if (!t) return false;
    const datos = ('datos' in t ? t.datos : null) as { medida?: unknown; banco?: unknown } | null;
    if (t.tipo === 'incertidumbre') return !!datos?.medida;
    return (t.tipo === 'escalera' || t.tipo === 'diseno') && !!datos?.banco;
  });
}

/** Where «Seguir» takes the learner: the block and card last open if not done, else the first block not done. */
export function dondeSeguir(items: Record<string, unknown>, clase: ClaseCompilada, curso: string): { bloque: string; n: number } | null {
  const c = items[curso] as ItemClase | undefined;
  const u = c?.ultimo;
  if (u) {
    const b = clase.bloques.find((x) => x.id === u.bloque);
    if (b && !bloqueHecho(items, curso, b)) return { bloque: u.bloque, n: b.id === 'cierre' ? 0 : Math.min(u.n, (b as Bloque40).tarjetas.length - 1) };
  }
  for (const b of clase.bloques) {
    if (bloqueHecho(items, curso, b)) continue;
    if (b.id === 'cierre') return { bloque: 'cierre', n: 0 };
    const ts = (b as Bloque40).tarjetas;
    const k = ts.findIndex((t) => !tarjetaDe(items, curso, t.id)?.hecho);
    return { bloque: b.id, n: Math.max(0, k) };
  }
  return null;
}

/**
 * The prediction against a reference value: how far, in the reference's terms («se quedó corto», «se pasó»). For a
 * signed quantity (a gain of −80) the comparison is of the magnitudes when both have the same sign.
 */
export function compararPrediccion(p: number, ref: number): { relativa: number; sentido: 'igual' | 'corto' | 'pasado' | 'signo' } {
  if (!Number.isFinite(p) || !Number.isFinite(ref) || ref === 0) return { relativa: NaN, sentido: 'igual' };
  if (Math.sign(p) !== Math.sign(ref) && p !== 0) return { relativa: (p - ref) / Math.abs(ref), sentido: 'signo' };
  const relativa = (Math.abs(p) - Math.abs(ref)) / Math.abs(ref);
  return { relativa, sentido: Math.abs(relativa) <= 0.05 ? 'igual' : relativa < 0 ? 'corto' : 'pasado' };
}

/** The estimate's verdict: decades away (signed) and whether it is within the tolerance. */
export function veredictoEstimacion(estimacion: number, objetivo: number, tolerancia: number): { decadas: number; bien: boolean; sentido: 'bien' | 'alto' | 'bajo' } {
  const d = Math.log10(Math.abs(estimacion) / Math.abs(objetivo));
  const bien = Math.abs(d) <= tolerancia + 1e-9;
  return { decadas: d, bien, sentido: bien ? 'bien' : d > 0 ? 'alto' : 'bajo' };
}

/** The positions of the estimate's slider: 10 per decade (1, 1.26, 1.58… ×10ⁿ), as numbers. */
export function posicionesEstimar(decadas: [number, number]): number[] {
  const out: number[] = [];
  for (let k = decadas[0] * 10; k <= decadas[1] * 10; k++) out.push(Number((10 ** (k / 10)).toPrecision(3)));
  return out;
}
