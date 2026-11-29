// Geometry of the virtual breadboard («protoboard»). Plain TypeScript (runs in Node for the tests).
//
// Units: one pitch (2,54 mm) = 1, y DOWN, every hole on integer coordinates. A board has N columns of
// holes (x = 1…N; 30 for a «400 puntos» board, 63 for an «830 puntos» one) and, from top to bottom:
//   y = 0   top + rail (red line, outer)        y = 1   top − rail (blue line)
//   y = 3…7 rows a–e: one vertical strip of 5 holes per column (top half)
//   y = 8…9 the centre channel (0,3 in: a DIP straddles it with its pins on rows e and f)
//   y = 10…14 rows f–j: the strips of the bottom half
//   y = 16  bottom − rail (blue)                 y = 17  bottom + rail (red, outer)
// Rail holes come in groups of 5 with a gap; each rail row is one conductor along the whole board.
// Several boards stack downwards, ALTO_PLACA apart (board b: y + b·ALTO_PLACA); their rails are separate.
// Off-board equipment (bench supply, generator…) lives above the first board (y < 0), not on holes.

export type Pt = [number, number];

export const ALTO_PLACA = 21;
/** Rows of the rails (relative to the board) and their polarity marking. */
export const FILAS_RIEL = [0, 1, 16, 17] as const;
export const SIGNO_RIEL = ['+', '−', '−', '+'] as const;
export const FILAS_ARRIBA = [3, 4, 5, 6, 7] as const;
export const FILAS_ABAJO = [10, 11, 12, 13, 14] as const;
export const LETRAS = 'abcdefghij';
/** Top of the off-board area (equipment above the first board). */
export const Y_EQUIPOS = -16;

export interface ConfigPlaca {
  placas: number;
  columnas: number;
  /** 2.3 (montajes23): a real board model (MODELOS_PLACA) with its own rail polarity and rail holes. */
  modelo?: string;
}

/**
 * 2.3 (montajes23): real board models. The owner's breadboard (photo of 28-11 and its box) is an ELEGOO 830-point
 * board: 63 rows of strips (a–e | f–j) and, on each side, a pair of rails of 50 holes in ten groups of five (rows 3–7,
 * 9–13 … 57–61). Held upright with row 1 at the top, letters a–e on the left, the left pair is «+» at the edge and «−»
 * inside, and the right pair «+» inside and «−» at the edge. This file's horizontal picture of it is that board turned
 * a quarter turn anticlockwise (row 1 on the left, as here): a real turn, not a mirror, so a DIP or a TO-92 placed here
 * is placed the same way on the real board. Turned so, the right pair is on top (y = 0 «−» at the edge, y = 1 «+»),
 * the strips read j…f above the channel and e…a below it, and the left pair is at the bottom (y = 16 «−», y = 17 «+»
 * at the edge). The app's own board (a–e on top, + − − +) is the mirror image of this one. Electrically a rail is a
 * rail: only the names and the drawing change. The manufacturer's drawing on the box shows each rail as one strip along
 * the whole board; the real guide still checks the owner's unit end to end.
 */
export interface ModeloPlaca {
  id: string;
  nombre: string;
  columnas: number;
  /** Polarity printed along each rail row (FILAS_RIEL order). */
  signos: readonly ['+' | '−', '+' | '−', '+' | '−', '+' | '−'];
  /** Letter of each strip row from the top (y = 3…7, then 10…14). */
  letras: string;
  /** Columns with rail holes. */
  rielCol: readonly number[];
}

export const MODELOS_PLACA: Record<string, ModeloPlaca> = {
  elegoo830: {
    id: 'elegoo830',
    nombre: 'protoboard ELEGOO de 830 puntos',
    columnas: 63,
    signos: ['−', '+', '−', '+'],
    letras: 'jihgfedcba',
    rielCol: Array.from({ length: 59 }, (_, i) => i + 3).filter((c) => (c - 3) % 6 < 5),
  },
};

/** Polarity printed along rail row `i` (0–3) of a configuration. */
export function signoRiel(cfg: { modelo?: string } | null | undefined, i: number): '+' | '−' {
  const m = cfg?.modelo ? MODELOS_PLACA[cfg.modelo] : undefined;
  return (m?.signos[i] ?? SIGNO_RIEL[i] ?? '+') as '+' | '−';
}

/** Letters of the strip rows from the top (a–j on the app's own board). */
export function letrasDe(cfg: { modelo?: string } | null | undefined): string {
  const m = cfg?.modelo ? MODELOS_PLACA[cfg.modelo] : undefined;
  return m?.letras ?? LETRAS;
}

/** Columns with rail holes of a configuration (its model's, or the app's own boards'). */
export function columnasRielDe(cfg: ConfigPlaca): number[] {
  const m = cfg.modelo ? MODELOS_PLACA[cfg.modelo] : undefined;
  return m && m.columnas === cfg.columnas ? [...m.rielCol] : columnasRiel(cfg.columnas);
}

export interface Agujero {
  x: number;
  y: number;
  placa: number;
  tipo: 'tira' | 'riel';
  /** Conductor it belongs to: «T<placa>:<columna>:<a|b>» (strip) or «R<placa>:<0-3>» (rail). */
  nodo: string;
  /** Row letter (a–j) for strips; the rail index 0–3 for rails. */
  fila: string;
}

/** Columns that have rail holes (groups of five with a one-hole gap). */
export function columnasRiel(n: number): number[] {
  const s = n <= 30 ? 2 : 3;
  const res: number[] = [];
  for (let c = s; c <= n; c++) if ((c - s) % 6 < 5) res.push(c);
  return res;
}

const cacheRiel = new Map<string, Set<number>>();
function esColumnaRiel(cfg: ConfigPlaca, x: number): boolean {
  const k = `${cfg.columnas}:${cfg.modelo ?? ''}`;
  let s = cacheRiel.get(k);
  if (!s) cacheRiel.set(k, (s = new Set(columnasRielDe(cfg))));
  return s.has(x);
}

/** The hole at a point, or null (between holes, in the channel, outside the boards). */
export function agujero(cfg: ConfigPlaca, x: number, y: number): Agujero | null {
  if (!Number.isInteger(x) || !Number.isInteger(y) || y < 0) return null;
  const placa = Math.floor(y / ALTO_PLACA);
  if (placa >= cfg.placas) return null;
  const ry = y - placa * ALTO_PLACA;
  if (x < 1 || x > cfg.columnas) return null;
  const ir = (FILAS_RIEL as readonly number[]).indexOf(ry);
  if (ir >= 0) {
    if (!esColumnaRiel(cfg, x)) return null;
    return { x, y, placa, tipo: 'riel', nodo: `R${placa}:${ir}`, fila: String(ir) };
  }
  if (ry >= 3 && ry <= 7) return { x, y, placa, tipo: 'tira', nodo: `T${placa}:${x}:a`, fila: letrasDe(cfg)[ry - 3]! };
  if (ry >= 10 && ry <= 14) return { x, y, placa, tipo: 'tira', nodo: `T${placa}:${x}:b`, fila: letrasDe(cfg)[ry - 5]! };
  return null;
}

/** «c12» style name of a hole for messages: «fila b, columna 12» or «carril + superior». */
export function nombreAgujero(cfg: ConfigPlaca, x: number, y: number): string {
  const a = agujero(cfg, x, y);
  if (!a) return `(${x}, ${y})`;
  const pl = cfg.placas > 1 ? ` de la placa ${a.placa + 1}` : '';
  if (a.tipo === 'riel') return `carril ${signoRiel(cfg, Number(a.fila))} ${Number(a.fila) < 2 ? 'superior' : 'inferior'}${pl}`;
  return `${a.fila}${x}${pl}`;
}

/**
 * 1.3 (tactil13): the name of a hole in the preview of a placement drag — «C12 · tira 12 de arriba», «Carril +
 * superior · columna 4» —, with the board when there are several.
 */
export function etiquetaHueco(cfg: ConfigPlaca, x: number, y: number): string {
  const a = agujero(cfg, x, y);
  if (!a) return '';
  const pl = cfg.placas > 1 ? ` · placa ${a.placa + 1}` : '';
  if (a.tipo === 'riel') return `Carril ${signoRiel(cfg, Number(a.fila))} ${Number(a.fila) < 2 ? 'superior' : 'inferior'} · columna ${x}${pl}`;
  return `${a.fila.toUpperCase()}${x} · tira ${x} de ${a.nodo.endsWith(':a') ? 'arriba' : 'abajo'}${pl}`;
}

/** Every hole of a board configuration. */
export function agujeros(cfg: ConfigPlaca): Agujero[] {
  const res: Agujero[] = [];
  for (let p = 0; p < cfg.placas; p++) {
    for (let ry = 0; ry < ALTO_PLACA; ry++) {
      for (let x = 1; x <= cfg.columnas; x++) {
        const a = agujero(cfg, x, p * ALTO_PLACA + ry);
        if (a) res.push(a);
      }
    }
  }
  return res;
}

/** Holes of one conductor (strip or rail). */
export function agujerosDe(cfg: ConfigPlaca, nodo: string): Pt[] {
  const m = /^([TR])(\d+):(\d+)(?::([ab]))?$/.exec(nodo);
  if (!m) return [];
  const placa = Number(m[2]);
  const oy = placa * ALTO_PLACA;
  if (m[1] === 'T') {
    const x = Number(m[3]);
    const filas = m[4] === 'a' ? FILAS_ARRIBA : FILAS_ABAJO;
    return filas.map((f) => [x, oy + f] as Pt);
  }
  const y = oy + FILAS_RIEL[Number(m[3])]!;
  return columnasRielDe(cfg).map((x) => [x, y] as Pt);
}

/** Rectangle of a board (world units) as drawn: [x0, y0, x1, y1]. */
export function rectPlaca(cfg: ConfigPlaca, placa: number): [number, number, number, number] {
  const oy = placa * ALTO_PLACA;
  return [-0.9, oy - 1.1, cfg.columnas + 1.9, oy + 18.1];
}

/** Bounds of everything that can be drawn (equipment area included). */
export function limitesMundo(cfg: ConfigPlaca): [number, number, number, number] {
  return [-2, Y_EQUIPOS - 1, cfg.columnas + 3, cfg.placas * ALTO_PLACA - 1.5];
}

export const clavePt = (x: number, y: number): string => `${x},${y}`;
