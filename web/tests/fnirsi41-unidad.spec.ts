// 4.1 (owner's note of 11-dic-2026; ENCARGO_41 points 1 to 4), in Node: what the app writes to and reads from the
// FNIRSI with the image of that day (`--key-watch`, `--generator-off-at-start`), and when.
//   - the three filters, exactly widened: code 23 with [3] 0; [2] 0 with [3] 0x4C or 0x55; a read of one byte at
//     0x2000012C (protocolo.ts exhaustively; the Rust and Kotlin constants and the refusal sentence read from their files;
//     `cargo test` runs Rust's own);
//   - INFO of 48 bytes ([52] bits 0 and 1; [47] bit 2), the KEY answer of 46 bytes, the lock request, the display mode;
//   - the rules of the blue key held (only in the generator with the output seen off) and the procedure that turns the
//     output on and goes back (ordenes-tecla.ts arrancarSalida) on the simulated bench, landing where decided;
//   - the simulated image: counters, lock, power key, expiry at 3 s, 0x55, no lock without `--key-watch`;
//   - the executor: the output turned on after FREQ says it is stopped, and at arriving in the generator with an image
//     that starts it off; the counters around every «medir» (a key by hand marks the point; under the lock it is dropped
//     and the point holds); the lock taken, renewed under 3 s and ended; X-Y said with the way back;
//   - the store's new optional field `bloqueo` (off by default, merged the newest);
//   - the real connection with the fake link (Vite SSR): INFO, the output from the status stream, the counters and
//     the lock through the installed app's filter, X-Y read when no record arrives.
//   EPA_SIN_SERVIDOR=1 PLAYWRIGHT_BROWSERS_PATH=… npx playwright test tests/fnirsi41-unidad.spec.ts --project=escritorio
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer, type ViteDevServer } from 'vite';
import {
  BLOQUEO_PONER,
  BLOQUEO_QUITAR,
  DIR_MODO_PANTALLA,
  DIR_TABLA,
  ORDEN_LEER,
  ORDEN_TECLA,
  RECHAZO_NATIVO,
  TECLAS_PERMITIDAS,
  TEXTO_XY,
  leerInfo,
  peticion,
  peticionLeer,
  peticionModoPantalla,
  permitidaEnLaAplicacion,
  respuestaModoPantalla,
} from '../src/lib/fnirsi-real/protocolo.ts';
import { confirmada, decidir, peticionBloqueo, peticionTecla, respuestaTecla, teclaPermitida, type EstadoTeclas } from '../src/lib/fnirsi-real/teclas.ts';
import { arrancarSalida } from '../src/lib/fnirsi-real/ordenes-tecla.ts';
import { DURACION_BLOQUEO_MS, FirmwareTeclas, type AparatoTeclas } from '../src/lib/fnirsi-real/teclas-simuladas.ts';
import { AVISO_BLOQUEO, BloqueoTeclado, DuenosBloqueo, NOMBRE_CODIGO, TEXTO_CONTADORES_ATRAS, cambioTeclas, textoPulsadas, veredictoTeclas } from '../src/lib/fnirsi-real/vigilancia.ts';
import { salidaGenerador } from '../src/lib/fnirsi-real/estado.ts';
import { BancoSimulado } from '../src/lib/banco30/backend-simulado.ts';
import { EjecutorReceta } from '../src/lib/banco30/ejecutor.ts';
import { bloqueoPermitidoEn, eleccionInicial, eleccionValida, elegir, permitirBloqueo, permitirTeclas, unirEleccion } from '../src/lib/banco30/eleccion.ts';
import type { FiguraMedida, ProgresoReceta } from '../src/lib/banco30/tipos.ts';
import { MULTIMETRO } from './fnirsi-real-datos.ts';
import type * as ModConexion from '../src/lib/fnirsi-real/conexion.svelte.ts';
import type * as ModTransporte from '../src/lib/fnirsi-real/transporte.ts';
import type * as ModTeclasReal from '../src/lib/fnirsi-real/teclas-real.ts';

test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'no browser: once'));
test.describe.configure({ timeout: 180_000 });

const deHex = (h: string) => Uint8Array.from(Buffer.from(h, 'hex'));
const tecla = (codigo: number, tercero = 0, cambiar?: (r: Uint8Array) => void) => {
  const r = new Uint8Array(64);
  r.set([ORDEN_TECLA, 9, codigo, tercero, 0x4b, 0x45, 0x59, 0x31]);
  cambiar?.(r);
  return r;
};
const lectura = (n: number, x: number) => {
  const r = peticion(ORDEN_LEER, 1, n);
  for (let k = 0; k < 4; k++) r[4 + k] = (x >>> (8 * k)) & 0xff;
  return r;
};

// ------------------------------------------------------------------ the filters

test('los filtros: KEY deja pasar el 23 con [3] = 0 y, sin tecla, 0x4C y 0x55; nada más', () => {
  expect(TECLAS_PERMITIDAS).toEqual([0, 4, 14, 15, 17, 18, 19, 23]);
  const pasan: string[] = [];
  for (let c = 0; c < 256; c++) for (let x = 0; x < 256; x++) if (permitidaEnLaAplicacion(tecla(c, x))) pasan.push(`${c}/${x}`);
  // exactly the eight codes with [3] 0, and the two lock values with no key
  expect(pasan.sort()).toEqual([...[0, 4, 14, 15, 17, 18, 19, 23].map((c) => `${c}/0`), '0/76', '0/85'].sort());
  // the signature and the bytes after [7] as for every key order
  for (const x of [BLOQUEO_PONER, BLOQUEO_QUITAR]) {
    for (let k = 4; k < 8; k++) expect(permitidaEnLaAplicacion(tecla(0, x, (r) => (r[k]! ^= 1)))).toBe(false);
    for (let k = 8; k < 64; k++) expect(permitidaEnLaAplicacion(tecla(0, x, (r) => (r[k] = 1)))).toBe(false);
    expect(permitidaEnLaAplicacion(tecla(0, x).subarray(0, 8))).toBe(true);
  }
  // 0x42 (the boxes emptied, an option of the image) never
  expect(permitidaEnLaAplicacion(tecla(0, 0x42))).toBe(false);
  // what teclas.ts builds for the lock passes, byte for byte
  for (const poner of [true, false]) {
    const r = peticionBloqueo(200, poner);
    expect(Array.from(r.subarray(0, 8))).toEqual([ORDEN_TECLA, 200, 0, poner ? 0x4c : 0x55, 0x4b, 0x45, 0x59, 0x31]);
    expect(r.subarray(8).every((x) => x === 0)).toBe(true);
    expect(permitidaEnLaAplicacion(r)).toBe(true);
  }
});

test('los filtros: una lectura de 1 octeto en 0x2000012C y nada más fuera de la tabla de ondas', () => {
  expect(DIR_MODO_PANTALLA).toBe(0x2000012c);
  // one byte there, and the wave table as before
  expect(permitidaEnLaAplicacion(lectura(1, DIR_MODO_PANTALLA))).toBe(true);
  expect(permitidaEnLaAplicacion(peticionModoPantalla(3))).toBe(true);
  for (const n of [0, 2, 4, 56, 57, 255]) expect(permitidaEnLaAplicacion(lectura(n, DIR_MODO_PANTALLA)), `${n} octetos`).toBe(false);
  for (const x of [DIR_MODO_PANTALLA - 1, DIR_MODO_PANTALLA + 1, 0x200000f8, 0x20001060, 0x08000000, 0x1ffff7e0, 0x20000f50]) expect(permitidaEnLaAplicacion(lectura(1, x)), x.toString(16)).toBe(false);
  expect(permitidaEnLaAplicacion(lectura(2, DIR_MODO_PANTALLA - 1))).toBe(false);
  // every read the filter lets through, over a sweep of addresses around both windows
  const pasan: string[] = [];
  for (let x = DIR_MODO_PANTALLA - 64; x <= DIR_MODO_PANTALLA + 64; x++) for (let n = 0; n <= 60; n++) if (permitidaEnLaAplicacion(lectura(n, x))) pasan.push(`${n}@${x.toString(16)}`);
  expect(pasan).toEqual(['1@2000012c']);
  expect(permitidaEnLaAplicacion(lectura(56, DIR_TABLA))).toBe(true);
  // the response: 0 Y-T, 1 X-Y
  const r = new Uint8Array(64);
  r.set([ORDEN_LEER | 0x80, 3, 0, 1, 0x2c, 0x01, 0x00, 0x20, 1]);
  expect(respuestaModoPantalla(r, 3)).toBe('xy');
  expect(respuestaModoPantalla(Uint8Array.from(r, (x, k) => (k === 8 ? 0 : x)), 3)).toBe('yt');
  expect(respuestaModoPantalla(Uint8Array.from(r, (x, k) => (k === 8 ? 7 : x)), 3)).toBe('desconocido');
  expect(respuestaModoPantalla(Uint8Array.from(r, (x, k) => (k === 2 ? 2 : x)), 3)).toBe('rechazada');
  expect(respuestaModoPantalla(r, 4)).toBeNull();
});

test('los filtros nativos: las mismas listas y la misma frase en Rust y en Kotlin', () => {
  const raiz = fileURLToPath(new URL('../../src-tauri/plugins/fnirsi/', import.meta.url));
  const rs = readFileSync(`${raiz}src/lib.rs`, 'utf8');
  const kt = readFileSync(`${raiz}android/src/main/java/es/gonzalomejias/fnirsi/Peticiones.kt`, 'utf8');
  expect(rs).toContain('let bloqueo = bytes[2] == 0 && BLOQUEO_TECLADO.contains(&bytes[3]);');
  expect(rs).toContain('en_tabla || (n == 1 && dir == DIR_MODO_PANTALLA)');
  expect(kt).toContain('val bloqueo = codigo == 0 && tercero in BLOQUEO_TECLADO');
  expect(kt).toContain('enTabla || (n == 1L && dir == DIR_MODO_PANTALLA)');
  // (review, M9: a read with [3] 0 and nothing after the address, in the three alike)
  expect(rs).toContain('if bytes[3] != 0 || bytes[8..].iter().any(|&b| b != 0) {');
  expect(kt).toContain('if ((bytes[3] and 0xff) != 0) return false');
  // (review, I10: nothing longer than one report, in the three alike)
  expect(rs).toContain('bytes.is_empty() || bytes.len() > INFORME');
  expect(kt).toContain('if (bytes.isEmpty() || bytes.size > INFORME) return false');
  expect(permitidaEnLaAplicacion(Uint8Array.from({ length: 65 }, (_, k) => (k === 0 ? 1 : 0)))).toBe(false);
  const lect = lectura(1, DIR_MODO_PANTALLA);
  expect(permitidaEnLaAplicacion(lect)).toBe(true);
  for (const k of [3, 8, 20, 63]) expect(permitidaEnLaAplicacion(Uint8Array.from(lect, (x, i) => (i === k ? 1 : x))), `byte ${k}`).toBe(false);
  const frase = RECHAZO_NATIVO.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  expect(rs).toMatch(new RegExp(frase));
  expect(kt).toMatch(new RegExp(frase));
  expect(RECHAZO_NATIVO).toContain('la frecuencia del generador');
});

// ------------------------------------------------------------------ INFO and the KEY answer

test('la identificación de 48 octetos: [52] bit 0 vigilancia, bit 1 salida apagada al arrancar; [47] bit 2 la segunda lista', () => {
  const info = (largo: number, b47: number, b52: number) => {
    const r = new Uint8Array(64);
    r[0] = 0x81;
    r[3] = largo;
    r.set(Array.from('2C53LINK', (c) => c.charCodeAt(0)), 8);
    r[16] = 1;
    r[17] = 9;
    r[18] = 1;
    r[44] = 0x9f;
    r[47] = b47;
    r[48] = 0xaa; // (the address of the names, never read)
    r[52] = b52;
    return leerInfo(r)!;
  };
  expect(info(48, 0x0f, 0x03)).toMatchObject({ vigilanciaTeclas: true, generadorApagadoAlArrancar: true, segundaLista: true, opcionesTeclas: 0x0f, ordenesTecla: true });
  expect(info(48, 0x00, 0x01)).toMatchObject({ vigilanciaTeclas: true, generadorApagadoAlArrancar: false, segundaLista: false });
  expect(info(48, 0x00, 0x02)).toMatchObject({ vigilanciaTeclas: false, generadorApagadoAlArrancar: true });
  // 44 bytes: [52] is not there
  expect(info(44, 0x04, 0x03)).toMatchObject({ vigilanciaTeclas: false, generadorApagadoAlArrancar: false, segundaLista: true });
  expect(info(40, 0x04, 0x03)).toMatchObject({ vigilanciaTeclas: false, segundaLista: false, opcionesTeclas: 0 });
});

test('la salida del generador es el octeto 0 de su bloque del flujo de estado', () => {
  const b = deHex('0100000064000000321e');
  expect(salidaGenerador(b)).toBe(true);
  expect(salidaGenerador(Uint8Array.from(b, (x, k) => (k === 0 ? 0 : x)))).toBe(false);
  expect(salidaGenerador(Uint8Array.from(b, (x, k) => (k === 0 ? 2 : x)))).toBeNull();
  expect(salidaGenerador(b.subarray(0, 9))).toBeNull();
});

// ------------------------------------------------------------------ the rules of the blue key held

test('la tecla azul mantenida: solo en el generador y con la salida vista apagada; decidir y confirmar', () => {
  const g = (salida: boolean | null, hora = 10): EstadoTeclas => ({ modo: 3, multimetro: null, generador: { salida, hora }, segundaLista: true });
  // (review, I2: only with an image that has the second list of keys, INFO [47] bit 2)
  const sinLista = (e: EstadoTeclas): EstadoTeclas => ({ ...e, segundaLista: false });
  expect(teclaPermitida(23, sinLista(g(false)))).toContain('segunda lista de teclas');
  expect(teclaPermitida(23, { modo: 3, multimetro: null, generador: { salida: false, hora: 1 } })).toContain('segunda lista de teclas');
  expect(() => peticionTecla(1, 23, sinLista(g(false)))).toThrow();
  expect(decidir({ tipo: 'salida' }, sinLista(g(false)))).toEqual({ accion: 'manual', motivo: 'sin-segunda-lista' });
  expect(decidir({ tipo: 'salida' }, { modo: 1, multimetro: null })).toEqual({ accion: 'manual', motivo: 'sin-segunda-lista' });
  expect(teclaPermitida(23, g(false))).toBe('');
  expect(teclaPermitida(23, g(true))).toContain('ya está encendida');
  expect(teclaPermitida(23, g(null))).toContain('sin saber');
  expect(teclaPermitida(23, { modo: 3, multimetro: null, segundaLista: true })).toContain('sin saber');
  for (const modo of [0, 1, 2, 5, 9, null]) expect(teclaPermitida(23, { modo, multimetro: null, generador: { salida: false, hora: 1 }, segundaLista: true })).not.toBe('');
  expect(() => peticionTecla(1, 23, g(true))).toThrow();
  expect(peticionTecla(1, 23, g(false))[2]).toBe(23);
  expect(decidir({ tipo: 'salida' }, g(false))).toEqual({ accion: 'tecla', codigo: 23 });
  expect(decidir({ tipo: 'salida' }, g(true))).toEqual({ accion: 'hecho' });
  expect(decidir({ tipo: 'salida' }, g(null))).toEqual({ accion: 'manual', motivo: 'salida-desconocida' });
  expect(decidir({ tipo: 'salida' }, { modo: 1, multimetro: null, segundaLista: true })).toEqual({ accion: 'manual', motivo: 'no-generador' });
  // confirmed only by a block that arrived after the answer saying the key was sent
  expect(confirmada(23, g(false), g(true, 50), 40)).toBe('si');
  expect(confirmada(23, g(false), g(true, 30), 40)).toBe('aun');
  expect(confirmada(23, g(false), g(false, 50), 40)).toBe('aun');
  expect(confirmada(23, g(false), { modo: 1, multimetro: null }, 40)).toBe('aun');
});

// ------------------------------------------------------------------ the simulated image

function aparato(modo = 1): AparatoTeclas {
  return { modo, entrada: 0, funcion: 0, hold: false, prm: false, salida: false };
}

test('la imagen simulada: 46 octetos, contadores de las teclas a mano, bloqueo, encendido, caducidad a 3 s, 0x55', () => {
  let t = 1000;
  const f = new FirmwareTeclas(aparato(), () => t, { vigilancia: true });
  const pedir = (r: Uint8Array) => respuestaTecla(f.peticion(r), r[1]!) as Exclude<ReturnType<typeof respuestaTecla>, null | 'rechazada'>;
  let r = pedir(peticionBloqueo(1, false));
  expect(r.vigilancia).toEqual({ bloqueo: false, descartadas: 0, contadores: Array(24).fill(0) });
  // keys by hand are counted (a key ordered by USB is not)
  f.aMano(4);
  f.aMano(4);
  f.aMano(14);
  r = pedir(peticionTecla(2, 0, null));
  expect(r.vigilancia!.contadores[4]).toBe(2);
  expect(r.vigilancia!.contadores[14]).toBe(1);
  // the lock: dropped and counted, all but power
  pedir(peticionBloqueo(3, true));
  const entrada = f.aparato.entrada;
  f.aMano(14);
  f.aMano(1);
  r = pedir(peticionTecla(4, 0, null));
  expect(r.vigilancia).toMatchObject({ bloqueo: true, descartadas: 1 });
  expect(r.vigilancia!.contadores[14]).toBe(2);
  expect(r.vigilancia!.contadores[1]).toBe(1);
  expect(f.aparato.entrada).toBe(entrada);
  // renewed within 3 s it stands; past 3 s with no request the next key ends it and goes
  t += DURACION_BLOQUEO_MS - 1;
  pedir(peticionBloqueo(5, true));
  t += DURACION_BLOQUEO_MS - 1;
  f.aMano(9);
  expect(f.descartadas).toBe(2);
  t += 2;
  f.aMano(14);
  expect(f.descartadas).toBe(2);
  expect(f.bloqueado).toBe(false);
  expect(f.aparato.entrada).toBe(entrada + 1);
  // 0x55 ends it at once
  pedir(peticionBloqueo(6, true));
  pedir(peticionBloqueo(7, false));
  f.aMano(13);
  expect(f.descartadas).toBe(2);
  expect(f.bloqueos.map((b) => b.valor)).toEqual([0x55, 0x4c, 0x4c, 0x4c, 0x55]);
  // a counter stops at 255
  for (let k = 0; k < 300; k++) f.aMano(11);
  expect(pedir(peticionTecla(8, 0, null)).vigilancia!.contadores[11]).toBe(255);
  // without `--key-watch`: 16 bytes and the lock refused (status 2)
  const viejo = new FirmwareTeclas(aparato(), () => t, {});
  expect(viejo.peticion(peticionBloqueo(1, true))[2]).toBe(2);
  expect(viejo.peticion(peticionTecla(2, 0, null))[3]).toBe(16);
});

test('la imagen simulada: la azul mantenida enciende y apaga la salida en el generador, y en otro modo la rechaza', () => {
  let t = 0;
  const a = aparato(3);
  const f = new FirmwareTeclas(a, () => t, { segundaLista: true });
  const orden = (sec: number) => {
    f.peticion(peticionTecla(sec, 23, { modo: 3, multimetro: null, generador: { salida: a.salida ?? null, hora: 0 }, segundaLista: true }));
    t += 20;
    f.avanzar();
  };
  orden(1);
  expect(f.resultado).toBe(2);
  expect(a.salida).toBe(true);
  // (review, I2: an image without the second list refuses it, result 3, as the real one does)
  const b = aparato(3);
  const sin = new FirmwareTeclas(b, () => t, {});
  sin.peticion(Uint8Array.from(peticionTecla(9, 0, null), (x, k) => (k === 2 ? 23 : x)));
  t += 20;
  sin.avanzar();
  expect(sin.resultado).toBe(3);
  expect(b.salida).toBe(false);
  a.modo = 1;
  f.peticion(Uint8Array.from(peticionTecla(2, 0, null), (x, k) => (k === 2 ? 23 : x)));
  t += 20;
  f.avanzar();
  expect(f.resultado).toBe(3);
  expect(a.salida).toBe(true);
});

// ------------------------------------------------------------------ the counters and the lock, pure

test('los contadores: qué teclas se pulsaron, el bloqueo que las descartó, el encendido, el tope', () => {
  const v = (c: Record<number, number>, descartadas = 0) => ({ bloqueo: false, descartadas, contadores: Array.from({ length: 24 }, (_, n) => c[n] ?? 0) });
  expect(veredictoTeclas(v({ 4: 2 }), v({ 4: 2 }))).toMatchObject({ buena: true, texto: '' });
  const r = veredictoTeclas(v({ 4: 2 }), v({ 4: 3, 22: 1 }));
  expect(r.buena).toBe(false);
  expect(r.texto).toBe('Durante la medida se pulsaron en el FNIRSI: MOVE y MENU mantenida. La medida no se da por buena: vuelva a medir sin tocar el aparato.');
  // all dropped by a lock that stood: the measurement holds
  expect(veredictoTeclas(v({}), v({ 9: 2 }, 2), true)).toMatchObject({ buena: true, texto: 'Durante la medida se pulsaron en el FNIRSI: SAVE (2 veces). El bloqueo del teclado las descartó y la medida vale.' });
  // the power key is never dropped; a lock that did not stand drops nothing for the verdict
  expect(veredictoTeclas(v({}), v({ 1: 1, 9: 1 }, 1), true).buena).toBe(false);
  expect(veredictoTeclas(v({}), v({ 9: 1 }, 1), false).buena).toBe(false);
  // a counter at its top cannot show a press: said
  expect(veredictoTeclas(v({ 15: 255 }), v({ 15: 255 })).texto).toContain('tope (255)');
  expect(cambioTeclas(v({ 3: 5 }), v({ 3: 1 })).pulsadas).toEqual([]);
  // (review, M1: a counter that went down is «not known», not «nothing pressed»: the measurement is not good)
  expect(cambioTeclas(v({ 3: 5 }), v({ 3: 1 })).bajaron).toEqual([3]);
  const atras = veredictoTeclas(v({ 3: 5, 4: 2 }), v({}));
  expect(atras.buena).toBe(false);
  expect(atras.texto).toBe(`${TEXTO_CONTADORES_ATRAS} La medida no se da por buena: vuelva a medir sin tocar el aparato.`);
  expect(veredictoTeclas(v({ 3: 5 }), v({ 3: 1 }), true).buena).toBe(false);
  expect(textoPulsadas([{ codigo: 2, veces: 1 }, { codigo: 23, veces: 1 }, { codigo: 1, veces: 2 }])).toBe('AUTO, tecla azul mantenida y encendido (2 veces)');
  expect(Object.keys(NOMBRE_CODIGO)).toHaveLength(23);
  expect(AVISO_BLOQUEO).toContain('La pantalla del FNIRSI no avisa del bloqueo');
  expect(AVISO_BLOQUEO).toContain('La tecla de encendido sigue apagando el aparato');
  // (review, M3: only what was checked — the app ends it itself; 6 s on the unit with the program killed; unplugged,
  // only in emulation; no «unos 3 s … al desenchufar»)
  expect(AVISO_BLOQUEO).toContain('La aplicación quita el bloqueo al terminar cada medida, al cancelarla y mientras le pide que haga algo con las teclas del FNIRSI');
  expect(AVISO_BLOQUEO).toContain('6 s o más después ya no se descartó');
  expect(AVISO_BLOQUEO).toContain('solo se ha probado en emulación');
  expect(AVISO_BLOQUEO).not.toContain('unos 3 s');
});

test('varios dueños del bloqueo (revisión M4): el último en soltarlo es el que envía 0x55; mientras otro lo tenga, soltar lo renueva', async () => {
  let t = 0;
  const enviados: boolean[] = [];
  const duenos = new DuenosBloqueo();
  const enviar = (poner: boolean, dueno: object) =>
    duenos.pedir(poner, dueno, async (p) => {
      enviados.push(p);
      return { vigilancia: { bloqueo: p, descartadas: 0, contadores: [] } } as never;
    });
  const a = new BloqueoTeclado(enviar, () => t);
  const b = new BloqueoTeclado(enviar, () => t);
  await a.poner();
  await b.poner();
  expect(duenos.cuantos).toBe(2);
  await a.quitar();
  // (b still measures: no 0x55, a renewal)
  expect(enviados).toEqual([true, true, true]);
  t = 1500;
  await b.renovar();
  expect(b.enPie).toBe(true);
  await b.quitar();
  expect(enviados.at(-1)).toBe(false);
  expect(enviados.filter((x) => !x)).toHaveLength(1);
  expect(duenos.cuantos).toBe(0);
  // on the simulated bench, through its link: the same
  const sim = new BancoSimulado({ teclas: true, vigilanciaTeclas: true, modo: 1, obediente: null, brymen: false });
  const e = sim.teclas()!;
  const x = new BloqueoTeclado((p, d) => e.bloquear!(p, d), () => sim.ahora());
  const y = new BloqueoTeclado((p, d) => e.bloquear!(p, d), () => sim.ahora());
  await x.poner();
  await y.poner();
  await x.quitar();
  expect(sim.firmware.bloqueado).toBe(true);
  expect(sim.firmware.bloqueos.map((z) => z.valor)).toEqual([BLOQUEO_PONER, BLOQUEO_PONER, BLOQUEO_PONER]);
  await y.quitar();
  expect(sim.firmware.bloqueado).toBe(false);
  expect(sim.firmware.bloqueos.at(-1)!.valor).toBe(BLOQUEO_QUITAR);
});

test('BloqueoTeclado: lo pone, lo renueva cada segundo y nunca a 3 s, lo quita; un hueco de 3 s lo da por caído', async () => {
  let t = 0;
  const enviados: [number, boolean][] = [];
  const b = new BloqueoTeclado(async (poner) => {
    enviados.push([t, poner]);
    return { vigilancia: { bloqueo: poner, descartadas: 0, contadores: [] } } as never;
  }, () => t);
  expect(await b.poner()).toBe(true);
  for (t = 0; t <= 5000; t += 100) await b.renovar();
  const puestos = enviados.filter(([, p]) => p).map(([x]) => x);
  expect(puestos[0]).toBe(0);
  for (let k = 1; k < puestos.length; k++) expect(puestos[k]! - puestos[k - 1]!).toBeLessThanOrEqual(1000);
  expect(b.enPie).toBe(true);
  t = 9000;
  await b.renovar();
  expect(b.enPie).toBe(false);
  await b.quitar();
  expect(enviados.at(-1)).toEqual([9000, false]);
});

// ------------------------------------------------------------------ the procedure and the executor on the simulated bench

function codigos(sim: BancoSimulado): number[] {
  expect(sim.fueraDeFiltro).toEqual([]);
  for (const r of [...sim.peticionesTecla, ...sim.peticionesVigilancia]) expect(permitidaEnLaAplicacion(r)).toBe(true);
  return sim.peticionesTecla.map((r) => r[2]!).filter((c) => c !== 0);
}

test('arrancarSalida: del multímetro al generador, la azul mantenida con la salida vista apagada, y vuelta al multímetro', async () => {
  const sim = new BancoSimulado({ teclas: true, vigilanciaTeclas: true, apagadoAlArrancar: true, modo: 1, obediente: null });
  expect(sim.salidaGenerador).toBe(false);
  const r = await arrancarSalida(sim.teclas()!);
  expect(r).toMatchObject({ ok: true, pulsadas: [19, 23, 17] });
  expect(r.hecho).toBe('La aplicación ha puesto el FNIRSI en el generador de señales. También ha arrancado la salida del generador. Después ha vuelto a poner el FNIRSI en el multímetro.');
  expect(sim.salidaGenerador).toBe(true);
  expect(sim.modoNumero).toBe(1);
  expect(codigos(sim)).toEqual([19, 23, 17]);
  // the key landed in the generator, with the output off
  const k23 = sim.firmware.log.find((k) => k.codigo === 23)!;
  expect(k23.modo).toBe(3);
  // already on: no blue key at all
  const otra = new BancoSimulado({ teclas: true, modo: 3, obediente: null });
  const r2 = await arrancarSalida(otra.teclas()!);
  expect(r2).toMatchObject({ ok: true, pulsadas: [] });
  expect(otra.salidaGenerador).toBe(true);
});

test('arrancarSalida (revisión I2): sin la segunda lista no pulsa nada; si falla después de cambiar de modo, vuelve al de antes', async () => {
  // an image of patch 9 without the second list: not even the way to the generator
  const sin = new BancoSimulado({ teclas: true, segundaLista: false, apagadoAlArrancar: true, modo: 1, obediente: null });
  const r = await arrancarSalida(sin.teclas()!);
  expect(r).toMatchObject({ ok: false, pulsadas: [] });
  expect(r.motivo).toContain('segunda lista de teclas');
  expect(codigos(sin)).toEqual([]);
  expect(sin.modoNumero).toBe(1);
  // the blue key refused once in the generator (here: a link that says it has the list, an image that has not): the
  // app goes back to the multimeter it was in, and says both
  const sim = new BancoSimulado({ teclas: true, segundaLista: false, apagadoAlArrancar: true, modo: 1, obediente: null });
  const e0 = sim.teclas()!;
  const e = { ...e0, estado: () => {
    const x = e0.estado();
    return x && { ...x, segundaLista: true };
  } };
  const r2 = await arrancarSalida(e);
  expect(r2.ok).toBe(false);
  expect(r2.pulsadas).toEqual([19, 17]);
  expect(r2.motivo).toContain('la aplicación ha vuelto a poner el FNIRSI en el multímetro');
  expect(sim.modoNumero).toBe(1);
  expect(sim.salidaGenerador).toBe(false);
  expect(codigos(sim)).toEqual([19, 17]);
});

const ejecutor = (sim: BancoSimulado, receta: Pick<FiguraMedida, 'receta' | 'requiere' | 'sin_receta'>, extra: Partial<ConstructorParameters<typeof EjecutorReceta>[1]> = {}) => {
  const progresos: ProgresoReceta[] = [];
  const manuales: string[] = [];
  const e = new EjecutorReceta(receta, {
    backend: sim,
    eleccion: { fnirsi: true, brymen: false },
    interfaz: { manual: async (p) => (manuales.push(p.texto), {}) },
    alProgreso: (p) => progresos.push({ ...p }),
    permitirTeclas: () => true,
    ...extra,
  });
  return { e, progresos, manuales };
};

test('la receta: FREQ dice salida detenida, la aplicación la arranca con la azul mantenida y vuelve a poner la frecuencia', async () => {
  const sim = new BancoSimulado({ teclas: true, vigilanciaTeclas: true, apagadoAlArrancar: true, modo: 1, obediente: null, brymen: false });
  const receta = { requiere: { fnirsi: true, brymen: false }, receta: [{ accion: 'generador', frecuencia_hz: 1000 }, { accion: 'medir', instrumento: 'fnirsi', magnitud: 'V AC', a: 'y', lecturas: 3 }] } as const;
  const { e, manuales } = ejecutor(sim, receta as never);
  const r = await e.ejecutar();
  expect(r.fase).toBe('terminada');
  expect(sim.frecuencias).toEqual([1000, 1000]);
  expect(sim.salidaGenerador).toBe(true);
  expect(codigos(sim).slice(0, 3)).toEqual([19, 23, 17]);
  expect(manuales).toEqual([]);
  expect(r.frecuencias.at(-1)?.real).not.toBeNull();
  // without the user's leave: asked by hand, twice, and then the run stops saying why; no blue key
  const sin = new BancoSimulado({ teclas: true, apagadoAlArrancar: true, modo: 1, obediente: null, brymen: false });
  const x = ejecutor(sin, receta as never, { permitirTeclas: () => false });
  const r2 = await x.e.ejecutar();
  expect(r2.fase).toBe('error');
  expect(x.manuales).toHaveLength(2);
  expect(x.manuales[0]).toContain('arranque la salida (tecla azul mantenida)');
  expect(codigos(sin)).toEqual([]);
});

test('la receta: al llegar al generador con una imagen que lo arranca apagado, la aplicación enciende la salida allí', async () => {
  const sim = new BancoSimulado({ teclas: true, apagadoAlArrancar: true, modo: 1, obediente: null, brymen: false });
  const receta = { requiere: { fnirsi: true, brymen: false }, receta: [{ accion: 'modo', instrumento: 'fnirsi', modo: 'generador' }, { accion: 'generador', frecuencia_hz: 500 }] } as const;
  const { e, progresos } = ejecutor(sim, receta as never);
  const r = await e.ejecutar();
  expect(r.fase).toBe('terminada');
  expect(codigos(sim)).toEqual([19, 23]);
  expect(sim.frecuencias).toEqual([500]);
  expect(progresos.some((p) => p.texto === 'La aplicación ha arrancado la salida del generador del FNIRSI.')).toBe(true);
  // an image without the bit: nothing at the arrival (the frequency's answer is what checks it)
  const otra = new BancoSimulado({ teclas: true, salidaGenerador: false, modo: 1, obediente: null, brymen: false });
  await ejecutor(otra, receta as never).e.ejecutar();
  expect(codigos(otra)).toEqual([19, 23]);
  expect(otra.frecuencias).toEqual([500, 500]);
});

const RECETA_DC = { requiere: { fnirsi: true, brymen: false }, receta: [{ accion: 'medir', instrumento: 'fnirsi', magnitud: 'V DC', a: 'y', lecturas: 3 }] } as const;

/** Runs `f` on the simulated bench's clock as soon as the keyboard's lock stands (review, I1: it is put at the first good reading). */
function alBloquear(sim: BancoSimulado, f: () => void): void {
  const mirar = () => (sim.firmware.bloqueado ? f() : sim.en(10, mirar));
  sim.en(10, mirar);
}

test('los contadores antes y después de cada medida: una tecla a mano marca el punto y la medida no se da por buena', async () => {
  const sim = new BancoSimulado({ teclas: true, vigilanciaTeclas: true, modo: 1, funcionFnirsi: 'vdc', obediente: null, brymen: false });
  // (SAVE by hand while the step reads; it changes nothing on the simulated multimeter)
  sim.en(200, () => sim.firmware.aMano(9));
  const { e } = ejecutor(sim, RECETA_DC as never);
  const r = await e.ejecutar();
  expect(r.fase).toBe('terminada');
  const p = r.series.y!.puntos[0]!;
  expect(p.tocado).toBe('En el punto 1: Durante la medida se pulsaron en el FNIRSI: SAVE. La medida no se da por buena: vuelva a medir sin tocar el aparato.');
  expect(p.estable).toBe(false);
  expect(r.avisos).toContain(p.tocado);
  // the two looks are state queries (code 0, [3] 0): nothing pressed, through the filter
  expect(sim.peticionesVigilancia.map((x) => [x[2], x[3]])).toEqual([
    [0, 0],
    [0, 0],
  ]);
  // nothing pressed: the point holds and nothing is said
  const quieto = new BancoSimulado({ teclas: true, vigilanciaTeclas: true, modo: 1, funcionFnirsi: 'vdc', obediente: null, brymen: false });
  const r2 = await ejecutor(quieto, RECETA_DC as never).e.ejecutar();
  expect(r2.series.y!.puntos[0]!.tocado).toBeUndefined();
  expect(r2.avisos.filter((a) => a.includes('FNIRSI: '))).toEqual([]);
  // an image without the counters: not looked at
  const viejo = new BancoSimulado({ teclas: true, modo: 1, funcionFnirsi: 'vdc', obediente: null, brymen: false });
  await ejecutor(viejo, RECETA_DC as never).e.ejecutar();
  expect(viejo.peticionesVigilancia).toEqual([]);
});

test('el bloqueo mientras mide: solo con la casilla; se pone antes, se renueva antes de 3 s, se quita después; lo descartado no estropea la medida', async () => {
  const sim = new BancoSimulado({ teclas: true, vigilanciaTeclas: true, modo: 1, funcionFnirsi: 'vdc', obediente: null, brymen: false });
  alBloquear(sim, () => sim.firmware.aMano(9));
  // (a slow settle: the step reads for several seconds, so the lock has to be renewed)
  const lenta = new BancoSimulado({ teclas: true, vigilanciaTeclas: true, modo: 1, funcionFnirsi: 'vdc', obediente: null, brymen: false, asentar: 6, ruido: 0 });
  // (its readings drift for 6 s from now)
  lenta.cambio = lenta.t;
  for (const [s, extra] of [
    [sim, {}],
    [lenta, { limiteMedida: 30 }],
  ] as const) {
    const { e } = ejecutor(s, RECETA_DC as never, { bloquearTeclado: () => true, ...extra });
    const r = await e.ejecutar();
    expect(r.fase).toBe('terminada');
    const b = s.firmware.bloqueos;
    expect(b[0]!.valor).toBe(BLOQUEO_PONER);
    expect(b.at(-1)!.valor).toBe(BLOQUEO_QUITAR);
    for (let k = 1; k < b.length; k++) expect(b[k]!.hora - b[k - 1]!.hora).toBeLessThan(DURACION_BLOQUEO_MS);
    // the lock went before the first look at the counters and ended after the last
    const orden = s.peticionesVigilancia.map((x) => x[3]);
    expect(orden[0]).toBe(BLOQUEO_PONER);
    expect(orden.at(-1)).toBe(BLOQUEO_QUITAR);
    expect(codigos(s)).toEqual([]);
  }
  expect(lenta.firmware.bloqueos.length).toBeGreaterThan(3);
  expect(sim.firmware.descartadas).toBe(1);
  // without the checkbox: no lock at all
  const sin = new BancoSimulado({ teclas: true, vigilanciaTeclas: true, modo: 1, funcionFnirsi: 'vdc', obediente: null, brymen: false });
  await ejecutor(sin, RECETA_DC as never).e.ejecutar();
  expect(sin.firmware.bloqueos).toEqual([]);
});

test('el bloqueo: la tecla descartada no marca el punto, y lo dice; cancelar quita el bloqueo enseguida', async () => {
  const sim = new BancoSimulado({ teclas: true, vigilanciaTeclas: true, modo: 1, funcionFnirsi: 'vdc', obediente: null, brymen: false });
  alBloquear(sim, () => sim.firmware.aMano(9));
  const r = await ejecutor(sim, RECETA_DC as never, { bloquearTeclado: () => true }).e.ejecutar();
  expect(r.series.y!.puntos[0]!.tocado).toBeUndefined();
  expect(r.avisos).toContain('En el punto 1: Durante la medida se pulsaron en el FNIRSI: SAVE. El bloqueo del teclado las descartó y la medida vale.');
  // a run cancelled while it reads under the lock: 0x55 goes at once
  const lenta = new BancoSimulado({ teclas: true, vigilanciaTeclas: true, modo: 1, funcionFnirsi: 'vdc', obediente: null, brymen: false });
  const x = ejecutor(lenta, RECETA_DC as never, { bloquearTeclado: () => true });
  alBloquear(lenta, () => x.e.cancelar());
  expect((await x.e.ejecutar()).fase).toBe('cancelada');
  expect(lenta.firmware.bloqueos[0]!.valor).toBe(BLOQUEO_PONER);
  expect(lenta.firmware.bloqueos.at(-1)!.valor).toBe(BLOQUEO_QUITAR);
  expect(lenta.firmware.bloqueado).toBe(false);
  // X-Y, cancelled while the app asks for the five keys by hand: no lock was ever put (review, I1)
  const c = new BancoSimulado({ teclas: true, vigilanciaTeclas: true, modo: 2, obediente: null, brymen: false, pantallaXY: true });
  const receta = { requiere: { fnirsi: true, brymen: false }, receta: [{ accion: 'medir', instrumento: 'fnirsi', magnitud: 'Vpp', canal: 1, a: 'y', lecturas: 3 }] } as const;
  let e: EjecutorReceta;
  const avisos: string[] = [];
  e = new EjecutorReceta(receta as never, {
    backend: c,
    eleccion: { fnirsi: true, brymen: false },
    interfaz: { manual: async () => ({}) },
    bloquearTeclado: () => true,
    alProgreso: (p) => {
      avisos.push(p.aviso);
      if (p.aviso === TEXTO_XY) e.cancelar();
    },
  });
  const rc = await e.ejecutar();
  expect(rc.fase).toBe('cancelada');
  // X-Y said with the way back by hand (the app never sends MENU)
  expect(avisos).toContain(TEXTO_XY);
  expect(TEXTO_XY).toContain('MENU, la tecla azul, la tecla azul, MENU y MENU');
  expect(c.firmware.bloqueos).toEqual([]);
  expect(c.peticionesTecla).toEqual([]);
});

test('el bloqueo no se pone mientras la aplicación pide manos en el FNIRSI (revisión I1): X-Y vuelto a mano sin teclas descartadas, y «antes» leído al volver', async () => {
  const c = new BancoSimulado({ teclas: true, vigilanciaTeclas: true, modo: 2, obediente: null, brymen: false, pantallaXY: true });
  const receta = { requiere: { fnirsi: true, brymen: false }, receta: [{ accion: 'medir', instrumento: 'fnirsi', magnitud: 'Vpp', canal: 1, a: 'y', lecturas: 3 }] } as const;
  let visto: number | null = null;
  const r = await new EjecutorReceta(receta as never, {
    backend: c,
    eleccion: { fnirsi: true, brymen: false },
    interfaz: { manual: async () => ({}) },
    bloquearTeclado: () => true,
    alProgreso: (p) => {
      if (p.aviso === TEXTO_XY && visto === null) {
        visto = c.ahora();
        // the user follows the sentence: MENU, blue, blue, MENU, MENU by hand, one a second; the display back in Y-T
        [10, 15, 15, 10, 10].forEach((k, i) => c.en(1000 * (i + 1), () => c.firmware.aMano(k)));
        c.en(6000, () => (c.pantallaXY = false));
      }
    },
  }).ejecutar();
  expect(r.fase).toBe('terminada');
  expect(visto).not.toBeNull();
  // none of the five keys was dropped: no lock while the app waited for them
  expect(c.firmware.descartadas).toBe(0);
  const b = c.firmware.bloqueos;
  expect(b[0]!.valor).toBe(BLOQUEO_PONER);
  expect(b[0]!.hora).toBeGreaterThanOrEqual(visto! + 6000);
  expect(b.at(-1)!.valor).toBe(BLOQUEO_QUITAR);
  // the lock first, then «antes» (read again after the wait), the renewals, «después», 0x55
  const orden = c.peticionesVigilancia.map((x) => x[3]);
  expect(orden.slice(0, 2)).toEqual([BLOQUEO_PONER, 0]);
  expect(orden.at(-1)).toBe(BLOQUEO_QUITAR);
  // the five keys pressed before «antes»: the point is not marked
  const p = r.series.y!.puntos[0]!;
  expect(p.tocado).toBeUndefined();
  // the same without the lock: «antes» read again when the readings come back, so the five keys do not mark it either
  const d = new BancoSimulado({ teclas: true, vigilanciaTeclas: true, modo: 2, obediente: null, brymen: false, pantallaXY: true });
  let visto2 = false;
  const r2 = await new EjecutorReceta(receta as never, {
    backend: d,
    eleccion: { fnirsi: true, brymen: false },
    interfaz: { manual: async () => ({}) },
    alProgreso: (q) => {
      if (q.aviso === TEXTO_XY && !visto2) {
        visto2 = true;
        [10, 15, 15, 10, 10].forEach((k, i) => d.en(1000 * (i + 1), () => d.firmware.aMano(k)));
        d.en(6000, () => (d.pantallaXY = false));
      }
    },
  }).ejecutar();
  expect(r2.fase).toBe('terminada');
  expect(r2.series.y!.puntos[0]!.tocado).toBeUndefined();
  expect(d.peticionesVigilancia.length).toBe(3);
});

test('los contadores que no se leen (revisión M2): el punto se marca con su número y no se da por bueno', async () => {
  const sim = new BancoSimulado({ teclas: true, vigilanciaTeclas: true, modo: 1, funcionFnirsi: 'vdc', obediente: null, brymen: false });
  const e0 = sim.teclas.bind(sim);
  let consultas = 0;
  // (the second state query, «después», fails)
  sim.teclas = () => {
    const x = e0()!;
    return { ...x, consultar: () => (++consultas === 2 ? Promise.reject(new Error('sin respuesta')) : x.consultar!()) };
  };
  const r = await ejecutor(sim, RECETA_DC as never).e.ejecutar();
  expect(r.fase).toBe('terminada');
  const p = r.series.y!.puntos[0]!;
  expect(p.tocado).toBe('En el punto 1: no se han podido leer los contadores de teclas del FNIRSI después de la medida: no se sabe si se tocó el aparato y la medida no se da por buena.');
  expect(p.estable).toBe(false);
  expect(r.avisos).toContain(p.tocado);
});

// ------------------------------------------------------------------ the store

test('«Bloquear el teclado del FNIRSI mientras la aplicación mide»: no por defecto, campo nuevo que solo añade, la palabra más nueva gana', () => {
  const e0 = eleccionInicial();
  expect(bloqueoPermitidoEn(e0)).toBe(false);
  const e1 = permitirBloqueo(e0, true, 10);
  expect(bloqueoPermitidoEn(e1)).toBe(true);
  expect(eleccionValida(e1)).toBe(true);
  expect(eleccionValida({ ...e1, bloqueo: { permitir: 'si', t: 1 } })).toBe(false);
  // choosing the instruments, or the keys' word, keeps it
  expect(elegir(e1, 'fnirsi', 20).bloqueo).toEqual({ permitir: true, t: 10 });
  expect(permitirTeclas(e1, false, 30).bloqueo).toEqual({ permitir: true, t: 10 });
  // merged: the newer; on equal times «no»; an older copy without the field loses nothing
  expect(unirEleccion(e1, permitirBloqueo(e0, false, 20)).bloqueo).toEqual({ permitir: false, t: 20 });
  expect(unirEleccion(permitirBloqueo(e0, true, 5), permitirBloqueo(e0, false, 5)).bloqueo).toEqual({ permitir: false, t: 5 });
  expect(unirEleccion(e1, { ...e0, t: 99 }).bloqueo).toEqual({ permitir: true, t: 10 });
});

// ------------------------------------------------------------------ the fake link and the real connection

let vite: ViteDevServer;
let C: typeof ModConexion;
let T: typeof ModTransporte;
let R: typeof ModTeclasReal;

test.describe('la conexión real con el enlace falso de la imagen del 11-dic', () => {
  test.describe.configure({ mode: 'serial' });
  test.beforeAll(async ({}, info) => {
    if (info.project.name !== 'escritorio') return;
    const raiz = fileURLToPath(new URL('..', import.meta.url));
    vite = await createServer({ root: raiz, configFile: `${raiz}vite.config.ts`, server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
    C = (await vite.ssrLoadModule('/src/lib/fnirsi-real/conexion.svelte.ts')) as typeof ModConexion;
    T = (await vite.ssrLoadModule('/src/lib/fnirsi-real/transporte.ts')) as typeof ModTransporte;
    R = (await vite.ssrLoadModule('/src/lib/fnirsi-real/teclas-real.ts')) as typeof ModTeclasReal;
  });
  test.afterAll(async () => {
    await vite?.close();
  });

  test('INFO de 48 octetos, la salida por el flujo de estado, los contadores y el bloqueo por el filtro de la aplicación instalada', async () => {
    const f: ModTransporte.EnlaceFalso = { parche: 9, ordenesTecla: true, vigilanciaTeclas: true, generadorApagadoAlArrancar: true, segundaLista: true, salidaGenerador: false, modo: 3, comoNativo: true };
    const c = new C.ConexionFnirsi(new T.Falso(f));
    await c.conectar();
    expect(c.info).toMatchObject({ vigilanciaTeclas: true, generadorApagadoAlArrancar: true, segundaLista: true });
    await expect.poll(() => c.salidaGenerador).toBe(false);
    expect(c.estadoTeclas()?.generador?.salida).toBe(false);
    const e = R.enlaceTeclas(c)!;
    expect(typeof e.bloquear).toBe('function');
    const q = await e.consultar!();
    expect(q.vigilancia?.contadores).toHaveLength(24);
    expect((await e.bloquear!(true)).vigilancia?.bloqueo).toBe(true);
    expect((await e.bloquear!(false)).vigilancia?.bloqueo).toBe(false);
    // the blue key held through the procedure: the output on, seen in the stream
    const { llevarConTeclas } = (await vite.ssrLoadModule('/src/lib/fnirsi-real/ordenes-tecla.ts')) as typeof import('../src/lib/fnirsi-real/ordenes-tecla.ts');
    const r = await llevarConTeclas(e, [{ tipo: 'salida' }]);
    expect(r).toMatchObject({ ok: true, pulsadas: [23] });
    expect(f.salidaGenerador).toBe(true);
    await expect.poll(() => c.salidaGenerador).toBe(true);
    await c.desconectar();
    // an image without `--key-watch`: no lock offered, the request refused by the connection itself
    const g: ModTransporte.EnlaceFalso = { parche: 9, ordenesTecla: true, modo: 1, comoNativo: true };
    const v = new C.ConexionFnirsi(new T.Falso(g));
    await v.conectar();
    expect(v.info?.vigilanciaTeclas).toBe(false);
    expect(R.enlaceTeclas(v)!.bloquear).toBeUndefined();
    await expect(v.bloquearTeclado(true)).rejects.toThrow('--key-watch');
    await v.desconectar();
  });

  test('X-Y: sin registros en el osciloscopio la conexión lee el octeto 0x2000012C y lo dice, con la vuelta a mano', async () => {
    const pila = Array.from(deHex(MULTIMETRO.pila9V!));
    // (the oscilloscope in RUN, by its status block: in STOP the connection says STOP and reads nothing)
    const enMarcha = Array.from({ length: 56 }, (_, k) => (k === 46 ? 1 : 0));
    const f: ModTransporte.EnlaceFalso = { parche: 9, ordenesTecla: true, modo: 2, pantallaXY: true, comoNativo: true, eventos: [pila], repetir: true, memoria: { '200000f8': enMarcha } };
    const c = new C.ConexionFnirsi(new T.Falso(f));
    await c.conectar();
    await expect.poll(() => c.pantallaXY, { timeout: 15_000 }).toBe(true);
    await expect.poll(() => c.mensaje, { timeout: 5_000 }).toBe(TEXTO_XY);
    expect(f.lecturas?.every((x) => x === DIR_MODO_PANTALLA)).toBe(true);
    // read at most once every 5 s
    const n = f.lecturas!.length;
    await new Promise((r) => setTimeout(r, 1500));
    expect(f.lecturas!.length).toBe(n);
    await c.desconectar();
  });
});
