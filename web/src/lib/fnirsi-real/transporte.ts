// How the reports of the real FNIRSI's link reach the page, by platform. Every transport only moves raw 64-byte
// reports; protocolo.ts, multimetro.ts and osciloscopio.ts decode them. Which one is used (the same choice as the
// real Brymen's, lib/brymen-real/transporte.ts):
//   - a fake one, when a test installed `window.__epaFnirsiFalso` before the page loaded (never in normal use);
//   - the app's native plugin (src-tauri/plugins/fnirsi) inside the app: hidapi on Windows/macOS, android.hardware.usb
//     on Android (WKWebView and the Android WebView have no WebHID, so it cannot be done in the page);
//   - WebHID in a desktop browser that has it (Chrome, Edge);
//   - none: the feature is hidden.

import {
  ESTADO_GENERADOR,
  ESTADO_MEDIDAS_CH1,
  ESTADO_MEDIDAS_CH2,
  ESTADO_MULTIMETRO,
  EVT_ESTADO,
  EVT_MULTIMETRO,
  EVT_OSC_CABECERA,
  EVT_OSC_DATOS,
  FLUJO_ESTADO,
  FLUJO_MANTENER,
  FLUJO_MULTIMETRO,
  FLUJO_OSCILOSCOPIO,
  FRECUENCIA_MAXIMA,
  FRECUENCIA_MINIMA,
  INFORME,
  ORDEN_FRECUENCIA,
  ORDEN_INFO,
  ORDEN_LEER,
  ORDEN_ONDA,
  ORDEN_SUSCRIBIR,
  ORDEN_TECLA,
  DIR_MODO_PANTALLA,
  PARCHE_MANTIENE_PANELES,
  RECHAZO_NATIVO,
  permitidaEnLaAplicacion,
  PID_ENLACE,
  PRODUCTO_ENLACE,
  PROTOCOLO,
  VID_ENLACE,
  u32,
} from './protocolo.ts';
import { FirmwareTeclas, type AparatoTeclas, type OpcionesTeclasSimuladas } from './teclas-simuladas.ts';

export interface Recibido {
  /** Whole reports, 64 bytes each, oldest first. */
  bytes: Uint8Array;
  /** Reports dropped since the last read because nobody asked in time. */
  perdidos: number;
}

export interface TransporteFnirsi {
  readonly tipo: 'nativo' | 'webhid' | 'falso';
  /** Opens the link (asking the user to pick it or allow it where the system does); its name. */
  abrir(): Promise<string>;
  /** Sends one request (a 64-byte report). */
  enviar(informe: Uint8Array): Promise<void>;
  /** The reports received since the last call (at most `maximo`), waiting at most `espera` ms for the first. */
  leer(espera: number, maximo: number): Promise<Recibido>;
  cerrar(): Promise<void>;
}

/** What a test installs to stand in for the instrument (tests/fnirsi-real-*.spec.ts). */
export interface EnlaceFalso {
  /** Error to throw on opening (a sentence), or nothing. */
  errorAbrir?: string;
  /** The instrument's mode in the identification response (1 multimeter, 2 oscilloscope, 3 generator). */
  modo?: number;
  /** Protocol version in the identification response (default: the one the app knows). */
  protocolo?: number;
  /**
   * Patch of the link (default 2). From 3 on it has the status stream: it announces it, accepts its bit in the
   * subscription and, once subscribed, sends every 100 ms one of the blocks of its mode, taken from `memoria`
   * (a block that is not there goes as zeros).
   */
  parche?: number;
  /** A link that announces the status stream and never sends it (a fault the connection must get around). */
  estadoMudo?: boolean;
  /** Event reports to hand out, in order, a few per read. */
  eventos?: number[][];
  /** Starts over when `eventos` runs out. */
  repetir?: boolean;
  /** Set: the link has gone (the next read or request throws this sentence). */
  desenchufado?: string;
  /** Number of times the link was opened and the subscription masks received (the test reads them). */
  aperturas?: number;
  suscripciones?: number[];
  /** The instrument's memory a read request finds, by address (hex text, as JSON keys are); any other is refused. */
  memoria?: Record<string, number[]>;
  /** Addresses read so far (the test reads them). */
  lecturas?: number[];
  /**
   * 1.4.3: behaves as the installed app's USB plugin does (src-tauri/plugins/fnirsi, informe_de): its type is
   * 'nativo' and any request the plugin does not let through fails with the plugin's sentence. 2.1: it lets through
   * the identification, the subscription, the custom wave and a read only of the wave table (permitidaEnLaAplicacion).
   */
  comoNativo?: boolean;
  /**
   * From patch 4 on the link stores waveforms: the generator's table as it stands (100 samples, scaled with the
   * amplitude in `memoria` at 20000f50, byte 9; 30 when it is not there) and the requests received, as
   * [position, samples] (the test reads both).
   */
  tabla?: number[];
  ondas?: [number, number][];
  /** A link that answers the waveform requests and stores something else (a fault the app must notice). */
  ondaEstropeada?: boolean;
  /**
   * From patch 5 on: the index of the entry the link's image added to the instrument's menu for what is sent (it
   * announces five added entries with it). With patch 6, a waveform sent while another one is selected (`memoria`
   * at 20000f50, byte 1) goes to `tablaUsb` only and `tabla` is left alone.
   */
  entradaUsb?: number;
  tablaUsb?: number[];
  /**
   * 2.5: from patch 7 on the link has the generator's frequency (order 0x05) and the hold bit of the subscription.
   * The frequencies asked for, in order (the test reads them), and whether the generator's output is on (default
   * true). Patch 7 on, the fake also leaves the bus as the real one does (only emulated): the test changes `modo` and
   * a session without the hold bit is lost when it is not 1, 2 or 3 (and cannot be opened again until it is); with the
   * bit, modes 0 and 5 keep it, and 9 too from patch 8. Meter events only flow in mode 1 and scope ones in mode 2.
   */
  frecuencias?: number[];
  salidaGenerador?: boolean;
  /**
   * 3.1: patch 9 built with `--key-orders`: bit 7 of the capabilities and the KEY order (0x06) answered as the image
   * does (teclas-simuladas.ts; from the owner's note, not a capture). Without it a KEY request is an unknown order.
   */
  ordenesTecla?: boolean;
  /** 3.1: bits 5 and 6 of the capabilities (the image changes two screens). */
  pantallasImagen?: boolean;
  /**
   * 3.1: the multimeter's state the keys act on; every multimeter event goes out with it ([20] its function word,
   * [21] the mode, [24+5] entry, [24+6] function, [24+20] HOLD, [24+21] PRM, and [24+16] 0 with PRM, as the owner saw).
   * Absent: the events go as scripted.
   */
  multimetro?: { entrada: number; funcion: number; hold?: boolean; prm?: boolean };
  /** 3.1: the simulated image's conditions: a physical key held, busy, the looks. */
  teclas?: OpcionesTeclasSimuladas;
  /** 3.1: the key codes received in valid KEY requests, 0 included (the test reads them). */
  teclasRecibidas?: number[];
  /**
   * 3.1: a change of mode by a key makes the link leave the bus and come back (note §6, time not measured): how long
   * it stays away (ms; default 1200; -1: it does not come back).
   */
  reenumeracionMs?: number;
  /**
   * 3.1 (safety review): with the link held (the session asked for it, patch 7 on) a change of mode by a key keeps the
   * bus, as a change by hand does. Whether the real link leaves the bus then was not checked: the tests run both.
   */
  teclasMantienenBus?: boolean;
  /**
   * 3.1 (safety review): the multimeter's events arrive late: each one shows the instrument (mode byte, entry,
   * function, HOLD, PRM) as it was this many ms before (default 0). The identification and the KEY answers say the
   * instrument as it is.
   */
  retrasoTramasMs?: number;
  /**
   * 4.1 (owner's note of 11-dic-2026): the image built with `--key-watch`: an identification of 48 bytes with bit 0 of
   * [52], KEY answers of 46 bytes with the keys counted and the keyboard's lock (teclas-simuladas.ts). With
   * `generadorApagadoAlArrancar`, bit 1 of [52] (the generator's output is then whatever `salidaGenerador` says: the
   * test starts it at false). `segundaLista`: bit 2 of [47] (the blue key held in the generator is accepted).
   */
  vigilanciaTeclas?: boolean;
  generadorApagadoAlArrancar?: boolean;
  segundaLista?: boolean;
  /**
   * 4.1: the oscilloscope's display in X-Y (the byte 0x2000012C at 1): no record is handed over (the owner's unit,
   * 11-dic-2026), and a read of that byte says so. Absent or false: Y-T.
   */
  pantallaXY?: boolean;
}

/** 3.1: the multimeter's function word ([20] of its events) for each function of the state ([24+6]). */
const PALABRA_FUNCION: Record<number, number> = { 0: 0x14, 1: 0x0c, 2: 0x0d, 3: 0x17, 4: 0x0e, 5: 0x0b, 6: 0x0a, 7: 0x12, 8: 0x11, 9: 0x16, 10: 0x10, 11: 0x15 };

declare global {
  interface Window {
    __epaFnirsiFalso?: EnlaceFalso;
  }
}

const PERDIDO = 'Se ha perdido la conexión con el FNIRSI: ¿ha cambiado de modo, se ha apagado o se ha desenchufado?';

/** 3.1: the sentence the WebHID transport refuses a key order the filters do not let through with (4.1: two uses more). */
export const TECLA_FUERA =
  'La aplicación solo envía al FNIRSI las órdenes de tecla de cambio de modo, de tensión del multímetro, de quitar HOLD y de arrancar la salida del generador, y el bloqueo de su teclado.';

/** 2.5: the sentence the WebHID transport refuses a frequency outside 1 to 50000 Hz with. */
export const FRECUENCIA_FUERA = 'El generador del FNIRSI admite de 1 a 50 000 Hz, en hercios enteros.';

function enTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

// ------------------------------------------------------------------ native (the app)

class Nativo implements TransporteFnirsi {
  readonly tipo = 'nativo' as const;
  private async invocar<T>(orden: string, args?: Record<string, unknown>): Promise<T> {
    const { invoke } = await import('@tauri-apps/api/core');
    try {
      return await invoke<T>(`plugin:fnirsi|${orden}`, args);
    } catch (e) {
      throw new Error(typeof e === 'string' ? e : e instanceof Error ? e.message : 'El FNIRSI no respondió.');
    }
  }
  async abrir(): Promise<string> {
    return (await this.invocar<{ nombre: string }>('abrir')).nombre;
  }
  async enviar(informe: Uint8Array): Promise<void> {
    await this.invocar('enviar', { bytes: Array.from(informe) });
  }
  async leer(espera: number, maximo: number): Promise<Recibido> {
    const r = await this.invocar<{ bytes: number[]; perdidos?: number }>('leer', { espera: Math.round(espera), maximo: Math.round(maximo) });
    return { bytes: Uint8Array.from(r.bytes ?? []), perdidos: r.perdidos ?? 0 };
  }
  async cerrar(): Promise<void> {
    await this.invocar('cerrar');
  }
}

// ------------------------------------------------------------------ WebHID (desktop Chrome, Edge)

interface DispositivoHid {
  opened: boolean;
  productName: string;
  vendorId: number;
  productId: number;
  open(): Promise<void>;
  close(): Promise<void>;
  sendReport(id: number, datos: BufferSource): Promise<void>;
  addEventListener(tipo: 'inputreport', f: (e: { data: DataView }) => void): void;
  removeEventListener(tipo: 'inputreport', f: (e: { data: DataView }) => void): void;
}
interface Hid {
  getDevices(): Promise<DispositivoHid[]>;
  requestDevice(o: { filters: { vendorId: number; productId: number }[] }): Promise<DispositivoHid[]>;
  addEventListener(tipo: 'disconnect', f: (e: { device: DispositivoHid }) => void): void;
  removeEventListener(tipo: 'disconnect', f: (e: { device: DispositivoHid }) => void): void;
}

function hid(): Hid | null {
  const n = typeof navigator !== 'undefined' ? (navigator as unknown as { hid?: Hid }).hid : undefined;
  return n ?? null;
}

/** Reports kept for the page between reads; a full queue is emptied whole (as the native side does). */
const COLA_MAXIMA = 4096;

/** 2.2: the sentence the WebHID transport refuses a memory read outside the generator's wave table with (4.1: and the display mode's byte). */
export const LECTURA_FUERA_DE_TABLA =
  'La aplicación solo lee del FNIRSI la tabla de su generador, para comprobar una onda enviada, y el modo de pantalla de su osciloscopio.';

export class WebHid implements TransporteFnirsi {
  readonly tipo = 'webhid' as const;
  private d: DispositivoHid | null = null;
  private cola: Uint8Array[] = [];
  private perdidos = 0;
  private avisar: (() => void) | null = null;
  private perdido = false;
  private alRecibir = (e: { data: DataView }) => {
    if (e.data.byteLength !== INFORME) return;
    if (this.cola.length >= COLA_MAXIMA) {
      this.perdidos += this.cola.length;
      this.cola = [];
    }
    this.cola.push(new Uint8Array(e.data.buffer.slice(e.data.byteOffset, e.data.byteOffset + INFORME)));
    this.avisar?.();
  };
  private alQuitar = (e: { device: DispositivoHid }) => {
    if (e.device === this.d) {
      this.perdido = true;
      this.avisar?.();
    }
  };
  private esEnlace(d: DispositivoHid): boolean {
    return d.vendorId === VID_ENLACE && d.productId === PID_ENLACE && d.productName.trim() === PRODUCTO_ENLACE;
  }
  async abrir(): Promise<string> {
    const h = hid()!;
    await this.cerrar();
    // a link the user already allowed (it comes back by itself after a change of mode) needs no new choice
    let d = (await h.getDevices()).find((x) => this.esEnlace(x));
    if (!d) {
      let elegido: DispositivoHid | undefined;
      try {
        [elegido] = await h.requestDevice({ filters: [{ vendorId: VID_ENLACE, productId: PID_ENLACE }] });
      } catch {
        // (the browser only shows its chooser after a click: a reconnection by itself cannot open it)
        throw new Error('El navegador necesita que elija el FNIRSI: pulse «Conectar el FNIRSI real».');
      }
      if (!elegido) throw new Error('No se ha elegido el FNIRSI.');
      // (1209:0001 is a shared test id: the name tells the link from anything else)
      if (!this.esEnlace(elegido)) throw new Error('El dispositivo elegido no es el enlace del FNIRSI 2C53T («2C53T stock-link»).');
      d = elegido;
    }
    if (!d.opened) await d.open();
    d.addEventListener('inputreport', this.alRecibir);
    h.addEventListener('disconnect', this.alQuitar);
    this.d = d;
    this.perdido = false;
    this.cola = [];
    this.perdidos = 0;
    return d.productName || PRODUCTO_ENLACE;
  }
  async enviar(informe: Uint8Array): Promise<void> {
    // 2.2 (owner, 26-11): a memory read (0x02) only inside the generator's wave table, 1 to 56 bytes from 0x20000F5A
    // to 0x20000F5A + 200 (4.1: or one byte at 0x2000012C): the same rule as the installed app's plugin filter
    // (src-tauri/plugins/fnirsi/src/lib.rs `permitida`, mirrored in protocolo.ts permitidaEnLaAplicacion). Refused
    // before it reaches the device.
    // 2.5 (owner, 3-dic): the generator's frequency (0x05) only with 1 to 50000 Hz, the same rule as the plugin's.
    // 3.1 (owner, 4-dic): a key order (0x06) only with one of the codes and its signature (4.1: or the lock).
    // 4.1 (review of the filters, I10): the whole filter, for EVERY order (any other order, a wave outside its table,
    // more than 64 bytes: refused here as the plugin refuses them), with the sentence of its kind.
    if (!permitidaEnLaAplicacion(informe)) {
      const orden = informe[0];
      throw new Error(orden === ORDEN_LEER ? LECTURA_FUERA_DE_TABLA : orden === ORDEN_FRECUENCIA ? FRECUENCIA_FUERA : orden === ORDEN_TECLA ? TECLA_FUERA : RECHAZO_NATIVO);
    }
    const d = this.d;
    if (!d || this.perdido) throw new Error(PERDIDO);
    try {
      await d.sendReport(0, informe.slice());
    } catch {
      throw new Error(PERDIDO);
    }
  }
  async leer(espera: number, maximo: number): Promise<Recibido> {
    if (!this.d) throw new Error('El FNIRSI no está abierto.');
    if (!this.cola.length && !this.perdido && espera > 0) {
      await new Promise<void>((r) => {
        const t = setTimeout(r, espera);
        this.avisar = () => {
          clearTimeout(t);
          r();
        };
      });
      this.avisar = null;
    }
    if (!this.cola.length && this.perdido) throw new Error(PERDIDO);
    const tomados = this.cola.splice(0, Math.max(1, maximo));
    const bytes = new Uint8Array(tomados.length * INFORME);
    tomados.forEach((r, k) => bytes.set(r, k * INFORME));
    const perdidos = this.perdidos;
    this.perdidos = 0;
    return { bytes, perdidos };
  }
  async cerrar(): Promise<void> {
    const d = this.d;
    this.d = null;
    hid()?.removeEventListener('disconnect', this.alQuitar);
    if (!d) return;
    d.removeEventListener('inputreport', this.alRecibir);
    try {
      await d.close();
    } catch {
      // (already gone)
    }
  }
}

// ------------------------------------------------------------------ the fake link (tests)

/** The fake link: answers the requests as the real one does and hands out the scripted events. */
export class Falso implements TransporteFnirsi {
  get tipo(): 'nativo' | 'falso' {
    return this.c.comoNativo ? 'nativo' : 'falso';
  }
  private pendientes: Uint8Array[] = [];
  private k = 0;
  private flujo = 0;
  private turno = 0;
  private horaEstado = 0;
  private secuenciaEstado = 0;
  /** 2.5: the mode the bus was last seen in (patch 7 on: a change the session does not hold loses it). */
  private modoBus = 0;
  /** 3.1: the simulated image's key orders (the instrument keeps them across sessions), and when the bus is back. */
  private firmware: FirmwareTeclas | null = null;
  private vuelveEn = 0;
  constructor(private c: EnlaceFalso) {}
  /** 3.1: the KEY order of the image, on `c.modo` and `c.multimetro` (public for the tests: its log, a key by hand). */
  teclas(): FirmwareTeclas {
    if (this.firmware) return this.firmware;
    const c = this.c;
    const m = () => (c.multimetro ??= { entrada: 0, funcion: 0 });
    const aparato: AparatoTeclas = {
      get modo() {
        return c.modo ?? 1;
      },
      set modo(v) {
        c.modo = v;
      },
      get entrada() {
        return m().entrada;
      },
      set entrada(v) {
        m().entrada = v;
      },
      get funcion() {
        return m().funcion;
      },
      set funcion(v) {
        m().funcion = v;
      },
      get hold() {
        return !!m().hold;
      },
      set hold(v) {
        m().hold = v;
      },
      get prm() {
        return !!m().prm;
      },
      set prm(v) {
        m().prm = v;
      },
      // (4.1: the generator's output, the blue key held turns it on and off; the status block's byte 0 says it)
      get salida() {
        return c.salidaGenerador !== false;
      },
      set salida(v) {
        c.salidaGenerador = v;
        const g = ((c.memoria ??= {})['20000f50'] ??= Array.from({ length: 10 }, () => 0));
        g[0] = v ? 1 : 0;
      },
    };
    const f = new FirmwareTeclas(aparato, () => Date.now(), { ...c.teclas, vigilancia: !!c.vigilanciaTeclas, segundaLista: !!c.segundaLista });
    // (the bus goes, as the owner's note says; and comes back after `reenumeracionMs`; or, as an option, a held link
    // keeps it: not checked on the unit)
    f.alCambiarModo = (modo) => {
      if (c.teclasMantienenBus && this.flujo & FLUJO_MANTENER && this.conParche7) {
        this.modoBus = modo;
        return;
      }
      this.flujo = 0;
      this.perdida = true;
      const ms = c.reenumeracionMs ?? 1200;
      this.vuelveEn = ms < 0 ? Infinity : Date.now() + ms;
    };
    return (this.firmware = f);
  }
  /** 3.1: the instrument as the multimeter's events show it (`retrasoTramasMs` ago), and its recent history. */
  private fotos: { t: number; modo: number; m: EnlaceFalso['multimetro'] }[] = [];
  private vistaTramas(ahora: number): { modo: number; m: EnlaceFalso['multimetro'] } | null {
    const retraso = this.c.retrasoTramasMs ?? 0;
    const viva = { modo: this.c.modo ?? 1, m: this.c.multimetro ? { ...this.c.multimetro } : undefined };
    if (retraso <= 0) return viva;
    this.fotos.push({ t: ahora, ...viva });
    // (kept: what the delay can still reach, and the last one older than it)
    while (this.fotos.length > 1 && this.fotos[1]!.t <= ahora - retraso) this.fotos.shift();
    const f = this.fotos[0]!;
    return f.t <= ahora - retraso ? { modo: f.modo, m: f.m } : null;
  }
  /** 3.1: a multimeter event with the state the keys act on (as the events show it). */
  private conMultimetro(e: Uint8Array, vista: { modo: number; m: EnlaceFalso['multimetro'] }): Uint8Array {
    const m = vista.m;
    if (!m || e[0] !== EVT_MULTIMETRO) return e;
    e[20] = PALABRA_FUNCION[m.funcion] ?? e[20]!;
    e[21] = vista.modo;
    e[24 + 5] = m.entrada;
    e[24 + 6] = m.funcion;
    e[24 + 20] = m.hold ? 1 : 0;
    e[24 + 21] = m.prm ? 1 : 0;
    if (m.prm && e[24 + 16] === 1) e[24 + 16] = 0;
    return e;
  }
  /** 2.5: patch 7 on (frequency, hold bit, and the bus left as the real link leaves it). */
  private get conParche7(): boolean {
    return (this.c.parche ?? 2) >= 7;
  }
  /** 2.5: the link is on the bus in `modo` with this session's mask. */
  private enBus(modo: number): boolean {
    if (modo >= 1 && modo <= 3) return true;
    if (!(this.flujo & FLUJO_MANTENER)) return false;
    return modo === 0 || modo === 5 || (modo === 9 && (this.c.parche ?? 2) >= PARCHE_MANTIENE_PANELES);
  }
  /** 2.5: patch 7 on, the session is lost when the mode left the bus (throws as a lost link does). */
  private comprobarBus(): void {
    if (!this.conParche7) return;
    const modo = this.c.modo ?? 1;
    if (modo === this.modoBus) return;
    if (this.enBus(modo)) {
      this.modoBus = modo;
      return;
    }
    // (the link has left the bus: the session ends, and a new one is not opened until it is back)
    this.flujo = 0;
    this.perdida = true;
    throw new Error(PERDIDO);
  }
  private perdida = false;
  private get conEstado(): boolean {
    return (this.c.parche ?? 2) >= 3;
  }
  /** 3.1: patch 9 built with the key orders. */
  private get conTeclas(): boolean {
    return !!this.c.ordenesTecla && (this.c.parche ?? 2) >= 9;
  }
  private get conOndas(): boolean {
    return (this.c.parche ?? 2) >= 4;
  }
  private bloque(direccion: number, largo: number): number[] {
    const b = this.c.memoria?.[direccion.toString(16)] ?? [];
    return Array.from({ length: largo }, (_, k) => b[k] ?? 0);
  }
  /** The next status event of the instrument's mode, as the real link builds it; null in a mode without any. */
  private estado(): Uint8Array | null {
    const modo = this.c.modo ?? 1;
    const bloques = modo === 1 ? [ESTADO_MULTIMETRO] : modo === 2 ? [ESTADO_GENERADOR, ESTADO_MEDIDAS_CH1, ESTADO_MEDIDAS_CH2] : modo === 3 ? [ESTADO_GENERADOR] : [];
    if (!bloques.length) return null;
    const bloque = bloques[this.turno++ % bloques.length]!;
    const carga =
      bloque === ESTADO_GENERADOR
        ? // (4.1: byte 0 is the output, on or off: the owner's note of 11-dic-2026)
          this.bloque(0x20000f50, 10).map((x, k) => (k === 0 ? (this.c.salidaGenerador === false ? 0 : 1) : x))
        : bloque === ESTADO_MULTIMETRO
          ? this.bloque(0x20001048, 16)
          : [...this.bloque(bloque === ESTADO_MEDIDAS_CH1 ? 0x20000208 : 0x20000238, 48), this.bloque(0x200000f8, 56)[46]!];
    const r = new Uint8Array(INFORME);
    r[0] = EVT_ESTADO;
    r[1] = this.secuenciaEstado = (this.secuenciaEstado + 1) & 0xff;
    r[2] = bloque;
    r[3] = carga.length;
    r.set(carga, 8);
    return r;
  }
  async abrir(): Promise<string> {
    if (this.c.errorAbrir) throw new Error(this.c.errorAbrir);
    // (2.5: patch 7 on, a link off the bus is not there to open: a new session holds nothing yet)
    if (this.conParche7 && !((this.c.modo ?? 1) >= 1 && (this.c.modo ?? 1) <= 3)) throw new Error('No se encuentra el FNIRSI en el USB.');
    // (3.1: after a change of mode by a key, not before the bus is back)
    if (Date.now() < this.vuelveEn) throw new Error('No se encuentra el FNIRSI en el USB.');
    this.c.aperturas = (this.c.aperturas ?? 0) + 1;
    this.pendientes = [];
    this.flujo = 0;
    this.modoBus = this.c.modo ?? 1;
    this.perdida = false;
    return `${PRODUCTO_ENLACE} (simulado para pruebas)`;
  }
  async enviar(informe: Uint8Array): Promise<void> {
    if (this.c.desenchufado) throw new Error(this.c.desenchufado);
    if (this.perdida) throw new Error(PERDIDO);
    this.comprobarBus();
    // (2.1: the installed app's plugin filter, the same rule: lib/fnirsi-real/protocolo.ts permitidaEnLaAplicacion)
    if (this.c.comoNativo && !permitidaEnLaAplicacion(informe)) throw new Error(RECHAZO_NATIVO);
    const r = new Uint8Array(INFORME);
    r[0] = (informe[0] ?? 0) | 0x80;
    r[1] = informe[1] ?? 0;
    if (informe[0] === ORDEN_INFO) {
      // (4.1: an image with `--key-watch` or `--generator-off-at-start` answers 48 bytes)
      const nueva = this.conTeclas && (this.c.vigilanciaTeclas || this.c.generadorApagadoAlArrancar);
      r[3] = nueva ? 48 : this.c.entradaUsb ? 44 : this.conEstado ? 40 : 36;
      if (nueva) {
        r[47] = this.c.segundaLista ? 0x04 : 0;
        r[52] = (this.c.vigilanciaTeclas ? 0x01 : 0) | (this.c.generadorApagadoAlArrancar ? 0x02 : 0);
        r[54] = 0x00;
        r[55] = 0x04;
      }
      if (this.c.entradaUsb) {
        r[45] = 5;
        r[46] = this.c.entradaUsb;
      }
      r.set(Array.from('2C53LINK', (ch) => ch.charCodeAt(0)), 8);
      r[16] = this.c.protocolo ?? PROTOCOLO;
      r[17] = this.c.parche ?? 2;
      r[18] = this.c.modo ?? 1;
      r[19] = this.flujo;
      if (this.conEstado)
        r[44] = (this.conOndas ? 0x03 : 0x01) | (this.conParche7 ? 0x18 : 0) | (this.conTeclas ? 0x80 : 0) | (this.c.pantallasImagen ? 0x60 : 0);
    } else if (informe[0] === ORDEN_SUSCRIBIR) {
      const mascara = informe[2] ?? 0;
      (this.c.suscripciones ??= []).push(mascara);
      // (a mask with a stream the link does not have is refused, and the subscription stays as it was)
      if (mascara & ~(FLUJO_MULTIMETRO | FLUJO_OSCILOSCOPIO | (this.conEstado ? FLUJO_ESTADO : 0) | (this.conParche7 ? FLUJO_MANTENER : 0))) r[2] = 3;
      else this.flujo = mascara;
    } else if (informe[0] === ORDEN_ONDA && this.conOndas) {
      const primera = u32(informe, 4);
      const n = informe[2] ?? 0;
      r.set(informe.subarray(4, 8), 4);
      if (n < 1 || n > 28) r[2] = 3;
      else if (primera >= 100 || n > 100 - primera) r[2] = 2;
      else {
        const amplitud = Math.min(this.c.memoria?.['20000f50']?.[9] ?? 30, 30);
        const tabla = (this.c.tabla ??= Array.from({ length: 100 }, () => 20));
        const forma = this.c.memoria?.['20000f50']?.[1] ?? 1;
        const suena = !(this.c.entradaUsb && (this.c.parche ?? 2) >= 6 && forma !== this.c.entradaUsb);
        for (let k = 0; k < n; k++) {
          const x = Math.min((informe[8 + 2 * k] ?? 0) | ((informe[9 + 2 * k] ?? 0) << 8), 4094);
          if (this.c.entradaUsb) (this.c.tablaUsb ??= Array.from({ length: 100 }, () => 0))[primera + k] = x;
          if (suena) tabla[primera + k] = Math.floor((x * amplitud) / 33) + 20 + (this.c.ondaEstropeada && primera + k === 50 ? 1 : 0);
        }
        (this.c.ondas ??= []).push([primera, n]);
        r[3] = 2;
        r[8] = amplitud;
        r[9] = this.c.memoria?.['20000f50']?.[1] ?? 1;
      }
    } else if (informe[0] === ORDEN_TECLA && this.conTeclas) {
      // (3.1: the image's KEY order; a valid request's code is noted for the test)
      const f = this.teclas();
      f.opciones = { ...this.c.teclas, vigilancia: !!this.c.vigilanciaTeclas, segundaLista: !!this.c.segundaLista };
      const antes = f.recibidas.length;
      const respuesta = f.peticion(informe);
      if (f.recibidas.length > antes) (this.c.teclasRecibidas ??= []).push(informe[2] ?? 0);
      this.pendientes.push(respuesta);
      return;
    } else if (informe[0] === ORDEN_FRECUENCIA && this.conParche7) {
      // (2.5: as the link does: the timer's divider and period for those hertz, stock's own from 2 Hz up; at 1 Hz
      // stock's divider does not fit the register's 16 bits and the link halves it and doubles the period)
      const hz = u32(informe, 4);
      r.set(informe.subarray(4, 8), 4);
      (this.c.frecuencias ??= []).push(hz);
      if (hz < FRECUENCIA_MINIMA || hz > FRECUENCIA_MAXIMA) r[2] = 2;
      else {
        let periodo = hz >= 20 ? 1 : 19;
        let divisor = Math.floor(240_000_000 / ((periodo + 1) * 100 * hz)) - 1;
        while (divisor > 0xffff) {
          divisor = (divisor + 1) / 2 - 1;
          periodo = (periodo + 1) * 2 - 1;
        }
        const g = ((this.c.memoria ??= {})['20000f50'] ??= Array.from({ length: 10 }, () => 0));
        for (let k = 0; k < 4; k++) g[4 + k] = (hz >>> (8 * k)) & 0xff;
        r[3] = 6;
        for (let k = 0; k < 4; k++) r[8 + k] = (divisor >>> (8 * k)) & 0xff;
        r[12] = periodo;
        r[13] = this.c.salidaGenerador === false ? 0 : 1;
      }
    } else if (informe[0] === ORDEN_LEER && this.conOndas && u32(informe, 4) >= 0x20000f5a && u32(informe, 4) + (informe[2] ?? 0) <= 0x20000f5a + 200) {
      // (the generator's table, read back after a waveform was stored)
      const desde = u32(informe, 4) - 0x20000f5a;
      const largo = informe[2] ?? 0;
      const tabla = (this.c.tabla ??= Array.from({ length: 100 }, () => 20));
      r.set(informe.subarray(4, 8), 4);
      if (largo < 1 || largo > 56) r[2] = 3;
      else {
        r[3] = largo;
        for (let k = 0; k < largo; k++) {
          const x = tabla[(desde + k) >> 1] ?? 0;
          r[8 + k] = (desde + k) & 1 ? x >> 8 : x & 0xff;
        }
      }
    } else if (informe[0] === ORDEN_LEER && u32(informe, 4) === DIR_MODO_PANTALLA && (informe[2] ?? 0) === 1) {
      // (4.1: the oscilloscope's display mode, 0 Y-T, 1 X-Y; the test reads which addresses were asked)
      (this.c.lecturas ??= []).push(DIR_MODO_PANTALLA);
      r.set(informe.subarray(4, 8), 4);
      r[3] = 1;
      r[8] = this.c.pantallaXY ? 1 : 0;
    } else if (informe[0] === ORDEN_LEER) {
      const direccion = u32(informe, 4);
      const largo = informe[2] ?? 0;
      const bloque = this.c.memoria?.[direccion.toString(16)];
      (this.c.lecturas ??= []).push(direccion);
      r.set(informe.subarray(4, 8), 4);
      if (bloque && largo >= 1 && largo <= bloque.length) {
        r[3] = largo;
        r.set(bloque.slice(0, largo), 8);
      } else r[2] = 2;
    } else {
      r[2] = 1;
    }
    this.pendientes.push(r);
  }
  async leer(espera: number, maximo: number): Promise<Recibido> {
    await new Promise((r) => setTimeout(r, Math.min(espera, 20)));
    // (3.1: the image's key scan runs with time, not only when the app asks)
    if (this.firmware && this.conTeclas) {
      this.firmware.opciones = { ...this.c.teclas, vigilancia: !!this.c.vigilanciaTeclas, segundaLista: !!this.c.segundaLista };
      this.firmware.avanzar();
    }
    if (this.c.desenchufado) throw new Error(this.c.desenchufado);
    if (this.perdida) throw new Error(PERDIDO);
    this.comprobarBus();
    const v = this.pendientes.splice(0, maximo);
    const ahora = Date.now();
    if (this.flujo & FLUJO_ESTADO && !this.c.estadoMudo && ahora - this.horaEstado >= 100 && v.length < maximo) {
      const e = this.estado();
      if (e) v.push(e);
      this.horaEstado = ahora;
    }
    const eventos = this.c.eventos ?? [];
    // (3.1: the multimeter's events show the instrument as it was `retrasoTramasMs` ago; none before that)
    const vista = this.vistaTramas(ahora);
    // (events only once subscribed, a few dozen per read, as the real link's pace gives)
    let saltados = 0;
    while (this.flujo & (FLUJO_MULTIMETRO | FLUJO_OSCILOSCOPIO) && v.length < Math.min(maximo, 48) && eventos.length) {
      if (this.k >= eventos.length) {
        if (!this.c.repetir) break;
        this.k = 0;
      }
      const e = eventos[this.k++]!;
      // (2.5, patch 7 on: each stream only in its own mode, as the link sends them)
      const modo = this.c.modo ?? 1;
      const modoTramas = vista?.modo ?? -1;
      // (4.1: with the display in X-Y the factory firmware hands no record over: none goes)
      const sinRegistros = (e[0] === EVT_OSC_CABECERA || e[0] === EVT_OSC_DATOS) && !!this.c.pantallaXY;
      if (sinRegistros || (this.conParche7 && ((e[0] === EVT_MULTIMETRO && modoTramas !== 1) || ((e[0] === EVT_OSC_CABECERA || e[0] === EVT_OSC_DATOS) && modo !== 2)))) {
        if (++saltados >= eventos.length) break;
        continue;
      }
      v.push(vista ? this.conMultimetro(Uint8Array.from(e), vista) : Uint8Array.from(e));
    }
    const bytes = new Uint8Array(v.length * INFORME);
    v.forEach((r, k) => bytes.set(r.subarray(0, INFORME), k * INFORME));
    return { bytes, perdidos: 0 };
  }
  async cerrar(): Promise<void> {}
}

/** The transport this platform has, or null (the feature is then hidden). */
export function transporteFnirsiDisponible(): TransporteFnirsi | null {
  if (typeof window === 'undefined') return null;
  if (window.__epaFnirsiFalso) return new Falso(window.__epaFnirsiFalso);
  if (enTauri()) {
    // iOS has no USB host for this instrument
    if (/iPhone|iPad|iPod/.test(navigator.userAgent)) return null;
    return new Nativo();
  }
  if (hid() && window.isSecureContext) return new WebHid();
  return null;
}
