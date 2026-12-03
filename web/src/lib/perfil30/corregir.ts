// 3.0 (owner's point 3): a real reading corrected with the bench profile, for the band of tolerances
// (componentes/instrumentos/practicas/BandaReal.svelte) and the full-screen bench view (lib/banco25b/pantalla.ts), as
// 2.4 did: first what the profile learnt from the notebook (aprendizaje.ts: its range and, in AC, the band of the
// frequency), else the 2.4/2.5 results of appendix M (banco24/perfil.ts `corregirFnirsi`), else nothing (the
// manufacturer's accuracy, as before). The sentence says which. Pure.

import { corregirFnirsi, type Perfil } from '../banco24/perfil.ts';
import { corregirAprendido, type FuncionAprendida, type PerfilAprendido } from './aprendizaje.ts';

export interface LecturaACorregir {
  /** The display: its unit without prefix («V»), prefix, decimals, AC or not. */
  unidad: string;
  prefijo: string;
  decimales: number;
  ac: boolean;
  /** AC: the frequency the reading was taken at (the FNIRSI's frame), when known. */
  frecuencia: number | null;
}

function funcionDe(l: LecturaACorregir): FuncionAprendida | null {
  if (l.unidad === 'V') return l.ac ? 'V AC' : 'V DC';
  if (l.unidad === 'A') return l.ac ? 'A AC' : 'A DC';
  if (l.unidad === 'Ω' || l.unidad === 'Hz' || l.unidad === 'F') return l.unidad;
  return null;
}

/** A FNIRSI reading (SI) corrected: the learnt profile, else the 2.5 results (volts only), else null. */
export function corregirLecturaFnirsi(perfil: Perfil, aprendido: PerfilAprendido | null | undefined, x: number, l: LecturaACorregir): { valor: number; texto: string } | null {
  const funcion = funcionDe(l);
  if (funcion) {
    const a = corregirAprendido(aprendido, x, { aparato: 'fnirsi', funcion, unidad: `${l.prefijo}${l.unidad}`, decimales: l.decimales, frecuencia: l.frecuencia });
    if (a) return { valor: a.valor, texto: a.texto };
  }
  return l.unidad === 'V' ? corregirFnirsi(perfil, x, { ac: l.ac, decimales: l.decimales, frecuencia: l.frecuencia }) : null;
}

/** A Brymen reading (SI) corrected with what the profile learnt against values known beforehand; null without it. */
export function corregirLecturaBrymen(aprendido: PerfilAprendido | null | undefined, x: number, l: LecturaACorregir): { valor: number; texto: string } | null {
  const funcion = funcionDe(l);
  if (!funcion) return null;
  const a = corregirAprendido(aprendido, x, { aparato: 'brymen', funcion, unidad: `${l.prefijo}${l.unidad}`, decimales: l.decimales, frecuencia: l.frecuencia });
  return a ? { valor: a.valor, texto: a.texto } : null;
}
