// 2.5 (owner, 3-dic-2026; link patches 7 and 8 on his unit): what the app adds for them, without a browser.
//   - the identification's two new capabilities (bit 3: order 0x05; bit 4: the hold bit of the subscription) and the
//     mode byte's values 0 and 9, read on the unit, and 5, in the firmware's code only;
//   - order 0x05: the request's bytes (little-endian, as the rest of the protocol), the app's filter (1 to 50000 Hz,
//     the same rule as the plugin's, src-tauri/plugins/fnirsi, `cargo test`), the response and the frequency the
//     divider makes, against the seven frequencies a Brymen measured on the unit (2-dic-2026);
//   - the fake link (transporte.ts) as the real one: FREQ, the hold bit, and the bus left at a change of mode;
//   - the general safety guard (lib/guarda-medidor.ts): a meter in current for a voltage, or in voltage for a current;
//   - the 1 Hz of the generator: the reader says what the instrument carries (respuesta.ts), the simulated one plays 1 Hz.
// Single frames built for the test, and the owner's single meter frames of tests/fnirsi-real-datos.ts. No browser:
//   EPA_SIN_SERVIDOR=1 EPA_GRUPO=fnirsi-real npx playwright test tests/fnirsi-real-25-unidad.spec.ts
import { test, expect } from '@playwright/test';
import {
  FLUJO_MANTENER,
  ORDEN_FRECUENCIA,
  ORDEN_INFO,
  ORDEN_SUSCRIBIR,
  RECHAZO_NATIVO,
  frecuenciaReal,
  frecuenciaValida,
  leerInfo,
  modoDe,
  peticion,
  peticionFrecuencia,
  permitidaEnLaAplicacion,
  respuestaFrecuencia,
  textoHercios,
  textoModo,
  u32,
} from '../src/lib/fnirsi-real/protocolo.ts';
import { Falso, FRECUENCIA_FUERA, WebHid, type EnlaceFalso } from '../src/lib/fnirsi-real/transporte.ts';
import { decodificarMultimetro } from '../src/lib/fnirsi-real/multimetro.ts';
import { construirPaquete, decodificar } from '../src/lib/brymen-real/protocolo.ts';
import { altoBrymen, altoFnirsi, altoPantalla, magnitudDeUnidad, posicionFnirsi } from '../src/lib/guarda-medidor.ts';
import { pantallaPara, porQueNo } from '../src/lib/brymen-real/lectura.ts';
import { pantallaFnirsiPara, porQueNoFnirsi, tomarFnirsi } from '../src/lib/fnirsi-real/comparar.ts';
import { juzgar } from '../src/componentes/protoboard/comprobar-montaje.ts';
import { comprobacionesPrevias, type EstadoFnirsiMotor } from '../src/lib/banco24/motor.ts';
import { AVISO_1HZ, FRECUENCIA_REAL_1HZ, fundamentalDeAjuste } from '../src/lib/banco24/respuesta.ts';
import { DDS_INICIAL, fuenteDds } from '../src/componentes/instrumentos/motor/generador.ts';
import { modoQueSigue } from '../src/componentes/instrumentos/fnirsi/sigueReal.ts';
import { MULTIMETRO } from './fnirsi-real-datos.ts';

test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'no browser: once'));

const deHex = (h: string) => Uint8Array.from(h.match(/../g)!.map((x) => parseInt(x, 16)));

/** An identification response of a link with `parche`, mode `modo` and capabilities `cap` (44 payload bytes). */
function info(parche: number, modo: number, cap: number): Uint8Array {
  const r = new Uint8Array(64);
  r[0] = 0x81;
  r[3] = 44;
  r.set(Array.from('2C53LINK', (c) => c.charCodeAt(0)), 8);
  r[16] = 1;
  r[17] = parche;
  r[18] = modo;
  r[44] = cap;
  return r;
}

/** A frequency response: divider, period, output. */
function respuesta(sec: number, hz: number, divisor: number, periodo: number, salida: number, estado = 0, n = 6): Uint8Array {
  const r = new Uint8Array(64);
  r[0] = 0x85;
  r[1] = sec;
  r[2] = estado;
  r[3] = n;
  for (let k = 0; k < 4; k++) r[4 + k] = (hz >>> (8 * k)) & 0xff;
  for (let k = 0; k < 4; k++) r[8 + k] = (divisor >>> (8 * k)) & 0xff;
  r[12] = periodo;
  r[13] = salida;
  return r;
}

test('la identificación: las capacidades 0x08 (FREQ) y 0x10 (mantener el enlace), y el octeto de modo', () => {
  const p8 = leerInfo(info(8, 2, 0x1f))!;
  expect([p8.parche, p8.frecuenciaUsb, p8.mantenerEnlace, p8.modo, p8.modoNumero]).toEqual([8, true, true, 'osciloscopio', 2]);
  const p6 = leerInfo(info(6, 1, 0x07))!;
  expect([p6.frecuenciaUsb, p6.mantenerEnlace, p6.modo]).toEqual([false, false, 'multimetro']);
  // the mode byte (owner, 3-dic): 0 the screen of the modes and 9 a panel or the menu up, read on the unit; 5 by the code alone
  expect([0, 1, 2, 3, 9, 5, 4].map(modoDe)).toEqual(['eleccion', 'multimetro', 'osciloscopio', 'generador', 'panel', 'otro', 'otro']);
  expect(textoModo(0)).toBe('en la pantalla donde se elige el modo');
  expect(textoModo(9)).toBe('en el osciloscopio, con un panel o su menú abierto');
  expect(textoModo(5)).toContain('no se ha visto en el aparato');
  // the hold bit is bit 3 of the subscription mask
  expect(FLUJO_MANTENER).toBe(0x08);
  // the drawn FNIRSI stays in the oscilloscope under a panel and leaves the screen of the modes alone
  expect(modoQueSigue('conectado', true, 'panel').modo).toBe('osc');
  expect(modoQueSigue('conectado', true, 'eleccion').modo).toBeNull();
});

test('FREQ: los hercios en los octetos 4 a 7, little-endian, y nada más', () => {
  const r = peticionFrecuencia(7, 50000);
  expect(Array.from(r.subarray(0, 8))).toEqual([0x05, 7, 0, 0, 0x50, 0xc3, 0x00, 0x00]);
  expect(r.subarray(8).every((x) => x === 0)).toBe(true);
  expect(u32(peticionFrecuencia(1, 447), 4)).toBe(447);
  for (const malo of [0, 50001, 1.5, -1, NaN]) expect(() => peticionFrecuencia(1, malo)).toThrow('de 1 a 50 000 Hz');
  expect([1, 50000].every(frecuenciaValida)).toBe(true);
});

test('el filtro de la aplicación deja pasar FREQ solo de 1 a 50 000 Hz (el mismo criterio que el del complemento)', () => {
  const con = (hz: number) => {
    const r = peticion(ORDEN_FRECUENCIA, 1);
    for (let k = 0; k < 4; k++) r[4 + k] = (hz >>> (8 * k)) & 0xff;
    return r;
  };
  expect(permitidaEnLaAplicacion(con(0))).toBe(false);
  expect(permitidaEnLaAplicacion(con(1))).toBe(true);
  expect(permitidaEnLaAplicacion(con(50000))).toBe(true);
  expect(permitidaEnLaAplicacion(con(50001))).toBe(false);
  expect(permitidaEnLaAplicacion(con(50000 + 65536))).toBe(false);
  expect(permitidaEnLaAplicacion(con(0xffffffff))).toBe(false);
  // a request too short to carry its hertz
  expect(permitidaEnLaAplicacion([0x05, 1, 0, 0, 0x90, 0x01])).toBe(false);
  // the other orders stay as they were (0x06 and on: nothing)
  for (const orden of [0x00, 0x06, 0x07, 0x10, 0x80, 0xff]) expect(permitidaEnLaAplicacion(con(400).map((x, k) => (k === 0 ? orden : x)))).toBe(false);
  expect(RECHAZO_NATIVO).toContain('la frecuencia del generador');
});

test('la frecuencia real con el divisor: los siete valores medidos con el Brymen en el aparato (2-dic-2026)', () => {
  // [asked, divider of the link's response, the timer's arithmetic, what the Brymen showed] (hardware_results_2026-12-02.md)
  const medidos: [number, number, number, number][] = [
    [447, 2683, 447.094, 447.1],
    [697, 1720, 697.269, 697.3],
    [1087, 1102, 1087.94, 1088],
    [1694, 707, 1694.92, 1695],
    [2640, 453, 2643.17, 2643],
    [4116, 290, 4123.71, 4123],
    [6415, 186, 6417.11, 6417],
  ];
  for (const [hz, divisor, cuenta, brymen] of medidos) {
    // the link's divider from 20 Hz up: 240e6 // (200 × Hz) − 1, period 1
    expect(Math.floor(240e6 / (200 * hz)) - 1).toBe(divisor);
    const real = frecuenciaReal(divisor, 1);
    expect(real).toBeCloseTo(cuenta, 1);
    expect(Math.abs(real - cuenta)).toBeLessThan(cuenta * 5e-6);
    // the Brymen's four digits, or one count under (75.99 for 76.0023, 4.123 k for 4.1237 k)
    const cifra = brymen >= 1000 ? 1 : 0.1;
    expect(real - brymen).toBeGreaterThanOrEqual(-cifra / 2);
    expect(real - brymen).toBeLessThan(cifra);
  }
  // exact when the hertz divide 1 200 000: 20, 400, 1000, 10000
  expect(frecuenciaReal(59999, 1)).toBe(20);
  expect(frecuenciaReal(2999, 1)).toBe(400);
  expect(frecuenciaReal(1199, 1)).toBe(1000);
  expect(frecuenciaReal(119, 1)).toBe(10000);
  // FREQ 1 in the link's emulator: divider 59999, period 39 → 1 Hz
  expect(frecuenciaReal(59999, 39)).toBe(1);
  expect(textoHercios(447.0938)).toBe('447,09 Hz');
  expect(textoHercios(400)).toBe('400 Hz');
  expect(textoHercios(2.2035)).toBe('2,2035 Hz');
});

test('la respuesta de FREQ: divisor de 32 bits, periodo, salida; estado 2 fuera de rango', () => {
  const r = respuestaFrecuencia(respuesta(9, 447, 2683, 1, 1), 9, 447);
  expect(r).toMatchObject({ pedida: 447, divisor: 2683, periodo: 1, salida: true });
  expect(r !== null && typeof r === 'object' && r.real).toBeCloseTo(447.094, 2);
  expect(respuestaFrecuencia(respuesta(9, 400, 2999, 1, 0), 9, 400)).toMatchObject({ salida: false, real: 400 });
  expect(respuestaFrecuencia(respuesta(9, 60000, 0, 0, 0, 2, 0), 9, 60000)).toBe('fuera');
  expect(respuestaFrecuencia(respuesta(9, 400, 2999, 1, 1, 1, 0), 9, 400)).toBe('rechazada');
  expect(respuestaFrecuencia(respuesta(9, 400, 2999, 1, 1, 0, 5), 9, 400)).toBe('rechazada');
  // another sequence, another frequency, another order: not this one
  expect(respuestaFrecuencia(respuesta(8, 400, 2999, 1, 1), 9, 400)).toBeNull();
  expect(respuestaFrecuencia(respuesta(9, 401, 2999, 1, 1), 9, 400)).toBeNull();
});

test('el enlace simulado de las pruebas: FREQ como el del aparato, y el bus que deja al cambiar de modo', async () => {
  const c: EnlaceFalso = { parche: 8, modo: 1 };
  const f = new Falso(c);
  await f.abrir();
  await f.enviar(peticion(ORDEN_INFO, 1));
  let r = (await f.leer(0, 10)).bytes;
  expect(leerInfo(r.subarray(0, 64))).toMatchObject({ frecuenciaUsb: true, mantenerEnlace: true });
  await f.enviar(peticionFrecuencia(2, 447));
  r = (await f.leer(0, 10)).bytes;
  expect(respuestaFrecuencia(r.subarray(0, 64), 2, 447)).toMatchObject({ divisor: 2683, periodo: 1, salida: true });
  // 1 Hz: the link halves stock's divider (119999 does not fit 16 bits) and doubles the period (the link's emulator)
  await f.enviar(peticionFrecuencia(3, 1));
  r = (await f.leer(0, 10)).bytes;
  expect(respuestaFrecuencia(r.subarray(0, 64), 3, 1)).toMatchObject({ divisor: 59999, periodo: 39, real: 1 });
  expect(c.frecuencias).toEqual([447, 1]);
  // with the hold bit, the screen of the modes keeps the link; a panel too with patch 8
  await f.enviar(peticion(ORDEN_SUSCRIBIR, 4, 0x01 | 0x02 | FLUJO_MANTENER));
  expect((await f.leer(0, 10)).bytes[2]).toBe(0);
  for (const m of [0, 2, 9, 3, 1]) {
    c.modo = m;
    await expect(f.leer(0, 10)).resolves.toBeDefined();
  }
  // patch 7: lost under a panel even with the bit
  const c7: EnlaceFalso = { parche: 7, modo: 2 };
  const f7 = new Falso(c7);
  await f7.abrir();
  await f7.enviar(peticion(ORDEN_SUSCRIBIR, 1, 0x03 | FLUJO_MANTENER));
  c7.modo = 0;
  await expect(f7.leer(0, 10)).resolves.toBeDefined();
  c7.modo = 9;
  await expect(f7.leer(0, 10)).rejects.toThrow('Se ha perdido la conexión');
  // and cannot be opened again until the instrument is back in a measuring mode
  await expect(f7.abrir()).rejects.toThrow();
  c7.modo = 2;
  await expect(f7.abrir()).resolves.toContain('stock-link');
  // without the bit (patch 7 on), the screen of the modes loses it
  await f7.enviar(peticion(ORDEN_SUSCRIBIR, 2, 0x03));
  c7.modo = 0;
  await expect(f7.leer(0, 10)).rejects.toThrow('Se ha perdido la conexión');
  // a link before patch 7: no FREQ (status 1), no hold bit (status 3)
  const c6: EnlaceFalso = { parche: 6, modo: 3 };
  const f6 = new Falso(c6);
  await f6.abrir();
  await f6.enviar(peticionFrecuencia(1, 400));
  await f6.enviar(peticion(ORDEN_SUSCRIBIR, 2, 0x03 | FLUJO_MANTENER));
  r = (await f6.leer(0, 10)).bytes;
  expect([r[2], r[64 + 2]]).toEqual([1, 3]);
});

test('WebHID: la guarda deja salir FREQ solo de 1 a 50 000 Hz', async () => {
  const w = new WebHid();
  const con = (hz: number) => {
    const r = peticion(ORDEN_FRECUENCIA, 1);
    for (let k = 0; k < 4; k++) r[4 + k] = (hz >>> (8 * k)) & 0xff;
    return r;
  };
  await expect(w.enviar(con(0))).rejects.toThrow(FRECUENCIA_FUERA);
  await expect(w.enviar(con(50001))).rejects.toThrow(FRECUENCIA_FUERA);
  // (a valid one passes the guard and stops at the closed device)
  await expect(w.enviar(con(400))).rejects.toThrow('Se ha perdido la conexión');
});

// ------------------------------------------------------------------ the general safety guard (owner's point 4)

const fnirsi = (clave: string) => decodificarMultimetro(deHex(MULTIMETRO[clave]!));

test('la guarda: un medidor en corriente cuando se mide tensión, o en tensión cuando se mide corriente, no toma nada', () => {
  expect(['V', 'mV', 'A', 'mA', 'µA', 'Ω', 'kΩ', 'F'].map(magnitudDeUnidad)).toEqual(['tension', 'tension', 'corriente', 'corriente', 'corriente', 'otra', 'otra', 'otra']);
  // the Brymen: its selector by its main display
  const ma = decodificar(construirPaquete({ principal: '12.53', unidad: 'mA', dc: true }));
  const v = decodificar(construirPaquete({ principal: '5.054', unidad: 'V', dc: true }));
  expect(altoBrymen(ma, 'V')).toMatch(/^Alto: su Brymen está en corriente y esta medida es de tensión/);
  expect(altoBrymen(v, 'mA')).toMatch(/^Alto: su Brymen está en tensión y esta medida es de corriente/);
  expect([altoBrymen(v, 'V'), altoBrymen(ma, 'mA'), altoBrymen(ma, 'Ω'), altoBrymen(null, 'V')]).toEqual([null, null, null, null]);
  expect(pantallaPara(ma, 'V')).toBeNull();
  expect(porQueNo(ma, 'V')).toMatch(/^Alto: su Brymen está en corriente/);
  // the FNIRSI: its function, from the owner's frames (mA and DC volts)
  const fma = fnirsi('maNegativo');
  const fv = fnirsi('pila9V');
  expect([posicionFnirsi(fma), posicionFnirsi(fv)]).toEqual(['corriente', 'tension']);
  expect(altoFnirsi(fma, 'V')).toMatch(/^Alto: el multímetro de su FNIRSI está en corriente/);
  expect(altoFnirsi(fv, 'A')).toMatch(/^Alto: el multímetro de su FNIRSI está en tensión/);
  expect(altoFnirsi(fv, 'V')).toBeNull();
  expect(pantallaFnirsiPara(fma, 'V')).toBeNull();
  const conexion = (l: ReturnType<typeof fnirsi>) => ({ estado: 'conectado', modo: 'multimetro' as const, multimetroVigente: () => l });
  expect(porQueNoFnirsi(conexion(fma), 'V')).toMatch(/^Alto:/);
  expect(tomarFnirsi(conexion(fma), 'V')).toEqual({ aviso: expect.stringMatching(/^Alto:/) });
  // the guided assembly: a voltage check with the display in amperes
  const p = ma.principal;
  expect(juzgar({ unidad: 'V', funcion: 'vdc', min: 4, max: 6 } as Parameters<typeof juzgar>[0], { pantalla: p, diodo: false, continuidad: false, hold: false, fiable: true })).toMatchObject({
    estado: 'funcion',
    texto: expect.stringMatching(/^Alto: el aparato está en corriente/),
  });
  expect(altoPantalla('V', 'V')).toBeNull();
});

test('la guarda en «Caracterizar el banco»: el barrido no empieza con un medidor en corriente', () => {
  const fma = fnirsi('maNegativo');
  const f: EstadoFnirsiMotor = { conectado: true, ondasAMedida: true, parche: 8, entradaUsb: 13, modo: 'multimetro', lectura: fma, generador: null, mantiene: true, frecuenciaUsb: true };
  const ma = decodificar(construirPaquete({ principal: '12.53', unidad: 'mA', dc: true }));
  const c = comprobacionesPrevias(f, { conectado: true, lectura: ma }, { fnirsi: 'vdc', brymen: 'vdc', amplitud: 3, frecuencia: 50 });
  const altos = c.filter((x) => x.ok === false && x.texto.startsWith('Alto:'));
  expect(altos).toHaveLength(2);
  expect(altos[0]!.texto).toMatch(/^Alto: el multímetro de su FNIRSI está en corriente/);
  expect(altos[1]!.texto).toMatch(/^Alto: su Brymen está en corriente/);
  // the frequency, with a link that sets it: the check says the panel's button
  expect(c.find((x) => x.texto.includes('50 Hz'))!.texto).toContain('«Poner el generador en 50 Hz con el enlace»');
  // with the link held, the multimeter's step does not speak of reconnecting
  const g = comprobacionesPrevias({ ...f, modo: 'generador', lectura: null }, { conectado: true, lectura: null }, { fnirsi: 'vac', brymen: null, amplitud: null, frecuencia: null });
  expect(g.find((x) => x.texto.startsWith('Ponga el FNIRSI en su multímetro'))!.texto).toContain('el enlace sigue conectado');
});

// ------------------------------------------------------------------ 1 Hz

test('1 Hz: con las teclas, la aplicación no adivina el firmware; con FREQ ajusta con la frecuencia del divisor', () => {
  // nothing said: no frequency to fit, and the advice says both cases
  const nada = fundamentalDeAjuste(1);
  expect(Number.isNaN(nada.f0)).toBe(true);
  expect(nada.aviso).toBe(AVISO_1HZ);
  expect(AVISO_1HZ).toContain('firmware de fábrica');
  expect(AVISO_1HZ).toContain('--generator-1hz');
  expect(AVISO_1HZ).toContain('no puede saber cuál lleva');
  expect(fundamentalDeAjuste(1, 'fabrica').f0).toBe(FRECUENCIA_REAL_1HZ);
  expect(fundamentalDeAjuste(1, 'generador-1hz').f0).toBe(1);
  // a frequency set with the link: the divider's frequency, whatever the setting says
  expect(fundamentalDeAjuste(447, null, frecuenciaReal(2683, 1))).toEqual({ f0: frecuenciaReal(2683, 1), aviso: null });
  expect(fundamentalDeAjuste(5)).toEqual({ f0: 5, aviso: null });
});

test('el FNIRSI simulado da 1 Hz a 1 Hz (como la imagen del dueño con --generator-1hz)', () => {
  const t = fuenteDds({ ...DDS_INICIAL, forma: 'seno', frecuencia: 1 }).texto;
  expect(t).toMatch(/^SIN\(\S+ \S+ 1 0 0 -90\)$/);
});
