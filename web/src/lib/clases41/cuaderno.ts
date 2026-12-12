// 4.1 (owner's point 7): the lab notebook of the classes — every bench measurement made in a class's card (a
// measurement with its uncertainty, the bench row of an «escalera», the copy of a «diseno» measured, a part identified
// with «¿Qué pieza es?»), with the references it was compared with and the verdict («¿La diferencia es real?»), kept
// as it was when it was made, and exported as a lab report (a PDF made with the machinery of the printed pieces,
// lib/clases41/impresos.ts). A card notes a measurement with `anotarMedida` (PropsWidget40, MedidaAnotada): only what
// it measured, never a value it worked out with the class's model (review of app41-temario, finding 1).
//
// Synchronised as store `clases-cuaderno` (new, only adds): one entry per measurement, «<clave>/<tarjeta>/<hora en
// base 36>», never changed after it is written (a new measurement is a new entry), so the merge keeps either copy (the
// same, or by time and serialisation). It does not grow without end (finding 8): a measurement that repeats the card's
// newest entry within the hour is not written again, a card keeps its newest MAXIMO_POR_TARJETA entries, and the
// learner can remove an entry (a deletion, synchronised as a tombstone like any other store's). Measurements made
// before 4.1 have no entry: the notebook shows the result each card keeps (store `clases`) with its uncertainty as «de
// antes de la 4.1», without references. Pure: runs in Node.

import { formatoValor } from '../../componentes/calculadoras/unidades.ts';
import { texto, type BloquePdf, type Documento, type Trozo } from '../docente/pdf/maquetar.ts';
import type { MedidaAnotada, ReferenciaMedida, ResultadoTarjeta } from '../clases40/tipos.ts';
import { encabezado, nota, subtitulo, titulo, SANS } from './impresos.ts';

export const CLAVE_CUADERNO_CLASES = 'clases-cuaderno';

export type ReferenciaCuaderno = ReferenciaMedida;

/** Entries a card keeps in the notebook (the newest); noting one more removes the oldest. */
export const MAXIMO_POR_TARJETA = 30;
/** A measurement equal to the card's newest entry within this time is the same one noted again: not written. */
export const REPETIDA_MS = 3_600_000;

export interface EntradaCuadernoClase {
  /** When it was measured (ms): also the item's time. */
  t: number;
  /** The class key (a course id or, 4.1, a book part) and its card. */
  clave: string;
  tarjeta: string;
  /** The class's name and the card's title as plain text, when it was measured. */
  clase: string;
  titulo: string;
  valor: number;
  incertidumbre?: number;
  k?: number;
  unidad?: string;
  resumen?: string;
  simulado?: boolean;
  referencias?: ReferenciaCuaderno[];
}

const esNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const esTexto = (v: unknown, n: number): v is string => typeof v === 'string' && v.length <= n;
const json = (v: unknown) => JSON.stringify(v) ?? '';

export function entradaCuadernoValida(v: unknown): v is EntradaCuadernoClase {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const e = v as Record<string, unknown>;
  if (!esNum(e.t) || e.t < 0 || !esTexto(e.clave, 40) || !esTexto(e.tarjeta, 80) || !esTexto(e.clase, 300) || !esTexto(e.titulo, 300) || !esNum(e.valor)) return false;
  for (const k of ['incertidumbre', 'k'] as const) if (e[k] !== undefined && !esNum(e[k])) return false;
  if (e.unidad !== undefined && !esTexto(e.unidad, 20)) return false;
  if (e.resumen !== undefined && !esTexto(e.resumen, 600)) return false;
  if (e.simulado !== undefined && typeof e.simulado !== 'boolean') return false;
  if (e.referencias !== undefined) {
    if (!Array.isArray(e.referencias) || e.referencias.length > 12) return false;
    for (const r of e.referencias as Record<string, unknown>[]) {
      if (!r || typeof r !== 'object' || !esTexto(r.rotulo, 300) || !(r.valor === null || esNum(r.valor))) return false;
      if (r.incertidumbre !== undefined && !esNum(r.incertidumbre)) return false;
      if (r.unidad !== undefined && !esTexto(r.unidad, 20)) return false;
      if (r.veredicto !== undefined && !['cabe', 'real', 'sin-incertidumbre'].includes(r.veredicto as string)) return false;
      if (r.texto !== undefined && !esTexto(r.texto, 600)) return false;
    }
  }
  return true;
}

/** Two copies of an entry (written once: normally the same): the newer, then the larger serialisation. */
export function unirEntradaCuaderno(a: EntradaCuadernoClase, b: EntradaCuadernoClase): EntradaCuadernoClase {
  return a.t !== b.t ? (a.t > b.t ? a : b) : json(a) >= json(b) ? a : b;
}

export const idEntradaCuaderno = (clave: string, tarjeta: string, t: number) => `${clave}/${tarjeta}/${t.toString(36)}`;

/** The notebook's entry of a measurement a card noted, or null when it has no finite value. */
export function entradaDeResultado(clave: string, tarjeta: string, nombres: { clase: string; titulo: string }, r: Partial<MedidaAnotada>, t: number): EntradaCuadernoClase | null {
  if (!esNum(r.valor)) return null;
  const e: EntradaCuadernoClase = { t, clave, tarjeta, clase: nombres.clase.slice(0, 300), titulo: nombres.titulo.slice(0, 300), valor: r.valor };
  if (esNum(r.incertidumbre)) e.incertidumbre = r.incertidumbre;
  if (esNum(r.k)) e.k = r.k;
  if (r.unidad !== undefined) e.unidad = r.unidad.slice(0, 20);
  if (r.resumen) e.resumen = r.resumen.slice(0, 600);
  if (r.simulado !== undefined) e.simulado = r.simulado;
  if (r.referencias?.length)
    e.referencias = r.referencias.slice(0, 12).map((x) => {
      const y: ReferenciaCuaderno = { rotulo: x.rotulo.slice(0, 300), valor: esNum(x.valor) ? x.valor : null };
      if (esNum(x.incertidumbre) && x.incertidumbre > 0) y.incertidumbre = x.incertidumbre;
      if (x.unidad !== undefined) y.unidad = x.unidad.slice(0, 20);
      if (x.veredicto) y.veredicto = x.veredicto;
      if (x.texto) y.texto = x.texto.slice(0, 600);
      return y;
    });
  return e;
}

/** What an entry measured (not when): two entries with the same are the same measurement noted twice. */
const huellaMedida = (e: EntradaCuadernoClase) => json([e.valor, e.incertidumbre, e.k, e.unidad, e.simulado, e.resumen, e.referencias]);

/**
 * What noting entry `e` (id `id`) does to the notebook: nothing when it repeats the card's newest entry within
 * REPETIDA_MS (`escribir: false`); else it is written and the card's oldest entries beyond MAXIMO_POR_TARJETA go.
 */
export function planAnotar(entradas: Readonly<Record<string, EntradaCuadernoClase>>, id: string, e: EntradaCuadernoClase): { escribir: boolean; quitar: string[] } {
  const deLaTarjeta = Object.entries(entradas)
    .filter(([k, x]) => k !== id && x.clave === e.clave && x.tarjeta === e.tarjeta)
    .sort((a, b) => a[1].t - b[1].t || (a[0] < b[0] ? -1 : 1));
  const ultima = deLaTarjeta.at(-1)?.[1];
  if (ultima && e.t - ultima.t >= 0 && e.t - ultima.t < REPETIDA_MS && huellaMedida(ultima) === huellaMedida(e)) return { escribir: false, quitar: [] };
  const sobran = deLaTarjeta.length + 1 - MAXIMO_POR_TARJETA;
  return { escribir: true, quitar: sobran > 0 ? deLaTarjeta.slice(0, sobran).map(([k]) => k) : [] };
}

/**
 * The results the cards keep (store `clases`, «<clave>/<tarjeta>» with `resultado.valor`) that the notebook has no
 * entry for: measurements made before 4.1, shown as such (no references were kept then). Only results with their
 * uncertainty are measurements: a design card's result is the nominal value its model gives (finding 1), not one.
 */
export function resultadosSinEntrada(items: Record<string, unknown>, entradas: readonly EntradaCuadernoClase[]): { clave: string; tarjeta: string; t: number; resultado: ResultadoTarjeta }[] {
  const con = new Set(entradas.map((e) => `${e.clave}/${e.tarjeta}`));
  const out: { clave: string; tarjeta: string; t: number; resultado: ResultadoTarjeta }[] = [];
  for (const [k, v] of Object.entries(items)) {
    const i = k.indexOf('/');
    if (i <= 0 || con.has(k) || !v || typeof v !== 'object') continue;
    const it = v as { resultado?: ResultadoTarjeta; resultadoT?: number; t?: number };
    if (!it.resultado || !esNum(it.resultado.valor) || !esNum(it.resultado.incertidumbre)) continue;
    out.push({ clave: k.slice(0, i), tarjeta: k.slice(i + 1), t: it.resultadoT ?? it.t ?? 0, resultado: it.resultado });
  }
  return out.sort((a, b) => a.t - b.t);
}

// ------------------------------------------------------------------ the report

const fecha = (t: number) => new Date(t).toLocaleString('es-ES', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** «648 mV ± 4 mV (k = 2)» */
export function valorConU(valor: number, U: number | undefined, unidad = '', k?: number): string {
  const v = formatoValor(valor, unidad, 4, true);
  if (U === undefined || !(U > 0)) return v;
  return `${v} ± ${formatoValor(U, unidad, 2, true)}${k !== undefined ? ` (k = ${String(Math.round(k * 100) / 100).replace('.', ',')})` : ''}`;
}

export const VEREDICTO: Record<NonNullable<ReferenciaCuaderno['veredicto']>, string> = {
  cabe: 'la diferencia cabe en la incertidumbre',
  real: 'la diferencia es real',
  'sin-incertidumbre': 'sin incertidumbre no se puede decir',
};

export interface OpcionesInforme {
  fecha: number;
  /** The report's heading: «Informe de prácticas», with the classes it covers. */
  titulo?: string;
}

/** The lab report: per class, each measurement in time order, its uncertainty, its references and the verdict. */
export function documentoCuaderno(entradas: readonly EntradaCuadernoClase[], antiguas: readonly { clase: string; titulo: string; t: number; resultado: ResultadoTarjeta }[], o: OpcionesInforme): Documento {
  const t9 = { tam: 9.2 };
  const b: BloquePdf[] = [titulo(o.titulo ?? 'Informe de prácticas'), subtitulo('Cuaderno de laboratorio de las clases · Electrónica Práctica Avanzada')];
  b.push({ k: 'campos', campos: [{ rotulo: 'Nombre', ancho: 260 }, { rotulo: 'Fecha', ancho: 120 }] });
  b.push(nota('Cada medida se hizo en una tarjeta de una clase, con los aparatos del banco elegidos en la aplicación. Su incertidumbre es la expandida U con su factor de cobertura k (la GUM del libro); cada referencia, el valor con el que la clase la comparó, y el veredicto, si la diferencia entre las dos cabe en la incertidumbre de ambas.'));
  const grupos = new Map<string, { entradas: EntradaCuadernoClase[]; antiguas: typeof antiguas[number][] }>();
  for (const e of [...entradas].sort((x, y) => x.t - y.t)) {
    const g = grupos.get(e.clase) ?? { entradas: [], antiguas: [] };
    g.entradas.push(e);
    grupos.set(e.clase, g);
  }
  for (const a of antiguas) {
    const g = grupos.get(a.clase) ?? { entradas: [], antiguas: [] };
    g.antiguas.push(a);
    grupos.set(a.clase, g);
  }
  if (!grupos.size) b.push({ k: 'parrafo', trozos: texto('Todavía no hay medidas: se anotan al medir en una tarjeta de banco de una clase.', { cursiva: true }), antes: 12 });
  let n = 0;
  for (const [clase, g] of grupos) {
    b.push({ k: 'regla', antes: 12 }, encabezado(clase, 6));
    const filas: Trozo[][][] = [[texto('N.º', { ...t9, negrita: true }), texto('Medida', { ...t9, negrita: true }), texto('Resultado', { ...t9, negrita: true }), texto('Fecha', { ...t9, negrita: true })]];
    for (const e of g.entradas) filas.push([texto(String(++n), t9), texto(e.titulo + (e.simulado ? ' (banco simulado)' : ''), t9), texto(valorConU(e.valor, e.incertidumbre, e.unidad, e.k), t9), texto(fecha(e.t), t9)]);
    for (const a of g.antiguas) filas.push([texto(String(++n), t9), texto(`${a.titulo} (de antes de la 4.1)`, t9), texto(valorConU(a.resultado.valor!, a.resultado.incertidumbre, a.resultado.unidad, a.resultado.k), t9), texto(a.t ? fecha(a.t) : '—', t9)]);
    b.push({ k: 'tabla', filas, align: ['right', 'left', 'left', 'left'], cabecera: true });
    let m = n - g.entradas.length - g.antiguas.length;
    for (const e of g.entradas) {
      m++;
      if (e.resumen) b.push({ k: 'parrafo', trozos: [...texto(`${m}. `, { negrita: true }), ...texto(e.resumen)], antes: 5 });
      if (!e.referencias?.length) {
        b.push(nota(`${e.resumen ? '' : `${m}. `}Sin referencias: la tarjeta no comparó esta medida con ningún valor.`, e.resumen ? 16 : 0));
        continue;
      }
      for (const r of e.referencias) {
        // (a reference without a value — a specification's band — is its label, and its sentence below)
        const ref = r.valor === null ? [] : texto(valorConU(r.valor, r.incertidumbre, r.unidad ?? e.unidad), { tam: 9.5 });
        b.push({ k: 'parrafo', trozos: [...texto(r.valor === null ? `${r.rotulo}.` : `${r.rotulo}: `, { ...SANS, negrita: true, tam: 9.5 }), ...ref, ...(r.veredicto ? texto(` — ${VEREDICTO[r.veredicto]}.`, { tam: 9.5, cursiva: true }) : [])], sangria: 16, antes: 2 });
        if (r.texto) b.push(nota(r.texto, 28));
      }
    }
    if (g.antiguas.length) b.push(nota('Las medidas de antes de la 4.1 se guardaron sin sus referencias: el veredicto está en su tarjeta, en la clase.'));
  }
  return { titulo: o.titulo ?? 'Informe de prácticas', cabecera: 'Informe de prácticas · Cuaderno de laboratorio de las clases', bloques: b, fecha: o.fecha, asunto: 'Informe de prácticas' };
}
