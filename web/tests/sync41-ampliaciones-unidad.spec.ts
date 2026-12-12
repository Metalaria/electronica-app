// 1.2 «curado12»: what tests/ampliaciones11-*.spec.ts checked of the 1.1 expansions layer, ported to the native
// content of book 4.1 (the layer is retired: generar.py no longer merges contenido/ampliaciones11/, the book has them).
// In Node, no browser nor server:
//   - every exercise of the ten expansions (their manifests' `respuestas`, with the 4.1 ids) and every exercise new in
//     4.1 (17.9–17.11, 30.26–30.29, 34.10, 39.6–39.8, 48.14–48.16, chapter 54 and appendix K) is the book's own
//     (no «Aún no en el libro»), self-checkable, with two hints, and the checker accepts each answer as written and
//     rejects a wrong value;
//   - every netlist of the expansions is in spice.json, validated in the app's ngspice and linked from the book;
//   - every review question of the expansions keeps its (renamed) id;
//   - the sections new since 4.0 exist with their printed numbers;
//   - 4.0 and 4.1: the exercises of the class appendices are curated as those of 4.1 (N in 4.0; O–X in 4.1, Y still to
//     be curated).
//   EPA_SIN_SERVIDOR=1 EPA_GRUPO=sync41 npx playwright test tests/sync41-ampliaciones-unidad.spec.ts
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { comprobar } from '../src/lib/magnitudes';
import { comprobarPregunta, type Pregunta } from '../src/lib/preguntas-ejercicio';
import { renombrar41 } from '../src/lib/esquemas';

const WEB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(WEB, '..');
const LIBRO = path.join(WEB, 'public', 'libro');
const AMP = path.join(APP, 'contenido', 'ampliaciones11');
const J = <T = any>(f: string): T => JSON.parse(readFileSync(f, 'utf8')) as T; // eslint-disable-line @typescript-eslint/no-explicit-any
const VIEJO = /new-(automatas|maquinas)/;

interface Manifiesto {
  id: string;
  respuestas: Record<string, unknown>;
  spice: Record<string, { parte?: string; refs: string[] }>;
  repaso: string;
}
const MANIFIESTOS: Manifiesto[] = readdirSync(AMP)
  .filter((d) => /^P\d+$/.test(d))
  .sort()
  .map((d) => J<Manifiesto>(path.join(AMP, d, 'ampliacion.json')));

interface Item {
  tipo: 'ej' | 'prob';
  parte: string;
  num: string;
  pos: number[];
  modo: string;
  pistas: string[];
  respuestas: { texto: string; valor: number; alternativas?: unknown[]; nombre: string }[];
  preguntas?: Pregunta[];
  ampliacion?: string;
  nuevo?: boolean;
  origen: string;
}
const ITEMS = J<{ items: Record<string, Item> }>(path.join(LIBRO, 'ejercicios.json')).items;
const REFS = J<Record<string, { num: string; parte?: string; ampliacion?: string }>>(path.join(LIBRO, 'refs.json'));

// exercises new in 4.1 (the book's integra-4.1: grado-4.1 and libro-p10)
const NUEVOS_41 = [
  'ej-18.9', 'ej-18.10', 'ej-18.11', 'ej-31.26', 'ej-31.27', 'ej-31.28', 'ej-31.29', 'ej-56.10', 'ej-38.6', 'ej-38.7',
  'ej-38.8', 'ej-47.14', 'ej-47.15', 'ej-47.16', 'prob-57.A', ...Array.from({ length: 10 }, (_, i) => `ej-57.${i + 1}`),
  ...Array.from({ length: 6 }, (_, i) => `ej-K.${i + 1}`),
];

/** An encoded right answer of a structured question (as tests/ejercicios10-contenido.spec.ts). */
function buena(p: Pregunta): string | null {
  switch (p.tipo) {
    case 'eleccion':
      return String(p.correcta);
    case 'clasificar':
      return p.elementos.map((e) => e.cat).join(',');
    case 'exacta':
      return p.aceptadas[0]!;
    default:
      return null;
  }
}

function comprobarEjercicio(label: string): string[] {
  const it = ITEMS[label];
  if (!it) return [`${label}: no está en ejercicios.json`];
  const mal: string[] = [];
  if (it.ampliacion || it.nuevo) mal.push(`${label}: marcado «Aún no en el libro»`);
  if (!it.pos?.length) mal.push(`${label}: sin sitio en el libro`);
  if (it.modo !== 'auto') mal.push(`${label}: no se comprueba solo (${it.modo})`);
  if (it.origen !== 'curado') mal.push(`${label}: respuestas del analizador, sin curar`);
  if (it.pistas.length < 2) mal.push(`${label}: menos de dos pistas`);
  if (!it.respuestas.length && !(it.preguntas ?? []).length) mal.push(`${label}: nada que comprobar`);
  for (const r of it.respuestas) {
    if (comprobar(r.texto, r as never, r.alternativas as never).tipo !== 'bien') mal.push(`${label}: «${r.texto}» no se acepta`);
    const otro = String(r.valor * 3 + 1).replace('.', ',');
    if (comprobar(otro, r as never, r.alternativas as never).tipo === 'bien') mal.push(`${label}: acepta ${otro}`);
  }
  for (const p of it.preguntas ?? []) {
    const b = buena(p);
    if (b != null && comprobarPregunta(p, b).tipo !== 'bien') mal.push(`${label}/${p.id}: no acepta su respuesta`);
    if (p.tipo === 'eleccion') {
      // every wrong option explained («porque N:» in ejercicios_curado.txt), exactly one accepted
      const malas = p.opciones.map((_, i) => i).filter((i) => i !== p.correcta);
      const exp = Object.keys(p.porque ?? {}).map(Number).sort((a, c) => a - c);
      if (JSON.stringify(exp) !== JSON.stringify(malas)) mal.push(`${label}/${p.id}: falta el «por qué no» de alguna opción`);
    }
  }
  return mal;
}

test('las diez ampliaciones de la 1.1 son del libro: sus 90 ejercicios se comprueban solos, con dos pistas y sus respuestas aceptadas', () => {
  expect(MANIFIESTOS.map((m) => m.id)).toEqual(['P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08', 'P09', 'P13']);
  const labels = MANIFIESTOS.flatMap((m) => Object.keys(m.respuestas).map(renombrar41));
  expect(labels).toHaveLength(90);
  expect(labels.filter((l) => VIEJO.test(l))).toEqual([]);
  expect(labels.flatMap(comprobarEjercicio)).toEqual([]);
  // nothing in the generated content is marked as an expansion any more
  expect(Object.entries(ITEMS).filter(([, it]) => it.ampliacion || it.nuevo).map(([l]) => l)).toEqual([]);
  expect(Object.entries(REFS).filter(([, r]) => r.ampliacion).map(([l]) => l)).toEqual([]);
});

test('los 31 ejercicios nuevos de la 4.1 están curados: se comprueban solos, con dos pistas y sus respuestas aceptadas', () => {
  expect(NUEVOS_41).toHaveLength(31);
  expect(NUEVOS_41.flatMap(comprobarEjercicio)).toEqual([]);
  // the whole book: no exercise left with only the parser's answers
  // (4.1: los de los apéndices O–Y (edición 4.7) are curated too, the 44 of Y, the consoles, the last)
  expect(Object.entries(ITEMS).filter(([, it]) => it.origen !== 'curado').map(([l]) => l)).toEqual([]);
  expect(Object.keys(ITEMS).filter((l) => /^(ej|prob)-Y\./.test(l))).toHaveLength(44);
  // a few values recomputed here, against the book's solutions (the rest: the curated file's own comments)
  const r = (l: string, n: number) => ITEMS[l]!.respuestas[n]!;
  expect(comprobar('24 464', r('ej-K.1', 0) as never).tipo).toBe('bien'); // 90 000 − 65 536
  expect(comprobar('90 000', r('ej-K.1', 0) as never).tipo).not.toBe('bien');
  expect(comprobar('−20,78 °', r('ej-57.1', 3) as never).tipo).toBe('bien'); // codo abajo
  expect(comprobar('20,78 °', r('ej-57.1', 3) as never).tipo).not.toBe('bien');
  expect(comprobar('1,608', r('ej-31.29', 0) as never, r('ej-31.29', 0).alternativas as never).tipo).toBe('bien'); // K_p = 1,60
  expect(comprobar('2,37', r('ej-47.15', 6) as never).tipo).toBe('bien'); // t de Student, ν = 8, 95,45 %
  expect(comprobar('2', r('ej-47.15', 6) as never).tipo).not.toBe('bien');
});


// 4.0: the 33 of appendix N (edición 4.6), curated as the 4.1 ones: problems N.1 to N.11 and exercises N.1 to N.22
const APENDICE_N = [
  ...Array.from({ length: 11 }, (_, i) => `prob-N.${i + 1}`),
  ...Array.from({ length: 22 }, (_, i) => `ej-N.${i + 1}`),
];

test('los 33 del apéndice N (edición 4.6) están curados: se comprueban solos, con dos pistas y sus respuestas aceptadas', () => {
  expect(APENDICE_N.flatMap(comprobarEjercicio)).toEqual([]);
  // every part is checked by the app: no self-assessed part left (the reasoning ones are choices with the book's words)
  expect(APENDICE_N.filter((l) => ((ITEMS[l] as Item & { otras?: unknown[] }).otras ?? []).length)).toEqual([]);
  // a few values recomputed here, against the book's solutions (the rest: the curated file's own comments)
  const r = (l: string, n: number) => ITEMS[l]!.respuestas[n]!;
  expect(comprobar('60,0985 Hz', r('prob-N.11', 4) as never).tipo).toBe('bien'); // 5 369 318/89 342
  expect(comprobar('60,0988 Hz', r('prob-N.11', 4) as never).tipo).not.toBe('bien'); // the skipped dot's average
  expect(comprobar('60,0988 Hz', r('prob-N.11', 5) as never).tipo).toBe('bien');
  expect(comprobar('34', r('ej-N.8', 1) as never).tipo).toBe('bien'); // 34,7 rounded down
  expect(comprobar('35', r('ej-N.8', 1) as never).tipo).not.toBe('bien');
  expect(comprobar('−2,29', r('ej-N.13', 0) as never).tipo).toBe('bien'); // (0,6000 − 1,206 − 0,0771)/298,15
  expect(comprobar('2,29', r('ej-N.13', 0) as never).tipo).not.toBe('bien');
});

// 4.1: los de los apéndices O–S (edición 4.7), the book's class appendices, curated as the 33 of appendix N: 128 in all,
// with the problems first in each appendix (as the book prints them). T–X have their own list below; Y is still to be
// curated: it gets its own list when it is, and the counts in the other tests rise again
const APENDICES_O_S: [string, number, number][] = [['O', 7, 21], ['P', 4, 12], ['Q', 8, 24], ['R', 8, 24], ['S', 5, 15]];
const APENDICES_O_S_LABELS = APENDICES_O_S.flatMap(([a, p, e]) => [
  ...Array.from({ length: p }, (_, i) => `prob-${a}.${i + 1}`),
  ...Array.from({ length: e }, (_, i) => `ej-${a}.${i + 1}`),
]);

test('los 128 de los apéndices O–S (edición 4.7) están curados: se comprueban solos, con dos pistas y sus respuestas aceptadas', () => {
  expect(APENDICES_O_S_LABELS).toHaveLength(128);
  // every exercise and problem of O–S in the book is in the list, and no other
  const delLibro = Object.keys(ITEMS).filter((l) => /^(ej|prob)-[O-S]\./.test(l));
  expect([...delLibro].sort()).toEqual([...APENDICES_O_S_LABELS].sort());
  expect(APENDICES_O_S_LABELS.flatMap(comprobarEjercicio)).toEqual([]);
  // every part is checked by the app: no self-assessed part left (the reasoning ones are choices with the book's words)
  expect(APENDICES_O_S_LABELS.filter((l) => ((ITEMS[l] as Item & { otras?: unknown[] }).otras ?? []).length)).toEqual([]);
  // every choice quotes the book's solution and explains each wrong option
  for (const l of APENDICES_O_S_LABELS) {
    for (const p of ITEMS[l]!.preguntas ?? []) expect((p as { explicacion?: string }).explicacion, `${l}/${p.id}`).toBeTruthy();
  }
  // a few values recomputed here by hand, against the book's solutions (the rest: the curated file's own comments)
  const r = (l: string, nombre: string) => {
    const x = ITEMS[l]!.respuestas.find((y) => y.nombre.replace(/<[^>]+>/g, '') === nombre);
    if (!x) throw new Error(`${l}: no hay «${nombre}»`);
    return x as never;
  };
  const bien = (texto: string, l: string, nombre: string) => {
    const x = r(l, nombre) as { alternativas?: unknown[] };
    return comprobar(texto, x as never, x.alternativas as never).tipo === 'bien';
  };
  // prob-O.2: 2,4652 V + 0,6582 mA × 51,95 Ω = 2,4994 V, 0,6 mV under the 2,5 V of the knob
  expect(bien('2,4994 V', 'prob-O.2', 'Tensión en vacío que da la recta')).toBe(true);
  expect(bien('2,5 V', 'prob-O.2', 'Tensión en vacío que da la recta')).toBe(false);
  // ej-O.15: (230/12)² × 8 = 2 938,9 Ω, «unos 2,9 kΩ» also accepted
  expect(bien('2 939 Ω', 'ej-O.15', 'Resistencia vista desde el primario')).toBe(true);
  expect(bien('2,9 kΩ', 'ej-O.15', 'Resistencia vista desde el primario')).toBe(true);
  expect(bien('153 Ω', 'ej-O.15', 'Resistencia vista desde el primario')).toBe(false); // 8 × 19,17, a instead of a²
  // prob-P.3: the cascade, 1/(A′ + B′/R_L) = 1/(6,575 + 4,368) = 0,0914, not the square of one T, 0,423² = 0,179
  expect(bien('0,0914', 'prob-P.3', 'Ganancia de la cascada con la carga')).toBe(true);
  expect(bien('0,179', 'prob-P.3', 'Ganancia de la cascada con la carga')).toBe(false);
  // prob-Q.4: 2 × 10⁵/(1 + 2 × 10⁵/101) = 100,95, not the ideal 101
  expect(bien('100,95', 'prob-Q.4', 'Ganancia realimentada')).toBe(true);
  expect(bien('101', 'prob-Q.4', 'Ganancia realimentada')).toBe(false);
  // prob-R.7: 1 µs/(0,8473 × 150 pF) = 7 868 Ω; ej-R.12: 13/125 kHz = 104 µs
  expect(bien('7,87 kΩ', 'prob-R.7', 'Rmáx del pull-up a 100 kHz')).toBe(true);
  expect(bien('104 µs', 'ej-R.12', 'Tiempo por conversión')).toBe(true);
  expect(bien('8 µs', 'ej-R.12', 'Tiempo por conversión')).toBe(false); // 1/125 kHz, one cycle
  // prob-S.3: of the 2,7 J the rotor gives up, 0,3 C × 6 V = 1,8 J go to the supply and 0,9 J stay in the armature
  expect(bien('1,8 J', 'prob-S.3', 'Energía para la fuente')).toBe(true);
  expect(bien('2,7 J', 'prob-S.3', 'Energía para la fuente')).toBe(false);
  expect(bien('0,9 J', 'prob-S.3', 'Energía que se queda en el inducido')).toBe(true);
  // ej-R.4: 0xB6 = 1011 0110 = 182, and −74 in two's complement
  const hex = (ITEMS['ej-R.4']!.preguntas ?? [])[0]!;
  expect(comprobarPregunta(hex, '1011 0110').tipo).toBe('bien');
  expect(comprobarPregunta(hex, '10110111').tipo).not.toBe('bien');
  expect(bien('−74', 'ej-R.4', 'En complemento a dos de 8 bits')).toBe(true);
  expect(bien('74', 'ej-R.4', 'En complemento a dos de 8 bits')).toBe(false);
});

// 4.1: los de los apéndices T–X (edición 4.7), curated as those of O–S: 116 in all, the problems first in each appendix
// (T: signals, RF and communications; U: microcontrollers and sensors; V: the bench and its instruments; W: PCB, signal
// integrity and reliability; X: the FM7303 and the integration projects). Y (the consoles) waits for its owner
const APENDICES_T_X: [string, number, number][] = [['T', 5, 15], ['U', 6, 18], ['V', 11, 33], ['W', 3, 9], ['X', 4, 12]];
const APENDICES_T_X_LABELS = APENDICES_T_X.flatMap(([a, p, e]) => [
  ...Array.from({ length: p }, (_, i) => `prob-${a}.${i + 1}`),
  ...Array.from({ length: e }, (_, i) => `ej-${a}.${i + 1}`),
]);

test('los 116 de los apéndices T–X (edición 4.7) están curados: se comprueban solos, con dos pistas y sus respuestas aceptadas', () => {
  expect(APENDICES_T_X_LABELS).toHaveLength(116);
  // every exercise and problem of T–X in the book is in the list, and no other
  const delLibro = Object.keys(ITEMS).filter((l) => /^(ej|prob)-[T-X]\./.test(l));
  expect([...delLibro].sort()).toEqual([...APENDICES_T_X_LABELS].sort());
  expect(APENDICES_T_X_LABELS.flatMap(comprobarEjercicio)).toEqual([]);
  // every part is checked by the app: no self-assessed part left (the reasoning ones are choices with the book's words)
  expect(APENDICES_T_X_LABELS.filter((l) => ((ITEMS[l] as Item & { otras?: unknown[] }).otras ?? []).length)).toEqual([]);
  for (const l of APENDICES_T_X_LABELS) {
    for (const p of ITEMS[l]!.preguntas ?? []) expect((p as { explicacion?: string }).explicacion, `${l}/${p.id}`).toBeTruthy();
  }
  // a few values recomputed here by hand, against the book's solutions (the rest: the curated file's own comments)
  const bien = (texto: string, l: string, nombre: string) => {
    const x = ITEMS[l]!.respuestas.find((y) => y.nombre.replace(/<[^>]+>/g, '') === nombre) as { alternativas?: unknown[] } | undefined;
    if (!x) throw new Error(`${l}: no hay «${nombre}»`);
    return comprobar(texto, x as never, x.alternativas as never).tipo === 'bien';
  };
  // prob-T.3: the series termination completes the driver's 15 Ω up to Z0: 50 − 15 = 35 Ω, not the 50 Ω of the line
  expect(bien('35 Ω', 'prob-T.3', 'Resistencia de terminación serie')).toBe(true);
  expect(bien('50 Ω', 'prob-T.3', 'Resistencia de terminación serie')).toBe(false);
  // ej-T.8: 2 × 100,0 − 100,2 = 99,8 MHz, not the third harmonic
  expect(bien('99,8 MHz', 'ej-T.8', 'Producto inferior, 2f1 − f2')).toBe(true);
  expect(bien('300 MHz', 'ej-T.8', 'Producto inferior, 2f1 − f2')).toBe(false);
  // prob-U.3: half a bit over the 9,5 bits up to the centre of the stop bit, 5,26 %, and 2,63 % for each end
  expect(bien('5,26 %', 'prob-U.3', 'Margen de reloj teórico total')).toBe(true);
  expect(bien('2,63 %', 'prob-U.3', 'Margen por equipo')).toBe(true);
  expect(bien('5,26 %', 'prob-U.3', 'Margen por equipo')).toBe(false);
  // prob-V.10: 240 MHz/(454 × 200) = 2 643,2 Hz, above the 2 640 asked for
  expect(bien('2 643,2 Hz', 'prob-V.10', 'Frecuencia real para 2 640 Hz')).toBe(true);
  expect(bien('2 640 Hz', 'prob-V.10', 'Frecuencia real para 2 640 Hz')).toBe(false);
  // prob-W.2: 1 − 2·e^(−52,08/63,5) = 0,119 at the centre of the bit, a 12 % opening, 61 % at its end
  expect(bien('12 %', 'prob-W.2', 'Apertura del ojo en el centro del bit')).toBe(true);
  expect(bien('61 %', 'prob-W.2', 'Apertura del ojo en el centro del bit')).toBe(false);
  // prob-X.2: three independent contributions in quadrature, √(0,05² + 0,02² + 0,01²) = 0,0548 %, not their sum 0,08 %
  expect(bien('0,0548 %', 'prob-X.2', 'Error total de la tensión')).toBe(true);
  expect(bien('0,08 %', 'prob-X.2', 'Error total de la tensión')).toBe(false);
  // prob-X.4: A5 + 09 + 02 + 00 = B0 modulo 256, the next frame's last byte
  const b0 = (ITEMS['prob-X.4']!.preguntas ?? []).find((p) => p.tipo === 'exacta')!;
  expect(comprobarPregunta(b0, 'B0').tipo).toBe('bien');
  expect(comprobarPregunta(b0, 'AE').tipo).not.toBe('bien');
});

test('netlists de las ampliaciones: en spice.json, validadas en el ngspice de la app y enlazadas desde el libro', () => {
  const s = J<{ netlists: Record<string, { fichero: string; refs: string[]; ampliacion?: string; motor: { estado: string } }> }>(path.join(LIBRO, 'spice.json')).netlists;
  let n = 0;
  for (const m of MANIFIESTOS) {
    for (const [nombre, v] of Object.entries(m.spice)) {
      n++;
      const claves = Object.keys(s).filter((k) => k.endsWith(`/${nombre}`) && (!v.parte || k.split('/')[0] === renombrar41(v.parte)));
      expect(claves, `${m.id} ${nombre}`).toHaveLength(1);
      const x = s[claves[0]!]!;
      expect(x.ampliacion, nombre).toBeUndefined();
      expect(x.motor.estado, nombre).toBe('ok');
      expect(x.refs.length, nombre).toBeGreaterThan(0);
      for (const ref of x.refs) expect(REFS[ref], `${nombre} → ${ref}`).toBeTruthy();
      expect(existsSync(path.join(LIBRO, x.fichero)), x.fichero).toBe(true);
    }
  }
  expect(n).toBe(116);
});

test('las preguntas de repaso de las ampliaciones conservan su id (renombrado en la 4.1)', () => {
  const ids = new Set<string>();
  for (const f of readdirSync(path.join(LIBRO, 'repaso'))) {
    if (f === 'indice.json') continue;
    for (const q of J<{ preguntas: { id: string }[] }>(path.join(LIBRO, 'repaso', f)).preguntas) ids.add(q.id);
  }
  let n = 0;
  for (const m of MANIFIESTOS) {
    const r = J<{ preguntas: { id: string }[] } | { id: string }[]>(path.join(AMP, m.id, m.repaso));
    for (const q of Array.isArray(r) ? r : r.preguntas) {
      n++;
      expect(ids.has(renombrar41(q.id)), `${m.id} ${q.id}`).toBe(true);
    }
  }
  expect(n).toBeGreaterThanOrEqual(60);
});

test('las secciones nuevas desde la 4.0 existen con su número impreso', () => {
  const num: Record<string, string> = {
    'sec-new-24-trifasica': '23.10',
    'sec-55.1': '31.1',
    'sec-56.1': '34.1',
    'sec-new-18-datos': '17.10',
    'sec-new-31-muestreado': '30.17',
    'sec-new-47-gum': '48.4',
    'sec-new-38-ensamblador': '39.16',
    'sec-57.1': '54.1',
    'sec-57.9': '54.9',
    'sec-K.1': 'K.1',
  };
  for (const [l, n] of Object.entries(num)) expect(REFS[l]?.num, l).toBe(n);
});
