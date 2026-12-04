// 3.0 (owner's point 2): the run of the flow as an entry of the bench notebook (lib/cuaderno, store «cuaderno-banco»):
// origin «banda» (simulated against measured within the tolerance band, as 2.3's band entries), one row per measured
// point (the frequency, the measured value, the simulated one, the band, the difference and what the band says), the
// circuit's netlist and the run's data, and the paired measurements the bench profile learns from (app30b's
// lib/libro-vivo/figura-viva.ts medidasDeResultado: each FNIRSI series against the Brymen's of the same quantity, point
// by point; none from the simulated bench of the tests, whose identity says so). Pure: runs in Node.

import type { EntradaCuaderno } from '../cuaderno/cuaderno.ts';
import type { ResultadoReceta } from '../banco30/tipos.ts';
import { aparatosDe, medidasDeResultado } from '../libro-vivo/figura-viva.ts';
import { MONTAJE } from '../../componentes/protoboard/montajes.ts';
import type { CircuitoMedible } from './circuito.ts';
import type { PuntoMedida } from './puntos.ts';
import type { RecetaCircuito } from './receta.ts';
import { textoPosicion, textosFila, type Comparacion } from './superponer.ts';

type Nueva = Partial<EntradaCuaderno> & Pick<EntradaCuaderno, 'origen' | 'titulo'>;

/** The route that opens the flow again on this circuit. */
export function rutaCircuito(c: Pick<CircuitoMedible, 'origen'>): string {
  const o = c.origen;
  if (o.tipo === 'practica') return `#/banco/circuito/practica/${o.n}`;
  return o.id ? `#/banco/circuito/editor/${o.id}` : '#/banco/circuito/editor';
}

export function entradaCircuito(c: CircuitoMedible, puntos: readonly PuntoMedida[], receta: RecetaCircuito, r: ResultadoReceta, comp: Comparacion): Nueva {
  const filas = comp.filas.map((f) => {
    const t = textosFila(f);
    return [f.nombre, f.instrumento === 'brymen' ? 'Brymen' : 'FNIRSI', t.x, t.medido, t.simulado, t.banda, t.diferencia, textoPosicion(f.posicion)];
  });
  const o = c.origen;
  const m = o.tipo === 'practica' ? MONTAJE.get(o.n) : null;
  const practica =
    o.tipo === 'practica'
      ? { etiqueta: m?.label ?? `practica-${o.n}`, nombre: `Práctica ${o.n}${m ? `: ${m.titulo}` : ''}`, ruta: rutaCircuito(c) }
      : { etiqueta: 'editor', nombre: `Circuito del editor: ${c.titulo}`, ruta: o.id ? `#/editor/${o.id}` : '#/editor' };
  return {
    origen: 'banda',
    titulo: `${r.identidad.simulado ? 'Banco simulado (no es una medida): ' : ''}del esquema a la medida, «${c.titulo}»`,
    fecha: r.fin || r.inicio,
    practica,
    aparatos: aparatosDe(r),
    tabla: { columnas: ['Medida', 'Aparato', 'Frecuencia', 'Medido', 'Simulado (nominal)', 'Banda de las tolerancias', 'Diferencia (medido − simulado)', 'Respecto a la banda'], filas },
    datos: {
      formato: 'epa-circuito-medido-1',
      circuito: { titulo: c.titulo, origen: c.origen, netlist: c.texto, piezas: c.piezas },
      puntos,
      fase: r.fase,
      inicio: r.inicio,
      fin: r.fin,
      identidad: r.identidad,
      eleccion: r.eleccion,
      frecuencias: r.frecuencias,
      avisos: [...receta.avisos, ...r.avisos, ...comp.avisos],
      series: r.series,
    },
    medidas: medidasDeResultado({ ejes: { x: { magnitud: 'frecuencia', unidad: 'Hz', escala: 'log' }, y: { magnitud: 'tensión', unidad: 'V', escala: 'lineal' } } }, r),
  };
}
