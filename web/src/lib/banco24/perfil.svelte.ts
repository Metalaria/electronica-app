// 2.4: the bench profile in memory, saved through its Guardado and synchronised as store `banco-perfil`
// (sincronizacion/registro.svelte.ts): one item per result, last write wins per item, a deletion is a tombstone like
// any other store's. Shapes and uses: perfil.ts.
import { guardadoDeRegistro } from '../sincronizacion/guardado';
import { CLAVE_PERFIL, itemPerfilValido, type ItemPerfil, type Perfil } from './perfil';

export const estadoPerfil = $state({ listo: false, items: {} as Perfil });

export const guardadoPerfil = guardadoDeRegistro<ItemPerfil>({
  claveAlmacen: CLAVE_PERFIL,
  claveSinc: CLAVE_PERFIL,
  campo: 'items',
  obtener: () => estadoPerfil.items,
  tiempo: (v) => v.t,
});

let carga: Promise<void> | null = null;

export function cargarPerfil(): Promise<void> {
  carga ??= (async () => {
    try {
      await guardadoPerfil.cargar((m) => {
        const r: Perfil = { ...estadoPerfil.items };
        for (const [k, v] of Object.entries(m)) if (itemPerfilValido(v) && (!r[k] || r[k]!.t <= v.t)) r[k] = v;
        estadoPerfil.items = r;
      });
    } catch {
      carga = null;
    }
    estadoPerfil.listo = true;
  })();
  return carga;
}

/** Keeps a result the reader accepted (replaces the one of the same kind). */
export async function aceptarEnPerfil(id: string, item: ItemPerfil): Promise<void> {
  await cargarPerfil();
  estadoPerfil.items[id] = item;
  await guardadoPerfil.escribir();
}

export async function borrarDePerfil(id: string): Promise<void> {
  await cargarPerfil();
  delete estadoPerfil.items[id];
  await guardadoPerfil.escribir();
}

/** A plain copy for the pure functions of perfil.ts. */
export function perfilActual(): Perfil {
  return $state.snapshot(estadoPerfil.items) as Perfil;
}
