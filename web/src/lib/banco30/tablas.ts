// 3.0 (point 1, CONTRATO change 5): the 100 samples a step «onda» writes in the FNIRSI's generator (order 0x04), built
// as 2.4's sweeps build theirs (lib/banco24/generador.ts) or as the app's own shapes (lib/fnirsi-real/ondas.ts). Pure.

import { FONDO_ONDA, PUNTOS_ONDA, formaOnda } from '../fnirsi-real/ondas.ts';
import { CUENTA_MINIMA, cuentaMaxima, muestraParaCuenta, voltiosDeCuenta, type RectaGenerador } from '../banco24/generador.ts';
import { tablaDeOnda } from './plan.ts';
import type { PasoOnda } from './tipos.ts';

const MITAD = FONDO_ONDA / 2;

/** The step with the sweep's value filled in (`variable` of the sweep around it, or null outside one). */
export function ondaConVariable(p: PasoOnda, variable: string | null, valor: number | string | null): PasoOnda {
  if (variable === null || valor === null || variable === 'frecuencia_hz') return p;
  if (variable === 'tabla') return { ...p, tabla: String(valor) };
  return { ...p, [variable]: valor };
}

/** The table in words («plana a 1,250 V», «seno al 40 %», «pulso de 5 muestras»…). */
export function nombreTabla(p: PasoOnda): string {
  const t = tablaDeOnda(p.tabla);
  const c = (v: number) => String(v).replace('.', ',');
  if (!t) return p.tabla;
  if (t.id === 'plana') return p.cuenta !== undefined ? `plana de ${p.cuenta} cuentas` : `plana a ${p.voltios !== undefined ? `${c(p.voltios)} V` : '? V'}`;
  if (t.id === 'senoidal' && p.parte !== undefined) return `seno al ${c(Math.round(p.parte * 1000) / 10)} %`;
  if (t.id === 'senoidal' && p.periodos !== undefined) return `seno de ${p.periodos} periodo${p.periodos === 1 ? '' : 's'}`;
  if (t.id === 'pulso' && p.ancho !== undefined) return `pulso de ${p.ancho} muestra${p.ancho === 1 ? '' : 's'}`;
  return t.nombre;
}

/**
 * The samples of a step «onda». `amplitudDecimas`: the generator's amplitude (tenths of a volt) and `recta` its line,
 * needed only by «plana» (which throws when the level is out of reach or there is no line).
 */
export function muestrasDeOnda(p: PasoOnda, amplitudDecimas: number | null, recta: RectaGenerador | null): number[] {
  const t = tablaDeOnda(p.tabla);
  if (!t) throw new Error(`La aplicación no tiene la tabla «${p.tabla}».`);
  if (t.id === 'plana' && p.cuenta !== undefined) {
    // (change 7: by stored counts, as tablasContinuaCuentas; no line needed)
    const a = amplitudDecimas ?? 0;
    if (a <= 0) throw new Error('La amplitud del generador es 0 V o no se conoce: súbala en el FNIRSI.');
    if (p.cuenta > cuentaMaxima(a)) throw new Error(`Con esta amplitud la tabla llega a ${cuentaMaxima(a)} cuentas: no a ${p.cuenta}.`);
    const m = muestraParaCuenta(p.cuenta, a);
    return Array.from({ length: PUNTOS_ONDA }, () => m);
  }
  if (t.id === 'plana') {
    if (p.voltios === undefined) throw new Error('Una tabla plana necesita sus voltios.');
    if (!recta) throw new Error('Para una tabla plana a una tensión hace falta la recta del generador: la de su perfil del banco (práctica M.6) o la del autor (banco-referencia.json), y no hay ninguna.');
    if (!amplitudDecimas || amplitudDecimas <= 0) throw new Error('La amplitud del generador es 0 V o no se conoce: súbala en el FNIRSI.');
    const lo = voltiosDeCuenta(CUENTA_MINIMA, recta);
    const hi = voltiosDeCuenta(cuentaMaxima(amplitudDecimas), recta);
    if (p.voltios < Math.min(lo, hi) - 1e-6 || p.voltios > Math.max(lo, hi) + 1e-6)
      throw new Error(`Con esta amplitud el generador va de ${lo.toFixed(3).replace('.', ',')} a ${hi.toFixed(3).replace('.', ',')} V: no llega a ${String(p.voltios).replace('.', ',')} V.`);
    const m = muestraParaCuenta(Math.round((p.voltios - recta.desplazamiento) / recta.pendiente), amplitudDecimas);
    return Array.from({ length: PUNTOS_ONDA }, () => m);
  }
  if (t.id === 'senoidal' && (p.parte !== undefined || p.periodos !== undefined)) {
    const parte = p.parte ?? 1;
    const n = p.periodos ?? 1;
    return Array.from({ length: PUNTOS_ONDA }, (_, i) => Math.round(MITAD + MITAD * parte * Math.sin((2 * Math.PI * n * i) / PUNTOS_ONDA)));
  }
  if (t.id === 'pulso' && p.ancho !== undefined) {
    // (2.4's crest sweep: the height keeps the RMS of a one-sample pulse at full scale)
    const eficaz = FONDO_ONDA * Math.sqrt(0.01 * 0.99);
    const d = p.ancho / PUNTOS_ONDA;
    const alto = Math.min(Math.round(eficaz / Math.sqrt(d * (1 - d))), FONDO_ONDA);
    return Array.from({ length: PUNTOS_ONDA }, (_, i) => (i < p.ancho! ? alto : 0));
  }
  return formaOnda(t.id as Exclude<typeof t.id, 'plana'>, t.ciclo);
}
