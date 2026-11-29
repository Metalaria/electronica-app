// The FNIRSI 2C53T as a state machine: three instruments (oscilloscope, multimeter, DDS generator) chosen with
// MENU held, ten buttons and the arrow pad, as described in sections 21.3 and 21.17 of the book. 2.2: the keys do
// what the owner's key log of his unit (firmware V1.2.0) records, mode by mode (each method says which part).
// The acquisition itself is in ../motor/osciloscopio.ts; the drawing in dibujo.ts.

import {
  adquirir,
  autoHorizontal,
  autoVertical,
  espectro,
  medir,
  S_DIV,
  V_DIV,
  type Captura,
  type CanalOsc,
  type Disparo,
  type Entrada,
  type Espectro,
  type MedidasCanal,
} from '../motor/osciloscopio.ts';
import { DDS_INICIAL, DDS_LIMITES, FORMAS, limitarDds, type Dds } from '../motor/generador.ts';
import {
  FN_FUNCIONES,
  FN_BORNES,
  autoRango,
  mostrar,
  rangosCorrienteFn,
  valorExacto,
  estadistica,
  type Borne,
  type Funcion,
  type Lectura,
  type SenalDmm,
} from '../motor/dmm.ts';
import type { ModeloDmm } from '../motor/montaje.ts';

export type Modo = 'osc' | 'dmm' | 'gen';
/**
 * 2.2 (owner, 27-11, his unit in Spanish): the mode-selection screen's four modes in their order, from «Multímetro»
 * with ►. The simulated FNIRSI has no settings screen: «Configuración» is shown and says so when entered.
 */
export const MODOS_PANTALLA: { id: Modo | 'config'; nombre: string }[] = [
  { id: 'dmm', nombre: 'Multímetro' },
  { id: 'osc', nombre: 'Osciloscopio' },
  { id: 'gen', nombre: 'Generador de señal' },
  { id: 'config', nombre: 'Configuración' },
];
/** 2.2 (owner's log, 27-11): the frequency digits ◄ ► move through while editing it (units, tens, hundreds). */
const DIGITOS_FRECUENCIA = 3;
export type MenuOsc = null | 'ch1' | 'ch2' | 'disparo' | 'medidas' | 'funciones' | 'principal';

/**
 * 2.3 (fnirsi23): the real unit's twelve automatic measurements, as its screen labels them (firmware V1.2.0's label
 * table; photographs of the owner's unit show «Freq:1.00KHz», «Duty+:50.40%», «Wid-:», «Vp-p:312.0mV»), in the order
 * of that table. PRM, short, opens the grid where they are chosen per channel (photograph of the grid; FNIRSI's
 * manual: «parameter selection»); PRM held shows or hides them all (manual).
 */
export const MEDIDAS_FNIRSI = [
  { id: 'freq', etiqueta: 'Freq:' },
  { id: 'peri', etiqueta: 'Peri:' },
  { id: 'duty+', etiqueta: 'Duty+:' },
  { id: 'duty-', etiqueta: 'Duty-:' },
  { id: 'wid+', etiqueta: 'Wid+:' },
  { id: 'wid-', etiqueta: 'Wid-:' },
  { id: 'vmax', etiqueta: 'Vmax:' },
  { id: 'vmin', etiqueta: 'Vmin:' },
  { id: 'vpp', etiqueta: 'Vp-p:' },
  { id: 'amp', etiqueta: 'Amp:' },
  { id: 'vrms', etiqueta: 'Vrms:' },
  { id: 'avg', etiqueta: 'Avg:' },
] as const;
export type IdMedida = (typeof MEDIDAS_FNIRSI)[number]['id'];
/** The measurements shown at first on each channel (those the simulated screen showed before 2.3). */
const MEDIDAS_INICIALES: IdMedida[] = ['freq', 'peri', 'duty+', 'vpp', 'vrms', 'avg', 'vmax', 'vmin'];
export type Matematica = 'no' | 'suma' | 'resta' | 'producto' | 'fft1' | 'fft2';
export type Cursores = 'no' | 'tiempo' | 'tension';

export const MATES: { id: Matematica; nombre: string }[] = [
  { id: 'no', nombre: 'No' },
  { id: 'suma', nombre: 'CH1+CH2' },
  { id: 'resta', nombre: 'CH1−CH2' },
  { id: 'producto', nombre: 'CH1×CH2' },
  { id: 'fft1', nombre: 'FFT CH1' },
  { id: 'fft2', nombre: 'FFT CH2' },
];

/**
 * 2.2 (owner's key log on his unit, firmware V1.2.0): MENU held this long opens the mode-selection screen; a short
 * MENU no longer does.
 */
export const MENU_LARGO_MS = 1000;

/**
 * 2.2 (owner's key log): the multimeter's function entries 0 … 7 that ◄ ► step through (wrapping 7 → 0 and 0 → 7),
 * each one or more ids of FN_DMM_LISTA; MOVE toggles the variant inside an entry (logged on entry 1: DC → AC). The
 * order is the real unit's menu (state byte 5, lib/fnirsi-real/multimetro.ts): 0 Auto, 1 voltage, 2 continuity and
 * diode (continuity first, as logged), 3 Ω, 4 capacitance, 5 temperature, 6 mA, 7 A. The drawing has no temperature
 * probe, so entry 5 says so; entries 6 and 7 are the same functions on the mA and the 10A input.
 */
export const ENTRADAS_DMM: string[][] = [['auto'], ['vdc', 'vac'], ['cont', 'diodo'], ['ohm'], ['cap'], ['temp'], ['idc', 'iac'], ['idc', 'iac']];
/** The input each current entry expects (the real menu's mA and A entries). */
const BORNE_ENTRADA: Partial<Record<number, Borne>> = { 6: 'mA', 7: 'A' };

/** Arrow modes of the oscilloscope that SELECT cycles (2.2, owner's key log). */
export type ModoFlechas = 0 | 1 | 2;
/** Generator levels (2.2, owner's key log): the wave list, the settings list, editing a value. */
export type NivelGen = 0 | 1 | 2;
/** One vertical step of a position or of the trigger level: one sample count, 1/25 of a division (as the real unit). */
const PASO_VERTICAL = 1 / 25;
/** One horizontal step of the position in arrow modes 1 and 2: a tenth of a division. */
const PASO_HORIZONTAL = 1 / 10;

export const FN_DMM_LISTA: { id: string; nombre: string }[] = [
  { id: 'auto', nombre: 'Auto' },
  { id: 'vdc', nombre: 'DCV' },
  { id: 'vac', nombre: 'ACV' },
  { id: 'ohm', nombre: 'Ω' },
  { id: 'cont', nombre: 'Continuidad' },
  { id: 'diodo', nombre: 'Diodo' },
  { id: 'cap', nombre: 'Capacidad' },
  { id: 'temp', nombre: 'Temperatura' },
  { id: 'idc', nombre: 'DCA' },
  { id: 'iac', nombre: 'ACA' },
];

/** PRM held this long shows or hides the measurements (FNIRSI's manual); shorter, PRM opens their grid. */
export const PRM_LARGO_MS = 1000;

function canalInicial(on: boolean): CanalOsc {
  return { on, vDiv: 1, pos: 0, ac: false, sondaX10: true, menuX10: true, invertir: false };
}

export interface ItemMenu {
  nombre: string;
  valor: string;
  /** Changes the value one step (+1 / −1). */
  cambiar: (d: number) => void;
  /** 2.3: drawn in grey and skipped by the cursor (the generator's duty row on a wave without one). */
  inactivo?: boolean;
}

export class Fnirsi {
  encendido = $state(true);
  modo = $state<Modo>('osc');
  menu = $state<MenuOsc>(null);
  item = $state(0);

  // ---------------------------------------------------------------- oscilloscope
  canales = $state<CanalOsc[]>([canalInicial(true), canalInicial(false)]);
  activo = $state(0);
  /** MOVE held: the arrows move the trace instead of changing the scales. */
  mover = $state(false);
  sDiv = $state(1e-3);
  hpos = $state(0);
  disparo = $state<Disparo>({ modo: 'auto', fuente: 0, subida: true, nivel: 0 });
  run = $state(true);
  prm = $state(true);
  mates = $state<Matematica>('no');
  xy = $state(false);
  cursores = $state<Cursores>('no');
  /** Cursor positions in divisions (time: −6 … 6 from the centre; voltage: −4 … 4). */
  cur = $state({ a: -2, b: 2 });
  captura = $state.raw<Captura | null>(null);
  /** Single armed and waiting. */
  esperando = $state(false);
  /** 2.2: what the arrows do with no menu open (SELECT cycles it): 0 scales, 1 positions, 2 trigger level. */
  modoFlechas = $state<ModoFlechas>(0);
  /** 2.3: the measurements chosen in PRM's grid for CH1 and CH2. */
  medidasSel = $state<IdMedida[][]>([[...MEDIDAS_INICIALES], [...MEDIDAS_INICIALES]]);
  /** 2.3: the channel PRM's grid is choosing for. */
  canalMedidas = $state<0 | 1>(0);
  /** 2.3 (fnirsi23): how many times each key was pressed («prm», «prm-larga»…), for the lesson widget's goals. */
  acciones = $state<Record<string, number>>({});

  /** 2.3: counts a key press (the drawn instrument calls it for every key, short or held). */
  anotar(id: string): void {
    this.acciones = { ...this.acciones, [id]: (this.acciones[id] ?? 0) + 1 };
  }

  // ---------------------------------------------------------------- generator
  dds = $state<Dds>({ ...DDS_INICIAL });
  itemGen = $state(0);
  /** 2.2: the generator's level: 0 the wave list, 1 the settings rows, 2 editing the row under the cursor. */
  nivelGen = $state<NivelGen>(0);
  /** 2.2: the frequency digit being edited at level 2 (0 units, 1 tens, 2 hundreds): ▲ ▼ add or take 10^digito Hz. */
  digitoGen = $state(0);
  /** 2.2: one line on the mode screen after entering «Configuración» ('' says nothing). */
  avisoModos = $state('');

  // ---------------------------------------------------------------- multimeter
  fnDmm = $state(0);
  borne = $state<Borne>('V');
  rangoDmm = $state(0);
  fusibleMA = $state(true);
  lecturaDmm = $state<Lectura | null>(null);
  textoDmm = $state('');
  /** 2.2: HOLD (the blue centre key in the multimeter): the reading stays as it was. */
  holdDmm = $state(false);
  /**
   * 2.3 (FNIRSI's manual: the three boxes under the reading are the maximum, the minimum and the «average» of the
   * current range's readings, the average being (max + min) / 2, its Chinese text says): kept in SI, restarted when the
   * function or the range changes.
   */
  cajasDmm = $state<{ max: number; min: number; unidad: string; clave: string } | null>(null);

  // ---------------------------------------------------------------- derived values
  get escalasV(): number[] {
    return V_DIV.map((v) => v * (this.canales[this.activo]!.menuX10 ? 10 : 1));
  }

  medidas(k: number): MedidasCanal | null {
    const c = this.captura;
    const y = c?.y[k];
    return c && y ? medir(y, c.dt) : null;
  }

  espectro(): Espectro | null {
    const c = this.captura;
    if (!c) return null;
    const k = this.mates === 'fft1' ? 0 : this.mates === 'fft2' ? 1 : -1;
    const y = k >= 0 ? c.y[k] : null;
    return y ? espectro(y, c.dt) : null;
  }

  /** Math trace (sum, difference, product), in displayed volts (V² for the product). */
  trazaMates(): Float64Array | null {
    const c = this.captura;
    const a = c?.y[0];
    const b = c?.y[1];
    if (!c || !a || !b) return null;
    const out = new Float64Array(a.length);
    for (let i = 0; i < a.length; i++) {
      out[i] = this.mates === 'suma' ? a[i]! + b[i]! : this.mates === 'resta' ? a[i]! - b[i]! : a[i]! * b[i]!;
    }
    return out;
  }

  /** Cursor readings: Δt and 1/Δt, or the two voltages of the active channel and ΔV. */
  lecturaCursores(): { a: number; b: number; delta: number; inversa: number | null; unidad: string } | null {
    if (this.cursores === 'no') return null;
    if (this.cursores === 'tiempo') {
      const ta = this.cur.a * this.sDiv + this.hpos;
      const tb = this.cur.b * this.sDiv + this.hpos;
      const d = tb - ta;
      return { a: ta, b: tb, delta: d, inversa: d !== 0 ? 1 / Math.abs(d) : null, unidad: 's' };
    }
    const c = this.canales[this.activo]!;
    const va = (this.cur.a - c.pos) * c.vDiv;
    const vb = (this.cur.b - c.pos) * c.vDiv;
    return { a: va, b: vb, delta: vb - va, inversa: null, unidad: 'V' };
  }

  // ---------------------------------------------------------------- acquisition

  adquirir(entradas: Entrada[], inicio: number, fin: number): void {
    if (!this.encendido || this.modo !== 'osc') return;
    if (!this.run && !this.esperando) return;
    const c = adquirir(this.canales, entradas, this.sDiv, this.hpos, this.disparo, inicio, fin);
    if (!c) return;
    this.captura = c;
    if (this.disparo.modo === 'single' && c.disparada) {
      this.run = false;
      this.esperando = false;
    }
  }

  // ---------------------------------------------------------------- buttons

  /**
   * MENU, short press (2.2, owner's key log): it no longer opens the mode-selection screen (MENU held does:
   * menuLargo). The multimeter: nothing. The generator: one level back (editing → settings → wave list). The open
   * mode screen: closes it, as before. The oscilloscope: the functions menu (Math, cursors, X-Y), which SELECT opened
   * before SELECT became the arrow mode; the log does not record this key there.
   */
  pulsarMenu(): void {
    if (!this.encendido) return;
    if (this.menu === 'principal') {
      this.menu = null;
      return;
    }
    if (this.modo === 'gen') {
      if (this.nivelGen === 2) this.nivelGen = 1;
      else if (this.nivelGen === 1) {
        this.nivelGen = 0;
        this.itemGen = 0;
      }
      return;
    }
    if (this.modo === 'dmm') return;
    // 2.3 (owner's key log: after CH1, CH2, TRIGGER or PRM a short MENU brings the link back; FNIRSI's manual: «back»):
    // a short MENU closes the panel those keys opened
    if (this.menu === 'ch1' || this.menu === 'ch2' || this.menu === 'disparo' || this.menu === 'medidas') {
      this.menu = null;
      return;
    }
    this.menu = this.menu === 'funciones' ? null : 'funciones';
    this.item = 0;
  }

  /** MENU held (MENU_LARGO_MS): the mode-selection screen, in every mode, with the current mode marked. */
  menuLargo(): void {
    if (!this.encendido) return;
    this.menu = 'principal';
    this.item = MODOS_PANTALLA.findIndex((m) => m.id === this.modo);
    this.avisoModos = '';
  }

  /** The blue key or SELECT on the mode screen: enter the mode shown («Configuración»: one line, and stay). */
  private entrarModoMarcado(): void {
    const m = MODOS_PANTALLA[this.item]?.id ?? 'osc';
    if (m === 'config') {
      this.avisoModos = 'La configuración del aparato no está en el FNIRSI simulado.';
      return;
    }
    this.elegirModo(m);
  }

  pulsarCanal(k: 0 | 1): void {
    if (!this.encendido || this.modo !== 'osc') return;
    const id = k === 0 ? 'ch1' : 'ch2';
    if (this.menu === id) {
      this.menu = null;
      return;
    }
    if (!this.canales[k]!.on) this.canales[k]!.on = true;
    this.activo = k;
    this.menu = id;
    this.item = 0;
  }

  pulsarTrigger(): void {
    if (!this.encendido || this.modo !== 'osc') return;
    this.menu = this.menu === 'disparo' ? null : 'disparo';
    this.item = 0;
  }

  pulsarSelect(): void {
    if (!this.encendido) return;
    // (2.2: the mode menu first, in every mode — before, the multimeter and the generator took the key behind it)
    if (this.menu === 'principal') {
      this.entrarModoMarcado();
      return;
    }
    // (2.2, owner's key log: nothing in the multimeter and the generator; the arrow mode in the oscilloscope)
    if (this.modo !== 'osc') return;
    this.modoFlechas = ((this.modoFlechas + 1) % 3) as ModoFlechas;
  }

  /** PRM, short (2.3; FNIRSI's manual «parameter selection», a photograph of the grid): the measurements' grid. */
  pulsarPrm(): void {
    if (!this.encendido || this.modo !== 'osc') return;
    if (this.menu === 'medidas') {
      this.menu = null;
      return;
    }
    this.menu = 'medidas';
    this.canalMedidas = this.activo === 1 ? 1 : 0;
    this.item = 0;
  }

  /** PRM held (2.3, FNIRSI's manual): shows or hides the measurements. */
  prmLargo(): void {
    if (!this.encendido || this.modo !== 'osc') return;
    this.prm = !this.prm;
  }

  /**
   * MOVE, SELECT and TRIGGER held in the oscilloscope (2.3, FNIRSI's manual: quick access to the multimeter, the
   * oscilloscope and the signal generator). Not tried on the owner's unit.
   */
  accesoRapido(m: Modo): void {
    if (!this.encendido || this.modo !== 'osc' || this.menu === 'principal') return;
    this.elegirModo(m);
  }

  /**
   * MOVE, short press (2.2, owner's key log): the multimeter's variant inside its entry, both ways; in the
   * oscilloscope with both channels on, which channel ▲ ▼ act on (CH1 ⇄ CH2; with one channel on, nothing).
   */
  pulsarMove(): void {
    if (!this.encendido || this.menu === 'principal') return;
    if (this.modo === 'dmm') this.varianteDmm();
    else if (this.modo === 'osc' && !this.menu && this.canales[0]!.on && this.canales[1]!.on) this.activo = this.activo === 0 ? 1 : 0;
  }

  /** MOVE held: in the oscilloscope, the quick access to the multimeter (2.3, FNIRSI's manual). */
  moveLargo(): void {
    this.accesoRapido('dmm');
  }

  /**
   * The blue centre key (2.2, owner's key log): on the mode screen it enters the mode shown; in the multimeter it
   * toggles HOLD; in the generator it goes one level in (wave list → settings → editing); in the oscilloscope it is
   * RUN/STOP.
   */
  pulsarRun(): void {
    if (!this.encendido) return;
    if (this.menu === 'principal') {
      this.entrarModoMarcado();
      return;
    }
    if (this.modo === 'dmm') {
      this.holdDmm = !this.holdDmm;
      return;
    }
    if (this.modo === 'gen') {
      if (this.nivelGen === 0) {
        this.nivelGen = 1;
        this.itemGen = 1;
      } else if (this.nivelGen === 1) {
        this.nivelGen = 2;
        this.digitoGen = 0;
      }
      return;
    }
    if (this.modo !== 'osc') return;
    if (this.disparo.modo === 'single') {
      if (this.run || this.esperando) {
        this.run = false;
        this.esperando = false;
      } else {
        this.esperando = true;
        this.captura = null;
      }
      return;
    }
    this.run = !this.run;
  }

  /**
   * The blue key held (2.3, FNIRSI's manual: in the generator a long press starts and stops the output; the wave
   * drawn in grey means stopped). Elsewhere it does nothing.
   */
  azulLarga(): void {
    if (!this.encendido || this.modo !== 'gen' || this.menu === 'principal') return;
    this.dds = limitarDds({ ...this.dds, salida: !this.dds.salida });
  }

  pulsarAuto(entradas: Entrada[], fBase: number | null): void {
    if (this.modo !== 'osc') return;
    this.menu = null;
    if (fBase && fBase > 0) this.sDiv = autoHorizontal(fBase);
    const fuente = entradas.findIndex((e) => e !== null);
    for (let k = 0; k < 2; k++) {
      const e = entradas[k] ?? null;
      const c = this.canales[k]!;
      if (e === null) continue;
      c.on = true;
      const f = (c.menuX10 ? 10 : 1) / (c.sondaX10 ? 10 : 1) * (c.invertir ? -1 : 1);
      let max: number;
      let min: number;
      if (typeof e === 'number') max = min = e * f;
      else {
        const est = estadistica(e);
        const m1 = est.max * f;
        const m2 = est.min * f;
        max = Math.max(m1, m2);
        min = Math.min(m1, m2);
        if (c.ac) {
          const mid = (max + min) / 2;
          max -= mid;
          min -= mid;
        }
      }
      const v = autoVertical(max, min);
      c.vDiv = Math.max(v.vDiv, V_DIV[0]! * (c.menuX10 ? 10 : 1));
      c.pos = v.pos;
      if (k === Math.max(0, fuente)) this.disparo = { ...this.disparo, modo: 'auto', fuente: k as 0 | 1, nivel: (max + min) / 2 };
    }
    this.hpos = 0;
    this.run = true;
  }

  /** ▲ (+1) / ▼ (−1). */
  vertical(d: number): void {
    if (!this.encendido) return;
    // (2.2: ▲ ▼ move in the mode menu in every mode, as SELECT chooses in it)
    if (this.menu === 'principal') {
      const n = MODOS_PANTALLA.length;
      this.item = (this.item - d + n) % n;
      this.avisoModos = '';
      return;
    }
    if (this.modo === 'gen') {
      this.verticalGen(d);
      return;
    }
    // (2.2, owner's key log: ▲ ▼ do nothing in the multimeter, in every entry)
    if (this.modo === 'dmm') return;
    if (this.menu) {
      const n = this.itemsMenu().length;
      this.item = (this.item - d + n) % n;
      return;
    }
    const c = this.canales[this.activo]!;
    if (this.mover) {
      c.pos = Math.max(-4, Math.min(4, c.pos + d * 0.25));
      return;
    }
    if (this.modoFlechas === 1) {
      // The chosen channel's vertical position (MOVE chooses it with both on). The trigger level is kept in volts,
      // so its marker moves with the trigger channel's position and scale and not with the other channel's: as the
      // owner's log shows (trigger on CH1: the level changed with CH1's scale and position, not with CH2's).
      c.pos = Math.max(-4, Math.min(4, c.pos + d * PASO_VERTICAL));
      return;
    }
    if (this.modoFlechas === 2) {
      this.ponerMarcaDisparo(this.marcaDisparo() + d * PASO_VERTICAL);
      return;
    }
    // 2.2 (owner's key log): ▲ one index up the V/div list (index 0 = 10 mV, as the real unit), ▼ one index down
    const lista = this.escalasV;
    const i = lista.findIndex((v) => v >= c.vDiv * 0.999);
    const j = Math.max(0, Math.min(lista.length - 1, (i < 0 ? lista.length - 1 : i) + d));
    c.vDiv = lista[j]!;
  }

  /** Where the trigger level's marker is, in divisions from the centre of the screen. */
  private marcaDisparo(): number {
    const fc = this.canales[this.disparo.fuente]!;
    return this.disparo.nivel / fc.vDiv + fc.pos;
  }

  /** Moves the trigger level so that its marker is at `div` divisions from the centre of the screen. */
  private ponerMarcaDisparo(div: number): void {
    const fc = this.canales[this.disparo.fuente]!;
    this.disparo = { ...this.disparo, nivel: (div - fc.pos) * fc.vDiv };
  }

  /** ▲ (+1) / ▼ (−1) in the generator, by level (2.2, owner's key log). */
  private verticalGen(d: number): void {
    const items = this.itemsGen();
    if (this.nivelGen === 0) {
      // ▼ next wave, ▲ previous wave
      this.itemGen = 0;
      items[0]?.cambiar(-d);
      return;
    }
    if (this.nivelGen === 1) {
      // the cursor up and down the settings rows (the wave is level 0's); 2.3 (owner's key log: on a wave whose duty
      // row is grey, ▼ went from the frequency to the amplitude and ▲ back) it skips a grey row
      const n = items.length - 1;
      let k = Math.max(1, Math.min(n, this.itemGen)) - 1;
      for (let paso = 0; paso < n; paso++) {
        k = (k - d + n) % n;
        if (!items[k + 1]?.inactivo) break;
      }
      this.itemGen = k + 1;
      return;
    }
    const it = items[this.itemGen];
    if (!it) return;
    if (it.nombre === 'Frecuencia') this.dds = limitarDds({ ...this.dds, frecuencia: this.dds.frecuencia + d * 10 ** this.digitoGen });
    else it.cambiar(d);
  }

  /** ◄ (−1) / ► (+1). */
  horizontal(d: number): void {
    if (!this.encendido) return;
    // (2.2, owner's key log: ◄ ► change the mode shown on the mode screen, in every mode)
    if (this.menu === 'principal') {
      const n = MODOS_PANTALLA.length;
      this.item = (this.item + d + n) % n;
      this.avisoModos = '';
      return;
    }
    if (this.modo === 'gen') {
      // (only while editing a value; nothing in the wave list and the settings list)
      if (this.nivelGen !== 2) return;
      const it = this.itemsGen()[this.itemGen];
      // 2.2 (owner's log, 27-11): on the frequency ◄ goes to the more significant digit and ► to the less one
      if (it?.nombre === 'Frecuencia') this.digitoGen = Math.max(0, Math.min(DIGITOS_FRECUENCIA - 1, this.digitoGen - d));
      else it?.cambiar(d);
      return;
    }
    if (this.modo === 'dmm') {
      this.pasoEntradaDmm(d);
      return;
    }
    if (this.menu) {
      this.itemsMenu()[this.item]?.cambiar(d);
      return;
    }
    if (this.mover) {
      this.hpos = this.hpos - d * this.sDiv;
      return;
    }
    if (this.modoFlechas !== 0) {
      // the horizontal position, a tenth of a division a press
      this.hpos = this.hpos - d * PASO_HORIZONTAL * this.sDiv;
      return;
    }
    const i = S_DIV.findIndex((v) => v >= this.sDiv * 0.999);
    // ► shortens the time per division (expands the signal), ◄ lengthens it.
    const k = Math.max(0, Math.min(S_DIV.length - 1, (i < 0 ? S_DIV.length - 1 : i) - d));
    this.sDiv = S_DIV[k]!;
    this.hpos = 0;
  }

  elegirModo(m: Modo): void {
    // (2.2: the generator is entered at its wave list, level 0)
    if (m === 'gen' && this.modo !== 'gen') {
      this.nivelGen = 0;
      this.itemGen = 0;
    }
    this.modo = m;
    this.menu = null;
    this.item = 0;
  }

  // ---------------------------------------------------------------- menus

  itemsMenu(): ItemMenu[] {
    const m = this.menu;
    if (m === 'ch1' || m === 'ch2') {
      const k = m === 'ch1' ? 0 : 1;
      const c = this.canales[k]!;
      // 2.3 (photographs of the owner's unit: «Canal:», «Sonda:», «Acoplamiento:», «FFT:», in this order; English
      // firmware: «Channel:», «Probe:», «Coupling:», «FFT:»). No inversion and no bandwidth limit: the panel has
      // neither. The last row is not the instrument's: it is the switch on the probe itself, which the drawing has.
      const fftK = k === 0 ? 'fft1' : 'fft2';
      return [
        { nombre: 'Canal', valor: c.on ? 'ON' : 'OFF', cambiar: () => (c.on = !c.on) },
        {
          nombre: 'Sonda',
          valor: c.menuX10 ? 'X10' : 'X1',
          cambiar: () => {
            c.menuX10 = !c.menuX10;
            c.vDiv = c.vDiv * (c.menuX10 ? 10 : 0.1);
          },
        },
        { nombre: 'Acoplamiento', valor: c.ac ? 'AC' : 'DC', cambiar: () => (c.ac = !c.ac) },
        { nombre: 'FFT', valor: this.mates === fftK ? 'ON' : 'OFF', cambiar: () => (this.mates = this.mates === fftK ? 'no' : fftK) },
        { nombre: 'Conmutador de la sonda', valor: c.sondaX10 ? '×10' : '×1', cambiar: () => (c.sondaX10 = !c.sondaX10) },
      ];
    }
    if (m === 'disparo') {
      // 2.3 (photograph of the owner's unit: «Modo:», «Flanco:», «Canal:»): three rows; the level is not in the
      // panel, it moves with the arrows (SELECT's second and third modes)
      const d = this.disparo;
      const modos = ['auto', 'normal', 'single'] as const;
      return [
        {
          nombre: 'Modo',
          valor: { auto: 'Auto', normal: 'Normal', single: 'Single' }[d.modo],
          cambiar: (x) => {
            this.disparo = { ...d, modo: modos[(modos.indexOf(d.modo) + (x > 0 ? 1 : 2)) % 3]! };
            this.run = true;
            this.esperando = this.disparo.modo === 'single';
          },
        },
        { nombre: 'Flanco', valor: d.subida ? '↑ subida' : '↓ bajada', cambiar: () => (this.disparo = { ...d, subida: !d.subida }) },
        { nombre: 'Canal', valor: d.fuente === 0 ? 'CH1' : 'CH2', cambiar: () => (this.disparo = { ...d, fuente: d.fuente === 0 ? 1 : 0 }) },
      ];
    }
    if (m === 'medidas') {
      // 2.3: PRM's grid, as rows: the channel being chosen for, the twelve measurements, and «A-on» / «A-off»
      const k = this.canalMedidas;
      const sel = this.medidasSel[k]!;
      const filas: ItemMenu[] = [{ nombre: 'Canal', valor: k === 0 ? 'CH1' : 'CH2', cambiar: () => (this.canalMedidas = k === 0 ? 1 : 0) }];
      for (const md of MEDIDAS_FNIRSI)
        filas.push({
          nombre: md.etiqueta.replace(/:$/, ''),
          valor: sel.includes(md.id) ? 'ON' : 'OFF',
          cambiar: () => {
            const lista = this.medidasSel.map((x) => [...x]);
            lista[k] = sel.includes(md.id) ? sel.filter((x) => x !== md.id) : MEDIDAS_FNIRSI.map((x) => x.id).filter((x) => x === md.id || sel.includes(x));
            this.medidasSel = lista;
          },
        });
      filas.push({
        nombre: 'A-on / A-off',
        valor: sel.length === MEDIDAS_FNIRSI.length ? 'A-on' : sel.length === 0 ? 'A-off' : '',
        cambiar: (x) => {
          const lista = this.medidasSel.map((y) => [...y]);
          lista[k] = x > 0 ? MEDIDAS_FNIRSI.map((y) => y.id) : [];
          this.medidasSel = lista;
        },
      });
      return filas;
    }
    if (m === 'funciones') {
      const ciclo = <T>(lista: T[], v: T, x: number) => lista[(lista.indexOf(v) + (x > 0 ? 1 : lista.length - 1)) % lista.length]!;
      return [
        {
          nombre: 'Math',
          valor: MATES.find((x) => x.id === this.mates)!.nombre,
          cambiar: (x) => (this.mates = ciclo(MATES.map((q) => q.id), this.mates, x)),
        },
        {
          nombre: 'Cursores',
          valor: { no: 'No', tiempo: 'Tiempo', tension: 'Tensión' }[this.cursores],
          cambiar: (x) => {
            this.cursores = ciclo<Cursores>(['no', 'tiempo', 'tension'], this.cursores, x);
            this.cur = this.cursores === 'tension' ? { a: -1, b: 1 } : { a: -2, b: 2 };
          },
        },
        { nombre: 'Pantalla', valor: this.xy ? 'X-Y' : 'Y-T', cambiar: () => (this.xy = !this.xy) },
      ];
    }
    return [];
  }

  itemsGen(): ItemMenu[] {
    const d = this.dds;
    const poner = (x: Partial<Dds>) => (this.dds = limitarDds({ ...this.dds, ...x }));
    const items: ItemMenu[] = [
      {
        nombre: 'Forma',
        valor: FORMAS.find((f) => f.id === d.forma)!.nombre,
        cambiar: (x) => {
          const i = FORMAS.findIndex((f) => f.id === d.forma);
          poner({ forma: FORMAS[(i + x + FORMAS.length) % FORMAS.length]!.id });
        },
      },
      { nombre: 'Frecuencia', valor: '', cambiar: (x) => poner({ frecuencia: pasoFrecuencia(d.frecuencia, x) }) },
    ];
    // 2.3 (book 4.2 and the owner's key log): three settings rows, frequency, duty cycle and amplitude; the duty row
    // is used by the square and the sawtooth (its symmetry) and is grey on the other waves. The output is started and
    // stopped with the blue key held (azulLarga), not from a row.
    if (d.forma === 'cuadrada') items.push({ nombre: 'Ciclo', valor: `${d.ciclo} %`, cambiar: (x) => poner({ ciclo: d.ciclo + x * 5 }) });
    else if (d.forma === 'sierra') items.push({ nombre: 'Simetría', valor: `${d.simetria} %`, cambiar: (x) => poner({ simetria: d.simetria + x * 5 }) });
    else items.push({ nombre: 'Ciclo', valor: `${d.ciclo} %`, cambiar: () => {}, inactivo: true });
    items.push({ nombre: 'Amplitud', valor: '', cambiar: (x) => poner({ amplitud: Math.round((d.amplitud + x * 0.1) * 10) / 10 }) });
    return items;
  }

  // ---------------------------------------------------------------- multimeter

  /** 2.1: put the multimeter on a function of FN_DMM_LISTA by its id (the drawing following the real one). */
  elegirFuncionDmm(id: string): void {
    const k = FN_DMM_LISTA.findIndex((f) => f.id === id);
    if (k < 0 || k === this.fnDmm) return;
    this.fnDmm = k;
    this.entradaElegida = null;
    this.rangoDmm = 0;
  }

  /** 2.2: the entry of ENTRADAS_DMM the current function is in (0 = Auto). */
  get entradaDmm(): number {
    const id = FN_DMM_LISTA[this.fnDmm]?.id ?? 'auto';
    // Entries 6 and 7 share their functions: the one chosen with ◄ ► wins, otherwise the one for the input in use.
    const elegida = this.entradaElegida;
    if (elegida !== null && ENTRADAS_DMM[elegida]?.includes(id)) return elegida;
    if ((id === 'idc' || id === 'iac') && this.borne === 'A') return 7;
    return Math.max(0, ENTRADAS_DMM.findIndex((e) => e.includes(id)));
  }

  /** 2.2: the entry chosen with ◄ ► / MOVE (null: found from the function). */
  private entradaElegida = $state<number | null>(null);

  /** 2.2: forget the entry chosen with the keys (a function set from outside, e.g. a practice step). */
  olvidarEntradaDmm(): void {
    this.entradaElegida = null;
  }

  private ponerFuncionDmm(id: string, entrada: number | null = null): void {
    const k = FN_DMM_LISTA.findIndex((f) => f.id === id);
    if (k < 0) return;
    this.fnDmm = k;
    this.rangoDmm = 0;
    this.entradaElegida = entrada;
  }

  /** ► (+1) / ◄ (−1) in the multimeter: the next or the previous entry, wrapping 7 → 0 and 0 → 7, at its first variant. */
  pasoEntradaDmm(d: number): void {
    const n = ENTRADAS_DMM.length;
    const e = (this.entradaDmm + d + n) % n;
    this.ponerFuncionDmm(ENTRADAS_DMM[e]![0]!, e);
  }

  /** MOVE in the multimeter: the other variant of the current entry (entry 1: DC ⇄ AC); an entry with one, nothing. */
  varianteDmm(): void {
    const k = this.entradaDmm;
    const e = ENTRADAS_DMM[k]!;
    if (e.length < 2) return;
    const id = FN_DMM_LISTA[this.fnDmm]!.id;
    this.ponerFuncionDmm(e[(e.indexOf(id) + 1) % e.length]!, k);
  }

  /** The AUTO key in the multimeter: back to entry 0, Automático. */
  autoDmm(): void {
    if (!this.encendido || this.modo !== 'dmm' || this.menu === 'principal') return;
    this.ponerFuncionDmm('auto');
  }

  get funcionDmm(): Funcion | null {
    const id = FN_DMM_LISTA[this.fnDmm]!.id;
    if (id === 'auto') return FN_FUNCIONES.vdc!;
    const base = FN_FUNCIONES[id];
    if (!base) return null;
    if (base.medida === 'idc' || base.medida === 'iac') return { ...base, rangos: rangosCorrienteFn(this.borne, base.medida === 'iac') };
    return base;
  }

  /** What the multimeter is in the circuit (only in multimeter mode; otherwise its inputs are idle). */
  modeloDmm(): ModeloDmm {
    if (!this.encendido) return { tipo: 'abierto' };
    if (this.borne === 'mA') return this.fusibleMA ? { tipo: 'amperimetro', r: FN_BORNES.mA.r } : { tipo: 'abierto' };
    if (this.borne === 'A') return { tipo: 'amperimetro', r: FN_BORNES.A.r };
    if (this.modo !== 'dmm') return { tipo: 'abierto' };
    const fn = this.funcionDmm;
    if (!fn?.modelo) return { tipo: 'abierto' };
    return fn.modelo(Math.min(this.rangoDmm, fn.rangos.length - 1));
  }

  revisarFusible(irms: number): boolean {
    if (this.borne === 'mA' && this.fusibleMA && irms > FN_BORNES.mA.fusible) {
      this.fusibleMA = false;
      return true;
    }
    return false;
  }

  leerDmm(s: SenalDmm | null): void {
    if (this.modo !== 'dmm' || !this.encendido) return;
    // (2.2: HOLD keeps the reading and its line as they were)
    if (this.holdDmm) return;
    const id = FN_DMM_LISTA[this.fnDmm]!.id;
    const senal = s ?? { v: 0, i: 0 };
    const opc = { rangoPrimario: this.rangoDmm, dbmRef: 600, modoTemp: 0 };
    if (id === 'temp') {
      // The drawn multimeter has no temperature probe.
      this.lecturaDmm = null;
      this.textoDmm = 'Temperatura: sin sonda';
      return;
    }
    const esI = id === 'idc' || id === 'iac';
    if (esI !== (this.borne !== 'V')) {
      this.lecturaDmm = null;
      this.textoDmm = esI ? 'Punta roja en mA o 10A' : 'Punta roja en VΩ';
      return;
    }
    const borneEntrada = esI ? BORNE_ENTRADA[this.entradaDmm] : undefined;
    if (borneEntrada && this.entradaElegida !== null && borneEntrada !== this.borne) {
      this.lecturaDmm = null;
      this.textoDmm = borneEntrada === 'mA' ? 'Punta roja en mA' : 'Punta roja en 10A';
      return;
    }
    let fn = this.funcionDmm!;
    let { x, f } = valorExacto(fn, senal, opc);
    this.textoDmm = FN_DMM_LISTA[this.fnDmm]!.nombre;
    if (id === 'auto') {
      // Auto-detection of DC or AC voltage (it does not work below about 0.7 V, section 21.15.1).
      const ac = valorExacto(FN_FUNCIONES.vac!, senal, opc);
      if (Math.abs(x ?? 0) < 0.7 && (ac.x ?? 0) < 0.7) {
        this.lecturaDmm = null;
        this.textoDmm = 'Auto: < 0,7 V, elija la función';
        return;
      }
      if ((ac.x ?? 0) > Math.abs(x ?? 0)) {
        fn = FN_FUNCIONES.vac!;
        x = ac.x;
        f = ac.f;
        this.textoDmm = 'Auto · ACV';
      } else this.textoDmm = 'Auto · DCV';
    }
    if (fn.medida === 'cap' && x !== null && x < 0) x = 0;
    this.rangoDmm = autoRango(fn.rangos, x, this.rangoDmm);
    const r = Math.min(this.rangoDmm, fn.rangos.length - 1);
    this.lecturaDmm = mostrar(`2c53t:${fn.medida}:${r}`, fn.rangos[r]!, x, f, { sinSigno: fn.medida === 'cap' });
    // (2.3: MAX, MEAN and MIN of the current range's readings)
    const v = this.lecturaDmm.valor;
    const clave = `${fn.medida}:${r}`;
    if (v === null) return;
    const c = this.cajasDmm;
    this.cajasDmm = !c || c.clave !== clave ? { max: v, min: v, unidad: this.lecturaDmm.unidad, clave } : { ...c, max: Math.max(c.max, v), min: Math.min(c.min, v) };
  }
}

/** Frequency steps of the arrows: 1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8 per decade. */
const MANT = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8];
export function pasoFrecuencia(f: number, d: number): number {
  const lista: number[] = [];
  for (let e = 0; e <= 4; e++) for (const m of MANT) lista.push(Math.round(m * 10 ** e));
  lista.push(DDS_LIMITES.fMax);
  let i = lista.findIndex((v) => v >= f - 1e-9);
  if (i < 0) i = lista.length - 1;
  if (d > 0) i = lista[i]! > f + 1e-9 ? i : i + 1;
  else i = i - 1;
  return lista[Math.max(0, Math.min(lista.length - 1, i))]!;
}
