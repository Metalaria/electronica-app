// 2.3 (brymen23): the Brymen BM869s as an «aparato» of the lesson widget «instrumento» (GUIA §14): what a goal may ask
// of it, the card's signal and starting state, and the snapshot of the simulated meter (componentes/instrumentos/
// brymen/logica.svelte.ts) as variables. Pure: the generator imports it; the view (BrymenLeccion.svelte) runs the meter.

import { BM_POSICIONES, BM_FUNCIONES, type SenalDmm } from '../../../../componentes/instrumentos/motor/dmm.ts';
import type { ModeloDmm } from '../../../../componentes/instrumentos/motor/montaje.ts';
import type { Serie } from '../../../../componentes/instrumentos/motor/senal.ts';
import { variablesDeFoto, type AparatoLeccion } from '../tipos';

const esObjeto = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const esNumero = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** The selector positions (motor/dmm.ts BM_POSICIONES). */
export const POSICIONES_BM = BM_POSICIONES.map((p) => p.id);
/** Every function of the meter, by the id of motor/dmm.ts (vdc, mvac, dbm, hzlog, cont, ns, lazo…). */
export const FUNCIONES_BM = Object.keys(BM_FUNCIONES);
/** What the LCD can show besides the digits (logica.svelte.ts `marcas`, plus the messages and states drawn). */
export const MARCAS_BM = ['AUTO', 'Δ', 'HOLD', 'R', 'C', 'MAX', 'MIN', 'AVG', 'DC', 'AC', 'AC+DC', 'AC2', 'VFD', '·)))', '⏵', '500000', 'T1', 'T2', 'T1 T2', 'T1−T2', '°C', '°F', 'OL', 'InEr', 'rE-O', 'C_Er', 'referencia-dbm', 'pitido', 'luz', 'barra'];
/** The meter's modes and settings that are not on the LCD. */
export const AJUSTES_BM = ['manual', 'relativo', 'alta', 'rec', 'crest', 'hold', 'luz', 'apo-inhibido', 'pitido-inhibido', 'dormido', 'fahrenheit', 'encendido'];
/** The controls, short and long press, and the two power-on options. */
export const ACCIONES_BM = ['select', 'select-larga', 'range', 'range-larga', 'delta', 'delta-larga', 'hold', 'crest', 'crest-larga', 'rec', 'rec-larga', 'encender-select', 'encender-range', 'girar', 'borne', 'apo', 'despertar'];

export const APARATO_BRYMEN: AparatoLeccion = {
  id: 'brymen',
  nombre: 'Brymen BM869s',
  claves: {
    posicion: { tipo: 'opcion', valores: POSICIONES_BM, texto: 'la posición del selector' },
    funcion: { tipo: 'opcion', valores: FUNCIONES_BM, texto: 'la función de la pantalla principal' },
    secundaria: { tipo: 'opcion', valores: [...FUNCIONES_BM, 'ninguna'], texto: 'la función de la pantalla secundaria' },
    borne: { tipo: 'opcion', valores: ['V', 'mA', 'A'], texto: 'el borne de la punta roja' },
    marca: { tipo: 'marca', valores: MARCAS_BM, texto: 'un indicador de la pantalla' },
    ajuste: { tipo: 'marca', valores: AJUSTES_BM, texto: 'un modo o ajuste del aparato' },
    accion: { tipo: 'accion', valores: ACCIONES_BM, texto: 'un mando usado' },
    lectura: { tipo: 'numero', texto: 'la lectura principal (SI)' },
    lectura2: { tipo: 'numero', texto: 'la lectura secundaria (SI)' },
    rango: { tipo: 'numero', texto: 'el fondo de escala del rango de la principal (SI)' },
    referencia: { tipo: 'numero', texto: 'la impedancia de referencia de los dBm (Ω)' },
  },
  senal: senalBm,
  inicial: inicialBm,
  variablesIniciales(ini) {
    const pos = String(ini?.posicion ?? 'vdc');
    const p = BM_POSICIONES.find((x) => x.id === pos);
    const sub = typeof ini?.sub === 'number' ? ini.sub : 0;
    const ids = p?.subs[sub] ?? null;
    return variablesDeFoto(APARATO_BRYMEN, {
      opciones: { posicion: pos, funcion: ids?.[0] ?? null, secundaria: ids?.[1] ?? 'ninguna', borne: String(ini?.borne ?? 'V') },
      marcas: { ajuste: pos === 'off' ? [] : ['encendido'] },
      acciones: {},
      numeros: {},
    });
  },
};

// ------------------------------------------------------------------ the card's signal

/** One waveform as the author writes it: a number (DC), or { dc, ac (RMS), f, forma, caida }. */
export interface OndaBm {
  dc: number;
  /** RMS of the AC part. */
  ac: number;
  f: number;
  forma: 'seno' | 'cuadrada' | 'pulsos';
  /** Duty of «pulsos» (0…1). */
  ciclo: number;
  /** A short dip or spike in every window: to value `a` for `ms` milliseconds. */
  caida: { a: number; ms: number } | null;
}

export interface SenalBm {
  v: OndaBm | null;
  i: OndaBm | null;
  /** Resistance between the leads (Ω); «abierto» is infinite. */
  r: number | null;
  /** Capacitance between the leads (F). */
  c: number | null;
  /** A diode's forward drop (V), red on the anode; negative: reversed. */
  diodo: number | null;
  t1: number | null;
  t2: number | null;
}

function ondaDe(x: unknown, d: string, e: (m: string) => void): OndaBm | null {
  if (x == null) return null;
  if (esNumero(x)) return { dc: x, ac: 0, f: 0, forma: 'seno', ciclo: 0.5, caida: null };
  if (!esObjeto(x)) {
    e(`«${d}»: un número (continua) o { dc, ac, f, forma, ciclo, caida }`);
    return null;
  }
  for (const k of Object.keys(x)) if (!['dc', 'ac', 'f', 'forma', 'ciclo', 'caida'].includes(k)) e(`«${d}.${k}»: clave desconocida`);
  const forma = x.forma == null ? 'seno' : x.forma;
  if (forma !== 'seno' && forma !== 'cuadrada' && forma !== 'pulsos') e(`«${d}.forma»: seno, cuadrada o pulsos`);
  const ac = esNumero(x.ac) ? x.ac : 0;
  const f = esNumero(x.f) ? x.f : 0;
  if ((ac > 0 || forma === 'pulsos') && !(f > 0)) e(`«${d}.f»: una alterna necesita su frecuencia (Hz)`);
  if (f > 1e6) e(`«${d}.f»: como mucho 1 MHz`);
  const ciclo = esNumero(x.ciclo) ? x.ciclo : 0.5;
  if (ciclo <= 0 || ciclo >= 1) e(`«${d}.ciclo»: entre 0 y 1`);
  let caida: OndaBm['caida'] = null;
  if (x.caida != null) {
    if (!esObjeto(x.caida) || !esNumero(x.caida.a) || !esNumero(x.caida.ms) || x.caida.ms <= 0 || x.caida.ms > 100) e(`«${d}.caida»: { a (el valor al que cae), ms (de 0 a 100) }`);
    else caida = { a: x.caida.a, ms: x.caida.ms };
  }
  return { dc: esNumero(x.dc) ? x.dc : 0, ac, f, forma: forma as OndaBm['forma'], ciclo, caida };
}

function senalBm(x: unknown, e: (m: string) => void): Record<string, unknown> | null {
  if (!esObjeto(x)) {
    e('«widget.senal»: { v, i, r, c, diodo, t1, t2 } (al menos una)');
    return null;
  }
  for (const k of Object.keys(x)) if (!['v', 'i', 'r', 'c', 'diodo', 't1', 't2'].includes(k)) e(`«widget.senal.${k}»: clave desconocida (v, i, r, c, diodo, t1, t2)`);
  const s: SenalBm = {
    v: ondaDe(x.v, 'widget.senal.v', e),
    i: ondaDe(x.i, 'widget.senal.i', e),
    r: x.r === 'abierto' ? Infinity : esNumero(x.r) ? x.r : null,
    c: esNumero(x.c) ? x.c : null,
    diodo: esNumero(x.diodo) ? x.diodo : null,
    t1: esNumero(x.t1) ? x.t1 : null,
    t2: esNumero(x.t2) ? x.t2 : null,
  };
  if (x.r != null && s.r === null) e('«widget.senal.r»: ohmios, o «abierto»');
  if (s.r !== null && s.r <= 0) e('«widget.senal.r»: mayor que cero');
  if (s.c !== null && s.c < 0) e('«widget.senal.c»: faradios, no negativa');
  if (Object.values(s).every((y) => y === null)) e('«widget.senal»: no dice qué hay entre las puntas');
  return s as unknown as Record<string, unknown>;
}

function inicialBm(x: unknown, e: (m: string) => void): Record<string, unknown> | null {
  if (x == null) return null;
  if (!esObjeto(x)) {
    e('«widget.inicial»: { posicion, sub, borne, diagnostico }');
    return null;
  }
  for (const k of Object.keys(x)) if (!['posicion', 'sub', 'borne', 'diagnostico'].includes(k)) e(`«widget.inicial.${k}»: clave desconocida (posicion, sub, borne, diagnostico)`);
  const pos = x.posicion == null ? 'vdc' : String(x.posicion);
  const p = BM_POSICIONES.find((y) => y.id === pos);
  if (!p) e(`«widget.inicial.posicion»: «${pos}» no es una posición (${POSICIONES_BM.join(', ')})`);
  if (x.sub != null && (!Number.isInteger(x.sub) || !p || (x.sub as number) < 0 || (x.sub as number) >= Math.max(1, p.subs.length))) e(`«widget.inicial.sub»: el número de la función de SELECT en esa posición, de 0 a ${Math.max(0, (p?.subs.length ?? 1) - 1)}`);
  if (x.borne != null && !['V', 'mA', 'A'].includes(String(x.borne))) e('«widget.inicial.borne»: V, mA o A');
  if (x.diagnostico != null && !['rE-O', 'C_Er'].includes(String(x.diagnostico))) e('«widget.inicial.diagnostico»: rE-O o C_Er (el mensaje del encendido; el selector empieza en OFF)');
  if (x.diagnostico != null && pos !== 'off') e('«widget.inicial.diagnostico»: con «posicion: off» (se ve al encender)');
  return { posicion: pos, ...(x.sub != null ? { sub: x.sub } : {}), ...(x.borne != null ? { borne: x.borne } : {}), ...(x.diagnostico != null ? { diagnostico: x.diagnostico } : {}) };
}

// ------------------------------------------------------------------ the signal the meter reads (runtime, pure)

/** Samples of a waveform over a window (enough whole periods for the meter's statistics). */
function serieDe(o: OndaBm): Serie | number {
  if (!(o.ac > 0) && o.forma !== 'pulsos' && !o.caida) return o.dc;
  const f = o.f > 0 ? o.f : 50;
  const periodos = Math.max(10, Math.min(200, Math.round(0.2 * f)));
  const fin = o.caida ? Math.max(periodos / f, 0.2) : periodos / f;
  const n = o.caida ? 8000 : Math.max(2000, Math.min(20000, periodos * 100));
  const t = new Float64Array(n);
  const y = new Float64Array(n);
  const pico = o.forma === 'cuadrada' ? o.ac : o.ac * Math.SQRT2;
  // (pulses of duty D and RMS-of-AC `ac`: amplitude A gives an AC RMS of A·√(D(1−D)))
  const amp = o.forma === 'pulsos' ? o.ac / Math.sqrt(o.ciclo * (1 - o.ciclo)) : pico;
  const inicioCaida = fin / 2;
  for (let k = 0; k < n; k++) {
    const tk = (k / (n - 1)) * fin;
    t[k] = tk;
    const fase = (tk * f) % 1;
    let v = o.dc;
    if (o.forma === 'seno') v += pico * Math.sin(2 * Math.PI * fase);
    else if (o.forma === 'cuadrada') v += fase < 0.5 ? amp : -amp;
    else v += fase < o.ciclo ? amp * (1 - o.ciclo) : -amp * o.ciclo;
    if (o.caida && tk >= inicioCaida && tk < inicioCaida + o.caida.ms / 1000) v = o.caida.a;
    y[k] = v;
  }
  return { t, y };
}

/**
 * What the meter sees between its leads for the card's signal, given its electrical model now: a voltage source (v), a
 * current (i, through the current jacks), a resistor, a diode or a capacitor between the leads, the thermocouples.
 */
export function senalParaBrymen(s: SenalBm, modelo: ModeloDmm): SenalDmm {
  const base: SenalDmm = { v: 0, i: 0, c: s.c, ...(s.t1 != null ? { t1: s.t1 } : {}), ...(s.t2 != null ? { t2: s.t2 } : {}) };
  if (modelo.tipo === 'amperimetro') return { ...base, i: s.i ? serieDe(s.i) : 0, v: 0 };
  if (modelo.tipo === 'ohmimetro') {
    // the meter's test source behind its internal resistance, on the component
    if (s.diodo != null) {
      if (s.diodo < 0) return { ...base, v: modelo.voc, i: 0 };
      const v = Math.min(modelo.voc, s.diodo);
      return { ...base, v, i: -Math.max(0, modelo.voc - v) / modelo.rs };
    }
    const r = s.r ?? (s.v ? null : Infinity);
    if (r === null) return { ...base, v: s.v ? serieDe(s.v) : 0 };
    if (!Number.isFinite(r)) return { ...base, v: modelo.voc, i: 0 };
    const v = (modelo.voc * r) / (r + modelo.rs);
    return { ...base, v, i: -v / r };
  }
  return { ...base, v: s.v ? serieDe(s.v) : 0, i: 0 };
}

// ------------------------------------------------------------------ the meter's state as variables

/** What the view reads from the simulated meter (logica.svelte.ts `Brymen`), structurally. */
export interface BrymenLegible {
  posicion: { id: string };
  ids: [string, string | null] | null;
  secundariaFn: unknown;
  borne: string;
  manual: boolean;
  rel: number | null;
  alta: boolean;
  rec: unknown;
  crest: unknown;
  hold: boolean;
  luz: boolean;
  apoInhibido: boolean;
  pitidoInhibido: boolean;
  dormido: boolean;
  fahrenheit: boolean;
  acciones: Record<string, number>;
  dbmRef: number;
  pantalla: {
    principal: { valor: number | null; ol: boolean; unidad: string; rango?: { max: number } } | null;
    secundaria: { valor: number | null } | null;
    barra: number | null;
    marcas: string[];
    mensaje: string | null;
    pitido: boolean;
  };
}

export function variablesBrymen(b: BrymenLegible, referencias: number[]): Record<string, number> {
  const pan = b.pantalla;
  const apagado = b.posicion.id === 'off';
  const marcas = apagado || b.dormido ? [] : [...pan.marcas];
  if (!apagado && !b.dormido) {
    if (b.hold) marcas.push('HOLD');
    if (pan.principal?.ol) marcas.push('OL');
    if (pan.mensaje === 'InEr') marcas.push('InEr');
    if (pan.mensaje === 'rE-O' || pan.mensaje === 'C_Er') marcas.push(pan.mensaje);
    if (pan.mensaje && /^\d+$/.test(pan.mensaje)) marcas.push('referencia-dbm');
    if (pan.pitido) marcas.push('pitido');
    if (pan.barra !== null) marcas.push('barra');
    if (b.luz) marcas.push('luz');
    const u = pan.principal?.unidad ?? '';
    if (u === '°C' || u === '°F') marcas.push(u);
  }
  const ajustes: string[] = [];
  const pon = (si: unknown, k: string) => si && ajustes.push(k);
  pon(!apagado, 'encendido');
  pon(b.manual, 'manual');
  pon(b.rel !== null, 'relativo');
  pon(b.alta, 'alta');
  pon(b.rec, 'rec');
  pon(b.crest, 'crest');
  pon(b.hold, 'hold');
  pon(b.luz, 'luz');
  pon(b.apoInhibido, 'apo-inhibido');
  pon(b.pitidoInhibido, 'pitido-inhibido');
  pon(b.dormido, 'dormido');
  pon(b.fahrenheit, 'fahrenheit');
  return variablesDeFoto(APARATO_BRYMEN, {
    opciones: { posicion: b.posicion.id, funcion: apagado ? null : (b.ids?.[0] ?? null), secundaria: apagado ? null : b.secundariaFn ? (b.ids?.[1] ?? 'ninguna') : 'ninguna', borne: b.borne },
    marcas: { marca: marcas, ajuste: ajustes },
    acciones: b.acciones,
    numeros: {
      lectura: apagado || b.dormido ? null : (pan.principal?.valor ?? null),
      lectura2: apagado || b.dormido ? null : (pan.secundaria?.valor ?? null),
      rango: pan.principal?.rango?.max ?? null,
      referencia: referencias[b.dbmRef] ?? null,
    },
  });
}
