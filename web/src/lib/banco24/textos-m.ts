// 2.5 (owner's point 8): the numbers of the practices' text that are the APP's own (its settings, its thresholds, what
// its oscilloscope's records hold), computed from the constants the code uses, so that no figure is typed twice. The
// author's measured figures are never here: they come from the shared file (referencia.ts, `conCifras`).
// Pure: it runs in Node too.
import { MUESTRAS_POR_DIVISION, MUESTRAS_REGISTRO } from '../fnirsi-real/osciloscopio.ts';
import { PUNTOS_ONDA } from '../fnirsi-real/ondas.ts';
import { ARMONICOS_TONOS } from './respuesta.ts';

const coma = (v: number, d: number) => v.toFixed(d).replace('.', ',');

/** «1, 3, 5 y 7» */
export function listaY(v: readonly (number | string)[]): string {
  const t = v.map(String);
  return t.length <= 1 ? t.join('') : `${t.slice(0, -1).join(', ')} y ${t[t.length - 1]}`;
}

/** How long a record of the FNIRSI lasts at `sDiv` seconds per division (its first sample is a filler). */
export function duracionRegistro(sDiv: number): number {
  return ((MUESTRAS_REGISTRO - 1) * sDiv) / MUESTRAS_POR_DIVISION;
}

/** «81,8 ms», «818 ms», «1,64 s» (three significant figures). */
export function textoSegundos(s: number): string {
  if (s >= 1) return `${coma(s, s >= 10 ? 1 : 2)} s`;
  const ms = s * 1000;
  return `${coma(ms, ms >= 100 ? 0 : ms >= 10 ? 1 : 2)} ms`;
}

/** «±0,5 %» of a fraction 0.005. */
export const porcentaje = (f: number, d = 1) => `${coma(f * 100, d)} %`;

/** The fraction of the table's span each tone of the seven takes (the same sum the table is written from). */
export function fraccionPorTono(): number {
  let max = -Infinity;
  let min = Infinity;
  for (let i = 0; i < PUNTOS_ONDA; i++) {
    const s = ARMONICOS_TONOS.reduce((a, t) => a + t.nivel * Math.sin(2 * Math.PI * t.orden * (i / PUNTOS_ONDA) + (t.fase * Math.PI) / 180), 0);
    if (s > max) max = s;
    if (s < min) min = s;
  }
  return 1 / (max - min);
}

export { coma as numeroComa };
