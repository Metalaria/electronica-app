// 3.0 (app30a) in Node: point 1, «instrumento virtual del banco».
//   - the choice of instruments (lib/banco30/eleccion.ts): the stored state checked, two devices' copies merged without
//     loss (commutative, associative, idempotent), the store and its schema registered;
//   - the plan (lib/banco30/plan.ts): «no se puede con este banco» by «requiere», a missing instrument's steps made
//     manual, the FNIRSI's multimeter standing in for the Brymen (and the generator in the multimeter said «no
//     comprobado»), the choice per measurement with both, the recipe's errors, the sweep's values;
//   - the executor (lib/banco30/ejecutor.ts) on the simulated bench (backend-simulado.ts: the app's simulated meters,
//     the real decoders, the link's divider): a sweep with its real frequencies and a calculation, a sweep of flat
//     tables, the oscilloscope, the safety guard, cancellation, manual steps with typed values, a point that does not
//     settle, the identity of the instruments;
//   - the file of recipes (lib/banco30/figuras.ts) with the fixture tests/banco30/figuras-medidas.json.
//   EPA_SIN_SERVIDOR=1 PLAYWRIGHT_BROWSERS_PATH=… npx playwright test tests/banco30-unidad.spec.ts --workers=1
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EjecutorReceta, SALIDA_DETENIDA, escalaComun } from '../src/lib/banco30/ejecutor.ts';
import { BancoSimulado } from '../src/lib/banco30/backend-simulado.ts';
import { GENERADOR_EN_MULTIMETRO, MONTAJE_SIN_BRYMEN, erroresReceta, medidasElegibles, planificar, valoresBarrido } from '../src/lib/banco30/plan.ts';
import { leerFiguras } from '../src/lib/banco30/figuras.ts';
import { muestrasDeOnda } from '../src/lib/banco30/tablas.ts';
import { escalaPantalla, textoCeroHz, valorBrymen, valorFnirsiMultimetro, valorFnirsiTraza, mediana } from '../src/lib/banco30/lecturas.ts';
import type { LecturaFnirsi } from '../src/lib/fnirsi-real/multimetro.ts';
import type { PantallaReal } from '../src/lib/brymen-real/protocolo.ts';
import { rangoDe } from '../src/lib/perfil30/aprendizaje.ts';
import {
  CLAVE_ELECCION,
  eleccionDe,
  eleccionInicial,
  eleccionValida,
  elegir,
  unirEleccion,
  type EstadoEleccion,
} from '../src/lib/banco30/eleccion.ts';
import type { EleccionInstrumentos, FiguraMedida, InterfazUsuario, Paso, ProgresoReceta } from '../src/lib/banco30/tipos.ts';
import { construirPaquete, decodificar } from '../src/lib/brymen-real/protocolo.ts';
import { frecuenciaReal } from '../src/lib/fnirsi-real/protocolo.ts';
import { ESQUEMAS } from '../src/lib/esquemas.ts';

test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'no browser: once'));

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const FICHERO = JSON.parse(readFileSync(path.join(AQUI, 'banco30', 'figuras-medidas.json'), 'utf8')) as { figuras: Record<string, FiguraMedida> };
const fig = (id: string) => FICHERO.figuras[id]!;
const AMBOS: EleccionInstrumentos = { fnirsi: true, brymen: true };
const SOLO_FNIRSI: EleccionInstrumentos = { fnirsi: true, brymen: false };
const SOLO_BRYMEN: EleccionInstrumentos = { fnirsi: false, brymen: true };

/** A user who presses «Hecho» at once (typing `valores` in order when a value is asked). */
function usuario(valores: number[] = []): InterfazUsuario & { pedidos: string[] } {
  const pedidos: string[] = [];
  return {
    pedidos,
    manual: async (p) => {
      pedidos.push(p.texto);
      return p.anotar ? { valor: valores.shift() } : {};
    },
  };
}

function receta(pasos: Paso[], requiere = { fnirsi: false, brymen: false }): Pick<FiguraMedida, 'receta' | 'requiere'> {
  return { receta: pasos, requiere };
}

// ------------------------------------------------------------------ the choice of instruments

test('elección: válida, elegir, unión sin pérdidas (conmutativa, asociativa, idempotente) y almacén registrado', () => {
  const ini = eleccionInicial();
  expect(eleccionValida(ini)).toBe(true);
  expect(ini.aparatos).toBe('ambos');
  expect(ini.elegido).toBe(false);
  expect(eleccionDe('fnirsi')).toEqual(SOLO_FNIRSI);
  expect(eleccionDe('brymen')).toEqual(SOLO_BRYMEN);
  expect(eleccionDe('ambos')).toEqual(AMBOS);
  const a = elegir(elegir(ini, 'fnirsi', 1000), 'ambos', 3000);
  const b = elegir(ini, 'brymen', 2000);
  const c = elegir(ini, 'fnirsi', 4000);
  for (const x of [a, b, c]) expect(eleccionValida(x)).toBe(true);
  expect(eleccionValida({ ...a, aparatos: 'otro' })).toBe(false);
  expect(eleccionValida({ ...a, cambios: [{ aparatos: 'ambos', t: -1 }] })).toBe(false);
  const ab = unirEleccion(a, b);
  // every change of both kept; the newest in force
  expect(ab.cambios.map((x) => x.aparatos)).toEqual(['fnirsi', 'brymen', 'ambos']);
  expect(ab.aparatos).toBe('ambos');
  expect(unirEleccion(b, a)).toEqual(ab);
  expect(unirEleccion(ab, ab)).toEqual(ab);
  expect(unirEleccion(unirEleccion(a, b), c)).toEqual(unirEleccion(a, unirEleccion(b, c)));
  expect(unirEleccion(ab, c).aparatos).toBe('fnirsi');
  // a tie in time: the same on both devices
  const x: EstadoEleccion = elegir(ini, 'brymen', 5000);
  const y: EstadoEleccion = elegir(ini, 'fnirsi', 5000);
  expect(unirEleccion(x, y)).toEqual(unirEleccion(y, x));
  // schema and the synchronised store
  expect(ESQUEMAS[CLAVE_ELECCION]).toBe(1);
  const registro = readFileSync(path.join(AQUI, '..', 'src', 'lib', 'sincronizacion', 'registro.svelte.ts'), 'utf8');
  expect(registro).toContain('clave: CLAVE_ELECCION');
  expect(registro).toContain('unir: (a, b) => unirEleccion(');
});

// ------------------------------------------------------------------ the plan

test('plan: «no se puede con este banco» por «requiere», pasos a mano y el multímetro del FNIRSI en lugar del Brymen', () => {
  const comp = fig('prueba.fnirsi-frente-brymen');
  expect(planificar(comp, AMBOS).realizable).toBe(true);
  const sinB = planificar(comp, SOLO_FNIRSI);
  expect(sinB.realizable).toBe(false);
  expect(sinB.motivo).toContain('No se puede con este banco');
  expect(sinB.motivo).toContain('el Brymen BM869s');
  expect(sinB.motivo).toContain('referencia');
  const sinF = planificar(comp, SOLO_BRYMEN);
  expect(sinF.realizable).toBe(false);
  expect(sinF.motivo).toContain('el FNIRSI 2C53T');
  expect(planificar(comp, { fnirsi: false, brymen: false }).motivo).toContain('ningún instrumento');
  expect(planificar(fig('prueba.sin-receta'), AMBOS).motivo).toBe('Para la prueba: esta figura no tiene receta.');

  // the filter (requires the FNIRSI, not the Brymen) with only the FNIRSI: its multimeter takes the Brymen's V AC
  const filtro = planificar(fig('prueba.filtro'), SOLO_FNIRSI);
  expect(filtro.realizable).toBe(true);
  const planos = JSON.stringify(filtro.pasos.map((p) => p.interiores ?? p.paso));
  expect(planos).not.toContain('"instrumento":"brymen"');
  // the set-up with the FNIRSI's own probes, once, before the first measurement moved to it
  expect(filtro.pasos[1]!.paso).toEqual({ accion: 'manual', texto: MONTAJE_SIN_BRYMEN });
  expect(MONTAJE_SIN_BRYMEN).toContain('pinza roja del generador a la punta roja del FNIRSI; pinza negra del generador a la punta negra (COM) del FNIRSI');
  expect(filtro.pasos[2]!.paso).toEqual({ accion: 'modo', instrumento: 'fnirsi', modo: 'multimetro' });
  expect(filtro.pasos[2]!.sustituye).toContain('multímetro del FNIRSI');
  const interiores = filtro.pasos[3]!.interiores!;
  expect(interiores.map((p) => p.paso.accion)).toEqual(['esperar', 'modo', 'medir']);
  expect(interiores[2]!.paso).toMatchObject({ instrumento: 'fnirsi', magnitud: 'V AC' });
  // the generator and the multimeter are the same instrument: what the owner saw on his unit is said
  expect(filtro.cambios).toContain(GENERADOR_EN_MULTIMETRO);
  expect(GENERADOR_EN_MULTIMETRO).toContain('El dueño vio en su aparato (3-dic-2026)');
  expect(filtro.total).toBe(3 + 5 * (1 + 3));
  // with both, the Brymen measures (the recipe's) and nothing is said about it
  const filtro2 = planificar(fig('prueba.filtro'), AMBOS);
  expect(filtro2.cambios).toEqual([]);
  expect(filtro2.total).toBe(2 + 5 * (1 + 2));

  // a point with only the Brymen: the generator at 447 Hz is the user's, the frequency the asked one
  const punto = planificar(fig('prueba.punto'), SOLO_BRYMEN);
  expect(punto.realizable).toBe(true);
  expect(punto.pasos[1]!.manual?.texto).toContain('447 Hz');
  expect(punto.cambios.join(' ')).toContain('la pedida, no la medida');

  // a measurement of the FNIRSI's oscilloscope with only the Brymen: typed by the user
  const osc = planificar(receta([{ accion: 'medir', instrumento: 'fnirsi', magnitud: 'Vpp', a: 'y', lecturas: 3 }]), SOLO_BRYMEN);
  expect(osc.pasos[0]!.manual?.anotar).toEqual({ a: 'y', magnitud: 'Vpp' });
  expect(osc.pasos[0]!.manual?.texto).toContain('escrita a mano');
  // a capacitance of the Brymen with only the FNIRSI: its multimeter does not take F → typed
  const cap = planificar(receta([{ accion: 'medir', instrumento: 'brymen', magnitud: 'F', a: 'y', lecturas: 1 }]), SOLO_FNIRSI);
  expect(cap.pasos[0]!.manual?.anotar).toEqual({ a: 'y', magnitud: 'F' });
});

test('plan: con los dos, elegir quién mide cada medida («cualquiera» y las del Brymen)', () => {
  const r: Paso[] = [
    { accion: 'medir', instrumento: 'brymen', magnitud: 'V AC', a: 'a', lecturas: 2 },
    { accion: 'barrer', variable: 'frecuencia_hz', valores: [100, 200], pasos: [{ accion: 'medir', instrumento: 'cualquiera', magnitud: 'V DC', a: 'b', lecturas: 2 }] },
    { accion: 'medir', instrumento: 'fnirsi', magnitud: 'Vpp', a: 'c', lecturas: 2 },
    { accion: 'medir', instrumento: 'brymen', magnitud: 'F', a: 'd', lecturas: 2 },
  ];
  const el = medidasElegibles(r, AMBOS);
  expect(el.map((x) => [x.clave, x.recomendado])).toEqual([
    ['1', 'brymen'],
    ['2.1', 'brymen'],
  ]);
  expect(medidasElegibles(r, SOLO_FNIRSI)).toEqual([]);
  const p = planificar(receta(r), AMBOS, { '2.1': 'fnirsi' });
  const inter = p.pasos[1]!.interiores!;
  expect(inter.map((x) => x.paso.accion)).toEqual(['modo', 'medir']);
  expect(inter[1]!.paso).toMatchObject({ instrumento: 'fnirsi' });
  expect(p.pasos[0]!.paso).toMatchObject({ instrumento: 'brymen' });
  expect(p.cambios.join(' ')).toContain('lo mide el multímetro del FNIRSI');
  expect(p.cambios).toContain(GENERADOR_EN_MULTIMETRO);
  // with the Brymen in the bench no set-up is asked for
  expect(JSON.stringify(p.pasos)).not.toContain(MONTAJE_SIN_BRYMEN);
  // a choice that is not possible is ignored (the FNIRSI does not take F)
  const q = planificar(receta(r), AMBOS, { '4': 'fnirsi' });
  expect(q.pasos[q.pasos.length - 1]!.paso).toMatchObject({ instrumento: 'brymen', magnitud: 'F' });
});

test('plan: errores de la receta y valores del barrido', () => {
  expect(erroresReceta([{ accion: 'barrer', variable: 'frecuencia_hz', valores: [100], pasos: [{ accion: 'generador', frecuencia_hz: 50 }] }]).join(' ')).toContain('no va un paso «generador»');
  expect(erroresReceta([{ accion: 'barrer', variable: 'frecuencia_hz', valores: [100], pasos: [{ accion: 'barrer', variable: 'frecuencia_hz', valores: [1], pasos: [] }] }]).join(' ')).toContain('no se anida');
  expect(erroresReceta([{ accion: 'onda', tabla: 'zigzag' }]).join(' ')).toContain('no tiene la tabla «zigzag»');
  expect(erroresReceta([{ accion: 'onda', tabla: 'plana' }]).join(' ')).toContain('lleva sus voltios');
  expect(erroresReceta([{ accion: 'onda', tabla: 'seno', parte: 2 }]).join(' ')).toContain('«parte»');
  expect(erroresReceta([{ accion: 'generador', frecuencia_hz: 60000 }]).join(' ')).toContain('de 1 a 50 000 Hz');
  expect(erroresReceta([{ accion: 'medir', instrumento: 'brymen', magnitud: 'Vpp', a: 'y', lecturas: 3 }]).join(' ')).toContain('no mide «Vpp»');
  expect(erroresReceta([{ accion: 'barrer', variable: 'voltios', valores: [1], pasos: [{ accion: 'esperar', s: 1 }] }]).join(' ')).toContain('necesita un paso «onda»');
  expect(erroresReceta([{ accion: 'barrer', variable: 'voltios', valores: [1, 2], pasos: [{ accion: 'onda', tabla: 'plana' }] }])).toEqual([]);
  expect(erroresReceta([{ accion: 'volar' }])[0]).toContain('acción desconocida');
  for (const f of Object.values(FICHERO.figuras)) if (f.receta) expect(erroresReceta(f.receta)).toEqual([]);
  expect(valoresBarrido({ accion: 'barrer', variable: 'frecuencia_hz', desde: 100, hasta: 10000, puntos: 5, escala: 'log', pasos: [] })).toEqual([100, 316, 1000, 3162, 10000]);
  expect(valoresBarrido({ accion: 'barrer', variable: 'frecuencia_hz', valores: [0, 1, 1.2, 447.4, 447, 60000], pasos: [] })).toEqual([1, 447]);
  expect(valoresBarrido({ accion: 'barrer', variable: 'tabla', valores: ['seno', 'zigzag', 'cuadrada'], pasos: [] })).toEqual(['seno', 'cuadrada']);
});

// ------------------------------------------------------------------ the executor on the simulated bench

test('ejecutor: barrido con la frecuencia real del divisor, medianas y dispersión, cálculo e identidad', async () => {
  // a first-order low-pass at 2 kHz between the generator and both meters
  const sim = new BancoSimulado({ respuesta: (f) => 1 / Math.sqrt(1 + (f / 2000) ** 2), funcionBrymen: 'V DC', modo: 3, funcionFnirsi: 'vac' });
  const u = usuario();
  const progresos: ProgresoReceta[] = [];
  const ej = new EjecutorReceta(fig('prueba.fnirsi-frente-brymen'), { backend: sim, interfaz: u, eleccion: AMBOS, alProgreso: (p) => progresos.push(p) });
  expect(ej.progreso.fase).toBe('preparada');
  const r = await ej.ejecutar();
  expect(r.error).toBe('');
  expect(r.fase).toBe('terminada');
  expect(u.pedidos).toHaveLength(1);
  // the instruments were asked for their mode and function, and the frequencies through order 0x05
  expect(sim.pedidos).toEqual(['fnirsi:multimetro', 'brymen:V AC']);
  expect(sim.frecuencias).toEqual([100, 447, 1000, 4116]);
  expect(sim.ondas).toHaveLength(1);
  // x is the REAL frequency of the divider (447 → 447,09; 4116 → 4123,71), said so
  const xs = r.series.brymen!.puntos.map((p) => p.x);
  expect(xs[1]).toBeCloseTo(frecuenciaReal(2683, 1), 6);
  expect(xs[1]).toBeCloseTo(447.09, 2);
  expect(xs[3]).toBeCloseTo(4123.71, 2);
  expect(r.series.brymen!.puntos.every((p) => p.origenX === 'real')).toBe(true);
  expect(r.frecuencias.map((f) => f.pedida)).toEqual([100, 447, 1000, 4116]);
  // medians and spreads of 3 stable readings
  for (const s of [r.series.brymen!, r.series.fnirsi!]) {
    expect(s.puntos).toHaveLength(4);
    for (const p of s.puntos) {
      expect(p.n).toBe(3);
      expect(p.estable).toBe(true);
      expect(p.mediana).toBe(mediana(p.lecturas));
      expect(p.dispersion).toBeCloseTo(Math.max(...p.lecturas) - Math.min(...p.lecturas), 12);
      // (3.0, app30d) the display scale the readings kept were read on (the simulated meters' real decoders)
      expect(p.escala).toMatch(/^m?V\/[0-6]$/);
    }
  }
  // the calculation has no display of its own
  expect(r.series.y!.puntos.every((p) => p.escala === undefined)).toBe(true);
  expect(r.series.brymen!.origen).toBe('brymen');
  expect(r.series.fnirsi!.origen).toBe('fnirsi');
  expect(r.series.brymen!.unidad).toBe('V');
  // the low-pass is seen by both; the calculation is (FNIRSI − Brymen)/Brymen in %
  const bm = r.series.brymen!.puntos.map((p) => p.mediana!);
  expect(bm[3]!).toBeLessThan(bm[0]! * 0.6);
  const y = r.series.y!;
  expect(y.unidad).toBe('%');
  expect(y.origen).toBe('calculo');
  y.puntos.forEach((p, k) => {
    const a = r.series.fnirsi!.puntos[k]!.mediana!;
    const b = r.series.brymen!.puntos[k]!.mediana!;
    expect(p.mediana).toBeCloseTo(((a - b) / b) * 100, 9);
    expect(p.x).toBe(xs[k]);
    expect(p.dispersion).not.toBeNull();
  });
  // the FNIRSI's own AC band (the simulated meter's, 3 kHz) makes it read lower at 4 kHz than at 100 Hz
  expect(y.puntos[3]!.mediana!).toBeLessThan(y.puntos[0]!.mediana! - 5);
  // identity and progress
  expect(r.identidad).toEqual({ fnirsi: { nombre: '2C53T stock-link (simulado)', parche: 8, protocolo: 1 }, brymen: { nombre: 'BU-86X (simulado)' }, simulado: true });
  expect(progresos.at(-1)!.fase).toBe('terminada');
  expect(progresos.at(-1)!.hecho).toBe(ej.plan.total);
  expect(progresos.some((p) => p.fase === 'esperando-usuario')).toBe(true);
  expect(progresos.some((p) => p.punto?.de === 4)).toBe(true);
});

/** A FNIRSI multimeter reading in V with `texto` on its display (the fields valorFnirsiMultimetro looks at). */
function lecturaFnirsi(pantalla: Partial<PantallaReal>, o: Partial<LecturaFnirsi> = {}): LecturaFnirsi {
  const p: PantallaReal = { texto: '1.234', valor: 1.234, unidad: 'V', prefijo: '', ac: false, dc: true, ol: false, decimales: 3, ...pantalla };
  return {
    pantalla: p,
    funcion: p.ac ? 'vac' : 'vdc',
    esperando: false,
    continuidad: false,
    fiable: true,
    motivo: '',
    hold: false,
    frecuencia: null,
    tick: 0,
    menu: { entrada: 1, funcion: p.ac ? 2 : 1, variante: 0 },
    crudo: '',
    ...o,
  };
}

test('escala de la pantalla (app30d): cada lectura lleva la unidad con su prefijo y los decimales; sin pantalla, ninguna', () => {
  // the Brymen: the main display, and the secondary for Hz
  const b = valorBrymen(decodificar(construirPaquete({ principal: '1.0000', unidad: 'V', ac: true })), 'V AC');
  expect(b).toMatchObject({ valor: 1, aviso: '', escala: 'V/4' });
  const mv = valorBrymen(decodificar(construirPaquete({ principal: '48.71', unidad: 'mV', dc: true })), 'V DC');
  expect(mv.valor).toBeCloseTo(0.04871, 12);
  expect(mv).toMatchObject({ escala: 'mV/2' });
  const hz = valorBrymen(decodificar(construirPaquete({ principal: '1.0000', unidad: 'V', ac: true, secundaria: '447.1', unidadSecundaria: 'Hz' })), 'Hz');
  expect(hz).toMatchObject({ valor: 447.1, aviso: '', escala: 'Hz/1' });
  // a stop gives no value and no scale
  expect('escala' in valorBrymen(decodificar(construirPaquete({ principal: '1.0000', unidad: 'V', dc: true, hold: true })), 'V DC')).toBe(false);
  // the FNIRSI's multimeter: its display; its frame's frequency has no display scale
  expect(valorFnirsiMultimetro(lecturaFnirsi({}), 'V DC')).toEqual({ valor: 1.234, cuenta: 0.001, aviso: '', escala: 'V/3' });
  expect(valorFnirsiMultimetro(lecturaFnirsi({ texto: '512.3', valor: 0.5123, prefijo: 'm', decimales: 1, ac: true, dc: false }), 'V AC')).toMatchObject({ escala: 'mV/1' });
  const f = valorFnirsiMultimetro(lecturaFnirsi({ ac: true, dc: false }, { frecuencia: 1000 }), 'Hz');
  expect(f).toEqual({ valor: 1000, cuenta: 1, aviso: '' });
  // the oscilloscope's trace: none either
  expect('escala' in valorFnirsiTraza(null, 'Vpp', 1)).toBe(false);
  // the same format as the profile's key (perfil30 rangoDe); a display without a unit has none
  const p: PantallaReal = { texto: '4.8712', valor: 4.8712, unidad: 'V', prefijo: '', ac: false, dc: true, ol: false, decimales: 4 };
  expect(escalaPantalla(p)).toBe(rangoDe('V', 4));
  expect(escalaPantalla({ ...p, unidad: '' as never })).toBe('');
  // the scale of a point: the one all its readings kept share, else none
  expect(escalaComun(['V/3', 'V/3', 'V/3'])).toBe('V/3');
  expect(escalaComun(['V/3', 'V/4', 'V/4'])).toBe('');
  expect(escalaComun(['', 'V/3'])).toBe('');
  expect(escalaComun([])).toBe('');
});

test('ejecutor: barrido de tablas planas (x = la variable) con «cualquiera» y solo el FNIRSI', async () => {
  const sim = new BancoSimulado({ funcionFnirsi: 'vdc' });
  const r = await new EjecutorReceta(fig('prueba.continua'), { backend: sim, interfaz: usuario(), eleccion: SOLO_FNIRSI }).ejecutar();
  expect(r.error).toBe('');
  const y = r.series.y!;
  expect(y.origen).toBe('fnirsi');
  expect(y.puntos.map((p) => [p.x, p.origenX])).toEqual([
    [0.5, 'variable'],
    [1, 'variable'],
    [2, 'variable'],
  ]);
  // the simulated generator follows the same line the tables were made with: the level within a few mV
  y.puntos.forEach((p) => expect(Math.abs(p.mediana! - p.x)).toBeLessThan(0.005));
  expect(r.avisos.join(' ')).toContain('recta del generador del banco simulado');
  expect(sim.ondas).toHaveLength(3);
  expect(new Set(sim.ondas[0])).toEqual(new Set([sim.ondas[0]![0]]));
  // a level the generator does not reach stops the run and says why
  const alto = await new EjecutorReceta(receta([{ accion: 'onda', tabla: 'plana', voltios: 9 }]), { backend: new BancoSimulado(), interfaz: usuario(), eleccion: AMBOS }).ejecutar();
  expect(alto.fase).toBe('error');
  expect(alto.error).toContain('no llega a 9 V');
  // the tables with a parameter, as 2.4 builds them
  expect(muestrasDeOnda({ accion: 'onda', tabla: 'pulso', ancho: 1 }, null, null).filter((x) => x > 0)).toHaveLength(1);
  expect(Math.max(...muestrasDeOnda({ accion: 'onda', tabla: 'seno', parte: 0.4 }, null, null))).toBe(Math.round(2047 + 2047 * 0.4));
});

test('ejecutor: el osciloscopio del FNIRSI (Vpp, Vrms y Hz de su traza)', async () => {
  const sim = new BancoSimulado({ modo: 1 });
  const r = await new EjecutorReceta(
    receta([
      { accion: 'onda', tabla: 'seno' },
      { accion: 'generador', frecuencia_hz: 1000 },
      { accion: 'modo', instrumento: 'fnirsi', modo: 'osciloscopio' },
      { accion: 'medir', instrumento: 'fnirsi', magnitud: 'Vpp', a: 'pp', lecturas: 3 },
      { accion: 'medir', instrumento: 'fnirsi', magnitud: 'Vrms', a: 'rms', lecturas: 3 },
      { accion: 'medir', instrumento: 'fnirsi', magnitud: 'Hz', a: 'f', lecturas: 3 },
    ]),
    { backend: sim, interfaz: usuario(), eleccion: AMBOS },
  ).ejecutar();
  expect(r.error).toBe('');
  const pp = r.series.pp!.puntos[0]!.mediana!;
  const rms = r.series.rms!.puntos[0]!.mediana!;
  // a full-scale sine of the simulated line: about 3,3 V peak to peak; its AC rms (about the mean) ≈ pp / 2√2
  expect(pp).toBeGreaterThan(3.0);
  expect(pp).toBeLessThan(3.6);
  expect(rms / (pp / (2 * Math.SQRT2))).toBeGreaterThan(0.95);
  expect(rms / (pp / (2 * Math.SQRT2))).toBeLessThan(1.05);
  expect(r.series.f!.puntos[0]!.mediana!).toBeGreaterThan(990);
  expect(r.series.f!.puntos[0]!.mediana!).toBeLessThan(1010);
  expect(r.series.pp!.puntos[0]!.x).toBe(1000);
});

test('ejecutor: la guarda de seguridad para la medida hasta que el Brymen deja la corriente', async () => {
  const sim = new BancoSimulado({ funcionBrymen: 'A DC', obediente: null });
  const progresos: ProgresoReceta[] = [];
  const ej = new EjecutorReceta(receta([{ accion: 'medir', instrumento: 'brymen', magnitud: 'V DC', a: 'y', lecturas: 3 }]), {
    backend: sim,
    interfaz: usuario(),
    eleccion: AMBOS,
    alProgreso: (p) => progresos.push({ ...p }),
  });
  sim.en(5000, () => (sim.funcionBrymen = 'V DC'));
  const r = await ej.ejecutar();
  expect(r.fase).toBe('terminada');
  const altos = progresos.filter((p) => p.aviso.startsWith('Alto:'));
  expect(altos.length).toBeGreaterThan(0);
  expect(altos[0]!.aviso).toContain('está en corriente y esta medida es de tensión');
  // nothing was taken while in current: every reading kept is a voltage after the change
  const p = r.series.y!.puntos[0]!;
  expect(p.n).toBe(3);
  expect(p.mediana!).toBeGreaterThan(1);
  // the step «brymen» says the stop too while it waits for the function
  const sim2 = new BancoSimulado({ funcionBrymen: 'A AC', obediente: null });
  const pr2: string[] = [];
  const ej2 = new EjecutorReceta(receta([{ accion: 'brymen', funcion: 'V AC' }]), { backend: sim2, interfaz: usuario(), eleccion: AMBOS, alProgreso: (q) => pr2.push(q.aviso) });
  sim2.en(3000, () => (sim2.funcionBrymen = 'V AC'));
  expect((await ej2.ejecutar()).fase).toBe('terminada');
  expect(pr2.some((x) => x.startsWith('Alto:'))).toBe(true);
  // and the readings' guard itself
  expect(valorBrymen(decodificar(construirPaquete({ principal: '12.50', unidad: 'mA', dc: true })), 'V DC').aviso).toMatch(/^Alto:/);
  expect(valorBrymen(decodificar(construirPaquete({ principal: '1.0000', unidad: 'V', dc: true, hold: true })), 'V DC').aviso).toContain('HOLD');
  expect(valorBrymen(decodificar(construirPaquete({ principal: '1.0000', unidad: 'V', dc: true, rel: true })), 'V DC').aviso).toContain('REL');
  expect(valorBrymen(decodificar(construirPaquete({ principal: '1.0000', unidad: 'V', dc: true, crest: true })), 'V DC').aviso).toContain('CREST');
  expect(valorBrymen(decodificar(construirPaquete({ principal: '1.0000', unidad: 'V', ac: true })), 'V DC').aviso).toContain('Ponga su Brymen en V DC');
  const v = valorBrymen(decodificar(construirPaquete({ principal: '1.0000', unidad: 'V', ac: true })), 'V AC');
  expect(v.valor).toBe(1);
  expect(v.cuenta).toBeCloseTo(1e-4, 12);
  expect(v.aviso).toBe('');
  expect(valorFnirsiMultimetro(null, 'V DC').aviso).toContain('no está enviando');
});

test('ejecutor: cancelar durante un paso manual y durante una espera; lo medido se conserva', async () => {
  // a manual step nobody answers
  const nunca: InterfazUsuario = { manual: () => new Promise(() => undefined) };
  const ej = new EjecutorReceta(receta([{ accion: 'medir', instrumento: 'brymen', magnitud: 'V DC', a: 'y', lecturas: 2 }, { accion: 'manual', texto: 'Cambie la resistencia.' }]), {
    backend: new BancoSimulado(),
    interfaz: nunca,
    eleccion: AMBOS,
    alProgreso: (p) => {
      if (p.fase === 'esperando-usuario') queueMicrotask(() => ej.cancelar());
    },
  });
  const r = await ej.ejecutar();
  expect(r.fase).toBe('cancelada');
  expect(ej.progreso.fase).toBe('cancelada');
  expect(r.series.y!.puntos).toHaveLength(1);
  // a long wait
  const sim = new BancoSimulado();
  const ej2 = new EjecutorReceta(receta([{ accion: 'esperar', s: 600 }, { accion: 'medir', instrumento: 'brymen', magnitud: 'V DC', a: 'y', lecturas: 2 }]), { backend: sim, interfaz: usuario(), eleccion: AMBOS });
  sim.en(2000, () => ej2.cancelar());
  const t0 = sim.t;
  const r2 = await ej2.ejecutar();
  expect(r2.fase).toBe('cancelada');
  expect(sim.t - t0).toBeLessThan(3000);
  expect(r2.series.y).toBeUndefined();
  // a recipe the bench cannot do is never started
  const r3 = await new EjecutorReceta(fig('prueba.fnirsi-frente-brymen'), { backend: new BancoSimulado(), interfaz: usuario(), eleccion: SOLO_BRYMEN }).ejecutar();
  expect(r3.fase).toBe('no-realizable');
  expect(r3.error).toContain('No se puede con este banco');
});

test('ejecutor: elección de instrumentos — solo el FNIRSI mide con su multímetro; solo el Brymen pide el generador a mano', async () => {
  // only the FNIRSI: the filter's Brymen measurement goes to the FNIRSI's multimeter (asked for, mode byte followed)
  const sim = new BancoSimulado({ brymen: false, modo: 3, funcionFnirsi: 'vac', respuesta: (f) => 1 / Math.sqrt(1 + (f / 1000) ** 2) });
  const r = await new EjecutorReceta(fig('prueba.filtro'), { backend: sim, interfaz: usuario(), eleccion: SOLO_FNIRSI }).ejecutar();
  expect(r.error).toBe('');
  expect(r.series.y!.origen).toBe('fnirsi');
  expect(r.series.y!.puntos).toHaveLength(5);
  expect(sim.pedidos.every((p) => p === 'fnirsi:multimetro')).toBe(true);
  // the multimeter's mode was asked once before the sweep and is not left: FREQ is sent in the multimeter
  expect(sim.frecuencias).toEqual([100, 316, 1000, 3162, 10000]);
  expect(r.avisos).toContain(GENERADOR_EN_MULTIMETRO);
  expect(r.identidad.brymen).toBeNull();
  const ys = r.series.y!.puntos.map((p) => p.mediana!);
  expect(ys[4]!).toBeLessThan(ys[0]! / 3);

  // only the Brymen: the generator at 447 Hz is set by the user; x is the asked frequency, marked so
  const u = usuario();
  const sim2 = new BancoSimulado({ fnirsi: false, funcionBrymen: 'V AC' });
  const r2 = await new EjecutorReceta(fig('prueba.punto'), { backend: sim2, interfaz: u, eleccion: SOLO_BRYMEN }).ejecutar();
  expect(r2.error).toBe('');
  expect(u.pedidos[1]).toContain('Ponga su generador de señales en 447 Hz');
  expect(r2.series.y!.puntos[0]!).toMatchObject({ x: 447, origenX: 'pedida', n: 3 });
  expect(r2.frecuencias).toEqual([{ pedida: 447, real: null }]);
  expect(sim2.frecuencias).toEqual([]);

  // a measurement of an instrument the bench does not use: the value the user types, marked as typed
  const u3 = usuario([0.512]);
  const r3 = await new EjecutorReceta(receta([{ accion: 'medir', instrumento: 'fnirsi', magnitud: 'Vpp', a: 'y', lecturas: 3 }]), { backend: new BancoSimulado(), interfaz: u3, eleccion: SOLO_BRYMEN }).ejecutar();
  expect(r3.series.y!).toMatchObject({ origen: 'manual', unidad: 'V' });
  expect(r3.series.y!.puntos[0]).toMatchObject({ mediana: 0.512, manual: true, n: 1 });
  // nothing typed: no value, nothing made up
  const r4 = await new EjecutorReceta(receta([{ accion: 'medir', instrumento: 'fnirsi', magnitud: 'Vpp', a: 'y', lecturas: 3 }]), { backend: new BancoSimulado(), interfaz: usuario([]), eleccion: SOLO_BRYMEN }).ejecutar();
  expect(r4.series.y!.puntos[0]).toMatchObject({ mediana: null, n: 0, manual: true });

  // a link without order 0x05 (patch 6): the frequency is set by the user on the FNIRSI's keys and said so
  const u5 = usuario();
  const r5 = await new EjecutorReceta(fig('prueba.punto'), { backend: new BancoSimulado({ parche: 6, funcionBrymen: 'V AC' }), interfaz: u5, eleccion: AMBOS }).ejecutar();
  expect(u5.pedidos.join(' ')).toContain('Ponga el generador del FNIRSI en 447 Hz con sus teclas');
  expect(r5.avisos.join(' ')).toContain('hace falta el parche 7');
  expect(r5.series.y!.puntos[0]!.origenX).toBe('pedida');
});

test('ejecutor: «USB Wave» sin seleccionar se pide a mano; una lectura que no se asienta queda marcada', async () => {
  const sim = new BancoSimulado({ usbSeleccionada: false });
  const u: InterfazUsuario & { pedidos: string[] } = {
    pedidos: [],
    manual: async (p) => {
      u.pedidos.push(p.texto);
      sim.usbSeleccionada = true;
      return {};
    },
  };
  const r = await new EjecutorReceta(receta([{ accion: 'onda', tabla: 'cuadrada' }]), { backend: sim, interfaz: u, eleccion: AMBOS }).ejecutar();
  expect(r.fase).toBe('terminada');
  expect(u.pedidos[0]).toContain('«USB Wave» (la n.º 18 de su menú)');
  expect(sim.ondas).toHaveLength(2);

  // readings that keep drifting: kept with the last N, not stable, said so
  const sim2 = new BancoSimulado({ asentar: 10 });
  const r2 = await new EjecutorReceta(receta([{ accion: 'generador', frecuencia_hz: 50 }, { accion: 'medir', instrumento: 'brymen', magnitud: 'V DC', a: 'y', lecturas: 4 }]), {
    backend: sim2,
    interfaz: usuario(),
    eleccion: AMBOS,
    limiteMedida: 5,
  }).ejecutar();
  expect(r2.fase).toBe('terminada');
  expect(r2.series.y!.puntos[0]).toMatchObject({ estable: false, n: 4 });
  expect(r2.avisos.join(' ')).toContain('marcado como inestable');
});

// ------------------------------------------------------------------ the file

test('figuras: el fichero de prueba se lee, los campos de más se ignoran y lo que no vale se descarta', () => {
  const l = leerFiguras(FICHERO);
  expect(l.figuras.map(([id]) => id).sort()).toEqual(['prueba.continua', 'prueba.filtro', 'prueba.fnirsi-frente-brymen', 'prueba.punto', 'prueba.sin-receta']);
  expect(l.descartadas).toEqual([]);
  expect(l.errores).toEqual({});
  const malo = { formato: 'epa-figuras-medidas-1', figuras: { a: { ...fig('prueba.punto'), ejes: { x: { magnitud: 'f', unidad: 'Hz', escala: 'rara' } } }, b: { ...fig('prueba.punto'), receta: [{ accion: 'volar' }] } } };
  const m = leerFiguras(malo);
  expect(m.descartadas.map((d) => d.id)).toEqual(['a']);
  expect(m.errores.b![0]).toContain('acción desconocida');
  expect(leerFiguras({ formato: 'otro', figuras: {} }).figuras).toEqual([]);
  expect(leerFiguras(null).figuras).toEqual([]);
});

test('figuras: el fichero de la app (si ya está) se lee entero y sus recetas no tienen errores', () => {
  const ruta = path.join(AQUI, '..', 'public', 'libro', 'figuras-medidas.json');
  let d: unknown;
  try {
    d = JSON.parse(readFileSync(ruta, 'utf8'));
  } catch {
    test.skip(true, 'todavía no hay web/public/libro/figuras-medidas.json');
    return;
  }
  const l = leerFiguras(d);
  expect(l.figuras.length).toBeGreaterThan(0);
  expect(l.descartadas).toEqual([]);
  expect(l.errores).toEqual({});
  // every recipe plans with both instruments, or says why not
  for (const [, f] of l.figuras) {
    const p = planificar(f, AMBOS);
    if (f.receta) expect(p.realizable, p.motivo).toBe(true);
    else expect(p.motivo.length).toBeGreaterThan(0);
  }
});

test('ejecutor: FREQ con la salida detenida solo guarda el número (byte 13 = 0) y se pide arrancarla; 0 Hz del FNIRSI bajo 1 V', async () => {
  // the output off: the reply says so, nothing plays; the user is asked to start it, then the frequency is set again
  const sim = new BancoSimulado({ salidaGenerador: false, funcionBrymen: 'V AC' });
  const pedidos: string[] = [];
  const u: InterfazUsuario = {
    manual: async (p) => {
      pedidos.push(p.texto);
      sim.salidaGenerador = true;
      return {};
    },
  };
  const r = await new EjecutorReceta(receta([{ accion: 'generador', frecuencia_hz: 1694 }, { accion: 'medir', instrumento: 'brymen', magnitud: 'V AC', a: 'y', lecturas: 2 }]), { backend: sim, interfaz: u, eleccion: AMBOS }).ejecutar();
  expect(r.error).toBe('');
  expect(pedidos[0]).toContain(SALIDA_DETENIDA);
  expect(SALIDA_DETENIDA).toContain('solo ha guardado la frecuencia y no suena nada');
  expect(sim.frecuencias).toEqual([1694, 1694]);
  // what plays: 240 MHz / ((divisor + 1)·(period + 1)·100): 1694 → 1694,92
  expect(r.series.y!.puntos[0]!.x).toBeCloseTo(1694.92, 2);
  // never started: the run stops and says why
  const nunca = new BancoSimulado({ salidaGenerador: false });
  const r2 = await new EjecutorReceta(receta([{ accion: 'generador', frecuencia_hz: 400 }]), { backend: nunca, interfaz: usuario(), eleccion: AMBOS }).ejecutar();
  expect(r2.fase).toBe('error');
  expect(r2.error).toBe(SALIDA_DETENIDA);
  expect(nunca.frecuencias).toEqual([400, 400, 400]);

  // FREQ and the table with the FNIRSI in its multimeter, its probes on the generator (FNIRSI only): a reading over
  // 1 V carries the frequency; under it the frame says 0 Hz, which is explained and never taken as a measured 0 Hz
  const alto = new BancoSimulado({ brymen: false, modo: 1, funcionFnirsi: 'vac' });
  const r3 = await new EjecutorReceta(
    receta([{ accion: 'onda', tabla: 'seno' }, { accion: 'generador', frecuencia_hz: 400 }, { accion: 'medir', instrumento: 'fnirsi', magnitud: 'Hz', a: 'f', lecturas: 2 }]),
    { backend: alto, interfaz: usuario(), eleccion: SOLO_FNIRSI },
  ).ejecutar();
  expect(r3.error).toBe('');
  expect(r3.series.f!.puntos[0]!.mediana).toBe(400);
  expect(alto.modoNumero).toBe(1);
  const bajo = new BancoSimulado({ brymen: false, modo: 1, funcionFnirsi: 'vac', respuesta: () => 0.5 });
  const avisos: string[] = [];
  const ej = new EjecutorReceta(receta([{ accion: 'generador', frecuencia_hz: 2640 }, { accion: 'medir', instrumento: 'fnirsi', magnitud: 'Hz', a: 'f', lecturas: 2 }]), {
    backend: bajo,
    interfaz: usuario(),
    eleccion: SOLO_FNIRSI,
    alProgreso: (p) => avisos.push(p.aviso),
  });
  bajo.en(4000, () => ej.cancelar());
  const r4 = await ej.ejecutar();
  expect(r4.fase).toBe('cancelada');
  expect(r4.series.f).toBeUndefined();
  expect(avisos.some((a) => a.startsWith('El FNIRSI da 0 Hz en su trama de alterna'))).toBe(true);
  expect(textoCeroHz(0.9611)).toContain('0,9611 V');
  // a frequency of the Brymen is not moved to the FNIRSI's frame: with only the FNIRSI the user types it
  const hz = planificar(receta([{ accion: 'medir', instrumento: 'brymen', magnitud: 'Hz', a: 'x', lecturas: 2 }]), SOLO_FNIRSI);
  expect(hz.pasos[0]!.manual?.anotar).toEqual({ a: 'x', magnitud: 'Hz' });
});

// ------------------------------------------------------------------ the state strip and the practices

test('franja de estado: lo que se sabe de cada aparato, y lo que no se sabe dicho así', async () => {
  const { estadoBrymen, estadoFnirsi, funcionBrymen } = await import('../src/lib/banco30/estado.ts');
  const { practicaPosible } = await import('../src/lib/banco30/practicas.ts');
  // the Brymen: function and range by its display, its flags, its reading
  const l = decodificar(construirPaquete({ principal: '1.0536', unidad: 'V', ac: true, auto: true, hold: true, secundaria: '400.0', unidadSecundaria: 'Hz' }));
  expect(funcionBrymen(l)).toBe('V AC');
  const b = estadoBrymen({ disponible: true, estado: 'conectado', mensaje: '', nombre: 'BU-86X', lectura: l, vigente: true }, true);
  const linea = (t: { lineas: { id: string; valor: string; desconocido?: boolean }[] }, id: string) => t.lineas.find((x) => x.id === id);
  expect(b.lectura).toBe('1,0536 V ∿');
  expect(linea(b, 'rango')!.valor).toContain('automático (AUTO)');
  expect(linea(b, 'rango')!.valor).toContain('100 µV');
  expect(linea(b, 'indicadores')!.valor).toBe('AUTO · HOLD');
  expect(linea(b, 'secundaria')!.valor).toContain('400');
  expect(b.vivo).toBe(false);
  expect(b.aviso).toContain('HOLD');
  expect(estadoBrymen({ disponible: true, estado: 'conectado', mensaje: '', nombre: '', lectura: l, vigente: true }, false).situacion).toBe('no-usado');
  expect(estadoBrymen({ disponible: false, estado: 'desconectado', mensaje: '', nombre: '', lectura: null, vigente: false }, true).estado).toContain('no puede leer');

  // the FNIRSI: link, mode, multimeter; the generator only from the status stream and the answer to FREQ
  const sim = new BancoSimulado({ funcionFnirsi: 'vac' });
  await sim.fijarFrecuencia(1694);
  const e = sim.fnirsi()!;
  const info = { parche: 8, protocolo: 1, entradaUsb: 17, entradasMenu: 5, estadoEnFlujo: true, frecuenciaUsb: true, ondasAMedida: true, mantenerEnlace: true };
  const vista = {
    disponible: true,
    estado: 'conectado' as const,
    mensaje: '',
    nombre: '2C53T stock-link',
    info,
    mantiene: true,
    modo: e.modo,
    modoNumero: e.modoNumero,
    multimetro: e.lectura,
    trazas: e.trazas,
    generador: e.generador,
    frecuenciaFijada: e.frecuenciaFijada,
    enMarcha: null,
  };
  const f = estadoFnirsi(vista, true);
  expect(linea(f, 'enlace')!.valor).toContain('parche 8, protocolo 1; mantenido');
  expect(linea(f, 'modo')!.valor).toBe('Está en el multímetro (octeto de modo 1).');
  expect(linea(f, 'multimetro')!.valor).toBe('Tensión alterna');
  expect(linea(f, 'frecuencia-real')!.valor).toContain('1694,92 Hz');
  expect(linea(f, 'salida')!.valor).toContain('encendida');
  expect(linea(f, 'forma')!.valor).toContain('la tabla a medida');
  expect(linea(f, 'amplitud')!.valor).toContain('solo se cambia en el aparato');
  expect(f.lectura).toMatch(/V ∿$/);
  // without the status stream and without a frequency set from the app: unknown, and why
  const g = estadoFnirsi({ ...vista, info: { ...info, estadoEnFlujo: false }, generador: null, frecuenciaFijada: null }, true);
  for (const id of ['forma', 'frecuencia-puesta', 'frecuencia-real', 'salida']) expect(linea(g, id)!.desconocido).toBe(true);
  expect(linea(g, 'forma')!.valor).toContain('parche 3');
  // the setting changed with the keys after FREQ: the real frequency is not known any more
  const h = estadoFnirsi({ ...vista, generador: { ...e.generador!, frecuencia: 2000 } }, true);
  expect(linea(h, 'frecuencia-real')!.desconocido).toBe(true);
  // FREQ with the output off: only the number was stored
  const k = estadoFnirsi({ ...vista, frecuenciaFijada: { ...e.frecuenciaFijada!, salida: false } }, true);
  expect(linea(k, 'salida')!.valor).toContain('solo se guardó el número y no suena nada');
  // 0 Hz under 1 V is explained, not shown as a measured frequency
  const bajo = new BancoSimulado({ funcionFnirsi: 'vac', respuesta: () => 0.5 }).fnirsi()!;
  expect(bajo.lectura!.frecuencia).toBe(0);
  const z = estadoFnirsi({ ...vista, multimetro: bajo.lectura }, true);
  expect(linea(z, 'frecuencia-multimetro')!.valor).toContain('por debajo de 1 V');
  expect(linea(z, 'frecuencia-multimetro')!.desconocido).toBe(true);
  expect(estadoFnirsi(vista, false).situacion).toBe('no-usado');

  // the practices of appendix M with the user's bench
  const req = [
    { aparato: 'fnirsi-generador' as const, texto: '' },
    { aparato: 'brymen' as const, texto: '' },
  ];
  expect(practicaPosible(req, AMBOS).posible).toBe(true);
  expect(practicaPosible(req, SOLO_FNIRSI).texto).toContain('No se puede con este banco: esta práctica usa el Brymen BM869s y su banco usa solo el FNIRSI');
  expect(practicaPosible([{ aparato: 'brymen', texto: '' }], SOLO_BRYMEN).posible).toBe(true);
});
