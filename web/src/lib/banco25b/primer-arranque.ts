// 2.5 (point 1 of the nine, app25b): «Primer arranque del banco» — a guided first run for a reader who arrives with
// his instruments: connect the Brymen and the FNIRSI, check the link's patch (INFO: protocol, patch, capabilities), do
// practices M.6 (the generator) and M.8 (the DC sweep) of appendix M to fill the bench profile, and then the app
// proposes the practices. Every step can be skipped and the run left and taken up again: where the reader was is
// kept as user data and synchronised like the rest (store `banco-primer-arranque`, primer-arranque.svelte.ts).
//
// Pure (no DOM, no Svelte): the shape of the stored state, its check, the merge of two devices' copies, which steps
// are done by the facts the app sees, and the words for the link's capabilities. The page is
// componentes/banco25b/PrimerArranque.svelte.

import type { InfoEnlace } from '../fnirsi-real/protocolo.ts';
import type { Perfil } from '../banco24/perfil.ts';

export const CLAVE_ARRANQUE = 'banco-primer-arranque';
/** The one item of the store. */
export const ID_ARRANQUE = 'estado';

export type IdPaso = 'brymen' | 'fnirsi' | 'enlace' | 'm6' | 'm8' | 'practicas';

/** The steps, in order. */
export const PASOS: readonly IdPaso[] = ['brymen', 'fnirsi', 'enlace', 'm6', 'm8', 'practicas'];

export const TITULO_PASO: Record<IdPaso, string> = {
  brymen: 'Conectar el Brymen',
  fnirsi: 'Conectar el FNIRSI',
  enlace: 'Comprobar el enlace del FNIRSI',
  m6: 'Práctica M.6: el generador',
  m8: 'Práctica M.8: el barrido de continua',
  practicas: 'Sus prácticas',
};

/** What the link said about itself the last time the run saw it (INFO), kept so the page can say it later. */
export interface EnlaceVisto {
  protocolo: number;
  parche: number;
  /** The capabilities the app knows by name (CAPACIDADES ids) that the link announced. */
  capacidades: string[];
  /** Index of the menu entry that plays what is sent from the app (0: none). */
  entradaUsb: number;
  /** When it was seen (ms). */
  t: number;
}

export interface EstadoArranque {
  /** The step on screen when the reader left. */
  paso: IdPaso;
  /** Steps done, with when (ms). */
  hechos: Partial<Record<IdPaso, number>>;
  /** Steps the reader skipped, with when (ms). A step done later counts as done. */
  saltados: Partial<Record<IdPaso, number>>;
  /** The reader finished the run (the last step) or closed it for good. */
  terminado: boolean;
  enlace: EnlaceVisto | null;
  /** Last change (ms): also the item's modification time for the synchronisation. */
  t: number;
}

export function estadoInicial(t = 0): EstadoArranque {
  return { paso: 'brymen', hechos: {}, saltados: {}, terminado: false, enlace: null, t };
}

const esObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const esTiempo = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const esPaso = (v: unknown): v is IdPaso => typeof v === 'string' && (PASOS as readonly string[]).includes(v);

function mapaPasosValido(v: unknown): boolean {
  return esObjeto(v) && Object.entries(v).every(([k, t]) => esPaso(k) && esTiempo(t));
}

function enlaceValido(v: unknown): v is EnlaceVisto {
  if (!esObjeto(v)) return false;
  return (
    Number.isInteger(v.protocolo) &&
    Number.isInteger(v.parche) &&
    Number.isInteger(v.entradaUsb) &&
    Array.isArray(v.capacidades) &&
    v.capacidades.every((c) => typeof c === 'string') &&
    esTiempo(v.t)
  );
}

/** A stored or synchronised value that is a well-formed state (anything else is dropped by the store). */
export function estadoArranqueValido(v: unknown): v is EstadoArranque {
  if (!esObjeto(v)) return false;
  return (
    esPaso(v.paso) &&
    mapaPasosValido(v.hechos) &&
    mapaPasosValido(v.saltados) &&
    typeof v.terminado === 'boolean' &&
    (v.enlace === null || enlaceValido(v.enlace)) &&
    esTiempo(v.t)
  );
}

function unirMapas(a: Partial<Record<IdPaso, number>>, b: Partial<Record<IdPaso, number>>): Partial<Record<IdPaso, number>> {
  const r: Partial<Record<IdPaso, number>> = {};
  for (const p of PASOS) {
    const x = a[p];
    const y = b[p];
    if (x !== undefined || y !== undefined) r[p] = Math.max(x ?? 0, y ?? 0);
  }
  return r;
}

/** The newer of two values by their time; on a tie, the one whose JSON sorts last (the same on every device). */
function masNuevo<T>(a: T, ta: number, b: T, tb: number): T {
  if (ta !== tb) return ta > tb ? a : b;
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b;
}

/**
 * Two devices' copies merged: the steps done and skipped of both (each with its latest time), and where the reader
 * was, whether he finished and the link last seen from the newer one. Commutative, associative and idempotent.
 */
export function unirArranque(a: EstadoArranque, b: EstadoArranque): EstadoArranque {
  const nuevo = masNuevo(a, a.t, b, b.t);
  const enlace = !a.enlace ? b.enlace : !b.enlace ? a.enlace : masNuevo(a.enlace, a.enlace.t, b.enlace, b.enlace.t);
  return {
    paso: nuevo.paso,
    hechos: unirMapas(a.hechos, b.hechos),
    saltados: unirMapas(a.saltados, b.saltados),
    terminado: nuevo.terminado,
    enlace: enlace ? { ...enlace, capacidades: [...enlace.capacidades] } : null,
    t: Math.max(a.t, b.t),
  };
}

// ------------------------------------------------------------------ the link's capabilities, in words

export interface Capacidad {
  id: string;
  /** What it gives, in words («usted»). */
  nombre: string;
  /** The first patch of the link that has it (from the link's own notes, as the app's protocol.ts gives them). */
  parche: number;
}

/** The capabilities INFO announces that the app knows, in the order of the link's patches. */
export const CAPACIDADES: readonly Capacidad[] = [
  { id: 'estado', nombre: 'Flujo de estado: ajustes del generador, RUN/STOP y medidas propias del osciloscopio', parche: 3 },
  { id: 'ondas', nombre: 'Ondas a medida en la tabla del generador', parche: 4 },
  { id: 'entrada-usb', nombre: 'Entrada propia en el menú del generador para lo que envía la aplicación («USB Wave»)', parche: 5 },
  { id: 'frecuencia', nombre: 'Fijar la frecuencia del generador desde la aplicación', parche: 7 },
  { id: 'mantener', nombre: 'Mantener el enlace al cambiar de modo, sin dejar el USB', parche: 7 },
];

type InfoCapacidades = Pick<InfoEnlace, 'protocolo' | 'parche' | 'estadoEnFlujo' | 'ondasAMedida' | 'entradaUsb'> &
  Partial<Pick<InfoEnlace, 'frecuenciaUsb' | 'mantenerEnlace'>>;

/** The ids of CAPACIDADES the link announced in its INFO. */
export function capacidadesDe(info: InfoCapacidades): string[] {
  const r: string[] = [];
  if (info.estadoEnFlujo) r.push('estado');
  if (info.ondasAMedida) r.push('ondas');
  if (info.entradaUsb > 0) r.push('entrada-usb');
  if (info.frecuenciaUsb) r.push('frecuencia');
  if (info.mantenerEnlace) r.push('mantener');
  return r;
}

export function enlaceVisto(info: InfoCapacidades, t: number): EnlaceVisto {
  return { protocolo: info.protocolo, parche: info.parche, capacidades: capacidadesDe(info), entradaUsb: info.entradaUsb, t };
}

/**
 * What the run can tell from the link about practices M.6 and M.8: both play flat tables through the generator's
 * «USB Wave» entry, which the practices' own material asks of the link (patch 6, lib/banco24/practicas-a.ts). Null
 * when it allows them; otherwise the sentence that says what is missing.
 */
export function faltaParaM6M8(e: Pick<EnlaceVisto, 'parche' | 'capacidades' | 'entradaUsb'>): string | null {
  if (!e.capacidades.includes('ondas')) return `Este enlace (parche ${e.parche}) no escribe ondas a medida en el generador: las prácticas M.6 y M.8 lo necesitan (parche 6 o posterior, con la entrada «USB Wave»).`;
  if (e.parche < 6 || e.entradaUsb <= 0)
    return `Las prácticas M.6 y M.8 necesitan la entrada «USB Wave» del generador del parche 6 o posterior, y este enlace es el parche ${e.parche}${e.entradaUsb > 0 ? '' : ' sin esa entrada'}.`;
  return null;
}

/**
 * The hold of the link (bit 3 of the subscription), in words: what it covers by the patch, as the owner saw it on his
 * unit (3-dic-2026): from patch 7 the screen where the mode is chosen; from patch 8 also a panel or the menu of the
 * oscilloscope. Null without the capability.
 */
export function textoMantener(e: Pick<EnlaceVisto, 'parche' | 'capacidades'>): string | null {
  if (!e.capacidades.includes('mantener')) return null;
  return e.parche >= 8
    ? 'El enlace se mantiene al cambiar de modo, en la pantalla donde se elige el modo y con un panel o el menú del osciloscopio abierto: no hace falta volver a conectar.'
    : 'El enlace se mantiene al cambiar de modo y en la pantalla donde se elige el modo; con este parche se pierde al abrir un panel del osciloscopio (el parche 8 lo corrige).';
}

// ------------------------------------------------------------------ which steps are done

/** What the run looks at to know whether a step is done (the page fills it from the live connections). */
export interface HechosBanco {
  /** The real Brymen is connected and has sent a reading. */
  brymenLeyendo: boolean;
  /** The real FNIRSI's link is connected and identified. */
  fnirsiConectado: boolean;
  /** The link's identification as seen now (null when not connected). */
  enlace: EnlaceVisto | null;
  perfil: Perfil;
}

/** The practices of appendix M with at least one result accepted into the bench profile. */
export function practicasEnPerfil(perfil: Perfil): Set<string> {
  return new Set(Object.values(perfil).map((x) => x.practica));
}

/** The steps the facts show as done now (the last one, «Sus prácticas», only by the reader). */
export function pasosCumplidos(h: HechosBanco): IdPaso[] {
  const r: IdPaso[] = [];
  if (h.brymenLeyendo) r.push('brymen');
  if (h.fnirsiConectado) r.push('fnirsi');
  if (h.enlace) r.push('enlace');
  const en = practicasEnPerfil(h.perfil);
  if (en.has('pracM-6')) r.push('m6');
  if (en.has('pracM-8')) r.push('m8');
  return r;
}

/**
 * The state with what the facts show: newly done steps marked (with `ahora`), and the link seen now kept when it
 * differs from the one kept. Returns the same object when nothing changes (so nothing is written).
 */
export function anotarHechos(e: EstadoArranque, h: HechosBanco, ahora: number): EstadoArranque {
  const nuevos = pasosCumplidos(h).filter((p) => e.hechos[p] === undefined);
  const enlace = h.enlace && (!e.enlace || e.enlace.parche !== h.enlace.parche || e.enlace.protocolo !== h.enlace.protocolo || e.enlace.entradaUsb !== h.enlace.entradaUsb || e.enlace.capacidades.join() !== h.enlace.capacidades.join()) ? h.enlace : null;
  if (!nuevos.length && !enlace) return e;
  const hechos = { ...e.hechos };
  for (const p of nuevos) hechos[p] = ahora;
  return { ...e, hechos, enlace: enlace ?? e.enlace, t: ahora };
}

export type SituacionPaso = 'hecho' | 'saltado' | 'pendiente';

export function situacion(e: EstadoArranque, p: IdPaso): SituacionPaso {
  return e.hechos[p] !== undefined ? 'hecho' : e.saltados[p] !== undefined ? 'saltado' : 'pendiente';
}

/** The first step neither done nor skipped after `desde` (or from the start), or null when there is none. */
export function siguientePendiente(e: EstadoArranque, desde: IdPaso | null = null): IdPaso | null {
  const i = desde ? PASOS.indexOf(desde) + 1 : 0;
  return PASOS.slice(i).find((p) => situacion(e, p) === 'pendiente') ?? null;
}

/** «3 de 6»: the steps done or skipped. */
export function avance(e: EstadoArranque): { hechos: number; saltados: number; total: number } {
  let hechos = 0;
  let saltados = 0;
  for (const p of PASOS) {
    const s = situacion(e, p);
    if (s === 'hecho') hechos++;
    else if (s === 'saltado') saltados++;
  }
  return { hechos, saltados, total: PASOS.length };
}

/** «2 de 6 pasos hechos, 1 saltado». */
export function textoAvance(a: { hechos: number; saltados: number; total: number }): string {
  const s = a.saltados ? `, ${a.saltados} ${a.saltados === 1 ? 'saltado' : 'saltados'}` : '';
  return `${a.hechos} de ${a.total} pasos hechos${s}`;
}

/** The reader goes to step `p`. */
export function irA(e: EstadoArranque, p: IdPaso, ahora: number): EstadoArranque {
  return e.paso === p && !e.terminado ? e : { ...e, paso: p, terminado: false, t: ahora };
}

/** The reader skips the step on screen: marked skipped (unless done) and the next pending one (or the next) shown. */
export function saltar(e: EstadoArranque, ahora: number): EstadoArranque {
  const p = e.paso;
  const saltados = e.hechos[p] === undefined ? { ...e.saltados, [p]: ahora } : e.saltados;
  const con = { ...e, saltados };
  const sig = siguientePendiente(con, p) ?? PASOS[Math.min(PASOS.indexOf(p) + 1, PASOS.length - 1)]!;
  return { ...con, paso: sig, t: ahora };
}

/** «Siguiente»: the next step in order (done or not). */
export function avanzar(e: EstadoArranque, ahora: number): EstadoArranque {
  const i = PASOS.indexOf(e.paso);
  return i >= PASOS.length - 1 ? e : { ...e, paso: PASOS[i + 1]!, t: ahora };
}

/** The last step's «Terminar»: «Sus prácticas» done and the run finished. */
export function terminar(e: EstadoArranque, ahora: number): EstadoArranque {
  return { ...e, hechos: { ...e.hechos, practicas: e.hechos.practicas ?? ahora }, paso: 'practicas', terminado: true, t: ahora };
}

/** «Empezar de nuevo»: the steps forgotten (the link last seen kept). */
export function reiniciar(e: EstadoArranque, ahora: number): EstadoArranque {
  return { ...estadoInicial(ahora), enlace: e.enlace };
}

// ------------------------------------------------------------------ the practices proposed at the end

export interface Propuesta {
  id: string;
  titulo: string;
  /** Why it is proposed, one sentence. */
  porque: string;
  href: string;
}

/**
 * What the last step proposes, in order, from what the run knows: the instruments connected now, the bench profile,
 * and the printed chapter number of the instrument practices (`capitulo`, from the book's index).
 */
export function propuestas(o: { brymen: boolean; fnirsi: boolean; perfil: Perfil; capitulo: string; puedeLeer?: boolean }): Propuesta[] {
  const en = practicasEnPerfil(o.perfil);
  const r: Propuesta[] = [];
  if (o.brymen)
    r.push({
      id: 'montaje-1',
      titulo: `Montar la práctica 1 del capítulo ${o.capitulo} en su protoboard`,
      porque: 'Tiene el Brymen conectado: la guía del montaje usa su lectura en las comprobaciones.',
      href: '#/instrumentos/montaje/1',
    });
  r.push({
    id: 'practicas',
    titulo: `Las prácticas del capítulo ${o.capitulo} en el banco`,
    porque:
      o.brymen || o.fnirsi
        ? 'Cada práctica compara la lectura de sus aparatos con la banda de tolerancias del circuito simulado.'
        : 'Sin sus aparatos conectados, las prácticas usan el Brymen y el FNIRSI simulados.',
    href: '#/instrumentos',
  });
  const quedan = (['pracM-5', 'pracM-7', 'pracM-9'] as const).filter((p) => !en.has(p));
  if (o.brymen && o.fnirsi && quedan.length)
    r.push({
      id: 'caracterizar',
      titulo: `Seguir caracterizando su banco (${quedan.map((p) => p.replace('pracM-', 'M.')).join(', ')})`,
      porque: 'Tiene los dos aparatos conectados; lo que acepte de cada práctica se añade al perfil de su banco.',
      href: '#/instrumentos/caracterizar',
    });
  if (o.puedeLeer !== false)
    r.push({
      id: 'pantalla',
      titulo: 'La vista de banco a pantalla completa',
      porque: 'Las dos lecturas en grande, para el teléfono apoyado en la mesa mientras mide.',
      href: '#/banco/pantalla',
    });
  return r;
}
