// 3.1 (owner, 4-dic-2026): the FNIRSI's key orders — what the app may press, and when. This module is the ONLY place
// that builds a KEY request (order 0x06 of the link's patch 9 built with `--key-orders`; protocolo.ts has the format),
// and it decides the next key from the instrument's state alone. Pure: runs in Node, and the tests go through every
// combination of mode, menu entry, function, HOLD and PRM reference (tests/teclas31-unidad.spec.ts).
//
// Source of every fact: the owner's note of 4-dic-2026 (NOTA_PARCHE9.md, checked on his unit that day). The owner
// chose exactly three uses, and nothing else (no remote keypad):
//   1. mode changes: 17 to the multimeter, 18 to the oscilloscope, 19 to the generator, only from a mode whose list
//      has that code (note §4: 18 and 19 in the multimeter, 17 and 19 in the oscilloscope, 17 and 18 in the
//      generator; nothing in the screen of the modes, with a panel up, or in any other mode);
//   2. the multimeter to voltage: 14 (right) ONLY from the Auto entry ([24+5] = 0), which takes it to the voltage entry
//      (1); then, inside the voltage entry, 4 (MOVE) switches DC and AC ([24+6]: 1 DC V, 2 AC V). Nothing that leaves
//      the voltage entry is ever sent (no 14, 13 or 2 there; 13 and 2 never at all), and from any other entry (2 to 7)
//      no key: the user is asked, as in 3.0. The app never does the note's «two looks» procedure (§5);
//   3. HOLD off: 15 (the blue key) only with the instrument in the multimeter and HOLD on ([24+20] = 1); never to put
//      it on, never in another mode.
// Rules kept here on top of the firmware's own (the safe side where the note is silent):
//   - a key of the multimeter (4, 14, 15) only with a fresh frame of it (its state known) and the PRM reference off
//     ([24+21] = 0): with PRM on the reading is not the voltage at the probes (note §7) and the user removes it by
//     hand (PRM is not in the key list);
//   - 4 and 14 only with HOLD off (the note's looks need it off too; the app removes HOLD first, with 15);
//   - a code outside {0, 4, 14, 15, 17, 18, 19} is never built (the three filters refuse it as well).
// One order at a time, each confirmed by the status stream before the next: ordenes-tecla.ts.
//
// 4.1 (owner's note of 11-dic-2026, the image with `--key-watch` and `--generator-off-at-start`; the owner's decisions of
// that day, ENCARGO_41 points 1, 2 and 4):
//   4. the generator's output on: 23 (the blue key held, which turns it off and on) ONLY with the instrument in the
//      generator (mode 3) and the output known to be OFF from a fresh block of the status stream (its byte 0); the
//      state query right before it must say mode 3 ([11]), as for the other keys. The app uses it when the answer to a
//      frequency says the output is stopped, or when the image says it starts off (INFO [52] bit 1), and goes back to
//      the mode it was in afterwards (ordenes-tecla.ts arrancarSalida);
//   - the keyboard's lock: a request for NO key ([2] 0) with 0x4C in [3], renewed before 3 s, and 0x55 to end it
//     (peticionBloqueo; when, vigilancia.ts);
//   - the KEY answer's 46 bytes: the lock, the keys dropped under it and the twenty-four counters (respuestaTecla
//     `vigilancia`).

import { BLOQUEO_PONER, BLOQUEO_QUITAR, FIRMA_TECLA, INFORME, ORDEN_TECLA, TECLAS_PERMITIDAS, respuestaA, u32 } from './protocolo.ts';

export const TECLA_ESTADO = 0;
export const TECLA_MOVE = 4;
export const TECLA_DERECHA = 14;
export const TECLA_AZUL = 15;
export const TECLA_A_MULTIMETRO = 17;
export const TECLA_A_OSCILOSCOPIO = 18;
export const TECLA_A_GENERADOR = 19;
/** 4.1: the blue key held: the generator's output off and on (the second list of keys, in the generator). */
export const TECLA_AZUL_MANTENIDA = 23;
export type CodigoTecla = 0 | 4 | 14 | 15 | 17 | 18 | 19 | 23;

/** The mode bytes of the three measuring modes. */
export const MODO_MULTIMETRO = 1;
export const MODO_OSCILOSCOPIO = 2;
export const MODO_GENERADOR = 3;
export type ModoTecla = 1 | 2 | 3;

/** The multimeter's menu entries and voltage functions this module deals with (multimetro.ts has the rest). */
export const ENTRADA_AUTO = 0;
export const ENTRADA_TENSION = 1;
export const FUNCION_VDC = 1;
export const FUNCION_VAC = 2;

/** The key that takes the instrument to each mode. */
export const TECLA_DE_MODO: Record<ModoTecla, CodigoTecla> = { 1: 17, 2: 18, 3: 19 };
/** The mode each mode-change key takes it to. */
const MODO_DE_TECLA: Record<number, ModoTecla> = { 17: 1, 18: 2, 19: 3 };
/** The mode-change keys the image accepts in each mode (note §4); no other mode accepts any. */
const CAMBIOS_DE_MODO: Record<number, readonly CodigoTecla[]> = { 1: [18, 19], 2: [17, 19], 3: [17, 18] };

/** The names the reader is told (Spanish). */
export const NOMBRE_TECLA: Record<CodigoTecla, string> = {
  0: 'consulta del estado',
  4: 'MOVE',
  14: 'derecha',
  15: 'tecla azul',
  17: 'al multímetro',
  18: 'al osciloscopio',
  19: 'al generador',
  23: 'tecla azul mantenida',
};

/** The multimeter as a fresh frame shows it (multimetro.ts LecturaFnirsi: menu, hold, prm) and when it arrived (ms). */
export interface MultimetroTeclas {
  entrada: number;
  funcion: number;
  hold: boolean;
  prm: boolean;
  hora: number;
}

/** 4.1: the generator's output as a block of the status stream showed it (byte 0: 1 on, 0 off) and when it arrived (ms). */
export interface GeneradorTeclas {
  /** null: the byte was neither 0 nor 1. */
  salida: boolean | null;
  hora: number;
}

/** What the keys are decided from. */
export interface EstadoTeclas {
  /** The mode byte the app follows (null: not known). */
  modo: number | null;
  /** The multimeter's state from a fresh frame (null: none fresh, or the instrument is not in the multimeter). */
  multimetro: MultimetroTeclas | null;
  /** 4.1: the generator's output from a fresh status block, only in the generator (absent or null: not known). */
  generador?: GeneradorTeclas | null;
  /**
   * 4.1 (review, I2): the image has the second list of keys (INFO [47] bit 2, `--key-panels`), the only one with the
   * blue key held (23) in the generator. Absent or false: 23 is never sent.
   */
  segundaLista?: boolean;
}

/** What a step of the app wants of the instrument. 4.1: 'salida', the generator's output on. */
export type Objetivo = { tipo: 'modo'; modo: ModoTecla } | { tipo: 'sin-hold' } | { tipo: 'tension'; funcion: 1 | 2 } | { tipo: 'salida' };

/** Why the app does not press a key and asks the user instead. */
export type MotivoManual =
  | 'modo-desconocido'
  | 'modo-sin-tecla'
  | 'no-multimetro'
  | 'multimetro-desconocido'
  | 'prm'
  | 'hold'
  | 'otra-entrada'
  | 'funcion-desconocida'
  | 'no-generador'
  | 'salida-desconocida'
  | 'sin-segunda-lista';

export type Decision = { accion: 'hecho' } | { accion: 'tecla'; codigo: CodigoTecla } | { accion: 'manual'; motivo: MotivoManual };

/** The reasons in plain words (Spanish, for «La aplicación no ha podido hacerlo: …»). */
export const TEXTO_MOTIVO: Record<MotivoManual, string> = {
  'modo-desconocido': 'no se sabe en qué modo está el FNIRSI',
  'modo-sin-tecla': 'desde el modo en que está el FNIRSI no hay tecla para ese cambio',
  'no-multimetro': 'el FNIRSI no está en el multímetro',
  'multimetro-desconocido': 'no llegan lecturas del multímetro del FNIRSI',
  prm: 'tiene puesta la referencia de PRM',
  hold: 'el multímetro está en HOLD',
  'otra-entrada': 'no está en Automático ni en tensión',
  'funcion-desconocida': 'el multímetro da una función de tensión que la aplicación no conoce',
  'no-generador': 'el FNIRSI no está en el generador',
  'salida-desconocida': 'no llega el estado de la salida del generador del FNIRSI',
  'sin-segunda-lista': 'la imagen del enlace de este FNIRSI no tiene la tecla azul mantenida en el generador (la segunda lista de teclas, «--key-panels»)',
};

const MANUAL = (motivo: MotivoManual): Decision => ({ accion: 'manual', motivo });
const HECHO: Decision = { accion: 'hecho' };
const TECLA = (codigo: CodigoTecla): Decision => ({ accion: 'tecla', codigo });

/** The next key for `o` from the state `e` (or that it is met, or why the user must do it). */
export function decidir(o: Objetivo, e: EstadoTeclas): Decision {
  if (o.tipo === 'modo') {
    if (e.modo === null) return MANUAL('modo-desconocido');
    if (e.modo === o.modo) return HECHO;
    const tecla = TECLA_DE_MODO[o.modo];
    return (CAMBIOS_DE_MODO[e.modo] ?? []).includes(tecla) ? TECLA(tecla) : MANUAL('modo-sin-tecla');
  }
  if (e.modo === null) return MANUAL('modo-desconocido');
  if (o.tipo === 'salida') {
    if (e.segundaLista !== true) return MANUAL('sin-segunda-lista');
    if (e.modo !== MODO_GENERADOR) return MANUAL('no-generador');
    const g = e.generador;
    if (!g || g.salida === null) return MANUAL('salida-desconocida');
    return g.salida ? HECHO : TECLA(TECLA_AZUL_MANTENIDA);
  }
  if (e.modo !== MODO_MULTIMETRO) return MANUAL('no-multimetro');
  const m = e.multimetro;
  if (!m) return MANUAL('multimetro-desconocido');
  if (o.tipo === 'sin-hold') {
    if (!m.hold) return HECHO;
    return m.prm ? MANUAL('prm') : TECLA(TECLA_AZUL);
  }
  // voltage
  if (m.entrada === ENTRADA_TENSION && m.funcion === o.funcion && !m.prm) return HECHO;
  if (m.prm) return MANUAL('prm');
  if (m.hold) return MANUAL('hold');
  if (m.entrada === ENTRADA_AUTO) return TECLA(TECLA_DERECHA);
  if (m.entrada !== ENTRADA_TENSION) return MANUAL('otra-entrada');
  if (m.funcion !== FUNCION_VDC && m.funcion !== FUNCION_VAC) return MANUAL('funcion-desconocida');
  return TECLA(TECLA_MOVE);
}

/**
 * Whether `codigo` may be sent with the instrument in state `e`: '' when it may, otherwise why not (a Spanish
 * sentence). Code 0 (asking the state of the last order) always may. This is the guard every KEY request passes
 * (peticionTecla), whoever decided it.
 */
export function teclaPermitida(codigo: number, e: EstadoTeclas | null): string {
  if (!TECLAS_PERMITIDAS.includes(codigo)) return `La aplicación no envía la tecla ${codigo} al FNIRSI.`;
  if (codigo === TECLA_ESTADO) return '';
  if (!e || e.modo === null) return 'La aplicación no envía teclas al FNIRSI sin saber en qué modo está.';
  if (codigo in MODO_DE_TECLA) {
    return (CAMBIOS_DE_MODO[e.modo] ?? []).includes(codigo as CodigoTecla) ? '' : `El FNIRSI no admite la tecla «${NOMBRE_TECLA[codigo as CodigoTecla]}» en el modo ${e.modo}.`;
  }
  // 23 (4.1): only in the generator, and only to turn on an output known to be off (it toggles)
  if (codigo === TECLA_AZUL_MANTENIDA) {
    if (e.segundaLista !== true) return 'La aplicación solo envía la tecla azul mantenida con una imagen del enlace que tenga la segunda lista de teclas («--key-panels»).';
    if (e.modo !== MODO_GENERADOR) return 'La aplicación solo envía la tecla azul mantenida con el FNIRSI en el generador.';
    const g = e.generador;
    if (!g || g.salida === null) return 'La aplicación no envía la tecla azul mantenida sin saber si la salida del generador está apagada.';
    return g.salida ? 'La aplicación solo envía la tecla azul mantenida para arrancar la salida del generador, y ya está encendida.' : '';
  }
  // 4, 14, 15: keys of the multimeter, only with its state known from a fresh frame and the PRM reference off
  if (e.modo !== MODO_MULTIMETRO) return 'La aplicación solo envía MOVE, derecha o la tecla azul con el FNIRSI en el multímetro.';
  const m = e.multimetro;
  if (!m) return 'La aplicación no envía teclas al multímetro del FNIRSI sin una lectura reciente de su estado.';
  if (m.prm) return 'La aplicación no envía teclas al multímetro del FNIRSI con la referencia de PRM puesta.';
  if (codigo === TECLA_AZUL) return m.hold ? '' : 'La aplicación solo envía la tecla azul para quitar el HOLD, y no está puesto.';
  if (m.hold) return 'La aplicación no envía MOVE ni derecha con el HOLD puesto.';
  if (codigo === TECLA_DERECHA) return m.entrada === ENTRADA_AUTO ? '' : 'La aplicación solo envía derecha con el multímetro en Automático.';
  // MOVE
  return m.entrada === ENTRADA_TENSION && (m.funcion === FUNCION_VDC || m.funcion === FUNCION_VAC) ? '' : 'La aplicación solo envía MOVE en la entrada de tensión del multímetro.';
}

/** The name of the error peticionTecla throws when a rule refuses the key (not a fault of the link). */
export const TECLA_NO_PERMITIDA = 'TeclaNoPermitida';
/** The names of the other errors of a KEY request that are not a lost link (the procedure says them as they are). */
export const TECLA_SIN_ORDENES = 'TeclaSinOrdenes';
export const TECLA_RECHAZADA = 'TeclaRechazada';
export const TECLA_OCUPADA = 'TeclaOcupada';
const NO_SON_DEL_ENLACE = [TECLA_NO_PERMITIDA, TECLA_SIN_ORDENES, TECLA_RECHAZADA, TECLA_OCUPADA];

/** An Error with one of the names above. */
export function errorTecla(nombre: string, mensaje: string): Error {
  const e = new Error(mensaje);
  e.name = nombre;
  return e;
}

/** Whether an error of a KEY request means the link is lost or did not answer (not a refusal of a rule or of the link). */
export function esFalloDeEnlace(e: unknown): boolean {
  return !(e instanceof Error && NO_SON_DEL_ENLACE.includes(e.name));
}

/** The 64-byte KEY request for `codigo`; throws (and builds nothing) when teclaPermitida refuses it. */
export function peticionTecla(secuencia: number, codigo: number, e: EstadoTeclas | null): Uint8Array {
  const no = teclaPermitida(codigo, e);
  if (no) throw errorTecla(TECLA_NO_PERMITIDA, no);
  const r = new Uint8Array(INFORME);
  r[0] = ORDEN_TECLA;
  r[1] = secuencia & 0xff;
  r[2] = codigo;
  r[3] = 0;
  for (let k = 0; k < 4; k++) r[4 + k] = (FIRMA_TECLA >>> (8 * k)) & 0xff;
  return r;
}

/** The KEY request that asks how the last order went (code 0: nothing is pressed). */
export function peticionEstadoTecla(secuencia: number): Uint8Array {
  return peticionTecla(secuencia, TECLA_ESTADO, null);
}

/**
 * 4.1: the KEY request for no key that takes or renews the keyboard's lock (`poner`: 0x4C in [3]) or ends it (0x55).
 * Nothing is pressed; it answers as code 0 does. Whether the app may use it is vigilancia.ts's to say.
 */
export function peticionBloqueo(secuencia: number, poner: boolean): Uint8Array {
  const r = new Uint8Array(INFORME);
  r[0] = ORDEN_TECLA;
  r[1] = secuencia & 0xff;
  r[2] = TECLA_ESTADO;
  r[3] = poner ? BLOQUEO_PONER : BLOQUEO_QUITAR;
  for (let k = 0; k < 4; k++) r[4 + k] = (FIRMA_TECLA >>> (8 * k)) & 0xff;
  return r;
}

/** The results of a key order (byte 9 of the response; note §3). */
export const RESULTADO_TECLA = {
  ninguna: 0,
  esperando: 1,
  enviada: 2,
  fueraDeLista: 3,
  ocupado: 4,
  sinRacha: 5,
  descartada: 6,
  otraEsperando: 7,
  faltanMiradas: 8,
} as const;

/** What a result means, in plain words (Spanish). */
export function textoResultado(r: number): string {
  switch (r) {
    case 0:
      return 'el FNIRSI no tiene ninguna orden de tecla desde que se encendió';
    case 1:
      return 'la orden sigue esperando a que el FNIRSI la envíe';
    case 2:
      return 'el FNIRSI ha enviado la tecla';
    case 3:
      return 'el FNIRSI no admite esa tecla en el modo en que está';
    case 4:
      return 'el FNIRSI estaba ocupado';
    case 5:
      return 'el multímetro del FNIRSI no estuvo por debajo de 1 V el tiempo que pide su regla';
    case 6:
      return 'hay una tecla pulsada';
    case 7:
      return 'el FNIRSI tenía otra orden de tecla esperando';
    case 8:
      return 'el FNIRSI no deja salir de la entrada de tensión sin sus dos «miradas»';
    default:
      return `el FNIRSI ha dado un resultado que la aplicación no conoce (${r})`;
  }
}

/** The response to a KEY request (16 bytes from [8]; note §2). */
export interface RespuestaTecla {
  /** Number of the order it speaks of ([8]; up by one with every order, accepted or refused, except refusal 7). */
  numero: number;
  /** Result ([9]): RESULTADO_TECLA. */
  resultado: number;
  /** The order's code ([10]) and the instrument's mode ([11]). */
  codigo: number;
  modo: number;
  /** Keys sent since power-on ([12…15]). */
  enviadas: number;
  /** The DC and AC «looks»: hundredths of a second they still hold (0: none; [16…17], [18…19]). */
  miradaContinua: number;
  miradaAlterna: number;
  /** The voltage function watched ([20]: 1 DC, 2 AC, 0 none). */
  vigilada: number;
  /** Current run under 1 V in 10 ms scans, frames in it, scans since the last frame ([21], [22], [23]). */
  racha: number;
  tramas: number;
  exploraciones: number;
  /** 4.1: present when the answer has 46 bytes or more (an image with `--key-watch`). */
  vigilancia?: VigilanciaTeclas;
}

/** 4.1: what an image with `--key-watch` adds to the KEY answer (bytes 28 to 53). */
export interface VigilanciaTeclas {
  /** [28]: a lock stands. */
  bloqueo: boolean;
  /** [29]: keys dropped under a lock (up to 255). */
  descartadas: number;
  /** [30 + n]: the keys of code n found on the keyboard, n = 0…23 (up to 255; code 0 is no key). */
  contadores: number[];
}

/**
 * What `informe` is to the KEY request `secuencia`: its contents, 'rechazada' (a status other than 0, or fewer than 16
 * bytes), or null (another report). 4.0.1: the link's responses only grow at the end, and the KEY response did grow
 * (20 bytes with the AUTO gate, 46 with the image of 11-dic-2026: lock state and key counters after the 16); a longer
 * response is the same answer and not a refusal. 4.1: with 46 bytes or more, `vigilancia` reads bytes 28 to 53.
 */
export function respuestaTecla(informe: ArrayLike<number>, secuencia: number): RespuestaTecla | 'rechazada' | null {
  const a = respuestaA(informe, ORDEN_TECLA, secuencia);
  if (!a) return null;
  if (a.estado !== 0 || (informe[3] ?? 0) < 16) return 'rechazada';
  const b = (k: number) => informe[k] ?? 0;
  return {
    numero: b(8),
    resultado: b(9),
    codigo: b(10),
    modo: b(11),
    enviadas: u32(informe, 12),
    miradaContinua: b(16) | (b(17) << 8),
    miradaAlterna: b(18) | (b(19) << 8),
    vigilada: b(20),
    racha: b(21),
    tramas: b(22),
    exploraciones: b(23),
    ...((informe[3] ?? 0) >= 46 ? { vigilancia: { bloqueo: b(28) === 1, descartadas: b(29), contadores: Array.from({ length: 24 }, (_, n) => b(30 + n)) } } : {}),
  };
}

/**
 * Whether the answer to the state query (code 0) asked right before the key `codigo` agrees with the state `e` the key
 * was decided from: '' when it does, otherwise why not (a Spanish clause; the key is then not sent). The answer is the
 * instrument's own word at that moment, the stream may be behind it: its mode ([11]) must be the mode the decision
 * saw; for MOVE the voltage function it watches ([20]) must be the function the decision saw (1 DC, 2 AC), and for a
 * right it must be 0 (not in the voltage entry: Automático, as the decision saw).
 */
export function coherenteConRespuesta(codigo: CodigoTecla, e: EstadoTeclas, previa: Pick<RespuestaTecla, 'modo' | 'vigilada'>): string {
  if (codigo === TECLA_ESTADO) return '';
  if (e.modo === null || previa.modo !== e.modo) return 'el modo del FNIRSI ha cambiado mientras la aplicación preparaba la tecla';
  if (codigo === TECLA_MOVE && previa.vigilada !== e.multimetro?.funcion) return 'el multímetro del FNIRSI ha cambiado de función mientras la aplicación preparaba la tecla';
  if (codigo === TECLA_DERECHA && previa.vigilada !== 0) return 'el multímetro del FNIRSI ya no está en Automático';
  return '';
}

/**
 * Whether the status stream shows what the key `codigo` was sent for, with `antes` the state it was decided from and
 * `desde` the time the answer saying it was sent (result 2) arrived — a frame of the multimeter counts only when it
 * arrived after that answer, so neither a frame from before the key nor a change made by hand while the order waited
 * for its scan can confirm it: 'si', 'aun' (not yet), or 'otro' (it shows something else — the multimeter's entry other
 * than voltage after a right, which must never happen; the app stops and asks the user).
 */
export function confirmada(codigo: CodigoTecla, antes: EstadoTeclas, ahora: EstadoTeclas | null, desde: number): 'si' | 'aun' | 'otro' {
  if (!ahora) return 'aun';
  if (codigo in MODO_DE_TECLA) return ahora.modo === MODO_DE_TECLA[codigo] ? 'si' : 'aun';
  // (4.1: the output on, in a status block that arrived after the answer saying the key was sent)
  if (codigo === TECLA_AZUL_MANTENIDA) {
    const g = ahora.generador;
    if (ahora.modo !== MODO_GENERADOR || !g || g.hora <= desde) return 'aun';
    return g.salida === true ? 'si' : 'aun';
  }
  const m = ahora.multimetro;
  if (ahora.modo !== MODO_MULTIMETRO || !m || m.hora <= desde) return 'aun';
  if (codigo === TECLA_AZUL) return m.hold ? 'aun' : 'si';
  if (codigo === TECLA_DERECHA) return m.entrada === ENTRADA_TENSION ? 'si' : m.entrada === ENTRADA_AUTO ? 'aun' : 'otro';
  if (codigo === TECLA_MOVE) {
    if (m.entrada !== ENTRADA_TENSION) return 'otro';
    const era = antes.multimetro?.funcion;
    return m.funcion !== era && (m.funcion === FUNCION_VDC || m.funcion === FUNCION_VAC) ? 'si' : 'aun';
  }
  return 'aun';
}

/** The mode-change key's target, or null for another key. */
export function modoDeTecla(codigo: number): ModoTecla | null {
  return MODO_DE_TECLA[codigo] ?? null;
}
