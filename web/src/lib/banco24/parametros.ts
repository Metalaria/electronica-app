// 2.4: the figures the calculations need, from the reader's bench profile when he has accepted one (perfil.ts), and
// otherwise from the author's reference file (referencia.ts). Never written by hand in the app: when neither has a
// figure the practice says it cannot do the calculation. Each value says where it comes from, and the page shows it.
import type { RectaGenerador, Respuesta } from './generador.ts';
import { numeroCelda, siCifra, type BancoReferencia } from './referencia.ts';
import { rSalidaGenerador, rectaGenerador, respuestaPerfil, type Perfil, type Uso } from './perfil.ts';

/** Ids of the reference file (libro24's banco-referencia.json) that the calculations read. */
export const CIFRAS_MOTOR = {
  /** mV per stored count of a flat table (61 levels, 2-dic). */
  pendiente: 'generador_mv_por_cuenta',
  /** mV at no count, same line. */
  desplazamiento: 'generador_desplazamiento',
  /** The generator's output resistance from two loads (1-dic). */
  rSalida: 'generador_r_salida',
  /** The Brymen's DC input, by its manual. */
  rBrymen: 'brymen_entrada_dc',
  /** Table of the FNIRSI's AC volts against the Brymen at 1 to 10 kHz (2-dic). */
  tablaRespuesta: 'tonos',
} as const;

const AUTOR = 'las medidas del autor (un ejemplar)';

export function rectaAutor(r: BancoReferencia | null): RectaGenerador | null {
  const p = siCifra(r, CIFRAS_MOTOR.pendiente);
  const d = siCifra(r, CIFRAS_MOTOR.desplazamiento);
  return p !== null && d !== null ? { pendiente: p, desplazamiento: d } : null;
}

/** The generator's line to use: the profile's, else the author's; null when there is none. */
export function recta(perfil: Perfil, r: BancoReferencia | null): Uso<RectaGenerador> | null {
  const a = rectaAutor(r);
  const u = rectaGenerador(perfil, a ?? { pendiente: NaN, desplazamiento: NaN });
  if (!u.dePerfil && !a) return null;
  return u.dePerfil ? u : { ...u, origen: AUTOR };
}

export function rSalida(perfil: Perfil, r: BancoReferencia | null): Uso<number> | null {
  const a = siCifra(r, CIFRAS_MOTOR.rSalida);
  const u = rSalidaGenerador(perfil, a ?? NaN);
  if (!u.dePerfil && a === null) return null;
  return u.dePerfil ? u : { ...u, origen: AUTOR };
}

export function rBrymen(r: BancoReferencia | null): Uso<number> | null {
  const v = siCifra(r, CIFRAS_MOTOR.rBrymen);
  return v === null ? null : { valor: v, origen: 'el manual del Brymen', dePerfil: false };
}

/**
 * The author's response of the FNIRSI in AC volts from the file's table (a header «1 kHz»… per column and a row of
 * «-0.51 %»… against the Brymen), with 1 at 50 and 500 Hz: with the generator on 50 Hz it stayed within 0.1 % of the
 * Brymen up to 200 Hz, and from 250 to 500 Hz the shortfall was the table's steps, not the meter (owner, 2-dic-2026).
 */
export function respuestaAutor(r: BancoReferencia | null): Respuesta | null {
  const t = r?.tablas[CIFRAS_MOTOR.tablaRespuesta];
  if (!t) return null;
  const fila = t.filas.find((f) => f.slice(1).some((c) => numeroCelda(c) !== null));
  if (!fila) return null;
  const puntos: [number, number][] = [];
  t.columnas.forEach((c, i) => {
    const m = /^\s*(\d+(?:\.\d+)?)\s*(k?)Hz/.exec(c);
    const v = numeroCelda(fila[i] ?? '');
    if (m && v !== null) puntos.push([Number(m[1]) * (m[2] ? 1000 : 1), 1 + v / 100]);
  });
  if (!puntos.length) return null;
  return [[50, 1], [500, 1], ...puntos.filter(([f]) => f > 500)];
}

export function respuesta(perfil: Perfil, r: BancoReferencia | null): Uso<Respuesta> | null {
  const p = respuestaPerfil(perfil);
  if (p) return { valor: [[Math.min(50, p.valor[0]?.[0] ?? 50), 1], ...p.valor], origen: p.origen, dePerfil: true };
  const a = respuestaAutor(r);
  return a ? { valor: a, origen: AUTOR, dePerfil: false } : null;
}
