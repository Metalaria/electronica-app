// 2.5 (point 1, app25b): the first run of the bench in memory, saved through its Guardado and synchronised as store
// `banco-primer-arranque` (sincronizacion/registro.svelte.ts): one item, the two devices' copies merged step by step
// (primer-arranque.ts unirArranque). Shapes and rules: primer-arranque.ts.
import { guardadoDeRegistro } from '../sincronizacion/guardado';
import { CLAVE_ARRANQUE, ID_ARRANQUE, estadoArranqueValido, estadoInicial, unirArranque, type EstadoArranque } from './primer-arranque';

export const arranque = $state({ listo: false, items: {} as Record<string, EstadoArranque> });

export const guardadoArranque = guardadoDeRegistro<EstadoArranque>({
  claveAlmacen: CLAVE_ARRANQUE,
  claveSinc: CLAVE_ARRANQUE,
  obtener: () => arranque.items,
  tiempo: (v) => v.t,
  unir: (a, b) => (estadoArranqueValido(a) && estadoArranqueValido(b) ? unirArranque(a, b) : estadoArranqueValido(a) ? a : b),
});

let carga: Promise<void> | null = null;

export function cargarArranque(): Promise<void> {
  carga ??= (async () => {
    try {
      await guardadoArranque.cargar((m) => {
        const r: Record<string, EstadoArranque> = { ...arranque.items };
        for (const [k, v] of Object.entries(m)) if (estadoArranqueValido(v)) r[k] = r[k] ? unirArranque(r[k]!, v) : v;
        arranque.items = r;
      });
    } catch {
      // not read: nothing is taken as stored; a later call loads again
      carga = null;
    }
    arranque.listo = true;
  })();
  return carga;
}

/** The state (a fresh one before anything was stored). */
export function estadoArranque(): EstadoArranque {
  return arranque.items[ID_ARRANQUE] ?? estadoInicial();
}

/** Keeps a new state (nothing is written when it is the same object). */
export async function guardarArranque(e: EstadoArranque): Promise<void> {
  if (arranque.items[ID_ARRANQUE] === e) return;
  await cargarArranque();
  arranque.items[ID_ARRANQUE] = e;
  await guardadoArranque.escribir();
}
