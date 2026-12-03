// 2.3 «Uso de la app»: per-device counters of what the reader opens (lib/uso-local.svelte.ts keeps them; the page is
// componentes/guia/UsoApp.svelte). Each place is a zone: `h:<tool>` (a page of the app) or `s:<label>` (a section of
// the book, the one being read). For each: views (times it became the place on screen), seconds on screen (only while
// the app is visible; rounded to whole seconds when stored) and the last use. Never synchronised, exported or sent:
// «Copiar informe» puts the text on the clipboard for the reader to paste where they want. Pure (tests in Node).

export interface RegistroUso {
  /** views */
  v: number;
  /** seconds on screen */
  s: number;
  /** last use (ms since the epoch) */
  u: number;
}

export interface DatosUso {
  /** When counting started (ms since the epoch): the first use or the last reset. */
  desde: number;
  zonas: Record<string, RegistroUso>;
}

/** The pages of the app counted, with their names (every one is listed, used or not). */
export const HERRAMIENTAS_USO: readonly { id: string; nombre: string }[] = [
  { id: 'inicio', nombre: 'Inicio' },
  { id: 'cursos', nombre: 'Cursos' },
  { id: 'leccion', nombre: 'Lecciones por pasos' },
  { id: 'repaso', nombre: 'Repaso' },
  { id: 'progreso', nombre: 'Progreso' },
  { id: 'practicar', nombre: 'Práctica inteligente' },
  { id: 'problema', nombre: 'Problema del día' },
  { id: 'etapas', nombre: 'Proyectos por etapas' },
  { id: 'ejercicios', nombre: 'Ejercicios' },
  { id: 'conceptos', nombre: 'Conceptos animados' },
  { id: 'glosario', nombre: 'Glosario' },
  { id: 'marcadores', nombre: 'Marcadores y notas' },
  { id: 'simulador', nombre: 'Simulador' },
  { id: 'editor', nombre: 'Editor de esquemas' },
  { id: 'protoboard', nombre: 'Protoboard' },
  { id: 'instrumentos', nombre: 'Instrumentos' },
  // 2.5: «Banco» (#/banco), the bench's own page
  { id: 'banco', nombre: 'Banco' },
  { id: 'calculadoras', nombre: 'Calculadoras' },
  { id: 'componentes', nombre: 'Componentes animados' },
  { id: 'fm7303', nombre: 'Kit FM7303' },
  { id: 'consolas', nombre: 'Consolas' },
  { id: 'proyectos', nombre: 'Proyectos del libro' },
  { id: 'guia', nombre: 'Guía de uso' },
  { id: 'docente', nombre: 'Modo docente' },
  { id: 'sincronizacion', nombre: 'Sincronización' },
  { id: 'diagnostico', nombre: 'Diagnóstico' },
];

const IDS = new Set(HERRAMIENTAS_USO.map((h) => h.id));

/**
 * The zone of a route: the section being read in the reader (`s:<label>`, once the reader knows it), a page of the app
 * (`h:<id>`; the simulator's editor and breadboard tabs on their own), or null (nothing counted: the link page, a
 * route the list does not have).
 */
export function zonaDeRuta(vista: string, sim: string, seccion: { parte: string; label: string } | null, parte: string): string | null {
  if (vista === 'parte') return seccion && seccion.parte === parte && seccion.label ? `s:${seccion.label}` : null;
  let id = vista;
  if (vista === 'simulador') id = sim.startsWith('protoboard') ? 'protoboard' : sim.startsWith('editor') ? 'editor' : 'simulador';
  return IDS.has(id) ? `h:${id}` : null;
}

const numero = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : 0);

/** The stored counters, well formed (anything else dropped); `ahora` starts a new count. */
export function usoValido(v: unknown, ahora: number): DatosUso {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  const zonas: Record<string, RegistroUso> = {};
  const z = o.zonas && typeof o.zonas === 'object' ? (o.zonas as Record<string, unknown>) : {};
  for (const [k, r] of Object.entries(z)) {
    if (!/^[hs]:[A-Za-z0-9._-]{1,80}$/.test(k) || !r || typeof r !== 'object') continue;
    const x = r as Record<string, unknown>;
    zonas[k] = { v: Math.round(numero(x.v)), s: Math.round(numero(x.s)), u: numero(x.u) };
  }
  return { desde: numero(o.desde) || ahora, zonas };
}

/** Adds time on screen (ms) to a zone. */
export function sumarTiempo(d: DatosUso, zona: string, ms: number, ahora: number): void {
  if (!(ms > 0)) return;
  const r = (d.zonas[zona] ??= { v: 0, s: 0, u: ahora });
  r.s += ms / 1000;
  r.u = ahora;
}

/** Counts a view of a zone. */
export function sumarVista(d: DatosUso, zona: string, ahora: number): void {
  const r = (d.zonas[zona] ??= { v: 0, s: 0, u: ahora });
  r.v += 1;
  r.u = ahora;
}

/** The counters as stored: seconds rounded to whole seconds. */
export function paraGuardar(d: DatosUso): DatosUso {
  const zonas: Record<string, RegistroUso> = {};
  for (const [k, r] of Object.entries(d.zonas)) zonas[k] = { v: r.v, s: Math.round(r.s), u: r.u };
  return { desde: d.desde, zonas };
}

/** «menos de 1 min», «12 min», «1 h 05 min» (time rounded to the minute). */
export function duracion(segundos: number): string {
  const min = Math.round(segundos / 60);
  if (min < 1) return 'menos de 1 min';
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`;
}

export function fechaCorta(ms: number): string {
  const d = new Date(ms);
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${dos(d.getDate())}/${dos(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export interface FilaUso {
  zona: string;
  nombre: string;
  v: number;
  s: number;
  /** 0 when never used. */
  u: number;
}

/** Orders by time on screen, then views, then name. */
function orden(a: FilaUso, b: FilaUso): number {
  return b.s - a.s || b.v - a.v || a.nombre.localeCompare(b.nombre, 'es');
}

/** Every page of the app, most used first (the never used ones last, with zero). */
export function filasHerramientas(d: DatosUso): FilaUso[] {
  return HERRAMIENTAS_USO.map((h) => {
    const r = d.zonas[`h:${h.id}`];
    return { zona: `h:${h.id}`, nombre: h.nombre, v: r?.v ?? 0, s: r?.s ?? 0, u: r?.u ?? 0 };
  }).sort(orden);
}

/** The sections read on this device, most read first; `nombre(label)` names them («5.8 Diodos Zener»). */
export function filasSecciones(d: DatosUso, nombre: (label: string) => string | null): FilaUso[] {
  const r: FilaUso[] = [];
  for (const [k, x] of Object.entries(d.zonas)) {
    if (!k.startsWith('s:')) continue;
    const n = nombre(k.slice(2));
    if (n) r.push({ zona: k, nombre: n, v: x.v, s: x.s, u: x.u });
  }
  return r.sort(orden);
}

/** The least read of the sections read, least first, never repeating the ten most read. */
export function menosLeidas(secciones: FilaUso[], n = 10): FilaUso[] {
  return secciones.slice(Math.max(n, secciones.length - n)).reverse();
}

const linea = (f: FilaUso) => `- ${f.nombre}: ${f.v} ${f.v === 1 ? 'vez' : 'veces'}, ${duracion(f.s)}${f.u ? `, último uso ${fechaCorta(f.u)}` : ''}`;

/** The plain-text report of «Copiar informe». */
export function informeUso(d: DatosUso, secciones: FilaUso[], totalSecciones: number, dispositivo: string, ahora: number): string {
  const h = filasHerramientas(d);
  const usadas = h.filter((f) => f.v > 0 || f.s > 0);
  const nunca = h.filter((f) => !(f.v > 0 || f.s > 0));
  const out = [
    `Uso de la aplicación «Electrónica Práctica Avanzada» en este dispositivo (${dispositivo})`,
    `Desde ${fechaCorta(d.desde)} hasta ${fechaCorta(ahora)}. Tiempo en pantalla redondeado al minuto.`,
    '',
    'Partes de la aplicación, de más a menos usada:',
    ...(usadas.length ? usadas.map(linea) : ['- (ninguna todavía)']),
  ];
  if (nunca.length) out.push('', `Sin abrir: ${nunca.map((f) => f.nombre).join(', ')}.`);
  out.push('', `Secciones del libro abiertas: ${secciones.length} de ${totalSecciones}.`);
  if (secciones.length) {
    out.push('', 'Secciones más leídas:', ...secciones.slice(0, 10).map(linea));
    if (secciones.length > 10) out.push('', 'Secciones menos leídas (de las abiertas):', ...menosLeidas(secciones).map(linea));
  }
  return `${out.join('\n')}\n`;
}
