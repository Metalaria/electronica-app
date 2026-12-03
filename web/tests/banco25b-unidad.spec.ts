// 2.5 (app25b) in Node: points 1, 3 and 5 of the nine.
//   - the first run of the bench (lib/banco25b/primer-arranque.ts): the stored state checked, the two devices' copies
//     merged (commutative, associative, idempotent), the steps done by what the app sees, skip / next / finish /
//     start again, the link's capabilities from an INFO frame, what M.6 and M.8 need of the link, the proposals;
//   - the full-screen view (lib/banco25b/pantalla.ts): each card's text from real-format readings (Brymen packets built
//     from the documented layout, FNIRSI multimeter frames of the 2.4 tests), the FNIRSI's mode in words, the
//     readings placed on a practice's band, the bar;
//   - one «Banco» (lib/banco25b/banco.ts): the four intents ordered by the instruments connected and the profile, the
//     sub-routes; the router, the navigation (one «Banco» tab over #/banco and every #/instrumentos… route), the
//     synchronised store and its schema registered.
//   EPA_SIN_SERVIDOR=1 PLAYWRIGHT_BROWSERS_PATH=/tmp/claude-0/pwb npx playwright test tests/banco25b-unidad.spec.ts
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CAPACIDADES,
  PASOS,
  anotarHechos,
  avance,
  avanzar,
  capacidadesDe,
  enlaceVisto,
  estadoArranqueValido,
  estadoInicial,
  faltaParaM6M8,
  irA,
  pasosCumplidos,
  propuestas,
  reiniciar,
  saltar,
  siguientePendiente,
  situacion,
  terminar,
  textoAvance,
  textoMantener,
  unirArranque,
  type EstadoArranque,
  type HechosBanco,
} from '../src/lib/banco25b/primer-arranque.ts';
import { barraBanda, lineasBanda, modoFnirsi, tarjetaBrymen, tarjetaFnirsi, textoPosicion, type MedidorBanda } from '../src/lib/banco25b/pantalla.ts';
import { ordenarIntenciones, situacionAparato, subrutaBanco } from '../src/lib/banco25b/banco.ts';
import { construirPaquete, decodificar } from '../src/lib/brymen-real/protocolo.ts';
import { decodificarMultimetro } from '../src/lib/fnirsi-real/multimetro.ts';
import { leerInfo, textoModo } from '../src/lib/fnirsi-real/protocolo.ts';
import { itemRecta, idPerfil, type ItemPerfil, type Perfil } from '../src/lib/banco24/perfil.ts';
import { ESQUEMAS } from '../src/lib/esquemas.ts';
import { MULTIMETRO } from './fnirsi-real-datos.ts';

test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'no browser: once'));

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
const leer = (f: string) => readFileSync(path.join(RAIZ, f), 'utf8');

// ------------------------------------------------------------------ an INFO frame as the link sends it

/** INFO response (protocolo.ts leerInfo's layout): signature, protocol, patch, mode, mask, counters, capabilities. */
function info(parche: number, capacidades: number, entradas = 0, entradaUsb = 0, modo = 1): Uint8Array {
  const r = new Uint8Array(64);
  r[0] = 0x81;
  r[1] = 1;
  r[2] = 0;
  r[3] = 44;
  const firma = '2C53LINK';
  for (let k = 0; k < firma.length; k++) r[8 + k] = firma.charCodeAt(k);
  r[16] = 1;
  r[17] = parche;
  r[18] = modo;
  r[44] = capacidades;
  r[45] = entradas;
  r[46] = entradaUsb;
  return r;
}

const item = (practica: string, tipo: ItemPerfil['tipo'] = 'r-salida'): ItemPerfil => ({ aparato: 'fnirsi', tipo, nombre: 'FNIRSI 2C53T', practica, t: 1000, valores: [1], n: 1, texto: 'x' });
const NADA: HechosBanco = { brymenLeyendo: false, fnirsiConectado: false, enlace: null, perfil: {} };

// ------------------------------------------------------------------ point 1: the first run

test('primer arranque: estado inicial, validación y pasos en orden', () => {
  const e = estadoInicial(5);
  expect(PASOS).toEqual(['brymen', 'fnirsi', 'enlace', 'm6', 'm8', 'practicas']);
  expect(estadoArranqueValido(e)).toBe(true);
  expect(estadoArranqueValido({ ...e, paso: 'otro' })).toBe(false);
  expect(estadoArranqueValido({ ...e, hechos: { brymen: -1 } })).toBe(false);
  expect(estadoArranqueValido({ ...e, hechos: { nada: 3 } })).toBe(false);
  expect(estadoArranqueValido({ ...e, enlace: { protocolo: 1, parche: 8, capacidades: ['ondas'], entradaUsb: 14, t: 3 } })).toBe(true);
  expect(estadoArranqueValido({ ...e, enlace: { protocolo: 1 } })).toBe(false);
  expect(estadoArranqueValido(null)).toBe(false);
  expect(estadoArranqueValido([])).toBe(false);
  expect(siguientePendiente(e)).toBe('brymen');
  expect(avance(e)).toEqual({ hechos: 0, saltados: 0, total: 6 });
});

test('primer arranque: los pasos se marcan por lo que ve la aplicación', () => {
  let e = estadoInicial(0);
  expect(anotarHechos(e, NADA, 10)).toBe(e);
  const enlace = enlaceVisto(leerInfo(info(8, 0x1f, 1, 14))!, 20);
  const h: HechosBanco = { brymenLeyendo: true, fnirsiConectado: true, enlace, perfil: { a: item('pracM-6') } };
  expect(pasosCumplidos(h)).toEqual(['brymen', 'fnirsi', 'enlace', 'm6']);
  e = anotarHechos(e, h, 30);
  expect(e.hechos).toEqual({ brymen: 30, fnirsi: 30, enlace: 30, m6: 30 });
  expect(e.enlace).toEqual({ protocolo: 1, parche: 8, capacidades: ['estado', 'ondas', 'entrada-usb', 'frecuencia', 'mantener'], entradaUsb: 14, t: 20 });
  // the same facts later: nothing changes (the same object: nothing is written)
  expect(anotarHechos(e, { ...h, enlace: { ...enlace, t: 99 } }, 40)).toBe(e);
  // a step done stays done when the instrument is unplugged
  expect(anotarHechos(e, NADA, 50)).toBe(e);
  // M.8's result: its step
  const e2 = anotarHechos(e, { ...NADA, perfil: { b: item('pracM-8', 'escala-vdc') } }, 60);
  expect(e2.hechos.m8).toBe(60);
  expect(situacion(e2, 'm8')).toBe('hecho');
  // a link with another patch is kept as the one seen last
  const e3 = anotarHechos(e2, { ...NADA, enlace: enlaceVisto(leerInfo(info(6, 0x07, 1, 14))!, 70) }, 70);
  expect(e3.enlace?.parche).toBe(6);
  expect(e3.enlace?.capacidades).toEqual(['estado', 'ondas', 'entrada-usb']);
});

test('primer arranque: saltar, siguiente, ir a un paso, terminar y empezar de nuevo', () => {
  let e = estadoInicial(0);
  e = saltar(e, 1);
  expect(e.paso).toBe('fnirsi');
  expect(situacion(e, 'brymen')).toBe('saltado');
  e = { ...e, hechos: { fnirsi: 2 } };
  // skipping a step already done does not mark it skipped
  e = saltar(e, 3);
  expect(situacion(e, 'fnirsi')).toBe('hecho');
  expect(e.paso).toBe('enlace');
  e = avanzar(e, 4);
  expect(e.paso).toBe('m6');
  e = irA(e, 'brymen', 5);
  expect(e.paso).toBe('brymen');
  expect(irA(e, 'brymen', 6)).toBe(e);
  // a step done later counts as done
  e = { ...e, hechos: { ...e.hechos, brymen: 7 } };
  expect(situacion(e, 'brymen')).toBe('hecho');
  expect(avance(e)).toEqual({ hechos: 2, saltados: 0, total: 6 });
  expect(siguientePendiente(e)).toBe('enlace');
  e = irA(e, 'practicas', 8);
  expect(avanzar(e, 9)).toBe(e);
  e = terminar(e, 10);
  expect(e.terminado).toBe(true);
  expect(e.hechos.practicas).toBe(10);
  // going back to a step reopens the run
  expect(irA(e, 'm8', 11).terminado).toBe(false);
  const enl = { protocolo: 1, parche: 8, capacidades: [], entradaUsb: 0, t: 1 };
  const r = reiniciar({ ...e, enlace: enl }, 12);
  expect(r).toEqual({ ...estadoInicial(12), enlace: enl });
  // skipping the last step stays on it
  expect(saltar(irA(estadoInicial(0), 'practicas', 1), 2).paso).toBe('practicas');
});

test('primer arranque: la unión de dos dispositivos es conmutativa, asociativa e idempotente', () => {
  const a: EstadoArranque = { ...estadoInicial(100), paso: 'm6', hechos: { brymen: 10, fnirsi: 20 }, saltados: { enlace: 30 } };
  const b: EstadoArranque = { ...estadoInicial(200), paso: 'enlace', hechos: { brymen: 15, m6: 40 }, terminado: false, enlace: { protocolo: 1, parche: 8, capacidades: ['ondas'], entradaUsb: 14, t: 50 } };
  const c: EstadoArranque = { ...estadoInicial(200), paso: 'm8', terminado: true, enlace: { protocolo: 1, parche: 7, capacidades: [], entradaUsb: 0, t: 60 } };
  const ab = unirArranque(a, b);
  expect(ab).toEqual(unirArranque(b, a));
  expect(ab.paso).toBe('enlace');
  expect(ab.hechos).toEqual({ brymen: 15, fnirsi: 20, m6: 40 });
  expect(ab.saltados).toEqual({ enlace: 30 });
  expect(ab.t).toBe(200);
  expect(unirArranque(ab, ab)).toEqual(ab);
  // the tie between b and c (same t) goes the same way in any order
  expect(unirArranque(unirArranque(a, b), c)).toEqual(unirArranque(a, unirArranque(b, c)));
  expect(unirArranque(b, c)).toEqual(unirArranque(c, b));
  expect(unirArranque(b, c).enlace?.parche).toBe(7);
  expect(estadoArranqueValido(unirArranque(b, c))).toBe(true);
});

test('el enlace: capacidades de INFO, lo que necesitan M.6 y M.8 y el enlace mantenido por parche', () => {
  // patch 8: capabilities 0x1F as the owner read them (3-dic)
  const i8 = leerInfo(info(8, 0x1f, 1, 14))!;
  expect(capacidadesDe(i8)).toEqual(CAPACIDADES.map((c) => c.id));
  const e8 = enlaceVisto(i8, 1);
  expect(faltaParaM6M8(e8)).toBeNull();
  expect(textoMantener(e8)).toContain('con un panel o el menú del osciloscopio abierto');
  const e7 = enlaceVisto(leerInfo(info(7, 0x1f, 1, 14))!, 1);
  expect(textoMantener(e7)).toContain('se pierde al abrir un panel del osciloscopio');
  // patch 6, without the frequency and the hold: M.6 and M.8 yes, no hold
  const e6 = enlaceVisto(leerInfo(info(6, 0x07, 1, 14))!, 1);
  expect(e6.capacidades).toEqual(['estado', 'ondas', 'entrada-usb']);
  expect(faltaParaM6M8(e6)).toBeNull();
  expect(textoMantener(e6)).toBeNull();
  // patch 4: waves, but no «USB Wave» entry
  const e4 = enlaceVisto(leerInfo(info(4, 0x03))!, 1);
  expect(faltaParaM6M8(e4)).toContain('parche 4 sin esa entrada');
  // patch 3: no waves at all
  expect(faltaParaM6M8(enlaceVisto(leerInfo(info(3, 0x01))!, 1))).toContain('no escribe ondas a medida');
});

test('las propuestas del último paso dependen de lo conectado y del perfil', () => {
  const perfil: Perfil = { [idPerfil('fnirsi', 'recta-generador')]: itemRecta('FNIRSI 2C53T', 'pracM-8', 0.8e-3, 0, 61, 1) };
  const dos = propuestas({ brymen: true, fnirsi: true, perfil, capitulo: '21' });
  expect(dos.map((p) => p.id)).toEqual(['montaje-1', 'practicas', 'caracterizar', 'pantalla']);
  expect(dos[0]!.titulo).toBe('Montar la práctica 1 del capítulo 21 en su protoboard');
  expect(dos[2]!.titulo).toContain('M.5, M.7, M.9');
  const nada = propuestas({ brymen: false, fnirsi: false, perfil: {}, capitulo: '21' });
  expect(nada.map((p) => p.id)).toEqual(['practicas', 'pantalla']);
  expect(nada[0]!.porque).toContain('simulados');
  // a platform that reads neither instrument: no full-screen view proposed
  expect(propuestas({ brymen: false, fnirsi: false, perfil: {}, capitulo: '21', puedeLeer: false }).map((p) => p.id)).toEqual(['practicas']);
  expect(textoAvance({ hechos: 2, saltados: 1, total: 6 })).toBe('2 de 6 pasos hechos, 1 saltado');
  expect(textoAvance({ hechos: 0, saltados: 2, total: 6 })).toBe('0 de 6 pasos hechos, 2 saltados');
  expect(textoAvance({ hechos: 6, saltados: 0, total: 6 })).toBe('6 de 6 pasos hechos');
  // every proposal leads to a route the app has
  for (const p of dos) expect(p.href).toMatch(/^#\/(instrumentos|banco)(\/|$)/);
});

// ------------------------------------------------------------------ point 3: the full-screen view

const brymenDe = (s: Parameters<typeof construirPaquete>[0]) => decodificar(construirPaquete(s));

test('vista de banco: la tarjeta del Brymen', () => {
  const base = { disponible: true, estado: 'conectado' as const, mensaje: '', vigente: true };
  expect(tarjetaBrymen({ ...base, disponible: false, lectura: null }).estado).toContain('no puede leer el cable');
  expect(tarjetaBrymen({ ...base, estado: 'desconectado', lectura: null })).toMatchObject({ valor: '', estado: 'Sin conectar.', vivo: false });
  const l = brymenDe({ principal: '4.8712', unidad: 'V', dc: true, auto: true });
  const t = tarjetaBrymen({ ...base, lectura: l });
  expect(t.valor).toBe('4,8712 V ⎓');
  expect(t.detalle).toContain('AUTO');
  expect(t.vivo).toBe(true);
  expect(t.aviso).toBe('');
  // an old reading: dimmed and said
  const vieja = tarjetaBrymen({ ...base, vigente: false, lectura: l });
  expect(vieja.vivo).toBe(false);
  expect(vieja.aviso).toContain('no es reciente');
  // HOLD: the value stays, the warning says it is frozen
  const hold = tarjetaBrymen({ ...base, lectura: brymenDe({ principal: '4.8712', unidad: 'V', dc: true, hold: true }) });
  expect(hold.aviso).toContain('HOLD');
});

test('vista de banco: la tarjeta del FNIRSI y su modo', () => {
  const l = decodificarMultimetro(Buffer.from(MULTIMETRO.pila9V!, 'hex'));
  const base = { disponible: true, estado: 'conectado' as const, mensaje: '', enMultimetro: true, vigente: true, modo: 'en el multímetro' };
  const t = tarjetaFnirsi({ ...base, lectura: l });
  // (the 9 V battery of the 2026-11-24 captures, DC volts)
  expect(t.valor).toMatch(/^9,\d+ V ⎓$/);
  expect(t.detalle).toBe('Tensión continua');
  expect(t.vivo).toBe(true);
  expect(tarjetaFnirsi({ ...base, vigente: false, lectura: l }).aviso).toContain('no es reciente');
  const auto = tarjetaFnirsi({ ...base, lectura: decodificarMultimetro(Buffer.from(MULTIMETRO.autoEsperando!, 'hex')) });
  expect(auto).toMatchObject({ valor: 'Auto', vivo: false });
  // out of the multimeter: no value, the mode said
  const osc = tarjetaFnirsi({ ...base, enMultimetro: false, lectura: l, modo: textoModo(9) });
  expect(osc.valor).toBe('');
  expect(osc.estado).toBe('El FNIRSI está en el osciloscopio, con un panel o su menú abierto: la lectura del multímetro llega cuando lo pase a multímetro.');
  expect(tarjetaFnirsi({ ...base, estado: 'reconectando', mensaje: 'Esperando…', lectura: null }).estado).toBe('Esperando…');
  // the mode: from the live byte, else from the mode the app followed
  expect(modoFnirsi({ conectado: false, numero: 1, modo: 'multimetro', texto: textoModo })).toBeNull();
  expect(modoFnirsi({ conectado: true, numero: 0, modo: 'otro', texto: textoModo })).toBe('en la pantalla donde se elige el modo');
  expect(modoFnirsi({ conectado: true, numero: null, modo: 'generador', texto: textoModo })).toBe('en el generador de señales');
  expect(modoFnirsi({ conectado: true, numero: 5, modo: 'otro', texto: textoModo })).toContain('no se ha visto en el aparato');
});

test('vista de banco: las lecturas sobre la banda de la práctica', () => {
  const bm: MedidorBanda = { id: 'bm', nombre: 'Brymen', unidad: 'V', acdc: 'cc', banda: { nominal: 4.9, min: 4.8, max: 5.0, n: 9 } };
  const dentro = lineasBanda([bm], brymenDe({ principal: '4.8712', unidad: 'V', dc: true }), null, {});
  expect(dentro).toHaveLength(1);
  expect(dentro[0]).toMatchObject({ de: 'Brymen', posicion: 'dentro', banda: '[4,800 V; 5,000 V]' });
  expect(textoPosicion(dentro[0]!.posicion)).toBe('Dentro de la banda');
  const fuera = lineasBanda([bm], brymenDe({ principal: '5.3000', unidad: 'V', dc: true }), null, {});
  expect(fuera[0]!.posicion).toBe('encima');
  // another function: said, not placed
  const ac = lineasBanda([bm], brymenDe({ principal: '4.8712', unidad: 'V', ac: true }), null, {});
  expect(ac[0]!.posicion).toBeNull();
  expect(ac[0]!.aviso).toContain('elija la misma función');
  // the safety guard first (point 4): the Brymen in mA over a voltage band
  const ma = lineasBanda([bm], brymenDe({ principal: '12.530', unidad: 'mA', dc: true }), null, {});
  expect(ma[0]!.aviso).toMatch(/^Alto: su Brymen está en corriente/);
  expect(ma[0]!.posicion).toBeNull();
  const ohm = lineasBanda([bm], brymenDe({ principal: '1.000', unidad: 'kΩ' }), null, {});
  expect(ohm[0]!.aviso).toContain('la banda es en V');
  // no band, no lines; no readings, no lines
  expect(lineasBanda([], brymenDe({ principal: '4.8712', unidad: 'V', dc: true }), null, {})).toEqual([]);
  expect(lineasBanda([bm], null, null, {})).toEqual([]);
  // the FNIRSI over the only band there is
  const l = decodificarMultimetro(Buffer.from(MULTIMETRO.pila9V!, 'hex'));
  const fn = lineasBanda([bm], null, l, {});
  expect(fn).toHaveLength(1);
  expect(fn[0]).toMatchObject({ de: 'FNIRSI', posicion: 'encima', corregida: '' });
  // the bar: band and reading inside 0–100 %
  const b = barraBanda(4.8, 5.0, 4.87);
  expect(b.a).toBeGreaterThan(0);
  expect(b.z).toBeLessThan(100);
  expect(b.x!).toBeGreaterThan(b.a);
  expect(b.x!).toBeLessThan(b.z);
  const f2 = barraBanda(4.8, 5.0, 6);
  expect(f2.x!).toBeGreaterThan(f2.z);
  expect(barraBanda(4.8, 5.0, null).x).toBeNull();
});

// ------------------------------------------------------------------ point 5: one «Banco»

test('Banco: las cuatro intenciones según lo conectado y el perfil', () => {
  const orden = (brymen: Parameters<typeof ordenarIntenciones>[0]['brymen'], fnirsi: typeof brymen, perfilVacio: boolean | null = true) =>
    ordenarIntenciones({ brymen, fnirsi, perfilVacio }).map((i) => i.id);
  expect(orden('conectado', 'conectado', true)).toEqual(['medir', 'montar', 'aprender', 'registros']);
  expect(orden('conectado', 'conectado', false)).toEqual(['montar', 'medir', 'aprender', 'registros']);
  // the profile not loaded yet: nothing said about it
  const sinCargar = ordenarIntenciones({ brymen: 'conectado', fnirsi: 'conectado', perfilVacio: null });
  expect(sinCargar.map((i) => i.id)).toEqual(['montar', 'medir', 'aprender', 'registros']);
  expect(sinCargar[0]!.porque).toBe('Tiene los dos aparatos conectados.');
  expect(orden('conectado', 'sin-conectar')).toEqual(['montar', 'aprender', 'medir', 'registros']);
  expect(orden('sin-conectar', 'conectado')).toEqual(['aprender', 'montar', 'medir', 'registros']);
  expect(orden('sin-conectar', 'sin-conectar')).toEqual(['aprender', 'montar', 'medir', 'registros']);
  expect(orden('no-disponible', 'no-disponible')).toEqual(['aprender', 'montar', 'registros', 'medir']);
  for (const b of ['conectado', 'sin-conectar', 'no-disponible'] as const)
    for (const f of ['conectado', 'sin-conectar', 'no-disponible'] as const) {
      const ids = orden(b, f);
      expect(new Set(ids).size, `${b}/${f}`).toBe(4);
    }
  expect(situacionAparato({ disponible: false, estado: 'conectado' })).toBe('no-disponible');
  expect(situacionAparato({ disponible: true, estado: 'conectado' })).toBe('conectado');
  expect(situacionAparato({ disponible: true, estado: 'reconectando' })).toBe('sin-conectar');
  expect(subrutaBanco('')).toBe('portada');
  expect(subrutaBanco('empezar')).toBe('empezar');
  expect(subrutaBanco('pantalla')).toBe('pantalla');
  expect(subrutaBanco('registros')).toBe('registros');
  expect(subrutaBanco('otra/cosa')).toBe('portada');
});

test('Banco: ruta, pestaña única, almacén sincronizado y su esquema', () => {
  const ruta = leer('lib/ruta.svelte.ts');
  expect(ruta).toMatch(/a === 'banco'\) \{[\s\S]*?ruta\.vista = 'banco'/);
  // the former routes stay in the router
  for (const a of ['instrumentos', 'protoboard', 'leccion', 'abrir']) expect(ruta).toContain(`a === '${a}'`);
  const nav = leer('lib/navegacion.svelte.ts');
  expect(nav).toContain("{ id: 'banco', ruta: '#/banco', icono: 'instrumentos', etiqueta: 'Banco', vistas: ['banco', 'instrumentos'] }");
  expect(nav).not.toContain("etiqueta: 'Instrumentos'");
  expect(leer('App.svelte')).toContain("ruta.vista === 'banco'");
  const reg = leer('lib/sincronizacion/registro.svelte.ts');
  expect(reg).toContain('clave: CLAVE_ARRANQUE');
  expect(ESQUEMAS['banco-primer-arranque']).toBe(1);
  // the store module does not load the instruments' connections (the synchronisation loads it at start)
  expect(leer('lib/banco25b/primer-arranque.svelte.ts')).not.toMatch(/conexion\.svelte/);
});
