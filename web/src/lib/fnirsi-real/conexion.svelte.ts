// The connection to the real FNIRSI 2C53T, one for the whole app. Once connected the link streams what the
// instrument measures — its multimeter's display about six times a second, or its oscilloscope's acquisitions — and
// this keeps the last reading and the last trace of each channel. Nothing is stored: a reading is only good while
// it is fresh.
//
// The instrument leaves the USB bus at every change of mode (multimeter, oscilloscope, generator) and comes back
// about a second later: that is FNIRSI's own firmware. So a lost link is not an error at first: the connection
// waits for it and takes it up again («reconectando»); only when it does not come back is the reader told.
//
// A few things the instrument knows are not in the two measuring streams: its generator's settings, its
// oscilloscope's own measurements and whether it is running or stopped (estado.ts). A link with the status
// stream (patch 3) sends them by itself several times a second. 2.2 (owner, 26-11): from a link without it they
// are not had at all. Before, the loop read them from the instrument's memory with order 0x02 at 0x20000F50,
// 0x200000F8 and 0x20000208; now the only memory this application reads is the generator's wave table, to check a
// waveform it sent (enviarOnda), and the WebHID transport refuses any other read (transporte.ts). The card says that
// this information needs patch 3 (componentes/instrumentos/practicas/FnirsiReal.svelte). A link that announces the
// status stream and then sends nothing of it is not asked either: what its last blocks said is forgotten.
//
// 2.5 (owner, 3-dic-2026; link patches 7 and 8): a link that announces it (capabilities bit 4) is asked to stay on
// the bus at a change of mode (bit 3 of the subscription mask). Then there is no reconnection when the reader goes
// from the generator to the multimeter: the connection follows the mode itself, from the mode byte of every
// multimeter event ([21]) and of an identification it asks for twice a second (the only way to see modes 0 and 9,
// in which nothing else arrives). Patch 7 holds the bus on the screen where the mode is chosen; patch 8 also with a
// panel or the menu of the oscilloscope up (with patch 7 the link is lost there and comes back as before). Without
// the bit (patch 6 and before) everything is as it was. And a link with order 0x05 (capabilities bit 3) lets the app
// set the generator's frequency (fijarFrecuencia), which tells the frequency the timer really makes.
//
// 3.1 (owner, 4-dic-2026; link patch 9 built with `--key-orders`, capabilities bit 7): the KEY order. This class only
// sends one KEY request and returns its response (pedirTecla), built by teclas.ts with the state it sees at that moment
// (estadoTeclas), so the rules of teclas.ts are checked again right before anything leaves. The procedure (one order
// at a time, confirmed by the status stream, the link lost and back at a change of mode) is ordenes-tecla.ts, bound
// to this connection by teclas-real.ts. A change of mode by a key loses the link as one by hand does (the
// reconnection below takes it up again); `sesiones` counts the sessions. With the link held (patch 7 on) whether a
// change of mode by a key leaves the bus was not checked: both cases work. The safety review of 3.1: a change of mode
// seen with the link held forgets the multimeter's last frame at once (a frame from before the change must never
// decide a key: B1), and only the procedure that holds the key orders (tomarTeclas) may send a KEY request.
//
// 4.1 (owner's note of 11-dic-2026): the generator's output from byte 0 of the status stream's generator block
// (`salidaGenerador`, with the time it arrived: the blue key held is decided from it, teclas.ts); the state query
// outside a key procedure (consultarTeclas: the counters of an image with `--key-watch`, before and after a
// measurement); the keyboard's lock (bloquearTeclado, only when the image announces it); and, when the oscilloscope
// sends no record while the status stream says it runs, one read of the byte 0x2000012C to tell X-Y (`pantallaXY`), at
// most once every 5 s.

import {
  LARGO_GENERADOR,
  LARGO_MEDIDAS,
  decodificarGenerador,
  decodificarMedidas,
  salidaGenerador,
  type AjustesGenerador,
  type MedidasOsciloscopio,
} from './estado.ts';
import { decodificarMultimetro, esTramaMultimetro, type LecturaFnirsi } from './multimetro.ts';
import { EnsambladorOsciloscopio, type Traza } from './osciloscopio.ts';
import {
  ESTADO_GENERADOR,
  ESTADO_MEDIDAS_CH1,
  ESTADO_MEDIDAS_CH2,
  ESTADO_MULTIMETRO,
  EVT_ESTADO,
  FLUJO_ESTADO,
  FLUJO_MULTIMETRO,
  FLUJO_OSCILOSCOPIO,
  EVT_MULTIMETRO,
  FLUJO_MANTENER,
  ORDEN_FRECUENCIA,
  ORDEN_INFO,
  ORDEN_LEER,
  ORDEN_ONDA,
  ORDEN_SUSCRIBIR,
  ORDEN_TECLA,
  PARCHE_MANTIENE_PANELES,
  PROTOCOLO,
  frecuenciaValida,
  leerEstado,
  leerInfo,
  modoDe,
  partir,
  peticion,
  peticionFrecuencia,
  peticionLeer,
  peticionModoPantalla,
  peticionOnda,
  respuestaA,
  respuestaModoPantalla,
  TEXTO_XY,
  respuestaFrecuencia,
  respuestaLeer,
  respuestaOnda,
  type FrecuenciaFijada,
  type InfoEnlace,
  type ModoFnirsi,
} from './protocolo.ts';
import { transporteFnirsiDisponible, type TransporteFnirsi } from './transporte.ts';
import {
  TECLA_OCUPADA,
  TECLA_RECHAZADA,
  TECLA_SIN_ORDENES,
  errorTecla,
  peticionBloqueo,
  peticionEstadoTecla,
  peticionTecla,
  respuestaTecla,
  type CodigoTecla,
  type EstadoTeclas,
  type RespuestaTecla,
} from './teclas.ts';
import { DuenosBloqueo } from './vigilancia.ts';
import { DIR_TABLA_ONDA, MUESTRAS_POR_PETICION, PUNTOS_ONDA, guardadas, muestrasValidas } from './ondas.ts';

export type EstadoFnirsi = 'desconectado' | 'conectando' | 'conectado' | 'reconectando' | 'error';

/** Wait for the first report of a read (ms) and most reports taken by one read. */
const ESPERA = 150;
const MAXIMO = 256;
/** How long the link has to answer a request. */
const RESPUESTA_MS = 1500;
/** How long a link that left the bus is waited for (a change of mode takes about two seconds), and the pause between tries. */
const RECONEXION_MS = 20_000;
const PAUSA_RECONEXION = 600;
/** No measurement for this long while the instrument is in a measuring mode: the reader is told. */
const SIN_MEDIDAS_MS = 3000;
/** A reading or a trace older than this is not shown as the current one. */
export const CADUCIDAD_FNIRSI_MS = 2000;
/** A link with the status stream that sends none of it for this long: its last values are forgotten (it sends one block every 100 ms). */
const ESTADO_CALLADO_MS = 2000;
/** 2.5: with the link held, how often the identification is asked for its mode byte (ms). */
const PREGUNTA_MODO_MS = 500;
/** 4.1: at most one read of the display mode's byte this often (ms), while the oscilloscope sends no record. */
const PREGUNTA_PANTALLA_MS = 5000;


const pausa = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** What a stored waveform leaves to tell: the amplitude the instrument scaled it by and the waveform it goes back to. */
export interface OndaEnviada {
  /** Volts. */
  amplitud: number;
  /** The waveform selected on the instrument when it was sent (its index in the menu; estado.ts names it). */
  forma: number;
  /** The instrument is playing it (and the table was read back). False: it was only kept for `entrada`. */
  sonando: boolean;
  /** Index of the entry of the instrument's menu that plays it until power-off, or 0 when the link has none. */
  entrada: number;
}

const SIN_CONEXION_ONDA = 'Se ha perdido la conexión con el FNIRSI mientras se enviaba la onda: no se sabe cuánta ha llegado. Vuelva a enviarla.';
/** 3.1: the link went away while a key order's response was awaited (the procedure asks the state once it is back). */
const SIN_CONEXION_TECLA = 'Se ha perdido la conexión con el FNIRSI mientras se esperaba la respuesta a una orden de tecla.';

function texto(e: unknown, defecto: string): string {
  const m = e instanceof Error ? e.message : typeof e === 'string' ? e : '';
  return m.trim() || defecto;
}

export class ConexionFnirsi {
  /** The platform can read the link (false: everything about it is hidden). */
  readonly disponible: boolean;
  estado = $state<EstadoFnirsi>('desconectado');
  /** What to tell the reader about the state (Spanish, «usted»). */
  mensaje = $state('');
  nombre = $state('');
  info = $state<InfoEnlace | null>(null);
  /** The instrument's mode when the link was last identified (2.5: with the link held, as it follows it). */
  modo = $state<ModoFnirsi>('otro');
  /** 2.5: the mode byte itself (null before the first identification). */
  modoNumero = $state<number | null>(null);
  /**
   * 2.5: this session asked the link to stay on the bus at a change of mode (bit 3 of the subscription; the link
   * announced it). Then the mode is followed here and no change of mode makes the connection reconnect.
   */
  mantiene = $state(false);
  /** 2.5: the last frequency set from the app with order 0x05 (null: none in this connection). */
  frecuenciaFijada = $state<FrecuenciaFijada | null>(null);
  /** 2.5: a frequency is being set. */
  fijandoFrecuencia = $state(false);
  /**
   * 2.1: the mode the status stream (patch 3) shows, by the blocks it sends: the multimeter's (4), the oscilloscope's
   * measurements (2, 3), or the generator's alone (1, in the generator the identification named). Null until a block
   * arrives, and in a link without the stream.
   */
  modoFlujo = $state<ModoFnirsi | null>(null);
  /** The multimeter's last display and when it arrived (Date.now()). */
  multimetro = $state<LecturaFnirsi | null>(null);
  horaMultimetro = $state(0);
  /** The last trace of each channel and when the last one arrived. */
  trazas = $state<[Traza | null, Traza | null]>([null, null]);
  horaTraza = $state(0);
  /** Reports received and reports the transport had to drop (diagnostics). */
  informes = $state(0);
  perdidos = $state(0);
  /** The generator's settings (in the generator and in the oscilloscope), or null while not known. */
  generador = $state<AjustesGenerador | null>(null);
  /** The oscilloscope's own measurements of CH1, and whether it runs (true), is stopped (false) or is not known. */
  medidas = $state<MedidasOsciloscopio | null>(null);
  /**
   * 2.1: the oscilloscope's own measurements of CH2: block 3 of the status stream, the same 48 bytes as CH1's (seen
   * with the channel on by the owner, 2026-11-25). Only with the stream: a link without it is not asked for them.
   */
  medidasCh2 = $state<MedidasOsciloscopio | null>(null);
  enMarcha = $state<boolean | null>(null);
  /** 4.1: the generator's output from the last generator block of the status stream (byte 0), and when it arrived. */
  salidaGenerador = $state<boolean | null>(null);
  horaGenerador = 0;
  /**
   * 4.1: the oscilloscope's display mode as last read (true X-Y, false Y-T), only read when no record arrives in the
   * oscilloscope; null when not read (or records have arrived since: then it is Y-T anyway).
   */
  pantallaXY = $state<boolean | null>(null);
  private horaPantalla = 0;
  private preguntandoPantalla = false;

  private t: TransporteFnirsi | null;
  private vuelta = 0;
  private secuencia = 0;
  private ensamblador = new EnsambladorOsciloscopio();
  /** The session is subscribed to the status stream, and when its last block arrived (or the session started). */
  private conEstado = false;
  private horaEstado = 0;
  /** The stream's last values were forgotten after it fell silent (until its next block). */
  private estadoOlvidado = false;
  /** Requests made outside the session's start, waiting for their response among the stream's reports. */
  private esperadas = new Map<number, { orden: number; resolver: (informe: Uint8Array) => void; rechazar: (e: Error) => void; hasta: number }>();
  /** 2.5: when the mode was last asked for (the identification, with the link held), and whether one is on its way. */
  private horaModo = 0;
  private preguntandoModo = false;
  /** A waveform is being sent (one at a time). */
  enviandoOnda = $state(false);
  /** 3.1: sessions opened so far (a change of mode without the held link opens a new one). */
  sesiones = 0;
  /** 3.1: a key procedure holds the link (one at a time, whoever started it). */
  pulsandoTeclas = $state(false);
  /** 3.1: who holds the key orders (tomarTeclas); pedirTecla refuses anyone else. */
  private duenoTeclas: object | null = null;
  /** 4.1 (review, M4): who holds the keyboard's one lock; the last to let it go sends 0x55. */
  private readonly duenosBloqueo = new DuenosBloqueo();

  constructor(t: TransporteFnirsi | null = transporteFnirsiDisponible()) {
    this.t = t;
    this.disponible = !!t;
  }

  get tipo(): TransporteFnirsi['tipo'] | null {
    return this.t?.tipo ?? null;
  }

  /** The multimeter's reading, if it is fresh. */
  multimetroVigente(ahora = Date.now()): LecturaFnirsi | null {
    return this.estado === 'conectado' && this.multimetro && ahora - this.horaMultimetro <= CADUCIDAD_FNIRSI_MS ? this.multimetro : null;
  }

  /** The channels' traces, if they are fresh (each may be null: channel off). */
  trazasVigentes(ahora = Date.now()): [Traza | null, Traza | null] {
    return this.estado === 'conectado' && ahora - this.horaTraza <= CADUCIDAD_FNIRSI_MS ? this.trazas : [null, null];
  }

  async conectar(): Promise<void> {
    if (!this.t || this.estado === 'conectando' || this.estado === 'conectado' || this.estado === 'reconectando') return;
    const v = ++this.vuelta;
    this.estado = 'conectando';
    this.mensaje = 'Buscando el FNIRSI…';
    this.olvidar();
    this.duenosBloqueo.vaciar();
    try {
      this.nombre = await this.t.abrir();
      await this.sesion(v);
    } catch (e) {
      if (v !== this.vuelta) return;
      this.vuelta++;
      this.estado = 'error';
      this.mensaje = texto(e, 'No se pudo abrir el FNIRSI.');
      await this.cerrarCallado();
      return;
    }
    if (v !== this.vuelta) return;
    this.estado = 'conectado';
    this.mensaje = '';
    void this.bucle(v);
  }

  async desconectar(): Promise<void> {
    this.vuelta++;
    this.estado = 'desconectado';
    this.mensaje = '';
    this.olvidar();
    this.mantiene = false;
    this.frecuenciaFijada = null;
    await this.cerrarCallado();
  }

  private olvidar(): void {
    this.multimetro = null;
    this.trazas = [null, null];
    this.generador = null;
    this.medidas = null;
    this.medidasCh2 = null;
    this.enMarcha = null;
    this.modoFlujo = null;
    this.salidaGenerador = null;
    this.pantallaXY = null;
    this.estadoOlvidado = false;
    this.ensamblador.reiniciar();
    for (const e of this.esperadas.values())
      e.rechazar(
        new Error(
          e.orden === ORDEN_FRECUENCIA
            ? 'Se ha perdido la conexión con el FNIRSI mientras se ponía la frecuencia: no se sabe si la ha puesto. Vuelva a pedirla.'
            : e.orden === ORDEN_TECLA
              ? SIN_CONEXION_TECLA
              : SIN_CONEXION_ONDA,
        ),
      );
    this.esperadas.clear();
  }

  /** Sends a request while the stream flows; its response is picked up by the reading loop. */
  private preguntar(orden: number, hacer: (secuencia: number) => Uint8Array): Promise<{ secuencia: number; informe: Uint8Array }> {
    const secuencia = (this.secuencia = (this.secuencia + 1) & 0xff);
    // (3.1: the report is built before anything is registered: a request its builder refuses leaves nothing behind)
    let informe: Uint8Array;
    try {
      informe = hacer(secuencia);
    } catch (e) {
      return Promise.reject(e instanceof Error ? e : new Error(texto(e, 'Petición no válida.')));
    }
    return new Promise((resolver, rechazar) => {
      this.esperadas.set(secuencia, { orden, resolver: (informe) => resolver({ secuencia, informe }), rechazar, hasta: Date.now() + RESPUESTA_MS });
      this.t!.enviar(informe).catch((e: unknown) => {
        if (this.esperadas.delete(secuencia)) rechazar(new Error(texto(e, SIN_CONEXION_ONDA)));
      });
    });
  }

  /** The response to a request made with `preguntar`: true when `informe` was one. */
  private atenderEsperada(informe: Uint8Array): boolean {
    const e = this.esperadas.get(informe[1] ?? 0);
    if (!e || informe[0] !== ((e.orden | 0x80) & 0xff)) return false;
    this.esperadas.delete(informe[1] ?? 0);
    e.resolver(informe.slice());
    return true;
  }

  private caducarEsperadas(): void {
    const ahora = Date.now();
    for (const [sec, e] of this.esperadas)
      if (e.hasta < ahora) {
        this.esperadas.delete(sec);
        e.rechazar(
          new Error(
            e.orden === ORDEN_FRECUENCIA
              ? 'El FNIRSI no ha respondido a tiempo a la frecuencia pedida: no se sabe si la ha puesto. Vuelva a pedirla.'
              : e.orden === ORDEN_TECLA
                ? 'El FNIRSI no ha respondido a tiempo a la orden de tecla.'
                : 'El FNIRSI no ha respondido a tiempo al envío de la onda. Vuelva a enviarla.',
          ),
        );
      }
  }

  /**
   * 2.5: sets the generator's frequency to `hz` (1 to 50000 whole hertz) with order 0x05 (link patch 7), as the
   * instrument's own keys do. The answer has the timer's divider and period, so what the generator really plays is
   * known (frecuenciaReal: 447 Hz asked gives 447,09). The instrument's screen keeps showing the frequency it drew last
   * until it draws the generator again (the link's notes: by its code).
   */
  async fijarFrecuencia(hz: number): Promise<FrecuenciaFijada> {
    if (!this.t || this.estado !== 'conectado') throw new Error('El FNIRSI no está conectado.');
    if (!this.info?.frecuenciaUsb)
      throw new Error(`El enlace de este FNIRSI (parche ${this.info?.parche ?? '?'}) no puede poner la frecuencia del generador: hace falta el parche 7.`);
    if (!frecuenciaValida(hz)) throw new Error('El generador del FNIRSI admite de 1 a 50 000 Hz, en hercios enteros.');
    if (this.fijandoFrecuencia) throw new Error('Ya se está poniendo una frecuencia.');
    this.fijandoFrecuencia = true;
    try {
      const { secuencia, informe } = await this.preguntar(ORDEN_FRECUENCIA, (sec) => peticionFrecuencia(sec, hz));
      const r = respuestaFrecuencia(informe, secuencia, hz);
      if (r === 'fuera') throw new Error('El FNIRSI no admite esa frecuencia (de 1 a 50 000 Hz).');
      if (!r || r === 'rechazada') throw new Error('El FNIRSI ha rechazado la frecuencia: su firmware con el enlace no es el que esta versión espera.');
      this.frecuenciaFijada = r;
      // (the link stores the hertz in the generator's settings word: what the status stream will say from now on)
      if (this.generador) this.generador = { ...this.generador, frecuencia: hz };
      return r;
    } finally {
      this.fijandoFrecuencia = false;
    }
  }

  /**
   * 3.1: what the key orders are decided from (teclas.ts): the mode byte the connection follows and the multimeter's
   * menu entry, function, HOLD and PRM from a fresh frame, with the time it arrived (the procedure only decides from a
   * frame that arrived after its own reference moments: ordenes-tecla.ts); null while not connected.
   */
  estadoTeclas(ahora = Date.now()): EstadoTeclas | null {
    if (this.estado !== 'conectado') return null;
    const l = this.multimetroVigente(ahora);
    // (4.1: the generator's output, from a block that arrived within the freshness limit, only in the generator)
    const g = this.modoNumero === 3 && this.horaGenerador && ahora - this.horaGenerador <= CADUCIDAD_FNIRSI_MS ? { salida: this.salidaGenerador, hora: this.horaGenerador } : null;
    return {
      modo: this.modoNumero,
      multimetro: l && this.modo === 'multimetro' ? { entrada: l.menu.entrada, funcion: l.menu.funcion, hold: l.hold, prm: l.prm, hora: this.horaMultimetro } : null,
      generador: g,
      // (review, I2: the blue key held only with the image's second list of keys)
      segundaLista: !!this.info?.segundaLista,
    };
  }

  /**
   * 3.1: takes the key orders for one procedure (one at a time, whoever calls: the recipes, a practice's mode step, a
   * test): the token pedirTecla wants, or null when another one holds them.
   */
  tomarTeclas(): object | null {
    if (this.duenoTeclas) return null;
    const dueno = {};
    this.duenoTeclas = dueno;
    this.pulsandoTeclas = true;
    return dueno;
  }

  soltarTeclas(dueno: object): void {
    if (this.duenoTeclas !== dueno) return;
    this.duenoTeclas = null;
    this.pulsandoTeclas = false;
  }

  /**
   * 3.1: one KEY request (link patch 9 with the key orders) and its response, for the holder of the key orders
   * (tomarTeclas). The request is built by teclas.ts with the state of this moment, which refuses any code or any
   * moment its rules do not allow; nothing else here builds one. Throws when it cannot be sent or answered (the
   * procedure, ordenes-tecla.ts, then asks the state again); a refusal that is not a lost link has its name
   * (teclas.ts esFalloDeEnlace).
   */
  async pedirTecla(codigo: CodigoTecla, dueno: object | null): Promise<RespuestaTecla> {
    if (!this.t || this.estado !== 'conectado') throw new Error('El FNIRSI no está conectado.');
    if (!this.info?.ordenesTecla)
      throw errorTecla(TECLA_SIN_ORDENES, `El enlace de este FNIRSI (parche ${this.info?.parche ?? '?'}) no tiene órdenes de tecla: hace falta la imagen del parche 9 con ellas.`);
    if (!dueno || dueno !== this.duenoTeclas) throw errorTecla(TECLA_OCUPADA, 'La aplicación ya está pulsando otra tecla del FNIRSI.');
    const e = this.estadoTeclas();
    // (a key its rules refuse now throws here, before anything is sent: preguntar builds the report first)
    const { secuencia, informe } = await this.preguntar(ORDEN_TECLA, (sec) => peticionTecla(sec, codigo, e));
    const r = respuestaTecla(informe, secuencia);
    if (!r || r === 'rechazada') throw errorTecla(TECLA_RECHAZADA, 'El FNIRSI ha rechazado la orden de tecla: su firmware con el enlace no es el que esta versión espera.');
    return r;
  }

  /**
   * 4.1: the state query (code 0) outside a key procedure: nothing is pressed or stored, so it needs no holder of the
   * key orders; with an image built with `--key-watch` its answer carries the counters (vigilancia).
   */
  async consultarTeclas(): Promise<RespuestaTecla> {
    if (!this.t || this.estado !== 'conectado') throw new Error('El FNIRSI no está conectado.');
    if (!this.info?.ordenesTecla)
      throw errorTecla(TECLA_SIN_ORDENES, `El enlace de este FNIRSI (parche ${this.info?.parche ?? '?'}) no tiene órdenes de tecla: hace falta la imagen del parche 9 con ellas.`);
    const { secuencia, informe } = await this.preguntar(ORDEN_TECLA, (sec) => peticionEstadoTecla(sec));
    const r = respuestaTecla(informe, secuencia);
    if (!r || r === 'rechazada') throw errorTecla(TECLA_RECHAZADA, 'El FNIRSI ha rechazado la consulta de sus teclas.');
    return r;
  }

  /**
   * 4.1: the keyboard's lock taken or renewed (`poner`) or ended: a KEY request for no key with 0x4C or 0x55 in [3]
   * (teclas.ts peticionBloqueo). Only when the image announces it (INFO [52] bit 0); whether the user wants it is the
   * caller's (lib/fnirsi-real/vigilancia.ts BloqueoTeclado, lib/banco30/ejecutor.ts). `dueno` (review, M4): who takes or
   * lets go the lock (a BloqueoTeclado); while another still holds it, letting go sends a renewal and not 0x55.
   */
  async bloquearTeclado(poner: boolean, dueno: object = this): Promise<RespuestaTecla> {
    if (!this.t || this.estado !== 'conectado') throw new Error('El FNIRSI no está conectado.');
    if (!this.info?.ordenesTecla || !this.info.vigilanciaTeclas)
      throw errorTecla(TECLA_SIN_ORDENES, 'La imagen del enlace de este FNIRSI no tiene el bloqueo del teclado (hace falta la que se hizo con «--key-watch»).');
    return this.duenosBloqueo.pedir(poner, dueno, (p) => this.enviarBloqueo(p));
  }

  private async enviarBloqueo(poner: boolean): Promise<RespuestaTecla> {
    const { secuencia, informe } = await this.preguntar(ORDEN_TECLA, (sec) => peticionBloqueo(sec, poner));
    const r = respuestaTecla(informe, secuencia);
    if (!r || r === 'rechazada') throw errorTecla(TECLA_RECHAZADA, 'El FNIRSI ha rechazado el bloqueo del teclado.');
    return r;
  }

  /**
   * 4.1: no record arrives in the oscilloscope: reads the display mode's byte (0x2000012C, one byte: the only read
   * outside the wave table), at most every 5 s and one at a time. X-Y keeps the factory firmware from handing records
   * over (owner's note of 11-dic-2026, §2.3).
   */
  private comprobarPantalla(): void {
    if (this.preguntandoPantalla || Date.now() - this.horaPantalla < PREGUNTA_PANTALLA_MS) return;
    this.preguntandoPantalla = true;
    const v = this.vuelta;
    this.preguntar(ORDEN_LEER, (sec) => peticionModoPantalla(sec))
      .then(({ secuencia, informe }) => {
        const r = respuestaModoPantalla(informe, secuencia);
        if (v !== this.vuelta) return;
        if (r === 'xy') this.pantallaXY = true;
        else if (r === 'yt') this.pantallaXY = false;
      })
      .catch(() => {
        // (no answer in time: asked again later; a lost link is the reading loop's to handle)
      })
      .finally(() => {
        this.preguntandoPantalla = false;
        this.horaPantalla = Date.now();
      });
  }

  /**
   * Stores one period (100 samples from 0 to 4094, lib/fnirsi-real/ondas.ts) in the table the instrument's signal
   * generator plays, and reads the table back to check it. With the frequency (fijarFrecuencia, 2.5) it is all this application writes in the
   * instrument, and it takes a link with patch 4.
   */
  async enviarOnda(muestras: ArrayLike<number>): Promise<OndaEnviada> {
    if (!this.t || this.estado !== 'conectado') throw new Error('El FNIRSI no está conectado.');
    if (!this.info?.ondasAMedida)
      throw new Error(`El enlace de este FNIRSI (parche ${this.info?.parche ?? '?'}) no admite ondas a medida: hace falta el parche 4.`);
    // (2.1: the installed app's USB plugin lets the wave and the read of its table through, and nothing more)
    if (!muestrasValidas(muestras)) throw new Error(`Una onda son ${PUNTOS_ONDA} muestras enteras de 0 a 4094.`);
    if (this.enviandoOnda) throw new Error('Ya se está enviando una onda.');
    const m = Array.from(muestras);
    this.enviandoOnda = true;
    try {
      let dicho: { amplitud: number; forma: number } | null = null;
      for (let primera = 0; primera < PUNTOS_ONDA; primera += MUESTRAS_POR_PETICION) {
        const trozo = m.slice(primera, primera + MUESTRAS_POR_PETICION);
        const { secuencia, informe } = await this.preguntar(ORDEN_ONDA, (sec) => peticionOnda(sec, primera, trozo));
        const r = respuestaOnda(informe, secuencia, primera);
        if (!r || r === 'rechazada') throw new Error('El FNIRSI ha rechazado la onda: su firmware con el enlace no es el que esta versión espera.');
        if (dicho && (dicho.amplitud !== r.amplitud || dicho.forma !== r.forma))
          throw new Error('Se ha cambiado un ajuste del generador en el FNIRSI mientras se enviaba la onda. Vuelva a enviarla.');
        dicho = r;
      }
      // A link from patch 6 on with an entry of its own for what is sent only plays it while that entry is the
      // one selected: otherwise the table still holds the instrument's waveform and there is nothing to read back.
      const entrada = this.info.entradaUsb;
      if (entrada && this.info.parche >= 6 && dicho!.forma !== entrada)
        return { amplitud: dicho!.amplitud / 10, forma: dicho!.forma, sonando: false, entrada };
      // Read back: what is in the table must be what was sent, scaled by the amplitude the link reported.
      const leida: number[] = [];
      for (let desde = 0; desde < 2 * PUNTOS_ONDA; desde += 56) {
        const largo = Math.min(56, 2 * PUNTOS_ONDA - desde);
        const { secuencia, informe } = await this.preguntar(ORDEN_LEER, (sec) => peticionLeer(sec, DIR_TABLA_ONDA + desde, largo));
        const bytes = respuestaLeer(informe, secuencia, DIR_TABLA_ONDA + desde, largo);
        if (!bytes || bytes === 'rechazada') throw new Error('El FNIRSI no ha dejado leer la tabla de su generador para comprobar la onda.');
        leida.push(...bytes);
      }
      const quiere = guardadas(m, dicho!.amplitud);
      const distintas = quiere.filter((x, k) => x !== ((leida[2 * k] ?? 0) | ((leida[2 * k + 1] ?? 0) << 8))).length;
      if (distintas)
        throw new Error(
          `La tabla del generador no coincide con la onda enviada en ${distintas} de ${PUNTOS_ONDA} muestras: puede que se haya tocado un ajuste del generador entretanto. Vuelva a enviarla.`,
        );
      return { amplitud: dicho!.amplitud / 10, forma: dicho!.forma, sonando: true, entrada };
    } finally {
      this.enviandoOnda = false;
    }
  }

  /**
   * 2.4: the table the instrument's generator is playing now, as stored (100 samples of 16 bits): its own waveform
   * when one of its own is selected, what was sent when the entry that plays it is. Read with order 0x02 inside the
   * table only (the same reads as the check of enviarOnda; transporte.ts lets nothing else through). Practice 4 of
   * «Caracterizar el banco» uses it to know what each waveform's rms should be.
   */
  async leerTablaOnda(): Promise<number[]> {
    if (!this.t || this.estado !== 'conectado') throw new Error('El FNIRSI no está conectado.');
    const leida: number[] = [];
    for (let desde = 0; desde < 2 * PUNTOS_ONDA; desde += 56) {
      const largo = Math.min(56, 2 * PUNTOS_ONDA - desde);
      const { secuencia, informe } = await this.preguntar(ORDEN_LEER, (sec) => peticionLeer(sec, DIR_TABLA_ONDA + desde, largo));
      const bytes = respuestaLeer(informe, secuencia, DIR_TABLA_ONDA + desde, largo);
      if (!bytes || bytes === 'rechazada') throw new Error('El FNIRSI no ha dejado leer la tabla de su generador.');
      leida.push(...bytes);
    }
    return Array.from({ length: PUNTOS_ONDA }, (_, k) => (leida[2 * k] ?? 0) | ((leida[2 * k + 1] ?? 0) << 8));
  }

  private async cerrarCallado(): Promise<void> {
    try {
      await this.t?.cerrar();
    } catch {
      // (closing a link already gone)
    }
  }

  /** Sends a request and waits for its response, handling the events that arrive before it. */
  private async pedir(v: number, orden: number, argumento = 0): Promise<Uint8Array> {
    const t = this.t!;
    const sec = (this.secuencia = (this.secuencia + 1) & 0xff);
    await t.enviar(peticion(orden, sec, argumento));
    const hasta = Date.now() + RESPUESTA_MS;
    while (Date.now() < hasta && v === this.vuelta) {
      const r = await t.leer(ESPERA, MAXIMO);
      this.perdidos += r.perdidos;
      let respuesta: Uint8Array | null = null;
      for (const informe of partir(r.bytes)) {
        this.informes++;
        const a = respuestaA(informe, orden, sec);
        if (a) {
          if (a.estado !== 0) throw new Error('El FNIRSI ha rechazado una petición de la aplicación: su firmware con el enlace no es el que esta versión espera.');
          respuesta = informe.slice();
        } else this.atender(informe);
      }
      if (respuesta) return respuesta;
    }
    throw new Error('El FNIRSI está enchufado, pero su enlace no responde. Apáguelo, enciéndalo de nuevo y vuelva a conectar.');
  }

  /** Identifies the link and subscribes to both streams (each only flows in its own mode). */
  private async sesion(v: number): Promise<void> {
    const info = leerInfo(await this.pedir(v, ORDEN_INFO));
    if (!info) throw new Error('El dispositivo no se identifica como el enlace del FNIRSI 2C53T.');
    if (info.protocolo !== PROTOCOLO)
      throw new Error(`El enlace del FNIRSI habla la versión ${info.protocolo} de su protocolo y esta aplicación conoce la ${PROTOCOLO}: actualice la aplicación o el firmware del enlace.`);
    // (a link without the status stream refuses a mask with its bit: it is only asked for when announced; 2.5: the
    // same with the hold bit)
    await this.pedir(
      v,
      ORDEN_SUSCRIBIR,
      FLUJO_MULTIMETRO | FLUJO_OSCILOSCOPIO | (info.estadoEnFlujo ? FLUJO_ESTADO : 0) | (info.mantenerEnlace ? FLUJO_MANTENER : 0),
    );
    if (v !== this.vuelta) return;
    this.sesiones++;
    this.info = info;
    this.modo = info.modo;
    this.modoNumero = info.modoNumero;
    this.mantiene = info.mantenerEnlace;
    this.horaModo = Date.now();
    this.modoFlujo = null;
    this.conEstado = info.estadoEnFlujo;
    this.horaEstado = Date.now();
  }

  /**
   * 2.2: a link that announced the status stream and has sent none of it for a while: what its last blocks said is
   * forgotten rather than shown as current (it was asked with order 0x02 before; nothing is asked now).
   */
  private olvidarEstadoCallado(): void {
    if (!this.conEstado || this.estadoOlvidado || Date.now() - this.horaEstado <= ESTADO_CALLADO_MS) return;
    this.estadoOlvidado = true;
    this.generador = null;
    this.medidas = null;
    this.medidasCh2 = null;
    this.enMarcha = null;
    this.salidaGenerador = null;
  }

  /** The answer to a read nobody is waiting for any more (a wave table read that timed out): true when it was one. */
  private atenderLectura(informe: Uint8Array): boolean {
    return informe[0] === (ORDEN_LEER | 0x80);
  }

  /**
   * A block of the status stream: true when `informe` was one. The multimeter's extra state arrives too and is not
   * used here (the multimeter frames carry their own). 2.1: CH2's measurements are kept (`medidasCh2`).
   */
  private atenderEstado(informe: Uint8Array): boolean {
    if (informe[0] !== EVT_ESTADO) return false;
    const e = leerEstado(informe);
    if (!e) return true;
    this.horaEstado = Date.now();
    this.estadoOlvidado = false;
    if (e.bloque === ESTADO_MULTIMETRO) this.modoFlujo = 'multimetro';
    else if (e.bloque === ESTADO_MEDIDAS_CH1 || e.bloque === ESTADO_MEDIDAS_CH2) this.modoFlujo = 'osciloscopio';
    else if (e.bloque === ESTADO_GENERADOR && this.modo === 'generador') this.modoFlujo = 'generador';
    if (e.bloque === ESTADO_GENERADOR && e.bytes.length === LARGO_GENERADOR) {
      this.generador = decodificarGenerador(e.bytes);
      // (4.1: byte 0, the output; owner's note of 11-dic-2026)
      this.salidaGenerador = salidaGenerador(e.bytes);
      this.horaGenerador = Date.now();
    }
    else if (e.bloque === ESTADO_MEDIDAS_CH1 && e.bytes.length === LARGO_MEDIDAS + 1) {
      this.medidas = decodificarMedidas(e.bytes);
      const marcha = e.bytes[LARGO_MEDIDAS];
      this.enMarcha = marcha === 1 ? true : marcha === 0 ? false : null;
    } else if (e.bloque === ESTADO_MEDIDAS_CH2 && e.bytes.length >= LARGO_MEDIDAS) {
      this.medidasCh2 = decodificarMedidas(e.bytes);
    }
    return true;
  }

  /**
   * 2.5: the mode byte, with the link held: the mode is followed here. A change forgets what belonged to the mode
   * left (a half-received record; the stream's mode, until its blocks say again). 3.1: and the multimeter's last
   * frame, whatever the change: it was the state before it (a key must never be decided from it; nor is it shown as
   * the current reading). The time of that frame stays, so «newer than» keeps working.
   */
  private ponerModo(n: number): void {
    if (!this.mantiene || n === this.modoNumero) return;
    this.modoNumero = n;
    this.multimetro = null;
    const m = modoDe(n);
    if (m !== this.modo) {
      this.modo = m;
      this.ensamblador.reiniciar();
      if (this.modoFlujo !== m) this.modoFlujo = null;
    }
  }

  /** 2.5: with the link held, the identification is asked twice a second for its mode byte. */
  private preguntarModo(): void {
    if (!this.mantiene || this.preguntandoModo || Date.now() - this.horaModo < PREGUNTA_MODO_MS) return;
    this.preguntandoModo = true;
    const v = this.vuelta;
    this.preguntar(ORDEN_INFO, (sec) => peticion(ORDEN_INFO, sec))
      .then(({ informe }) => {
        const i = leerInfo(informe);
        if (i && v === this.vuelta) this.ponerModo(i.modoNumero);
      })
      .catch(() => {
        // (no answer in time: the next one is asked; a lost link is the reading loop's to handle)
      })
      .finally(() => {
        this.preguntandoModo = false;
        this.horaModo = Date.now();
      });
  }

  /** One report of the stream. */
  private atender(informe: Uint8Array, nuevas?: [Traza | null, Traza | null]): void {
    if (this.atenderEsperada(informe) || this.atenderLectura(informe) || this.atenderEstado(informe)) return;
    // (2.5: every multimeter event carries the mode byte at [21])
    if (informe[0] === EVT_MULTIMETRO && (informe[3] ?? 0) >= 14) this.ponerModo(informe[21] ?? 0);
    if (esTramaMultimetro(informe)) {
      try {
        this.multimetro = decodificarMultimetro(informe);
        this.horaMultimetro = Date.now();
      } catch {
        // (not a display frame after all: wait for the next)
      }
      return;
    }
    const traza = this.ensamblador.recibir(informe);
    if (traza && nuevas) nuevas[traza.canal] = traza;
  }

  private async bucle(v: number): Promise<void> {
    const t = this.t!;
    let ultima = Date.now();
    while (v === this.vuelta) {
      let bytes: Uint8Array;
      try {
        const r = await t.leer(ESPERA, MAXIMO);
        bytes = r.bytes;
        this.perdidos += r.perdidos;
      } catch (e) {
        if (v !== this.vuelta) return;
        if (!(await this.reconectar(v, texto(e, 'Se ha perdido la conexión con el FNIRSI.')))) return;
        ultima = Date.now();
        continue;
      }
      if (v !== this.vuelta) return;
      this.caducarEsperadas();
      this.preguntarModo();
      const nuevas: [Traza | null, Traza | null] = [null, null];
      const antes = this.horaMultimetro;
      for (const informe of partir(bytes)) {
        this.informes++;
        this.atender(informe, nuevas);
      }
      if (nuevas[0] || nuevas[1]) {
        // a channel that sends nothing in this batch keeps its last trace only while it is still on
        const activo = (nuevas[0] ?? nuevas[1])!.ajustes.canales;
        this.trazas = [nuevas[0] ?? (activo[0].activo ? this.trazas[0] : null), nuevas[1] ?? (activo[1].activo ? this.trazas[1] : null)];
        this.horaTraza = Date.now();
        // (4.1: records arrive: the display is in Y-T, whatever a read said before)
        if (this.pantallaXY !== null) this.pantallaXY = null;
      }
      const ahora = Date.now();
      if (nuevas[0] || nuevas[1] || this.horaMultimetro !== antes) {
        ultima = ahora;
        if (this.mensaje) this.mensaje = '';
      } else if (ahora - ultima > SIN_MEDIDAS_MS) {
        const m =
          this.modo === 'generador'
            ? 'El FNIRSI está en el generador de señales: ahí no hay medidas que leer. Páselo a multímetro u osciloscopio.'
            : this.modo === 'eleccion'
              ? 'El FNIRSI está en la pantalla donde se elige el modo; el enlace sigue conectado. Elija multímetro u osciloscopio.'
              : this.modo === 'panel'
                ? 'El osciloscopio del FNIRSI tiene un panel o su menú abierto y no envía trazas; el enlace sigue conectado. MENU lo cierra.'
                : this.mantiene && this.modo === 'otro'
                  ? `El FNIRSI está en el modo ${this.modoNumero ?? '?'}, en el que el enlace no envía medidas; sigue conectado.`
                  : this.modo === 'osciloscopio'
              ? this.enMarcha === false
                ? 'El osciloscopio del FNIRSI está en STOP: no envía trazas hasta que vuelva a RUN.'
                : this.pantallaXY === true
                  ? TEXTO_XY
                  : this.conEstado
                  ? 'El FNIRSI no envía trazas: compruebe que el osciloscopio está en RUN.'
                  : 'El FNIRSI no envía trazas: compruebe que el osciloscopio está en RUN (su RUN/STOP solo llega con el flujo de estado del enlace, parche 3).'
              : 'El FNIRSI no envía lecturas: compruebe que está en multímetro u osciloscopio.';
        if (this.mensaje !== m) this.mensaje = m;
        // (4.1: in the oscilloscope, in RUN by the status stream, and no record: is the display in X-Y? Without the
        // stream RUN is not known and nothing is read, as before)
        if (this.modo === 'osciloscopio' && this.enMarcha === true) this.comprobarPantalla();
      }
      this.olvidarEstadoCallado();
    }
  }

  /** The link went away: waits for it to come back (a change of mode). False: it did not, and the loop must end. */
  private async reconectar(v: number, motivo: string): Promise<boolean> {
    const t = this.t!;
    this.estado = 'reconectando';
    // (2.5: a held link does not leave the bus at a change of mode; patch 7 still leaves it under a panel)
    this.mensaje = !this.mantiene
      ? 'El FNIRSI ha dejado el USB un momento (lo hace cada vez que cambia de modo). Esperando a que vuelva…'
      : (this.info?.parche ?? 0) < PARCHE_MANTIENE_PANELES
        ? 'El FNIRSI ha dejado el USB (con el parche 7 del enlace lo hace al abrir un panel o el menú del osciloscopio). Esperando a que vuelva…'
        : 'El FNIRSI ha dejado el USB (aun con el enlace mantenido lo deja al entrar en Ajustes o en «USB Sharing»). Esperando a que vuelva…';
    this.mantiene = false;
    this.olvidar();
    const hasta = Date.now() + RECONEXION_MS;
    let ultimo = motivo;
    while (v === this.vuelta && Date.now() < hasta) {
      await this.cerrarCallado();
      await pausa(PAUSA_RECONEXION);
      if (v !== this.vuelta) return false;
      try {
        this.nombre = await t.abrir();
        await this.sesion(v);
        if (v !== this.vuelta) return false;
        this.estado = 'conectado';
        this.mensaje = '';
        return true;
      } catch (e) {
        ultimo = texto(e, motivo);
      }
    }
    if (v !== this.vuelta) return false;
    this.vuelta++;
    this.estado = 'error';
    this.mensaje = `${ultimo} Las últimas medidas ya no valen: conecte de nuevo cuando el FNIRSI esté enchufado y en multímetro u osciloscopio.`;
    await this.cerrarCallado();
    return false;
  }
}

export const fnirsiReal = new ConexionFnirsi();
