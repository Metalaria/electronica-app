// 4.1 (app41-temario) in Node:
//   - the complete syllabus (owner's point 11): contenido/clases41_temario.py is the twin of cursos.ts; the compiler
//     (contenido/clases40.py) checks and publishes the chapter classes (libro/clases41/), up to date and idempotent,
//     with the 4.0 checks (citations, numbers against the text, the Python/TS twins of every derivation) and the
//     syllabus's own (the file names a part of a course, `parte:` not `curso:`, destinations of another class); the
//     routes (the 4.0 links unchanged, no collision between course ids, parts and the new pages), the course page's
//     order, the projection's messages with a part as the class key;
//   - the printed pieces (point 9): the notes of every class and the sheets with their solutions apart, as PDFs built
//     with the app's code and fonts and read back with pdf.js: text, no character without a glyph, the book's figures
//     drawn, the solutions only in the solutions, the same bytes for the same class;
//   - the spaced review of the misconceptions (point 10): the calendar (1, 3, 7, 14 days; four right answers master;
//     a failure or a new showing starts over), the merge of the new store, the questions of each misconception;
//   - the lab notebook (point 7): its entries, their merge, the results from before 4.1, the lab report as a PDF;
//   - the two new stores in the data schema and the synchronisation, the format unchanged.
//   EPA_SIN_SERVIDOR=1 PLAYWRIGHT_BROWSERS_PATH=… npx playwright test tests/clases41-unidad.spec.ts --project=escritorio
//   EPA_PDF_SALIDA=<folder> also writes the PDFs there (to look at them).
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { CURSOS } from '../src/lib/aprendizaje/cursos.ts';
import { comprobarPaso, revisarPaso } from '../src/lib/clases40/simbolico.ts';
import { leerRutaClase, rutaDeDonde, hrefTemario } from '../src/lib/clases40/ruta.ts';
import { mensajeValido, estadoInicial } from '../src/lib/clases40/proyeccion.ts';
import type { Bloque40, CursoClases40, IndiceClases40, IndiceTemario41, TarjetaDeduccion } from '../src/lib/clases40/tipos.ts';
import { avanceTemario, clasesDelCurso, esClaveDeCapitulo, estadoClase } from '../src/lib/clases41/temario.ts';
import { documentoImpreso, dondeEnLibro, impresosDe, nombreImpreso, type TipoImpreso } from '../src/lib/clases41/impresos.ts';
import {
  ACIERTOS_PARA_DOMINAR,
  anotarRespuesta,
  calendarioRepaso,
  diaLocal,
  erroresRepasables,
  inicioDia,
  itemRepasoValido,
  ordenOpciones,
  pendienteHoy,
  preguntaDeRonda,
  preguntasDeError,
  unirItemRepaso,
  type ItemRepaso,
} from '../src/lib/clases41/repaso.ts';
import { MAXIMO_POR_TARJETA, documentoCuaderno, entradaCuadernoValida, entradaDeResultado, idEntradaCuaderno, planAnotar, resultadosSinEntrada, unirEntradaCuaderno, valorConU, type EntradaCuadernoClase } from '../src/lib/clases41/cuaderno.ts';
import { referenciasDiseno, referenciasEscalera, rotuloLegible, situarEnBanda, textoBanda } from '../src/lib/clases41/referencias.ts';
import { generarPdf } from '../src/lib/docente/pdf/maquetar.ts';
import { notaVeredicto, textoMaxPartes } from '../src/lib/clases40/widgets/diseno.ts';
import { recursosNode } from './docente10/libro-node';
import { leerPdf, plano } from './docente10/leer-pdf';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.join(AQUI, '..');
const RAIZ = path.join(WEB, '..');
const CONTENIDO = path.join(RAIZ, 'contenido');
const LIBRO = path.join(WEB, 'public', 'libro');
const SALIDA41 = path.join(LIBRO, 'clases41');
const leer = (p: string) => readFileSync(p, 'utf8');
const json = <T>(p: string) => JSON.parse(leer(p)) as T;
const ind40 = () => json<IndiceClases40>(path.join(LIBRO, 'clases40', 'indice.json'));
const ind41 = () => json<IndiceTemario41>(path.join(SALIDA41, 'indice.json'));
const capitulos = (): CursoClases40[] => Object.keys(ind41().clases).map((p) => json<CursoClases40>(path.join(SALIDA41, `${p}.json`)));
const cursos40 = (): CursoClases40[] => Object.keys(ind40().cursos).map((c) => json<CursoClases40>(path.join(LIBRO, 'clases40', `${c}.json`)));
const python = (args: string[]) => spawnSync('python3', [path.join(CONTENIDO, 'clases40.py'), ...args], { encoding: 'utf8' });
const PDF = process.env.EPA_PDF_SALIDA;

test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'en Node: una vez'));

// ------------------------------------------------------------------ the syllabus and its compiler

test('el temario: la tabla de Python es la de cursos.ts, sin colisión entre cursos y partes', () => {
  const r = spawnSync('python3', ['-c', 'import json,sys; sys.path.insert(0, sys.argv[1]); import clases41_temario as t; print(json.dumps(t.TEMARIO))', CONTENIDO], { encoding: 'utf8' });
  expect(r.status, r.stderr).toBe(0);
  expect(JSON.parse(r.stdout)).toEqual(Object.fromEntries(CURSOS.map((c) => [c.id, c.partes])));
  const partes = new Set(CURSOS.flatMap((c) => c.partes));
  for (const c of CURSOS) expect(partes.has(c.id), c.id).toBe(false);
  // (the new pages of the classes take the place of a class key: no course or part may be called so)
  for (const p of ['repaso', 'cuaderno', 'temario']) expect(partes.has(p) || CURSOS.some((c) => c.id === p), p).toBe(false);
  // (and no 4.0 block is called «temario», which is now a page of a class)
  for (const c of cursos40()) for (const b of c.clase.bloques) expect(b.id, `${c.curso}/${b.id}`).not.toBe('temario');
  expect(esClaveDeCapitulo('cap01')).toBe(true);
  expect(esClaveDeCapitulo('apK')).toBe(true);
  expect(esClaveDeCapitulo('consola-nes')).toBe(true);
  expect(esClaveDeCapitulo('fundamentos')).toBe(false);
  expect(esClaveDeCapitulo('cap14')).toBe(false);
});

test('el compilador del temario: lo publicado está al día, es idempotente y la 4.0 no cambia', () => {
  const r = python(['--comprobar']);
  expect(r.status, r.stdout + r.stderr).toBe(0);
  expect(r.stdout).toMatch(/11 curso\(s\) correctos y \d+ clase\(s\) del temario/);
  // (the rule stays 0 warnings; app41-motor4: the warnings of a «reaparece» to a class of the syllabus not yet written
  // are told apart from the rest, with the classes pending, so the failure says what to do)
  const avisos = r.stdout.split('\n').filter((l) => l.startsWith('aviso: '));
  const pendientes = avisos.filter((l) => /aún no tiene clase \(clase del temario por escribir\)$/.test(l));
  const otros = avisos.filter((l) => !pendientes.includes(l));
  expect(otros, `avisos del compilador (python3 contenido/clases40.py --comprobar):\n${otros.join('\n')}`).toEqual([]);
  const clases = [...new Set(pendientes.map((l) => /«([^»]+)» aún no tiene clase/.exec(l)![1]))].sort();
  expect(
    pendientes,
    `${pendientes.length} aviso(s) por «reaparece» a clases del temario que aún no están escritas (${clases.join(', ')}): la regla es 0 avisos. Desaparecen al escribir esas clases; mientras, quite esos «reaparece» o escriba la clase:\n${pendientes.join('\n')}`,
  ).toEqual([]);
  const t40 = mkdtempSync(path.join(tmpdir(), 'clases40-'));
  const t41 = mkdtempSync(path.join(tmpdir(), 'clases41-'));
  try {
    const w = python(['--salida', t40, '--salida41', t41]);
    expect(w.status, w.stdout + w.stderr).toBe(0);
    for (const f of readdirSync(t41)) expect(leer(path.join(t41, f)), `${f} al día (python3 contenido/clases40.py)`).toBe(leer(path.join(SALIDA41, f)));
    for (const f of readdirSync(t40)) expect(leer(path.join(t40, f)), `clases40/${f}`).toBe(leer(path.join(LIBRO, 'clases40', f)));
    expect(python(['--salida', t40, '--salida41', t41]).stdout).toMatch(/sin cambios/);
    // (with another output for the courses and none for the syllabus — the 4.0 tests —, the syllabus is not written)
    expect(python(['--salida', t40]).stdout).toMatch(/el temario se ha comprobado pero no se escribe|sin cambios/);
  } finally {
    rmSync(t40, { recursive: true, force: true });
    rmSync(t41, { recursive: true, force: true });
  }
});

test('el compilador del temario: rechaza un fichero que no es del temario, «curso:», una cita, un número y un destino', () => {
  const tmp = mkdtempSync(path.join(tmpdir(), 'clases41-mal-'));
  try {
    cpSync(path.join(CONTENIDO, 'clases41'), tmp, { recursive: true });
    writeFileSync(path.join(tmp, 'cap14.errores.yaml'), 'parte: cap14\nestado: borrador\nerrores: []\n');
    const p = path.join(tmp, 'cap01.yaml');
    let s = leer(p);
    const cambiar = (a: string, b: string) => {
      expect(s.includes(a), a).toBe(true);
      s = s.replace(a, b);
    };
    cambiar('parte: cap01\nid: fuente-real', 'curso: fundamentos\nparte: cap01\nid: fuente-real');
    cambiar('"Una pila agotada puede marcar 1,5 V sin carga"', '"Una pila agotada puede marcar 1,6 V sin carga"');
    cambiar('titulo: "Antes de calcular: la pila con los bornes unidos"', 'titulo: "Antes de calcular la corriente 37,5 veces"');
    writeFileSync(p, s);
    const e = path.join(tmp, 'cap01.errores.yaml');
    writeFileSync(e, leer(e).replace('clase:cap01/pila-vacio', 'clase:cap01/no-existe'));
    const r = python(['--comprobar', '--fuentes41', tmp]);
    expect(r.status).toBe(1);
    const o = r.stdout;
    expect(o).toMatch(/cap14\.errores\.yaml: \(raíz\): «cap14» no es una parte del temario/);
    expect(o).toMatch(/cap01\.yaml: curso: un fichero del temario dice «parte: cap01», no «curso»/);
    expect(o).toMatch(/libro\.cap01#197: el bloque no contiene «Una pila agotada puede marcar 1,6 V sin carga»/);
    expect(o).toMatch(/el número 37,5 no está en los bloques del libro citados ni lo da el modelo/);
    expect(o).toMatch(/«no-existe» no está en la clase de cap01/);
    expect(o).toMatch(/no se escribe nada/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('4.1 (app41-motor4): un nombre de pieza no es una cifra; material, enunciado del simulacro y texto del proyecto citan el libro', () => {
  // (the rule of numbers: «TO-220», «SOT-23», «RS-485» — a hyphen after letters — and the part numbers are names)
  const n = spawnSync('python3', ['-c', 'import json,sys; sys.path.insert(0, sys.argv[1]); import clases40 as c; print(json.dumps([v for _, v, _ in c.numeros_de(sys.argv[2])]))', CONTENIDO, 'Un regulador en TO-220, un SOT-23, el RS-485, el BC547B, el 1N4148, el LM317, el ATmega328P, el 74HCT04, R-2R y 220 Ω; de 3-5 V, −12 V'], { encoding: 'utf8' });
  expect(n.status, n.stderr).toBe(0);
  // (a range of digits keeps both ends, «3-5 V», as before; a minus sign is a sign)
  expect(JSON.parse(n.stdout)).toEqual([220, 3, 5, -12]);
  const tmp = mkdtempSync(path.join(tmpdir(), 'clases41-citas-'));
  try {
    cpSync(path.join(CONTENIDO, 'clases41'), tmp, { recursive: true });
    const cambiar = (f: string, a: string, b: string) => {
      const p = path.join(tmp, f);
      const s = leer(p);
      expect(s.includes(a), `${f}: ${a}`).toBe(true);
      writeFileSync(p, s.replace(a, b));
    };
    const cita = '"cap01#197": "Una pila agotada puede marcar 1,5 V sin carga"';
    // (0,9 V is written in cap01#197 and is no value of the models: only a citation lets these texts say it)
    const texto = 'Un regulador en TO-220, un 1N4148 y una pila que marque 0,9 V.';
    cambiar('cap01.yaml', 'material: "El generador del FNIRSI en continua, la resistencia de 1 kΩ del inventario y el Brymen en tensión continua."', `material: "${texto}"`);
    cambiar('cap01.examen.yaml', 'libro:\n', `libro:\n  ${cita}\n`);
    cambiar('cap01.examen.yaml', 'enunciado: "El autor midió', `enunciado: "${texto} El autor midió`);
    cambiar('cap01.proyecto.yaml', 'libro:\n', `libro:\n  ${cita}\n`);
    cambiar('cap01.proyecto.yaml', 'texto: "Las dos fuentes del banco,', `texto: "${texto} Las dos fuentes del banco,`);
    const errores01 = () => python(['--comprobar', '--fuentes41', tmp]).stdout.split('\n').filter((l) => /^error: cap01[.]/.test(l));
    // as strings: only the model's numbers — 0,9 is refused in the three, and «TO-220», «1N4148» are not numbers
    const antes = errores01();
    expect(antes).toEqual([
      'error: cap01.yaml: material: el número 0,9 no está en los bloques del libro citados ni lo da el modelo (añada un «comprobar» o cite el bloque)',
      'error: cap01.examen.yaml: enunciado: el número 0,9 no está en los bloques del libro citados ni lo da el modelo (añada un «comprobar» o cite el bloque)',
      'error: cap01.proyecto.yaml: texto: el número 0,9 no está en los bloques del libro citados ni lo da el modelo (añada un «comprobar» o cite el bloque)',
    ]);
    // as { texto, libro }: the cited block gives the number, as for any element
    cambiar('cap01.yaml', `material: "${texto}"`, `material: { texto: "${texto}", libro: ["cap01#197"] }`);
    cambiar('cap01.examen.yaml', `enunciado: "${texto} El autor midió`, `enunciado:\n  libro: ["cap01#197"]\n  texto: "${texto} El autor midió`);
    cambiar('cap01.proyecto.yaml', `texto: "${texto} Las dos fuentes del banco,`, `texto:\n  libro: ["cap01#197"]\n  texto: "${texto} Las dos fuentes del banco,`);
    expect(errores01()).toEqual([]);
    // (a key that is not «texto» or «libro» is refused)
    cambiar('cap01.yaml', 'libro: ["cap01#197"] }', 'libro: ["cap01#197"], figura: "cap01#197" }');
    expect(errores01()).toEqual(['error: cap01.yaml: material: clave desconocida «figura»']);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('la clase del capítulo 1: final, del curso de fundamentos, con sus partes y solo citas del libro', () => {
  const ids = Object.keys(ind41().clases);
  expect(ids).toContain('cap01');
  const d = capitulos().find((c) => c.curso === 'cap01')!;
  expect(d).toMatchObject({ tipo: 'capitulo', parte: 'cap01', cursos: ['fundamentos'], estado: 'final', nombreCurso: 'Capítulo 1 · Fundamentos de Electricidad y Teoría de Circuitos' });
  expect(d.clase.bloques.map((b) => b.id)).toEqual(['modelo', 'con-carga', 'lo-que-engana', 'cierre']);
  expect(Object.keys(d.libro).every((k) => /^(cap\d\d|ap[A-Z])#\d+$/.test(k))).toBe(true);
  expect(d.errores?.errores.map((e) => e.id)).toEqual(['ohm-cualquiera', 'paralelo-supera-menor', 'vacio-dice-estado', 'maxima-transferencia', 'superposicion-potencias', 'divisor-corriente-propia']);
  expect(d.diagnostico?.preguntas).toHaveLength(7);
  expect(d.examen?.partes).toHaveLength(6);
  expect(d.proyecto?.etapas.map((e) => e.id)).toEqual(['etapa-vacio', 'etapa-1k', 'etapa-recta', 'etapa-potencia', 'etapa-pila', 'etapa-ficha']);
  expect(ind41().cursos.fundamentos).toEqual(['cap00', 'cap01', 'cap02', 'cap03', 'cap04', 'cap05', 'cap06']);
  // (the index lists each class with its courses, and each course's classes in its order)
  for (const [p, x] of Object.entries(ind41().clases)) expect(x.cursos).toEqual(CURSOS.filter((c) => c.partes.includes(p)).map((c) => c.id));
});

test('cada deducción del temario: la app vuelve a comprobar cada paso, su esperada y sus errores típicos (gemelos Python/TS)', () => {
  let pasos = 0;
  for (const c of capitulos()) {
    for (const b of c.clase.bloques) {
      if (b.id === 'cierre') continue;
      for (const t of (b as Bloque40).tarjetas) {
        if (t.tipo !== 'deduccion') continue;
        const ded = t as TarjetaDeduccion;
        for (const p of ded.pasos) {
          if (!p.esperada) continue;
          pasos++;
          const paso = { id: p.id, pide: p.pide, unidad: p.unidad, esperada: p.esperada, equivalentes: p.equivalentes, muestra: p.muestra, errores: p.errores, limite: p.limite, relaciones: p.relaciones };
          expect(revisarPaso(paso, ded.variables), `${c.curso}/${t.id}/${p.id}`).toEqual([]);
          expect(comprobarPaso(p.esperada, paso, ded.variables).tipo).toBe('bien');
          for (const q of p.equivalentes ?? []) expect(comprobarPaso(q, paso, ded.variables).tipo).toBe('bien');
          for (const e of p.errores ?? []) expect(comprobarPaso(e.expr, paso, ded.variables).tipo, e.expr).toBe('tipico');
        }
      }
    }
  }
  expect(pasos).toBeGreaterThan(0);
  // (chapter 1's step accepts the difference written the other way round and names the load's resistance)
  const d = capitulos().find((c) => c.curso === 'cap01')!;
  const ded = (d.clase.bloques[0] as Bloque40).tarjetas.find((t) => t.id === 'deduccion-dos-lecturas') as TarjetaDeduccion;
  const p = ded.pasos.find((x) => x.id === 'paso-rint')!;
  const paso = { id: p.id, pide: p.pide, unidad: p.unidad, esperada: p.esperada!, equivalentes: p.equivalentes, errores: p.errores, relaciones: p.relaciones };
  expect(comprobarPaso('(V_2 - V_1)/(I_1 - I_2)', paso, ded.variables).tipo).toBe('bien');
  expect(comprobarPaso('V_1/I_1', paso, ded.variables).tipo).toBe('tipico');
});

// ------------------------------------------------------------------ routes, the course page, the projection

test('las rutas: las de la 4.0 siguen igual, una clase de capítulo usa su parte, y las páginas nuevas', () => {
  expect(leerRutaClase('analogica')).toMatchObject({ pagina: 'mapa', curso: 'analogica' });
  expect(leerRutaClase('analogica/pequena-senal/2')).toEqual({ pagina: 'bloque', curso: 'analogica', bloque: 'pequena-senal', n: 2 });
  expect(leerRutaClase('analogica/proyeccion/aula').pagina).toBe('aula');
  expect(leerRutaClase('cap01')).toMatchObject({ pagina: 'mapa', curso: 'cap01' });
  expect(leerRutaClase('cap01/modelo/1')).toEqual({ pagina: 'bloque', curso: 'cap01', bloque: 'modelo', n: 1 });
  expect(leerRutaClase('apK/examen')).toMatchObject({ pagina: 'examen', curso: 'apK' });
  expect(leerRutaClase('consola-nes/proyeccion/aula')).toMatchObject({ pagina: 'aula', curso: 'consola-nes' });
  expect(leerRutaClase('fundamentos/temario')).toMatchObject({ pagina: 'temario', curso: 'fundamentos' });
  expect(leerRutaClase('repaso')).toMatchObject({ pagina: 'repaso', curso: '' });
  expect(leerRutaClase('cuaderno')).toMatchObject({ pagina: 'cuaderno', curso: '' });
  expect(hrefTemario('senales')).toBe('#/clases/senales/temario');
  expect(rutaDeDonde('clase:cap01/pila-vacio', () => 'lo-que-engana', () => null)).toBe('#/clases/cap01/lo-que-engana');
  expect(rutaDeDonde('examen:cap01/examen-bornes', () => null, () => null)).toBe('#/clases/cap01/examen');
  // the projection's messages take a part as the class key, and still refuse anything else
  for (const c of ['analogica', 'cap01', 'apK', 'consola-nes']) {
    expect(mensajeValido({ tipo: 'hola', curso: c }), c).toBe(true);
    expect(mensajeValido({ tipo: 'estado', estado: estadoInicial(c, 'claro') }), c).toBe(true);
  }
  for (const c of ['a/b', '', 'x'.repeat(41), '<x>']) expect(mensajeValido({ tipo: 'hola', curso: c }), c).toBe(false);
});

test('la página del curso: la clase del curso arriba y luego una por capítulo en el orden de cursos.ts, con su avance', () => {
  const l = clasesDelCurso('fundamentos', ind40(), ind41());
  expect(l.map((x) => x.clave)).toEqual(['fundamentos', 'cap00', 'cap01', 'cap02', 'cap03', 'cap04', 'cap05', 'cap06']);
  expect(l[0]).toMatchObject({ tipo: 'curso', titulo: 'El divisor de tensión con carga: de Ohm a Thévenin' });
  expect(l[2]).toMatchObject({ tipo: 'capitulo', parte: 'cap01', titulo: 'La fuente real: el generador del FNIRSI como Thévenin', estado: 'final' });
  // (4.1, clases41-Y: the eleven consoles have their class too, so every part of the syllabus is written; a part
  // without its class, «Su clase aún no está escrita», is the index without it: no index, no titles)
  expect(clasesDelCurso('consolas', ind40(), ind41()).find((x) => x.clave === 'consola-saturn')!.titulo).toBe('El sonido con su propia CPU y los relojes que cambian de modo');
  expect(clasesDelCurso('consolas', ind40(), ind41()).filter((x) => !x.titulo)).toEqual([]);
  expect(clasesDelCurso('consolas', null, null).filter((x) => x.tipo === 'capitulo' && x.titulo)).toEqual([]);
  // (a chapter in two courses is ONE class, listed by both, which say where else)
  const s = clasesDelCurso('senales', ind40(), ind41()).find((x) => x.clave === 'cap52')!;
  const p = clasesDelCurso('proyectos', ind40(), ind41()).find((x) => x.clave === 'cap52')!;
  expect(s.otrosCursos).toEqual(['proyectos']);
  expect(p.otrosCursos).toEqual(['senales']);
  // (the digital and workshop courses: appendix K, the instruments and appendix L have a place too)
  expect(clasesDelCurso('digital', null, null).at(-1)!.clave).toBe('apK');
  expect(clasesDelCurso('taller', null, null).slice(-3).map((x) => x.clave)).toEqual(['brymen', 'fnirsi', 'apL']);
  expect(clasesDelCurso('consolas', null, null)).toHaveLength(12);
  // progress from the store «clases» (the 4.0 items are read as they are)
  const items = { fundamentos: { t: 1, iniciada: 1, completada: 2 }, cap01: { t: 1, iniciada: 1 }, 'cap01/deduccion-bornes': { t: 1, hecho: 1 } };
  expect(estadoClase(items, 'fundamentos').estado).toBe('hecha');
  expect(estadoClase(items, 'cap01')).toEqual({ estado: 'empezada', tarjetas: 1 });
  expect(estadoClase(items, 'cap02').estado).toBe('sin-empezar');
  expect(avanceTemario(items, l)).toEqual({ hechas: 1, escritas: 8, total: 8 });
});

// ------------------------------------------------------------------ the printed pieces

async function pdfDe(d: CursoClases40, tipo: TipoImpreso) {
  const doc = documentoImpreso(d, tipo, { fecha: Date.UTC(2026, 11, 11) });
  const r = await generarPdf(doc, recursosNode);
  if (PDF) {
    mkdirSync(PDF, { recursive: true });
    writeFileSync(path.join(PDF, `${d.curso}-${nombreImpreso(d, tipo)}`), r.bytes);
  }
  return { r, leido: await leerPdf(r.bytes) };
}

test('los impresos de la clase del capítulo 1: apuntes, hojas y soluciones aparte, con las figuras del libro', async () => {
  test.setTimeout(120_000);
  const d = capitulos().find((c) => c.curso === 'cap01')!;
  expect(impresosDe(d)).toEqual(['apuntes', 'examen', 'examen-soluciones', 'diagnostico', 'diagnostico-soluciones', 'proyecto', 'proyecto-soluciones']);
  expect(nombreImpreso(d, 'examen-soluciones')).toBe('La fuente real el generador del FNIRSI como Thévenin — soluciones del simulacro.pdf');
  const t: Record<string, string> = {};
  for (const tipo of impresosDe(d)) {
    const { r, leido } = await pdfDe(d, tipo);
    expect(r.faltan, tipo).toEqual([]);
    expect(r.graficos.fallidos, tipo).toEqual([]);
    expect(leido.fuentes.every((f) => f.incrustada), tipo).toBe(true);
    t[tipo] = plano(leido.texto.join(' '));
  }
  // the notes: the class, its values worked out, its figure, the answers and the misconceptions
  expect(t.apuntes).toContain('La fuente real: el generador del FNIRSI como Thévenin');
  expect(t.apuntes).toContain('Bloque 1 · Ninguna fuente es ideal');
  expect(t.apuntes).toContain('Figura 1.11');
  expect(t.apuntes).toMatch(/Divisor entre la carga y Rint: VL = V0·RL\/\(RL \+ Rint\) = 2,375 ?V/);
  expect(t.apuntes).toContain('Ejercicios del capítulo 1');
  expect(t.apuntes).toContain('Respuesta: b)');
  expect(t.apuntes).toContain('Cree que el vacío dice el estado');
  expect(t.apuntes).not.toContain('Borrador: contenido provisional.');
  expect(t.apuntes).toContain('En el libro: sección 1.10');
  // the sheets hold no solution; the solutions hold them, the rubric and the results
  expect(t.examen).toContain('La resistencia interna con las dos lecturas');
  expect(t.examen).toContain('Nombre');
  expect(t.examen).not.toContain('52,0 Ω');
  expect(t.examen).not.toContain('Rúbrica');
  expect(t['examen-soluciones']).toContain('R = (2,4652 − 2,4072) V/(1,7746 − 0,6582) mA = 52,0 Ω.');
  expect(t['examen-soluciones']).toContain('Rúbrica');
  expect(t['examen-soluciones']).toMatch(/Resultado: 5,2 ?% \(vale dentro del 4 %\)/);
  expect(t.diagnostico).toContain('( ) a)');
  expect(t.diagnostico).not.toContain('Respuesta:');
  expect(t['diagnostico-soluciones']).toContain('Respuesta: b)');
  expect(t['diagnostico-soluciones']).toMatch(/El modelo da: 1,80 ?A/);
  // the same class gives the same bytes
  const a = await generarPdf(documentoImpreso(d, 'apuntes', { fecha: Date.UTC(2026, 11, 11) }), recursosNode);
  const b = await generarPdf(documentoImpreso(d, 'apuntes', { fecha: Date.UTC(2026, 11, 11) }), recursosNode);
  expect(Buffer.from(a.bytes).equals(Buffer.from(b.bytes))).toBe(true);
});

test('4.1 (app41-motor4): «En el libro» de los impresos dice cada sitio con el número impreso del libro, como la app', async () => {
  test.setTimeout(120_000);
  const partes = new Map<string, { tipo: string; num: string | null; bloques: { t: string; num?: string }[] }>();
  const parte = (p: string) => {
    if (!partes.has(p)) partes.set(p, json(path.join(LIBRO, 'partes', `${p}.json`)));
    return partes.get(p)!;
  };
  // (independently of the compiler: a numbered figure or table itself; the exercises; the numbered section (h2) the
  // block is under; before the first section, the part — «apéndice O», «capítulo 48»)
  const esperado = (clave: string): string => {
    const [p, k] = clave.split('#');
    const d = parte(p!);
    const n = Number(k);
    const b = d.bloques[n]!;
    const nombre = `${d.tipo === 'apendice' ? 'apéndice' : 'capítulo'} ${d.num}`;
    if ((b.t === 'figura' || b.t === 'tabla') && b.num) return `${b.t} ${b.num}`;
    if (b.t === 'ejercicios') return `los ejercicios del ${nombre}`;
    for (let i = n; i >= 0; i--) if (d.bloques[i]!.t === 'h2' && d.bloques[i]!.num) return `sección ${d.bloques[i]!.num}`;
    return nombre;
  };
  const cap01 = capitulos().find((c) => c.curso === 'cap01')!;
  // (the owner's findings: the appendix's introduction, the paragraphs of section 48.13 after its table)
  expect(dondeEnLibro(cap01, 'apO#1')).toBe('apéndice O');
  for (const k of ['cap47#451', 'cap47#455', 'cap47#458']) expect(dondeEnLibro(cap01, k), k).toBe('sección 48.13');
  let n = 0;
  for (const d of [...cursos40(), ...capitulos()]) {
    for (const k of Object.keys(d.libro)) {
      const x = dondeEnLibro(d, k);
      expect(x, `${d.curso}: ${k}`).toBe(esperado(k));
      expect(x, `${d.curso}: ${k}`).toMatch(/^(sección|figura|tabla|apéndice|capítulo|los ejercicios del (capítulo|apéndice)) [0-9A-Z]+(\.[0-9]+)*$/);
      n++;
    }
  }
  expect(n).toBeGreaterThan(1000);
  // (and in the PDF of the notes: never a label nor «junto a», and the appendix by its letter)
  const { leido } = await pdfDe(cap01, 'apuntes');
  const t = plano(leido.texto.join(' '));
  expect(t).not.toMatch(/junto a la|new-47|En el libro: apO|; apO/);
  expect(t).toContain('En el libro: apéndice O; sección O.2; sección D.4; sección 48.13.');
});

test('los impresos de las once clases de curso: cada documento sale sin caracteres perdidos ni figuras fallidas', async () => {
  test.setTimeout(600_000);
  let n = 0;
  for (const d of cursos40()) {
    expect(impresosDe(d), d.curso).toEqual(['apuntes', 'examen', 'examen-soluciones', 'diagnostico', 'diagnostico-soluciones', 'proyecto', 'proyecto-soluciones']);
    for (const tipo of impresosDe(d)) {
      const { r, leido } = await pdfDe(d, tipo);
      expect(r.faltan, `${d.curso} ${tipo}`).toEqual([]);
      expect(r.graficos.fallidos, `${d.curso} ${tipo}`).toEqual([]);
      expect(r.paginas).toBeGreaterThan(0);
      const txt = plano(leido.texto.join(' '));
      if (tipo === 'proyecto') for (const e of d.proyecto!.etapas) expect(txt, `${d.curso}: ${e.id}`).toContain(`Etapa ${d.proyecto!.etapas.indexOf(e) + 1}`);
      if (tipo === 'examen') expect(txt).not.toContain('Rúbrica');
      n++;
    }
  }
  expect(n).toBe(77);
});

// ------------------------------------------------------------------ the spaced review

test('el repaso espaciado: al día siguiente, 3, 7 y 14 días tras cada acierto; cuatro aciertos dominan; un fallo o volver a cometerlo empieza de nuevo', () => {
  const t0 = new Date(2026, 11, 1, 10, 0).getTime();
  const dia = (k: number, h = 12) => new Date(2026, 11, 1 + k, h, 0).getTime();
  const d0 = diaLocal(t0);
  const err = [{ o: 'clase:cap01/pila-vacio', t: t0 }];
  let s = calendarioRepaso(err, [])!;
  expect(s).toMatchObject({ aciertos: 0, proximo: d0 + 1, dominado: false });
  expect(pendienteHoy(s, d0)).toBe(false);
  expect(pendienteHoy(s, d0 + 1)).toBe(true);
  const r = [{ t: dia(1), bien: true, p: 'clase:pila-vacio' }];
  s = calendarioRepaso(err, r)!;
  expect(s).toMatchObject({ aciertos: 1, proximo: d0 + 1 + 3 });
  r.push({ t: dia(4), bien: true, p: 'diagnostico:diag-vacio' });
  expect(calendarioRepaso(err, r)!.proximo).toBe(d0 + 4 + 7);
  r.push({ t: dia(11), bien: true, p: 'clase:pila-vacio' });
  expect(calendarioRepaso(err, r)!.proximo).toBe(d0 + 11 + 14);
  r.push({ t: dia(25), bien: true, p: 'diagnostico:diag-vacio' });
  s = calendarioRepaso(err, r)!;
  expect(s.aciertos).toBe(ACIERTOS_PARA_DOMINAR);
  expect(s.dominado).toBe(true);
  expect(pendienteHoy(s, d0 + 400)).toBe(false);
  // a failure starts over (due the next day)
  const r2 = [...r.slice(0, 2), { t: dia(11), bien: false, p: 'clase:pila-vacio' }];
  expect(calendarioRepaso(err, r2)).toMatchObject({ aciertos: 0, proximo: d0 + 12, dominado: false });
  // shown again in a class after being mastered: back to the start
  s = calendarioRepaso([...err, { o: 'clase:cap01/pila-vacio', t: dia(40) }], r)!;
  expect(s).toMatchObject({ aciertos: 0, dominado: false, proximo: d0 + 41 });
  // never shown: nothing to review
  expect(calendarioRepaso([], r)).toBeNull();
  expect(inicioDia(d0)).toBe(new Date(2026, 11, 1).getTime());
});

test('el repaso espaciado: el almacén nuevo solo une respuestas (conmutativo, asociativo e idempotente) y cada error tiene sus preguntas', () => {
  const R = (t: number, bien: boolean, p = 'q') => ({ t, bien, p });
  const a: ItemRepaso = { t: 5, respuestas: [R(1, true), R(3, false)] };
  const b: ItemRepaso = { t: 7, respuestas: [R(3, false), R(4, true, 'otra')] };
  const c: ItemRepaso = anotarRespuesta(undefined, R(2, true));
  for (const x of [a, b, c]) expect(itemRepasoValido(x)).toBe(true);
  expect(itemRepasoValido({ t: 1, respuestas: [{ t: 1, bien: 'si', p: 'q' }] })).toBe(false);
  const j = (x: unknown) => JSON.stringify(x);
  expect(j(unirItemRepaso(a, b))).toBe(j(unirItemRepaso(b, a)));
  expect(j(unirItemRepaso(unirItemRepaso(a, b), c))).toBe(j(unirItemRepaso(a, unirItemRepaso(b, c))));
  expect(j(unirItemRepaso(a, a))).toBe(j({ ...a, respuestas: a.respuestas }));
  expect(unirItemRepaso(a, b).respuestas).toHaveLength(3);
  // the questions of the example's misconceptions: its concept cards and its diagnostic test's
  const d = capitulos().find((x) => x.curso === 'cap01')!;
  expect(preguntasDeError(d, 'vacio-dice-estado').map((p) => p.id)).toEqual(['clase:pila-vacio', 'diagnostico:diag-vacio']);
  expect(preguntasDeError(d, 'superposicion-potencias').map((p) => p.id)).toEqual(['diagnostico:diag-superposicion']);
  expect(preguntasDeError(d, 'no-existe')).toEqual([]);
  const ps = preguntasDeError(d, 'vacio-dice-estado');
  expect(preguntaDeRonda(ps, 0)!.id).toBe('clase:pila-vacio');
  expect(preguntaDeRonda(ps, 1)!.id).toBe('diagnostico:diag-vacio');
  expect(preguntaDeRonda([], 3)).toBeNull();
  // the options' order: a permutation, the same for the same round
  for (const n of [2, 3, 5]) {
    const o = ordenOpciones(n, 'cap01/x/1');
    expect([...o].sort()).toEqual(Array.from({ length: n }, (_, i) => i));
    expect(ordenOpciones(n, 'cap01/x/1')).toEqual(o);
  }
});

// ------------------------------------------------------------------ the lab notebook

test('el cuaderno de laboratorio: cada medida con su incertidumbre, sus referencias y su veredicto, y el informe de prácticas en PDF', async () => {
  test.setTimeout(120_000);
  const t = Date.UTC(2026, 11, 11, 10);
  const r = {
    valor: 0.648,
    incertidumbre: 0.004,
    k: 2,
    unidad: 'V',
    resumen: 'V_BE: 0,648 V ± 4 mV',
    referencias: [
      { rotulo: 'El modelo', valor: 0.65, unidad: 'V', veredicto: 'cabe' as const, texto: 'Cabe en la incertidumbre.' },
      { rotulo: 'La simulación', valor: 0.7, incertidumbre: 0.01, unidad: 'V', veredicto: 'real' as const },
    ],
  };
  const e = entradaDeResultado('analogica', 'banco-vbe', { clase: 'Electrónica analógica · El amplificador', titulo: 'Su medida' }, r, t)!;
  expect(entradaCuadernoValida(e)).toBe(true);
  expect(e).toMatchObject({ clave: 'analogica', tarjeta: 'banco-vbe', valor: 0.648, incertidumbre: 0.004, k: 2 });
  expect(e.referencias).toHaveLength(2);
  expect(entradaDeResultado('analogica', 'hoja', { clase: 'x', titulo: 'y' }, { resumen: 'leída' }, t)).toBeNull();
  expect(entradaCuadernoValida({ ...e, valor: 'x' })).toBe(false);
  const e2 = { ...e, t: t + 1 };
  expect(unirEntradaCuaderno(e, e2)).toBe(e2);
  expect(unirEntradaCuaderno(e2, e)).toBe(e2);
  expect(valorConU(0.648, 0.004, 'V', 2)).toMatch(/^648\s?mV ± 4\s?mV \(k = 2\)$/);
  // a result kept from before 4.1 (no entry) is listed as such
  const items = { 'analogica/banco-vbe': { t: 1, resultado: { valor: 1 } }, 'analogica/banco-ganancia': { t: 2, resultadoT: 3, resultado: { valor: -80, incertidumbre: 2 } }, analogica: { t: 1 } };
  expect(resultadosSinEntrada(items, [e]).map((x) => x.tarjeta)).toEqual(['banco-ganancia']);
  const doc = documentoCuaderno([e, e2], [{ clase: 'Electrónica analógica · El amplificador', titulo: 'La ganancia', t: 3, resultado: { valor: -80, incertidumbre: 2 } }], { fecha: t });
  const pdf = await generarPdf(doc, recursosNode);
  expect(pdf.faltan).toEqual([]);
  if (PDF) writeFileSync(path.join(PDF, 'informe-de-practicas.pdf'), pdf.bytes);
  const txt = plano((await leerPdf(pdf.bytes)).texto.join(' '));
  expect(txt).toContain('Informe de prácticas');
  expect(txt).toContain('Electrónica analógica · El amplificador');
  expect(txt).toMatch(/648 ?mV ± 4 ?mV \(k = 2\)/);
  expect(txt).toContain('la diferencia cabe en la incertidumbre');
  expect(txt).toContain('la diferencia es real');
  expect(txt).toContain('La ganancia (de antes de la 4.1)');
  const vacio = await generarPdf(documentoCuaderno([], [], { fecha: t }), recursosNode);
  expect(plano((await leerPdf(vacio.bytes)).texto.join(' '))).toContain('Todavía no hay medidas');
});

// ------------------------------------------------------------------ review of app41-temario (findings 1–14)

test('revisión 1: el cuaderno solo anota medidas de banco — ni el nominal de «Comprobar el diseño» ni un resultado sin U de antes de la 4.1', () => {
  // (the reviewer's case: three «Comprobar» on #/clases/analisis/diseno left «318.3 Hz» three times, without references)
  const items = { 'analisis/diseno': { t: 5, resultadoT: 5, resultado: { bien: true, valor: 318.3, unidad: 'Hz', resumen: 'Cumplen 990 de 1000 copias' } }, 'analogica/banco-ganancia': { t: 2, resultado: { valor: -80, incertidumbre: 2 } } };
  expect(resultadosSinEntrada(items, []).map((x) => `${x.clave}/${x.tarjeta}`)).toEqual(['analogica/banco-ganancia']);
  // the wiring: «completar» notes nothing (app41-fnirsi2: the transitional «pieza» line is gone, the card calls
  // anotarMedida through QuePieza); the measuring cards call anotarMedida
  const src = (f: string) => leer(path.join(WEB, 'src/componentes/clases40', f));
  const widget = src('tarjetas/Widget.svelte');
  expect(widget).toContain("anotarMedida={(m) => anotarMedida(d, tarjeta, m)}");
  expect(widget).toContain('completar={(r) => completarTarjeta(d.curso, tarjeta.id, r)}');
  expect(widget).not.toMatch(/tarjeta\.tipo === 'pieza'/);
  expect(src('widgets/Pieza.svelte')).toContain('{anotarMedida}');
  const qp = leer(path.join(WEB, 'src/componentes/banco30/QuePieza.svelte'));
  expect(qp).toContain('if (m) anotarMedida?.(m);');
  const diseno = src('widgets/Diseno.svelte');
  const comprobar = diseno.slice(diseno.indexOf('function comprobarDiseno'), diseno.indexOf('let montar'));
  expect(comprobar).not.toContain('anotarMedida');
  const alMedir = diseno.slice(diseno.indexOf('function alMedir'), diseno.indexOf('const percentil'));
  expect(alMedir).toContain('anotarMedida?.(');
  expect(alMedir).toContain('referenciasDiseno(');
  for (const f of ['widgets/Escalera.svelte', 'widgets/Incertidumbre.svelte']) {
    const w = src(f);
    expect(w.slice(w.indexOf('function alMedir')), f).toContain('anotarMedida?.(');
    expect(w, f).not.toMatch(/completar\(\{[^}]*referencias/);
  }
  // the design's references: the nominal with its verdict, the band and where the copy falls among the copies
  const m = { valor: 320, U: 5 };
  const r = referenciasDiseno(m, { especificacion: 'f_c', min: 196, max: 503, nominal: 318.3, unidad: 'Hz', percentil: 0.52, muestras: 1000 });
  expect(r).toHaveLength(3);
  expect(r[0]).toMatchObject({ rotulo: 'Lo nominal de su diseño (el modelo de la clase)', valor: 318.3, unidad: 'Hz', veredicto: 'cabe' });
  expect(r[0]!.texto).toContain('Cabe en la incertidumbre');
  expect(r[1]).toMatchObject({ valor: null, texto: 'Su medida está dentro de la banda, también con su incertidumbre.' });
  expect(r[1]!.rotulo).toMatch(/^La especificación: f_c, de 196\sHz a 503\sHz$/);
  expect(r[2]).toMatchObject({ rotulo: 'Las 1000 copias simuladas de su diseño (Monte Carlo)', texto: 'Su copia queda por encima del 52 % de las copias simuladas.' });
  expect(referenciasDiseno({ valor: 340, U: 5 }, { especificacion: 'f', nominal: 318.3, unidad: 'Hz' })[0]!.veredicto).toBe('real');
  expect(situarEnBanda({ valor: 500, U: 10 }, 196, 503)).toEqual({ dentro: true, cruza: true });
  expect(situarEnBanda({ valor: 600, U: 10 }, 196, 503)).toEqual({ dentro: false, cruza: false });
  expect(situarEnBanda({ valor: 0.0012, U: 0.0003 }, undefined, 0.001)).toEqual({ dentro: false, cruza: true });
  expect(referenciasDiseno({ valor: 600, U: 10 }, { especificacion: 'f', min: 196, max: 503, nominal: null, unidad: 'Hz' })).toEqual([
    expect.objectContaining({ valor: null, texto: 'Su medida está fuera de la banda, también con su incertidumbre.' }),
  ]);
  expect(textoBanda(undefined, 0.001, 'A')).toMatch(/^como mucho 1\smA$/);
  expect(textoBanda(-55, undefined, '')).toMatch(/^al menos −?-?55$/);
});

test('revisión 2: la medida de la escalera va al cuaderno con cada fila del modelo y la simulación, con su veredicto', () => {
  const filas = [
    { rotulo: '1 · Ideal', origen: 'modelo', valor: -144 },
    { rotulo: '2 · Con r_o', origen: 'modelo', valor: -120 },
    { rotulo: '3 · Con la carga', origen: 'modelo', valor: -93 },
    { rotulo: '4 · Simulación', origen: 'simulacion', valor: -92.6 },
    { rotulo: '5 · Su banco', origen: 'banco', valor: -2.01 },
    { rotulo: 'Una fila sin valor', origen: 'modelo', valor: null },
  ];
  const r = referenciasEscalera(filas, { valor: -92, U: 2 }, '', 3);
  expect(r.map((x) => x.rotulo)).toEqual(['1 · Ideal', '2 · Con r_o', '3 · Con la carga', '4 · Simulación']);
  expect(r.map((x) => x.veredicto)).toEqual(['real', 'real', 'cabe', 'cabe']);
  expect(r[3]!.texto).toMatch(/^Entre la simulación \(/);
  // (the notebook keeps them with the entry, and the report says them)
  const e = entradaDeResultado('analogica', 'escalera', { clase: 'x', titulo: 'La escalera' }, { valor: -92, incertidumbre: 2, k: 2, referencias: r }, 1)!;
  expect(e.referencias).toHaveLength(4);
  expect(entradaCuadernoValida(e)).toBe(true);
  // the labels stay legible as plain text: a subscript keeps its mark («r_o», not «ro»), bold goes, values written
  expect(rotuloLegible('2 · Con r_{o}')).toBe('2 · Con r_o');
  expect(rotuloLegible('**V_{BE}** a 10^{3} Hz con {{R}}', () => '1 kΩ')).toBe('V_BE a 10^3 Hz con 1 kΩ');
  // without U, the verdict says it cannot be told
  expect(referenciasEscalera(filas, { valor: -92, U: null }, '')[0]!.veredicto).toBe('sin-incertidumbre');
});

test('revisión 3: la hoja del diagnóstico y sus soluciones usan el «fijar» de cada pregunta, como la app', async () => {
  test.setTimeout(60_000);
  const d = structuredClone(capitulos().find((c) => c.curso === 'cap01')!);
  const q = d.diagnostico!.preguntas.find((x) => x.id === 'diag-corto')!;
  q.fijar = { R_i: 10 };
  const { leido } = await pdfDe(d, 'diagnostico-soluciones');
  const t = plano(leido.texto.join(' '));
  // (9 V over 10 Ω: 0,9 A, not the 1,8 A of the file's values)
  expect(t).toMatch(/El modelo da: 900 ?mA/);
  expect(t).not.toMatch(/El modelo da: 1,80 ?A/);
});

test('revisión 4 y 7: el repaso solo cuenta errores de una clase que carga y en su catálogo, y un acierto antes de su día no cuenta', () => {
  const d = capitulos().find((c) => c.curso === 'cap01')!;
  const est = calendarioRepaso([{ o: 'x', t: 1 }], [])!;
  const cal = [
    { clave: 'cap01', error: 'vacio-dice-estado', estado: est },
    { clave: 'cap01', error: 'ya-no-existe', estado: est },
    { clave: 'cap07', error: 'algo', estado: est },
  ];
  const r = erroresRepasables(cal, { cap01: d, cap07: null });
  expect(r.map((x) => `${x.clave}/${x.error}`)).toEqual(['cap01/vacio-dice-estado']);
  expect(r[0]!.e.id).toBe('vacio-dice-estado');
  expect(r[0]!.d).toBe(d);
  // the list «n para hoy» and the review page use the same function
  const lista = leer(path.join(WEB, 'src/componentes/clases40/ListaClases.svelte'));
  const pagina = leer(path.join(WEB, 'src/componentes/clases41/Repaso.svelte'));
  expect(lista).toContain('repasables().filter((x) => pendienteHoy(');
  expect(pagina).toContain('repasables()');
  // finding 7: two devices that answer right on the same day count once; four right answers in a day do not master it
  const t0 = new Date(2026, 11, 1, 10, 0).getTime();
  const D = 86_400_000;
  const err = [{ o: 'clase:x', t: t0 }];
  const dos = unirItemRepaso({ t: 1, respuestas: [{ t: t0 + D, bien: true, p: 'q' }] }, { t: 2, respuestas: [{ t: t0 + D + 60_000, bien: true, p: 'q' }] });
  expect(calendarioRepaso(err, dos.respuestas)).toMatchObject({ aciertos: 1, proximo: diaLocal(t0) + 1 + 3 });
  let it: ItemRepaso | undefined;
  for (let i = 0; i < 4; i++) it = anotarRespuesta(it, { t: t0 + D + i * 1000, bien: true, p: 'q' });
  expect(calendarioRepaso(err, it!.respuestas)).toMatchObject({ aciertos: 1, dominado: false });
  // (an answer on the day of the error, before its day, does not count; a wrong one always starts over)
  expect(calendarioRepaso(err, [{ t: t0 + 60_000, bien: true, p: 'q' }])).toMatchObject({ aciertos: 0, proximo: diaLocal(t0) + 1 });
  expect(calendarioRepaso(err, [{ t: t0 + D, bien: true, p: 'q' }, { t: t0 + D + 1000, bien: false, p: 'q' }])).toMatchObject({ aciertos: 0, proximo: diaLocal(t0) + 2 });
});

test('revisión 8: el cuaderno no crece sin fin — una medida repetida en la hora no se escribe y cada tarjeta guarda las últimas', () => {
  const base = (t: number, valor = 1): EntradaCuadernoClase => ({ t, clave: 'cap01', tarjeta: 'banco', clase: 'c', titulo: 't', valor, incertidumbre: 0.1, unidad: 'V' });
  const ent: Record<string, EntradaCuadernoClase> = {};
  const t0 = Date.UTC(2026, 11, 11);
  const e1 = base(t0);
  ent[idEntradaCuaderno('cap01', 'banco', t0)] = e1;
  // the same measurement noted again within the hour: not written; another value, or after an hour: written
  expect(planAnotar(ent, idEntradaCuaderno('cap01', 'banco', t0 + 1000), base(t0 + 1000))).toEqual({ escribir: false, quitar: [] });
  expect(planAnotar(ent, 'x', base(t0 + 1000, 1.01)).escribir).toBe(true);
  expect(planAnotar(ent, 'x', base(t0 + 3_600_000)).escribir).toBe(true);
  // (another card is another list)
  expect(planAnotar(ent, 'x', { ...base(t0 + 1000), tarjeta: 'otra' }).escribir).toBe(true);
  // the card's oldest go beyond the maximum
  for (let i = 1; i < MAXIMO_POR_TARJETA; i++) ent[idEntradaCuaderno('cap01', 'banco', t0 + i)] = base(t0 + i, 1 + i);
  const p = planAnotar(ent, idEntradaCuaderno('cap01', 'banco', t0 + 99), base(t0 + 99, 7));
  expect(p).toEqual({ escribir: true, quitar: [idEntradaCuaderno('cap01', 'banco', t0)] });
  // the notebook's page offers «Quitar» (a deletion the synchronisation sends as a tombstone)
  expect(leer(path.join(WEB, 'src/componentes/clases41/Cuaderno.svelte'))).toContain('quitarEntrada(id)');
});

test('revisión 11: «#/clases/cap01/temario» lleva a las páginas de los cursos de esa parte', () => {
  expect(leerRutaClase('cap01/temario')).toMatchObject({ pagina: 'temario', curso: 'cap01' });
  const t = leer(path.join(WEB, 'src/componentes/clases41/Temario.svelte'));
  expect(t).toContain('cursosDeClase(curso)');
  expect(t).toContain('data-temario-de-parte');
});

test('revisión 12: el compilador borra el JSON de una parte que ya no tiene clase, y nada más', () => {
  const t40 = mkdtempSync(path.join(tmpdir(), 'clases40-'));
  const t41 = mkdtempSync(path.join(tmpdir(), 'clases41-'));
  // (4.1, clases41-Y: every part has its class now, so the sources are a copy without the NES and the Saturn)
  const f41 = mkdtempSync(path.join(tmpdir(), 'fuentes41-'));
  try {
    for (const f of readdirSync(path.join(CONTENIDO, 'clases41'))) {
      if (!/^consola-(saturn|nes)\./.test(f)) cpSync(path.join(CONTENIDO, 'clases41', f), path.join(f41, f), { recursive: true });
    }
    writeFileSync(path.join(t41, 'consola-saturn.json'), '{"version":1}\n');
    writeFileSync(path.join(t41, 'consola-nes.json'), '{"version":1}\n');
    writeFileSync(path.join(t41, 'otro.json'), '{}\n');
    const w = python(['--fuentes41', f41, '--salida', t40, '--salida41', t41]);
    expect(w.status, w.stdout + w.stderr).toBe(0);
    expect(w.stdout).toContain('borrado consola-saturn.json');
    expect(w.stdout).toContain('borrado consola-nes.json');
    expect(existsSync(path.join(t41, 'consola-saturn.json'))).toBe(false);
    expect(existsSync(path.join(t41, 'consola-nes.json'))).toBe(false);
    expect(existsSync(path.join(t41, 'otro.json'))).toBe(true);
    expect(existsSync(path.join(t41, 'cap01.json'))).toBe(true);
    // (and the published folder has no orphan: every part's JSON is a class of the index)
    const publicados = readdirSync(SALIDA41).filter((f) => f !== 'indice.json').map((f) => f.replace(/\.json$/, ''));
    expect(publicados.sort()).toEqual(Object.keys(ind41().clases).sort());
  } finally {
    rmSync(t40, { recursive: true, force: true });
    rmSync(t41, { recursive: true, force: true });
    rmSync(f41, { recursive: true, force: true });
  }
});

test('revisión 13 y GUIA §11: 72 partes sin cap14, y las decisiones del dueño sobre el alcance y las fuentes escritas', () => {
  const partes = new Set(CURSOS.flatMap((c) => c.partes));
  expect(partes.size).toBe(72);
  expect(CURSOS.reduce((n, c) => n + c.partes.length, 0)).toBe(76);
  expect(partes.has('cap14')).toBe(false);
  expect([...partes].filter((p) => /^cap\d\d$/.test(p))).toHaveLength(57);
  const g = leer(path.join(CONTENIDO, 'clases40', 'GUIA.md'));
  const s11 = g.slice(g.indexOf('## 11. El temario completo'));
  expect(s11).not.toContain('`cap00` … `cap57`');
  expect(s11).toContain('Son **72 partes**');
  expect(s11).toContain('### 11.5 Alcance de una clase de capítulo');
  expect(s11).toContain('### 11.6 Las fuentes de cada parte: el apéndice de clases del libro 4.7');
  expect(s11).toContain('el hilo central del capítulo entero');
  expect(s11).toContain('**No repite la clase de curso de la 4.0**');
  for (const l of 'OPQRSTUVWXY') expect(s11, l).toMatch(new RegExp(`\\| ${l} \\| [a-z]+ \\| \`ap${l}\\.typ\` \\|`));
  // every part of the syllabus has its section in the table, once
  const lista = s11.slice(s11.indexOf('Parte → sección'), s11.indexOf('**Las partes que no son capítulos**'));
  for (const p of partes) {
    const nombre = p.startsWith('consola-') || p === 'brymen' || p === 'fnirsi' || p === 'apK' || p === 'apL' ? `\`${p}\`` : p;
    expect(lista, p).toContain(nombre);
  }
  for (const x of ['Y.1–Y.11', '| `brymen` | V.9 |', '| `fnirsi` | V.10 |', '| `apK` | R.8 |', '| `apL` | V.11 |']) expect(s11, x).toContain(x);
});

test('revisión 14: el PDF de soluciones del proyecto nombra las lecciones como la app («Lección 1.10»)', async () => {
  test.setTimeout(60_000);
  const d = capitulos().find((c) => c.curso === 'cap01')!;
  const t = plano((await pdfDe(d, 'proyecto-soluciones')).leido.texto.join(' '));
  expect(t).toContain('En la aplicación: Lección 1.10.');
  expect(t).not.toContain('cap01/sec-');
});

// ------------------------------------------------------------------ 4.1 (app41-motor5): the four faults of clases41-R

test('4.1 (app41-motor5) 1: las celdas de una tabla no se juntan en un número; «2 127» dentro de una celda sigue siendo 2127', () => {
  const r = spawnSync('python3', ['-c', `import json,sys; sys.path.insert(0, sys.argv[1]); import clases40 as c
t = c.texto_bloque(c.bloque('apR#51'))
sint = {'t': 'tabla', 'pie': 'Unas cifras', 'filas': [['Etapa', 'Valor'], ['2', '127 + 1'], ['3', '2 127 en una celda']]}
ts = c.texto_bloque(sint)
print(json.dumps({
  'fila': '| 2 | 127 + 1 en una variable' in t,
  'r51': sorted({v for _, v, _ in c.numeros_de(t, libro=True)}),
  'sint': ts,
  'todos': [v for v, _ in c.numeros_de_todos(ts)],
  'escrito': [c.escrito_en_texto(2127, '', t), c.escrito_en_texto(127, '', t), c.escrito_en_texto(2127, '', ts)],
  'antes': c.texto_bloque(sint, celda=' '),
  'cita': [c.contiene_cita(c.bloque('cap06#176'), 'β IB IC VE VCE 50 23,7 µA 1,186 mA'), c.contiene_cita(sint, 'Valor 2 127 + 1'), c.contiene_cita(sint, 'Valor 2 128')],
}))`, CONTENIDO], { encoding: 'utf8' });
  expect(r.status, r.stderr).toBe(0);
  const o = JSON.parse(r.stdout);
  // apR#51, the case of clases41-R: «2» (stage) and «127 + 1» (what is done) are two cells
  expect(o.fila).toBe(true);
  expect(o.r51).toContain(127);
  expect(o.r51).not.toContain(2127);
  expect(o.escrito).toEqual([null, '127', '2127']);
  // the cells joined by « | » and the table closed by it on both sides; a cell's own thousands stay one number
  expect(o.sint).toBe('Unas cifras | Etapa | Valor | 2 | 127 + 1 | 3 | 2 127 en una celda |');
  expect(o.todos).toEqual([2, 127, 1, 3, 2127]);
  // (the text as it was, cells joined by a space: what a citation across cells is compared with too)
  expect(o.antes).toBe('Unas cifras Etapa Valor 2 127 + 1 3 2 127 en una celda');
  expect(o.cita).toEqual([true, true, false]);
});

test('4.1 (app41-motor5) 2: «9,1 %» en un texto casa con el 0.091 del modelo, como en el «libro» de un valor; otra cifra no', () => {
  // the numbers rule (§2.4) as the model values' (§2.3, escrito_en_texto: «5 %» is 0.05) — before, a text's «9,1 %»
  // only matched 9.1 (or 9100, 0.0091… by an SI prefix), never the fraction
  const n = spawnSync('python3', ['-c', `import json,sys; sys.path.insert(0, sys.argv[1]); import clases40 as c
print(json.dumps([[x[0], x[3]] for x in c.numeros_con_fraccion(sys.argv[2])] + [c.escrito_en_texto(0.091, '', 'un error del 9,1 %'), c.escrito_en_texto(9.1, '%', 'un error del 9,1 %'), c.escrito_en_texto(9.1, '', 'un error del 9,1 %')]))`, CONTENIDO, 'un 1,5 %, 20 ppm, 10 ppm/°C, 3 ppb y 7 V'], { encoding: 'utf8' });
  expect(n.status, n.stderr).toBe(0);
  // (escrito_en_texto gives the figure with a narrow no-break space, as the app writes a quantity)
  const leido = (JSON.parse(n.stdout) as unknown[]).map((x) => (typeof x === 'string' ? x.replace(/\u202f/g, ' ') : x));
  expect(leido).toEqual([['1,5', 0.01], ['20', 1e-6], ['10', null], ['3', 1e-9], ['7', null], '9,1 %', '9,1 %', null]);
  const tmp = mkdtempSync(path.join(tmpdir(), 'clases41-porcentaje-'));
  try {
    cpSync(path.join(CONTENIDO, 'clases41'), tmp, { recursive: true });
    const p = path.join(tmp, 'cap01.yaml');
    const cambiar = (a: string, b: string) => {
      const s = leer(p);
      expect(s.includes(a), a).toBe(true);
      writeFileSync(p, s.replace(a, b));
    };
    // a dimensionless value of the model, the fraction of cap01#220's «9,1 %»; the material cites no block, so its
    // numbers can only come from the model
    cambiar('libro:\n', 'libro:\n  "cap01#220": "introduce un error del 9,1 %"\n');
    cambiar('  valores:\n', '  valores:\n    e_A: { sim: "e", nombre: "error del amperímetro", unidad: "", valor: 0.091, libro: ["cap01#220"] }\n');
    const material = 'material: "El generador del FNIRSI en continua, la resistencia de 1 kΩ del inventario y el Brymen en tensión continua."';
    const errores = () => python(['--comprobar', '--fuentes41', tmp]).stdout.split('\n').filter((l) => /^error: cap01[.]/.test(l));
    cambiar(material, 'material: "Un amperímetro que se equivoca un 9,1 %, el generador y el Brymen."');
    expect(errores()).toEqual([]);
    // with the value in % (unidad: "%"), 9.1 matches «9,1 %» as written
    cambiar('unidad: "", valor: 0.091', 'unidad: "%", valor: 9.1');
    expect(errores()).toEqual([]);
    // another figure is refused, and so is a value in % read as a fraction
    cambiar('unidad: "%", valor: 9.1', 'unidad: "", valor: 0.091');
    cambiar('un 9,1 %', 'un 9,2 %');
    expect(errores()).toEqual(['error: cap01.yaml: material: el número 9,2 no está en los bloques del libro citados ni lo da el modelo (añada un «comprobar» o cite el bloque)']);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('4.1 (app41-motor5) 3 y 4: el diseño sin Monte Carlo no dice «como dice el libro»; con una pieza por posición, ni serie ni paralelo', () => {
  expect(textoMaxPartes(1)).toBe('Una pieza de su inventario por posición');
  expect(textoMaxPartes(2)).toBe('Hasta 2 piezas de su inventario por posición, en serie y en paralelo');
  expect(textoMaxPartes(3)).toBe('Hasta 3 piezas de su inventario por posición, en serie y en paralelo');
  expect(notaVeredicto(null)).toBe('Lo nominal de su diseño: el modelo de la clase. Esta tarjeta no hace Monte Carlo: el veredicto es el del diseño nominal.');
  expect(notaVeredicto(1000)).toBe('Lo nominal de su diseño: el modelo de la clase. El histograma: el mismo modelo con 1000 copias de sus piezas.');
  // the card takes both texts from there: no other «como dice el libro» nor «Hasta {max_partes}» of its own
  const card = leer(path.join(WEB, 'src/componentes/clases40/widgets/Diseno.svelte'));
  expect(card).not.toContain('como dice el libro');
  expect(card).not.toMatch(/Hasta \{d\.max_partes\}/);
  expect(card).toContain('{textoMaxPartes(d.max_partes)}');
  expect(card).toContain('{notaVeredicto(mc ? mc.muestras : null)}');
  // the published designs that use them: max_partes 1 (cap18, cap39, cap44) and montecarlo: false (seven cards or more)
  const disenos = [...cursos40(), ...capitulos()].flatMap((c) =>
    c.clase.bloques.flatMap((b) => (b.tarjetas ?? []).filter((t) => t.tipo === 'diseno').map((t) => ({ clase: c.curso, id: t.id, datos: (t as { datos: { max_partes: number; montecarlo?: unknown } }).datos }))),
  );
  expect(disenos.filter((d) => d.datos.max_partes === 1).map((d) => `${d.clase}/${d.id}`).sort()).toEqual(['cap18/diseno-divisor', 'cap39/diseno-reserva', 'cap44/diseno-pullup']);
  expect(disenos.filter((d) => d.datos.montecarlo === false).length).toBeGreaterThanOrEqual(7);
});

// ------------------------------------------------------------------ the stores

test('los dos almacenes nuevos están en el esquema de datos y en la sincronización, sin subir el formato', () => {
  const esquemas = leer(path.join(WEB, 'src/lib/esquemas.ts'));
  const registro = leer(path.join(WEB, 'src/lib/sincronizacion/registro.svelte.ts'));
  for (const k of ['clases-repaso', 'clases-cuaderno']) expect(esquemas, k).toMatch(new RegExp(`\\n  '${k}': 1,`));
  for (const k of ['CLAVE_REPASO', 'CLAVE_CUADERNO_CLASES']) expect(registro, k).toContain(`clave: ${k},`);
  expect(esquemas).toContain('export const FORMATO_DATOS = 3;');
  expect(existsSync(path.join(SALIDA41, 'indice.json'))).toBe(true);
});
