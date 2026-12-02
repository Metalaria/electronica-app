// 2.4: the frequency 0 of the FNIRSI's own multimeter in AC volts. In 69 settled readings of the owner's unit (one
// unit, 2-dic-2026; sines, squares, triangles, rectified sines and pulses, 20 Hz to 10 kHz) the frames carried the
// frequency in the 19 in which it read 1.0085 V or more, and 0 Hz in the 50 in which it read 0.9473 V or less,
// whatever the waveform. Where between the two it changes was not measured. The value shown is never changed: the
// note says what a 0 means.

import type { LecturaFnirsi } from './multimetro.ts';

export const NOTA_CERO_HZ =
  'Con 0 Hz en tensión alterna: en 69 lecturas asentadas del autor (2-dic-2026, un ejemplar), el FNIRSI no da frecuencia cuando lee 0,9473 V o menos y sí la da con 1,0085 V o más; entre medias no está medido. No es un fallo de la lectura.';

/** The note, when the reading is AC volts with a frequency of 0; null otherwise. */
export function notaCeroHz(l: LecturaFnirsi | null): string | null {
  return l && l.funcion === 'vac' && l.frecuencia === 0 ? NOTA_CERO_HZ : null;
}
