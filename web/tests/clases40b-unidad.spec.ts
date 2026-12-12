// 4.0 (app40b) in Node: the measurement-and-design cards of the master classes (lib/clases40/widgets/).
//   - Student's t and the coverage factor against the book's table (cap47, sec-new-47-gum);
//   - the GUM propagation against the book's own worked example (the shunt: u_c = 7,25 mA, ν_ef = 25, k = 2,11,
//     I = 9,998 A ± 0,015 A) and hand-computed cases (a reading's specification, a ratio whose gain error cancels,
//     the author's FNIRSI response from banco-referencia.json, the channels' factor), the verdict;
//   - the inventory (the owner's seed, removing and restoring, merging), the combinations of up to N parts (counts,
//     quantities, series and parallel of resistors and capacitors, worst case), the Monte Carlo (the same copies with
//     the same seed, statistics against analytic cases) and «Céntrelo» against an exhaustive search;
//   - the ladder's data path: the model's rows, the jump, the prediction, the simulation with the app's ngspice in
//     Node (tests/clases40b/sim-node.ts) and the bench measurement through the 3.0 recipe executor on app30a's
//     simulated bench, with its balance;
//   - the datasheet and safety cards' helpers, and contenido/clases40_widgets.py on synthetic fixtures
//     (tests/clases40b/validar.py).
// Every circuit value here is a SYNTHETIC fixture of the test, not a class's.
//   EPA_SIN_SERVIDOR=1 PLAYWRIGHT_BROWSERS_PATH=… npx playwright test tests/clases40b-unidad.spec.ts --workers=1
import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { factorCobertura, histograma, intervaloMasCorto, desviacionTipica } from '../src/lib/clases40/widgets/estadistica.ts';
import {
  certificado,
  compararConReferencia,
  cociente,
  desvioAutorFnirsiAlterna,
  especificacion,
  factorCanales,
  lecturaCanal,
  lecturaMultimetro,
  propagar,
  rectangular,
  resultado,
  tipoA,
  type Entrada,
} from '../src/lib/clases40/widgets/incertidumbre.ts';
import { SEMILLA, disponibles, inventarioVigente, itemValido, nuevoItem, quitarItem, unirItem, valoresSerie, type ItemInventario, type PiezaDisponible } from '../src/lib/clases40/widgets/inventario.ts';
import { combinaciones, toleranciaPeor } from '../src/lib/clases40/widgets/combinaciones.ts';
import { catalogoPosicion, centrar, combinacionInicial, comprobarNominal, monteCarlo, recuperarDiseno, guardarDiseno, type DatosDiseno, type Diseno } from '../src/lib/clases40/widgets/diseno.ts';
import type { ModeloLigero } from '../src/lib/clases40/widgets/modelo.ts';
import { anchos, diferenciaReal, filasModelo, salto, situarPrediccion, type DatosEscalera } from '../src/lib/clases40/widgets/escalera.ts';
import { recetaMedida, resultadoMedida, type MedidaBanco } from '../src/lib/clases40/widgets/banco.ts';
import { contrastar, valorBanco, type ParametroHoja } from '../src/lib/clases40/widgets/hoja.ts';
import { AISLAMIENTO_FNIRSI, bloquesAMostrar, etiquetasDe, instrumentosDe } from '../src/lib/clases40/widgets/seguridad.ts';
import { erroresReceta, planificar } from '../src/lib/banco30/plan.ts';
import { EjecutorReceta } from '../src/lib/banco30/ejecutor.ts';
import { BancoSimulado } from '../src/lib/banco30/backend-simulado.ts';
import type { InterfazUsuario, Paso } from '../src/lib/banco30/tipos.ts';
import type { BancoReferencia } from '../src/lib/banco24/referencia.ts';

test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'no browser: once'));

const WEB = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const REF = JSON.parse(readFileSync(path.join(WEB, 'public', 'libro', 'banco-referencia.json'), 'utf8')) as BancoReferencia;
const cerca = (a: number, b: number, tol: number) => expect(Math.abs(a - b), `${a} frente a ${b}`).toBeLessThanOrEqual(tol);

// ------------------------------------------------------------------ statistics

test('k de la t de Student al 95,45 %: la tabla del libro (sección 48.4)', () => {
  const libro: [number, number][] = [
    [2, 4.53],
    [3, 3.31],
    [4, 2.87],
    [5, 2.65],
    [8, 2.37],
    [10, 2.28],
    [20, 2.13],
    [50, 2.05],
    [Infinity, 2.0],
  ];
  for (const [nu, k] of libro) cerca(factorCobertura(nu), k, 0.005);
  // (the shortest interval of sorted values, the GUM Supplement 1 rule the book's code uses)
  const xs = Array.from({ length: 1001 }, (_, i) => i / 1000);
  const [a, b] = intervaloMasCorto(xs, 0.5);
  cerca(b - a, 0.5, 0.002);
  const h = histograma([0, 0.5, 1, 1, 2], 4);
  expect(h.cuentas).toEqual([1, 1, 2, 1]);
});

// ------------------------------------------------------------------ the GUM propagation

test('la propagación de la GUM reproduce el ejemplo del shunt del libro: 9,998 A ± 0,015 A con k = 2,11', () => {
  const lecturas = [100.03, 100.21, 100.12, 99.96, 100.17];
  const a = tipoA('v-a', 'dispersión', 'cinco lecturas', lecturas)!;
  cerca(a.media, 100.098, 1e-9);
  cerca(desviacionTipica(lecturas), 0.102, 0.0005);
  cerca(a.termino.u, 0.0458, 0.00005);
  expect(a.termino.nu).toBe(4);
  const aEsp = 0.0005 * a.media + 0.03;
  const V: Entrada = { id: 'V', nombre: 'V', valor: a.media, unidad: 'mV', terminos: [a.termino, rectangular('v-esp', 'especificación', 'multímetro', aEsp, 'mV')] };
  const Rs: Entrada = { id: 'Rs', nombre: 'Rs', valor: 10.012, unidad: 'mΩ', terminos: [certificado('rs', 'certificado', 'certificado', 0.006, 2)] };
  const d: Entrada = { id: 'd', nombre: 'δ', valor: 0, unidad: '', terminos: [rectangular('d', 'deriva', 'coeficiente', 2e-4)] };
  const b = propagar((x) => x.V! / (x.Rs! * (1 + x.d!)), [V, Rs, d], 'A');
  cerca(b.valor, 9.9978, 0.0001);
  const cu = b.filas.map((f) => f.cu * 1000);
  cerca(cu[0]!, 4.57, 0.01);
  cerca(cu[1]!, 4.62, 0.01);
  cerca(cu[2]!, 3.0, 0.01);
  cerca(cu[3]!, 1.15, 0.01);
  cerca(b.uc * 1000, 7.25, 0.01);
  expect(b.nuEf).toBe(25);
  cerca(b.k, 2.11, 0.005);
  cerca(b.U * 1000, 15.3, 0.05);
  // (its parts of u_c², as the book's table: 40 %, 41 %, 17 %, 2,5 %)
  expect(b.filas.map((f) => Math.round(f.parte * 100))).toEqual([40, 41, 17, 3]);
  expect(b.dominante?.termino.id).toBe('v-esp');
  const r = resultado(b.valor, b.U, 'A', b.k);
  expect(r.texto).toBe('9,998 A ± 0,015 A');
  expect(r.cobertura).toBe('k = 2,11, nivel de confianza del 95 % aproximadamente');
});

test('la especificación de una lectura del Brymen y un cociente con el mismo rango, que cancela la ganancia (a mano)', () => {
  // (5 V range of the Brymen, ± (0,02 % + 2 digits), resolution 0,1 mV: componentes/instrumentos/motor/dmm.ts)
  const e = especificacion('brymen', 'V DC', 2.5, null, 'V/4', 'x')!;
  expect(e.rango.max).toBe(5);
  cerca(e.terminos[0]!.u, 0.0005 / Math.sqrt(3), 1e-12);
  cerca(e.terminos[1]!.u, 0.0002 / Math.sqrt(3), 1e-12);
  const l = (id: string, v: number) => lecturaMultimetro(id, id, { aparato: 'brymen', funcion: 'V DC', valor: v, lecturas: [v, v, v], escala: 'V/4' }, null, REF);
  const v2 = l('v2', 4);
  const v1 = l('v1', 2);
  // (readings that did not move: the resolution counts, once)
  expect(v1.terminos.map((t) => t.id)).toEqual(['v1-espec-prop', 'v1-espec-dig', 'v1-res']);
  const b = propagar(cociente('v2', 'v1'), [v2, v1], '');
  cerca(b.valor, 2, 1e-12);
  // (the proportional parts are correlated, r = 1, and cancel exactly in a ratio; digits and resolution remain)
  const esperado = Math.sqrt(1.25 * (0.0002 ** 2 / 3) + 1.25 * (1e-4 ** 2 / 12));
  cerca(b.uc, esperado, 1e-9);
  expect(b.nuEf).toBe(Infinity);
  cerca(b.k, 2, 1e-6);
  // (without the correlation the gain term would count: a different range for the output)
  const v2b = lecturaMultimetro('v2', 'v2', { aparato: 'brymen', funcion: 'V DC', valor: 6, lecturas: [6, 6], escala: 'V/3' }, null, REF);
  expect(propagar(cociente('v2', 'v1'), [v2b, v1], '').uc).toBeGreaterThan(esperado);
});

test('los datos del apéndice M: la respuesta en alterna del FNIRSI del autor y el factor entre canales', () => {
  cerca(desvioAutorFnirsiAlterna(REF, 1000)!, -0.51, 1e-9);
  cerca(desvioAutorFnirsiAlterna(REF, 1500)!, -0.51 + (Math.log(1.5) / Math.log(2)) * (-3.67 + 0.51), 1e-9);
  expect(desvioAutorFnirsiAlterna(REF, 100)).toBe(0);
  expect(desvioAutorFnirsiAlterna(REF, 20000)).toBeNull();
  expect(desvioAutorFnirsiAlterna(null, 1000)).toBeNull();
  // (the FNIRSI's multimeter in AC at 1 kHz without a correction of the learner's profile: the author's deviation as a term)
  const l = lecturaMultimetro('v', 'V', { aparato: 'fnirsi', funcion: 'V AC', valor: 1, lecturas: [1, 1.001, 0.999], escala: 'V/4', frecuencia: 1000 }, null, REF);
  const sesgo = l.terminos.find((t) => t.id === 'v-sesgo')!;
  cerca(sesgo.u, 0.0051 / Math.sqrt(3), 1e-9);
  expect(sesgo.fuente).toContain('tonos');
  expect(l.avisos?.join(' ')).toContain('M.8');
  const k = factorCanales(REF)!;
  cerca(k.valor, 0.9955, 1e-12);
  cerca(k.terminos[0]!.u, 0.0055 / Math.sqrt(3), 1e-12);
  expect(k.terminos[0]!.fuente).toContain('p1_misma_senal_ganancia');
  // (a channel whose readings did not move: one sample, 1/25 of a division; a Vpp, two)
  const c = lecturaCanal('c', 'CH1', { canal: 1, valor: 0.5, lecturas: [0.5, 0.5], voltiosDiv: 0.5, magnitud: 'Vpp' });
  cerca(c.terminos[0]!.u, (Math.SQRT2 * 0.02) / (2 * Math.sqrt(3)), 1e-12);
});

test('¿La diferencia es real?: cabe, es real, sin incertidumbre', () => {
  expect(compararConReferencia(-74, 3, -77, 0, { medido: 'su banco', referencia: 'la simulación' }).veredicto).toBe('cabe');
  const r = compararConReferencia(-70, 3, -77, 0, { medido: 'su banco', referencia: 'la simulación' });
  expect(r.veredicto).toBe('real');
  cerca(r.En, 7 / 3, 1e-12);
  expect(r.texto).toContain('Entre la simulación (−77) y su banco (−70) hay 7.');
  expect(compararConReferencia(1, null, 2).veredicto).toBe('sin-incertidumbre');
  // (a reference with its own U widens the band)
  expect(compararConReferencia(-70, 3, -77, 7).veredicto).toBe('cabe');
});

// ------------------------------------------------------------------ the inventory and the combinations

test('el inventario: la semilla del dueño, quitar y volver a poner, la fusión y el rango de los electrolíticos', () => {
  const vig = inventarioVigente({});
  expect(vig.filter((i) => i.tipo === 'resistencia').map((i) => i.valor)).toEqual([10, 100, 220, 330, 1000, 2000, 5100, 10000, 100000, 1000000]);
  expect(vig.filter((i) => i.tipo === 'transistor').map((i) => i.referencia).sort()).toEqual(['BC327', 'BC337', 'BC516', 'BC517', 'BC547B', 'BC557B', 'BD139', 'BD140', 'IRLZ44N']);
  // (4.1: the owner's answer of 11-dic-2026 added the two ICs)
  expect(vig.filter((i) => i.tipo === 'integrado').map((i) => i.referencia).sort()).toEqual(['LM358', 'NE555']);
  expect(vig.filter((i) => i.tipo === 'diodo').map((i) => i.referencia)).toEqual(['1N4007', '1N4148', '1N5408', '6A6', 'LED rojo']);
  expect(SEMILLA.every(itemValido)).toBe(true);
  const r330 = vig.find((i) => i.valor === 330)!;
  const q = quitarItem(r330, 5);
  expect(inventarioVigente({ [q.id]: q }).some((i) => i.id === r330.id)).toBe(false);
  // (merging two devices: the newer wins, the same on both)
  const otro: ItemInventario = { ...r330, tolerancia: 0.01, t: 9 };
  expect(unirItem(q, otro)).toBe(otro);
  expect(unirItem(otro, q)).toBe(otro);
  expect(inventarioVigente({ [q.id]: unirItem(q, otro) }).find((i) => i.id === r330.id)?.tolerancia).toBe(0.01);
  expect(itemValido({ ...r330, valor: -1 })).toBe(false);
  expect(nuevoItem({ tipo: 'resistencia', valor: null }, 1, 'a')).toBeNull();
  expect(nuevoItem({ tipo: 'transistor', referencia: 'BC548' }, 1, 'a')?.id).toBe('t-bc548-a');
  // (the electrolytics «from 1 µF to 1000 µF»: no value unless a class asks for a series inside the range, marked)
  // (app40e: and the ceramic 104 of the book's appendix M, a value the owner has, not «por confirmar»)
  const ceramico = { item: 'c-ceramico-104', valor: 1e-7, tolerancia: null, cantidad: null, porConfirmar: false };
  // (4.1: and the electrolytic of 2,2 µF of the owner's note of 11-dic-2026, by its value, 50 V)
  const electrolitico = { item: 'c-electrolitico-2u2', valor: 2.2e-6, tolerancia: null, cantidad: null, porConfirmar: false };
  expect(disponibles(vig, 'condensador')).toEqual([ceramico, electrolitico]);
  const todos = disponibles(vig, 'condensador', { serieEnRango: 'E6' });
  expect(todos[0]).toEqual(ceramico);
  const e6 = todos.filter((p) => p.item === 'c-electroliticos');
  expect(e6).toHaveLength(18);
  expect(todos).toHaveLength(20);
  // (the range's 2,2 µF is the one he listed: not «por confirmar», named by its own item)
  expect(todos.find((p) => p.valor === 2.2e-6)).toMatchObject({ item: 'c-electrolitico-2u2', porConfirmar: false });
  expect(e6[0]!.valor).toBe(1e-6);
  expect(e6[e6.length - 1]!.valor).toBe(1e-3);
  expect(e6.every((p) => p.porConfirmar && p.tolerancia === 0.2)).toBe(true);
  expect(disponibles(vig, 'condensador', { serieEnRango: 'E6', tensionMinima: 63 })).toEqual([ceramico]);
  expect(valoresSerie('E12', 1000, 2000)).toEqual([1000, 1200, 1500, 1800, 2000].filter((v) => v !== 2000));
});

test('combinaciones de hasta N piezas: cuántas, las cantidades, serie y paralelo, condensadores, peor caso', () => {
  const p = (valor: number, cantidad: number | null = null, tolerancia: number | null = null): PiezaDisponible => ({ item: `r-${valor}`, valor, tolerancia, cantidad, porConfirmar: false });
  const dos = [p(330), p(2000)];
  const c2 = combinaciones(dos, { maxPartes: 2 });
  expect(c2).toHaveLength(8);
  expect(c2.find((c) => c.texto === '330 Ω + 2 kΩ' || c.texto === '2 kΩ + 330 Ω')?.valor).toBe(2330);
  expect(combinaciones([p(330, 1), p(2000, 1)], { maxPartes: 2 })).toHaveLength(4);
  const par = c2.find((c) => c.red.t === 'paralelo' && c.n === 2 && c.valor < 1001 && c.valor > 999)!;
  expect(par.valor).toBe(1000);
  // (the owner's resistors, three per position: 2 kΩ + 330 Ω + 330 Ω = 2,66 kΩ is there)
  const semilla = disponibles(inventarioVigente({}), 'resistencia');
  const c3 = combinaciones(semilla, { maxPartes: 3 });
  const x = c3.find((c) => c.n === 3 && Math.abs(c.valor - 2660) < 1e-9)!;
  expect(x.texto.match(/330 Ω/g)).toHaveLength(2);
  expect(x.texto).toContain('2 kΩ');
  expect(c3.every((c) => c.n <= 3)).toBe(true);
  // (capacitors: series and parallel swap)
  const caps = combinaciones([{ item: 'c', valor: 10e-6, tolerancia: null, cantidad: null, porConfirmar: false }], { maxPartes: 2, capacidad: true });
  expect(caps.map((c) => Number(c.valor.toPrecision(6))).sort((a, b) => a - b)).toEqual([5e-6, 10e-6, 20e-6]);
  const t = toleranciaPeor(c2.find((c) => c.valor === 2330)!, dos, () => 0.05);
  cerca(t.arriba, 0.05, 1e-12);
  cerca(t.abajo, -0.05, 1e-12);
  const mezcla = [p(330, null, 0.05), p(2000, null, 0.01)];
  const s = combinaciones(mezcla, { maxPartes: 2 }).find((c) => c.valor === 2330)!;
  cerca(toleranciaPeor(s, mezcla, (q) => q.tolerancia!).arriba, (20 + 16.5) / 2330, 1e-12);
});

// ------------------------------------------------------------------ the Monte Carlo and «Céntrelo»

function disenoUna(m: ModeloLigero, datos: DatosDiseno, items: ItemInventario[], inicio: Record<string, number | number[]>): Diseno {
  const d: Diseno = {};
  for (const p of datos.posiciones) {
    const cat = catalogoPosicion(items, p, datos.max_partes);
    d[p.valor] = { partes: cat.partes, combinacion: combinacionInicial(cat, inicio[p.valor])! };
  }
  void m;
  return d;
}

const item = (valor: number, tolerancia: number | null): ItemInventario => ({ id: `r-${valor}`, tipo: 'resistencia', valor, tolerancia, cantidad: null, t: 1 });

test('Monte Carlo: las mismas copias con la misma semilla, y la estadística de casos con solución exacta', () => {
  const m: ModeloLigero = { valores: { R: { valor: 1000 }, beta: { valor: 300 }, V: { valor: 0.7 } }, calculos: { y: { expr: 'R' }, b: { expr: 'beta' }, v: { expr: 'V' } } };
  const datos: DatosDiseno = {
    especificaciones: [{ valor: 'y', min: 975, max: 1025, rotulo: 'y' }],
    posiciones: [{ valor: 'R', tipo: 'resistencia', rotulo: 'R' }],
    max_partes: 1,
    variaciones: { valores: { beta: { min: 200, max: 450 }, V: { sigma: 0.02 } } },
    montecarlo: { muestras: 5000 },
  };
  const items = [item(1000, 0.05)];
  const d = disenoUna(m, datos, items, { R: 1000 });
  const a = monteCarlo(m, d, { R: 1000, beta: 300, V: 0.7 }, datos, 7);
  const b = monteCarlo(m, d, { R: 1000, beta: 300, V: 0.7 }, datos, 7);
  const c = monteCarlo(m, d, { R: 1000, beta: 300, V: 0.7 }, datos, 8);
  expect(a.valores).toEqual(b.valores);
  expect(a.valores).not.toEqual(c.valores);
  // (uniform in ± 5 %: mean R, σ = R·0,05/√3, half of the copies within ± 2,5 %)
  cerca(a.media, 1000, 1.5);
  cerca(a.desviacion, (1000 * 0.05) / Math.sqrt(3), 1);
  cerca(a.fraccion, 0.5, 0.025);
  expect(a.min).toBeGreaterThanOrEqual(950);
  expect(a.max).toBeLessThanOrEqual(1050);
  expect(a.histograma.cuentas.reduce((s, x) => s + x, 0)).toBe(5000);
  // (the interval «de 200 a 450» uniform; V_BE normal with σ = 20 mV)
  const datosB: DatosDiseno = { ...datos, especificaciones: [{ valor: 'b', min: 0, rotulo: 'b' }], histograma: { valor: 'b' } };
  const hb = monteCarlo(m, d, { R: 1000, beta: 300, V: 0.7 }, datosB, 3);
  cerca(hb.media, 325, 3.5);
  expect(hb.min).toBeGreaterThanOrEqual(200);
  expect(hb.max).toBeLessThanOrEqual(450);
  const datosV: DatosDiseno = { ...datos, especificaciones: [{ valor: 'v', min: 0, rotulo: 'v' }], histograma: { valor: 'v' } };
  const hv = monteCarlo(m, d, { R: 1000, beta: 300, V: 0.7 }, datosV, 4);
  cerca(hv.media, 0.7, 0.0015);
  cerca(hv.desviacion, 0.02, 0.0008);
  // (two parts in series, each ± 5 % on its own: σ = R·0,05·√(2/3), a triangular sum)
  const datos2: DatosDiseno = { ...datos, max_partes: 2, variaciones: { resistencias: 0.05 } };
  const items2 = [item(2000, null)];
  const d2 = disenoUna(m, datos2, items2, { R: [2000, 2000] });
  expect(d2.R!.combinacion.valor).toBe(4000);
  const s2 = monteCarlo(m, d2, { R: 4000 }, { ...datos2, especificaciones: [{ valor: 'y', min: 0, rotulo: 'y' }] }, 11);
  cerca(s2.desviacion, 2000 * 0.05 * Math.sqrt(2 / 3), 2);
  // (the saved design comes back on the same catalogue)
  const cat = { R: catalogoPosicion(items2, datos2.posiciones[0]!, 2) };
  expect(recuperarDiseno(guardarDiseno(d2), cat).R?.combinacion.valor).toBe(4000);
});

test('«Céntrelo»: la combinación del inventario más cerca del centro, como una búsqueda exhaustiva', () => {
  // (a synthetic «gain» y = R_C/53,2: the centre 50 of [45, 55] wants 2,66 kΩ = 2 kΩ + 330 Ω + 330 Ω)
  const m: ModeloLigero = { valores: { R_C: { valor: 2330 }, I: { valor: 1 } }, calculos: { y: { expr: 'R_C/53.2' }, i: { expr: 'I' } } };
  const datos: DatosDiseno = {
    especificaciones: [{ valor: 'y', min: 45, max: 55, rotulo: 'y', centrar: true }, { valor: 'i', max: 2, rotulo: 'i' }],
    posiciones: [{ valor: 'R_C', tipo: 'resistencia', rotulo: 'R_{C}' }],
    max_partes: 3,
    variaciones: { resistencias: 0.05 },
  };
  const items = inventarioVigente({});
  const d = disenoUna(m, datos, items, { R_C: [2000, 330] });
  expect(comprobarNominal(m, d, {}, datos.especificaciones)[0]!.cumple).toBe(false);
  const cat = { R_C: catalogoPosicion(items, datos.posiciones[0]!, 3) };
  const s = centrar(m, d, {}, datos, cat)!;
  expect(s).not.toBeNull();
  cerca(s.valor, 50, 1e-9);
  expect(s.cambios).toHaveLength(1);
  expect(s.cambios[0]!.despues.valor).toBe(2660);
  const mejor = Math.min(...cat.R_C.combinaciones.map((c) => Math.abs(c.valor / 53.2 - 50)));
  cerca(Math.abs(s.valor - 50), mejor, 1e-12);
  // (already at the centre: nothing better to suggest)
  expect(centrar(m, s.diseno, {}, datos, cat)).toBeNull();
});

// ------------------------------------------------------------------ the ladder

test('la escalera: las filas del modelo, el salto, la predicción entre dos filas y el veredicto', () => {
  const datos: DatosEscalera = {
    magnitud: { rotulo: 'Ganancia', unidad: '' },
    escalones: [
      { id: 'ideal', titulo: '1 · Ideal', calculo: 'A' },
      { id: 'ro', titulo: '2 · Con r_{o}', expr: 'A*ro/(ro + Rc)' },
      { id: 'carga', titulo: '3 · Con la carga', calculo: 'AL' },
    ],
    comentarios: [{ entre: [1, 2], texto: 'Contaba con algo de pérdida.' }],
  };
  const v = { A: -122, ro: 160000, Rc: 4000, AL: -80 };
  const f = filasModelo(datos, v);
  [-122, -122 * (160000 / 164000), -80].forEach((x, i) => cerca(f[i]!.valor!, x, 1e-9));
  f.push({ id: 'simulacion', titulo: '4', detalle: '', origen: 'simulacion', valor: -77 }, { id: 'banco', titulo: '5', detalle: '', origen: 'banco', valor: -74, U: 3 });
  expect(salto(f)).toBe(2);
  expect(salto(f, 4)).toBe(4);
  expect(anchos(f)[0]).toBe(1);
  const s = situarPrediccion(-100, f, datos)!;
  expect(s.entre).toEqual([1, 2]);
  expect(s.comentario).toBe('Contaba con algo de pérdida.');
  expect(situarPrediccion(-200, f, datos)!.entre).toBeNull();
  expect(situarPrediccion(-200, f, datos)!.cercana).toBe(0);
  expect(diferenciaReal(-77, -74, 3)?.veredicto).toBe('cabe');
  expect(filasModelo({ ...datos, escalones: [{ id: 'x', titulo: 'x', calculo: 'no' }] }, v)[0]!.error).toBeTruthy();
});

test('la simulación de la escalera con el ngspice de la aplicación: ganancia de pequeña señal, señal grande y VAF', () => {
  const out = execFileSync('node', ['--no-warnings', '--import', './tests/laboratorio11/registrar.mjs', 'tests/clases40b/sim-node.ts'], { cwd: WEB, encoding: 'utf8', timeout: 150_000 });
  const r = JSON.parse(out.trim().split('\n').pop()!) as {
    valores: Record<string, number>;
    pequena: { ganancia: number; desfase: number; thd: number; asimetria: number; puntos: number };
    grande: { ganancia: number; thd: number; asimetria: number };
    conEarly: { ganancia: number };
    vafEnNetlist: boolean;
    vc: { valor: number };
  };
  const v = r.valores;
  // (the book's constant-drop operating point and the hybrid-π gain of GUIA §5.4 ter, ideal couplings)
  const vth = (v.V_CC! * v.R_2!) / (v.R_1! + v.R_2!);
  const rth = (v.R_1! * v.R_2!) / (v.R_1! + v.R_2!);
  const ib = (vth - v.V_BE!) / (rth + (v.beta! + 1) * v.R_E!);
  const ic = v.beta! * ib;
  const rpi = v.beta! / (ic / 0.02585);
  const RLp = (v.R_C! * v.R_L!) / (v.R_C! + v.R_L!);
  const wt = 2 * Math.PI * v.f! * v.R_E! * v.C_E!;
  const a = rpi;
  const b = (v.beta! + 1) * v.R_E!;
  const analitica = -(v.beta! * RLp * Math.sqrt(1 + wt * wt)) / Math.sqrt((a + b) ** 2 + (wt * a) ** 2);
  cerca(r.pequena.ganancia, analitica, Math.abs(analitica) * 0.01);
  cerca(Math.abs(r.pequena.desfase), 180, 1);
  expect(r.pequena.puntos).toBeGreaterThan(100);
  cerca(r.vc.valor, v.V_CC! - ic * v.R_C!, 0.01);
  // (a big signal: the half cycles no longer equal, more distortion, a different gain)
  expect(Math.abs(r.grande.asimetria)).toBeGreaterThan(10 * Math.abs(r.pequena.asimetria));
  expect(r.grande.thd).toBeGreaterThan(5 * r.pequena.thd);
  expect(Math.abs(r.grande.ganancia - r.pequena.ganancia)).toBeGreaterThan(1);
  expect(r.vafEnNetlist).toBe(true);
  expect(Number.isFinite(r.conEarly.ganancia)).toBe(true);
});

// 4.1 (app41-motor4): a transient from t = 0 in the ladder — the time to a level, the value at a time, the peak
import { leerTransitorio, tarjetaTransitorioDesdeCero } from '../src/lib/clases40/widgets/sim.ts';

test('4.1: la fila de la escalera que lee un transitorio desde t = 0 (RC y RLC) con el ngspice de la aplicación', () => {
  // (pure: a ramp from 0 to 10 over 10 s; the first crossing, interpolated; the value at a time; the peaks)
  const t = Array.from({ length: 11 }, (_, k) => k);
  const y = t.map((k) => k);
  expect(leerTransitorio(t, y, { nivel: 2.5 })).toBeCloseTo(2.5, 12);
  expect(leerTransitorio(t, y, { tiempo: 7.25 })).toBeCloseTo(7.25, 12);
  expect(leerTransitorio(t, y, { pico: 'maximo' })).toBe(10);
  expect(leerTransitorio(t, y, { pico: 'minimo' })).toBe(0);
  expect(leerTransitorio(t, y, { nivel: 11 })).toBeNull();
  expect(leerTransitorio(t, y, { tiempo: 12 })).toBeNull();
  // (a falling curve crosses a level too)
  expect(leerTransitorio(t, y.map((v) => 10 - v), { nivel: 4 })).toBeCloseTo(6, 12);
  expect(tarjetaTransitorioDesdeCero(5)).toBe('.tran 0.0025 5 0 0.0025 uic');
  const out = execFileSync('node', ['--no-warnings', '--import', './tests/laboratorio11/registrar.mjs', 'tests/clases40b/transitorio-node.ts'], { cwd: WEB, encoding: 'utf8', timeout: 150_000 });
  type R = { valor: number | null; error: string | null; puntos: number; tran: boolean };
  const r = JSON.parse(out.trim().split('\n').pop()!) as { nivel: R; tiempo: R; nunca: R; pico: R };
  // an RC of τ = RC = 1 s charged from 9 V: 63,2 % at τ, and v_C(τ) = 9·(1 − e⁻¹)
  cerca(r.nivel.valor!, 1, 1e-3);
  cerca(r.tiempo.valor!, 9 * (1 - Math.exp(-1)), 1e-3);
  expect(r.nivel.tran && r.nivel.puntos > 100).toBe(true);
  expect(r.nunca.valor).toBeNull();
  expect(r.nunca.error).toMatch(/no llega a ese nivel/);
  // an underdamped RLC stepped from 10 V: the peak is 10·(1 + e^(−πζ/√(1−ζ²))), ζ = (R/2)·√(C/L) (sección 24.3)
  const zeta = (10 / 2) * Math.sqrt(10e-6 / 0.01);
  cerca(r.pico.valor!, 10 * (1 + Math.exp((-Math.PI * zeta) / Math.sqrt(1 - zeta * zeta))), 0.02);
});

/** The simulated user: says where the probe is from the manual step's text, as medida30's tests do. */
function usuario(sitio: { punto: string }): InterfazUsuario & { textos: string[] } {
  const textos: string[] = [];
  return {
    textos,
    manual: async (p) => {
      textos.push(p.texto);
      if (/Punta roja [^\n]* a la salida/.test(p.texto)) sitio.punto = 'salida';
      else if (/Punta roja [^\n]* a la base/.test(p.texto)) sitio.punto = 'entrada';
      return {};
    },
  };
}

const GANANCIA: MedidaBanco = {
  tipo: 'ganancia',
  metodo: 'multimetro',
  puntos: [{ rotulo: 'la base' }, { rotulo: 'la salida' }],
  generador: { frecuencia: 'f', amplitud: 'Ponga la amplitud del generador.', entrada: 'la entrada del circuito' },
  lecturas: 3,
  signo: -1,
};

test('la medida del banco: la receta (solo la tabla y la frecuencia al FNIRSI, todo respecto a masa) y el osciloscopio', () => {
  const r = recetaMedida(GANANCIA, { f: 1000 }, { fnirsi: true, brymen: true });
  expect(r.instrumento).toBe('brymen');
  expect(erroresReceta(r.figura.receta)).toEqual([]);
  const pasos = r.figura.receta!;
  const aplanar = (ps: readonly Paso[]): Paso[] => ps.flatMap((p) => (p.accion === 'barrer' ? aplanar(p.pasos) : [p]));
  const escriben = aplanar(pasos).filter((p) => p.accion === 'onda' || p.accion === 'generador');
  expect(escriben).toEqual([{ accion: 'onda', tabla: 'seno' }, { accion: 'generador', frecuencia_hz: 1000 }]);
  const manuales = aplanar(pasos).filter((p): p is Extract<Paso, { accion: 'manual' }> => p.accion === 'manual').map((p) => p.texto);
  expect(manuales.some((t) => /amplitud/.test(t) && /no puede cambiar la amplitud por USB/.test(t))).toBe(true);
  expect(manuales.filter((t) => /Punta negra/.test(t)).every((t) => /a masa/.test(t))).toBe(true);
  const sinBrymen = recetaMedida(GANANCIA, { f: 1000 }, { fnirsi: true, brymen: false });
  expect(sinBrymen.instrumento).toBe('fnirsi');
  expect(recetaMedida(GANANCIA, { f: 60000 }, { fnirsi: true, brymen: true }).figura.receta).toBeNull();
  const osc = recetaMedida({ ...GANANCIA, metodo: 'osciloscopio', voltios_div: [0.01, 1] }, { f: 1000 }, { fnirsi: true, brymen: false });
  const medir = aplanar(osc.figura.receta!).filter((p) => p.accion === 'medir');
  expect(medir).toEqual([
    // (app40f: each channel is the rms of its fundamental at the generator's frequency, the sine fit of practice M.1)
    { accion: 'medir', instrumento: 'fnirsi', magnitud: 'Vfund', canal: 1, a: 'a', lecturas: 3 },
    { accion: 'medir', instrumento: 'fnirsi', magnitud: 'Vfund', canal: 2, a: 'b', lecturas: 3 },
  ]);
  expect(planificar(osc.figura, { fnirsi: true, brymen: false }).realizable).toBe(true);
  expect(recetaMedida({ ...GANANCIA, metodo: 'osciloscopio' }, { f: 1000 }, { fnirsi: false, brymen: true }).figura.receta).toBeNull();
  // (a DC voltage: the supply is a manual step, never set by the app)
  const dc = recetaMedida({ tipo: 'tension', funcion: 'V DC', puntos: [{ rotulo: 'el colector' }], alimentacion: 'Pila de 9 V.' }, {}, { fnirsi: false, brymen: true });
  expect(aplanar(dc.figura.receta!).some((p) => p.accion === 'manual' && /no puede poner su fuente/.test(p.texto))).toBe(true);
  expect(aplanar(dc.figura.receta!).some((p) => p.accion === 'generador' || p.accion === 'onda')).toBe(false);
});

test('la fila del banco con el banco simulado de las pruebas: la receta ejecutada, la ganancia y su incertidumbre', async () => {
  // (a synthetic stage of gain 2 between the generator and the output: the simulated meters of app30a read it)
  const sitio = { punto: 'entrada' };
  const banco = new BancoSimulado({ respuesta: () => (sitio.punto === 'salida' ? 2 : 1), modo: 3, funcionBrymen: 'V AC' });
  const eleccion = { fnirsi: true, brymen: true };
  const receta = recetaMedida(GANANCIA, { f: 1000 }, eleccion);
  const u = usuario(sitio);
  const r = await new EjecutorReceta(receta.figura, { backend: banco, interfaz: u, eleccion, limiteEspera: 60 }).ejecutar();
  expect(r.fase).toBe('terminada');
  expect(banco.frecuencias).toEqual([1000]);
  const m = resultadoMedida(GANANCIA, r, receta.instrumento, null, REF)!;
  expect(m).not.toBeNull();
  expect(m.avisos.join(' ')).toContain('banco simulado');
  cerca(m.balance.valor, -2, Math.max(0.02, m.balance.U));
  expect(m.balance.U).toBeGreaterThan(0);
  expect(m.balance.U).toBeLessThan(0.1);
  // (every term says where it comes from: the Brymen's manual, the readings)
  expect(m.balance.filas.every((f) => f.termino.fuente.length > 5)).toBe(true);
  expect(m.balance.filas.some((f) => /manual del Brymen/.test(f.termino.fuente))).toBe(true);
  expect(m.frecuencia).not.toBeNull();
  // (and the ladder's verdict against a synthetic simulation of −2)
  expect(diferenciaReal(-2, m.balance.valor, m.balance.U)?.veredicto).toBe('cabe');
});

test('4.1: una corriente se mide con el Brymen en serie (nunca con el FNIRSI), con su incertidumbre en amperios', async () => {
  const I: MedidaBanco = { tipo: 'corriente', funcion: 'A DC', puntos: [{ rotulo: 'la patilla libre de R_{C}' }, { rotulo: 'el colector' }], alimentacion: 'Pila de 9 V: rojo a V_{CC}, negro a masa.', lecturas: 3 };
  const eleccion = { fnirsi: true, brymen: true };
  const receta = recetaMedida(I, {}, eleccion);
  expect(receta.instrumento).toBe('brymen');
  expect(receta.figura.requiere).toEqual({ fnirsi: false, brymen: true });
  const pasos = receta.figura.receta!;
  expect(erroresReceta(pasos)).toEqual([]);
  // (the Brymen in series before the supply is switched on; nothing is written to the FNIRSI)
  expect(pasos.map((p) => p.accion)).toEqual(['brymen', 'manual', 'manual', 'medir']);
  expect(pasos[0]).toEqual({ accion: 'brymen', funcion: 'A DC' });
  const montar = (pasos[1] as Extract<Paso, { accion: 'manual' }>).texto;
  expect(montar).toMatch(/Con la alimentación apagada, abra el circuito entre la patilla libre de R_\{C\} y el colector/);
  expect(montar).toMatch(/Punta roja del Brymen, en el borne µA·mA, a la patilla libre de R_\{C\}/);
  expect(montar).toMatch(/Punta negra del Brymen \(COM\) al colector/);
  expect((pasos[2] as Extract<Paso, { accion: 'manual' }>).texto).toMatch(/Encienda la fuente/);
  expect(pasos[3]).toEqual({ accion: 'medir', instrumento: 'brymen', magnitud: 'A DC', a: 'a', lecturas: 3 });
  expect(receta.avisos.join(' ')).toMatch(/caída/);
  // (without the Brymen: no recipe — the FNIRSI's COM is tied to its USB's ground)
  const sin = recetaMedida(I, {}, { fnirsi: true, brymen: false });
  expect(sin.figura.receta).toBeNull();
  expect(sin.figura.sin_receta).toMatch(/Brymen en serie/);
  // run on the simulated bench: 12,345 mA (a synthetic value) read from the Brymen's mA display
  const banco = new BancoSimulado({ modo: 3, funcionBrymen: 'V DC', corriente: 0.012345 });
  const r = await new EjecutorReceta(receta.figura, { backend: banco, interfaz: usuario({ punto: 'entrada' }), eleccion, limiteEspera: 60 }).ejecutar();
  expect(r.fase).toBe('terminada');
  expect(banco.frecuencias).toEqual([]);
  const m = resultadoMedida(I, r, receta.instrumento, null, REF)!;
  cerca(m.balance.valor, 0.012345, 1e-9);
  expect(m.balance.unidad).toBe('A');
  // (the Brymen's manual for the 50 mA range: ± (0,15 % + 20 digits of 1 µA), rectangular; the display's resolution)
  const esperado = Math.sqrt(((0.0015 * 0.012345) / Math.sqrt(3)) ** 2 + ((20 * 1e-6) / Math.sqrt(3)) ** 2 + (1e-6 / (2 * Math.sqrt(3))) ** 2);
  cerca(m.balance.uc, esperado, esperado * 1e-6);
  expect(m.balance.filas.some((f) => /escala de 50 mA/.test(f.termino.que) && /manual del Brymen/.test(f.termino.fuente))).toBe(true);
  expect(m.entradas[0]!.avisos!.join(' ')).toMatch(/caída/);
});

// ------------------------------------------------------------------ datasheet, safety and the validator

test('la hoja: el valor del banco del autor frente al margen del fabricante; la seguridad: los bloques por aparato', () => {
  const p: ParametroHoja = { id: 'vbe', nombre: 'V', unidad: 'V', pagina: 2, min: 1.0, max: 1.2, banco: { cifra: 'osciloscopio_bc517_1ma' } };
  const b = valorBanco(p, REF)!;
  cerca(b.valor, 1.13, 1e-12);
  expect(b.de).toBe('autor');
  expect(contrastar(p, b)).toBe('dentro');
  expect(contrastar({ ...p, max: 1.1 }, b)).toBe('fuera');
  expect(contrastar({ ...p, max: 1.13 }, { ...b, U: 0.01 })).toBe('en-el-borde');
  expect(valorBanco({ ...p, banco: { tarjeta: 'x' } }, REF, { x: { valor: 1.1, incertidumbre: 0.01 } })?.de).toBe('suyo');
  expect(valorBanco({ ...p, banco: { tarjeta: 'x' } }, REF, null)).toBeNull();
  const d = { referencias: ['cap47#425', 'apD#7', 'cap53#290'], por_instrumento: { fnirsi: ['apD#7'], brymen: ['cap53#290'] }, textos: [{ clave: 'cap47#425', texto: 'a', ruta: '#/cap47/sec-47.10' }], etiquetas: ['sec-x'] };
  expect(instrumentosDe(d, { fnirsi: true, brymen: false })).toEqual(['fnirsi']);
  expect(bloquesAMostrar(d, ['fnirsi']).map((x) => [x.clave, x.instrumento])).toEqual([
    ['cap47#425', null],
    ['apD#7', 'fnirsi'],
  ]);
  expect(bloquesAMostrar(d, ['fnirsi'])[0]!.ruta).toBe('#/cap47/sec-47.10');
  expect(etiquetasDe(d)).toEqual([{ etiqueta: 'sec-x', existe: false }]);
  // (measured by the owner on 10-dic-2026: no longer «not verified»; the book's label, not the readings)
  expect(AISLAMIENTO_FNIRSI).not.toMatch(/no está comprobado/i);
  expect(AISLAMIENTO_FNIRSI).toMatch(/COM de su multímetro está unido en continua a la masa del USB y a la masa de su generador/);
  expect(AISLAMIENTO_FNIRSI).toMatch(/masa del ordenador/);
  expect(AISLAMIENTO_FNIRSI).toContain('sec-new-47-cat');
  expect(AISLAMIENTO_FNIRSI).not.toMatch(/\d,\d+ Ω/);
});

test('el validador del compilador (contenido/clases40_widgets.py) con fichas de prueba', () => {
  const out = execFileSync('python3', ['-I', 'tests/clases40b/validar.py', path.dirname(WEB)], { cwd: WEB, encoding: 'utf8', timeout: 60_000 });
  const r = JSON.parse(out) as Record<string, { errores: string[]; avisos: string[]; salida: Record<string, unknown> }>;
  expect(r.escalera_bien!.errores).toEqual([]);
  expect(r.diseno_bien!.errores).toEqual([]);
  const mal = r.escalera_mal!.errores.join('\n');
  for (const x of ['dos escalones', '123', 'no_existe', 'no-hay', 'es un cálculo', '«min» debe ser menor']) expect(mal).toContain(x);
  expect(r.medida_fuera!.errores.join(' ')).toContain('hercios enteros de 1 a 50 000');
  const dm = r.diseno_mal!.errores.join('\n');
  // (app40e: the ends are looked up as the book writes them, and said with the true minus)
  for (const x of ['−60', '−40', 'no está escrito en los bloques del libro citados', 'es un cálculo', 'max_partes', '100', '300']) expect(dm).toContain(x);
  expect(r.hoja_mal!.errores.join(' ')).toContain('no es la web del fabricante');
  expect(r.hoja_mal!.errores.join(' ')).toContain('777');
  expect(r.seguridad!.errores).toEqual([]);
  expect(r.seguridad!.salida.textos).toEqual([
    // (app40f: and where each one is in the printed book, for the card's quotation)
    // (app40g: and whether it speaks to the reader as «tú»: neither does)
    { clave: 'cap47#425', texto: 'La categoría CAT II', ruta: '#/cap47/sec-47.10', donde: 'sección 48.12', tu: false },
    { clave: 'apD#7', texto: 'El FNIRSI', ruta: '#/apD/sec-D.4', donde: 'sección D.4', tu: false },
  ]);
  expect(r.seguridad!.avisos.join(' ')).toContain('sec-no-existe-46');
  expect(r.vacio!.errores).toEqual([]);
  expect(r.vacio!.avisos.join(' ')).toContain('vacío');
  // 4.1 (app41-motor4): a design on paper (never with «banco»), the ladder's transient row and a current by the Brymen
  expect(r.diseno_papel!.errores).toEqual([]);
  expect(r.diseno_papel_mal!.errores).toEqual(['sobre_el_papel: un diseño sobre el papel no se monta ni se mide: quite «banco» o «sobre_el_papel»']);
  expect(r.diseno_papel_falso!.errores.join(' ')).toContain('solo vale «true»');
  expect(r.escalera_transitorio!.errores).toEqual([]);
  expect(r.escalera_transitorio_tiempo!.errores).toEqual([]);
  const tm = r.escalera_transitorio_mal!.errores.join('\n');
  for (const x of ['quite «entrada» y «salida»', 'dé uno de «nivel»', 'no va con «simulacion.transitorio»']) expect(tm).toContain(x);
  expect(r.escalera_transitorio_mal2!.errores).toEqual([
    'simulacion.transitorio.hasta: «V_F» debe ser un tiempo (s)',
    'simulacion.transitorio.nivel: «tau» está en s y aquí hace falta V',
    'simulacion.transitorio: la fila da s y la escalera es de «V»: ponga magnitud.unidad: s',
  ]);
  expect(r.corriente_bien!.errores).toEqual([]);
  const cm = r.corriente_mal!.errores.join('\n');
  for (const x of ['debe tener 2 puntos', 'una corriente es «A DC» o «A AC»', 'quite «metodo»']) expect(cm).toContain(x);
});

// ------------------------------------------------------------------ app40f: the fundamental by the sine fit of practice M.1

import { eficazTraza, fundamentalTraza, valorFnirsiTraza } from '../src/lib/banco30/lecturas.ts';
import { leerAjustes, type Traza } from '../src/lib/fnirsi-real/osciloscopio.ts';

/**
 * A SYNTHETIC trace of the test: a sine of `amplitud` volts at `f` plus normal noise of `sigma` volts, on channel `canal`
 * at the volts per division of index `iv` and the time base of index `it`, quantised as the FNIRSI's 8-bit samples.
 */
function trazaSintetica(o: { amplitud: number; sigma: number; f: number; iv: number; it: number; canal?: 0 | 1; semilla?: number }): Traza {
  const c = new Uint8Array(56);
  c[0] = 1;
  c[1] = 1;
  c[2] = o.iv;
  c[3] = o.iv;
  c[20] = 3;
  c[45] = o.it;
  const ajustes = leerAjustes(c)!;
  let s = o.semilla ?? 12345;
  const u = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) + 1) / 0x80000000;
  const normal = () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
  const ch = ajustes.canales[o.canal ?? 0];
  const muestras = new Uint8Array(1023);
  for (let k = 0; k < muestras.length; k++) {
    const v = o.amplitud * Math.sin(2 * Math.PI * o.f * k * ajustes.periodoMuestra + 0.3) + o.sigma * normal();
    muestras[k] = Math.max(0, Math.min(255, Math.round(ch.cero + (v / ch.voltiosDiv) * 25)));
  }
  return { canal: o.canal ?? 0, secuencia: 0, tick: 0, ajustes, muestras, saturada: false };
}

test('app40f, punto 1: la amplitud de la fundamental (ajuste de senos de la práctica M.1) no se infla con el ruido, el valor eficaz sí', () => {
  // (the book's figures, apN#110: 4,85 mV of amplitude on CH1, 1,5 mV of noise taken as a standard deviation; 10 mV/div,
  // 200 µs/div at 1 kHz: 1 023 samples, eight periods)
  const verdadero = 0.00485 / Math.SQRT2;
  const t = trazaSintetica({ amplitud: 0.00485, sigma: 0.0015, f: 1000, iv: 0, it: 13 });
  const rms = eficazTraza(t)!;
  const fund = fundamentalTraza(t, 1000);
  expect('valor' in fund).toBe(true);
  const vf = (fund as { valor: number }).valor;
  // the noise inflates the rms by several percent; the fit stays within the book's 1,4 % (k = 2: under 3 %)
  expect(rms / verdadero).toBeGreaterThan(1.04);
  expect(Math.abs(vf / verdadero - 1)).toBeLessThan(0.03);
  // a gain of 91 (CH2 with the same absolute noise, so relatively small): the ratio of fundamentals is the gain, that
  // of the rms values comes out low
  const t2 = trazaSintetica({ amplitud: 0.00485 * 91, sigma: 0.0015, f: 1000, iv: 4, it: 13, canal: 1, semilla: 777 });
  const g = (fundamentalTraza(t2, 1000) as { valor: number }).valor / vf;
  const gRms = eficazTraza(t2)! / rms;
  expect(Math.abs(g / 91 - 1)).toBeLessThan(0.03);
  expect(gRms / 91).toBeLessThan(0.97);
  // through the step «medir» of the recipe: «Vfund» needs the generator's frequency (the executor passes the divider's)
  expect(valorFnirsiTraza(t, 'Vfund', 1, 1000).valor).toBeCloseTo(vf, 12);
  expect(valorFnirsiTraza(t, 'Vfund', 1, null).aviso).toMatch(/a qué frecuencia está el generador/);
  // a frequency 2 % away is outside the ±0,5 % search of practice M.1: refused, saying which way
  expect(valorFnirsiTraza(t, 'Vfund', 1, 1020).aviso).toMatch(/0,5 %/);
  // a record shorter than five periods (app40g, I2; it was two): refused, asking for a slower time base
  expect(valorFnirsiTraza(trazaSintetica({ amplitud: 0.00485, sigma: 0, f: 100, iv: 0, it: 13 }), 'Vfund', 1, 100).aviso).toMatch(/al menos 5: ponga una base de tiempos más lenta/);
});

test('app40f, punto 1: el ejecutor de la 3.0 mide «Vfund» con la frecuencia del generador (banco simulado)', async () => {
  const banco = new BancoSimulado({ modo: 3 });
  const eleccion = { fnirsi: true, brymen: false };
  const receta: Paso[] = [
    { accion: 'modo', instrumento: 'fnirsi', modo: 'generador' },
    { accion: 'onda', tabla: 'seno' },
    { accion: 'generador', frecuencia_hz: 1000 },
    { accion: 'modo', instrumento: 'fnirsi', modo: 'osciloscopio' },
    { accion: 'medir', instrumento: 'fnirsi', magnitud: 'Vfund', canal: 1, a: 'a', lecturas: 3 },
    { accion: 'medir', instrumento: 'fnirsi', magnitud: 'Vrms', canal: 1, a: 'b', lecturas: 3 },
  ];
  expect(erroresReceta(receta)).toEqual([]);
  const r = await new EjecutorReceta({ receta, requiere: { fnirsi: true, brymen: false } }, { backend: banco, interfaz: usuario({ punto: 'entrada' }), eleccion, limiteEspera: 60 }).ejecutar();
  expect(r.fase).toBe('terminada');
  const vf = r.series.a!.puntos[0]!.mediana!;
  const vr = r.series.b!.puntos[0]!.mediana!;
  // (the simulated trace is a clean sine: the fundamental's rms and the plain rms agree)
  expect(vf).toBeGreaterThan(0);
  cerca(vf / vr, 1, 0.03);
});

test('app40f, punto 14: una tensión por osciloscopio es su pico a pico en CH1, en el acoplamiento que diga la clase', () => {
  const m: MedidaBanco = { tipo: 'tension', metodo: 'osciloscopio', acoplamiento: 'AC', puntos: [{ rotulo: 'la salida' }], generador: { frecuencia: 'f', amplitud: 'Ponga 3 V.', entrada: 'el ánodo' }, lecturas: 3 };
  const r = recetaMedida(m, { f: 50 }, { fnirsi: true, brymen: true });
  expect(r.instrumento).toBe('fnirsi');
  const pasos = r.figura.receta!;
  // (app40g, I4: the step carries the coupling, which the executor checks on every trace; and the recipe requires the FNIRSI)
  expect(pasos.filter((p) => p.accion === 'medir')).toEqual([{ accion: 'medir', instrumento: 'fnirsi', magnitud: 'Vpp', canal: 1, a: 'a', lecturas: 3, acoplamiento: 'AC' }]);
  expect(r.figura.requiere).toEqual({ fnirsi: true, brymen: false });
  expect(pasos.some((p) => p.accion === 'manual' && /acoplamiento AC/.test(p.texto) && /Pinza de masa de la sonda de CH1 a masa/.test(p.texto))).toBe(true);
  expect(pasos.filter((p) => p.accion === 'onda' || p.accion === 'generador')).toEqual([{ accion: 'onda', tabla: 'seno' }, { accion: 'generador', frecuencia_hz: 50 }]);
  expect(recetaMedida(m, { f: 50 }, { fnirsi: false, brymen: true }).figura.receta).toBeNull();
});

// ------------------------------------------------------------------ app40g: second review of the engine

import { AVISOS_PICO_A_PICO, baseTiemposMinima } from '../src/lib/clases40/widgets/banco.ts';
import { referenciaInvalida, textoFuera, valoresConMedidas } from '../src/lib/clases40/widgets/incertidumbre.ts';
import { FORMAS_TU, pieCita, usaTu } from '../src/lib/clases40/widgets/seguridad.ts';
import { revisarPaso, type DominioVariable, type PasoSimbolico } from '../src/lib/clases40/simbolico.ts';
import { compilarLigero as compilar40g } from '../src/lib/clases40/widgets/modelo.ts';
import type { CursoClases40, TarjetaWidget40 } from '../src/lib/clases40/tipos.ts';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

const CONTENIDO40 = path.join(path.dirname(WEB), 'contenido');
const py40 = (codigo: string, entrada: unknown = null): unknown =>
  JSON.parse(execFileSync('python3', ['-c', `import json,sys; sys.path.insert(0, ${JSON.stringify(CONTENIDO40)})\n${codigo}`], { input: JSON.stringify(entrada), encoding: 'utf8' }));

/** Compiles the class files with one file changed, in a temporary copy (the real ones are never touched). */
function compilar40(fichero: string, viejo: string, nuevo: string): { status: number | null; stdout: string } {
  const tmp = mkdtempSync(path.join(tmpdir(), 'clases40g-'));
  try {
    cpSync(path.join(CONTENIDO40, 'clases40'), tmp, { recursive: true });
    const f = path.join(tmp, fichero);
    const s = readFileSync(f, 'utf8');
    expect(s.includes(viejo), viejo).toBe(true);
    writeFileSync(f, s.replace(viejo, nuevo));
    const r = execFileSync('python3', [path.join(CONTENIDO40, 'clases40.py'), '--comprobar', '--fuentes', tmp], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).toString();
    return { status: 0, stdout: r };
  } catch (e) {
    const x = e as { status: number | null; stdout?: string };
    return { status: x.status, stdout: String(x.stdout ?? '') };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/** A trace with the settings byte of its time base checked or not (index 13: 200 µs, checked; 20: 50 ms, not). */
function conBase(t: Traza, comprobado: boolean): Traza {
  return { ...t, ajustes: { ...t.ajustes, tiempoComprobado: comprobado } };
}

test('app40g, I1: «Vfund» sin señal no culpa al generador: traza plana, solo ruido, y la caché por traza', () => {
  // a flat trace (no signal, no noise): under 8 counts of peak to peak, nothing to fit
  const plana = trazaSintetica({ amplitud: 0, sigma: 0, f: 1000, iv: 0, it: 13 });
  const a = fundamentalTraza(plana, 1000);
  expect('aviso' in a && a.aviso).toMatch(/^La traza de CH1 es casi plana \(menos de 8 cuentas de pico a pico\)/);
  expect('aviso' in a && a.aviso).not.toMatch(/generador/);
  // only noise (the book's 1,5 mV as σ, apN#110): there is no signal at the generator's frequency
  for (const semilla of [1, 2, 3, 4, 5]) {
    const ruido = trazaSintetica({ amplitud: 0, sigma: 0.0015, f: 1000, iv: 0, it: 13, semilla });
    expect(valorFnirsiTraza(ruido, 'Vfund', 1, 1000).aviso).toBe('En CH1 no hay una señal a la frecuencia del generador: compruebe la sonda y el circuito.');
  }
  // CH2 says its channel
  expect(valorFnirsiTraza(trazaSintetica({ amplitud: 0, sigma: 0.0015, f: 1000, iv: 0, it: 13, canal: 1 }), 'Vfund', 2, 1000).aviso).toMatch(/^En CH2 no hay una señal/);
  // the book's signal still passes, and a frequency off by 2 % is still the generator's fault
  const t = trazaSintetica({ amplitud: 0.00485, sigma: 0.0015, f: 1000, iv: 0, it: 13 });
  expect(valorFnirsiTraza(t, 'Vfund', 1, 1000).valor).not.toBeNull();
  expect(valorFnirsiTraza(t, 'Vfund', 1, 1020).aviso).toMatch(/Compruebe la frecuencia puesta en el generador/);
  // one fit per trace and frequency: the same object back, another frequency fitted apart
  expect(fundamentalTraza(t, 1000)).toBe(fundamentalTraza(t, 1000));
  expect(fundamentalTraza(t, 1020)).not.toBe(fundamentalTraza(t, 1000));
  // the executor's step for a voltage by oscilloscope keeps «medir» reading the same trace: no refit costs over 1 ms
  const t0 = performance.now();
  for (let k = 0; k < 200; k++) fundamentalTraza(t, 1000);
  expect(performance.now() - t0).toBeLessThan(50);
});

test('app40g, I2: «Vfund» pide 5 periodos en el registro; con una base de tiempos sin comprobar, el aviso habla de ella', () => {
  // 1 kHz at 100 µs/div (index 12): 4,1 periods in the 1 023 samples
  const corta = trazaSintetica({ amplitud: 0.00485, sigma: 0.0015, f: 1000, iv: 0, it: 12 });
  expect(valorFnirsiTraza(corta, 'Vfund', 1, 1000).aviso).toBe('En la traza de CH1 caben 4,1 periodos de la señal y el ajuste de la fundamental pide al menos 5: ponga una base de tiempos más lenta.');
  // 200 µs/div: 8,2 periods, fitted; of 200 noisy records none is refused at the edge of the search
  let rechazos = 0;
  for (let semilla = 1; semilla <= 200; semilla++) if (valorFnirsiTraza(trazaSintetica({ amplitud: 0.00485, sigma: 0.0015, f: 1000, iv: 0, it: 13, semilla }), 'Vfund', 1, 1000).valor === null) rechazos++;
  expect(rechazos).toBe(0);
  // the search at its edge on a time base the app has not checked: the time base is blamed, not the generator
  const lejos = conBase(trazaSintetica({ amplitud: 0.00485, sigma: 0.0005, f: 1010, iv: 0, it: 13 }), false);
  const av = valorFnirsiTraza(lejos, 'Vfund', 1, 1000).aviso;
  expect(av).toMatch(/base de tiempos de 200 µs\/div no está comprobada en la aplicación/);
  expect(av).not.toMatch(/Compruebe la frecuencia puesta en el generador/);
  expect(valorFnirsiTraza(conBase(lejos, true), 'Vfund', 1, 1000).aviso).toMatch(/Compruebe la frecuencia puesta en el generador/);
  // the recipe's manual step says the time base to set: at 1 kHz, 200 µs/div or slower
  expect(baseTiemposMinima(1000)).toBeCloseTo(2e-4, 12);
  expect(baseTiemposMinima(50)).toBeCloseTo(5e-3, 12);
  const osc = recetaMedida({ ...GANANCIA, metodo: 'osciloscopio' }, { f: 1000 }, { fnirsi: true, brymen: false });
  const textos = osc.figura.receta!.filter((p): p is Extract<Paso, { accion: 'manual' }> => p.accion === 'manual').map((p) => p.texto).join('\n');
  expect(textos).toContain('Base de tiempos de 200 µs por división o más lenta: el ajuste de la fundamental pide al menos 5 periodos en el registro entero');
});

test('app40g, I3: la predicción con su V_C solo vale en activa (dominio, unidad, finito y signo), en la app y en el compilador', () => {
  const d = JSON.parse(readFileSync(path.join(WEB, 'public', 'libro', 'clases40', 'analogica.json'), 'utf8')) as CursoClases40;
  let g: TarjetaWidget40 | null = null;
  for (const b of d.clase.bloques) for (const t of (b as { tarjetas?: TarjetaWidget40[] }).tarjetas ?? []) if (t.id === 'banco-ganancia') g = t;
  const ref = (g!.datos as { referencias: { calculo: string; medidas: Parameters<typeof valoresConMedidas>[1] }[] }).referencias[0]!;
  const med = ref.medidas![0]!;
  // the domain: V_E + V_CE(sat) to V_CC (V_E of the model, 0,160 V, apN#97; V_CE(sat) 0,2 V, cap06#479; 9 V, apN#88)
  expect(med).toMatchObject({ valor: 'V_Cm', tarjeta: 'banco-vc', unidad: 'V', rotulo: 'V_{C}', max: 9 });
  cerca(med.min!, 0.16 + 0.2, 0.001);
  const m = d.clase.modelo as unknown as Parameters<typeof compilar40g>[0];
  const ev = compilar40g(m);
  const base = ev.evaluar({});
  const con = (r: Record<string, unknown>) => valoresConMedidas(base, ref.medidas, { 'banco-vc': r as never });
  const MSG = 'Su V_{C} dice que el transistor no está en activa: la predicción con su V_{C} no vale; revise el montaje.';
  // the book's 5,31 V: used, and the prediction is the book's −92,9 (apN#103)
  const ok = con({ valor: 5.31, incertidumbre: 0.02, k: 2, unidad: 'V' });
  expect(ok.fuera).toEqual([]);
  cerca(ev.evaluar(ok.valores).A_vm!, -92.9, 0.05);
  expect(referenciaInvalida(ok, base.A_vm, ev.evaluar(ok.valores).A_vm)).toBe('');
  // above V_CC (cut off, a new battery) and below V_E + V_CE(sat) (saturated): outside, the class's sentence
  for (const v of [9.3, 0.15]) {
    const c = con({ valor: v, incertidumbre: 0.02, k: 2, unidad: 'V' });
    expect(c.fuera.map((x) => x.motivo), String(v)).toEqual([MSG]);
    expect(c.usadas).toEqual([]);
    // (and among `faltan`, so that a caller that only looks there never computes with the nominal V_C instead)
    expect(c.faltan.map((x) => x.tarjeta)).toEqual(['banco-vc']);
    expect(c.valores.V_Cm).toBe(base.V_Cm);
  }
  // a result in another unit: not used
  const mv = con({ valor: 5310, incertidumbre: 20, k: 2, unidad: 'mV' });
  expect(mv.fuera[0]!.motivo).toBe('Su medida de V_{C} viene en «mV» y aquí hace falta en «V»: mídala otra vez en su tarjeta.');
  // without a domain (the short form), the result's sign and finiteness still guard: 9,3 V gives a positive gain
  const sinDominio = [{ valor: 'V_Cm', tarjeta: 'banco-vc', unidad: 'V', rotulo: 'V_{C}' }];
  const c93 = valoresConMedidas(base, sinDominio, { 'banco-vc': { valor: 9.3, incertidumbre: 0.02, k: 2, unidad: 'V' } });
  const a93 = ev.evaluar(c93.valores).A_vm!;
  expect(a93).toBeGreaterThan(0);
  expect(referenciaInvalida(c93, base.A_vm, a93)).toBe('Con su V_{C}, el modelo de esta referencia no da un número de su signo: la predicción con su medida no vale; revise el montaje.');
  expect(referenciaInvalida(c93, base.A_vm, Number.NaN)).not.toBe('');
  expect(textoFuera({ valor: 'V_Cm', tarjeta: 'x', unidad: 'V', rotulo: 'V_{C}', min: 0.36, max: 9 }, 'dominio')).toBe(
    'Su V_{C} está fuera de lo que admite el modelo de esta referencia (de 0,36 V a 9 V): la predicción con su medida no vale; revise el montaje.',
  );
  // the widget shows the sentence and no verdict
  const sv = readFileSync(path.join(WEB, 'src/componentes/clases40/widgets/Incertidumbre.svelte'), 'utf8');
  expect(sv).toContain('data-ref-fuera');
  expect(sv).toContain('referenciaInvalida(conMedidas, valores[r.calculo], calculado)');
  // the compiler: the domain's ends, the nominal inside it, the long form's keys
  const MEDIDAS = 'max: V_CC\n';
  const casos: [string, string, RegExp][] = [
    ['min-mayor', MEDIDAS, 'max: "V_E"\n', /min \(0\.359632\) debe ser menor que max \(0\.159632\)/],
    ['fuera', 'min: "V_E + V_CEsat"', 'min: "V_E + 6"', /el valor del fichero, V_Cm = 5\.31, queda fuera de su propio dominio/],
    ['numero', MEDIDAS, 'max: 8.5\n', /8,5 V no está escrito en los bloques del libro citados/],
    ['expresion', 'min: "V_E + V_CEsat"', 'min: "V_E + no_hay"', /la expresión «V_E \+ no_hay» no se puede evaluar/],
    ['clave', 'tarjeta: banco-vc\n', 'tarjeta: banco-vc\n                  margen: 1\n', /margen/],
  ];
  for (const [nombre, viejo, nuevo, re] of casos) {
    const r = compilar40('analogica.yaml', viejo, nuevo);
    expect(r.status, nombre).toBe(1);
    expect(r.stdout, nombre).toMatch(re);
  }
});

test('app40g, I4: la tensión por osciloscopio pide el FNIRSI, comprueba el acoplamiento en cada traza y dice lo que su U no cuenta', async () => {
  const m: MedidaBanco = { tipo: 'tension', metodo: 'osciloscopio', acoplamiento: 'AC', puntos: [{ rotulo: 'la salida' }], generador: { frecuencia: 'f', amplitud: 'Ponga 3 V.', entrada: 'el ánodo' }, lecturas: 3 };
  const r = recetaMedida(m, { f: 1000 }, { fnirsi: true, brymen: true });
  expect(r.figura.requiere.fnirsi).toBe(true);
  expect(planificar(r.figura, { fnirsi: false, brymen: true }).realizable).toBe(false);
  // the coupling: only on a step of the FNIRSI's oscilloscope, and AC or DC
  expect(erroresReceta(r.figura.receta)).toEqual([]);
  expect(erroresReceta([{ accion: 'medir', instrumento: 'brymen', magnitud: 'V AC', a: 'a', lecturas: 3, acoplamiento: 'AC' }]).join(' ')).toMatch(/«acoplamiento» \(AC o DC\) solo va en una medida del osciloscopio del FNIRSI/);
  expect(erroresReceta([{ accion: 'medir', instrumento: 'fnirsi', magnitud: 'Vpp', a: 'a', lecturas: 3, acoplamiento: 'CA' as never }]).length).toBe(1);
  // the executor refuses CH1 in DC while the step asks for AC ...
  const banco = new BancoSimulado({ modo: 3 });
  const avisos: string[] = [];
  const ej = new EjecutorReceta(r.figura, {
    backend: banco,
    interfaz: usuario({ punto: 'entrada' }),
    eleccion: { fnirsi: true, brymen: true },
    limiteEspera: 60,
    alProgreso: (p) => {
      if (p.aviso && !avisos.includes(p.aviso)) avisos.push(p.aviso);
      if (/acoplamiento AC/.test(p.aviso)) ej.cancelar();
    },
  });
  expect((await ej.ejecutar()).fase).toBe('cancelada');
  expect(avisos).toContain('Ponga CH1 en acoplamiento AC (ahora está en DC): la aplicación no puede cambiarlo por USB.');
  // ... and takes the trace once the user has set it (the simulated input in AC takes the mean out)
  const banco2 = new BancoSimulado({ modo: 3 });
  const u = usuario({ punto: 'entrada' });
  const pone: InterfazUsuario = { manual: async (p) => (/acoplamiento AC/.test(p.texto) && (banco2.acoplamientoCh1 = 'CA'), u.manual(p)) };
  const r2 = await new EjecutorReceta(r.figura, { backend: banco2, interfaz: pone, eleccion: { fnirsi: true, brymen: true }, limiteEspera: 60 }).ejecutar();
  expect(r2.fase).toBe('terminada');
  // the balance says what its U leaves out, without a figure of its own
  const res = resultadoMedida(m, r2, 'fnirsi', null, REF)!;
  for (const a of AVISOS_PICO_A_PICO) expect(res.balance.avisos).toContain(a);
  expect(AVISOS_PICO_A_PICO.join(' ')).not.toMatch(/\d/);
});

test('app40g, punto 6: «Vfund» pide un «generador» antes, y sin el FNIRSI la receta no se puede (no se pide a mano)', () => {
  const medir: Paso = { accion: 'medir', instrumento: 'fnirsi', magnitud: 'Vfund', canal: 1, a: 'a', lecturas: 3 };
  expect(erroresReceta([{ accion: 'modo', instrumento: 'fnirsi', modo: 'osciloscopio' }, medir]).join(' ')).toMatch(/«Vfund» se ajusta a la frecuencia del generador: ponga antes un paso «generador»/);
  expect(erroresReceta([medir, { accion: 'generador', frecuencia_hz: 1000 }]).length).toBe(1);
  expect(erroresReceta([{ accion: 'generador', frecuencia_hz: 1000 }, medir])).toEqual([]);
  expect(erroresReceta([{ accion: 'barrer', variable: 'frecuencia_hz', valores: [100, 1000], pasos: [medir] }])).toEqual([]);
  const p = planificar({ receta: [{ accion: 'generador', frecuencia_hz: 1000 }, medir], requiere: { fnirsi: false, brymen: false } }, { fnirsi: false, brymen: true });
  expect(p.realizable).toBe(false);
  expect(p.motivo).toBe('No se puede con este banco: «Vfund» es el valor eficaz de la fundamental, que la aplicación ajusta en la traza del osciloscopio del FNIRSI (práctica M.1), y su banco no usa el FNIRSI.');
  expect(readFileSync(path.join(WEB, 'src/lib/banco30/plan.ts'), 'utf8')).not.toContain("'el valor eficaz de la fundamental, a la frecuencia del generador'");
});

test('app40g, puntos 3 y 4: el resultado del banco simulado lo dice; la coletilla del tú, solo si el bloque lo usa (y el compilador igual)', () => {
  const med = [{ valor: 'V_Cm', tarjeta: 'banco-vc', unidad: 'V' }];
  const c = valoresConMedidas({ V_Cm: 5 }, med, { 'banco-vc': { valor: 5.31, incertidumbre: 0, unidad: 'V', simulado: true, nuEf: 4 } });
  expect(c.usadas[0]).toMatchObject({ U: 0, simulado: true, nuEf: 4 });
  const sv = readFileSync(path.join(WEB, 'src/componentes/clases40/widgets/Incertidumbre.svelte'), 'utf8');
  expect(sv).toContain("que entra en su incertidumbre` : ', sin incertidumbre guardada: la referencia la toma como exacta'");
  expect(sv).toContain('Es del banco simulado de las pruebas: no es una medida.');
  expect(readFileSync(path.join(WEB, 'src/componentes/clases40/tarjetas/Widget.svelte'), 'utf8')).toContain('k: res.k ?? kGuardada');
  // «tú»
  expect(usaTu('lo que hay es lo que tú mides')).toBe(true);
  expect(usaTu('la categoría marcada en cada punta que tienes')).toBe(true);
  expect(usaTu('Los dos canales del FNIRSI comparten masa')).toBe(false);
  expect(usaTu('el tutor')).toBe(false);
  expect(pieCita({ donde: 'sección 48.13', texto: 'Las pinzas al mismo punto.' })).toBe('Cita literal del libro, sección 48.13.');
  expect(pieCita({ donde: 'sección 48.13', tu: true })).toBe('Cita literal del libro, sección 48.13; el libro trata de tú al lector.');
  const pyTu = py40(`import clases40_widgets as w
d=json.load(sys.stdin); print(json.dumps({'formas': list(w.FORMAS_TU), 'tu': [w.usa_tu(t) for t in d]}))`, ['tú mides', 'que tienes', 'el tutor', 'Té', 'A tu banco', 'comparten masa']) as { formas: string[]; tu: boolean[] };
  expect(pyTu.formas).toEqual([...FORMAS_TU]);
  expect(pyTu.tu).toEqual(['tú mides', 'que tienes', 'el tutor', 'Té', 'A tu banco', 'comparten masa'].map(usaTu));
  // the compiled classes carry it, and it agrees with the app's own detection
  for (const curso of ['analogica', 'taller', 'potencia']) {
    const j = readFileSync(path.join(WEB, 'public', 'libro', 'clases40', `${curso}.json`), 'utf8');
    for (const m of j.matchAll(/"texto": ("(?:[^"\\]|\\.)*"),\s*"ruta": "[^"]*",\s*"donde": "[^"]*",\s*"tu": (true|false)/g)) expect(usaTu(JSON.parse(m[1]!) as string)).toBe(m[2] === 'true');
  }
});

test('app40g, punto 5: los dos gemelos dan la misma lista de errores con varios dominios malos', () => {
  const vars: Record<string, DominioVariable> = {
    a: { sim: 'a', unidad: 'V', min: 2, max: 1 },
    b: { sim: 'b', unidad: 'V', min: -1, max: 1, escala: 'log' },
    c: { sim: 'c', unidad: 'V', min: 1, max: 1.0000001 },
    d: { sim: 'd', unidad: 'V', min: 1, max: 10 },
  };
  const paso: PasoSimbolico = { id: 'p', pide: 'y', unidad: 'V', esperada: 'a + b + c + d', relaciones: { d: 'a*2' }, errores: [{ expr: 'a', explicacion: 'x' }] } as PasoSimbolico;
  const ts = revisarPaso(paso, vars).map((m) => m.mensaje);
  const pyy = py40(`import clases40_expr as x
d=json.load(sys.stdin); print(json.dumps(x.revisar_paso(d['p'], d['v'])))`, { p: paso, v: vars }) as string[];
  expect(ts).toEqual(['a: max debe ser mayor que min', 'b: escala log pide min > 0', 'c: el dominio de 1 a 1.0000001 es demasiado estrecho para distinguir expresiones (pida al menos un factor 2 entre max y min con escala log, o una anchura del 10 %)']);
  expect(pyy).toEqual(ts);
});

test('app40g, puntos 1, 2 y 7: «tol» de proyecto rechazado, textos de «En el libro» únicos y las cantidades del inventario en «inicio»', () => {
  // 1: a project stage's measurement takes no «tol» (no verdict in the app)
  const tol = compilar40('consolas.proyecto.yaml', 'medida: { texto: "Frecuencia de los pulsos de línea"', 'medida: { tol: 0.05, texto: "Frecuencia de los pulsos de línea"');
  expect(tol.status).toBe(1);
  expect(tol.stdout).toMatch(/«tol» no vale aquí: la app pone la medida junto al modelo y no da veredicto/);
  // 2: two links with the same text
  const y = readFileSync(path.join(CONTENIDO40, 'clases40', 'analogica.yaml'), 'utf8');
  const enlace = /\n  - \{ texto: "([^"]+)", ref: "([^"]+)" \}\n/.exec(y.slice(y.indexOf('en_el_libro:')))!;
  const dup = compilar40('analogica.yaml', enlace[0], `${enlace[0]}  - { texto: "${enlace[1]}", ref: "cap26#137" }\n`);
  expect(dup.status).toBe(1);
  expect(dup.stdout).toMatch(/el mismo texto que en_el_libro\[\d+\]: cada enlace dice algo distinto/);
  for (const f of ['MapaClase.svelte', 'Proyecto.svelte']) expect(readFileSync(path.join(WEB, 'src/componentes/clases40', f), 'utf8')).not.toMatch(/en_el_libro[^}]*\((e|l)\.texto\)\}/);
  // 7: the starting design's parts counted in all positions, against the owner's counts (none noted: the seed's)
  expect(SEMILLA.every((s) => s.cantidad === null)).toBe(true);
  const r = py40(`import clases40_inventario as i
vacio = i.cantidades_excedidas([(100, 'Ω'), (100, 'Ω'), (100, 'Ω')])
i.CANTIDADES[('Ω', 100)] = 2
print(json.dumps({'cantidades': len(i.CANTIDADES) - 1, 'vacio': vacio, 'paralelo': i.cantidades_excedidas([(100, 'Ω'), (100, 'Ω')]), 'tres': i.cantidades_excedidas([(100, 'Ω'), (100, 'Ω'), (100, 'Ω'), (1000, 'Ω')])}))`) as Record<string, unknown>;
  expect(r).toEqual({ cantidades: 0, vacio: [], paralelo: [], tres: ['usa 3 piezas de 100 Ω y el inventario del dueño tiene 2'] });
  expect(readFileSync(path.join(CONTENIDO40, 'clases40_widgets.py'), 'utf8')).toContain("usadas.extend((x, 'Ω' if es_r else 'F') for x in vs)");
});
