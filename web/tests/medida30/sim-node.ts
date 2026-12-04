// 3.0 (app30c, «del esquema a la medida»): the flow's simulation with the app's WebAssembly ngspice in Node (the loader
// of tests/laboratorio11 swaps the simulator's worker for the same engine in this process). Prints one JSON line per
// case, read by tests/medida30-unidad.spec.ts.
//   node --no-warnings --import ./tests/laboratorio11/registrar.mjs tests/medida30/sim-node.ts
import { simularTexto } from '../../src/simulador/cliente.svelte.ts';
import { CIRCUITOS } from '../../src/componentes/instrumentos/practicas/circuitos.ts';
import { circuitoDeTexto } from '../../src/lib/medida30/circuito.ts';
import { bandaAcEn, simularCircuito } from '../../src/lib/medida30/simulacion.ts';

const p5 = circuitoDeTexto(CIRCUITOS.p5!, 'Práctica 5', { tipo: 'practica', n: 5, clave: 'p5' });
const s5 = await simularCircuito(p5, [{ tipo: 'vac', nodo: 'out' }], simularTexto, { fmin: 10, fmax: 100_000 });
const fc = 1 / (2 * Math.PI * 1600 * 100e-9);
console.log(
  JSON.stringify({
    caso: 'p5',
    corridas: s5.corridas,
    errores: s5.errores,
    nodos: s5.ac ? Object.keys(s5.ac.nodos) : null,
    puntos: s5.ac?.f.length ?? 0,
    fc,
    enFc: s5.ac ? bandaAcEn(s5.ac, 'out', fc, 1) : null,
    en100: s5.ac ? bandaAcEn(s5.ac, 'out', 100, 1) : null,
    en10k: s5.ac ? bandaAcEn(s5.ac, 'out', 10_000, 2) : null,
  }),
);

const p1 = circuitoDeTexto(CIRCUITOS.p1!, 'Práctica 1', { tipo: 'practica', n: 1, clave: 'p1' });
const s1 = await simularCircuito(p1, [{ tipo: 'vdc', nodo: 'out' }, { tipo: 'idc', pieza: 'R1' }], simularTexto, { alimentacion: { V1: 9.2 } });
console.log(JSON.stringify({ caso: 'p1', corridas: s1.corridas, errores: s1.errores, dc: s1.dc, alimentacion: s1.alimentacion }));

// (the editor's own writer: a source with DC, AC and SIN values, as generarNetlist writes it)
const ed = circuitoDeTexto(`* Paso bajo del editor
V1 in 0 DC 0 AC 1 SIN(0 1 1k)
R1 in out 10k
C1 out 0 10n
.tran 1u 5m
.end
`, 'Paso bajo', { tipo: 'editor' });
const se = await simularCircuito(ed, [{ tipo: 'vac', nodo: 'out' }], simularTexto, { fmin: 10, fmax: 100_000 });
const fce = 1 / (2 * Math.PI * 10e3 * 10e-9);
console.log(JSON.stringify({ caso: 'editor', generador: ed.generador?.nombre ?? null, lineal: ed.lineal, piezas: ed.piezas, errores: se.errores, enFc: se.ac ? bandaAcEn(se.ac, 'out', fce, 1) : null, fc: fce }));
process.exit(0);
