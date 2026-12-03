// 2.5 (owner's point 2): the bench notebook — everything the reader measures with his real instruments, in one
// timeline: the characterisation practices of appendix M (a result kept in the profile, his results next to the
// author's), the captures for the book, the band of tolerances, the sweeps, the real records and the guided builds.
// Each entry has its date, the instruments (and the FNIRSI's link patch), the practice it came from, the reader's
// note and the photos of his set-up. Pure: shapes, checks, the CSV and the ZIP of the whole notebook; the state and
// its storage are in cuaderno.svelte.ts, the photos (only on this device) in fotos.ts.
//
// Synchronised as store `cuaderno-banco` (one item per entry, last write wins): the entries and their data travel,
// the photos do NOT (a photo is hundreds of kilobytes and the synchronised file carries every store at once); an
// entry only lists the ids of its photos, and another device says that they are on the device that took them.
// Data larger than LIMITE_DATOS are not kept in the entry (its table, which is small, is).

//
// 3.0 (owner's point 3): an entry carries its «paired measurements» (`medidas`: the same quantity measured by two
// instruments or against a known value), from which the bench profile learns (lib/perfil30/aprendizaje.ts). Schema 2
// of the store (lib/esquemas.ts): the migration writes them into the 2.5 entries that hold a profile result; an entry
// written by a 2.5 app (it keeps the field when it rewrites an entry, and leaves it out of the ones it makes) is read
// the same way (`medidasDeEntrada`), so nothing is lost either way.

import { medidasDeEntrada, type MedidaPareada } from '../perfil30/aprendizaje.ts';

export const CLAVE_CUADERNO = 'cuaderno-banco';

/** Where an entry came from. */
export type OrigenCuaderno = 'caracterizar' | 'perfil' | 'captura' | 'banda' | 'barrido' | 'registro' | 'montaje' | 'nota';

export const NOMBRE_ORIGEN: Record<OrigenCuaderno, string> = {
  caracterizar: 'Caracterizar el banco',
  perfil: 'Perfil del banco',
  captura: 'Captura para el libro',
  banda: 'Banda de tolerancias',
  barrido: 'Barrido',
  registro: 'Registro de los aparatos',
  montaje: 'Montaje guiado',
  nota: 'Nota',
};

export interface AparatoCuaderno {
  tipo: 'fnirsi' | 'brymen';
  /** The instrument («FNIRSI 2C53T», «Brymen BM869s»). */
  nombre: string;
  /** The name its link or cable gave (no serial number exists), when it gave one. */
  enlace?: string;
  /** FNIRSI: the link's patch and protocol, as its INFO gave them. */
  parche?: number | null;
  protocolo?: number | null;
}

export interface TablaCuaderno {
  columnas: string[];
  filas: string[][];
}

export interface EntradaCuaderno {
  id: string;
  /** Last change (ms): the synchronisation's time. */
  t: number;
  /** When it was measured (ms). */
  fecha: number;
  origen: OrigenCuaderno;
  titulo: string;
  /** The practice it came from: its label («pracM-6», «sec-22.2», «montaje-3»), name and route. */
  practica: { etiqueta: string; nombre: string; ruta: string } | null;
  aparatos: AparatoCuaderno[];
  /** What was measured, as the page showed it. */
  tabla: TablaCuaderno | null;
  /** The original data when small (a capture's JSON…); null otherwise. */
  datos: unknown;
  /** The reader's note. */
  nota: string;
  /** Ids of the photos of the set-up (fotos.ts; only on the device that took them). */
  fotos: string[];
  /** 3.0: the paired measurements the bench profile learns from (lib/perfil30/aprendizaje.ts); absent in a 2.5 entry. */
  medidas?: MedidaPareada[];
}

/** Largest data kept in an entry (serialised): the rest stays out of the notebook (its table is enough). */
export const LIMITE_DATOS = 64 * 1024;
/** Most photos an entry takes. */
export const MAXIMO_FOTOS = 6;

const ORIGENES = Object.keys(NOMBRE_ORIGEN) as OrigenCuaderno[];
const esTexto = (v: unknown): v is string => typeof v === 'string';
const esTiempo = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

function tablaValida(v: unknown): v is TablaCuaderno | null {
  if (v === null) return true;
  if (!v || typeof v !== 'object') return false;
  const t = v as Record<string, unknown>;
  return Array.isArray(t.columnas) && t.columnas.every(esTexto) && Array.isArray(t.filas) && t.filas.every((f) => Array.isArray(f) && f.every(esTexto));
}

export function entradaValida(v: unknown): v is EntradaCuaderno {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const x = v as Record<string, unknown>;
  const p = x.practica as Record<string, unknown> | null;
  return (
    esTexto(x.id) &&
    esTiempo(x.t) &&
    esTiempo(x.fecha) &&
    ORIGENES.includes(x.origen as OrigenCuaderno) &&
    esTexto(x.titulo) &&
    (p === null || (!!p && typeof p === 'object' && esTexto(p.etiqueta) && esTexto(p.nombre) && esTexto(p.ruta))) &&
    Array.isArray(x.aparatos) &&
    x.aparatos.every((a) => !!a && typeof a === 'object' && ((a as AparatoCuaderno).tipo === 'fnirsi' || (a as AparatoCuaderno).tipo === 'brymen') && esTexto((a as AparatoCuaderno).nombre)) &&
    tablaValida(x.tabla) &&
    'datos' in x &&
    esTexto(x.nota) &&
    Array.isArray(x.fotos) &&
    x.fotos.every(esTexto) &&
    (x.medidas === undefined || Array.isArray(x.medidas))
  );
}

/** A new id: time and randomness (two devices never make the same one). */
export function idCuaderno(ahora = Date.now()): string {
  return `c${ahora.toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/** The data as they go into the entry: themselves when small, else null. */
export function datosQueCaben(datos: unknown): unknown {
  if (datos === undefined) return null;
  try {
    return JSON.stringify(datos).length <= LIMITE_DATOS ? datos : null;
  } catch {
    return null;
  }
}

/** A new entry (the caller fills what it knows). */
export function nuevaEntrada(e: Partial<EntradaCuaderno> & Pick<EntradaCuaderno, 'origen' | 'titulo'>, ahora = Date.now()): EntradaCuaderno {
  return {
    id: e.id ?? idCuaderno(ahora),
    t: ahora,
    fecha: e.fecha ?? ahora,
    origen: e.origen,
    titulo: e.titulo,
    practica: e.practica ?? null,
    aparatos: e.aparatos ?? [],
    tabla: e.tabla ?? null,
    datos: datosQueCaben(e.datos),
    nota: e.nota ?? '',
    fotos: e.fotos ?? [],
    // (3.0: always written; a 2.5 profile result gives its own)
    medidas: e.medidas ?? medidasDeEntrada({ origen: e.origen, datos: e.datos }),
  };
}

/** Newest first; one list per day («3 de diciembre de 2026»). */
export function porDias(entradas: EntradaCuaderno[]): { dia: string; entradas: EntradaCuaderno[] }[] {
  const out: { dia: string; entradas: EntradaCuaderno[] }[] = [];
  for (const e of [...entradas].sort((a, b) => b.fecha - a.fecha || b.t - a.t)) {
    const dia = fechaLarga(e.fecha);
    const ultimo = out[out.length - 1];
    if (ultimo?.dia === dia) ultimo.entradas.push(e);
    else out.push({ dia, entradas: [e] });
  }
  return out;
}

export function fechaLarga(t: number): string {
  return new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function hora(t: number): string {
  return new Date(t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
}

/** «FNIRSI 2C53T (parche 7, protocolo 3) · Brymen BM869s» */
export function textoAparatos(a: AparatoCuaderno[]): string {
  if (!a.length) return 'Sin aparatos conectados';
  return a
    .map((x) => {
      const extra = [x.enlace ? `${x.tipo === 'brymen' ? 'cable' : 'enlace'} «${x.enlace}»` : '', x.parche != null ? `parche ${x.parche}` : '', x.protocolo != null ? `protocolo ${x.protocolo}` : ''].filter(Boolean).join(', ');
      return extra ? `${x.nombre} (${extra})` : x.nombre;
    })
    .join(' · ');
}

// ------------------------------------------------------------------ CSV

function campo(t: string): string {
  return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

export function csv(columnas: string[], filas: string[][]): string {
  return [columnas, ...filas].map((f) => f.map(campo).join(',')).join('\n') + '\n';
}

/** «2026-12-03T10:15:00» in local time (what the reader saw), for the CSV and the file names. */
export function isoLocal(t: number): string {
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** The file of an entry's data inside the ZIP. */
export const ficheroDatos = (e: EntradaCuaderno) => `datos/${isoLocal(e.fecha).replace(/:/g, '')}-${e.id}.csv`;

/** One line per entry: the notebook's index. */
export function csvIndice(entradas: EntradaCuaderno[], fotosDe: (e: EntradaCuaderno) => string[] = (e) => e.fotos): string {
  const ordenadas = [...entradas].sort((a, b) => a.fecha - b.fecha);
  return csv(
    ['fecha', 'origen', 'titulo', 'practica', 'ruta', 'aparatos', 'nota', 'datos', 'fotos', 'id'],
    ordenadas.map((e) => [
      isoLocal(e.fecha),
      NOMBRE_ORIGEN[e.origen],
      e.titulo,
      e.practica?.nombre ?? '',
      e.practica?.ruta ?? '',
      textoAparatos(e.aparatos),
      e.nota,
      e.tabla ? ficheroDatos(e) : '',
      fotosDe(e).join(' '),
      e.id,
    ]),
  );
}

// ------------------------------------------------------------------ ZIP (stored, no compression: photos are JPEG already)

const TABLA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = TABLA_CRC[(c ^ b[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export interface FicheroZip {
  nombre: string;
  bytes: Uint8Array;
  /** Its date (ms); the ZIP's own date otherwise. */
  t?: number;
}

function fechaDos(t: number): { hora: number; dia: number } {
  const d = new Date(t);
  const año = Math.max(1980, d.getFullYear());
  return {
    hora: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    dia: ((año - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

/** A ZIP of the files given (stored; names in UTF-8, flag 11). */
export function crearZip(ficheros: FicheroZip[], ahora = Date.now()): Uint8Array {
  const cod = new TextEncoder();
  const partes: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let desplazamiento = 0;
  for (const f of ficheros) {
    const nombre = cod.encode(f.nombre);
    const crc = crc32(f.bytes);
    const { hora, dia } = fechaDos(f.t ?? ahora);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint16(8, 0, true);
    local.setUint16(10, hora, true);
    local.setUint16(12, dia, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, f.bytes.length, true);
    local.setUint32(22, f.bytes.length, true);
    local.setUint16(26, nombre.length, true);
    local.setUint16(28, 0, true);
    partes.push(new Uint8Array(local.buffer), nombre, f.bytes);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(8, 0x0800, true);
    c.setUint16(10, 0, true);
    c.setUint16(12, hora, true);
    c.setUint16(14, dia, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, f.bytes.length, true);
    c.setUint32(24, f.bytes.length, true);
    c.setUint16(28, nombre.length, true);
    c.setUint32(42, desplazamiento, true);
    central.push(new Uint8Array(c.buffer), nombre);
    desplazamiento += 30 + nombre.length + f.bytes.length;
  }
  const tamCentral = central.reduce((s, x) => s + x.length, 0);
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true);
  fin.setUint16(8, ficheros.length, true);
  fin.setUint16(10, ficheros.length, true);
  fin.setUint32(12, tamCentral, true);
  fin.setUint32(16, desplazamiento, true);
  const todo = [...partes, ...central, new Uint8Array(fin.buffer)];
  const out = new Uint8Array(todo.reduce((s, x) => s + x.length, 0));
  let i = 0;
  for (const x of todo) {
    out.set(x, i);
    i += x.length;
  }
  return out;
}

/** The files of a ZIP made by crearZip (for the tests and to check a ZIP before it is saved). */
export function leerZip(z: Uint8Array): FicheroZip[] {
  const v = new DataView(z.buffer, z.byteOffset, z.byteLength);
  const dec = new TextDecoder();
  const out: FicheroZip[] = [];
  let i = 0;
  while (i + 30 <= z.length && v.getUint32(i, true) === 0x04034b50) {
    const tam = v.getUint32(i + 18, true);
    const largo = v.getUint16(i + 26, true);
    const extra = v.getUint16(i + 28, true);
    const nombre = dec.decode(z.subarray(i + 30, i + 30 + largo));
    const inicio = i + 30 + largo + extra;
    const bytes = z.slice(inicio, inicio + tam);
    if (crc32(bytes) !== v.getUint32(i + 14, true)) throw new Error(`CRC distinto en ${nombre}`);
    out.push({ nombre, bytes });
    i = inicio + tam;
  }
  return out;
}

/** A data URL «data:image/jpeg;base64,…» as bytes and extension (null when it is not an image). */
export function bytesDeDataUrl(u: string): { bytes: Uint8Array; ext: string } | null {
  const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(u);
  if (!m) return null;
  const bin = atob(m[2]!);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { bytes, ext: m[1] === 'jpeg' ? 'jpg' : m[1]! };
}

/** The whole notebook as a ZIP: cuaderno.json, cuaderno.csv, one CSV per entry with a table, and the photos given. */
export function zipCuaderno(entradas: EntradaCuaderno[], fotos: Map<string, string>, ahora = Date.now()): { zip: Uint8Array; sinFoto: number } {
  const cod = new TextEncoder();
  const ordenadas = [...entradas].sort((a, b) => a.fecha - b.fecha);
  const ficheros: FicheroZip[] = [];
  const nombresFoto = new Map<string, string>();
  let sinFoto = 0;
  for (const e of ordenadas)
    e.fotos.forEach((id, k) => {
      const d = fotos.get(id);
      const b = d ? bytesDeDataUrl(d) : null;
      if (!b) {
        sinFoto++;
        return;
      }
      const nombre = `fotos/${isoLocal(e.fecha).replace(/:/g, '')}-${e.id}-${k + 1}.${b.ext}`;
      nombresFoto.set(id, nombre);
      ficheros.push({ nombre, bytes: b.bytes, t: e.fecha });
    });
  const fotosDe = (e: EntradaCuaderno) => e.fotos.map((id) => nombresFoto.get(id)).filter((x): x is string => !!x);
  const json = {
    formato: 'epa-cuaderno-1',
    exportado: new Date(ahora).toISOString(),
    entradas: ordenadas.map((e) => ({ ...e, fecha_local: isoLocal(e.fecha), ficheros_fotos: fotosDe(e) })),
  };
  const delante: FicheroZip[] = [
    { nombre: 'LEAME.txt', bytes: cod.encode(LEAME) },
    { nombre: 'cuaderno.json', bytes: cod.encode(JSON.stringify(json, null, 1)) },
    { nombre: 'cuaderno.csv', bytes: cod.encode(csvIndice(ordenadas, fotosDe)) },
    ...ordenadas.filter((e) => e.tabla).map((e) => ({ nombre: ficheroDatos(e), bytes: cod.encode(csv(e.tabla!.columnas, e.tabla!.filas)), t: e.fecha })),
  ];
  return { zip: crearZip([...delante, ...ficheros], ahora), sinFoto };
}

const LEAME = `Cuaderno de banco de «Electrónica Práctica Avanzada»

cuaderno.json   todas las entradas, con sus datos (formato epa-cuaderno-1)
cuaderno.csv    una línea por entrada: fecha, origen, título, práctica, aparatos, nota, fichero de datos y fotos
datos/          la tabla de cada entrada que tiene una, en CSV
fotos/          las fotos del montaje que estaban en el dispositivo que exportó el cuaderno

Las fechas son las del dispositivo, en su hora local. Los números de las tablas están escritos como los
enseñaba la aplicación (coma decimal).
`;
