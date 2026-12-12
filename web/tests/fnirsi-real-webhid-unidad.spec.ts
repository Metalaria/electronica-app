// 2.2 (owner, 26-11): the browser's WebHID path reads the instrument's memory (order 0x02) only inside the
// generator's wave table, 1 to 56 bytes from 0x20000F5A to 0x20000F5A + 200, the same rule as the installed app's
// plugin filter (src-tauri/plugins/fnirsi/src/lib.rs `permitida`). The transport refuses anything else before it
// reaches the device; and no code of the app builds such a read any more (before, the connection read the
// generator's settings at 0x20000F50, the oscilloscope's state at 0x200000F8 and its measurements at 0x20000208).
// No browser nor server:
//   EPA_SIN_SERVIDOR=1 EPA_GRUPO=fnirsi-real npx playwright test tests/fnirsi-real-webhid-unidad.spec.ts
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebHid, LECTURA_FUERA_DE_TABLA, TECLA_FUERA } from '../src/lib/fnirsi-real/transporte.ts';
import {
  ORDEN_INFO,
  ORDEN_LEER,
  ORDEN_ONDA,
  ORDEN_SUSCRIBIR,
  ORDEN_TECLA,
  PID_ENLACE,
  RECHAZO_NATIVO,
  DIR_MODO_PANTALLA,
  PRODUCTO_ENLACE,
  VID_ENLACE,
  peticion,
  peticionLeer,
  peticionOnda,
  permitidaEnLaAplicacion,
} from '../src/lib/fnirsi-real/protocolo.ts';
import { DIR_TABLA_ONDA } from '../src/lib/fnirsi-real/ondas.ts';
import { peticionEstadoTecla } from '../src/lib/fnirsi-real/teclas.ts';

test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'no browser: once'));

/** A WebHID device standing in for the link: it records every report the transport sends it. */
function dispositivoFalso() {
  const enviados: number[][] = [];
  const d = {
    opened: false,
    productName: PRODUCTO_ENLACE,
    vendorId: VID_ENLACE,
    productId: PID_ENLACE,
    async open() {
      d.opened = true;
    },
    async close() {
      d.opened = false;
    },
    async sendReport(_id: number, datos: BufferSource) {
      enviados.push(Array.from(datos instanceof Uint8Array ? datos : new Uint8Array(datos as ArrayBuffer)));
    },
    addEventListener() {},
    removeEventListener() {},
  };
  const hid = { getDevices: async () => [d], requestDevice: async () => [d], addEventListener() {}, removeEventListener() {} };
  return { hid, enviados };
}

async function abierto() {
  const { hid, enviados } = dispositivoFalso();
  Object.defineProperty(globalThis, 'navigator', { value: { hid }, configurable: true, writable: true });
  const t = new WebHid();
  await t.abrir();
  return { t, enviados };
}

/** A read request with any length byte and address (peticionLeer itself refuses a length outside 1 … 56). */
function lectura(n: number, x: number): Uint8Array {
  const r = peticion(ORDEN_LEER, 1, n);
  for (let k = 0; k < 4; k++) r[4 + k] = (x >>> (8 * k)) & 0xff;
  return r;
}

test('WebHID: una lectura 0x02 fuera de la tabla de ondas no llega al dispositivo; dentro de ella, sí (los mismos bordes que el filtro nativo)', async () => {
  const { t, enviados } = await abierto();
  // the three reads the app made before 2.2
  for (const [x, n] of [[0x20000f50, 10], [0x200000f8, 56], [0x20000208, 48]] as const)
    await expect(t.enviar(peticionLeer(1, x, n)), `0x${x.toString(16)}`).rejects.toThrow(LECTURA_FUERA_DE_TABLA);
  expect(enviados).toEqual([]);
  // the edges of the native rule, one by one, against what reached the device
  const inicio = DIR_TABLA_ONDA;
  const fin = inicio + 200;
  const casos = [[0, inicio], [1, inicio], [56, inicio], [57, inicio], [1, inicio - 1], [56, fin - 56], [56, fin - 55], [1, fin], [56, 0xffffffff], [255, inicio]] as const;
  for (const [n, x] of casos) {
    const p = lectura(n, x);
    const antes = enviados.length;
    if (permitidaEnLaAplicacion(p)) await expect(t.enviar(p)).resolves.toBeUndefined();
    else await expect(t.enviar(p)).rejects.toThrow(LECTURA_FUERA_DE_TABLA);
    expect(enviados.length - antes, `lectura ${n} en ${x.toString(16)}`).toBe(permitidaEnLaAplicacion(p) ? 1 : 0);
  }
  expect(enviados.length).toBe(casos.filter(([n, x]) => permitidaEnLaAplicacion(lectura(n, x))).length);
  expect(enviados.length).toBe(3);
  // the guard is only for reads: the identification, the subscription and the custom wave go through as before
  await t.enviar(peticion(ORDEN_INFO, 2));
  await t.enviar(peticion(ORDEN_SUSCRIBIR, 3, 3));
  await t.enviar(peticionOnda(4, 0, Array.from({ length: 28 }, () => 2047)));
  expect(enviados.slice(-3).map((r) => r[0])).toEqual([ORDEN_INFO, ORDEN_SUSCRIBIR, ORDEN_ONDA]);
  await t.cerrar();
});

test('WebHID (4.1, revisión I10 y M9): el filtro entero para toda orden, más de 64 bytes no, y la lectura con [3] = 0 y nada tras la dirección', async () => {
  const { t, enviados } = await abierto();
  // any order the filters do not know (0x00, 0x07 … 0xFF), even with a read's arguments: refused before the device
  for (let o = 0; o < 256; o++) {
    if ([ORDEN_INFO, ORDEN_LEER, ORDEN_SUSCRIBIR, ORDEN_ONDA, 0x05, ORDEN_TECLA].includes(o)) continue;
    const p = lectura(1, DIR_MODO_PANTALLA);
    p[0] = o;
    await expect(t.enviar(p), `orden 0x${o.toString(16)}`).rejects.toThrow(RECHAZO_NATIVO);
  }
  // the custom wave outside its table (29 samples; position 100; a position near 2³²)
  for (const [n, x] of [[29, 0], [1, 100], [28, 73], [0, 0], [1, 0xffffffff]] as const) {
    const p = peticion(ORDEN_ONDA, 1, n);
    for (let k = 0; k < 4; k++) p[4 + k] = (x >>> (8 * k)) & 0xff;
    await expect(t.enviar(p), `onda ${n} en ${x}`).rejects.toThrow(RECHAZO_NATIVO);
  }
  // more than one report: refused, whatever it carries
  const largo = new Uint8Array(65);
  largo[0] = ORDEN_INFO;
  await expect(t.enviar(largo)).rejects.toThrow(RECHAZO_NATIVO);
  const tecla65 = new Uint8Array(65);
  tecla65.set(peticionEstadoTecla(1));
  await expect(t.enviar(tecla65)).rejects.toThrow(TECLA_FUERA);
  // a read: [3] other than 0, or a byte after the address, refused (both reads the app makes)
  for (const p0 of [lectura(1, DIR_MODO_PANTALLA), lectura(56, DIR_TABLA_ONDA)]) {
    for (const k of [3, 8, 9, 40, 63]) {
      const p = p0.slice();
      p[k] = 1;
      await expect(t.enviar(p), `byte ${k}`).rejects.toThrow(LECTURA_FUERA_DE_TABLA);
    }
  }
  expect(enviados).toEqual([]);
  // what the app sends still goes: the two reads, and a 64-byte state query
  await t.enviar(lectura(1, DIR_MODO_PANTALLA));
  await t.enviar(lectura(56, DIR_TABLA_ONDA));
  await t.enviar(peticionEstadoTecla(2));
  expect(enviados.map((r) => r[0])).toEqual([ORDEN_LEER, ORDEN_LEER, ORDEN_TECLA]);
  // the mirror: nothing over 64 bytes
  expect(permitidaEnLaAplicacion(largo)).toBe(false);
  expect(permitidaEnLaAplicacion(new Uint8Array(0))).toBe(false);
  await t.cerrar();
});

test('ningún código de la aplicación pide una lectura 0x02 fuera de la tabla de ondas', () => {
  const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
  const ficheros: string[] = [];
  const recorrer = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) recorrer(p);
      else if (/\.(ts|svelte)$/.test(e.name)) ficheros.push(p);
    }
  };
  recorrer(raiz);
  const llamadas: string[] = [];
  for (const f of ficheros) {
    // (the code only: comments may tell what was read before)
    const s = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
    for (const m of s.matchAll(/peticionLeer\(([^)]*)\)/g)) if (!s.slice(0, m.index!).endsWith('function ')) llamadas.push(`${path.relative(raiz, f)}: ${m[0]}`);
    // the addresses of the old reads are named only where they are documented (estado.ts) and in the test link
    if (!/fnirsi-real[/\\](estado|transporte)\.ts$/.test(f)) {
      expect(s, f).not.toMatch(/DIR_GENERADOR|DIR_ESTADO_OSCILOSCOPIO|DIR_MEDIDAS_CH1/);
      expect(s, f).not.toMatch(/0x20000f50|0x200000f8|0x20000208/i);
    }
  }
  // the only reads the app builds: the wave table, read back after a waveform was sent (conexion.svelte.ts
  // enviarOnda), and (4.1, owner's note of 11-dic-2026) one byte at 0x2000012C, the oscilloscope's display mode
  // (protocolo.ts peticionModoPantalla, the only builder of it)
  const modo = path.join('lib', 'fnirsi-real', 'protocolo.ts') + ': peticionLeer(secuencia, DIR_MODO_PANTALLA, 1)';
  const fuera = llamadas.filter((l) => !/peticionLeer\(sec, DIR_TABLA_ONDA \+ desde, largo\)$/.test(l) && l !== modo);
  expect(fuera).toEqual([]);
  expect(llamadas.filter((l) => l === modo)).toHaveLength(1);
  expect(llamadas.some((l) => l.startsWith(path.join('lib', 'fnirsi-real', 'conexion.svelte.ts')))).toBe(true);
});
