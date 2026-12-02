// 2.4: gathering pairs of oscilloscope records from the real FNIRSI for practices 1 and 2 of «Caracterizar el banco».
// The connection keeps the last record of each channel (lib/fnirsi-real/conexion.svelte.ts); this looks at it every
// 100 ms, keeps every new one and pairs them by the instrument's clock (respuesta.ts `emparejar`) until there are as
// many pairs as asked. The instrument acquires faster than USB carries and the link drops whole records, never
// parts: some acquisitions never arrive, and that is fine. Plain TypeScript: a component that shows its progress
// passes `alCambiar` and copies the fields into its own state.

import type { Traza } from '../fnirsi-real/osciloscopio.ts';
import { emparejar, type ParRegistros } from './respuesta.ts';

/** No new record for this long: the reader is told what to check. */
const SIN_REGISTROS_MS = 6000;
const CADA_MS = 100;

export class ColectorRegistros {
  /** Pairs gathered so far, and asked for. */
  pares = 0;
  objetivo = 0;
  activo = false;
  mensaje = '';
  /** Called whenever one of the four fields above changes. */
  alCambiar: (() => void) | null = null;
  private vistas = new Set<Traza>();
  private trazas: Traza[] = [];
  private reloj: ReturnType<typeof setInterval> | null = null;

  private leer: () => [Traza | null, Traza | null];
  private ahora: () => number;

  constructor(leer: () => [Traza | null, Traza | null], ahora: () => number = () => Date.now()) {
    this.leer = leer;
    this.ahora = ahora;
  }

  /** Gathers `n` pairs; resolves with them, or rejects when stopped or when no record arrives. */
  recoger(n: number): Promise<ParRegistros[]> {
    this.parar();
    this.vistas = new Set();
    this.trazas = [];
    this.pares = 0;
    this.objetivo = n;
    this.activo = true;
    this.mensaje = 'Esperando registros de los dos canales…';
    this.alCambiar?.();
    // (what the connection holds now was taken before the request: it does not count)
    for (const t of this.leer()) if (t) this.vistas.add(t);
    let ultima = this.ahora();
    return new Promise((resolver, rechazar) => {
      this.alParar = () => rechazar(new Error('Registro detenido.'));
      this.reloj = setInterval(() => {
        let nueva = false;
        for (const t of this.leer())
          if (t && !this.vistas.has(t)) {
            this.vistas.add(t);
            this.trazas.push(t);
            nueva = true;
          }
        if (nueva) ultima = this.ahora();
        const p = emparejar(this.trazas);
        if (p.length !== this.pares) {
          this.pares = p.length;
          this.alCambiar?.();
        }
        if (p.length >= n) {
          this.terminar();
          resolver(p.slice(0, n));
        } else if (this.ahora() - ultima > SIN_REGISTROS_MS) {
          this.terminar();
          rechazar(
            new Error(
              'El FNIRSI no envía registros de los dos canales: póngalo en osciloscopio, en marcha (RUN), con CH1 y CH2 encendidos, y no toque sus teclas mientras registra.',
            ),
          );
        }
      }, CADA_MS);
    });
  }

  private alParar: (() => void) | null = null;

  private terminar(): void {
    if (this.reloj) clearInterval(this.reloj);
    this.reloj = null;
    this.activo = false;
    this.mensaje = '';
    this.alParar = null;
    this.alCambiar?.();
  }

  parar(): void {
    const a = this.alParar;
    this.terminar();
    a?.();
  }
}
