// 4.0 (app40b): a class's bench measurement — the learner's own circuit measured with HIS bench (the instruments he
// chose in «Banco»), through the 3.0 machinery: a recipe of the contract of lib/banco30/tipos.ts run by its executor
// (lib/banco30/ejecutor.ts, over the real connections, or the simulated bench of the tests), with the rules of
// «Del esquema a la medida» (lib/medida30/receta.ts):
//   - the only things the app writes in the FNIRSI are the generator's table (a sine, order 0x04) and its frequency
//     (order 0x05, 1..50 000 Hz); its amplitude and the learner's own DC supply are manual steps; the generator's
//     output is left on before the FNIRSI goes to its multimeter or oscilloscope (owner, 3-dic-2026); 4.1: with the
//     user's leave for the keys, the executor turns it on itself (the blue key held) when it finds it off;
//   - 4.1: a point the executor marked `tocado` (keys of the FNIRSI pressed during its readings) is not used;
//   - every point is taken against ground: whether the FNIRSI multimeter's input is isolated from its USB ground (and
//     its COM from the generator's ground) has NOT been checked (owner's note, ENCARGO_40 point 13), so the app never
//     asks for a floating measurement with the generator or the USB connected;
//   - one line per clip and per probe; the safety guard of the meters is the executor's, before every reading;
//   - the Brymen measures when the bench has it (the reference), else the FNIRSI's multimeter; a ratio by oscilloscope
//     takes CH1 and CH2 of the FNIRSI, each as the rms of its FUNDAMENTAL at the generator's frequency (the sine fit of
//     practice M.1, magnitude «Vfund» of lib/banco30/lecturas.ts; app40f): the book measures the pilot's gain so
//     (apN#110), because with some 9.7 mV peak to peak on CH1 the trace's noise inflates a plain rms by several percent.
// Then the result with its uncertainty (incertidumbre.ts): value ± U, with the balance of its terms. Pure: runs in Node.

import type { EleccionInstrumentos, Instrumento, Paso, ResultadoReceta, SerieResultado } from '../../banco30/tipos.ts';
import type { BancoReferencia } from '../../banco24/referencia.ts';
import type { PerfilAprendido } from '../../perfil30/aprendizaje.ts';
import { cociente, factorCanales, lecturaCanal, lecturaMultimetro, propagar, type Balance, type Entrada } from './incertidumbre.ts';
import { PERIODOS_MINIMOS_FUNDAMENTAL } from '../../banco30/lecturas.ts';
import { MUESTRAS_POR_DIVISION, MUESTRAS_REGISTRO, segundosPorDivision } from '../../fnirsi-real/osciloscopio.ts';

/** What a class measures on the bench (the `banco` of an «escalera», a «diseno», or an «incertidumbre» card). */
export interface MedidaBanco {
  /**
   * «tension»: one voltage of a point against ground; «diferencia»: a − b of two points (each against ground);
   * «ganancia»: the ratio salida/entrada of two AC voltages (with `signo` for an inverting stage); 4.1 (app41-motor4)
   * «corriente»: the current through a branch, with the Brymen in series between the two ends where the learner opens
   * the circuit (`puntos`: where the current comes in, where it goes out). Only the Brymen: the FNIRSI multimeter's COM
   * is tied to the USB's ground and to the generator's (measured by the author), so it is never put in series.
   */
  tipo: 'tension' | 'diferencia' | 'ganancia' | 'corriente';
  /** DC or AC volts (tension, diferencia); a ratio is always AC; a current, DC or AC amperes (4.1). */
  funcion?: 'V DC' | 'V AC' | 'A DC' | 'A AC';
  /**
   * For a ratio: the FNIRSI's oscilloscope (CH1 the input, CH2 the output) or a multimeter (one point after the other).
   * For a voltage (app40f): «osciloscopio» takes the PEAK TO PEAK of one point on CH1 (a ripple: apN#186, «tu medida, con
   * el FNIRSI en acoplamiento AC»), with the generator playing; without it, a multimeter.
   */
  metodo?: 'osciloscopio' | 'multimetro';
  /** A voltage by oscilloscope: the coupling the learner sets on CH1 (a manual step; the app cannot set it). */
  acoplamiento?: 'AC' | 'DC';
  /** The points, by where they are on the learner's board («la base del transistor»): [a] or [a, b] / [entrada, salida]. */
  puntos: { rotulo: string }[];
  /** The learner's DC supply (a manual step, never set by the app): what to connect, in words with values of the model. */
  alimentacion?: string;
  /** AC: the generator. `frecuencia` a value of the model (Hz, whole hertz 1..50 000); `amplitud` what to set, in words. */
  generador?: { frecuencia: string; amplitud: string; entrada: string };
  /**
   * Volts per division the learner is asked to set on CH1 and CH2 (a ratio by oscilloscope), when the class gives them;
   * a voltage by oscilloscope takes the first (CH1).
   */
  voltios_div?: [number, number];
  /** Stable readings per point (2..20; default 5). */
  lecturas?: number;
  /** The quantity's sign (the bench gives magnitudes: −1 for an inverting stage). */
  signo?: 1 | -1;
}

export const LECTURAS_DEFECTO = 5;

/** What each channel of a ratio by oscilloscope is: the rms of the fundamental at the generator's frequency (app40f). */
export const MAGNITUD_CANAL = 'Vfund';

/** The series of the recipe (ids in the result). */
export const SERIES = { a: 'a', b: 'b', fuente: 'fuente' } as const;

export interface RecetaMedida {
  figura: { receta: Paso[] | null; requiere: { fnirsi: boolean; brymen: boolean }; sin_receta?: string };
  /** The instrument of the measurement. */
  instrumento: Instrumento;
  /** The generator's frequency asked (Hz), or null in DC. */
  frecuencia: number | null;
  avisos: string[];
}

const lista = (v: string[]) => v.join('\n');
/** «a la base», «al colector» (a + el is «al» in Spanish). */
const aRotulo = (r: string) => (/^el\s/.test(r) ? `al ${r.slice(3)}` : `a ${r}`);
const hz = (v: number) => `${String(v).replace('.', ',')} Hz`;

/** The probes of a multimeter on a point against ground, one line each. */
function puntas(i: Instrumento, rotulo: string): string[] {
  return i === 'brymen'
    ? [`Punta roja del Brymen (borne V) a ${rotulo}.`, 'Punta negra del Brymen (COM) a masa.']
    : [`Punta roja del multímetro del FNIRSI a ${rotulo}.`, 'Punta negra (COM) del multímetro del FNIRSI a masa.'];
}

/**
 * The recipe of a measurement for the bench the learner chose. `valores`: the class's model (the generator's frequency
 * is one of its values). A ratio by oscilloscope needs the FNIRSI; anything else takes the Brymen when the bench has it.
 */
export function recetaMedida(m: MedidaBanco, valores: Readonly<Record<string, number>>, eleccion: EleccionInstrumentos): RecetaMedida {
  const avisos: string[] = [];
  const lecturas = Math.max(2, Math.min(20, Math.round(m.lecturas ?? LECTURAS_DEFECTO)));
  const porOsciloscopio = m.tipo === 'ganancia' && m.metodo === 'osciloscopio';
  // (app40f: one voltage's peak to peak on CH1, a ripple)
  const ppOsciloscopio = m.tipo === 'tension' && m.metodo === 'osciloscopio';
  const corriente = m.tipo === 'corriente';
  const instrumento: Instrumento = porOsciloscopio || ppOsciloscopio ? 'fnirsi' : corriente || eleccion.brymen ? 'brymen' : 'fnirsi';
  const vacio = (motivo: string): RecetaMedida => ({ figura: { receta: null, requiere: { fnirsi: false, brymen: false }, sin_receta: motivo }, instrumento, frecuencia: null, avisos });
  if (!eleccion.fnirsi && !eleccion.brymen) return vacio('Su banco no tiene ningún aparato elegido: elija el FNIRSI, el Brymen o los dos en «Banco».');
  // (4.1, app41-motor4: a current, only with the Brymen in series — it floats; the FNIRSI's COM does not)
  if (corriente && !eleccion.brymen)
    return vacio('Esta corriente se mide con el Brymen en serie, y su banco no usa el Brymen. El multímetro del FNIRSI no se pone en serie: su COM está unido a la masa del USB y a la del generador.');
  if (porOsciloscopio && !eleccion.fnirsi) return vacio('Esta medida usa los dos canales del osciloscopio del FNIRSI, y su banco no usa el FNIRSI.');
  if (ppOsciloscopio && !eleccion.fnirsi) return vacio('Esta medida usa el osciloscopio del FNIRSI, y su banco no usa el FNIRSI.');
  const ac = m.tipo === 'ganancia' || m.funcion === 'V AC' || m.funcion === 'A AC' || ppOsciloscopio;
  const pasos: Paso[] = [];
  const preparar = (): Paso => (instrumento === 'brymen' ? { accion: 'brymen', funcion: ac ? 'V AC' : 'V DC' } : { accion: 'modo', instrumento: 'fnirsi', modo: 'multimetro' });
  let frecuencia: number | null = null;
  if (corriente) {
    // (the Brymen goes in series BEFORE the supply is switched on: the circuit is opened with everything off)
    const [ent, sal] = m.puntos;
    pasos.push({ accion: 'brymen', funcion: ac ? 'A AC' : 'A DC' });
    pasos.push({
      accion: 'manual',
      texto: lista([
        `Con la alimentación apagada${ac ? ' y el generador desconectado' : ''}, abra el circuito entre ${ent!.rotulo} y ${sal!.rotulo}.`,
        `Punta roja del Brymen, en el borne µA·mA, ${aRotulo(ent!.rotulo)} (por donde entra la corriente).`,
        `Punta negra del Brymen (COM) ${aRotulo(sal!.rotulo)}.`,
        'Selector del Brymen en µA o en A mA: el Brymen queda en serie, sin tocar masa.',
        'Pulse «Hecho».',
      ]),
    });
  }
  if (m.alimentacion) pasos.push({ accion: 'manual', texto: lista(['La aplicación no puede poner su fuente de alimentación: póngala usted.', m.alimentacion, 'Encienda la fuente y pulse «Hecho».']) });
  if (ac) {
    const g = m.generador;
    const f = g ? valores[g.frecuencia] : undefined;
    if (!g || f === undefined || !Number.isFinite(f)) return vacio('La clase no dice a qué frecuencia se mide.');
    frecuencia = Math.round(f);
    if (frecuencia < 1 || frecuencia > 50_000) return vacio(`El generador del FNIRSI solo admite de 1 a 50 000 Hz por USB, y esta medida pide ${hz(frecuencia)}.`);
    const gen = eleccion.fnirsi ? 'del generador del FNIRSI' : 'de su generador de señales';
    if (eleccion.fnirsi) pasos.push({ accion: 'modo', instrumento: 'fnirsi', modo: 'generador' });
    pasos.push({
      accion: 'manual',
      texto: lista([
        `Pinza roja ${gen} a ${g.entrada}.`,
        `Pinza negra ${gen} a masa.`,
        eleccion.fnirsi
          ? `${g.amplitud} La aplicación no puede cambiar la amplitud por USB. Arranque la salida y déjela encendida: con ella detenida, cambiar la frecuencia por USB solo guarda el número (si usted deja que la aplicación pulse teclas del FNIRSI y su imagen lo admite, la arranca ella cuando la encuentra apagada). Pulse «Hecho».`
          : `${g.amplitud} Una onda senoidal de ${hz(frecuencia)}. Pulse «Hecho».`,
      ]),
    });
    if (eleccion.fnirsi) {
      pasos.push({ accion: 'onda', tabla: 'seno' });
      pasos.push({ accion: 'generador', frecuencia_hz: frecuencia });
    } else avisos.push('Su banco no usa el FNIRSI: la frecuencia la pone usted en su generador.');
  }
  if (corriente) {
    pasos.push({ accion: 'medir', instrumento: 'brymen', magnitud: ac ? 'A AC' : 'A DC', a: SERIES.a, lecturas });
  } else if (porOsciloscopio) {
    const [e, s] = m.puntos;
    pasos.push({ accion: 'modo', instrumento: 'fnirsi', modo: 'osciloscopio' });
    pasos.push({
      accion: 'manual',
      texto: lista([
        `Sonda de CH1 del FNIRSI a ${e!.rotulo}.`,
        'Pinza de masa de la sonda de CH1 a masa.',
        `Sonda de CH2 del FNIRSI a ${s!.rotulo}.`,
        'Pinza de masa de la sonda de CH2 a masa.',
        ...(m.voltios_div ? [`CH1 en ${vdiv(m.voltios_div[0])} por división y CH2 en ${vdiv(m.voltios_div[1])} por división; los dos canales encendidos y en RUN.`] : ['Los dos canales encendidos y en RUN, con la escala vertical más sensible que no toque los topes.']),
        // (app40g, I2: the fit asks for 5 periods in the whole record, which is longer than the screen)
        `Base de tiempos de ${textoTiempo(baseTiemposMinima(frecuencia!))} por división o más lenta: el ajuste de la fundamental pide al menos ${PERIODOS_MINIMOS_FUNDAMENTAL} periodos en el registro entero (1 023 muestras, unas 41 divisiones, más que las 12 que se ven en la pantalla).`,
        'La aplicación toma de cada traza la amplitud de la fundamental, ajustada a la frecuencia del generador como en la práctica M.1: el ruido no la infla.',
        'Pulse «Hecho».',
      ]),
    });
    pasos.push({ accion: 'medir', instrumento: 'fnirsi', magnitud: MAGNITUD_CANAL, canal: 1, a: SERIES.a, lecturas });
    pasos.push({ accion: 'medir', instrumento: 'fnirsi', magnitud: MAGNITUD_CANAL, canal: 2, a: SERIES.b, lecturas });
  } else if (ppOsciloscopio) {
    const acop = m.acoplamiento === 'AC' ? 'CH1 en acoplamiento AC (la aplicación no puede ponerlo por USB).' : 'CH1 en acoplamiento DC.';
    pasos.push({ accion: 'modo', instrumento: 'fnirsi', modo: 'osciloscopio' });
    pasos.push({
      accion: 'manual',
      texto: lista([
        `Sonda de CH1 del FNIRSI a ${m.puntos[0]!.rotulo}.`,
        'Pinza de masa de la sonda de CH1 a masa, al mismo punto que la pinza negra del generador.',
        acop,
        m.voltios_div ? `CH1 en ${vdiv(m.voltios_div[0])} por división, encendido y en RUN.` : 'CH1 encendido y en RUN, con la escala más sensible que deje ver la onda entera sin tocar los topes.',
        'Pulse «Hecho».',
      ]),
    });
    // (app40g, I4: the executor refuses a trace taken with another coupling than the class asks)
    pasos.push({ accion: 'medir', instrumento: 'fnirsi', magnitud: 'Vpp', canal: 1, a: SERIES.a, lecturas, ...(m.acoplamiento ? { acoplamiento: m.acoplamiento } : {}) });
  } else {
    const ids = [SERIES.a, SERIES.b];
    m.puntos.slice(0, m.tipo === 'tension' ? 1 : 2).forEach((p, k) => {
      pasos.push(preparar());
      pasos.push({ accion: 'manual', texto: lista([...puntas(instrumento, p.rotulo), 'Pulse «Hecho».']) });
      pasos.push({ accion: 'medir', instrumento, magnitud: ac ? 'V AC' : 'V DC', a: ids[k]!, lecturas });
    });
  }
  if (m.tipo === 'ganancia' && !porOsciloscopio) avisos.push('La entrada y la salida se miden una después de la otra con el mismo multímetro: el generador no debe cambiar entre las dos.');
  // (app40g, I4: a voltage by oscilloscope needs the FNIRSI as much as a ratio does: its multimeter cannot stand in)
  if (corriente) avisos.push(AVISO_CAIDA_BRYMEN);
  return { figura: { receta: pasos, requiere: { fnirsi: porOsciloscopio || ppOsciloscopio, brymen: corriente } }, instrumento, frecuencia, avisos };
}

/**
 * What the U of a peak to peak by oscilloscope does not hold (app40g, I4), said in its balance: the accuracy of the
 * FNIRSI's vertical gain is not tabulated in the book (the appendix M's figures are the ratio between the channels,
 * not each channel's gain), and the noise on the trace widens its peak to peak, so the reading leans high.
 */
/**
 * 4.1 (app41-motor4): the Brymen in series adds its own drop (its shunt: about 3,3 mV per mA in the A·mA position and
 * 0,15 mV per µA in the µA one, componentes/instrumentos/motor/dmm.ts BM_BORNES, from its manual), which lowers the
 * current of a low-voltage circuit; this U does not hold it.
 */
export const AVISO_CAIDA_BRYMEN =
  'El Brymen en serie añade su propia caída (su resistencia interna: unos 3,3 mV por mA en la posición A mA y 0,15 mV por µA en la µA, según su manual): en un circuito de pocos voltios baja algo la corriente, y esta U no lo cuenta.';

export const AVISOS_PICO_A_PICO = [
  'La exactitud de la ganancia vertical del osciloscopio del FNIRSI no está tabulada en el libro: no entra en esta U.',
  'El pico a pico de una traza con ruido sale sesgado hacia arriba: el ruido se suma a los picos de la señal.',
] as const;

/**
 * The fastest time base of the FNIRSI (1-2-5 steps, fnirsi-real/osciloscopio.ts segundosPorDivision) whose record of
 * 1023 samples at 25 a division holds PERIODOS_MINIMOS_FUNDAMENTAL periods of `hz` (app40g, I2).
 */
export function baseTiemposMinima(hz: number): number {
  const necesita = (PERIODOS_MINIMOS_FUNDAMENTAL * MUESTRAS_POR_DIVISION) / (MUESTRAS_REGISTRO - 1) / hz;
  for (let i = 0; i <= 32; i++) {
    const t = segundosPorDivision(i);
    if (t !== null && t >= necesita * (1 - 1e-9)) return t;
  }
  return segundosPorDivision(32)!;
}

/** «200 µs», «1 ms», «2 s». */
function textoTiempo(s: number): string {
  const [k, u] = s >= 1 ? [1, 's'] : s >= 1e-3 ? [1e3, 'ms'] : s >= 1e-6 ? [1e6, 'µs'] : [1e9, 'ns'];
  return `${String(Number((s * k).toPrecision(3))).replace('.', ',')} ${u}`;
}

function vdiv(v: number): string {
  return v >= 1 ? `${String(v).replace('.', ',')} V` : `${String(Number((v * 1000).toPrecision(3))).replace('.', ',')} mV`;
}

export interface ResultadoMedida {
  balance: Balance;
  entradas: Entrada[];
  /** The frequency REALLY played (the divider's), when known. */
  frecuencia: number | null;
  /** Typed by hand (a manual step) rather than read. */
  manual: boolean;
  avisos: string[];
}

function primerPunto(s: SerieResultado | undefined) {
  // (4.1: a point taken while someone pressed the FNIRSI's keys is not taken as good: lib/fnirsi-real/vigilancia.ts)
  const p = s?.puntos.find((x) => x.mediana !== null && !x.tocado);
  return p && p.mediana !== null ? p : null;
}

/**
 * The measured value with its GUM balance, from the recipe's result. Its terms use: the readings the recipe kept (type
 * A), the makers' accuracy, the learner's bench profile, and the author's figures of appendix M (incertidumbre.ts says
 * which, term by term). Null when a point has no usable reading.
 */
export function resultadoMedida(m: MedidaBanco, r: ResultadoReceta, instrumento: Instrumento, perfil: PerfilAprendido | null | undefined, ref: BancoReferencia | null): ResultadoMedida | null {
  const a = primerPunto(r.series[SERIES.a]);
  const b = primerPunto(r.series[SERIES.b]);
  const real = r.frecuencias.find((x) => x.real !== null)?.real ?? r.frecuencias[0]?.pedida ?? null;
  const manual = !!(a?.manual || b?.manual);
  const avisos = [...r.avisos];
  if (r.identidad.simulado) avisos.push('Es el banco simulado de las pruebas: nada de esto es una medida.');
  const porOsciloscopio = m.tipo === 'ganancia' && m.metodo === 'osciloscopio';
  const ppOsciloscopio = m.tipo === 'tension' && m.metodo === 'osciloscopio';
  const corriente = m.tipo === 'corriente';
  const ac = m.tipo === 'ganancia' || m.funcion === 'V AC' || m.funcion === 'A AC' || ppOsciloscopio;
  const funcion = corriente ? (ac ? 'A AC' : 'A DC') : ac ? 'V AC' : 'V DC';
  const lectura = (p: NonNullable<typeof a>, id: string, nombre: string): Entrada =>
    lecturaMultimetro(id, nombre, { aparato: instrumento, funcion, valor: p.mediana!, lecturas: p.lecturas, escala: p.escala ?? null, frecuencia: ac ? real : null }, perfil, ref);
  if (corriente) {
    // (4.1, app41-motor4: the Brymen in series; its drop, which the U does not hold, said in the balance)
    if (!a) return null;
    const e0 = lectura(a, 'i', `la corriente entre ${m.puntos[0]?.rotulo ?? 'a'} y ${m.puntos[1]?.rotulo ?? 'b'}`);
    const e = { ...e0, avisos: [...(e0.avisos ?? []), AVISO_CAIDA_BRYMEN] };
    return { balance: propagar((x) => x.i!, [e], 'A'), entradas: [e], frecuencia: ac ? real : null, manual, avisos };
  }
  if (m.tipo === 'tension') {
    if (!a) return null;
    if (ppOsciloscopio) {
      // (a peak to peak of CH1: the scatter of its readings, or two samples' resolution)
      const e = lecturaCanal('v', `${m.puntos[0]?.rotulo ?? 'la tensión'}, de pico a pico (CH1)`, { canal: 1, valor: a.mediana!, lecturas: a.lecturas, voltiosDiv: m.voltios_div ? m.voltios_div[0] : null, magnitud: 'Vpp' });
      // (app40g, I4: what this U leaves out, said in the balance; no figure is made up for it)
      const sin = { ...e, avisos: [...(e.avisos ?? []), ...AVISOS_PICO_A_PICO] };
      return { balance: propagar((x) => x.v!, [sin], 'V'), entradas: [sin], frecuencia: real, manual, avisos };
    }
    const e = lectura(a, 'v', m.puntos[0]?.rotulo ?? 'la tensión');
    return { balance: propagar((x) => x.v!, [e], 'V'), entradas: [e], frecuencia: ac ? real : null, manual, avisos };
  }
  if (!a || !b) return null;
  if (m.tipo === 'diferencia') {
    const ea = lectura(a, 'va', m.puntos[0]!.rotulo);
    const eb = lectura(b, 'vb', m.puntos[1]!.rotulo);
    return { balance: propagar((x) => x.va! - x.vb!, [ea, eb], 'V'), entradas: [ea, eb], frecuencia: ac ? real : null, manual, avisos };
  }
  const s = m.signo ?? 1;
  if (porOsciloscopio) {
    const v = m.voltios_div;
    const e1 = lecturaCanal('v1', `V₁, ${m.puntos[0]!.rotulo} (CH1)`, { canal: 1, valor: a.mediana!, lecturas: a.lecturas, voltiosDiv: v ? v[0] : null, magnitud: MAGNITUD_CANAL });
    const e2 = lecturaCanal('v2', `V₂, ${m.puntos[1]!.rotulo} (CH2)`, { canal: 2, valor: b.mediana!, lecturas: b.lecturas, voltiosDiv: v ? v[1] : null, magnitud: MAGNITUD_CANAL });
    const k = factorCanales(ref);
    const entradas = k ? [e2, e1, k] : [e2, e1];
    if (!k) avisos.push('Sin el fichero del apéndice M (banco-referencia.json) no se cuenta la diferencia de ganancia entre los dos canales.');
    const f = cociente('v2', 'v1', k ? 'kappa' : undefined);
    return { balance: propagar((x) => s * f(x), entradas, ''), entradas, frecuencia: real, manual, avisos };
  }
  const e1 = lectura(a, 'v1', `V₁, ${m.puntos[0]!.rotulo}`);
  const e2 = lectura(b, 'v2', `V₂, ${m.puntos[1]!.rotulo}`);
  const f = cociente('v2', 'v1');
  return { balance: propagar((x) => s * f(x), [e2, e1], ''), entradas: [e2, e1], frecuencia: real, manual, avisos };
}

/** What a card keeps of a measurement (its saved state; the balance included, a few kilobytes). */
export interface MedidaGuardada {
  valor: number;
  U: number;
  k: number;
  unidad: string;
  /** «−74 ± 3» as the book writes a result, and «k = 2,00, nivel de confianza del 95 % aproximadamente». */
  texto: string;
  cobertura: string;
  /** The simulated bench of the tests: not a measurement. */
  simulado: boolean;
  manual: boolean;
  fecha: number;
  frecuencia: number | null;
  resultado: ResultadoMedida;
}

/** A saved measurement read back (anything malformed: null). */
export function medidaGuardadaValida(v: unknown): v is MedidaGuardada {
  if (!v || typeof v !== 'object') return false;
  const m = v as Record<string, unknown>;
  const n = (x: unknown) => typeof x === 'number' && Number.isFinite(x);
  return n(m.valor) && n(m.U) && n(m.k) && typeof m.texto === 'string' && typeof m.unidad === 'string' && !!m.resultado && typeof m.resultado === 'object' && !!(m.resultado as ResultadoMedida).balance;
}
