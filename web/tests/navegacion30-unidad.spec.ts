// 3.0 (point 6, owner's approval of 3-dic-2026): the navigation around learning, building and measuring — in Node,
// with the router's own reading of a route (src/lib/ruta-pura.ts) and the table of destinations (src/lib/navegacion30.ts):
//   - every route of the app (tests/qa/rutas.ts todasLasRutas) is read to a view App.svelte draws, and lands in its
//     destination and tab (or outside the five, only the lesson, a label and the pages of «Más»);
//   - every label with a QR code in the book 4.3 (tests/navegacion30/enlaces-app-4.3.json, copied from the book's
//     Fuentes/enlaces_app.json: 301 figures, 58 exercise blocks, 12 practices and 10 of appendix M) resolves, as
//     epa://abrir/<label> does, to a route that opens: the reader at a part and an anchor the book has, a practice's
//     bench or a practice of appendix M;
//   - epa://leccion/<parte>/<seccion> (the QR codes of edition 4.0/4.1) for every section of the book;
//   - the links the bench notebook keeps in the synchronised data (lib/cuaderno/desde.ts, lib/medida30/cuaderno.ts,
//     lib/banco30/resultado.ts, lib/libro-vivo/figura-viva.ts);
//   - the one redirect (#/etapas → #/proyectos) and nothing else redirected;
//   - one practice, one page: the five ways of each practice, the strip of the bench where the instruments are used.
//   EPA_SIN_SERVIDOR=1 PLAYWRIGHT_BROWSERS_PATH=… EPA_GRUPO=navegacion30 npx playwright test tests/navegacion30-unidad.spec.ts
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { leerRuta, redireccion30, REDIRECCIONES_30 } from '../src/lib/ruta-pura.ts';
import { FORMAS_PRACTICA, practicaDeRuta, rutaForma, ubicar, usaBanco } from '../src/lib/navegacion30.ts';
import { resolverEtiqueta } from '../src/lib/etiquetas-libro.ts';
import { rutaDeEnlace } from '../src/lib/enlaces.ts';
import { PRACTICA_DE_SECCION } from '../src/componentes/instrumentos/practicas/mapa.ts';
import { todasLasRutas } from './qa/rutas.ts';
import type { Indice, Refs } from '../src/lib/tipos.ts';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.join(AQUI, '..');
const leer = (p: string) => readFileSync(path.join(WEB, p), 'utf8');
const json = <T>(p: string) => JSON.parse(leer(p)) as T;
const INDICE = json<Indice>('public/libro/indice.json');
const REFS = json<Refs>('public/libro/refs.json');
const APP = leer('src/App.svelte');
const ETIQUETAS = json<{ etiquetas: string[]; recuento: Record<string, number> }>('tests/navegacion30/enlaces-app-4.3.json');

/** The view a hash opens, as the router reads it (decoded, without «#/»). */
const vistaDe = (hash: string) => leerRuta(decodeURIComponent(hash.replace(/^#\/?/, '')));
const FUERA = new Set(['leccion', 'abrir', 'guia', 'docente', 'sincronizacion']);

test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'en Node: una vez'));

test('cada ruta de la aplicación se abre en su destino y su pestaña', () => {
  const rutas = todasLasRutas();
  expect(rutas.length).toBeGreaterThan(2000);
  const fallos: string[] = [];
  const cuenta: Record<string, number> = {};
  for (const r of rutas) {
    const v = vistaDe(r.hash);
    // App.svelte draws every view but the reader, which is its default
    if (v.vista !== 'parte' && !APP.includes(`ruta.vista === '${v.vista}'`)) fallos.push(`${r.hash}: App.svelte no dibuja «${v.vista}»`);
    if (v.vista === 'parte' && !INDICE.partes[v.parte]) fallos.push(`${r.hash}: el libro no tiene la parte «${v.parte}»`);
    const u = ubicar(v);
    if (!u.grupo && !FUERA.has(v.vista)) fallos.push(`${r.hash}: sin destino`);
    if (u.grupo && !u.parte && !['practicar', 'problema', 'diagnostico'].includes(v.vista)) fallos.push(`${r.hash}: sin pestaña en ${u.grupo}`);
    const k = `${u.grupo}/${u.parte}`;
    cuenta[k] = (cuenta[k] ?? 0) + 1;
    if (redireccion30(r.hash) !== null) fallos.push(`${r.hash}: redirigida`);
  }
  expect(fallos).toEqual([]);
  // every tab of the five destinations is reached by some route of the app
  for (const k of [
    'inicio/inicio',
    'libro/indice',
    'libro/glosario',
    'libro/marcadores',
    'aprender/cursos',
    'aprender/ejercicios',
    'aprender/repaso',
    'aprender/animaciones',
    'aprender/progreso',
    'montar/practicas',
    'montar/simulador',
    'montar/protoboard',
    'montar/calculadoras',
    'montar/proyectos',
    'medir/banco',
    'medir/medidas',
    'medir/caracterizar',
    'medir/cuaderno',
  ])
    expect(cuenta[k] ?? 0, k).toBeGreaterThan(0);
});

test('cada ruta de las pestañas y de las páginas que cambian de sitio va a donde dice la propuesta', () => {
  const casos: [string, string, string | null][] = [
    ['#/', 'inicio', 'inicio'],
    ['#/cap05/sec-5.3', 'libro', 'indice'],
    ['#/glosario/diodo', 'libro', 'glosario'],
    ['#/marcadores', 'libro', 'marcadores'],
    ['#/cursos/taller', 'aprender', 'cursos'],
    ['#/ejercicios/repaso', 'aprender', 'ejercicios'],
    ['#/repaso/test/cap05', 'aprender', 'repaso'],
    ['#/componentes', 'aprender', 'animaciones'],
    ['#/componentes/3d/resistencia', 'aprender', 'animaciones'],
    ['#/conceptos/fasores', 'aprender', 'animaciones'],
    ['#/progreso/dominio', 'aprender', 'progreso'],
    ['#/practicar/cap05', 'aprender', null],
    ['#/problema/ayer', 'aprender', null],
    ['#/instrumentos', 'montar', 'practicas'],
    ['#/simulador/cap42/fig-42.5_filtro_rc', 'montar', 'simulador'],
    ['#/editor/libro/cap05/sec-5.3_led_150ohm', 'montar', 'simulador'],
    ['#/protoboard', 'montar', 'protoboard'],
    ['#/protoboard/abc', 'montar', 'protoboard'],
    ['#/calculadoras/ohm', 'montar', 'calculadoras'],
    ['#/proyectos', 'montar', 'proyectos'],
    ['#/proyectos/sdr/3d', 'montar', 'proyectos'],
    ['#/etapas/cap50/2', 'montar', 'proyectos'],
    ['#/fm7303/senal', 'montar', 'proyectos'],
    ['#/consolas/nes/foto', 'montar', 'proyectos'],
    ['#/banco', 'medir', 'banco'],
    ['#/banco/empezar', 'medir', 'banco'],
    ['#/banco/pantalla', 'medir', 'banco'],
    ['#/instrumentos/libre', 'medir', 'banco'],
    ['#/instrumentos/circuito/cap42/fig-42.5_filtro_rc', 'medir', 'banco'],
    ['#/instrumentos/editor', 'medir', 'banco'],
    ['#/banco/ordenes', 'medir', 'medidas'],
    ['#/banco/ordenes/M.tonos', 'medir', 'medidas'],
    ['#/banco/circuito', 'medir', 'medidas'],
    ['#/banco/circuito/editor/abc', 'medir', 'medidas'],
    ['#/instrumentos/caracterizar', 'medir', 'caracterizar'],
    ['#/instrumentos/caracterizar/6', 'medir', 'caracterizar'],
    ['#/instrumentos/cuaderno', 'medir', 'cuaderno'],
    ['#/instrumentos/cuaderno/perfil', 'medir', 'cuaderno'],
    ['#/banco/registros', 'medir', 'cuaderno'],
  ];
  for (const [h, g, p] of casos) expect(ubicar(vistaDe(h)), h).toEqual({ grupo: g, parte: p });
  for (const h of ['#/leccion/cap01/sec-1.4', '#/abrir/fig-5.3', '#/guia/navegar', '#/docente', '#/sincronizacion/copia']) expect(ubicar(vistaDe(h)).grupo, h).toBeNull();
});

test('una práctica, una página: sus cinco formas en «Montar › Prácticas», con la franja del banco', () => {
  const numeros = Object.values(PRACTICA_DE_SECCION);
  expect(numeros).toHaveLength(12);
  for (const n of numeros)
    for (const f of FORMAS_PRACTICA) {
      const v = vistaDe(rutaForma(f, n));
      expect(practicaDeRuta(v), `${f} ${n}`).toEqual({ n, forma: f });
      expect(ubicar(v)).toEqual({ grupo: 'montar', parte: 'practicas' });
      expect(usaBanco(v)).toBe(true);
    }
  // the five routes are those of 2.x (the QR prac-<n> opens the first)
  expect(rutaForma('banco', 3)).toBe('#/instrumentos/practica/3');
  expect(rutaForma('laboratorio', 3)).toBe('#/instrumentos/laboratorio/3');
  expect(rutaForma('protoboard', 3)).toBe('#/protoboard/practica/3');
  expect(rutaForma('montaje', 3)).toBe('#/instrumentos/montaje/3');
  expect(rutaForma('medir', 3)).toBe('#/banco/circuito/practica/3');
  // not a practice: another number, the list, the free bench
  for (const h of ['#/instrumentos/practica/13', '#/instrumentos/practica/0', '#/instrumentos', '#/instrumentos/libre', '#/banco/circuito/editor']) expect(practicaDeRuta(vistaDe(h)), h).toBeNull();
  // the strip: where the instruments are used, and nowhere else
  for (const h of ['#/instrumentos/libre', '#/instrumentos/caracterizar', '#/instrumentos/caracterizar/8', '#/banco/ordenes', '#/banco/circuito'])
    expect(usaBanco(vistaDe(h)), h).toBe(true);
  for (const h of ['#/', '#/banco', '#/instrumentos', '#/instrumentos/cuaderno', '#/banco/registros', '#/cap05', '#/simulador']) expect(usaBanco(vistaDe(h)), h).toBe(false);
});

test('cada etiqueta con QR del libro 4.3 (epa://abrir/…) lleva a una ruta que se abre', () => {
  const lista = ETIQUETAS.etiquetas;
  expect(lista).toHaveLength(381);
  const fallos: string[] = [];
  const tipos: Record<string, number> = {};
  for (const l of lista) {
    // the QR's link as the native shell or the page docs/a/ hands it over
    const abrir = rutaDeEnlace(`epa://abrir/${l}`, INDICE);
    if (abrir !== `#/abrir/${l.toLowerCase()}`) fallos.push(`${l}: epa://abrir da ${abrir}`);
    const d = resolverEtiqueta(l, REFS, PRACTICA_DE_SECCION);
    if (!d) {
      fallos.push(`${l}: no se resuelve`);
      continue;
    }
    tipos[d.tipo] = (tipos[d.tipo] ?? 0) + 1;
    const v = vistaDe(d.ruta);
    if (redireccion30(d.ruta) !== null) fallos.push(`${l}: ${d.ruta} redirigida`);
    if (v.vista === 'parte') {
      const p = INDICE.partes[v.parte];
      if (!p) fallos.push(`${l}: ${d.ruta} (no hay parte)`);
      // the anchor is a label of the book (refs.json), or a section of the part
      else if (v.ancla && !REFS[v.ancla] && !(p.secciones ?? []).some((s) => s.label === v.ancla)) fallos.push(`${l}: ${d.ruta} (no hay ancla)`);
      if (ubicar(v).grupo !== 'libro') fallos.push(`${l}: ${d.ruta} fuera de Libro`);
    } else if (d.tipo === 'practica') {
      const u = ubicar(v);
      const esperado = l.startsWith('pracM-') ? 'medir/caracterizar' : 'montar/practicas';
      if (`${u.grupo}/${u.parte}` !== esperado) fallos.push(`${l}: ${d.ruta} en ${u.grupo}/${u.parte}`);
    } else fallos.push(`${l}: ${d.ruta} (vista ${v.vista})`);
  }
  expect(fallos).toEqual([]);
  expect(tipos).toEqual({ figura: 301, ejercicios: 58, practica: 22 });
  // the 2.x routes of the practices, which the printed codes «P 3», «P M.3» lead to
  expect(resolverEtiqueta('prac-3', REFS, PRACTICA_DE_SECCION)?.ruta).toBe('#/instrumentos/practica/3');
  expect(resolverEtiqueta('pracM-3', REFS, PRACTICA_DE_SECCION)?.ruta).toBe('#/instrumentos/caracterizar/3');
});

test('epa://leccion/… (los QR de la 4.0 y la 4.1) abre la lección de cada sección del libro', () => {
  let n = 0;
  const fallos: string[] = [];
  for (const [parte, p] of Object.entries(INDICE.partes)) {
    if (!/^(cap\d{2}|ap[A-Z])$/.test(parte)) continue;
    for (const s of p.secciones ?? []) {
      if (!s.label.startsWith('sec-')) continue;
      n++;
      const r = rutaDeEnlace(`epa://leccion/${parte.toLowerCase()}/${s.label.toLowerCase()}`, INDICE);
      if (r !== `#/leccion/${parte}/${s.label}`) fallos.push(`${parte}/${s.label}: ${r}`);
      else if (vistaDe(r).vista !== 'leccion') fallos.push(`${r}: no es una lección`);
    }
  }
  expect(fallos).toEqual([]);
  expect(n).toBeGreaterThan(500);
});

test('los enlaces que guarda el cuaderno de banco (datos sincronizados) se siguen abriendo', () => {
  // the shapes lib/cuaderno/desde.ts, lib/medida30/cuaderno.ts, lib/banco30/resultado.ts and lib/libro-vivo write
  const fuentes = ['src/lib/cuaderno/desde.ts', 'src/lib/medida30/cuaderno.ts', 'src/lib/banco30/resultado.ts', 'src/lib/libro-vivo/figura-viva.ts'].map(leer).join('\n');
  const plantillas = [...fuentes.matchAll(/[`']#\/([a-z]+(?:\/[a-z]+)*)/g)].map((m) => m[1]!);
  expect(new Set(plantillas)).toEqual(
    new Set(['instrumentos/caracterizar', 'instrumentos/practica', 'instrumentos/montaje', 'banco/circuito/editor', 'banco/circuito/practica', 'editor', 'banco/ordenes', 'abrir']),
  );
  const ejemplos = [
    '#/instrumentos/caracterizar/8',
    '#/instrumentos/practica/5',
    '#/instrumentos/montaje/5',
    '#/editor',
    '#/editor/c-1',
    '#/banco/circuito/editor',
    '#/banco/circuito/editor/c-1',
    '#/banco/ordenes/M.tonos',
    '#/banco/circuito/practica/4',
    '#/abrir/fig-M.5',
  ];
  for (const h of ejemplos) {
    const v = vistaDe(h);
    expect(redireccion30(h), h).toBeNull();
    expect(ubicar(v).grupo !== null || v.vista === 'abrir', h).toBe(true);
  }
});

test('la única redirección: #/etapas (sin nada detrás) → #/proyectos', () => {
  expect(REDIRECCIONES_30).toEqual({ etapas: '#/proyectos' });
  expect(redireccion30('#/etapas')).toBe('#/proyectos');
  expect(redireccion30('#/etapas/')).toBe('#/proyectos');
  for (const h of ['#/etapas/cap50', '#/etapas/cap50/2', '#/proyectos', '#/instrumentos', '#/banco', '#/', '#/cap22/sec-22.1']) expect(redireccion30(h), h).toBeNull();
  // and the router applies it with replaceState, before reading the route
  const ruta = leer('src/lib/ruta.svelte.ts');
  expect(ruta).toMatch(/const nueva = redireccion30\(location\.hash\);\s*if \(nueva !== null\) history\.replaceState\(estado\(\), '', nueva\);/);
});
