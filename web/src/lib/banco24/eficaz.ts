// Practice 4 of appendix M: the rms value by waveform.
//
// The app reads the table of 100 samples the generator is playing (order 0x02, only inside that table) and gives
// each table's rms value and rectified average about its mean, over the sine's. With that, what an AC voltmeter
// should show of each waveform is known without the oscilloscope: a true-rms meter follows the first column, a meter
// that averages (and is scaled for a sine) the second. Then it compares with what the Brymen and the FNIRSI's own
// multimeter read. The method is the one the owner documented for his tool (Metalaria/fnirsi-2c53t-link,
// docs/hardware_results_2026-11-25.md, «AC voltage by waveform»); this is the app's own code.
//
// Facts of the owner's units (one of each, 1-dic-2026 and 2-dic-2026): the Brymen follows the tables' rms within
// 0.22 %; the FNIRSI's meter is within 0.4 % of the Brymen on the five waveforms: both measure the rms. The FNIRSI's
// frames carry the frequency when it reads 1.0085 V or more and 0 Hz when it reads 0.9473 V or less, whatever the
// waveform (69 settled readings); where between those it changes was not measured. A frequency of 0 is not a fault.
// Plain TypeScript: it runs in Node too.

import { PUNTOS_ONDA } from '../fnirsi-real/ondas.ts';
import { RechazoBanco } from './comun-b.ts';

export interface FormaTabla {
  /** In the table's own counts. */
  media: number;
  /** Rms about the mean. */
  eficaz: number;
  /** Mean of the absolute value about the mean. */
  rectificada: number;
  bajo: number;
  alto: number;
}

/** A table's rms value and rectified average about its mean. Refused when it does not move. */
export function formaDeTabla(t: ArrayLike<number>): FormaTabla {
  const v = Array.from(t, Number);
  if (!v.length || v.some((x) => !Number.isFinite(x))) throw new RechazoBanco('tabla', 'La tabla leída no son números.');
  const bajo = Math.min(...v);
  const alto = Math.max(...v);
  if (alto === bajo) throw new RechazoBanco('tabla-quieta', 'La tabla no se mueve: es una tensión continua, sin valor eficaz de alterna.');
  const media = v.reduce((s, x) => s + x, 0) / v.length;
  const eficaz = Math.sqrt(v.reduce((s, x) => s + (x - media) ** 2, 0) / v.length);
  const rectificada = v.reduce((s, x) => s + Math.abs(x - media), 0) / v.length;
  return { media, eficaz, rectificada, bajo, alto };
}

/** The generator's table as read with order 0x02: 200 bytes, 100 samples of 16 bits, little-endian. */
export function tablaDeBytes(bytes: ArrayLike<number>): number[] {
  if (bytes.length !== 2 * PUNTOS_ONDA) throw new RechazoBanco('tabla', `La tabla del generador son ${2 * PUNTOS_ONDA} bytes y se han leído ${bytes.length}.`);
  return Array.from({ length: PUNTOS_ONDA }, (_, k) => (bytes[2 * k]! | (bytes[2 * k + 1]! << 8)) >>> 0);
}

export interface MedidaForma {
  /** The waveform's name (the generator's menu). */
  nombre: string;
  tabla: FormaTabla;
  /** Volts rms the meters read (null: not read). */
  brymen: number | null;
  fnirsi: number | null;
  /** The frequency the FNIRSI's frames carried, Hz (null: not read). */
  frecuenciaFnirsi: number | null;
}

export interface FilaEficaz extends MedidaForma {
  /** Rms and rectified average over the sine's. */
  eficazRel: number;
  rectificadaRel: number;
  /** What a meter that averages would show over what a true-rms one shows, minus one (%). */
  medioFrenteEficaz: number;
  /** Each meter over its own sine reading. */
  brymenRel: number | null;
  fnirsiRel: number | null;
  /** The Brymen's ratio against the table's rms and against its rectified average (%). */
  brymenFrenteEficaz: number | null;
  brymenFrenteMedia: number | null;
  /** The FNIRSI against the Brymen, same signal (%). */
  fnirsiFrenteBrymen: number | null;
}

/** The comparison table; `seno` is the row of the sine, against which the rest are taken. */
export function compararFormas(filas: readonly MedidaForma[], seno: MedidaForma): FilaEficaz[] {
  return filas.map((f): FilaEficaz => {
    const eficazRel = f.tabla.eficaz / seno.tabla.eficaz;
    const rectificadaRel = f.tabla.rectificada / seno.tabla.rectificada;
    const brymenRel = f.brymen !== null && seno.brymen ? f.brymen / seno.brymen : null;
    const fnirsiRel = f.fnirsi !== null && seno.fnirsi ? f.fnirsi / seno.fnirsi : null;
    return {
      ...f,
      eficazRel,
      rectificadaRel,
      medioFrenteEficaz: (rectificadaRel / eficazRel - 1) * 100,
      brymenRel,
      fnirsiRel,
      brymenFrenteEficaz: brymenRel === null ? null : (brymenRel / eficazRel - 1) * 100,
      brymenFrenteMedia: brymenRel === null ? null : (brymenRel / rectificadaRel - 1) * 100,
      fnirsiFrenteBrymen: f.fnirsi !== null && f.brymen ? (f.fnirsi / f.brymen - 1) * 100 : null,
    };
  });
}

/** The FNIRSI read at or above this with a frequency in its frames, at or below the next with 0 Hz (owner, 2-dic). */
export const CON_FRECUENCIA_DESDE = 1.0085;
export const SIN_FRECUENCIA_HASTA = 0.9473;

/** What to say of the frequency in the FNIRSI's frames for a reading of `voltios` rms. */
export function notaFrecuencia(voltios: number, frecuencia: number | null): string | null {
  if (frecuencia === null || frecuencia !== 0) return null;
  if (voltios <= SIN_FRECUENCIA_HASTA)
    return 'El FNIRSI da 0 Hz: no es un fallo. En las medidas del autor sus tramas llevan 0 Hz siempre que lee 0,9473 V o menos, sea cual sea la forma de onda.';
  if (voltios < CON_FRECUENCIA_DESDE)
    return 'El FNIRSI da 0 Hz. En las medidas del autor sus tramas llevan frecuencia desde 1,0085 V y 0 Hz hasta 0,9473 V; entre los dos no se ha medido dónde cambia.';
  return null;
}
