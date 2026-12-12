// 4.1 (ENCARGO_41 point 5): a capture for «¿Qué pieza es?» (pieza.ts) from the FNIRSI's live oscilloscope: the records
// of CH1 and CH2 that arrive, kept until there are `pares` pairs of one acquisition each (as `fnlink.py scope --count
// 12` saves them), with the settings the tool needs checked on every record: both channels on, in DC, at 1 V per
// division, 2 ms per division. Nothing is sent to the instrument: the connection already streams its records.
// Pure, with its source injected (the real connection in the page, the tests' records in Node).

import { TEXTO_XY } from '../fnirsi-real/protocolo.ts';
import type { Traza } from '../fnirsi-real/osciloscopio.ts';
import { PARES_CAPTURA, TIEMPO_DIV_CURVA, VOLTIOS_DIV_CURVA, emparejar, type Par } from './pieza.ts';

/** What the capture reads of the instrument, each time it looks. */
export interface FuenteCaptura {
  /** The FNIRSI is connected and in the oscilloscope (else why not, in words). */
  estado(): '' | string;
  /** The last record of each channel (null when none). */
  trazas(): [Traza | null, Traza | null];
  /** The display read as X-Y (true), Y-T (false) or not read (null). */
  pantallaXY(): boolean | null;
  ahora(): number;
  esperar(ms: number): Promise<void>;
}

export interface OpcionesCaptura {
  pares?: number;
  /** Most ms to wait for them (default 20 s). */
  limite?: number;
  /** Told how many pairs there are, as they come. */
  alAvanzar?: (n: number, de: number) => void;
  cancelado?: () => boolean;
}

/** Why a record does not serve the tool ('' when it does). */
export function ajustesMal(t: Traza): string {
  const a = t.ajustes;
  const [c1, c2] = a.canales;
  if (!c1.activo || !c2.activo) return 'Encienda los dos canales del osciloscopio, CH1 y CH2.';
  if (c1.acoplamiento === 'CA' || c2.acoplamiento === 'CA') return 'Ponga CH1 y CH2 en acoplamiento DC.';
  if (c1.voltiosDiv !== VOLTIOS_DIV_CURVA || c2.voltiosDiv !== VOLTIOS_DIV_CURVA) return 'Ponga CH1 y CH2 a 1 V por división (en X1).';
  if (Math.abs(a.tiempoDiv - TIEMPO_DIV_CURVA) > 1e-9) return 'Ponga la base de tiempos en 2 ms por división.';
  if (a.ajustando) return 'Espere a que termine el ajuste automático (AUTO) del osciloscopio.';
  return '';
}

/** The pairs of a capture, or why not (a sentence). */
export async function capturarPares(f: FuenteCaptura, o: OpcionesCaptura = {}): Promise<Par[] | string> {
  const quiere = o.pares ?? PARES_CAPTURA;
  const hasta = f.ahora() + (o.limite ?? 20_000);
  const vistas = new Set<Traza>();
  const trazas: Traza[] = [];
  let ultima = f.ahora();
  let aviso = '';
  for (;;) {
    if (o.cancelado?.()) return 'Captura cancelada.';
    const no = f.estado();
    if (no) return no;
    for (const t of f.trazas()) {
      if (!t || vistas.has(t)) continue;
      vistas.add(t);
      const mal = ajustesMal(t);
      if (mal) {
        aviso = mal;
        continue;
      }
      trazas.push(t);
      ultima = f.ahora();
    }
    const pares = emparejar(trazas);
    o.alAvanzar?.(Math.min(pares.length, quiere), quiere);
    if (pares.length >= quiere) return pares.slice(0, quiere);
    if (f.ahora() >= hasta) {
      if (aviso) return aviso;
      if (f.pantallaXY() === true) return TEXTO_XY;
      return pares.length ? `Solo han llegado ${pares.length} de ${quiere} pares de registros: vuelva a capturar.` : 'No llegan registros de los dos canales: compruebe que el osciloscopio está en RUN, en Y-T y con CH1 y CH2 encendidos.';
    }
    // (no record for 3 s and the display read as X-Y: said at once)
    if (f.ahora() - ultima > 3000 && f.pantallaXY() === true) return TEXTO_XY;
    await f.esperar(30);
  }
}
