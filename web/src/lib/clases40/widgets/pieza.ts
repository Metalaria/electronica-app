// 4.1 (app41, ENCARGO_41 point 5): the class card «¿Qué pieza es?» (tipo 'pieza'): the bench tool of
// componentes/banco30/QuePieza.svelte inside a class, on the learner's own bench. Its `datos`, as a class file would
// give them (the compiler checks them: contenido/clases40_widgets.py `pieza`).
// Pure: runs in Node.

import type { MedidaAnotada, ReferenciaMedida, ResultadoTarjeta } from '../tipos.ts';
import { MINIMO_SERIE, conPrefijo, type Veredicto, type VeredictoDos, type VeredictoTres } from '../../banco30/pieza.ts';

/** The card's data: a part of two legs or a transistor (six captures), and the series resistor the class proposes. */
export interface DatosPieza {
  patas: 2 | 3;
  /** Ω; absent: 2 kΩ, the resistor of the owner's bench of 11-dic-2026 (the learner can change it). */
  ohmios?: number;
}

/** Whether `v` is a card's data (anything else: the card says it has no content yet). The series resistor, when given, of 1 kΩ or more (review, M8). */
export function datosPiezaValidos(v: unknown): v is DatosPieza {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const d = v as Record<string, unknown>;
  return (d.patas === 2 || d.patas === 3) && (d.ohmios === undefined || (typeof d.ohmios === 'number' && Number.isFinite(d.ohmios) && d.ohmios >= MINIMO_SERIE));
}

/** The series resistor a card starts with (Ω). */
export const OHMIOS_PIEZA = 2000;

// ------------------------------------------------------------------ the lab notebook (4.1, point 7 with point 5)

type Veredictos = { uno?: Veredicto | null; dos?: VeredictoDos | null; tres?: VeredictoTres | null };

/** What the card publishes with `completar` (Widget.svelte keeps it in the class's store): the measured value, its unit and what the tool said. */
export function resultadoPieza(v: Veredictos): ResultadoTarjeta | null {
  const m = medidaSinReferencias(v);
  if (m) return { valor: m.valor, unidad: m.unidad, resumen: m.resumen };
  const r = resumenSolo(v);
  return r === null ? null : { resumen: r };
}

/**
 * What the card notes in the lab notebook with its prop `anotarMedida` (MedidaAnotada; lib/clases41/cuaderno.svelte.ts):
 * the measured value with its unit (`resumen`: what the tool said) and as references the value the learner says is
 * marked on the part (`marcado`, SI; for a resistor, with the verdict whether the measurement's range holds it), the
 * nearest E24 value, and the part's reference he gives (`referencia`: «BC547B», «1N4148»). Null when there is no
 * measured value: a verdict without a number (a junction alone, nothing told) and a bound (review, M5: «abierto»,
 * «corto», «retiene» say «more than» or «less than» a value, which is not a measurement) are not noted.
 */
export function medidaPieza(v: Veredictos, marcado: number | null = null, referencia = ''): MedidaAnotada | null {
  const m = medidaSinReferencias(v);
  if (!m) return null;
  const refs: ReferenciaMedida[] = [];
  const u = !v.tres && !(v.dos && (v.dos.tipo === 'diodo' || v.dos.tipo === 'zener')) ? (v.uno ?? null) : null;
  const conMarca = (unidad: string, desde?: number, hasta?: number) => {
    if (marcado === null || !(marcado > 0)) return;
    const dentro = desde !== undefined && hasta !== undefined ? marcado >= desde && marcado <= hasta : null;
    refs.push({
      rotulo: 'Valor marcado en la pieza',
      valor: marcado,
      unidad,
      ...(dentro === null ? {} : { veredicto: dentro ? ('cabe' as const) : ('real' as const) }),
      texto: dentro === null ? 'El margen de esta medida no se da: se anota al lado.' : dentro ? 'Cabe en el margen de la medida.' : 'Queda fuera del margen de la medida.',
    });
  };
  if (u?.tipo === 'resistencia') {
    conMarca('Ω', u.desde, u.hasta);
    if (u.e24?.length) refs.push({ rotulo: 'Valor E24 más cercano', valor: u.e24[0]!, unidad: 'Ω' });
  } else if (u?.tipo === 'condensador') conMarca('F');
  const ref = referencia.trim().slice(0, 600);
  if (ref) refs.push({ rotulo: 'Referencia de la pieza', valor: null, texto: ref });
  return { ...m, ...(refs.length ? { referencias: refs } : {}) };
}

const resumen = (l: string[]) => l.slice(0, 2).join(' ').slice(0, 600);

/** The measured value of the verdicts in force, with its unit and what the tool said; null without one. */
function medidaSinReferencias(v: Veredictos): { valor: number; unidad: string; resumen: string } | null {
  if (v.tres) {
    const t = v.tres;
    const patas = Object.keys(t.voltios ?? {}).sort();
    if ((t.tipo !== 'npn' && t.tipo !== 'pnp') || !patas.length) return null;
    const p = patas[0]!;
    return { valor: t.voltios![p]!, unidad: 'V', resumen: resumen([...t.lineas, `Valor anotado: la unión de la base con la pata ${p}, a ${conPrefijo(t.amperios![p]!, 'A')}.`]) };
  }
  const d = v.dos;
  if (d && (d.tipo === 'diodo' || d.tipo === 'zener') && d.voltios !== undefined) return { valor: d.voltios, unidad: 'V', resumen: resumen(d.lineas) };
  const u = v.uno;
  if (!u) return null;
  if (u.tipo === 'resistencia') return { valor: u.ohmios!, unidad: 'Ω', resumen: resumen(u.lineas) };
  if (u.tipo === 'condensador') return { valor: u.faradios!, unidad: 'F', resumen: resumen(u.lineas) };
  if (u.tipo === 'codo' && u.voltios !== undefined) return { valor: u.voltios, unidad: 'V', resumen: resumen(u.lineas) };
  // (review, M5: «abierto», «corto» and «retiene» are bounds, not measurements)
  return null;
}

/** What the tool said, when there is no measured value; null with no verdict. */
function resumenSolo(v: Veredictos): string | null {
  if (v.tres) return resumen(v.tres.lineas);
  if (v.dos) return resumen(v.dos.lineas);
  return v.uno ? resumen(v.uno.lineas) : null;
}
