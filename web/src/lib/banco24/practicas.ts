// Registry of the ten bench practices of appendix M.
import type { EtiquetaPractica, IdPractica, PracticaBanco } from './tipos';
import { practicasB } from './practicas-b';
import { practicasA } from './practicas-a';

/** All practices, sorted by number (1-4 from practicas-b, 5-10 from practicas-a). */
export const practicas: PracticaBanco[] = [...practicasB, ...practicasA].sort((a, b) => a.id - b.id);

export function practicaPorId(id: number): PracticaBanco | undefined {
  return practicas.find((p) => p.id === id);
}

export function practicaPorEtiqueta(etiqueta: string): PracticaBanco | undefined {
  return practicas.find((p) => p.etiqueta === etiqueta);
}

/** The ten labels, whether or not a practice is registered yet. */
export const ETIQUETAS_PRACTICAS: EtiquetaPractica[] = ([1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as IdPractica[]).map(
  (n) => `pracM-${n}` as EtiquetaPractica,
);

/** Title of each practice as in appendix M, section 10 (used before a practice is registered). */
export const TITULOS_APENDICE: Record<IdPractica, string> = {
  1: 'Respuesta en frecuencia de un RC con siete tonos a la vez',
  2: 'Curva corriente-tensión con el osciloscopio',
  3: 'Comprobación antes de medir una corriente',
  4: 'Valor eficaz según la forma de onda',
  5: 'Dos multímetros a la vez',
  6: 'Lo que da de verdad el generador',
  7: 'Escalera de tensiones con un Arduino',
  8: 'El generador como fuente programable',
  9: 'Resistencia de entrada de un voltímetro',
  10: 'La ley de una unión',
};
