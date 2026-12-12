// 4.0 (master classes): projection mode — the presenter's view (#/clases/<curso>/proyeccion: script, «si algo sale
// raro», timer, previous · reveal · next) drives an audience screen. Where it opens:
//   - desktop app (Tauri): a second window «aula» with the light page aula.html (capabilities src-tauri/capabilities/
//     proyeccion-principal.json and proyeccion-aula.json), put full screen on a second display when there is one (else
//     a window the teacher drags to the projector, with a full-screen button in the presenter's view; Esc on the
//     audience's screen takes it out); state through the app's events; closed when the projection ends;
//   - browser: the Presentation API when the browser says a display is available (asked when the presenter's view
//     opens; start() is never cut short: the connection is kept whenever the teacher picks the display), otherwise a
//     second window (window.open, inside the click that asked for it); state through a BroadcastChannel (and the
//     presentation connection);
//   - Android (tablet): no second window — the presenter view alone, or the audience view in the app itself
//     (#/clases/<curso>/proyeccion/aula) with the tablet's screen mirrored to the projector.
// The audience page is aula.html, not the app: a second copy of the app would hold the single-tab lock, the stores and
// the synchronisation; aula.html draws only what it is sent. The live bench readings come from the presenter's window,
// which is the one connected to the FNIRSI and the Brymen. Pure but for the channel and the window functions.

import type { Bloque40, Cierre40, ClaseCompilada, Proyeccion40, Tarjeta40 } from './tipos.ts';

export type PasoProyeccion =
  | { tipo: 'pregunta' }
  | { tipo: 'bloque'; bloque: string }
  | { tipo: 'tarjeta'; bloque: string; tarjeta: string }
  | { tipo: 'cierre' };

/** The steps of a projected class: the question, each block and its cards in order, the closing block. */
export function pasosProyeccion(c: ClaseCompilada): PasoProyeccion[] {
  const out: PasoProyeccion[] = [{ tipo: 'pregunta' }];
  for (const b of c.bloques) {
    if (b.id === 'cierre') {
      out.push({ tipo: 'cierre' });
      continue;
    }
    out.push({ tipo: 'bloque', bloque: b.id });
    for (const t of (b as Bloque40).tarjetas) out.push({ tipo: 'tarjeta', bloque: b.id, tarjeta: t.id });
  }
  return out;
}

export interface DetallePaso {
  bloque: Bloque40 | Cierre40 | null;
  numeroBloque: number;
  tarjeta: Tarjeta40 | null;
  proyeccion: Proyeccion40 | null;
}

export function detallePaso(c: ClaseCompilada, p: PasoProyeccion | undefined): DetallePaso {
  if (!p || p.tipo === 'pregunta') return { bloque: null, numeroBloque: 0, tarjeta: null, proyeccion: null };
  const i = p.tipo === 'cierre' ? c.bloques.findIndex((b) => b.id === 'cierre') : c.bloques.findIndex((b) => b.id === p.bloque);
  const bloque = c.bloques[i] ?? null;
  if (p.tipo === 'tarjeta' && bloque && bloque.id !== 'cierre') {
    const t = (bloque as Bloque40).tarjetas.find((x) => x.id === p.tarjeta) ?? null;
    return { bloque, numeroBloque: i + 1, tarjeta: t, proyeccion: t?.proyeccion ?? null };
  }
  return { bloque, numeroBloque: i + 1, tarjeta: null, proyeccion: bloque?.proyeccion ?? null };
}

/** How many «Revelar» a step has: its reveal steps, or for a concept question its answer, or the steps of a derivation. */
export function revelablesDe(d: DetallePaso): number {
  const n = d.proyeccion?.revelar?.length ?? 0;
  if (n) return n;
  const t = d.tarjeta;
  if (!t) return d.bloque?.id === 'cierre' ? 1 : 0;
  if (t.tipo === 'concepto') return 1;
  if (t.tipo === 'deduccion') return t.pasos.length;
  if (t.tipo === 'ejemplo') return t.pasos.length;
  if (t.tipo === 'estimar') return 1;
  return 0;
}

// ------------------------------------------------------------------ the shared state

/** A live reading as the audience shows it (text already formatted by the presenter's window). */
export interface LecturaProyectada {
  rotulo: string;
  texto: string;
  vivo: boolean;
}

export interface EstadoProyeccion {
  curso: string;
  paso: number;
  revelado: number;
  /** Start of the class clock (ms) and the time paused so far (ms); `pausa` when paused since then. */
  inicio: number | null;
  pausado: number;
  pausa: number | null;
  tema: string;
  lecturas: LecturaProyectada[];
  /** Two traces (CH1, CH2) as 0–1 heights, at most 300 points each, or null. */
  trazas: [number[] | null, number[] | null] | null;
  /**
   * 4.1 (app41, point 6): the step is a bench card whose live readings the class did not name: the audience shows
   * `lecturas` with their own labels, and the traces too with 'trazas' (lib/clases40/widgets/banco-aula.ts). Absent or
   * null: as in 4.0.
   */
  banco?: 'lecturas' | 'trazas' | null;
  /** The presenter's window is still there (sent every few seconds). */
  t: number;
}

export function estadoInicial(curso: string, tema: string): EstadoProyeccion {
  return { curso, paso: 0, revelado: 0, inicio: null, pausado: 0, pausa: null, tema, lecturas: [], trazas: null, t: Date.now() };
}

/** Elapsed class time (ms). */
export function transcurrido(e: Pick<EstadoProyeccion, 'inicio' | 'pausado' | 'pausa'>, ahora: number): number {
  if (e.inicio === null) return 0;
  return Math.max(0, (e.pausa ?? ahora) - e.inicio - e.pausado);
}

export function reloj(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export type MensajeProyeccion =
  | { tipo: 'estado'; estado: EstadoProyeccion }
  | { tipo: 'hola'; curso: string }
  | { tipo: 'cerrar'; curso: string }
  /** The audience's screen asks to leave full screen (Esc there; the presenter's window does it). */
  | { tipo: 'salir-pantalla-completa'; curso: string };

/** Bounds of a message (it comes from another window or a presentation receiver: never trusted as it is). */
export const MAXIMO_PUNTOS_TRAZA = 300;
export const MAXIMO_LECTURAS = 12;
// (4.1: a class key is a course id or a book part of the syllabus: «cap01», «apK», «consola-nes»)
const esCurso = (x: unknown): x is string => typeof x === 'string' && /^[A-Za-z0-9-]{1,40}$/.test(x);
const esNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const esTexto = (x: unknown, n: number): x is string => typeof x === 'string' && x.length <= n;
const esEntero = (x: unknown, max: number): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) <= max;

function trazaValida(x: unknown): boolean {
  return x === null || (Array.isArray(x) && x.length <= MAXIMO_PUNTOS_TRAZA && x.every((y) => esNum(y) && y >= 0 && y <= 1));
}

/** Whether a message is a well-formed projection message, with every field of the expected type and size. */
export function mensajeValido(x: unknown): x is MensajeProyeccion {
  if (!x || typeof x !== 'object') return false;
  const m = x as Record<string, unknown>;
  if (m.tipo === 'hola' || m.tipo === 'cerrar' || m.tipo === 'salir-pantalla-completa') return esCurso(m.curso);
  if (m.tipo !== 'estado' || !m.estado || typeof m.estado !== 'object') return false;
  const e = m.estado as Record<string, unknown>;
  return (
    esCurso(e.curso) &&
    esEntero(e.paso, 10_000) &&
    esEntero(e.revelado, 1_000) &&
    (e.inicio === null || esNum(e.inicio)) &&
    esNum(e.pausado) &&
    (e.pausa === null || esNum(e.pausa)) &&
    esTexto(e.tema, 20) &&
    esNum(e.t) &&
    Array.isArray(e.lecturas) &&
    e.lecturas.length <= MAXIMO_LECTURAS &&
    e.lecturas.every((l) => !!l && typeof l === 'object' && esTexto((l as LecturaProyectada).rotulo, 200) && esTexto((l as LecturaProyectada).texto, 80) && typeof (l as LecturaProyectada).vivo === 'boolean') &&
    (e.trazas === null || (Array.isArray(e.trazas) && e.trazas.length === 2 && e.trazas.every(trazaValida))) &&
    (e.banco === undefined || e.banco === null || e.banco === 'lecturas' || e.banco === 'trazas')
  );
}

export const NOMBRE_CANAL = 'epa-clases40-proyeccion';
export const EVENTO_TAURI = 'clases40-proyeccion';

export interface Canal {
  enviar(m: MensajeProyeccion): void;
  cerrar(): void;
}

const enTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

/** Opens the channel between the presenter and the audience (Tauri events in the desktop app, else BroadcastChannel). */
export function abrirCanal(escuchar: (m: MensajeProyeccion) => void, extra?: { enviar: (s: string) => void }): Canal {
  const valido = mensajeValido;
  let bc: BroadcastChannel | null = null;
  let dejar: (() => void) | null = null;
  let cerrado = false;
  if (enTauri()) {
    void import('@tauri-apps/api/event').then(({ listen }) =>
      listen<unknown>(EVENTO_TAURI, (e) => valido(e.payload) && escuchar(e.payload)).then((f) => {
        if (cerrado) f();
        else dejar = f;
      }),
    );
  } else if (typeof BroadcastChannel !== 'undefined') {
    bc = new BroadcastChannel(NOMBRE_CANAL);
    bc.onmessage = (e) => valido(e.data) && escuchar(e.data);
  }
  return {
    enviar(m) {
      if (cerrado) return;
      if (enTauri()) void import('@tauri-apps/api/event').then(({ emit }) => emit(EVENTO_TAURI, m)).catch(() => undefined);
      else bc?.postMessage(m);
      try {
        extra?.enviar(JSON.stringify(m));
      } catch {
        // the presentation connection was closed
      }
    },
    cerrar() {
      cerrado = true;
      bc?.close();
      dejar?.();
    },
  };
}

export type ComoSeAbre = 'ventana-app' | 'presentacion' | 'presentacion-esperando' | 'presentacion-cancelada' | 'ventana' | 'bloqueada' | 'sin-ventanas';

/** What this platform can open for the audience (said on the presenter's page before opening). */
export function comoAbrirAula(): ComoSeAbre {
  if (typeof window === 'undefined') return 'sin-ventanas';
  if (enTauri()) return /Android/i.test(navigator.userAgent) ? 'sin-ventanas' : 'ventana-app';
  if (/Android/i.test(navigator.userAgent) && !('PresentationRequest' in window)) return 'sin-ventanas';
  return 'PresentationRequest' in window ? 'presentacion' : 'ventana';
}

/** The audience page's address for a course (relative to the app's page). */
export function urlAula(curso: string): string {
  return `aula.html#${encodeURIComponent(curso)}`;
}

export interface AulaAbierta {
  como: ComoSeAbre;
  /** Messages over a presentation connection, when the Presentation API opened it. */
  enviar?: (s: string) => void;
  /** The audience's window in full screen or not (desktop app only), and whether it opened in full screen. */
  pantallaCompleta?: (si: boolean) => Promise<void>;
  enPantallaCompleta?: boolean;
  /** A presentation still waiting for the teacher to pick a display: resolves when it connects or is cancelled. */
  conexion?: Promise<AulaAbierta>;
  /** Called once when the audience's side goes away by itself (a presentation closed or terminated). */
  alCerrar?: (f: () => void) => void;
  cerrar(): void;
}

interface PeticionPresentacion {
  start(): Promise<PresentationConexion>;
  getAvailability?(): Promise<{ value: boolean; onchange: (() => void) | null }>;
}

/** The Presentation API's request for the course, and what the browser says about available displays (null: unknown). */
export interface Presentacion {
  peticion: PeticionPresentacion;
  disponible: boolean | null;
}

/**
 * Asks the browser, when the presenter's view opens (not in the click: start() and window.open must run inside it),
 * whether a presentation display is available, and keeps the answer up to date. Null without the API.
 */
export function prepararPresentacion(curso: string): Presentacion | null {
  if (typeof window === 'undefined' || enTauri()) return null;
  const P = (window as unknown as { PresentationRequest?: new (u: string[]) => PeticionPresentacion }).PresentationRequest;
  if (!P) return null;
  let peticion: PeticionPresentacion;
  try {
    peticion = new P([new URL(urlAula(curso), location.href).href]);
  } catch {
    return null;
  }
  const p: Presentacion = { peticion, disponible: null };
  peticion
    .getAvailability?.()
    .then((a) => {
      p.disponible = a.value;
      a.onchange = () => (p.disponible = a.value);
    })
    .catch(() => undefined);
  return p;
}

/** The audience's screen in a browser window, opened now (call it inside the user's click). */
export function abrirVentanaAula(curso: string): AulaAbierta {
  const w = window.open(urlAula(curso), 'epa-aula', 'popup,width=1280,height=720');
  if (!w) return { como: 'bloqueada', cerrar: () => undefined };
  return { como: 'ventana', cerrar: () => w.close() };
}

/**
 * Opens the audience screen: the app's second window (full screen on a second display when there is one), a
 * presentation when the browser says a display is available, or a browser window. Call it from the user's click: the
 * browser's start() and window.open run before anything is awaited.
 */
export async function abrirAula(curso: string, presentacion: Presentacion | null = null): Promise<AulaAbierta> {
  const url = urlAula(curso);
  if (!enTauri()) {
    if (presentacion && presentacion.disponible !== false) {
      // (never cut short: the teacher may take a while to pick the display; the connection is kept when it comes)
      const conexion = presentacion.peticion.start().then(
        (c): AulaAbierta => ({
          como: 'presentacion',
          enviar: (s) => c.state === 'connected' && c.send(s),
          cerrar: () => c.terminate(),
          alCerrar: (f) => {
            c.onclose = f;
            c.onterminate = f;
          },
        }),
        (): AulaAbierta => ({ como: 'presentacion-cancelada', cerrar: () => undefined }),
      );
      return { como: 'presentacion-esperando', conexion, cerrar: () => void conexion.then((a) => a.cerrar()) };
    }
    return abrirVentanaAula(curso);
  }
  const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow');
  const ventana = await import('@tauri-apps/api/window');
  const previa = await WebviewWindow.getByLabel('aula');
  const conPantalla = (w: InstanceType<typeof WebviewWindow>, completa = false): AulaAbierta => ({
    como: 'ventana-app',
    enPantallaCompleta: completa,
    pantallaCompleta: (si) => w.setFullscreen(si).catch(() => undefined),
    cerrar: () => void w.close().catch(() => undefined),
  });
  if (previa) {
    await previa.setFocus().catch(() => undefined);
    return conPantalla(previa);
  }
  // (a second display: the audience's window goes there, full screen; with one display it opens as a window)
  const [monitores, actual, posPrincipal] = await Promise.all([
    ventana.availableMonitors().catch(() => [] as MonitorAula[]),
    ventana.currentMonitor().catch(() => null),
    ventana.getCurrentWindow().outerPosition().catch(() => null),
  ]);
  const otro = monitorDelAula(monitores, actual, posPrincipal);
  // (created hidden and placed in PHYSICAL pixels: the monitors' positions are physical, and with displays of mixed
  // scale factors no single factor turns them into the logical position a window is created at)
  const w = new WebviewWindow('aula', { url, title: 'Pantalla del aula', width: 1280, height: 720, ...(otro ? { visible: false } : { center: true }) });
  await new Promise<void>((listo) => {
    void w.once('tauri://created', () => listo());
    void w.once('tauri://error', () => listo());
  });
  if (otro) {
    const { PhysicalPosition } = await import('@tauri-apps/api/dpi');
    const p = posicionEnMonitor(otro);
    await w.setPosition(new PhysicalPosition(p.x, p.y)).catch(() => undefined);
    await w.show().catch(() => undefined);
  }
  const completa = !!otro && (await w.setFullscreen(true).then(() => true, () => false));
  return conPantalla(w, completa);
}

/** What the audience's window needs of a display (Tauri's Monitor: physical pixels). */
export interface MonitorAula {
  position: { x: number; y: number };
  size: { width: number; height: number };
  scaleFactor: number;
}

const mismoMonitor = (a: MonitorAula, b: MonitorAula) => a.position.x === b.position.x && a.position.y === b.position.y && a.size.width === b.size.width && a.size.height === b.size.height;
const contiene = (m: MonitorAula, p: { x: number; y: number }) => p.x >= m.position.x && p.x < m.position.x + m.size.width && p.y >= m.position.y && p.y < m.position.y + m.size.height;

/**
 * The display for the audience: another one than the presenter's (the monitor of the main window, from Tauri, or else
 * the one that contains the main window's position). Null with a single display, or when the presenter's display
 * cannot be told (the audience then opens as a window, never full screen over the presenter).
 */
export function monitorDelAula(monitores: readonly MonitorAula[], actual: MonitorAula | null, posPrincipal: { x: number; y: number } | null): MonitorAula | null {
  if (monitores.length < 2) return null;
  const mio = actual ?? (posPrincipal ? (monitores.find((m) => contiene(m, posPrincipal)) ?? null) : null);
  if (!mio) return null;
  return monitores.find((m) => !mismoMonitor(m, mio)) ?? null;
}

/** Where the audience's window goes on a display, in physical pixels (40 logical pixels in from its corner). */
export function posicionEnMonitor(m: MonitorAula): { x: number; y: number } {
  return { x: Math.round(m.position.x + 40 * m.scaleFactor), y: Math.round(m.position.y + 40 * m.scaleFactor) };
}

interface PresentationConexion {
  state: string;
  send(s: string): void;
  terminate(): void;
  onclose?: (() => void) | null;
  onterminate?: (() => void) | null;
}

/** Heights 0–1 of a trace's samples (0–255 of the converter), at most `n` points. */
export function alturas(muestras: ArrayLike<number>, n = 300): number[] {
  const out: number[] = [];
  const paso = Math.max(1, muestras.length / n);
  for (let x = 0; x < muestras.length && out.length < n; x += paso) out.push(Math.round(((muestras[Math.floor(x)] ?? 0) / 255) * 1000) / 1000);
  return out;
}

/**
 * The sign of CH2 against CH1 as measured: the correlation of the two traces of one capture (same tick), +1 in phase,
 * −1 inverted; null when it cannot be told (another capture, or traces that do not correlate clearly).
 */
export function signoMedido(a: { muestras: ArrayLike<number>; tick: number }, b: { muestras: ArrayLike<number>; tick: number }): 1 | -1 | null {
  if (a.tick !== b.tick) return null;
  const n = Math.min(a.muestras.length, b.muestras.length);
  if (n < 8) return null;
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < n; i++) {
    ma += a.muestras[i]!;
    mb += b.muestras[i]!;
  }
  ma /= n;
  mb /= n;
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < n; i++) {
    const x = a.muestras[i]! - ma;
    const y = b.muestras[i]! - mb;
    sab += x * y;
    saa += x * x;
    sbb += y * y;
  }
  if (!(saa > 0 && sbb > 0)) return null;
  const r = sab / Math.sqrt(saa * sbb);
  return Math.abs(r) >= 0.5 ? (r > 0 ? 1 : -1) : null;
}
