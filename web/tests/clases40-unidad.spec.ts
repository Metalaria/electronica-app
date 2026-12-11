// 4.0 (app40a): the master classes in Node —
//   - the expression language of the guided derivations (src/lib/clases40/expresion.ts): precedence, the implicit
//     product, typographic signs, names, errors in Spanish with their position;
//   - the symbolic check (simbolico.ts): equivalence at random points of the physical domains, units, the mock-up's
//     typical errors (the missing sign, the missing r_o), a factor, the series/parallel confusion;
//   - the same cases through the compiler's twin in Python (contenido/clases40_expr.py): the same verdicts and the
//     same random points;
//   - the compiler (contenido/clases40.py): the published files are up to date with the sources, every class passes,
//     and broken copies of the pilot are refused with the right message (citation, number, typical error accepted,
//     unknown misconception, missing «no_aplica», model value without its origin);
//   - every step of every compiled derivation re-checked with the app's own code;
//   - the stores' merges (commutative, associative, idempotent), the prediction kept once the class began, the union
//     of misconception events, the exam's solution never lost, the rubric's points, resuming;
//   - the routes: #/clases… read, placed in «Aprender › Cursos», in tests/qa/rutas.ts and in the search.
//   EPA_SIN_SERVIDOR=1 PLAYWRIGHT_BROWSERS_PATH=… npx playwright test tests/clases40-unidad.spec.ts --project=escritorio
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { analizar, dimensionDe, dimensionDeUnidad, ErrorExpresion, escribir, evaluar, normalizar, claveNombre } from '../src/lib/clases40/expresion.ts';
import { comprobarPaso, puntos, revisarPaso, type DominioVariable } from '../src/lib/clases40/simbolico.ts';
import {
  anotarEvento,
  autoevaluacionCompleta,
  compararPrediccion,
  dondeSeguir,
  estadoBloque,
  itemClaseValido,
  itemExamenValido,
  notaExamen,
  posicionesEstimar,
  unirItemClase,
  unirItemClasesSinId,
  unirItemError,
  unirItemEtapa,
  unirItemExamen,
  unirItemTarjeta,
  veredictoEstimacion,
  type ItemClase,
  type ItemExamen,
  type ItemTarjeta,
} from '../src/lib/clases40/progreso.ts';
import { esAula, leerRutaClase, rutaDeDonde } from '../src/lib/clases40/ruta.ts';
import { detallePaso, pasosProyeccion, revelablesDe, transcurrido, alturas } from '../src/lib/clases40/proyeccion.ts';
import { leerRuta } from '../src/lib/ruta-pura.ts';
import { ubicar } from '../src/lib/navegacion30.ts';
import { todasLasRutas } from './qa/rutas.ts';
import type { Bloque40, CursoClases40, TarjetaDeduccion } from '../src/lib/clases40/tipos.ts';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.join(AQUI, '..');
const RAIZ = path.join(WEB, '..');
const CONTENIDO = path.join(RAIZ, 'contenido');
const SALIDA = path.join(WEB, 'public', 'libro', 'clases40');
const leer = (p: string) => readFileSync(p, 'utf8');
const cursos = (): CursoClases40[] =>
  Object.keys(JSON.parse(leer(path.join(SALIDA, 'indice.json'))).cursos).map((c) => JSON.parse(leer(path.join(SALIDA, `${c}.json`))) as CursoClases40);

test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'en Node: una vez'));

const VARS: Record<string, DominioVariable> = {
  g_m: { sim: 'g_{m}', unidad: 'S', min: 1e-4, max: 1, escala: 'log' },
  v_be: { sim: 'v_{be}', unidad: 'V', min: -0.005, max: 0.005 },
  R_C: { sim: 'R_{C}', unidad: 'Ω', min: 100, max: 1e5, escala: 'log' },
  r_o: { sim: 'r_{o}', unidad: 'Ω', min: 1e4, max: 1e7, escala: 'log' },
  I_C: { sim: 'I_{C}', unidad: 'A', min: 1e-5, max: 0.1, escala: 'log' },
  V_T: { sim: 'V_{T}', unidad: 'V', min: 0.02, max: 0.03 },
};
const PASO_VO = {
  id: 'paso-vo',
  pide: 'v_o',
  unidad: 'V',
  esperada: '-g_m*v_be*(R_C||r_o)',
  equivalentes: ['-g_m*v_be*R_C*r_o/(R_C + r_o)'],
  errores: [
    { expr: 'g_m*v_be*R_C', titulo: 'Falta el signo y falta r_{o}', explicacion: 'signo y r_o', error: 'signo-inversion' },
    { expr: '-g_m*v_be*(R_C + r_o)', titulo: 'En serie, no en paralelo', explicacion: 'paralelo' },
  ],
};

// ------------------------------------------------------------------ the language

test('el lenguaje: precedencia, producto implícito, signos tipográficos y nombres', () => {
  const e = (s: string, x: Record<string, number> = {}) => evaluar(analizar(s), x);
  expect(e('2+3*4')).toBe(14);
  expect(e('-2^2')).toBe(-4);
  expect(e('2^3^2')).toBe(512);
  expect(e('2^-1')).toBe(0.5);
  // || is lower than the product and higher than the sum
  expect(e('a + b||c', { a: 1, b: 2, c: 2 })).toBe(2);
  expect(e('a*b||c', { a: 2, b: 3, c: 6 })).toBe(3);
  expect(e('a||b||c', { a: 3, b: 3, c: 3 })).toBeCloseTo(1, 12);
  expect(e('2a', { a: 5 })).toBe(10);
  expect(e('(a+1)(a-1)', { a: 3 })).toBe(8);
  expect(e('g m', { g: 2, m: 3 })).toBe(6);
  expect(e('1,5 + 0.5')).toBe(2);
  expect(e('2e-3*1000')).toBe(2);
  expect(e('−a·b × c', { a: 1, b: 2, c: 3 })).toBe(-6);
  expect(e('a ‖ b', { a: 2, b: 2 })).toBe(1);
  expect(e('a ∥ b', { a: 6, b: 3 })).toBe(2);
  expect(e('[a+1]·2', { a: 1 })).toBe(4);
  expect(e('sqrt(4) + exp(0) + ln(1) + log10(100) + abs(-3)')).toBe(8);
  expect(e('π')).toBeCloseTo(Math.PI, 14);
  expect(e('x²', { x: 3 })).toBe(9);
  // names: without «_», «{», «}», case kept; Unicode subscripts
  expect(claveNombre('R_{C}')).toBe('RC');
  expect(claveNombre('R_C')).toBe('RC');
  expect(claveNombre('RC')).toBe('RC');
  expect(claveNombre('V_BE')).not.toBe(claveNombre('v_be'));
  expect(normalizar('R₁₂')).toBe('R_12');
  expect(e('R₁+R_1', { R1: 2 })).toBe(4);
  // printing
  expect(escribir(analizar('-g_m*v_be*R_C*r_o/(R_C+r_o)'), (k) => ({ gm: 'g_{m}', vbe: 'v_{be}', RC: 'R_{C}', ro: 'r_{o}' })[k] ?? k)).toBe('−g_{m}·v_{be}·R_{C}·r_{o}/(R_{C} + r_{o})');
  expect(escribir(analizar('a-(b-c)'))).toBe('a − (b − c)');
  expect(escribir(analizar('a/(b*c)'))).toBe('a/(b·c)');
});

test('el lenguaje: los errores se explican en español y dicen dónde', () => {
  const error = (s: string) => {
    try {
      analizar(s);
    } catch (x) {
      expect(x).toBeInstanceOf(ErrorExpresion);
      return (x as ErrorExpresion).message;
    }
    return null;
  };
  expect(error('(a+b')).toMatch(/Falta cerrar un paréntesis/);
  expect(error('a+b)')).toMatch(/Sobra un paréntesis/);
  expect(error('a+')).toMatch(/acaba antes de tiempo/);
  expect(error('a|b')).toMatch(/dos barras/);
  expect(error('log(3)')).toMatch(/ln .*log10/);
  expect(error('sqrt 4')).toMatch(/entre paréntesis/);
  expect(error('2 3')).toMatch(/Falta un signo/);
  expect(error('a = b')).toMatch(/sin «=»/);
  expect(error('a ? b')).toMatch(/No se entiende el signo/);
  expect(error('()')).toMatch(/paréntesis vacío/);
  expect(error('')).toMatch(/Escriba una expresión/);
});

test('las dimensiones: unidades compuestas y lo que no cuadra', () => {
  const dims = { R: dimensionDeUnidad('Ω')!, I: dimensionDeUnidad('A')!, V: dimensionDeUnidad('V')!, C: dimensionDeUnidad('F')!, t: dimensionDeUnidad('s')! };
  expect(dimensionDe(analizar('I*R'), dims)).toEqual(dims.V);
  expect(dimensionDe(analizar('R*C'), dims)).toEqual(dims.t);
  expect(dimensionDe(analizar('sqrt(R*R)'), dims)).toEqual(dims.R);
  expect(dimensionDeUnidad('A/V')).toEqual(dimensionDeUnidad('S'));
  expect(dimensionDeUnidad('V·s/A')).toEqual(dimensionDeUnidad('H'));
  expect(dimensionDeUnidad('1/s')).toEqual(dimensionDeUnidad('Hz'));
  expect(dimensionDeUnidad('V^2/Ω')).toEqual(dimensionDeUnidad('W'));
  expect(dimensionDeUnidad('furlong')).toBeNull();
  expect(() => dimensionDe(analizar('V + I'), dims)).toThrow(/suma V con A/);
  expect(() => dimensionDe(analizar('R || V'), dims)).toThrow(/paralelo Ω con V/);
  expect(() => dimensionDe(analizar('exp(V)'), dims)).toThrow(/exp no puede tener unidades/);
  expect(() => dimensionDe(analizar('R^I'), dims)).toThrow(/exponente/);
});

// ------------------------------------------------------------------ the symbolic check

test('la comprobación simbólica: las formas del lector y los errores típicos de la maqueta', () => {
  expect(revisarPaso(PASO_VO, VARS)).toEqual([]);
  const v = (s: string) => comprobarPaso(s, PASO_VO, VARS);
  // the mock-up's second attempt, as typed there (names without underscores) and with every typographic sign
  expect(v('-gm*vbe*(RC||ro)').tipo).toBe('bien');
  expect(v('v_o = −g_m·v_be·(R_C ‖ r_o)').tipo).toBe('bien');
  expect(v('-gm*vbe*RC*ro/(RC+ro)').tipo).toBe('bien');
  expect(v('-(ro*RC)/(ro+RC)*vbe*gm').tipo).toBe('bien');
  const bien = v('-gm*vbe*(RC||ro)');
  expect(bien.tipo === 'bien' && bien.forma).toBe('−g_{m}·v_{be}·R_{C}·r_{o}/(R_{C} + r_{o})');
  // the mock-up's first attempt: the typical error with both faults
  const t = v('gm*vbe*RC');
  expect(t.tipo).toBe('tipico');
  expect(t.tipo === 'tipico' && t.error).toBe('signo-inversion');
  // only the sign
  expect(v('gm*vbe*(RC||ro)').tipo).toBe('signo');
  // only r_o missing: the limit r_o → ∞ is recognised and explained
  const f = v('-gm*vbe*RC');
  expect(f.tipo).toBe('falta');
  expect(f.tipo === 'falta' && f.variable).toBe('r_o');
  expect(f.tipo === 'falta' && f.limite).toBe('infinito');
  expect(f.tipo === 'falta' && f.mensaje).toMatch(/r_\{o\} → ∞/);
  // series instead of parallel: the typical error of the file
  expect(v('-gm*vbe*(RC+ro)').tipo).toBe('tipico');
  // a constant factor
  const k = v('-2*gm*vbe*(RC||ro)');
  expect(k.tipo === 'factor' && k.mensaje).toMatch(/2 veces/);
  // units: a voltage asked, a dimensionless answer; a sum of different units
  expect(v('-gm*(RC||ro)').tipo).toBe('dimension');
  expect(v('gm + RC').tipo).toBe('dimension');
  // a name it does not know, a syntax error
  const n = v('x*RC');
  expect(n.tipo === 'sintaxis' && n.mensaje).toMatch(/No conozco «x»/);
  expect(v('-gm*vbe*(RC||ro').tipo).toBe('sintaxis');
  // something else, with a point to show
  const o = v('-gm*vbe*RC*RC/ro');
  expect(o.tipo).toBe('distinta');
  // a variable that does not belong
  expect(v('-gm*vbe*(RC||ro)*IC/IC').tipo).toBe('bien');
  const sobra = v('-gm*vbe*(RC||ro)*(IC*RC/VT)/40');
  expect(sobra.tipo).toBe('sobra');
  expect(sobra.tipo === 'sobra' && sobra.variable).toBe('I_C');
  // a dimensionless factor with units inside it is still caught by the units
  expect(v('-gm*vbe*(RC||ro)*VT/0.025').tipo).toBe('dimension');
});

test('la comprobación simbólica: un límite del paso y lo que revisa el compilador', () => {
  const paso = { id: 'paso-ganancia', pide: 'A_v', esperada: '-I_C*R_C/V_T', limite: { r_o: 'infinito' as const }, equivalentes: ['-(I_C/V_T)*(R_C||r_o)'] };
  expect(revisarPaso(paso, VARS)).toEqual([]);
  expect(comprobarPaso('-IC*RC/VT', paso, VARS).tipo).toBe('bien');
  // with r_o kept: valid in the step's limit
  expect(comprobarPaso('-(IC/VT)*(RC||ro)', paso, VARS).tipo).toBe('bien');
  expect(comprobarPaso('IC*RC/VT', paso, VARS).tipo).toBe('signo');
  // what the compiler refuses
  expect(revisarPaso({ ...PASO_VO, equivalentes: ['-g_m*v_be*R_C'] }, VARS).map((p) => p.mensaje).join()).toMatch(/no es equivalente/);
  expect(revisarPaso({ ...PASO_VO, errores: [{ expr: '-g_m*v_be*(r_o||R_C)', explicacion: 'x' }] }, VARS).map((p) => p.mensaje).join()).toMatch(/se daría por bueno/);
  expect(revisarPaso({ ...PASO_VO, errores: [{ expr: 'g_m*v_be*R_C', explicacion: 'x' }, { expr: 'v_be*R_C*g_m', explicacion: 'y' }] }, VARS).map((p) => p.mensaje).join()).toMatch(/el mismo que el 1/);
  expect(revisarPaso({ ...PASO_VO, unidad: 'A' }, VARS).map((p) => p.mensaje).join()).toMatch(/da V, no A/);
  expect(revisarPaso({ id: 'x', esperada: 'sqrt(-R_C)' }, VARS).map((p) => p.mensaje).join()).toMatch(/solo es finita/);
});

test('el compilador y la app comprueban igual: los mismos puntos y los mismos veredictos (Python y TypeScript)', () => {
  const casos: [string, string][] = [
    ['-g_m*v_be*(R_C||r_o)', '-gm*vbe*RC*ro/(RC+ro)'],
    ['-g_m*v_be*(R_C||r_o)', 'gm*vbe*RC'],
    ['-g_m*v_be*(R_C||r_o)', '-gm*vbe*(RC+ro)'],
    ['-I_C*R_C/V_T', '-(I_C/V_T)*R_C'],
    ['sqrt(R_C*r_o)', 'sqrt(R_C)*sqrt(r_o)'],
    ['exp(v_be/V_T + 1)', 'exp(v_be/V_T)*exp(1)'],
    ['R_C||r_o||R_C', '(R_C*r_o)/(2*r_o + R_C)'],
    ['ln(R_C/r_o)', '-ln(r_o/R_C)'],
    ['log10(R_C/r_o)', 'ln(R_C/r_o)/ln(10)'],
    ['abs(v_be)', 'v_be'],
  ];
  const ts = casos.map(([a, b]) => comprobarPaso(b, { id: 'comun', esperada: a }, VARS).tipo === 'bien');
  const pts = puntos(VARS, 'comun-ñ').slice(0, 3);
  const py = execFileSync(
    'python3',
    [
      '-c',
      `import json,sys; sys.path.insert(0, ${JSON.stringify(CONTENIDO)}); import clases40_expr as x
d=json.load(sys.stdin); v=d['vars']
print(json.dumps({'eq':[x.equivalentes_txt(a,b,v,'comun') for a,b in d['casos']], 'pts': x.puntos(v,'comun-ñ')[:3]}))`,
    ],
    { input: JSON.stringify({ casos, vars: VARS }), encoding: 'utf8' },
  );
  const r = JSON.parse(py) as { eq: boolean[]; pts: Record<string, number>[] };
  expect(r.eq).toEqual(ts);
  expect(ts).toEqual([true, false, false, true, true, true, true, true, true, false]);
  // the same random points (FNV-1a + mulberry32 on both sides), to the last digit
  for (let k = 0; k < 3; k++) for (const n of Object.keys(VARS)) expect(r.pts[k]![n]).toBeCloseTo(pts[k]![n]!, 12);
  // (app40e, arreglo 4) a typical wrong form of another dimension: refused by both, with the same message (the app
  // checks the units first, so its explanation would never be shown)
  const otra = { ...PASO_VO, errores: [{ expr: 'g_m*R_C', explicacion: 'x' }] };
  const msTs = revisarPaso(otra, VARS).map((p) => p.mensaje);
  const msPy = JSON.parse(
    execFileSync('python3', ['-c', `import json,sys; sys.path.insert(0, ${JSON.stringify(CONTENIDO)}); import clases40_expr as x\nd=json.load(sys.stdin); print(json.dumps(x.revisar_paso(d['p'], d['v'])))`], {
      input: JSON.stringify({ p: otra, v: VARS }),
      encoding: 'utf8',
    }),
  ) as string[];
  expect(msTs).toEqual(['el error típico «g_m*R_C» da adimensional y la esperada V: la app lo contesta antes por las unidades y nunca enseñaría su explicación (quítelo: la comprobación de unidades ya lo explica)']);
  expect(msPy).toEqual(msTs);
  expect(comprobarPaso('g_m*R_C', otra, VARS).tipo).toBe('dimension');
});

// ------------------------------------------------------------------ the compiler

const python = (args: string[]) => spawnSync('python3', [path.join(CONTENIDO, 'clases40.py'), ...args], { encoding: 'utf8' });

test('el compilador: las clases pasan y lo publicado está al día con las fuentes', () => {
  const r = python(['--comprobar']);
  expect(r.status, r.stdout + r.stderr).toBe(0);
  const tmp = mkdtempSync(path.join(tmpdir(), 'clases40-'));
  try {
    const w = python(['--salida', tmp]);
    expect(w.status, w.stdout + w.stderr).toBe(0);
    for (const f of readdirSync(tmp)) expect(leer(path.join(tmp, f)), `${f} al día (python3 contenido/clases40.py)`).toBe(leer(path.join(SALIDA, f)));
    // idempotent
    expect(python(['--salida', tmp]).stdout).toMatch(/sin cambios/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('el compilador: rechaza una copia rota del piloto y dice qué falla', () => {
  const tmp = mkdtempSync(path.join(tmpdir(), 'clases40-mal-'));
  try {
    cpSync(path.join(CONTENIDO, 'clases40'), tmp, { recursive: true });
    const p = path.join(tmp, 'analogica.yaml');
    let s = leer(p);
    const cambiar = (a: string, b: string) => {
      expect(s.includes(a), a).toBe(true);
      s = s.replace(a, b);
    };
    cambiar('"Es la clase piloto de la app"', '"Es la clase piloto de la aplicación"');
    cambiar('titulo: "Antes de calcular la corriente"', 'titulo: "Antes de calcular la corriente 37,5 veces"');
    cambiar('expr: "-g_m*v_be*(R_C + r_o)"', 'expr: "-g_m*v_be*(r_o||R_C)"');
    cambiar('error: carga-no-importa', 'error: no-existe');
    cambiar('valor: 0.65, libro: ["apN#124"] }', 'valor: 0.65 }');
    cambiar('  - id: escalera-ganancia\n        tipo: escalera', '  - id: escalera-ganancia\n        tipo: ladder');
    writeFileSync(p, s);
    const r = python(['--comprobar', '--fuentes', tmp]);
    expect(r.status).toBe(1);
    const o = r.stdout;
    expect(o).toMatch(/libro\.apN#87: el bloque no contiene «Es la clase piloto de la aplicación»/);
    expect(o).toMatch(/el número 37,5 no está en los bloques del libro citados ni lo da el modelo/);
    expect(o).toMatch(/el error típico «-g_m\*v_be\*\(r_o\|\|R_C\)» es equivalente a la esperada: se daría por bueno/);
    expect(o).toMatch(/el error «no-existe» no está en el catálogo del curso/);
    expect(o).toMatch(/modelo\.valores\.V_BE_p: diga de dónde sale el valor/);
    expect(o).toMatch(/tipo «ladder» desconocido/);
    expect(o).toMatch(/la clase no tiene escalera: diga por qué en no_aplica\.escalera/);
    expect(o).toMatch(/no se escribe nada/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('cada deducción publicada: la app vuelve a comprobar cada paso, su esperada y sus errores típicos', () => {
  let pasos = 0;
  for (const c of cursos()) {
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
          expect(p.pistas?.length).toBeGreaterThan(0);
        }
      }
    }
  }
  expect(pasos).toBeGreaterThan(0);
});

test('el piloto de analógica: todos los tipos de bloque, los números del libro y el cierre', () => {
  const a = cursos().find((c) => c.curso === 'analogica')!;
  expect(a).toBeTruthy();
  const tipos = new Set(a.clase.bloques.flatMap((b) => (b.id === 'cierre' ? ['cierre'] : (b as Bloque40).tarjetas.map((t) => t.tipo))));
  for (const t of ['explicacion', 'deduccion', 'ejemplo', 'estimar', 'concepto', 'escalera', 'diseno', 'incertidumbre', 'hoja', 'seguridad', 'cierre']) expect(tipos.has(t as never), t).toBe(true);
  expect(a.clase.bloques.at(-1)!.id).toBe('cierre');
  expect(a.clase.minutos).toBeGreaterThanOrEqual(50);
  expect(a.diagnostico?.preguntas.length).toBeGreaterThanOrEqual(5);
  expect(a.examen?.partes.length).toBeGreaterThanOrEqual(3);
  expect(a.proyecto?.etapas.at(-1)?.final).toBe(true);
  expect(a.errores?.errores.length).toBeGreaterThan(0);
  // the class of the book's appendix N (N.3), and the model's V_T from the book
  expect(a.libro['apN#87']?.cita).toBe('Es la clase piloto de la app');
  expect(a.clase.modelo.calculos.A_v?.expr).toBe('-g_m*R_C');
  expect(a.clase.modelo.valores.V_T?.valor).toBe(0.02569);
  // every misconception an option names is in the catalogue
  const ids = new Set(a.errores!.errores.map((e) => e.id));
  for (const b of a.clase.bloques)
    if (b.id !== 'cierre') for (const t of (b as Bloque40).tarjetas) if (t.tipo === 'concepto') for (const o of t.opciones) if (!o.bien) expect(ids.has(o.error!), o.error).toBe(true);
  // projection: the steps, what each one reveals
  const pasos = pasosProyeccion(a.clase);
  expect(pasos[0]).toEqual({ tipo: 'pregunta' });
  expect(pasos.at(-1)).toEqual({ tipo: 'cierre' });
  const conLecturas = pasos.map((p) => detallePaso(a.clase, p)).find((d) => d.proyeccion?.lecturas?.length);
  expect(conLecturas?.proyeccion?.lecturas?.length).toBe(3);
  const ded = pasos.map((p) => detallePaso(a.clase, p)).find((d) => d.tarjeta?.tipo === 'deduccion')!;
  expect(revelablesDe(ded)).toBe(ded.proyeccion?.revelar?.length ?? (ded.tarjeta as TarjetaDeduccion).pasos.length);
});

// ------------------------------------------------------------------ the stores

test('los almacenes: fusiones conmutativas, asociativas e idempotentes', () => {
  const tA: ItemTarjeta = { t: 10, hecho: 8, primera: { t: 5, bien: false }, intentos: 2, pistas: 1, estado: { a: 1 }, estadoT: 9 };
  const tB: ItemTarjeta = { t: 12, primera: { t: 6, bien: true }, intentos: 1, solucion: 11, estado: { b: 2 }, estadoT: 12, resultado: { valor: -54, incertidumbre: 3 } };
  const tC: ItemTarjeta = { t: 7, hecho: 7, pistas: 3 };
  const u = unirItemTarjeta;
  expect(u(tA, tB)).toEqual(u(tB, tA));
  expect(u(u(tA, tB), tC)).toEqual(u(tA, u(tB, tC)));
  expect(u(tA, tA)).toEqual(tA);
  const r = u(tA, tB);
  expect(r.hecho).toBe(8);
  expect(r.primera).toEqual({ t: 5, bien: false });
  expect(r.intentos).toBe(2);
  expect(r.solucion).toBe(11);
  expect(r.estado).toEqual({ b: 2 });
  expect(r.resultado?.valor).toBe(-54);

  // (review of 4.0: the app locks the prediction when the class begins, `fijada`; the lock decides the merge)
  const cA: ItemClase = { t: 5, prediccion: { valor: -100, t: 3, fijada: 4 }, iniciada: 4, ultimo: { bloque: 'escalera', n: 1, t: 5 } };
  const cB: ItemClase = { t: 9, prediccion: { valor: -50, t: 8 }, ultimo: { bloque: 'diseno', n: 0, t: 9 }, completada: 9 };
  expect(unirItemClase(cA, cB)).toEqual(unirItemClase(cB, cA));
  // the prediction written before the class began stays, even if another device changed it later
  expect(unirItemClase(cA, cB).prediccion?.valor).toBe(-100);
  expect(unirItemClase(cA, cB).ultimo?.bloque).toBe('diseno');
  expect(unirItemClase(cA, cA)).toEqual(cA);
  expect(itemClaseValido(unirItemClase(cA, cB))).toBe(true);
  // the file's merge tells a card from a class by its fields
  expect(unirItemClasesSinId(tA, tB)).toEqual(u(tA, tB));
  expect(unirItemClasesSinId(cA, cB)).toEqual(unirItemClase(cA, cB));

  // misconceptions: union of the events, no double count
  let e1 = anotarEvento(undefined, 'clase:analogica/concepto-ce', 100);
  const e2 = anotarEvento(undefined, 'diagnostico:analogica/diag-ce', 50);
  e1 = anotarEvento(e1, 'clase:analogica/concepto-carga', 200);
  expect(unirItemError(e1, e2)).toEqual(unirItemError(e2, e1));
  expect(unirItemError(e1, e2).eventos.length).toBe(3);
  expect(unirItemError(unirItemError(e1, e2), e2)).toEqual(unirItemError(e1, e2));

  // a project stage: the newer check wins, the other checks stay
  const sA = { t: 3, marcas: { montado: { v: true, t: 3 } } };
  const sB = { t: 4, marcas: { montado: { v: false, t: 4 }, medido: { v: true, t: 2 } } };
  expect(unirItemEtapa(sA, sB)).toEqual(unirItemEtapa(sB, sA));
  expect(unirItemEtapa(sA, sB).marcas.montado!.v).toBe(false);
  expect(unirItemEtapa(sA, sB).marcas.medido!.v).toBe(true);
});

test('los almacenes: el simulacro no pierde la solución vista, la rúbrica puntúa el planteamiento', () => {
  const a = cursos().find((c) => c.curso === 'analogica')!;
  const partes = a.examen!.partes;
  const it: ItemExamen = { t: 5, inicio: 1, limite: 45, partes: { 'examen-a': { solucion: 3, respuesta: '1,186 m' } } };
  const otra: ItemExamen = { t: 9, inicio: 1, limite: 45, partes: { 'examen-a': { respuesta: '1,19 mA', planteamiento: 'Thévenin' } }, entregado: 8 };
  const u = unirItemExamen(it, otra);
  expect(u).toEqual(unirItemExamen(otra, it));
  expect(u.partes['examen-a']!.solucion).toBe(3);
  expect(u.partes['examen-a']!.planteamiento).toBe('Thévenin');
  expect(itemExamenValido(u)).toBe(true);
  // auto criteria by the verdict, the rest by the self-assessment
  const p0 = partes[0]!;
  const auto = Object.fromEntries(p0.rubrica.filter((c) => c.auto).map((c) => [c.id, true]));
  const ae = Object.fromEntries(p0.rubrica.filter((c) => !c.auto).map((c) => [c.id, 0.5 as const]));
  const ev: ItemExamen = { ...u, partes: { [p0.id]: { auto, autoevaluacion: ae } } };
  const n = notaExamen(partes, ev);
  const esperado = p0.rubrica.reduce((s, c) => s + (c.auto ? c.puntos : c.puntos / 2), 0);
  expect(n.puntos).toBeCloseTo(esperado, 9);
  expect(n.total).toBe(partes.reduce((s, p) => s + p.puntos, 0));
  expect(autoevaluacionCompleta(partes, ev)).toBe(false);
});

test('reanudar, la predicción comparada y la estimación en décadas', () => {
  const a = cursos().find((c) => c.curso === 'analogica')!;
  const items: Record<string, unknown> = {};
  expect(dondeSeguir(items, a.clase, 'analogica')).toEqual({ bloque: 'polarizacion', n: 0 });
  items['analogica'] = { t: 2, iniciada: 1, ultimo: { bloque: 'pequena-senal', n: 1, t: 2 } };
  expect(dondeSeguir(items, a.clase, 'analogica')).toEqual({ bloque: 'pequena-senal', n: 1 });
  const b1 = a.clase.bloques[0] as Bloque40;
  items[`analogica/${b1.comprobacion}`] = { t: 3, hecho: 3 };
  expect(estadoBloque(items, 'analogica', b1)).toBe('hecho');
  expect(estadoBloque(items, 'analogica', a.clase.bloques[1]!)).toBe('en-curso');
  expect(estadoBloque(items, 'analogica', a.clase.bloques[2]!)).toBe('pendiente');
  expect(compararPrediccion(-100, -80).sentido).toBe('pasado');
  expect(compararPrediccion(-50, -80).sentido).toBe('corto');
  expect(compararPrediccion(100, -80).sentido).toBe('signo');
  expect(compararPrediccion(-81, -80).sentido).toBe('igual');
  expect(veredictoEstimacion(100, 82.7, 0.5)).toMatchObject({ bien: true, sentido: 'bien' });
  expect(veredictoEstimacion(10000, 82.7, 0.5)).toMatchObject({ bien: false, sentido: 'alto' });
  expect(veredictoEstimacion(1, 82.7, 0.5).sentido).toBe('bajo');
  const ps = posicionesEstimar([0, 4]);
  expect(ps.length).toBe(41);
  expect(ps[0]).toBe(1);
  expect(ps.at(-1)).toBe(10000);
  expect(transcurrido({ inicio: 1000, pausado: 500, pausa: null }, 4000)).toBe(2500);
  expect(transcurrido({ inicio: 1000, pausado: 0, pausa: 2000 }, 9000)).toBe(1000);
  expect(alturas([0, 255, 127.5], 300)).toEqual([0, 1, 0.5]);
});

test('los almacenes nuevos están en el esquema de datos y en la sincronización, sin subir el formato', () => {
  const esquemas = leer(path.join(WEB, 'src/lib/esquemas.ts'));
  const registro = leer(path.join(WEB, 'src/lib/sincronizacion/registro.svelte.ts'));
  for (const k of ['clases', 'clases-errores', 'clases-examenes', 'clases-proyectos', 'clases-diagnosticos', 'clases-inventario'])
    expect(esquemas, k).toMatch(new RegExp(`\\n  ('${k}'|${k}): 1,`));
  for (const k of ['CLAVE_CLASES', 'CLAVE_ERRORES', 'CLAVE_EXAMENES', 'CLAVE_PROYECTOS', 'CLAVE_DIAGNOSTICOS', 'CLAVE_INVENTARIO']) expect(registro, k).toContain(`clave: ${k},`);
  expect(esquemas).toContain('export const FORMATO_DATOS = 3;');
});

// ------------------------------------------------------------------ the routes

test('las rutas de las clases: se leen, están en «Aprender › Cursos», en las rutas de QA y en Buscar', () => {
  const v = (h: string) => leerRuta(h);
  expect(v('clases').vista).toBe('clases');
  expect(v('clases/analogica/pequena-senal/2').ancla).toBe('analogica/pequena-senal/2');
  for (const h of ['clases', 'clases/analogica', 'clases/analogica/escalera', 'clases/analogica/examen', 'clases/analogica/proyeccion/aula']) expect(ubicar(v(h))).toEqual({ grupo: 'aprender', parte: 'cursos' });
  expect(leerRutaClase('')).toEqual({ pagina: 'lista', curso: '', bloque: '', n: 0 });
  expect(leerRutaClase('analogica')).toMatchObject({ pagina: 'mapa', curso: 'analogica' });
  expect(leerRutaClase('analogica/pequena-senal/2')).toEqual({ pagina: 'bloque', curso: 'analogica', bloque: 'pequena-senal', n: 2 });
  for (const p of ['diagnostico', 'examen', 'proyecto', 'errores', 'proyeccion']) expect(leerRutaClase(`analogica/${p}`).pagina).toBe(p);
  expect(leerRutaClase('analogica/proyeccion/aula').pagina).toBe('aula');
  expect(esAula('clases', 'analogica/proyeccion/aula')).toBe(true);
  expect(esAula('clases', 'analogica/proyeccion')).toBe(false);
  expect(rutaDeDonde('leccion:cap43/sec-43.4', () => null, () => null)).toBe('#/leccion/cap43/sec-43.4');
  expect(rutaDeDonde('clase:analogica/concepto-ce', () => 'diseno', () => null)).toBe('#/clases/analogica/diseno');
  expect(rutaDeDonde('libro:cap43#78', () => null, () => 'sec-43.4')).toBe('#/cap43/sec-43.4');
  expect(rutaDeDonde('examen:analogica/examen-c', () => null, () => null)).toBe('#/clases/analogica/examen');
  const rutas = todasLasRutas().filter((r) => r.hash.startsWith('#/clases'));
  const a = cursos().find((c) => c.curso === 'analogica')!;
  expect(rutas.map((r) => r.hash)).toEqual(expect.arrayContaining(['#/clases', '#/clases/analogica', ...a.clase.bloques.map((b) => `#/clases/analogica/${b.id}`), '#/clases/analogica/proyeccion/aula']));
  expect(leer(path.join(WEB, 'src/lib/lugares.ts'))).toContain("href: '#/clases'");
  expect(leer(path.join(WEB, 'src/App.svelte'))).toContain("ruta.vista === 'clases'");
});
