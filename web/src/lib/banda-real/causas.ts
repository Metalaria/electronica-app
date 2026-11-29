// 2.3: when a real reading or trace falls outside the band of the tolerances, the causes the application can check
// with what it has, each with the book section that explains it. A cause is only given when the numbers support it:
//   - probe X1/X10: the real one is about ten times (or a tenth of) the expected one (8 to 12.5);
//   - AC coupling hiding the DC: the real channel is on AC (its record says so), the simulated one on DC, the expected
//     wave has a mean of its own and the real one has (almost) none;
//   - loading by the input: the real channel's probe setting gives another input resistance (1 MΩ at X1, 10 MΩ at X10)
//     than the simulated one, and the expected values scaled by the divider that the source resistance of the
//     measured point (its DC Thévenin resistance, from the circuit's netlist: .tf) makes with each one contain the
//     real reading;
//   - tolerance: the reading would be reached, to first order, with up to twice the tolerances assumed;
//   - (2.3, beyond the brief's list, because the link carries it) the real FNIRSI's generator is not set as the
//     simulated one.
// Plain TypeScript (no Svelte): it runs in Node too.

import { formatoSI } from '../../componentes/grafica/formato.ts';
import type { BandaValor } from './banda.ts';
import type { Pieza } from './tolerancias.ts';

export interface Causa {
  id: 'sonda' | 'acoplamiento' | 'carga' | 'tolerancia' | 'generador' | 'ninguna';
  texto: string;
  /** Book section that explains it, and its part (for the route #/<parte>/<label>). */
  label: string;
  parte: string;
}

export const SECCIONES = {
  sonda: { label: 'sec-21.8', parte: 'cap21', titulo: 'La sonda ×1 frente a ×10' },
  acoplamiento: { label: 'sec-21.7', parte: 'cap21', titulo: 'Acoplamiento de entrada: AC, DC y GND' },
  carga: { label: 'sec-47.2', parte: 'cap47', titulo: 'Medir sin falsear la medida' },
  tolerancia: { label: 'sec-2.3', parte: 'cap02', titulo: 'Tolerancia, coeficiente de temperatura y ruido' },
  generador: { label: 'sec-21.16', parte: 'cap21', titulo: 'El generador de señal DDS' },
  ninguna: { label: 'sec-22.10', parte: 'cap22', titulo: 'Cierre: lo que demuestran las prácticas y por qué no cuadran' },
} as const;

const causa = (id: Causa['id'], texto: string): Causa => ({ id, texto, label: SECCIONES[id].label, parte: SECCIONES[id].parte });
const f3 = (v: number, u: string) => formatoSI(v, u, 3);
const num = (x: number, d = 1) => x.toLocaleString('es-ES', { maximumFractionDigits: d, minimumFractionDigits: d });
const pc = (x: number) => `${num(x * 100, x * 100 < 10 ? 1 : 0)} %`;

/**
 * How many times the assumed tolerances the parts would need for the band to reach `x`, to first order (the band's
 * distance from the nominal value grows in proportion to the tolerances); null when the band has no width on that side.
 */
export function vecesTolerancia(x: number, b: BandaValor): number | null {
  if (x > b.max) return b.max > b.nominal ? (x - b.nominal) / (b.max - b.nominal) : null;
  if (x < b.min) return b.min < b.nominal ? (b.nominal - x) / (b.nominal - b.min) : null;
  return 1;
}

/** «R1 y R2 (±5 %), C1 (±10 %)». */
export function textoPiezas(piezas: readonly Pieza[]): string {
  const grupos = new Map<number, string[]>();
  for (const p of piezas) grupos.set(p.tol, [...(grupos.get(p.tol) ?? []), p.nombre]);
  return [...grupos.entries()]
    .map(([tol, nombres]) => `${nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}` : nombres[0]} (±${num(tol * 100, 0)} %)`)
    .join(', ');
}

/**
 * The tolerance cause, when the band has a real width on the reading's side: at least `minimo` (the instrument's
 * resolution, or for a frequency 1 % of it). Below that the spread of the runs is the measurement's own arithmetic
 * (a generator's frequency read through crossings moves by a few parts per ten thousand with any part), not the parts.
 */
function porTolerancia(x: number, b: BandaValor, piezas: readonly Pieza[], que: string, minimo = 0): Causa | null {
  const lado = x > b.max ? b.max - b.nominal : b.nominal - b.min;
  if (!(lado > minimo)) return null;
  const s = vecesTolerancia(x, b);
  if (s === null || s <= 1 || s > 2 || !piezas.length) return null;
  return causa(
    'tolerancia',
    `${que} cabría si sus piezas se desviaran ${num(s, 1)} veces lo supuesto (estimación a primer orden): mida el valor real de ${piezas.map((p) => p.nombre).join(', ')} y compruebe su tolerancia.`,
  );
}

const ninguna = () =>
  causa('ninguna', 'Ninguna de las causas que la aplicación puede comprobar (sonda X1/X10, acoplamiento en CA, carga de la entrada, tolerancias) explica la diferencia: revise el montaje, las conexiones y los ajustes.');

/** Causes for a multimeter reading outside its band. */
export function causasValor(d: { real: number; banda: BandaValor; unidad: string; piezas: readonly Pieza[] }): Causa[] {
  const c = porTolerancia(d.real, d.banda, d.piezas, 'Su lectura');
  return c ? [c] : [ninguna()];
}

/**
 * A generator's setting. `indice` is the waveform's place in the instrument's menu (the simulated generator's list,
 * motor/generador.ts FORMAS, follows the instrument's thirteen fixed waves from 0 to 12; 2.3: at 9 both are now
 * «Direct current», «Continua»; the entries a unit adds from 13 on are not compared).
 */
export interface GeneradorComparable {
  indice: number;
  nombre: string;
  frecuencia: number;
  /** V, as each generator gives it (from 0 to this value). */
  amplitud: number;
}

/** Whether two waveform places can be compared (both lists name the same shape there). */
export const formaComparable = (i: number) => Number.isInteger(i) && i >= 0 && i <= 12;

export interface DatosTraza {
  vppReal: number;
  mediaReal: number;
  fReal: number | null;
  vpp: BandaValor;
  media: BandaValor;
  f: BandaValor | null;
  sondaReal: 1 | 10;
  sondaSimulada: 1 | 10;
  acoplamientoReal: 'CC' | 'CA' | null;
  acSimulado: boolean;
  /** DC source resistance of the probed point (Ω), or null when unknown. */
  rs: number | null;
  /** One sample of the real channel (V): its resolution. */
  muestra: number;
  piezas: readonly Pieza[];
  /** The real FNIRSI's generator and the simulated one, when the practice drives the circuit with it. */
  generador?: { real: GeneradorComparable | null; simulado: GeneradorComparable } | null;
}

/** Input resistance of the 2C53T with the probe at X1 or X10 (the book's figures, as the bench's netlist uses). */
export const R_ENTRADA = { 1: 1e6, 10: 10e6 } as const;

/** Causes for an oscilloscope trace outside its band (in the order the reader should check them). */
export function causasTraza(d: DatosTraza): Causa[] {
  const res: Causa[] = [];
  const r = d.vpp.nominal > 0 ? d.vppReal / d.vpp.nominal : null;
  if (r !== null && ((r >= 8 && r <= 12.5) || (r >= 0.08 && r <= 0.125)))
    res.push(
      causa(
        'sonda',
        `La traza real es unas ${num(r > 1 ? r : 1 / r)} veces ${r > 1 ? 'mayor' : 'menor'} que la esperada: el conmutador de la sonda y el ajuste «Sonda» del FNIRSI (está en X${d.sondaReal}) no coinciden, uno en X1 y otro en X10.`,
      ),
    );
  if (d.acoplamientoReal === 'CA' && !d.acSimulado) {
    const m = d.media.nominal;
    if (Math.abs(m) >= Math.max(0.1 * d.vpp.nominal, 2 * d.muestra) && Math.abs(d.mediaReal) <= 0.3 * Math.abs(m))
      res.push(
        causa(
          'acoplamiento',
          `Su canal está en CA y la señal esperada tiene una componente continua de ${f3(m, 'V')}; la traza real queda centrada en ${f3(d.mediaReal, 'V')}: el acoplamiento en CA la quita. Póngalo en CC para comparar.`,
        ),
      );
  }
  if (d.rs !== null && d.rs > 0 && d.sondaReal !== d.sondaSimulada) {
    const ri = R_ENTRADA[d.sondaReal];
    const rsim = R_ENTRADA[d.sondaSimulada];
    const factor = ri / (ri + d.rs) / (rsim / (rsim + d.rs));
    const holgura = 2 * d.muestra;
    if (Math.abs(factor - 1) >= 0.01 && d.vppReal >= d.vpp.min * factor - holgura && d.vppReal <= d.vpp.max * factor + holgura)
      res.push(
        causa(
          'carga',
          `El punto medido tiene unos ${f3(d.rs, 'Ω')} de resistencia de fuente (en continua) y su FNIRSI está en X${d.sondaReal} (${f3(ri, 'Ω')} de entrada) mientras el simulado está en X${d.sondaSimulada} (${f3(rsim, 'Ω')}): con esa carga la señal queda en el ${pc(factor)} de la esperada, y así sí cabe en la banda (supuesto que el conmutador de la sonda esté como su ajuste).`,
        ),
      );
  }
  const t = porTolerancia(d.vppReal, d.vpp, d.piezas, 'El Vpp real', d.muestra);
  if (t) res.push(t);
  else if (d.fReal !== null && d.f) {
    const tf = porTolerancia(d.fReal, d.f, d.piezas, 'La frecuencia real', 0.01 * Math.abs(d.f.nominal));
    if (tf) res.push(tf);
  }
  const g = d.generador;
  if (g?.real) {
    const difF = Math.abs(g.real.frecuencia - g.simulado.frecuencia) > 0.01 * g.simulado.frecuencia;
    const difA = Math.abs(g.real.amplitud - g.simulado.amplitud) > 0.05 * g.simulado.amplitud;
    const difForma = formaComparable(g.real.indice) && formaComparable(g.simulado.indice) && g.real.indice !== g.simulado.indice;
    if (difF || difA || difForma)
      res.push(
        causa(
          'generador',
          `El generador de su FNIRSI da ${g.real.nombre.toLowerCase()} de ${formatoSI(g.real.frecuencia, 'Hz', 4)} y ${num(g.real.amplitud)} V; el simulado, ${g.simulado.nombre.toLowerCase()} de ${formatoSI(g.simulado.frecuencia, 'Hz', 4)} y ${num(g.simulado.amplitud)} V: póngalos iguales.`,
        ),
      );
  }
  return res.length ? res : [ninguna()];
}
