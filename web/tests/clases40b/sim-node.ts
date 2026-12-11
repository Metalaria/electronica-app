// 4.0 (app40b): the ladder's simulation with the app's WebAssembly ngspice in Node (the loader of tests/laboratorio11
// swaps the simulator's worker for the same engine in this process). Prints one JSON line, read by
// tests/clases40b-unidad.spec.ts. The circuit's values are a SYNTHETIC fixture of the test (not a class's).
//   node --no-warnings --import ./tests/laboratorio11/registrar.mjs tests/clases40b/sim-node.ts
import { simularTexto } from '../../src/simulador/cliente.svelte.ts';
import emisorComun from '../../src/lib/leccion11/esquemas/emisor-comun/esquema.ts';
import { simularLectura, simularTransitorio, type EsquemaClase } from '../../src/lib/clases40/widgets/sim.ts';

const valores: Record<string, number> = {
  V_CC: 9,
  R_1: 100e3,
  R_2: 10e3,
  R_C: 5100,
  R_E: 220,
  C_E: 1e-3,
  beta: 150,
  V_BE: 0.7,
  V_s: 0.001,
  f: 1000,
  C_in: 1e-3,
  C_out: 1e-3,
  R_L: 10e3,
  V_A: 100,
};
const esquema: EsquemaClase = {
  nombre: 'emisor-comun',
  piezas: { vcc: 'V_CC', r1: 'R_1', r2: 'R_2', rc: 'R_C', re: 'R_E', ce: 'C_E', beta: 'beta', vbe: 'V_BE', fuente: 'V_s', f: 'f', cin: 'C_in', cout: 'C_out', carga: 'R_L' },
};
const sim = (t: string) => simularTexto(t);
const pequena = await simularTransitorio(sim, emisorComun, esquema, valores);
const grande = await simularTransitorio(sim, emisorComun, esquema, { ...valores, V_s: 0.03 });
const conEarly = await simularTransitorio(sim, emisorComun, { ...esquema, modelo_transistor: { VAF: 'V_A' } }, valores);
const vc = await simularLectura(sim, emisorComun, esquema, valores, 'vc');
const resumen = (r: Awaited<ReturnType<typeof simularTransitorio>>) =>
  r.resultado ? { ganancia: r.resultado.ganancia, desfase: r.resultado.desfase, thd: r.resultado.thd, asimetria: r.resultado.semiciclos.asimetria, puntos: r.resultado.curva.t.length } : { error: r.error };
console.log(JSON.stringify({ valores, pequena: resumen(pequena), grande: resumen(grande), conEarly: resumen(conEarly), vafEnNetlist: /VAF=100/.test(conEarly.netlist), vc }));
process.exit(0);
