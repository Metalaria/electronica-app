// The steps of a sweep, without the instruments: what was read in each step, what is kept of it, and whether a
// meter stayed still. Pure: the tests run it in Node, and motor.ts feeds it from the two real meters.
//
// A step runs from the moment its table is in the generator (written and read back) to the moment the next write
// begins. Its first seconds are left out (the meters are still arriving: after a step of the generator both were
// within 0.1 mV of their final value one second later, owner 2-dic-2026; on small steps the Brymen creeps about half a
// millivolt a second, and in AC at 2 % of its range it needed more than 8 s) and so is its end (a reading that
// arrives late belongs to the step before). What is left is the «kept» part. A meter whose kept readings spread more
// than a few counts or a fraction of their value «did not stay still»: a lead that lost its contact for a moment, a
// meter that had not arrived, the mains on a high-impedance point. Such a step is marked and left out of every
// conclusion, as the owner's tool does (appendix M, 9). The thresholds are this app's own.

export type Medidor = 'fnirsi' | 'brymen';

export const NOMBRE_MEDIDOR: Record<Medidor, string> = { fnirsi: 'FNIRSI', brymen: 'Brymen' };

/** One reading of one meter, as the app received it. */
export interface Lectura {
  /** Seconds since the sweep began. */
  t: number;
  /** SI value (V, A, Ω); null: overload, blank, or a frame the decoder does not back («fiable» false). */
  valor: number | null;
  /** Decimals the display showed (its count is 10^−decimales of the prefixed unit). */
  decimales: number;
  /** The display's own prefix ('' for V, 'm' for mV…): the count is in that unit. */
  prefijo: '' | 'n' | 'µ' | 'm' | 'k' | 'M';
  texto: string;
  /** FNIRSI in AC volts: the frequency its frames carry (0 is a real value, not a decoding fault); else null. */
  frecuencia: number | null;
}

export interface PasoRegistrado {
  /** 1, 2, … */
  n: number;
  nombre: string;
  muestras: number[];
  /** The stored counts of the table (what the generator plays). */
  guardadas: number[];
  /** Seconds since the sweep began: table in place, and next write begun. */
  inicio: number;
  fin: number;
  lecturas: Record<Medidor, Lectura[]>;
}

export interface Ventana {
  /** Seconds left out at the start of each step. */
  inicio: number;
  /** Seconds left out at its end. */
  fin: number;
  /** Only the last N kept readings of a meter make its value (the owner's junction takes the Brymen's last three). */
  ultimas?: number;
}

/** A kept reading spreading more than this many counts of the display … */
export const CUENTAS_QUIETO = 3;
/** … and more than this fraction of the mean: the meter did not stay still. */
export const FRACCION_QUIETO = 0.001;

const ESCALA: Record<Lectura['prefijo'], number> = { '': 1, n: 1e-9, µ: 1e-6, m: 1e-3, k: 1e3, M: 1e6 };

/** The weight of one count of a reading, in SI. */
export function cuentaDe(l: Lectura): number {
  return 10 ** -l.decimales * ESCALA[l.prefijo];
}

export interface ResumenMedidor {
  /** Readings kept (with a value). */
  n: number;
  /** Readings kept without a value (overload, blank, not reliable). */
  sinValor: number;
  /** Mean of the kept readings (of the last `ultimas` when the window says so). */
  media: number | null;
  minimo: number | null;
  maximo: number | null;
  /** Decimals most of the kept readings showed. */
  decimales: number | null;
  /** The meter's readings stayed still in the kept part. False with no reading: nothing to say. */
  quieto: boolean;
  /** The kept readings spread this much (SI). */
  dispersion: number;
  /** The frequencies the FNIRSI's AC frames carried in the kept part (distinct, ascending). */
  frecuencias: number[];
}

export function seMueve(valores: number[], cuenta: number): boolean {
  if (valores.length < 2) return false;
  const media = valores.reduce((s, x) => s + x, 0) / valores.length;
  const dispersion = Math.max(...valores) - Math.min(...valores);
  return dispersion > Math.max(CUENTAS_QUIETO * cuenta, FRACCION_QUIETO * Math.abs(media)) + 1e-12;
}

function masComun(v: number[]): number | null {
  const c = new Map<number, number>();
  for (const x of v) c.set(x, (c.get(x) ?? 0) + 1);
  let mejor: number | null = null;
  let veces = 0;
  for (const [x, k] of c) if (k > veces) [mejor, veces] = [x, k];
  return mejor;
}

/** The readings of a step that the window keeps. */
export function guardadasDelPaso(lecturas: Lectura[], paso: { inicio: number; fin: number }, v: Ventana): Lectura[] {
  return lecturas.filter((l) => l.t >= paso.inicio + v.inicio && l.t <= paso.fin - v.fin);
}

export function resumirMedidor(lecturas: Lectura[], paso: { inicio: number; fin: number }, v: Ventana): ResumenMedidor {
  const kept = guardadasDelPaso(lecturas, paso, v);
  const conValor = kept.filter((l) => l.valor !== null);
  const sinValor = kept.length - conValor.length;
  if (!conValor.length) return { n: 0, sinValor, media: null, minimo: null, maximo: null, decimales: null, quieto: false, dispersion: 0, frecuencias: [] };
  const valores = conValor.map((l) => l.valor!);
  const usados = v.ultimas ? valores.slice(-v.ultimas) : valores;
  const cuenta = Math.max(...conValor.map(cuentaDe));
  const frecuencias = [...new Set(conValor.map((l) => l.frecuencia).filter((f): f is number => f !== null))].sort((a, b) => a - b);
  return {
    n: conValor.length,
    sinValor,
    media: usados.reduce((s, x) => s + x, 0) / usados.length,
    minimo: Math.min(...valores),
    maximo: Math.max(...valores),
    decimales: masComun(conValor.map((l) => l.decimales)),
    // (a kept reading without a value — a blank or an overload among numbers — is not «still» either)
    quieto: !seMueve(valores, cuenta) && sinValor === 0,
    dispersion: Math.max(...valores) - Math.min(...valores),
    frecuencias,
  };
}

export interface ResumenPaso {
  n: number;
  nombre: string;
  /** Mean stored count of the table, and its RMS about the mean (counts). */
  cuenta: number;
  eficazCuentas: number;
  fnirsi: ResumenMedidor;
  brymen: ResumenMedidor;
  /** The meters that did not stay still (or had no reading) in the kept part: the step is left out. */
  mueve: Medidor[];
  /** Both meters that were asked for have a still value. */
  valido: boolean;
}

/** Each step summed up; `medidores`: the meters the sweep reads (a missing one does not invalidate a step). */
export function resumirPasos(pasos: PasoRegistrado[], v: Ventana, medidores: Medidor[] = ['fnirsi', 'brymen']): ResumenPaso[] {
  return pasos.map((p) => {
    const g = p.guardadas;
    const cuenta = g.reduce((s, x) => s + x, 0) / g.length;
    const eficazCuentas = Math.sqrt(g.reduce((s, x) => s + (x - cuenta) ** 2, 0) / g.length);
    const fnirsi = resumirMedidor(p.lecturas.fnirsi, p, v);
    const brymen = resumirMedidor(p.lecturas.brymen, p, v);
    const mueve = medidores.filter((m) => !(m === 'fnirsi' ? fnirsi : brymen).quieto);
    return { n: p.n, nombre: p.nombre, cuenta, eficazCuentas, fnirsi, brymen, mueve, valido: mueve.length === 0 };
  });
}

/** «pasos 7, 58» */
export function listaPasos(ns: number[]): string {
  return ns.length === 1 ? `el paso ${ns[0]}` : `los pasos ${ns.slice(0, -1).join(', ')} y ${ns[ns.length - 1]}`;
}

/** One sentence on the steps left out, or ''. */
export function textoMovidos(r: ResumenPaso[]): string {
  const malos = r.filter((p) => !p.valido);
  if (!malos.length) return '';
  const de = (m: Medidor) => malos.filter((p) => p.mueve.includes(m)).length;
  const quien = (['fnirsi', 'brymen'] as Medidor[]).filter((m) => de(m)).map((m) => `${NOMBRE_MEDIDOR[m]} en ${de(m)}`).join(', ');
  const cuales = malos.length <= 12 ? listaPasos(malos.map((p) => p.n)) : `${malos.length} de los ${r.length} pasos`;
  return `En ${cuales} un medidor no se quedó quieto (${quien}): se dejan fuera de las conclusiones. Mire esas lecturas una a una: una punta que pierde el contacto, un medidor que aún no ha llegado o la red en un punto de alta impedancia.`;
}
