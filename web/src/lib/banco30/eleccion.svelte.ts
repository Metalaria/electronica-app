// 3.0 (point 1): the instruments the bench uses, in memory, saved through its Guardado and synchronised as store
// `banco-instrumentos` (sincronizacion/registro.svelte.ts): one item, two devices' copies merged without loss
// (eleccion.ts unirEleccion). Shapes and rules: eleccion.ts.
import { guardadoDeRegistro } from '../sincronizacion/guardado';
import {
  CLAVE_ELECCION,
  ID_ELECCION,
  eleccionDe,
  eleccionInicial,
  eleccionValida,
  elegir,
  bloqueoPermitidoEn,
  permitirBloqueo,
  permitirTeclas,
  teclasPermitidasEn,
  unirEleccion,
  type Aparatos,
  type EstadoEleccion,
} from './eleccion';
import type { EleccionInstrumentos } from './tipos';

/** `listo`: the load ended (well or not); `leida`: the stored items were read (3.1: the keys need it). */
export const eleccionBanco = $state({ listo: false, leida: false, items: {} as Record<string, EstadoEleccion> });

export const guardadoEleccion = guardadoDeRegistro<EstadoEleccion>({
  claveAlmacen: CLAVE_ELECCION,
  claveSinc: CLAVE_ELECCION,
  obtener: () => eleccionBanco.items,
  tiempo: (v) => v.t,
  unir: (a, b) => (eleccionValida(a) && eleccionValida(b) ? unirEleccion(a, b) : eleccionValida(a) ? a : b),
});

let carga: Promise<void> | null = null;

export function cargarEleccion(): Promise<void> {
  carga ??= (async () => {
    try {
      await guardadoEleccion.cargar((m) => {
        const r: Record<string, EstadoEleccion> = { ...eleccionBanco.items };
        for (const [k, v] of Object.entries(m)) if (eleccionValida(v)) r[k] = r[k] ? unirEleccion(r[k]!, v) : v;
        eleccionBanco.items = r;
      });
      eleccionBanco.leida = true;
    } catch {
      // not read: nothing is taken as stored; a later call loads again
      carga = null;
    }
    eleccionBanco.listo = true;
  })();
  return carga;
}

// (loaded once in the browser as soon as anything that measures imports this: its readers are $derived, which must
// not start a load themselves)
if (typeof window !== 'undefined') queueMicrotask(() => void cargarEleccion().catch(() => undefined));

/** The state (the default, both instruments, before anything was chosen). */
export function estadoEleccion(): EstadoEleccion {
  return eleccionBanco.items[ID_ELECCION] ?? eleccionInicial();
}

/** The instruments in force. */
export function aparatosBanco(): Aparatos {
  return estadoEleccion().aparatos;
}

/** Which instruments the bench uses ({fnirsi, brymen}). */
export function eleccionActual(): EleccionInstrumentos {
  return eleccionDe(aparatosBanco());
}

/** The bench uses this instrument. */
export function bancoUsa(i: 'fnirsi' | 'brymen'): boolean {
  return eleccionActual()[i];
}

/** Keeps the user's choice. */
export async function guardarEleccion(a: Aparatos): Promise<void> {
  await cargarEleccion();
  const e = estadoEleccion();
  if (e.elegido && e.aparatos === a) return;
  eleccionBanco.items[ID_ELECCION] = elegir(e, a, Math.max(Date.now(), e.t + 1));
  await guardadoEleccion.escribir();
}

/**
 * 3.1: whether the user lets the app press the FNIRSI's keys (yes by default; it only matters with an image that has
 * them). No while the stored word has not been read (not loaded yet, or its load failed: the user may have said no).
 */
export function teclasPermitidas(): boolean {
  if (!eleccionBanco.listo || !eleccionBanco.leida) return false;
  return teclasPermitidasEn(estadoEleccion());
}

/** 3.1: keeps the user's word on the FNIRSI's keys (the same synchronised item as the instruments chosen). */
export async function guardarTeclas(permitir: boolean): Promise<void> {
  await cargarEleccion();
  const e = estadoEleccion();
  if (teclasPermitidasEn(e) === permitir && e.teclas) return;
  eleccionBanco.items[ID_ELECCION] = permitirTeclas(e, permitir, Math.max(Date.now(), e.t + 1));
  await guardadoEleccion.escribir();
}

/**
 * 4.1: whether the user lets the app lock the FNIRSI's keyboard while it measures (no by default; it only matters with
 * an image that has the lock). No while the stored word has not been read.
 */
export function bloqueoPermitido(): boolean {
  if (!eleccionBanco.listo || !eleccionBanco.leida) return false;
  return bloqueoPermitidoEn(estadoEleccion());
}

/** 4.1: keeps the user's word on the keyboard's lock (the same synchronised item). */
export async function guardarBloqueo(permitir: boolean): Promise<void> {
  await cargarEleccion();
  const e = estadoEleccion();
  if (bloqueoPermitidoEn(e) === permitir && e.bloqueo) return;
  eleccionBanco.items[ID_ELECCION] = permitirBloqueo(e, permitir, Math.max(Date.now(), e.t + 1));
  await guardadoEleccion.escribir();
}
