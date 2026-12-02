// What follows from a sweep, practice by practice (appendix M: 5 to 10). Pure functions over the steps of
// barrido.ts or over plain readings; the methods are those the appendix describes, written here from their
// definitions (least squares, ratios, a log-log interpolation). Refusals say why, in Spanish with «usted».

import { NOMBRE_MEDIDOR, cuentaDe, seMueve, type Lectura, type Medidor, type ResumenPaso } from './barrido.ts';
import { caidaTresDb, respuestaEn, type RectaGenerador, type Respuesta } from './generador.ts';

const pct = (a: number, b: number) => 100 * (a / b - 1);

// ------------------------------------------------------------------ least squares

export interface Recta {
  pendiente: number;
  ordenada: number;
  /** Largest distance of a point from the line. */
  desvioMax: number;
  puntos: number;
}

export function ajustarRecta(x: number[], y: number[]): Recta {
  const n = x.length;
  if (n < 2 || y.length !== n) throw new Error('Hacen falta dos puntos o más para una recta.');
  const mx = x.reduce((s, v) => s + v, 0) / n;
  const my = y.reduce((s, v) => s + v, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (x[i]! - mx) * (y[i]! - my);
    sxx += (x[i]! - mx) ** 2;
  }
  if (!sxx) throw new Error('Todos los puntos tienen la misma x: no hay recta.');
  const pendiente = sxy / sxx;
  const ordenada = my - pendiente * mx;
  const desvioMax = Math.max(...x.map((v, i) => Math.abs(y[i]! - (ordenada + pendiente * v))));
  return { pendiente, ordenada, desvioMax, puntos: n };
}

/** Least squares of y on several columns (normal equations, Gaussian elimination with pivoting). */
export function minimosCuadrados(columnas: number[][], y: number[]): number[] {
  const k = columnas.length;
  const n = y.length;
  const a = Array.from({ length: k }, (_, i) => Array.from({ length: k + 1 }, (_, j) => {
    let s = 0;
    for (let m = 0; m < n; m++) s += columnas[i]![m]! * (j < k ? columnas[j]![m]! : y[m]!);
    return s;
  }));
  for (let c = 0; c < k; c++) {
    let p = c;
    for (let r = c + 1; r < k; r++) if (Math.abs(a[r]![c]!) > Math.abs(a[p]![c]!)) p = r;
    [a[c], a[p]] = [a[p]!, a[c]!];
    if (Math.abs(a[c]![c]!) < 1e-300) throw new Error('El ajuste no tiene solución única.');
    for (let r = 0; r < k; r++) {
      if (r === c) continue;
      const f = a[r]![c]! / a[c]![c]!;
      for (let j = c; j <= k; j++) a[r]![j]! -= f * a[c]![j]!;
    }
  }
  return a.map((fila, i) => fila[k]! / fila[i]!);
}

// ------------------------------------------------------------------ practice 5: two meters at once

export interface ResumenLecturas {
  n: number;
  minimo: number | null;
  maximo: number | null;
  primera: number | null;
  ultima: number | null;
  media: number | null;
  /** Readings per second over the log. */
  ritmo: number | null;
  quieto: boolean;
}

export function resumirLecturas(l: Lectura[]): ResumenLecturas {
  const v = l.filter((x) => x.valor !== null);
  if (!v.length) return { n: 0, minimo: null, maximo: null, primera: null, ultima: null, media: null, ritmo: null, quieto: false };
  const valores = v.map((x) => x.valor!);
  const lapso = v[v.length - 1]!.t - v[0]!.t;
  return {
    n: v.length,
    minimo: Math.min(...valores),
    maximo: Math.max(...valores),
    primera: valores[0]!,
    ultima: valores[valores.length - 1]!,
    media: valores.reduce((s, x) => s + x, 0) / valores.length,
    ritmo: lapso > 0 ? (v.length - 1) / lapso : null,
    quieto: !seMueve(valores, Math.max(...v.map(cuentaDe))),
  };
}

export interface Pareja {
  fnirsi: ResumenLecturas;
  brymen: ResumenLecturas;
  /** FNIRSI's mean against the Brymen's, %. */
  diferencia: number | null;
}

export function compararPareja(fnirsi: Lectura[], brymen: Lectura[]): Pareja {
  const a = resumirLecturas(fnirsi);
  const b = resumirLecturas(brymen);
  return { fnirsi: a, brymen: b, diferencia: a.media !== null && b.media !== null && b.media !== 0 ? pct(a.media, b.media) : null };
}

/** The median of a list (null when empty). */
export function mediana(v: number[]): number | null {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

// ------------------------------------------------------------------ practices 6 and 8: DC levels

export interface PasoContinua {
  n: number;
  cuenta: number;
  fnirsi: number | null;
  brymen: number | null;
  /** Decimals the FNIRSI showed. */
  decimales: number | null;
  /** FNIRSI against the Brymen, %; null when one is missing or the step moved. */
  diferencia: number | null;
  valido: boolean;
  /** Direction of the sweep at this step (+1 up, −1 down, 0 the first). */
  sentido: number;
}

export interface CambioEscala {
  /** Decimals before and after. */
  de: number;
  a: number;
  /** The last voltage read with `de` and the first with `a` (FNIRSI's own readings). */
  ultimaAntes: number;
  primeraDespues: number;
  sentido: 'sube' | 'baja';
}

export interface GrupoEscala {
  decimales: number;
  pasos: number;
  minimo: number;
  maximo: number;
  media: number;
}

export interface AnalisisContinua {
  pasos: PasoContinua[];
  /** Output against the table's stored count, by the Brymen (or the FNIRSI when there is no Brymen). */
  recta: Recta | null;
  rectaPor: Medidor | null;
  cambios: CambioEscala[];
  /** FNIRSI against the Brymen, grouped by the decimals it showed. */
  porEscala: GrupoEscala[];
}

/** Below this the % of a count weighs too much to compare two meters (this app's own limit). */
export const MINIMO_COMPARAR_V = 0.05;

export function analizarContinua(r: ResumenPaso[]): AnalisisContinua {
  const pasos: PasoContinua[] = r.map((p, i) => {
    const f = p.fnirsi.media;
    const b = p.brymen.media;
    const anterior = r[i - 1];
    const sentido = anterior ? Math.sign(p.cuenta - anterior.cuenta) : 0;
    const comparable = p.valido && f !== null && b !== null && Math.abs(b) >= MINIMO_COMPARAR_V;
    return { n: p.n, cuenta: p.cuenta, fnirsi: f, brymen: b, decimales: p.fnirsi.decimales, diferencia: comparable ? pct(f!, b!) : null, valido: p.valido, sentido };
  });
  const validos = pasos.filter((p) => p.valido);
  const conB = validos.filter((p) => p.brymen !== null);
  const conF = validos.filter((p) => p.fnirsi !== null);
  const usar = conB.length >= 2 ? { m: 'brymen' as Medidor, p: conB } : conF.length >= 2 ? { m: 'fnirsi' as Medidor, p: conF } : null;
  const recta = usar ? ajustarRecta(usar.p.map((p) => p.cuenta), usar.p.map((p) => (usar.m === 'brymen' ? p.brymen! : p.fnirsi!))) : null;
  // the FNIRSI's changes of range: between two consecutive valid steps, the decimals change
  const cambios: CambioEscala[] = [];
  let previo: PasoContinua | null = null;
  for (const p of conF) {
    if (previo && previo.decimales !== null && p.decimales !== null && previo.decimales !== p.decimales && p.sentido !== 0)
      cambios.push({ de: previo.decimales, a: p.decimales, ultimaAntes: previo.fnirsi!, primeraDespues: p.fnirsi!, sentido: p.cuenta > previo.cuenta ? 'sube' : 'baja' });
    previo = p;
  }
  const porEscala: GrupoEscala[] = [];
  for (const d of [...new Set(pasos.map((p) => p.decimales).filter((x): x is number => x !== null))].sort((a, b) => b - a)) {
    const v = pasos.filter((p) => p.decimales === d && p.diferencia !== null).map((p) => p.diferencia!);
    if (v.length) porEscala.push({ decimales: d, pasos: v.length, minimo: Math.min(...v), maximo: Math.max(...v), media: v.reduce((s, x) => s + x, 0) / v.length });
  }
  return { pasos, recta, rectaPor: usar?.m ?? null, cambios, porEscala };
}

// ------------------------------------------------------------------ practice 8: AC amplitude, crest, tones

export interface PasoAlterna {
  n: number;
  nombre: string;
  eficazCuentas: number;
  fnirsi: number | null;
  brymen: number | null;
  /** Each meter against the reference of the analysis (the table's RMS, its sine, the Brymen), %. */
  fnirsiPct: number | null;
  brymenPct: number | null;
  /** Frequencies the FNIRSI's frames carried (0 Hz is «no frequency shown»). */
  frecuencias: number[];
  valido: boolean;
}

export interface AnalisisAmplitud {
  pasos: PasoAlterna[];
  /** Volts each meter reads for a count of RMS, at the full-scale step. */
  voltiosPorCuenta: Record<Medidor, number | null>;
}

/** Each meter against the table's RMS, scaled by its own reading at the largest sine (owner's method, 2-dic-2026). */
export function analizarAmplitud(r: ResumenPaso[]): AnalisisAmplitud {
  const mayor = r.filter((p) => p.valido).reduce<ResumenPaso | null>((m, p) => (!m || p.eficazCuentas > m.eficazCuentas ? p : m), null);
  const k = (m: Medidor) => {
    const v = mayor?.[m].media;
    return mayor && v != null && mayor.eficazCuentas ? v / mayor.eficazCuentas : null;
  };
  const voltiosPorCuenta = { fnirsi: k('fnirsi'), brymen: k('brymen') };
  const pasos = r.map((p) => {
    const rel = (m: Medidor) => (p.valido && p[m].media !== null && voltiosPorCuenta[m] ? pct(p[m].media!, voltiosPorCuenta[m]! * p.eficazCuentas) : null);
    return { n: p.n, nombre: p.nombre, eficazCuentas: p.eficazCuentas, fnirsi: p.fnirsi.media, brymen: p.brymen.media, fnirsiPct: rel('fnirsi'), brymenPct: rel('brymen'), frecuencias: p.fnirsi.frecuencias, valido: p.valido };
  });
  return { pasos, voltiosPorCuenta };
}

/** Each step against the first one's reading of the same meter (the crest sweep: every table has the sine's RMS). */
export function analizarCresta(r: ResumenPaso[]): PasoAlterna[] {
  const base = r[0];
  return r.map((p) => {
    const rel = (m: Medidor) => (p.valido && base?.valido && p[m].media !== null && base[m].media ? pct(p[m].media!, base[m].media!) : null);
    return { n: p.n, nombre: p.nombre, eficazCuentas: p.eficazCuentas, fnirsi: p.fnirsi.media, brymen: p.brymen.media, fnirsiPct: rel('fnirsi'), brymenPct: rel('brymen'), frecuencias: p.fnirsi.frecuencias, valido: p.valido };
  });
}

export interface AnalisisTonos {
  /** fnirsiPct: the FNIRSI against the Brymen; brymenPct: the Brymen against its own first tone (one RMS for all). */
  pasos: (PasoAlterna & { hz: number })[];
  /** The FNIRSI's response measured here: (Hz, FNIRSI over Brymen). */
  respuesta: [number, number][];
  menosTresDb: number | null;
}

export function analizarTonos(r: ResumenPaso[], periodos: readonly number[], hzGenerador: number): AnalisisTonos {
  const base = r[0];
  const pasos = r.map((p, i) => {
    const hz = (periodos[i] ?? 1) * hzGenerador;
    const f = p.fnirsi.media;
    const b = p.brymen.media;
    return {
      n: p.n,
      nombre: p.nombre,
      hz,
      eficazCuentas: p.eficazCuentas,
      fnirsi: f,
      brymen: b,
      fnirsiPct: p.valido && f !== null && b ? pct(f, b) : null,
      brymenPct: p.valido && base?.valido && b !== null && base.brymen.media ? pct(b, base.brymen.media) : null,
      frecuencias: p.fnirsi.frecuencias,
      valido: p.valido,
    };
  });
  const vistos = new Map<number, number>();
  for (const p of pasos) if (p.fnirsiPct !== null && !vistos.has(p.hz)) vistos.set(p.hz, 1 + p.fnirsiPct / 100);
  const respuesta = [...vistos].sort((a, b) => a[0] - b[0]);
  return { pasos, respuesta, menosTresDb: caidaTresDb(respuesta) };
}

/** A response for the crest comparison from measured tones (1 below the lowest tone, as the author's). */
export function respuestaDeTonos(t: [number, number][]): Respuesta {
  if (!t.length) return [];
  const primero = t[0]!;
  return [[Math.min(50, primero[0] / 2), 1], ...t.map(([f, h]): [number, number] => [f, f <= 500 ? Math.min(h, 1) : h])];
}

export { respuestaEn };

// ------------------------------------------------------------------ practice 6: output resistance

/** Output resistance from the open output and the output loaded with a known resistor: R·(V0 − V1)/V1. */
export function resistenciaConCarga(vVacio: number, vCarga: number, rCarga: number): number {
  if (!(vCarga > 0)) throw new Error('Con la carga puesta la tensión tiene que ser mayor que cero.');
  if (!(rCarga > 0)) throw new Error('El valor de la resistencia de carga tiene que ser positivo.');
  return (rCarga * (vVacio - vCarga)) / vCarga;
}

// ------------------------------------------------------------------ practice 7: the staircase

export interface Escalon {
  /** Seconds since the log began. */
  desde: number;
  hasta: number;
  fnirsi: number;
  brymen: number | null;
  decimales: number;
  diferencia: number | null;
  /** Readings of each meter in the kept part. */
  nF: number;
  nB: number;
  /** A meter kept moving in the kept part. */
  mueve: boolean;
}

export interface OpcionesEscalones {
  /** A level counts when the FNIRSI stays on it this long (s). */
  minimo?: number;
  /** Left out at its start and end (s). */
  descartarInicio?: number;
  descartarFin?: number;
}

/**
 * The levels of a log where the FNIRSI's reading stays at least `minimo` seconds (each new reading within 1 % or
 * 10 mV of the one before), and on each the mean of each meter in what is left once the first and last seconds are
 * left out. Defaults as the owner's `steps` (1-dic-2026): 4 s, 2 s and 1.5 s.
 */
export function encontrarEscalones(fnirsi: Lectura[], brymen: Lectura[], o: OpcionesEscalones = {}): Escalon[] {
  const minimo = o.minimo ?? 4;
  const di = o.descartarInicio ?? 2;
  const df = o.descartarFin ?? 1.5;
  const f = fnirsi.filter((l) => l.valor !== null);
  const tramos: Lectura[][] = [];
  let actual: Lectura[] = [];
  for (const l of f) {
    const prev = actual[actual.length - 1];
    if (prev && Math.abs(l.valor! - prev.valor!) > Math.max(0.01, 0.01 * Math.abs(prev.valor!))) {
      tramos.push(actual);
      actual = [];
    }
    actual.push(l);
  }
  if (actual.length) tramos.push(actual);
  const salida: Escalon[] = [];
  for (const t of tramos) {
    const desde = t[0]!.t;
    const hasta = t[t.length - 1]!.t;
    if (hasta - desde < minimo) continue;
    const kf = t.filter((l) => l.t >= desde + di && l.t <= hasta - df);
    const kb = brymen.filter((l) => l.valor !== null && l.t >= desde + di && l.t <= hasta - df);
    if (!kf.length) continue;
    const mf = kf.reduce((s, l) => s + l.valor!, 0) / kf.length;
    const mb = kb.length ? kb.reduce((s, l) => s + l.valor!, 0) / kb.length : null;
    const decimales = kf.map((l) => l.decimales).sort((a, b) => kf.filter((x) => x.decimales === b).length - kf.filter((x) => x.decimales === a).length)[0]!;
    const mueve = seMueve(kf.map((l) => l.valor!), Math.max(...kf.map(cuentaDe))) || (kb.length > 1 && seMueve(kb.map((l) => l.valor!), Math.max(...kb.map(cuentaDe))));
    salida.push({ desde, hasta, fnirsi: mf, brymen: mb, decimales, diferencia: mb !== null && Math.abs(mb) >= MINIMO_COMPARAR_V ? pct(mf, mb) : null, nF: kf.length, nB: kb.length, mueve });
  }
  return salida;
}

// ------------------------------------------------------------------ practice 9: the meters' inputs

export interface PasoSerie {
  n: number;
  generador: number;
  fnirsi: number | null;
  brymen: number | null;
  /** FNIRSI over Brymen: their input resistances' ratio. */
  cociente: number | null;
  /** The two together against what the generator gives, %. */
  suma: number | null;
  /** How much each meter moved in the kept part, as % of its mean. */
  movimiento: number | null;
}

/** The two meters in series across the generator's DC output (FNIRSI and Brymen in DC volts). */
export function analizarSerie(r: ResumenPaso[], recta: RectaGenerador): PasoSerie[] {
  return r.map((p) => {
    const g = recta.pendiente * p.cuenta + recta.desplazamiento;
    const f = p.fnirsi.media;
    const b = p.brymen.media;
    const mov = [p.fnirsi, p.brymen].filter((m) => m.media).map((m) => (100 * m.dispersion) / Math.abs(m.media!));
    return { n: p.n, generador: g, fnirsi: f, brymen: b, cociente: f !== null && b ? f / b : null, suma: f !== null && b !== null ? pct(f + b, g) : null, movimiento: mov.length ? Math.max(...mov) : null };
  });
}

/** What a voltmeter of input `rEntrada` reads of a point of source resistance `rFuente`: the fraction V_read / V. */
export function fraccionLeida(rFuente: number, rEntrada: number): number {
  return rEntrada / (rFuente + rEntrada);
}

// ------------------------------------------------------------------ practice 10: the junction

/** Boltzmann's constant over the electron's charge, V/K. */
const K_SOBRE_Q = 1.380649e-23 / 1.602176634e-19;
export const VT_25 = K_SOBRE_Q * 298.15;
/** The fit starts at this current (owner: below it the current is two voltages 20 mV apart or less). */
export const CORRIENTE_MINIMA_AJUSTE = 20e-6;
/** A fit that leaves more than this (V rms) is not a junction: refused (owner's `junction`). */
export const RESTO_MAXIMO = 3e-3;

export interface PuntoUnion {
  n: number;
  cuenta: number;
  /** Generator's open output at that count (V). */
  generador: number;
  /** Across the part (V). */
  v: number;
  /** Through the part (A). */
  i: number;
}

export interface AjusteUnion {
  /** V = a·ln I + b + r·I */
  a: number;
  b: number;
  r: number;
  /** mV for a tenfold of current. */
  mvDecada: number;
  /** Ideality at 25 °C. */
  n25: number;
  /** Saturation current (A). */
  is: number;
  /** What the fit leaves, V rms. */
  resto: number;
  puntos: number;
  desde: number;
  hasta: number;
}

export interface AnalisisUnion {
  puntos: PuntoUnion[];
  /** Offset of the generator's line taken from the first step (V). */
  desplazamiento: number;
  ajuste: AjusteUnion | null;
  /** Why there is no fit. */
  rechazo: string;
  /** V at 100 µA, 1 mA and 2 mA, from the points (null: the sweep does not reach it). */
  en: { i: number; v: number | null }[];
}

export interface OpcionesUnion {
  /** The series resistor, ohms (the reader's, as he measured it). */
  r: number;
  /** The generator's output resistance (the author's or the profile's: parametros.ts). */
  rSalida: number;
  /** The meter's input (the Brymen's manual: parametros.ts). */
  rMedidor: number;
  /** Volts per stored count (the generator's line: parametros.ts). */
  voltiosPorCuenta: number;
  /** The line's offset; by default what the first step shows (no junction conducts there). */
  desplazamiento?: number;
}

/** V at a current from the points, interpolating V against ln I between neighbours (null outside them). */
export function tensionA(puntos: PuntoUnion[], i: number): number | null {
  const p = puntos.filter((x) => x.i > 0).sort((a, b) => a.i - b.i);
  for (let k = 1; k < p.length; k++) {
    const a = p[k - 1]!;
    const b = p[k]!;
    if (a.i <= i && i <= b.i) {
      if (a.i === b.i) return (a.v + b.v) / 2;
      const x = (Math.log(i) - Math.log(a.i)) / (Math.log(b.i) - Math.log(a.i));
      return a.v + x * (b.v - a.v);
    }
  }
  return null;
}

export function ajustarUnion(puntos: PuntoUnion[], desde = CORRIENTE_MINIMA_AJUSTE): AjusteUnion | null {
  const p = puntos.filter((x) => x.i >= desde);
  if (p.length < 4) return null;
  const [a, b, r] = minimosCuadrados([p.map((x) => Math.log(x.i)), p.map(() => 1), p.map((x) => x.i)], p.map((x) => x.v)) as [number, number, number];
  const resto = Math.sqrt(p.reduce((s, x) => s + (x.v - (a * Math.log(x.i) + b + r * x.i)) ** 2, 0) / p.length);
  return { a, b, r, mvDecada: 1000 * a * Math.LN10, n25: a / VT_25, is: Math.exp(-b / a), resto, puntos: p.length, desde: Math.min(...p.map((x) => x.i)), hasta: Math.max(...p.map((x) => x.i)) };
}

/** The part's curve from a DC sweep with the Brymen across the part (practice 10). */
export function analizarUnion(r: ResumenPaso[], o: OpcionesUnion): AnalisisUnion {
  const k = o.voltiosPorCuenta;
  const rs = o.rSalida;
  const rm = o.rMedidor;
  // (every step with a reading: on small steps the Brymen creeps and its last readings are the best there are; a log
  // that is not a junction is refused by what the fit leaves)
  const validos = r.filter((p) => p.brymen.media !== null);
  const primero = r[0];
  const desplazamiento = o.desplazamiento ?? (primero && primero.brymen.media !== null ? primero.brymen.media - k * primero.cuenta : 0);
  const puntos = validos.map((p) => {
    const generador = k * p.cuenta + desplazamiento;
    const v = p.brymen.media!;
    return { n: p.n, cuenta: p.cuenta, generador, v, i: (generador - v) / (o.r + rs) - v / rm };
  });
  const en = [100e-6, 1e-3, 2e-3].map((i) => ({ i, v: tensionA(puntos, i) }));
  const ajuste = ajustarUnion(puntos);
  let rechazo = '';
  if (!ajuste) rechazo = 'No hay puntos suficientes por encima de 20 µA para ajustar la ley de la unión.';
  else if (ajuste.resto > RESTO_MAXIMO)
    rechazo = `El ajuste deja ${(ajuste.resto * 1000).toFixed(2).replace('.', ',')} mV eficaces, más de 3 mV: el registro no es el de una unión (¿el Brymen está en la pieza? ¿la pieza conduce como está colocada?).`;
  return { puntos, desplazamiento, ajuste: rechazo ? null : ajuste, rechazo, en };
}

/** How much n grows for a room colder than 25 °C by `grados` (n is a/(kT/q), so it goes as 1/T). */
export function factorTemperatura(grados: number): number {
  return 298.15 / (298.15 - grados);
}

/**
 * Up against down at the same table: the part's voltage coming down minus going up (V), table by table, from the
 * stored count `desde` up (the tables of the fit: pass the count of its first point).
 */
export function idaYVuelta(r: ResumenPaso[], desde = 0): { cuenta: number; diferencia: number }[] {
  const mitad = Math.floor(r.length / 2);
  const subida = r.slice(0, mitad + 1);
  const bajada = r.slice(mitad);
  const salida: { cuenta: number; diferencia: number }[] = [];
  for (const b of bajada) {
    const s = subida.find((x) => x.cuenta === b.cuenta && x !== b);
    if (s && s.brymen.media !== null && b.brymen.media !== null && (!desde || s.cuenta >= desde)) salida.push({ cuenta: b.cuenta, diferencia: b.brymen.media - s.brymen.media });
  }
  return salida;
}

/** «FNIRSI» / «Brymen» */
export function nombre(m: Medidor): string {
  return NOMBRE_MEDIDOR[m];
}
