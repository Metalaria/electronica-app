// 4.1 (app41-motor4): the ladder's transient row (one value of a curve from t = 0) with the app's WebAssembly ngspice
// in Node (the loader of tests/laboratorio11 swaps the simulator's worker for the same engine in this process). Prints
// one JSON line, read by tests/clases40b-unidad.spec.ts. The circuits' values are SYNTHETIC fixtures of the test.
//   node --no-warnings --import ./tests/laboratorio11/registrar.mjs tests/clases40b/transitorio-node.ts
import { simularTexto } from '../../src/simulador/cliente.svelte.ts';
import cargaRc from '../../src/lib/leccion11/esquemas/carga-rc/esquema.ts';
import rlcEscalon from '../../src/lib/leccion11/esquemas/rlc-escalon/esquema.ts';
import { simularMedidaTransitoria, type EsquemaClase } from '../../src/lib/clases40/widgets/sim.ts';

const sim = (t: string) => simularTexto(t);
// an RC charged from 9 V through 10 kΩ, 100 µF: τ = 1 s
const rc: Record<string, number> = { V_F: 9, R: 10e3, C: 100e-6, t_fin: 5, V_63: 9 * (1 - Math.exp(-1)), tau: 1, V_alto: 20 };
const erc: EsquemaClase = { nombre: 'carga-rc', piezas: { fuente: 'V_F', r: 'R', c: 'C' } };
const nivel = await simularMedidaTransitoria(sim, cargaRc, erc, rc, { curva: 'vc', hasta: 't_fin', nivel: 'V_63' });
const tiempo = await simularMedidaTransitoria(sim, cargaRc, erc, rc, { curva: 'vc', hasta: 't_fin', tiempo: 'tau' });
const nunca = await simularMedidaTransitoria(sim, cargaRc, erc, rc, { curva: 'vc', hasta: 't_fin', nivel: 'V_alto' });
// an underdamped series RLC stepped from 10 V: 10 Ω, 10 mH, 10 µF (ζ = 0,158)
const rlc: Record<string, number> = { V_F: 10, R: 10, L: 0.01, C: 10e-6, t_fin: 0.005 };
const erlc: EsquemaClase = { nombre: 'rlc-escalon', piezas: { fuente: 'V_F', r: 'R', l: 'L', c: 'C' } };
const pico = await simularMedidaTransitoria(sim, rlcEscalon, erlc, rlc, { curva: 'vc', hasta: 't_fin', pico: 'maximo' });
const r = (x: Awaited<ReturnType<typeof simularMedidaTransitoria>>) => ({ valor: x.valor, error: x.error ?? null, puntos: x.curva?.t.length ?? 0, tran: /\.tran .* uic/.test(x.netlist) });
console.log(JSON.stringify({ nivel: r(nivel), tiempo: r(tiempo), nunca: r(nunca), pico: r(pico) }));
process.exit(0);
