// 2.1 (owner's item 10): «Novedades de la 2.1», a short note shown once on a device that already used an earlier
// version, saying where things went (the five groups, «Más» in «Aa», the search reaching the app's places, each group
// remembering its tab). Not on a fresh install: a new reader has nothing to relearn. «Earlier use» is data stored by
// an app older than 2.1 (the version in the data's seal, lib/migrar.ts — every version since 1.0 writes it) holding
// some of the reader's own progress or preferences.
// The «seen» mark is a device-local key read and written straight in localStorage, as the breadboard's first-use tour
// does (`epa:protoboard-recorrido`): not a store of lib/almacen.ts, not in lib/esquemas.ts, not synchronised, so the
// data format does not change.

import { obtenerAlmacen } from './almacen';
import { versionAnteriorDatos } from './migrar';
import { compararVersiones } from './sincronizacion/fusion';

export const CLAVE_NOVEDADES21 = 'epa:novedades-21';
// 3.0 (point 6): the note says where things went in the 3.0 navigation (Inicio · Libro · Aprender · Montar · Medir).
// It replaces the 2.1 one (whose five groups are gone): shown once on a device used by any version before 3.0, with
// its own «seen» key, of the same device-local kind; closing it marks both.
export const CLAVE_NOVEDADES30 = 'epa:novedades-30';
// 3.1 (owner, 4-dic-2026): a note of its own, «La 3.1 pulsa por usted las teclas del FNIRSI» (the key orders and the
// PRM guard), shown once on a device used by a version before 3.1 (key epa:novedades-31, the same device-local kind). A
// device older than 3.0 that has not seen the 3.0 note gets that one, with the 3.1 news as its last item; closing
// either marks all three.
export const CLAVE_NOVEDADES31 = 'epa:novedades-31';
/** The first version whose data need no note: the 3.0 one, the 3.1 one. */
const VERSION_NOTA = '3.0.0';
const VERSION_NOTA31 = '3.1.0';

/**
 * Stores of the reader's own use. Not the ones every start writes by itself (dominio, problema-dia, progreso-xp,
 * esquemas, sinc-*): read before anything else is written, any of these with content means an earlier use.
 */
const USO_PREVIO = [
  'prefs',
  'posiciones',
  'leidas',
  'marcadores',
  'notas',
  'ejercicios',
  'lecciones',
  'cursos',
  'progreso-diario',
  'repaso-tarjetas',
  'repaso-tests',
  'repaso-fallos',
  'laboratorio',
  'proyectos',
  'docente',
  'editor-circuitos',
  'protoboard-circuitos',
];

// (2.2: `decidido` once the start-up check is over: the tour's offer, lib/recorridos.svelte.ts, waits for it, so the two
// never show at once)
// (3.1: `nota` says which one: '30', the navigation of 3.0 with the 3.1 news at its end; '31', the 3.1 one alone)
export const novedades = $state<{ mostrar: boolean; decidido: boolean; nota: '30' | '31' }>({ mostrar: false, decidido: false, nota: '31' });

function visto(clave = CLAVE_NOVEDADES31): boolean {
  try {
    return localStorage.getItem(clave) === '1';
  } catch {
    // private mode, no storage: nothing to tell apart, nothing shown
    return true;
  }
}

function marcarVisto(): void {
  try {
    localStorage.setItem(CLAVE_NOVEDADES31, '1');
    localStorage.setItem(CLAVE_NOVEDADES30, '1');
    localStorage.setItem(CLAVE_NOVEDADES21, '1');
  } catch {
    /* private mode: shown again next time */
  }
}

/** 3.1: the earlier notes are not due any more (the 3.1 one is shown on its own). */
function marcarAnteriores(): void {
  try {
    localStorage.setItem(CLAVE_NOVEDADES30, '1');
    localStorage.setItem(CLAVE_NOVEDADES21, '1');
  } catch {
    /* private mode */
  }
}

function conContenido(v: unknown): boolean {
  if (v == null) return false;
  if (typeof v === 'object') return Object.keys(v as object).length > 0;
  return true;
}

let comprobado = false;

/**
 * Decides at start (App.svelte, before the modules load and write their stores) whether the note is due. A device with
 * no earlier use is marked as seen at once, so the note never turns up later on it.
 */
export async function comprobarNovedades(): Promise<void> {
  if (comprobado) return;
  comprobado = true;
  if (visto()) {
    novedades.decidido = true;
    return;
  }
  let uso = false;
  let antes: string | null = null;
  try {
    const a = await obtenerAlmacen();
    antes = versionAnteriorDatos();
    if (antes && compararVersiones(antes, VERSION_NOTA31) < 0) {
      const valores = await Promise.all(USO_PREVIO.map((k) => a.leer<unknown>(k).catch(() => undefined)));
      uso = valores.some(conContenido);
    }
  } catch {
    uso = false;
  }
  if (uso && antes) {
    // (before 3.0 and the 3.0 note not seen: that one, which ends with the 3.1 news; else the 3.1 one)
    novedades.nota = compararVersiones(antes, VERSION_NOTA) < 0 && !visto(CLAVE_NOVEDADES30) ? '30' : '31';
    if (novedades.nota === '31') marcarAnteriores();
    novedades.mostrar = true;
  } else marcarVisto();
  novedades.decidido = true;
}

/** «Entendido» (or Esc): not shown again on this device. */
export function cerrarNovedades(): void {
  novedades.mostrar = false;
  marcarVisto();
}
