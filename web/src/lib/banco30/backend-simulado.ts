// 3.0 (point 1): a simulated bench for the recipe executor's tests (never offered as a measurement). Its meters are
// the app's simulated ones (componentes/instrumentos/motor/dmm.ts: the Brymen's and the FNIRSI multimeter's ranges,
// accuracy and AC bandwidth; `mostrar` quantises to the range), and what it gives goes through the real decoders:
// the Brymen's reading is a packet built from the documented layout (construirPaquete) and decoded (decodificar), the
// oscilloscope's trace has its settings decoded by leerAjustes. The generator follows the link's own arithmetic: the
// timer's divider for the asked hertz (as the fake link of the 2.5 tests) and frecuenciaReal; its table scaled as the
// link scales it (guardadas). A virtual clock: `esperar` advances it at once, so a recipe of minutes runs in
// milliseconds. Pure TypeScript: runs in Node.
//
// The circuit between the generator and the meters is `respuesta(f)` (gain of the AC part; `continua` that of the DC
// part). Nothing here is a fact about the real instruments beyond what the modules it uses already say.
//
// 3.1: with `teclas` the FNIRSI's image has the key orders (bit 7): the KEY order is answered by the same simulated
// image as the fake link's (lib/fnirsi-real/teclas-simuladas.ts), every request is built by teclas.ts and checked
// against the app's filter (protocolo.ts permitidaEnLaAplicacion) and kept for the tests, and a change of mode by a
// key makes the FNIRSI leave the bench for `reenumeracionMs` of the virtual clock (as a lost and regained link). Its
// multimeter has a menu entry, HOLD and the PRM reference the keys and the tests act on. The safety review of 3.1 added
// what the real link may do and the first simulator could not: a change of mode by a key that keeps the bus (the
// link held; not checked on the unit), frames that show the instrument late (`retrasoTramas`), and the image's key
// scan running with the virtual clock (every 10 ms), not only when the app asks.
//
// 4.1 (owner's note of 11-dic-2026): with `vigilanciaTeclas` the image is the one of that day — KEY answers of 46 bytes
// with the keys counted and the keyboard's lock (a key by hand: `firmware.aMano`), the state query outside a procedure
// (`consultar`) and the lock (`bloquear`) through the same filter; with `apagadoAlArrancar` the generator's output
// starts off and the image says so; the blue key held (23) turns it on and off in the generator, and the generator's
// output is in the state the keys are decided from (a status block every 100 ms of the virtual clock, in the
// oscilloscope and the generator); with `pantallaXY` the oscilloscope hands no trace over and its display reads X-Y.

import { BM_FUNCIONES, FN_FUNCIONES, autoRango, mostrar, type Funcion } from '../../componentes/instrumentos/motor/dmm.ts';
import { construirPaquete, decodificar, type LecturaReal, type PantallaReal } from '../brymen-real/protocolo.ts';
import type { FuncionFnirsi, LecturaFnirsi } from '../fnirsi-real/multimetro.ts';
import { leerAjustes, type Traza } from '../fnirsi-real/osciloscopio.ts';
import { frecuenciaReal, modoDe, permitidaEnLaAplicacion, type FrecuenciaFijada } from '../fnirsi-real/protocolo.ts';
import { TEXTO_PRM } from '../fnirsi-real/multimetro.ts';
import { TECLA_OCUPADA, TECLA_RECHAZADA, TECLA_SIN_ORDENES, errorTecla, peticionBloqueo, peticionEstadoTecla, peticionTecla, respuestaTecla, type CodigoTecla, type EstadoTeclas, type RespuestaTecla } from '../fnirsi-real/teclas.ts';
import { FirmwareTeclas, type OpcionesTeclasSimuladas } from '../fnirsi-real/teclas-simuladas.ts';
import type { EnlaceTeclas } from '../fnirsi-real/ordenes-tecla.ts';
import { DuenosBloqueo } from '../fnirsi-real/vigilancia.ts';
import { FONDO_ONDA, PUNTOS_ONDA, guardadas } from '../fnirsi-real/ondas.ts';
import type { BackendBanco, EstadoBrymenBanco, EstadoFnirsiBanco, FuncionBrymen, IdentidadBanco, ModoPedido } from './tipos.ts';

export interface OpcionesSimulado {
  /** Gain of the AC part of the generator's output at the measuring point, by frequency (default 1). */
  respuesta?: (f: number) => number;
  /** Gain of its DC part (default 1). */
  continua?: number;
  /** Instruments connected (default both). */
  fnirsi?: boolean;
  brymen?: boolean;
  /** The link's patch (default 8: hold, FREQ, waves, «USB Wave» entry). */
  parche?: number;
  /** Initial mode byte (default 1, multimeter) and Brymen function (default «V DC»). */
  modo?: number;
  funcionBrymen?: FuncionBrymen;
  /** The FNIRSI multimeter's function (default 'vdc'). */
  funcionFnirsi?: FuncionFnirsi;
  /** «USB Wave» selected on the generator (default true). */
  usbSeleccionada?: boolean;
  /** Amplitude setting of the generator (tenths of a volt; default 30). */
  amplitud?: number;
  /** The instruments do what the executor asks (mode, function) after this many ms (default 800); null: never by themselves. */
  obediente?: number | null;
  /** Counts of noise on each reading (default 1; deterministic). */
  ruido?: number;
  /** Seconds during which the readings drift after a change (default 0: settled at once). */
  asentar?: number;
  /** The generator's output on (default true); off, FREQ only stores the number (its answer's byte 13 = 0). */
  salidaGenerador?: boolean;
  /** 3.1: the FNIRSI's image has the key orders (capabilities bit 7; patch 9 with `--key-orders`). Default false. */
  teclas?: boolean;
  /** 3.1: the simulated image's conditions (a key held, busy, the looks). */
  condicionesTeclas?: OpcionesTeclasSimuladas;
  /** 3.1: the multimeter's menu entry at the start (default: the entry of `funcionFnirsi`), HOLD and PRM reference. */
  entradaFnirsi?: number;
  holdFnirsi?: boolean;
  prmFnirsi?: boolean;
  /** 3.1: ms of the virtual clock the FNIRSI is off the bench after a change of mode by a key (default 1200; -1: never back). */
  reenumeracionMs?: number;
  /** 3.1: with the link held (patch 7 on) a change of mode by a key keeps the bus (not checked on the unit; default false). */
  teclasMantienenBus?: boolean;
  /**
   * 3.1: the state the keys are decided from (mode byte, multimeter's frame) shows the instrument as it was this many
   * ms before the frame's time (0: at the frame's own time, as a real frame). Absent: the live state with the time of
   * the last frame (the first simulator's way).
   */
  retrasoTramas?: number;
  /** 4.0 (app40g): CH1's input coupling at the start (default 'CC'); `acoplamientoCh1` changes it during a run. */
  acoplamientoCh1?: 'CA' | 'CC';
  /** 4.1: the image of 11-dic-2026 with `--key-watch` (needs `teclas`): 46-byte answers, the counters, the lock. */
  vigilanciaTeclas?: boolean;
  /**
   * 4.1 (review, I2): the image has the second list of keys (`--key-panels`, INFO [47] bit 2), with the blue key held
   * in the generator. Default: true with `teclas` (the owner's unit has the three lists since 11-dic-2026); false: 23
   * is refused by the simulated image and never sent by the app.
   */
  segundaLista?: boolean;
  /** 4.1: the image's output starts off at power-on (`--generator-off-at-start`): the generator starts with it off. */
  apagadoAlArrancar?: boolean;
  /** 4.1: the oscilloscope's display in X-Y at the start (`pantallaXY` changes it): no trace. */
  pantallaXY?: boolean;
  /**
   * 4.1 (app41-motor4): the current through the Brymen in series (A; a SYNTHETIC value of a test), shown on its µA·mA
   * jack's mA display with three decimals. Absent: 0,000 mA, as before.
   */
  corriente?: number;
}

/** The simulated generator's line (V per stored count, offset): the simulator's own, not a measurement. */
export const RECTA_SIMULADA = { pendiente: 0.000806, desplazamiento: -0.016 } as const;

/** The simulated meters' functions (dmm.ts ids) for each function of the Brymen's step. */
const BRYMEN_DMM: Record<FuncionBrymen, string> = {
  'V AC': 'vac',
  'V DC': 'vdc',
  Hz: 'hz',
  Ω: 'ohm',
  F: 'cap',
  'A AC': 'amA',
  'A DC': 'amA',
  '°C': 'temp',
};

// (3.1: the entries as multimetro.ts has them, [24+5]: 0 Auto, 1 voltage (DC and AC), 2 continuity and diode, 3
// resistance, 4 capacitance, 5 temperature, 6 small current, 7 large current; 3.0 had AC V in entry 2 and the
// currents in 7 and 8, which nothing read until the keys did)
const MENU_FNIRSI: Partial<Record<FuncionFnirsi, { entrada: number; funcion: number }>> = {
  vdc: { entrada: 1, funcion: 1 },
  vac: { entrada: 1, funcion: 2 },
  continuidad: { entrada: 2, funcion: 3 },
  diodo: { entrada: 2, funcion: 4 },
  ohm: { entrada: 3, funcion: 5 },
  capacidad: { entrada: 4, funcion: 6 },
  temperatura: { entrada: 5, funcion: 7 },
  madc: { entrada: 6, funcion: 8 },
  maac: { entrada: 6, funcion: 9 },
  adc: { entrada: 7, funcion: 10 },
  aac: { entrada: 7, funcion: 11 },
};
/** 3.1: the function of the state's number ([24+6]). */
const FUNCION_DE_NUMERO: Record<number, FuncionFnirsi> = { 1: 'vdc', 2: 'vac', 3: 'continuidad', 4: 'diodo', 5: 'ohm', 6: 'capacidad', 7: 'temperatura', 8: 'madc', 9: 'maac', 10: 'adc', 11: 'aac' };

/** A deterministic number in [−1, 1] for a key (no Math.random: the tests repeat). */
function azar(n: number): number {
  let h = (n ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 0x7fffffff - 1;
}

const PREFIJOS = new Set(['n', 'µ', 'm', 'k', 'M']);

export class BancoSimulado implements BackendBanco {
  /** The virtual clock (ms). */
  t = 1_000_000;
  /** What the instruments are doing (the tests change it). */
  fnirsiConectado: boolean;
  brymenConectado: boolean;
  parche: number;
  modoNumero: number;
  funcionBrymen: FuncionBrymen;
  funcionFnirsi: FuncionFnirsi;
  usbSeleccionada: boolean;
  amplitud: number;
  /** HOLD on the Brymen (a test sets it). */
  holdBrymen = false;
  /** The generator's output (a test switches it). */
  salidaGenerador: boolean;
  /** The table playing (stored counts) and the generator's frequency. */
  tabla: number[];
  frecuencia: { pedida: number; divisor: number; periodo: number; real: number } | null = null;
  /** Requests received (the tests read them): frequencies asked, tables written. */
  frecuencias: number[] = [];
  ondas: number[][] = [];
  pedidos: string[] = [];
  /** 3.1: the multimeter's menu entry, HOLD and PRM reference (the keys and the tests change them). */
  entradaFnirsi: number;
  holdFnirsi: boolean;
  prmFnirsi: boolean;
  /** 3.1: every KEY request sent (64 bytes each; the tests check each one against the filter) and the refused ones. */
  peticionesTecla: Uint8Array[] = [];
  fueraDeFiltro: Uint8Array[] = [];
  /** 3.1: the simulated image's key orders, and the sessions of the link (a change of mode by a key starts a new one). */
  readonly firmware: FirmwareTeclas;
  sesiones = 1;
  private secuenciaTecla = 0;
  private tomadas = false;
  /** 4.1 (review, M4): who holds the keyboard's one lock; the last to let it go sends 0x55. */
  readonly duenosBloqueo = new DuenosBloqueo();
  /** 4.1 (review, I2): the simulated image's second list of keys (option `segundaLista`). */
  get segundaLista(): boolean {
    return !!this.o.teclas && this.o.segundaLista !== false;
  }
  cambio = 0;
  private programados: { t: number; f: () => void }[] = [];
  private readonly o: OpcionesSimulado;
  /** 4.0 (app40g): CH1's coupling, as the user leaves it (AC takes the mean out of the trace, as the real input). */
  acoplamientoCh1: 'CA' | 'CC';
  /** 4.1: the oscilloscope's display in X-Y (a test sets it). */
  pantallaXY: boolean;
  /** 4.1: every request of the state query outside a procedure and of the lock (64 bytes each; the tests check them). */
  peticionesVigilancia: Uint8Array[] = [];

  constructor(o: OpcionesSimulado = {}) {
    this.o = o;
    this.acoplamientoCh1 = o.acoplamientoCh1 ?? 'CC';
    this.fnirsiConectado = o.fnirsi ?? true;
    this.brymenConectado = o.brymen ?? true;
    this.parche = o.parche ?? 8;
    this.modoNumero = o.modo ?? 1;
    this.funcionBrymen = o.funcionBrymen ?? 'V DC';
    this.funcionFnirsi = o.funcionFnirsi ?? 'vdc';
    this.usbSeleccionada = o.usbSeleccionada ?? true;
    this.amplitud = o.amplitud ?? 30;
    this.salidaGenerador = o.salidaGenerador ?? !o.apagadoAlArrancar;
    this.pantallaXY = !!o.pantallaXY;
    this.entradaFnirsi = o.entradaFnirsi ?? MENU_FNIRSI[this.funcionFnirsi]?.entrada ?? 1;
    this.holdFnirsi = o.holdFnirsi ?? false;
    this.prmFnirsi = o.prmFnirsi ?? false;
    // (3.1: the simulated image works on this bench's own fields)
    const b = this;
    this.firmware = new FirmwareTeclas(
      {
        get modo() {
          return b.modoNumero;
        },
        set modo(v) {
          b.modoNumero = v;
        },
        get entrada() {
          return b.entradaFnirsi;
        },
        set entrada(v) {
          b.entradaFnirsi = v;
        },
        get funcion() {
          return MENU_FNIRSI[b.funcionFnirsi]?.funcion ?? 0;
        },
        set funcion(v) {
          // (0, «none yet» on entering the multimeter in Auto: the simulated chip keeps measuring what it measured)
          const f = FUNCION_DE_NUMERO[v];
          if (f) b.funcionFnirsi = f;
        },
        get hold() {
          return b.holdFnirsi;
        },
        set hold(v) {
          b.holdFnirsi = v;
        },
        get prm() {
          return b.prmFnirsi;
        },
        set prm(v) {
          b.prmFnirsi = v;
        },
        // (4.1: the blue key held turns the generator's output on and off)
        get salida() {
          return b.salidaGenerador;
        },
        set salida(v) {
          b.salidaGenerador = v;
          b.cambio = b.t;
        },
      },
      () => this.t,
      this.condiciones(),
    );
    this.firmware.alCambiarModo = () => {
      // (a held link that keeps the bus: an option, not checked on the unit)
      if (o.teclasMantienenBus && this.conHold) return;
      // (as the owner's note says: the bus goes and comes back; how long was not measured)
      this.fnirsiConectado = false;
      const ms = o.reenumeracionMs ?? 1200;
      if (ms >= 0)
        this.en(ms, () => {
          this.fnirsiConectado = true;
          this.sesiones++;
        });
    };
    // (a sine at full scale until something is written)
    this.tabla = guardadas(
      Array.from({ length: PUNTOS_ONDA }, (_, i) => Math.round(FONDO_ONDA / 2 + (FONDO_ONDA / 2) * Math.sin((2 * Math.PI * i) / PUNTOS_ONDA))),
      this.amplitud,
    );
  }

  /** 3.1: the simulated image's conditions (4.1: and whether it is the image with `--key-watch`). */
  private condiciones(): OpcionesTeclasSimuladas {
    return { ...this.o.condicionesTeclas, vigilancia: !!this.o.vigilanciaTeclas, segundaLista: this.segundaLista };
  }

  /** Runs `f` when the virtual clock reaches `ms` from now. */
  en(ms: number, f: () => void): void {
    this.programados.push({ t: this.t + ms, f });
  }

  // ---------------------------------------------------------------- the clock

  ahora(): number {
    return this.t;
  }

  async esperar(ms: number): Promise<void> {
    const hasta = this.t + Math.max(0, ms);
    this.foto();
    for (;;) {
      const prox = this.programados.filter((p) => p.t <= hasta).sort((a, b) => a.t - b.t)[0];
      // (3.1: the image's key scan, every 10 ms while an order waits)
      const exploracion = this.firmware.resultado === 1 ? this.t + 10 : Infinity;
      if (exploracion <= hasta && (!prox || exploracion < prox.t)) {
        this.t = exploracion;
        this.firmware.opciones = this.condiciones();
        this.firmware.avanzar();
        this.foto();
        continue;
      }
      if (!prox) break;
      this.t = Math.max(this.t, prox.t);
      this.programados.splice(this.programados.indexOf(prox), 1);
      prox.f();
      this.cambio = this.t;
      this.foto();
    }
    this.t = hasta;
    await Promise.resolve();
  }

  // (3.1: what the instrument was at each moment, for `retrasoTramas`)
  private fotos: { t: number; modo: number; entrada: number; funcion: number; hold: boolean; prm: boolean }[] = [];

  /** Notes the instrument's state now (only when the frames are late). */
  private foto(): void {
    if (this.o.retrasoTramas === undefined) return;
    const f = { t: this.t, modo: this.modoNumero, entrada: this.entradaFnirsi, funcion: MENU_FNIRSI[this.funcionFnirsi]?.funcion ?? 0, hold: this.holdFnirsi, prm: this.prmFnirsi };
    const u = this.fotos.at(-1);
    if (u && u.modo === f.modo && u.entrada === f.entrada && u.funcion === f.funcion && u.hold === f.hold && u.prm === f.prm) return;
    if (u && u.t === f.t) this.fotos[this.fotos.length - 1] = f;
    else this.fotos.push(f);
  }

  pedir(p: { instrumento: 'fnirsi'; modo: ModoPedido } | { instrumento: 'brymen'; funcion: FuncionBrymen }): void {
    this.pedidos.push(p.instrumento === 'fnirsi' ? `fnirsi:${p.modo}` : `brymen:${p.funcion}`);
    const r = this.o.obediente === undefined ? 800 : this.o.obediente;
    if (r === null) return;
    this.en(r, () => {
      if (p.instrumento === 'fnirsi') this.modoNumero = p.modo === 'multimetro' ? 1 : p.modo === 'osciloscopio' ? 2 : 3;
      else this.funcionBrymen = p.funcion;
    });
  }

  // ---------------------------------------------------------------- the signal

  private get conHold(): boolean {
    return this.parche >= 7;
  }

  /** The generator's output (V) at each of the table's samples, by the simulator's line. */
  private salida(): number[] {
    if (!this.salidaGenerador) return this.tabla.map(() => 0);
    return this.tabla.map((c) => RECTA_SIMULADA.pendiente * c + RECTA_SIMULADA.desplazamiento);
  }

  /** DC and AC rms at the measuring point, the frequency, and the peak-to-peak. */
  private senal(): { dc: number; ac: number; f: number; pp: number; v: number[] } {
    const v = this.salida();
    const media = v.reduce((s, x) => s + x, 0) / v.length;
    const f = this.frecuencia?.real ?? 1000;
    const g = this.o.respuesta?.(f) ?? 1;
    const k = this.o.continua ?? 1;
    const punto = v.map((x) => k * media + g * (x - media));
    const ac = Math.sqrt(punto.reduce((s, x) => s + (x - k * media) ** 2, 0) / punto.length);
    return { dc: k * media, ac, f, pp: Math.max(...punto) - Math.min(...punto), v: punto };
  }

  /** The noise and the settling of a reading taken at `hora` by `quien`. */
  private perturbar(x: number, res: number, hora: number, quien: number): number {
    const ruido = (this.o.ruido ?? 1) * res * Math.round(azar(hora * 7 + quien));
    const asentar = (this.o.asentar ?? 0) * 1000;
    const deriva = asentar > 0 && hora - this.cambio < asentar ? x * 0.02 * (1 - (hora - this.cambio) / asentar) : 0;
    return x + ruido + deriva;
  }

  /** What a simulated meter function shows for the point's signal: value (SI), display and its unit. */
  private medir(fn: Funcion, clave: string, hora: number, quien: number, ac: boolean): { texto: string; unidad: string; valor: number | null } {
    const s = this.senal();
    const x = fn.medida === 'vdc' ? s.dc : fn.medida === 'vac' ? s.ac * (fn.banda?.(s.f) ?? 1) : fn.medida === 'hz' ? s.f : fn.medida === 'idc' || fn.medida === 'iac' ? 0 : null;
    if (x === null) return { texto: '-----', unidad: fn.rangos[0]!.unidad, valor: null };
    const r = autoRango(fn.rangos, x, 0);
    const rango = fn.rangos[r]!;
    const l = mostrar(clave, rango, this.perturbar(x, rango.res, hora, quien), ac ? s.f : null, { ruido: false });
    return { texto: l.texto.replace('−', '-'), unidad: l.unidad, valor: l.valor };
  }

  // ---------------------------------------------------------------- the Brymen

  brymen(): EstadoBrymenBanco | null {
    if (!this.brymenConectado) return { conectado: false, lectura: null, hora: 0 };
    const hora = Math.floor(this.t / 330) * 330;
    return { conectado: true, lectura: this.lecturaBrymen(hora), hora };
  }

  private lecturaBrymen(hora: number): LecturaReal {
    const f = this.funcionBrymen;
    if (f === 'A DC' || f === 'A AC')
      return decodificar(construirPaquete({ principal: (Math.abs(this.o.corriente ?? 0) * 1000).toFixed(3), unidad: 'mA', dc: f === 'A DC', ac: f === 'A AC', auto: true }));
    if (f === 'Ω') return decodificar(construirPaquete({ principal: '0L', unidad: 'MΩ', auto: true }));
    const fn = BM_FUNCIONES[BRYMEN_DMM[f]] ?? BM_FUNCIONES.vdc!;
    const m = this.medir(fn, `bm:${f}`, hora, 1, f === 'V AC');
    return decodificar(
      construirPaquete({ principal: m.texto, unidad: m.unidad, ac: f === 'V AC', dc: f === 'V DC', auto: true, hold: this.holdBrymen }),
    );
  }

  // ---------------------------------------------------------------- the FNIRSI

  fnirsi(): EstadoFnirsiBanco | null {
    if (!this.fnirsiConectado)
      return { conectado: false, modo: 'otro', modoNumero: null, mantiene: false, parche: null, protocolo: null, frecuenciaUsb: false, ondasAMedida: false, entradaUsb: 0, lectura: null, horaLectura: 0, trazas: [null, null], horaTraza: 0, generador: null, frecuenciaFijada: null, ordenesTecla: false, salidaGenerador: null, pantallaXY: null };
    const horaLectura = Math.floor(this.t / 170) * 170;
    const horaTraza = Math.floor(this.t / 300) * 300;
    const modo = modoDe(this.modoNumero);
    const fijada: FrecuenciaFijada | null = this.frecuencia ? { pedida: this.frecuencia.pedida, divisor: this.frecuencia.divisor, periodo: this.frecuencia.periodo, salida: true, real: this.frecuencia.real } : null;
    return {
      conectado: true,
      modo,
      modoNumero: this.modoNumero,
      mantiene: this.conHold,
      parche: this.parche,
      protocolo: 1,
      frecuenciaUsb: this.parche >= 7,
      ondasAMedida: this.parche >= 4,
      entradaUsb: this.parche >= 6 ? 17 : 0,
      lectura: modo === 'multimetro' ? this.lecturaFnirsi(horaLectura) : null,
      horaLectura: modo === 'multimetro' ? horaLectura : 0,
      // (4.1: in X-Y the oscilloscope hands no trace over)
      trazas: modo === 'osciloscopio' && !this.pantallaXY ? [this.traza(horaTraza), null] : [null, null],
      horaTraza: modo === 'osciloscopio' && !this.pantallaXY ? horaTraza : 0,
      generador: this.parche >= 3 ? { forma: this.usbSeleccionada ? 17 : 0, nombre: null, rotulo: null, frecuencia: this.frecuencia?.pedida ?? 1000, ciclo: 50, amplitud: this.amplitud / 10 } : null,
      frecuenciaFijada: fijada,
      ordenesTecla: !!this.o.teclas,
      // (4.1: what the image announces; the output only where the status stream sends the generator's block; the display
      // read as the connection reads it, when no trace arrives in the oscilloscope)
      vigilanciaTeclas: !!this.o.teclas && !!this.o.vigilanciaTeclas,
      apagadoAlArrancar: !!this.o.teclas && !!this.o.apagadoAlArrancar,
      salidaGenerador: this.parche >= 3 && (modo === 'generador' || modo === 'osciloscopio') ? this.salidaGenerador : null,
      pantallaXY: modo === 'osciloscopio' && this.pantallaXY ? true : null,
    };
  }

  // ---------------------------------------------------------------- 3.1: the key orders

  /**
   * What the keys are decided from, as the real connection gives it (conexion.svelte.ts estadoTeclas): a frame every
   * 170 ms; with `retrasoTramas` it shows the instrument as it was that long before (and the mode byte too).
   */
  estadoTeclas(): EstadoTeclas | null {
    if (!this.fnirsiConectado) return null;
    const horaLectura = Math.floor(this.t / 170) * 170;
    const retraso = this.o.retrasoTramas;
    let v = { modo: this.modoNumero, entrada: this.entradaFnirsi, funcion: MENU_FNIRSI[this.funcionFnirsi]?.funcion ?? 0, hold: this.holdFnirsi, prm: this.prmFnirsi };
    if (retraso !== undefined) {
      this.foto();
      const antes = this.fotos.filter((f) => f.t <= horaLectura - retraso).at(-1);
      if (!antes) return { modo: null, multimetro: null };
      v = antes;
    }
    // (4.1: the generator's block of the status stream, every 100 ms, in the generator; its byte 0 is the output)
    const horaBloque = Math.floor(this.t / 100) * 100;
    return {
      modo: v.modo,
      multimetro: v.modo === 1 ? { entrada: v.entrada, funcion: v.funcion, hold: v.hold, prm: v.prm, hora: horaLectura } : null,
      generador: this.modoNumero === 3 && this.parche >= 3 ? { salida: this.salidaGenerador, hora: horaBloque } : null,
      segundaLista: this.segundaLista,
    };
  }

  /** 4.1: a KEY request that presses nothing (the state query, the lock): through the filter, answered by the image. */
  private async sinTecla(hacer: (secuencia: number) => Uint8Array): Promise<RespuestaTecla> {
    if (!this.fnirsiConectado) throw new Error('Se ha perdido la conexión con el FNIRSI.');
    const secuencia = (this.secuenciaTecla = (this.secuenciaTecla + 1) & 0xff);
    const informe = hacer(secuencia);
    if (!permitidaEnLaAplicacion(informe)) {
      this.fueraDeFiltro.push(informe);
      throw new Error('El filtro de la aplicación ha rechazado la petición.');
    }
    this.peticionesVigilancia.push(informe);
    this.firmware.opciones = this.condiciones();
    const d = respuestaTecla(this.firmware.peticion(informe), secuencia);
    if (!d || d === 'rechazada') throw errorTecla(TECLA_RECHAZADA, 'El FNIRSI ha rechazado la petición.');
    return d;
  }

  teclas(): EnlaceTeclas | null {
    if (!this.o.teclas || !this.fnirsiConectado) return null;
    // (only the link object that took the key orders may send a request, as the real connection's tomarTeclas)
    let mio = false;
    return {
      pedir: async (codigo: CodigoTecla) => {
        if (!mio) throw errorTecla(TECLA_OCUPADA, 'La aplicación ya está pulsando otra tecla del FNIRSI.');
        if (!this.fnirsiConectado) throw new Error('Se ha perdido la conexión con el FNIRSI.');
        const secuencia = (this.secuenciaTecla = (this.secuenciaTecla + 1) & 0xff);
        // (built by teclas.ts with the state of this moment, which refuses what its rules do not allow)
        const informe = peticionTecla(secuencia, codigo, this.estadoTeclas());
        if (!permitidaEnLaAplicacion(informe)) {
          this.fueraDeFiltro.push(informe);
          throw new Error('El filtro de la aplicación ha rechazado la orden de tecla.');
        }
        this.peticionesTecla.push(informe);
        this.firmware.opciones = this.condiciones();
        this.foto();
        const r = this.firmware.peticion(informe);
        this.foto();
        // (a change of mode by this very request: the bus went before its response was read)
        if (!this.fnirsiConectado) throw new Error('Se ha perdido la conexión con el FNIRSI.');
        const d = respuestaTecla(r, secuencia);
        if (!d || d === 'rechazada') throw errorTecla(TECLA_RECHAZADA, 'El FNIRSI ha rechazado la orden de tecla.');
        return d;
      },
      estado: () => this.estadoTeclas(),
      ahora: () => this.t,
      esperar: (ms: number) => this.esperar(ms),
      tomar: () => {
        if (this.tomadas || mio) return false;
        this.tomadas = mio = true;
        return true;
      },
      soltar: () => {
        if (!mio) return;
        this.tomadas = mio = false;
      },
      // (4.1: needing no holder: nothing is pressed)
      consultar: () => this.sinTecla((sec) => peticionEstadoTecla(sec)),
      ...(this.o.vigilanciaTeclas
        ? {
            bloquear: (poner: boolean, dueno: object = this) => {
              if (!this.o.vigilanciaTeclas) return Promise.reject(errorTecla(TECLA_SIN_ORDENES, 'sin bloqueo'));
              return this.duenosBloqueo.pedir(poner, dueno, (p) => this.sinTecla((sec) => peticionBloqueo(sec, p)));
            },
          }
        : {}),
    };
  }

  private lecturaFnirsi(hora: number): LecturaFnirsi {
    const f = this.funcionFnirsi;
    const ac = f === 'vac' || f === 'maac';
    const fn = FN_FUNCIONES[f === 'madc' || f === 'maac' ? 'vdc' : f] ?? FN_FUNCIONES.vdc!;
    const corriente = f === 'madc' || f === 'maac';
    const m = corriente ? { texto: '0.00', unidad: 'mA', valor: 0 } : this.medir(fn, `fn:${f}`, hora, 2, ac);
    const pf = m.unidad.length > 1 && PREFIJOS.has(m.unidad[0]!) ? (m.unidad[0] as PantallaReal['prefijo']) : '';
    const unidad = (pf ? m.unidad.slice(1) : m.unidad) as PantallaReal['unidad'];
    const decimales = (m.texto.split('.')[1] ?? '').length;
    const pantalla: PantallaReal = { texto: m.texto, valor: m.valor, unidad, prefijo: pf, ac, dc: !ac && (unidad === 'V' || unidad === 'A'), ol: false, decimales };
    const menu = MENU_FNIRSI[f] ?? { entrada: 1, funcion: 1 };
    return {
      pantalla,
      funcion: f,
      esperando: false,
      continuidad: false,
      // (3.1: with the PRM reference on the value is not the voltage at the probes)
      fiable: !this.prmFnirsi,
      motivo: this.prmFnirsi ? TEXTO_PRM : '',
      hold: this.holdFnirsi,
      prm: this.prmFnirsi,
      // (as the owner saw on his unit: 0 Hz in the AC frame under about 1 V; the simulator cuts at 1 V)
      frecuencia: f === 'vac' ? (m.valor !== null && m.valor >= 1 ? Math.round(this.senal().f) : 0) : null,
      tick: hora,
      menu: { entrada: this.entradaFnirsi, funcion: menu.funcion, variante: 0 },
      crudo: '',
    };
  }

  /** CH1's trace of the point's signal: 1 V/div, the time base that shows about five periods. */
  private traza(hora: number): Traza {
    const s = this.senal();
    const c = new Uint8Array(56);
    // (settings bytes as leerAjustes reads them: CH1 DC (or AC, app40g), 1 V/div (index 6), probe X1, CH1 on, time
    // base index)
    const ac = this.acoplamientoCh1 === 'CA';
    c[0] = ac ? 0 : 1;
    c[1] = 1;
    c[2] = 6;
    c[3] = 6;
    c[20] = 1;
    let indice = 6;
    for (let k = 6; k <= 25; k++) {
      const sDiv = [1, 2, 5][k % 3]! * 10 ** Math.floor(k / 3) * 10e-9;
      if (sDiv * 12 >= 5 / s.f) {
        indice = k;
        break;
      }
    }
    c[45] = indice;
    const ajustes = leerAjustes(c)!;
    const dt = ajustes.periodoMuestra;
    const media = ac ? s.v.reduce((a, b) => a + b, 0) / s.v.length : 0;
    const n = 1023;
    const muestras = new Uint8Array(n);
    let min = 255;
    let max = 0;
    for (let k = 0; k < n; k++) {
      const fase = (((k * dt * s.f) % 1) + 1) % 1;
      const v = s.v[Math.floor(fase * PUNTOS_ONDA) % PUNTOS_ONDA]! - media;
      const m = Math.max(0, Math.min(255, Math.round(ajustes.canales[0].cero + (v / ajustes.canales[0].voltiosDiv) * 25 + azar(hora + k) * 0.6)));
      muestras[k] = m;
      min = Math.min(min, m);
      max = Math.max(max, m);
    }
    return { canal: 0, secuencia: hora & 0xff, tick: hora, ajustes, muestras, saturada: min <= 5 || max >= 244 };
  }

  // ---------------------------------------------------------------- the generator

  identidad(): IdentidadBanco {
    return {
      fnirsi: this.fnirsiConectado ? { nombre: '2C53T stock-link (simulado)', parche: this.parche, protocolo: 1 } : null,
      brymen: this.brymenConectado ? { nombre: 'BU-86X (simulado)' } : null,
      simulado: true,
    };
  }

  async fijarFrecuencia(hz: number): Promise<FrecuenciaFijada> {
    if (!this.fnirsiConectado) throw new Error('El FNIRSI no está conectado.');
    if (this.parche < 7) throw new Error('hace falta el parche 7');
    this.frecuencias.push(hz);
    // (as the fake link of the 2.5 tests: stock's divider from 20 Hz up, the period doubled while it does not fit)
    let periodo = hz >= 20 ? 1 : 19;
    let divisor = Math.floor(240_000_000 / ((periodo + 1) * 100 * hz)) - 1;
    while (divisor > 0xffff) {
      divisor = (divisor + 1) / 2 - 1;
      periodo = (periodo + 1) * 2 - 1;
    }
    const real = frecuenciaReal(divisor, periodo);
    // (output off: the link stores the number and leaves the timer alone; nothing plays)
    if (!this.salidaGenerador) return { pedida: hz, divisor, periodo, salida: false, real };
    this.frecuencia = { pedida: hz, divisor, periodo, real };
    this.cambio = this.t;
    return { pedida: hz, divisor, periodo, salida: true, real };
  }

  async enviarOnda(muestras: number[]): Promise<{ sonando: boolean; amplitud: number }> {
    if (!this.fnirsiConectado) throw new Error('El FNIRSI no está conectado.');
    if (this.parche < 4) throw new Error('hace falta el parche 4');
    this.ondas.push(muestras.slice());
    if (!this.usbSeleccionada) return { sonando: false, amplitud: this.amplitud / 10 };
    this.tabla = guardadas(muestras, this.amplitud);
    this.cambio = this.t;
    return { sonando: true, amplitud: this.amplitud / 10 };
  }

  recta(): { pendiente: number; desplazamiento: number; de: string } {
    return { ...RECTA_SIMULADA, de: 'del banco simulado' };
  }
}
