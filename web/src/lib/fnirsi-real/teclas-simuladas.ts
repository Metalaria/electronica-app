// 3.1: the KEY order of the link's patch 9 as the simulated FNIRSI answers it — the fake link of the browser tests
// (transporte.ts Falso) and the simulated bench of the recipes (lib/banco30/backend-simulado.ts) share it. Written
// from the owner's note of 4-dic-2026 (NOTA_PARCHE9.md) and nothing else; it is not a capture:
//   - the request with another [3] or another signature: status 2, nothing stored;
//   - code 0: how the last order went; any other code: stored as the next order (result 1) unless one is still
//     waiting (result 7, not stored, the number is the waiting one's);
//   - the key scan (every 10 ms) handles a stored order: a physical key held keeps it waiting until it expires at
//     1 s (result 6); busy: 4; a code outside the list of the mode: 3; a right, left or AUTO in the voltage entry
//     without the two «looks»: 8 (the simulated FNIRSI never has looks unless a test sets them; with them, 5 unless
//     the test says the run under 1 V was there); a left in the temperature entry: 8; otherwise sent (2), and the key
//     does what the note says it does on the unit (§4): right and left go through the menu one entry at a time, AUTO
//     to Automático, MOVE switches DC/AC in the voltage entry, the blue key puts and takes HOLD, 17/18/19 change the
//     mode (the multimeter starts in Automático);
//   - a change of mode calls `alCambiarModo`: the host makes the link leave the bus and come back (note §6), as it
//     does for a change of mode by hand (or, as an option of the host, keeps it with the link held: not checked on the
//     unit, so both are simulated);
//   - a key pressed by hand (`aMano`): it does what it does, and an order is only sent 300 ms after the last one (note
//     §3); an order not sent within 1 s expires (6). The scan runs with time: the host calls `avanzar` every few ms
//     (the fake link at each read, the simulated bench's virtual clock every 10 ms), not only when the app asks;
//   - every key sent is logged with the instrument's state at that moment (`log`), so a test can check where each one
//     landed.
// The note's per-mode lists (§4) are here in full, codes the app never sends included, so a test can check that the
// simulated image refuses them the way the real one does.
//
// 4.1 (owner's note of 11-dic-2026; the link's README, «A second list of keys» and «The keyboard's keys counted, and
// a host's lock on them»), also not a capture:
//   - the blue key held (23) in the generator, which the second list adds: it turns the output off and on
//     (`aparato.salida`); the rest of the second and third lists (panels and the menu of the oscilloscope) is not
//     simulated: the app never sends those codes;
//   - with `vigilancia` (`--key-watch`): the KEY answer is 46 bytes ([28] a lock stands, [29] keys dropped under one,
//     [30 + n] the keys of code n found on the keyboard, each up to 255; a key ordered by USB is not counted); a key
//     by hand (`aMano`) is counted, and dropped while a lock stands, except the power key (1); a request for no key
//     with 0x4C in [3] takes or renews the lock for 3000 ms, 0x55 ends it; past 3000 ms with no request the next key
//     by hand ends the lock and does what it does. Without `vigilancia` such a request is refused (status 2).

import { BLOQUEO_PONER, BLOQUEO_QUITAR, FIRMA_TECLA, INFORME, ORDEN_TECLA, u32 } from './protocolo.ts';

/** The image's lists of accepted codes per mode (note §4); any other mode accepts none. */
export const LISTAS_TECLAS: Record<number, readonly number[]> = {
  1: [2, 4, 13, 14, 15, 18, 19],
  2: [2, 4, 5, 11, 12, 13, 14, 15, 17, 19],
  3: [10, 11, 12, 13, 14, 15, 17, 18],
  9: [10],
};

/** 4.1: what the second list (`--key-panels`, option `segundaLista`) adds that the app uses: 23 in the generator. */
export const SEGUNDA_LISTA: Record<number, readonly number[]> = { 3: [23] };

/** 4.1: how long a lock lasts after the request that took or renewed it (3000 ticks of 1 ms). */
export const DURACION_BLOQUEO_MS = 3000;

/** The instrument the keys act on (the host keeps it: its frames and its mode byte come from here). */
export interface AparatoTeclas {
  /** Mode byte: 1 multimeter, 2 oscilloscope, 3 generator, 0 the screen of the modes, 9 a panel up. */
  modo: number;
  /** The multimeter's menu entry (0 Auto … 7 large current) and function ([24+6]: 1 DC V, 2 AC V, …). */
  entrada: number;
  funcion: number;
  hold: boolean;
  prm: boolean;
  /** 4.1: the generator's output (on, off); absent: not simulated. */
  salida?: boolean;
}

export interface OpcionesTeclasSimuladas {
  /** 4.1: the image built with `--key-watch`: 46-byte answers, the keys counted, the lock. */
  vigilancia?: boolean;
  /** 4.1 (review, I2): the image has the second list of keys (`--key-panels`): only then is 23 accepted. */
  segundaLista?: boolean;
  /** A physical key is held: an order waits and expires at 1 s (result 6). */
  teclaFisica?: boolean;
  /** The instrument is busy (an AUTO sequence, a change of mode, saving…): result 4. */
  ocupado?: boolean;
  /** The DC and AC «looks» in hundredths of a second (none by default) and whether the run under 1 V is there. */
  miradas?: { continua: number; alterna: number; racha?: boolean };
}

/** The function each entry starts in when the menu reaches it (DC first in voltage; the simulator's choice). */
const FUNCION_DE_ENTRADA: Record<number, number> = { 0: 0, 1: 1, 2: 3, 3: 5, 4: 6, 5: 7, 6: 8, 7: 10 };

export class FirmwareTeclas {
  /** Number of the last order (wraps at 256), its result and code, and when it was stored. */
  numero = 0;
  resultado = 0;
  codigo = 0;
  private guardada = 0;
  /** Keys sent since power-on. */
  enviadas = 0;
  /** Every code received in a valid KEY request, 0 included (the tests read it). */
  recibidas: number[] = [];
  /** Called after a change of mode by a key (the host's re-enumeration). */
  alCambiarModo: ((modo: number) => void) | null = null;
  /** Every key the scan sent, with the instrument's state right before it acted (the tests read it). */
  log: { codigo: number; modo: number; entrada: number; funcion: number; hold: boolean; prm: boolean; hora: number }[] = [];
  /** When a key was last pressed by hand (note §3: an order is only sent 300 ms after it). */
  private ultimaFisica = -Infinity;
  /** 4.1: the keys of each code found on the keyboard (0 to 23, up to 255), those dropped under a lock, and the lock. */
  contadores: number[] = Array.from({ length: 24 }, () => 0);
  descartadas = 0;
  bloqueado = false;
  bloqueoHasta = -Infinity;
  /** 4.1: every lock request received (0x4C, 0x55), with its time (the tests read them). */
  bloqueos: { valor: number; hora: number }[] = [];

  constructor(
    public aparato: AparatoTeclas,
    private readonly ahora: () => number,
    public opciones: OpcionesTeclasSimuladas = {},
  ) {}

  /** The scan: handles the stored order once 10 ms have passed since it was stored. */
  avanzar(): void {
    if (this.resultado !== 1) return;
    const t = this.ahora() - this.guardada;
    if (t < 10) return;
    // (a physical key held, or one pressed less than 300 ms ago: the order waits, and expires at 1 s)
    if (this.opciones.teclaFisica || this.ahora() - this.ultimaFisica < 300) {
      if (t >= 1000) this.resultado = 6;
      return;
    }
    if (this.opciones.ocupado) {
      this.resultado = 4;
      return;
    }
    const a = this.aparato;
    const c = this.codigo;
    if (!(LISTAS_TECLAS[a.modo] ?? []).includes(c) && !(this.opciones.segundaLista && (SEGUNDA_LISTA[a.modo] ?? []).includes(c))) {
      this.resultado = 3;
      return;
    }
    if (a.modo === 1 && a.entrada === 1 && (c === 14 || c === 13 || c === 2)) {
      const m = this.opciones.miradas;
      if (!m || m.continua <= 0 || m.alterna <= 0) {
        this.resultado = 8;
        return;
      }
      if (!m.racha) {
        this.resultado = 5;
        return;
      }
    }
    if (a.modo === 1 && a.entrada === 5 && c === 13) {
      this.resultado = 8;
      return;
    }
    this.resultado = 2;
    this.enviadas++;
    this.log.push({ codigo: c, modo: a.modo, entrada: a.entrada, funcion: a.funcion, hold: a.hold, prm: a.prm, hora: this.ahora() });
    this.pulsar(c);
  }

  /**
   * A key pressed by hand on the instrument (a test's hand): it does what it does at once, and any stored order waits
   * 300 ms more. A change of mode by hand does not call `alCambiarModo` (the host decides about its bus).
   */
  aMano(c: number): void {
    this.ultimaFisica = this.ahora();
    if (this.opciones.vigilancia && c >= 1 && c <= 23) {
      this.contadores[c] = Math.min(255, this.contadores[c]! + 1);
      // (a lock past its 3 s: this key ends it and goes; the power key is never dropped)
      if (this.bloqueado && this.ahora() >= this.bloqueoHasta) this.bloqueado = false;
      if (this.bloqueado && c !== 1) {
        this.descartadas = Math.min(255, this.descartadas + 1);
        return;
      }
    }
    this.pulsar(c, false);
  }

  /** What the key does (note §4, seen on the unit). */
  private pulsar(c: number, porOrden = true): void {
    const a = this.aparato;
    const aModo = c === 17 ? 1 : c === 18 ? 2 : c === 19 ? 3 : 0;
    if (aModo) {
      a.modo = aModo;
      if (aModo === 1) {
        a.entrada = 0;
        a.funcion = 0;
        a.hold = false;
      }
      if (porOrden) this.alCambiarModo?.(aModo);
      return;
    }
    // (4.1: the blue key held in the generator turns its output off and on)
    if (c === 23) {
      if (a.modo === 3 && a.salida !== undefined) a.salida = !a.salida;
      return;
    }
    if (a.modo !== 1) return;
    if (c === 14 || c === 13) {
      a.entrada = (a.entrada + (c === 14 ? 1 : 7)) % 8;
      a.funcion = FUNCION_DE_ENTRADA[a.entrada] ?? 0;
    } else if (c === 2) {
      a.entrada = 0;
      a.funcion = 0;
    } else if (c === 4) {
      // MOVE: DC/AC in voltage (and the other pairs of their entries)
      const pares: Record<number, number> = { 1: 2, 2: 1, 3: 4, 4: 3, 8: 9, 9: 8, 10: 11, 11: 10 };
      a.funcion = pares[a.funcion] ?? a.funcion;
    } else if (c === 15) {
      a.hold = !a.hold;
    }
  }

  /** The response to a KEY request (64 bytes). */
  peticion(informe: ArrayLike<number>): Uint8Array {
    const r = new Uint8Array(INFORME);
    r[0] = ORDEN_TECLA | 0x80;
    r[1] = informe[1] ?? 0;
    // (4.1: a request for no key with 0x4C or 0x55 in [3], in an image with `--key-watch`: the lock)
    const bloqueo = !!this.opciones.vigilancia && informe[2] === 0 && (informe[3] === BLOQUEO_PONER || informe[3] === BLOQUEO_QUITAR);
    if ((informe[3] !== 0 && !bloqueo) || u32(informe, 4) !== FIRMA_TECLA) {
      r[2] = 2;
      return r;
    }
    if (bloqueo) {
      this.bloqueos.push({ valor: informe[3]!, hora: this.ahora() });
      if (informe[3] === BLOQUEO_PONER) {
        this.bloqueado = true;
        this.bloqueoHasta = this.ahora() + DURACION_BLOQUEO_MS;
      } else this.bloqueado = false;
    }
    const codigo = informe[2] ?? 0;
    this.recibidas.push(codigo);
    this.avanzar();
    if (codigo !== 0) {
      if (this.resultado === 1) return this.datos(r, 7);
      this.numero = (this.numero + 1) & 0xff;
      this.codigo = codigo;
      this.resultado = 1;
      this.guardada = this.ahora();
    }
    return this.datos(r, this.resultado);
  }

  private datos(r: Uint8Array, resultado: number): Uint8Array {
    const a = this.aparato;
    const m = this.opciones.miradas;
    r[3] = 16;
    r[8] = this.numero;
    r[9] = resultado;
    r[10] = this.codigo;
    r[11] = a.modo;
    for (let k = 0; k < 4; k++) r[12 + k] = (this.enviadas >>> (8 * k)) & 0xff;
    const dc = m?.continua ?? 0;
    const ac = m?.alterna ?? 0;
    r[16] = dc & 0xff;
    r[17] = dc >> 8;
    r[18] = ac & 0xff;
    r[19] = ac >> 8;
    r[20] = a.modo === 1 && a.entrada === 1 ? a.funcion : 0;
    r[21] = m?.racha ? 20 : 0;
    if (this.opciones.vigilancia) {
      // (4.1: the 46 bytes: the gate's four, 0 without its options; the lock, the keys dropped, the counts)
      r[3] = 46;
      r[28] = this.bloqueado ? 1 : 0;
      r[29] = this.descartadas;
      for (let n = 0; n < 24; n++) r[30 + n] = this.contadores[n]!;
    }
    return r;
  }
}
