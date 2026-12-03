// 3.0 (owner's point 3, 3-dic-2026): the bench profile that learns from every measurement. The profile of 2.4/2.5
// (lib/banco24/perfil.ts) keeps what the reader accepted of the practices of appendix M; this one GROWS from the bench
// notebook (lib/cuaderno): every entry in which the same quantity was measured by two instruments (the FNIRSI against
// the Brymen) or against a value known beforehand carries its «paired measurements» (`medidas`, schema 2 of the store
// `cuaderno-banco`), and the profile is built from them: one correction per instrument, function, range and, in AC,
// frequency band, with every contribution kept (its entry, its date, its readings), so that an entry deleted from the
// notebook leaves the profile by construction — on this device and, through the notebook's synchronisation, on the
// others. How sure it is: how many readings and entries it rests on and their spread (lowest and highest value and the
// standard deviation between contributions); no other confidence figure is made up.
//
// A contribution is a deviation in per cent: 100 · (reading / reference − 1). A reading is corrected by dividing it
// by (1 + deviation / 100), as 2.4 did with the FNIRSI's DC displays. Pure: it runs in Node (tests) and in the page.

import type { EntradaCuaderno } from '../cuaderno/cuaderno.ts';
import { itemPerfilValido, type ItemPerfil } from '../banco24/perfil.ts';

export type AparatoAprendido = 'fnirsi' | 'brymen';
/** What the reading was compared with: the Brymen (the bench's reference voltmeter), the FNIRSI, or a known value. */
export type ReferenciaPar = 'brymen' | 'fnirsi' | 'conocida';

/** The functions a correction is learnt for (the Brymen's selector and the FNIRSI multimeter's functions). */
export const FUNCIONES_APRENDIDAS = ['V DC', 'V AC', 'A DC', 'A AC', 'Ω', 'Hz', 'F'] as const;
export type FuncionAprendida = (typeof FUNCIONES_APRENDIDAS)[number];
export const esAlterna = (f: string) => f === 'V AC' || f === 'A AC';

/**
 * One paired measurement, as a notebook entry carries it (EntradaCuaderno.medidas). `rango` is the display the
 * reading was shown on: «<prefixed unit>/<decimals>» («V/3», «mV/2»; the app tells an instrument's ranges apart by the
 * decimals its display shows, as 2.4 did with the FNIRSI's DC displays) or '' when not known. `desvio` is the
 * deviation in per cent; `min`/`max`, when the pair is itself the summary of `n` steps (a result of appendix M), the
 * lowest and highest deviation of those steps.
 */
export interface MedidaPareada {
  aparato: AparatoAprendido;
  funcion: FuncionAprendida;
  rango: string;
  /** Hz, in AC when known (the real frequency of the generator, or the one the FNIRSI's frame carries). */
  frecuencia: number | null;
  referencia: ReferenciaPar;
  desvio: number;
  /** Readings or steps it rests on (≥ 1). */
  n: number;
  min?: number;
  max?: number;
  /** The two values in SI units, when it is one point. */
  medido?: number | null;
  valorReferencia?: number | null;
  /** What the known value is («fuente de referencia de 2,500 V»), for `conocida`. */
  que?: string;
}

const finito = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const opcionalFinito = (v: unknown) => v === undefined || v === null || finito(v);

export function medidaValida(v: unknown): v is MedidaPareada {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const m = v as Record<string, unknown>;
  return (
    (m.aparato === 'fnirsi' || m.aparato === 'brymen') &&
    (FUNCIONES_APRENDIDAS as readonly string[]).includes(m.funcion as string) &&
    typeof m.rango === 'string' &&
    (m.frecuencia === null || (finito(m.frecuencia) && m.frecuencia > 0)) &&
    (m.referencia === 'brymen' || m.referencia === 'fnirsi' || m.referencia === 'conocida') &&
    m.referencia !== m.aparato &&
    finito(m.desvio) &&
    finito(m.n) &&
    m.n >= 1 &&
    (m.min === undefined || finito(m.min)) &&
    (m.max === undefined || finito(m.max)) &&
    opcionalFinito(m.medido) &&
    opcionalFinito(m.valorReferencia) &&
    (m.que === undefined || typeof m.que === 'string')
  );
}

/** «V/3» from the prefixed unit and the decimals shown; '' when either is not known. */
export function rangoDe(unidad: string, decimales: number | null | undefined): string {
  return unidad && finito(decimales) && decimales >= 0 && decimales <= 6 ? `${unidad}/${Math.round(decimales)}` : '';
}

const PALABRA_DECIMALES = ['ningún decimal', 'un decimal', 'dos decimales', 'tres decimales', 'cuatro decimales', 'cinco decimales', 'seis decimales'];

/** «en V con tres decimales en pantalla»; «escala sin anotar» for ''. */
export function textoRango(r: string): string {
  const m = /^(.+)\/(\d)$/.exec(r);
  if (!m) return 'escala sin anotar';
  return `en ${m[1]} con ${PALABRA_DECIMALES[Number(m[2])] ?? `${m[2]} decimales`} en pantalla`;
}

// ------------------------------------------------------------------ frequency bands (AC)

/** The edges of the bands, 1-2-5 per decade (Hz): a band is [edge k, edge k + 1). */
export const CORTES_BANDA = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000] as const;

/** The band of a frequency: «200-500»; «<1», «>100000»; '' when the frequency is not known. */
export function bandaDe(hz: number | null | undefined): string {
  if (!finito(hz) || hz <= 0) return '';
  if (hz < CORTES_BANDA[0]) return `<${CORTES_BANDA[0]}`;
  for (let k = 0; k + 1 < CORTES_BANDA.length; k++) if (hz < CORTES_BANDA[k + 1]!) return `${CORTES_BANDA[k]}-${CORTES_BANDA[k + 1]}`;
  return `>${CORTES_BANDA[CORTES_BANDA.length - 1]}`;
}

/** «1 kHz», «500 Hz», «2,5 kHz». */
export function textoHz(hz: number): string {
  const t = (v: number) => String(Number(v.toPrecision(4))).replace('.', ',');
  return hz >= 1000 ? `${t(hz / 1000)} kHz` : `${t(hz)} Hz`;
}

/** «de 200 a 500 Hz», «de 500 Hz a 1 kHz», «por debajo de 1 Hz»; «frecuencia sin anotar» for ''. */
export function textoBanda(b: string): string {
  if (!b) return 'frecuencia sin anotar';
  if (b.startsWith('<')) return `por debajo de ${textoHz(Number(b.slice(1)))}`;
  if (b.startsWith('>')) return `por encima de ${textoHz(Number(b.slice(1)))}`;
  const [a, z] = b.split('-').map(Number) as [number, number];
  return a >= 1000 || z < 1000 ? `de ${textoHz(a).replace(/ k?Hz$/, '')} a ${textoHz(z)}` : `de ${textoHz(a)} a ${textoHz(z)}`;
}

// ------------------------------------------------------------------ from the notebook

/** The key of a correction: instrument, function, range, band (AC) and reference. */
export function claveDe(m: Pick<MedidaPareada, 'aparato' | 'funcion' | 'rango' | 'frecuencia' | 'referencia'>): string {
  return [m.aparato, m.funcion, m.rango, esAlterna(m.funcion) ? bandaDe(m.frecuencia) : '', m.referencia].join('|');
}

/**
 * The paired measurements a result of the 2.4/2.5 profile holds (the migration of the store `cuaderno-banco` to its
 * schema 2 writes them into the 2.5 entries «Guardado en el perfil del banco», whose data are that result): a FNIRSI
 * DC display against the Brymen (M.7, M.8: the mean of its steps, with their lowest and highest) and the FNIRSI's AC
 * volts against the Brymen at each tone (M.8). The other results (the generator's line and output resistance, the
 * inputs) are not the correction of a reading: none.
 */
export function medidasDeItem(i: ItemPerfil): MedidaPareada[] {
  if (i.aparato !== 'fnirsi') return [];
  if (i.tipo === 'escala-vdc') {
    const [media, min, max, d] = i.valores;
    if (!finito(media) || !finito(min) || !finito(max) || !finito(d)) return [];
    return [{ aparato: 'fnirsi', funcion: 'V DC', rango: rangoDe('V', d), frecuencia: null, referencia: 'brymen', desvio: media, n: Math.max(1, Math.round(i.n)), min, max }];
  }
  if (i.tipo === 'respuesta-vac') {
    const r: MedidaPareada[] = [];
    for (let k = 0; k + 1 < i.valores.length; k += 2) {
      const f = i.valores[k]!;
      const h = i.valores[k + 1]!;
      if (f > 0 && h > 0) r.push({ aparato: 'fnirsi', funcion: 'V AC', rango: '', frecuencia: f, referencia: 'brymen', desvio: 100 * (h - 1), n: 1 });
    }
    return r;
  }
  return [];
}

/**
 * The paired measurements of an entry: those it carries (schema 2), or — an entry written by a 2.5 app, here or on a
 * device that synchronises with this one — those of the 2.5 profile result it holds. Anything malformed is left out.
 */
export function medidasDeEntrada(e: Pick<EntradaCuaderno, 'origen' | 'datos'> & { medidas?: unknown }): MedidaPareada[] {
  if (Array.isArray(e.medidas)) return e.medidas.filter(medidaValida);
  if (e.origen === 'perfil' && itemPerfilValido(e.datos)) return medidasDeItem(e.datos);
  return [];
}

/**
 * Schema 1 → 2 of an entry (lib/esquemas.ts): the entry with its `medidas` written down. Pure and idempotent: an entry
 * that already has them, or that is not an object, is returned as it is (the same object).
 */
export function conMedidas(v: unknown): unknown {
  if (!v || typeof v !== 'object' || Array.isArray(v) || 'medidas' in v) return v;
  const e = v as EntradaCuaderno;
  // (a damaged item is left as it is: the notebook's own reader drops it)
  if (typeof e.id !== 'string' || typeof e.origen !== 'string') return v;
  return { ...e, medidas: medidasDeEntrada({ origen: e.origen, datos: e.datos }) };
}

// ------------------------------------------------------------------ the profile

export interface AportePerfil extends MedidaPareada {
  /** «<entry id>#<k>» */
  id: string;
  entrada: string;
  titulo: string;
  /** When it was measured (ms). */
  fecha: number;
  /** Where it came from, as the notebook names it. */
  practica: string | null;
}

export interface CorreccionAprendida {
  clave: string;
  aparato: AparatoAprendido;
  funcion: FuncionAprendida;
  rango: string;
  banda: string;
  referencia: ReferenciaPar;
  /** Every contribution, oldest first. */
  aportes: AportePerfil[];
  /** The entries they come from (ids, oldest first, without repeats). */
  entradas: string[];
  /** Readings in all (Σ n). */
  lecturas: number;
  /** The mean deviation of all the readings (each contribution weighs its n), %. */
  media: number;
  /** Lowest and highest deviation seen (a summary's own lowest and highest count), %. */
  minimo: number;
  maximo: number;
  /** Standard deviation of the contributions' deviations (two or more contributions), %; null otherwise. */
  desviacion: number | null;
  primera: number;
  ultima: number;
}

export interface PerfilAprendido {
  correcciones: CorreccionAprendida[];
  /** Entries of the notebook that contributed. */
  entradas: number;
  aportes: number;
}

const ORDEN_FUNCION = new Map<string, number>(FUNCIONES_APRENDIDAS.map((f, i) => [f, i]));
const inicioBanda = (b: string) => (b ? Number(b.replace(/^[<>]/, '').split('-')[0]) : -1);

/** Every contribution of the notebook's entries. */
export function aportesDe(entradas: readonly EntradaCuaderno[]): AportePerfil[] {
  const r: AportePerfil[] = [];
  for (const e of entradas)
    medidasDeEntrada(e).forEach((m, k) => r.push({ ...m, id: `${e.id}#${k}`, entrada: e.id, titulo: e.titulo, fecha: e.fecha, practica: e.practica?.nombre ?? null }));
  return r;
}

/** The profile learnt from the notebook's entries. */
export function aprender(entradas: readonly EntradaCuaderno[]): PerfilAprendido {
  const grupos = new Map<string, AportePerfil[]>();
  const todos = aportesDe(entradas);
  for (const a of todos) {
    const k = claveDe(a);
    const g = grupos.get(k);
    if (g) g.push(a);
    else grupos.set(k, [a]);
  }
  const correcciones: CorreccionAprendida[] = [];
  for (const [clave, g] of grupos) {
    g.sort((a, b) => a.fecha - b.fecha || a.id.localeCompare(b.id));
    const lecturas = g.reduce((s, a) => s + a.n, 0);
    const media = g.reduce((s, a) => s + a.n * a.desvio, 0) / lecturas;
    const k = g.length;
    const m0 = g.reduce((s, a) => s + a.desvio, 0) / k;
    const desviacion = k >= 2 ? Math.sqrt(g.reduce((s, a) => s + (a.desvio - m0) ** 2, 0) / (k - 1)) : null;
    const a0 = g[0]!;
    correcciones.push({
      clave,
      aparato: a0.aparato,
      funcion: a0.funcion,
      rango: a0.rango,
      banda: esAlterna(a0.funcion) ? bandaDe(a0.frecuencia) : '',
      referencia: a0.referencia,
      aportes: g,
      entradas: [...new Set(g.map((a) => a.entrada))],
      lecturas,
      media,
      minimo: Math.min(...g.map((a) => a.min ?? a.desvio), ...g.map((a) => a.desvio)),
      maximo: Math.max(...g.map((a) => a.max ?? a.desvio), ...g.map((a) => a.desvio)),
      desviacion,
      primera: g[0]!.fecha,
      ultima: g[g.length - 1]!.fecha,
    });
  }
  correcciones.sort(
    (a, b) =>
      a.aparato.localeCompare(b.aparato) ||
      ORDEN_FUNCION.get(a.funcion)! - ORDEN_FUNCION.get(b.funcion)! ||
      a.rango.localeCompare(b.rango) ||
      inicioBanda(a.banda) - inicioBanda(b.banda) ||
      a.referencia.localeCompare(b.referencia),
  );
  return { correcciones, entradas: new Set(todos.map((a) => a.entrada)).size, aportes: todos.length };
}

export const PERFIL_VACIO: PerfilAprendido = { correcciones: [], entradas: 0, aportes: 0 };

// ------------------------------------------------------------------ using it

export interface ConsultaCorreccion {
  aparato: AparatoAprendido;
  funcion: FuncionAprendida;
  /** The prefixed unit and the decimals of the display the reading is on. */
  unidad: string;
  decimales: number | null;
  /** AC: the frequency the reading was taken at, when known. */
  frecuencia: number | null;
}

/**
 * The correction for a reading: of its exact range first, else one learnt without a range; in AC, of the band of
 * its frequency only (none without a frequency, unless it was learnt without one too). A value known beforehand is
 * preferred to the Brymen as the reference (the Brymen is not corrected against the FNIRSI).
 */
export function correccionPara(p: PerfilAprendido | null | undefined, q: ConsultaCorreccion): CorreccionAprendida | null {
  if (!p?.correcciones.length) return null;
  const referencias: ReferenciaPar[] = q.aparato === 'fnirsi' ? ['conocida', 'brymen'] : ['conocida'];
  const rango = rangoDe(q.unidad, q.decimales);
  const rangos = rango ? [rango, ''] : [''];
  const banda = esAlterna(q.funcion) ? bandaDe(q.frecuencia) : '';
  for (const ref of referencias)
    for (const r of rangos) {
      const c = p.correcciones.find((x) => x.aparato === q.aparato && x.funcion === q.funcion && x.rango === r && x.banda === banda && x.referencia === ref);
      if (c) return c;
    }
  return null;
}

const coma = (v: number, d: number) => {
  const t = v.toFixed(d);
  return (Number(t) === 0 ? t.replace('-', '') : t).replace('.', ',').replace('-', '−');
};
export const pct = (v: number, d = 3) => `${Number(v.toFixed(d)) > 0 ? '+' : ''}${coma(v, d)} %`;

export function fechaCorta(t: number): string {
  return new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
}

export const NOMBRE_APARATO: Record<AparatoAprendido, string> = { fnirsi: 'FNIRSI', brymen: 'Brymen' };
export const NOMBRE_REFERENCIA: Record<ReferenciaPar, string> = { brymen: 'su Brymen', fnirsi: 'su FNIRSI', conocida: 'un valor conocido' };

/** «32 lecturas de 3 entradas del cuaderno» */
export function textoBase(c: CorreccionAprendida): string {
  const l = `${c.lecturas} ${c.lecturas === 1 ? 'lectura' : 'lecturas'}`;
  const e = `${c.entradas.length} ${c.entradas.length === 1 ? 'entrada' : 'entradas'} del cuaderno`;
  return `${l} de ${e}`;
}

/** «de +0,055 a +0,067 %» (or the one value), and the standard deviation between contributions when there are two. */
export function textoDispersion(c: CorreccionAprendida, d = 3): string {
  const r = c.minimo === c.maximo ? `siempre ${pct(c.minimo, d)}` : `de ${pct(c.minimo, d).replace(' %', '')} a ${pct(c.maximo, d)}`;
  return c.desviacion === null ? r : `${r}; desviación típica entre aportes ${coma(c.desviacion, d)} puntos`;
}

/** What the correction says, as the band of tolerances writes it after «corregida con …». */
export function textoCorreccion(c: CorreccionAprendida): string {
  // (AC: the band, and the display's scale when it was learnt with one — app30d, a figure measured again)
  const donde = [esAlterna(c.funcion) && c.banda ? textoBanda(c.banda) : '', c.rango ? textoRango(c.rango) : ''].filter(Boolean).join(', ');
  return `lo que su banco ha aprendido: ${donde ? `${donde}, ` : ''}su ${NOMBRE_APARATO[c.aparato]} lee ${pct(c.media)} respecto a ${NOMBRE_REFERENCIA[c.referencia]} (${textoBase(c)}, ${textoDispersion(c)}; la última del ${fechaCorta(c.ultima)})`;
}

/** A reading corrected with the learnt profile: value and the sentence that says so; null when it has nothing for it. */
export function corregirAprendido(p: PerfilAprendido | null | undefined, x: number, q: ConsultaCorreccion): { valor: number; texto: string; correccion: CorreccionAprendida } | null {
  const c = correccionPara(p, q);
  if (!c || !Number.isFinite(x)) return null;
  return { valor: x / (1 + c.media / 100), texto: `corregida con ${textoCorreccion(c)}`, correccion: c };
}

// ------------------------------------------------------------------ a measurement against a value known beforehand

/** The paired measurement the reader writes by hand (the profile page): his reading and the known value, in SI units. */
export function medidaConocida(o: {
  aparato: AparatoAprendido;
  funcion: FuncionAprendida;
  unidad: string;
  decimales: number | null;
  frecuencia: number | null;
  medido: number;
  conocido: number;
  n: number;
  que: string;
}): MedidaPareada | null {
  if (!finito(o.medido) || !finito(o.conocido) || o.conocido === 0 || !finito(o.n) || o.n < 1) return null;
  return {
    aparato: o.aparato,
    funcion: o.funcion,
    rango: rangoDe(o.unidad, o.decimales),
    frecuencia: esAlterna(o.funcion) && finito(o.frecuencia) && o.frecuencia > 0 ? o.frecuencia : null,
    referencia: 'conocida',
    desvio: 100 * (o.medido / o.conocido - 1),
    n: Math.round(o.n),
    medido: o.medido,
    valorReferencia: o.conocido,
    ...(o.que.trim() ? { que: o.que.trim() } : {}),
  };
}

/**
 * The paired measurements of the comparison table of «Registro de los aparatos» (lib/registro-real/comparar.ts
 * FilaComparacion): the reader noted each row with both instruments on the same point. The FNIRSI's range is the
 * display its text shows («1,2345 V ∿»: «V/4»); the frequency is not in the row. AC+DC rows are left out.
 */
export function medidasDeComparacion(filas: readonly { unidad: string; magnitud: string; fnirsi: number; brymen: number; textoFnirsi: string }[]): MedidaPareada[] {
  const r: MedidaPareada[] = [];
  for (const f of filas) {
    if (!finito(f.fnirsi) || !finito(f.brymen) || f.brymen === 0 || /AC\+DC/.test(f.magnitud)) continue;
    const ac = f.magnitud.includes('∿');
    const funcion: FuncionAprendida | null =
      f.unidad === 'V' ? (ac ? 'V AC' : 'V DC') : f.unidad === 'A' ? (ac ? 'A AC' : 'A DC') : f.unidad === 'Ω' ? 'Ω' : f.unidad === 'Hz' ? 'Hz' : f.unidad === 'F' ? 'F' : null;
    if (!funcion) continue;
    // («−1,2345 mV ∿»: the decimals and the prefix of the display)
    const m = /^[−-]?\d+(?:,(\d+))?\s*([nµmkM]?)(V|A|Ω|Hz|F)(?=\s|$)/.exec(f.textoFnirsi.trim());
    r.push({
      aparato: 'fnirsi',
      funcion,
      rango: m && m[3] === f.unidad ? rangoDe(`${m[2]}${m[3]}`, m[1]?.length ?? 0) : '',
      frecuencia: null,
      referencia: 'brymen',
      desvio: 100 * (f.fnirsi / f.brymen - 1),
      n: 1,
      medido: f.fnirsi,
      valorReferencia: f.brymen,
    });
  }
  return r;
}
