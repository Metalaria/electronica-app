// 4.1 (app41, ENCARGO_41 point 6): the bench on the classroom's screen — with the projection open, the projected step
// is a card that measures on the bench (escalera, diseno, incertidumbre with a bench measurement; 'pieza'), and the
// class did not say which live readings to show (`proyeccion.lecturas`, `trazas`), the audience sees the ones of that
// card's measurement: the two traces and their ratio for a gain by oscilloscope, CH1's trace and peak to peak for a
// voltage by oscilloscope, the meter's display (the Brymen when the bench uses it, else the FNIRSI's multimeter) for a
// voltage by multimeter, and the two traces of «¿Qué pieza es?». The presenter's window reads them
// (lib/clases40/lecturas-vivas.ts, never a number that was not measured) and sends them formatted. Pure: runs in Node.

import type { EleccionInstrumentos } from '../../banco30/tipos.ts';
import type { Lectura40, Tarjeta40 } from '../tipos.ts';
import type { MedidaBanco } from './banco.ts';

/** The bench measurement a card carries (escalera `banco.medida`, diseno `banco`, incertidumbre `medida`), or null. */
export function medidaDeTarjeta(t: Tarjeta40 | null | undefined): MedidaBanco | null {
  if (!t) return null;
  const d = (t as { datos?: unknown }).datos as Record<string, unknown> | null | undefined;
  if (!d || typeof d !== 'object') return null;
  const es = (m: unknown): m is MedidaBanco => !!m && typeof m === 'object' && typeof (m as MedidaBanco).tipo === 'string' && Array.isArray((m as MedidaBanco).puntos);
  if (t.tipo === 'escalera') {
    const b = d.banco as { medida?: unknown } | undefined;
    return es(b?.medida) ? b.medida : null;
  }
  if (t.tipo === 'diseno') return es(d.banco) ? d.banco : null;
  if (t.tipo === 'incertidumbre') return es(d.medida) ? d.medida : null;
  return null;
}

/** What the audience sees of a bench card: its live readings and whether its traces; null for any other step. */
export function proyeccionBanco(t: Tarjeta40 | null | undefined, eleccion: EleccionInstrumentos): { lecturas: Lectura40[]; trazas: boolean } | null {
  if (!t) return null;
  if (t.tipo === 'pieza')
    return {
      lecturas: [
        { fuente: 'fnirsi-ch1', magnitud: 'pp', rotulo: 'CH1, antes de la resistencia' },
        { fuente: 'fnirsi-ch2', magnitud: 'pp', rotulo: 'CH2, sobre la pieza' },
      ],
      trazas: true,
    };
  const m = medidaDeTarjeta(t);
  if (!m) return null;
  const rot = (k: number, defecto: string) => m.puntos[k]?.rotulo ?? defecto;
  if (m.tipo === 'ganancia' && m.metodo === 'osciloscopio')
    return {
      lecturas: [
        { fuente: 'fnirsi-ch1', magnitud: 'pp', rotulo: `CH1, ${rot(0, 'la entrada')}` },
        { fuente: 'fnirsi-ch2', magnitud: 'pp', rotulo: `CH2, ${rot(1, 'la salida')}` },
        { cociente: ['fnirsi-ch2', 'fnirsi-ch1'], signo: m.signo ?? 1, rotulo: 'CH2 / CH1' },
      ],
      trazas: true,
    };
  if (m.tipo === 'tension' && m.metodo === 'osciloscopio') return { lecturas: [{ fuente: 'fnirsi-ch1', magnitud: 'pp', rotulo: `CH1, ${rot(0, 'la tensión')}` }], trazas: true };
  // (4.1, app41-motor4: a current is always the Brymen in series)
  if (m.tipo === 'corriente') return { lecturas: [{ fuente: 'brymen', magnitud: 'pantalla', rotulo: 'El Brymen, en serie' }], trazas: false };
  // (a voltage, a difference or a ratio by multimeter: the meter the bench measures with, one point after the other)
  const fuente = eleccion.brymen ? 'brymen' : 'fnirsi-multimetro';
  return { lecturas: [{ fuente, magnitud: 'pantalla', rotulo: eleccion.brymen ? 'El Brymen' : 'El multímetro del FNIRSI' }], trazas: false };
}
