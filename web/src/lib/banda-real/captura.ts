// 2.3: «Capturar para el libro»: one real capture as a JSON file, the format the book's tool reads
// (herramientas/oscilograma_real.py in the book's repository; format 2 of the 2.3 brief, «epa-captura-1»):
//
//   { formato, fecha (ISO), aparato, practica (the practice's number n, or null), libro (its section label, or null),
//     ajustes, muestras, medidas_aparato, simulada }
//
// FNIRSI oscilloscope: `ajustes` from the newest record's settings bytes, `muestras` the 300 samples of the screen of
//   each channel that is on (12 divisions of 25), in volts at the probe tip, aligned on the trigger as the band is
//   (banda.ts `alinear`: the crossing at index 150; the trigger channel on its trigger level and edge, the other one on
//   its own middle level with the same edge, because the two records are separate and the time between them is not
//   established); sample k is at t = k·dt_s. `medidas_aparato` are the instrument's own twelve words of each channel
//   that is on, with its screen's labels and SI values, null when the link did not send them. `simulada`, in a
//   practice with a band, is the nominal simulated wave and the envelope on the same time axis (t_s = 0 at the first
//   sample), for CH1 when CH1 has a band and CH2 otherwise.
// Brymen BM869s, or the FNIRSI's multimeter: `lectura` {valor, unidad, funcion} instead of samples; `ajustes`,
//   `muestras` and `medidas_aparato` are null; `simulada` is the band of the value as one-point arrays
//   (t_s: [], v: [nominal], banda_min: [min], banda_max: [max]).
// Plain TypeScript (no Svelte): it runs in Node too.

import type { PantallaReal, LecturaReal } from '../brymen-real/protocolo.ts';
import type { MedidasOsciloscopio } from '../fnirsi-real/estado.ts';
import { CUENTAS_POR_DIVISION, voltios, type Traza } from '../fnirsi-real/osciloscopio.ts';
import { alinear, ANCHO_PANTALLA, type BandaValor, type Envolvente } from './banda.ts';
import type { FuncionFnirsi } from '../fnirsi-real/multimetro.ts';

export const FORMATO_CAPTURA = 'epa-captura-1';

export interface CanalCaptura {
  canal: 1 | 2;
  on: boolean;
  v_div: number;
  sonda: 1 | 10;
  acoplamiento: 'CC' | 'CA' | null;
  pos_div: number;
}

export interface SimuladaCaptura {
  t_s: number[];
  v: number[];
  banda_min: number[] | null;
  banda_max: number[] | null;
}

export interface Captura {
  formato: typeof FORMATO_CAPTURA;
  fecha: string;
  aparato: 'FNIRSI 2C53T' | 'Brymen BM869s';
  practica: number | null;
  libro: string | null;
  ajustes: {
    base_s_div: number;
    disparo: { canal: 1 | 2; modo: 'Normal' | 'Auto' | 'Único' | null; flanco: 'subida' | 'bajada' | null; nivel_v: number };
    canales: CanalCaptura[];
  } | null;
  muestras: { dt_s: number; ch1: number[] | null; ch2: number[] | null } | null;
  lectura?: { valor: number; unidad: string; funcion: string };
  medidas_aparato: { ch1: Record<string, number> | null; ch2: Record<string, number> | null } | null;
  simulada: SimuladaCaptura | null;
}

export interface Contexto {
  practica: number | null;
  libro: string | null;
}

/** Numbers as JSON keeps them, without the float noise of the conversions (seven significant figures). */
const r7 = (x: number) => (Number.isFinite(x) ? Number(x.toPrecision(7)) : 0);
const lista = (v: ArrayLike<number>) => Array.from(v, r7);

/** The instrument's own measurements with its screen's labels (owner, 27-11), SI. */
export function medidasConRotulos(m: MedidasOsciloscopio): Record<string, number> {
  return {
    Frec: r7(m.frecuencia),
    Per: r7(m.periodo),
    'Ciclo+': r7(m.ciclo),
    'Ciclo-': r7(m.cicloNegativo),
    'Anc+': r7(m.anchoPositivo),
    'Anc-': r7(m.anchoNegativo),
    'Vmáx': r7(m.vmax),
    'Vmín': r7(m.vmin),
    'Vp-p': r7(m.vpp),
    Amp: r7(m.amplitud),
    Vef: r7(m.valorEficaz),
    Med: r7(m.media),
  };
}

/** The volts of a whole record of one channel. */
export function voltiosDe(t: Traza): Float64Array {
  const v = new Float64Array(t.muestras.length);
  for (let k = 0; k < v.length; k++) v[k] = voltios(t, t.muestras[k]!);
  return v;
}

/** The trigger's level and edge to align channel `t` on (its own middle level when it is not the trigger channel). */
export function criterioAlineacion(t: Traza): { nivel: number | null; subida: boolean } {
  const a = t.ajustes;
  const subida = a.flancoDisparo !== 'bajada';
  const esDisparo = (a.canalDisparo ?? 'CH1') === `CH${t.canal + 1}`;
  if (!esDisparo) return { nivel: null, subida };
  const c = a.canales[t.canal];
  return { nivel: ((a.nivelDisparo - c.cero) / CUENTAS_POR_DIVISION) * c.voltiosDiv, subida };
}

/** The screen of one channel, aligned on the trigger, in volts. */
export function pantallaAlineada(t: Traza): { muestras: Float64Array; alineada: boolean } {
  const { nivel, subida } = criterioAlineacion(t);
  return alinear(voltiosDe(t), nivel, subida, ANCHO_PANTALLA);
}

/** The FNIRSI oscilloscope's capture: the newest record of each channel that is on (`trazas[k]` is CHk+1's). */
export function capturaOsciloscopio(
  trazas: readonly (Traza | null)[],
  medidas: readonly (MedidasOsciloscopio | null)[],
  ctx: Contexto,
  simulada: { env: Envolvente } | null,
  fecha = new Date(),
): Captura | null {
  const ts = trazas.filter((t): t is Traza => !!t);
  if (!ts.length) return null;
  // the newest record's settings (both channels' are in every header)
  const ref = ts.reduce((a, b) => (b.tick > a.tick ? b : a));
  const a = ref.ajustes;
  const canalDisparo: 0 | 1 = a.canalDisparo === 'CH2' ? 1 : 0;
  const cd = a.canales[canalDisparo];
  const canales: CanalCaptura[] = ([0, 1] as const).map((k) => {
    const c = a.canales[k];
    return { canal: (k + 1) as 1 | 2, on: c.activo, v_div: r7(c.voltiosDiv), sonda: c.sonda, acoplamiento: c.acoplamiento, pos_div: r7((c.cero - 128) / CUENTAS_POR_DIVISION) };
  });
  const de = (k: 0 | 1) => {
    const t = trazas[k];
    return t && t.ajustes.canales[k].activo ? lista(pantallaAlineada(t).muestras) : null;
  };
  const med = (k: 0 | 1) => {
    const t = trazas[k];
    const m = medidas[k];
    return m && (t ? t.ajustes.canales[k].activo : a.canales[k].activo) ? medidasConRotulos(m) : null;
  };
  let sim: SimuladaCaptura | null = null;
  if (simulada) {
    const e = simulada.env;
    sim = {
      t_s: Array.from({ length: e.nominal.length }, (_, k) => r7(k * a.periodoMuestra)),
      v: lista(e.nominal),
      banda_min: lista(e.min),
      banda_max: lista(e.max),
    };
  }
  return {
    formato: FORMATO_CAPTURA,
    fecha: fecha.toISOString(),
    aparato: 'FNIRSI 2C53T',
    practica: ctx.practica,
    libro: ctx.libro,
    ajustes: {
      base_s_div: r7(a.tiempoDiv),
      disparo: {
        canal: (canalDisparo + 1) as 1 | 2,
        modo: a.modoDisparo,
        flanco: a.flancoDisparo,
        nivel_v: r7(((a.nivelDisparo - cd.cero) / CUENTAS_POR_DIVISION) * cd.voltiosDiv),
      },
      canales,
    },
    muestras: { dt_s: r7(a.periodoMuestra), ch1: de(0), ch2: de(1) },
    medidas_aparato: { ch1: med(0), ch2: med(1) },
    simulada: sim,
  };
}

/** The function a meter's display shows, in words. */
export function funcionDePantalla(p: PantallaReal, extra: { diodo?: boolean; continuidad?: boolean } = {}): string {
  if (extra.diodo) return 'Diodo';
  if (extra.continuidad) return 'Continuidad';
  switch (p.unidad) {
    case 'V':
      return p.ac && p.dc ? 'Tensión alterna + continua' : p.ac ? 'Tensión alterna' : 'Tensión continua';
    case 'A':
      return p.ac && p.dc ? 'Corriente alterna + continua' : p.ac ? 'Corriente alterna' : 'Corriente continua';
    case 'Ω':
      return 'Resistencia';
    case 'F':
      return 'Capacidad';
    case 'Hz':
      return 'Frecuencia';
    case '°C':
      return 'Temperatura';
    default:
      return p.unidad || 'Sin unidad';
  }
}

const FUNCIONES_FNIRSI: Partial<Record<FuncionFnirsi, string>> = {
  vdc: 'Tensión continua',
  vac: 'Tensión alterna',
  ohm: 'Resistencia',
  diodo: 'Diodo',
  continuidad: 'Continuidad',
  temperatura: 'Temperatura',
  madc: 'Corriente continua (mA)',
  maac: 'Corriente alterna (mA)',
  adc: 'Corriente continua (A)',
  aac: 'Corriente alterna (A)',
  capacidad: 'Capacidad',
};

/** The capture of a multimeter reading (the real Brymen's, or the FNIRSI's multimeter's); null without a number. */
export function capturaMedidor(
  aparato: Captura['aparato'],
  p: PantallaReal,
  funcion: string,
  ctx: Contexto,
  banda: BandaValor | null,
  fecha = new Date(),
): Captura | null {
  if (p.valor === null || p.ol) return null;
  return {
    formato: FORMATO_CAPTURA,
    fecha: fecha.toISOString(),
    aparato,
    practica: ctx.practica,
    libro: ctx.libro,
    ajustes: null,
    muestras: null,
    lectura: { valor: r7(p.valor), unidad: p.unidad, funcion },
    medidas_aparato: null,
    simulada: banda ? { t_s: [], v: [r7(banda.nominal)], banda_min: [r7(banda.min)], banda_max: [r7(banda.max)] } : null,
  };
}

export const funcionBrymen = (l: LecturaReal) => funcionDePantalla(l.principal, { diodo: l.diodo, continuidad: l.continuidad });
export const funcionFnirsi = (f: FuncionFnirsi, p: PantallaReal) => FUNCIONES_FNIRSI[f] ?? funcionDePantalla(p);

/** `epa-captura-<fecha>-<practica>.json`: the local date and time (AAAA-MM-DD-hhmmss) and the practice's number (its «practica»), or «banco» outside a practice. */
export function nombreCaptura(fecha: Date, practica: number | null): string {
  const dos = (x: number) => String(x).padStart(2, '0');
  const f = `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}-${dos(fecha.getHours())}${dos(fecha.getMinutes())}${dos(fecha.getSeconds())}`;
  return `epa-captura-${f}-${practica === null ? 'banco' : String(practica)}.json`;
}

/** The capture as the file's text (two-space indentation, ending with a newline). */
export function textoCaptura(c: Captura): string {
  return JSON.stringify(c, null, 2) + '\n';
}
