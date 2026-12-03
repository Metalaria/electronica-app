// 3.0 (owner's point 2): the simulated and the measured, laid over each other with the tolerance band, and the
// difference. No verdict beyond what the band already says (lib/banda-real/banda.ts situar and lineaValor: inside the
// band, or above or below it): the band is the circuit's parts within their tolerances, not the instruments' error,
// and a reading outside it is said to be outside, nothing more.
//
// The AC points are read against the simulation at the frequency the generator REALLY gave (the x of each measured
// point: the divider's frequency, or the one asked for when the app could not set it — then the page says so), scaled
// by the input the reader measured with the same instrument. The DC points against the operating point simulated with
// the supply he measured. The formatting and the difference are app30b's (lib/libro-vivo/figura-viva.ts), the band's
// sentence is 2.3's. Pure: runs in Node.

import type { Instrumento, OrigenX, ResultadoReceta } from '../banco30/tipos.ts';
import type { EjeFigura } from '../banco30/tipos.ts';
import { lineaValor, situar, textoBanda, type BandaValor, type Posicion } from '../banda-real/banda.ts';
import { textoValor } from '../libro-vivo/figura-viva.ts';
import { formatoSI } from '../../componentes/grafica/formato.ts';
import type { SerieXY } from '../../componentes/banco24/grafica.ts';
import type { CircuitoMedible } from './circuito.ts';
import { puntoDeClave, nombrePunto } from './puntos.ts';
import type { RecetaCircuito, SerieCircuito } from './receta.ts';
import { bandaAcEn, type SimulacionCircuito } from './simulacion.ts';

export const EJE_FRECUENCIA: EjeFigura = { magnitud: 'frecuencia', unidad: 'Hz', escala: 'log' };
export const ejeDe = (unidad: string, magnitud = 'tensión'): EjeFigura => ({ magnitud, unidad, escala: 'lineal' });

export interface FilaComparacion {
  serie: string;
  /** The point's key («vac:out»), «entrada» or «fuente:V1». */
  punto: string;
  nombre: string;
  instrumento: Instrumento;
  magnitud: string;
  unidad: string;
  /** The sweep's index. */
  i: number;
  /** Frequency of an AC point (Hz) and where it comes from; null for DC. */
  x: number | null;
  origenX: OrigenX | null;
  medido: number | null;
  dispersion: number | null;
  n: number;
  estable: boolean;
  manual: boolean;
  /** The simulated value (nominal) and its band; null when there is no simulation for it (said in `linea`). */
  banda: BandaValor | null;
  /** Measured minus simulated (nominal), in `unidad`. */
  diferencia: number | null;
  posicion: Posicion | null;
  /** The one sentence: where the reading falls, or why it is not compared. */
  linea: string;
}

export interface GraficaComparacion {
  nodo: string;
  titulo: string;
  series: SerieXY[];
}

export interface Comparacion {
  filas: FilaComparacion[];
  graficas: GraficaComparacion[];
  /** The measured input of the AC sweep per instrument (V rms), and supplies measured (name → V, the reference's). */
  entrada: Partial<Record<Instrumento, number>>;
  alimentacion: Record<string, number>;
  avisos: string[];
}

const DE = { brymen: 'su Brymen', fnirsi: 'su FNIRSI' } as const;
const APARATO = { brymen: 'Brymen', fnirsi: 'FNIRSI' } as const;

/** The supplies measured, by the reference instrument (the first of the recipe): what the DC simulation is rerun with. */
export function alimentacionMedida(receta: RecetaCircuito, r: ResultadoReceta): Record<string, number> {
  const out: Record<string, number> = {};
  for (const i of receta.instrumentos) {
    for (const s of receta.series) {
      if (s.instrumento !== i || !s.punto.startsWith('fuente:')) continue;
      const nombre = s.punto.slice(7);
      const m = r.series[s.id]?.puntos.find((p) => p.mediana !== null)?.mediana;
      if (m !== undefined && m !== null && out[nombre] === undefined) out[nombre] = m;
    }
  }
  return out;
}

function nombreFila(s: SerieCircuito): string {
  if (s.punto === 'entrada') return 'Entrada del circuito (tensión alterna, eficaz)';
  if (s.punto.startsWith('fuente:')) return `Fuente ${s.punto.slice(7)} (tensión continua)`;
  const p = puntoDeClave(s.punto);
  return p ? nombrePunto(p) : s.punto;
}

/** Laid over each other: each measured point with its simulated value, its band, the difference and the band's sentence. */
export function compararCircuito(_c: CircuitoMedible, receta: RecetaCircuito, r: ResultadoReceta, sim: { dc: SimulacionCircuito | null; ac: SimulacionCircuito | null }): Comparacion {
  const filas: FilaComparacion[] = [];
  const avisos: string[] = [];
  const entrada: Partial<Record<Instrumento, number>> = {};
  for (const i of receta.instrumentos) {
    const m = r.series[`entrada@${i}`]?.puntos.find((p) => p.mediana !== null)?.mediana;
    if (m !== undefined && m !== null) entrada[i] = m;
  }
  const alimentacion = alimentacionMedida(receta, r);
  if (r.frecuencias.some((f) => f.real === null)) avisos.push('Alguna frecuencia es la pedida, no la real del divisor (la aplicación no pudo ponerla): ese punto se compara con la simulación a la frecuencia pedida.');
  for (const s of receta.series) {
    const sr = r.series[s.id];
    if (!sr) continue;
    const unidad = sr.unidad || (s.magnitud === 'A DC' ? 'A' : 'V');
    for (const p of sr.puntos) {
      const ac = s.magnitud === 'V AC';
      const x = ac ? p.x : null;
      let banda: BandaValor | null = null;
      let porque = '';
      if (s.punto.startsWith('fuente:')) porque = 'Es la tensión de su fuente: la simulación de continua se ha hecho con este valor.';
      else if (s.punto === 'entrada') porque = 'Es la entrada medida: la simulación de alterna se escala con ella (un generador ideal de esta amplitud en todas las frecuencias).';
      else if (ac) {
        const vin = entrada[s.instrumento];
        const nodo = s.punto.slice(4);
        if (!sim.ac?.ac) porque = 'No hay simulación de alterna con la que compararla.';
        else if (vin === undefined) porque = `No hay lectura de la entrada con ${DE[s.instrumento]}: sin ella no se escala la simulación.`;
        else if (x === null || p.origenX === 'indice') porque = 'Este punto no tiene frecuencia.';
        else {
          banda = bandaAcEn(sim.ac.ac, nodo, x, vin);
          if (!banda) porque = 'La frecuencia cae fuera del barrido simulado.';
        }
      } else if (!sim.dc?.dc) porque = 'No hay simulación de continua con la que compararla.';
      else {
        const k = s.magnitud === 'A DC' ? `i:${s.punto.slice(4)}` : `v:${s.punto.slice(4).toLowerCase()}`;
        banda = sim.dc.dc[k] ?? null;
        if (!banda) porque = 'El simulador no ha dado ese valor.';
      }
      const medido = p.mediana;
      const posicion = banda && medido !== null ? situar(medido, banda) : null;
      const linea =
        medido === null
          ? 'Sin lectura.'
          : banda
            ? lineaValor(medido, banda, unidad, DE[s.instrumento], null, APARATO[s.instrumento])
            : porque;
      filas.push({
        serie: s.id,
        punto: s.punto,
        nombre: nombreFila(s),
        instrumento: s.instrumento,
        magnitud: s.magnitud,
        unidad,
        i: p.i,
        x,
        origenX: ac ? p.origenX : null,
        medido,
        dispersion: p.dispersion,
        n: p.n,
        estable: p.estable,
        manual: !!p.manual,
        banda,
        diferencia: banda && medido !== null ? medido - banda.nominal : null,
        posicion,
        linea,
      });
    }
  }
  // (one chart per AC node: the band's edges and the nominal curve over the sweep, scaled by the reference's input, and
  // the measured points of each instrument)
  const graficas: GraficaComparacion[] = [];
  const ref = receta.instrumentos.find((i) => entrada[i] !== undefined);
  const nodos = [...new Set(receta.series.filter((s) => s.punto.startsWith('vac:')).map((s) => s.punto.slice(4)))];
  for (const nodo of nodos) {
    const b = sim.ac?.ac?.nodos[nodo.toLowerCase()];
    const series: SerieXY[] = [];
    const medidas = receta.instrumentos.map((i) => ({
      i,
      puntos: (r.series[`vac:${nodo}@${i}`]?.puntos ?? []).filter((p) => p.mediana !== null && p.x > 0 && p.origenX !== 'indice').map((p) => [p.x, p.mediana!] as [number, number]),
    }));
    const xs = medidas.flatMap((m) => m.puntos.map((p) => p[0]));
    if (b && ref) {
      const vin = entrada[ref]!;
      const desde = xs.length ? Math.min(...xs) / 1.5 : sim.ac!.ac!.f[0]!;
      const hasta = xs.length ? Math.max(...xs) * 1.5 : sim.ac!.ac!.f[sim.ac!.ac!.f.length - 1]!;
      const idx = sim.ac!.ac!.f.map((f, k) => [f, k] as const).filter(([f]) => f >= desde && f <= hasta);
      const curva = (y: number[]) => idx.map(([f, k]) => [f, y[k]! * vin] as [number, number]);
      series.push({ nombre: 'Banda de las tolerancias (borde inferior)', puntos: curva(b.min), color: 1, linea: true });
      series.push({ nombre: 'Banda de las tolerancias (borde superior)', puntos: curva(b.max), color: 1, linea: true });
      if (receta.instrumentos.length === 1) series.push({ nombre: 'Simulado (valores nominales)', puntos: curva(b.nominal), color: 0, linea: true });
    }
    for (const m of medidas) if (m.puntos.length) series.push({ nombre: `Medido con el ${APARATO[m.i]}`, puntos: m.puntos, color: m.i === 'brymen' ? 3 : 2 });
    graficas.push({ nodo, titulo: `Nudo «${nodo}»: tensión alterna (eficaz) frente a la frecuencia`, series });
  }
  if (Object.keys(alimentacion).length) avisos.push(`La simulación de continua usa la tensión de la fuente que ha medido: ${Object.entries(alimentacion).map(([k, v]) => `${k} = ${formatoSI(v, 'V', 4)}`).join(', ')}.`);
  for (const [i, v] of Object.entries(entrada)) avisos.push(`La simulación de alterna se escala con la entrada que midió ${DE[i as Instrumento]}: ${formatoSI(v, 'V', 4)} eficaces.`);
  return { filas, graficas, entrada, alimentacion, avisos };
}

/** The row's values as the page and the notebook write them. */
export function textosFila(f: FilaComparacion): { x: string; medido: string; simulado: string; banda: string; diferencia: string } {
  const sufijo = f.manual ? ' (escrita a mano)' : f.estable ? '' : ' (sin asentarse)';
  return {
    x: f.x === null ? '—' : `${textoValor(f.x, EJE_FRECUENCIA)}${f.origenX === 'pedida' ? ' (pedida)' : ''}`,
    medido: f.medido === null ? '—' : `${formatoSI(f.medido, f.unidad, 4)}${sufijo}`,
    simulado: f.banda ? formatoSI(f.banda.nominal, f.unidad, 4) : '—',
    banda: f.banda ? textoBanda(f.banda, f.unidad) : '—',
    diferencia: textoDiferenciaSI(f.diferencia, f.unidad),
  };
}

/** «+12,3 mV», «−0,412 mA»: a difference with three significant digits and its SI prefix; «—» without one. */
export function textoDiferenciaSI(d: number | null, unidad: string): string {
  if (d === null || !Number.isFinite(d)) return '—';
  if (d === 0) return `0 ${unidad}`;
  return `${d > 0 ? '+' : '−'}${formatoSI(Math.abs(d), unidad, 3)}`;
}

/** «dentro», «por encima», «por debajo» (only what the band says). */
export function textoPosicion(p: Posicion | null): string {
  return p === null ? '—' : p === 'dentro' || p === 'exactitud' ? 'Dentro de la banda' : p === 'encima' ? 'Por encima de la banda' : 'Por debajo de la banda';
}
