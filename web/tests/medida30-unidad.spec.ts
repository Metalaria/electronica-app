// 3.0 (app30c) in Node: point 2, «del esquema a la medida».
//   - the circuit read for the flow (lib/medida30/circuito.ts): the generator's source, the supplies, linear or not, the
//     tolerances (the book's for a practice, the default for a drawing), the practices' board nodes;
//   - the points offered and the ones declared (puntos.ts), the frequencies the generator admits;
//   - the recipe generated from a circuit (receta.ts) for each choice of instruments: well formed for app30a's plan,
//     only FREQ and the table written in the FNIRSI, the amplitude and the supply manual, the Brymen's steps never on a
//     bench without it, the FNIRSI's multimeter put in its mode, the probes one line each against ground, frequencies
//     outside 1..50 000 Hz left out and said;
//   - the simulation over the band (simulacion.ts) with an exact simulator of an RC (the netlists it writes) and with the
//     app's own ngspice in Node (tests/medida30/sim-node.ts);
//   - a whole run on app30a's simulated bench: the real frequencies of the divider as x, the input measured, the overlay
//     data (superponer.ts: each reading with its simulated value at the REAL frequency, its band and the difference),
//     the notebook's entry (cuaderno.ts) and its paired measurements.
//   EPA_SIN_SERVIDOR=1 PLAYWRIGHT_BROWSERS_PATH=… npx playwright test tests/medida30-unidad.spec.ts --workers=1
import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CIRCUITOS } from '../src/componentes/instrumentos/practicas/circuitos.ts';
import { circuitoDeTexto, textoTolerancias, type CircuitoMedible } from '../src/lib/medida30/circuito.ts';
import { NO_SE_OFRECE, claveDe, frecuenciasValidas, leerFrecuencias, puntoDeClave, puntosPosibles, serie125, type PuntoMedida } from '../src/lib/medida30/puntos.ts';
import { aNodo, nodosDePlaca, recetaDeCircuito, type OpcionesReceta } from '../src/lib/medida30/receta.ts';
import { bandaAcEn, interpolarLog, netlistAc, netlistDc, simularCircuito, sustituirLinea, type Simulador } from '../src/lib/medida30/simulacion.ts';
import { alimentacionMedida, compararCircuito, textoDiferenciaSI, textosFila } from '../src/lib/medida30/superponer.ts';
import { entradaCircuito, rutaCircuito } from '../src/lib/medida30/cuaderno.ts';
import { montajeDeEsquema } from '../src/lib/medida30/montaje.ts';
import { erroresReceta, MONTAJE_SIN_BRYMEN, planificar } from '../src/lib/banco30/plan.ts';
import { EjecutorReceta } from '../src/lib/banco30/ejecutor.ts';
import { BancoSimulado } from '../src/lib/banco30/backend-simulado.ts';
import { entradaValida, nuevaEntrada } from '../src/lib/cuaderno/cuaderno.ts';
import { medidaValida } from '../src/lib/perfil30/aprendizaje.ts';
import { numeroSpice } from '../src/simulador/motor/netlist.ts';
import type { Simulacion } from '../src/simulador/motor/simular.ts';
import type { EleccionInstrumentos, InterfazUsuario, Paso, PasoPlan, ResultadoReceta } from '../src/lib/banco30/tipos.ts';
import type { DocumentoEsquema } from '../src/componentes/editor/tipos.ts';
import { editableDeNetlist } from '../src/componentes/esquema-auto/editable.ts';
import { documentoDeEditable } from '../src/componentes/editor/importar.ts';
import { generarNetlist } from '../src/componentes/editor/netlist.ts';

test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'no browser: once'));

const WEB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const AMBOS: EleccionInstrumentos = { fnirsi: true, brymen: true };
const SOLO_FNIRSI: EleccionInstrumentos = { fnirsi: true, brymen: false };
const SOLO_BRYMEN: EleccionInstrumentos = { fnirsi: false, brymen: true };
const NINGUNO: EleccionInstrumentos = { fnirsi: false, brymen: false };

/** An RC low-pass as the schematic editor writes it (generarNetlist: DC, AC and SIN values on its source). */
const RC_EDITOR = `* Paso bajo del editor
V1 in 0 DC 0 AC 1 SIN(0 1 1k)
R1 in out 10k
C1 out 0 10n
.tran 1u 5m
.end
`;
const rcEditor = () => circuitoDeTexto(RC_EDITOR, 'Paso bajo', { tipo: 'editor', id: 'c1' });
const practica = (n: number, clave: string) => circuitoDeTexto(CIRCUITOS[clave]!, `Práctica ${n}`, { tipo: 'practica', n, clave });

/** Every step of a plan, the sweeps' inner ones too. */
function planos(p: readonly PasoPlan[]): PasoPlan[] {
  return p.flatMap((x) => [x, ...planos(x.interiores ?? [])]);
}
function pasos(p: readonly Paso[]): Paso[] {
  return p.flatMap((x) => [x, ...(x.accion === 'barrer' ? pasos(x.pasos) : [])]);
}

/**
 * An exact simulator of an RC low-pass (Rx between «in» and «out», Cx from «out» to ground, the source on «in»): it
 * reads the netlists simulacion.ts writes (the values of each set of the band, «.op» or «.ac dec N a b») and answers
 * as ngspice's plots do. Enough to check the band's arithmetic without the engine.
 */
const simuladorRC: Simulador = async (texto) => {
  const linea = (re: RegExp) => texto.split('\n').find((l) => re.test(l));
  const R = numeroSpice(linea(/^R\w*\s+in\s+out\s/i)!.trim().split(/\s+/)[3]!)!;
  const C = numeroSpice(linea(/^C\w*\s+out\s+0\s/i)!.trim().split(/\s+/)[3]!)!;
  const base = { salida: { errores: [], avisos: [], explicaciones: [], secciones: [], texto: '' }, control: false, anulados: [], conKlu: false };
  const ac = /^\.ac\s+dec\s+(\d+)\s+(\S+)\s+(\S+)/im.exec(texto);
  const v = (nombre: string, re: number[], im: number[] | null) => ({ nombre, tipo: 'voltage', re: Float64Array.from(re), im: im ? Float64Array.from(im) : null, escalar: false });
  if (ac) {
    const n = Number(ac[1]);
    const a = Number(ac[2]);
    const b = Number(ac[3]);
    const f: number[] = [];
    for (let k = 0; a * 10 ** (k / n) <= b * (1 + 1e-9); k++) f.push(a * 10 ** (k / n));
    // H = 1 / (1 + j·2πfRC)
    const re = f.map((x) => 1 / (1 + (2 * Math.PI * x * R * C) ** 2));
    const im = f.map((x) => -(2 * Math.PI * x * R * C) / (1 + (2 * Math.PI * x * R * C) ** 2));
    return {
      ...base,
      ejecucion: {
        salida: '',
        ms: 0,
        fallo: null,
        graficas: [{ id: 'ac1', analisis: 'AC Analysis', complejo: true, puntos: f.length, vectores: [{ ...v('frequency', f, null), tipo: 'frequency' }, v('v(in)', f.map(() => 1), f.map(() => 0)), v('v(out)', re, im)] }],
      },
    } as unknown as Simulacion;
  }
  return {
    ...base,
    ejecucion: { salida: '', ms: 0, fallo: null, graficas: [{ id: 'op1', analisis: 'Operating Point', complejo: false, puntos: 1, vectores: [v('v(in)', [0], null), v('v(out)', [0], null)] }] },
  } as unknown as Simulacion;
};

const gananciaRC = (f: number, R = 10e3, C = 10e-9) => 1 / Math.hypot(1, 2 * Math.PI * f * R * C);

test.describe('el circuito, los puntos y la receta', () => {
  test('el circuito del editor y los de las prácticas: generador, fuentes, linealidad, tolerancias y nudos de la placa', () => {
    const ed = rcEditor();
    expect(ed.generador?.nombre).toBe('V1');
    expect(ed.lineal).toBe(true);
    expect(ed.alimentaciones).toEqual([]);
    expect(ed.nodos).toEqual(['in', 'out']);
    expect(ed.piezas.map((p) => [p.nombre, p.tol, p.origen])).toEqual([
      ['R1', 0.05, 'defecto'],
      ['C1', 0.1, 'defecto'],
    ]);
    expect(textoTolerancias(ed)).toContain('el libro no lo dice');
    expect(ed.texto).not.toMatch(/^\s*\.(tran|end)\b/im);

    const p1 = practica(1, 'p1');
    expect(p1.generador).toBeNull();
    expect(p1.alimentaciones.map((f) => [f.nombre, f.dc, f.mas, f.menos])).toEqual([['V1', 9, 'a', '0']]);
    expect(p1.piezas.every((p) => p.origen !== 'defecto' && p.tol === 0.05)).toBe(true);
    expect(textoTolerancias(p1)).toContain('como dice el libro');
    expect(p1.resistencias.map((r) => r.nombre)).toEqual(['R1', 'R2']);

    const p5 = practica(5, 'p5');
    expect(p5.generador?.nombre).toBe('VG');
    expect(p5.lineal).toBe(true);
    const p4 = practica(4, 'p4');
    expect(p4.lineal).toBe(false);
    // (practice 9's «nl» is the coil's copper, a node of the model only; its board has n1)
    const p9 = practica(9, 'p9');
    expect(nodosDePlaca(p9)?.has('nl')).toBe(false);
    expect(nodosDePlaca(p9)?.has('n1')).toBe(true);
    expect(nodosDePlaca(rcEditor())).toBeNull();
  });

  test('puntos ofrecidos y declarados con su motivo; nunca entre dos nudos; frecuencias del generador', () => {
    const p5 = puntosPosibles(practica(5, 'p5'), AMBOS);
    expect(p5.filter((p) => p.disponible).map((p) => p.clave)).toEqual(['vac:out']);
    expect(p5.find((p) => p.clave === 'vdc:out')?.motivo).toContain('ninguna fuente de continua');
    // (the generator's own node is the input, always measured: not offered as a point)
    expect(p5.some((p) => p.clave === 'vac:in')).toBe(false);
    const p1 = puntosPosibles(practica(1, 'p1'), SOLO_FNIRSI);
    expect(p1.filter((p) => p.disponible).map((p) => p.clave)).toEqual(['vdc:out', 'idc:R1', 'idc:R2']);
    expect(p1.find((p) => p.clave === 'vac:out')?.motivo).toContain('fuente de señal');
    const p4 = puntosPosibles(practica(4, 'p4'), AMBOS);
    expect(p4.find((p) => p.clave === 'vac:out')?.motivo).toContain('no es lineal');
    expect(puntosPosibles(rcEditor(), NINGUNO).every((p) => !p.disponible && p.motivo.includes('ningún aparato'))).toBe(true);
    expect(NO_SE_OFRECE.join(' ')).toContain('respecto a masa');
    // Book labels must go through {{num:…}}, never raw.
    expect(NO_SE_OFRECE.join(' ')).not.toMatch(/(?<!\{\{num:)sec-new-/);
    for (const k of ['vdc:out', 'vac:n2', 'idc:R1']) expect(claveDe(puntoDeClave(k)!)).toBe(k);
    expect(leerFrecuencias('100; 1k 2,5k 10000 60000')).toEqual([100, 1000, 2500, 10000, 60000]);
    expect(frecuenciasValidas([0.2, 100, 100.4, 1694, 50000, 60000])).toEqual({ validas: [100, 1694, 50000], fuera: [0.2, 60000] });
    expect(serie125(20, 20000)).toEqual([20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000]);
  });

  test('la receta de un RC para cada elección de aparatos: bien formada, solo FREQ y la tabla, amplitud a mano', () => {
    const c = rcEditor();
    const puntos: PuntoMedida[] = [{ tipo: 'vac', nodo: 'out' }];
    const o: OpcionesReceta = { frecuencias: [100, 1694, 2640, 60000], lecturas: 3, ambos: false };
    for (const [e, inst] of [
      [AMBOS, ['brymen']],
      [SOLO_FNIRSI, ['fnirsi']],
      [SOLO_BRYMEN, ['brymen']],
    ] as const) {
      const r = recetaDeCircuito(c, puntos, e, o);
      expect(r.instrumentos).toEqual(inst);
      expect(erroresReceta(r.figura.receta)).toEqual([]);
      expect(r.frecuencias).toEqual([100, 1694, 2640]);
      expect(r.fuera).toEqual([60000]);
      expect(r.avisos.join(' ')).toContain('60000 Hz');
      const todos = pasos(r.figura.receta!);
      // (the FNIRSI: only the table (a sine) and FREQ; no step sets an amplitude; no frequency from its AC frame)
      expect(todos.filter((p) => p.accion === 'onda')).toEqual([{ accion: 'onda', tabla: 'seno' }]);
      expect(todos.some((p) => p.accion === 'medir' && p.magnitud === 'Hz')).toBe(false);
      const manuales = todos.filter((p): p is Extract<Paso, { accion: 'manual' }> => p.accion === 'manual').map((p) => p.texto);
      expect(manuales.some((t) => t.includes('amplitud'))).toBe(true);
      if (e.fnirsi) expect(manuales.join('\n')).toContain('Deje la salida encendida');
      // (one line per clip and probe, against ground)
      expect(manuales.join('\n')).toMatch(/Pinza roja (del generador del FNIRSI|de su generador de señales) al nudo «in»/);
      expect(manuales.join('\n')).toMatch(/Pinza negra de.* a masa/);
      expect(manuales.join('\n')).toMatch(/Punta negra .* a masa/);
      const barrido = todos.find((p) => p.accion === 'barrer');
      expect(barrido).toMatchObject({ variable: 'frecuencia_hz', valores: [100, 1694, 2640] });
      // (the Brymen's steps never on a bench without it; the FNIRSI's multimeter put in its mode before it measures)
      if (!e.brymen) expect(todos.some((p) => p.accion === 'brymen' || (p.accion === 'medir' && p.instrumento === 'brymen'))).toBe(false);
      if (e.fnirsi && !e.brymen) {
        const i = r.figura.receta!.findIndex((p) => p.accion === 'medir');
        expect(r.figura.receta![i - 2]).toEqual({ accion: 'modo', instrumento: 'fnirsi', modo: 'multimetro' });
      }
      const plan = planificar(r.figura, e);
      expect(plan.realizable).toBe(true);
      // (the set-up «generator's clips on the FNIRSI's own probes» is for measuring the generator alone: never here)
      expect(planos(plan.pasos).some((p) => p.paso.accion === 'manual' && p.paso.texto === MONTAJE_SIN_BRYMEN)).toBe(false);
      if (!e.fnirsi) {
        expect(planos(plan.pasos).filter((p) => p.paso.accion === 'onda' || p.paso.accion === 'generador').every((p) => !!p.manual)).toBe(true);
        expect(r.avisos.join(' ')).toContain('frecuencia pedida');
      }
      expect(r.series.map((s) => s.id)).toEqual([`entrada@${inst[0]}`, `vac:out@${inst[0]}`]);
    }
    const ambos = recetaDeCircuito(c, puntos, AMBOS, { ...o, ambos: true });
    expect(ambos.instrumentos).toEqual(['brymen', 'fnirsi']);
    expect(ambos.series.map((s) => s.id)).toEqual(['entrada@brymen', 'entrada@fnirsi', 'vac:out@brymen', 'vac:out@fnirsi']);
    expect(planificar(ambos.figura, AMBOS).realizable).toBe(true);
    expect(recetaDeCircuito(c, puntos, NINGUNO, o).figura.receta).toBeNull();
    expect(recetaDeCircuito(c, [], AMBOS, o).figura.sin_receta).toContain('al menos un punto');
  });

  test('la receta de continua: la fuente a mano y medida, los nudos, y las corrientes al final (la guarda)', () => {
    const c = practica(1, 'p1');
    const r = recetaDeCircuito(c, [{ tipo: 'idc', pieza: 'R1' }, { tipo: 'vdc', nodo: 'out' }], AMBOS, { frecuencias: [], lecturas: 2, ambos: true });
    expect(erroresReceta(r.figura.receta)).toEqual([]);
    const p = r.figura.receta!;
    expect(p[0]).toMatchObject({ accion: 'manual' });
    expect((p[0] as { texto: string }).texto).toContain('no puede poner su fuente');
    expect(r.series.map((s) => s.id)).toEqual(['fuente:V1@brymen', 'fuente:V1@fnirsi', 'vdc:out@brymen', 'vdc:out@fnirsi', 'idc:R1@brymen']);
    const medidas = p.filter((x) => x.accion === 'medir').map((x) => (x as { a: string }).a);
    expect(medidas[medidas.length - 1]).toBe('idc:R1@brymen');
    expect(p[p.length - 1]).toMatchObject({ accion: 'manual' });
    expect((p[p.length - 1] as { texto: string }).texto).toContain('vuelva a poner la pata');
    // (practice: the probes said with the board's holes)
    expect(aNodo(c, 'out')).toContain('al nudo «out» (en su montaje de la práctica');
    expect(aNodo(c, '0')).toBe('a masa (el carril − de su montaje)');
    const fn = recetaDeCircuito(c, [{ tipo: 'vdc', nodo: 'out' }], SOLO_FNIRSI, { frecuencias: [], lecturas: 2, ambos: false });
    expect(pasos(fn.figura.receta!).some((x) => x.accion === 'brymen')).toBe(false);
    // (practice 9: «nl» is a node of the model only: said, not measured)
    const p9 = recetaDeCircuito(practica(9, 'p9'), [{ tipo: 'vac', nodo: 'nl' }, { tipo: 'vac', nodo: 'n2' }], AMBOS, { frecuencias: [1000, 5000], lecturas: 2, ambos: false });
    expect(p9.avisos.join(' ')).toContain('«nl» es del modelo');
    expect(p9.series.map((s) => s.id)).toEqual(['entrada@brymen', 'vac:n2@brymen']);
  });
});

test.describe('la simulación con la banda', () => {
  test('las netlists del flujo: el generador en AC 1, la fuente medida, el .op y el .ac', () => {
    const c = rcEditor();
    const ac = netlistAc(c, { R1: 10e3, C1: 10e-9 }, 10, 1e5);
    expect(ac).toMatch(/^V1 in 0 DC 0 AC 1$/m);
    expect(ac).toMatch(/^\.ac dec 100 /m);
    expect(ac).not.toMatch(/SIN\(/);
    const p1 = practica(1, 'p1');
    expect(netlistDc(p1, { R1: 10e3, R2: 4.7e3 }, { V1: 9.25 })).toMatch(/^V1 a 0 DC 9\.250000e\+0$/m);
    expect(sustituirLinea('V1 a 0 SIN(0 1\n+ 1k)\nR1 a 0 1k', 'V1', 'V1 a 0 DC 1')).toBe('V1 a 0 DC 1\nR1 a 0 1k');
    expect(interpolarLog([10, 100], [1, 2], Math.sqrt(1000))).toBeCloseTo(1.5, 12);
    expect(interpolarLog([10, 100], [1, 2], 5)).toBeNull();
  });

  test('un RC con un simulador exacto: la banda contiene el nominal y sus bordes son los de las esquinas', async () => {
    const c = rcEditor();
    const s = await simularCircuito(c, [{ tipo: 'vac', nodo: 'out' }], simuladorRC, { fmin: 10, fmax: 1e5 });
    expect(s.corridas).toBe(1 + 4 + 6);
    expect(s.errores).toEqual([]);
    expect(s.dc).toBeNull();
    for (const f of [50, 1591.5, 1694.92, 20000]) {
      const b = bandaAcEn(s.ac!, 'out', f, 1)!;
      expect(b.nominal).toBeCloseTo(gananciaRC(f), 4);
      // (the slowest corner: R and C both +tol; the fastest: both −tol)
      expect(b.min).toBeCloseTo(gananciaRC(f, 10.5e3, 11e-9), 3);
      expect(b.max).toBeCloseTo(gananciaRC(f, 9.5e3, 9e-9), 3);
      expect(b.min).toBeLessThanOrEqual(b.nominal);
      expect(b.max).toBeGreaterThanOrEqual(b.nominal);
    }
    expect(bandaAcEn(s.ac!, 'out', 1000, 2)!.nominal).toBeCloseTo(2 * gananciaRC(1000), 4);
  });

  test('con el ngspice de la aplicación en Node (práctica 5, práctica 1 con la fuente medida y el RC del editor)', () => {
    test.setTimeout(120_000);
    const out = execFileSync('node', ['--no-warnings', '--import', './tests/laboratorio11/registrar.mjs', 'tests/medida30/sim-node.ts'], { cwd: WEB, encoding: 'utf8', timeout: 110_000 });
    const casos = Object.fromEntries(
      out
        .split('\n')
        .filter((l) => l.startsWith('{'))
        .map((l) => JSON.parse(l) as { caso: string } & Record<string, unknown>)
        .map((x) => [x.caso, x]),
    ) as Record<string, Record<string, unknown>>;
    const p5 = casos.p5 as { corridas: number; errores: string[]; enFc: { nominal: number; min: number; max: number }; en10k: { nominal: number } };
    expect(p5.errores).toEqual([]);
    expect(p5.corridas).toBe(11);
    expect(p5.enFc.nominal).toBeCloseTo(Math.SQRT1_2, 3);
    expect(p5.enFc.min).toBeLessThan(p5.enFc.nominal);
    expect(p5.enFc.max).toBeGreaterThan(p5.enFc.nominal);
    expect(p5.en10k.nominal).toBeCloseTo(2 * gananciaRC(10_000, 1.6e3, 100e-9), 3);
    const p1 = casos.p1 as { dc: Record<string, { nominal: number; min: number; max: number }>; alimentacion: Record<string, { v: number; medida: boolean }> };
    expect(p1.alimentacion.V1).toEqual({ v: 9.2, medida: true });
    expect(p1.dc['v:out']!.nominal).toBeCloseTo((9.2 * 4.7) / 14.7, 6);
    expect(p1.dc['i:R1']!.nominal).toBeCloseTo(9.2 / 14.7e3, 9);
    const ed = casos.editor as { generador: string; lineal: boolean; errores: string[]; enFc: { nominal: number } };
    expect(ed.generador).toBe('V1');
    expect(ed.errores).toEqual([]);
    expect(ed.enFc.nominal).toBeCloseTo(Math.SQRT1_2, 3);
  });
});

/** A user who presses «Hecho» at once and moves the simulated probes where each manual step says. */
function usuarioQueMueve(banco: { punto: string }): InterfazUsuario & { textos: string[] } {
  const textos: string[] = [];
  return {
    textos,
    manual: async (p) => {
      textos.push(p.texto);
      const m = /Punta roja [^\n]*?nudo «([^»]+)»/.exec(p.texto);
      if (m) banco.punto = m[1]!;
      return {};
    },
  };
}

test.describe('el flujo entero con el banco simulado', () => {
  async function medirRC(eleccion: EleccionInstrumentos, ambos: boolean) {
    const c = rcEditor();
    const puntos: PuntoMedida[] = [{ tipo: 'vac', nodo: 'out' }];
    const receta = recetaDeCircuito(c, puntos, eleccion, { frecuencias: [200, 1694, 2640], lecturas: 3, ambos });
    // (the simulated bench's «circuit» follows the probes: the input is the generator itself, «out» the RC's output with
    // a capacitor 4 % over its nominal: inside its ±10 %)
    const sitio = { punto: 'in' };
    // (the simulated FNIRSI's multimeter left in AC volts: the executor waits for the reader to choose the function, and
    // with the virtual clock a wait that never ends never yields — limiteEspera turns it into an error)
    const banco = new BancoSimulado({ respuesta: (f) => (sitio.punto === 'out' ? gananciaRC(f, 10e3, 10.4e-9) : 1), modo: 3, fnirsi: eleccion.fnirsi, brymen: eleccion.brymen, funcionFnirsi: 'vac' });
    const ej = new EjecutorReceta(receta.figura, { backend: banco, interfaz: usuarioQueMueve(sitio), eleccion, limiteEspera: 60 });
    const r = await ej.ejecutar();
    const sim = await simularCircuito(c, puntos, simuladorRC, { fmin: 10, fmax: 1e5 });
    return { c, puntos, receta, r, banco, comp: compararCircuito(c, receta, r, { dc: null, ac: sim }) };
  }

  test('los dos aparatos: x es la frecuencia real del divisor, la entrada medida escala la simulación, todo dentro de la banda', async () => {
    const { c, puntos, receta, r, banco, comp } = await medirRC(AMBOS, false);
    expect(r.fase).toBe('terminada');
    expect(banco.frecuencias).toEqual([200, 200, 1694, 2640]);
    const reales = r.frecuencias.map((f) => f.real);
    expect(reales[2]).toBeCloseTo(1694.92, 2);
    expect(reales[3]).toBeCloseTo(2643.17, 2);
    const out = r.series['vac:out@brymen']!;
    expect(out.puntos.map((p) => p.origenX)).toEqual(['real', 'real', 'real']);
    expect(out.puntos.map((p) => p.x)).toEqual(r.frecuencias.slice(1).map((f) => f.real));
    expect(comp.entrada.brymen).toBeGreaterThan(0);
    const filas = comp.filas.filter((f) => f.punto === 'vac:out');
    expect(filas).toHaveLength(3);
    for (const f of filas) {
      expect(f.banda).not.toBeNull();
      // (simulated at the REAL frequency of each point, scaled by the input measured with the same instrument)
      expect(f.banda!.nominal).toBeCloseTo(gananciaRC(f.x!) * comp.entrada.brymen!, 3);
      expect(f.posicion).toBe('dentro');
      expect(f.diferencia).toBeCloseTo(f.medido! - f.banda!.nominal, 12);
      expect(f.linea).toContain('cae dentro de la banda');
    }
    // (the measured one is the bench's RC with C 4 % high: below the nominal above the corner)
    expect(filas[2]!.diferencia!).toBeLessThan(0);
    expect(comp.filas.find((f) => f.punto === 'entrada')?.linea).toContain('se escala con ella');
    expect(comp.graficas).toHaveLength(1);
    expect(comp.graficas[0]!.series.map((s) => s.nombre)).toEqual([
      'Banda de las tolerancias (borde inferior)',
      'Banda de las tolerancias (borde superior)',
      'Simulado (valores nominales)',
      'Medido con el Brymen',
    ]);
    const t = textosFila(filas[1]!);
    expect(t.x).toMatch(/^1,695 kHz$/);
    expect(t.diferencia).toMatch(/^[+−]/);
    expect(textoDiferenciaSI(-0.0123, 'V')).toBe('−12,3 mV');
    // (the notebook: a valid entry of origin «banda», the circuit and the run's data, no pair from the simulated bench)
    const e = entradaCircuito(c, puntos, receta, r, comp);
    const n = nuevaEntrada(e);
    expect(entradaValida(n)).toBe(true);
    expect(n.origen).toBe('banda');
    expect(n.titulo).toContain('Banco simulado (no es una medida)');
    expect(n.tabla!.filas).toHaveLength(comp.filas.length);
    expect(n.practica).toEqual({ etiqueta: 'editor', nombre: 'Circuito del editor: Paso bajo', ruta: '#/editor/c1' });
    expect(n.medidas).toEqual([]);
    expect((n.datos as { formato: string }).formato).toBe('epa-circuito-medido-1');
    expect(rutaCircuito(c)).toBe('#/banco/circuito/editor/c1');
  });

  test('solo el FNIRSI y solo el Brymen: cada uno mide con lo suyo; sin el FNIRSI la frecuencia es la pedida', async () => {
    const fn = await medirRC(SOLO_FNIRSI, false);
    expect(fn.r.fase).toBe('terminada');
    expect(Object.keys(fn.r.series)).toEqual(['entrada@fnirsi', 'vac:out@fnirsi']);
    expect(fn.banco.pedidos).toContain('fnirsi:multimetro');
    expect(fn.banco.pedidos.some((p) => p.startsWith('brymen'))).toBe(false);
    // (the simulated FNIRSI's multimeter has its own AC bandwidth (motor/dmm.ts): its readings fall with the frequency,
    // which the band — the parts' tolerances only — does not hold; the low point is inside)
    const filasFn = fn.comp.filas.filter((f) => f.punto === 'vac:out');
    expect(filasFn.every((f) => f.banda !== null && f.posicion !== null && f.linea.includes('banda de las tolerancias'))).toBe(true);
    expect(filasFn[0]!.posicion).toBe('dentro');
    const bm = await medirRC(SOLO_BRYMEN, false);
    expect(bm.r.fase).toBe('terminada');
    expect(bm.r.frecuencias.every((f) => f.real === null)).toBe(true);
    expect(bm.r.series['vac:out@brymen']!.puntos.map((p) => [p.x, p.origenX])).toEqual([
      [200, 'pedida'],
      [1694, 'pedida'],
      [2640, 'pedida'],
    ]);
    expect(bm.comp.avisos.join(' ')).toContain('la pedida');
  });

  test('los dos a la vez: el FNIRSI frente al Brymen en cada punto, las parejas de las que aprende el perfil', async () => {
    const { c, puntos, receta, r, comp } = await medirRC(AMBOS, true);
    expect(r.fase).toBe('terminada');
    expect(Object.keys(r.series)).toEqual(['entrada@brymen', 'entrada@fnirsi', 'vac:out@brymen', 'vac:out@fnirsi']);
    expect(comp.graficas[0]!.series.map((s) => s.nombre)).toContain('Medido con el FNIRSI');
    // (the simulated bench gives no pair; the same run, as if real, gives one per point: 1 input + 3 sweep points)
    const real: ResultadoReceta = { ...r, identidad: { ...r.identidad, simulado: false } };
    const e = entradaCircuito(c, puntos, receta, real, comp);
    expect(e.medidas!.length).toBe(4);
    expect(e.medidas!.every((m) => medidaValida(m) && m.funcion === 'V AC' && m.referencia === 'brymen' && m.aparato === 'fnirsi')).toBe(true);
    expect(e.medidas!.slice(1).map((m) => m.frecuencia)).toEqual(r.frecuencias.slice(1).map((f) => f.real));
  });

  test('continua con el banco simulado: la fuente medida es la de la simulación de continua', async () => {
    const c = practica(1, 'p1');
    const puntos: PuntoMedida[] = [{ tipo: 'vdc', nodo: 'out' }];
    const receta = recetaDeCircuito(c, puntos, SOLO_BRYMEN, { frecuencias: [], lecturas: 2, ambos: false });
    const banco = new BancoSimulado({ fnirsi: false, brymen: true });
    const r = await new EjecutorReceta(receta.figura, { backend: banco, interfaz: usuarioQueMueve({ punto: '' }), eleccion: SOLO_BRYMEN, limiteEspera: 60 }).ejecutar();
    expect(r.fase).toBe('terminada');
    const medida = alimentacionMedida(receta, r);
    expect(Object.keys(medida)).toEqual(['V1']);
    expect(medida.V1).toBe(r.series['fuente:V1@brymen']!.puntos[0]!.mediana);
    expect(rutaCircuito(c)).toBe('#/banco/circuito/practica/1');
    const n = nuevaEntrada(entradaCircuito(c, puntos, receta, r, compararCircuito(c, receta, r, { dc: null, ac: null })));
    expect(entradaValida(n)).toBe(true);
    expect(n.practica?.etiqueta).toBe('sec-22.1');
  });
});

test('del editor: su propia netlist, el montaje en su protoboard paso a paso (el plan de la guía virtual)', () => {
  // (the RC drawn by the editor's importer, as «Editar el esquema» does, and written back by the editor's netlist writer)
  const ed = editableDeNetlist(RC_EDITOR);
  expect(ed).not.toBeNull();
  const doc: DocumentoEsquema = documentoDeEditable(RC_EDITOR, ed!, { tipo: 'texto' });
  const nl = generarNetlist(doc);
  expect(nl.errores).toEqual([]);
  const c = circuitoDeTexto(nl.texto, doc.titulo, { tipo: 'editor' });
  expect(c.generador).not.toBeNull();
  expect(c.lineal).toBe(true);
  expect(c.piezas.map((p) => p.nombre).sort()).toEqual(['C1', 'R1']);
  expect(puntosPosibles(c, AMBOS).filter((p) => p.disponible && p.punto.tipo === 'vac')).toHaveLength(1);
  const m = montajeDeEsquema(doc);
  expect(m.pasos.length).toBeGreaterThanOrEqual(2);
  expect(m.pasos.map((p) => p.titulo)).toEqual(expect.arrayContaining(['Coloque R1', 'Coloque C1']));
  expect(m.pasos.every((p) => p.texto && !/Simular/.test(p.texto) && !/toque un agujero/.test(p.texto))).toBe(true);
});
