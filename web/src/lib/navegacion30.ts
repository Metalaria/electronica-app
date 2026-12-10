// 3.0 (point 6 of the owner, approved 3-dic-2026): where each route belongs in the navigation around learning,
// building and measuring. Five destinations — Inicio · Libro · Aprender · Montar · Medir — and, inside each, the part
// (the header's tab) a route marks. Pure (no Svelte, no DOM): lib/navegacion.svelte.ts reads it for the rail, the
// bottom bar and the header, and tests/navegacion30-unidad.spec.ts checks every route of the app with it.
//
//   Libro     Índice · Glosario · Marcadores
//   Aprender  Cursos · Ejercicios · Repaso · Animaciones · Progreso        (+ práctica inteligente, problema, diagnóstico)
//   Montar    Prácticas · Simulador · Protoboard · Calculadoras · Proyectos
//   Medir     Banco · Medidas · Caracterizar · Cuaderno
//
// A practice of printed chapter 21 is one page whatever the way it is done («Cómo la hace»): the five routes of
// practice n — the virtual bench, the guided lab, the virtual breadboard, the reader's breadboard and «Medir con su
// banco» — all mark «Montar › Prácticas» (componentes/practica30/MarcoPractica.svelte).

import type { RutaLeida } from './ruta-pura';
import { PRACTICA_DE_SECCION } from '../componentes/instrumentos/practicas/mapa';

/** The numbers of the practices of chapter 21 (1 … 12). */
const NUMEROS = new Set(Object.values(PRACTICA_DE_SECCION));

export type IdGrupo = 'inicio' | 'libro' | 'aprender' | 'montar' | 'medir';

export type IdParte =
  | 'inicio'
  | 'indice'
  | 'glosario'
  | 'marcadores'
  | 'cursos'
  | 'ejercicios'
  | 'repaso'
  | 'animaciones'
  | 'progreso'
  | 'practicas'
  | 'simulador'
  | 'protoboard'
  | 'calculadoras'
  | 'proyectos'
  | 'banco'
  | 'medidas'
  | 'caracterizar'
  | 'cuaderno';

export interface Ubicacion {
  /** null: a page outside the five (the lesson, a book label being resolved, the pages of «Más»). */
  grupo: IdGrupo | null;
  /** The tab it marks; null on a page of the group without a tab (práctica inteligente, problema del día…). */
  parte: IdParte | null;
}

/** The ways of doing one practice, in the order of «Cómo la hace». */
export type FormaPractica = 'banco' | 'laboratorio' | 'protoboard' | 'montaje' | 'medir';

export const FORMAS_PRACTICA: readonly FormaPractica[] = ['banco', 'laboratorio', 'protoboard', 'montaje', 'medir'];

/** The route of each way of practice n (the 2.x addresses, unchanged: the book's QR codes open the first). */
export function rutaForma(forma: FormaPractica, n: number): string {
  switch (forma) {
    case 'banco':
      return `#/instrumentos/practica/${n}`;
    case 'laboratorio':
      return `#/instrumentos/laboratorio/${n}`;
    case 'protoboard':
      return `#/protoboard/practica/${n}`;
    case 'montaje':
      return `#/instrumentos/montaje/${n}`;
    case 'medir':
      return `#/banco/circuito/practica/${n}`;
  }
}

/** The practice of chapter 21 a route shows, and in which way (null for any other route). */
export function practicaDeRuta(r: RutaLeida): { n: number; forma: FormaPractica } | null {
  const num = (s: string | undefined) => (s && /^[1-9]\d?$/.test(s) && NUMEROS.has(Number(s)) ? Number(s) : null);
  if (r.vista === 'instrumentos') {
    const [a, b] = r.ancla.split('/');
    const n = num(b);
    if (n === null) return null;
    if (a === 'practica') return { n, forma: 'banco' };
    if (a === 'laboratorio') return { n, forma: 'laboratorio' };
    if (a === 'montaje') return { n, forma: 'montaje' };
    return null;
  }
  if (r.vista === 'simulador') {
    const [a, b, c] = r.sim.split('/');
    const n = num(c);
    return a === 'protoboard' && b === 'practica' && n !== null ? { n, forma: 'protoboard' } : null;
  }
  if (r.vista === 'banco') {
    const [a, b, c] = r.ancla.split('/');
    const n = num(c);
    return a === 'circuito' && b === 'practica' && n !== null ? { n, forma: 'medir' } : null;
  }
  return null;
}

/** The group and the tab of a route. */
export function ubicar(r: RutaLeida): Ubicacion {
  const u = (grupo: IdGrupo | null, parte: IdParte | null): Ubicacion => ({ grupo, parte });
  if (practicaDeRuta(r)) return u('montar', 'practicas');
  const primero = r.ancla.split('/')[0] ?? '';
  switch (r.vista) {
    case 'inicio':
      return u('inicio', 'inicio');
    case 'parte':
      return u('libro', 'indice');
    case 'glosario':
      return u('libro', 'glosario');
    case 'marcadores':
      return u('libro', 'marcadores');
    case 'cursos':
    // 4.0: the master classes, one per course (lib/clases40/ruta.ts), are part of the courses
    case 'clases':
      return u('aprender', 'cursos');
    case 'ejercicios':
      return u('aprender', 'ejercicios');
    case 'repaso':
      return u('aprender', 'repaso');
    case 'componentes':
    case 'conceptos':
      return u('aprender', 'animaciones');
    case 'progreso':
      return u('aprender', 'progreso');
    case 'practicar':
    case 'problema':
    case 'diagnostico':
      return u('aprender', null);
    case 'simulador':
      return r.sim === 'protoboard' || r.sim.startsWith('protoboard/') ? u('montar', 'protoboard') : u('montar', 'simulador');
    case 'calculadoras':
      return u('montar', 'calculadoras');
    case 'proyectos':
    case 'etapas':
    case 'fm7303':
    case 'consolas':
      return u('montar', 'proyectos');
    case 'instrumentos':
      // #/instrumentos: the list of the practices; caracterizar and cuaderno are «Medir»; the free bench (libre,
      // circuito, editor: the virtual instruments on any circuit) is «Medir › Banco»
      if (!primero || primero === 'practica' || primero === 'laboratorio' || primero === 'montaje') return u('montar', 'practicas');
      if (primero === 'caracterizar') return u('medir', 'caracterizar');
      if (primero === 'cuaderno') return u('medir', 'cuaderno');
      return u('medir', 'banco');
    case 'banco':
      if (primero === 'ordenes' || primero === 'circuito') return u('medir', 'medidas');
      if (primero === 'registros') return u('medir', 'cuaderno');
      return u('medir', 'banco');
    default:
      // leccion, abrir, guia, docente, sincronizacion
      return u(null, null);
  }
}

/**
 * Whether the page uses the bench (the instruments' strip goes under the header): the five ways of a practice, the
 * free bench, «Caracterizar el banco», the measurement orders and «Del esquema a la medida». Not «Medir › Banco»
 * itself (its page is the whole panel) nor the notebook.
 */
export function usaBanco(r: RutaLeida): boolean {
  if (practicaDeRuta(r)) return true;
  const primero = r.ancla.split('/')[0] ?? '';
  if (r.vista === 'instrumentos') return !!primero && primero !== 'cuaderno';
  if (r.vista === 'banco') return primero === 'ordenes' || primero === 'circuito';
  return false;
}
