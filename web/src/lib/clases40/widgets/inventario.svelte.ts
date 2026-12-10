// 4.0 (app40b): the learner's component inventory in memory, saved through its Guardado and synchronised as store
// `clases-inventario` (CONTRATO_CLASES.md §5.2: app40a registers it in lib/esquemas.ts and
// lib/sincronizacion/registro.svelte.ts). Items keyed by id, the newer one wins per item; the owner's seed is not
// stored (inventario.ts: the inventory in force is the seed with the stored items over it). Shapes and rules:
// inventario.ts.
import { guardadoDeRegistro } from '../../sincronizacion/guardado';
import { CLAVE_INVENTARIO, cambiarItem, inventarioVigente, itemValido, nuevoItem, quitarItem, unirItem, type ItemInventario, type PiezaNueva } from './inventario';

export { CLAVE_INVENTARIO };
/** The store's validator and merge, under the names the contract gives them. */
export const itemInventarioValido = itemValido;
export const unirItemInventario = unirItem;

export const inventario = $state({ listo: false, items: {} as Record<string, ItemInventario> });

export const guardadoInventario = guardadoDeRegistro<ItemInventario>({
  claveAlmacen: CLAVE_INVENTARIO,
  claveSinc: CLAVE_INVENTARIO,
  obtener: () => inventario.items,
  tiempo: (v) => v.t,
  unir: (a, b) => (itemValido(a) && itemValido(b) ? unirItem(a, b) : itemValido(a) ? a : b),
});

let carga: Promise<void> | null = null;

export function cargarInventario(): Promise<void> {
  carga ??= (async () => {
    try {
      await guardadoInventario.cargar((m) => {
        const r: Record<string, ItemInventario> = { ...inventario.items };
        for (const [k, v] of Object.entries(m)) if (itemValido(v) && v.id === k) r[k] = r[k] ? unirItem(r[k]!, v) : v;
        inventario.items = r;
      });
    } catch {
      // not read: the seed alone is shown; a later call loads again
      carga = null;
    }
    inventario.listo = true;
  })();
  return carga;
}

/** The inventory in force (the seed with the learner's changes). */
export function inventarioActual(): ItemInventario[] {
  return inventarioVigente(inventario.items);
}

async function poner(it: ItemInventario): Promise<void> {
  await cargarInventario();
  inventario.items[it.id] = it;
  await guardadoInventario.escribir();
}

/** Changes an item (a seed item becomes a stored copy). */
export async function cambiarEnInventario(it: ItemInventario, cambio: Partial<Omit<ItemInventario, 'id' | 't'>>): Promise<void> {
  await poner(cambiarItem(it, cambio, Date.now()));
}

/** Removes an item (marked, so that a seed item does not come back and another device learns it). */
export async function quitarDelInventario(it: ItemInventario): Promise<void> {
  await poner(quitarItem(it, Date.now()));
}

/** Adds an item; false when it is not valid (a resistor without a value, a part without a reference). */
export async function anadirAlInventario(o: PiezaNueva): Promise<boolean> {
  const t = Date.now();
  const it = nuevoItem(o, t, t.toString(36));
  if (!it) return false;
  await poner(it);
  return true;
}

/** Puts a seed item back as the owner listed it (its stored copy marked as the seed again, newer). */
export async function restaurarSemilla(it: ItemInventario, semilla: ItemInventario): Promise<void> {
  await poner({ ...semilla, t: Math.max(Date.now(), it.t + 1) });
}
