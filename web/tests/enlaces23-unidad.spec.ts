// 2.3 «enlaces23», in Node (no browser, no server):
//   - the book's labels (fig/sec/ej/ejs/prac, aliases, 4.0 ids) and printed short codes («F 5.3»…) resolved with this
//     edition's refs.json (lib/etiquetas-libro.ts), and the deep link epa://abrir/<label> (lib/enlaces.ts);
//   - the web page docs/a/index.html: its table of codes is the app's, it is up to date, it loads nothing from outside,
//     and its label check is the app's;
//   - «Esto está mal» (format 3) and «Uso de la app» (pure parts), device-only keys;
//   - Android: the predictive back attribute and the deep-link host «abrir» in the generated manifest.
//   EPA_SIN_SERVIDOR=1 EPA_GRUPO=enlaces23 npx playwright test tests/enlaces23-unidad.spec.ts
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import type { Refs } from '../src/lib/tipos';

const WEB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const refs = JSON.parse(readFileSync(path.join(WEB, 'public/libro/refs.json'), 'utf8')) as Refs;
const indice = JSON.parse(readFileSync(path.join(WEB, 'public/libro/indice.json'), 'utf8')) as { edicion: string; partes: Record<string, { secciones?: { label: string }[] }> };

async function modulos() {
  const e = await import('../src/lib/etiquetas-libro.ts');
  const { PRACTICA_DE_SECCION } = await import('../src/componentes/instrumentos/practicas/mapa.ts');
  return { ...e, P: PRACTICA_DE_SECCION };
}

// ------------------------------------------------------------------ 1. labels

test('etiquetas: válidas en minúsculas; todo lo demás, nulo', async () => {
  const { normalizarEtiqueta } = await modulos();
  expect(normalizarEtiqueta('fig-5.3')).toBe('fig-5.3');
  expect(normalizarEtiqueta('  SEC-A.1 ')).toBe('sec-a.1');
  expect(normalizarEtiqueta('ejs-15')).toBe('ejs-15');
  expect(normalizarEtiqueta('prac-3')).toBe('prac-3');
  expect(normalizarEtiqueta('fig%2D5.3')).toBe('fig-5.3');
  expect(normalizarEtiqueta('sec-new-automatas.3')).toBe('sec-new-automatas.3');
  for (const malo of [null, undefined, 3, '', 'fig', 'fig-', 'fig-5.3.', 'fig-..', 'fig-5..3', 'fig 5.3', 'fig-5.3/x', 'fig-5.3?x', 'fig-5.3#y', 'otra-5.3',
    'fig_5.3', 'fíg-5.3', '%E0%A4%A', 'fig-%2F..%2F', `fig-${'1'.repeat(80)}`])
    expect(normalizarEtiqueta(malo), String(malo)).toBeNull();
});

test('etiquetas: cada figura, sección y ejercicio de refs.json lleva a su sitio del lector con su número de esta edición', async () => {
  const { resolverEtiqueta, P } = await modulos();
  let n = 0;
  for (const [k, r] of Object.entries(refs)) {
    if (!['fig', 'sec', 'subsec', 'ej'].includes(r.tipo)) continue;
    const d = resolverEtiqueta(k, refs, P);
    expect(d, k).not.toBeNull();
    // (an alias — an old label the alias files keep — has its object's part and number; the reader finds the object)
    expect(d!.parte, k).toBe(r.parte);
    expect(d!.num, k).toBe(r.num);
    expect(d!.codigo, k).toBe(`${r.tipo === 'fig' ? 'F' : r.tipo === 'ej' ? 'E' : 'S'} ${r.num}`);
    expect(d!.ruta.startsWith(`#/${r.parte}/`), k).toBe(true);
    // as printed and in another case
    expect(resolverEtiqueta(k.toUpperCase(), refs, P)?.ruta, k).toBe(d!.ruta);
    n++;
  }
  expect(n).toBeGreaterThan(2400);
  // permanent labels are not printed numbers (cap-15 is printed chapter 14)
  expect(resolverEtiqueta('fig-15.3', refs, P)).toMatchObject({ parte: 'cap15', num: refs['fig-15.3']!.num, codigo: `F ${refs['fig-15.3']!.num}` });
  // an alias of the book's alias files: the object that holds it now
  expect(resolverEtiqueta('sec-20.1', refs, P)).toMatchObject({ parte: 'cap10', num: '10.1', ruta: '#/cap10/sec-20.1', codigo: 'S 10.1' });
  // a provisional 4.0 id (renombrar41)
  expect(resolverEtiqueta('sec-new-maquinas.1', refs, P)).toMatchObject({ parte: 'cap56', label: 'sec-56.1' });
  // what this edition does not have
  for (const x of ['fig-99.9', 'sec-1.99', 'ej-0.999', 'ejs-99', 'ejs-z', 'prac-0', 'prac-13', 'prac-03', 'tab-99.1', 'fig 5.3'])
    expect(resolverEtiqueta(x, refs, P), x).toBeNull();
  expect(resolverEtiqueta('fig-5.3', null, P)).toBeNull();
});

test('etiquetas: ejs-<x> son los ejercicios de la parte cap-<x> o ap-<x> (no del número impreso); prac-<n> la práctica n', async () => {
  const { resolverEtiqueta, P } = await modulos();
  // cap-15 is printed chapter 14: its exercise block, at its first exercise
  expect(resolverEtiqueta('ejs-15', refs, P)).toMatchObject({ tipo: 'ejercicios', parte: 'cap15', num: '14', ruta: '#/cap15/ej-15.1', codigo: 'E 14' });
  expect(resolverEtiqueta('ejs-13', refs, P)).toMatchObject({ parte: 'cap13', ruta: '#/cap13/ej-13.1', codigo: 'E 13' });
  expect(resolverEtiqueta('ejs-55', refs, P)).toMatchObject({ parte: 'cap55', num: '31', codigo: 'E 31' });
  expect(resolverEtiqueta('ejs-K', refs, P)).toMatchObject({ label: 'ejs-K', parte: 'apK', ruta: '#/apK/ej-K.1', codigo: 'E K' });
  // every chapter or appendix with exercises: its first exercise in printed order
  for (const [k, r] of Object.entries(refs)) {
    if (r.tipo !== 'cap' && r.tipo !== 'ap') continue;
    const ejs = Object.entries(refs).filter(([, x]) => x.tipo === 'ej' && x.parte === r.parte);
    const d = resolverEtiqueta(`ejs-${k.replace(/^(cap|ap)-/, '')}`, refs, P);
    if (!ejs.length) {
      expect(d, k).toBeNull();
      continue;
    }
    expect(d?.parte, k).toBe(r.parte);
    const primero = decodeURIComponent(d!.ruta.split('/').pop()!);
    expect(refs[primero]?.tipo, k).toBe('ej');
    // (the lowest printed number: «13.2» before «13.10»)
    const menor = ejs.map(([, x]) => x.num).sort((a, b) => Number(a.split('.')[1]) - Number(b.split('.')[1]))[0];
    expect(refs[primero]!.num, k).toBe(menor);
  }
  for (const [sec, n] of Object.entries(P)) {
    expect(resolverEtiqueta(`prac-${n}`, refs, P)).toEqual({ label: `prac-${n}`, tipo: 'practica', parte: refs[sec]!.parte, num: String(n), ruta: `#/instrumentos/practica/${n}`, codigo: `P ${n}`, seccion: sec });
  }
  expect(Object.values(P).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
});

// ------------------------------------------------------------------ 2. short codes

test('códigos cortos: F, S, E (con y sin punto) y P, con los números de esta edición', async () => {
  const { leerCodigoCorto, resolverCodigo, resolverConsulta, P } = await modulos();
  expect(leerCodigoCorto('F 5.3')).toEqual({ letra: 'F', num: '5.3' });
  expect(leerCodigoCorto(' f5,3 ')).toEqual({ letra: 'F', num: '5.3' });
  expect(leerCodigoCorto('S 0.14.1')).toEqual({ letra: 'S', num: '0.14.1' });
  expect(leerCodigoCorto('s a.1')).toEqual({ letra: 'S', num: 'A.1' });
  expect(leerCodigoCorto('E 14')).toEqual({ letra: 'E', num: '14' });
  expect(leerCodigoCorto('E. 13.1')).toEqual({ letra: 'E', num: '13.1' });
  expect(leerCodigoCorto('e K')).toEqual({ letra: 'E', num: 'K' });
  expect(leerCodigoCorto('P 12')).toEqual({ letra: 'P', num: '12' });
  for (const no of ['F', 'F 5', 'S 12', 'P 0', 'P 1.2', 'E 1.2.3', 'X 5.3', 'F 5.3 diodo', 'diodo', '5.3', 'F 123.4', 'fuente 5.3', 'E 1.A.B'])
    expect(leerCodigoCorto(no), no).toBeNull();
  // the codes of the printed chapter 14 (part cap15): never the part's own number
  const f = Object.entries(refs).find(([, r]) => r.tipo === 'fig' && r.parte === 'cap15')!;
  expect(resolverCodigo({ letra: 'F', num: f[1].num }, refs, P)).toMatchObject({ parte: 'cap15', codigo: `F ${f[1].num}` });
  expect(resolverCodigo({ letra: 'E', num: '14' }, refs, P)).toMatchObject({ tipo: 'ejercicios', parte: 'cap15', ruta: '#/cap15/ej-15.1' });
  expect(resolverCodigo({ letra: 'E', num: 'K' }, refs, P)).toMatchObject({ parte: 'apK', codigo: 'E K' });
  expect(resolverCodigo({ letra: 'P', num: '3' }, refs, P)).toMatchObject({ ruta: '#/instrumentos/practica/3' });
  expect(resolverCodigo({ letra: 'F', num: '99.9' }, refs, P)).toBeNull();
  // a subsection is an «S» too
  const sub = Object.entries(refs).find(([, r]) => r.tipo === 'subsec')!;
  expect(resolverConsulta(`S ${sub[1].num}`, refs, P)).toMatchObject({ tipo: 'seccion', num: sub[1].num });
  // a label typed in the search
  expect(resolverConsulta('fig-15.3', refs, P)?.parte).toBe('cap15');
  expect(resolverConsulta('diodo zener', refs, P)).toBeNull();
});

test('códigos cortos: cada código que puede imprimir el libro lleva al mismo sitio que su etiqueta', async () => {
  const { resolverEtiqueta, resolverConsulta, P } = await modulos();
  const { tablaCodigos } = await import('../scripts/pagina-enlaces.mjs');
  const tabla = tablaCodigos(refs, P) as Record<string, string>;
  let n = 0;
  for (const [label, codigo] of Object.entries(tabla)) {
    const d = resolverEtiqueta(label, refs, P);
    expect(d?.codigo, label).toBe(codigo);
    const c = resolverConsulta(codigo, refs, P);
    expect(c?.codigo, codigo).toBe(codigo);
    // same place: the same part (the alias and its object share the anchor search of the reader)
    expect(c?.parte, codigo).toBe(d!.parte);
    if (d!.tipo === 'practica' || d!.tipo === 'ejercicios') expect(c?.ruta, codigo).toBe(d!.ruta);
    n++;
  }
  expect(n).toBeGreaterThan(2400);
});

// ------------------------------------------------------------------ 3. the deep link

test('enlace epa://abrir/<etiqueta>: su ruta #/abrir/<etiqueta>; inválido, #/abrir; epa://leccion sigue igual', async () => {
  const { leerEnlaceAbrir, rutaDeEnlace, rutaDeHashEnlace } = await import('../src/lib/enlaces.ts');
  expect(leerEnlaceAbrir('epa://abrir/fig-5.3')).toBe('fig-5.3');
  expect(leerEnlaceAbrir('EPA://ABRIR/SEC-A.1/')).toBe('sec-a.1');
  expect(rutaDeEnlace('epa://abrir/ejs-15')).toBe('#/abrir/ejs-15');
  expect(rutaDeEnlace('epa://abrir/prac-3')).toBe('#/abrir/prac-3');
  for (const malo of ['epa://abrir', 'epa://abrir/', 'epa://abrir/fig-5.3/x', 'epa://abrir/fig-5.3?x=1', 'epa://abrir/fig-5.3#/editor', 'epa://abrir/../sincronizacion',
    'epa://abrir/fig%2F..%2Feditor', 'epa://abrir/otra-1', `epa://abrir/fig-${'1'.repeat(130)}`]) {
    expect(leerEnlaceAbrir(malo), malo).toBeNull();
    expect(rutaDeEnlace(malo), malo).toBe('#/abrir');
  }
  expect(rutaDeHashEnlace('#epa://abrir/fig-5.3')).toBe('#/abrir/fig-5.3');
  expect(rutaDeHashEnlace('#epa%3A%2F%2Fabrir%2Ffig-5.3')).toBe('#/abrir/fig-5.3');
  // the routes of the app itself are not links
  expect(rutaDeHashEnlace('#/abrir/fig-5.3')).toBeNull();
  // 1.1's links unchanged
  expect(rutaDeEnlace('epa://leccion/cap01/sec-1.4', indice)).toBe('#/leccion/cap01/sec-1.4');
  expect(rutaDeEnlace('epa://abrirx/fig-5.3')).toBe('#/leccion');
});

// ------------------------------------------------------------------ 4. the web page

test('docs/a/index.html: al día con el contenido, autocontenida, en español y con la misma comprobación de etiquetas', async () => {
  const { tablaCodigos, bloqueTabla, conTabla, practicasDeMapa } = await import('../scripts/pagina-enlaces.mjs');
  const { normalizarEtiqueta, P } = await modulos();
  const html = readFileSync(path.join(WEB, '../docs/a/index.html'), 'utf8');
  expect(practicasDeMapa(readFileSync(path.join(WEB, 'src/componentes/instrumentos/practicas/mapa.ts'), 'utf8'))).toEqual(P);
  expect(conTabla(html, bloqueTabla(indice.edicion, tablaCodigos(refs, P)))).toBe(html);
  expect(html).toContain('<html lang="es">');
  // nothing from outside: no script or stylesheet file, no remote URL
  expect(html).not.toMatch(/<script[^>]+src=|<link\b|<img\b|<iframe\b|@import|url\(/i);
  expect(html.match(/https?:\/\/[^\s"'<]+/g) ?? []).toEqual(['https://metalaria.github.io/electronica-app/a/#']);
  expect(html).toContain("var url = 'epa://abrir/' + label;");
  // its label check, run as the page runs it
  const fuente = /function normalizar\(texto\) \{[\s\S]*?\n {2}\}\n/.exec(html)![0];
  const normalizar = new Function(`${fuente}; return normalizar;`)() as (t: string) => string | null;
  for (const t of ['fig-5.3', 'SEC-A.1', 'ejs-15', 'prac-3', 'fig%2D5.3', '', 'fig', 'fig-5.3.', 'fig 5.3', 'fig-5.3/x', 'otra-1', '%E0%A4%A', `fig-${'1'.repeat(80)}`])
    expect(normalizar(t), t).toBe(normalizarEtiqueta(t));
  // (the page also takes «#/fig-5.3»)
  expect(normalizar('/fig-5.3')).toBe('fig-5.3');
  expect(readFileSync(path.join(WEB, '../docs/.nojekyll'), 'utf8')).toBe('');
});

// ------------------------------------------------------------------ 5. errata notes and usage

test('«Esto está mal»: formato 3 exacto, nombre del fichero, notas dañadas descartadas', async () => {
  const { exportarErratas, erratasValidas, nombreFicheroErratas, limpiarCita, FORMATO_ERRATAS, MAX_ERRATAS } = await import('../src/lib/erratas.ts');
  const n = { id: 'a1', label: 'sec-5.8', numero: '5.8', cita: 'la tensión es 2,8 V', nota: 'Debería ser 2,88 V', fecha: '2026-11-28T10:00:00.000Z', dispositivo: 'Android (tableta)' };
  expect(exportarErratas([n], '4.1.0')).toEqual({ formato: 'epa-erratas-1', edicion: '4.1.0', notas: [{ label: 'sec-5.8', numero: '5.8', cita: 'la tensión es 2,8 V', nota: 'Debería ser 2,88 V', fecha: '2026-11-28T10:00:00.000Z', dispositivo: 'Android (tableta)' }] });
  expect(FORMATO_ERRATAS).toBe('epa-erratas-1');
  expect(Object.keys(exportarErratas([n], 'x').notas[0]!)).toEqual(['label', 'numero', 'cita', 'nota', 'fecha', 'dispositivo']);
  expect(nombreFicheroErratas(new Date(2026, 10, 3, 23, 59))).toBe('epa-erratas-2026-11-03.json');
  expect(limpiarCita('  una\n  cita \t larga ')).toBe('una cita larga');
  expect(erratasValidas([n, null, 3, { ...n, id: 7 }, { ...n, fecha: 'ayer' }, { ...n, label: '' }, { ...n, id: 'b', cita: 5 }])).toEqual([n, { ...n, id: 'b', cita: '' }]);
  expect(erratasValidas('x')).toEqual([]);
  expect(erratasValidas(Array.from({ length: MAX_ERRATAS + 3 }, (_, i) => ({ ...n, id: `i${i}` }))).length).toBe(MAX_ERRATAS);
});

test('«Uso de la app»: zonas, vistas y tiempo redondeado, informe en texto; datos dañados descartados', async () => {
  const u = await import('../src/lib/uso.ts');
  expect(u.zonaDeRuta('parte', '', { parte: 'cap05', label: 'sec-5.8' }, 'cap05')).toBe('s:sec-5.8');
  expect(u.zonaDeRuta('parte', '', { parte: 'cap04', label: 'sec-4.1' }, 'cap05')).toBeNull();
  expect(u.zonaDeRuta('parte', '', null, 'cap05')).toBeNull();
  expect(u.zonaDeRuta('simulador', 'protoboard/x', null, '')).toBe('h:protoboard');
  expect(u.zonaDeRuta('simulador', 'editor', null, '')).toBe('h:editor');
  expect(u.zonaDeRuta('simulador', 'cap42/fig-42.5', null, '')).toBe('h:simulador');
  expect(u.zonaDeRuta('abrir', '', null, '')).toBeNull();
  const d = u.usoValido(undefined, 1000);
  expect(d).toEqual({ desde: 1000, zonas: {} });
  u.sumarVista(d, 'h:simulador', 2000);
  u.sumarTiempo(d, 'h:simulador', 15_400, 3000);
  u.sumarTiempo(d, 'h:simulador', 600, 4000);
  u.sumarVista(d, 's:sec-5.8', 5000);
  u.sumarTiempo(d, 's:sec-5.8', 125_000, 6000);
  expect(u.paraGuardar(d)).toEqual({ desde: 1000, zonas: { 'h:simulador': { v: 1, s: 16, u: 4000 }, 's:sec-5.8': { v: 1, s: 125, u: 6000 } } });
  expect(u.duracion(29)).toBe('menos de 1 min');
  expect(u.duracion(125)).toBe('2 min');
  expect(u.duracion(3900)).toBe('1 h 05 min');
  const h = u.filasHerramientas(u.paraGuardar(d));
  expect(h[0]).toMatchObject({ zona: 'h:simulador', v: 1, s: 16 });
  expect(h.length).toBe(u.HERRAMIENTAS_USO.length);
  const s = u.filasSecciones(u.paraGuardar(d), (l) => (l === 'sec-5.8' ? '5.8 · Diodo Zener' : null));
  const texto = u.informeUso(u.paraGuardar(d), s, 900, 'Linux', 7000);
  expect(texto).toContain('- Simulador: 1 vez, menos de 1 min');
  expect(texto).toContain('Secciones del libro abiertas: 1 de 900.');
  expect(texto).toContain('- 5.8 · Diodo Zener: 1 vez, 2 min');
  expect(texto).toContain('Sin abrir: ');
  expect(u.usoValido({ desde: 5, zonas: { 'h:x': { v: 2, s: 3.4, u: 9 }, 'mal clave': { v: 1 }, 's:sec-1.1': 'no', 'h:y': { v: -3, s: 'z' } } }, 1)).toEqual({ desde: 5, zonas: { 'h:x': { v: 2, s: 3, u: 9 }, 'h:y': { v: 0, s: 0, u: 0 } } });
  // the least read never repeat the most read
  const muchas = Array.from({ length: 14 }, (_, i) => ({ zona: `s:${i}`, nombre: String(i), v: 1, s: 100 - i, u: 1 }));
  expect(u.menosLeidas(muchas).map((f) => f.nombre)).toEqual(['13', '12', '11', '10']);
});

test('erratas y uso: claves solo de este dispositivo (en el registro de esquemas, nunca en la sincronización ni en las copias)', async () => {
  const { ESQUEMAS } = await import('../src/lib/esquemas.ts');
  expect(ESQUEMAS['erratas-locales']).toBe(1);
  expect(ESQUEMAS['uso-local']).toBe(1);
  const registro = readFileSync(path.join(WEB, 'src/lib/sincronizacion/registro.svelte.ts'), 'utf8');
  for (const m of ['erratas-locales', 'uso-local', 'CLAVE_ERRATAS', 'CLAVE_USO']) expect(registro).not.toContain(m);
  expect(readFileSync(path.join(WEB, 'src/lib/erratas-locales.svelte.ts'), 'utf8')).toContain("export const CLAVE_ERRATAS = 'erratas-locales';");
  expect(readFileSync(path.join(WEB, 'src/lib/uso-local.svelte.ts'), 'utf8')).toContain("export const CLAVE_USO = 'uso-local';");
});

// ------------------------------------------------------------------ 6. Android

test('Android: gesto «Atrás» predictivo en <application>, una vez, idempotente; y el host «abrir» de los enlaces', async () => {
  const { conAtrasPredictivo } = await import('../scripts/android-atras.mjs');
  const { prepararManifiesto } = await import('../scripts/android-enlaces.mjs');
  const plantilla = readFileSync(path.join(WEB, 'tests/enlaces11/AndroidManifest.plantilla.xml'), 'utf8');
  const una = conAtrasPredictivo(plantilla);
  expect(conAtrasPredictivo(una)).toBe(una);
  const app = /<application\b[^>]*>/.exec(una)![0];
  expect(app).toContain('android:enableOnBackInvokedCallback="true"');
  expect(una.match(/enableOnBackInvokedCallback/g)?.length).toBe(1);
  // only that attribute added
  expect(una.replace('\n        android:enableOnBackInvokedCallback="true"', '')).toBe(plantilla);
  // a false one (a later template) is set to true
  const falso = plantilla.replace('<application', '<application android:enableOnBackInvokedCallback="false"');
  expect(conAtrasPredictivo(falso)).toContain('android:enableOnBackInvokedCallback="true"');
  expect(conAtrasPredictivo(falso).match(/enableOnBackInvokedCallback/g)?.length).toBe(1);
  expect(() => conAtrasPredictivo('<manifest></manifest>')).toThrow(/única <application>/);
  // together with the deep links (android-preparar runs both): both hosts, the back attribute kept
  const conf = JSON.parse(readFileSync(path.join(WEB, '../src-tauri/tauri.conf.json'), 'utf8')) as { plugins: { 'deep-link': { mobile: unknown[] } } };
  expect(conf.plugins['deep-link'].mobile).toEqual([
    { scheme: ['epa'], host: 'leccion', appLink: false },
    { scheme: ['epa'], host: 'abrir', appLink: false },
  ]);
  const todo = conAtrasPredictivo(prepararManifiesto(plantilla, conf.plugins['deep-link']));
  const actividad = /<activity\b[\s\S]*?<\/activity>/.exec(todo)![0];
  expect(actividad).toContain('<data android:host="leccion" />');
  expect(actividad).toContain('<data android:host="abrir" />');
  expect((todo.match(/<intent-filter/g) ?? []).length).toBe(3);
  expect(prepararManifiesto(todo, conf.plugins['deep-link'])).toBe(todo);
  expect(readFileSync(path.join(WEB, 'scripts/android-preparar.mjs'), 'utf8')).toContain('prepararAtrasAndroid(androidDir)');
});
