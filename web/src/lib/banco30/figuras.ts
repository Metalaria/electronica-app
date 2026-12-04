// 3.0 (point 1, «cualquier medida del libro como una orden»): the book's figures and tables with measured data and
// their recipes, from libro/figuras-medidas.json (the book's Fuentes/datos/figuras-medidas.json, copied by
// contenido/figuras_medidas.py; CONTRATO_RECETAS.md). Fields the app does not know are ignored («tipo», «pdf»,
// «nota»…). A figure that does not check is left out and said so; a recipe that does not check is kept with its errors
// (the page says «no se puede» and why). Without the file the list is empty and the page says there are none.

import { FORMATO_FIGURAS, type EjeFigura, type FiguraMedida, type FicheroFiguras, type SerieAutor } from './tipos.ts';
import { erroresReceta } from './plan.ts';

export const FICHERO_FIGURAS = 'figuras-medidas.json';

const esObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const esTexto = (v: unknown): v is string => typeof v === 'string';

function ejeValido(v: unknown): v is EjeFigura {
  if (!esObjeto(v) || !esTexto(v.magnitud) || !esTexto(v.unidad)) return false;
  if (v.escala !== 'log' && v.escala !== 'lineal' && v.escala !== 'categorias') return false;
  return v.escala !== 'categorias' || (Array.isArray(v.categorias) && v.categorias.every(esTexto));
}

function serieValida(v: unknown): v is SerieAutor {
  return (
    esObjeto(v) &&
    esTexto(v.id) &&
    esTexto(v.nombre) &&
    Array.isArray(v.puntos) &&
    v.puntos.every((p) => Array.isArray(p) && p.length >= 2 && typeof p[0] === 'number' && typeof p[1] === 'number' && Number.isFinite(p[0]) && Number.isFinite(p[1]))
  );
}

/** Why a figure is not usable ('' when it is). Its recipe's own errors are not counted here (erroresReceta). */
export function errorFigura(v: unknown): string {
  if (!esObjeto(v)) return 'no es un objeto';
  for (const k of ['etiqueta', 'titulo', 'seccion', 'fecha', 'fuente'] as const) if (!esTexto(v[k])) return `falta «${k}»`;
  if (!(v.practica === null || esTexto(v.practica))) return '«practica» no es un texto ni null';
  if (!esObjeto(v.ejes) || !ejeValido(v.ejes.x) || !ejeValido(v.ejes.y)) return 'sus ejes no son válidos';
  if (!Array.isArray(v.series) || !v.series.every(serieValida)) return 'sus series no son válidas (cada una con id, nombre y puntos numéricos)';
  if (!esObjeto(v.requiere) || typeof v.requiere.fnirsi !== 'boolean' || typeof v.requiere.brymen !== 'boolean') return '«requiere» no es válido';
  if (!(v.receta === null || Array.isArray(v.receta))) return '«receta» no es una lista ni null';
  if (v.sin_receta !== undefined && !esTexto(v.sin_receta)) return '«sin_receta» no es un texto';
  return '';
}

export interface FigurasLeidas {
  figuras: [string, FiguraMedida][];
  /** Figures left out, with why. */
  descartadas: { id: string; motivo: string }[];
  /** Recipe errors by figure id (the figure is kept; it cannot be run). */
  errores: Record<string, string[]>;
}

/** The file's figures in the file's order; an unusable file gives none. */
export function leerFiguras(d: unknown): FigurasLeidas {
  const r: FigurasLeidas = { figuras: [], descartadas: [], errores: {} };
  if (!esObjeto(d) || d.formato !== FORMATO_FIGURAS || !esObjeto(d.figuras)) return r;
  for (const [id, f] of Object.entries(d.figuras)) {
    const e = errorFigura(f);
    if (e) {
      r.descartadas.push({ id, motivo: e });
      continue;
    }
    const fig = f as FiguraMedida;
    r.figuras.push([id, fig]);
    if (fig.receta) {
      const er = erroresReceta(fig.receta);
      if (er.length) r.errores[id] = er;
    }
  }
  return r;
}

export function ficheroValido(d: unknown): d is FicheroFiguras {
  return esObjeto(d) && d.formato === FORMATO_FIGURAS && esObjeto(d.figuras);
}

let carga: Promise<FigurasLeidas | null> | null = null;

/** The file, once (null when this content has none). */
export function cargarFiguras(): Promise<FigurasLeidas | null> {
  carga ??= import('../datos')
    .then((m) => m.leerJSON<unknown>(FICHERO_FIGURAS))
    .then((d) => (ficheroValido(d) ? leerFiguras(d) : null))
    .catch(() => null);
  return carga;
}
