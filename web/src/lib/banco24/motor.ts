// The sweep engine (appendix M, practices 6, 8, 9 and 10): writes a table of 100 samples in the FNIRSI's generator
// with the one order the link has for it (0x04, ConexionFnirsi.enviarOnda, which reads the table back with 0x02
// inside the table and nothing else), waits while it records the FNIRSI's multimeter and the Brymen together, and
// writes the next. Nothing else is written in the instrument and nothing else is read from it. (2.5: the panel that
// runs it may set the generator's frequency before, with order 0x05, when the reader presses its button.)
//
// It runs against `DependenciasMotor`, so the tests drive it with a fake bench; motor-real.ts binds it to the app's
// two connections. Before writing anything it checks what the owner's tool checks (2-dic-2026): the FNIRSI in its
// multimeter, on the function the sweep needs, and its generator on «USB Wave». A link without the status stream
// does not say which waveform the generator plays: then the first write tells (the link answers with the waveform
// the instrument is on, and only reads the table back when it is the USB entry), and the sweep stops there.

import { TEXTO_PRM, type LecturaFnirsi } from '../fnirsi-real/multimetro.ts';
import type { LecturaReal, PantallaReal } from '../brymen-real/protocolo.ts';
import type { AjustesGenerador } from '../fnirsi-real/estado.ts';
import type { ModoFnirsi } from '../fnirsi-real/protocolo.ts';
import { altoBrymen, altoFnirsi } from '../guarda-medidor.ts';
import { guardadas } from '../fnirsi-real/ondas.ts';
import type { Lectura, Medidor, PasoRegistrado, Ventana } from './barrido.ts';
import type { PasoTabla } from './generador.ts';

export type FuncionVoltios = 'vdc' | 'vac';
export type FuncionBrymen = 'vdc' | 'vac' | 'ohm';

/** What the engine needs to know of the FNIRSI before starting. */
export interface EstadoFnirsiMotor {
  conectado: boolean;
  /** The link can write the generator's table (patch 4 on). */
  ondasAMedida: boolean;
  parche: number;
  /** Index of the menu entry that plays what is sent (0: the link has none). */
  entradaUsb: number;
  /** 2.5: also 'eleccion' and 'panel' (modes 0 and 9), seen with the link held. */
  modo: ModoFnirsi;
  /** 2.5: the link stays on the bus at a change of mode (no reconnection to wait for). */
  mantiene?: boolean;
  /** 2.5: the link can set the generator's frequency (patch 7). */
  frecuenciaUsb?: boolean;
  /** The multimeter's fresh reading, or null. */
  lectura: LecturaFnirsi | null;
  /** The generator's settings from the status stream (patch 3), or null when not known. */
  generador: AjustesGenerador | null;
}

export interface EstadoBrymenMotor {
  conectado: boolean;
  lectura: LecturaReal | null;
}

export interface Requisitos {
  /** null: the FNIRSI is not needed (a record of the Brymen alone). */
  fnirsi: FuncionVoltios | null;
  /** The generator plays the tables (a sweep); false for a record of the meters. Default true. */
  generador?: boolean;
  /** null: the sweep does not read the Brymen. */
  brymen: FuncionBrymen | null;
  /** Amplitude the generator must be set to (V), or null. */
  amplitud: number | null;
  /** Frequency the generator must be set to (Hz), or null. */
  frecuencia: number | null;
}

export interface Comprobacion {
  /** true: met; false: not met (the sweep does not start); null: cannot be known before the first write. */
  ok: boolean | null;
  texto: string;
}

const NOMBRE_FUNCION: Record<FuncionBrymen, string> = { vdc: 'tensión continua', vac: 'tensión alterna', ohm: 'resistencia' };

/** The FNIRSI's reading measures volts of this kind (and not in «Automático»: see the comments). */
export function fnirsiEn(l: LecturaFnirsi, f: FuncionVoltios): boolean {
  // (menu.funcion is the state's own: 1 DC V, 2 AC V; on 30-11 in Automático the event's word said AC V while it
  // measured DC, so the state is what is believed, as the decoder does)
  return l.funcion === f && l.menu.funcion === (f === 'vdc' ? 1 : 2) && l.pantalla.unidad === 'V';
}

export function brymenEn(l: LecturaReal, f: FuncionBrymen): boolean {
  const p: PantallaReal = l.principal;
  if (f === 'ohm') return p.unidad === 'Ω' && !l.continuidad;
  return p.unidad === 'V' && (f === 'vac' ? p.ac && !p.dc : p.dc && !p.ac);
}

/** The checks before a sweep, in order; the sweep starts only when none is false. */
export function comprobacionesPrevias(f: EstadoFnirsiMotor, b: EstadoBrymenMotor, q: Requisitos): Comprobacion[] {
  const c: Comprobacion[] = [];
  const gen = q.generador !== false;
  if (q.fnirsi === null) return [...comprobarBrymen(b, q)];
  const nf = NOMBRE_FUNCION[q.fnirsi];
  if (!f.conectado) {
    c.push({ ok: false, texto: 'Conecte el FNIRSI (con el firmware del enlace USB).' });
  } else {
    if (gen)
      c.push(
        f.ondasAMedida
          ? { ok: true, texto: `El enlace del FNIRSI puede escribir la tabla del generador (parche ${f.parche}).` }
          : { ok: false, texto: `El enlace de este FNIRSI (parche ${f.parche}) no puede escribir la tabla del generador: hace falta el parche 4 o posterior.` },
      );
    if (f.modo !== 'multimetro' && !f.lectura)
      c.push({
        ok: false,
        texto: f.mantiene
          ? 'Ponga el FNIRSI en su multímetro: el barrido lee el multímetro mientras el generador da la señal (el enlace sigue conectado: la aplicación ve el cambio en cuanto lo haga).'
          : 'Ponga el FNIRSI en su multímetro: el barrido lee el multímetro mientras el generador da la señal.',
      });
    // (2.5: the safety guard of the real meters, lib/guarda-medidor.ts; 3.1: with PRM on it only speaks from the
    // selector, never from the relative display, and PRM is said next)
    else if (f.lectura && altoFnirsi(f.lectura, 'V')) c.push({ ok: false, texto: altoFnirsi(f.lectura, 'V')! });
    else if (!f.lectura) c.push({ ok: false, texto: 'El multímetro del FNIRSI no está enviando lecturas: compruebe que está en multímetro.' });
    // (3.1: the PRM reference makes the reading relative: owner's note of 4-dic-2026, §7)
    else if (f.lectura.prm) c.push({ ok: false, texto: TEXTO_PRM });
    else if (f.lectura.hold) c.push({ ok: false, texto: 'El FNIRSI está en HOLD: quítelo.' });
    else if (f.lectura.menu.entrada === 0)
      c.push({ ok: false, texto: `El multímetro del FNIRSI está en Automático: elija ${nf} en su menú. (En Automático una captura del autor dio la palabra de alterna midiendo continua.)` });
    else if (!fnirsiEn(f.lectura, q.fnirsi)) c.push({ ok: false, texto: `Ponga el multímetro del FNIRSI en ${nf}: este barrido la necesita.` });
    else c.push({ ok: true, texto: `El multímetro del FNIRSI está en ${nf}.` });
    if (!gen) {
      // (a record: no generator checks)
    } else if (f.entradaUsb === 0) c.push({ ok: false, texto: 'El enlace de este FNIRSI no tiene la entrada «USB Wave» en el generador (parche 6): sin ella el barrido no puede comprobar que el generador da lo que se escribe.' });
    else if (!f.generador)
      c.push({ ok: null, texto: 'Seleccione «USB Wave» en el generador del FNIRSI. Sin el flujo de estado (parche 3) la aplicación no lo ve hasta la primera tabla: si no está, el barrido se para ahí.' });
    else if (f.generador.forma !== f.entradaUsb) c.push({ ok: false, texto: 'Seleccione «USB Wave» en el generador del FNIRSI: ahora reproduce otra forma de onda.' });
    else c.push({ ok: true, texto: 'El generador del FNIRSI está en «USB Wave».' });
    if (gen && q.amplitud !== null) {
      const a = q.amplitud.toFixed(1).replace('.', ',');
      if (f.generador) c.push(Math.abs(f.generador.amplitud - q.amplitud) < 0.05 ? { ok: true, texto: `Amplitud del generador: ${a} V.` } : { ok: false, texto: `Ponga la amplitud del generador en ${a} V (ahora ${f.generador.amplitud.toFixed(1).replace('.', ',')} V): las cifras de referencia se midieron así.` });
      else c.push({ ok: null, texto: `Ponga la amplitud del generador en ${a} V; la aplicación la comprueba con la primera tabla.` });
    }
    if (gen && q.frecuencia !== null) {
      const hz = `${q.frecuencia} Hz`;
      // (2.5: with order 0x05 (patch 7) the panel offers to set it from here: PanelEjecutar, FijarFrecuencia)
      const porUsb = f.frecuenciaUsb ? ` (o pulse «Poner el generador en ${hz} con el enlace»)` : '';
      if (f.generador) c.push(f.generador.frecuencia === q.frecuencia ? { ok: true, texto: `Frecuencia del generador: ${hz}.` } : { ok: false, texto: `Ponga el generador en ${hz}${porUsb} (ahora ${f.generador.frecuencia} Hz).` });
      else c.push({ ok: null, texto: `Ponga el generador en ${hz}${porUsb}: sin el flujo de estado (parche 3) la aplicación no puede comprobarlo.` });
    }
  }
  return [...c, ...comprobarBrymen(b, q)];
}

function comprobarBrymen(b: EstadoBrymenMotor, q: Requisitos): Comprobacion[] {
  const c: Comprobacion[] = [];
  if (q.brymen) {
    const nb = NOMBRE_FUNCION[q.brymen];
    if (!b.conectado) c.push({ ok: false, texto: 'Conecte el Brymen con su cable BU-86X.' });
    // (2.5: the safety guard of the real meters, lib/guarda-medidor.ts)
    else if (b.lectura && q.brymen !== 'ohm' && altoBrymen(b.lectura, 'V')) c.push({ ok: false, texto: altoBrymen(b.lectura, 'V')! });
    else if (!b.lectura) c.push({ ok: false, texto: 'El Brymen no envía lecturas: compruebe que está encendido y el cable bien encajado.' });
    else if (b.lectura.hold || b.lectura.rel || b.lectura.max || b.lectura.min) c.push({ ok: false, texto: 'Quite HOLD, REL, MAX o MIN del Brymen: el barrido necesita la lectura en vivo.' });
    else if (!brymenEn(b.lectura, q.brymen)) c.push({ ok: false, texto: `Ponga el Brymen en ${nb}.` });
    else c.push({ ok: true, texto: `El Brymen está en ${nb}.` });
  }
  return c;
}

// ------------------------------------------------------------------ the run

/** What a write of the table tells (ConexionFnirsi.enviarOnda). */
export interface Escrita {
  amplitud: number;
  forma: number;
  sonando: boolean;
  entrada: number;
}

export interface Muestra<T> {
  /** When it arrived (ms, the clock of `ahora`). */
  hora: number;
  lectura: T | null;
}

export interface DependenciasMotor {
  enviarOnda(muestras: number[]): Promise<Escrita>;
  fnirsi(): Muestra<LecturaFnirsi>;
  brymen(): Muestra<LecturaReal>;
  ahora(): number;
  esperar(ms: number): Promise<void>;
}

export interface OpcionesMotor {
  tablas: PasoTabla[];
  /** Seconds each table stays. */
  permanencia: number;
  ventana: Ventana;
  requisitos: Requisitos;
  /** Play the first table once before counting (the owner's tool does). */
  asentar: boolean;
  /** Polling period (ms). */
  periodo?: number;
}

export type FaseMotor = 'parado' | 'asentando' | 'midiendo' | 'terminado' | 'cancelado' | 'error';

export interface ProgresoMotor {
  fase: FaseMotor;
  /** Step being played (1…) and how many there are. */
  paso: number;
  total: number;
  /** Seconds since the start. */
  t: number;
  /** Error or end message (Spanish, «usted»). */
  mensaje: string;
}

/** No frame from the FNIRSI for this long while sweeping: the sweep stops (ms). */
export const SIN_FNIRSI_MS = 3000;
/** No packet from the Brymen for this long: the sweep stops (ms). */
export const SIN_BRYMEN_MS = 4000;

function deFnirsi(l: LecturaFnirsi, t: number): Lectura {
  const ok = l.fiable && !l.hold;
  return { t, valor: ok ? l.pantalla.valor : null, decimales: l.pantalla.decimales, prefijo: l.pantalla.prefijo, texto: l.pantalla.texto, frecuencia: l.frecuencia };
}

function deBrymen(l: LecturaReal, t: number): Lectura {
  const p = l.principal;
  return { t, valor: l.hold || l.rel ? null : p.valor, decimales: p.decimales, prefijo: p.prefijo, texto: p.texto, frecuencia: null };
}

export class MotorBarrido {
  pasos: PasoRegistrado[] = [];
  progreso: ProgresoMotor = { fase: 'parado', paso: 0, total: 0, t: 0, mensaje: '' };
  /** Amplitude the link scaled the tables by (V), once known. */
  amplitud: number | null = null;
  private cancelado = false;
  private t0 = 0;

  constructor(
    private readonly d: DependenciasMotor,
    private readonly o: OpcionesMotor,
    private readonly avisar: (p: ProgresoMotor, pasos: PasoRegistrado[]) => void = () => {},
  ) {}

  cancelar(): void {
    this.cancelado = true;
  }

  private s(): number {
    return (this.d.ahora() - this.t0) / 1000;
  }

  private fase(fase: FaseMotor, paso: number, mensaje = ''): void {
    this.progreso = { fase, paso, total: this.o.tablas.length, t: this.s(), mensaje };
    this.avisar(this.progreso, this.pasos);
  }

  /** Writes a table and checks it is the one playing. Throws with the reason. */
  private async escribir(t: PasoTabla): Promise<number[]> {
    const r = await this.d.enviarOnda(t.muestras);
    if (!r.sonando)
      throw new Error('El generador del FNIRSI no está en «USB Wave»: la tabla se ha guardado, pero no es la que suena. Seleccione «USB Wave» en el generador y vuelva a empezar.');
    const q = this.o.requisitos.amplitud;
    if (q !== null && Math.abs(r.amplitud - q) > 0.05)
      throw new Error(`El generador está a ${r.amplitud.toFixed(1).replace('.', ',')} V de amplitud y esta práctica se mide con ${q.toFixed(1).replace('.', ',')} V: cámbiela y vuelva a empezar.`);
    if (this.amplitud !== null && Math.abs(r.amplitud - this.amplitud) > 0.05) throw new Error('Se ha cambiado la amplitud del generador durante el barrido.');
    this.amplitud = r.amplitud;
    return guardadas(t.muestras, Math.round(r.amplitud * 10));
  }

  /** Records both meters until `hasta` (s since the start); throws when one stops sending. */
  private async registrar(paso: PasoRegistrado | null, hasta: number, ultimas: { f: number; b: number }): Promise<void> {
    const periodo = this.o.periodo ?? 50;
    const conBrymen = this.o.requisitos.brymen !== null;
    while (this.s() < hasta) {
      if (this.cancelado) return;
      await this.d.esperar(periodo);
      const ahora = this.d.ahora();
      const f = this.d.fnirsi();
      if (f.lectura && f.hora !== ultimas.f) {
        ultimas.f = f.hora;
        if (this.o.requisitos.fnirsi && !f.lectura.hold && f.lectura.fiable && !fnirsiEn(f.lectura, this.o.requisitos.fnirsi))
          throw new Error('El multímetro del FNIRSI ha cambiado de función durante el barrido.');
        paso?.lecturas.fnirsi.push(deFnirsi(f.lectura, (f.hora - this.t0) / 1000));
      } else if (ahora - ultimas.f > SIN_FNIRSI_MS) throw new Error('El FNIRSI ha dejado de enviar lecturas de su multímetro: el barrido se ha parado.');
      if (conBrymen) {
        const b = this.d.brymen();
        if (b.lectura && b.hora !== ultimas.b) {
          ultimas.b = b.hora;
          if (!brymenEn(b.lectura, this.o.requisitos.brymen!)) throw new Error('El Brymen ha cambiado de función durante el barrido.');
          paso?.lecturas.brymen.push(deBrymen(b.lectura, (b.hora - this.t0) / 1000));
        } else if (ahora - ultimas.b > SIN_BRYMEN_MS) throw new Error('El Brymen ha dejado de enviar lecturas: el barrido se ha parado.');
      }
    }
  }

  async ejecutar(): Promise<PasoRegistrado[]> {
    this.t0 = this.d.ahora();
    this.pasos = [];
    this.cancelado = false;
    const ultimas = { f: this.d.ahora(), b: this.d.ahora() };
    const { tablas, permanencia } = this.o;
    try {
      if (!tablas.length) throw new Error('El barrido no tiene pasos.');
      if (this.o.asentar) {
        this.fase('asentando', 0);
        await this.escribir(tablas[0]!);
        await this.registrar(null, this.s() + permanencia, ultimas);
      }
      for (let k = 0; k < tablas.length; k++) {
        if (this.cancelado) break;
        const t = tablas[k]!;
        this.fase('midiendo', k + 1);
        const g = await this.escribir(t);
        const paso: PasoRegistrado = { n: k + 1, nombre: t.nombre, muestras: t.muestras, guardadas: g, inicio: this.s(), fin: 0, lecturas: { fnirsi: [], brymen: [] } };
        this.pasos.push(paso);
        await this.registrar(paso, paso.inicio + permanencia, ultimas);
        paso.fin = this.s();
        this.avisar(this.progreso, this.pasos);
      }
      if (this.cancelado) {
        // (a step cut short keeps what it has; its end is now)
        const ultimo = this.pasos[this.pasos.length - 1];
        if (ultimo && !ultimo.fin) ultimo.fin = this.s();
        this.fase('cancelado', this.pasos.length, 'Barrido detenido. La última tabla sigue en el generador hasta que lo apague o cambie su forma de onda.');
      } else this.fase('terminado', this.pasos.length, 'Barrido terminado. La última tabla sigue en el generador hasta que lo apague o cambie su forma de onda.');
    } catch (e) {
      const ultimo = this.pasos[this.pasos.length - 1];
      if (ultimo && !ultimo.fin) ultimo.fin = this.s();
      this.fase('error', this.pasos.length, e instanceof Error && e.message ? e.message : 'El barrido se ha parado por un error.');
    }
    return this.pasos;
  }
}

/** Seconds a sweep takes (with the settling table). */
export function duracion(o: Pick<OpcionesMotor, 'tablas' | 'permanencia' | 'asentar'>): number {
  return (o.tablas.length + (o.asentar ? 1 : 0)) * o.permanencia;
}

export type { Medidor };

// ------------------------------------------------------------------ recording both meters, nothing written

export interface OpcionesRegistro {
  segundos: number;
  /** null: that meter is not required (its readings are kept if it sends them). */
  fnirsi: FuncionVoltios | 'cualquiera' | null;
  brymen: FuncionBrymen | 'cualquiera' | null;
  periodo?: number;
}

/**
 * Records the two meters for some seconds (practices 5, 7 and 9 a): nothing is written in the instrument. A meter that
 * is required and stops sending ends the record with a message; one not required is kept if it sends.
 */
export class RegistradorPareja {
  lecturas: Record<Medidor, Lectura[]> = { fnirsi: [], brymen: [] };
  progreso: ProgresoMotor = { fase: 'parado', paso: 0, total: 1, t: 0, mensaje: '' };
  private cancelado = false;

  constructor(
    private readonly d: Pick<DependenciasMotor, 'fnirsi' | 'brymen' | 'ahora' | 'esperar'>,
    private readonly o: OpcionesRegistro,
    private readonly avisar: (p: ProgresoMotor, l: Record<Medidor, Lectura[]>) => void = () => {},
  ) {}

  cancelar(): void {
    this.cancelado = true;
  }

  async ejecutar(): Promise<Record<Medidor, Lectura[]>> {
    const t0 = this.d.ahora();
    const s = () => (this.d.ahora() - t0) / 1000;
    let uf = this.d.fnirsi().hora;
    let ub = this.d.brymen().hora;
    let vf = t0;
    let vb = t0;
    let ultimoAviso = 0;
    this.lecturas = { fnirsi: [], brymen: [] };
    const fin = (fase: FaseMotor, mensaje: string) => {
      this.progreso = { fase, paso: 1, total: 1, t: s(), mensaje };
      this.avisar(this.progreso, this.lecturas);
    };
    this.progreso = { fase: 'midiendo', paso: 1, total: 1, t: 0, mensaje: '' };
    try {
      while (s() < this.o.segundos) {
        if (this.cancelado) return (fin('cancelado', 'Registro detenido.'), this.lecturas);
        await this.d.esperar(this.o.periodo ?? 50);
        const ahora = this.d.ahora();
        const f = this.d.fnirsi();
        if (f.lectura && f.hora !== uf) {
          uf = f.hora;
          vf = ahora;
          const q = this.o.fnirsi;
          if (q && q !== 'cualquiera' && f.lectura.fiable && !f.lectura.hold && !fnirsiEn(f.lectura, q)) throw new Error('El multímetro del FNIRSI ha cambiado de función durante el registro.');
          this.lecturas.fnirsi.push(deFnirsi(f.lectura, (f.hora - t0) / 1000));
        } else if (this.o.fnirsi && ahora - vf > SIN_FNIRSI_MS) throw new Error('El FNIRSI ha dejado de enviar lecturas de su multímetro: el registro se ha parado.');
        const b = this.d.brymen();
        if (b.lectura && b.hora !== ub) {
          ub = b.hora;
          vb = ahora;
          const q = this.o.brymen;
          if (q && q !== 'cualquiera' && !brymenEn(b.lectura, q)) throw new Error('El Brymen ha cambiado de función durante el registro.');
          this.lecturas.brymen.push(deBrymen(b.lectura, (b.hora - t0) / 1000));
        } else if (this.o.brymen && ahora - vb > SIN_BRYMEN_MS) throw new Error('El Brymen ha dejado de enviar lecturas: el registro se ha parado.');
        if (ahora - ultimoAviso > 500) {
          ultimoAviso = ahora;
          this.progreso = { fase: 'midiendo', paso: 1, total: 1, t: s(), mensaje: '' };
          this.avisar(this.progreso, this.lecturas);
        }
      }
      fin('terminado', 'Registro terminado.');
    } catch (e) {
      fin('error', e instanceof Error && e.message ? e.message : 'El registro se ha parado por un error.');
    }
    return this.lecturas;
  }
}
