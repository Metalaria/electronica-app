// The sweep engine bound to the app's two real connections (one each for the whole app).
import { fnirsiReal } from '../fnirsi-real/conexion.svelte.ts';
import { brymenReal } from '../brymen-real/conexion.svelte.ts';
import type { DependenciasMotor, EstadoBrymenMotor, EstadoFnirsiMotor } from './motor.ts';
// 3.0 (app30a): an instrument the user left out of his bench is not connected for these practices
import { bancoUsa } from '../banco30/eleccion.svelte.ts';

export function dependenciasReales(): DependenciasMotor {
  return {
    enviarOnda: (m) => fnirsiReal.enviarOnda(m),
    fnirsi: () => ({ hora: fnirsiReal.horaMultimetro, lectura: fnirsiReal.multimetroVigente() }),
    brymen: () => ({ hora: brymenReal.hora, lectura: brymenReal.vigente() }),
    ahora: () => Date.now(),
    esperar: (ms) => new Promise((r) => setTimeout(r, ms)),
  };
}

export function estadoFnirsi(): EstadoFnirsiMotor {
  const c = fnirsiReal;
  return {
    conectado: bancoUsa('fnirsi') && c.estado === 'conectado',
    ondasAMedida: !!c.info?.ondasAMedida,
    parche: c.info?.parche ?? 0,
    entradaUsb: c.info?.entradaUsb ?? 0,
    modo: c.modoFlujo ?? c.modo,
    mantiene: c.mantiene,
    frecuenciaUsb: !!c.info?.frecuenciaUsb,
    lectura: c.multimetroVigente(),
    generador: c.generador,
  };
}

export function estadoBrymen(): EstadoBrymenMotor {
  return { conectado: bancoUsa('brymen') && brymenReal.estado === 'conectado', lectura: bancoUsa('brymen') ? brymenReal.vigente() : null };
}

/** Both connections can exist on this platform (the app, or a desktop browser with WebHID). */
export const hayFnirsi = (): boolean => fnirsiReal.disponible;
export const hayBrymen = (): boolean => brymenReal.disponible;
