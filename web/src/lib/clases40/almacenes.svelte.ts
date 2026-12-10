// 4.0 (master classes): the five stores of the classes in memory (shapes and merges: progreso.ts), each saved through
// its Guardado and synchronised (sincronizacion/registro.svelte.ts). Loaded once in the browser as soon as anything of
// the classes imports this module. XP goes through the app's learning events (lib/aprendizaje/eventos.ts): a card
// gives XP once, never after its solution was opened.

import { guardadoDeRegistro } from '../sincronizacion/guardado';
import { emitir } from '../aprendizaje/eventos';
import {
  CLAVE_CLASES,
  CLAVE_DIAGNOSTICOS,
  CLAVE_ERRORES,
  CLAVE_EXAMENES,
  CLAVE_PROYECTOS,
  MAXIMO_ESTADO,
  idCierre,
  anotarEvento,
  efectoCompletar,
  itemClaseValido,
  itemClasesValido,
  itemDiagnosticoValido,
  itemErrorValido,
  itemEtapaValido,
  itemExamenValido,
  itemTarjetaValido,
  unirItemClases,
  unirItemDiagnostico,
  unirItemError,
  unirItemEtapa,
  unirItemExamen,
  type ItemClase,
  type ItemDiagnostico,
  type ItemError,
  type ItemEtapa,
  type ItemExamen,
  type ItemTarjeta,
  type Prediccion,
} from './progreso';
import type { ResultadoTarjeta } from './tipos';

export const clases40 = $state({
  listo: false,
  clases: {} as Record<string, unknown>,
  errores: {} as Record<string, ItemError>,
  examenes: {} as Record<string, ItemExamen>,
  proyectos: {} as Record<string, ItemEtapa>,
  diagnosticos: {} as Record<string, ItemDiagnostico>,
});

const t = (v: { t: number }) => v.t;

export const guardadoClases = guardadoDeRegistro<unknown>({
  claveAlmacen: CLAVE_CLASES,
  claveSinc: CLAVE_CLASES,
  obtener: () => clases40.clases,
  tiempo: (v) => (v as { t: number }).t,
  unir: (a, b, _base, id) => unirItemClases(id ?? '', a, b),
});
export const guardadoErrores = guardadoDeRegistro<ItemError>({
  claveAlmacen: CLAVE_ERRORES,
  claveSinc: CLAVE_ERRORES,
  obtener: () => clases40.errores,
  tiempo: t,
  unir: (a, b) => (itemErrorValido(a) && itemErrorValido(b) ? unirItemError(a, b) : itemErrorValido(a) ? a : b),
});
export const guardadoExamenes = guardadoDeRegistro<ItemExamen>({
  claveAlmacen: CLAVE_EXAMENES,
  claveSinc: CLAVE_EXAMENES,
  obtener: () => clases40.examenes,
  tiempo: t,
  unir: (a, b) => (itemExamenValido(a) && itemExamenValido(b) ? unirItemExamen(a, b) : itemExamenValido(a) ? a : b),
});
export const guardadoProyectos40 = guardadoDeRegistro<ItemEtapa>({
  claveAlmacen: CLAVE_PROYECTOS,
  claveSinc: CLAVE_PROYECTOS,
  obtener: () => clases40.proyectos,
  tiempo: t,
  unir: (a, b) => (itemEtapaValido(a) && itemEtapaValido(b) ? unirItemEtapa(a, b) : itemEtapaValido(a) ? a : b),
});
export const guardadoDiagnosticos = guardadoDeRegistro<ItemDiagnostico>({
  claveAlmacen: CLAVE_DIAGNOSTICOS,
  claveSinc: CLAVE_DIAGNOSTICOS,
  obtener: () => clases40.diagnosticos,
  tiempo: t,
  unir: (a, b) => (itemDiagnosticoValido(a) && itemDiagnosticoValido(b) ? unirItemDiagnostico(a, b) : itemDiagnosticoValido(a) ? a : b),
});

let carga: Promise<void> | null = null;

/** Loads the five stores (once; a failed load is tried again on the next call). */
export function cargarClases40(): Promise<void> {
  carga ??= (async () => {
    try {
      await Promise.all([
        guardadoClases.cargar((m) => {
          const r = { ...clases40.clases };
          for (const [k, v] of Object.entries(m)) if (itemClasesValido(k, v)) r[k] = r[k] ? unirItemClases(k, r[k], v) : v;
          clases40.clases = r;
        }),
        guardadoErrores.cargar((m) => {
          const r = { ...clases40.errores };
          for (const [k, v] of Object.entries(m)) if (itemErrorValido(v)) r[k] = r[k] ? unirItemError(r[k]!, v) : v;
          clases40.errores = r;
        }),
        guardadoExamenes.cargar((m) => {
          const r = { ...clases40.examenes };
          for (const [k, v] of Object.entries(m)) if (itemExamenValido(v)) r[k] = r[k] ? unirItemExamen(r[k]!, v) : v;
          clases40.examenes = r;
        }),
        guardadoProyectos40.cargar((m) => {
          const r = { ...clases40.proyectos };
          for (const [k, v] of Object.entries(m)) if (itemEtapaValido(v)) r[k] = r[k] ? unirItemEtapa(r[k]!, v) : v;
          clases40.proyectos = r;
        }),
        guardadoDiagnosticos.cargar((m) => {
          const r = { ...clases40.diagnosticos };
          for (const [k, v] of Object.entries(m)) if (itemDiagnosticoValido(v)) r[k] = r[k] ? unirItemDiagnostico(r[k]!, v) : v;
          clases40.diagnosticos = r;
        }),
      ]);
    } catch {
      carga = null;
    }
    clases40.listo = true;
  })();
  return carga;
}

if (typeof window !== 'undefined') {
  queueMicrotask(() => void cargarClases40().catch(() => undefined));
  // what is pending is written when the page goes away or to the background (a reload, closing the app, Android)
  const volcar = () => void volcarClases40().catch(() => undefined);
  window.addEventListener('pagehide', volcar);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && volcar());
}

/** A time after the item's (two writes in the same millisecond still order). */
const ahora = (prev?: { t: number }) => Math.max(Date.now(), (prev?.t ?? 0) + 1);

// ------------------------------------------------------------------ the class and its cards

export function itemClase(curso: string): ItemClase | undefined {
  const v = clases40.clases[curso];
  return itemClaseValido(v) ? v : undefined;
}

export function itemTarjeta(curso: string, id: string): ItemTarjeta | undefined {
  const v = clases40.clases[`${curso}/${id}`];
  return itemTarjetaValido(v) ? v : undefined;
}

function ponerClase(curso: string, f: (c: ItemClase) => ItemClase): void {
  const c = itemClase(curso) ?? { t: 0 };
  clases40.clases[curso] = { ...f(c), t: ahora(c) };
  guardadoClases.guardar();
}

function ponerTarjeta(curso: string, id: string, f: (c: ItemTarjeta) => ItemTarjeta): ItemTarjeta {
  const c = itemTarjeta(curso, id) ?? { t: 0 };
  const n = { ...f(c), t: ahora(c) };
  clases40.clases[`${curso}/${id}`] = n;
  guardadoClases.guardar();
  return n;
}

/** Keeps the prediction (only before the class began: after, the one written stays). */
export function guardarPrediccion(curso: string, p: Omit<Prediccion, 't' | 'fijada'>): boolean {
  const c = itemClase(curso);
  if (c?.iniciada || c?.prediccion?.fijada !== undefined) return false;
  ponerClase(curso, (x) => ({ ...x, prediccion: { ...p, t: ahora(x.prediccion) } }));
  // (written at once: it is what the class compares at the end)
  void guardadoClases.escribir().catch(() => undefined);
  return true;
}

/** The learner opened a block: the class began (the prediction is kept as it is) and «Seguir» comes back here. */
export function abrirBloque(curso: string, bloque: string, n: number): void {
  const c = itemClase(curso);
  if (c?.ultimo?.bloque === bloque && c.ultimo.n === n && c.iniciada && (!c.prediccion || c.prediccion.fijada !== undefined)) return;
  const t = Date.now();
  ponerClase(curso, (x) => ({
    ...x,
    // (from now the prediction is the class's: locked, so that a device that did not know it cannot replace it)
    ...(x.prediccion && x.prediccion.fijada === undefined ? { prediccion: { ...x.prediccion, fijada: t } } : {}),
    iniciada: x.iniciada ?? t,
    ultimo: { bloque, n, t: ahora(x.ultimo) },
  }));
}

export function completarClase(curso: string): void {
  if (itemClase(curso)?.completada) return;
  ponerClase(curso, (x) => ({ ...x, completada: x.completada ?? Date.now() }));
}

export function saltarDiagnostico(curso: string): void {
  ponerClase(curso, (x) => ({ ...x, diagnosticoSaltado: x.diagnosticoSaltado ?? Date.now() }));
}

/** A card's own state (opaque), kept and synchronised; refused when too large. */
export function guardarEstado(curso: string, id: string, estado: unknown): boolean {
  if ((JSON.stringify(estado) ?? '').length > MAXIMO_ESTADO) {
    console.warn(`El estado de la tarjeta ${curso}/${id} es demasiado grande: no se guarda`);
    return false;
  }
  ponerTarjeta(curso, id, (x) => ({ ...x, estado, estadoT: Math.max(Date.now(), (x.estadoT ?? 0) + 1) }));
  return true;
}

/** A hint shown; a solution seen (the card gives no XP from then). */
export function anotarPista(curso: string, id: string): void {
  ponerTarjeta(curso, id, (x) => ({ ...x, pistas: (x.pistas ?? 0) + 1 }));
}
export function anotarSolucion(curso: string, id: string): void {
  ponerTarjeta(curso, id, (x) => ({ ...x, solucion: x.solucion ?? Date.now() }));
}

/**
 * A graded answer of a card. The first one is kept (`primera`); a right one, or the solution seen, makes the card
 * done. XP (lib/aprendizaje: 10, 5 at the second try or with hints) once per card and only without the solution.
 */
export function responder(curso: string, id: string, bien: boolean, o: { final?: boolean; subtipo?: string } = {}): ItemTarjeta {
  const antes = itemTarjeta(curso, id);
  const n = ponerTarjeta(curso, id, (x) => ({
    ...x,
    intentos: (x.intentos ?? 0) + 1,
    primera: x.primera ?? { t: Date.now(), bien },
    ...(bien && !x.hecho ? { hecho: Date.now() } : {}),
  }));
  const final = bien || !!o.final;
  if (!antes?.hecho && !n.solucion) {
    emitir({
      tipo: 'respuesta',
      id: `clase40-${curso}-${id}`,
      clase: 'practica',
      origen: 'clase',
      correcta: bien,
      intento: n.intentos ?? 1,
      pistas: n.pistas ?? 0,
      final,
      subtipo: o.subtipo,
    });
  }
  return n;
}

/** The card done without grading (an explanation read; a card closed after its solution). */
export function marcarHecha(curso: string, id: string): void {
  if (itemTarjeta(curso, id)?.hecho) return;
  ponerTarjeta(curso, id, (x) => ({ ...x, hecho: x.hecho ?? Date.now() }));
}

/**
 * A widget of app40b reports (CONTRATO_CLASES.md §5.2 `completar`). `bien: false` is a wrong answer: counted, and the
 * card stays open so that a later right one is still graded; `bien: true` is right (XP once, none after the solution
 * was seen); no `bien` is a card that is only read or a result published (done, no XP); `solucion: true` alone is a
 * solution seen (the card gives no XP from then; it is not done by that).
 */
export function completarTarjeta(curso: string, id: string, r: ResultadoTarjeta): void {
  if (r.solucion) anotarSolucion(curso, id);
  const resultado: ItemTarjeta['resultado'] = {};
  // (app40g: `simulado` and `nuEf` travel with the result, so a reference that uses it can say so)
  for (const k of ['valor', 'incertidumbre', 'k', 'nuEf', 'simulado', 'unidad', 'resumen', 'bien'] as const) if (r[k] !== undefined) (resultado as Record<string, unknown>)[k] = r[k];
  const conResultado = Object.keys(resultado).length > 0;
  const { responder: bien, hecha } = efectoCompletar({ bien: r.bien, solucion: r.solucion, conResultado });
  if (bien !== null) responder(curso, id, bien, { final: bien, subtipo: 'widget' });
  if (!hecha && !conResultado) return;
  ponerTarjeta(curso, id, (x) => ({
    ...x,
    ...(hecha ? { hecho: x.hecho ?? Date.now() } : {}),
    ...(conResultado ? { resultado, resultadoT: Math.max(Date.now(), (x.resultadoT ?? 0) + 1) } : {}),
  }));
}

// ------------------------------------------------------------------ misconceptions

/** Records that a misconception was shown (where: «clase:analogica/concepto-ce», «diagnostico:analogica/diag-1»…). */
export function anotarError(curso: string, error: string, donde: string): void {
  const k = `${curso}/${error}`;
  clases40.errores[k] = anotarEvento(clases40.errores[k], donde, Date.now());
  guardadoErrores.guardar();
}

/** The misconceptions of a course the learner has shown, with how many times and when last. */
export function erroresMostrados(curso: string): { id: string; veces: number; ultima: number; donde: string[] }[] {
  const out: { id: string; veces: number; ultima: number; donde: string[] }[] = [];
  for (const [k, v] of Object.entries(clases40.errores)) {
    if (!k.startsWith(`${curso}/`) || !v.eventos.length) continue;
    out.push({ id: k.slice(curso.length + 1), veces: v.eventos.length, ultima: v.eventos[v.eventos.length - 1]!.t, donde: [...new Set(v.eventos.map((e) => e.o))] });
  }
  return out.sort((a, b) => b.ultima - a.ultima);
}

// ------------------------------------------------------------------ exams, projects, diagnostics

/** The closing problem's attempt (clases-examenes «<curso>/cierre»); before 4.0's review it lived in the card's state. */
export function intentoCierre(curso: string): ItemExamen | undefined {
  const x = clases40.examenes[idCierre(curso)];
  if (x) return x;
  const viejo = itemTarjeta(curso, 'cierre')?.estado;
  return itemExamenValido(viejo) ? viejo : undefined;
}

export function guardarExamen(id: string, it: ItemExamen): void {
  clases40.examenes[id] = { ...it, t: ahora(clases40.examenes[id]) };
  guardadoExamenes.guardar();
}

export function intentosExamen(curso: string): [string, ItemExamen][] {
  return Object.entries(clases40.examenes)
    .filter(([k]) => k.startsWith(`${curso}/`) && k !== idCierre(curso))
    .sort((a, b) => b[1].inicio - a[1].inicio);
}

export function itemEtapa(curso: string, etapa: string): ItemEtapa | undefined {
  return clases40.proyectos[`${curso}/${etapa}`];
}

export function marcarEtapa(curso: string, etapa: string, comprobacion: string, v: boolean): void {
  const k = `${curso}/${etapa}`;
  const e = clases40.proyectos[k] ?? { t: 0, marcas: {} };
  clases40.proyectos[k] = { ...e, marcas: { ...e.marcas, [comprobacion]: { v, t: ahora(e.marcas[comprobacion]) } }, t: ahora(e) };
  guardadoProyectos40.guardar();
}

export function medirEtapa(curso: string, etapa: string, valor: number): void {
  const k = `${curso}/${etapa}`;
  const e = clases40.proyectos[k] ?? { t: 0, marcas: {} };
  clases40.proyectos[k] = { ...e, medida: { valor, t: ahora(e.medida) }, t: ahora(e) };
  guardadoProyectos40.guardar();
}

export function guardarDiagnostico(curso: string, d: Omit<ItemDiagnostico, 't'>): void {
  clases40.diagnosticos[curso] = { ...d, t: ahora(clases40.diagnosticos[curso]) };
  guardadoDiagnosticos.guardar();
}

/** Writes now whatever is pending (tests, leaving the page). */
export async function volcarClases40(): Promise<void> {
  await Promise.all([guardadoClases, guardadoErrores, guardadoExamenes, guardadoProyectos40, guardadoDiagnosticos].map((g) => g.volcar()));
}
