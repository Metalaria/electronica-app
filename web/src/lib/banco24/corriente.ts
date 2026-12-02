// Practice 3 of appendix M: the check before measuring a current.
//
// The app only reads the multimeter (the Brymen by its cable, or the FNIRSI's own) and goes through four readings,
// one after the other: the resistance that will limit the current (with the source disconnected), the source's
// voltage, the voltage after the resistor and, only then, the current, which it compares with voltage over
// resistance. It stops at the first one that does not agree and says why, and it passes no step with the circuit
// open: an open resistance (OL), probes in the air and a current of nothing are not readings. It moves from step to
// step by itself, with the readings: nobody presses anything. The method is the one the owner documented for his
// tool (Metalaria/fnirsi-2c53t-link, README, «current-check»); this is the app's own code and its own thresholds.
//
// Why: on 30-nov-2026 the owner's Brymen, in mA, was put between the source's row and ground instead of in series,
// and 258 mA flowed. His first run with a real meter (Brymen, 5 V of an Arduino, 1 kΩ, 1-dic-2026) passed with
// 996 Ω, 5.054 V before and after the resistor and 5.05 mA, 0.4 % under what those readings give.
// Plain TypeScript: it runs in Node too.

import type { LecturaReal } from '../brymen-real/protocolo.ts';
import { noEnVivo } from '../brymen-real/lectura.ts';
import type { LecturaFnirsi } from '../fnirsi-real/multimetro.ts';
import { formatoSI } from '../../componentes/grafica/formato.ts';
import { num, porcentaje } from './comun-b.ts';

/** One reading of either meter, as this check needs it. */
export interface LecturaComprobacion {
  magnitud: 'Ω' | 'V' | 'A' | 'otra';
  naturaleza: 'CC' | 'CA' | '';
  /** SI units; null for OL, a word or a blank display. */
  valor: number | null;
  /** Over range (OL): an open circuit in ohms. */
  abierto: boolean;
}

/** The Brymen's main display, when it is the live reading (not HOLD, REC with a recorded value, or CREST). */
export function deBrymen(l: LecturaReal | null): LecturaComprobacion | null {
  if (!l || l.hold || noEnVivo(l)) return null;
  const p = l.principal;
  const magnitud = p.unidad === 'Ω' || p.unidad === 'V' || p.unidad === 'A' ? p.unidad : 'otra';
  return { magnitud, naturaleza: p.ac && p.dc ? '' : p.ac ? 'CA' : p.dc ? 'CC' : '', valor: p.ol ? null : p.valor, abierto: p.ol };
}

/** The FNIRSI's multimeter, when its reading is «fiable» and not frozen by HOLD. */
export function deFnirsi(l: LecturaFnirsi | null): LecturaComprobacion | null {
  if (!l || l.hold || !l.fiable) return null;
  const f = l.funcion;
  const magnitud = f === 'ohm' ? 'Ω' : f === 'vdc' || f === 'vac' ? 'V' : f === 'madc' || f === 'maac' || f === 'adc' || f === 'aac' ? 'A' : 'otra';
  const naturaleza = f === 'vdc' || f === 'madc' || f === 'adc' ? 'CC' : f === 'vac' || f === 'maac' || f === 'aac' ? 'CA' : '';
  return { magnitud, naturaleza, valor: l.pantalla.ol ? null : l.pantalla.valor, abierto: l.pantalla.ol };
}

export interface OpcionesComprobacion {
  /** Most current the circuit may carry, A. */
  limite: number;
  /** Most voltage the source may have, V. */
  tensionMaxima: number;
  /** Seconds a step waits for its reading before it gives up. */
  espera: number;
}

export const OPCIONES_DEFECTO: OpcionesComprobacion = { limite: 0.02, tensionMaxima: 5.5, espera: 60 };

/** Readings that agree: the last four within 0.3 % of their mean. */
const SEGUIDAS = 4;
const ACUERDO = 0.003;
/** Under this a DC voltage is probes in the air, not a source (volts). */
const AIRE_V = 0.05;
/** Under this fraction of the expected current nothing flows yet (the ammeter is not in the circuit). */
const AIRE_A = 0.02;
/** The voltage after the resistor must be at least this fraction of the source's (nothing else drawing). */
const LLEGA = 0.98;
/** The current must be within this fraction of voltage over resistance. */
const TOLERANCIA_I = 0.1;
/** A single reading this many times the expected current stops the check at once. */
const PELIGRO_I = 1.5;

export type Paso = 1 | 2 | 3 | 4;
export type Fase = Paso | 'hecho' | 'parado';

export interface EstadoComprobacion {
  fase: Fase;
  /** What to do now (Spanish, «usted»). */
  indicacion: string;
  resistencia: number | null;
  fuente: number | null;
  tras: number | null;
  corriente: number | null;
  /** Voltage over resistance, A. */
  esperada: number | null;
  /** The last word: why it stopped, or that it passed. */
  conclusion: string | null;
  /** Each step's result, as said. */
  hechos: string[];
}

const ohmios = (r: number) => formatoSI(r, 'Ω', 4);
const voltiosTexto = (v: number) => formatoSI(v, 'V', 4);
const amperios = (a: number) => formatoSI(a, 'A', 3);

/** The four steps, fed with the meter's readings and the time (seconds). */
export class ComprobacionCorriente {
  readonly opciones: OpcionesComprobacion;
  private e: EstadoComprobacion;
  private ventana: number[] = [];
  private inicio: number | null = null;
  /** Step 2: the meter has reached DC volts. Step 3: the lead has left the source's point. Step 4: DC current seen. */
  private enFuncion = false;
  private salio = false;
  /** The last reading seen was in the step's function (DC volts in steps 2 and 3, DC current in step 4). */
  private ultimaEnFuncion = false;

  constructor(opciones: Partial<OpcionesComprobacion> = {}) {
    this.opciones = { ...OPCIONES_DEFECTO, ...opciones };
    this.e = {
      fase: 1,
      indicacion: INDICACION[1],
      resistencia: null,
      fuente: null,
      tras: null,
      corriente: null,
      esperada: null,
      conclusion: null,
      hechos: [],
    };
  }

  get estado(): EstadoComprobacion {
    return { ...this.e, hechos: [...this.e.hechos] };
  }

  private pasar(fase: Fase, indicacion: string): void {
    this.e.fase = fase;
    this.e.indicacion = indicacion;
    this.ventana = [];
    this.inicio = null;
    this.enFuncion = false;
    this.salio = false;
  }

  private parar(motivo: string): void {
    this.e.conclusion = motivo;
    this.pasar('parado', 'Comprobación parada. Corrija lo que se indica y empiece de nuevo.');
  }

  /** The last four readings agree: their mean; null otherwise. */
  private estable(v: number): number | null {
    this.ventana.push(v);
    if (this.ventana.length > SEGUIDAS) this.ventana.shift();
    if (this.ventana.length < SEGUIDAS) return null;
    const m = this.ventana.reduce((s, x) => s + x, 0) / SEGUIDAS;
    return this.ventana.every((x) => Math.abs(x - m) <= Math.abs(m) * ACUERDO) ? m : null;
  }

  /** One reading of the meter at `hora` seconds; null readings (not live) only advance the clock. */
  leer(l: LecturaComprobacion | null, hora: number): void {
    const fase = this.e.fase;
    if (fase === 'hecho' || fase === 'parado') return;
    if (this.inicio === null) this.inicio = hora;
    const tarde = hora - this.inicio > this.opciones.espera;
    if (fase === 1) this.paso1(l, tarde);
    else if (fase === 2) this.paso2(l, tarde);
    else if (fase === 3) this.paso3(l, tarde);
    else this.paso4(l, tarde);
  }

  private paso1(l: LecturaComprobacion | null, tarde: boolean): void {
    if (l && l.magnitud === 'Ω' && !l.abierto && l.valor !== null && l.valor > 0) {
      const r = this.estable(l.valor);
      if (r !== null) {
        this.e.resistencia = r;
        const maxima = this.opciones.tensionMaxima / r;
        if (maxima > this.opciones.limite)
          return this.parar(
            `Con ${voltiosTexto(this.opciones.tensionMaxima)} esa resistencia de ${ohmios(r)} deja pasar ${amperios(maxima)}, más que el límite de ${amperios(this.opciones.limite)}. Póngala mayor antes de seguir (no se ha pedido ninguna tensión).`,
          );
        this.e.hechos.push(`Paso 1: la resistencia mide ${ohmios(r)}.`);
        return this.pasar(2, INDICACION[2]);
      }
    } else if (l && l.magnitud === 'Ω' && l.abierto) this.ventana = [];
    if (tarde)
      this.parar(
        'No hay una resistencia estable entre las puntas: OL (circuito abierto) no es una lectura. Compruebe que el multímetro está en ohmios y que las puntas tocan los dos extremos de la resistencia, con la fuente desconectada.',
      );
  }

  private paso2(l: LecturaComprobacion | null, tarde: boolean): void {
    if (l) this.ultimaEnFuncion = l.magnitud === 'V' && l.naturaleza === 'CC';
    if (l && l.magnitud === 'V' && l.naturaleza === 'CC') {
      if (!this.enFuncion) {
        this.enFuncion = true;
        this.e.indicacion = INDICACION_FUENTE;
      }
      if (l.valor !== null && Math.abs(l.valor) >= AIRE_V) {
        const v = this.estable(l.valor);
        if (v !== null) {
          this.e.fuente = v;
          if (Math.abs(v) > this.opciones.tensionMaxima)
            return this.parar(`La fuente da ${voltiosTexto(v)}, más que los ${voltiosTexto(this.opciones.tensionMaxima)} que admite esta comprobación con esa resistencia. Bájela antes de seguir.`);
          this.e.hechos.push(`Paso 2: la fuente da ${voltiosTexto(v)}.`);
          return this.pasar(3, INDICACION[3]);
        }
      } else this.ventana = [];
    }
    if (tarde)
      this.parar(
        this.enFuncion && this.ultimaEnFuncion
          ? 'No hay una tensión continua estable en la fuente. Compruebe que está encendida y que las puntas tocan su salida y su masa.'
          : 'El multímetro no ha pasado a voltios de continua: la comprobación no le pide tocar la fuente hasta que lo esté.',
      );
  }

  private paso3(l: LecturaComprobacion | null, tarde: boolean): void {
    const fuente = this.e.fuente!;
    const enV = !!l && l.magnitud === 'V' && l.naturaleza === 'CC' && l.valor !== null;
    // The lead must leave the source's point first: the same reading there would pass this step without moving.
    if (l && !this.salio && (!enV || Math.abs(l.valor!) < AIRE_V || Math.abs(l.valor! - fuente) > Math.abs(fuente) * ACUERDO)) this.salio = true;
    if (this.salio && enV && Math.abs(l!.valor!) >= AIRE_V) {
      const v = this.estable(l!.valor!);
      if (v !== null) {
        this.e.tras = v;
        const r = this.e.resistencia!;
        const parte = v / fuente;
        if (parte < LLEGA) {
          const otro = (r * v) / (fuente - v);
          return this.parar(
            `Después de la resistencia solo llega el ${Math.round(parte * 100)} % de la tensión de la fuente (${voltiosTexto(v)} de ${voltiosTexto(fuente)}): hay otro camino a masa después de la resistencia, de unos ${ohmios(otro)}. Quítelo antes de poner el amperímetro.`,
          );
        }
        if (parte > 2 - LLEGA)
          return this.parar(`Después de la resistencia hay más tensión (${voltiosTexto(v)}) que en la fuente (${voltiosTexto(fuente)}): no es el mismo circuito. Revise el montaje.`);
        this.e.hechos.push(`Paso 3: después de la resistencia hay ${voltiosTexto(v)}.`);
        this.e.esperada = fuente / r;
        return this.pasar(4, INDICACION[4]);
      }
    } else if (this.salio) this.ventana = [];
    if (tarde)
      this.parar(
        this.salio
          ? 'No hay una tensión continua estable después de la resistencia. Compruebe que la punta roja toca el extremo de la resistencia y la negra la masa.'
          : 'No hay una tensión continua estable después de la resistencia: la punta no se ha movido del punto de la fuente.',
      );
  }

  private paso4(l: LecturaComprobacion | null, tarde: boolean): void {
    const esperada = this.e.esperada!;
    if (l && l.magnitud === 'A' && l.valor !== null && Math.abs(l.valor) > esperada * PELIGRO_I) {
      this.e.corriente = l.valor;
      return this.parar(
        `¡Pasan ${amperios(Math.abs(l.valor))}, MÁS de lo que deja pasar la resistencia (${amperios(esperada)})! Quite las puntas ya: el amperímetro no está en serie, está entre la fuente y masa (así pasaron 258 mA en el banco del autor el 30-nov-2026).`,
      );
    }
    if (l) this.ultimaEnFuncion = l.magnitud === 'A' && l.naturaleza === 'CC';
    if (l && l.magnitud === 'A' && l.naturaleza === 'CC') {
      this.enFuncion = true;
      if (l.valor !== null && Math.abs(l.valor) >= esperada * AIRE_A) {
        const i = this.estable(Math.abs(l.valor));
        if (i !== null) {
          this.e.corriente = i;
          const d = i / esperada - 1;
          const comparacion = `${amperios(i)}, ${porcentaje(d * 100, 1)} respecto a los ${amperios(esperada)} que dan ${voltiosTexto(this.e.fuente!)} entre ${ohmios(this.e.resistencia!)}`;
          if (d > TOLERANCIA_I) return this.parar(`Pasa más corriente de la esperada: ${comparacion}. Revise el montaje antes de seguir.`);
          if (d < -TOLERANCIA_I)
            return this.parar(`Pasa menos corriente de la esperada: ${comparacion}. Puede haber un mal contacto o el amperímetro en una escala que no es la suya.`);
          this.e.hechos.push(`Paso 4: la corriente es ${comparacion}.`);
          this.e.conclusion = `Comprobación superada: ${comparacion}.`;
          return this.pasar('hecho', 'Puede medir la corriente: el amperímetro está en serie.');
        }
      } else this.ventana = [];
    }
    if (tarde)
      this.parar(
        this.enFuncion && this.ultimaEnFuncion
          ? 'No pasa una corriente estable: el amperímetro marca nada o casi nada. Compruebe que está en serie, con el circuito cerrado a través de él.'
          : 'El multímetro no ha pasado a corriente continua (una corriente alterna no vale aquí): ponga la función de mA de continua.',
      );
  }
}

export const INDICACION: Record<Paso, string> = {
  1: 'Paso 1 de 4. Con la fuente DESCONECTADA del circuito, ponga el multímetro en ohmios y mida la resistencia que limitará la corriente: una punta en cada extremo.',
  2: 'Paso 2 de 4. Ponga el multímetro en voltios de continua.',
  3: 'Paso 3 de 4. Deje la negra en masa y lleve la punta roja al extremo de la resistencia donde irá el amperímetro (sin el amperímetro puesto).',
  4: 'Paso 4 de 4. Pase el multímetro a corriente continua (mA), con las puntas en sus bornes de corriente. Abra el circuito en ese extremo de la resistencia y cierre el hueco con el amperímetro: EN SERIE, nunca entre la fuente y masa.',
};
const INDICACION_FUENTE = 'Paso 2 de 4. Ahora conecte la fuente y mida su tensión: punta negra en su masa y roja en su salida.';

/** «0,4 %» for a reference text. */
export function textoDiferencia(medida: number, esperada: number): string {
  return `${num(Math.abs((medida / esperada - 1) * 100), 1)} %`;
}
