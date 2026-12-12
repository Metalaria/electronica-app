// 2.1 (owner's item 6): «Buscar» also takes the reader to the app's tools and places, not only to the book: each part
// of the five groups (lib/navegacion GRUPOS) and the pages of «Más», the two instruments, each console by name, the
// FM7303 kit, the book's KiCad projects (proyectos/indice.json) and each calculator (formulas.json). Spanish without
// accents or case, every word of the query the beginning of a word of the place's name or of one of its synonyms
// («osciloscopio» → the FNIRSI, «multimetro» → the Brymen, «snes» → Super Nintendo).
// The fixed places are here; the projects and the calculators are fetched the first time the search opens (the
// calculators' catalogue is the one the «Calculadoras» page caches).

import { normalizar } from './datos';
import { GRUPOS, MAS, hrefDe, rutaContinuar } from './navegacion.svelte';
import { CURSOS } from './aprendizaje/cursos';

export type TipoLugar = 'seccion' | 'instrumento' | 'consola' | 'proyecto' | 'calculadora';

export interface Lugar {
  id: string;
  titulo: string;
  /** Where it is («Medir · Banco»), shown under the title. */
  donde: string;
  href: string;
  tipo: TipoLugar;
  /** Other names a reader may type (accents and case do not matter). */
  sinonimos?: string[];
}

/** Synonyms of the groups' parts and the pages of «Más», by the part's id. */
const SINONIMOS_PARTE: Record<string, string[]> = {
  inicio: ['portada', 'principio', 'hoy'],
  cursos: ['curso', 'aprender', 'temario'],
  repaso: ['tarjetas', 'test', 'examen', 'repasar'],
  progreso: ['logros', 'nivel', 'racha', 'puntos', 'dominio', 'estadisticas'],
  indice: ['libro', 'leer', 'lectura', 'capitulos', 'tabla de contenidos'],
  ejercicios: ['problemas', 'ejercicio', 'problema'],
  // 3.0 (point 6): the old names (2.x) of what moved stay as synonyms, so a reader who searches by habit arrives
  animaciones: ['conceptos', 'conceptos animados', 'componentes animados', 'componentes', 'animacion', 'fasores', 'fourier', '3d', 'modelos 3d'],
  glosario: ['terminos', 'diccionario', 'vocabulario'],
  marcadores: ['notas', 'favoritos', 'marcador'],
  practicas: ['practica', 'instrumentos', 'laboratorio', 'laboratorio guiado', 'montar', 'montajes', 'taller', 'capitulo 21'],
  simulador: ['spice', 'ngspice', 'circuito', 'simulacion', 'editor de esquemas', 'esquema', 'taller'],
  protoboard: ['placa de pruebas', 'breadboard', 'montaje'],
  calculadoras: ['formulas', 'calculadora', 'calcular'],
  proyectos: ['kicad', 'placas', 'pcb', 'proyectos kicad', 'proyectos por etapas', 'etapas', 'consolas', 'kit fm7303', 'radio'],
  banco: ['medir', 'aparatos', 'instrumentos', 'primer arranque', 'pantalla completa', 'vista de banco', 'banco virtual', 'banco libre'],
  medidas: ['ordenes de medida', 'orden', 'del esquema a la medida', 'volver a medir', 'figuras medidas'],
  caracterizar: ['caracterizar el banco', 'apendice m', 'practicas m'],
  cuaderno: ['cuaderno de banco', 'registros', 'fnlink', 'perfil del banco', 'perfil'],
  guia: ['ayuda', 'manual', 'instrucciones', 'como se usa'],
  docente: ['profesor', 'examenes', 'clase', 'cursos propios'],
  sincronizacion: ['github', 'copia de seguridad', 'sincronizar', 'actualizaciones', 'token'],
};

/** The eleven consoles of «Consolas» (componentes/consolas: IDS_MAQUINA), with the names people also give them. */
export const CONSOLAS_LUGAR: { id: string; titulo: string; sinonimos: string[] }[] = [
  { id: 'nes', titulo: 'NES', sinonimos: ['Nintendo Entertainment System', 'Famicom', 'Nintendo NES'] },
  { id: 'neogeo', titulo: 'Neo Geo AES', sinonimos: ['Neo-Geo', 'SNK'] },
  { id: 'sms', titulo: 'Master System II', sinonimos: ['Sega Master System', 'SMS'] },
  { id: 'megadrive', titulo: 'Mega Drive', sinonimos: ['Sega Mega Drive', 'Genesis', 'Megadrive'] },
  { id: 'gb', titulo: 'Game Boy', sinonimos: ['DMG', 'Gameboy'] },
  { id: 'gbc', titulo: 'Game Boy Color', sinonimos: ['GBC', 'Gameboy Color'] },
  { id: 'snes', titulo: 'Super Nintendo', sinonimos: ['SNES', 'Super Famicom', 'Super NES'] },
  { id: 'n64', titulo: 'Nintendo 64', sinonimos: ['N64'] },
  { id: 'ps1', titulo: 'PlayStation', sinonimos: ['PS1', 'PSX', 'PSOne', 'Play Station', 'Sony PlayStation'] },
  { id: 'gamecube', titulo: 'GameCube', sinonimos: ['Game Cube', 'Nintendo GameCube', 'NGC'] },
  { id: 'saturn', titulo: 'Sega Saturn', sinonimos: ['Saturn', 'Saturno'] },
];

function fijos(): Lugar[] {
  const lista: Lugar[] = [];
  for (const g of GRUPOS) {
    for (const h of g.partes) {
      lista.push({
        id: `parte:${h.id}`,
        titulo: h.etiqueta,
        donde: g.partes.length > 1 ? `${g.etiqueta} · ${h.corta ?? h.etiqueta}` : g.etiqueta,
        href: hrefDe(h),
        tipo: 'seccion',
        sinonimos: [...(h.corta && h.corta !== h.etiqueta ? [h.corta] : []), ...(SINONIMOS_PARTE[h.id] ?? [])],
      });
    }
  }
  for (const h of MAS) {
    lista.push({ id: `parte:${h.id}`, titulo: h.etiqueta, donde: 'Más', href: hrefDe(h), tipo: 'seccion', sinonimos: SINONIMOS_PARTE[h.id] ?? [] });
  }
  lista.push(
    {
      id: 'instrumento:brymen',
      titulo: 'Brymen BM869s',
      donde: 'Medir · Banco',
      href: '#/instrumentos/libre',
      tipo: 'instrumento',
      sinonimos: ['multimetro', 'polimetro', 'tester', 'voltimetro', 'amperimetro', 'ohmetro', 'BM869'],
    },
    {
      id: 'instrumento:fnirsi',
      titulo: 'FNIRSI 2C53T',
      donde: 'Medir · Banco',
      href: '#/instrumentos/libre',
      tipo: 'instrumento',
      sinonimos: ['osciloscopio', 'generador de señales', 'generador de funciones', '2C53T', 'scope'],
    },
  );
  // 3.0 (point 6): the FM7303 kit and the consoles are part of «Montar › Proyectos»: their own entries
  lista.push(
    { id: 'lugar:fm7303', titulo: 'Kit FM7303', donde: 'Montar · Proyectos', href: '#/fm7303', tipo: 'seccion', sinonimos: ['radio', 'fm', 'kit de radio', 'receptor'] },
    { id: 'lugar:consolas', titulo: 'Consolas', donde: 'Montar · Proyectos', href: '#/consolas', tipo: 'seccion', sinonimos: ['videojuegos', 'retro', 'placas de consolas'] },
  );
  // 4.0: the master classes, one per course (#/clases, #/clases/<curso>), and the exam simulations and projects
  lista.push({
    id: 'lugar:clases',
    titulo: 'Clases magistrales',
    donde: 'Aprender · Cursos',
    href: '#/clases',
    tipo: 'seccion',
    sinonimos: ['clase', 'clases', 'clase magistral', 'proyectar', 'proyeccion', 'aula', 'simulacro', 'examen', 'diagnostico', 'deduccion guiada', 'errores conceptuales'],
  });
  for (const c of CURSOS) {
    lista.push({ id: `clase:${c.id}`, titulo: `Clase de ${c.nombre}`, donde: 'Aprender · Cursos · Clases', href: `#/clases/${c.id}`, tipo: 'seccion', sinonimos: ['clase magistral', c.nombre] });
    // 4.1: the course's classes, one per chapter (#/clases/<curso>/temario)
    lista.push({ id: `temario:${c.id}`, titulo: `Clases de ${c.nombre}`, donde: 'Aprender · Cursos · Clases', href: `#/clases/${c.id}/temario`, tipo: 'seccion', sinonimos: ['temario', 'clases por capitulo', c.nombre] });
  }
  // 4.1: the spaced review of the misconceptions and the lab notebook of the classes
  lista.push(
    { id: 'lugar:clases-repaso', titulo: 'Repaso de los errores de concepto', donde: 'Aprender · Cursos · Clases', href: '#/clases/repaso', tipo: 'seccion', sinonimos: ['repaso espaciado', 'errores de concepto', 'errores conceptuales'] },
    { id: 'lugar:clases-cuaderno', titulo: 'Cuaderno de laboratorio de las clases', donde: 'Aprender · Cursos · Clases', href: '#/clases/cuaderno', tipo: 'seccion', sinonimos: ['informe de practicas', 'cuaderno de laboratorio', 'medidas de las clases'] },
  );
  for (const c of CONSOLAS_LUGAR) {
    lista.push({ id: `consola:${c.id}`, titulo: c.titulo, donde: 'Montar · Proyectos · Consolas', href: `#/consolas/${c.id}/foto`, tipo: 'consola', sinonimos: [...c.sinonimos, 'consola'] });
  }
  return lista;
}

let cacheFijos: Lugar[] | null = null;
let cargados: Lugar[] = [];
let cargando: Promise<void> | null = null;

/** Fetches the projects and the calculators once (the search calls it when it opens); failures leave them out. */
export function prepararLugares(): Promise<void> {
  cargando ??= (async () => {
    const extra: Lugar[] = [];
    const [proyectos, calculadoras] = await Promise.allSettled([
      import('../componentes/proyectos/datos').then((m) => m.cargarIndice()),
      import('../componentes/calculadoras/datos.svelte').then((m) => m.cargarCatalogo()),
    ]);
    if (proyectos.status === 'fulfilled') {
      for (const p of proyectos.value.proyectos) {
        for (const pl of p.placas) {
          extra.push({
            id: `proyecto:${pl.id}`,
            titulo: p.placas.length > 1 ? `${p.titulo}: ${pl.titulo}` : p.titulo,
            donde: `Montar · Proyectos · capítulo ${p.capitulo}`,
            href: `#/proyectos/${pl.id}/placa`,
            tipo: 'proyecto',
            sinonimos: ['placa', 'kicad', 'proyecto'],
          });
        }
      }
    }
    if (calculadoras.status === 'fulfilled' && calculadoras.value) {
      for (const f of calculadoras.value.formulas) {
        extra.push({ id: `calculadora:${f.id}`, titulo: f.nombre, donde: `Montar · Calculadoras · ${f.seccion.num}`, href: `#/calculadoras/${f.id}`, tipo: 'calculadora', sinonimos: ['calculadora', 'formula', 'calcular'] });
      }
    }
    cargados = extra;
  })();
  return cargando;
}

/** Words of a text as the search compares them: no accents or case, split at anything that is not a letter or digit. */
function palabras(s: string): string[] {
  return normalizar(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

interface Indexado {
  lugar: Lugar;
  titulo: string[];
  todos: string[][];
}

let indexados: { n: number; lista: Indexado[] } | null = null;

function indice(): Indexado[] {
  cacheFijos ??= fijos();
  const total = cacheFijos.length + cargados.length;
  if (indexados?.n === total) return indexados.lista;
  const lista = [...cacheFijos, ...cargados].map((lugar) => ({
    lugar,
    titulo: palabras(lugar.titulo),
    todos: [palabras(lugar.titulo), ...(lugar.sinonimos ?? []).map(palabras)],
  }));
  indexados = { n: total, lista };
  return lista;
}

/** Each query word starts a word of the name (or of one synonym, all words in that same name). */
function encaja(q: string[], nombre: string[]): boolean {
  return q.every((w) => nombre.some((p) => p.startsWith(w)));
}

const ORDEN_TIPO: Record<TipoLugar, number> = { seccion: 0, instrumento: 1, consola: 2, proyecto: 3, calculadora: 4 };

/** The places that match a query, the best first (at most `max`). */
export function buscarLugares(consulta: string, max = 6): Lugar[] {
  const q = palabras(consulta);
  if (!q.length) return [];
  // one letter alone matches too much; a number («64», «2c53t») is fine
  if (q.length === 1 && q[0]!.length < 2) return [];
  const puntuados: { l: Lugar; p: number }[] = [];
  for (const x of indice()) {
    let p = -1;
    const exacto = x.titulo.join(' ') === q.join(' ');
    if (exacto) p = 100;
    else if (encaja(q, x.titulo)) p = 60 + (x.titulo[0]!.startsWith(q[0]!) ? 10 : 0);
    // a synonym typed whole («osciloscopio», «snes») is as good as the name: above a name that merely contains it
    else if (x.todos.slice(1).some((n) => n.join(' ') === q.join(' '))) p = 80;
    else if (x.todos.slice(1).some((n) => encaja(q, n))) p = 30;
    if (p < 0) continue;
    puntuados.push({ l: x.lugar, p: p - ORDEN_TIPO[x.lugar.tipo] * 2 });
  }
  puntuados.sort((a, b) => b.p - a.p || a.l.titulo.length - b.l.titulo.length);
  // the book's «Índice» goes to the part read last, which changes while the app is open
  return puntuados.slice(0, max).map((x) => (x.l.id === 'parte:indice' ? { ...x.l, href: rutaContinuar() } : x.l));
}
