// 2.3 «Esto está mal»: the reader's errata notes (lib/erratas.ts), stored on this device only under the almacen key
// `erratas-locales`. Not a synchronised store (sincronizacion/registro.svelte.ts does not register it), so it is never
// in the synchronisation file nor in a backup: the reader exports it as a file (format 3) and sends it to the author.
// Listed, exported and deleted on «Guía de uso → Erratas anotadas» (componentes/guia/ErratasAnotadas.svelte).

import { obtenerAlmacen, registrarVolcado } from './almacen';
import { app } from './estado.svelte';
import { registrar } from './registro';
import { exportarErratas, erratasValidas, limpiarCita, nombreFicheroErratas, LARGO_NOTA_ERRATA, MAX_ERRATAS, type NotaErrata } from './erratas';

export const CLAVE_ERRATAS = 'erratas-locales';

export const erratas = $state({ listo: false, notas: [] as NotaErrata[] });

let carga: Promise<void> | null = null;
let escritura: Promise<void> = Promise.resolve();

/** Loads the notes (once). */
export function cargarErratas(): Promise<void> {
  carga ??= (async () => {
    const a = await obtenerAlmacen();
    const guardadas = erratasValidas(await a.leer<unknown>(CLAVE_ERRATAS));
    // (notes written before the load finished stay after the stored ones)
    erratas.notas = [...guardadas, ...erratas.notas.filter((n) => !guardadas.some((g) => g.id === n.id))].slice(-MAX_ERRATAS);
    erratas.listo = true;
  })().catch((e: unknown) => {
    carga = null;
    throw e;
  });
  return carga;
}

function guardar(): Promise<void> {
  const valor = $state.snapshot(erratas.notas);
  escritura = escritura
    .catch(() => undefined)
    .then(async () => (await obtenerAlmacen()).escribir(CLAVE_ERRATAS, valor))
    .catch((e: unknown) => {
      registrar('error', 'erratas', `no se han podido guardar: ${e instanceof Error ? e.message : String(e)}`);
      throw e;
    });
  return escritura;
}
registrarVolcado(() => escritura.catch(() => undefined));

function nombreDispositivo(): string {
  // (the same names as the synchronisation's devices list, sincronizacion/sincronizar.svelte.ts nombreDispositivo)
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const tauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
  let s = 'Navegador';
  if (/Android/i.test(ua)) s = /Mobile/i.test(ua) ? 'Android (teléfono)' : 'Android (tableta)';
  else if (/iPhone|iPad/i.test(ua)) s = 'iOS';
  else if (/Mac OS X|Macintosh/i.test(ua)) s = 'Mac';
  else if (/Windows/i.test(ua)) s = 'Windows';
  else if (/Linux/i.test(ua)) s = 'Linux';
  return tauri ? s : `${s} · navegador`;
}

/** Adds a note to a section; rejects if it could not be stored (the reader is told). */
export async function anotarErrata(d: { label: string; numero: string; cita: string; nota: string }): Promise<void> {
  await cargarErratas();
  const nota = d.nota.trim().slice(0, LARGO_NOTA_ERRATA);
  const cita = limpiarCita(d.cita);
  if (!nota && !cita) return;
  const ahora = new Date();
  erratas.notas = [
    ...erratas.notas,
    { id: `${ahora.getTime().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, label: d.label, numero: d.numero, cita, nota, fecha: ahora.toISOString(), dispositivo: nombreDispositivo() },
  ].slice(-MAX_ERRATAS);
  await guardar();
}

export async function borrarErrata(id: string): Promise<void> {
  await cargarErratas();
  erratas.notas = erratas.notas.filter((n) => n.id !== id);
  await guardar();
}

export async function borrarTodasErratas(): Promise<void> {
  await cargarErratas();
  erratas.notas = [];
  await guardar();
}

/** The export file (format 3): its name and text. `edicion`: the book edition the app's content came from. */
export function ficheroErratas(ahora = new Date()): { nombre: string; texto: string } {
  const datos = exportarErratas($state.snapshot(erratas.notas), app.indice?.edicion ?? '');
  return { nombre: nombreFicheroErratas(ahora), texto: `${JSON.stringify(datos, null, 2)}\n` };
}
