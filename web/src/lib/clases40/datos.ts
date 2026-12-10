// 4.0 (master classes): loading the compiled classes (libro/clases40/indice.json and <curso>.json) and the class's
// model as the 1.1 lessons' model (lib/leccion11/modelo.ts: the same calculators' language, the same formatting).

import { leerJSON } from '../datos';
import { analizarTexto } from '../leccion11/texto';
import { compilarModelo, formatear, type ModeloCompilado, type Valores } from '../leccion11/modelo';
import type { Modelo } from '../leccion11/tipos';
import type { Bloque40, Clase40, CursoClases40, IndiceClases40, ModeloClase, Tarjeta40 } from './tipos';

let indice: Promise<IndiceClases40 | null> | null = null;
const cursos = new Map<string, Promise<CursoClases40>>();

export function cargarIndiceClases(): Promise<IndiceClases40 | null> {
  indice ??= leerJSON<IndiceClases40>('clases40/indice.json')
    .then((x) => (x && x.version === 1 && x.cursos ? x : null))
    .catch(() => {
      indice = null;
      return null;
    });
  return indice;
}

export function cargarCursoClases(curso: string): Promise<CursoClases40> {
  let p = cursos.get(curso);
  if (!p) {
    p = leerJSON<CursoClases40>(`clases40/${curso}.json`).then((d) => {
      if (!d || d.version !== 1 || d.curso !== curso || !d.clase?.bloques?.length) throw new Error(`La clase de ${curso} no se puede leer`);
      return d;
    });
    p.catch(() => cursos.delete(curso));
    cursos.set(curso, p);
  }
  return p;
}

const modelos = new WeakMap<ModeloClase, ModeloCompilado>();

/** The class's model compiled (its symbols parsed to the lessons' text runs). */
export function modeloDe(m: ModeloClase): ModeloCompilado {
  let mc = modelos.get(m);
  if (!mc) {
    const modelo: Modelo = {
      valores: Object.fromEntries(Object.entries(m.valores).map(([k, v]) => [k, { ...v, sim: analizarTexto(v.sim) }])),
      calculos: Object.fromEntries(Object.entries(m.calculos).map(([k, v]) => [k, { ...v, sim: analizarTexto(v.sim) }])),
      orden: m.orden,
    } as Modelo;
    mc = compilarModelo(modelo);
    modelos.set(m, mc);
  }
  return mc;
}

/** Evaluated values with a card's (or phase's) fixed values. */
export function valoresCon(m: ModeloClase, fijar?: Record<string, number>): Valores {
  return modeloDe(m).evaluar(fijar ?? {});
}

/** «82,7», «419 µA», «5,1 kΩ»: a quantity of the model, formatted as the lessons do. */
export function formatearDe(m: ModeloClase, id: string, v: Valores): string {
  return formatear(modeloDe(m).magnitud(id), v[id]);
}

/** The formatter of live values `{{id}}` for a text, with these values (and extra names, such as «estimacion»). */
export function valorTexto(m: ModeloClase, v: Valores, extra: Record<string, string> = {}): (id: string) => string {
  return (id) => (id in extra ? extra[id]! : formatearDe(m, id, v));
}

/** The class as app40b's widgets get it. */
export function claseDe(d: CursoClases40): Clase40 {
  return { ...d.clase, curso: d.curso, nombreCurso: d.nombreCurso, libro: d.libro };
}

/** The block of a card of the class (null when no block has it). */
export function bloqueDeTarjeta(d: CursoClases40, id: string): Bloque40 | null {
  for (const b of d.clase.bloques) if (b.id !== 'cierre' && (b as Bloque40).tarjetas.some((t) => t.id === id)) return b as Bloque40;
  return null;
}

export function tarjetaDe(d: CursoClases40, id: string): Tarjeta40 | null {
  for (const b of d.clase.bloques) if (b.id !== 'cierre') for (const t of (b as Bloque40).tarjetas) if (t.id === id) return t;
  return null;
}

/** The reader's route of a cited block («cap26#127» → #/cap26/sec-26.3). */
export function hrefCita(d: CursoClases40, clave: string): string {
  const c = d.libro[clave];
  if (!c) return '#/';
  return `#/${c.parte}${c.ancla ? `/${c.ancla}` : ''}`;
}
