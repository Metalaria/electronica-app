// 3.0 (point 6): the two cards of the instruments' real state (lib/banco30/estado.ts) from the live connections, in one
// place: the full state (componentes/banco30/EstadoAparatos.svelte), the bench strip under the header
// (FranjaBanco.svelte) and the bench chip of the header (ChipBanco.svelte) read the same thing. It opens nothing.
import { brymenReal } from '../brymen-real/conexion.svelte';
import { fnirsiReal } from '../fnirsi-real/conexion.svelte';
import { eleccionActual, estadoEleccion, teclasPermitidas } from './eleccion.svelte';
import { estadoBrymen, estadoFnirsi, type TarjetaEstado } from './estado';

/** The FNIRSI's card and the Brymen's, at time `ahora` (ms), for the user's choice of instruments. */
export function tarjetasBanco(ahora: number): TarjetaEstado[] {
  const bm = brymenReal;
  const fn = fnirsiReal;
  const eleccion = eleccionActual();
  return [
    estadoFnirsi(
      {
        disponible: fn.disponible,
        estado: fn.estado,
        mensaje: fn.mensaje,
        nombre: fn.nombre,
        info: fn.info,
        mantiene: fn.mantiene,
        modo: fn.modo,
        modoNumero: fn.modoNumero,
        multimetro: fn.multimetroVigente(ahora),
        trazas: fn.trazasVigentes(ahora),
        generador: fn.generador,
        frecuenciaFijada: fn.frecuenciaFijada,
        enMarcha: fn.enMarcha,
        teclasPermitidas: teclasPermitidas(),
      },
      eleccion.fnirsi,
    ),
    estadoBrymen({ disponible: bm.disponible, estado: bm.estado, mensaje: bm.mensaje, nombre: bm.nombre, lectura: bm.lectura, vigente: !!bm.vigente(ahora) }, eleccion.brymen),
  ];
}

/**
 * Whether the bench is worth showing in the header: this platform can read one of the instruments, or the user has
 * already chosen his instruments (owner's choice (A) of 3-dic-2026: everywhere except on a platform with no readable
 * instrument and no choice made).
 */
export function bancoVisible(): boolean {
  return brymenReal.disponible || fnirsiReal.disponible || estadoEleccion().elegido;
}

/** Connect or disconnect an instrument from the strip, the sheet or the page «Banco». */
export function conectar(i: 'fnirsi' | 'brymen'): void {
  void (i === 'fnirsi' ? fnirsiReal.conectar() : brymenReal.conectar());
}
export function desconectar(i: 'fnirsi' | 'brymen'): void {
  void (i === 'fnirsi' ? fnirsiReal.desconectar() : brymenReal.desconectar());
}

/** A short line for the strip: what the instrument is doing (its function, its mode) or why it is not read. */
export function resumenTarjeta(t: TarjetaEstado): string {
  if (t.situacion === 'conectado') {
    const l = (id: string) => t.lineas.find((x) => x.id === id && !x.desconocido)?.valor;
    if (t.instrumento === 'brymen') return l('funcion') ?? 'Conectado';
    return l('multimetro') ? `Multímetro: ${l('multimetro')}` : (l('modo') ?? 'Conectado').replace(/ \(octeto de modo \d+\)/, '').replace(/\.$/, '');
  }
  if (t.situacion === 'no-usado') return 'Su banco no lo usa';
  if (t.situacion === 'no-disponible') return 'No se puede leer aquí';
  if (t.situacion === 'conectando') return 'Conectando…';
  if (t.situacion === 'error') return 'No se pudo conectar';
  return 'Sin conectar';
}
