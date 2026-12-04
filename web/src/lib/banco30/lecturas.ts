// 3.0 (point 1): what one reading of the real meters gives for a step «medir» of a recipe, or why it gives nothing.
// The safety guard of the meters (lib/guarda-medidor.ts) is asked first, always; then what 2.4's sweep engine asks
// (lib/banco24/motor.ts): the live display (not CREST, not REC with MAX/MIN/AVG), no HOLD, no REL, the function the
// step wants, a «fiable» frame of the FNIRSI and not its Automático. Pure: runs in Node.

import type { LecturaReal, PantallaReal } from '../brymen-real/protocolo.ts';
import { TEXTO_PRM, type LecturaFnirsi } from '../fnirsi-real/multimetro.ts';
import { medirTraza, subidas, voltios, CUENTAS_POR_DIVISION, type Traza } from '../fnirsi-real/osciloscopio.ts';
import { noEnVivo, textoPantalla } from '../brymen-real/lectura.ts';
import { altoBrymen, altoFnirsi } from '../guarda-medidor.ts';
import type { FuncionBrymen, Magnitud } from './tipos.ts';
import { unidadDe } from './plan.ts';
import { rangoDe } from '../perfil30/aprendizaje.ts';

/**
 * One usable value (SI) and the weight of one count of the display it came from; or why there is none. `escala` (3.0,
 * app30d): the display the value was read on, «<prefixed unit>/<decimals>» as the bench profile keys its corrections
 * (lib/perfil30/aprendizaje.ts rangoDe: «V/3», «mV/2»); absent when the value is not a display's (a trace of the
 * oscilloscope, the frequency the FNIRSI's frame carries).
 */
export type Valor = { valor: number; cuenta: number; aviso: ''; escala?: string } | { valor: null; cuenta: 0; aviso: string };

const ESCALA: Record<PantallaReal['prefijo'], number> = { '': 1, n: 1e-9, µ: 1e-6, m: 1e-3, k: 1e3, M: 1e6 };
const no = (aviso: string): Valor => ({ valor: null, cuenta: 0, aviso });

export function cuentaPantalla(p: PantallaReal): number {
  return 10 ** -p.decimales * ESCALA[p.prefijo];
}

/** The scale of a display, «V/3» (rangoDe of its prefixed unit and the decimals it shows); '' without a unit. */
export function escalaPantalla(p: PantallaReal): string {
  return p.unidad ? rangoDe(`${p.prefijo}${p.unidad}`, p.decimales) : '';
}

/** A display's value with its count and its scale (the scale left out when it is not known). */
function dePantalla(p: PantallaReal & { valor: number }): Valor {
  const escala = escalaPantalla(p);
  return escala ? { valor: p.valor, cuenta: cuentaPantalla(p), aviso: '', escala } : { valor: p.valor, cuenta: cuentaPantalla(p), aviso: '' };
}

/** The display of a Brymen reading that is in `f` (the main one; for «Hz» the secondary too); null when none is. */
export function pantallaBrymenEn(l: LecturaReal, f: FuncionBrymen): PantallaReal | null {
  const es = (p: PantallaReal | null): boolean => {
    if (!p) return false;
    switch (f) {
      case 'V AC':
        return p.unidad === 'V' && p.ac && !p.dc;
      case 'V DC':
        return p.unidad === 'V' && p.dc && !p.ac;
      case 'A AC':
        return p.unidad === 'A' && p.ac && !p.dc;
      case 'A DC':
        return p.unidad === 'A' && p.dc && !p.ac;
      case 'Ω':
        return p.unidad === 'Ω' && !l.continuidad;
      default:
        return p.unidad === f;
    }
  };
  if (es(l.principal)) return l.principal;
  if (f === 'Hz' && es(l.secundaria)) return l.secundaria;
  return null;
}

/** What the Brymen's display shows, in words, for «ahora mide …». */
function loQueMide(l: LecturaReal): string {
  const p = l.principal;
  return p.unidad ? `${textoPantalla(p)}` : 'otra cosa';
}

/** A Brymen reading for a step «medir» in `magnitud`. */
export function valorBrymen(l: LecturaReal | null, magnitud: Magnitud): Valor {
  if (!l) return no('Su Brymen todavía no ha enviado ninguna lectura: compruebe que está encendido y conectado.');
  const alto = altoBrymen(l, unidadDe(magnitud));
  if (alto) return no(alto);
  const vivo = noEnVivo(l);
  if (vivo) return no(vivo);
  if (l.hold) return no('Su Brymen está en HOLD: la pantalla está congelada. Quite HOLD para medir.');
  if (l.rel) return no('Su Brymen está en REL: muestra la diferencia con un valor guardado. Quite REL para medir.');
  const p = pantallaBrymenEn(l, magnitud as FuncionBrymen);
  if (!p) return no(`Ponga su Brymen en ${magnitud}: ahora muestra ${loQueMide(l)}.`);
  if (p.ol || p.valor === null) return no('Su Brymen marca OL o no muestra un número: cambie de escala o revise las puntas.');
  return dePantalla({ ...p, valor: p.valor });
}

/** The FNIRSI multimeter's functions that take each magnitude (and the state's own function number, 2.3.2). */
const FUNCION_FNIRSI: Record<string, { funciones: string[]; estado?: number; unidad: string }> = {
  'V DC': { funciones: ['vdc'], estado: 1, unidad: 'V' },
  'V AC': { funciones: ['vac'], estado: 2, unidad: 'V' },
  Hz: { funciones: ['vac'], estado: 2, unidad: 'V' },
  Ω: { funciones: ['ohm'], unidad: 'Ω' },
  'A DC': { funciones: ['madc', 'adc'], unidad: 'A' },
  'A AC': { funciones: ['maac', 'aac'], unidad: 'A' },
};

/**
 * Owner, on his unit: the FNIRSI's AC volts frames carry 0 Hz when the reading is under about 1 V (2-dic-2026:
 * 0,9505 V gave none and 1,0108 V gave one; 3-dic: 2640 Hz asked, 0 Hz in the frame at 0,9611 V while the Brymen read
 * 2643 Hz). It is not a fault of the voltage reading, and not a measured 0 Hz.
 */
export function textoCeroHz(voltios: number | null): string {
  const v = voltios === null ? '' : ` (su lectura es ${voltios.toFixed(4).replace('.', ',')} V)`;
  return `El FNIRSI da 0 Hz en su trama de alterna${v}: lo hace cuando la lectura está por debajo de 1 V más o menos (visto por el dueño en su aparato el 2 y el 3-dic-2026). No es una frecuencia medida ni un fallo de la tensión: tome la frecuencia del Brymen o de la que pone la aplicación.`;
}

/** The same, short, for a card's line. */
export const CERO_HZ_CORTO = '0 Hz: por debajo de 1 V más o menos el FNIRSI no da la frecuencia (visto por el dueño en su aparato); no es una medida';

/** The magnitudes the FNIRSI takes from its oscilloscope. */
export const DEL_OSCILOSCOPIO = ['Vpp', 'Vmax', 'Vmin', 'Vrms'];

/** A reading of the FNIRSI's multimeter for a step «medir» in `magnitud`. */
export function valorFnirsiMultimetro(l: LecturaFnirsi | null, magnitud: Magnitud): Valor {
  if (!l) return no('El multímetro del FNIRSI no está enviando lecturas.');
  // (3.1: with the PRM reference on, what arrives is not the voltage at the probes: owner's note of 4-dic-2026, §7.
  // The guard before it only speaks then from the selector, a current position, which PRM does not change: the
  // relative display decides nothing — guarda-medidor.ts posicionFnirsi)
  const alto = altoFnirsi(l, unidadDe(magnitud));
  if (alto) return no(alto);
  if (l.prm) return no(TEXTO_PRM);
  const f = FUNCION_FNIRSI[magnitud];
  if (!f) return no(`El multímetro del FNIRSI no mide «${magnitud}»: hace falta su osciloscopio.`);
  if (l.esperando) return no('El FNIRSI está en Auto y no detecta nada en las puntas: elija la función en su menú.');
  if (l.hold) return no('El FNIRSI está en HOLD: quítelo para medir.');
  if (l.menu.entrada === 0)
    return no(`El multímetro del FNIRSI está en Automático: elija la función en su menú. (En Automático una captura del autor dio la palabra de alterna midiendo continua.)`);
  if (!f.funciones.includes(l.funcion) || (f.estado !== undefined && l.menu.funcion !== f.estado) || l.pantalla.unidad !== f.unidad)
    return no(`Ponga el multímetro del FNIRSI en ${magnitud === 'Hz' ? 'tensión alterna (su pantalla da la frecuencia encima)' : magnitud}.`);
  if (!l.fiable) return no(l.motivo || 'El FNIRSI no da ahora una lectura fiable (cambio de función o de escala).');
  if (magnitud === 'Hz') {
    if (l.frecuencia === null) return no('El FNIRSI no da ahora la frecuencia en su pantalla.');
    // (owner, 2-dic and 3-dic-2026: under about 1 V its AC frames carry 0 Hz; not a measured 0 Hz)
    if (l.frecuencia === 0) return no(textoCeroHz(l.pantalla.valor));
    // (the frame's frequency: its display's decimals are not in the frame, so no scale)
    return { valor: l.frecuencia, cuenta: 1, aviso: '' };
  }
  const p = l.pantalla;
  if (p.ol || p.valor === null) return no('El FNIRSI marca OL o no muestra un número: cambie de escala o revise las puntas.');
  return dePantalla({ ...p, valor: p.valor });
}

/**
 * The AC rms of a trace (about its mean, as an AC voltmeter gives it) over its whole periods, between its first and
 * last rising crossings; null with fewer than two periods.
 */
export function eficazTraza(t: Traza): number | null {
  let min = 255;
  let max = 0;
  for (const m of t.muestras) {
    if (m < min) min = m;
    if (m > max) max = m;
  }
  if (max - min < 8) return null;
  const s = subidas(t.muestras, (max + min) / 2, Math.max(2, (max - min) / 8));
  if (s.length < 3) return null;
  const a = Math.ceil(s[0]!);
  const b = Math.floor(s[s.length - 1]!);
  if (b - a < 4) return null;
  let media = 0;
  for (let k = a; k < b; k++) media += voltios(t, t.muestras[k]!);
  media /= b - a;
  let suma = 0;
  for (let k = a; k < b; k++) suma += (voltios(t, t.muestras[k]!) - media) ** 2;
  return Math.sqrt(suma / (b - a));
}

/** A trace of the FNIRSI's oscilloscope for a step «medir» in `magnitud`. */
export function valorFnirsiTraza(t: Traza | null, magnitud: Magnitud, canal: 1 | 2): Valor {
  if (!t) return no(`El osciloscopio del FNIRSI no está enviando trazas de CH${canal}: compruebe que el canal está encendido y en RUN.`);
  if (t.saturada) return no(`La traza de CH${canal} toca los topes del convertidor: su tamaño real es mayor que el que se ve. Suba los voltios por división.`);
  const m = medirTraza(t);
  const cuenta = t.ajustes.canales[t.canal].voltiosDiv / CUENTAS_POR_DIVISION;
  switch (magnitud) {
    case 'Vpp':
      return { valor: m.picoPico, cuenta, aviso: '' };
    case 'Vmax':
      return { valor: m.maximo, cuenta, aviso: '' };
    case 'Vmin':
      return { valor: m.minimo, cuenta, aviso: '' };
    case 'Vrms': {
      const v = eficazTraza(t);
      return v === null ? no(`En la traza de CH${canal} no caben dos periodos enteros: cambie la base de tiempos.`) : { valor: v, cuenta, aviso: '' };
    }
    case 'Hz': {
      if (m.frecuencia === null) return no(`En la traza de CH${canal} no caben dos periodos enteros: cambie la base de tiempos.`);
      // (one sample over the record's length: about the crossings' own resolution, f / samples)
      return { valor: m.frecuencia, cuenta: m.frecuencia / Math.max(1, t.muestras.length), aviso: '' };
    }
    default:
      return no(`El osciloscopio del FNIRSI no da «${magnitud}» en esta aplicación.`);
  }
}

/** The step «brymen» is met: the meter's display is in `f` (OL or not). */
export function brymenEnFuncion(l: LecturaReal | null, f: FuncionBrymen): boolean {
  return !!l && !noEnVivo(l) && !!pantallaBrymenEn(l, f);
}

/** Median of a list (the mean of the two middle values for an even count). */
export function mediana(v: readonly number[]): number | null {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const k = s.length >> 1;
  return s.length % 2 ? s[k]! : (s[k - 1]! + s[k]!) / 2;
}
