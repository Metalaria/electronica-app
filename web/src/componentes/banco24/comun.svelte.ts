// 2.4: what every practice of appendix M reads: the author's reference file and the reader's bench profile, loaded
// once for the page; and small helpers of Spanish number text.
import { cargarReferencia, type BancoReferencia } from '../../lib/banco24/referencia';
import { cargarPerfil, estadoPerfil, perfilActual } from '../../lib/banco24/perfil.svelte';
import { fnirsiReal } from '../../lib/fnirsi-real/conexion.svelte';
import { brymenReal } from '../../lib/brymen-real/conexion.svelte';

export const contexto = $state({ ref: null as BancoReferencia | null, listo: false });

let carga: Promise<void> | null = null;
export function cargarContexto(): Promise<void> {
  carga ??= Promise.all([cargarReferencia().then((r) => (contexto.ref = r)), cargarPerfil().catch(() => undefined)]).then(() => {
    contexto.listo = true;
  });
  return carga;
}

export { estadoPerfil, perfilActual };

/** The product names the app sees (no serial number exists: one profile per kind of instrument). */
export const nombreFnirsi = (): string => fnirsiReal.nombre || 'FNIRSI 2C53T';
export const nombreBrymen = (): string => brymenReal.nombre || 'Brymen BM869s';

/** «1,2345» with `d` decimals, «−» for minus; '—' for null. */
export function n(v: number | null | undefined, d: number): string {
  return v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(d).replace('.', ',').replace('-', '−');
}
/** «+0,058 %» */
export function pc(v: number | null | undefined, d = 2): string {
  return v === null || v === undefined || !Number.isFinite(v) ? '—' : `${v >= 0 ? '+' : ''}${n(v, d)} %`;
}
/** Volts with the decimals given. */
export const V = (v: number | null | undefined, d = 4) => (v === null || v === undefined ? '—' : `${n(v, d)} V`);

import { CANCELADO, guardarFichero } from '../../lib/sincronizacion/fichero';
import { nombreCsv } from '../../lib/banco24/csv';

/** Saves a CSV of a practice; the sentence for the reader ('' when cancelled). */
export async function guardarCsv(base: string, texto: string): Promise<string> {
  try {
    const h = await guardarFichero(nombreCsv(base), texto, 'text/csv;charset=utf-8', ['Datos (CSV)', ['csv']]);
    return h === CANCELADO ? '' : h === 'guardado' ? 'CSV guardado.' : 'CSV descargado: está en las descargas del navegador.';
  } catch (e) {
    return `No se pudo guardar el CSV: ${e instanceof Error ? e.message : String(e)}`;
  }
}
