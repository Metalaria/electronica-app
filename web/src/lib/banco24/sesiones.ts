// 2.4: the files the owner's tool writes (Metalaria/fnirsi-2c53t-link, `fnlink.py` and `bu86x.py`), read by the app
// and decoded with the app's own decoders (lib/fnirsi-real, lib/brymen-real), so that a session kept on disk can be
// looked at with the same analyses as the practices of «Caracterizar el banco». The formats are those the owner
// documented (docs/formats.md) and the session folders show; this is the app's own reader:
//   - `scope` records: 56 bytes of the oscilloscope's settings and 1024 samples (the first a filler), as binary
//     (`.bin`, 1080 bytes) or as hexadecimal text with «#» comment lines (`.hex`, how the repository keeps them). The
//     channel and the instrument's tick are in the name: `scope_000003_ch2_t3348955.hex`;
//   - `meter` logs: a line per frame of the FNIRSI's multimeter, «<s> s  <text>  <function>  raw <12 bytes>  state
//     <40 bytes>», the function as its name («DC V», «AC V»…) or as «func 0xNN»; between them, «second … bm869s <24
//     bytes>» lines with the Brymen's packets (they take the time of the frame before), and in a `sweep` log
//     «sweep step k of N: …; table a to b, mean m, rms r» lines where each step begins;
//   - `bu86x.py read` logs: «<s> s  <24 bytes>  <text>»;
//   - a generator table (`wave --show --out`): its 100 numbers, one per line.
// Lines that are none of these (titles, comments, `status` lines) are skipped and counted.
// Plain TypeScript: it runs in Node too.

import { decodificarMultimetro } from '../fnirsi-real/multimetro.ts';
import { CABECERA_AJUSTES, MUESTRAS_REGISTRO, leerAjustes, type Traza } from '../fnirsi-real/osciloscopio.ts';
import { decodificar, paqueteValido } from '../brymen-real/protocolo.ts';
import { PUNTOS_ONDA } from '../fnirsi-real/ondas.ts';
import type { Lectura, Medidor, PasoRegistrado } from './barrido.ts';

export type TipoFichero = 'osciloscopio' | 'medidores' | 'brymen' | 'tabla' | 'desconocido';

export interface PasoSesion {
  n: number;
  total: number;
  /** What the step played («flat», «sine at 10 %»…), as the log says it. */
  nombre: string;
  /** Seconds (the log's clock) where it began and where the next began. */
  inicio: number;
  fin: number;
  /** The table's mean and rms about it, in stored counts, as the log says them (null when not said). */
  media: number | null;
  eficaz: number | null;
}

export interface FicheroSesion {
  nombre: string;
  tipo: TipoFichero;
  /** A scope record. */
  traza?: Traza;
  /** The meters' readings (the log's seconds). */
  lecturas?: Record<Medidor, Lectura[]>;
  /** The FNIRSI's function along the log, by its name in the app. */
  funciones?: string[];
  pasos?: PasoSesion[];
  /** The sweep's title line («dc: 61 steps of 6 s; …»). */
  barrido?: string;
  tabla?: number[];
  /** Lines read and lines skipped. */
  lineas: number;
  saltadas: number;
  avisos: string[];
}

/** The converter's rails as the records show them (a clipped wave sits on them; osciloscopio.ts). */
const TOPE_BAJO = 5;
const TOPE_ALTO = 244;

const NOMBRE_REGISTRO = /scope_\d+_ch([12])_t(\d+)/i;

function bytesHex(t: string): number[] | null {
  const limpio = t.replace(/\s+/g, '');
  if (!limpio || limpio.length % 2 || /[^0-9a-f]/i.test(limpio)) return null;
  return Array.from({ length: limpio.length / 2 }, (_, k) => parseInt(limpio.slice(2 * k, 2 * k + 2), 16));
}

/** A `scope` record (1080 bytes) as the app's trace; null when it is not one. */
export function trazaDeRegistro(bytes: ArrayLike<number>, canal: 0 | 1, tick: number): Traza | null {
  if (bytes.length !== CABECERA_AJUSTES + MUESTRAS_REGISTRO) return null;
  const ajustes = leerAjustes(Array.from({ length: CABECERA_AJUSTES }, (_, k) => bytes[k]!));
  if (!ajustes) return null;
  // (the first sample is a filler of the acquisition)
  const muestras = Uint8Array.from({ length: MUESTRAS_REGISTRO - 1 }, (_, k) => bytes[CABECERA_AJUSTES + 1 + k]!);
  let min = 255;
  let max = 0;
  for (const m of muestras) {
    if (m < min) min = m;
    if (m > max) max = m;
  }
  return { canal, secuencia: tick & 0xff, tick, ajustes, muestras, saturada: min <= TOPE_BAJO || max >= TOPE_ALTO };
}

/** Function words of the FNIRSI's meter chip (docs/formats.md), by the names the owner's logs print. */
const PALABRAS: [RegExp, number][] = [
  [/^func 0x([0-9a-f]{2})$/i, -1],
  [/^auto$/i, 0x14],
  [/^dc v$/i, 0x0c],
  [/^ac v$/i, 0x0d],
  [/^dc ma$/i, 0x11],
  [/^ac ma$/i, 0x16],
  [/^dc a$/i, 0x10],
  [/^ac a$/i, 0x15],
  [/ohm|resist/i, 0x0b],
  [/contin/i, 0x17],
  [/diod/i, 0x0e],
  [/capac/i, 0x0a],
  [/temp/i, 0x12],
];

function palabraDe(nombre: string): number {
  const n = nombre.trim();
  for (const [re, w] of PALABRAS) {
    const m = re.exec(n);
    if (m) return w < 0 ? parseInt(m[1]!, 16) : w;
  }
  return 0;
}

const LINEA_MEDIDOR = /^\s*([\d.]+) s\s+(.*?)\s{2,}((?:func 0x[0-9a-f]{2})|[A-Za-z][A-Za-z ]*?)\s+raw ((?:[0-9a-f]{2} ){11}[0-9a-f]{2})\s+state ([0-9a-f]{80})\s*$/i;
const LINEA_SEGUNDO = /^\s*second\s.*bm869s ((?:[0-9a-f]{2} ){23}[0-9a-f]{2})\s*$/i;
const LINEA_BU86X = /^\s*([\d.]+) s\s+((?:[0-9a-f]{2} ){23}[0-9a-f]{2})(?:\s.*)?$/i;
const LINEA_PASO = /^\s*sweep\s+step (\d+) of (\d+): (.*?)(?:; table (-?\d+) to (-?\d+), mean ([\d.]+), rms ([\d.]+))?\s*$/i;
const LINEA_BARRIDO = /^\s*sweep\s+(\w+: \d+ steps.*)$/i;

/** One FNIRSI frame of a log as a reading (the app's decoder; time in the log's seconds). */
function lecturaFnirsi(t: number, palabra: number, trama: number[], estado: number[]): { lectura: Lectura; funcion: string } {
  const informe = new Uint8Array(64);
  informe[0] = 0x90;
  informe[2] = 1;
  const tick = Math.round(t * 1000) >>> 0;
  informe[4] = tick & 0xff;
  informe[5] = (tick >> 8) & 0xff;
  informe[6] = (tick >> 16) & 0xff;
  informe[7] = (tick >>> 24) & 0xff;
  informe.set(trama, 8);
  informe[20] = palabra;
  informe[21] = 1;
  informe.set(estado, 24);
  const l = decodificarMultimetro(informe);
  const ok = l.fiable && !l.hold;
  return {
    lectura: { t, valor: ok ? l.pantalla.valor : null, decimales: l.pantalla.decimales, prefijo: l.pantalla.prefijo, texto: l.pantalla.texto, frecuencia: l.frecuencia },
    funcion: l.funcion,
  };
}

function lecturaBrymen(t: number, paquete: number[]): Lectura | null {
  if (!paqueteValido(paquete)) return null;
  const l = decodificar(paquete);
  const p = l.principal;
  return { t, valor: l.hold || l.rel ? null : p.valor, decimales: p.decimales, prefijo: p.prefijo, texto: p.texto, frecuencia: null };
}

/** A text file of the owner's tool, whatever it is. */
export function leerTexto(nombre: string, texto: string): FicheroSesion {
  const lineas = texto.split(/\r?\n/);
  const avisos: string[] = [];
  const base = { nombre, lineas: lineas.length, avisos };
  // A scope record kept as hexadecimal text.
  const reg = NOMBRE_REGISTRO.exec(nombre);
  const sinComentarios = lineas.filter((l) => !l.trimStart().startsWith('#')).join('');
  const comoHex = bytesHex(sinComentarios);
  if (comoHex && comoHex.length === CABECERA_AJUSTES + MUESTRAS_REGISTRO) {
    const canal = reg ? ((Number(reg[1]) - 1) as 0 | 1) : 0;
    const traza = trazaDeRegistro(comoHex, canal, reg ? Number(reg[2]) : 0);
    if (traza) {
      if (!reg) avisos.push('El nombre del fichero no dice el canal ni el reloj del aparato (scope_…_ch1_t…): se toma como CH1.');
      return { ...base, tipo: 'osciloscopio', traza, saltadas: 0 };
    }
  }
  const fnirsi: Lectura[] = [];
  const brymen: Lectura[] = [];
  const funciones = new Set<string>();
  const pasos: PasoSesion[] = [];
  const numeros: number[] = [];
  let soloNumeros = true;
  let barrido: string | undefined;
  let ultimo = 0;
  let saltadas = 0;
  let deBu86x = 0;
  for (const linea of lineas) {
    if (!linea.trim()) continue;
    let m = LINEA_MEDIDOR.exec(linea);
    if (m) {
      soloNumeros = false;
      ultimo = Number(m[1]);
      try {
        const r = lecturaFnirsi(ultimo, palabraDe(m[3]!), bytesHex(m[4]!)!, bytesHex(m[5]!)!);
        fnirsi.push(r.lectura);
        funciones.add(r.funcion);
      } catch {
        saltadas++;
      }
      continue;
    }
    if ((m = LINEA_SEGUNDO.exec(linea))) {
      soloNumeros = false;
      const l = lecturaBrymen(ultimo, bytesHex(m[1]!)!);
      if (l) brymen.push(l);
      else saltadas++;
      continue;
    }
    if ((m = LINEA_PASO.exec(linea))) {
      soloNumeros = false;
      const anterior = pasos[pasos.length - 1];
      if (anterior) anterior.fin = ultimo;
      pasos.push({
        n: Number(m[1]),
        total: Number(m[2]),
        nombre: m[3]!,
        inicio: ultimo,
        fin: ultimo,
        media: m[6] ? Number(m[6]) : null,
        eficaz: m[7] ? Number(m[7]) : null,
      });
      continue;
    }
    if ((m = LINEA_BARRIDO.exec(linea))) {
      soloNumeros = false;
      barrido = m[1];
      continue;
    }
    if ((m = LINEA_BU86X.exec(linea))) {
      soloNumeros = false;
      const t = Number(m[1]);
      const l = lecturaBrymen(t, bytesHex(m[2]!)!);
      if (l) {
        brymen.push(l);
        deBu86x++;
      } else saltadas++;
      continue;
    }
    const n = linea.trim();
    if (/^-?\d+$/.test(n)) numeros.push(Number(n));
    else {
      soloNumeros = false;
      saltadas++;
    }
  }
  if (soloNumeros && numeros.length === PUNTOS_ONDA) return { ...base, tipo: 'tabla', tabla: numeros, saltadas: 0 };
  if (fnirsi.length) {
    const ultimoT = fnirsi[fnirsi.length - 1]!.t;
    if (pasos.length) pasos[pasos.length - 1]!.fin = Math.max(pasos[pasos.length - 1]!.fin, ultimoT);
    if (pasos.length && pasos[0]!.total !== pasos.length)
      avisos.push(`El barrido anuncia ${pasos[0]!.total} pasos y el registro tiene ${pasos.length}: se interrumpió.`);
    return { ...base, tipo: 'medidores', lecturas: { fnirsi, brymen }, funciones: [...funciones], pasos, barrido, saltadas };
  }
  if (deBu86x) return { ...base, tipo: 'brymen', lecturas: { fnirsi: [], brymen }, saltadas };
  return { ...base, tipo: 'desconocido', saltadas };
}

/** A file as it was opened: binary records (`.bin`) by their bytes, anything else as text. */
export function leerFichero(nombre: string, bytes: Uint8Array): FicheroSesion {
  const reg = NOMBRE_REGISTRO.exec(nombre);
  if (bytes.length === CABECERA_AJUSTES + MUESTRAS_REGISTRO && /\.bin$/i.test(nombre)) {
    const traza = trazaDeRegistro(bytes, reg ? ((Number(reg[1]) - 1) as 0 | 1) : 0, reg ? Number(reg[2]) : 0);
    if (traza) return { nombre, tipo: 'osciloscopio', traza, lineas: 0, saltadas: 0, avisos: reg ? [] : ['El nombre del fichero no dice el canal: se toma como CH1.'] };
  }
  return leerTexto(nombre, new TextDecoder().decode(bytes));
}

/** The steps of a sweep log as the sweep engine's steps (lib/banco24/barrido.ts), for its summaries. */
export function pasosRegistrados(f: FicheroSesion): PasoRegistrado[] {
  const lecturas = f.lecturas ?? { fnirsi: [], brymen: [] };
  return (f.pasos ?? []).map((p) => ({
    n: p.n,
    nombre: p.nombre,
    muestras: [],
    // (the log gives the table's mean and rms, not its samples: two values with that mean and that rms stand for it)
    guardadas: p.media === null ? [] : [p.media - (p.eficaz ?? 0), p.media + (p.eficaz ?? 0)],
    inicio: p.inicio,
    fin: p.fin,
    lecturas: {
      fnirsi: lecturas.fnirsi.filter((l) => l.t >= p.inicio && l.t <= p.fin),
      brymen: lecturas.brymen.filter((l) => l.t >= p.inicio && l.t <= p.fin),
    },
  }));
}

