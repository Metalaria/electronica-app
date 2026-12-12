// 3.1 (owner, 4-dic-2026): one key order at a time, each confirmed before the next — the procedure around the pure
// rules of teclas.ts. Pure TypeScript with what it needs injected (EnlaceTeclas): the real connection
// (conexion.svelte.ts, through teclas-real.ts), the simulated bench (lib/banco30/backend-simulado.ts) and the tests
// use the same code.
//
// Every key is decided from FRESH state only (the safety review of 3.1): a frame of the multimeter counts for a
// decision only when it arrived after the start of the procedure, then after the confirmation of the previous key, and
// for the key itself after the state query that opens it. A frame from before (a mode left, an entry changed by hand,
// a frame that the stream had not replaced yet) never decides anything; while no fresh frame arrives the app waits
// (at most 2 s) and then asks the user.
//
// For each key (note §2, §3 and §6 of the owner's note NOTA_PARCHE9.md):
//   1. ask the state (code 0): the number of the last order; if one is still waiting, wait for it (bounded) and stop;
//   2. decide again, from the mode byte and a multimeter frame that arrived after that answer; it must be the same key;
//   3. ask the state (code 0) again, right before the key, and check the instrument's own word against the decision:
//      its mode ([11]) must be the mode decided from; for MOVE the watched voltage function ([20]) must be the function
//      decided from (1 DC, 2 AC); for a right it must be 0 (not in the voltage entry). Any difference: no key, the user
//      is asked, saying why. The user's leave and the cancellation are checked here too, right before the key;
//   4. send the key; KEY only stores it, and FNIRSI's own key scan sends it when no physical key was pressed for
//      300 ms; its response must speak of the next order number and the same code;
//   5. ask (code 0) every 100 ms until the result is «sent» (2) or a refusal, for at most 1,5 s counted from the
//      answer that stored the order (the image sends it or drops it within 1 s, result 6 at its expiry: so the app
//      never gives up, and asks the user, while the order could still go out);
//   6. «sent»: watch the status stream until the instrument shows what was wanted (mode, entry, function, HOLD), at
//      most 2 s for a key of the multimeter and 10 s for a change of mode, counted from that answer; only frames that
//      arrived AFTER the answer with result 2 count, so a frame from before the key, or a change made by hand while the
//      order waited for its scan, cannot confirm it. A key already confirmed in this run is never sent again: when the
//      next decision asks for it once more (HOLD back on, the other function again) the app stops and says so;
//   7. a change of mode makes FNIRSI's firmware leave the USB bus and come back (note §6; how long it takes was not
//      measured; with the link held, patch 7 on, whether it does after a key was not checked either: both are handled).
//      A lost link is waited for at most 10 s; once back (the connection reopens it by itself), the state is asked and
//      the last order must be the one sent (its number and code). If it does not come back: stop, say so, and the
//      user is asked by hand. A session that comes back without the key orders, or any refusal that is not a lost
//      link, is said as it is.
// Never retried blindly: refusals 3, 5 and 8 go straight to the manual instruction; 4 (busy) and 6 (a key pressed)
// get at most one more try after a short pause; 7 (another order waiting) is waited for and then the user is asked.
// Any failure leaves the manual instruction, with why in plain words.
//
// 4.1 (owner, 11-dic-2026): the generator's output on with the blue key held (23), as one more objective ('salida'),
// decided only from a block of the status stream that arrived after the procedure's reference moments (its byte 0, the
// output), and confirmed by a block that arrived after the answer with result 2. arrancarSalida takes the instrument to
// the generator, turns the output on and goes back to the mode it was in: two procedures, one after the other.

import {
  coherenteConRespuesta,
  confirmada,
  decidir,
  esFalloDeEnlace,
  modoDeTecla,
  MODO_MULTIMETRO,
  NOMBRE_TECLA,
  RESULTADO_TECLA,
  TECLA_AZUL,
  TECLA_AZUL_MANTENIDA,
  TECLA_DERECHA,
  TECLA_ESTADO,
  TECLA_MOVE,
  TEXTO_MOTIVO,
  textoResultado,
  type CodigoTecla,
  type EstadoTeclas,
  type Objetivo,
  type RespuestaTecla,
} from './teclas.ts';

/** What the procedure needs of a link. */
export interface EnlaceTeclas {
  /**
   * One KEY request and its decoded response (teclas.ts peticionTecla builds it, with the state the link sees at that
   * moment). Only while this link object holds the key orders (tomar). Throws when it cannot be sent or answered: the
   * error's name (teclas.ts esFalloDeEnlace) tells a refusal (a rule, a link without key orders, another procedure
   * holding them, a refused request) from a lost link or no answer.
   */
  pedir(codigo: CodigoTecla): Promise<RespuestaTecla>;
  /** What the stream shows now (the mode byte followed, the multimeter's last fresh frame and when it arrived); null while the link is not up. */
  estado(): EstadoTeclas | null;
  ahora(): number;
  esperar(ms: number): Promise<void>;
  /** One procedure at a time on a link: false when another one holds it. */
  tomar(): boolean;
  soltar(): void;
  /**
   * 4.1 (optional): the state query (code 0) outside a procedure, needing no holder: nothing is pressed or stored. Its
   * answer has the counters with an image built with `--key-watch` (vigilancia.ts).
   */
  consultar?(): Promise<RespuestaTecla>;
  /**
   * 4.1 (optional; only when the image announces it, INFO [52] bit 0): the keyboard's lock on (0x4C) or off (0x55).
   * `dueno` (review, M4): who takes or lets it go; the last holder to let go sends 0x55 (vigilancia.ts DuenosBloqueo).
   */
  bloquear?(poner: boolean, dueno?: object): Promise<RespuestaTecla>;
}

/** Bounds of the procedure (ms); the tests may shorten them. */
export interface LimitesTeclas {
  /** Between two asks of the state. */
  sondeo: number;
  /** For the result of one order, from the answer that stored it (the image expires an order at 1 s). */
  resultado: number;
  /** For a key of the multimeter to show in its frames, from the answer saying it was sent. */
  confirmarMultimetro: number;
  /** For a change of mode to show (the link may leave the bus and come back), from that answer. */
  confirmarModo: number;
  /** For a lost link to come back. */
  enlace: number;
  /** Before the one retry after «busy» or «a key pressed». */
  reintento: number;
  /** For a fresh state of the multimeter before deciding (after a change of mode it takes a frame or two). */
  estado: number;
}

export const LIMITES_TECLAS: LimitesTeclas = {
  sondeo: 100,
  resultado: 1500,
  confirmarMultimetro: 2000,
  confirmarModo: 10_000,
  enlace: 10_000,
  reintento: 500,
  estado: 2000,
};

/** Most keys one procedure tries (blue key, mode, right, MOVE and one retry fit). */
export const MAXIMO_TECLAS = 5;

export interface ResultadoTeclas {
  ok: boolean;
  /** Keys sent and confirmed, in order. */
  pulsadas: CodigoTecla[];
  /** Why not, in plain words ('' when ok). */
  motivo: string;
  /** The link was lost and did not come back in time: the reader must be told (it is not a refusal of the instrument). */
  enlacePerdido: boolean;
  /** What the app did, in one short line ('' when it pressed nothing). */
  hecho: string;
}

export interface OpcionesTeclas {
  /** True stops the procedure: checked before every request and while waiting (an error counts as true). */
  cancelado?: () => boolean;
  /**
   * The user's leave («Dejar que la aplicación pulse teclas del FNIRSI»), checked before every key and while waiting:
   * false stops the procedure, no further key goes out (an error counts as false). Absent: allowed — the callers with
   * a user's setting pass it (the recipe executor, the practices' mode step).
   */
  permitido?: () => boolean;
  limites?: Partial<LimitesTeclas>;
}

/** «La aplicación no ha podido hacerlo …: <motivo>.», said before the manual instruction. */
export function textoSinTeclas(motivo: string): string {
  return `La aplicación no ha podido hacerlo con una orden de tecla: ${motivo}.`;
}

/** Why the procedure stopped when the user turned the setting off, or cancelled. */
export const TEXTO_SIN_PERMISO = 'usted ha desactivado «Dejar que la aplicación pulse teclas del FNIRSI»';
export const TEXTO_CANCELADO = 'se ha cancelado';

const NOMBRE_MODO: Record<number, string> = { 1: 'el multímetro', 2: 'el osciloscopio', 3: 'el generador de señales' };

/** The line that says what was done (the owner's wording: «La aplicación ha puesto el FNIRSI en el multímetro, tensión continua.»). */
export function textoHecho(objetivos: readonly Objetivo[], pulsadas: readonly CodigoTecla[]): string {
  if (!pulsadas.length) return '';
  const modo = objetivos.find((o) => o.tipo === 'modo');
  const tension = objetivos.find((o) => o.tipo === 'tension');
  const cambioModo = pulsadas.some((c) => modoDeTecla(c) !== null);
  const cambioTension = pulsadas.some((c) => c === 4 || c === 14);
  const sinHold = pulsadas.includes(TECLA_AZUL);
  const partes: string[] = [];
  if (cambioModo || cambioTension) {
    const donde = modo && cambioModo ? NOMBRE_MODO[modo.modo]! : 'el multímetro';
    partes.push(`La aplicación ha puesto el FNIRSI en ${donde}${tension && cambioTension ? `, tensión ${tension.funcion === 1 ? 'continua' : 'alterna'}` : ''}.`);
  }
  if (sinHold) partes.push(partes.length ? 'También le ha quitado el HOLD.' : 'La aplicación ha quitado el HOLD del multímetro del FNIRSI.');
  if (pulsadas.includes(TECLA_AZUL_MANTENIDA)) partes.push(partes.length ? 'También ha arrancado la salida del generador.' : 'La aplicación ha arrancado la salida del generador del FNIRSI.');
  return partes.join(' ');
}

type Una = { ok: true; confirmada: number } | { ok: false; motivo: string; reintentable: boolean; enlacePerdido?: boolean };

const fallo = (motivo: string, reintentable = false, enlacePerdido = false): Una => ({ ok: false, motivo, reintentable, ...(enlacePerdido ? { enlacePerdido } : {}) });

/** '' to go on, or why to stop (cancelled, or the user's leave withdrawn). */
function paradaDe(o: OpcionesTeclas): () => string {
  return () => {
    let cancelado: boolean;
    try {
      cancelado = !!o.cancelado?.();
    } catch {
      cancelado = true;
    }
    if (cancelado) return TEXTO_CANCELADO;
    if (!o.permitido) return '';
    let permitido: boolean;
    try {
      permitido = o.permitido() === true;
    } catch {
      permitido = false;
    }
    return permitido ? '' : TEXTO_SIN_PERMISO;
  };
}

/**
 * Takes the instrument, key by key, to every objective in order (each already met costs nothing: no request is sent
 * while nothing is to be pressed). `cancelado` and `permitido` are checked before every request and while waiting.
 */
export async function llevarConTeclas(enlace: EnlaceTeclas, objetivos: readonly Objetivo[], opciones: OpcionesTeclas = {}): Promise<ResultadoTeclas> {
  const L = { ...LIMITES_TECLAS, ...opciones.limites };
  const pulsadas: CodigoTecla[] = [];
  const fin = (motivo = '', enlacePerdido = false): ResultadoTeclas => ({ ok: !motivo, pulsadas, motivo, enlacePerdido, hecho: textoHecho(objetivos, pulsadas) });
  const parar = paradaDe(opciones);
  const alto0 = parar();
  if (alto0) return fin(alto0);
  if (!enlace.tomar()) return fin('la aplicación ya está pulsando otra tecla del FNIRSI');
  try {
    let reintentos = 0;
    // (a frame of the multimeter counts for a decision only when it arrived after this: the start, then each confirmation)
    let desde = enlace.ahora();
    for (let intentos = 0; ; ) {
      const alto = parar();
      if (alto) return fin(alto);
      const d = await decidirReciente(enlace, objetivos, desde, L, parar);
      if (d.accion === 'parar') return fin(d.motivo);
      if (d.accion === 'hecho') return fin();
      if (d.accion === 'manual') return fin(d.motivo === 'sin-enlace' ? 'el FNIRSI no está conectado' : TEXTO_MOTIVO[d.motivo]);
      // (a key confirmed in this run asked for again: the instrument went back — a toggling key would undo what was
      // done, or fight a hand on the instrument; the app stops and says so)
      if (pulsadas.includes(d.codigo)) return fin(`después de «${NOMBRE_TECLA[d.codigo]}» el FNIRSI no ha quedado como se pedía`);
      if (intentos >= MAXIMO_TECLAS) return fin('el FNIRSI no ha llegado a lo pedido con las teclas que la aplicación puede enviar');
      intentos++;
      const r = await unaTecla(enlace, objetivos, d.codigo, L, parar);
      if (r.ok) {
        pulsadas.push(d.codigo);
        desde = r.confirmada;
        continue;
      }
      if (r.reintentable && reintentos === 0) {
        reintentos++;
        await enlace.esperar(L.reintento);
        desde = enlace.ahora();
        continue;
      }
      return fin(r.motivo, !!r.enlacePerdido);
    }
  } finally {
    enlace.soltar();
  }
}

type DecisionTodos = ReturnType<typeof decidir> | { accion: 'manual'; motivo: 'sin-enlace' };
type Decidida = (DecisionTodos & { estado: EstadoTeclas | null }) | { accion: 'parar'; motivo: string };

/** The first objective not met decides. */
function decidirTodos(objetivos: readonly Objetivo[], e: EstadoTeclas | null): DecisionTodos {
  if (!e) return { accion: 'manual', motivo: 'sin-enlace' };
  for (const o of objetivos) {
    const d = decidir(o, e);
    if (d.accion !== 'hecho') return d;
  }
  return { accion: 'hecho' };
}

/** The state with the multimeter's frame (4.1: and the generator's block) only when it arrived after `desde` (else as not known). */
function reciente(e: EstadoTeclas | null, desde: number): EstadoTeclas | null {
  if (!e) return null;
  return {
    modo: e.modo,
    multimetro: e.multimetro && e.multimetro.hora > desde ? e.multimetro : null,
    generador: e.generador && e.generador.hora > desde ? e.generador : null,
    // (review, I2: what the image has, not a frame: kept as it is)
    ...(e.segundaLista !== undefined ? { segundaLista: e.segundaLista } : {}),
  };
}

/** The decision from fresh state (frames after `desde`), waiting at most L.estado for the mode or a fresh frame. */
async function decidirReciente(enlace: EnlaceTeclas, objetivos: readonly Objetivo[], desde: number, L: LimitesTeclas, parar: () => string): Promise<Decidida> {
  let e = reciente(enlace.estado(), desde);
  let d = decidirTodos(objetivos, e);
  const hasta = enlace.ahora() + L.estado;
  while (d.accion === 'manual' && (d.motivo === 'multimetro-desconocido' || d.motivo === 'modo-desconocido' || d.motivo === 'salida-desconocida') && enlace.ahora() < hasta) {
    await enlace.esperar(L.sondeo);
    const alto = parar();
    if (alto) return { accion: 'parar', motivo: alto };
    e = reciente(enlace.estado(), desde);
    d = decidirTodos(objetivos, e);
  }
  return { ...d, estado: e };
}

/** A sentence as a clause (for «La aplicación no ha podido hacerlo: …»). */
const minuscula = (t: string) => t.charAt(0).toLowerCase() + t.slice(1).replace(/\.$/, '');
const mensaje = (e: unknown) => (e instanceof Error && e.message ? e.message : 'error desconocido');

/** Asks the state (code 0): its answer, or the error it threw. */
async function preguntarEstado(enlace: EnlaceTeclas): Promise<{ r: RespuestaTecla } | { error: unknown }> {
  try {
    return { r: await enlace.pedir(TECLA_ESTADO) };
  } catch (error) {
    return { error };
  }
}

/** The state, with no order waiting (one waiting is waited for, bounded, and then it is a failure). */
async function consultaLibre(enlace: EnlaceTeclas, L: LimitesTeclas): Promise<RespuestaTecla | Una> {
  let hasta: number | null = null;
  for (;;) {
    const q = await preguntarEstado(enlace);
    if ('error' in q) return fallo(esFalloDeEnlace(q.error) ? 'el FNIRSI no ha respondido a la consulta de su estado' : minuscula(mensaje(q.error)));
    if (q.r.resultado !== RESULTADO_TECLA.esperando) return q.r;
    hasta ??= enlace.ahora() + L.resultado;
    if (enlace.ahora() >= hasta) return fallo(textoResultado(RESULTADO_TECLA.otraEsperando));
    await enlace.esperar(L.sondeo);
  }
}

/** Waits (bounded) for a lost link to come back and answer the state: its answer, or why not. */
async function recuperar(enlace: EnlaceTeclas, L: LimitesTeclas, desde: number, parar: () => string): Promise<RespuestaTecla | { motivo: string; enlacePerdido: boolean }> {
  let visto = false;
  while (enlace.ahora() - desde < L.enlace) {
    const alto = parar();
    if (alto) return { motivo: alto, enlacePerdido: false };
    if (enlace.estado()) {
      visto = true;
      const q = await preguntarEstado(enlace);
      if ('r' in q) return q.r;
      // (back, but refused: a session without the key orders, a refused request… said as it is, not as a lost link)
      if (!esFalloDeEnlace(q.error)) return { motivo: minuscula(mensaje(q.error)), enlacePerdido: false };
    }
    await enlace.esperar(Math.max(L.sondeo, 200));
  }
  return visto
    ? { motivo: 'la conexión con el FNIRSI ha vuelto, pero no ha respondido a la consulta de su estado', enlacePerdido: false }
    : { motivo: `se ha perdido la conexión con el FNIRSI y no ha vuelto en ${Math.round(L.enlace / 1000)} s`, enlacePerdido: true };
}

const siguiente = (n: number) => (n + 1) & 0xff;

/** Said when fresh frames after the key show the instrument still where it was. */
// (a key pressed by hand on the instrument just before the firmware's scan sent the app's key gives this same
// picture, and the app's key may then have undone it: the text says so, since it cannot be told apart from here)
const A_LA_VEZ = ' (o se ha pulsado a la vez una tecla del FNIRSI: compruébelo en su pantalla)';
function noHaQuedado(codigo: CodigoTecla): string {
  if (codigo === TECLA_AZUL) return `después de la tecla azul el multímetro del FNIRSI sigue en HOLD${A_LA_VEZ}`;
  if (codigo === TECLA_MOVE) return `después de MOVE el multímetro del FNIRSI sigue en la misma función${A_LA_VEZ}`;
  if (codigo === TECLA_DERECHA) return `después de «derecha» el multímetro del FNIRSI sigue en Automático${A_LA_VEZ}`;
  if (codigo === TECLA_AZUL_MANTENIDA) return `después de la tecla azul mantenida la salida del generador del FNIRSI sigue apagada${A_LA_VEZ}`;
  return 'la aplicación no ha visto el cambio en el FNIRSI';
}

/** One key: asked, decided again from fresh state, checked against the instrument's word, sent, followed, confirmed. */
async function unaTecla(enlace: EnlaceTeclas, objetivos: readonly Objetivo[], codigo: CodigoTecla, L: LimitesTeclas, parar: () => string): Promise<Una> {
  if (!enlace.estado()) return fallo('el FNIRSI no está conectado');
  // 1. the state query that opens the key (and nothing of anyone else's waiting)
  const p1 = await consultaLibre(enlace, L);
  if ('ok' in p1) return p1;
  // 2. the decision again, from frames that arrived after that answer: the same key
  const d = await decidirReciente(enlace, objetivos, enlace.ahora(), L, parar);
  if (d.accion === 'parar') return fallo(d.motivo);
  if (d.accion !== 'tecla' || d.codigo !== codigo || !d.estado) {
    if (d.accion === 'manual' && d.motivo !== 'sin-enlace') return fallo(TEXTO_MOTIVO[d.motivo]);
    return fallo('el FNIRSI ha cambiado mientras la aplicación preparaba la tecla');
  }
  const antes = d.estado;
  // 3. right before the key: the instrument's own word must agree with what the decision saw; the user's leave
  const alto = parar();
  if (alto) return fallo(alto);
  const p2 = await consultaLibre(enlace, L);
  if ('ok' in p2) return p2;
  const distinto = coherenteConRespuesta(codigo, antes, p2);
  if (distinto) return fallo(distinto);
  const alto2 = parar();
  if (alto2) return fallo(alto2);
  const n0 = p2.numero;
  const nuestra = siguiente(n0);
  // 4. the key (the link checks the rules of teclas.ts again with the state of this moment)
  let perdida: number | null = null;
  let r: RespuestaTecla | null = null;
  // (the deadline of its result counts from the first answer that speaks of it: it was stored by then)
  let hastaResultado: number | null = null;
  try {
    r = await enlace.pedir(codigo);
    hastaResultado = enlace.ahora() + L.resultado;
  } catch (e) {
    // (a refusal is said as such; the link left the bus or did not answer: what happened is asked below)
    if (!esFalloDeEnlace(e)) return fallo(minuscula(mensaje(e)));
    perdida = enlace.ahora();
  }
  if (r) {
    if (r.resultado === RESULTADO_TECLA.otraEsperando) {
      // (not stored: the number is the waiting one's; it is waited for, and the user is asked)
      const hasta = enlace.ahora() + L.resultado;
      let s: RespuestaTecla | null = r;
      do {
        if (enlace.ahora() >= hasta) break;
        await enlace.esperar(L.sondeo);
        const q = await preguntarEstado(enlace);
        s = 'r' in q ? q.r : null;
      } while (s && s.resultado === RESULTADO_TECLA.esperando);
      return fallo(textoResultado(RESULTADO_TECLA.otraEsperando));
    }
    if (r.numero !== nuestra || r.codigo !== codigo) return fallo('otra orden de tecla se ha cruzado con la de la aplicación');
  }
  // 5. its result («sent» or a refusal), and when the answer saying so arrived
  let final: RespuestaTecla | null = r && r.resultado !== RESULTADO_TECLA.esperando ? r : null;
  let enviadaEn = final ? enlace.ahora() : 0;
  while (!final) {
    // (the order is in the instrument already: it is followed to its end, unless the run is cancelled while the link is away)
    let s: RespuestaTecla;
    if (perdida !== null) {
      const v = await recuperar(enlace, L, perdida, parar);
      if (!('numero' in v)) return fallo(v.motivo, false, v.enlacePerdido);
      s = v;
      perdida = null;
    } else {
      if (hastaResultado !== null && enlace.ahora() >= hastaResultado) return fallo('el FNIRSI no ha dicho qué ha hecho con la orden de tecla');
      await enlace.esperar(L.sondeo);
      const q = await preguntarEstado(enlace);
      if ('error' in q) {
        if (!esFalloDeEnlace(q.error)) return fallo(minuscula(mensaje(q.error)));
        perdida = enlace.ahora();
        continue;
      }
      s = q.r;
    }
    if (s.numero === n0 && !r) return fallo('la orden de tecla no ha llegado al FNIRSI');
    if (s.numero !== nuestra || s.codigo !== codigo) return fallo('otra orden de tecla se ha cruzado con la de la aplicación');
    hastaResultado ??= enlace.ahora() + L.resultado;
    if (s.resultado !== RESULTADO_TECLA.esperando) {
      final = s;
      enviadaEn = enlace.ahora();
    }
  }
  if (final.resultado !== RESULTADO_TECLA.enviada) {
    const res = final.resultado;
    return fallo(textoResultado(res), res === RESULTADO_TECLA.ocupado || res === RESULTADO_TECLA.descartada);
  }
  const esModo = modoDeTecla(codigo) !== null;
  // (a key of the multimeter went out: the instrument must still be in the mode it was decided in)
  if (!esModo && final.modo !== antes.modo) return fallo('el modo del FNIRSI ha cambiado durante la orden de tecla');
  // 6. what it was sent for, in frames that arrived after the answer with result 2
  const hasta = enviadaEn + (esModo ? L.confirmarModo : L.confirmarMultimetro);
  for (;;) {
    const ahora = enlace.estado();
    const c = confirmada(codigo, antes, ahora, enviadaEn);
    if (c === 'si') return { ok: true, confirmada: enlace.ahora() };
    if (c === 'otro') return fallo(`después de «${NOMBRE_TECLA[codigo]}» el FNIRSI no está donde debía`);
    if (enlace.ahora() >= hasta) {
      if (!ahora) return fallo(`se ha perdido la conexión con el FNIRSI y no ha vuelto en ${Math.round(L.enlace / 1000)} s`, false, true);
      const m = ahora.multimetro;
      if (!esModo && ahora.modo === MODO_MULTIMETRO && m && m.hora > enviadaEn) return fallo(noHaQuedado(codigo));
      const g = ahora.generador;
      if (codigo === TECLA_AZUL_MANTENIDA && g && g.hora > enviadaEn) return fallo(noHaQuedado(codigo));
      return fallo('la aplicación no ha visto el cambio en el FNIRSI');
    }
    const alto3 = parar();
    if (alto3) return fallo(alto3);
    await enlace.esperar(L.sondeo);
  }
}

/**
 * 4.1 (owner, 11-dic-2026): the generator's output turned on with the blue key held — the instrument taken to the
 * generator (a change of mode, as any other), the output turned on there only while a fresh status block says it is
 * off, and the instrument taken back to the mode it was in (1 or 2; from the generator it stays). Each part is one
 * procedure of llevarConTeclas, with its rules and its confirmations; `pulsadas` and `hecho` say all that was done. When
 * the way back fails, the output is on and the result says why it is not back.
 */
export async function arrancarSalida(enlace: EnlaceTeclas, opciones: OpcionesTeclas = {}): Promise<ResultadoTeclas> {
  const e0 = enlace.estado();
  // (review, I2: without the second list the image refuses 23: nothing is pressed, not even the way to the generator)
  if (e0 && e0.segundaLista !== true) return { ok: false, pulsadas: [], motivo: TEXTO_MOTIVO['sin-segunda-lista'], enlacePerdido: false, hecho: '' };
  const antes = e0?.modo ?? null;
  const ida = await llevarConTeclas(enlace, [{ tipo: 'modo', modo: 3 }, { tipo: 'salida' }], opciones);
  if (!ida.ok) {
    // (review, I2: it failed after the mode was changed: the app tries to go back to the mode it was in)
    const ahora = enlace.estado()?.modo ?? null;
    if ((antes !== 1 && antes !== 2) || ida.enlacePerdido || ahora === antes || !ida.pulsadas.some((c) => modoDeTecla(c) !== null)) return ida;
    const atras = await llevarConTeclas(enlace, [{ tipo: 'modo', modo: antes }], opciones);
    return {
      ...ida,
      pulsadas: [...ida.pulsadas, ...atras.pulsadas],
      motivo: atras.ok ? `${ida.motivo}; la aplicación ha vuelto a poner el FNIRSI en ${NOMBRE_MODO[antes]}` : `${ida.motivo}, y no ha podido volver a ${NOMBRE_MODO[antes]}: ${atras.motivo}`,
      enlacePerdido: atras.enlacePerdido,
      hecho: [ida.hecho, atras.ok && atras.pulsadas.length ? `Después ha vuelto a poner el FNIRSI en ${NOMBRE_MODO[antes]}.` : ''].filter(Boolean).join(' '),
    };
  }
  if (antes !== 1 && antes !== 2) return ida;
  const vuelta = await llevarConTeclas(enlace, [{ tipo: 'modo', modo: antes }], opciones);
  const pulsadas = [...ida.pulsadas, ...vuelta.pulsadas];
  const hecho = [ida.hecho, vuelta.ok && vuelta.pulsadas.length ? `Después ha vuelto a poner el FNIRSI en ${NOMBRE_MODO[antes]}.` : ''].filter(Boolean).join(' ');
  return {
    ok: vuelta.ok,
    pulsadas,
    motivo: vuelta.ok ? '' : `la salida del generador está arrancada, pero ${vuelta.motivo}`,
    enlacePerdido: vuelta.enlacePerdido,
    hecho,
  };
}
