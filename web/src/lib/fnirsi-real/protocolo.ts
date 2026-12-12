// The real FNIRSI 2C53T through «stock-link» — the reports of the link, shared by every platform (the native
// transports, src-tauri/plugins/fnirsi, and WebHID only move raw 64-byte reports; everything is decoded here and in
// multimetro.ts / osciloscopio.ts).
//
// «stock-link» is a small patch on FNIRSI's own V1.2.0 firmware (github.com/Metalaria/fnirsi-2c53t-link): the
// instrument keeps its factory measurements and calibration and gains a vendor HID interface (USB 1209:0001,
// product «2C53T stock-link») that reports what its own firmware has just measured. The format below is the one
// that project documents (its README, «Protocol»), checked against a real unit on 2026-11-23.
//
// Every report is 64 bytes, without a report id, little-endian numbers:
//   request   (host → link): [0] order, [1] sequence, [2] argument, [3] 0, [4…7] address
//   response  (link → host): [0] order | 0x80, [1] sequence, [2] status (0 = fine), [3] payload bytes, [4…7] address,
//                            [8…] payload
//   event     (link → host): [0] kind, [1] sequence, [2] sub-kind or channel, [3] payload bytes, [4…7] tick (ms since
//                            the instrument started) or offset, [8…] payload
// Orders used here: 0x01 identification, 0x02 read ([2] = bytes wanted, at most 56, of the instrument's own memory
// at [4…7]: the link only reads, and answers with a status other than 0 for an address outside the processor's
// flash and RAM), 0x03 subscription ([2] = bit 0 multimeter, bit 1 oscilloscope, bit 2 status; a link without the
// status stream refuses a mask with its bit). The link answers each request with exactly one response; events may
// arrive before it. A session starts unsubscribed.
// Events: 0x90 multimeter frame, 0xA0 oscilloscope record header, 0xA1 oscilloscope record data (see the two
// decoders), 0xB0 status. Up to patch 3 the link never writes anything in the instrument. Patch 4 (on the real
// unit since 2026-11-25) adds order 0x04, which stores samples in the table its signal generator plays and in
// nothing else ([2] = samples, 1 to 28; [4…7] = position of the first in the table, 0 to 99; from [8] the samples,
// 16 bits each). A link says it has it with bit 1 of the same byte that announces the status stream. See ondas.ts.
//
// The status stream (patch 3 of the link, on the real unit since 2026-11-24) carries what the other two do not:
// every 100 ms one block of the instrument's memory, taking turns among those of the mode it is in ([2] says
// which): 1 the generator's ten bytes (generator and oscilloscope), 2 and 3 the oscilloscope's own measurements
// of CH1 and CH2, 48 bytes and one more that is 1 while it runs (oscilloscope), 4 sixteen more bytes of the
// multimeter's state (multimeter). Their layouts are in estado.ts. A link says it has this stream in its
// identification: one more byte after the counters, bit 0. The protocol version is still 1: a link without the
// stream is asked for the same blocks with order 0x02 instead.
//
// The link is only on the bus while the instrument is in one of its three measuring modes; FNIRSI's firmware
// disconnects USB at every mode change, so the link disappears for about a second and comes back (conexion.svelte.ts
// reconnects by itself). In «USB Sharing» the instrument is its factory mass-storage drive and there is no link.
//
// 2.5 (owner, 3-dic-2026; link patches 7 and 8, on his unit since 2-dic and 3-dic):
//   - bit 3 (0x08) of the subscription mask is not a stream: while it is set the link stays on the bus in the
//     screen where the mode is chosen (mode 0) and, by the code, in mode 5 (patch 7), and from patch 8 also with a
//     panel or the menu of the oscilloscope up (mode 9). A link says it takes the bit with bit 4 (0x10) of its
//     capabilities byte. With it, there is no re-enumeration at a change of mode: the app follows the mode itself
//     from the mode byte ([18] of the identification, [21] of every 0x90 event). Without it, everything as before.
//   - order 0x05 sets the generator's frequency: [4…7] the hertz (1 to 50000, little-endian); the response carries
//     six bytes: the timer's divider (32 bits), its period (8 bits) and 1 if the output is on (0: the frequency is
//     only stored). Status 2 out of range. A link says it has it with bit 3 (0x08) of its capabilities. The timer
//     makes 240 MHz / ((divider + 1) × (period + 1)) updates a second, one per sample of the 100 of the table, so
//     the frequency played is that over 100 and is not always the one asked for (frecuenciaReal).
//
// 3.1 (owner, 4-dic-2026; link patch 9 built with `--key-orders`, checked on his unit that day; the owner's note
// NOTA_PARCHE9.md is the only source): order 0x06 «KEY» stores ONE key order that FNIRSI's own key scan (every 10 ms)
// sends when no physical key was pressed for 300 ms; the factory handler of that key does the rest. Request: [1]
// sequence, [2] key code (0 = ask how the last order went), [3] 0, [4…7] 0x3159454B little-endian («KEY1»; any other
// value: status 2 and nothing stored). Response 0x86, status 0, 16 bytes from [8], or more (4.0.1: later images append
// to it; teclas.ts respuestaTecla reads the first 16). A link
// says it has it with bit 7 (0x80) of its capabilities byte; bits 5 (0x20) and 6 (0x40) say the image changes two
// screens (the generator shows the frequency that plays; the V~ screen marks the frequency it does not have or the
// one above 1 kHz) and change nothing of the protocol: they are only shown. What the app sends with it, and the
// rules it keeps, are in teclas.ts (the only place that builds a KEY request).
//
// 4.1 (owner's note of 11-dic-2026, NOTA_FNIRSI_11DIC.md; the image flashed that day, sha256 8d89bf63…6b73, built with
// `--key-watch` and `--generator-off-at-start`; the link's README, «Protocol»). Everything optional to read; the
// protocol is still 1 and the responses only grow at the end:
//   - INFO is 48 bytes of payload where it was 44. [52]: bit 0 the keyboard's keys are counted and can be locked, bit 1
//     the generator's output starts off at power-on. [47] (it was already there): bit 2 the second list of keys
//     (`--key-panels`: the blue key held in the generator among others), bit 3 the third. [48…51] (the address of the
//     names of the added waveforms) is never read; [54…55] (the flash size) is not used.
//   - KEY answers 46 bytes (16, 20 with the AUTO gate): [28] 1 while a lock stands, [29] keys dropped under one, [30 + n]
//     how many times the key of code n was found on the keyboard (1 power, 2–15 short presses, 16–23 held; up to 255;
//     a key ordered by USB is not counted). A KEY request for no key ([2] 0) with 0x4C in [3] takes the lock or renews
//     it for 3000 ticks; with 0x55 it ends it. teclas.ts reads and builds them.
//   - The oscilloscope's display mode is the byte 0x2000012C (0 Y-T, 1 X-Y; [52] of a record's 56 settings bytes): in
//     X-Y the factory firmware hands no record over, so the app reads that one byte, and only it, when no capture
//     arrives in the oscilloscope (peticionModoPantalla).
// The three filters let through, besides what they did, exactly: code 23 (the blue key held), [2] 0 with [3] 0x4C or
// 0x55, and a read of one byte at 0x2000012C.

export const VID_ENLACE = 0x1209;
export const PID_ENLACE = 0x0001;
export const PRODUCTO_ENLACE = '2C53T stock-link';
export const INFORME = 64;

export const ORDEN_INFO = 0x01;
export const ORDEN_LEER = 0x02;
export const ORDEN_SUSCRIBIR = 0x03;
export const ORDEN_ONDA = 0x04;
/** 2.5: the generator's frequency (link patch 7). */
export const ORDEN_FRECUENCIA = 0x05;
export const FRECUENCIA_MINIMA = 1;
export const FRECUENCIA_MAXIMA = 50_000;
/** The clock of the generator's timer (240 MHz: the link's notes, and fifteen dividers measured with a Brymen, 2-dic-2026). */
export const RELOJ_GENERADOR = 240_000_000;
/** Most bytes one report carries after its eight-byte head. */
export const CARGA_MAXIMA = 56;
export const FLUJO_MULTIMETRO = 0x01;
export const FLUJO_OSCILOSCOPIO = 0x02;
export const FLUJO_ESTADO = 0x04;
/** 2.5: not a stream: the link stays on the bus at a change of mode (patch 7 on; what it covers goes by the patch). */
export const FLUJO_MANTENER = 0x08;
/** The first patch whose hold also covers a panel or the menu of the oscilloscope (mode 9). */
export const PARCHE_MANTIENE_PANELES = 8;
/** 3.1: the key order (link patch 9 with `--key-orders`; capabilities bit 7). */
export const ORDEN_TECLA = 0x06;
/** 3.1: the KEY request's [4…7], little-endian (the bytes 4B 45 59 31, «KEY1»). */
export const FIRMA_TECLA = 0x3159454b;
/**
 * 3.1 (owner, 4-dic-2026): the only key codes the app may ever put in a KEY request — 0 (ask the state of the last
 * order), 4 MOVE (DC/AC inside the voltage entry), 14 right (Auto → voltage), 15 the blue key (HOLD off), 17, 18 and
 * 19 (to the multimeter, the oscilloscope, the generator); 4.1 (owner, 11-dic-2026): 23, the blue key held (the
 * generator's output on). The three filters let nothing else through.
 */
export const TECLAS_PERMITIDAS: readonly number[] = [0, 4, 14, 15, 17, 18, 19, 23];
/** 4.1: [3] of a KEY request for no key that takes (or renews) the keyboard's lock, and that ends it. */
export const BLOQUEO_PONER = 0x4c;
export const BLOQUEO_QUITAR = 0x55;
export const BLOQUEO_TECLADO: readonly number[] = [BLOQUEO_PONER, BLOQUEO_QUITAR];
/** 4.1: the oscilloscope's display mode (0 Y-T, 1 X-Y): the one byte outside the wave table the app reads. */
export const DIR_MODO_PANTALLA = 0x2000012c;
/** The generator's wave table (100 samples of 16 bits): what the app reads back after sending a waveform. */
export const DIR_TABLA = 0x20000f5a;
export const LARGO_TABLA = 200;
/** 3.1: the capabilities bits of the identification's byte 44. */
export const CAPACIDAD_ORDENES_TECLA = 0x80;
export const CAPACIDAD_PANTALLA_BIT5 = 0x20;
export const CAPACIDAD_PANTALLA_BIT6 = 0x40;

export const EVT_MULTIMETRO = 0x90;
export const EVT_OSC_CABECERA = 0xa0;
export const EVT_OSC_DATOS = 0xa1;
export const EVT_ESTADO = 0xb0;

/** The blocks of the status stream ([2] of its events). */
export const ESTADO_GENERADOR = 1;
export const ESTADO_MEDIDAS_CH1 = 2;
export const ESTADO_MEDIDAS_CH2 = 3;
export const ESTADO_MULTIMETRO = 4;

/** The protocol version this decoder was written for. */
export const PROTOCOLO = 1;
const FIRMA = '2C53LINK';

/**
 * The instrument's mode (FNIRSI's own state byte). 2.5 (owner, 3-dic, read on his unit with patches 7 and 8): 0 is
 * the screen where the mode is chosen ('eleccion') and 9 the oscilloscope with a panel or its menu up ('panel'); a
 * link without the hold bit leaves the bus in both, so before 2.5 they were never seen here. 5 is in the firmware's
 * code only (no key has given it on the unit): it stays 'otro', and textoModo says what it is.
 */
export type ModoFnirsi = 'multimetro' | 'osciloscopio' | 'generador' | 'eleccion' | 'panel' | 'otro';

export function modoDe(n: number): ModoFnirsi {
  return n === 1 ? 'multimetro' : n === 2 ? 'osciloscopio' : n === 3 ? 'generador' : n === 0 ? 'eleccion' : n === 9 ? 'panel' : 'otro';
}

/** 2.5: the mode byte in words, for the reader (what is not seen on the unit is said so). */
export function textoModo(n: number | null): string {
  switch (n) {
    case 0:
      return 'en la pantalla donde se elige el modo';
    case 1:
      return 'en el multímetro';
    case 2:
      return 'en el osciloscopio';
    case 3:
      return 'en el generador de señales';
    case 9:
      return 'en el osciloscopio, con un panel o su menú abierto';
    case 5:
      return 'en el modo 5 (está en el código del firmware; no se ha visto en el aparato)';
    case null:
      return 'en un modo que todavía no se sabe';
    default:
      return `en el modo ${n} (la aplicación no lo conoce)`;
  }
}

export interface InfoEnlace {
  protocolo: number;
  parche: number;
  modo: ModoFnirsi;
  /** Subscription mask in force. */
  flujo: number;
  /** Milliseconds since the instrument started. */
  ticks: number;
  /** Counters since the instrument started (diagnostics). */
  tramasMultimetro: number;
  registrosOsciloscopio: number;
  registrosSaltados: number;
  /** The link has the status stream (patch 3 on). */
  estadoEnFlujo: boolean;
  /** The link can store a waveform in the generator's table (patch 4 on). */
  ondasAMedida: boolean;
  /**
   * Patch 5 on: how many entries the link's image added to the instrument's own list of waveforms, after the
   * firmware's thirteen, and the index of the one that plays the waveform last sent from here (0: there is none).
   * From patch 6 on, with such an entry, a waveform sent while another one is selected is kept for that entry and
   * what the instrument is playing is left alone.
   */
  entradasMenu: number;
  entradaUsb: number;
  /** 2.5: the mode byte as it is ([18]), for what modoDe does not name. */
  modoNumero: number;
  /** 2.5: the link can set the generator's frequency (order 0x05, patch 7 on: capabilities bit 3). */
  frecuenciaUsb: boolean;
  /** 2.5: the link takes bit 3 of the subscription mask to stay on the bus (patch 7 on: capabilities bit 4). */
  mantenerEnlace: boolean;
  /** 3.1: the capabilities byte as it is ([44]; 0 in a short identification). */
  capacidades: number;
  /** 3.1: the image has the key order 0x06 (patch 9 built with `--key-orders`: capabilities bit 7). */
  ordenesTecla: boolean;
  /** 3.1: bits 5 and 6 of the capabilities: the image changes two screens (shown only; nothing depends on them). */
  pantallasImagen: [boolean, boolean];
  /**
   * 4.1: byte 47 as it is (0 in an image without those options, and in an identification under 44 bytes): bit 2 the
   * second list of keys (`--key-panels`, which has the blue key held in the generator), bit 3 the third.
   */
  opcionesTeclas: number;
  segundaLista: boolean;
  /** 4.1: byte 52, in an identification of 48 bytes or more: bit 0 the keys counted and the lock, bit 1 the generator's output off at power-on. */
  vigilanciaTeclas: boolean;
  generadorApagadoAlArrancar: boolean;
}

export function u32(p: ArrayLike<number>, i: number): number {
  return ((p[i] ?? 0) | ((p[i + 1] ?? 0) << 8) | ((p[i + 2] ?? 0) << 16) | ((p[i + 3] ?? 0) << 24)) >>> 0;
}

/** A request's report. */
export function peticion(orden: number, secuencia: number, argumento = 0): Uint8Array {
  const r = new Uint8Array(INFORME);
  r[0] = orden & 0xff;
  r[1] = secuencia & 0xff;
  r[2] = argumento & 0xff;
  return r;
}

/** A request to read `largo` bytes (1 to 56) of the instrument's memory at `direccion`. */
export function peticionLeer(secuencia: number, direccion: number, largo: number): Uint8Array {
  if (!Number.isInteger(largo) || largo < 1 || largo > CARGA_MAXIMA) throw new Error('Una lectura del enlace del FNIRSI lleva de 1 a 56 bytes.');
  const r = peticion(ORDEN_LEER, secuencia, largo);
  for (let k = 0; k < 4; k++) r[4 + k] = (direccion >>> (8 * k)) & 0xff;
  return r;
}

/**
 * A request to store `muestras` (1 to 28 of them, each from 0 to 4094) in the generator's table from position
 * `primera` on (0 to 99, and the last one inside the table).
 */
export function peticionOnda(secuencia: number, primera: number, muestras: ArrayLike<number>): Uint8Array {
  const n = muestras.length;
  if (n < 1 || n > 28) throw new Error('Una petición de onda del enlace del FNIRSI lleva de 1 a 28 muestras.');
  if (!Number.isInteger(primera) || primera < 0 || primera + n > 100) throw new Error('La tabla del generador del FNIRSI tiene 100 posiciones.');
  const r = peticion(ORDEN_ONDA, secuencia, n);
  r[4] = primera;
  for (let k = 0; k < n; k++) {
    const x = muestras[k]!;
    if (!Number.isInteger(x) || x < 0 || x > 4094) throw new Error('Una muestra de la onda va de 0 a 4094.');
    r[8 + 2 * k] = x & 0xff;
    r[9 + 2 * k] = x >> 8;
  }
  return r;
}

/**
 * What `informe` is to a waveform request: the amplitude the link scaled by (tenths of a volt) and the waveform the
 * instrument will go back to, 'rechazada', or null when it is another report.
 */
export function respuestaOnda(informe: ArrayLike<number>, secuencia: number, primera: number): { amplitud: number; forma: number } | 'rechazada' | null {
  const a = respuestaA(informe, ORDEN_ONDA, secuencia);
  if (!a || u32(informe, 4) !== primera) return null;
  if (a.estado !== 0 || informe[3] !== 2) return 'rechazada';
  return { amplitud: informe[8] ?? 0, forma: informe[9] ?? 0 };
}

/**
 * What `informe` is to a read request: its bytes, 'rechazada' when the link refused it, or null when it is another
 * report (an event, or the response to another request).
 */
export function respuestaLeer(informe: ArrayLike<number>, secuencia: number, direccion: number, largo: number): Uint8Array | 'rechazada' | null {
  const a = respuestaA(informe, ORDEN_LEER, secuencia);
  if (!a || u32(informe, 4) !== direccion >>> 0) return null;
  if (a.estado !== 0 || informe[3] !== largo) return 'rechazada';
  return Uint8Array.from({ length: largo }, (_, k) => informe[8 + k] ?? 0);
}

/** The whole reports in `bytes` (what a transport's read returns); a trailing partial one is dropped. */
export function partir(bytes: Uint8Array): Uint8Array[] {
  const v: Uint8Array[] = [];
  for (let k = 0; k + INFORME <= bytes.length; k += INFORME) v.push(bytes.subarray(k, k + INFORME));
  return v;
}

export function esEvento(informe: ArrayLike<number>): boolean {
  const k = informe[0];
  return k === EVT_MULTIMETRO || k === EVT_OSC_CABECERA || k === EVT_OSC_DATOS || k === EVT_ESTADO;
}

/** A status event's block and its bytes; null when `informe` is not one. */
export function leerEstado(informe: ArrayLike<number>): { bloque: number; bytes: Uint8Array } | null {
  const n = informe[3] ?? 0;
  if (informe[0] !== EVT_ESTADO || n < 1 || n > CARGA_MAXIMA) return null;
  return { bloque: informe[2] ?? 0, bytes: Uint8Array.from({ length: n }, (_, k) => informe[8 + k] ?? 0) };
}

/** Whether `informe` is the response to the request `orden`/`secuencia`; its status when it is. */
export function respuestaA(informe: ArrayLike<number>, orden: number, secuencia: number): { estado: number } | null {
  if (informe[0] !== ((orden | 0x80) & 0xff) || informe[1] !== (secuencia & 0xff)) return null;
  return { estado: informe[2] ?? 0xff };
}

/** The identification response decoded; null when it is not one from a stock-link. */
export function leerInfo(informe: ArrayLike<number>): InfoEnlace | null {
  if (informe[0] !== (ORDEN_INFO | 0x80) || informe[2] !== 0 || (informe[3] ?? 0) < 24) return null;
  let firma = '';
  for (let k = 0; k < FIRMA.length; k++) firma += String.fromCharCode(informe[8 + k] ?? 0);
  if (firma !== FIRMA) return null;
  const largo = informe[3] ?? 0;
  return {
    protocolo: informe[16] ?? 0,
    parche: informe[17] ?? 0,
    modo: modoDe(informe[18] ?? 0),
    flujo: informe[19] ?? 0,
    ticks: u32(informe, 20),
    tramasMultimetro: largo >= 36 ? u32(informe, 32) : 0,
    registrosOsciloscopio: largo >= 36 ? u32(informe, 36) : 0,
    registrosSaltados: largo >= 36 ? u32(informe, 40) : 0,
    estadoEnFlujo: largo >= 37 && ((informe[44] ?? 0) & 0x01) !== 0,
    ondasAMedida: largo >= 37 && ((informe[44] ?? 0) & 0x02) !== 0,
    entradasMenu: largo >= 44 ? (informe[45] ?? 0) : 0,
    entradaUsb: largo >= 44 ? (informe[46] ?? 0) : 0,
    modoNumero: informe[18] ?? 0,
    frecuenciaUsb: largo >= 37 && ((informe[44] ?? 0) & 0x08) !== 0,
    mantenerEnlace: largo >= 37 && ((informe[44] ?? 0) & 0x10) !== 0,
    capacidades: largo >= 37 ? (informe[44] ?? 0) : 0,
    ordenesTecla: largo >= 37 && ((informe[44] ?? 0) & CAPACIDAD_ORDENES_TECLA) !== 0,
    pantallasImagen: [largo >= 37 && ((informe[44] ?? 0) & CAPACIDAD_PANTALLA_BIT5) !== 0, largo >= 37 && ((informe[44] ?? 0) & CAPACIDAD_PANTALLA_BIT6) !== 0],
    // (4.1: [47] and [52]; [48…51], the address of the added waveforms' names, is never read)
    opcionesTeclas: largo >= 44 ? (informe[47] ?? 0) : 0,
    segundaLista: largo >= 44 && ((informe[47] ?? 0) & 0x04) !== 0,
    vigilanciaTeclas: largo >= 48 && ((informe[52] ?? 0) & 0x01) !== 0,
    generadorApagadoAlArrancar: largo >= 48 && ((informe[52] ?? 0) & 0x02) !== 0,
  };
}

/** 2.5: whether `hz` may be asked of the generator (a whole number of hertz from 1 to 50000). */
export function frecuenciaValida(hz: number): boolean {
  return Number.isInteger(hz) && hz >= FRECUENCIA_MINIMA && hz <= FRECUENCIA_MAXIMA;
}

/** 2.5: a request to set the generator's frequency to `hz` (1 to 50000, whole). */
export function peticionFrecuencia(secuencia: number, hz: number): Uint8Array {
  if (!frecuenciaValida(hz)) throw new Error('El generador del FNIRSI admite de 1 a 50 000 Hz, en hercios enteros.');
  const r = peticion(ORDEN_FRECUENCIA, secuencia);
  for (let k = 0; k < 4; k++) r[4 + k] = (hz >>> (8 * k)) & 0xff;
  return r;
}

/**
 * 2.5: the frequency the generator plays with a timer `divisor` and `periodo`: 240 MHz / ((divisor + 1) × (periodo
 * + 1)) updates a second over the 100 samples of the table. From 20 Hz up the link (as FNIRSI's own keys) uses a
 * period of 1 and a divider of 240e6 // (200 × Hz) − 1, so it gives what is asked or the nearest above it that a
 * whole divider makes: 447 → 447,09; 1087 → 1087,9; 4116 → 4123,7 Hz (each measured with a Brymen, 2-dic-2026).
 */
export function frecuenciaReal(divisor: number, periodo: number): number {
  return RELOJ_GENERADOR / ((divisor + 1) * (periodo + 1)) / 100;
}

/** 2.5: a frequency of the generator for the reader: whole hertz as they are, else two decimals (four under 10 Hz). */
export function textoHercios(hz: number): string {
  const entera = Math.abs(hz - Math.round(hz)) < 1e-9;
  const decimales = entera ? 0 : hz < 10 ? 4 : 2;
  return `${hz.toLocaleString('es-ES', { minimumFractionDigits: decimales, maximumFractionDigits: decimales })} Hz`;
}

/** 2.5: what the response to a frequency request says. */
export interface FrecuenciaFijada {
  /** Hertz asked for. */
  pedida: number;
  divisor: number;
  periodo: number;
  /** The generator's output is on (false: the link stored the frequency and left the timer alone). */
  salida: boolean;
  /** The frequency the divider and period make (Hz). */
  real: number;
}

/**
 * 2.5: what `informe` is to a frequency request: its contents, 'fuera' (status 2: out of range), 'rechazada' (any
 * other refusal, or a response of another length), or null when it is another report.
 */
export function respuestaFrecuencia(informe: ArrayLike<number>, secuencia: number, hz: number): FrecuenciaFijada | 'fuera' | 'rechazada' | null {
  const a = respuestaA(informe, ORDEN_FRECUENCIA, secuencia);
  if (!a || u32(informe, 4) !== hz >>> 0) return null;
  if (a.estado === 2) return 'fuera';
  if (a.estado !== 0 || informe[3] !== 6) return 'rechazada';
  const divisor = u32(informe, 8);
  const periodo = informe[12] ?? 0;
  return { pedida: hz, divisor, periodo, salida: (informe[13] ?? 0) === 1, real: frecuenciaReal(divisor, periodo) };
}

export function hex(p: ArrayLike<number>): string {
  return Array.from(p as ArrayLike<number>, (x) => x.toString(16).padStart(2, '0')).join(' ');
}

// ------------------------------------------------------------------ 2.1: what the installed app's USB plugin lets through

/** The sentence the installed app's plugin refuses any other request with (src-tauri/plugins/fnirsi, the same text). */
export const RECHAZO_NATIVO =
  'La aplicación solo envía al FNIRSI las órdenes de identificación y de suscripción, la onda a medida y la frecuencia del generador, la lectura de su tabla y del modo de pantalla del osciloscopio, las órdenes de tecla de cambio de modo, de tensión del multímetro, de quitar HOLD y de arrancar la salida del generador, y el bloqueo de su teclado.';

/**
 * 3.1: whether `informe` is a KEY request the three filters let through: [0] 0x06, [2] one of TECLAS_PERMITIDAS with
 * [3] 0 — or (4.1) [2] 0 with [3] 0x4C or 0x55, the keyboard's lock —, [4…7] the bytes 4B 45 59 31, and every byte
 * after [7] zero ([1], the sequence, is free). Nothing else of order 0x06 passes.
 */
export function teclaEnElFiltro(informe: ArrayLike<number>): boolean {
  if (informe[0] !== ORDEN_TECLA || informe.length < 8) return false;
  const tecla = TECLAS_PERMITIDAS.includes(informe[2] ?? -1) && informe[3] === 0;
  const bloqueo = informe[2] === 0 && BLOQUEO_TECLADO.includes(informe[3] ?? -1);
  if (!tecla && !bloqueo) return false;
  if (informe[4] !== 0x4b || informe[5] !== 0x45 || informe[6] !== 0x59 || informe[7] !== 0x31) return false;
  for (let k = 8; k < informe.length; k++) if (informe[k] !== 0) return false;
  return true;
}

/**
 * The filter of the installed app's USB plugin (src-tauri/plugins/fnirsi/src/lib.rs `permitida`, and the same in
 * its Android class), mirrored for the fake link of the tests: identification and subscription; the custom wave
 * (1 to 28 samples, position + samples ≤ 100); a read only inside the wave table (1 to 56 bytes, from 0x20000F5A to
 * 0x20000F5A + 200) and (4.1, owner, 11-dic) of one byte at 0x2000012C; 2.5 (owner, 3-dic): the generator's
 * frequency, order 0x05 with 1 to 50000 Hz at [4…7]; 3.1 (owner, 4-dic): the key order 0x06 only as teclaEnElFiltro
 * says. 4.1 (review of the filters): nothing longer than one report (64 bytes), and a read with [3] 0 and every byte
 * after [7] zero, in the three filters alike.
 */
export function permitidaEnLaAplicacion(informe: ArrayLike<number>): boolean {
  // (4.1, review of the filters, I10: never more than one report, as the plugin's informe_de)
  if (informe.length < 1 || informe.length > INFORME) return false;
  const orden = informe[0];
  if (orden === ORDEN_INFO || orden === ORDEN_SUSCRIBIR) return true;
  if (informe.length < 8) return false;
  if (orden === ORDEN_TECLA) return teclaEnElFiltro(informe);
  const n = informe[2] ?? 0;
  const x = u32(informe, 4);
  if (orden === ORDEN_ONDA) return n >= 1 && n <= 28 && x + n <= 100;
  if (orden === ORDEN_LEER) {
    // (4.1, M9: [3] 0 and nothing after the address, as the protocol has it)
    if (informe[3] !== 0) return false;
    for (let k = 8; k < informe.length; k++) if (informe[k] !== 0) return false;
    return (n >= 1 && n <= CARGA_MAXIMA && x >= DIR_TABLA && x + n <= DIR_TABLA + LARGO_TABLA) || (n === 1 && x === DIR_MODO_PANTALLA);
  }
  if (orden === ORDEN_FRECUENCIA) return x >= FRECUENCIA_MINIMA && x <= FRECUENCIA_MAXIMA;
  return false;
}

// ------------------------------------------------------------------ 4.1: the oscilloscope's display mode

/** 4.1: the read of the oscilloscope's display mode: one byte at 0x2000012C. */
export function peticionModoPantalla(secuencia: number): Uint8Array {
  return peticionLeer(secuencia, DIR_MODO_PANTALLA, 1);
}

/**
 * 4.1: what the response to peticionModoPantalla says: 'yt' (0), 'xy' (1), 'desconocido' (another value), 'rechazada',
 * or null when `informe` is another report.
 */
export function respuestaModoPantalla(informe: ArrayLike<number>, secuencia: number): 'yt' | 'xy' | 'desconocido' | 'rechazada' | null {
  const b = respuestaLeer(informe, secuencia, DIR_MODO_PANTALLA, 1);
  if (b === null || b === 'rechazada') return b;
  return b[0] === 0 ? 'yt' : b[0] === 1 ? 'xy' : 'desconocido';
}

/**
 * 4.1: how to take the oscilloscope's screen back from X-Y to Y-T by hand (owner's note of 11-dic-2026, §2.3: five keys
 * from the oscilloscope's screen, which worked both ways on his unit). The app never sends MENU: the user does it.
 */
export const VOLVER_DE_XY =
  'Para volverlo a Y-T, desde la pantalla del osciloscopio pulse usted, una tras otra: MENU, la tecla azul, la tecla azul, MENU y MENU. La aplicación no pulsa MENU.';

/** 4.1: what the reader is told when the oscilloscope is in X-Y (the connection's message, a recipe's wait). */
export const TEXTO_XY = `El osciloscopio del FNIRSI está en X-Y: así no entrega capturas. ${VOLVER_DE_XY}`;
