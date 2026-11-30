// The Brymen BM869s as a state machine: selector, the six buttons (SELECT, RANGE, Δ/REL with the 500 000
// count mode on a long press, HOLD, CREST, REC), the red lead's jack, the fuses, and what the LCD shows for
// a signal. The book's description (section 53.7) and the manual's specifications (dmm.ts) are the reference.
//
// 2.3 (brymen23): brought in line with Brymen's user's manual (BM867s/BM869s, P/N 7M1C-1311-0000 of 2013 and
// 7M1C-1311-B000 of 2023; page numbers of the 2013 edition):
//   - every position remembers its last SELECT function, the dBm reference, the temperature mode and °C/°F as the
//     power-up default (pp. 5–11); 2.3.1: the owner's capture of 30-11 shows it on his unit (seven of ten positions
//     did not start at their first function, and V⎓ and Ω came back in the function they were left in);
//   - the 4–20 mA % is shown together with the DC mA reading (p. 11), on the secondary display (as the real meter's
//     packet has it), not as a SELECT step;
//   - temperature: SELECT toggles °C/°F; RANGE cycles T1, T2, T1 +T2, T1−T2 +T2 (T2 on the secondary) (p. 8);
//   - dBm: 20 reference impedances, 4…1200 Ω, the default shown for 1 s at power-up (p. 6);
//   - VFD: manual 500 V range by default (p. 5);
//   - REC: «R» and «MAX MIN AVG» on; short presses MAX → MIN → AVG; long press exits; a beep on a new MAX or MIN;
//     range and speed kept; at 50 000 counts in the 500 000-count mode (p. 12);
//   - CREST: «C» and «MAX»; short presses MAX ↔ MIN; long press exits; only on the 5000 µA, 500 mA, 10 A and voltage
//     ranges; voltage up-ranging stays on (p. 12);
//   - RANGE: no «MANU» annunciator (none in the manual nor in the packet): manual ranging only turns «AUTO» off (p. 13);
//   - power-on options: SELECT held while turning the meter on disables the auto power-off, RANGE held disables the
//     beeper, until the selector goes back to OFF (p. 13);
//   - auto power-off after about 17 minutes without activity (a control, or a reading above 9 % of range that is not
//     OL); SELECT, RANGE, Δ or HOLD wake it; disabled in REC and CREST (pp. 12–13, 17);
//   - backlight: SELECT held toggles it; it goes off by itself after about 32 s (the owner's 2014 edition and the
//     2013 one; the 2023 edition says about 256 s);
//   - BeepJack: a current jack with a non-current function beeps and shows «InEr» (p. 13);
//   - the power-on self-diagnostic messages «rE-O» and «C_Er» (p. 14), shown when a lesson sets them.

import {
  BM_FUNCIONES,
  BM_POSICIONES,
  BM_BORNES,
  autoRango,
  mostrar,
  rangosCorriente,
  valorExacto,
  type Borne,
  type Funcion,
  type Lectura,
  type Rango,
  type SenalDmm,
} from '../motor/dmm.ts';
import type { ModeloDmm } from '../motor/montaje.ts';

/** The manual's 20 dBm reference impedances (Ω), in RANGE's order (p. 6). */
export const DBM_REFERENCIAS = [4, 8, 16, 32, 50, 75, 93, 110, 125, 135, 150, 200, 250, 300, 500, 600, 800, 900, 1000, 1200];
/** RANGE's temperature modes (p. 8): T1, T2, T1 with T2 on the secondary, T1 − T2 with T2 on the secondary. */
export const MODOS_TEMP = ['T1', 'T2', 'T1 T2', 'T1−T2'];
/** Auto power-off: about 17 minutes idle (p. 17). */
export const APO_MS = 17 * 60 * 1000;
/** Backlight auto-off: about 32 s (the owner's 2014 edition of the manual; the 2023 one says about 256 s). */
export const LUZ_MS = 32 * 1000;
/** How long the dBm reference impedance is shown at power-up (p. 6). */
export const AVISO_DBM_MS = 1000;
/** How long a power-on self-diagnostic message is shown in the simulation (the manual gives no time). */
export const AVISO_DIAGNOSTICO_MS = 2000;
/**
 * Continuity: the manual's audible threshold is «between 20 and 200 Ω» (p. 18). The simulation needs one value inside
 * that range: 94 Ω is a third-party measurement of a BM869s (HKJ, lygte-info.dk), kept until the owner measures his.
 */
export const UMBRAL_CONTINUIDAD = 94;

/** The buttons, as the lesson widget and the action counters name them. */
export type BotonBm = 'select' | 'range' | 'delta' | 'hold' | 'crest' | 'rec';
/** A power-on self-diagnostic message (p. 14). */
export type DiagnosticoBm = '' | 'rE-O' | 'C_Er';

export interface PantallaBm {
  principal: Lectura | null;
  secundaria: Lectura | null;
  /** Bargraph (−1 … 1), null when hidden. */
  barra: number | null;
  /** Annunciators lit on the LCD. */
  marcas: string[];
  /** Text instead of digits (InEr, rE-O, C_Er, the dBm reference at power-up…). */
  mensaje: string | null;
  /** Continuity beeper on. */
  pitido: boolean;
}

/** Function of the rotary position + SELECT, with its ranges (current ranges depend on the jack). */
export function funcionDe(posId: string, id: string | null, borne: Borne): Funcion | null {
  if (!id) return null;
  // (the 4–20 mA % goes with the DC mA reading of the mA jack only)
  if (id === 'lazo' && (posId !== 'amA' || borne !== 'mA')) return null;
  const base = BM_FUNCIONES[id];
  if (!base) return null;
  if (base.medida === 'idc' || base.medida === 'iac' || base.medida === 'iacdc') {
    const pos = posId === 'ua' ? 'ua' : 'amA';
    return { ...base, rangos: rangosCorriente(pos, borne, base.medida !== 'idc') };
  }
  return base;
}

/** Functions where CREST works: the voltage and current ranges (p. 12). */
const CON_CREST = new Set(['vdc', 'vac', 'vacdc', 'vfd', 'idc', 'iac', 'iacdc']);

/** A temperature range in °F (p. 21: −58.0 … 1832.0 °F, 0.3 % + 3.0 °F). */
function enFahrenheit(r: Rango, diferencia: boolean): { rango: Rango; convertir: (c: number) => number } {
  return {
    rango: { ...r, max: 1832, unidad: '°F', exactitud: () => [0.3, 30] },
    convertir: (c) => (diferencia ? (c * 9) / 5 : (c * 9) / 5 + 32),
  };
}

export class Brymen {
  pos = $state(3);
  sub = $state(0);
  borne = $state<Borne>('V');
  manual = $state(false);
  /** Range index of the primary function (auto-ranging moves it). */
  rango = $state(0);
  rangoSec = $state(0);
  hold = $state(false);
  rel = $state<number | null>(null);
  alta = $state(false);
  /** REC: vista 0 = the reading with «MAX MIN AVG» all lit; 1 MAX, 2 MIN, 3 AVG. */
  rec = $state<{ max: number; min: number; suma: number; n: number; vista: number } | null>(null);
  /** CREST: vista 0 = MAX, 1 = MIN. */
  crest = $state<{ max: number; min: number; vista: number } | null>(null);
  /** Index into DBM_REFERENCIAS (600 Ω to start). */
  dbmRef = $state(15);
  modoTemp = $state(0);
  fahrenheit = $state(false);
  luz = $state(false);
  fusibleMA = $state(true);
  fusibleA = $state(true);
  /** Set when the selector is turned with the red lead in a current jack (BeepJack). */
  beepJack = $state(0);
  /** Short beeps other than the continuity buzzer (a new MAX or MIN in REC or CREST). */
  pitidos = $state(0);
  /** A button held down (pointer down, not yet up): what turning the meter on with it held does. */
  sostenido = $state<BotonBm | null>(null);
  /** Power-on options until the selector goes back to OFF (p. 13). */
  apoInhibido = $state(false);
  pitidoInhibido = $state(false);
  /** Asleep after the auto power-off. */
  dormido = $state(false);
  /** The self-diagnostic message the next power-up shows (a lesson sets it to show what it looks like). */
  diagnostico = $state<DiagnosticoBm>('');
  /**
   * How many times each control was used: «select», «select-larga», …, «encender-select», «encender-range», «girar»,
   * «borne»; and «apo» (it went to sleep) and «despertar» (woken by a short press).
   */
  acciones = $state<Record<string, number>>({});
  pantalla = $state<PantallaBm>({ principal: null, secundaria: null, barra: null, marcas: [], mensaje: null, pitido: false });

  /** The clock (a test or a lesson may replace it). */
  reloj: () => number = () => Date.now();
  /** Each position's last SELECT function: the power-up default (p. 5). */
  private memoria: Record<string, number> = {};
  private ultimaActividad = 0;
  private luzHasta = 0;
  private aviso: { texto: string; hasta: number } | null = null;

  get posicion() {
    return BM_POSICIONES[this.pos]!;
  }
  get ids(): [string, string | null] | null {
    return this.posicion.subs[this.sub] ?? null;
  }
  get primaria(): Funcion | null {
    const ids = this.ids;
    return ids ? funcionDe(this.posicion.id, ids[0], this.borne) : null;
  }
  get secundariaFn(): Funcion | null {
    const ids = this.ids;
    return ids ? funcionDe(this.posicion.id, ids[1], this.borne) : null;
  }
  get esCorriente(): boolean {
    return !!this.posicion.corriente;
  }
  /** Red lead in a current jack while the selector is not on a current function. */
  get errorBorne(): boolean {
    return this.borne !== 'V' && !this.esCorriente && this.posicion.id !== 'off';
  }
  /** Whether the meter beeps (not with the beeper disabled at power-on). */
  get suena(): boolean {
    return !this.pitidoInhibido;
  }

  private contar(accion: string): void {
    this.acciones = { ...this.acciones, [accion]: (this.acciones[accion] ?? 0) + 1 };
  }
  private actividad(): void {
    this.ultimaActividad = this.reloj();
  }
  /** A short press of SELECT, RANGE, Δ or HOLD wakes the meter from the auto power-off, and does nothing else (p. 13). */
  private despertar(): boolean {
    if (!this.dormido) return false;
    this.dormido = false;
    this.contar('despertar');
    this.actividad();
    return true;
  }

  // ---------------------------------------------------------------- controls

  girar(i: number): void {
    const n = BM_POSICIONES.length;
    const nuevo = Math.max(0, Math.min(n - 1, i));
    if (nuevo === this.pos) return;
    const desdeOff = this.posicion.id === 'off';
    this.contar('girar');
    this.memoria[this.posicion.id] = this.sub;
    this.pos = nuevo;
    this.sub = Math.min(this.memoria[this.posicion.id] ?? 0, Math.max(0, this.posicion.subs.length - 1));
    this.reiniciarModos();
    this.manual = false;
    this.rango = 0;
    this.rangoSec = 0;
    this.dormido = false;
    this.actividad();
    if (this.posicion.id === 'off') {
      // (the power-on options and the backlight end with the meter off)
      this.apoInhibido = false;
      this.pitidoInhibido = false;
      this.luz = false;
      this.aviso = null;
    } else if (desdeOff) this.encender();
    this.porDefecto();
    if (this.errorBorne) this.beepJack++;
  }

  /** Power-up: the button held at that moment (p. 13), the diagnostic message, the dBm reference for 1 s (p. 6). */
  private encender(): void {
    if (this.sostenido === 'select') {
      this.apoInhibido = true;
      this.contar('encender-select');
    } else if (this.sostenido === 'range') {
      this.pitidoInhibido = true;
      this.contar('encender-range');
    }
    const ahora = this.reloj();
    if (this.diagnostico) this.aviso = { texto: this.diagnostico, hasta: ahora + AVISO_DIAGNOSTICO_MS };
    else if (this.primaria?.medida === 'dbm') this.aviso = { texto: String(DBM_REFERENCIAS[this.dbmRef]), hasta: ahora + AVISO_DBM_MS };
  }

  /** Turning the meter on with a button held (the accessible path for what a hand does with both). */
  encenderCon(boton: BotonBm | null, posicion: number): void {
    if (this.posicion.id !== 'off') this.girar(0);
    const antes = this.sostenido;
    this.sostenido = boton;
    this.girar(posicion);
    this.sostenido = antes;
  }

  /** What a function starts with: VFD in the manual 500 V range (p. 5). */
  private porDefecto(): void {
    if (this.primaria?.medida === 'vfd') {
      this.manual = true;
      this.rango = 2;
    }
  }

  private reiniciarModos(): void {
    this.hold = false;
    this.rel = null;
    this.alta = false;
    this.rec = null;
    this.crest = null;
  }

  select(): void {
    if (this.despertar()) return;
    this.contar('select');
    this.actividad();
    // temperature: SELECT toggles °C/°F and does not change the function (p. 8)
    if (this.primaria?.medida === 'temp') {
      this.fahrenheit = !this.fahrenheit;
      return;
    }
    if (!this.posicion.subs.length) return;
    this.sub = (this.sub + 1) % this.posicion.subs.length;
    this.memoria[this.posicion.id] = this.sub;
    this.reiniciarModos();
    this.manual = false;
    this.rango = 0;
    this.porDefecto();
  }

  /**
   * 2.1: put the selector and its sub-function where the real meter is (brymen/sigueReal.ts): turned as by hand to the
   * position (the same resets and the same jack warning), then SELECT's sub-function set directly.
   */
  seguir(pos: number, sub: number): void {
    if (pos < 0 || pos >= BM_POSICIONES.length) return;
    this.girar(pos);
    const k = Math.max(0, Math.min(this.posicion.subs.length - 1, sub));
    if (k !== this.sub) {
      this.sub = k;
      this.memoria[this.posicion.id] = k;
      this.reiniciarModos();
      this.manual = false;
      this.rango = 0;
      this.rangoSec = 0;
    }
  }

  selectLargo(): void {
    this.contar('select-larga');
    this.actividad();
    this.luz = !this.luz;
    if (this.luz) this.luzHasta = this.reloj() + LUZ_MS;
  }

  range(): void {
    if (this.despertar()) return;
    this.contar('range');
    this.actividad();
    const fn = this.primaria;
    if (!fn) return;
    if (fn.medida === 'dbm') {
      this.dbmRef = (this.dbmRef + 1) % DBM_REFERENCIAS.length;
      return;
    }
    if (fn.medida === 'temp') {
      this.modoTemp = (this.modoTemp + 1) % MODOS_TEMP.length;
      return;
    }
    if (fn.rangos.length < 2) return;
    if (!this.manual) this.manual = true;
    else this.rango = (this.rango + 1) % fn.rangos.length;
    this.rel = null;
  }

  rangeLargo(): void {
    this.contar('range-larga');
    this.actividad();
    this.manual = false;
  }

  delta(): void {
    if (this.despertar()) return;
    this.contar('delta');
    this.actividad();
    if (this.rel !== null) this.rel = null;
    else this.rel = this.pantalla.principal?.valor ?? null;
  }

  /** Long press of Δ: 500 000 counts, only for direct DC voltage without the dual display. */
  deltaLargo(): void {
    this.contar('delta-larga');
    this.actividad();
    const ids = this.ids;
    if (ids && (ids[0] === 'vdc' || ids[0] === 'mvdc') && !ids[1]) this.alta = !this.alta;
  }

  pulsarHold(): void {
    if (this.despertar()) return;
    this.contar('hold');
    this.actividad();
    this.hold = !this.hold;
  }

  pulsarRec(): void {
    this.contar('rec');
    this.actividad();
    if (!this.rec) this.rec = { max: -Infinity, min: Infinity, suma: 0, n: 0, vista: 0 };
    else this.rec.vista = (this.rec.vista % 3) + 1;
  }

  recLargo(): void {
    this.contar('rec-larga');
    this.actividad();
    this.rec = null;
  }

  pulsarCrest(): void {
    this.contar('crest');
    this.actividad();
    if (this.crest) {
      this.crest.vista = (this.crest.vista + 1) % 2;
      return;
    }
    const fn = this.primaria;
    if (!fn || !CON_CREST.has(fn.medida)) return;
    this.crest = { max: -Infinity, min: Infinity, vista: 0 };
    // (current: the manual's CREST ranges are 5000 µA, 500 mA and 10 A — the top range of each jack)
    if (this.esCorriente && fn.rangos.length > 1) {
      this.manual = true;
      this.rango = fn.rangos.length - 1;
    }
  }

  crestLargo(): void {
    this.contar('crest-larga');
    this.actividad();
    this.crest = null;
  }

  ponerBorne(b: Borne): void {
    if (b === this.borne) return;
    this.borne = b;
    this.rango = 0;
    this.manual = false;
    this.contar('borne');
    this.actividad();
    if (this.errorBorne) this.beepJack++;
  }

  cambiarFusibles(): void {
    this.fusibleMA = true;
    this.fusibleA = true;
  }

  // ---------------------------------------------------------------- what it is in the circuit

  /** Electrical model between the leads: decided by the jack first (a shunt is a shunt), then the function. */
  modelo(): ModeloDmm {
    if (this.borne === 'mA') return this.fusibleMA ? { tipo: 'amperimetro', r: BM_BORNES.mA.r(this.posicion.id) } : { tipo: 'abierto' };
    if (this.borne === 'A') return this.fusibleA ? { tipo: 'amperimetro', r: BM_BORNES.A.r('') } : { tipo: 'abierto' };
    const fn = this.primaria;
    if (!fn || this.posicion.id === 'off' || this.esCorriente || this.dormido) return { tipo: 'abierto' };
    if (!fn.modelo) return { tipo: 'voltimetro', r: 10e6, c: 60e-12, mv: this.posicion.id.startsWith('mv') };
    const r = Math.min(this.rango, Math.max(0, fn.rangos.length - 1));
    return fn.modelo(r);
  }

  /** Whether the current through the shunt blows its fuse (RMS over the reading). */
  revisarFusible(irms: number): boolean {
    if (this.borne === 'mA' && this.fusibleMA && irms > BM_BORNES.mA.fusible) {
      this.fusibleMA = false;
      return true;
    }
    if (this.borne === 'A' && this.fusibleA && irms > BM_BORNES.A.fusible * 1.5) {
      this.fusibleA = false;
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- one reading (5 per second)

  leer(s: SenalDmm | null): void {
    const p = this.posicion;
    const vacia: PantallaBm = { principal: null, secundaria: null, barra: null, marcas: [], mensaje: null, pitido: false };
    if (p.id === 'off' || this.dormido) {
      this.pantalla = vacia;
      return;
    }
    const ahora = this.reloj();
    // (the first reading starts the idle count: a meter created on the bench is not asleep at once)
    if (!this.ultimaActividad) this.ultimaActividad = ahora;
    if (this.luz && ahora > this.luzHasta) this.luz = false;
    if (this.hold) return;
    if (this.aviso && ahora < this.aviso.hasta) {
      const marcas = this.primaria?.medida === 'dbm' && !this.diagnostico ? [`${this.aviso.texto} Ω`] : [];
      this.pantalla = { ...vacia, marcas, mensaje: this.aviso.texto };
      return;
    }
    this.aviso = null;
    if (this.errorBorne) {
      this.pantalla = { ...vacia, marcas: ['!'], mensaje: 'InEr', pitido: this.suena };
      return;
    }
    const fn = this.primaria;
    if (!fn) return;
    const marcas: string[] = [];
    const senal: SenalDmm = s ?? { v: 0, i: 0, c: null };
    const opciones = { rangoPrimario: this.rango, dbmRef: DBM_REFERENCIAS[this.dbmRef]!, modoTemp: this.modoTemp };
    const clave = `bm869s:${this.ids?.[0]}:`;
    // Current functions without the lead on a current jack read nothing (the shunt is not in the circuit).
    const sinCorriente = this.esCorriente && this.borne === 'V';
    let { x, f } = sinCorriente ? { x: 0, f: null } : valorExacto(fn, senal, opciones);
    if (fn.medida === 'cap' && x !== null && x < 0) x = 0;
    if (!this.manual && fn.rangos.length > 1) {
      const nuevo = autoRango(fn.rangos, x, this.rango);
      // (CREST keeps voltage up-ranging only: a peak must not be lost by going down a range)
      this.rango = this.crest ? Math.max(this.rango, nuevo) : nuevo;
    }
    const r = Math.min(this.rango, fn.rangos.length - 1);
    let rango: Rango = fn.rangos[r]!;
    // temperature in °F
    if (fn.medida === 'temp' && this.fahrenheit && x !== null) {
      const c = enFahrenheit(rango, this.modoTemp === 3);
      rango = c.rango;
      x = c.convertir(x);
    }
    // (REC works at 50 000 counts in the 500 000-count mode, p. 12)
    const alta = this.alta && !this.rec;
    let lectura = mostrar(clave + r, rango, x, f, { alta, sinSigno: fn.medida === 'cap' });

    // Relative (Δ): the reading minus the stored value.
    if (this.rel !== null && lectura.valor !== null) {
      lectura = mostrar(clave + r + 'rel', rango, lectura.valor - this.rel, f, { alta, ruido: false });
      marcas.push('Δ');
    }
    // REC: maximum, minimum, average of the readings («calculated over time»: the manual gives no formula; the
    // arithmetic mean of the readings is this simulation's choice).
    if (this.rec && lectura.valor !== null) {
      const v = lectura.valor;
      const nuevo = this.rec.n > 0 && (v > this.rec.max || v < this.rec.min);
      this.rec.max = Math.max(this.rec.max, v);
      this.rec.min = Math.min(this.rec.min, v);
      this.rec.suma += v;
      this.rec.n++;
      if (nuevo && this.suena) this.pitidos++;
      const vista = this.rec.vista;
      marcas.push('R', ...(vista === 0 ? ['MAX', 'MIN', 'AVG'] : [['MAX', 'MIN', 'AVG'][vista - 1]!]));
      if (vista) lectura = mostrar(clave + r, rango, [v, this.rec.max, this.rec.min, this.rec.suma / this.rec.n][vista]!, f, { ruido: false });
    } else if (this.rec) marcas.push('R', ...(this.rec.vista === 0 ? ['MAX', 'MIN', 'AVG'] : [['MAX', 'MIN', 'AVG'][this.rec.vista - 1]!]));
    // CREST: instantaneous peaks (1 ms), 5 000-count resolution.
    if (this.crest && s) {
      const serie = this.esCorriente ? s.i : s.v;
      const pk = typeof serie === 'number' ? { max: serie, min: serie } : picos(serie);
      const nuevo = Number.isFinite(this.crest.max) && (pk.max > this.crest.max || pk.min < this.crest.min);
      this.crest.max = Math.max(this.crest.max, pk.max);
      this.crest.min = Math.min(this.crest.min, pk.min);
      if (nuevo && this.suena) this.pitidos++;
      // (the voltage up-ranging stays on: a peak beyond the range moves it up, never down)
      let rc = rango;
      if (!this.manual && fn.rangos.length > 1) {
        const pico = Math.max(Math.abs(this.crest.max), Math.abs(this.crest.min));
        this.rango = Math.max(this.rango, autoRango(fn.rangos, pico * 1.002, this.rango));
        rc = fn.rangos[Math.min(this.rango, fn.rangos.length - 1)]!;
      }
      const val = this.crest.vista ? this.crest.min : this.crest.max;
      marcas.push('C', this.crest.vista ? 'MIN' : 'MAX');
      lectura = mostrar(clave + this.rango + 'crest', { ...rc, res: rc.res * 10 }, val, null, { ruido: false });
    }

    // Secondary display: the «+» function of the position; in temperature, T2 in the modes T1 +T2 and T1−T2 +T2.
    // 2.3.1: blank in CREST (the owner's capture of 30-11: CREST leaves the main display at four digits and the
    // secondary blank).
    let secundaria: Lectura | null = null;
    const fn2 = this.crest ? null : (this.secundariaFn ?? (fn.medida === 'temp' && this.modoTemp >= 2 ? fn : null));
    if (fn2) {
      const op2 = { ...opciones, rangoPrimario: fn.medida === 'hz' ? this.rangoSec : this.rango, modoTemp: fn2.medida === 'temp' ? 1 : opciones.modoTemp };
      let { x: x2, f: f2 } = sinCorriente ? { x: 0, f: null } : valorExacto(fn2, senal, op2);
      if (fn2.rangos.length > 1) this.rangoSec = autoRango(fn2.rangos, x2, this.rangoSec);
      const r2 = Math.min(this.rangoSec, fn2.rangos.length - 1);
      let rango2 = fn2.rangos[r2]!;
      if (fn2.medida === 'temp' && this.fahrenheit && x2 !== null) {
        const c = enFahrenheit(rango2, false);
        rango2 = c.rango;
        x2 = c.convertir(x2);
      }
      secundaria = mostrar(`bm869s:sec:${this.ids?.[1] ?? 't2'}:${r2}`, rango2, x2, f2);
    }

    // Annunciators.
    if (!this.manual && fn.rangos.length > 1) marcas.push('AUTO');
    if (alta) marcas.push('500000');
    const m = fn.medida;
    if (m === 'vdc' || m === 'idc' || m === 'diodo') marcas.push('DC');
    if (m === 'vac' || m === 'iac' || m === 'vfd' || m === 'dbm') marcas.push('AC');
    if (m === 'vacdc' || m === 'iacdc') marcas.push('AC+DC');
    if (m === 'vfd') marcas.push('VFD');
    if (m === 'cont') marcas.push('·)))');
    if (m === 'diodo') marcas.push('⏵');
    if (m === 'temp') marcas.push(MODOS_TEMP[this.modoTemp]!);
    if (m === 'dbm') marcas.push(`${DBM_REFERENCIAS[this.dbmRef]} Ω`);
    // (the secondary display has its own AC sign in the manual's LCD drawing)
    if (fn2 && (fn2.medida === 'vac' || fn2.medida === 'iac')) marcas.push('AC2');
    if (this.luz) marcas.push('luz');

    // Auto power-off: a reading above 9 % of range that is not OL counts as activity (p. 13).
    if (lectura.valor !== null && !lectura.ol && Math.abs(lectura.valor) > 0.09 * rango.max) this.actividad();
    if (!this.apoInhibido && !this.rec && !this.crest && ahora - this.ultimaActividad > APO_MS) {
      this.dormido = true;
      this.contar('apo');
      this.luz = false;
      this.pantalla = vacia;
      return;
    }

    // The bargraph hides when the secondary display shows a voltage or a current (book, section 53.7).
    const ocultaBarra = !!secundaria && /V|A$/.test(secundaria.unidad) && !/Hz/.test(secundaria.unidad);
    const pitido = this.suena && m === 'cont' && lectura.valor !== null && lectura.valor < UMBRAL_CONTINUIDAD;
    this.pantalla = {
      principal: lectura,
      secundaria,
      barra: ocultaBarra || m === 'hz' || m === 'hzlog' || m === 'ciclo' || m === 'dbm' ? null : lectura.barra,
      marcas,
      mensaje: null,
      pitido,
    };
  }
}

function picos(s: { y: Float64Array }): { max: number; min: number } {
  let max = -Infinity;
  let min = Infinity;
  for (const v of s.y) {
    if (v > max) max = v;
    if (v < min) min = v;
  }
  return { max, min };
}
