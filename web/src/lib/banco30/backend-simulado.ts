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

import { BM_FUNCIONES, FN_FUNCIONES, autoRango, mostrar, type Funcion } from '../../componentes/instrumentos/motor/dmm.ts';
import { construirPaquete, decodificar, type LecturaReal, type PantallaReal } from '../brymen-real/protocolo.ts';
import type { FuncionFnirsi, LecturaFnirsi } from '../fnirsi-real/multimetro.ts';
import { leerAjustes, type Traza } from '../fnirsi-real/osciloscopio.ts';
import { frecuenciaReal, modoDe, type FrecuenciaFijada } from '../fnirsi-real/protocolo.ts';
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

const MENU_FNIRSI: Partial<Record<FuncionFnirsi, { entrada: number; funcion: number }>> = {
  vdc: { entrada: 1, funcion: 1 },
  vac: { entrada: 2, funcion: 2 },
  ohm: { entrada: 3, funcion: 5 },
  madc: { entrada: 7, funcion: 8 },
  maac: { entrada: 8, funcion: 9 },
};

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
  private cambio = 0;
  private programados: { t: number; f: () => void }[] = [];
  private readonly o: OpcionesSimulado;

  constructor(o: OpcionesSimulado = {}) {
    this.o = o;
    this.fnirsiConectado = o.fnirsi ?? true;
    this.brymenConectado = o.brymen ?? true;
    this.parche = o.parche ?? 8;
    this.modoNumero = o.modo ?? 1;
    this.funcionBrymen = o.funcionBrymen ?? 'V DC';
    this.funcionFnirsi = o.funcionFnirsi ?? 'vdc';
    this.usbSeleccionada = o.usbSeleccionada ?? true;
    this.amplitud = o.amplitud ?? 30;
    this.salidaGenerador = o.salidaGenerador ?? true;
    // (a sine at full scale until something is written)
    this.tabla = guardadas(
      Array.from({ length: PUNTOS_ONDA }, (_, i) => Math.round(FONDO_ONDA / 2 + (FONDO_ONDA / 2) * Math.sin((2 * Math.PI * i) / PUNTOS_ONDA))),
      this.amplitud,
    );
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
    for (;;) {
      const prox = this.programados.filter((p) => p.t <= hasta).sort((a, b) => a.t - b.t)[0];
      if (!prox) break;
      this.t = Math.max(this.t, prox.t);
      this.programados.splice(this.programados.indexOf(prox), 1);
      prox.f();
      this.cambio = this.t;
    }
    this.t = hasta;
    await Promise.resolve();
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
    if (f === 'A DC' || f === 'A AC') return decodificar(construirPaquete({ principal: '0.000', unidad: 'mA', dc: f === 'A DC', ac: f === 'A AC', auto: true }));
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
      return { conectado: false, modo: 'otro', modoNumero: null, mantiene: false, parche: null, protocolo: null, frecuenciaUsb: false, ondasAMedida: false, entradaUsb: 0, lectura: null, horaLectura: 0, trazas: [null, null], horaTraza: 0, generador: null, frecuenciaFijada: null };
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
      trazas: modo === 'osciloscopio' ? [this.traza(horaTraza), null] : [null, null],
      horaTraza: modo === 'osciloscopio' ? horaTraza : 0,
      generador: this.parche >= 3 ? { forma: this.usbSeleccionada ? 17 : 0, nombre: null, rotulo: null, frecuencia: this.frecuencia?.pedida ?? 1000, ciclo: 50, amplitud: this.amplitud / 10 } : null,
      frecuenciaFijada: fijada,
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
      fiable: true,
      motivo: '',
      hold: false,
      // (as the owner saw on his unit: 0 Hz in the AC frame under about 1 V; the simulator cuts at 1 V)
      frecuencia: f === 'vac' ? (m.valor !== null && m.valor >= 1 ? Math.round(this.senal().f) : 0) : null,
      tick: hora,
      menu: { ...menu, variante: 0 },
      crudo: '',
    };
  }

  /** CH1's trace of the point's signal: 1 V/div, the time base that shows about five periods. */
  private traza(hora: number): Traza {
    const s = this.senal();
    const c = new Uint8Array(56);
    // (settings bytes as leerAjustes reads them: CH1 DC, 1 V/div (index 6), probe X1, CH1 on, time base index)
    c[0] = 1;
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
    const n = 1023;
    const muestras = new Uint8Array(n);
    let min = 255;
    let max = 0;
    for (let k = 0; k < n; k++) {
      const fase = (((k * dt * s.f) % 1) + 1) % 1;
      const v = s.v[Math.floor(fase * PUNTOS_ONDA) % PUNTOS_ONDA]!;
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
