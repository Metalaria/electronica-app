// 3.1 (owner, 4-dic-2026; link patch 9 built with `--key-orders`): the FNIRSI's key orders, in Node.
//   - the rules (lib/fnirsi-real/teclas.ts), exhaustively: every mode × menu entry × function × HOLD × PRM × code 0
//     to 255 — a request is built only for {0, 4, 14, 15, 17, 18, 19}, 14 only in the multimeter's Automático, 4 only
//     in its voltage entry, 15 only with HOLD on, nothing of the multimeter with PRM on, each mode change only from a
//     mode whose list has it; what `decidir` chooses always passes those rules; every request built passes the
//     app's filter, byte for byte;
//   - the three filters (protocolo.ts, and the same lists read from lib.rs and Peticiones.kt);
//   - the response (16 bytes), every result in words, what confirms each key;
//   - the simulated image (teclas-simuladas.ts): results 1→2, 3, 4, 5, 6 (expiry at 1 s), 7, 8, the numbering, a bad
//     signature;
//   - the procedure (ordenes-tecla.ts) on the simulated bench (virtual clock): Auto → DC, Auto → AC, HOLD off, a mode
//     change with the link lost and back, the link lost and not back, busy, a key held, another order waiting,
//     refusals 3 and 8, PRM on, another entry, an image without bit 7 — and no code outside the set ever sent;
//   - the recipe executor with keys (lib/banco30/ejecutor.ts): the mode and the multimeter set by the app, what it
//     says, the manual instruction when a key fails, the user's «no», PRM on;
//   - the PRM reference in the decoder and in every reader (recipes, sweeps, the bench strip);
//   - the user's word in the store `banco-instrumentos` (additive);
//   - the real connection with the fake link (Vite SSR): Auto → AC over the stream, a mode change through the
//     reconnection, a link that does not come back.
//   - the safety review of 3.1 («revisión …»): decisions only from frames that arrived after the procedure's reference
//     moments (B1: the frame from before a change of mode with the link held; the bus kept or not after a key), the
//     state query right before each key checked against the decision (I1: mode, voltage function), confirmation only
//     with frames after the answer with result 2 and no key sent twice (I2: a hand on the instrument while the order
//     waits), the user's leave asked before every key and «no» by default (I3), the simulators' new options (I4:
//     the scan with time, the bus kept, late frames, a key by hand), the result's deadline from the answer (M1), a
//     session without bit 7 said as such (M2), one holder of the key orders (M4), PRM before a guard read from the
//     relative display (M7). Each key the simulated image sent is checked against where it landed (enSuSitio).
//   EPA_SIN_SERVIDOR=1 PLAYWRIGHT_BROWSERS_PATH=… npx playwright test tests/teclas31-unidad.spec.ts --project=escritorio
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer, type ViteDevServer } from 'vite';
import {
  ENTRADA_AUTO,
  ENTRADA_TENSION,
  NOMBRE_TECLA,
  RESULTADO_TECLA,
  TECLA_NO_PERMITIDA,
  confirmada,
  decidir,
  peticionEstadoTecla,
  peticionTecla,
  respuestaTecla,
  teclaPermitida,
  textoResultado,
  type CodigoTecla,
  type EstadoTeclas,
  type Objetivo,
} from '../src/lib/fnirsi-real/teclas.ts';
import { LIMITES_TECLAS, TEXTO_SIN_PERMISO, llevarConTeclas, textoHecho, textoSinTeclas, type EnlaceTeclas } from '../src/lib/fnirsi-real/ordenes-tecla.ts';
import { FirmwareTeclas, LISTAS_TECLAS, type AparatoTeclas } from '../src/lib/fnirsi-real/teclas-simuladas.ts';
import { FIRMA_TECLA, ORDEN_TECLA, RECHAZO_NATIVO, TECLAS_PERMITIDAS, leerInfo, peticion, permitidaEnLaAplicacion, teclaEnElFiltro } from '../src/lib/fnirsi-real/protocolo.ts';
import { TEXTO_PRM, decodificarMultimetro } from '../src/lib/fnirsi-real/multimetro.ts';
import { WebHid, TECLA_FUERA } from '../src/lib/fnirsi-real/transporte.ts';
import { BancoSimulado } from '../src/lib/banco30/backend-simulado.ts';
import { EjecutorReceta } from '../src/lib/banco30/ejecutor.ts';
import { valorFnirsiMultimetro } from '../src/lib/banco30/lecturas.ts';
import { estadoFnirsi } from '../src/lib/banco30/estado.ts';
import { comprobacionesPrevias } from '../src/lib/banco24/motor.ts';
import { eleccionInicial, eleccionValida, elegir, permitirTeclas, teclasPermitidasEn, unirEleccion } from '../src/lib/banco30/eleccion.ts';
import type { FiguraMedida, ProgresoReceta } from '../src/lib/banco30/tipos.ts';
import { MULTIMETRO } from './fnirsi-real-datos.ts';
import type * as ModConexion from '../src/lib/fnirsi-real/conexion.svelte.ts';
import type * as ModTransporte from '../src/lib/fnirsi-real/transporte.ts';
import type * as ModTeclasReal from '../src/lib/fnirsi-real/teclas-real.ts';
import type * as ModOrdenes from '../src/lib/fnirsi-real/ordenes-tecla.ts';

test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'no browser: once'));
test.describe.configure({ timeout: 180_000 });

// (4.1: and 23, the blue key held, owner's note of 11-dic-2026)
const PERMITIDAS = [0, 4, 14, 15, 17, 18, 19, 23];
const deHex = (h: string) => Uint8Array.from(Buffer.from(h, 'hex'));

// ------------------------------------------------------------------ the rules, exhaustively

/** Every state the rules may meet: the modes (known and not), the multimeter absent or in every combination. */
function estados(): EstadoTeclas[] {
  const v: EstadoTeclas[] = [];
  for (const modo of [null, 0, 1, 2, 3, 5, 9, 7]) {
    v.push({ modo, multimetro: null });
    for (let entrada = 0; entrada <= 8; entrada++)
      for (let funcion = 0; funcion <= 12; funcion++)
        for (const hold of [false, true]) for (const prm of [false, true]) v.push({ modo, multimetro: { entrada, funcion, hold, prm, hora: 1 } });
  }
  return v;
}

const OBJETIVOS: Objetivo[] = [
  { tipo: 'modo', modo: 1 },
  { tipo: 'modo', modo: 2 },
  { tipo: 'modo', modo: 3 },
  { tipo: 'sin-hold' },
  { tipo: 'tension', funcion: 1 },
  { tipo: 'tension', funcion: 2 },
];

test('las reglas, en todas las combinaciones: solo los siete códigos, cada uno solo cuando toca', () => {
  // (plain checks in the loop, one expect at the end: ~1 million combinations)
  const fallos: string[] = [];
  const mal = (que: string, codigo: number, e: EstadoTeclas) => fallos.length < 20 && fallos.push(`${que}: código ${codigo} en ${JSON.stringify(e)}`);
  let construidas = 0;
  let combinaciones = 0;
  const firma = [0x06, 7, -1, 0, 0x4b, 0x45, 0x59, 0x31];
  for (const e of estados()) {
    const m = e.multimetro;
    for (let codigo = 0; codigo < 256; codigo++) {
      combinaciones++;
      const no = teclaPermitida(codigo, e);
      let r: Uint8Array | null = null;
      try {
        r = peticionTecla(7, codigo, e);
      } catch (x) {
        if ((x as Error).name !== TECLA_NO_PERMITIDA || (x as Error).message !== no) mal('error distinto de la regla', codigo, e);
      }
      // built exactly when the rule allows it
      if (!!r !== (no === '')) mal('construida sin permiso o al revés', codigo, e);
      if (!r) continue;
      construidas++;
      // never a code outside the set, and every request passes the filter as built
      if (!PERMITIDAS.includes(codigo)) mal('fuera del conjunto', codigo, e);
      if (!permitidaEnLaAplicacion(r)) mal('el filtro la rechaza', codigo, e);
      if (r.length !== 64 || firma.some((x, k) => (k === 2 ? r![2] !== codigo : r![k] !== x)) || r.subarray(8).some((x) => x !== 0)) mal('bytes', codigo, e);
      // the owner's three uses and nothing else
      if (codigo === 14 && !(e.modo === 1 && m && m.entrada === ENTRADA_AUTO && !m.hold && !m.prm)) mal('14', codigo, e);
      if (codigo === 4 && !(e.modo === 1 && m && m.entrada === ENTRADA_TENSION && (m.funcion === 1 || m.funcion === 2) && !m.hold && !m.prm)) mal('4', codigo, e);
      if (codigo === 15 && !(e.modo === 1 && m && m.hold && !m.prm)) mal('15', codigo, e);
      if (codigo === 17 && ![2, 3].includes(e.modo!)) mal('17', codigo, e);
      if (codigo === 18 && ![1, 3].includes(e.modo!)) mal('18', codigo, e);
      if (codigo === 19 && ![1, 2].includes(e.modo!)) mal('19', codigo, e);
      // and each one, when allowed, is in the image's own list for that mode (note §4)
      if (codigo !== 0 && !(LISTAS_TECLAS[e.modo!] ?? []).includes(codigo)) mal('fuera de la lista del modo', codigo, e);
    }
    // what the decision picks always passes the rules (the builder would refuse anything else)
    for (const o of OBJETIVOS) {
      const d = decidir(o, e);
      if (d.accion === 'tecla' && teclaPermitida(d.codigo, e) !== '') mal(`decidir ${JSON.stringify(o)}`, d.codigo, e);
    }
  }
  expect(fallos).toEqual([]);
  expect(combinaciones).toBe(estados().length * 256);
  // (code 0 is built in every state; the others only in some: 14 in 8 states of Automático… counted)
  expect(construidas).toBeGreaterThan(estados().length);
  expect(peticionEstadoTecla(3)[2]).toBe(0);
});

test('lo que decide cada objetivo, caso a caso', () => {
  const mm = (entrada: number, funcion: number, hold = false, prm = false): EstadoTeclas => ({ modo: 1, multimetro: { entrada, funcion, hold, prm, hora: 1 } });
  const t = (codigo: CodigoTecla) => ({ accion: 'tecla', codigo });
  const manual = (motivo: string) => ({ accion: 'manual', motivo });
  const hecho = { accion: 'hecho' };
  // modes: from the generator to the multimeter 17, from the multimeter to the generator 19…; nothing from 0, 9, 5
  expect(decidir({ tipo: 'modo', modo: 1 }, { modo: 3, multimetro: null })).toEqual(t(17));
  expect(decidir({ tipo: 'modo', modo: 1 }, { modo: 2, multimetro: null })).toEqual(t(17));
  expect(decidir({ tipo: 'modo', modo: 3 }, { modo: 1, multimetro: null })).toEqual(t(19));
  expect(decidir({ tipo: 'modo', modo: 2 }, { modo: 3, multimetro: null })).toEqual(t(18));
  expect(decidir({ tipo: 'modo', modo: 1 }, { modo: 1, multimetro: null })).toEqual(hecho);
  for (const modo of [0, 9, 5, 7]) expect(decidir({ tipo: 'modo', modo: 1 }, { modo, multimetro: null })).toEqual(manual('modo-sin-tecla'));
  expect(decidir({ tipo: 'modo', modo: 1 }, { modo: null, multimetro: null })).toEqual(manual('modo-desconocido'));
  // voltage: Auto → right; voltage with the other function → MOVE; done; any other entry → by hand
  expect(decidir({ tipo: 'tension', funcion: 1 }, mm(0, 0))).toEqual(t(14));
  expect(decidir({ tipo: 'tension', funcion: 2 }, mm(0, 1))).toEqual(t(14));
  expect(decidir({ tipo: 'tension', funcion: 2 }, mm(1, 1))).toEqual(t(4));
  expect(decidir({ tipo: 'tension', funcion: 1 }, mm(1, 2))).toEqual(t(4));
  expect(decidir({ tipo: 'tension', funcion: 1 }, mm(1, 1))).toEqual(hecho);
  for (let entrada = 2; entrada <= 8; entrada++) expect(decidir({ tipo: 'tension', funcion: 1 }, mm(entrada, 5))).toEqual(manual('otra-entrada'));
  expect(decidir({ tipo: 'tension', funcion: 1 }, mm(1, 0))).toEqual(manual('funcion-desconocida'));
  // HOLD and PRM: no right nor MOVE with HOLD on; nothing with PRM on
  expect(decidir({ tipo: 'tension', funcion: 1 }, mm(0, 0, true))).toEqual(manual('hold'));
  expect(decidir({ tipo: 'tension', funcion: 1 }, mm(0, 0, false, true))).toEqual(manual('prm'));
  expect(decidir({ tipo: 'tension', funcion: 1 }, mm(1, 1, false, true))).toEqual(manual('prm'));
  expect(decidir({ tipo: 'sin-hold' }, mm(3, 5, true))).toEqual(t(15));
  expect(decidir({ tipo: 'sin-hold' }, mm(3, 5, true, true))).toEqual(manual('prm'));
  expect(decidir({ tipo: 'sin-hold' }, mm(3, 5, false))).toEqual(hecho);
  // outside the multimeter, or without a fresh frame
  expect(decidir({ tipo: 'sin-hold' }, { modo: 2, multimetro: null })).toEqual(manual('no-multimetro'));
  expect(decidir({ tipo: 'tension', funcion: 1 }, { modo: 1, multimetro: null })).toEqual(manual('multimetro-desconocido'));
});

test('los filtros: 0x06 solo con los ocho códigos (4.1: con el 23) o el bloqueo, su firma y nada más; los mismos en Rust y en Kotlin', () => {
  const tecla = (codigo: number, cambiar?: (r: Uint8Array) => void) => {
    const r = new Uint8Array(64);
    r.set([ORDEN_TECLA, 9, codigo, 0, 0x4b, 0x45, 0x59, 0x31]);
    cambiar?.(r);
    return r;
  };
  for (let c = 0; c < 256; c++) expect(permitidaEnLaAplicacion(tecla(c)), `código ${c}`).toBe(PERMITIDAS.includes(c));
  expect(TECLAS_PERMITIDAS).toEqual(PERMITIDAS);
  expect(FIRMA_TECLA).toBe(0x3159454b);
  // the head alone (8 bytes) passes; shorter does not
  expect(permitidaEnLaAplicacion(tecla(14).subarray(0, 8))).toBe(true);
  for (let n = 1; n < 8; n++) expect(permitidaEnLaAplicacion(tecla(0).subarray(0, n))).toBe(false);
  // [3], each byte of the signature, any byte after [7]
  for (let x = 1; x < 256; x++) expect(permitidaEnLaAplicacion(tecla(4, (r) => (r[3] = x)))).toBe(false);
  // 4.1: [3] other than 0 only with no key ([2] 0): 0x4C and 0x55, the keyboard's lock; 0x42 (the boxes) never
  for (let x = 1; x < 256; x++) expect(permitidaEnLaAplicacion(tecla(0, (r) => (r[3] = x))), `[3] = ${x}`).toBe(x === 0x4c || x === 0x55);
  for (const c of [4, 14, 15, 17, 23]) for (const x of [0x4c, 0x55]) expect(permitidaEnLaAplicacion(tecla(c, (r) => (r[3] = x)))).toBe(false);
  for (let k = 4; k < 8; k++) expect(permitidaEnLaAplicacion(tecla(4, (r) => (r[k]! ^= 1)))).toBe(false);
  for (let k = 8; k < 64; k++) expect(permitidaEnLaAplicacion(tecla(15, (r) => (r[k] = 1)))).toBe(false);
  expect(teclaEnElFiltro(tecla(17))).toBe(true);
  // the rest of the filter as in 3.0: a read outside the table, a frequency out of range, another order
  expect(permitidaEnLaAplicacion([0x02, 1, 16, 0, 0x60, 0x10, 0, 0x20])).toBe(false);
  expect(permitidaEnLaAplicacion([0x05, 1, 0, 0, 0x51, 0xc3, 0, 0])).toBe(false);
  expect(permitidaEnLaAplicacion(tecla(14, (r) => (r[0] = 0x07)))).toBe(false);
  expect(RECHAZO_NATIVO).toContain('órdenes de tecla');
  // the native filters carry the same lists (they are compiled and tested on their own: cargo test, the CI)
  const raiz = fileURLToPath(new URL('../../src-tauri/plugins/fnirsi/', import.meta.url));
  const rs = readFileSync(`${raiz}src/lib.rs`, 'utf8');
  const kt = readFileSync(`${raiz}android/src/main/java/es/gonzalomejias/fnirsi/Peticiones.kt`, 'utf8');
  expect(rs).toContain('pub const TECLAS_PERMITIDAS: [u8; 8] = [0, 4, 14, 15, 17, 18, 19, 23];');
  expect(rs).toContain('pub const BLOQUEO_TECLADO: [u8; 2] = [0x4C, 0x55];');
  expect(rs).toContain('pub const DIR_MODO_PANTALLA: u32 = 0x2000_012C;');
  expect(rs).toContain('pub const FIRMA_TECLA: [u8; 4] = [0x4B, 0x45, 0x59, 0x31];');
  expect(rs).toContain('ORDEN_TECLA => tecla_permitida(bytes)');
  expect(kt).toContain('val TECLAS_PERMITIDAS = intArrayOf(0, 4, 14, 15, 17, 18, 19, 23)');
  expect(kt).toContain('val BLOQUEO_TECLADO = intArrayOf(0x4C, 0x55)');
  expect(kt).toContain('const val DIR_MODO_PANTALLA = 0x2000012CL');
  expect(kt).toContain('val FIRMA_TECLA = intArrayOf(0x4B, 0x45, 0x59, 0x31)');
  expect(kt).toContain('ORDEN_TECLA -> teclaPermitida(bytes)');
  // the three refusal sentences are the same
  const frase = RECHAZO_NATIVO.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  expect(rs).toMatch(new RegExp(frase));
  expect(kt).toMatch(new RegExp(frase));
});

test('la identificación: el bit 7 dice las órdenes de tecla; los bits 5 y 6, las dos pantallas', () => {
  const info = (capacidades: number) => {
    const r = new Uint8Array(64);
    r[0] = 0x81;
    r[3] = 44;
    r.set(Array.from('2C53LINK', (c) => c.charCodeAt(0)), 8);
    r[16] = 1;
    r[17] = 9;
    r[18] = 1;
    r[44] = capacidades;
    return leerInfo(r)!;
  };
  expect(info(0x9f)).toMatchObject({ ordenesTecla: true, pantallasImagen: [false, false], capacidades: 0x9f, frecuenciaUsb: true, mantenerEnlace: true });
  expect(info(0xff)).toMatchObject({ ordenesTecla: true, pantallasImagen: [true, true] });
  expect(info(0x7f)).toMatchObject({ ordenesTecla: false, pantallasImagen: [true, true] });
  expect(info(0x1f).ordenesTecla).toBe(false);
});

test('la respuesta, los resultados en palabras y lo que confirma cada tecla', () => {
  const r = new Uint8Array(64);
  r.set([0x86, 5, 0, 16, 0, 0, 0, 0, 42, 2, 14, 1, 51, 0, 0, 0, 0x90, 1, 0, 0, 1, 20, 3, 4]);
  expect(respuestaTecla(r, 5)).toEqual({ numero: 42, resultado: 2, codigo: 14, modo: 1, enviadas: 51, miradaContinua: 400, miradaAlterna: 0, vigilada: 1, racha: 20, tramas: 3, exploraciones: 4 });
  expect(respuestaTecla(r, 6)).toBeNull();
  expect(respuestaTecla(Uint8Array.from(r, (x, k) => (k === 0 ? 0x85 : x)), 5)).toBeNull();
  expect(respuestaTecla(Uint8Array.from(r, (x, k) => (k === 2 ? 2 : x)), 5)).toBe('rechazada');
  expect(respuestaTecla(Uint8Array.from(r, (x, k) => (k === 3 ? 0 : x)), 5)).toBe('rechazada');
  expect(respuestaTecla(Uint8Array.from(r, (x, k) => (k === 3 ? 15 : x)), 5)).toBe('rechazada');
  // 4.0.1: a longer response (20 bytes with the AUTO gate, 46 with the image of 11-dic-2026) is the same answer
  for (const largo of [20, 46]) {
    const larga = Uint8Array.from(r, (x, k) => (k === 3 ? largo : k >= 24 && k < 8 + largo ? 7 : x));
    expect(respuestaTecla(larga, 5)).toMatchObject(respuestaTecla(r, 5) as object);
  }
  // 4.1: with 46 bytes, the lock ([28]), the keys dropped ([29]) and the 24 counters ([30 + n])
  const larga = Uint8Array.from(r, (x, k) => (k === 3 ? 46 : k === 28 ? 1 : k === 29 ? 4 : k >= 30 && k < 54 ? k - 30 : x));
  expect(respuestaTecla(larga, 5)).toEqual({ ...(respuestaTecla(r, 5) as object), vigilancia: { bloqueo: true, descartadas: 4, contadores: Array.from({ length: 24 }, (_, n) => n) } });
  expect(respuestaTecla(Uint8Array.from(r, (x, k) => (k === 3 ? 20 : x)), 5)).not.toHaveProperty('vigilancia');
  // every result in plain words, each its own
  const textos = Array.from({ length: 9 }, (_, k) => textoResultado(k));
  expect(new Set(textos).size).toBe(9);
  expect(textoResultado(RESULTADO_TECLA.ocupado)).toBe('el FNIRSI estaba ocupado');
  expect(textoResultado(RESULTADO_TECLA.descartada)).toBe('hay una tecla pulsada');
  expect(textoResultado(99)).toContain('99');
  // what confirms each key: the mode byte; a frame that arrived after it was sent with the entry, function, HOLD
  const antes: EstadoTeclas = { modo: 1, multimetro: { entrada: 0, funcion: 0, hold: false, prm: false, hora: 100 } };
  const con = (entrada: number, funcion: number, hold = false, hora = 200): EstadoTeclas => ({ modo: 1, multimetro: { entrada, funcion, hold, prm: false, hora } });
  expect(confirmada(14, antes, con(1, 1), 150)).toBe('si');
  expect(confirmada(14, antes, con(1, 1, false, 140), 150)).toBe('aun');
  expect(confirmada(14, antes, con(0, 0), 150)).toBe('aun');
  expect(confirmada(14, antes, con(2, 3), 150)).toBe('otro');
  expect(confirmada(4, con(1, 1, false, 100), con(1, 2), 150)).toBe('si');
  expect(confirmada(4, con(1, 1, false, 100), con(1, 1), 150)).toBe('aun');
  expect(confirmada(4, con(1, 1, false, 100), con(2, 3), 150)).toBe('otro');
  expect(confirmada(15, con(1, 1, true, 100), con(1, 1, true), 150)).toBe('aun');
  expect(confirmada(15, con(1, 1, true, 100), con(1, 1, false), 150)).toBe('si');
  expect(confirmada(17, { modo: 3, multimetro: null }, { modo: 1, multimetro: null }, 150)).toBe('si');
  expect(confirmada(17, { modo: 3, multimetro: null }, null, 150)).toBe('aun');
  expect(confirmada(19, { modo: 1, multimetro: null }, { modo: 1, multimetro: null }, 150)).toBe('aun');
  // what the app says it did
  expect(textoHecho([{ tipo: 'modo', modo: 1 }, { tipo: 'sin-hold' }, { tipo: 'tension', funcion: 1 }], [17, 14])).toBe('La aplicación ha puesto el FNIRSI en el multímetro, tensión continua.');
  expect(textoHecho([{ tipo: 'tension', funcion: 2 }], [14, 4])).toBe('La aplicación ha puesto el FNIRSI en el multímetro, tensión alterna.');
  expect(textoHecho([{ tipo: 'sin-hold' }], [15])).toBe('La aplicación ha quitado el HOLD del multímetro del FNIRSI.');
  expect(textoHecho([{ tipo: 'modo', modo: 3 }], [19])).toBe('La aplicación ha puesto el FNIRSI en el generador de señales.');
  expect(textoHecho([{ tipo: 'modo', modo: 1 }], [])).toBe('');
  expect(NOMBRE_TECLA[14]).toBe('derecha');
});

// ------------------------------------------------------------------ the simulated image

/** A simulated image on a plain instrument, with its own clock. */
function imagen(a: Partial<AparatoTeclas> = {}) {
  const reloj = { t: 1000 };
  const aparato: AparatoTeclas = { modo: 1, entrada: 0, funcion: 0, hold: false, prm: false, ...a };
  const f = new FirmwareTeclas(aparato, () => reloj.t, {});
  let sec = 0;
  const pide = (codigo: number, cambiar?: (r: Uint8Array) => void) => {
    const r = new Uint8Array(64);
    r.set([ORDEN_TECLA, ++sec & 0xff, codigo, 0, 0x4b, 0x45, 0x59, 0x31]);
    cambiar?.(r);
    const x = f.peticion(r);
    return { estado: x[2], n: x[3], numero: x[8], resultado: x[9], codigo: x[10], modo: x[11], vigilada: x[20] };
  };
  return { reloj, aparato, f, pide };
}

test('el FNIRSI simulado responde a KEY como dice la nota', () => {
  const { reloj, aparato, f, pide } = imagen();
  // nothing since power-on
  expect(pide(0)).toMatchObject({ estado: 0, n: 16, numero: 0, resultado: 0 });
  // a bad signature or [3]: status 2, nothing stored
  expect(pide(14, (r) => (r[7] = 0x32))).toMatchObject({ estado: 2, n: 0 });
  expect(pide(14, (r) => (r[3] = 1))).toMatchObject({ estado: 2 });
  // stored (1), sent at the next scan (2): Auto → voltage, DC
  expect(pide(14)).toMatchObject({ numero: 1, resultado: 1, codigo: 14 });
  expect(pide(0)).toMatchObject({ numero: 1, resultado: 1 });
  reloj.t += 20;
  expect(pide(0)).toMatchObject({ numero: 1, resultado: 2, codigo: 14, vigilada: 1 });
  expect([aparato.entrada, aparato.funcion]).toEqual([1, 1]);
  // MOVE: AC
  pide(4);
  reloj.t += 20;
  expect(pide(0)).toMatchObject({ numero: 2, resultado: 2 });
  expect(aparato.funcion).toBe(2);
  // right, left and AUTO in voltage without the looks: 8 (the simulated image never has them unless a test says)
  for (const c of [14, 13, 2]) {
    pide(c);
    reloj.t += 20;
    expect(pide(0), `código ${c}`).toMatchObject({ resultado: 8, codigo: c });
  }
  expect(aparato.entrada).toBe(1);
  // with the looks and no run under 1 V: 5; with the run: sent
  f.opciones = { miradas: { continua: 300, alterna: 300 } };
  pide(14);
  reloj.t += 20;
  expect(pide(0)).toMatchObject({ resultado: 5 });
  f.opciones = { miradas: { continua: 300, alterna: 300, racha: true } };
  pide(14);
  reloj.t += 20;
  expect(pide(0)).toMatchObject({ resultado: 2 });
  expect(aparato.entrada).toBe(2);
  f.opciones = {};
  // a code outside the mode's list: 3 (22 in the multimeter; 3 in the oscilloscope)
  pide(22);
  reloj.t += 20;
  expect(pide(0)).toMatchObject({ resultado: 3 });
  // left in temperature: 8
  aparato.entrada = 5;
  pide(13);
  reloj.t += 20;
  expect(pide(0)).toMatchObject({ resultado: 8 });
  // the blue key: HOLD on and off
  pide(15);
  reloj.t += 20;
  expect(pide(0)).toMatchObject({ resultado: 2 });
  expect(aparato.hold).toBe(true);
  // busy: 4
  f.opciones = { ocupado: true };
  pide(15);
  reloj.t += 20;
  expect(pide(0)).toMatchObject({ resultado: 4 });
  // a key held: it waits, another order is refused with 7 (not stored, the waiting one's number), expiry at 1 s → 6
  f.opciones = { teclaFisica: true };
  const n = pide(15).numero!;
  reloj.t += 500;
  expect(pide(0)).toMatchObject({ numero: n, resultado: 1 });
  expect(pide(4)).toMatchObject({ numero: n, resultado: 7, codigo: 15 });
  reloj.t += 600;
  expect(pide(0)).toMatchObject({ numero: n, resultado: 6 });
  // the number goes on (7 did not count) and wraps at 256
  f.opciones = {};
  expect(pide(15).numero).toBe((n + 1) & 0xff);
  f.numero = 255;
  reloj.t += 20;
  pide(0);
  expect(pide(15).numero).toBe(0);
  // a change of mode: the host is told (its re-enumeration); the multimeter starts in Automático
  const cambios: number[] = [];
  f.alCambiarModo = (m) => cambios.push(m);
  reloj.t += 20;
  pide(19);
  reloj.t += 20;
  expect(pide(0)).toMatchObject({ resultado: 2, modo: 3 });
  pide(17);
  reloj.t += 20;
  pide(0);
  expect(cambios).toEqual([3, 1]);
  expect([aparato.modo, aparato.entrada, aparato.hold]).toEqual([1, 0, false]);
  // the oscilloscope with a panel up only takes MENU; the screen of the modes, nothing
  aparato.modo = 9;
  pide(17);
  reloj.t += 20;
  expect(pide(0)).toMatchObject({ resultado: 3 });
  aparato.modo = 0;
  pide(18);
  reloj.t += 20;
  expect(pide(0)).toMatchObject({ resultado: 3 });
});

// ------------------------------------------------------------------ the procedure on the simulated bench

/** Every KEY request the bench received: in the set, through the filter, none refused by it. */
function soloPermitidas(sim: BancoSimulado): number[] {
  expect(sim.fueraDeFiltro).toEqual([]);
  for (const r of sim.peticionesTecla) {
    expect(permitidaEnLaAplicacion(r)).toBe(true);
    expect(PERMITIDAS).toContain(r[2]);
  }
  return sim.peticionesTecla.map((r) => r[2]!).filter((c) => c !== 0);
}

/**
 * Every key the simulated image sent landed where the decision assumed it would: 14 only in the multimeter's
 * Automático, 4 only in its voltage entry, 15 only with HOLD on, 17/18/19 only from a mode whose list has them, nothing
 * with PRM on. The cases that break it, as «código@estado» (empty: none).
 */
function enSuSitio(f: FirmwareTeclas): string[] {
  const mal: string[] = [];
  for (const k of f.log) {
    const ok =
      k.codigo === 14
        ? k.modo === 1 && k.entrada === 0 && !k.hold && !k.prm
        : k.codigo === 4
          ? k.modo === 1 && k.entrada === 1 && (k.funcion === 1 || k.funcion === 2) && !k.hold && !k.prm
          : k.codigo === 15
            ? k.modo === 1 && k.hold && !k.prm
            : k.codigo === 17
              ? [2, 3].includes(k.modo)
              : k.codigo === 18
                ? [1, 3].includes(k.modo)
                : k.codigo === 19
                  ? [1, 2].includes(k.modo)
                  : false;
    if (!ok) mal.push(`${k.codigo}@${JSON.stringify(k)}`);
  }
  return mal;
}

const MULTIMETRO_DC: Objetivo[] = [{ tipo: 'modo', modo: 1 }, { tipo: 'sin-hold' }, { tipo: 'tension', funcion: 1 }];
const MULTIMETRO_AC: Objetivo[] = [{ tipo: 'modo', modo: 1 }, { tipo: 'sin-hold' }, { tipo: 'tension', funcion: 2 }];

test('procedimiento: Automático → continua, → alterna, quitar el HOLD; cada tecla confirmada antes de la siguiente', async () => {
  const dc = new BancoSimulado({ teclas: true, entradaFnirsi: 0 });
  const r1 = await llevarConTeclas(dc.teclas()!, MULTIMETRO_DC);
  expect(r1).toMatchObject({ ok: true, pulsadas: [14], motivo: '', hecho: 'La aplicación ha puesto el FNIRSI en el multímetro, tensión continua.' });
  expect([dc.entradaFnirsi, dc.funcionFnirsi]).toEqual([1, 'vdc']);
  expect(soloPermitidas(dc)).toEqual([14]);
  // one order at a time: before the key, its state was asked twice (0: the query that opens it, then the check right
  // before it); after it, asked until sent
  expect(dc.peticionesTecla.map((r) => r[2])).toEqual([0, 0, 14, 0]);
  expect(enSuSitio(dc.firmware)).toEqual([]);

  const ac = new BancoSimulado({ teclas: true, entradaFnirsi: 0, funcionFnirsi: 'vdc' });
  const r2 = await llevarConTeclas(ac.teclas()!, MULTIMETRO_AC);
  expect(r2).toMatchObject({ ok: true, pulsadas: [14, 4], hecho: 'La aplicación ha puesto el FNIRSI en el multímetro, tensión alterna.' });
  expect(ac.funcionFnirsi).toBe('vac');
  expect(soloPermitidas(ac)).toEqual([14, 4]);

  const hold = new BancoSimulado({ teclas: true, funcionFnirsi: 'vac', holdFnirsi: true });
  const r3 = await llevarConTeclas(hold.teclas()!, MULTIMETRO_DC);
  expect(r3).toMatchObject({ ok: true, pulsadas: [15, 4], hecho: 'La aplicación ha puesto el FNIRSI en el multímetro, tensión continua. También le ha quitado el HOLD.' });
  expect([hold.holdFnirsi, hold.funcionFnirsi]).toEqual([false, 'vdc']);
  // already there: nothing is sent at all
  const ya = new BancoSimulado({ teclas: true, funcionFnirsi: 'vdc' });
  expect(await llevarConTeclas(ya.teclas()!, MULTIMETRO_DC)).toMatchObject({ ok: true, pulsadas: [], hecho: '' });
  expect(ya.peticionesTecla).toEqual([]);
});

test('procedimiento: cambio de modo con el enlace perdido y de vuelta; y sin vuelta en 10 s', async () => {
  const sim = new BancoSimulado({ teclas: true, modo: 3, funcionFnirsi: 'vdc', reenumeracionMs: 1500 });
  const t0 = sim.t;
  const r = await llevarConTeclas(sim.teclas()!, MULTIMETRO_DC);
  // 17, the link lost and back (a new session), the multimeter in Automático: right
  expect(r).toMatchObject({ ok: true, pulsadas: [17, 14], hecho: 'La aplicación ha puesto el FNIRSI en el multímetro, tensión continua.' });
  expect(sim.sesiones).toBe(2);
  expect([sim.modoNumero, sim.entradaFnirsi]).toEqual([1, 1]);
  expect(soloPermitidas(sim)).toEqual([17, 14]);
  expect(sim.t - t0).toBeLessThan(8000);

  const nunca = new BancoSimulado({ teclas: true, modo: 2, reenumeracionMs: -1 });
  const t1 = nunca.t;
  const r2 = await llevarConTeclas(nunca.teclas()!, [{ tipo: 'modo', modo: 1 }]);
  expect(r2).toMatchObject({ ok: false, enlacePerdido: true, pulsadas: [] });
  expect(r2.motivo).toBe('se ha perdido la conexión con el FNIRSI y no ha vuelto en 10 s');
  // bounded: the 10 s and little more
  expect(nunca.t - t1).toBeGreaterThanOrEqual(LIMITES_TECLAS.enlace);
  expect(nunca.t - t1).toBeLessThan(LIMITES_TECLAS.enlace + 2000);
  expect(soloPermitidas(nunca)).toEqual([17]);
});

test('procedimiento: ocupado y tecla pulsada, un solo reintento; PRM, otra entrada y una imagen sin el bit 7, ninguna tecla', async () => {
  const ocupado = new BancoSimulado({ teclas: true, entradaFnirsi: 0, condicionesTeclas: { ocupado: true } });
  const r1 = await llevarConTeclas(ocupado.teclas()!, MULTIMETRO_DC);
  expect(r1).toMatchObject({ ok: false, motivo: 'el FNIRSI estaba ocupado', pulsadas: [] });
  expect(soloPermitidas(ocupado)).toEqual([14, 14]);

  const pulsada = new BancoSimulado({ teclas: true, entradaFnirsi: 0, condicionesTeclas: { teclaFisica: true } });
  const t0 = pulsada.t;
  const r2 = await llevarConTeclas(pulsada.teclas()!, MULTIMETRO_DC);
  expect(r2).toMatchObject({ ok: false, motivo: 'hay una tecla pulsada' });
  expect(soloPermitidas(pulsada)).toEqual([14, 14]);
  expect(pulsada.t - t0).toBeLessThan(6000);

  const prm = new BancoSimulado({ teclas: true, entradaFnirsi: 0, prmFnirsi: true, holdFnirsi: true });
  expect(await llevarConTeclas(prm.teclas()!, MULTIMETRO_DC)).toMatchObject({ ok: false, motivo: 'tiene puesta la referencia de PRM', pulsadas: [] });
  expect(prm.peticionesTecla).toEqual([]);

  const ohm = new BancoSimulado({ teclas: true, funcionFnirsi: 'ohm' });
  expect(await llevarConTeclas(ohm.teclas()!, MULTIMETRO_DC)).toMatchObject({ ok: false, motivo: 'no está en Automático ni en tensión' });
  expect(ohm.peticionesTecla).toEqual([]);

  // a link image without bit 7: no link for keys at all
  expect(new BancoSimulado({ entradaFnirsi: 0 }).teclas()).toBeNull();
  // the screen of the modes (0) or a panel up (9): no key changes the mode from there
  const panel = new BancoSimulado({ teclas: true, modo: 9 });
  expect(await llevarConTeclas(panel.teclas()!, [{ tipo: 'modo', modo: 1 }])).toMatchObject({ ok: false, motivo: 'desde el modo en que está el FNIRSI no hay tecla para ese cambio' });
  expect(panel.peticionesTecla).toEqual([]);
});

test('procedimiento: otra orden esperando (7), rechazos 3 y 8, y una regla que cambia entre la decisión y el envío', async () => {
  // 7: an order of someone else is stored right before the app's key (a key held keeps it waiting)
  const condiciones: { teclaFisica?: boolean } = {};
  const siete = new BancoSimulado({ teclas: true, entradaFnirsi: 0, condicionesTeclas: condiciones });
  const e7 = siete.teclas()!;
  const intercalada: EnlaceTeclas = {
    ...e7,
    pedir: async (codigo) => {
      if (codigo === 14) {
        condiciones.teclaFisica = true;
        const r = new Uint8Array(64);
        r.set([ORDEN_TECLA, 200, 15, 0, 0x4b, 0x45, 0x59, 0x31]);
        siete.firmware.peticion(r);
      }
      return e7.pedir(codigo);
    },
  };
  const r7 = await llevarConTeclas(intercalada, MULTIMETRO_DC);
  expect(r7).toMatchObject({ ok: false, motivo: 'el FNIRSI tenía otra orden de tecla esperando' });
  expect(siete.entradaFnirsi).toBe(0);

  // 3 and 8: the instrument changes by hand in the same instant the order is stored (the app decided on what it saw):
  // the image refuses at its scan, and the app does not try again
  for (const [codigo, cambio, texto] of [
    [17, (sim: BancoSimulado) => (sim.modoNumero = 9), 'el FNIRSI no admite esa tecla en el modo en que está'],
    [14, (sim: BancoSimulado) => (sim.entradaFnirsi = 1), 'el FNIRSI no deja salir de la entrada de tensión sin sus dos «miradas»'],
  ] as const) {
    const sim = new BancoSimulado({ teclas: true, entradaFnirsi: 0, modo: codigo === 17 ? 3 : 1 });
    const e = sim.teclas()!;
    const amano: EnlaceTeclas = {
      ...e,
      pedir: async (c) => {
        const r = await e.pedir(c);
        if (c === codigo) cambio(sim);
        return r;
      },
    };
    const r = await llevarConTeclas(amano, codigo === 17 ? [{ tipo: 'modo', modo: 1 }] : MULTIMETRO_DC);
    expect(r).toMatchObject({ ok: false, motivo: texto, pulsadas: [] });
    // never retried: one key sent
    expect(soloPermitidas(sim)).toEqual([codigo]);
  }

  // the rule checked again at the moment of sending (here PRM put on in between): nothing leaves
  const prm = new BancoSimulado({ teclas: true, entradaFnirsi: 0 });
  const ep = prm.teclas()!;
  const cambia: EnlaceTeclas = {
    ...ep,
    pedir: async (codigo) => {
      if (codigo === 14) prm.prmFnirsi = true;
      return ep.pedir(codigo);
    },
  };
  const rp = await llevarConTeclas(cambia, MULTIMETRO_DC);
  expect(rp.ok).toBe(false);
  expect(rp.motivo).toContain('referencia de PRM');
  expect(soloPermitidas(prm)).toEqual([]);

  // one procedure at a time on a link
  const dos = new BancoSimulado({ teclas: true, entradaFnirsi: 0 });
  const a = llevarConTeclas(dos.teclas()!, MULTIMETRO_DC);
  const b = await llevarConTeclas(dos.teclas()!, MULTIMETRO_DC);
  expect(b).toMatchObject({ ok: false, motivo: 'la aplicación ya está pulsando otra tecla del FNIRSI' });
  expect((await a).ok).toBe(true);
});


// ------------------------------------------------------------------ the safety review of 3.1 (simulated bench)

test('revisión I4: el simulador explora con el tiempo, mantiene el bus si se le pide y da tramas con retraso', async () => {
  // the scan runs with the virtual clock, not only when the app asks
  const sim = new BancoSimulado({ teclas: true, entradaFnirsi: 0 });
  const r = new Uint8Array(64);
  r.set([ORDEN_TECLA, 1, 14, 0, 0x4b, 0x45, 0x59, 0x31]);
  sim.firmware.peticion(r);
  expect(sim.firmware.resultado).toBe(1);
  await sim.esperar(20);
  expect([sim.firmware.resultado, sim.entradaFnirsi]).toEqual([2, 1]);
  // a key pressed by hand holds an order 300 ms
  sim.firmware.aMano(15);
  r[2] = 15;
  sim.firmware.peticion(r);
  await sim.esperar(200);
  expect(sim.firmware.resultado).toBe(1);
  await sim.esperar(150);
  expect(sim.firmware.resultado).toBe(2);
  // a change of mode by a key that keeps the bus (the link held, patch 7 on): no new session
  const mantiene = new BancoSimulado({ teclas: true, modo: 3, teclasMantienenBus: true });
  const rm = await llevarConTeclas(mantiene.teclas()!, [{ tipo: 'modo', modo: 1 }]);
  expect(rm).toMatchObject({ ok: true, pulsadas: [17] });
  expect([mantiene.sesiones, mantiene.fnirsiConectado]).toEqual([1, true]);
  // late frames: the state the keys are decided from shows the instrument as it was
  const tarde = new BancoSimulado({ teclas: true, entradaFnirsi: 0, retrasoTramas: 500 });
  await tarde.esperar(1000);
  tarde.entradaFnirsi = 1;
  expect(tarde.estadoTeclas()?.multimetro?.entrada).toBe(0);
  await tarde.esperar(700);
  expect(tarde.estadoTeclas()?.multimetro?.entrada).toBe(1);
});

test('revisión B1: tras un cambio de modo que mantiene el bus, se decide con tramas nuevas (17, 14, 4 y cada una en su sitio)', async () => {
  // the multimeter was in voltage DC; the generator now (the frames of the multimeter, 400 ms late)
  const sim = new BancoSimulado({ teclas: true, modo: 3, entradaFnirsi: 1, funcionFnirsi: 'vdc', teclasMantienenBus: true, retrasoTramas: 400 });
  await sim.esperar(1000);
  const r = await llevarConTeclas(sim.teclas()!, MULTIMETRO_AC);
  expect(r).toMatchObject({ ok: true, pulsadas: [17, 14, 4], hecho: 'La aplicación ha puesto el FNIRSI en el multímetro, tensión alterna.' });
  expect(sim.sesiones).toBe(1);
  expect(enSuSitio(sim.firmware)).toEqual([]);
  expect(soloPermitidas(sim)).toEqual([17, 14, 4]);
  expect([sim.modoNumero, sim.entradaFnirsi, sim.funcionFnirsi]).toEqual([1, 1, 'vac']);
});

test('revisión I1: la consulta justo antes de la tecla manda; si el FNIRSI ha cambiado, ninguna tecla', async () => {
  // frames 800 ms late: what the stream shows is behind the instrument
  const prepara = async (o: ConstructorParameters<typeof BancoSimulado>[0], mano: (sim: BancoSimulado) => void) => {
    const sim = new BancoSimulado({ teclas: true, retrasoTramas: 800, ...o });
    await sim.esperar(1000);
    mano(sim);
    return sim;
  };
  // HOLD on in the multimeter, and the user goes to the oscilloscope by hand: no blue key (it would stop the scope)
  const a = await prepara({ funcionFnirsi: 'vdc', holdFnirsi: true }, (sim) => (sim.modoNumero = 2));
  expect(await llevarConTeclas(a.teclas()!, [{ tipo: 'sin-hold' }])).toMatchObject({ ok: false, motivo: 'el modo del FNIRSI ha cambiado mientras la aplicación preparaba la tecla', pulsadas: [] });
  expect(soloPermitidas(a)).toEqual([]);
  // Automático seen, the user already in the voltage entry: no right (it would need the two looks, or leave it)
  const b = await prepara({ entradaFnirsi: 0 }, (sim) => {
    sim.entradaFnirsi = 1;
    sim.funcionFnirsi = 'vdc';
  });
  expect(await llevarConTeclas(b.teclas()!, MULTIMETRO_AC)).toMatchObject({ ok: false, motivo: 'el multímetro del FNIRSI ya no está en Automático', pulsadas: [] });
  expect(soloPermitidas(b)).toEqual([]);
  // DC seen, the user already in AC: no MOVE (it would take it back to DC)
  const c = await prepara({ funcionFnirsi: 'vdc' }, (sim) => (sim.funcionFnirsi = 'vac'));
  expect(await llevarConTeclas(c.teclas()!, MULTIMETRO_AC)).toMatchObject({ ok: false, motivo: 'el multímetro del FNIRSI ha cambiado de función mientras la aplicación preparaba la tecla', pulsadas: [] });
  expect(soloPermitidas(c)).toEqual([]);
  expect(c.funcionFnirsi).toBe('vac');
  // the same with frames on time: the frame that arrives after the query shows the change, and nothing is pressed
  const d = new BancoSimulado({ teclas: true, entradaFnirsi: 0 });
  const ed = d.teclas()!;
  const amano: EnlaceTeclas = {
    ...ed,
    pedir: async (codigo) => {
      const r = await ed.pedir(codigo);
      if (codigo === 0 && d.peticionesTecla.length === 1) d.entradaFnirsi = 1;
      return r;
    },
  };
  expect(await llevarConTeclas(amano, MULTIMETRO_AC)).toMatchObject({ ok: false, motivo: 'el FNIRSI ha cambiado mientras la aplicación preparaba la tecla', pulsadas: [] });
  expect(soloPermitidas(d)).toEqual([]);
});

test('revisión I2: solo confirma lo que llega después de «enviada»; una mano en medio se dice y no se vuelve a pulsar', async () => {
  // the blue key stored, and a hand presses it while the order waits for its scan (the image waits 300 ms after a
  // physical key): the frames in between show HOLD off, but the app's key then puts it back on. Frames show the
  // instrument at their own time (retrasoTramas 0), and every phase of the 170 ms frame grid is tried
  for (const [o, objetivos, codigo, texto, fase] of [
    [{ funcionFnirsi: 'vdc' as const, holdFnirsi: true }, [{ tipo: 'sin-hold' }], 15, 'después de la tecla azul el multímetro del FNIRSI sigue en HOLD (o se ha pulsado a la vez una tecla del FNIRSI: compruébelo en su pantalla)'],
    [{ funcionFnirsi: 'vdc' as const }, MULTIMETRO_AC, 4, 'después de MOVE el multímetro del FNIRSI sigue en la misma función (o se ha pulsado a la vez una tecla del FNIRSI: compruébelo en su pantalla)'],
  ].flatMap((c) => Array.from({ length: 17 }, (_, k) => [...c, k * 10] as const))) {
    const sim = new BancoSimulado({ teclas: true, retrasoTramas: 0, ...(o as object) });
    await sim.esperar(1000 + fase);
    const e = sim.teclas()!;
    const mano: EnlaceTeclas = {
      ...e,
      pedir: async (c) => {
        const r = await e.pedir(c);
        if (c === codigo) sim.en(5, () => sim.firmware.aMano(codigo));
        return r;
      },
    };
    const r = await llevarConTeclas(mano, objetivos as readonly Objetivo[]);
    expect(r, `fase ${fase}`).toMatchObject({ ok: false, motivo: texto, pulsadas: [] });
    // one key from the app, never a second one
    expect(soloPermitidas(sim)).toEqual([codigo]);
    // (the image sent it 300 ms after the hand, on what the hand had left: the app says so instead of claiming it)
    expect(sim.firmware.log).toHaveLength(1);
  }
  // HOLD back on after the app removed it and saw it removed: the blue key is not sent a second time
  const sim = new BancoSimulado({ teclas: true, funcionFnirsi: 'vdc', holdFnirsi: true });
  const e = sim.teclas()!;
  let enviadaEn = 0;
  let confirmado = false;
  let hecho = false;
  const vuelve: EnlaceTeclas = {
    ...e,
    pedir: async (c) => {
      const r = await e.pedir(c);
      if (c === 0 && r.codigo === 15 && r.resultado === 2 && !enviadaEn) enviadaEn = sim.t;
      return r;
    },
    estado: () => {
      if (confirmado && !hecho) {
        hecho = true;
        sim.firmware.aMano(15);
      }
      const s = e.estado();
      if (enviadaEn && s?.multimetro && s.multimetro.hora > enviadaEn && !s.multimetro.hold) confirmado = true;
      return s;
    },
  };
  const r = await llevarConTeclas(vuelve, [{ tipo: 'sin-hold' }]);
  expect(r).toMatchObject({ ok: false, motivo: 'después de «tecla azul» el FNIRSI no ha quedado como se pedía', pulsadas: [15] });
  expect(soloPermitidas(sim)).toEqual([15]);
  expect(sim.holdFnirsi).toBe(true);
});

test('revisión I2: el modo cambiado mientras la tecla del multímetro salía se dice y se para', async () => {
  // the blue key goes out, and the user goes to the oscilloscope right after: the answer with result 2 says mode 2
  const sim = new BancoSimulado({ teclas: true, funcionFnirsi: 'vdc', holdFnirsi: true });
  const e = sim.teclas()!;
  const mano: EnlaceTeclas = {
    ...e,
    pedir: async (c) => {
      const r = await e.pedir(c);
      if (c === 15) sim.en(50, () => (sim.modoNumero = 2));
      return r;
    },
  };
  expect(await llevarConTeclas(mano, MULTIMETRO_DC)).toMatchObject({ ok: false, motivo: 'el modo del FNIRSI ha cambiado durante la orden de tecla', pulsadas: [] });
  expect(soloPermitidas(sim)).toEqual([15]);
});

test('revisión M1: el plazo del resultado cuenta desde la respuesta; la tecla nunca sale después de pedirla a mano', async () => {
  // the request reaches the instrument 1,4 s late (a slow link), and a key is held 0,4 s more: the order goes out
  // at about 1,8 s from sending; the app waits for it (before, it gave up at 1,5 s and told the user to do it)
  const condiciones: { teclaFisica?: boolean } = { teclaFisica: true };
  const sim = new BancoSimulado({ teclas: true, entradaFnirsi: 0, condicionesTeclas: condiciones });
  const e = sim.teclas()!;
  const lento: EnlaceTeclas = {
    ...e,
    pedir: async (c) => {
      if (c !== 14) return e.pedir(c);
      await sim.esperar(1400);
      const r = await e.pedir(c);
      sim.en(400, () => (condiciones.teclaFisica = false));
      return r;
    },
  };
  const r = await llevarConTeclas(lento, MULTIMETRO_DC);
  expect(r).toMatchObject({ ok: true, pulsadas: [14] });
  expect(soloPermitidas(sim)).toEqual([14]);
  // a key held all along: the order expires at 1 s from being stored (6), and only then the app gives up
  const siempre = new BancoSimulado({ teclas: true, entradaFnirsi: 0, condicionesTeclas: { teclaFisica: true } });
  const es = siempre.teclas()!;
  let guardada = 0;
  const lento2: EnlaceTeclas = {
    ...es,
    pedir: async (c) => {
      if (c !== 14) return es.pedir(c);
      await siempre.esperar(1400);
      guardada = siempre.t;
      return es.pedir(c);
    },
  };
  const r2 = await llevarConTeclas(lento2, MULTIMETRO_DC, { limites: { reintento: 500 } });
  expect(r2).toMatchObject({ ok: false, motivo: 'hay una tecla pulsada', pulsadas: [] });
  // (the last order was followed to its expiry, after the app's own 1,5 s from sending had passed)
  expect(siempre.t - guardada).toBeGreaterThanOrEqual(1000);
  expect(siempre.firmware.resultado).toBe(6);
});

test('revisión I3 y M4: el permiso se mira antes de cada tecla; sin permiso o sin dueño, nada sale', async () => {
  // the user turns the setting off right after the blue key: the right is never sent
  let permitido = true;
  const sim = new BancoSimulado({ teclas: true, entradaFnirsi: 0, holdFnirsi: true });
  const e = sim.teclas()!;
  const quita: EnlaceTeclas = {
    ...e,
    pedir: async (c) => {
      const r = await e.pedir(c);
      if (c === 15) permitido = false;
      return r;
    },
  };
  const r = await llevarConTeclas(quita, MULTIMETRO_DC, { permitido: () => permitido });
  expect(r).toMatchObject({ ok: false, motivo: TEXTO_SIN_PERMISO });
  expect(soloPermitidas(sim)).toEqual([15]);
  // off from the start, or a function that fails: nothing at all
  const no = new BancoSimulado({ teclas: true, entradaFnirsi: 0 });
  expect(await llevarConTeclas(no.teclas()!, MULTIMETRO_DC, { permitido: () => false })).toMatchObject({ ok: false, motivo: TEXTO_SIN_PERMISO });
  expect(await llevarConTeclas(no.teclas()!, MULTIMETRO_DC, { permitido: () => { throw new Error('x'); } })).toMatchObject({ ok: false, motivo: TEXTO_SIN_PERMISO });
  expect(no.peticionesTecla).toEqual([]);
  // M4: a link object that did not take the key orders cannot send anything
  const sinDueno = new BancoSimulado({ teclas: true, entradaFnirsi: 0 });
  await expect(sinDueno.teclas()!.pedir(0)).rejects.toThrow('ya está pulsando otra tecla');
  const a = sinDueno.teclas()!;
  const b = sinDueno.teclas()!;
  expect(a.tomar()).toBe(true);
  expect(b.tomar()).toBe(false);
  await expect(b.pedir(0)).rejects.toThrow('ya está pulsando otra tecla');
  a.soltar();
  expect(sinDueno.peticionesTecla).toEqual([]);
});

test('revisión I3: la receta deja de pulsar teclas en cuanto se quita el permiso; sin función de permiso, ninguna', async () => {
  // off right after the change of mode: no right, the user is asked, and the run ends when it is done by hand
  let permitido = true;
  const sim = new BancoSimulado({ teclas: true, modo: 3, entradaFnirsi: 0, obediente: null, brymen: false });
  const cambiar = sim.firmware.alCambiarModo;
  sim.firmware.alCambiarModo = (m) => {
    permitido = false;
    cambiar?.(m);
  };
  sim.en(30_000, () => (sim.entradaFnirsi = 1));
  const a = ejecutor(sim, { permitirTeclas: () => permitido });
  const ra = await a.e.ejecutar();
  expect(ra.fase).toBe('terminada');
  expect(soloPermitidas(sim)).toEqual([17]);
  expect(a.textos().some((t) => t.includes(textoSinTeclas(TEXTO_SIN_PERMISO)))).toBe(true);
  // no function: no keys (the default is «no»)
  const sin = new BancoSimulado({ teclas: true, modo: 3, funcionFnirsi: 'vdc', brymen: false });
  const b = ejecutor(sin, { permitirTeclas: undefined });
  expect((await b.e.ejecutar()).fase).toBe('terminada');
  expect(sin.peticionesTecla).toEqual([]);
});

test('revisión M7: con PRM, el aviso de PRM antes que una guarda sacada de la pantalla relativa', () => {
  const l = decodificarMultimetro(deHex(MULTIMETRO.pila9V!));
  // Auto with PRM: the display is relative, it says nothing of the selector
  const auto = { ...l, funcion: 'auto' as const, prm: true, fiable: false, motivo: TEXTO_PRM, pantalla: { ...l.pantalla, unidad: 'A' as const, prefijo: 'm' as const } };
  expect(valorFnirsiMultimetro(auto, 'V DC')).toEqual({ valor: null, cuenta: 0, aviso: TEXTO_PRM });
  const fm = (lectura: unknown) => ({ conectado: true, modo: 'multimetro' as const, mantiene: true, parche: 9, ondasAMedida: true, frecuenciaUsb: true, entradaUsb: 17, generador: null, lectura });
  const q = { fnirsi: 'vdc', brymen: null, generador: false, amplitud: null, frecuencia: null } as never;
  const ch = comprobacionesPrevias(fm(auto) as never, { conectado: false, lectura: null } as never, q);
  expect(ch.find((c) => c.ok === false)?.texto).toBe(TEXTO_PRM);
  // without PRM the same display in Auto is a current position: the guard stops it
  const sinPrm = { ...auto, prm: false };
  expect(valorFnirsiMultimetro(sinPrm, 'V DC').aviso).toMatch(/^Alto: /);
  // a current position of the selector (its function, not the display) is still said first
  const corriente = { ...auto, funcion: 'madc' as const };
  expect(valorFnirsiMultimetro(corriente, 'V DC').aviso).toMatch(/^Alto: /);
});

// ------------------------------------------------------------------ the executor with keys

const RECETA_DC: Pick<FiguraMedida, 'receta' | 'requiere' | 'sin_receta'> = {
  requiere: { fnirsi: true, brymen: false },
  receta: [
    { accion: 'modo', instrumento: 'fnirsi', modo: 'multimetro' },
    { accion: 'medir', instrumento: 'fnirsi', magnitud: 'V DC', a: 'y', lecturas: 3 },
  ],
};

function ejecutor(sim: BancoSimulado, extra: { permitirTeclas?: () => boolean } = {}, receta = RECETA_DC) {
  const progresos: ProgresoReceta[] = [];
  const e = new EjecutorReceta(receta, {
    backend: sim,
    eleccion: { fnirsi: true, brymen: false },
    interfaz: { manual: async () => ({}) },
    alProgreso: (p) => progresos.push({ ...p }),
    permitirTeclas: () => true,
    ...extra,
  });
  return { e, progresos, textos: () => progresos.map((p) => `${p.texto} | ${p.aviso}`) };
}

test('la receta con órdenes de tecla: el modo y el multímetro los pone la aplicación y lo dice en una línea', async () => {
  const sim = new BancoSimulado({ teclas: true, modo: 3, funcionFnirsi: 'vdc', obediente: null, brymen: false });
  const { e, textos } = ejecutor(sim);
  const r = await e.ejecutar();
  expect(r.fase).toBe('terminada');
  expect(r.series.y!.puntos).toHaveLength(1);
  expect(textos().some((t) => t.startsWith('La aplicación ha puesto el FNIRSI en el multímetro.'))).toBe(true);
  expect(textos().some((t) => t.includes('La aplicación ha puesto el FNIRSI en el multímetro, tensión continua.'))).toBe(true);
  expect(r.avisos).toContain('Órdenes de tecla enviadas al FNIRSI: al multímetro.');
  expect(r.avisos).toContain('Órdenes de tecla enviadas al FNIRSI: derecha.');
  expect(soloPermitidas(sim)).toEqual([17, 14]);
  // nothing was asked of the user by hand
  expect(sim.pedidos).toEqual([]);
});

test('la receta: si la tecla falla, la instrucción a mano con el porqué; con el «no» del usuario, como en la 3.0; con PRM, espera', async () => {
  // busy: the reason, then the manual instruction; the user does it by hand and the step goes on
  const sim = new BancoSimulado({ teclas: true, funcionFnirsi: 'vdc', entradaFnirsi: 0, obediente: null, brymen: false, condicionesTeclas: { ocupado: true } });
  sim.en(20_000, () => (sim.entradaFnirsi = 1));
  const a = ejecutor(sim);
  const r = await a.e.ejecutar();
  expect(r.fase).toBe('terminada');
  expect(a.textos().some((t) => t.includes('La aplicación no ha podido hacerlo con una orden de tecla: el FNIRSI estaba ocupado. El multímetro del FNIRSI está en Automático'))).toBe(true);
  expect(soloPermitidas(sim)).toEqual([14, 14]);

  // the user said no: no key at all, the 3.0 manual wait
  const no = new BancoSimulado({ teclas: true, modo: 3, funcionFnirsi: 'vdc', brymen: false });
  const b = ejecutor(no, { permitirTeclas: () => false });
  expect((await b.e.ejecutar()).fase).toBe('terminada');
  expect(no.peticionesTecla).toEqual([]);
  expect(no.pedidos).toEqual(['fnirsi:multimetro']);
  expect(b.textos().some((t) => t.startsWith('Ponga el FNIRSI en el multímetro.'))).toBe(true);

  // an image without bit 7: the same
  const sin = new BancoSimulado({ modo: 3, funcionFnirsi: 'vdc', brymen: false });
  expect((await ejecutor(sin).e.ejecutar()).fase).toBe('terminada');
  expect(sin.peticionesTecla).toEqual([]);

  // PRM on: no key, the reading is not taken until the user removes it
  const prm = new BancoSimulado({ teclas: true, funcionFnirsi: 'vdc', prmFnirsi: true, brymen: false });
  prm.en(5000, () => (prm.prmFnirsi = false));
  const c = ejecutor(prm);
  const rc = await c.e.ejecutar();
  expect(rc.fase).toBe('terminada');
  expect(c.textos().some((t) => t.includes(TEXTO_PRM))).toBe(true);
  expect(soloPermitidas(prm)).toEqual([]);
  // every reading kept came after PRM was removed
  expect(rc.series.y!.puntos[0]!.n).toBe(3);
});

// ------------------------------------------------------------------ PRM in the decoder and the readers

test('PRM: la lectura nunca es «fiable», y nadie la toma como medida', () => {
  const pila = deHex(MULTIMETRO.pila9V!);
  const conPrm = Uint8Array.from(pila, (x, k) => (k === 24 + 21 ? 1 : k === 24 + 16 ? 0 : x));
  const l = decodificarMultimetro(conPrm);
  expect([l.prm, l.fiable, l.motivo]).toEqual([true, false, TEXTO_PRM]);
  expect(TEXTO_PRM).toBe('Quite la referencia de PRM: pulse PRM en el FNIRSI.');
  // without it, as before
  expect(decodificarMultimetro(pila)).toMatchObject({ prm: false, fiable: true });
  // HOLD and PRM: PRM is said first
  const ambos = Uint8Array.from(conPrm, (x, k) => (k === 24 + 20 ? 1 : x));
  expect(decodificarMultimetro(ambos).motivo).toBe(TEXTO_PRM);
  // the recipes, the sweeps' checks, the bench strip
  expect(valorFnirsiMultimetro(l, 'V DC')).toEqual({ valor: null, cuenta: 0, aviso: TEXTO_PRM });
  const fm = { conectado: true, modo: 'multimetro' as const, mantiene: true, parche: 9, ondasAMedida: true, frecuenciaUsb: true, entradaUsb: 17, generador: null, lectura: l };
  const ch = comprobacionesPrevias(fm as never, { conectado: false, lectura: null } as never, { fnirsi: 'vdc', brymen: null, generador: false, amplitud: null, frecuencia: null } as never);
  expect(ch.some((c) => c.ok === false && c.texto === TEXTO_PRM)).toBe(true);
  const tarjeta = estadoFnirsi(
    {
      disponible: true,
      estado: 'conectado',
      mensaje: '',
      nombre: '2C53T stock-link',
      info: { parche: 9, protocolo: 1, entradaUsb: 17, entradasMenu: 5, estadoEnFlujo: true, frecuenciaUsb: true, ondasAMedida: true, mantenerEnlace: true, ordenesTecla: true, pantallasImagen: [true, true] },
      mantiene: true,
      modo: 'multimetro',
      modoNumero: 1,
      multimetro: ambos.length ? decodificarMultimetro(ambos) : null,
      trazas: [null, null],
      generador: null,
      frecuenciaFijada: null,
      enMarcha: null,
    },
    true,
  );
  expect(tarjeta.aviso).toBe(TEXTO_PRM);
  expect(tarjeta.vivo).toBe(false);
  expect(tarjeta.lineas.find((x) => x.id === 'teclas')?.valor).toMatch(/^sí: la aplicación puede cambiar el modo/);
  expect(tarjeta.lineas.find((x) => x.id === 'pantallas')?.valor).toContain('dos pantallas (bits 5 y 6)');
  const sinTeclas = estadoFnirsi({ ...(tarjeta as never), disponible: true, estado: 'conectado', mensaje: '', nombre: '', info: { parche: 8, protocolo: 1, entradaUsb: 17, entradasMenu: 5, estadoEnFlujo: true, frecuenciaUsb: true, ondasAMedida: true, mantenerEnlace: true }, mantiene: true, modo: 'generador', modoNumero: 3, multimetro: null, trazas: [null, null], generador: null, frecuenciaFijada: null, enMarcha: null }, true);
  expect(sinTeclas.lineas.find((x) => x.id === 'teclas')?.valor).toMatch(/^no: la imagen de su enlace no las tiene/);
  expect(sinTeclas.lineas.find((x) => x.id === 'pantallas')).toBeUndefined();
  const noDeja = estadoFnirsi({ ...(tarjeta as never), disponible: true, estado: 'conectado', mensaje: '', nombre: '', info: { parche: 9, protocolo: 1, entradaUsb: 17, entradasMenu: 5, estadoEnFlujo: true, frecuenciaUsb: true, ondasAMedida: true, mantenerEnlace: true, ordenesTecla: true }, mantiene: true, modo: 'generador', modoNumero: 3, multimetro: null, trazas: [null, null], generador: null, frecuenciaFijada: null, enMarcha: null, teclasPermitidas: false }, true);
  expect(noDeja.lineas.find((x) => x.id === 'teclas')?.valor).toContain('usted no deja que la aplicación pulse teclas');
});

// ------------------------------------------------------------------ the user's word, in the store

test('«Dejar que la aplicación pulse teclas del FNIRSI»: sí por defecto, en el mismo elemento, la palabra más nueva gana', () => {
  const e0 = eleccionInicial();
  expect(teclasPermitidasEn(e0)).toBe(true);
  const no = permitirTeclas(e0, false, 100);
  expect(teclasPermitidasEn(no)).toBe(false);
  expect(eleccionValida(no)).toBe(true);
  // the instruments' choice keeps the word, and the word leaves the choice alone
  const elegido = elegir(no, 'fnirsi', 200);
  expect([elegido.aparatos, teclasPermitidasEn(elegido)]).toEqual(['fnirsi', false]);
  expect(permitirTeclas(elegido, true, 300).aparatos).toBe('fnirsi');
  // two devices: the newest word; on equal times, «no»; commutative, idempotent
  const si = permitirTeclas(e0, true, 150);
  expect(teclasPermitidasEn(unirEleccion(no, si))).toBe(true);
  expect(unirEleccion(no, si)).toEqual(unirEleccion(si, no));
  expect(teclasPermitidasEn(unirEleccion(permitirTeclas(e0, true, 100), no))).toBe(false);
  expect(unirEleccion(no, no)).toEqual(no);
  // a 3.0 copy (no field) merged with one that has it keeps it
  expect(unirEleccion(e0, no).teclas).toEqual({ permitir: false, t: 100 });
  // a malformed word is not a valid item
  expect(eleccionValida({ ...e0, teclas: { permitir: 'no', t: 1 } })).toBe(false);
  expect(eleccionValida({ ...e0, teclas: { permitir: true, t: -1 } })).toBe(false);
});

// ------------------------------------------------------------------ the real connection, with the fake link

let vite: ViteDevServer;
let C: typeof ModConexion;
let T: typeof ModTransporte;
let R: typeof ModTeclasReal;
let O: typeof ModOrdenes;

test.describe('la conexión real con el enlace falso', () => {
  test.describe.configure({ mode: 'serial' });
  test.beforeAll(async ({}, info) => {
    if (info.project.name !== 'escritorio') return;
    const raiz = fileURLToPath(new URL('..', import.meta.url));
    vite = await createServer({ root: raiz, configFile: `${raiz}vite.config.ts`, server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
    C = (await vite.ssrLoadModule('/src/lib/fnirsi-real/conexion.svelte.ts')) as typeof ModConexion;
    T = (await vite.ssrLoadModule('/src/lib/fnirsi-real/transporte.ts')) as typeof ModTransporte;
    R = (await vite.ssrLoadModule('/src/lib/fnirsi-real/teclas-real.ts')) as typeof ModTeclasReal;
    O = (await vite.ssrLoadModule('/src/lib/fnirsi-real/ordenes-tecla.ts')) as typeof ModOrdenes;
  });
  test.afterAll(async () => {
    await vite?.close();
  });

  const pila = Array.from(deHex(MULTIMETRO.pila9V!));

  test('Automático → alterna por el flujo de estado; el filtro de la aplicación instalada deja pasar cada petición', async () => {
    const f: ModTransporte.EnlaceFalso = { parche: 9, ordenesTecla: true, modo: 1, eventos: [pila], repetir: true, multimetro: { entrada: 0, funcion: 1 }, comoNativo: true };
    const c = new C.ConexionFnirsi(new T.Falso(f));
    await c.conectar();
    expect(c.info?.ordenesTecla).toBe(true);
    const e = R.enlaceTeclas(c)!;
    const r = await O.llevarConTeclas(e, MULTIMETRO_AC);
    expect(r).toMatchObject({ ok: true, pulsadas: [14, 4], hecho: 'La aplicación ha puesto el FNIRSI en el multímetro, tensión alterna.' });
    expect(f.multimetro).toMatchObject({ entrada: 1, funcion: 2 });
    expect(f.teclasRecibidas?.filter((x) => x !== 0)).toEqual([14, 4]);
    // the decoder sees it: AC V in the voltage entry
    await expect.poll(() => c.multimetroVigente()?.menu.funcion).toBe(2);
    expect(c.multimetroVigente()?.funcion).toBe('vac');
    // a key the rules refuse now (a right outside Automático) does not leave
    const dueno = c.tomarTeclas();
    await expect(c.pedirTecla(14, dueno)).rejects.toThrow('derecha con el multímetro en Automático');
    c.soltarTeclas(dueno!);
    // without bit 7 there is no link for keys
    const viejo = new C.ConexionFnirsi(new T.Falso({ parche: 8, modo: 1 }));
    await viejo.conectar();
    expect(R.enlaceTeclas(viejo)).toBeNull();
    await expect(viejo.pedirTecla(0, viejo.tomarTeclas())).rejects.toThrow('hace falta la imagen del parche 9');
    await viejo.desconectar();
    await c.desconectar();
  });

  test('cambio de modo con la tecla: el enlace se va, vuelve, y la orden es la que se envió', async () => {
    const f: ModTransporte.EnlaceFalso = { parche: 9, ordenesTecla: true, modo: 3, eventos: [pila], repetir: true, multimetro: { entrada: 1, funcion: 1 }, reenumeracionMs: 1200 };
    const c = new C.ConexionFnirsi(new T.Falso(f));
    await c.conectar();
    const sesion = c.sesiones;
    const r = await O.llevarConTeclas(R.enlaceTeclas(c)!, MULTIMETRO_DC);
    expect(r).toMatchObject({ ok: true, pulsadas: [17, 14] });
    expect(c.sesiones).toBeGreaterThan(sesion);
    expect([c.estado, c.modo]).toEqual(['conectado', 'multimetro']);
    expect(f.aperturas).toBeGreaterThanOrEqual(2);
    await c.desconectar();
  });

  test('cambio de modo con la tecla y el enlace no vuelve: se para y lo dice', async () => {
    const f: ModTransporte.EnlaceFalso = { parche: 9, ordenesTecla: true, modo: 2, reenumeracionMs: -1 };
    const c = new C.ConexionFnirsi(new T.Falso(f));
    await c.conectar();
    const t0 = Date.now();
    const r = await O.llevarConTeclas(R.enlaceTeclas(c)!, [{ tipo: 'modo', modo: 1 }], { limites: { enlace: 3000, confirmarModo: 3000 } });
    expect(r).toMatchObject({ ok: false, enlacePerdido: true, motivo: 'se ha perdido la conexión con el FNIRSI y no ha vuelto en 3 s' });
    expect(Date.now() - t0).toBeLessThan(8000);
    expect(f.teclasRecibidas?.filter((x) => x !== 0)).toEqual([17]);
    await c.desconectar();
  });

  test('revisión B1: cambio de modo a mano con el enlace mantenido; la trama de antes se olvida y nunca decide una tecla', async () => {
    // voltage DC in the multimeter; the user goes to the generator by hand (held link: no re-enumeration)
    const f: ModTransporte.EnlaceFalso = { parche: 9, ordenesTecla: true, modo: 1, eventos: [pila], repetir: true, multimetro: { entrada: 1, funcion: 1 }, teclasMantienenBus: true };
    const falso = new T.Falso(f);
    const c = new C.ConexionFnirsi(falso);
    await c.conectar();
    await expect.poll(() => c.multimetroVigente()?.menu.entrada).toBe(1);
    expect(c.mantiene).toBe(true);
    f.modo = 3;
    await expect.poll(() => c.modoNumero, { timeout: 3000 }).toBe(3);
    // the frame from before the change is forgotten at once (it was less than 2 s old)
    expect(c.multimetro).toBeNull();
    expect(c.estadoTeclas()?.multimetro).toBeNull();
    // a key's change of mode that keeps the bus: 17, then the multimeter (Automático) from new frames: 14, then MOVE
    const r = await O.llevarConTeclas(R.enlaceTeclas(c)!, MULTIMETRO_AC);
    expect(r).toMatchObject({ ok: true, pulsadas: [17, 14, 4] });
    expect(c.sesiones).toBe(1);
    expect(enSuSitio(falso.teclas())).toEqual([]);
    expect(f.multimetro).toMatchObject({ entrada: 1, funcion: 2 });
    await c.desconectar();

    // the reviewer's case: no frame of the multimeter after the change: 17, and then nothing (never MOVE in Automático)
    const g: ModTransporte.EnlaceFalso = { parche: 9, ordenesTecla: true, modo: 1, eventos: [pila], repetir: true, multimetro: { entrada: 1, funcion: 1 }, teclasMantienenBus: true };
    const falso2 = new T.Falso(g);
    const c2 = new C.ConexionFnirsi(falso2);
    await c2.conectar();
    await expect.poll(() => c2.multimetroVigente()?.menu.entrada).toBe(1);
    g.eventos = [];
    g.modo = 3;
    await expect.poll(() => c2.modoNumero, { timeout: 3000 }).toBe(3);
    const r2 = await O.llevarConTeclas(R.enlaceTeclas(c2)!, MULTIMETRO_AC);
    expect(r2).toMatchObject({ ok: false, pulsadas: [17], motivo: 'no llegan lecturas del multímetro del FNIRSI' });
    expect(g.teclasRecibidas?.filter((x) => x !== 0)).toEqual([17]);
    expect(g.multimetro).toMatchObject({ entrada: 0 });
    expect(enSuSitio(falso2.teclas())).toEqual([]);
    await c2.desconectar();
  });

  test('revisión I1: el modo cambiado a mano al osciloscopio; ninguna tecla del multímetro cae fuera de él', async () => {
    // the reviewer's case: the frames stop with the change, and the app's own mode byte is behind for a moment
    const f: ModTransporte.EnlaceFalso = { parche: 9, ordenesTecla: true, modo: 1, eventos: [pila], repetir: true, multimetro: { entrada: 0, funcion: 1 } };
    const falso = new T.Falso(f);
    const c = new C.ConexionFnirsi(falso);
    await c.conectar();
    await expect.poll(() => c.estadoTeclas()?.multimetro?.entrada).toBe(0);
    f.eventos = [];
    f.modo = 2;
    const r = await O.llevarConTeclas(R.enlaceTeclas(c)!, MULTIMETRO_DC);
    // back to the multimeter with 17 (the step wants it); no frame after that: nothing more, said
    expect(r).toMatchObject({ ok: false, pulsadas: [17], motivo: 'no llegan lecturas del multímetro del FNIRSI' });
    expect(f.teclasRecibidas?.filter((x) => x !== 0)).toEqual([17]);
    expect(enSuSitio(falso.teclas())).toEqual([]);
    expect(falso.teclas().log.some((k) => k.codigo === 14)).toBe(false);
    await c.desconectar();

    // with the frames going on in the multimeter: 17, then 14 in Automático — each key where it was decided
    const g: ModTransporte.EnlaceFalso = { parche: 9, ordenesTecla: true, modo: 1, eventos: [pila], repetir: true, multimetro: { entrada: 0, funcion: 1 } };
    const falso2 = new T.Falso(g);
    const c2 = new C.ConexionFnirsi(falso2);
    await c2.conectar();
    await expect.poll(() => c2.estadoTeclas()?.multimetro?.entrada).toBe(0);
    g.modo = 2;
    const r2 = await O.llevarConTeclas(R.enlaceTeclas(c2)!, MULTIMETRO_DC);
    expect(r2).toMatchObject({ ok: true, pulsadas: [17, 14] });
    expect(enSuSitio(falso2.teclas())).toEqual([]);
    expect(falso2.teclas().log.map((k) => [k.codigo, k.modo])).toEqual([
      [17, 2],
      [14, 1],
    ]);
    await c2.desconectar();

    // frames 600 ms late: the right decided from Automático, but the user already in the voltage entry: no key
    const h: ModTransporte.EnlaceFalso = { parche: 9, ordenesTecla: true, modo: 1, eventos: [pila], repetir: true, multimetro: { entrada: 0, funcion: 0 }, retrasoTramasMs: 600 };
    const falso3 = new T.Falso(h);
    const c3 = new C.ConexionFnirsi(falso3);
    await c3.conectar();
    await expect.poll(() => c3.estadoTeclas()?.multimetro?.entrada, { timeout: 5000 }).toBe(0);
    h.multimetro = { entrada: 1, funcion: 1 };
    const r3 = await O.llevarConTeclas(R.enlaceTeclas(c3)!, MULTIMETRO_AC);
    expect(r3).toMatchObject({ ok: false, pulsadas: [], motivo: 'el multímetro del FNIRSI ya no está en Automático' });
    expect(h.teclasRecibidas?.filter((x) => x !== 0) ?? []).toEqual([]);
    await c3.desconectar();
  });

  test('revisión I4: el enlace falso explora con el tiempo (sin que se le pregunte)', async () => {
    const f: ModTransporte.EnlaceFalso = { parche: 9, ordenesTecla: true, modo: 1, eventos: [pila], repetir: true, multimetro: { entrada: 0, funcion: 0 } };
    const c = new C.ConexionFnirsi(new T.Falso(f));
    await c.conectar();
    await expect.poll(() => c.estadoTeclas()?.multimetro?.entrada).toBe(0);
    const d = c.tomarTeclas();
    expect(c.tomarTeclas()).toBeNull();
    // M4: only the holder of the key orders may ask, code 0 included
    await expect(c.pedirTecla(0, null)).rejects.toThrow('ya está pulsando otra tecla');
    await expect(c.pedirTecla(0, {})).rejects.toThrow('ya está pulsando otra tecla');
    const r = await c.pedirTecla(14, d);
    expect(r.resultado).toBe(1);
    // no more requests: the scan sends it by itself
    await expect.poll(() => f.multimetro?.entrada, { timeout: 2000 }).toBe(1);
    expect(f.teclasRecibidas).toEqual([14]);
    c.soltarTeclas(d!);
    expect(c.pulsandoTeclas).toBe(false);
    await c.desconectar();
  });

  test('revisión M2: una sesión nueva sin el bit 7 se dice como tal, no como conexión perdida', async () => {
    const f: ModTransporte.EnlaceFalso = { parche: 9, ordenesTecla: true, modo: 3, eventos: [pila], repetir: true, multimetro: { entrada: 1, funcion: 1 }, reenumeracionMs: 800 };
    const falso = new T.Falso(f);
    const c = new C.ConexionFnirsi(falso);
    await c.conectar();
    const fw = falso.teclas();
    const cambiar = fw.alCambiarModo;
    fw.alCambiarModo = (m) => {
      // (the link comes back with an image without the key orders)
      f.ordenesTecla = false;
      cambiar?.(m);
    };
    const t0 = Date.now();
    const r = await O.llevarConTeclas(R.enlaceTeclas(c)!, [{ tipo: 'modo', modo: 1 }]);
    expect(r).toMatchObject({ ok: false, enlacePerdido: false, motivo: 'el enlace de este FNIRSI (parche 9) no tiene órdenes de tecla: hace falta la imagen del parche 9 con ellas' });
    expect(Date.now() - t0).toBeLessThan(8000);
    expect(f.teclasRecibidas?.filter((x) => x !== 0)).toEqual([17]);
    await c.desconectar();
  });

  test('revisión I3: «Dejar que la aplicación pulse teclas» es «no» mientras no se ha leído lo guardado', async () => {
    const E = (await vite.ssrLoadModule('/src/lib/banco30/eleccion.svelte.ts')) as typeof import('../src/lib/banco30/eleccion.svelte.ts');
    expect(E.eleccionBanco.listo).toBe(false);
    expect(E.teclasPermitidas()).toBe(false);
    // loaded but not read (a failed load): still no
    E.eleccionBanco.listo = true;
    expect(E.teclasPermitidas()).toBe(false);
    // read, nothing stored: yes (the default); the user's «no»: no
    E.eleccionBanco.leida = true;
    expect(E.teclasPermitidas()).toBe(true);
    E.eleccionBanco.items = { eleccion: permitirTeclas(eleccionInicial(), false, 10) };
    expect(E.teclasPermitidas()).toBe(false);
  });
});

test('el transporte WebHID rechaza una tecla que los filtros no dejan pasar', async () => {
    const enviados: Uint8Array[] = [];
    const d = {
      opened: true,
      productName: '2C53T stock-link',
      vendorId: 0x1209,
      productId: 0x0001,
      open: async () => {},
      close: async () => {},
      sendReport: async (_id: number, b: BufferSource) => void enviados.push(new Uint8Array(b as ArrayBuffer)),
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    const hid = { getDevices: async () => [d], requestDevice: async () => [d], addEventListener: () => {}, removeEventListener: () => {} };
    Object.defineProperty(globalThis, 'navigator', { value: { hid }, configurable: true, writable: true });
    const w = new WebHid();
    await w.abrir();
    const bien = new Uint8Array(64);
    bien.set([ORDEN_TECLA, 1, 17, 0, 0x4b, 0x45, 0x59, 0x31]);
    await w.enviar(bien);
    const mal = Uint8Array.from(bien, (x, k) => (k === 2 ? 13 : x));
    await expect(w.enviar(mal)).rejects.toThrow(TECLA_FUERA);
    await expect(w.enviar(peticion(ORDEN_TECLA, 2, 14))).rejects.toThrow(TECLA_FUERA);
    expect(enviados).toHaveLength(1);
    expect(enviados[0]![2]).toBe(17);
});
