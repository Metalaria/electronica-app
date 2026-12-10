// 3.0 (point 6): the router's reading of a hash, pure (no history, no data, no Svelte), so that Node tests can check
// every route of the app (tests/navegacion30-unidad.spec.ts) with the very code lib/ruta.svelte.ts runs. What needs the
// book's data (a label a book expansion retired, lib/datos.ts destinoRetirado) stays in ruta.svelte.ts.
//
// The 3.0 redirects: the screens that disappeared and whose address now opens another one. There is one: the index of
// the projects by stages (#/etapas, nothing after it) is part of «Montar › Proyectos» (#/proyectos). Every other route
// of 2.x opens as before (the book's QR codes, epa://abrir/…, epa://leccion/…, the links stored in the user's data).

/** What the router keeps of a route (lib/ruta.svelte.ts `ruta`, without its history fields). */
export interface RutaLeida {
  vista: string;
  parte: string;
  ancla: string;
  /** Simulator page: '' (index), 'nuevo', a netlist id, 'editor…' or 'protoboard…'. */
  sim: string;
}

/** Old address (decoded, without «#/») → the address that replaces it (history.replaceState). */
export const REDIRECCIONES_30: Readonly<Record<string, string>> = {
  etapas: '#/proyectos',
};

/** The 3.0 redirect of a hash (#/… as location.hash gives it), or null when it is not one of them. */
export function redireccion30(hash: string): string | null {
  let h = hash.replace(/^#\/?/, '');
  try {
    h = decodeURIComponent(h);
  } catch {
    return null;
  }
  h = h.replace(/\/+$/, '');
  return Object.prototype.hasOwnProperty.call(REDIRECCIONES_30, h) ? REDIRECCIONES_30[h]! : null;
}

/** Views whose route is «#/<name>[/<ancla>]» with nothing else to read. */
const SIMPLES = new Set([
  'consolas',
  'proyectos',
  'fm7303',
  'instrumentos',
  'banco',
  'calculadoras',
  'repaso',
  'ejercicios',
  'diagnostico',
  'cursos',
  // 4.0: the master classes (lib/clases40/ruta.ts)
  'clases',
  'progreso',
  'practicar',
  'problema',
  'etapas',
  'abrir',
  'guia',
  'docente',
  'sincronizacion',
  'componentes',
  'conceptos',
]);

/**
 * The view of a decoded hash without «#/» (`cap05/sec-5.3`, `instrumentos/practica/1`…). A part of the book is any
 * first segment that is not a view: the reader decides whether the book has it.
 */
export function leerRuta(h: string): RutaLeida {
  const [a = '', ...resto] = h.split('/');
  const b = resto.join('/');
  if (!a) return { vista: 'inicio', parte: '', ancla: '', sim: '' };
  if (a === 'marcadores') return { vista: 'marcadores', parte: '', ancla: '', sim: '' };
  if (a === 'simulador') return { vista: 'simulador', parte: '', ancla: '', sim: b };
  if (a === 'editor') return { vista: 'simulador', parte: '', ancla: '', sim: b ? `editor/${b}` : 'editor' };
  if (a === 'protoboard') return { vista: 'simulador', parte: '', ancla: '', sim: b ? `protoboard/${b}` : 'protoboard' };
  if (a === 'leccion') {
    const [parte = '', ...demas] = resto;
    return { vista: 'leccion', parte, ancla: demas.join('/'), sim: '' };
  }
  if (a === 'glosario') return { vista: 'glosario', parte: 'glosario', ancla: b, sim: '' };
  if (SIMPLES.has(a)) return { vista: a, parte: '', ancla: b, sim: '' };
  return { vista: 'parte', parte: a, ancla: b, sim: '' };
}
