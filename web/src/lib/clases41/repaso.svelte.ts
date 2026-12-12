// 4.1 (owner's point 10): the spaced review of the misconceptions in memory (shapes, merge and calendar: repaso.ts),
// saved through its Guardado and synchronised as store `clases-repaso` (sincronizacion/registro.svelte.ts). A wrong
// answer in the review also records the misconception it shows (store `clases-errores`), as a class would.

import { guardadoDeRegistro } from '../sincronizacion/guardado';
import { anotarError, cargarClases40, clases40 } from '../clases40/almacenes.svelte';
import { cargarCursoClases } from '../clases40/datos';
import type { CursoClases40 } from '../clases40/tipos';
import { CLAVE_REPASO, anotarRespuesta, calendarioRepaso, erroresRepasables, itemRepasoValido, unirItemRepaso, type EstadoRepaso, type ItemRepaso } from './repaso';

export const repaso41 = $state({ listo: false, items: {} as Record<string, ItemRepaso> });
/** The classes of the misconceptions shown (null: it does not load), for erroresRepasables. */
export const clasesRepaso = $state({ listo: false, clases: {} as Record<string, CursoClases40 | null> });

export const guardadoRepaso = guardadoDeRegistro<ItemRepaso>({
  claveAlmacen: CLAVE_REPASO,
  claveSinc: CLAVE_REPASO,
  obtener: () => repaso41.items,
  tiempo: (v) => v.t,
  unir: (a, b) => (itemRepasoValido(a) && itemRepasoValido(b) ? unirItemRepaso(a, b) : itemRepasoValido(a) ? a : b),
});

let carga: Promise<void> | null = null;

export function cargarRepaso41(): Promise<void> {
  carga ??= (async () => {
    try {
      await guardadoRepaso.cargar((m) => {
        const r = { ...repaso41.items };
        for (const [k, v] of Object.entries(m)) if (itemRepasoValido(v)) r[k] = r[k] ? unirItemRepaso(r[k]!, v) : v;
        repaso41.items = r;
      });
    } catch {
      carga = null;
    }
    repaso41.listo = true;
  })();
  return carga;
}

if (typeof window !== 'undefined') {
  queueMicrotask(() => void cargarRepaso41().catch(() => undefined));
  const volcar = () => void guardadoRepaso.volcar().catch(() => undefined);
  window.addEventListener('pagehide', volcar);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && volcar());
}

/** Each misconception shown («<clave>/<error>») with its calendar. */
export function calendarios(): { clave: string; error: string; estado: EstadoRepaso }[] {
  const out: { clave: string; error: string; estado: EstadoRepaso }[] = [];
  for (const [k, v] of Object.entries(clases40.errores)) {
    const i = k.indexOf('/');
    if (i <= 0 || !v?.eventos?.length) continue;
    const estado = calendarioRepaso(v.eventos, repaso41.items[k]?.respuestas ?? []);
    if (estado) out.push({ clave: k.slice(0, i), error: k.slice(i + 1), estado });
  }
  return out;
}

/** Loads the review, the stores of the classes and every class a misconception shown belongs to (cached). */
export async function cargarClasesRepaso(): Promise<void> {
  await Promise.all([cargarClases40(), cargarRepaso41()]);
  const claves = [...new Set(Object.keys(clases40.errores).map((k) => k.split('/')[0]!))].filter((c) => c && !clasesRepaso.clases[c]);
  const r: Record<string, CursoClases40 | null> = {};
  await Promise.all(claves.map((c) => cargarCursoClases(c).then((d) => (r[c] = d)).catch(() => (r[c] = null))));
  clasesRepaso.clases = { ...clasesRepaso.clases, ...r };
  clasesRepaso.listo = true;
}

/** Every misconception shown that the review can ask (its class loads and has it), with its calendar. */
export function repasables() {
  return erroresRepasables(calendarios(), clasesRepaso.clases);
}

/**
 * An answer of the review: kept (and written at once); a wrong option's own misconception is recorded where the class
 * would record it (`repaso:<clave>/<pregunta>`), so it is reviewed too.
 */
export function responderRepaso(clave: string, error: string, pregunta: string, bien: boolean, errorElegido?: string): void {
  const k = `${clave}/${error}`;
  repaso41.items[k] = anotarRespuesta(repaso41.items[k], { t: Date.now(), bien, p: pregunta });
  guardadoRepaso.guardar();
  void guardadoRepaso.escribir().catch(() => undefined);
  if (!bien && errorElegido && errorElegido !== error) anotarError(clave, errorElegido, `repaso:${clave}/${pregunta}`);
}
