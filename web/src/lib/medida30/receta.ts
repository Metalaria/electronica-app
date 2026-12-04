// 3.0 (owner's point 2): the measurement recipe of a circuit — the chosen points turned into the steps of the recipe
// contract (scratchpad/encargo30/CONTRATO_RECETAS.md, lib/banco30/tipos.ts), which app30a's executor runs with the
// bench's instruments (lib/banco30/ejecutor.ts). Nothing here talks to an instrument.
//
// The recipe is written for the instruments the user chose (lib/banco30/eleccion.ts), then planned by app30a's plan.ts
// as every recipe is:
//   - each measurement with the Brymen (the reference) when the bench has it, else with the FNIRSI's multimeter; with
//     both and «los dos a la vez», every point with both (the pairs the bench profile learns from, lib/perfil30);
//   - the only things the app writes in the FNIRSI are the generator's table (a sine, order 0x04) and its frequency
//     (order 0x05, 1..50 000 Hz): its amplitude cannot be set over USB, so it is a manual step, as is the reader's own DC
//     supply; the generator's output must be left on before the FNIRSI goes to its multimeter (owner, 3-dic-2026);
//   - the x of the AC points is the frequency the divider REALLY makes (the executor's «real» x); nothing takes the
//     frequency from the FNIRSI's AC frame (it says 0 Hz under about 1 V);
//   - one line per clip and per probe, the probes always against ground (puntos.ts);
//   - the safety guard of the meters is the executor's, before every reading (a meter left in current stops a voltage).
// The AC sweep is compared with the simulation scaled by the input the reader measured (simulacion.ts): the input is
// measured once, at the sweep's first frequency, with the instrument of the sweep.
// Pure: runs in Node.

import type { EleccionInstrumentos, FiguraMedida, Instrumento, Paso } from '../banco30/tipos.ts';
import { MONTAJE } from '../../componentes/protoboard/montajes.ts';
import { esMasa } from '../../componentes/instrumentos/motor/circuito.ts';
import type { CircuitoMedible, FuenteCircuito } from './circuito.ts';
import { claveDe, frecuenciasValidas, type PuntoMedida } from './puntos.ts';

export interface OpcionesReceta {
  /** Frequencies of the AC sweep (Hz; cut to whole hertz from 1 to 50 000). */
  frecuencias: number[];
  /** Stable readings per measurement (the executor keeps their median and spread). */
  lecturas: number;
  /** With both instruments: every point with both at once. */
  ambos: boolean;
}

export const OPCIONES_RECETA: OpcionesReceta = { frecuencias: [100, 200, 500, 1000, 2000, 5000, 10000], lecturas: 3, ambos: false };

/** One series the recipe fills: which point, with which instrument. */
export interface SerieCircuito {
  /** The series id in the result: «vac:out@brymen», «entrada@fnirsi», «fuente:V1@brymen». */
  id: string;
  /** The point's key, «entrada» (the AC input) or «fuente:<name>» (a supply). */
  punto: string;
  instrumento: Instrumento;
  magnitud: 'V DC' | 'V AC' | 'A DC';
}

export interface RecetaCircuito {
  /** What the executor and the plan take (no instrument «requiere»: every step has a manual form). */
  figura: Pick<FiguraMedida, 'receta' | 'requiere' | 'sin_receta'>;
  series: SerieCircuito[];
  /** The instruments that measure (the first is the reference of the comparison). */
  instrumentos: Instrumento[];
  /** The frequencies the sweep asks for, and those left out (outside 1..50 000 Hz). */
  frecuencias: number[];
  fuera: number[];
  /** What the reader must know before starting (manual parts, what is left out and why). */
  avisos: string[];
}

export const idSerie = (punto: string, i: Instrumento) => `${punto}@${i}`;

/** The practice's board for a node: a free hole of its strip (an oscilloscope probe's hole, a reading's), or null. */
function huecoPractica(n: number, nodo: string): string | null {
  const m = MONTAJE.get(n);
  if (!m) return null;
  const k = nodo.toLowerCase();
  const s = m.sondas.find((x) => x.nodo.toLowerCase() === k);
  if (s) return s.hueco;
  const md = m.medidas.find((x) => x.nodo.toLowerCase() === k && x.ref === '0');
  if (md) return md.roja;
  for (const p of m.piezas) {
    const i = (['start', 'end'] as const).findIndex((r) => p.redes[r]?.toLowerCase() === k);
    if (i >= 0 && p.patas[i]) return `${p.patas[i]} (la tira de esa pata, en un agujero libre)`;
  }
  return null;
}

/**
 * The nodes of a practice's circuit that exist on its board (the montage's parts and equipment name them); the others
 * are nodes of the model only (the copper of a coil, a source's internal resistance), not a point of the reader's board.
 */
export function nodosDePlaca(c: CircuitoMedible): Set<string> | null {
  if (c.origen.tipo !== 'practica') return null;
  const m = MONTAJE.get(c.origen.n);
  if (!m || m.variante !== c.origen.clave) return null;
  const s = new Set<string>();
  for (const p of m.piezas) for (const r of Object.values(p.redes)) s.add(r.toLowerCase());
  for (const e of m.equipos) for (const r of Object.values(e.redes)) s.add(r.toLowerCase());
  for (const x of m.sondas) s.add(x.nodo.toLowerCase());
  return s;
}

/** Where a node is, for the reader: the schematic's name and, for a practice, the hole of his board. */
export function dondeNodo(c: CircuitoMedible, nodo: string): string {
  if (esMasa(nodo)) return c.origen.tipo === 'practica' ? 'masa (el carril − de su montaje)' : 'masa (nudo 0)';
  const h = c.origen.tipo === 'practica' ? huecoPractica(c.origen.n, nodo) : null;
  return h ? `el nudo «${nodo}» (en su montaje de la práctica, ${h})` : `el nudo «${nodo}» del esquema`;
}

/** «al nudo «out» (…)», «a masa (…)». */
export function aNodo(c: CircuitoMedible, nodo: string): string {
  const d = dondeNodo(c, nodo);
  return d.startsWith('el ') ? `al ${d.slice(3)}` : `a ${d}`;
}

/** The probes of `i` on `nodo` against ground, one line each. */
function puntas(c: CircuitoMedible, i: Instrumento, nodo: string, corriente = false): string[] {
  if (i === 'brymen')
    return [`Punta roja del Brymen (borne ${corriente ? 'de corriente, µA/mA' : 'V'}) ${aNodo(c, nodo)}.`, `Punta negra del Brymen (COM) ${aNodo(c, '0')}.`];
  return [`Punta roja del multímetro del FNIRSI ${aNodo(c, nodo)}.`, `Punta negra (COM) del multímetro del FNIRSI ${aNodo(c, '0')}.`];
}

/** Puts an instrument in the function before it measures: the Brymen's selector, the FNIRSI's multimeter. */
function preparar(i: Instrumento, funcion: 'V DC' | 'V AC' | 'A DC'): Paso {
  return i === 'brymen' ? { accion: 'brymen', funcion } : { accion: 'modo', instrumento: 'fnirsi', modo: 'multimetro' };
}

const lista = (v: string[]) => v.join('\n');
const voltios = (v: number) => `${String(Number(v.toPrecision(4))).replace('.', ',')} V`;

/** The recipe of the chosen points for the bench the user chose. */
export function recetaDeCircuito(c: CircuitoMedible, puntos: readonly PuntoMedida[], eleccion: EleccionInstrumentos, o: OpcionesReceta = OPCIONES_RECETA): RecetaCircuito {
  const avisos: string[] = [];
  const instrumentos: Instrumento[] = eleccion.brymen && eleccion.fnirsi && o.ambos ? ['brymen', 'fnirsi'] : eleccion.brymen ? ['brymen'] : eleccion.fnirsi ? ['fnirsi'] : [];
  const { validas, fuera } = frecuenciasValidas(o.frecuencias);
  const vacio = (motivo: string): RecetaCircuito => ({ figura: { receta: null, requiere: { fnirsi: false, brymen: false }, sin_receta: motivo }, series: [], instrumentos, frecuencias: validas, fuera, avisos });
  if (!instrumentos.length) return vacio('Su banco no tiene ningún aparato elegido: elija el FNIRSI, el Brymen o los dos en «Banco».');
  if (!puntos.length) return vacio('Elija al menos un punto de medida.');
  const placa = nodosDePlaca(c);
  const pasos: Paso[] = [];
  const series: SerieCircuito[] = [];
  const lecturas = Math.max(1, Math.min(100, Math.round(o.lecturas)));
  const medir = (punto: string, magnitud: SerieCircuito['magnitud'], i: Instrumento): Paso => {
    const id = idSerie(punto, i);
    if (!series.some((s) => s.id === id)) series.push({ id, punto, instrumento: i, magnitud });
    return { accion: 'medir', instrumento: i, magnitud, a: id, lecturas };
  };
  if (instrumentos.length === 2) avisos.push('Cada punto se mide con los dos aparatos a la vez (el Brymen y el multímetro del FNIRSI en el mismo nudo): de esas parejas aprende el perfil de su banco.');

  // ---------------------------------------------------------------- DC: the reader's supply, node voltages, currents
  const vdc = puntos.filter((p): p is { tipo: 'vdc'; nodo: string } => p.tipo === 'vdc');
  const idc = puntos.filter((p): p is { tipo: 'idc'; pieza: string } => p.tipo === 'idc');
  if (vdc.length || idc.length) {
    if (!c.alimentaciones.length) avisos.push('El circuito no tiene ninguna fuente de continua: se dejan fuera sus medidas de continua.');
    else {
      const fuentes = c.alimentaciones;
      pasos.push({
        accion: 'manual',
        texto: lista([
          'La aplicación no puede poner su fuente de alimentación: póngala usted.',
          ...fuentes.map((f: FuenteCircuito) => `Fuente ${f.nombre}: ${voltios(f.dc)} (lo que dice el circuito). Cable rojo de la fuente ${aNodo(c, f.mas)}; cable negro de la fuente ${aNodo(c, f.menos)}.`),
          'Encienda la fuente y pulse «Hecho». Su tensión se mide a continuación y la simulación se rehace con ella.',
        ]),
      });
      for (const f of fuentes) {
        if (!esMasa(f.menos)) {
          avisos.push(`La fuente ${f.nombre} no va a masa: no se mide (todas las medidas son respecto a masa) y la simulación usa su valor escrito.`);
          continue;
        }
        for (const i of instrumentos) {
          pasos.push(preparar(i, 'V DC'));
          pasos.push({ accion: 'manual', texto: lista(puntas(c, i, f.mas)) });
          pasos.push(medir(`fuente:${f.nombre}`, 'V DC', i));
        }
      }
      for (const p of vdc) {
        if (placa && !placa.has(p.nodo.toLowerCase())) {
          avisos.push(`El nudo «${p.nodo}» es del modelo del circuito, no un punto de su placa: no se mide.`);
          continue;
        }
        for (const i of instrumentos) {
          pasos.push(preparar(i, 'V DC'));
          pasos.push({ accion: 'manual', texto: lista(puntas(c, i, p.nodo)) });
          pasos.push(medir(claveDe(p), 'V DC', i));
        }
      }
      // (currents last: the meter in series, then back to volts — the guard stops a voltage taken in current)
      const ref = instrumentos[0]!;
      for (const p of idc) {
        const R = c.resistencias.find((x) => x.nombre === p.pieza);
        if (!R) continue;
        pasos.push({
          accion: 'manual',
          texto: lista([
            'Apague la fuente.',
            `Saque de la placa la pata de ${R.nombre} que va ${aNodo(c, R.b)}.`,
            ref === 'brymen'
              ? `Brymen en corriente continua (selector en µA/mA): punta roja en su borne de corriente a esa pata suelta de ${R.nombre}; punta negra (COM) del Brymen al agujero de donde la sacó.`
              : `Multímetro del FNIRSI en corriente continua (mA): punta roja a esa pata suelta de ${R.nombre}; punta negra (COM) al agujero de donde la sacó.`,
            'Encienda la fuente y pulse «Hecho».',
          ]),
        });
        if (ref === 'brymen') pasos.push({ accion: 'brymen', funcion: 'A DC' });
        else pasos.push({ accion: 'modo', instrumento: 'fnirsi', modo: 'multimetro' });
        pasos.push(medir(claveDe(p), 'A DC', ref));
        pasos.push({
          accion: 'manual',
          texto: lista([
            'Apague la fuente.',
            `Quite el medidor y vuelva a poner la pata de ${R.nombre} en su agujero.`,
            `Pase la punta roja ${ref === 'brymen' ? 'del Brymen a su borne V y el selector a voltios' : 'del FNIRSI a su borne V y el multímetro a voltios'}.`,
            'Encienda la fuente y pulse «Hecho».',
          ]),
        });
      }
      if (idc.length && instrumentos.length === 2) avisos.push('Las corrientes se miden solo con el Brymen (un medidor en serie cada vez).');
    }
  }

  // ---------------------------------------------------------------- AC: the generator, the input, the sweep per node
  const vac = puntos.filter((p): p is { tipo: 'vac'; nodo: string } => p.tipo === 'vac');
  if (vac.length) {
    const g = c.generador;
    if (!g || !c.lineal) avisos.push('Este circuito no tiene una respuesta en alterna que la aplicación pueda comparar: se dejan fuera sus medidas de alterna.');
    else if (!validas.length) avisos.push('Ninguna de las frecuencias está entre 1 y 50 000 Hz (lo que admite el generador del FNIRSI por USB): se dejan fuera las medidas de alterna.');
    else {
      if (fuera.length) avisos.push(`Se dejan fuera ${fuera.map((x) => `${x} Hz`).join(', ')}: el generador del FNIRSI solo admite de 1 a 50 000 Hz por USB.`);
      const gen = eleccion.fnirsi ? 'del generador del FNIRSI' : 'de su generador de señales';
      if (eleccion.fnirsi) pasos.push({ accion: 'modo', instrumento: 'fnirsi', modo: 'generador' });
      pasos.push({
        accion: 'manual',
        texto: lista([
          `Pinza roja ${gen} ${aNodo(c, g.mas)}.`,
          `Pinza negra ${gen} ${aNodo(c, g.menos)}.`,
          eleccion.fnirsi
            ? 'Ponga la amplitud que quiera en el generador del FNIRSI (la aplicación no puede cambiarla por USB) y arranque su salida. Deje la salida encendida: con ella detenida, cambiar la frecuencia por USB solo guarda el número. Pulse «Hecho».'
            : 'Ponga la amplitud que quiera en su generador (una onda senoidal) y pulse «Hecho».',
        ]),
      });
      pasos.push({ accion: 'onda', tabla: 'seno' });
      pasos.push({ accion: 'generador', frecuencia_hz: validas[0]! });
      // (the input, once, at the first frequency, with each instrument of the sweep: the reference of the comparison)
      for (const i of instrumentos) {
        pasos.push(preparar(i, 'V AC'));
        pasos.push({ accion: 'manual', texto: lista([`La entrada del circuito, a ${validas[0]} Hz:`, ...puntas(c, i, g.mas)]) });
        pasos.push(medir('entrada', 'V AC', i));
      }
      for (const p of vac) {
        if (placa && !placa.has(p.nodo.toLowerCase())) {
          avisos.push(`El nudo «${p.nodo}» es del modelo del circuito, no un punto de su placa: no se mide.`);
          continue;
        }
        for (const i of instrumentos) pasos.push(preparar(i, 'V AC'));
        pasos.push({ accion: 'manual', texto: lista(instrumentos.flatMap((i) => puntas(c, i, p.nodo))) });
        pasos.push({ accion: 'barrer', variable: 'frecuencia_hz', valores: validas, pasos: instrumentos.map((i) => medir(claveDe(p), 'V AC', i)) });
      }
      if (!eleccion.fnirsi) avisos.push('Su banco no usa el FNIRSI: la frecuencia la pone usted en su generador y la gráfica usa la frecuencia pedida, no la real del divisor.');
    }
  }
  if (!series.length) return vacio(avisos.length ? avisos.join(' ') : 'No queda ninguna medida que hacer con estos puntos.');
  return { figura: { receta: pasos, requiere: { fnirsi: false, brymen: false } }, series, instrumentos, frecuencias: validas, fuera, avisos };
}
