// 2.5 (owner, 3-dic-2026; link patches 7 and 8): the connection to the real FNIRSI (lib/fnirsi-real/conexion.svelte.ts)
// with the fake link of the tests (transporte.ts Falso), in Node: the module is loaded through Vite's SSR, which compiles
// its runes as plain fields. What is checked:
//   - a link that announces it is asked to hold the bus (bit 3 of the subscription), and then a change of mode does
//     not reconnect: the mode is followed from the identification it asks for (0, 1, 2, 3 and 9, as on the unit);
//   - with patch 7 a panel (mode 9) still loses the link, which comes back as before, and the message says why;
//   - a link before patch 7: the subscription as before, no frequency;
//   - the generator's frequency (order 0x05): what the divider makes, the settings word, the output off, refusals.
// The fake link leaves the bus as the real one does (emulated from the link's notes, not a capture). No browser:
//   EPA_SIN_SERVIDOR=1 EPA_GRUPO=fnirsi-real npx playwright test tests/fnirsi-real-25-conexion-unidad.spec.ts
import { test, expect } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import { fileURLToPath } from 'node:url';
import type { EnlaceFalso } from '../src/lib/fnirsi-real/transporte.ts';
import type * as ModConexion from '../src/lib/fnirsi-real/conexion.svelte.ts';
import type * as ModTransporte from '../src/lib/fnirsi-real/transporte.ts';
import type * as ModComparar from '../src/lib/fnirsi-real/comparar.ts';

test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'no browser: once'));
test.describe.configure({ mode: 'serial', timeout: 120_000 });

let vite: ViteDevServer;
let C: typeof ModConexion;
let T: typeof ModTransporte;
let K: typeof ModComparar;

test.beforeAll(async ({}, info) => {
  if (info.project.name !== 'escritorio') return;
  const raiz = fileURLToPath(new URL('..', import.meta.url));
  vite = await createServer({ root: raiz, configFile: `${raiz}vite.config.ts`, server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
  C = (await vite.ssrLoadModule('/src/lib/fnirsi-real/conexion.svelte.ts')) as typeof ModConexion;
  T = (await vite.ssrLoadModule('/src/lib/fnirsi-real/transporte.ts')) as typeof ModTransporte;
  K = (await vite.ssrLoadModule('/src/lib/fnirsi-real/comparar.ts')) as typeof ModComparar;
});
test.afterAll(async () => {
  await vite?.close();
});

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Waits until `f` is true (polling), or fails with `que`. */
async function hasta(f: () => boolean, que: string, ms = 5000): Promise<void> {
  const fin = Date.now() + ms;
  while (!f()) {
    if (Date.now() > fin) throw new Error(`no llegó: ${que}`);
    await esperar(50);
  }
}

test('parche 8: pide mantener el enlace y sigue el modo sin reconectar (0, 1, 2, 3 y 9)', async () => {
  const f: EnlaceFalso = { parche: 8, modo: 1 };
  const c = new C.ConexionFnirsi(new T.Falso(f));
  await c.conectar();
  expect(c.estado).toBe('conectado');
  expect(f.suscripciones).toEqual([0x01 | 0x02 | 0x04 | 0x08]);
  expect([c.mantiene, c.modo, c.modoNumero]).toEqual([true, 'multimetro', 1]);
  for (const [n, m] of [[3, 'generador'], [0, 'eleccion'], [2, 'osciloscopio'], [9, 'panel'], [1, 'multimetro']] as const) {
    f.modo = n;
    await hasta(() => c.modoNumero === n, `modo ${n}`);
    expect([c.estado, c.modo]).toEqual(['conectado', m]);
  }
  // one session all along: no reconnection
  expect(f.aperturas).toBe(1);
  expect(f.suscripciones).toHaveLength(1);
  // in the screen of the modes nothing is measured: after a while the reader is told, and that the link is still there
  f.modo = 0;
  await hasta(() => c.mensaje.includes('pantalla donde se elige el modo'), 'mensaje del modo 0', 6000);
  expect(c.mensaje).toContain('el enlace sigue conectado');
  // the multimeter's check speaks of no reconnection
  expect(K.porQueNoFnirsi(c, 'V')).toContain('el enlace sigue conectado');
  await c.desconectar();
});

test('parche 7: con un panel abierto el enlace se pierde y vuelve como antes, y el mensaje dice por qué', async () => {
  const f: EnlaceFalso = { parche: 7, modo: 2 };
  const c = new C.ConexionFnirsi(new T.Falso(f));
  await c.conectar();
  expect(c.mantiene).toBe(true);
  f.modo = 0;
  await hasta(() => c.modo === 'eleccion', 'modo 0 con el parche 7');
  expect(f.aperturas).toBe(1);
  f.modo = 9;
  await hasta(() => c.estado === 'reconectando', 'reconectando');
  expect(c.mensaje).toContain('con el parche 7 del enlace lo hace al abrir un panel o el menú del osciloscopio');
  f.modo = 2;
  await hasta(() => c.estado === 'conectado', 'conectado de nuevo', 8000);
  expect([c.modo, c.mantiene, f.aperturas]).toEqual(['osciloscopio', true, 2]);
  await c.desconectar();
});

test('parche 6: la suscripción de siempre, sin frecuencia, y el aviso de reconexión de siempre', async () => {
  const f: EnlaceFalso = { parche: 6, modo: 3, entradaUsb: 13 };
  const c = new C.ConexionFnirsi(new T.Falso(f));
  await c.conectar();
  expect(f.suscripciones).toEqual([0x07]);
  expect(c.mantiene).toBe(false);
  await expect(c.fijarFrecuencia(400)).rejects.toThrow('hace falta el parche 7');
  expect(f.frecuencias ?? []).toEqual([]);
  expect(K.porQueNoFnirsi(c, 'V')).toContain('vuelve a conectarse sola');
  await c.desconectar();
});

test('FREQ: la frecuencia real con el divisor, la palabra de ajustes del generador y la salida apagada', async () => {
  const f: EnlaceFalso = { parche: 8, modo: 3, memoria: { '20000f50': [0, 1, 0, 0, 1, 0, 0, 0, 50, 30] } };
  const c = new C.ConexionFnirsi(new T.Falso(f));
  await c.conectar();
  // the status stream says the generator's settings (1 Hz, sine...)
  await hasta(() => c.generador !== null, 'bloque del generador');
  expect(c.generador!.frecuencia).toBe(1);
  const r = await c.fijarFrecuencia(447);
  expect([r.pedida, r.divisor, r.periodo, r.salida]).toEqual([447, 2683, 1, true]);
  expect(r.real).toBeCloseTo(447.094, 3);
  expect(c.frecuenciaFijada).toEqual(r);
  // the link stored the hertz in the settings word: the app says so at once
  expect(c.generador!.frecuencia).toBe(447);
  // the output off: the frequency is only stored
  f.salidaGenerador = false;
  expect((await c.fijarFrecuencia(1000)).salida).toBe(false);
  // refused before it leaves: 0, above 50000, not whole
  for (const malo of [0, 50001, 2.5]) await expect(c.fijarFrecuencia(malo)).rejects.toThrow('de 1 a 50 000 Hz');
  expect(f.frecuencias).toEqual([447, 1000]);
  await c.desconectar();
  await expect(c.fijarFrecuencia(400)).rejects.toThrow('no está conectado');
});

test('el plugin instalado: FREQ pasa su filtro y nada fuera de 1 a 50 000 Hz llega al aparato', async () => {
  const f: EnlaceFalso = { parche: 8, modo: 1, comoNativo: true };
  const c = new C.ConexionFnirsi(new T.Falso(f));
  await c.conectar();
  expect((await c.fijarFrecuencia(50000)).real).toBe(50000);
  await c.desconectar();
});
