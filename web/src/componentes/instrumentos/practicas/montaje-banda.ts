// 2.3 (montajes23): the tolerance band of a DC voltage measured on the real breadboard after power, for «Montar en su
// protoboard». The same band as the practice's bench (lib/banda-real: the parts with a tolerance of the practice's
// circuit, the nominal run first, every corner of the tolerance box and the seeded draws), but of a plain operating
// point: the practice's circuit, with its supply at the value the user just read with the meter (the band of a
// divisor fed by a «9 V» battery that gives 9,4 V is the band at 9,4 V), and the meter's 10 MΩ input between the
// probes (the Brymen's and the FNIRSI's multimeters, as the bench's models: instrumentos/motor/dmm.ts).
// The runs go through the app's simulator (the caller passes `simular`), one netlist each.
// Plain TypeScript (Node runs it in the tests with the app's ngspice).

import { CIRCUITOS } from './circuitos.ts';
import { piezasDe } from '../../../lib/banda-real/tolerancias.ts';
import { aplicarJuego, juegosDeValores } from '../../../lib/banda-real/variantes.ts';
import { bandaDe, type BandaValor } from '../../../lib/banda-real/banda.ts';
import { leerPuntoTrabajo } from '../../protoboard/simulacion.ts';
import type { Simulacion } from '../../../simulador/motor/simular.ts';

/** The DC voltmeters' input resistance (motor/dmm.ts: Brymen and FNIRSI). */
export const R_VOLTIMETRO = 10e6;

/**
 * The netlists of the band: the circuit `variante` with every DC source of value `nominal` set to `vin` (the supply,
 * and a control tied to it by a wire, as practice 8's base), the voltmeter between `nodo` and `ref`, and an
 * operating point; one per value set.
 */
export function netlistsBanda(variante: string, nodo: string, ref: string, nominal: number | null, vin: number | null): { textos: string[]; partes: string[] } {
  let base = CIRCUITOS[variante];
  if (!base) throw new Error(`No hay circuito ${variante}`);
  if (nominal !== null && vin !== null) {
    base = base
      .split('\n')
      .map((l) => {
        const m = /^(\s*V\S*\s+\S+\s+\S+\s+DC\s+)(\S+)(.*)$/i.exec(l);
        if (!m) return l;
        const v = Number(m[2]);
        return Number.isFinite(v) && Math.abs(v - nominal) < 1e-9 ? `${m[1]}${vin.toExponential(6)}${m[3]}` : l;
      })
      .join('\n');
  }
  const piezas = piezasDe(variante, base);
  const juegos = juegosDeValores(piezas);
  const sonda = `Rvm__ ${nodo} ${ref} ${R_VOLTIMETRO}`;
  const textos = juegos.map((j) => `${aplicarJuego(base!, j).texto.replace(/\s+$/, '')}\n* ---- voltímetro y punto de trabajo (montajes23) ----\n${sonda}\n.op\n.end\n`);
  return { textos, partes: piezas.map((p) => p.nombre) };
}

/** The voltage between `nodo` and `ref` in one run, or null. */
export function tensionDe(sim: Simulacion, nodo: string, ref: string): number | null {
  const op = leerPuntoTrabajo(sim);
  if (!op) return null;
  const a = op.v[nodo.toLowerCase()];
  const b = ref === '0' ? 0 : op.v[ref.toLowerCase()];
  return a == null || b == null ? null : a - b;
}

/** The band of a DC reading: every run simulated with `simular` (the app's simulator, or ngspice in the tests). */
export async function bandaTension(
  variante: string,
  nodo: string,
  ref: string,
  nominal: number | null,
  vin: number | null,
  simular: (texto: string) => Promise<Simulacion>,
): Promise<{ banda: BandaValor | null; partes: string[] }> {
  const { textos, partes } = netlistsBanda(variante, nodo, ref, nominal, vin);
  const valores: (number | null)[] = [];
  for (const t of textos) valores.push(tensionDe(await simular(t), nodo, ref));
  return { banda: bandaDe(valores), partes };
}
