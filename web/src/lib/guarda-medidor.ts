// 2.5 (owner, 3-dic-2026, point 4 of the version): the general safety guard of the real meters. When what is about
// to be measured is a voltage and the meter is in a current position (A, mA, µA), or it is a current and the meter is
// in a voltage position, nothing is taken and the reader is told why, before anything else is said about the
// reading. Practice 3 of appendix M already stopped so (lib/banco24/corriente.ts); this is the same rule for every
// place that takes a reading of the real Brymen or of the FNIRSI's multimeter: the lessons' «En el banco» card, the
// practices of chapter 22 and the laboratories, the guided assembly, the band of tolerances and «Caracterizar el
// banco». The position is the one the app already follows: the Brymen's main display unit (its selector), the
// FNIRSI's function (its multimeter's state). Plain TypeScript: it runs in Node too.

import type { LecturaReal } from './brymen-real/protocolo.ts';
import type { LecturaFnirsi } from './fnirsi-real/multimetro.ts';

/** What a meter's position measures, as far as this guard cares. */
export type MagnitudPosicion = 'tension' | 'corriente' | 'otra';

/** What a measurement in `unidad` (the app's unit: «V», «mV», «A», «mA», «Ω»…) is. */
export function magnitudDeUnidad(unidad: string): MagnitudPosicion {
  const u = unidad.trim().replace(/^[nµumkM](?=[VA]$)/, '');
  return u === 'V' ? 'tension' : u === 'A' ? 'corriente' : 'otra';
}

/** The Brymen's position by its main display (the selector the app follows). */
export function posicionBrymen(l: LecturaReal | null): MagnitudPosicion {
  const u = l?.principal.unidad;
  return u === 'V' ? 'tension' : u === 'A' ? 'corriente' : 'otra';
}

/**
 * The FNIRSI multimeter's position by its function (in Auto, by what its display shows). 3.1: with the PRM reference
 * on, the display is relative (owner's note of 4-dic-2026, §7: it went to mV, unit code 1 → 0), so in Auto it says
 * nothing of the position: 'otra', and the readers say «Quite la referencia de PRM…» first. A function from the state
 * (the selector) still counts: PRM does not change it.
 */
export function posicionFnirsi(l: LecturaFnirsi | null): MagnitudPosicion {
  if (!l) return 'otra';
  const f = l.funcion;
  if (f === 'madc' || f === 'maac' || f === 'adc' || f === 'aac') return 'corriente';
  if (f === 'vdc' || f === 'vac') return 'tension';
  if (f === 'auto') return l.prm ? 'otra' : l.pantalla.unidad === 'A' ? 'corriente' : l.pantalla.unidad === 'V' ? 'tension' : 'otra';
  return 'otra';
}

/**
 * The stop sentence when a meter (`de`: «Su Brymen», «El multímetro del FNIRSI», «El aparato») is in `posicion` and
 * the measurement wants `quiere`; null when they do not clash (only voltage against current is this guard's).
 */
export function textoAlto(de: string, posicion: MagnitudPosicion, quiere: MagnitudPosicion): string | null {
  if (quiere === 'tension' && posicion === 'corriente')
    return `Alto: ${de} está en corriente y esta medida es de tensión. Con el selector en corriente el medidor es casi un cortocircuito entre los dos puntos que toque: no lo ponga así en el circuito. Pase el selector a voltios y la punta roja a su borne de V antes de medir. La aplicación no toma nada hasta entonces.`;
  if (quiere === 'corriente' && posicion === 'tension')
    return `Alto: ${de} está en tensión y esta medida es de corriente. Un voltímetro no mide la corriente que pasa por él (y puesto en serie la corta). Pase el selector a corriente, la punta roja a su borne de corriente y el medidor en serie, nunca entre la fuente y masa. La aplicación no toma nada hasta entonces.`;
  return null;
}

/** The guard for the real Brymen and a measurement in `unidad`: the stop sentence, or null. */
export function altoBrymen(l: LecturaReal | null, unidad: string): string | null {
  return l ? textoAlto('su Brymen', posicionBrymen(l), magnitudDeUnidad(unidad)) : null;
}

/** The guard for the FNIRSI's multimeter and a measurement in `unidad`: the stop sentence, or null. */
export function altoFnirsi(l: LecturaFnirsi | null, unidad: string): string | null {
  return l ? textoAlto('el multímetro de su FNIRSI', posicionFnirsi(l), magnitudDeUnidad(unidad)) : null;
}

/** The guard for a display whose unit is all that is known (the guided assembly): the stop sentence, or null. */
export function altoPantalla(unidadPantalla: string, unidad: string, de = 'el aparato'): string | null {
  const p = magnitudDeUnidad(unidadPantalla);
  return textoAlto(de, p, magnitudDeUnidad(unidad));
}
