// 3.0 (app30b) in Node: the owner's point 3 and the app's side of point 4.
//   3  the bench profile that learns from the notebook (lib/perfil30/aprendizaje.ts): the paired measurements of an
//      entry (a 2.5 profile result, the comparison table of a record, a reading against a known value, a figure
//      measured again), one correction per instrument, function, range and AC band, with its count, spread and dates;
//      an entry deleted leaves it; the corrections the band of tolerances uses (corregir.ts); the migration of the
//      store `cuaderno-banco` to its schema 2 (lib/esquemas.ts), on the device's storage (lib/migrar.ts) and on a
//      synchronisation collection, idempotent; two devices' notebooks merged (fusion.ts) learn the same profile;
//   4  the living figure (lib/libro-vivo/figura-viva.ts): the book's file of measured figures (the real one, by
//      libro30), the reader's series over the author's with the difference and no verdict, a run of the executor on
//      the simulated bench (app30a) saved as a notebook entry — whose pairs are learnt only from a real bench.
//   EPA_SIN_SERVIDOR=1 PLAYWRIGHT_BROWSERS_PATH=… npx playwright test tests/perfil30-unidad.spec.ts --workers=1
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  aprender,
  bandaDe,
  claveDe,
  conMedidas,
  correccionPara,
  medidaConocida,
  medidaValida,
  medidasDeComparacion,
  medidasDeEntrada,
  medidasDeItem,
  rangoDe,
  textoBanda,
  textoCorreccion,
  textoRango,
  type MedidaPareada,
} from '../src/lib/perfil30/aprendizaje.ts';
import { corregirLecturaBrymen, corregirLecturaFnirsi } from '../src/lib/perfil30/corregir.ts';
import { itemEscala, itemRecta, itemRespuesta, idPerfil, type Perfil } from '../src/lib/banco24/perfil.ts';
import { entradaValida, nuevaEntrada, zipCuaderno, leerZip, type EntradaCuaderno } from '../src/lib/cuaderno/cuaderno.ts';
import { entradaConocida, entradaPerfil, entradaRegistro } from '../src/lib/cuaderno/desde.ts';
import { ESQUEMAS, FORMATO_DATOS, MIGRACIONES, migrarColecciones, migrarValor } from '../src/lib/esquemas.ts';
import { migrarAlmacen } from '../src/lib/migrar.ts';
import { fusionarColecciones, type Coleccion } from '../src/lib/sincronizacion/fusion.ts';
import type { Almacen } from '../src/lib/almacen.ts';
import { leerFiguras } from '../src/lib/banco30/figuras.ts';
import { planificar } from '../src/lib/banco30/plan.ts';
import { EjecutorReceta } from '../src/lib/banco30/ejecutor.ts';
import { BancoSimulado } from '../src/lib/banco30/backend-simulado.ts';
import type { FiguraMedida, ResultadoReceta } from '../src/lib/banco30/tipos.ts';
import {
  compararFigura,
  compararSerie,
  entradaFiguraViva,
  etiquetaDe,
  figuraDeEtiqueta,
  gruposDeEjes,
  medidasDeResultado,
  textoDiferencia,
  textoValor,
} from '../src/lib/libro-vivo/figura-viva.ts';

test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'no browser: once'));

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.join(AQUI, '..');
const FICHERO_LIBRO = path.join(WEB, 'public', 'libro', 'figuras-medidas.json');
const PRUEBA = JSON.parse(readFileSync(path.join(AQUI, 'banco30', 'figuras-medidas.json'), 'utf8')) as { figuras: Record<string, FiguraMedida> };

const DIA = Date.UTC(2026, 11, 3, 10);
const H = 3_600_000;

/** A 2.5 notebook entry «Guardado en el perfil del banco» as a 2.5 app wrote it (no `medidas`). */
function entrada25(id: string, item: ReturnType<typeof itemEscala>): EntradaCuaderno {
  const e = nuevaEntrada({ ...entradaPerfil(item), id }, item.t) as EntradaCuaderno & { medidas?: unknown };
  delete e.medidas;
  return e;
}

const escala3 = itemEscala('2C53T stock-link', 'pracM-8', 3, 0.061, 0.055, 0.067, 30, DIA);
const escala4 = itemEscala('2C53T stock-link', 'pracM-7', 4, -0.12, -0.2, -0.05, 12, DIA + H);
const tonos = itemRespuesta('2C53T stock-link', 'pracM-8', [[1000, 0.9949], [2000, 0.9633], [4000, 0.697]], DIA + 2 * H);

// ------------------------------------------------------------------ 3: what an entry teaches

test('medidas de un resultado de la 2.5: escala de continua y respuesta en alterna; la recta no es una corrección', () => {
  expect(medidasDeItem(escala3)).toEqual([{ aparato: 'fnirsi', funcion: 'V DC', rango: 'V/3', frecuencia: null, referencia: 'brymen', desvio: 0.061, n: 30, min: 0.055, max: 0.067 }]);
  const ac = medidasDeItem(tonos);
  expect(ac.map((m) => [m.funcion, m.frecuencia, Number(m.desvio.toFixed(4)), m.rango])).toEqual([
    ['V AC', 1000, -0.51, ''],
    ['V AC', 2000, -3.67, ''],
    ['V AC', 4000, -30.3, ''],
  ]);
  expect(medidasDeItem(itemRecta('x', 'pracM-6', 0.0008, -0.016, 56, DIA))).toEqual([]);
  for (const m of [...medidasDeItem(escala3), ...ac]) expect(medidaValida(m)).toBe(true);
  // (a reading against itself, a function the profile does not know, a zero count: not a paired measurement)
  expect(medidaValida({ ...ac[0], referencia: 'fnirsi' })).toBe(false);
  expect(medidaValida({ ...ac[0], funcion: '°C' })).toBe(false);
  expect(medidaValida({ ...ac[0], n: 0 })).toBe(false);
});

test('bandas de frecuencia 1-2-5 y escalas por decimales, en palabras', () => {
  expect([0.5, 1, 1.99, 2, 447.09, 999.9, 1000, 4123.71, 50000, 100000, 2e5, null].map(bandaDe)).toEqual([
    '<1', '1-2', '1-2', '2-5', '200-500', '500-1000', '1000-2000', '2000-5000', '50000-100000', '>100000', '>100000', '',
  ]);
  expect(textoBanda('200-500')).toBe('de 200 a 500 Hz');
  expect(textoBanda('500-1000')).toBe('de 500 Hz a 1 kHz');
  expect(textoBanda('2000-5000')).toBe('de 2 a 5 kHz');
  expect(textoBanda('')).toBe('frecuencia sin anotar');
  expect(rangoDe('mV', 2)).toBe('mV/2');
  expect(rangoDe('V', null)).toBe('');
  expect(textoRango('V/3')).toBe('en V con tres decimales en pantalla');
  // the key: the band only in AC
  const m = medidasDeItem(escala3)[0]!;
  expect(claveDe(m)).toBe('fnirsi|V DC|V/3||brymen');
  expect(claveDe({ ...m, funcion: 'V AC', frecuencia: 447.09 })).toBe('fnirsi|V AC|V/3|200-500|brymen');
});

test('la tabla de comparaciones del registro: FNIRSI frente al Brymen, con la escala de su pantalla', () => {
  const filas = [
    { unidad: 'V', magnitud: 'V ⎓', fnirsi: 1.2353, brymen: 1.2345, textoFnirsi: '1,2353 V ⎓' },
    { unidad: 'V', magnitud: 'V ∿', fnirsi: 0.5121, brymen: 0.5132, textoFnirsi: '512,1 mV ∿' },
    { unidad: 'Ω', magnitud: 'Ω', fnirsi: 9990, brymen: 10002, textoFnirsi: '9,990 kΩ' },
    // (AC+DC is not a function of the profile; a Brymen at 0 gives no ratio)
    { unidad: 'V', magnitud: 'V AC+DC', fnirsi: 1, brymen: 1, textoFnirsi: '1,000 V' },
    { unidad: 'V', magnitud: 'V ⎓', fnirsi: 0.001, brymen: 0, textoFnirsi: '0,001 V ⎓' },
  ];
  const m = medidasDeComparacion(filas);
  expect(m.map((x) => [x.funcion, x.rango, x.frecuencia])).toEqual([
    ['V DC', 'V/4', null],
    ['V AC', 'mV/1', null],
    ['Ω', 'kΩ/3', null],
  ]);
  expect(m[0]!.desvio).toBeCloseTo(100 * (1.2353 / 1.2345 - 1), 12);
  expect(m[0]!.medido).toBe(1.2353);
  expect(m[0]!.valorReferencia).toBe(1.2345);
  // the entry of the record carries them
  const e = nuevaEntrada({ ...entradaRegistro([['Brymen', '3']], 'csv', '12 s', m) }, DIA);
  expect(medidasDeEntrada(e)).toHaveLength(3);
  expect(entradaValida(e)).toBe(true);
});

test('aprender: cada aportación con su entrada, media por lecturas, dispersión, desviación típica y fechas', () => {
  const a = entrada25('a', escala3);
  const b = nuevaEntrada(
    { ...entradaRegistro([], '', '20 s', medidasDeComparacion([{ unidad: 'V', magnitud: 'V ⎓', fnirsi: 2.001, brymen: 2.0, textoFnirsi: '2,001 V ⎓' }])), id: 'b', fecha: DIA + 5 * H },
    DIA + 5 * H,
  );
  const c = entrada25('c', tonos);
  const conocida = medidaConocida({ aparato: 'brymen', funcion: 'V DC', unidad: 'V', decimales: 4, frecuencia: null, medido: 2.4987, conocido: 2.5, n: 5, que: 'referencia de 2,500 V' })!;
  const d = nuevaEntrada({ ...entradaConocida(conocida, '2,4987 V', '2,500 V'), id: 'd', fecha: DIA + 6 * H }, DIA + 6 * H);
  const p = aprender([a, b, c, d]);
  expect(p.entradas).toBe(4);
  expect(p.aportes).toBe(1 + 1 + 3 + 1);
  // the FNIRSI's DC display with three decimals: the 2.5 result (30 steps) and one row of a record
  const v3 = p.correcciones.find((x) => x.clave === 'fnirsi|V DC|V/3||brymen')!;
  expect(v3.entradas).toEqual(['a', 'b']);
  expect(v3.lecturas).toBe(31);
  const d2 = 100 * (2.001 / 2 - 1);
  expect(v3.media).toBeCloseTo((30 * 0.061 + d2) / 31, 12);
  // (the record's row, +0,050 %, is below the lowest step of M.8; the highest stays M.8's)
  expect(v3.minimo).toBeCloseTo(d2, 12);
  expect(v3.maximo).toBe(0.067);
  const m0 = (0.061 + d2) / 2;
  expect(v3.desviacion).toBeCloseTo(Math.sqrt(((0.061 - m0) ** 2 + (d2 - m0) ** 2) / 1), 12);
  expect(v3.primera).toBe(DIA);
  expect(v3.ultima).toBe(DIA + 5 * H);
  // AC: one correction per band, no range known
  const ac = p.correcciones.filter((x) => x.funcion === 'V AC');
  expect(ac.map((x) => [x.banda, x.lecturas, x.rango])).toEqual([
    ['1000-2000', 1, ''],
    ['2000-5000', 2, ''],
  ]);
  expect(ac[0]!.media).toBeCloseTo(-0.51, 9);
  expect(ac[0]!.desviacion).toBeNull();
  expect(ac[1]!.media).toBeCloseTo((-3.67 - 30.3) / 2, 9);
  expect(ac[1]!.desviacion).toBeCloseTo(Math.abs(-3.67 + 30.3) / Math.SQRT2, 9);
  // the Brymen against the known value
  const bm = p.correcciones.find((x) => x.aparato === 'brymen')!;
  expect(bm.clave).toBe('brymen|V DC|V/4||conocida');
  expect(bm.media).toBeCloseTo(-0.052, 9);
  expect(bm.aportes[0]!.que).toBe('referencia de 2,500 V');
  // the order of the page: instrument, function, range, band
  expect(p.correcciones.map((x) => x.clave)).toEqual([
    'brymen|V DC|V/4||conocida',
    'fnirsi|V DC|V/3||brymen',
    'fnirsi|V AC||1000-2000|brymen',
    'fnirsi|V AC||2000-5000|brymen',
  ]);
  expect(textoCorreccion(v3)).toContain('su FNIRSI lee +0,061 % respecto a su Brymen (31 lecturas de 2 entradas del cuaderno');
});

test('borrar una entrada del cuaderno la quita del perfil; sin entradas no queda nada', () => {
  const a = entrada25('a', escala3);
  const otra = entrada25('x', itemEscala('2C53T stock-link', 'pracM-8', 3, 0.07, 0.07, 0.07, 10, DIA + H));
  const c = entrada25('c', tonos);
  const antes = aprender([a, otra, c]);
  expect(antes.correcciones.find((x) => x.clave === 'fnirsi|V DC|V/3||brymen')!.entradas).toEqual(['a', 'x']);
  const despues = aprender([a, c]);
  const v3 = despues.correcciones.find((x) => x.clave === 'fnirsi|V DC|V/3||brymen')!;
  expect(v3.entradas).toEqual(['a']);
  expect(v3.lecturas).toBe(30);
  expect(v3.media).toBeCloseTo(0.061, 12);
  expect(v3.aportes.every((x) => x.entrada === 'a')).toBe(true);
  expect(aprender([c]).correcciones.some((x) => x.funcion === 'V DC')).toBe(false);
  expect(aprender([])).toEqual({ correcciones: [], entradas: 0, aportes: 0 });
});

test('corregir una lectura: lo aprendido primero (escala exacta, banda), si no los resultados de la 2.4; el Brymen solo frente a un valor conocido', () => {
  const perfil25: Perfil = { [idPerfil('fnirsi', 'escala-vdc', 3)]: escala3, [idPerfil('fnirsi', 'respuesta-vac')]: tonos };
  // nothing learnt: as 2.4 (the 2.5 result)
  const sin = corregirLecturaFnirsi(perfil25, null, 2.0, { unidad: 'V', prefijo: '', decimales: 3, ac: false, frecuencia: null })!;
  expect(sin.valor).toBeCloseTo(2 / 1.00061, 12);
  expect(sin.texto).toContain('el perfil de su banco (práctica M.8');
  // learnt from the notebook: its own figure, and says so
  const p = aprender([
    nuevaEntrada({ origen: 'nota', titulo: 'x', id: 'n1', medidas: [{ aparato: 'fnirsi', funcion: 'V DC', rango: 'V/3', frecuencia: null, referencia: 'brymen', desvio: 0.1, n: 4 }] }, DIA),
    nuevaEntrada({ origen: 'nota', titulo: 'y', id: 'n2', medidas: [{ aparato: 'fnirsi', funcion: 'V AC', rango: '', frecuencia: 450, referencia: 'brymen', desvio: -1, n: 5 }] }, DIA),
  ]);
  const con = corregirLecturaFnirsi(perfil25, p, 2.0, { unidad: 'V', prefijo: '', decimales: 3, ac: false, frecuencia: null })!;
  expect(con.valor).toBeCloseTo(2 / 1.001, 12);
  expect(con.texto).toMatch(/^corregida con lo que su banco ha aprendido: en V con tres decimales en pantalla, su FNIRSI lee \+0,100 % respecto a su Brymen \(4 lecturas de 1 entrada del cuaderno, siempre \+0,100 %; la última del/);
  // another range: nothing learnt for it → the 2.5 result does not have it either
  expect(corregirLecturaFnirsi(perfil25, p, 0.2, { unidad: 'V', prefijo: 'm', decimales: 1, ac: false, frecuencia: null })).toBeNull();
  // AC: the band of the frame's frequency (any range: none was noted); another band → the 2.5 response
  const ac = corregirLecturaFnirsi(perfil25, p, 1.0, { unidad: 'V', prefijo: '', decimales: 4, ac: true, frecuencia: 470 })!;
  expect(ac.valor).toBeCloseTo(1 / 0.99, 12);
  expect(ac.texto).toContain('de 200 a 500 Hz');
  const ac2 = corregirLecturaFnirsi(perfil25, p, 1.0, { unidad: 'V', prefijo: '', decimales: 4, ac: true, frecuencia: 1500 })!;
  expect(ac2.texto).toContain('el perfil de su banco (práctica M.8');
  // without a frequency an AC correction learnt by band does not apply
  expect(correccionPara(p, { aparato: 'fnirsi', funcion: 'V AC', unidad: 'V', decimales: 4, frecuencia: null })).toBeNull();
  // the Brymen: only against a value known beforehand
  expect(corregirLecturaBrymen(p, 2.0, { unidad: 'V', prefijo: '', decimales: 4, ac: false, frecuencia: null })).toBeNull();
  const k = medidaConocida({ aparato: 'brymen', funcion: 'V DC', unidad: 'V', decimales: 4, frecuencia: null, medido: 2.4987, conocido: 2.5, n: 1, que: 'ref' })!;
  const pk = aprender([nuevaEntrada({ ...entradaConocida(k, '2,4987 V', '2,500 V'), id: 'k' }, DIA)]);
  const bm = corregirLecturaBrymen(pk, 2.4987, { unidad: 'V', prefijo: '', decimales: 4, ac: false, frecuencia: null })!;
  expect(bm.valor).toBeCloseTo(2.5, 12);
  expect(bm.texto).toContain('su Brymen lee −0,052 % respecto a un valor conocido');
  // a known value is preferred to the Brymen for the FNIRSI
  const ambos = aprender([
    nuevaEntrada({ origen: 'nota', titulo: 'b', id: 'b', medidas: [{ aparato: 'fnirsi', funcion: 'V DC', rango: 'V/3', frecuencia: null, referencia: 'brymen', desvio: 0.1, n: 40 }] }, DIA),
    nuevaEntrada({ origen: 'nota', titulo: 'c', id: 'c', medidas: [{ aparato: 'fnirsi', funcion: 'V DC', rango: 'V/3', frecuencia: null, referencia: 'conocida', desvio: 0.3, n: 1 }] }, DIA),
  ]);
  expect(correccionPara(ambos, { aparato: 'fnirsi', funcion: 'V DC', unidad: 'V', decimales: 3, frecuencia: null })!.referencia).toBe('conocida');
});

// ------------------------------------------------------------------ 3: the data: schema 2 and its migration

test('esquema 2 de cuaderno-banco: la migración escribe las medidas de las entradas de la 2.5, idempotente; el formato no cambia', () => {
  expect(ESQUEMAS['cuaderno-banco']).toBe(2);
  // (additive: an older app keeps the field; the synchronisation file's format stays the 1.2 one)
  expect(FORMATO_DATOS).toBe(3);
  const paso = MIGRACIONES.find((m) => m.clave === 'cuaderno-banco' && m.de === 1)!;
  expect(paso.formato).toBeLessThanOrEqual(FORMATO_DATOS);
  const nota = nuevaEntrada({ origen: 'nota', titulo: 'Puntas nuevas', id: 'n' }, DIA) as EntradaCuaderno & { medidas?: unknown };
  delete nota.medidas;
  const guardado = { version: 1, entradas: { a: entrada25('a', escala3), c: entrada25('c', tonos), n: nota, roto: { algo: 1 } } };
  const v2 = migrarValor('cuaderno-banco', 1, guardado) as typeof guardado & { entradas: Record<string, EntradaCuaderno> };
  expect(v2.entradas.a.medidas).toEqual(medidasDeItem(escala3));
  expect(v2.entradas.c.medidas).toHaveLength(3);
  expect(v2.entradas.n.medidas).toEqual([]);
  // the rest of each entry untouched; a damaged item left as it was
  expect({ ...v2.entradas.a, medidas: undefined }).toEqual({ ...guardado.entradas.a, medidas: undefined });
  expect(v2.entradas.roto).toBe(guardado.entradas.roto);
  // idempotent: the same object back
  expect(paso.local(v2)).toBe(v2);
  expect(conMedidas(v2.entradas.a)).toBe(v2.entradas.a);
  // nothing to do: the same object
  const vacio = { version: 1, entradas: {} };
  expect(paso.local(vacio)).toBe(vacio);
  // the learnt profile is the same before and after (a 2.5 entry is read the same way)
  expect(aprender(Object.values(v2.entradas).filter(entradaValida))).toEqual(aprender(Object.values(guardado.entradas).filter(entradaValida)));
});

/** A storage in memory (values as JSON texts, like localStorage), as tests/datos10.spec.ts. */
function memoria(inicial: Record<string, unknown> = {}): Almacen & { datos: Map<string, string> } {
  const datos = new Map(Object.entries(inicial).map(([k, v]) => [k, JSON.stringify(v)]));
  return {
    tipo: 'memoria',
    datos,
    async leer<T>(k: string) {
      const v = datos.get(k);
      return v === undefined ? undefined : (JSON.parse(v) as T);
    },
    async escribir(k: string, v: unknown) {
      datos.set(k, JSON.stringify(v));
    },
  } as Almacen & { datos: Map<string, string> };
}

test('los datos de un dispositivo con la 2.5: se migran al arrancar, una sola vez, con su versión', async () => {
  const sello25 = { formato: 'epa-esquemas', app: '2.5.0', almacenes: { ...ESQUEMAS, 'cuaderno-banco': 1 } };
  const a = memoria({ esquemas: sello25, 'cuaderno-banco': { version: 1, entradas: { a: entrada25('a', escala3) } }, 'banco-perfil': { version: 1, items: { [idPerfil('fnirsi', 'escala-vdc', 3)]: escala3 } } });
  const r = await migrarAlmacen(a);
  expect(r.fallidas).toEqual([]);
  expect(r.migradas).toEqual(['cuaderno-banco']);
  const c = JSON.parse(a.datos.get('cuaderno-banco')!) as { entradas: Record<string, EntradaCuaderno> };
  expect(c.entradas.a!.medidas).toEqual(medidasDeItem(escala3));
  // the 2.5 profile is not touched (its results are still the practices' own)
  expect(JSON.parse(a.datos.get('banco-perfil')!)).toEqual({ version: 1, items: { [idPerfil('fnirsi', 'escala-vdc', 3)]: escala3 } });
  expect((JSON.parse(a.datos.get('esquemas')!) as { almacenes: Record<string, number> }).almacenes['cuaderno-banco']).toBe(2);
  const otra = await migrarAlmacen(a);
  expect(otra.migradas).toEqual([]);
});

test('colección de la sincronización de un formato anterior: la migración conserva la hora de cada entrada', () => {
  const e = entrada25('a', escala3);
  const c: Record<string, unknown> = { a: { t: e.t, v: e }, borrada: { t: DIA, x: 1 } };
  const { almacenes, fallidas } = migrarColecciones({ 'cuaderno-banco': c }, 2);
  expect(fallidas).toEqual([]);
  const m = almacenes['cuaderno-banco']! as Record<string, { t: number; v?: EntradaCuaderno; x?: 1 }>;
  expect(m.a!.t).toBe(e.t);
  expect(m.a!.v!.medidas).toEqual(medidasDeItem(escala3));
  expect(m.borrada).toEqual({ t: DIA, x: 1 });
  // a file of the current format is not migrated again
  expect(migrarColecciones({ 'cuaderno-banco': c }, 3).almacenes['cuaderno-banco']).toBe(c);
});

test('dos dispositivos: sus cuadernos unidos aprenden el mismo perfil, sin perder nada; un borrado en uno lo quita en los dos', () => {
  const comun = entrada25('comun', escala3);
  // A (3.0) migrated the common entry and measured a figure; B (2.5 still) changed the common entry's note later
  // (without the field), noted a reading against a known value… and deleted an entry A still has.
  const migrada = conMedidas(comun) as EntradaCuaderno;
  const figura = nuevaEntrada({ origen: 'barrido', titulo: 'f', id: 'fig', medidas: [{ aparato: 'fnirsi', funcion: 'V AC', rango: '', frecuencia: 1000, referencia: 'brymen', desvio: -0.5, n: 5 }] }, DIA + H);
  const vieja = nuevaEntrada({ origen: 'nota', titulo: 'v', id: 'vieja', medidas: [{ aparato: 'fnirsi', funcion: 'V DC', rango: 'V/3', frecuencia: null, referencia: 'brymen', desvio: 5, n: 1 }] }, DIA - H);
  const k = medidaConocida({ aparato: 'brymen', funcion: 'V DC', unidad: 'V', decimales: 4, frecuencia: null, medido: 1.0001, conocido: 1, n: 3, que: 'ref' })!;
  const conocida = nuevaEntrada({ ...entradaConocida(k, '1,0001 V', '1 V'), id: 'conocida' }, DIA + 2 * H);
  const nota25 = { ...comun, nota: 'Sondas cambiadas', t: DIA + 3 * H };
  const A: Coleccion = { comun: { t: migrada.t, v: migrada }, fig: { t: figura.t, v: figura }, vieja: { t: vieja.t, v: vieja } };
  const B: Coleccion = { comun: { t: nota25.t, v: nota25 }, conocida: { t: conocida.t, v: conocida }, vieja: { t: DIA + 4 * H, x: 1 } };
  const ab = fusionarColecciones(A, B);
  const ba = fusionarColecciones(B, A);
  expect(ab).toEqual(ba);
  const vivas = (c: Coleccion) => Object.values(c).filter((e): e is { t: number; v: EntradaCuaderno } => 'v' in e).map((e) => e.v);
  const p = aprender(vivas(ab));
  expect(p).toEqual(aprender(vivas(ba)));
  // nothing lost: the 2.5 device's newer note (without the field) still teaches what the migrated entry did
  expect(p.correcciones.map((x) => `${x.clave}:${x.entradas.join('+')}`).sort()).toEqual([
    'brymen|V DC|V/4||conocida:conocida',
    'fnirsi|V AC||1000-2000|brymen:fig',
    'fnirsi|V DC|V/3||brymen:comun',
  ]);
  expect(vivas(ab).find((e) => e.id === 'comun')!.nota).toBe('Sondas cambiadas');
  // merged again with itself: the same
  expect(fusionarColecciones(ab, ab)).toEqual(ab);
});

test('el cuaderno exportado lleva las medidas de cada entrada en cuaderno.json', () => {
  const e = nuevaEntrada({ ...entradaPerfil(escala3), id: 'a' }, DIA);
  const { zip } = zipCuaderno([e], new Map(), DIA);
  const json = JSON.parse(new TextDecoder().decode(leerZip(zip).find((f) => f.nombre === 'cuaderno.json')!.bytes));
  expect(json.entradas[0].medidas).toEqual(medidasDeItem(escala3));
});

// ------------------------------------------------------------------ 4: the living figure

test('el fichero del libro (libro30): cada figura con su etiqueta del lector y sus ejes; las series en otra unidad van aparte', () => {
  test.skip(!existsSync(FICHERO_LIBRO), 'sin web/public/libro/figuras-medidas.json');
  const leidas = leerFiguras(JSON.parse(readFileSync(FICHERO_LIBRO, 'utf8')));
  expect(leidas.figuras.length).toBeGreaterThan(0);
  expect(leidas.descartadas).toEqual([]);
  // every label is a block of the book's appendix M as the app has it
  const apM = readFileSync(path.join(WEB, 'public', 'libro', 'partes', 'apM.json'), 'utf8');
  for (const [, f] of leidas.figuras) expect(apM, etiquetaDe(f)).toContain(`"label":"${etiquetaDe(f)}"`);
  const tonos = figuraDeEtiqueta(leidas, 'fig-M.5');
  expect(tonos?.id).toBe('M.tonos');
  // (the panels in volts go to a chart of their own)
  const g = gruposDeEjes(tonos!.figura);
  expect(g[0]!.eje.unidad).toBe('%');
  expect(g.length).toBeGreaterThan(1);
  expect(figuraDeEtiqueta(leidas, 'fig-1.1')).toBeNull();
});

const fig = (id: string) => PRUEBA.figuras[id]!;

test('su serie sobre la del autor: el mismo punto (±2 % en x), la diferencia y nada más; otra unidad no se resta', () => {
  const f = fig('prueba.fnirsi-frente-brymen');
  const r = {
    series: { y: { id: 'y', magnitud: 'diferencia_pct', unidad: '%', origen: 'calculo', puntos: [100.4, 447.09, 1000, 4123.71, 7000].map((x, i) => ({ i, x, origenX: 'real', mediana: [0.3, -0.1, null, -8.2, 1][i]!, dispersion: 0.05, n: 3, lecturas: [], estable: i !== 1 })) } },
  } as unknown as ResultadoReceta;
  const [c] = compararFigura(f, r);
  expect(c!.puntos.map((p) => [p.xAutor, p.xSuyo, p.ySuyo, p.diferencia === null ? null : Number(p.diferencia.toFixed(6))])).toEqual([
    [100, 100.4, 0.3, 0.2],
    [447, 447.09, -0.1, 0.1],
    [1000, 1000, null, null],
    [4116, 4123.71, -8.2, 0.8],
  ]);
  expect(c!.puntos[1]!.estable).toBe(false);
  // (7 kHz has no author's point: listed apart)
  expect(c!.sueltos.map((p) => p.x)).toEqual([7000]);
  expect(textoDiferencia(0.2, f.ejes.y)).toBe('+0,2 puntos');
  expect(textoDiferencia(-0.0123, { magnitud: 'v', unidad: 'V', escala: 'lineal' })).toBe('−0,0123 V');
  expect(textoValor(4123.71, f.ejes.x)).toBe('4,124\u00a0kHz');
  const otra = compararSerie(f, f.series[0]!, { ...r.series.y!, unidad: 'V' });
  expect(otra.motivo).toContain('no se restan');
  expect(otra.puntos.every((p) => p.diferencia === null)).toBe(true);
});

async function medirPrueba(): Promise<{ f: FiguraMedida; r: ResultadoReceta }> {
  const f = fig('prueba.fnirsi-frente-brymen');
  const sim = new BancoSimulado({ respuesta: (x) => 1 / Math.sqrt(1 + (x / 2000) ** 2), funcionBrymen: 'V DC', modo: 3, funcionFnirsi: 'vac' });
  const r = await new EjecutorReceta(f, { backend: sim, interfaz: { manual: async () => ({}) }, eleccion: { fnirsi: true, brymen: true } }).ejecutar();
  return { f, r };
}

test('volver a medir con el banco simulado y guardarlo en el cuaderno: la entrada lleva la comparación; el perfil no aprende del simulado', async () => {
  const { f, r } = await medirPrueba();
  expect(planificar(f, { fnirsi: true, brymen: true }).realizable).toBe(true);
  expect(r.fase).toBe('terminada');
  expect(r.identidad.simulado).toBe(true);
  const cmp = compararFigura(f, r);
  expect(cmp[0]!.puntos.every((p) => p.ySuyo !== null && p.diferencia !== null)).toBe(true);
  const e = nuevaEntrada(entradaFiguraViva('prueba.fnirsi-frente-brymen', f, 'P.1', r, cmp), r.fin);
  expect(entradaValida(e)).toBe(true);
  expect(e.origen).toBe('barrido');
  expect(e.titulo).toBe('Banco simulado (no es una medida): volver a medir «FNIRSI frente al Brymen en alterna (fichero de prueba)»');
  expect(e.practica).toEqual({ etiqueta: 'fig-prueba-a', nombre: 'Figura P.1 del libro (FNIRSI frente al Brymen en alterna (fichero de prueba))', ruta: '#/abrir/fig-prueba-a' });
  expect(e.aparatos.map((a) => a.enlace)).toEqual(['2C53T stock-link (simulado)', 'BU-86X (simulado)']);
  expect(e.tabla!.columnas).toEqual(['Serie', 'Frecuencia', 'Suyo', 'Del autor (3-dic-2026)', 'Diferencia (suyo − autor)']);
  expect(e.tabla!.filas).toHaveLength(4);
  expect(e.medidas).toEqual([]);
  expect((e.datos as { series: Record<string, unknown> }).series).toHaveProperty('fnirsi');
});

test('el mismo resultado de un banco real: el FNIRSI frente al Brymen en cada punto, con la frecuencia real, y el perfil aprende por bandas', async () => {
  const { f, r } = await medirPrueba();
  const real: ResultadoReceta = { ...r, identidad: { ...r.identidad, simulado: false } };
  const m = medidasDeResultado(f, real);
  expect(m).toHaveLength(4);
  m.forEach((x: MedidaPareada, k) => {
    const pf = real.series.fnirsi!.puntos[k]!;
    const pb = real.series.brymen!.puntos[k]!;
    // (app30d) the range is the FNIRSI's display scale of the point («V/4», «mV/2»…), from what its frames decode
    expect(pf.escala).toMatch(/^m?V\/[0-6]$/);
    expect(x).toMatchObject({ aparato: 'fnirsi', funcion: 'V AC', rango: pf.escala, referencia: 'brymen', n: 3 });
    expect(x.frecuencia).toBe(pf.x);
    expect(x.desvio).toBeCloseTo(100 * (pf.mediana! / pb.mediana! - 1), 9);
    // the same as the recipe's own calculation
    expect(x.desvio).toBeCloseTo(real.series.y!.puntos[k]!.mediana!, 9);
  });
  const e = nuevaEntrada({ ...entradaFiguraViva('p', f, null, real, compararFigura(f, real)), id: 'fig' }, real.fin);
  expect(e.titulo).toBe('volver a medir «FNIRSI frente al Brymen en alterna (fichero de prueba)»');
  const p = aprender([e]);
  // (100, 447,09, 1000 and 4123,71 Hz: four bands, one contribution each, each with its point's scale)
  expect(p.correcciones.map((c) => [c.banda, c.aportes.length, c.lecturas]).sort()).toEqual([
    ['100-200', 1, 3],
    ['1000-2000', 1, 3],
    ['200-500', 1, 3],
    ['2000-5000', 1, 3],
  ]);
  expect(p.correcciones.every((c) => c.rango !== '' && c.rango === real.series.fnirsi!.puntos.find((q) => bandaDe(q.x) === c.banda)!.escala)).toBe(true);
  // a point that did not settle, a typed one, a cancelled run: not learnt
  const inestable = structuredClone(real);
  inestable.series.fnirsi!.puntos[0]!.estable = false;
  inestable.series.brymen!.puntos[1]!.manual = true;
  expect(medidasDeResultado(f, inestable)).toHaveLength(2);
  expect(medidasDeResultado(f, { ...real, fase: 'cancelada' })).toEqual([]);
});

test('perfil por escala desde una figura vuelta a medir (app30d): cada punto con la escala de su pantalla; sin escala, «escala sin anotar»', async () => {
  const { f, r } = await medirPrueba();
  const real: ResultadoReceta = structuredClone({ ...r, identidad: { ...r.identidad, simulado: false } });
  // the same band (1000 Hz) on two displays of the FNIRSI: points 0 and 1 in V with 3 decimals, 2 and 3 in mV with 1
  real.series.fnirsi!.puntos.forEach((p, k) => {
    p.x = 1000 + k;
    p.escala = k < 2 ? 'V/3' : 'mV/1';
  });
  const m = medidasDeResultado(f, real);
  expect(m.map((x) => [x.rango, x.frecuencia])).toEqual([
    ['V/3', 1000],
    ['V/3', 1001],
    ['mV/1', 1002],
    ['mV/1', 1003],
  ]);
  const e = nuevaEntrada({ ...entradaFiguraViva('p', f, null, real, compararFigura(f, real)), id: 'escalas' }, real.fin);
  expect(entradaValida(e)).toBe(true);
  const p = aprender([e]);
  expect(p.correcciones.map((c) => [c.funcion, c.rango, c.banda, c.aportes.length]).sort()).toEqual([
    ['V AC', 'V/3', '1000-2000', 2],
    ['V AC', 'mV/1', '1000-2000', 2],
  ]);
  // a reading is corrected with what was learnt on its own display
  const v3 = correccionPara(p, { aparato: 'fnirsi', funcion: 'V AC', unidad: 'V', decimales: 3, frecuencia: 1500 })!;
  const mv1 = correccionPara(p, { aparato: 'fnirsi', funcion: 'V AC', unidad: 'mV', decimales: 1, frecuencia: 1500 })!;
  expect([v3.rango, mv1.rango]).toEqual(['V/3', 'mV/1']);
  expect(correccionPara(p, { aparato: 'fnirsi', funcion: 'V AC', unidad: 'V', decimales: 4, frecuencia: 1500 })).toBeNull();
  expect(textoCorreccion(v3)).toContain('aprendido: de 1 a 2 kHz, en V con tres decimales en pantalla, su FNIRSI lee');
  // a point read over two scales (or a result saved before 3.0 carried the scale): no range, as before
  const sin = structuredClone(real);
  for (const q of sin.series.fnirsi!.puntos) delete q.escala;
  expect(medidasDeResultado(f, sin).map((x) => x.rango)).toEqual(['', '', '', '']);
  expect(aprender([nuevaEntrada({ ...entradaFiguraViva('p', f, null, sin, compararFigura(f, sin)), id: 'sin' }, sin.fin)]).correcciones.map((c) => textoRango(c.rango))).toEqual(['escala sin anotar']);
  // the Brymen's scale is not the pair's: only the FNIRSI's point gives it
  const soloBrymen = structuredClone(sin);
  for (const q of soloBrymen.series.brymen!.puntos) q.escala = 'V/4';
  expect(medidasDeResultado(f, soloBrymen).every((x) => x.rango === '')).toBe(true);
});
