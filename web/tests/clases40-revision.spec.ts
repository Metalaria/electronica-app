// 4.0 (app40c, the independent review of the class engine and the widgets): one test per finding, each turned from
// the reviewer's demonstration (scratchpad revision40: sim1.ts, gemelo.ts/.py, gum.ts, comb.ts, fusion.ts, fusion2.ts,
// pista.ts, mutar.py) into an assertion of the fixed behaviour — in Node, once (project «escritorio»):
//   1  the given relations of a derivation (v_be = v_i, g_m = I_C/V_T) bind variables in TypeScript and in Python;
//      no «sobra» for a bound variable; a verdict that cannot prove a form wrong costs nothing;
//   2  the bounded search of series–parallel networks (time bounds) and the validator's cap of four parts;
//   3  the compiler refuses the 25 invented values of mutar.py with a useful message;
//   4  the stores' merges in random orders (commutative, associative, idempotent) and the newest result kept;
//   5  a widget's failed check leaves the card open; «Céntrelo» applied is a solution seen;
//   6  the Tauri projection's capabilities and the app's own commands for the main window only;
//   7  the Presentation API: start() never cut short, window.open inside the click;
//   8  the numeric hint names only the expressions' variables;
//   9  a model reference carries its uncertainty (GUM of the class's variations) or says it is taken as exact;
//   10 the closing problem in `clases-examenes`, its «solution seen» merged like an exam's;
//   and the minor findings (the twins on 1e999, hostile input, positions, «leída como», «equivale a», sign and clipping
//   on the audience's screen, message checks, passive cards, «usted», 48 px targets, options as pressed buttons…).
// The SECOND review (app40d; scratchpad revision40: r2rel.ts, gem2.ts, comb2.ts, comb3.ts, mutar2.py, examen2.ts), at
// the end of the file: a relation that gives the step's answer away, «Céntrelo» and the proposals against an exhaustive
// search, the exam after delivery, bound values inside their domain, small integers with a unit in words, the
// projection's second start() and the displays' scale factors, an interval's uncertainty, the inventory's new kinds.
//   EPA_SIN_SERVIDOR=1 PLAYWRIGHT_BROWSERS_PATH=… npx playwright test tests/clases40-revision.spec.ts --project=escritorio
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { analizar, ErrorExpresion, MAX_LONGITUD, MAX_PROFUNDIDAD } from '../src/lib/clases40/expresion.ts';
import { comprobarPaso, ordenRelaciones, penaliza, pistaNumerica, puntos, revisarPaso, type DominioVariable, type PasoSimbolico } from '../src/lib/clases40/simbolico.ts';
import {
  efectoCompletar,
  efectoEstimar,
  idCierre,
  itemClasesValido,
  itemExamenValido,
  unirItemClase,
  unirItemClasesSinId,
  unirItemDiagnostico,
  unirItemError,
  unirItemEtapa,
  unirItemExamen,
  unirItemTarjeta,
  type ItemClase,
  type ItemExamen,
  type ItemTarjeta,
} from '../src/lib/clases40/progreso.ts';
import { abrirAula, mensajeValido, prepararPresentacion, signoMedido, MAXIMO_PUNTOS_TRAZA, estadoInicial } from '../src/lib/clases40/proyeccion.ts';
import { combinaciones, LIMITE_NIVEL } from '../src/lib/clases40/widgets/combinaciones.ts';
import { SEMILLA, disponibles, inventarioVigente, valoresSerie, type PiezaDisponible } from '../src/lib/clases40/widgets/inventario.ts';
import { catalogoPosicion, combinacionInicial, excesoCantidades, type Diseno } from '../src/lib/clases40/widgets/diseno.ts';
import { compararConReferencia, incertidumbreDeCalculo } from '../src/lib/clases40/widgets/incertidumbre.ts';
import { diferenciaReal } from '../src/lib/clases40/widgets/escalera.ts';
import { compilarLigero, type ModeloLigero } from '../src/lib/clases40/widgets/modelo.ts';
import { fusionarColecciones } from '../src/lib/sincronizacion/fusion.ts';
import type { Bloque40, CursoClases40, TarjetaDeduccion } from '../src/lib/clases40/tipos.ts';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.join(AQUI, '..');
const RAIZ = path.join(WEB, '..');
const CONTENIDO = path.join(RAIZ, 'contenido');
const SALIDA = path.join(WEB, 'public', 'libro', 'clases40');
const leer = (p: string) => readFileSync(p, 'utf8');
const piloto = (): CursoClases40 => JSON.parse(leer(path.join(SALIDA, 'analogica.json'))) as CursoClases40;
const deduccion = (): TarjetaDeduccion =>
  (piloto().clase.bloques.flatMap((b) => (b.id === 'cierre' ? [] : (b as Bloque40).tarjetas)).find((t) => t.id === 'deduccion-ganancia') as TarjetaDeduccion)!;
const pasoDe = (d: TarjetaDeduccion, id: string): PasoSimbolico => {
  const p = d.pasos.find((x) => x.id === id)!;
  return { id: p.id, pide: p.pide, unidad: p.unidad, esperada: p.esperada!, equivalentes: p.equivalentes, muestra: p.muestra, errores: p.errores, limite: p.limite, relaciones: p.relaciones };
};
const py = (codigo: string, entrada: unknown = null): unknown =>
  JSON.parse(execFileSync('python3', ['-c', `import json,sys; sys.path.insert(0, ${JSON.stringify(CONTENIDO)})\n${codigo}`], { input: JSON.stringify(entrada), encoding: 'utf8' }));

test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'en Node: una vez'));

// ------------------------------------------------------------------ 1: relations

test('hallazgo 1: las relaciones de la deducción (v_be = v_i, g_m = I_C/V_T) ligan variables; nunca «sobra» una ligada', () => {
  const d = deduccion();
  expect(d.pasos.find((p) => p.id === 'paso-vo')!.relaciones).toEqual({ v_be: 'v_i', g_m: 'I_C/V_T' });
  const vo = pasoDe(d, 'paso-vo');
  const av = pasoDe(d, 'paso-ganancia');
  const v = (e: string, p: PasoSimbolico) => comprobarPaso(e, p, d.variables);
  // the reviewer's false «Sobra v_i» and «Sobra g_m»: right forms through a given relation
  for (const e of ['-g_m*v_i*(R_C||r_o)', '-I_C/V_T*v_be*(R_C||r_o)', '-(I_C/V_T)*v_i*R_C*r_o/(R_C+r_o)']) expect(v(e, vo).tipo, e).toBe('bien');
  for (const e of ['-g_m*R_C', '-g_m*(R_C||r_o)', '-g_m*v_i*R_C/v_i', '-I_C*R_C/V_T']) expect(v(e, av).tipo, e).toBe('bien');
  // what is still wrong is still said, and never as «sobra» of a bound variable: the final pilot's typical forms are
  // recognised through a relation (−g_m·v_i·R_C is its −g_m·v_be·R_C, «Ha olvidado r_o»; app40e, on the final pilot)
  const t1 = v('-g_m*v_i*R_C', vo);
  expect(t1.tipo === 'tipico' && t1.error).toBe('olvidar-ro');
  const t2 = v('g_m*v_i*(R_C||r_o)', vo);
  expect(t2.tipo === 'tipico' && t2.error).toBe('signo-inversion');
  // and without them, the checker's own verdicts on the same forms
  const sinTipicos: PasoSimbolico = { ...vo, errores: [] };
  expect(v('-g_m*v_i*R_C', sinTipicos).tipo).toBe('falta');
  expect(v('g_m*v_i*(R_C||r_o)', sinTipicos).tipo).toBe('signo');
  expect(v('-2*g_m*v_i*(R_C||r_o)', vo).tipo).toBe('factor');
  const otra = v('-g_m*v_i*R_C*v_i/V_T', av);
  expect(otra.tipo).not.toBe('sobra');
  // a variable no relation binds can still be «sobra» (r_o in the gain at r_o → ∞)
  const s = v('-I_C*r_o/V_T', av);
  expect(s.tipo).toBe('sobra');
  // and «sobra», a syntax error and a class-file fault never cost the learner anything (Deduccion.svelte penaliza)
  expect(penaliza(s)).toBe(false);
  expect(penaliza(v('-g_m*(', vo))).toBe(false);
  expect(penaliza({ tipo: 'interno', mensaje: 'x' })).toBe(false);
  expect(penaliza(v('g_m*v_be*R_C', vo))).toBe(true);
  expect(penaliza(v('-g_m*v_be*R_C', vo))).toBe(true);
  // the reviewer's 41 forms (sim1.ts): none of the right ones is refused
  const bien = ['-g_m*v_be*(R_C||r_o)', 'v_o = −g_m v_be (R_C ‖ r_o)', '-g_m*v_i*(R_C||r_o)', '-g_m*v_be*(r_o||R_C)', '−g_m·v_be·R_C·r_o/(R_C+r_o)', '-g_m v_be R_C r_o/(R_C + r_o)', '-0,5*2*g_m*v_be*(R_C||r_o)', '-g_m*v_be*(R_C^-1 + r_o^-1)^-1', '-g_m*v_be/(1/R_C+1/r_o)'];
  for (const e of bien) expect(v(e, vo).tipo, e).toBe('bien');
  for (const e of ['-I_C*R_C/V_T', '-g_m*R_C', '-g_m*(R_C||r_o)', '-I_C*(R_C||r_o)/V_T', '-(I_C*R_C)/V_T', '-I_C*R_C*V_T^-1', '-I_C R_C/V_T', 'A_v=-I_C*R_C/V_T', 'Av = -I_C*R_C/V_T']) expect(v(e, av).tipo, e).toBe('bien');
});

test('hallazgo 1: el gemelo en Python liga los mismos puntos y el compilador revisa la coherencia de las relaciones', () => {
  const d = deduccion();
  const rel = { v_be: 'v_i', g_m: 'I_C/V_T' };
  const ts = puntos(d.variables, 'paso-vo', {}, 48, ordenRelaciones(rel, d.variables));
  const p = py(`import clases40_expr as x
d=json.load(sys.stdin); print(json.dumps(x.puntos(d['v'], 'paso-vo', {}, 48, x.orden_relaciones(d['r'], d['v']))))`, { v: d.variables, r: rel }) as Record<string, number>[];
  for (const k of [0, 17, 47]) for (const n of Object.keys(d.variables)) expect(p[k]![n]!).toBeCloseTo(ts[k]![n]!, 12);
  for (const k of [0, 17, 47]) {
    expect(ts[k]!.v_be).toBe(ts[k]!.v_i);
    expect(ts[k]!.g_m).toBeCloseTo(ts[k]!.I_C! / ts[k]!.V_T!, 15);
  }
  // incoherent relations: refused by the compiler's twin and by the app's revisarPaso alike
  const base = pasoDe(d, 'paso-vo');
  const casos: [Record<string, string>, Record<string, 'infinito'> | undefined, RegExp][] = [
    [{ g_m: 'I_C' }, undefined, /relaciones: «g_m = I_C» da A y g_m es S/],
    [{ v_be: 'v_i', v_i: 'v_be' }, undefined, /hay un ciclo entre v_be, v_i/],
    [{ x_y: 'v_i' }, undefined, /«x_y» no está en variables/],
    [{ r_o: 'R_C' }, { r_o: 'infinito' }, /r_o está ligada y no puede llevar limite/],
  ];
  for (const [r, limite, re] of casos) {
    const paso = { ...base, relaciones: r, limite };
    expect(revisarPaso(paso, d.variables).map((m) => m.mensaje).join(' | ')).toMatch(re);
    const m = py(`import clases40_expr as x
d=json.load(sys.stdin); print(json.dumps(x.revisar_paso(d['p'], d['v'])))`, { p: paso, v: d.variables }) as string[];
    expect(m.join(' | ')).toMatch(re);
  }
  // the compiled pilot: every asked step passes the app's own checks with its relations
  for (const id of ['paso-vo', 'paso-ganancia']) expect(revisarPaso(pasoDe(d, id), d.variables)).toEqual([]);
});

// ------------------------------------------------------------------ 2: the bounded search

test('hallazgo 2: la búsqueda de redes está acotada en tiempo y memoria, y el validador limita cuatro piezas', () => {
  const comoPiezas = (vs: number[]): PiezaDisponible[] => vs.map((v) => ({ item: `x${v}`, valor: v, tolerancia: null, cantidad: null, porConfirmar: false }));
  const casos: [string, PiezaDisponible[], number, boolean][] = [
    ['la semilla, 4 piezas', disponibles(inventarioVigente({}), 'resistencia'), 4, false],
    ['37 electrolíticos E12, 4 piezas', disponibles(SEMILLA, 'condensador', { serieEnRango: 'E12' }), 4, true],
    ['73 resistencias E12, 3 piezas', comoPiezas(valoresSerie('E12', 1, 1e6)), 3, false],
    ['73 resistencias E12, 4 piezas', comoPiezas(valoresSerie('E12', 1, 1e6)), 4, false],
  ];
  for (const [nombre, partes, N, cap] of casos) {
    const objetivo = cap ? 47e-6 : 5000;
    const t = performance.now();
    const c = combinaciones(partes, { maxPartes: N, objetivo, capacidad: cap });
    const ms = performance.now() - t;
    // (the review measured 36 s and 1,4 GB for the capacitors and 6,5 s for 73 resistors at three parts)
    expect(ms, `${nombre}: ${ms.toFixed(0)} ms`).toBeLessThan(1500);
    expect(c.length).toBeLessThanOrEqual(N * LIMITE_NIVEL + partes.length);
    // near the target there is a network within 1 %, every network fits N parts, values sorted
    expect(c.some((x) => Math.abs(x.valor / objetivo - 1) < 0.01), nombre).toBe(true);
    expect(c.every((x, i) => x.n <= N && (i === 0 || c[i - 1]!.valor <= x.valor))).toBe(true);
  }
  // a small inventory is searched exhaustively: every two-part value of three resistors is there
  const tres = comoPiezas([100, 220, 330]);
  const c2 = combinaciones(tres, { maxPartes: 2 });
  const esperados = new Set<number>([100, 220, 330]);
  for (const a of [100, 220, 330]) for (const b of [100, 220, 330]) (esperados.add(Number((a + b).toPrecision(9))), esperados.add(Number(((a * b) / (a + b)).toPrecision(9))));
  expect(new Set(c2.map((x) => Number(x.valor.toPrecision(9))))).toEqual(esperados);
  // a class's start design outside what the search keeps is still built from its parts
  const cat = catalogoPosicion(inventarioVigente({}), { valor: 'R', tipo: 'resistencia', rotulo: 'R' }, 4, 10);
  expect(combinacionInicial(cat, [1e6, 1e6, 1e6, 1e6])?.valor).toBe(4e6);
  // three equal parts in a list are in series (30 Ω), never 10 Ω + (10 Ω ∥ 10 Ω) = 15 Ω, which has the same leaves
  const cat3 = catalogoPosicion(inventarioVigente({}), { valor: 'R_E1', tipo: 'resistencia', rotulo: 'R' }, 3, 30);
  const tres10 = combinacionInicial(cat3, [10, 10, 10]);
  expect(tres10?.valor).toBeCloseTo(30, 9);
  expect(tres10?.red.t).toBe('serie');
  // the validator: four parts only with fewer than 30 on offer from the seed
  const r = py(`sys.argv = ['', ${JSON.stringify(RAIZ)}]
exec(open(${JSON.stringify(path.join(WEB, 'tests', 'clases40b', 'validar.py'))}).read().split('MEDIDA = ')[0])
d = {'especificaciones': [{'valor': 'A_v_L', 'min': -55, 'max': -45, 'rotulo': 'G', 'centrar': True}], 'variaciones': {'resistencias': 0.05}, 'max_partes': 4}
print(json.dumps([correr('diseno', dict(d, posiciones=[{'valor': 'R_C', 'tipo': 'resistencia', 'rotulo': 'R'}]), ['cap43#118'])['errores'],
                  correr('diseno', dict(d, posiciones=[{'valor': 'R_E', 'tipo': 'condensador', 'rotulo': 'C', 'serie': 'E12'}]), ['cap43#118'])['errores']]))`) as string[][];
  expect(r[0]!.join()).not.toMatch(/max_partes/);
  // (37 electrolytics E12 and the ceramic 104 of the book's appendix M, app40e)
  expect(r[1]!.join()).toMatch(/max_partes: con 4 piezas por posición, R_E ofrece 38 piezas del inventario \(como mucho 29\)/);
  // the design card searches after it is drawn, with a notice (never inside a derivation)
  const svelte = leer(path.join(WEB, 'src/componentes/clases40/widgets/Diseno.svelte'));
  expect(svelte).toContain('data-calculando');
  expect(svelte).toMatch(/setTimeout\(\(\) => \{\n\s+\/\/ [^\n]*\n\s+const r: Record<string, Catalogo> = datosAhora \? catalogosDiseno\(/);
});

// ------------------------------------------------------------------ 3: the compiler and invented values

test('hallazgo 3: el compilador rechaza los 25 valores inventados de la revisión, con un mensaje útil', () => {
  const fuente = leer(path.join(CONTENIDO, 'clases40', 'analogica.yaml'));
  // (app40e: rebuilt on the final pilot, contenido/clases40/analogica.yaml; each one keeps what the review's mutation
  // checked — an inventory value, a book value, a number in a text, a citation, a typical form, a reserved id…)
  const mutaciones: [string, string, string, RegExp][] = [
    ['inventario-inventado', 'valor: 5100, origen: inventario', 'valor: 4700, origen: inventario', /R_C: origen: inventario, pero el inventario del dueño no tiene una resistencia de 4,7 kΩ \(tiene 10 Ω/],
    ['inventario-absurdo', 'valor: 5100, origen: inventario', 'valor: 3.3e9, origen: inventario', /R_C: origen: inventario, pero el inventario del dueño no tiene una resistencia de 3300 MΩ/],
    ['vbe-suelto', 'valor: 0.65, libro: ["apN#124"]', 'valor: 0.66, libro: ["apN#124"]', /V_BE_p: ningún bloque citado escribe 0\.66 V con esas cifras y esa unidad/],
    ['beta-prefijo', 'valor: 290, libro: ["apN#90"]', 'valor: 0.29, libro: ["apN#90"]', /beta: ningún bloque citado escribe 0\.29 \(sin unidad\).*un valor sin unidad no lleva prefijo/],
    ['vbe-otro-bloque', 'valor: 0.65, libro: ["apN#124"]', 'valor: 0.0022, libro: ["cap12#104"]', /V_BE_p: ningún bloque citado escribe 0\.0022 V/],
    ['texto-inventado', 'da I_{C} = {{I_C}}, V_{BE}', 'da I_{C} = 37,5 mA, V_{BE}', /el número 37,5 no está/],
    ['entero-pequeno', 'V_{BB} = {{V_BB}} con', 'V_{BB} = 7 V con', /el número 7 no está/],
    ['fijar-inventado', 'R_C: [5100, 330], R_E1', 'R_C: [4700, 330], R_E1', /inicio\.R_C: el inventario del dueño no tiene una resistencia de 4,7 kΩ/],
    ['fijar-y-texto', '        objetivo: I_C\n', '        fijar: { R_E: 4700 }\n        objetivo: I_C\n', /tarjetas\[3\]\.fijar: R_E = 4700: el inventario del dueño no tiene/],
    ['pista-inventada', '"Divida v_{o} entre v_{i}: v_{be} = v_{i} se va."', '"Divida v_{o} entre v_{i}: con 4,7 kΩ da unos 180."', /el número 4,7 no está/],
    ['solucion-inventada', 'solucion: "A_{v} = −I_{C}·R_{C}/V_{T}: la caída', 'solucion: "A_{v} = −I_{C}·R_{C}/V_{T} ≈ −197,3: la caída', /el número −197,3 no está/],
    ['porque-inventado', 'porque: "β entra por la polarización (poco, aquí) y por la impedancia de entrada, r_{π} = β/g_{m}; la ganancia de tensión la da g_{m}."', 'porque: "Pasa de −197 a −98,6."', /el número −197 no está/],
    ['cita-rota', '"cap26#137": "Modelo de pequeña señal híbrido-π del BJT"', '"cap26#137": "Modelo de pequeña señal híbrido-π del BJT a 300 K"', /el bloque no contiene/],
    ['cita-inexistente', '"cap26#137": "Modelo de pequeña señal híbrido-π del BJT"', '"cap26#9999": "Modelo de pequeña señal híbrido-π del BJT"', /el bloque no existe/],
    ['tipico-igual', 'expr: "I_C*R_C/V_T"', 'expr: "-R_C*I_C/V_T"', /se daría por bueno/],
    ['bloque-reservado', 'id: escalera\n    titulo', 'id: examen\n    titulo', /id reservado/],
    ['guion-inventado', 'guion: ["Pida a la clase que escriba su estimación antes de enseñar el cálculo."]', 'guion: ["Diga que sale unos 0,43 mA."]', /el número 0,43 no está/],
    ['revelar-inventado', '{ texto: "La salida sale invertida: es el signo menos de la fórmula." }', '{ texto: "La salida sale invertida y unas 190 veces mayor." }', /el número 190 no está/],
    ['resumen-inventado', 'texto: "A_{v} = −I_{C}·R_{C}/V_{T}: depende de la corriente, no de β."', 'texto: "A_{v} = −I_{C}·R_{C}/V_{T}: en el montaje, unos −213."', /el número −213 no está/],
    ['titulo-num', 'titulo: "Antes de calcular la corriente"', 'titulo: "Antes de calcular la corriente: unos 12,5 µA"', /el número 12,5 no está/],
    ['estimar-comentario', 'bien: "Eso es: 0,16 V entre {{R_E}} son casi tres cuartos de miliamperio (V/kΩ = mA)."', 'bien: "Lo habitual es 0,45 mA."', /el número 0,45 no está/],
    ['estado-final-vacio', 'datos:\n          componente: BC547B\n', 'datos: {}\n        x_datos:\n          componente: BC547B\n', /«datos» vacío en un fichero con estado: final/],
    ['variables-dominio', 'R_C: { sim: "R_{C}", nombre: "resistencia de colector", unidad: Ω, min: 100, max: 100000, escala: log }', 'R_C: { sim: "R_{C}", nombre: "resistencia de colector", unidad: Ω, min: 1, max: 1.0000001 }', /R_C: el dominio de 1 a 1\.0000001 es demasiado estrecho/],
    ['numero-grande-sin-dec', 'pero es delicada.', 'pero es delicada, y el BC547B aguanta 45 V.', /el número 45 no está/],
    // (1 000 would be the model's f = 1000 Hz: a thousands separator is read as one number, 1 234)
    ['numero-con-mil', 'pero es delicada.', 'pero es delicada: 1 234 kΩ.', /el número 1234 no está/],
  ];
  expect(mutaciones).toHaveLength(25);
  const tmp = mkdtempSync(path.join(tmpdir(), 'clases40-mut-'));
  try {
    cpSync(path.join(CONTENIDO, 'clases40'), tmp, { recursive: true });
    for (const [nombre, viejo, nuevo, re] of mutaciones) {
      expect(fuente.includes(viejo), nombre).toBe(true);
      writeFileSync(path.join(tmp, 'analogica.yaml'), fuente.replace(viejo, nuevo));
      const r = spawnSync('python3', [path.join(CONTENIDO, 'clases40.py'), '--comprobar', '--fuentes', tmp], { encoding: 'utf8' });
      expect(r.status, `${nombre}: ${r.stdout.slice(-400)}`).toBe(1);
      expect(r.stdout, nombre).toMatch(re);
    }
    // the untouched copy passes (the pilot's own values: from the inventory, digits and units of the book)
    writeFileSync(path.join(tmp, 'analogica.yaml'), fuente);
    expect(spawnSync('python3', [path.join(CONTENIDO, 'clases40.py'), '--comprobar', '--fuentes', tmp], { encoding: 'utf8' }).status).toBe(0);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  // the compiler's seed is the app's (inventario.ts SEMILLA)
  const sem = py(`import clases40_inventario as i
print(json.dumps({'r': list(i.RESISTENCIAS), 'e': i.ELECTROLITICOS['desde'], 'h': i.ELECTROLITICOS['hasta'], 't': list(i.ELECTROLITICOS['tensiones'])}))`) as { r: number[]; e: number; h: number; t: number[] };
  expect(sem.r).toEqual(SEMILLA.filter((s) => s.tipo === 'resistencia').map((s) => s.valor));
  const el = SEMILLA.find((s) => s.id === 'c-electroliticos')!;
  expect([sem.e, sem.h, sem.t]).toEqual([el.desde, el.hasta, el.tensiones]);
});

// ------------------------------------------------------------------ 4: merges

let semilla = 12345;
const r = () => ((semilla = (semilla * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const ri = (n: number) => Math.floor(r() * n);
const opt = <T,>(f: () => T): T | undefined => (r() < 0.5 ? f() : undefined);
const canon = (x: unknown): string => JSON.stringify(x, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v));
function clase(): ItemClase {
  const o: Record<string, unknown> = { t: ri(10) };
  const p = opt(() => ({ valor: ri(5), t: ri(10), ...(r() < 0.4 ? { fijada: ri(10) } : {}) }));
  if (p) o.prediccion = p;
  for (const k of ['iniciada', 'completada', 'diagnosticoSaltado']) {
    const v = opt(() => ri(10));
    if (v !== undefined) o[k] = v;
  }
  const u = opt(() => ({ bloque: `b${ri(3)}`, n: ri(3), t: ri(10) }));
  if (u) o.ultimo = u;
  return o as unknown as ItemClase;
}
function tarjeta(): ItemTarjeta {
  const o: Record<string, unknown> = { t: ri(10) };
  for (const k of ['hecho', 'solucion']) {
    const v = opt(() => ri(10));
    if (v !== undefined) o[k] = v;
  }
  const pr = opt(() => ({ t: ri(5), bien: r() < 0.5 }));
  if (pr) o.primera = pr;
  const e = opt(() => ({ x: ri(3) }));
  if (e) {
    o.estado = e;
    if (r() < 0.6) o.estadoT = ri(10);
  }
  const re = opt(() => ({ valor: ri(3) }));
  if (re) {
    o.resultado = re;
    if (r() < 0.6) o.resultadoT = ri(10);
  }
  for (const k of ['intentos', 'pistas']) {
    const v = opt(() => ri(4));
    if (v !== undefined) o[k] = v;
  }
  return o as unknown as ItemTarjeta;
}
function examen(): ItemExamen {
  const partes: Record<string, Record<string, unknown>> = {};
  for (const id of ['a', 'b'])
    if (r() < 0.7) {
      const p: Record<string, unknown> = {};
      if (r() < 0.5) p.respuesta = `r${ri(3)}`;
      if (r() < 0.5) p.solucion = ri(10);
      if (r() < 0.5) p.planteamiento = `p${ri(2)}`;
      if (r() < 0.5) p.t = ri(4);
      partes[id] = p;
    }
  const o: Record<string, unknown> = { t: ri(10), inicio: ri(3), limite: 30 + ri(2), partes };
  if (r() < 0.5) o.entregado = ri(10);
  if (r() < 0.3) o.evaluado = ri(10);
  if (r() < 0.3) o.fueraDeTiempo = r() < 0.5;
  return o as unknown as ItemExamen;
}

test('hallazgo 4: las fusiones de tarjetas, clases y exámenes dan lo mismo en cualquier orden (propiedades al azar)', () => {
  const pruebas: [string, () => unknown, (a: never, b: never) => unknown][] = [
    ['clase', clase, unirItemClase],
    ['tarjeta', tarjeta, unirItemTarjeta],
    ['examen', examen, unirItemExamen],
    ['fichero, tarjeta', tarjeta, unirItemClasesSinId],
    ['fichero, clase', clase, unirItemClasesSinId],
  ];
  for (const [nombre, g, u] of pruebas) {
    const f = u as (a: unknown, b: unknown) => unknown;
    for (let k = 0; k < 6000; k++) {
      const a = g();
      const b = g();
      const c = g();
      const ab = canon(f(a, b));
      if (ab !== canon(f(b, a))) throw new Error(`${nombre} no conmutativa: ${canon([a, b])}`);
      // the three in all six orders
      const todos = [
        f(f(a, b), c),
        f(a, f(b, c)),
        f(f(b, a), c),
        f(f(c, a), b),
        f(b, f(c, a)),
        f(f(c, b), a),
      ].map(canon);
      if (new Set(todos).size !== 1) throw new Error(`${nombre} no asociativa: ${canon([a, b, c])}`);
      if (canon(f(a, a)) !== canon(a)) throw new Error(`${nombre} no idempotente: ${canon(a)}`);
    }
  }
  // the reviewer's case (fusion2.ts): measured last at t = 300 on A, first at t = 100 on B — the newest result stays
  const A: ItemTarjeta = { t: 300, hecho: 300, resultado: { valor: -71, incertidumbre: 3, unidad: '' }, resultadoT: 300, estado: { m: 'A' }, estadoT: 300 };
  const B: ItemTarjeta = { t: 400, hecho: 100, resultado: { valor: -60, incertidumbre: 3, unidad: '' }, resultadoT: 100, pistas: 1, estado: { m: 'B' }, estadoT: 100 };
  expect(unirItemTarjeta(A, B).resultado?.valor).toBe(-71);
  expect(unirItemTarjeta(B, A).resultado?.valor).toBe(-71);
  expect(unirItemTarjeta(A, B).estado).toEqual({ m: 'A' });
  // the prediction locked when the class began stays against a later one of a device that did not know it
  const CA: ItemClase = { t: 60, prediccion: { valor: -100, t: 50, fijada: 60 }, iniciada: 60 };
  const CB: ItemClase = { t: 70, prediccion: { valor: -20, t: 70 } };
  expect(unirItemClase(CA, CB).prediccion?.valor).toBe(-100);
  expect(unirItemClase(CB, CA).prediccion?.valor).toBe(-100);
  // two locks: the earliest; two predictions in the same millisecond: the same one on every device
  expect(unirItemClase({ t: 9, prediccion: { valor: 1, t: 5, fijada: 8 } }, { t: 9, prediccion: { valor: 2, t: 6, fijada: 7 } }).prediccion?.valor).toBe(2);
  const X: ItemClase = { t: 5, prediccion: { valor: 1, t: 5 }, iniciada: 3 };
  const Y: ItemClase = { t: 5, prediccion: { valor: 2, t: 5 }, iniciada: 4 };
  expect(canon(unirItemClase(X, Y))).toBe(canon(unirItemClase(Y, X)));
  // the other stores keep their properties
  const etapa = () => ({ t: ri(9), marcas: Object.fromEntries(['m', 'n'].filter(() => r() < 0.6).map((k) => [k, { v: r() < 0.5, t: ri(5) }])), ...(r() < 0.5 ? { medida: { valor: ri(4), t: ri(5) } } : {}) });
  const diag = () => ({ t: ri(9), respuestas: { q: { bien: r() < 0.5 } }, ...(r() < 0.5 ? { terminado: ri(9) } : {}) });
  const error = () => ({ t: ri(9), eventos: Array.from({ length: ri(3) }, () => ({ o: `o${ri(3)}`, t: ri(9) })) });
  for (const [g, f] of [[etapa, unirItemEtapa], [diag, unirItemDiagnostico], [error, unirItemError]] as const)
    for (let k = 0; k < 2000; k++) {
      const a = g() as never;
      const b = g() as never;
      const c = g() as never;
      const u = f as (x: never, y: never) => never;
      expect(canon(u(a, b))).toBe(canon(u(b, a)));
      expect(canon(u(u(a, b), c))).toBe(canon(u(a, u(b, c))));
    }
  // the sync engine passes the item's id: a class and a card validated and merged by it (registro.svelte.ts)
  const vistos: string[] = [];
  const unidos = fusionarColecciones(
    { analogica: { t: 1, v: { t: 1, iniciada: 1 } }, 'analogica/x': { t: 1, v: { t: 1, hecho: 1 } } },
    { analogica: { t: 2, v: { t: 2, completada: 2 } }, 'analogica/x': { t: 2, v: { t: 2, intentos: 1 } } },
    { unir: (a, b, id) => (vistos.push(id ?? ''), id!.includes('/') ? unirItemTarjeta(a as ItemTarjeta, b as ItemTarjeta) : unirItemClase(a as ItemClase, b as ItemClase)), valido: (v, id) => itemClasesValido(id!, v) },
  );
  expect(vistos.sort()).toEqual(['analogica', 'analogica/x']);
  expect((unidos.analogica as { v: ItemClase }).v).toMatchObject({ iniciada: 1, completada: 2 });
  expect((unidos['analogica/x'] as { v: ItemTarjeta }).v).toMatchObject({ hecho: 1, intentos: 1 });
  expect(leer(path.join(WEB, 'src/lib/sincronizacion/registro.svelte.ts'))).toMatch(/valido: \(v, id\) => \(id === undefined \? itemClaseValido\(v\) \|\| itemTarjetaValido\(v\) : itemClasesValido\(id, v\)\)/);
});

// ------------------------------------------------------------------ 5 and passive cards: what an answer does

test('hallazgo 5 y tarjetas pasivas: un diseño que falla deja la tarjeta abierta, «Céntrelo» es solución vista, leer no da XP', () => {
  // a failed check: counted, not done (so the next right one still gives XP)
  expect(efectoCompletar({ bien: false, conResultado: true })).toEqual({ responder: false, hecha: false, solucion: false });
  expect(efectoCompletar({ bien: true, conResultado: true })).toEqual({ responder: true, hecha: true, solucion: false });
  // «Céntrelo» applied: a solution seen, the card not done by it
  expect(efectoCompletar({ solucion: true, conResultado: false })).toEqual({ responder: null, hecha: false, solucion: true });
  // a card only read (datasheet, safety, the ladder seen) and a measurement published: done, never graded
  expect(efectoCompletar({ conResultado: true })).toEqual({ responder: null, hecha: true, solucion: false });
  expect(efectoCompletar({ conResultado: false })).toEqual({ responder: null, hecha: true, solucion: false });
  const w = (f: string) => leer(path.join(WEB, 'src/componentes/clases40/widgets', f));
  for (const f of ['Hoja.svelte', 'Seguridad.svelte', 'Escalera.svelte']) expect(w(f), f).not.toMatch(/completar\(\{ bien: true/);
  expect(w('Diseno.svelte')).toMatch(/function probarSugerencia\(sg: Sugerencia\) \{\n\s+poner\(sg\.diseno\);\n[^]*?completar\(\{ solucion: true \}\);/);
  expect(leer(path.join(WEB, 'src/lib/clases40/almacenes.svelte.ts'))).toContain('efectoCompletar({ bien: r.bien, solucion: r.solucion, conResultado })');
  // an estimate: the first check graded; a wrong one shows the result (its solution); a second check never grades
  expect(efectoEstimar(false, true)).toEqual({ responder: true, solucion: false, hecha: true });
  expect(efectoEstimar(false, false)).toEqual({ responder: false, solucion: true, hecha: true });
  expect(efectoEstimar(true, true)).toEqual({ responder: null, solucion: false, hecha: true });
  // «Rompa el último supuesto»: moving the control notes nothing; only the learner's «no contaba con ello»
  const esc = w('Escalera.svelte');
  expect(esc.match(/anotarError\(/g)).toHaveLength(1);
  expect(esc).toMatch(/if \(!si && rp\?\.error\) anotarError\(rp\.error\);/);
  // the whole design counts the parts: two positions taking the one 10 kΩ he has are two
  const partes: PiezaDisponible[] = [{ item: 'r-10000', valor: 10000, tolerancia: null, cantidad: 1, porConfirmar: false }];
  const una = { partes, combinacion: { red: { t: 'pieza' as const, i: 0 }, usos: new Map([[0, 1]]), n: 1, valor: 10000, texto: '10 kΩ' } };
  const d: Diseno = { R_1: una, R_2: una };
  const pos = [
    { valor: 'R_1', tipo: 'resistencia' as const, rotulo: 'R₁' },
    { valor: 'R_2', tipo: 'resistencia' as const, rotulo: 'R₂' },
  ];
  expect(excesoCantidades(d, pos)).toEqual([{ tipo: 'resistencia', valor: 10000, usadas: 2, tiene: 1 }]);
  expect(excesoCantidades({ R_1: una }, pos)).toEqual([]);
  // removing a part the learner added asks first and can be undone
  const inv = leer(path.join(WEB, 'src/componentes/clases40/widgets/partes/Inventario.svelte'));
  for (const x of ['data-confirmar-quitar', 'data-deshacer-quitar', 'data-restaurar-propia']) expect(inv).toContain(x);
});

// ------------------------------------------------------------------ 6: Tauri

test('hallazgo 6: la proyección en Tauri — el aula solo escucha; las órdenes de la app y los aparatos, solo la ventana principal', () => {
  const cap = (f: string) => JSON.parse(leer(path.join(RAIZ, 'src-tauri', 'capabilities', f))) as { windows: string[]; permissions: string[]; description: string };
  const ficheros = readdirSync(path.join(RAIZ, 'src-tauri', 'capabilities'));
  expect(ficheros).not.toContain('proyeccion.json');
  const aula = cap('proyeccion-aula.json');
  expect(aula.windows).toEqual(['aula']);
  expect(aula.permissions).toEqual(['core:event:default']);
  const principal = cap('proyeccion-principal.json');
  expect(principal.windows).toEqual(['main']);
  expect(principal.permissions).toEqual(expect.arrayContaining(['core:webview:allow-create-webview-window', 'core:window:allow-close', 'core:window:allow-set-focus', 'core:window:allow-set-fullscreen']));
  expect(principal.description).toContain('aula.html');
  // no other capability names the audience's window; the instruments' plugins stay with the main window
  for (const f of ficheros.filter((x) => x !== 'proyeccion-aula.json')) expect(cap(f).windows, f).toEqual(['main']);
  for (const f of ['fnirsi.json', 'brymen.json']) expect(cap(f).permissions.every((p) => p.startsWith(f.replace('.json', ':')))).toBe(true);
  // the app's own commands: declared in the app manifest (build.rs), granted only in default.json (main)
  const lib = leer(path.join(RAIZ, 'src-tauri', 'src', 'lib.rs'));
  const handler = lib.slice(lib.indexOf('generate_handler!['), lib.indexOf('])', lib.indexOf('generate_handler![')));
  const declaradas = [...handler.matchAll(/::(\w+)/g)].map((m) => m[1]!);
  expect(declaradas.sort()).toEqual(['abrir_fichero_elegido', 'enlace_pendiente', 'fallos_nativos', 'guardar_fichero_elegido']);
  const build = leer(path.join(RAIZ, 'src-tauri', 'build.rs'));
  for (const c of declaradas) {
    expect(build).toContain(`"${c}"`);
    expect(cap('default.json').permissions).toContain(`allow-${c.replace(/_/g, '-')}`);
    for (const f of ficheros.filter((x) => x !== 'default.json')) expect(cap(f).permissions, f).not.toContain(`allow-${c.replace(/_/g, '-')}`);
  }
  expect(build).toContain('AppManifest::new().commands(');
  // the presenter puts the audience's window full screen (on a second display), Esc there asks it out, the end closes it
  const proy = leer(path.join(WEB, 'src/lib/clases40/proyeccion.ts'));
  expect(proy).toContain('w.setFullscreen(true)');
  expect(leer(path.join(WEB, 'src/componentes/clases40/AulaPagina.svelte'))).toContain("canal.enviar({ tipo: 'salir-pantalla-completa', curso })");
  const presentador = leer(path.join(WEB, 'src/componentes/clases40/Proyeccion.svelte'));
  expect(presentador).toContain("m.tipo === 'salir-pantalla-completa'");
  expect(presentador).toMatch(/onDestroy\(\(\) => \{[^]*?aula\?\.cerrar\(\);\n  \}\);/);
});

// ------------------------------------------------------------------ 7: the Presentation API

test('hallazgo 7: la Presentation API no se corta por tiempo y la ventana se abre dentro del clic', async () => {
  const g = globalThis as unknown as Record<string, unknown>;
  const antes = { window: g.window, location: g.location };
  let abiertas = 0;
  let resolver: ((c: unknown) => void) | null = null;
  let rechazar: ((e: Error) => void) | null = null;
  let disponible = true;
  class Peticion {
    constructor(public urls: string[]) {}
    start() {
      return new Promise((ok, no) => ((resolver = ok), (rechazar = no)));
    }
    getAvailability() {
      return Promise.resolve({ value: disponible, onchange: null });
    }
  }
  try {
    g.location = { href: 'http://localhost/index.html' };
    g.window = { PresentationRequest: Peticion, open: () => (abiertas++, { close() {} }), location: g.location };
    // a display available: start() is asked and waited for as long as the teacher takes
    let p = prepararPresentacion('analogica')!;
    await Promise.resolve();
    await Promise.resolve();
    expect(p.disponible).toBe(true);
    const a = await abrirAula('analogica', p);
    expect(a.como).toBe('presentacion-esperando');
    expect(abiertas).toBe(0);
    await new Promise((ok) => setTimeout(ok, 3500));
    const enviados: string[] = [];
    resolver!({ state: 'connected', send: (s: string) => enviados.push(s), terminate() {} });
    const c = await a.conexion!;
    expect(c.como).toBe('presentacion');
    c.enviar!('hola');
    expect(enviados).toEqual(['hola']);
    // no display: a window, opened before anything is awaited (inside the click)
    disponible = false;
    p = prepararPresentacion('analogica')!;
    await Promise.resolve();
    await Promise.resolve();
    expect(p.disponible).toBe(false);
    const promesa = abrirAula('analogica', p);
    expect(abiertas).toBe(1);
    expect((await promesa).como).toBe('ventana');
    // the teacher cancels the picker: said, and the window offered by another click
    disponible = true;
    p = prepararPresentacion('analogica')!;
    const b = await abrirAula('analogica', p);
    expect(b.como).toBe('presentacion-esperando');
    rechazar!(new Error('NotAllowedError'));
    expect((await b.conexion!).como).toBe('presentacion-cancelada');
    expect(abiertas).toBe(1);
  } finally {
    g.window = antes.window;
    g.location = antes.location;
  }
  expect(leer(path.join(WEB, 'src/lib/clases40/proyeccion.ts'))).not.toMatch(/setTimeout\(\(\) => no\(new Error\('sin pantalla'\)\)/);
});

// ------------------------------------------------------------------ 8: the numeric hint

test('hallazgo 8: la pista con números nombra solo las variables de la esperada y de la del lector', () => {
  const d = deduccion();
  const vo = pasoDe(d, 'paso-vo');
  const v = comprobarPaso('-g_m*v_be*R_C^2/(R_C+r_o)', vo, d.variables);
  expect(v.tipo).toBe('distinta');
  const fmt = (x: number, u: string) => `${x.toPrecision(3)} ${u}`;
  const pn = pistaNumerica(v as Extract<typeof v, { tipo: 'distinta' }>, d.variables, fmt)!;
  for (const s of ['g_{m} =', 'v_{be} =', 'R_{C} =', 'r_{o} =']) expect(pn).toContain(s);
  for (const s of ['I_{C} =', 'V_{T} =', 'v_{i} =']) expect(pn).not.toContain(s);
  // (the reviewer's pista.ts, without relations)
  const sinRel = comprobarPaso('-g_m*v_be*R_C^2/(R_C+r_o)', { ...vo, relaciones: undefined }, d.variables);
  expect(pistaNumerica(sinRel as Extract<typeof sinRel, { tipo: 'distinta' }>, d.variables, fmt)).not.toContain('I_{C}');
});

// ------------------------------------------------------------------ 9: the reference's uncertainty

test('hallazgo 9: la referencia del modelo lleva su incertidumbre (GUM de las variaciones de la clase) o dice que es exacta', () => {
  const m: ModeloLigero = { valores: { R_C: { valor: 5100, unidad: 'Ω' }, I_C: { valor: 4e-4, unidad: 'A' }, V_T: { valor: 0.02585, unidad: 'V' } }, calculos: { A_v: { expr: '-I_C*R_C/V_T' } } };
  const valores = compilarLigero(m).evaluar({});
  const b = incertidumbreDeCalculo(m, valores, 'A_v', { R_C: 0.05, I_C: { mas_menos: 2e-5 } }, '')!;
  const a = valores.A_v!;
  // A_v ∝ R_C·I_C: u_c = |A|·√((0,05/√3)² + ((2e-5/4e-4)/√3)²), k = 2 (type B only)
  const uc = Math.abs(a) * Math.hypot(0.05 / Math.sqrt(3), 0.05 / Math.sqrt(3));
  expect(b.uc).toBeCloseTo(uc, 6);
  expect(b.k).toBeCloseTo(2, 3);
  const con = compararConReferencia(a + 1.5 * b.U, b.U / 2, a, b.U, { medido: 'su banco', referencia: 'el modelo' });
  expect(con.texto).toContain(`± `);
  expect(con.texto).not.toContain('se toma como exacta');
  expect(con.Ud).toBeCloseTo(Math.hypot(b.U, b.U / 2), 9);
  // without variations, or a simulation: exact, and said
  expect(incertidumbreDeCalculo(m, valores, 'A_v', undefined, '')).toBeNull();
  expect(compararConReferencia(-75, 3, -80, 0, { medido: 'su banco', referencia: 'el modelo' }).texto).toContain('el modelo se toma como exacta');
  expect(diferenciaReal(-80, -75, 3)!.texto).toContain('la simulación se toma como exacta');
  // the validator: variations on a model reference, refused on a simulation
  const r = py(`sys.argv = ['', ${JSON.stringify(RAIZ)}]
exec(open(${JSON.stringify(path.join(WEB, 'tests', 'clases40b', 'validar.py'))}).read().split('r = {')[0])
d = {'magnitud': {'rotulo': 'Ganancia', 'unidad': ''}, 'medida': MEDIDA}
print(json.dumps([correr('incertidumbre', dict(d, referencias=[{'calculo': 'A_v_L', 'rotulo': 'El modelo', 'variaciones': {'R_C': 0.05, 'beta': {'min': 200, 'max': 450}}}]), ['cap43#118'])['errores'],
                  correr('incertidumbre', dict(d, referencias=[{'calculo': 'A_v_L', 'rotulo': 'El modelo', 'variaciones': {'A_v': 0.05}}]), ['cap43#118'])['errores']]))`) as string[][];
  expect(r[0]).toEqual([]);
  expect(r[1]!.join()).toMatch(/A_v/);
  expect(leer(path.join(WEB, 'src/componentes/clases40/widgets/Incertidumbre.svelte'))).toContain('incertidumbreDeCalculo(clase.modelo, vals, r.calculo, variaciones, unidad)');
});

// ------------------------------------------------------------------ 10: the closing problem

test('hallazgo 10: el problema de cierre está en clases-examenes y su solución vista no se pierde al fusionar', () => {
  expect(idCierre('analogica')).toBe('analogica/cierre');
  const A: ItemExamen = { t: 5, inicio: 1, limite: 8, partes: { 'cierre-a': { solucion: 3, t: 3 } } };
  const B: ItemExamen = { t: 9, inicio: 1, limite: 8, partes: { 'cierre-a': { respuesta: '0,4 mA', t: 9 } }, entregado: 8 };
  const u = unirItemExamen(A, B);
  expect(u.partes['cierre-a']).toEqual({ respuesta: '0,4 mA', t: 9, solucion: 3 });
  expect(unirItemExamen(B, A)).toEqual(u);
  expect(itemExamenValido(u)).toBe(true);
  const cierre = leer(path.join(WEB, 'src/componentes/clases40/Cierre.svelte'));
  expect(cierre).toContain('guardarExamen(idCierre(d.curso)');
  expect(cierre).not.toContain("guardarEstado(d.curso, 'cierre'");
  // an exam simulation's list leaves the closing attempt out
  expect(leer(path.join(WEB, 'src/lib/clases40/almacenes.svelte.ts'))).toContain('k.startsWith(`${curso}/`) && k !== idCierre(curso)');
});

// ------------------------------------------------------------------ the minor findings

test('menores: los gemelos ante 1e999 y una entrada hostil, la posición del error, «leída como» y «equivale a»', () => {
  const d = deduccion();
  const vo = pasoDe(d, 'paso-vo');
  // 1e999: an unreadable number in both checkers
  expect(() => analizar('1e999')).toThrow(ErrorExpresion);
  const casos = ['1e999', '('.repeat(5000) + 'x' + ')'.repeat(5000), 'a'.repeat(200000), '-'.repeat(100000) + 'x', 'x^'.repeat(50000) + 'x', 'x||'.repeat(100000) + 'x', '('.repeat(MAX_PROFUNDIDAD + 1) + 'x' + ')'.repeat(MAX_PROFUNDIDAD + 1), '-'.repeat(MAX_PROFUNDIDAD + 1) + 'x'];
  const pyR = py(`import clases40_expr as x
out = []
for s in json.load(sys.stdin):
    try:
        x.analizar(s); out.append('ok')
    except x.ErrorExpresion as e:
        out.append('ErrorExpresion')
print(json.dumps(out))`, casos) as string[];
  for (const [i, s] of casos.entries()) {
    const t = performance.now();
    let ts = 'ok';
    try {
      analizar(s);
    } catch (e) {
      ts = e instanceof ErrorExpresion ? 'ErrorExpresion' : `${(e as Error).constructor.name}`;
    }
    expect(ts, `caso ${i}`).toBe('ErrorExpresion');
    expect(pyR[i], `caso ${i} en Python`).toBe('ErrorExpresion');
    expect(performance.now() - t).toBeLessThan(200);
  }
  expect(() => analizar('x'.repeat(MAX_LONGITUD))).not.toThrow();
  expect(leer(path.join(WEB, 'src/componentes/clases40/tarjetas/Deduccion.svelte'))).toContain('maxlength={MAX_LONGITUD}');
  // a step of a broken class file: a verdict, not an exception
  const roto = comprobarPaso('g_m', { ...vo, esperada: '-g_m*(' }, d.variables);
  expect(roto.tipo).toBe('interno');
  // the position of a syntax error in what the learner wrote («v_o =» and Unicode signs included)
  const e1 = comprobarPaso('v_o = −g_m·v_be·)', vo, d.variables);
  expect(e1.tipo === 'sintaxis' && e1.pos).toBe('v_o = −g_m·v_be·)'.indexOf(')'));
  const e2 = comprobarPaso('R₁ ‖ ‖', vo, d.variables);
  expect(e2.tipo === 'sintaxis' && e2.pos).toBe(5);
  // how it was read, and «equivale a» another accepted form (the class's `muestra`), not the one written
  const l = comprobarPaso('-g_m*v_be*(R_C||r_o)/2', vo, d.variables);
  expect(l.leida).toBe('−g_{m}·v_{be}·(R_{C} ∥ r_{o})/2');
  const b1 = comprobarPaso('-g_m*v_be*(R_C||r_o)', vo, d.variables);
  expect(b1.tipo === 'bien' && b1.forma).toBe('−g_{m}·v_{be}·R_{C}·r_{o}/(R_{C} + r_{o})');
  const b2 = comprobarPaso('-g_m*v_be*R_C*r_o/(R_C+r_o)', vo, d.variables);
  expect(b2.tipo === 'bien' && b2.forma).toBe('−g_{m}·v_{be}·(R_{C} ∥ r_{o})');
  expect(comprobarPaso('-g_m*v_be*(R_C||r_o)', { ...vo, muestra: '-g_m*v_i*(R_C||r_o)', equivalentes: [...(vo.equivalentes ?? []), '-g_m*v_i*(R_C||r_o)'] }, d.variables)).toMatchObject({ tipo: 'bien', forma: '−g_{m}·v_{i}·(R_{C} ∥ r_{o})' });
  // an exam part's expression: the same seed (its id) in the compiler and in Problema.svelte
  expect(leer(path.join(WEB, 'src/componentes/clases40/Problema.svelte'))).toContain('comprobarPaso(x, { id: p.id,');
  expect(leer(path.join(CONTENIDO, 'clases40.py'))).toContain("paso = {'id': str(semilla)");
  const parte = piloto().clase.bloques.find((b) => b.id === 'cierre') as unknown as { problema: { partes: { id: string; respuesta?: { tipo: string; variables: Record<string, DominioVariable>; esperada: string; equivalentes: string[]; pide?: string } }[] } };
  const pb = parte.problema.partes.find((p) => p.respuesta?.tipo === 'expresion')!;
  expect(revisarPaso({ id: pb.id, esperada: pb.respuesta!.esperada, equivalentes: pb.respuesta!.equivalentes, pide: pb.respuesta!.pide }, pb.respuesta!.variables)).toEqual([]);
});

test('menores: la pantalla del aula — mensajes comprobados, el signo solo si se mide, «(recortada)»; usted, 48 px y opciones', () => {
  const e = estadoInicial('analogica', 'oscuro');
  expect(mensajeValido({ tipo: 'estado', estado: e })).toBe(true);
  expect(mensajeValido({ tipo: 'estado', estado: { ...e, curso: '../x' } })).toBe(false);
  expect(mensajeValido({ tipo: 'estado', estado: { ...e, paso: -1 } })).toBe(false);
  expect(mensajeValido({ tipo: 'estado', estado: { ...e, trazas: [Array(MAXIMO_PUNTOS_TRAZA + 1).fill(0.5), null] } })).toBe(false);
  expect(mensajeValido({ tipo: 'estado', estado: { ...e, trazas: [Array(MAXIMO_PUNTOS_TRAZA).fill(0.5), [2]] } })).toBe(false);
  expect(mensajeValido({ tipo: 'estado', estado: { ...e, trazas: [Array(MAXIMO_PUNTOS_TRAZA).fill(0.5), null] } })).toBe(true);
  expect(mensajeValido({ tipo: 'estado', estado: { ...e, lecturas: [{ rotulo: 'x', texto: 'y'.repeat(81), vivo: true }] } })).toBe(false);
  expect(mensajeValido({ tipo: 'estado', estado: { ...e, lecturas: Array(13).fill({ rotulo: 'x', texto: 'y', vivo: true }) } })).toBe(false);
  expect(mensajeValido({ tipo: 'hola', curso: 'analogica' })).toBe(true);
  expect(mensajeValido({ tipo: 'otra', curso: 'analogica' })).toBe(false);
  expect(mensajeValido({ tipo: 'salir-pantalla-completa', curso: 'analogica' })).toBe(true);
  // the gain's sign from the two traces' phase, or none
  const seno = (k: number, f = 1) => Uint8Array.from({ length: 300 }, (_, i) => Math.round(128 + k * 100 * Math.sin((2 * Math.PI * f * i) / 75)));
  expect(signoMedido({ muestras: seno(1), tick: 5 }, { muestras: seno(-1), tick: 5 })).toBe(-1);
  expect(signoMedido({ muestras: seno(1), tick: 5 }, { muestras: seno(0.5), tick: 5 })).toBe(1);
  expect(signoMedido({ muestras: seno(1), tick: 5 }, { muestras: seno(-1), tick: 6 })).toBeNull();
  expect(signoMedido({ muestras: seno(1), tick: 5 }, { muestras: seno(1, 7.3), tick: 5 })).toBeNull();
  const vivas = leer(path.join(WEB, 'src/lib/clases40/lecturas-vivas.ts'));
  expect(vivas).toContain("const recortada = a.saturada || b.saturada ? ' (recortada)' : '';");
  expect(vivas).toContain('en módulo');
  expect(vivas).not.toContain('l.signo * pa');
  // «usted» in the pilot
  const yaml = leer(path.join(CONTENIDO, 'clases40', 'analogica.yaml'));
  // (app40e: phrases of the final pilot)
  expect(yaml).toContain('titulo: "Conecte la carga de {{R_L}} a la salida, tras C_{out}.');
  expect(yaml).toContain('titulo: "Quite el condensador C_{E} del emisor.');
  expect(yaml).toContain('titulo: "Escriba usted la tensión de salida v_{o}"');
  expect(yaml).toContain('aviso: "Conteste antes de mirar el circuito."');
  // (the book goes by «tú»: its literal quotations in the map `libro` are left out)
  const propio = yaml.split('\n').filter((l) => !/^\s+"[A-Za-z0-9-]+#\d+": /.test(l)).join('\n');
  expect(propio).not.toMatch(/\b(escribe|calcula|mide|conecta|cambia|pon) tú\b|\btu banco\b|\btus resistencias\b/i);
  // touch targets of 48 px in the classes' components and the inventory in «Banco»
  const carpeta = path.join(WEB, 'src/componentes/clases40');
  const todos = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? todos(path.join(d, x.name)) : x.name.endsWith('.svelte') ? [path.join(d, x.name)] : []));
  for (const f of [...todos(carpeta), path.join(WEB, 'src/componentes/banco25b/PaginaBanco.svelte')]) expect(leer(f), path.relative(WEB, f)).not.toMatch(/min-height: (3\d|4[0-7])px/);
  // options that answer at once are pressed buttons, not a radio group without arrow keys
  for (const f of todos(carpeta)) expect(leer(f), path.relative(WEB, f)).not.toMatch(/role="radio"|role="radiogroup"/);
  expect(leer(path.join(carpeta, 'tarjetas/Concepto.svelte'))).toContain('aria-pressed={elegida}');
  // the owner's note on the FNIRSI multimeter's input, wherever a class's bench uses the FNIRSI
  expect(leer(path.join(carpeta, 'MapaClase.svelte'))).toContain('data-aislamiento-fnirsi');
  expect(leer(path.join(carpeta, 'widgets/partes/MedidaBanco.svelte'))).toContain("receta.instrumento === 'fnirsi' || receta.figura.requiere.fnirsi");
});

// ================================================================== second review (app40d)

import { Buscador, combinaciones as combinar2 } from '../src/lib/clases40/widgets/combinaciones.ts';
import { centrar, cercanas, catalogosDiseno, valoresQueCentran, type DatosDiseno } from '../src/lib/clases40/widgets/diseno.ts';
import { monitorDelAula, posicionEnMonitor } from '../src/lib/clases40/proyeccion.ts';
import { itemValido, nuevoItem, textoItem, TIPOS_PIEZA, type ItemInventario } from '../src/lib/clases40/widgets/inventario.ts';
import { puntosParte, unirParteIntento } from '../src/lib/clases40/progreso.ts';

/** The reviewer's variables (r2rel.ts) with g_m's domain wide enough for I_C/V_T (the pilot's, after this review). */
const VARS2: Record<string, DominioVariable> = {
  g_m: { sim: 'g_{m}', unidad: 'S', min: 0.0001, max: 10, escala: 'log' },
  v_be: { sim: 'v_{be}', unidad: 'V', min: -0.005, max: 0.005 },
  v_i: { sim: 'v_{i}', unidad: 'V', min: -0.005, max: 0.005 },
  R_C: { sim: 'R_{C}', unidad: 'Ω', min: 100, max: 100000, escala: 'log' },
  r_o: { sim: 'r_{o}', unidad: 'Ω', min: 10000, max: 10000000, escala: 'log' },
  I_C: { sim: 'I_{C}', unidad: 'A', min: 0.00001, max: 0.1, escala: 'log' },
  V_T: { sim: 'V_{T}', unidad: 'V', min: 0.02, max: 0.03 },
};
const REL2 = { v_be: 'v_i', g_m: 'I_C/V_T' };
const revisarPy = (paso: PasoSimbolico, vars: Record<string, DominioVariable>) =>
  py(`import clases40_expr as x
d=json.load(sys.stdin); print(json.dumps(x.revisar_paso(d['p'], d['v'])))`, { p: paso, v: vars }) as string[];

test('segunda revisión 1: una relación no da por buena la respuesta del paso que la define (TS y Python)', () => {
  const gm: PasoSimbolico = { id: 'paso-gm', pide: 'g_m', unidad: 'S', esperada: 'I_C/V_T', relaciones: REL2 };
  const vb: PasoSimbolico = { id: 'paso-vbe2', pide: 'v_be', unidad: 'V', esperada: 'v_i', relaciones: REL2 };
  // the checker: the bare name of what the step asks for is not an answer (and costs nothing)
  for (const [p, bare, bien] of [[gm, 'g_m', 'I_C/V_T'], [vb, 'v_be', 'v_i']] as const) {
    const v = comprobarPaso(bare, p, VARS2);
    expect(v.tipo, bare).toBe('circular');
    expect(penaliza(v)).toBe(false);
    expect(comprobarPaso(`${p.pide} = ${bare}`, p, VARS2).tipo).toBe('circular');
    expect(comprobarPaso(bien, p, VARS2).tipo).toBe('bien');
  }
  // a step that asks for something else, whose expected form is just a bound variable: the bare name is refused too
  const otro: PasoSimbolico = { id: 'paso-x', pide: 'x', unidad: 'S', esperada: 'I_C/V_T', relaciones: REL2 };
  expect(comprobarPaso('g_m', otro, VARS2).tipo).toBe('circular');
  // the compiler (the app's revisarPaso and the Python twin): such a relation and such an expected form are refused
  for (const p of [gm, vb]) {
    const ts = revisarPaso(p, VARS2).map((m) => m.mensaje);
    const pyy = revisarPy(p, VARS2);
    for (const l of [ts, pyy]) {
      expect(l.join(' | ')).toMatch(new RegExp(`liga lo que este paso pide \\(${p.pide}\\): escribir solo ${p.pide} se daría por bueno`));
      expect(l.join(' | ')).toMatch(/la esperada equivale a \w+, que una relación liga/);
    }
    expect(pyy).toEqual(ts);
  }
  expect(revisarPaso(otro, VARS2).map((m) => m.mensaje).join()).toMatch(/la esperada equivale a g_m/);
  // the pilot's steps pass, and its g_m domain now holds I_C/V_T (up to 5 S)
  const d = deduccion();
  expect(d.variables.g_m!.max).toBeGreaterThanOrEqual(5);
  for (const id of ['paso-vo', 'paso-ganancia']) {
    expect(revisarPaso(pasoDe(d, id), d.variables)).toEqual([]);
    expect(revisarPy(pasoDe(d, id), d.variables)).toEqual([]);
  }
});

test('segunda revisión, menor: el valor de una variable ligada cae en su dominio (v_be = 1000·v_i, r_o = R_C·10⁹)', () => {
  const vo: PasoSimbolico = { id: 'paso-vo', pide: 'v_o', unidad: 'V', esperada: '-g_m*v_be*(R_C||r_o)', equivalentes: ['-g_m*v_be*R_C*r_o/(R_C + r_o)'], relaciones: REL2 };
  expect(revisarPaso(vo, VARS2)).toEqual([]);
  for (const [rel, re] of [
    [{ v_be: '1000*v_i', g_m: 'I_C/V_T' }, /«v_be = 1000\*v_i» da v_be = [-\d.e]+, fuera de su dominio \(-0\.005 a 0\.005\)/],
    [{ ...REL2, r_o: 'R_C*1e9' }, /«r_o = R_C\*1e9» da r_o = \d+, fuera de su dominio \(10000 a 10000000\)/],
    // (the reviewer's domain, g_m up to 1 S: I_C/V_T reaches 5 S)
  ] as const) {
    const p = { ...vo, relaciones: rel };
    expect(revisarPaso(p, VARS2).map((m) => m.mensaje).join(' | ')).toMatch(re);
    expect(revisarPy(p, VARS2).join(' | ')).toMatch(re);
  }
  expect(revisarPaso(vo, { ...VARS2, g_m: { ...VARS2.g_m!, max: 1 } }).map((m) => m.mensaje).join()).toMatch(/«g_m = I_C\/V_T» da g_m = [\d.]+, fuera de su dominio \(0\.0001 a 1\)/);
  // the trap: with r_o = R_C·10⁹ the wrong −g_m·v_be·R_C passes the checker, so the compiler must refuse the relation
  expect(comprobarPaso('-g_m*v_be*R_C', { ...vo, relaciones: { ...REL2, r_o: 'R_C*1e9' } }, VARS2).tipo).toBe('bien');
  // a relation that depends on a variable taken to a limit is not held to the domain
  const lim: PasoSimbolico = { id: 'lim', pide: 'A_v', unidad: '', esperada: '-g_m*(R_C||r_o)', limite: { r_o: 'infinito' }, relaciones: { g_m: 'I_C/V_T' } };
  expect(revisarPaso(lim, VARS2)).toEqual([]);
});

test('segunda revisión, menor: los enteros de 0 a 10 con «veces» o con la unidad en palabras se comprueban', () => {
  const r = py(`import clases40 as c
print(json.dumps([[n for n, _, _ in c.numeros_de(t)] for t in json.load(sys.stdin)]))`, [
    'la ganancia sube unas 7 veces',
    'Aquí V_{Th} = 7 voltios',
    'unos 3 miliamperios',
    'con 2 kiloohmios',
    'cae 3 dB',
    'el 8 por ciento',
    'Aquí V_{Th} = 7 V',
    'en 3 pasos, paso 2 de 4',
    'hay 5 resistencias',
  ]) as string[][];
  expect(r).toEqual([['7'], ['7'], ['3'], ['2'], ['3'], ['8'], ['7'], [], []]);
});

/** Every value of 1 … N parts, by brute force (the reviewer's comb2.ts). */
function bruto(vs: number[], N: number): number[] {
  const L: number[][] = [[], vs.slice()];
  for (let n = 2; n <= N; n++) {
    const s = new Set<number>();
    for (let a = 1; a <= n / 2; a++) for (const x of L[a]!) for (const y of L[n - a]!) (s.add(x + y), s.add((x * y) / (x + y)));
    L[n] = [...s];
  }
  return L.flat();
}
const piezas = (vs: number[], cantidad: number | null = null): PiezaDisponible[] => vs.map((v) => ({ item: `x${v}`, valor: v, tolerancia: null, cantidad, porConfirmar: false }));
const errLog = (v: number, w: number) => Math.abs(Math.log(v / w));

test('segunda revisión 2: las redes más cercanas a cualquier valor, como una búsqueda exhaustiva (inventarios al azar)', () => {
  let semillaR = 20261210;
  const rnd = () => (semillaR = (semillaR * 16807) % 2147483647) / 2147483647;
  const casos: [string, number[], number][] = [
    ['semilla', disponibles(inventarioVigente({}), 'resistencia').map((p) => p.valor), 4],
    ['E24 10 Ω–1 MΩ', valoresSerie('E24', 10, 1e6), 3],
    ['E12 10 Ω–1 MΩ', valoresSerie('E12', 10, 1e6), 3],
    ['E24 10 Ω–1 MΩ', valoresSerie('E24', 10, 1e6), 2],
  ];
  for (let k = 0; k < 60; k++) {
    const P = 3 + Math.floor(rnd() * 14);
    casos.push([`al azar ${k}`, [...new Set(Array.from({ length: P }, () => Number((10 ** (1 + 5 * rnd())).toPrecision(2))))], 2 + Math.floor(rnd() * 3)]);
  }
  for (const [nombre, vs, N] of casos) {
    const todos = bruto(vs, N);
    // (complete levels as far as the budget goes, and the searched levels forced: only one and two parts complete)
    for (const presupuesto of [undefined, vs.length * (vs.length + 1)]) {
      const b = new Buscador(piezas(vs), { maxPartes: N, presupuesto });
      for (const W of [5100, 10234, 731, 333333, 4321, 47, 10 + 1e5 * rnd()]) {
        const c = b.cerca(W, 1)[0]!;
        const opt = todos.reduce((m, x) => Math.min(m, errLog(x, W)), Infinity);
        expect(errLog(c.valor, W), `${nombre} N=${N} W=${W} presupuesto=${presupuesto}`).toBeLessThanOrEqual(opt * (1 + 1e-6) + 1e-12);
        expect(c.n).toBeLessThanOrEqual(N);
      }
    }
  }
  // the reviewer's measurements: the catalogue listed near the nominal (5,1 kΩ) AND the value wanted holds the optimum
  for (const [vs, N, W] of [
    [disponibles(inventarioVigente({}), 'resistencia').map((p) => p.valor), 4, 731],
    [valoresSerie('E12', 10, 1e6), 3, 10234],
    [valoresSerie('E24', 10, 1e6), 2, 731],
  ] as const) {
    const opt = bruto([...vs], N).reduce((m, x) => Math.min(m, errLog(x, W)), Infinity);
    const c = combinar2(piezas([...vs]), { maxPartes: N, objetivos: [5100, W] });
    expect(c.reduce((m, x) => Math.min(m, errLog(x.valor, W)), Infinity)).toBeLessThanOrEqual(opt * (1 + 1e-6) + 1e-12);
  }
  // the time bound: 241 values (E24 from 0,1 Ω to 1 GΩ), four parts, a catalogue with two targets and a search
  const grande = piezas(valoresSerie('E24', 0.1, 1e9));
  new Buscador(grande, { maxPartes: 4 }).cerca(4700, 8); // (warm up)
  const t = performance.now();
  const b = new Buscador(grande, { maxPartes: 4 });
  b.lista([4700, 731]);
  b.cerca(10234, 8);
  const ms = performance.now() - t;
  expect(ms, `${ms.toFixed(0)} ms`).toBeLessThan(800);
  expect(b.cerca(10234, 1)[0]!.valor).toBeCloseTo(10234, 6);
});

test('segunda revisión 2: «Céntrelo» y las propuestas buscan el valor que centra, no solo el nominal', () => {
  // (a synthetic gain y = R_C/14,62: the centre 50 of [45, 55] wants 731 Ω, far from the nominal 5,1 kΩ)
  const m: ModeloLigero = { valores: { R_C: { valor: 5100 } }, calculos: { y: { expr: 'R_C/14.62' } } };
  const datos: DatosDiseno = {
    especificaciones: [{ valor: 'y', min: 45, max: 55, rotulo: 'y', centrar: true }],
    posiciones: [{ valor: 'R_C', tipo: 'resistencia', rotulo: 'R_{C}' }],
    max_partes: 4,
    variaciones: { resistencias: 0.05 },
  };
  const items = inventarioVigente({});
  const cats = catalogosDiseno(items, m, { R_C: 5100 }, datos);
  const cat = cats.R_C!;
  // the value that centres, found by bisection of the model
  const v = valoresQueCentran(m, {}, { R_C: 5100 }, datos, 'R_C', [1, 4e6]);
  expect(v).toHaveLength(1);
  expect(v[0]!).toBeCloseTo(731, 6);
  const vs = cat.partes.map((p) => p.valor);
  const opt = bruto(vs, 4).reduce((mm, x) => Math.min(mm, errLog(x, 731)), Infinity);
  // the catalogue holds the optimum (the review: 3,9 % off where 0,31 % existed), and so does «Céntrelo»
  expect(cat.combinaciones.reduce((mm, x) => Math.min(mm, errLog(x.valor, 731)), Infinity)).toBeLessThanOrEqual(opt * (1 + 1e-9));
  expect(opt * 100).toBeLessThan(0.32);
  const d: Diseno = { R_C: { partes: cat.partes, combinacion: combinacionInicial(cat, 5100)! } };
  const s = centrar(m, d, { R_C: 5100 }, datos, cats)!;
  expect(s).not.toBeNull();
  expect(errLog(s.cambios[0]!.despues.valor, 731)).toBeLessThanOrEqual(opt * (1 + 1e-9));
  // the proposals for a value written by hand: searched for that value
  const p = cercanas(cat, 10234, 8);
  const opt2 = bruto(vs, 4).reduce((mm, x) => Math.min(mm, errLog(x, 10234)), Infinity);
  expect(errLog(p[0]!.valor, 10234)).toBeLessThanOrEqual(opt2 * (1 + 1e-9));
  const svelte = leer(path.join(WEB, 'src/componentes/clases40/widgets/Diseno.svelte'));
  expect(svelte).toContain('return cercanas(catalogos[abierta]!, objetivo, 8);');
  // two positions that must move together under other specifications: y = R1·R2/(R3·1000) at 7 with R1 in
  // [1,5 kΩ, 6 kΩ] and R2 in [2 kΩ, 9 kΩ] (no single change can; the partner is searched where it then centres)
  const m2: ModeloLigero = { valores: { R1: { valor: 1000 }, R2: { valor: 1000 }, R3: { valor: 1000 } }, calculos: { y: { expr: 'R1*R2/(R3*1000)' }, a: { expr: 'R1' }, b: { expr: 'R2' } } };
  const datos2: DatosDiseno = {
    especificaciones: [{ valor: 'y', min: 6.9, max: 7.1, rotulo: 'y', centrar: true }, { valor: 'a', min: 1500, max: 6000, rotulo: 'a' }, { valor: 'b', min: 2000, max: 9000, rotulo: 'b' }],
    posiciones: ['R1', 'R2', 'R3'].map((v) => ({ valor: v, tipo: 'resistencia' as const, rotulo: v })),
    max_partes: 3,
    variaciones: { resistencias: 0.05 },
  };
  const items2: ItemInventario[] = valoresSerie('E24', 10, 1e6).map((v) => ({ id: `r${v}`, tipo: 'resistencia', valor: v, tolerancia: null, cantidad: null, t: 1 }));
  const base2 = { R1: 1000, R2: 1000, R3: 1000 };
  const cats2 = catalogosDiseno(items2, m2, base2, datos2);
  const d2: Diseno = Object.fromEntries(['R1', 'R2', 'R3'].map((id) => [id, { partes: cats2[id]!.partes, combinacion: cercanas(cats2[id]!, 1000, 1)[0]! }]));
  const t0 = performance.now();
  const s2 = centrar(m2, d2, base2, datos2, cats2)!;
  expect(performance.now() - t0).toBeLessThan(2000);
  expect(s2).not.toBeNull();
  expect(s2.cambios).toHaveLength(2);
  expect(Math.abs(s2.valor - 7)).toBeLessThanOrEqual(0.1);
  const r1 = s2.diseno.R1!.combinacion.valor;
  const r2 = s2.diseno.R2!.combinacion.valor;
  expect(r1 >= 1500 && r1 <= 6000 && r2 >= 2000 && r2 <= 9000).toBe(true);
});

test('segunda revisión, menor: con cantidades contadas se guardan redes equivalentes de otras piezas', () => {
  // one 10 kΩ and two 5 kΩ: 10 kΩ alone and 5 kΩ + 5 kΩ are both kept (two positions may each need 10 kΩ)
  const ps: PiezaDisponible[] = [
    { item: 'a', valor: 5000, tolerancia: null, cantidad: 2, porConfirmar: false },
    { item: 'b', valor: 10000, tolerancia: null, cantidad: 1, porConfirmar: false },
  ];
  const diez = combinar2(ps, { maxPartes: 2 }).filter((c) => Math.abs(c.valor - 10000) < 1e-6);
  expect(diez.map((c) => c.texto).sort()).toEqual(['10 kΩ', '5 kΩ + 5 kΩ']);
  // and the design: two positions of 10 kΩ with one 10 kΩ in stock → one takes the series pair
  const m: ModeloLigero = { valores: { R1: { valor: 10000 }, R2: { valor: 10000 } }, calculos: { y: { expr: 'R1/1000' }, z: { expr: 'R2/1000' } } };
  const datos: DatosDiseno = {
    especificaciones: [{ valor: 'y', min: 9, max: 11, rotulo: 'y', centrar: true }, { valor: 'z', min: 9.9, max: 10.1, rotulo: 'z' }],
    posiciones: [{ valor: 'R1', tipo: 'resistencia', rotulo: 'R1' }, { valor: 'R2', tipo: 'resistencia', rotulo: 'R2' }],
    max_partes: 2,
    variaciones: { resistencias: 0.01 },
  };
  const items: ItemInventario[] = [
    { id: 'r5', tipo: 'resistencia', valor: 5000, tolerancia: null, cantidad: 2, t: 1 },
    { id: 'r10', tipo: 'resistencia', valor: 10000, tolerancia: null, cantidad: 1, t: 1 },
  ];
  const cats = catalogosDiseno(items, m, { R1: 10000, R2: 10000 }, datos);
  const diezDe = (id: string) => cats[id]!.combinaciones.filter((c) => Math.abs(c.valor - 10000) < 1e-6);
  const d: Diseno = { R1: { partes: cats.R1!.partes, combinacion: diezDe('R1').find((c) => c.n === 1)! }, R2: { partes: cats.R2!.partes, combinacion: diezDe('R2').find((c) => c.n === 1)! } };
  expect(excesoCantidades(d, datos.posiciones)).toHaveLength(1);
  const s = centrar(m, d, { R1: 10000, R2: 10000 }, datos, cats)!;
  expect(s).not.toBeNull();
  expect(excesoCantidades(s.diseno, datos.posiciones)).toEqual([]);
  expect(Object.values(s.diseno).map((e) => e.combinacion.texto).sort()).toEqual(['10 kΩ', '5 kΩ + 5 kΩ']);
});

test('segunda revisión, menor: tras entregar, una edición atrasada de otro aparato no borra los puntos automáticos', () => {
  // the reviewer's case (examen2.ts): delivered at t = 100 with the automatic verdict; a device that had not seen it
  // writes another answer at t = 150
  const A: ItemExamen = { t: 100, inicio: 0, limite: 30, entregado: 100, partes: { b: { respuesta: '-I_C*R_C/V_T', auto: { expresion: true }, t: 90 } } };
  const B: ItemExamen = { t: 150, inicio: 0, limite: 30, partes: { b: { respuesta: 'I_C*R_C/V_T', t: 150 } } };
  const rubrica = [{ id: 'expresion', criterio: '', puntos: 1, auto: true }] as Parameters<typeof puntosParte>[0];
  for (const r of [unirItemExamen(A, B), unirItemExamen(B, A)]) {
    expect(r.entregado).toBe(100);
    expect(r.partes.b!.respuesta).toBe('-I_C*R_C/V_T');
    expect(puntosParte(rubrica, r.partes.b)).toBe(1);
  }
  // the self-assessment written after delivery (on a device that has the delivery) is kept, the newest one
  const C: ItemExamen = { ...A, t: 200, partes: { b: { ...A.partes.b!, autoevaluacion: { plant: 1 }, t: 200 } } };
  expect(unirItemExamen(unirItemExamen(A, B), C).partes.b!.autoevaluacion).toEqual({ plant: 1 });
  expect(unirItemExamen(B, unirItemExamen(C, A)).partes.b!.autoevaluacion).toEqual({ plant: 1 });
  // before delivery, the newer answer wins as before
  expect(unirParteIntento({ respuesta: 'x', t: 1 }, { respuesta: 'y', t: 2 }).respuesta).toBe('y');
});

test('segunda revisión, menores: la proyección — un solo start() y la segunda pantalla con escalas distintas', async () => {
  // the browser: «Abrir la pantalla del aula» disabled while a presentation waits or is connected; nothing orphaned
  const presentador = leer(path.join(WEB, 'src/componentes/clases40/Proyeccion.svelte'));
  expect(presentador).toContain("disabled={como === 'sin-ventanas' || ocupada}");
  expect(presentador).toMatch(/function abrir\(\) \{\n\s+if \(ocupada\) return;/);
  expect(presentador).toMatch(/if \(destruido\) return a\.cerrar\(\);/);
  expect(presentador).toMatch(/if \(destruido\) return b\.cerrar\(\);/);
  // a connection that closes frees the button (alCerrar wires the connection's onclose and onterminate)
  const g = globalThis as unknown as Record<string, unknown>;
  const antes = { window: g.window, location: g.location };
  let resolver: ((c: unknown) => void) | null = null;
  class Peticion {
    start() {
      return new Promise((ok) => (resolver = ok));
    }
    getAvailability() {
      return Promise.resolve({ value: true, onchange: null });
    }
  }
  try {
    g.location = { href: 'http://localhost/index.html' };
    g.window = { PresentationRequest: Peticion, open: () => ({ close() {} }), location: g.location };
    const p = prepararPresentacion('analogica')!;
    const a = await abrirAula('analogica', p);
    const conexion: { state: string; send(): void; terminate(): void; onclose?: () => void; onterminate?: () => void } = { state: 'connected', send() {}, terminate() {} };
    resolver!(conexion);
    const c = await a.conexion!;
    let cerrada = 0;
    c.alCerrar!(() => cerrada++);
    conexion.onclose!();
    conexion.onterminate!();
    expect(cerrada).toBe(2);
  } finally {
    g.window = antes.window;
    g.location = antes.location;
  }
  // Tauri: the presenter's display, a 4K one at 200 % and a 1080p one at 100 % to its right (physical pixels)
  const M4K = { position: { x: 0, y: 0 }, size: { width: 3840, height: 2160 }, scaleFactor: 2 };
  const M1080 = { position: { x: 3840, y: 0 }, size: { width: 1920, height: 1080 }, scaleFactor: 1 };
  expect(monitorDelAula([M4K, M1080], M4K, null)).toBe(M1080);
  expect(monitorDelAula([M1080, M4K], M1080, null)).toBe(M4K);
  // the position is physical: 40 logical pixels in, on the target's own scale (3880, 40 — not 3840/1 + 40 mixed up)
  expect(posicionEnMonitor(M1080)).toEqual({ x: 3880, y: 40 });
  expect(posicionEnMonitor(M4K)).toEqual({ x: 80, y: 80 });
  // currentMonitor() failed: the main window's position tells the presenter's display; else no full screen at all
  expect(monitorDelAula([M4K, M1080], null, { x: 4000, y: 100 })).toBe(M4K);
  expect(monitorDelAula([M4K, M1080], null, null)).toBeNull();
  expect(monitorDelAula([M4K], null, null)).toBeNull();
  expect(monitorDelAula([M4K], M4K, null)).toBeNull();
  const proy = leer(path.join(WEB, 'src/lib/clases40/proyeccion.ts'));
  expect(proy).toContain('new PhysicalPosition(p.x, p.y)');
  expect(proy).toContain("visible: false");
  const cap = JSON.parse(leer(path.join(RAIZ, 'src-tauri', 'capabilities', 'proyeccion-principal.json'))) as { permissions: string[] };
  expect(cap.permissions).toEqual(expect.arrayContaining(['core:window:allow-set-position', 'core:window:allow-show']));
});

test('segunda revisión, menor: un intervalo (β de 50 a 300) da la U de un Monte Carlo, no la pendiente en el nominal', () => {
  // (a gain that saturates with β: A = −β·R_C/(β·R_C + 1e6); nominal β = 150)
  const m: ModeloLigero = { valores: { beta: { valor: 150 }, R_C: { valor: 5100, unidad: 'Ω' } }, calculos: { A: { expr: '-beta*R_C/(beta*R_C + 1000000)' } } };
  const valores = compilarLigero(m).evaluar({});
  const b = incertidumbreDeCalculo(m, valores, 'A', { beta: { min: 50, max: 300 } }, '')!;
  expect(b.metodo).toBe('montecarlo');
  expect(b.muestras).toBe(4000);
  // the spread of the model across the interval, by hand: half the width of the central 95 % of β uniform in [50, 300]
  const f = (beta: number) => (-beta * 5100) / (beta * 5100 + 1e6);
  const ys = Array.from({ length: 100001 }, (_, k) => f(50 + (250 * k) / 100000)).sort((x, y) => x - y);
  const mitad = (ys[Math.round(0.975 * 100000)]! - ys[Math.round(0.025 * 100000)]!) / 2;
  expect(b.U).toBeCloseTo(mitad, 2);
  expect(Math.abs(b.U / mitad - 1)).toBeLessThan(0.03);
  // the same seed on every device
  expect(incertidumbreDeCalculo(m, valores, 'A', { beta: { min: 50, max: 300 } }, '')!.U).toBe(b.U);
  // a small tolerance stays with the GUM at the nominal values
  expect(incertidumbreDeCalculo(m, valores, 'A', { R_C: 0.05 }, '')!.metodo).toBe('gum');
  expect(leer(path.join(WEB, 'src/componentes/clases40/widgets/Incertidumbre.svelte'))).toContain('copias del modelo con las variaciones que da la clase (Monte Carlo');
});

test('segunda revisión: el inventario admite potenciómetros, cerámicos, pulsadores, interruptores e integrados (solo los que dio el dueño)', () => {
  expect(TIPOS_PIEZA).toEqual(expect.arrayContaining(['potenciometro', 'integrado', 'pulsador', 'interruptor']));
  const pot = nuevoItem({ tipo: 'potenciometro', valor: 10000, ley: 'log' }, 5, 'a')!;
  expect(itemValido(pot)).toBe(true);
  expect(textoItem(pot)).toBe('10 kΩ logarítmico');
  expect(nuevoItem({ tipo: 'potenciometro', referencia: 'sin valor' }, 5, 'a')).toBeNull();
  const cer = nuevoItem({ tipo: 'condensador', valor: 100e-9, dielectrico: 'ceramico' }, 5, 'b')!;
  expect(textoItem(cer)).toBe('100 nF cerámico');
  expect(disponibles([cer], 'condensador').map((p) => p.valor)).toEqual([100e-9]);
  const ci = nuevoItem({ tipo: 'integrado', referencia: 'NE555' }, 5, 'c')!;
  expect(textoItem(ci)).toBe('NE555');
  expect(nuevoItem({ tipo: 'integrado' }, 5, 'c')).toBeNull();
  expect(itemValido(nuevoItem({ tipo: 'pulsador', referencia: 'de 6 mm' }, 5, 'd'))).toBe(true);
  expect(itemValido({ ...pot, ley: 'cuadratica' })).toBe(false);
  expect(itemValido({ ...cer, ley: 'lin' })).toBe(false);
  // the seed holds only what the owner gave: the ICs of 11-dic-2026 (4.1); no potentiometer, push-button or switch
  expect(SEMILLA.filter((s) => ['potenciometro', 'pulsador', 'interruptor'].includes(s.tipo))).toEqual([]);
  expect(SEMILLA.filter((s) => s.tipo === 'integrado').map((s) => s.referencia)).toEqual(['NE555', 'LM358']);
  expect(SEMILLA.find((s) => s.referencia === 'IRLZ44N')?.tipo).toBe('transistor');
  // the compiler: origen: inventario names those kinds (pieza, referencia, ley); the empty tables refuse them for now
  const r = py(`import clases40_inventario as i
print(json.dumps({'diodos': list(i.DIODOS), 'transistores': list(i.TRANSISTORES), 'vacias': [len(i.POTENCIOMETROS), len(i.CERAMICOS), len(i.INTEGRADOS), len(i.PULSADORES), len(i.INTERRUPTORES)],
  'bc547b': i.en_inventario(150, '', 'transistor', 'BC547B'), 'ne555': i.en_inventario(1, '', 'integrado', 'NE555'), 'tl431': i.en_inventario(1, '', 'integrado', 'TL431'), 'integrados': list(i.INTEGRADOS), 'sin_ref': i.en_inventario(1, '', 'transistor'),
  'pot': i.en_inventario(10000, 'Ω', 'potenciometro', None, 'log'), 'cer': i.en_inventario(1e-7, 'F', 'ceramico'), 'cer47': i.en_inventario(4.7e-8, 'F', 'ceramico'), 'ceramicos': list(i.CERAMICOS), 'led': i.en_inventario(1, '', 'diodo', 'LED rojo'), 'r1k': i.en_inventario(1000, 'Ω'), 'r': i.en_inventario(5100, 'Ω'), 'c': i.en_inventario(1e-6, 'F'),
  'mal': i.en_inventario(10000, 'F', 'potenciometro'), 'v': i.en_inventario(12, 'V')}))`) as Record<string, unknown>;
  expect(r.diodos).toEqual(SEMILLA.filter((s) => s.tipo === 'diodo').map((s) => s.referencia));
  expect(r.transistores).toEqual(SEMILLA.filter((s) => s.tipo === 'transistor').map((s) => s.referencia));
  // (the ceramics hold the 104 of the book's appendix M, app40e; the rest stay empty until the owner gives them)
  expect(r.vacias).toEqual([0, 1, 2, 0, 0]);
  expect(r.integrados).toEqual(SEMILLA.filter((s) => s.tipo === 'integrado').map((s) => s.referencia));
  expect(r.bc547b).toBeNull();
  expect(r.ne555).toBeNull();
  expect(r.tl431).toMatch(/no tiene «TL431» \(integrado: NE555, LM358\)/);
  expect(r.sin_ref).toMatch(/se nombra por su referencia/);
  expect(r.pot).toMatch(/no tiene un potenciómetro de 10 kΩ logarítmico/);
  // (app40e) the three parts of the book's appendix M: the ceramic 104, the red LED and the 1 kΩ resistor
  expect([r.cer, r.led, r.r1k]).toEqual([null, null, null]);
  expect(r.cer47).toMatch(/no tiene un cerámico de 47 nF \(tiene: 100 nF\)/);
  expect(r.ceramicos).toEqual(SEMILLA.filter((s) => s.tipo === 'condensador' && s.dielectrico === 'ceramico').map((s) => s.valor));
  expect([r.r, r.c]).toEqual([null, null]);
  expect(r.mal).toMatch(/va en Ω, no en F/);
  expect(r.v).toMatch(/con pieza y referencia/);
  expect(leer(path.join(CONTENIDO, 'clases40.py'))).toContain("'origen', 'pieza', 'referencia', 'ley'}");
  const inv = leer(path.join(WEB, 'src/componentes/clases40/widgets/partes/Inventario.svelte'));
  for (const x of ['data-ley-nueva', 'data-dielectrico-nuevo']) expect(inv).toContain(x);
});

// ================================================================== app40e: the engine's fixes after the 11 classes

import { centroEspecificacion, distanciaAlCentro, monteCarlo } from '../src/lib/clases40/widgets/diseno.ts';
import { comparaConMedida } from '../src/lib/clases40/progreso.ts';
import { AISLAMIENTO_FNIRSI } from '../src/lib/clases40/widgets/seguridad.ts';
import type { ClaseCompilada, TarjetaWidget40 } from '../src/lib/clases40/tipos.ts';

const curso40 = (c: string): CursoClases40 => JSON.parse(leer(path.join(SALIDA, `${c}.json`))) as CursoClases40;
const tarjeta40 = (d: CursoClases40, id: string) => d.clase.bloques.flatMap((b) => (b.id === 'cierre' ? [] : (b as Bloque40).tarjetas)).find((t) => t.id === id)!;
/** The compiler on a copy of the classes with one file changed (status, stdout and the published JSON of that course). */
function compilarCopia(curso: string, cambiar: (s: string) => string): { status: number | null; stdout: string; json: CursoClases40 | null } {
  const tmp = mkdtempSync(path.join(tmpdir(), 'clases40-e-'));
  const sal = mkdtempSync(path.join(tmpdir(), 'clases40-e-salida-'));
  try {
    cpSync(path.join(CONTENIDO, 'clases40'), tmp, { recursive: true });
    const f = path.join(tmp, `${curso}.yaml`);
    writeFileSync(f, cambiar(leer(f)));
    const r = spawnSync('python3', [path.join(CONTENIDO, 'clases40.py'), '--fuentes', tmp, '--salida', sal, '--solo', curso], { encoding: 'utf8' });
    let json: CursoClases40 | null = null;
    try {
      json = JSON.parse(leer(path.join(sal, `${curso}.json`))) as CursoClases40;
    } catch {
      json = null;
    }
    return { status: r.status, stdout: r.stdout + r.stderr, json };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
    rmSync(sal, { recursive: true, force: true });
  }
}
const cambio = (viejo: string, nuevo: string) => (s: string) => {
  expect(s.includes(viejo), viejo).toBe(true);
  return s.replace(viejo, nuevo);
};

test('app40e, arreglo 1: un número que YAML 1.1 leería como texto (1e-5, 3.3e9, "1e-4") es un número o un error claro, en los dos gemelos', () => {
  const ic = 'I_C: { sim: "I_{C}", nombre: "corriente de colector", unidad: A, min: 0.00001, max: 0.1, escala: log }';
  for (const min of ['1e-5', '"1e-5"', '1.0e-5']) {
    const r = compilarCopia('analogica', cambio(ic, ic.replace('min: 0.00001', `min: ${min}`)));
    expect(r.status, `${min}: ${r.stdout.slice(-300)}`).toBe(0);
    const d = (r.json!.clase.bloques[1] as Bloque40).tarjetas.find((t) => t.id === 'deduccion-ganancia') as TarjetaDeduccion;
    expect(d.variables.I_C!.min, min).toBe(0.00001);
    expect(typeof d.variables.I_C!.min).toBe('number');
  }
  const mal = compilarCopia('analogica', cambio(ic, ic.replace('min: 0.00001', 'min: "diez micro"')));
  expect(mal.status).toBe(1);
  expect(mal.stdout).toMatch(/variables\.I_C\.min: «diez micro» no es un número/);
  // a model value in scientific notation (an inventory capacitor) and a check's tolerance in quotes
  const ce = compilarCopia('analogica', cambio('valor: 0.0001, origen: inventario', 'valor: 1e-4, origen: inventario'));
  expect(ce.status, ce.stdout.slice(-300)).toBe(0);
  expect(ce.json!.clase.modelo.valores.C_E!.valor).toBe(0.0001);
  const vm = compilarCopia('analogica', cambio('valor: 0.0001, origen: inventario', 'valor: "cien micro", origen: inventario'));
  expect(vm.stdout).toMatch(/modelo\.valores\.C_E: valor «cien micro» no es un número/);
  // the twins on a published domain that is text (an old file): the same message, and the app does not compare text
  const vars = { x: { sim: 'x', unidad: 'V', min: '1e-16' as unknown as number, max: 1 }, y: { sim: 'y', unidad: 'V', min: 1, max: 2 } };
  const paso: PasoSimbolico = { id: 'p', esperada: 'x + y' };
  const ts = revisarPaso(paso, vars).map((m) => m.mensaje);
  const pyM = py(`import clases40_expr as x
d=json.load(sys.stdin); print(json.dumps(x.revisar_paso(d['p'], d['v'])))`, { p: paso, v: vars }) as string[];
  expect(ts).toEqual(['x: faltan min y max numéricos']);
  expect(pyM).toEqual(ts);
  expect(comprobarPaso('x + y', paso, vars).tipo).toBe('interno');
});

test('app40e, arreglo 2: la hoja se comprueba con las cifras como las escribe el libro («0,55 a 0,70 V»), sin apaños', () => {
  const hoja = tarjeta40(piloto(), 'hoja-bc547b') as TarjetaWidget40;
  const vbe = (hoja.datos as { parametros: { id: string; unidad: string; min?: number; max?: number; escritos?: Record<string, string> }[] }).parametros.find((p) => p.id === 'vbe-on')!;
  expect([vbe.unidad, vbe.min, vbe.max]).toEqual(['V', 0.55, 0.7]);
  expect(vbe.escritos).toEqual({ min: '0,55 V', max: '0,70 V' });
  const dig = tarjeta40(curso40('digital'), 'hoja-bc547b') as TarjetaWidget40;
  const sat = (dig.datos as { parametros: { id: string; unidad: string; escritos?: Record<string, string> }[] }).parametros.find((p) => p.id === 'vcesat')!;
  expect([sat.unidad, sat.escritos]).toEqual(['V', { tip: '0,09 V', max: '0,25 V' }]);
  // the workarounds are gone: no «, en voltios» unit-less parameter, no copies of the datasheet's ends in the model
  for (const c of ['analogica', 'digital']) expect(leer(path.join(CONTENIDO, 'clases40', `${c}.yaml`))).not.toMatch(/en voltios"\n\s+unidad: ""/);
  expect(Object.keys(curso40('sensores').clase.modelo.valores)).not.toEqual(expect.arrayContaining(['VBE_min']));
  expect(Object.keys(curso40('sensores').clase.modelo.valores)).not.toContain('VBE_max');
  // still checked: a figure the book does not write, a prefix it does not use, a dimensionless value with a prefix
  const casos: [string, string, RegExp][] = [
    // (app40f, point 17: the message says the number as the class writes it, in the base unit, not «750 mV»)
    ['              min: 0.55\n              max: 0.70', '              min: 0.55\n              max: 0.75', /parametros\[1\]\.max: 0,75 V no está escrito en los bloques del libro citados/],
    ['              tip: 1.7e-12', '              tip: 1.7e-9', /parametros\[2\]\.tip: 1,7e-9 F no está escrito/],
    ['              min: 200\n              tip: 290', '              min: 0.2\n              tip: 290', /parametros\[0\]\.min: 0,2 no está escrito.*sin unidad: sin prefijo/],
  ];
  for (const [viejo, nuevo, re] of casos) {
    const r = compilarCopia('analogica', cambio(viejo, nuevo));
    expect(r.status, nuevo).toBe(1);
    expect(r.stdout, nuevo).toMatch(re);
  }
  // a specification's ends as the book writes them: «± 2 %» gives −2 % and 2 % (fundamentos)
  const fu = tarjeta40(curso40('fundamentos'), 'diseno-divisor') as TarjetaWidget40 | undefined;
  if (fu) expect((fu.datos as { especificaciones: { min?: number; max?: number }[] }).especificaciones[0]).toMatchObject({ min: -2, max: 2 });
});

test('app40e, arreglo 3: las etiquetas de seguridad con mayúscula (sec-D.4) se aceptan y se resuelven', () => {
  const seg = tarjeta40(piloto(), 'seguridad-banco') as TarjetaWidget40;
  expect((seg.datos as { etiquetas: unknown[] }).etiquetas).toEqual([
    { etiqueta: 'sec-new-47-cat', existe: true, num: '48.13', parte: 'cap47' },
    { etiqueta: 'sec-D.4', existe: true, num: 'D.4', parte: 'apD' },
  ]);
  const l9 = compilarCopia('analogica', cambio('etiquetas: ["sec-new-47-cat", "sec-D.4"]', 'etiquetas: ["sec-new-47-cat", "sec-D.4", "sec-L.9", "sec-N.8"]'));
  expect(l9.status, l9.stdout.slice(-300)).toBe(0);
  const et = (tarjeta40(l9.json!, 'seguridad-banco') as TarjetaWidget40).datos as { etiquetas: { etiqueta: string; existe: boolean }[] };
  expect(et.etiquetas.map((e) => [e.etiqueta, e.existe])).toEqual([['sec-new-47-cat', true], ['sec-D.4', true], ['sec-L.9', false], ['sec-N.8', true]]);
  const mala = compilarCopia('analogica', cambio('etiquetas: ["sec-new-47-cat", "sec-D.4"]', 'etiquetas: ["sec-D_4"]'));
  expect(mala.status).toBe(1);
  expect(mala.stdout).toMatch(/etiquetas\[0\]: una etiqueta del libro/);
});

test('app40e, arreglo 4: un error típico de otra dimensión lo rechazan los dos gemelos (la app lo contestaría antes por las unidades)', () => {
  const d = deduccion();
  const vo = pasoDe(d, 'paso-vo');
  const casos: [string, RegExp][] = [
    ['g_m*R_C', /el error típico «g_m\*R_C» da adimensional y la esperada V: la app lo contesta antes por las unidades/],
    ['g_m*v_be + R_C', /el error típico «g_m\*v_be \+ R_C» no cuadra en unidades/],
  ];
  for (const [expr, re] of casos) {
    const paso: PasoSimbolico = { ...vo, errores: [...(vo.errores ?? []), { expr, explicacion: 'x' }] };
    const ts = revisarPaso(paso, d.variables).map((m) => m.mensaje);
    const p = revisarPy(paso, d.variables);
    expect(ts.join(' | '), expr).toMatch(re);
    expect(p, expr).toEqual(ts);
    // what the app would say to a learner who writes it: the units, never the typical form's explanation
    expect(comprobarPaso(expr, paso, d.variables).tipo).toBe('dimension');
  }
  // and the compiler refuses such a class file
  const r = compilarCopia('analogica', cambio('              - expr: "-g_m*v_be*(R_C + r_o)"', '              - expr: "g_m*R_C"\n                explicacion: "x"\n              - expr: "-g_m*v_be*(R_C + r_o)"'));
  expect(r.status).toBe(1);
  expect(r.stdout).toMatch(/pasos\[2\]: el error típico «g_m\*R_C» da adimensional y la esperada V/);
});

test('app40e, arreglo 6: «Céntrelo» centra una frecuencia en escala logarítmica (314 Hz, como el libro); el Monte Carlo y el veredicto no cambian', () => {
  const e = { min: 196, max: 503 };
  expect(centroEspecificacion({ ...e, escala: 'log' })).toBeCloseTo(Math.sqrt(196 * 503), 9);
  expect(Math.round(centroEspecificacion({ ...e, escala: 'log' }))).toBe(314);
  expect(centroEspecificacion(e)).toBe(349.5);
  expect(distanciaAlCentro({ ...e, escala: 'log' }, 196)).toBeCloseTo(1, 12);
  expect(distanciaAlCentro({ ...e, escala: 'log' }, 503)).toBeCloseTo(1, 12);
  expect(distanciaAlCentro(e, 196)).toBeCloseTo(1, 12);
  // the class of analysis (sección N.2): its specification says escala: log
  const an = curso40('analisis');
  const t = tarjeta40(an, 'diseno-filtro') as TarjetaWidget40;
  const datos = t.datos as DatosDiseno;
  expect(datos.especificaciones.find((x) => x.centrar)).toMatchObject({ valor: 'f_cd', min: 196, max: 503, escala: 'log' });
  const m = an.clase.modelo as unknown as ModeloLigero;
  const base = compilarLigero(m).evaluar({});
  const items = inventarioVigente({});
  const cats = catalogosDiseno(items, m, base, datos);
  const d: Diseno = { R_d: { partes: cats.R_d!.partes, combinacion: combinacionInicial(cats.R_d!, 100)! }, C_d: { partes: cats.C_d!.partes, combinacion: combinacionInicial(cats.C_d!, 1e-5)! } };
  const log = centrar(m, d, base, datos, cats)!;
  const lineal: DatosDiseno = { ...datos, especificaciones: datos.especificaciones.map((x) => ({ ...x, escala: undefined })) };
  const lin = centrar(m, d, base, lineal, cats)!;
  expect(log).not.toBeNull();
  expect(log.centro).toBeCloseTo(313.99, 2);
  expect(lin.centro).toBe(349.5);
  // the log suggestion is the nearest to 314 Hz in the logarithm among the two, and at least as near as the book's
  // 100 Ω ∥ 100 Ω with 10 µF (318 Hz)
  const eLog = datos.especificaciones.find((x) => x.centrar)!;
  expect(distanciaAlCentro(eLog, log.valor)).toBeLessThanOrEqual(distanciaAlCentro(eLog, lin.valor) + 1e-12);
  expect(distanciaAlCentro(eLog, log.valor)).toBeLessThanOrEqual(distanciaAlCentro(eLog, 1 / (2 * Math.PI * 50 * 10e-6)) + 1e-12);
  // the Monte Carlo and the verdict use the ends as they are: the same copies, the same count that meets them
  const mcLog = monteCarlo(m, d, base, datos, 7, 500);
  const mcLin = monteCarlo(m, d, base, lineal, 7, 500);
  expect(mcLog.cumplen).toBe(mcLin.cumplen);
  expect(mcLog.valores).toEqual(mcLin.valores);
  // the validator: escala is lin or log, and log needs both ends of one sign
  const malo = compilarCopia('analisis', cambio('centrar: true, escala: log }', 'centrar: true, escala: cuadratica }'));
  expect(malo.stdout).toMatch(/especificaciones\[0\]\.escala: escala es lin o log/);
});

test('app40e, arreglos 7 y 8: la nota del FNIRSI dice el número de la sección; el mapa dice «con su medida» solo si hay medida', () => {
  // the note cites the label, which the app turns into the printed number (lib/datos.ts conNumerosImpresos)
  expect(AISLAMIENTO_FNIRSI).toContain('en la sección {{num:sec-new-47-cat}}');
  const refs = JSON.parse(leer(path.join(WEB, 'public', 'libro', 'refs.json'))) as Record<string, { num: string }>;
  const resuelta = AISLAMIENTO_FNIRSI.replace(/\{\{num:([^}\s]+)\}\}/g, (_, l: string) => refs[l]?.num ?? l);
  expect(resuelta).toContain('(el libro lo recoge en la sección 48.13)');
  expect(resuelta).not.toContain('sec-new-47-cat');
  const datosTs = leer(path.join(WEB, 'src', 'lib', 'datos.ts'));
  expect(datosTs).toContain("texto.replace(/\\{\\{num:([^}\\s]+)\\}\\}/g");
  for (const f of ['MapaClase.svelte', 'widgets/Seguridad.svelte', 'widgets/partes/MedidaBanco.svelte'])
    expect(leer(path.join(WEB, 'src', 'componentes', 'clases40', f)), f).toContain('{conNumerosImpresos(AISLAMIENTO_FNIRSI)}');
  // the map: the pilot compares with its bench (banco-ganancia, an «incertidumbre» card); sensores only with the model
  expect(comparaConMedida(piloto().clase as ClaseCompilada)).toBe(true);
  expect(comparaConMedida(curso40('sensores').clase as ClaseCompilada)).toBe(false);
  const por = Object.fromEntries(['fundamentos', 'analisis', 'analogica', 'digital', 'potencia', 'senales', 'sensores', 'taller', 'placas', 'proyectos', 'consolas'].map((c) => [c, comparaConMedida(curso40(c).clase as ClaseCompilada)]));
  // (app40f: potencia's ladder has the book's row «tu medida», and the question compares with it)
  expect(por).toEqual({ fundamentos: true, analisis: false, analogica: true, digital: false, potencia: true, senales: false, sensores: false, taller: false, placas: false, proyectos: false, consolas: false });
  // a ladder without its bench row does not count
  const sinBanco = structuredClone(piloto().clase) as ClaseCompilada;
  sinBanco.pregunta_inicial.comparar = [{ tarjeta: 'escalera-ganancia', rotulo: 'x' }];
  expect(comparaConMedida(sinBanco)).toBe(true);
  for (const b of sinBanco.bloques) for (const t of (b as Bloque40).tarjetas ?? []) if (t.id === 'escalera-ganancia') delete (t as TarjetaWidget40 & { datos: { banco?: unknown } }).datos.banco;
  expect(comparaConMedida(sinBanco)).toBe(false);
  expect(leer(path.join(WEB, 'src/componentes/clases40/MapaClase.svelte'))).toContain("`${conMedida ? 'con su medida ' : ''}en el bloque ${numeroBloque(p.comparar_en)}`");
});

test('app40e, arreglo 9: la referencia de la incertidumbre lleva las cifras de su valor (0,6649 V, no 665 mV)', () => {
  const s = tarjeta40(curso40('sensores'), 'banco-union') as TarjetaWidget40;
  const ref = (s.datos as { referencias: { calculo?: string; cifras?: number }[] }).referencias.find((r) => r.calculo === 'V')!;
  expect(ref.cifras).toBe(4);
  // the text of «¿La diferencia es real?» with those figures (and 3 by default)
  expect(compararConReferencia(0.6612, 0.0004, 0.6649, 0, { medido: 'su banco', referencia: 'la unión del autor' }, 'V', ref.cifras).texto).toContain('Entre la unión del autor (0,6649 V)');
  expect(compararConReferencia(0.6612, 0.0004, 0.6649, 0, { medido: 'su banco', referencia: 'la unión del autor' }, 'V').texto).toContain('(0,665 V)');
  // a calculation without its own `cifras` keeps the card's (the pilot's V_C: 3), one with it its own (fundamentos)
  const vc = (tarjeta40(piloto(), 'banco-vc') as TarjetaWidget40).datos as { referencias: { calculo?: string; cifras?: number }[] };
  expect(vc.referencias[0]).toMatchObject({ calculo: 'V_C', cifras: 3 });
  const svelte = leer(path.join(WEB, 'src/componentes/clases40/widgets/Incertidumbre.svelte'));
  expect(svelte).toContain('fmt(r.valor, r.cifras)');
});

// ================================================================== app40f: the content review's fixes (the 11 classes)

import { valoresConMedidas } from '../src/lib/clases40/widgets/incertidumbre.ts';
import { alcanzaOptimo, comprobarNominal, conMonteCarlo, optimoDiseno } from '../src/lib/clases40/widgets/diseno.ts';
import { pieCita, bloquesAMostrar as bloquesSeguridad } from '../src/lib/clases40/widgets/seguridad.ts';
import type { EtapaProyecto40 } from '../src/lib/clases40/tipos.ts';

/** The pilot's `medidas` of its verdict's reference (app40g, I3: V_C with the active region's domain). */
const MEDIDAS_PILOTO = `medidas:
                V_Cm:
                  tarjeta: banco-vc
                  min: "V_E + V_CEsat"
                  max: V_CC
                  mensaje: "Su V_{C} dice que el transistor no está en activa: la predicción con su V_{C} no vale; revise el montaje."`;

test('app40f, punto 2: la referencia del veredicto es la predicción con la V_C medida en «banco-vc», con su incertidumbre', () => {
  const d = piloto();
  const g = tarjeta40(d, 'banco-ganancia') as TarjetaWidget40;
  const refs = (g.datos as { referencias: { calculo?: string; medidas?: { valor: string; tarjeta: string; titulo: string }[]; variaciones?: Record<string, unknown> }[] }).referencias;
  // the first reference is the verdict's (§5.3): A_vm with V_Cm from the card that measures V_C
  expect(refs[0]).toMatchObject({ calculo: 'A_vm', medidas: [{ valor: 'V_Cm', tarjeta: 'banco-vc', titulo: 'V_{C} en su banco, con su incertidumbre' }], variaciones: { V_T: 0.017 } });
  const m = d.clase.modelo as unknown as ModeloLigero;
  const base = compilarLigero(m).evaluar({});
  // without the measurement: nothing to compare with (the card says to measure first)
  expect(valoresConMedidas(base, refs[0]!.medidas, {}).faltan.map((x) => x.tarjeta)).toEqual(['banco-vc']);
  // with V_C = 5,31 V (the book's example, apN#103) the prediction is the book's −92,9
  const c = valoresConMedidas(base, refs[0]!.medidas, { 'banco-vc': { valor: 5.31, incertidumbre: 0.02, k: 2.1, unidad: 'V' } });
  expect(c.faltan).toEqual([]);
  expect(compilarLigero(m).evaluar(c.valores).A_vm).toBeCloseTo(-92.9, 1);
  expect(c.variaciones).toEqual({ V_Cm: { sigma: 0.02 / 2.1 } });
  // and its uncertainty: V_T's ±1,7 % and the measured V_C's (a larger U of V_C gives a larger U of the prediction)
  const vals = compilarLigero(m).evaluar(c.valores);
  const u1 = incertidumbreDeCalculo(m, vals, 'A_vm', { V_T: 0.017, ...c.variaciones }, '')!;
  const u0 = incertidumbreDeCalculo(m, vals, 'A_vm', { V_T: 0.017 }, '')!;
  expect(u1.U).toBeGreaterThan(u0.U);
  const c2 = valoresConMedidas(base, refs[0]!.medidas, { 'banco-vc': { valor: 5.31, incertidumbre: 0.2, unidad: 'V' } });
  expect(c2.usadas[0]).toMatchObject({ k: 2, kSupuesto: true });
  expect(incertidumbreDeCalculo(m, compilarLigero(m).evaluar(c2.valores), 'A_vm', { V_T: 0.017, ...c2.variaciones }, '')!.U).toBeGreaterThan(u1.U);
  // the widget takes the published results and the published coverage factor travels with the result
  const svelte = leer(path.join(WEB, 'src/componentes/clases40/widgets/Incertidumbre.svelte'));
  expect(svelte).toContain('valoresConMedidas(valores, r.medidas, resultados)');
  expect(svelte).toContain('k: m.k');
  // (app40g: and the simulated bench's mark and the degrees of freedom)
  expect(leer(path.join(WEB, 'src/lib/clases40/almacenes.svelte.ts'))).toContain("['valor', 'incertidumbre', 'k', 'nuEf', 'simulado', 'unidad', 'resumen', 'bien']");
  // the compiler: a value that is not one, a card that does not exist or does not measure, another unit, its own card
  const casos: [string, RegExp][] = [
    ['medidas: { R_C: banco-vc }', /«banco-vc» mide en «V» y «R_C» va en «Ω»/],
    ['medidas: { V_Cm: no-existe }', /«no-existe» no es una tarjeta de esta clase/],
    ['medidas: { V_Cm: escalera-ganancia }', /no es una tarjeta «incertidumbre»/],
    ['medidas: { V_Cm: banco-ganancia }', /no puede salir de la medida de su propia tarjeta/],
    ['medidas: { I_Cm: banco-vc }', /es un cálculo/],
  ];
  for (const [nuevo, re] of casos) {
    // (app40g: the pilot gives the long form, with V_C's domain; the short form is still valid and checked the same)
    const r = compilarCopia('analogica', cambio(MEDIDAS_PILOTO, nuevo));
    expect(r.status, nuevo).toBe(1);
    expect(r.stdout, nuevo).toMatch(re);
  }
});

test('app40f, punto 16: «inicio» con { paralelo: [...] }: el diseño de análisis empieza donde el libro, 100 Ω ∥ 100 Ω = 50 Ω (318 Hz)', () => {
  const d = curso40('analisis');
  const t = tarjeta40(d, 'diseno-filtro') as TarjetaWidget40;
  const datos = t.datos as DatosDiseno;
  expect(datos.inicio).toEqual({ R_d: { paralelo: [100, 100] }, C_d: 0.00001 });
  const cat = catalogoPosicion(SEMILLA, datos.posiciones[0]!, datos.max_partes, 50);
  const c = combinacionInicial(cat, { paralelo: [100, 100] })!;
  expect(c.valor).toBeCloseTo(50, 9);
  expect(c.red.t).toBe('paralelo');
  expect(combinacionInicial(cat, [100, 100])!.valor).toBeCloseTo(200, 9);
  const m = d.clase.modelo as unknown as ModeloLigero;
  const base = compilarLigero(m).evaluar({});
  const catC = catalogoPosicion(SEMILLA, datos.posiciones[1]!, datos.max_partes, 1e-5);
  const dis: Diseno = { R_d: { partes: cat.partes, combinacion: c }, C_d: { partes: catC.partes, combinacion: combinacionInicial(catC, 1e-5)! } };
  const nom = comprobarNominal(m, dis, base, datos.especificaciones);
  // f_c = 1/(2π × 50 Ω × 10 µF) = 318 Hz (apN#67), and the three specifications are met
  expect(nom[0]!.valor).toBeCloseTo(318.3, 0);
  expect(nom.every((x) => x.cumple)).toBe(true);
  // the compiler: a parallel start is computed as one (a resistor network), and a bad shape is refused
  expect(compilarCopia('analisis', cambio('R_d: { paralelo: [100, 100] }', 'R_d: { paralelo: [100, 1000] }')).status).toBe(0);
  const mal = compilarCopia('analisis', cambio('R_d: { paralelo: [100, 100] }', 'R_d: { serie: [100, 100] }'));
  expect(mal.status).toBe(1);
  expect(mal.stdout).toMatch(/un valor, una lista \(en serie\) o \{ paralelo: \[valores\] \}/);
  expect(compilarCopia('analisis', cambio('R_d: { paralelo: [100, 100] }', 'R_d: { paralelo: [100, 150] }')).stdout).toMatch(/inicio\.R_d/);
});

test('app40f, punto 10: digital pide V_{IH} lo más baja posible (el libro rechaza 100 kΩ) y no hace Monte Carlo', () => {
  const d = curso40('digital');
  const t = tarjeta40(d, 'diseno-rb') as TarjetaWidget40;
  const datos = t.datos as DatosDiseno;
  expect(conMonteCarlo(datos)).toBe(false);
  expect(datos.especificaciones.find((e) => e.valor === 'V_IH')).toMatchObject({ optimo: 'minimo' });
  const m = d.clase.modelo as unknown as ModeloLigero;
  const base = compilarLigero(m).evaluar({});
  const cats = catalogosDiseno(SEMILLA, m, base, datos);
  const o = optimoDiseno(m, base, datos, cats)!;
  expect(o.exacto).toBe(true);
  const con = (v: number[] | { paralelo: number[] }) => {
    const c = combinacionInicial(cats.R_B!, v as never)!;
    const n = comprobarNominal(m, { R_B: { partes: cats.R_B!.partes, combinacion: c } }, base, datos.especificaciones);
    return { sobre: n[0]!.cumple, optimo: alcanzaOptimo(o, n[1]!.valor), vih: n[1]!.valor };
  };
  // 100 kΩ meets the overdrive (1,9) but its V_IH of 1,89 V is not the lowest: refused, as the book does (apN#152)
  const cien = con([100000]);
  expect(cien.sobre).toBe(true);
  expect(cien.vih).toBeCloseTo(1.89, 2);
  expect(cien.optimo).toBe(false);
  // 10 kΩ does not meet the overdrive (19); the best of the inventory meets both
  expect(con([10000]).sobre).toBe(false);
  const mejor = comprobarNominal(m, { R_B: { partes: cats.R_B!.partes, combinacion: o.combinacion } }, base, datos.especificaciones);
  expect(mejor.every((x) => x.cumple)).toBe(true);
  expect(alcanzaOptimo(o, mejor[1]!.valor)).toBe(true);
  // the book's 100 kΩ ∥ 100 kΩ: 3,8 and 1,28 V (apN#152); with up to three parts the owner's seed goes a little lower
  const libro = con({ paralelo: [100000, 100000] });
  expect(libro.sobre).toBe(true);
  expect(libro.vih).toBeCloseTo(1.28, 2);
  expect(o.mejor).toBeLessThanOrEqual(libro.vih);
  // the compiler: «optimo» only in a one-position design, no histogram without the Monte Carlo
  expect(compilarCopia('digital', cambio('          montecarlo: false', '          montecarlo: false\n          histograma: { valor: sobre, barras: 12 }')).stdout).toMatch(/sin Monte Carlo \(montecarlo: false\) no hay «histograma»/);
  expect(compilarCopia('digital', cambio('optimo: minimo', 'optimo: medio')).stdout).toMatch(/optimo es minimo/);
  const an = compilarCopia('analisis', cambio('{ valor: L_pasa, max: 1, unidad: dB, rotulo: "Pérdida a 100 Hz" }', '{ valor: L_pasa, optimo: minimo, unidad: dB, rotulo: "Pérdida a 100 Hz" }'));
  expect(an.stdout).toMatch(/«optimo» se busca en el inventario para un diseño de una sola posición/);
  // the closing problem of fundamentos asks for the whole equivalent its rubric marks (V_Th and R_Th)
  const fu = curso40('fundamentos').clase.bloques.find((b) => b.id === 'cierre') as unknown as { problema: { partes: { id: string; enunciado: string; rubrica: { id: string }[] }[] } };
  const a = fu.problema.partes.find((p) => p.id === 'cierre-a')!;
  expect(a.enunciado).toMatch(/equivalente de Thévenin.*V_\{Th\} y R_\{Th\}/);
  expect(a.rubrica.map((x) => x.id)).toEqual(['anula', 'vacio', 'numero']);
});

test('app40f, punto 6: los simulacros sin rúbrica en el libro valen 10, con apartados iguales, y lo dicen', () => {
  const linea = 'El libro no da rúbrica para este problema: cada apartado vale lo mismo.';
  for (const c of ['senales', 'sensores', 'taller', 'placas', 'proyectos', 'consolas']) {
    const e = curso40(c).examen!;
    expect(e.enunciado, c).toContain(linea);
    const ps = e.partes.map((p) => p.puntos);
    expect(ps.reduce((a, b) => a + b, 0), c).toBe(10);
    expect(new Set(ps).size, c).toBe(1);
    // every criterion has the same weight inside its part, and integer points
    for (const p of e.partes) expect(new Set(p.rubrica.map((r) => r.puntos)).size, `${c} ${p.id}`).toBe(1);
  }
  // the courses whose book gives a rubric keep it, at 10
  for (const c of ['fundamentos', 'analisis', 'analogica', 'digital', 'potencia']) expect(curso40(c).examen!.partes.reduce((a, p) => a + p.puntos, 0), c).toBe(10);
  // consolas: nothing is marked that the part does not ask (the PLL is asked; the divisor is not given)
  const co = curso40('consolas').examen!;
  const b = co.partes.find((p) => p.id === 'examen-b')!;
  expect(b.enunciado).toMatch(/qué hace falta/);
  const cc = co.partes.find((p) => p.id === 'examen-c')!;
  expect(cc.enunciado).not.toContain('1 016');
  expect(cc.enunciado).toMatch(/Qué divisor entero elige/);
  // the misconceptions' «reaparece» follow the parts that remain
  const r = spawnSync('python3', [path.join(CONTENIDO, 'clases40.py'), '--comprobar'], { encoding: 'utf8' });
  expect(r.stdout).toContain('11 curso(s) correctos');
  expect(r.stdout).not.toContain('aviso');
});

test('app40f, punto 7: las medidas de proyecto cuya diferencia es lo que se mide no llevan tolerancia', () => {
  const sinTol = (c: string, id: string) => (curso40(c).proyecto!.etapas.find((e) => e.id === id) as EtapaProyecto40).medida!;
  for (const [c, id] of [['consolas', 'etapa-linea'], ['consolas', 'etapa-imagen'], ['senales', 'etapa-alias'], ['sensores', 'etapa-termometro']] as const) {
    const m = sinTol(c, id);
    expect(m.calculo, `${c}/${id}`).toBeTruthy();
    expect((m as { tol?: number }).tol, `${c}/${id}`).toBeUndefined();
  }
  const e = curso40('consolas').proyecto!.etapas.find((x) => x.id === 'etapa-linea')!;
  expect(e.texto).toMatch(/desviación de su oscilador/);
  // (app40g, point 1: and no stage takes one at all — the app gives no verdict, so the compiler refuses it)
  expect(leer(path.join(CONTENIDO, 'clases40.py'))).toContain("«tol» no vale aquí: la app pone la medida junto al modelo y no da veredicto");
});

test('app40f, puntos 3, 4, 11 y 15: medidas flotantes con el Brymen, piezas del inventario y los enlaces de la etapa de seguridad', () => {
  const fu = curso40('fundamentos').proyecto!;
  const et = (id: string) => fu.etapas.find((e) => e.id === id)!;
  expect(et('etapa-diodo').texto).toMatch(/con el Brymen/);
  expect(et('etapa-interruptor').texto).toMatch(/con el Brymen/);
  expect(et('etapa-umbral').texto).toMatch(/con el Brymen/);
  for (const e of fu.etapas) if (/COM del FNIRSI/.test(e.texto)) expect(e.texto, e.id).toMatch(/COM del FNIRSI[^.]*a masa/);
  const po = curso40('potencia').proyecto!.etapas.find((e) => e.id === 'etapa-limite')!;
  expect(po.texto).toMatch(/el Brymen en serie, en mA/);
  // the parts from the owner's inventory (the seed has the 1 kΩ, the 104 and the red LED: app40e)
  const yaml = (c: string) => leer(path.join(CONTENIDO, 'clases40', c));
  expect(yaml('potencia.yaml')).toMatch(/R_L: \{.*valor: 1000, origen: inventario \}/);
  expect(yaml('analisis.yaml')).toMatch(/R_n: \{[^}]*valor: 1000, origen: inventario \}/);
  for (const f of ['fundamentos.proyecto.yaml', 'potencia.proyecto.yaml']) expect(yaml(f)).toMatch(/pieza: diodo, referencia: "LED rojo"/);
  expect(yaml('analisis.proyecto.yaml')).toMatch(/R: \{[^}]*valor: 1000, origen: inventario \}/);
  for (const f of ['potencia.yaml', 'analisis.proyecto.yaml', 'fundamentos.proyecto.yaml', 'potencia.proyecto.yaml']) expect(yaml(f)).not.toMatch(/semilla[^\n]*no (la|lo|los) tiene/);
  expect(yaml('placas.yaml')).not.toMatch(/todavía no tiene cerámicos/);
  // taller: the safety stage links the sections the book asks (48.13 and D.4, apN#313), not 48.12 and 48.10
  const ta = curso40('taller').proyecto!.etapas.find((e) => e.id === 'etapa-seguridad')!;
  expect(ta.lecciones).toEqual([]);
  expect(ta.en_el_libro).toEqual([
    { texto: 'Sección 48.13 · medir con seguridad: categorías, aislamiento y masas', parte: 'cap47', ancla: 'sec-new-47-cat' },
    { texto: 'Sección D.4 · el manejo seguro del FNIRSI 2C53T', parte: 'apD', ancla: 'sec-D.4' },
  ]);
  expect(leer(path.join(WEB, 'src/componentes/clases40/Proyecto.svelte'))).toContain('data-enlace-libro');
});

test('app40f, puntos 5, 8, 12, 13 y 14: montaje con C_{in} y C_{out}, la seguridad como cita del libro, saltos y polaridades', () => {
  const d = piloto();
  expect(d.clase.montaje!.texto).toMatch(/C_\{in\}.*positivo hacia la base.*C_\{out\}.*positivo hacia el colector/);
  expect(d.clase.material).toMatch(/positivo hacia la base.*positivo hacia el colector/);
  expect(leer(path.join(CONTENIDO, 'clases40', 'analogica.yaml'))).not.toMatch(/unos 9,7 mV en la base/);
  // the safety card: each block as a quotation of the book, with its printed section
  const s = tarjeta40(d, 'seguridad-banco') as TarjetaWidget40;
  const datos = s.datos as { referencias: string[]; textos: { clave: string; donde: string }[] };
  expect(Object.fromEntries(datos.textos.map((t) => [t.clave, t.donde]))).toMatchObject({ 'apN#1': 'apéndice N', 'apD#7': 'sección D.4', 'cap47#455': 'sección 48.13' });
  const b = bloquesSeguridad(datos as never, ['fnirsi', 'brymen']);
  // (app40g, point 4: the remark on «tú» only with a block that uses it — 48.13's on the two channels is impersonal)
  expect(pieCita(b.find((x) => x.clave === 'cap47#455')!)).toBe('Cita literal del libro, sección 48.13.');
  expect(pieCita(b.find((x) => x.clave === 'cap47#458')!)).toBe('Cita literal del libro, sección 48.13; el libro trata de tú al lector.');
  const sv = leer(path.join(WEB, 'src/componentes/clases40/widgets/Seguridad.svelte'));
  expect(sv).toContain('<blockquote>«{b.texto}»</blockquote>');
  expect(sv).toContain('{pieCita(b)}');
  // señales: the jump is the row where the alias appears or not; the FFT's rule, checked only at three time bases
  const se = tarjeta40(curso40('senales'), 'escalera-alias') as TarjetaWidget40;
  const sd = se.datos as { salto: number; escalones: { id: string; detalle: string }[] };
  expect(sd.escalones[sd.salto]!.id).toBe('reduce');
  expect(sd.escalones.find((x) => x.id === 'fft')!.detalle).toContain('comprobada solo a 100, 200 y 500 µs/div');
  // consolas: 50/9 MHz gives the book's 62,18 Hz; the jump is 60 → 60,0985; the project's oscilloscope has its safety card
  const co = curso40('consolas');
  const m = co.clase.modelo as unknown as ModeloLigero;
  expect(compilarLigero(m).evaluar({ con_fpga: 1 }).f_img_px).toBeCloseTo(62.18, 2);
  const ce = (tarjeta40(co, 'escalera-imagen') as TarjetaWidget40).datos as { salto: number; escalones: { id: string }[] };
  expect(ce.escalones[ce.salto]!.id).toBe('enteros');
  expect(tarjeta40(co, 'seguridad-proyecto').tipo).toBe('seguridad');
  expect(co.clase.no_aplica.seguridad).toBeUndefined();
  // análisis: the electrolytics' positive towards the point with more DC (the book's rule of section N.3, apN#89)
  const an = curso40('analisis');
  expect(an.clase.material).toMatch(/positivo hacia la salida/);
  expect(((tarjeta40(an, 'diseno-filtro') as TarjetaWidget40).datos as DatosDiseno).posiciones[1]!.donde).toMatch(/positivo hacia la salida/);
  // potencia: CH2 said where and in AC coupling; the ladder has the book's row «tu medida»
  const po = curso40('potencia');
  const esc = (tarjeta40(po, 'escalera-rizado') as TarjetaWidget40).datos as { banco?: { medida: { tipo: string; metodo: string; acoplamiento: string } } };
  expect(esc.banco!.medida).toMatchObject({ tipo: 'tension', metodo: 'osciloscopio', acoplamiento: 'AC' });
  const bc = tarjeta40(po, 'banco-continua') as TarjetaWidget40;
  expect(JSON.stringify(bc.proyeccion)).toContain('Rizado · CH2 en la salida, en acoplamiento AC');
});

test('app40f, punto 17: el mensaje de numero_libro dice el número como lo escribe la clase, en la unidad base', () => {
  const r = py(`import clases40_widgets as w
print(json.dumps([w.numero_clase(0.75, 'V'), w.numero_clase(1.7e-9, 'F'), w.numero_clase(-60), w.numero_clase(0.2), w.numero_clase(5100, 'Ω')]))`);
  expect(r).toEqual(['0,75 V', '1,7e-9 F', '−60', '0,2', '5100 Ω']);
});
