// 3.0 (owner's point 4, the app's side): the living book. The figures and tables of the book that hold measured
// data come, with the author's numbers, from ONE file shared with the book: Fuentes/datos/figuras-medidas.json
// («epa-figuras-medidas-1», scratchpad/encargo30/CONTRATO_RECETAS.md), copied to web/public/libro/
// figuras-medidas.json by the book's tools. The reader shows those numbers under the figure; when the figure has a
// recipe, «Volver a medir con su banco» runs it with the bench's executor (lib/banco30/ejecutor.ts) and lays the
// reader's series over the author's, point by point, with the difference and NO verdict — as ComparaAutor of 2.5
// (lib/banco24/comparar-autor.ts): the author's numbers are of one unit of each instrument. The result can go to the
// bench notebook, and then the bench profile learns from its paired measurements (lib/perfil30/aprendizaje.ts),
// unless the bench was the simulated one of the tests (nothing it gives is a measurement).
// The file is read and checked by lib/banco30/figuras.ts (app30a). Pure: it runs in Node too.

import type { EntradaCuaderno, AparatoCuaderno } from '../cuaderno/cuaderno.ts';
import type { EjeFigura, FiguraMedida, Paso, PuntoSerie, ResultadoReceta, SerieAutor, SerieResultado } from '../banco30/tipos.ts';
import type { FigurasLeidas } from '../banco30/figuras.ts';
import { factorUnidad } from '../banco24/comparar-autor.ts';
import { FUNCIONES_APRENDIDAS, esAlterna, type FuncionAprendida, type MedidaPareada } from '../perfil30/aprendizaje.ts';

/** «<fig-M.5>» → «fig-M.5» (the label of the reader's block). */
export const etiquetaDe = (f: Pick<FiguraMedida, 'etiqueta'>) => f.etiqueta.replace(/^<|>$/g, '');

/** The figure of a block of the reader, by its label, among the file's (lib/banco30/figuras.ts `cargarFiguras`). */
export function figuraDeEtiqueta(leidas: Pick<FigurasLeidas, 'figuras'> | null, label: string | undefined): { id: string; figura: FiguraMedida } | null {
  if (!leidas || !label) return null;
  for (const [id, f] of leidas.figuras) if (etiquetaDe(f) === label) return { id, figura: f };
  return null;
}

/**
 * The y axis of a series: the figure's, or the series' own (`eje_y`, a field the book's file adds for the panels of a
 * figure in another unit: the readings in volts next to their ratio in per cent).
 */
export function ejeDe(f: FiguraMedida, s: SerieAutor): EjeFigura {
  const e = (s as SerieAutor & { eje_y?: unknown }).eje_y;
  return e && typeof e === 'object' && typeof (e as EjeFigura).unidad === 'string' && typeof (e as EjeFigura).magnitud === 'string' ? (e as EjeFigura) : f.ejes.y;
}

/** The figure's series grouped by their y axis (one chart and one table each), the figure's own axis first. */
export function gruposDeEjes(f: FiguraMedida): { eje: EjeFigura; series: SerieAutor[] }[] {
  const g: { eje: EjeFigura; series: SerieAutor[] }[] = [];
  for (const s of f.series) {
    const e = ejeDe(f, s);
    const x = g.find((y) => y.eje.unidad === e.unidad && y.eje.magnitud === e.magnitud);
    if (x) x.series.push(s);
    else g.push({ eje: e, series: [s] });
  }
  return g;
}

// ------------------------------------------------------------------ text


/** Decimals that keep four significant figures of a value (at most 4, at least 0). */
function decimalesPara(v: number): number {
  const a = Math.abs(v);
  if (!a) return 2;
  return Math.max(0, Math.min(4, 3 - Math.floor(Math.log10(a))));
}

/** A number with four significant figures and no trailing zeros, in Spanish: «99,49», «−0,0123», «1». */
function cifra(v: number): string {
  const t = String(Number(v.toFixed(decimalesPara(v))));
  return t.replace('.', ',').replace('-', '−');
}

/** A value of an axis as the page writes it: «1,05 V», «−3,67 %», «4,124 kHz», or the category's name. */
export function textoValor(v: number, eje: EjeFigura): string {
  if (eje.escala === 'categorias') return eje.categorias?.[Math.round(v)] ?? String(v);
  if (eje.unidad === 'Hz' && Math.abs(v) >= 1000) return `${cifra(v / 1000)}\u00a0kHz`;
  const u = eje.unidad === '°' ? '°' : eje.unidad ? `\u00a0${eje.unidad}` : '';
  return `${cifra(v)}${u}`;
}

/** «2-dic-2026» */
export function fechaFigura(f: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(f);
  if (!m) return f;
  return `${Number(m[3])}-${['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][Number(m[2]) - 1]}-${m[1]}`;
}

// ------------------------------------------------------------------ the reader's series against the author's

/** The reader's series that answers an author's series: the same id, or «y» when the figure has one series. */
export function serieSuya(f: FiguraMedida, s: SerieAutor, r: ResultadoReceta | null): SerieResultado | null {
  if (!r) return null;
  return r.series[s.id] ?? (f.series.length === 1 ? (r.series['y'] ?? null) : null);
}

export interface PuntoComparado {
  serie: string;
  xAutor: number;
  yAutor: number;
  /** The reader's point at that x (null: none within 2 % of it). */
  xSuyo: number | null;
  ySuyo: number | null;
  /** Spread of the reader's readings (max − min), in the axis's unit. */
  dispersion: number | null;
  n: number;
  estable: boolean;
  manual: boolean;
  /** Reader minus author, in the axis's unit; null without his point. */
  diferencia: number | null;
}

export interface SerieComparada {
  id: string;
  nombre: string;
  puntos: PuntoComparado[];
  /** The reader's points no author's point matches (another x). */
  sueltos: PuntoSerie[];
  /** Why there is no difference at all ('' when there is). */
  motivo: string;
}

/** x of the reader's point is the author's: the same category, or within 2 % (comparar-autor's `cerca`). */
function mismaX(eje: EjeFigura, a: number, b: number): boolean {
  if (eje.escala === 'categorias') return Math.round(a) === Math.round(b);
  return a === b || Math.abs(a - b) <= 0.02 * Math.abs(a);
}

/** One author's series against the reader's, point by point. */
export function compararSerie(f: FiguraMedida, s: SerieAutor, suya: SerieResultado | null): SerieComparada {
  const ex = f.ejes.x;
  if (!suya) return { id: s.id, nombre: s.nombre, puntos: s.puntos.map(([x, y]) => vacio(s.id, x, y)), sueltos: [], motivo: '' };
  const ey = ejeDe(f, s);
  const k = factorUnidad(suya.unidad, ey.unidad);
  const motivo = k === null ? `Su serie «${s.nombre}» está en ${suya.unidad || 'otra magnitud'} y la del autor en ${ey.unidad || 'otra magnitud'}: no se restan.` : '';
  const usados = new Set<number>();
  const puntos = s.puntos.map(([xa, ya]): PuntoComparado => {
    let mejor = -1;
    suya.puntos.forEach((p, i) => {
      if (usados.has(i) || !mismaX(ex, xa, p.x)) return;
      if (mejor < 0 || Math.abs(p.x - xa) < Math.abs(suya.puntos[mejor]!.x - xa)) mejor = i;
    });
    if (mejor < 0) return vacio(s.id, xa, ya);
    usados.add(mejor);
    const p = suya.puntos[mejor]!;
    const y = p.mediana === null || k === null ? null : p.mediana * k;
    return {
      serie: s.id,
      xAutor: xa,
      yAutor: ya,
      xSuyo: p.x,
      ySuyo: p.mediana === null ? null : k === null ? p.mediana : p.mediana * k,
      dispersion: p.dispersion === null || k === null ? null : p.dispersion * k,
      n: p.n,
      estable: p.estable,
      manual: !!p.manual,
      diferencia: y === null ? null : y - ya,
    };
  });
  return { id: s.id, nombre: s.nombre, puntos, sueltos: suya.puntos.filter((_, i) => !usados.has(i)), motivo };
}

function vacio(serie: string, x: number, y: number): PuntoComparado {
  return { serie, xAutor: x, yAutor: y, xSuyo: null, ySuyo: null, dispersion: null, n: 0, estable: false, manual: false, diferencia: null };
}

export function compararFigura(f: FiguraMedida, r: ResultadoReceta | null): SerieComparada[] {
  return f.series.map((s) => compararSerie(f, s, serieSuya(f, s, r)));
}

/** «+0,12 V», «−1,30 puntos» (a difference of percentages is in points, as ComparaAutor writes it); «—» without one. */
export function textoDiferencia(d: number | null, eje: EjeFigura): string {
  if (d === null || !Number.isFinite(d)) return '—';
  // (three significant figures: a difference says how far apart, not more)
  const v = Number(d.toPrecision(3));
  const t = `${v > 0 ? '+' : ''}${String(v).replace('.', ',').replace('-', '−')}`;
  if (eje.unidad === '%') return `${t} puntos`;
  return eje.unidad === '°' ? `${t}°` : eje.unidad ? `${t}\u00a0${eje.unidad}` : t;
}

// ------------------------------------------------------------------ what the bench profile learns from a result

/**
 * The paired measurements of a result: each series of the FNIRSI against a series of the Brymen of the same function
 * (the n-th of one with the n-th of the other), point by point at the same step of the sweep, when both readings are
 * read (not typed), settled and the Brymen's is not zero. The range of a pair is the FNIRSI's display scale of its
 * point (PuntoSerie.escala; '' when the result does not carry it: a 3.0 result saved before it did, readings over two
 * scales). The frequency of an AC pair: the x of the point when the
 * figure's x axis is in hertz, else the run's one frequency when it set only one. None from the simulated bench.
 */
export function medidasDeResultado(f: Pick<FiguraMedida, 'ejes'>, r: ResultadoReceta): MedidaPareada[] {
  if (r.identidad.simulado || r.fase !== 'terminada') return [];
  const deInstrumento = (o: 'fnirsi' | 'brymen') => Object.values(r.series).filter((s) => s.origen === o && (FUNCIONES_APRENDIDAS as readonly string[]).includes(s.magnitud));
  const fn = deInstrumento('fnirsi');
  const bm = deInstrumento('brymen');
  const out: MedidaPareada[] = [];
  for (const funcion of FUNCIONES_APRENDIDAS) {
    const a = fn.filter((s) => s.magnitud === funcion);
    const b = bm.filter((s) => s.magnitud === funcion);
    for (let k = 0; k < Math.min(a.length, b.length); k++) out.push(...pares(f, r, funcion, a[k]!, b[k]!));
  }
  return out;
}

const UNIDAD_FUNCION: Record<FuncionAprendida, string> = { 'V DC': 'V', 'V AC': 'V', 'A DC': 'A', 'A AC': 'A', Ω: 'Ω', Hz: 'Hz', F: 'F' };

function pares(f: Pick<FiguraMedida, 'ejes'>, r: ResultadoReceta, funcion: FuncionAprendida, a: SerieResultado, b: SerieResultado): MedidaPareada[] {
  const base = UNIDAD_FUNCION[funcion];
  const ka = factorUnidad(a.unidad || base, base);
  const kb = factorUnidad(b.unidad || base, base);
  if (ka === null || kb === null) return [];
  // (an x axis in hertz is the generator's frequency of each step of the sweep)
  const kx = f.ejes.x.escala !== 'categorias' ? factorUnidad(f.ejes.x.unidad, 'Hz') : null;
  const unica = r.frecuencias.length === 1 ? (r.frecuencias[0]!.real ?? r.frecuencias[0]!.pedida) : null;
  const out: MedidaPareada[] = [];
  for (const pa of a.puntos) {
    const pb = b.puntos.find((p) => p.i === pa.i);
    if (!pb || pa.mediana === null || pb.mediana === null || pb.mediana === 0 || !pa.estable || !pb.estable || pa.manual || pb.manual) continue;
    const medido = pa.mediana * ka;
    const referencia = pb.mediana * kb;
    const frecuencia = esAlterna(funcion) ? (kx !== null && pa.x > 0 ? pa.x * kx : unica) : null;
    out.push({
      aparato: 'fnirsi',
      funcion,
      // (3.0, app30d: the FNIRSI's display scale the point was read on, so the profile learns per scale; '' unknown)
      rango: pa.escala ?? '',
      frecuencia: frecuencia !== null && frecuencia > 0 ? frecuencia : null,
      referencia: 'brymen',
      desvio: 100 * (medido / referencia - 1),
      n: Math.max(1, Math.min(pa.n, pb.n)),
      medido,
      valorReferencia: referencia,
    });
  }
  return out;
}

// ------------------------------------------------------------------ the notebook's entry

type Nueva = Partial<EntradaCuaderno> & Pick<EntradaCuaderno, 'origen' | 'titulo'>;

/** The instruments of a run, from its identity (not the ones connected when it is saved). */
export function aparatosDe(r: ResultadoReceta): AparatoCuaderno[] {
  const a: AparatoCuaderno[] = [];
  const i = r.identidad;
  if (i.fnirsi && r.eleccion.fnirsi) a.push({ tipo: 'fnirsi', nombre: 'FNIRSI 2C53T', ...(i.fnirsi.nombre ? { enlace: i.fnirsi.nombre } : {}), parche: i.fnirsi.parche, protocolo: i.fnirsi.protocolo });
  if (i.brymen && r.eleccion.brymen) a.push({ tipo: 'brymen', nombre: 'Brymen BM869s', ...(i.brymen.nombre ? { enlace: i.brymen.nombre } : {}) });
  return a;
}

/**
 * The run of a figure's recipe as a notebook entry: one row per author's point (his value, the reader's, the
 * difference), the run's data (series with their readings, frequencies, notices) and its paired measurements.
 */
export function entradaFiguraViva(id: string, f: FiguraMedida, num: string | null, r: ResultadoReceta, comparadas: SerieComparada[]): Nueva {
  const label = etiquetaDe(f);
  const ex = f.ejes.x;
  const filas: string[][] = [];
  for (const s of comparadas) {
    const serie = f.series.find((x) => x.id === s.id);
    const ey = serie ? ejeDe(f, serie) : f.ejes.y;
    for (const p of s.puntos)
      if (p.ySuyo !== null)
        filas.push([
          s.nombre,
          textoValor(p.xAutor, ex),
          `${textoValor(p.ySuyo, ey)}${p.manual ? ' (escrita a mano)' : p.estable ? '' : ' (sin asentarse)'}`,
          textoValor(p.yAutor, ey),
          textoDiferencia(p.diferencia, ey),
        ]);
  }
  const nombre = num ? `Figura ${num} del libro` : 'Figura del libro';
  return {
    origen: 'barrido',
    titulo: `${r.identidad.simulado ? 'Banco simulado (no es una medida): ' : ''}volver a medir «${f.titulo}»`,
    fecha: r.fin || r.inicio,
    practica: { etiqueta: label, nombre: num ? `${nombre} (${f.titulo})` : f.titulo, ruta: `#/abrir/${label}` },
    aparatos: aparatosDe(r),
    tabla: { columnas: ['Serie', ex.magnitud ? ex.magnitud[0]!.toUpperCase() + ex.magnitud.slice(1) : 'x', 'Suyo', `Del autor (${fechaFigura(f.fecha)})`, 'Diferencia (suyo − autor)'], filas },
    datos: {
      formato: 'epa-figura-medida-1',
      figura: id,
      etiqueta: label,
      fase: r.fase,
      inicio: r.inicio,
      fin: r.fin,
      identidad: r.identidad,
      eleccion: r.eleccion,
      frecuencias: r.frecuencias,
      avisos: r.avisos,
      series: r.series,
    },
    medidas: medidasDeResultado(f, r),
  };
}

/** The steps of a recipe in order, the sweeps' inner ones included (for the page's list of what it will do). */
export function pasosPlanos(p: readonly Paso[] | null): Paso[] {
  const r: Paso[] = [];
  for (const x of p ?? []) {
    r.push(x);
    if (x.accion === 'barrer') r.push(...pasosPlanos(x.pasos));
  }
  return r;
}
