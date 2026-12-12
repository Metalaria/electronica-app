// 3.0 (owner, 3-dic-2026, point 1): which instruments the bench uses — the FNIRSI alone, the Brymen alone or both —
// chosen in one place (the «Banco» page and its first run) and kept as user data, synchronised as store
// `banco-instrumentos` (eleccion.svelte.ts). Everything that measures reads it: a step of an instrument the bench does
// not use becomes a manual step or the measurement is declared «no se puede con este banco» (plan.ts).
//
// One item. Merging two devices' copies loses nothing: every change of both is kept (the last 50, each with its time)
// and the choice in force is the newest change. Pure: runs in Node.
//
// 3.1 (owner, 4-dic-2026): the same item also keeps whether the app may press the FNIRSI's keys («Dejar que la
// aplicación pulse teclas del FNIRSI», lib/fnirsi-real/teclas.ts), an optional field `teclas` with its own time: absent
// means yes (the default whenever the FNIRSI's image has the key orders); two copies keep the newest. Additive: a 3.0
// app reads the item as before and ignores the field.
//
// 4.1 (owner, 11-dic-2026, ENCARGO_41 point 2): another optional field, `bloqueo`, the same shape: whether the app may
// lock the FNIRSI's keyboard while it measures (lib/fnirsi-real/vigilancia.ts). Absent means NO (off by default: the
// FNIRSI's screen does not say it is locked and its power key still turns it off). Additive, merged the same way.

import type { EleccionInstrumentos } from './tipos.ts';

export const CLAVE_ELECCION = 'banco-instrumentos';
export const ID_ELECCION = 'eleccion';
/** Changes kept (the oldest go first). */
export const MAXIMO_CAMBIOS = 50;

export type Aparatos = 'ambos' | 'fnirsi' | 'brymen';
export const APARATOS: readonly Aparatos[] = ['ambos', 'fnirsi', 'brymen'];

export const TITULO_APARATOS: Record<Aparatos, string> = {
  ambos: 'Los dos: FNIRSI y Brymen',
  fnirsi: 'Solo el FNIRSI 2C53T',
  brymen: 'Solo el Brymen BM869s',
};

export const DETALLE_APARATOS: Record<Aparatos, string> = {
  ambos: 'El generador y el osciloscopio del FNIRSI, y el Brymen como voltímetro de referencia. En cada medida que tomen los dos puede elegir cuál mide.',
  fnirsi: 'El FNIRSI hace de generador, de osciloscopio y de multímetro. Lo que solo puede hacer el Brymen se lo pide la aplicación a mano o le dice que no se puede con este banco.',
  brymen: 'El Brymen mide; la señal la pone usted con su generador y lo que necesita el FNIRSI se lo pide a mano o le dice que no se puede con este banco.',
};

export interface CambioEleccion {
  aparatos: Aparatos;
  /** When (ms). */
  t: number;
}

/** 3.1: the user's word on the FNIRSI's key orders, and when he said it. */
export interface PreferenciaTeclas {
  permitir: boolean;
  /** When (ms). */
  t: number;
}

export interface EstadoEleccion {
  /** The choice in force (the newest change). */
  aparatos: Aparatos;
  /** 3.1: whether the app may press the FNIRSI's keys (absent: yes). */
  teclas?: PreferenciaTeclas;
  /** 4.1: whether the app may lock the FNIRSI's keyboard while it measures (absent: no). */
  bloqueo?: PreferenciaTeclas;
  /** The user has chosen at least once (false: the default, both). */
  elegido: boolean;
  cambios: CambioEleccion[];
  /** Last change (ms): the synchronisation's time. */
  t: number;
}

export function eleccionInicial(): EstadoEleccion {
  return { aparatos: 'ambos', elegido: false, cambios: [], t: 0 };
}

export function eleccionDe(a: Aparatos): EleccionInstrumentos {
  return { fnirsi: a !== 'brymen', brymen: a !== 'fnirsi' };
}

const esTiempo = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const esAparatos = (v: unknown): v is Aparatos => typeof v === 'string' && (APARATOS as readonly string[]).includes(v);

export function eleccionValida(v: unknown): v is EstadoEleccion {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const x = v as Record<string, unknown>;
  return (
    esAparatos(x.aparatos) &&
    typeof x.elegido === 'boolean' &&
    Array.isArray(x.cambios) &&
    x.cambios.every((c) => !!c && typeof c === 'object' && esAparatos((c as CambioEleccion).aparatos) && esTiempo((c as CambioEleccion).t)) &&
    esTiempo(x.t) &&
    (x.teclas === undefined || preferenciaValida(x.teclas)) &&
    (x.bloqueo === undefined || preferenciaValida(x.bloqueo))
  );
}

function preferenciaValida(v: unknown): v is PreferenciaTeclas {
  return !!v && typeof v === 'object' && !Array.isArray(v) && typeof (v as PreferenciaTeclas).permitir === 'boolean' && esTiempo((v as PreferenciaTeclas).t);
}

/** 3.1: the newer of two words on the keys (on equal times, «no»: the same on every device, and the cautious one). */
function teclasMasNuevas(a: PreferenciaTeclas | undefined, b: PreferenciaTeclas | undefined): PreferenciaTeclas | undefined {
  if (!a || !b) return a ?? b;
  if (a.t !== b.t) return a.t > b.t ? a : b;
  return a.permitir ? b : a;
}

/** 3.1: a new state with the user's word on the FNIRSI's keys (`t`: now). The instruments chosen are left alone. */
export function permitirTeclas(e: EstadoEleccion, permitir: boolean, t: number): EstadoEleccion {
  return { ...e, teclas: { permitir, t }, t: Math.max(t, e.t) };
}

/** 3.1: whether the app may press the FNIRSI's keys (yes unless the user said no). */
export function teclasPermitidasEn(e: EstadoEleccion): boolean {
  return e.teclas?.permitir ?? true;
}

/** 4.1: a new state with the user's word on the keyboard's lock (`t`: now). The rest is left alone. */
export function permitirBloqueo(e: EstadoEleccion, permitir: boolean, t: number): EstadoEleccion {
  return { ...e, bloqueo: { permitir, t }, t: Math.max(t, e.t) };
}

/** 4.1: whether the app may lock the FNIRSI's keyboard while it measures (no unless the user said yes). */
export function bloqueoPermitidoEn(e: EstadoEleccion): boolean {
  return e.bloqueo?.permitir ?? false;
}

const orden = (a: CambioEleccion, b: CambioEleccion) => a.t - b.t || (a.aparatos < b.aparatos ? -1 : a.aparatos > b.aparatos ? 1 : 0);

/** A new state with the user's choice (`t`: now). */
export function elegir(e: EstadoEleccion, aparatos: Aparatos, t: number): EstadoEleccion {
  const cambios = [...e.cambios, { aparatos, t }].sort(orden).slice(-MAXIMO_CAMBIOS);
  return { aparatos, elegido: true, cambios, t: Math.max(t, e.t), ...(e.teclas ? { teclas: e.teclas } : {}), ...(e.bloqueo ? { bloqueo: e.bloqueo } : {}) };
}

/**
 * Two devices' copies merged without loss: the changes of both (each once), and the choice in force the newest
 * change's (on equal times, the same on every device). Commutative, associative and idempotent.
 */
export function unirEleccion(a: EstadoEleccion, b: EstadoEleccion): EstadoEleccion {
  const vistos = new Set<string>();
  const cambios: CambioEleccion[] = [];
  for (const c of [...a.cambios, ...b.cambios].sort(orden)) {
    const k = `${c.t}:${c.aparatos}`;
    if (vistos.has(k)) continue;
    vistos.add(k);
    cambios.push({ aparatos: c.aparatos, t: c.t });
  }
  const guardados = cambios.slice(-MAXIMO_CAMBIOS);
  const ultimo = guardados[guardados.length - 1];
  const teclas = teclasMasNuevas(a.teclas, b.teclas);
  // (4.1: the lock's word, merged the same way: the newer; on equal times «no»)
  const bloqueo = teclasMasNuevas(a.bloqueo, b.bloqueo);
  return {
    aparatos: ultimo ? ultimo.aparatos : 'ambos',
    elegido: a.elegido || b.elegido,
    cambios: guardados,
    t: Math.max(a.t, b.t),
    ...(teclas ? { teclas: { permitir: teclas.permitir, t: teclas.t } } : {}),
    ...(bloqueo ? { bloqueo: { permitir: bloqueo.permitir, t: bloqueo.t } } : {}),
  };
}

/** One sentence for a page that measures: which instruments the bench uses. */
export function textoEleccion(a: Aparatos): string {
  return a === 'ambos' ? 'Su banco usa el FNIRSI y el Brymen.' : a === 'fnirsi' ? 'Su banco usa solo el FNIRSI.' : 'Su banco usa solo el Brymen.';
}
