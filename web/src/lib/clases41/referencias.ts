// 4.1 (owner's point 7, review of app41-temario, findings 1 and 2): the references a bench measurement goes to the lab
// notebook with — what its card compared it with when it was made, and the verdict of «¿La diferencia es real?»
// (compararConReferencia, the same sentence the card shows). Only the bench measurement is noted: never a value the
// card worked out with the class's model. Pure: runs in Node.
//
//   - «La escalera de modelos»: each row of the ladder above the bench (each model, then the SPICE simulation), with
//     the verdict of the measurement against it (the row taken as exact, as the card does with the simulation).
//   - «Diseño con especificaciones»: the design's nominal value (the class's model with the parts chosen) with its
//     verdict; the specification's band (whether the measurement, with its U, is inside); and, with the Monte Carlo,
//     where the learner's copy falls among the simulated copies.

import { formatoValor } from '../../componentes/calculadoras/unidades.ts';
import { cifrasES, compararConReferencia } from '../clases40/widgets/incertidumbre.ts';
import type { ReferenciaMedida } from '../clases40/tipos.ts';
import { analizarTexto } from '../leccion11/texto.ts';

export interface MedidaConU {
  valor: number;
  /** The expanded uncertainty (null or not finite: none). */
  U: number | null;
}

/**
 * A class's label as legible plain text for the notebook and its report: subscripts and superscripts keep their mark
 * («r_{o}» → «r_o», «V_{BE}» → «V_BE», «10^{3}» → «10^3»: not «ro», which reads as another word), bold goes, and live
 * values are written through `valor`.
 */
export function rotuloLegible(s: string, valor: (id: string) => string = (id) => `{${id}}`): string {
  return analizarTexto(s)
    .map((x) => (x.t === 'val' ? valor(x.id) : x.t === 'sub' ? `_${x.s}` : x.t === 'sup' ? `^${x.s}` : x.s))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

const finito = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** One reference: the value, the verdict and its sentence (`nombre` is how the sentence calls the reference). */
export function referenciaComparada(m: MedidaConU, rotulo: string, valor: number, unidad: string, nombre = rotulo.toLowerCase(), cifras = 3): ReferenciaMedida {
  const c = compararConReferencia(m.valor, finito(m.U) ? m.U : null, valor, 0, { medido: 'su banco', referencia: nombre }, unidad, cifras);
  return { rotulo, valor, ...(unidad ? { unidad } : {}), veredicto: c.veredicto, texto: c.texto };
}

/**
 * The ladder's references: every row that is not the bench's and has a value (a model, the simulation), in the card's
 * order, with its plain title. A row still without a value (the simulation running or failed) is left out.
 */
export function referenciasEscalera(filas: readonly { rotulo: string; origen: string; valor: number | null }[], m: MedidaConU, unidad: string, cifras = 3): ReferenciaMedida[] {
  return filas.filter((f) => f.origen !== 'banco' && finito(f.valor)).map((f) => referenciaComparada(m, f.rotulo, f.valor as number, unidad, f.origen === 'simulacion' ? 'la simulación' : f.rotulo.toLowerCase(), cifras));
}

/** «de 196 Hz a 503 Hz», «al menos 10», «como mucho 1 mA» (a band's ends as written). */
export function textoBanda(min: number | undefined, max: number | undefined, unidad: string): string {
  const f = (v: number) => formatoValor(v, unidad, 4, true);
  if (finito(min) && finito(max)) return `de ${f(min)} a ${f(max)}`;
  if (finito(min)) return `al menos ${f(min)}`;
  if (finito(max)) return `como mucho ${f(max)}`;
  return 'sin límites';
}

/** Whether the measurement is inside the band, and whether its U interval crosses an end. */
export function situarEnBanda(m: MedidaConU, min: number | undefined, max: number | undefined): { dentro: boolean; cruza: boolean } {
  const U = finito(m.U) ? Math.abs(m.U) : 0;
  const dentro = (!finito(min) || m.valor >= min) && (!finito(max) || m.valor <= max);
  const cruza = (finito(min) && m.valor - U < min && m.valor + U >= min) || (finito(max) && m.valor + U > max && m.valor - U <= max);
  return { dentro, cruza };
}

/**
 * The design's references: its nominal value (with the verdict), the specification's band and, with the Monte Carlo,
 * the share of the simulated copies below the measurement.
 */
export function referenciasDiseno(
  m: MedidaConU,
  o: { especificacion: string; min?: number; max?: number; nominal: number | null; unidad: string; percentil?: number | null; muestras?: number },
): ReferenciaMedida[] {
  const r: ReferenciaMedida[] = [];
  if (finito(o.nominal)) r.push(referenciaComparada(m, 'Lo nominal de su diseño (el modelo de la clase)', o.nominal, o.unidad, 'lo nominal de su diseño', 4));
  if (finito(o.min) || finito(o.max)) {
    const s = situarEnBanda(m, o.min, o.max);
    const texto = s.dentro
      ? `Su medida está dentro de la banda${s.cruza ? ', pero su incertidumbre cruza un extremo: con ella no se puede asegurar que cumpla' : ', también con su incertidumbre'}.`
      : `Su medida está fuera de la banda${s.cruza ? ', aunque su incertidumbre llega a un extremo: con ella no se puede asegurar que no cumpla' : ', también con su incertidumbre'}.`;
    r.push({ rotulo: `La especificación: ${o.especificacion}, ${textoBanda(o.min, o.max, o.unidad)}`, valor: null, ...(o.unidad ? { unidad: o.unidad } : {}), texto });
  }
  if (finito(o.percentil) && o.muestras) r.push({ rotulo: `Las ${o.muestras} copias simuladas de su diseño (Monte Carlo)`, valor: null, texto: `Su copia queda por encima del ${cifrasES(100 * o.percentil, 2)} % de las copias simuladas.` });
  return r;
}
