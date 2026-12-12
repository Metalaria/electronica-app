// 3.0 (owner's point 2): the measuring points of a circuit the flow offers, and the ones it declares it cannot take.
//
// Every point is taken against ground (node 0): the generator's black clip and the meters' COM go to the circuit's
// ground. A voltage between two other nodes is not offered: whether the FNIRSI's multimeter COM and its generator's
// ground are joined inside the instrument has not been checked, so a floating measurement with the generator on is
// not something the app may ask for. Kinds:
//   - «vdc»: the DC voltage of a node (the circuit fed by the reader's own supply, which the app cannot set);
//   - «vac»: the AC voltage (rms) of a node against the generator's frequency (only for a linear circuit driven by the
//     generator's source: then the AC sweep of the simulator is its response);
//   - «idc»: the DC current through a resistor (the meter in series).
// What the bench cannot reach is declared with its reason, never measured some other way and never made up.
// Pure: runs in Node.

import type { EleccionInstrumentos } from '../banco30/tipos.ts';
import type { CircuitoMedible } from './circuito.ts';

export type PuntoMedida = { tipo: 'vdc'; nodo: string } | { tipo: 'vac'; nodo: string } | { tipo: 'idc'; pieza: string };

/** «vdc:out», «vac:out», «idc:R1»: the point's key (and the prefix of its series). */
export function claveDe(p: PuntoMedida): string {
  return p.tipo === 'idc' ? `idc:${p.pieza}` : `${p.tipo}:${p.nodo}`;
}

export function puntoDeClave(k: string): PuntoMedida | null {
  const m = /^(vdc|vac|idc):(.+)$/.exec(k);
  if (!m) return null;
  return m[1] === 'idc' ? { tipo: 'idc', pieza: m[2]! } : { tipo: m[1] as 'vdc' | 'vac', nodo: m[2]! };
}

/** «la tensión continua del nudo «out»». */
export function nombrePunto(p: PuntoMedida): string {
  if (p.tipo === 'vdc') return `Tensión continua del nudo «${p.nodo}»`;
  if (p.tipo === 'vac') return `Tensión alterna (eficaz) del nudo «${p.nodo}» frente a la frecuencia`;
  return `Corriente continua por ${p.pieza}`;
}

export interface PuntoPosible {
  punto: PuntoMedida;
  clave: string;
  nombre: string;
  /** False: declared, with `motivo`. */
  disponible: boolean;
  motivo: string;
}

/** What the flow never offers, whatever the circuit (said once on the page). Book labels go as {{num:…}}. */
export const NO_SE_OFRECE = [
  'Tensiones entre dos nudos que no sean masa: todas las medidas son respecto a masa (nudo 0). El autor ha medido, con el FNIRSI apagado, que el COM de su multímetro está unido en continua a la masa del USB y a la masa de su generador (el libro lo recoge en la sección {{num:sec-new-47-cat}}); con el USB conectado a un ordenador, ese COM queda a la masa del ordenador. El FNIRSI no publica categoría de medida: su COM y sus pinzas van siempre a la masa del circuito, y lo que va entre dos puntos que no son masa se mide con la resta de dos canales o con el Brymen.',
  'Corriente alterna: la banda y el barrido solo se hacen con tensiones.',
  'Formas de onda (osciloscopio): las de las prácticas se miden en su banco, con la banda de tolerancias de la 2.3.',
];

/** The points of a circuit, the available ones first; `eleccion`: the instruments the bench uses. */
export function puntosPosibles(c: CircuitoMedible, eleccion: EleccionInstrumentos): PuntoPosible[] {
  const r: PuntoPosible[] = [];
  const ninguno = !eleccion.fnirsi && !eleccion.brymen;
  const sinFuente = !c.alimentaciones.length;
  const sinAlterna = !c.generador ? 'El circuito no tiene una fuente de señal para el generador (una fuente llamada VG o con valor AC o SIN de un nudo a masa).' : !c.lineal ? 'El circuito no es lineal (tiene diodos, transistores, chips o fuentes de comportamiento): su respuesta en alterna no es una curva de pequeña señal y la aplicación no la compara.' : '';
  const generadorNodo = c.generador?.mas.toLowerCase() ?? null;
  // (a supply's own node is measured anyway, as the value the DC simulation is redone with: not offered as a point)
  const deFuente = new Set(c.alimentaciones.filter((f) => /^(0|gnd)$/i.test(f.menos)).map((f) => f.mas.toLowerCase()));
  for (const nodo of c.nodos) {
    if (deFuente.has(nodo.toLowerCase())) continue;
    const p: PuntoMedida = { tipo: 'vdc', nodo };
    const motivo = ninguno ? 'Su banco no tiene ningún aparato elegido.' : sinFuente ? 'El circuito no tiene ninguna fuente de continua: no hay tensión continua que medir.' : '';
    r.push({ punto: p, clave: claveDe(p), nombre: nombrePunto(p), disponible: !motivo, motivo });
  }
  for (const nodo of c.nodos) {
    // (the generator's own node is the input: the flow always measures it, as the reference of the sweep)
    if (nodo.toLowerCase() === generadorNodo) continue;
    const p: PuntoMedida = { tipo: 'vac', nodo };
    const motivo = ninguno ? 'Su banco no tiene ningún aparato elegido.' : sinAlterna;
    r.push({ punto: p, clave: claveDe(p), nombre: nombrePunto(p), disponible: !motivo, motivo });
  }
  for (const R of c.resistencias) {
    const p: PuntoMedida = { tipo: 'idc', pieza: R.nombre };
    const motivo = ninguno ? 'Su banco no tiene ningún aparato elegido.' : sinFuente ? 'El circuito no tiene ninguna fuente de continua: no hay corriente continua que medir.' : '';
    r.push({ punto: p, clave: claveDe(p), nombre: nombrePunto(p), disponible: !motivo, motivo });
  }
  return [...r.filter((x) => x.disponible), ...r.filter((x) => !x.disponible)];
}

/** The frequencies the generator can be asked for: whole hertz from 1 to 50 000, each once, in the order given. */
export function frecuenciasValidas(v: readonly number[]): { validas: number[]; fuera: number[] } {
  const validas: number[] = [];
  const fuera: number[] = [];
  for (const x of v) {
    const hz = Math.round(x);
    if (!Number.isFinite(x)) continue;
    if (hz < 1 || hz > 50_000) fuera.push(x);
    else if (!validas.includes(hz)) validas.push(hz);
  }
  return { validas, fuera };
}

/** «100, 1k, 10 000; 2,5k» → numbers (Hz): commas between values or decimal commas are both read. */
export function leerFrecuencias(texto: string): number[] {
  const r: number[] = [];
  for (const t of texto.split(/[;\s]+|,(?=\s)|,(?!\d)/)) {
    const s = t.trim().replace(/\s/g, '');
    if (!s) continue;
    const m = /^(\d+(?:[.,]\d+)?)(k|kHz|Hz|khz|hz|K)?$/.exec(s);
    if (!m) continue;
    const v = Number(m[1]!.replace(',', '.')) * (m[2] && m[2].toLowerCase().startsWith('k') ? 1000 : 1);
    if (Number.isFinite(v)) r.push(v);
  }
  return r;
}

/** 1-2-5 per decade from `desde` to `hasta`. */
export function serie125(desde: number, hasta: number): number[] {
  const r: number[] = [];
  for (let e = Math.floor(Math.log10(desde)); e <= Math.ceil(Math.log10(hasta)); e++)
    for (const k of [1, 2, 5]) {
      const v = k * 10 ** e;
      if (v >= desde - 1e-9 && v <= hasta + 1e-9) r.push(Math.round(v));
    }
  return r;
}
