// 4.0 (master classes): the routes of the classes, all under «Aprender › Cursos» (lib/navegacion30.ts). Pure.
//
//   #/clases                                   the eleven classes, one per course
//   #/clases/<curso>                           the class map
//   #/clases/<curso>/<bloque>[/<n>]            a block, at its card n (0 by default)
//   #/clases/<curso>/diagnostico               the course's diagnostic test
//   #/clases/<curso>/examen                    the exam simulation
//   #/clases/<curso>/proyecto                  the course project
//   #/clases/<curso>/errores                   the misconception catalogue and the ones the learner showed
//   #/clases/<curso>/proyeccion                projection: the presenter's view
//   #/clases/<curso>/proyeccion/aula           projection: the audience's screen (second window, no app chrome)
//
// 4.1 (complete syllabus): a chapter's class has the same routes with its book part where a course class has the
// course («#/clases/cap01», «#/clases/cap01/modelo/2», «#/clases/apK/examen»): parts and course ids never collide
// (contenido/clases40.py checks it), so every 4.0 link stays as it was. And:
//   #/clases/<curso>/temario                   the course's classes: its course class, then one per chapter in order
//   #/clases/repaso                            the spaced review of the misconceptions shown (lib/clases41/repaso.ts)
//   #/clases/cuaderno                          the lab notebook of the classes (lib/clases41/cuaderno.ts)

export type PaginaClase = 'lista' | 'mapa' | 'bloque' | 'diagnostico' | 'examen' | 'proyecto' | 'errores' | 'proyeccion' | 'aula' | 'temario' | 'repaso' | 'cuaderno';

export interface RutaClase {
  pagina: PaginaClase;
  curso: string;
  bloque: string;
  n: number;
}

export const PAGINAS_CURSO: readonly PaginaClase[] = ['diagnostico', 'examen', 'proyecto', 'errores', 'proyeccion', 'temario'];
/** 4.1: pages of the classes that are not a class's (they take the place of the class key). */
export const PAGINAS_GENERALES: readonly PaginaClase[] = ['repaso', 'cuaderno'];

/** The class page of the route's anchor («analogica/pequena-senal/2»). */
export function leerRutaClase(ancla: string): RutaClase {
  const [curso = '', b = '', c = ''] = ancla.split('/').filter(Boolean);
  if (!curso) return { pagina: 'lista', curso: '', bloque: '', n: 0 };
  if ((PAGINAS_GENERALES as readonly string[]).includes(curso)) return { pagina: curso as PaginaClase, curso: '', bloque: '', n: 0 };
  if (!b) return { pagina: 'mapa', curso, bloque: '', n: 0 };
  if (b === 'proyeccion') return { pagina: c === 'aula' ? 'aula' : 'proyeccion', curso, bloque: '', n: 0 };
  if ((PAGINAS_CURSO as readonly string[]).includes(b)) return { pagina: b as PaginaClase, curso, bloque: '', n: 0 };
  const n = /^\d{1,3}$/.test(c) ? Number(c) : 0;
  return { pagina: 'bloque', curso, bloque: b, n };
}

export const hrefClases = () => '#/clases';
export const hrefClase = (curso: string) => `#/clases/${curso}`;
export const hrefBloque = (curso: string, bloque: string, n = 0) => `#/clases/${curso}/${bloque}${n ? `/${n}` : ''}`;
export const hrefPaginaCurso = (curso: string, p: 'diagnostico' | 'examen' | 'proyecto' | 'errores' | 'proyeccion') => `#/clases/${curso}/${p}`;
export const hrefAula = (curso: string) => `#/clases/${curso}/proyeccion/aula`;
/** 4.1: a course's classes (its course class, then the syllabus). */
export const hrefTemario = (curso: string) => `#/clases/${curso}/temario`;
export const hrefRepaso = () => '#/clases/repaso';
export const hrefCuaderno = () => '#/clases/cuaderno';

/** The audience's screen: drawn without the app's rail, bar and header (App.svelte). */
export function esAula(vista: string, ancla: string): boolean {
  return vista === 'clases' && leerRutaClase(ancla).pagina === 'aula';
}

/**
 * A place of the misconception catalogue's «reaparece» (CONTRATO_CLASES.md §4) as a route of the app: a class block or
 * card (the card's block, found by the caller with `bloqueDeTarjeta`), a lesson, a block of the book, the exam, the
 * diagnostic test, the project.
 */
export function rutaDeDonde(donde: string, bloqueDeTarjeta: (curso: string, id: string) => string | null, anclaLibro: (parte: string, n: number) => string | null): string | null {
  const [tipo, resto = ''] = donde.split(/:(.*)/s);
  const [curso = '', dentro = ''] = resto.split('/');
  switch (tipo) {
    case 'clase': {
      if (!dentro) return hrefClase(curso);
      const b = bloqueDeTarjeta(curso, dentro);
      return b ? hrefBloque(curso, b) : hrefBloque(curso, dentro);
    }
    case 'leccion':
      return `#/leccion/${resto}`;
    case 'libro': {
      const m = /^([A-Za-z0-9-]+)#(\d+)$/.exec(resto);
      if (!m) return null;
      const a = anclaLibro(m[1]!, Number(m[2]));
      return `#/${m[1]}${a ? `/${a}` : ''}`;
    }
    case 'examen':
      return hrefPaginaCurso(curso, 'examen');
    case 'diagnostico':
      return hrefPaginaCurso(curso, 'diagnostico');
    case 'proyecto':
      return hrefPaginaCurso(curso, 'proyecto');
    default:
      return null;
  }
}
