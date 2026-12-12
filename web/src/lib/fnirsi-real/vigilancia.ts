// 4.1 (owner's note of 11-dic-2026; ENCARGO_41 points 2 and 4): what the image built with `--key-watch` lets the app
// know and do about the FNIRSI's own keyboard, around a measurement of the bench. Pure: runs in Node.
//
//   - The counters (point 4): the KEY answer's bytes 30 + n count the keys of code n that FNIRSI's own key scan found on
//     the keyboard (1 power, 2 to 15 short presses, 16 to 23 held), each up to 255; a key ordered by USB is not counted.
//     The app asks them (the state query, code 0) right before and right after each measurement of the bench; if they
//     changed, it says which keys were pressed and does not take the measurement as good (veredictoTeclas). Under a
//     lock the keys are counted too, as found and as dropped ([29]): a measurement whose every key was dropped by a
//     lock that stood the whole time is still good, and it says so.
//   - The lock (point 2): a KEY request for no key with 0x4C in [3] drops every key of the keyboard but power until
//     3000 ticks after the last such request; 0x55 ends it. Only with the image announcing it (INFO [52] bit 0) and the
//     user's own checkbox (off by default: the FNIRSI's screen does not say it is locked, and its power key still turns
//     it off). BloqueoTeclado keeps it while the app measures, renewing it every second (well before the 3 s). The
//     lock is one for the whole instrument: when two parts of the app hold it at once (a capture of «¿Qué pieza es?»
//     while a recipe measures), DuenosBloqueo makes the last one to let go the one that sends 0x55 (review, M4).
//
// Names of the codes: the link's docs/stock_v120_notes.md, «The handlers of the table at 0x08046548, by code».

import type { RespuestaTecla, VigilanciaTeclas } from './teclas.ts';

/** The keys of each code, as the reader is told («MOVE», «MENU mantenida»…). */
export const NOMBRE_CODIGO: Record<number, string> = {
  1: 'encendido',
  2: 'AUTO',
  3: 'CH1',
  4: 'MOVE',
  5: 'SELECT',
  6: 'TRIGGER',
  7: 'PRM',
  8: 'CH2',
  9: 'SAVE',
  10: 'MENU',
  11: 'arriba',
  12: 'abajo',
  13: 'izquierda',
  14: 'derecha',
  15: 'tecla azul',
  16: 'AUTO mantenida',
  17: 'MOVE mantenida',
  18: 'SELECT mantenida',
  19: 'TRIGGER mantenida',
  20: 'PRM mantenida',
  21: 'SAVE mantenida',
  22: 'MENU mantenida',
  23: 'tecla azul mantenida',
};

/** A counter stops at this value. */
export const TOPE_CONTADOR = 255;

/** One key pressed between two looks at the counters. */
export interface TeclaPulsada {
  codigo: number;
  veces: number;
}

export interface CambioTeclas {
  /** The keys whose counter went up, in code order. */
  pulsadas: TeclaPulsada[];
  /** How many more keys were dropped under a lock. */
  descartadas: number;
  /** Codes whose counter was already at 255 before: a press of them cannot be seen. */
  topes: number[];
  /**
   * Codes whose counter went DOWN (review, M1): the link's state was set up again in between (a restart the counters
   * did not survive), so what was pressed cannot be known.
   */
  bajaron: number[];
}

/** What changed between two answers' counters. */
export function cambioTeclas(antes: VigilanciaTeclas, despues: VigilanciaTeclas): CambioTeclas {
  const pulsadas: TeclaPulsada[] = [];
  const topes: number[] = [];
  const bajaron: number[] = [];
  for (let n = 1; n <= 23; n++) {
    const a = antes.contadores[n] ?? 0;
    const b = despues.contadores[n] ?? 0;
    if (a >= TOPE_CONTADOR) topes.push(n);
    if (b > a) pulsadas.push({ codigo: n, veces: b - a });
    // (a counter that went down: the link's state was set up again — a restart the counters did not survive)
    else if (b < a) bajaron.push(n);
  }
  return { pulsadas, descartadas: Math.max(0, despues.descartadas - antes.descartadas), topes, bajaron };
}

/** «MOVE», «MOVE (2 veces)», joined with commas and «y». */
export function textoPulsadas(p: readonly TeclaPulsada[]): string {
  const v = p.map((t) => `${NOMBRE_CODIGO[t.codigo] ?? `la tecla de código ${t.codigo}`}${t.veces > 1 ? ` (${t.veces} veces)` : ''}`);
  return v.length <= 1 ? (v[0] ?? '') : `${v.slice(0, -1).join(', ')} y ${v[v.length - 1]}`;
}

export interface VeredictoTeclas {
  /** The measurement may be taken as good. */
  buena: boolean;
  /** What to tell the reader ('' when nothing was pressed and no counter is at its top). */
  texto: string;
  cambio: CambioTeclas;
}

/** What is said when a counter went down between the two looks (review, M1). */
export const TEXTO_CONTADORES_ATRAS =
  'Los contadores de teclas del FNIRSI han vuelto atrás durante la medida (el enlace empezó de nuevo, por ejemplo al reiniciarse el aparato): no se sabe si se pulsó alguna tecla.';

/**
 * Whether a measurement holds, from the counters right before and right after it. `bloqueo`: a lock of the app stood
 * the whole time (taken before the first look and renewed in time). Good when nothing was pressed, or when every key
 * pressed (power aside: it is never dropped) was dropped by that lock. A counter that went down (review, M1) is not
 * «nothing pressed»: what happened is not known, and the measurement is not taken as good.
 */
export function veredictoTeclas(antes: VigilanciaTeclas, despues: VigilanciaTeclas, bloqueo = false): VeredictoTeclas {
  const cambio = cambioTeclas(antes, despues);
  const topes = cambio.topes.length
    ? ` ${cambio.topes.length === 1 ? 'El contador de' : 'Los contadores de'} ${cambio.topes.map((n) => NOMBRE_CODIGO[n] ?? n).join(', ')} ${cambio.topes.length === 1 ? 'está' : 'están'} en su tope (255): una pulsación de ${cambio.topes.length === 1 ? 'esa tecla' : 'esas teclas'} no se puede ver.`
    : '';
  if (cambio.bajaron.length) return { buena: false, texto: `${TEXTO_CONTADORES_ATRAS} La medida no se da por buena: vuelva a medir sin tocar el aparato.${topes}`, cambio };
  if (!cambio.pulsadas.length) return { buena: true, texto: topes.trim(), cambio };
  const total = cambio.pulsadas.reduce((s, t) => s + t.veces, 0);
  const encendido = cambio.pulsadas.some((t) => t.codigo === 1);
  const lista = textoPulsadas(cambio.pulsadas);
  if (bloqueo && !encendido && cambio.descartadas >= total)
    return { buena: true, texto: `Durante la medida se pulsaron en el FNIRSI: ${lista}. El bloqueo del teclado las descartó y la medida vale.${topes}`, cambio };
  return {
    buena: false,
    texto: `Durante la medida se pulsaron en el FNIRSI: ${lista}. La medida no se da por buena: vuelva a medir sin tocar el aparato.${topes}`,
    cambio,
  };
}

/** The sentence said next to the lock's checkbox (the owner's two warnings, ENCARGO_41 point 2). */
// (review, M3: only what was checked — the app sends 0x55 itself at the end; on the author's unit, with the program
// killed, a key pressed 6 s later or more was no longer dropped; the lock with the link off the bus was tried in
// emulation only, owner's note of 11-dic-2026, §3 and §5)
export const AVISO_BLOQUEO =
  'La pantalla del FNIRSI no avisa del bloqueo: una tecla pulsada mientras dura no hace nada. La tecla de encendido sigue apagando el aparato. La aplicación quita el bloqueo al terminar cada medida, al cancelarla y mientras le pide que haga algo con las teclas del FNIRSI. Si la aplicación se cierra sin quitarlo, en el aparato del autor una tecla pulsada 6 s o más después ya no se descartó; qué pasa al desenchufar el FNIRSI con el bloqueo puesto solo se ha probado en emulación, no en el aparato.';

/** How often the lock is renewed (ms): the image keeps it 3000 ticks after each request. */
export const RENOVAR_BLOQUEO_MS = 1000;

/**
 * The holders of the instrument's one lock (review, M4), kept by the connection (and by the simulated bench): each
 * BloqueoTeclado is a holder. `pedir(true, …)` takes or renews the lock for that holder; `pedir(false, …)` lets it go,
 * and only the last holder to let go sends 0x55 — while another still holds it, the request sent is a renewal (0x4C),
 * so the other's measurement keeps its lock without a gap.
 */
export class DuenosBloqueo {
  private readonly duenos = new Set<object>();

  pedir(poner: boolean, dueno: object, enviar: (poner: boolean) => Promise<RespuestaTecla>): Promise<RespuestaTecla> {
    if (poner) this.duenos.add(dueno);
    else this.duenos.delete(dueno);
    return enviar(poner || this.duenos.size > 0);
  }

  /** How many hold it now. */
  get cuantos(): number {
    return this.duenos.size;
  }

  /** The link went (or came back): nobody holds the lock of the session that ended. */
  vaciar(): void {
    this.duenos.clear();
  }
}

/**
 * The keyboard's lock while the app measures: `poner` takes it, `renovar` asks again when RENOVAR_BLOQUEO_MS have
 * passed since the last request (call it as often as you like), `quitar` ends it. `enviar(true, this)` sends 0x4C,
 * `enviar(false, this)` 0x55 (the connection builds the request with teclas.ts peticionBloqueo, through its
 * DuenosBloqueo: the last holder to let go is the one whose 0x55 goes). `enPie` is false once a request failed or a
 * renewal came late (a gap of 3 s or more: the lock may have ended, and the keys in between were not dropped).
 */
export class BloqueoTeclado {
  private ultima = -Infinity;
  private puesto = false;
  /** The lock stood without a gap since `poner`. */
  enPie = false;
  /** The last failure, in words ('' when none). */
  error = '';

  constructor(
    private readonly enviar: (poner: boolean, dueno: object) => Promise<RespuestaTecla>,
    private readonly ahora: () => number,
  ) {}

  private async pedir(poner: boolean): Promise<RespuestaTecla | null> {
    try {
      const r = await this.enviar(poner, this);
      this.error = '';
      return r;
    } catch (e) {
      this.error = e instanceof Error && e.message ? e.message : 'El FNIRSI no ha respondido al bloqueo del teclado.';
      return null;
    }
  }

  async poner(): Promise<boolean> {
    const t = this.ahora();
    const r = await this.pedir(true);
    this.puesto = !!r;
    this.enPie = !!r && r.vigilancia?.bloqueo !== false;
    if (r) this.ultima = t;
    return this.enPie;
  }

  async renovar(): Promise<void> {
    if (!this.puesto) return;
    const t = this.ahora();
    if (t - this.ultima < RENOVAR_BLOQUEO_MS) return;
    // (3 s or more since the last request: the image may have ended the lock in between)
    if (t - this.ultima >= 3000) this.enPie = false;
    const r = await this.pedir(true);
    if (!r || r.vigilancia?.bloqueo === false) this.enPie = false;
    else this.ultima = t;
  }

  async quitar(): Promise<void> {
    if (!this.puesto) return;
    this.puesto = false;
    this.enPie = false;
    await this.pedir(false);
  }

  /** It is put (and not yet ended by `quitar`). */
  get puestoAhora(): boolean {
    return this.puesto;
  }
}
