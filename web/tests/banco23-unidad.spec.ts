// 2.3 «banco23» in Node, no browser: the tolerance band of the practices against the real instruments.
//   - the parts with a tolerance of every practice circuit exist in it, with the book's figure where it gives one and
//     the defaults (R 5 %, C 10 %, L 10 %) otherwise; the value sets (nominal, corners, seeded draws) and the netlist
//     with a set applied (only the value token, names without case, nothing else touched, missing parts reported);
//   - the band's arithmetic, the alignment on the trigger (rising and falling edges, to a fraction of a sample), the
//     envelope, the coverage of a trace and the one-line verdict;
//   - the causes: each one given when its numbers support it and not given when they do not;
//   - «Capturar para el libro» (format 2 of the brief, «epa-captura-1») from a real FNIRSI record (single frames of
//     tests/fnirsi-real-datos.ts) and from real Brymen packets: the exact keys and types, the 300 aligned samples,
//     the file name;
//   - every step of the twelve practices on a REAL bench with the app's ngspice (tests/banco23/banda-node.ts): run 0
//     is the bench itself, the band holds the nominal value, its width follows the tolerances (practice 1 against the
//     divisor's closed form with the meter's 10 MΩ), the source resistance of the measured point (.tf) against
//     hand-computed values, the same band twice, every part found in the bench netlist.
//   EPA_SIN_SERVIDOR=1 EPA_GRUPO=banco23 npx playwright test tests/banco23-unidad.spec.ts
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { PIEZAS, TOLERANCIA_DEFECTO, piezasDe, valorDeLinea, type Pieza } from '../src/lib/banda-real/tolerancias';
import { aplicarJuego, juegosDeValores, MAX_VERTICES, SORTEOS } from '../src/lib/banda-real/variantes';
import { ANCHO_PANTALLA, alinear, bandaDe, cobertura, cruce, envolvente, lineaValor, medidasOnda, situar, textoBanda, COBERTURA_DENTRO } from '../src/lib/banda-real/banda';
import { causasTraza, causasValor, formaComparable, textoPiezas, vecesTolerancia, SECCIONES, type DatosTraza } from '../src/lib/banda-real/causas';
import { capturaMedidor, capturaOsciloscopio, criterioAlineacion, funcionBrymen, medidasConRotulos, nombreCaptura, pantallaAlineada, textoCaptura, voltiosDe } from '../src/lib/banda-real/captura';
import { CIRCUITOS } from '../src/componentes/instrumentos/practicas/circuitos';
import { PRACTICAS } from '../src/componentes/instrumentos/practicas/practicas';
import { leerCircuito } from '../src/componentes/instrumentos/motor/circuito';
import { EnsambladorOsciloscopio, medirTraza, voltios, type Traza } from '../src/lib/fnirsi-real/osciloscopio';
import { construirPaquete, decodificar } from '../src/lib/brymen-real/protocolo';
import { REGISTRO_CH1, REGISTRO_PAR_CH1, REGISTRO_PAR_CH2 } from './fnirsi-real-datos';

const WEB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// ------------------------------------------------------------------ parts and value sets

test('cada circuito de las prácticas tiene su lista de piezas con tolerancia, y todas existen en él', () => {
  expect(Object.keys(PIEZAS).sort()).toEqual(Object.keys(CIRCUITOS).sort());
  for (const [id, lista] of Object.entries(PIEZAS)) {
    const c = leerCircuito(CIRCUITOS[id]!);
    const piezas = piezasDe(id, CIRCUITOS[id]!);
    expect(piezas.map((p) => p.nombre), id).toEqual(lista.map((x) => x.nombre));
    for (const p of piezas) {
      const e = c.elementos.find((x) => x.nombre === p.nombre)!;
      expect(['R', 'C', 'L'], `${id}/${p.nombre}`).toContain(e.tipo);
      expect(p.nominal).toBe(valorDeLinea(e.linea));
      if (p.origen === 'defecto') expect(p.tol).toBe(TOLERANCIA_DEFECTO[p.tipo]);
    }
  }
  // the book's own figures: 5 % in practice 1, 10 % in C in practice 9
  expect(piezasDe('p1', CIRCUITOS.p1!).map((p) => [p.nombre, p.nominal, p.tol, p.origen])).toEqual([
    ['R1', 10_000, 0.05, { libro: 'sec-22.1' }],
    ['R2', 4_700, 0.05, { libro: 'sec-22.1' }],
  ]);
  expect(piezasDe('p9', CIRCUITOS.p9!).map((p) => [p.nombre, p.tol, p.origen === 'defecto'])).toEqual([
    ['L1', 0.1, true],
    ['C1', 0.1, false],
    ['R1', 0.05, true],
  ]);
  // model parts are never varied
  expect(piezasDe('p4', CIRCUITOS.p4!).map((p) => p.nombre)).not.toContain('RS');
  expect(piezasDe('p9', CIRCUITOS.p9!).map((p) => p.nombre)).not.toContain('RCU');
  expect(piezasDe('p12', CIRCUITOS.p12!).map((p) => p.nombre)).toEqual(['R1', 'C1']);
  expect(piezasDe('p6', CIRCUITOS.p6!)).toEqual([]);
  // a value changed by a step is the nominal one
  expect(piezasDe('p1', CIRCUITOS.p1!.replace('R2 out 0 4.7k', 'R2 out 0 2.2k'))[1]!.nominal).toBe(2_200);
  // a part with a parameter for a value is left out instead of guessed
  expect(piezasDe('p1', CIRCUITOS.p1!.replace('R2 out 0 4.7k', 'R2 out 0 {rx}')).map((p) => p.nombre)).toEqual(['R1']);
});

const pieza = (nombre: string, nominal: number, tol: number): Pieza => ({ nombre, tipo: nombre[0] as 'R', nominal, tol, origen: 'defecto' });

test('los juegos de valores: el nominal, todos los vértices y sorteos fijos dentro de la tolerancia', () => {
  const piezas = [pieza('R1', 10_000, 0.05), pieza('C1', 1e-7, 0.1), pieza('L1', 0.01, 0.1)];
  const j = juegosDeValores(piezas);
  expect(j.length).toBe(1 + 2 ** 3 + SORTEOS);
  expect(j[0]).toEqual({ R1: 10_000, C1: 1e-7, L1: 0.01 });
  const vertices = j.slice(1, 9).map((x) => piezas.map((p) => Math.sign(Math.round((x[p.nombre]! / p.nominal - 1) * 1e9))).join(''));
  expect(new Set(vertices).size).toBe(8);
  for (const x of j)
    for (const p of piezas) {
      expect(x[p.nombre]!).toBeGreaterThanOrEqual(p.nominal * (1 - p.tol) * (1 - 1e-12));
      expect(x[p.nombre]!).toBeLessThanOrEqual(p.nominal * (1 + p.tol) * (1 + 1e-12));
    }
  // the same sets every time (fixed seed)
  expect(juegosDeValores(piezas)).toEqual(j);
  // no parts: the nominal run only; many parts: each alone at both ends, no 2^k
  expect(juegosDeValores([])).toEqual([{}]);
  const muchas = Array.from({ length: MAX_VERTICES + 1 }, (_, i) => pieza(`R${i + 1}`, 1000, 0.05));
  expect(juegosDeValores(muchas).length).toBe(1 + 2 * muchas.length + 2 * SORTEOS);
});

test('aplicar un juego cambia solo el valor de cada pieza y avisa de las que no encuentra', () => {
  const n = `* x\nR1 a out 10k\nr10 out 0 1k\nC1 thr 0 1u IC={vcc/3}\nRL out 0 110\n.tran 1u 1m\n`;
  const r = aplicarJuego(n, { r1: 10_500, C1: 9e-7, RX: 5 });
  expect(r.faltan).toEqual(['RX']);
  const l = r.texto.split('\n');
  expect(l[1]).toBe('R1 a out 1.050000e+4');
  expect(l[2]).toBe('r10 out 0 1k');
  expect(l[3]).toBe('C1 thr 0 9.000000e-7 IC={vcc/3}');
  expect(l[4]).toBe('RL out 0 110');
  expect(l[5]).toBe('.tran 1u 1m');
});

// ------------------------------------------------------------------ band arithmetic and traces

test('la banda, dónde cae una lectura y la frase que lo dice', () => {
  const b = bandaDe([2.88, 2.7, 3.07, null, 2.9])!;
  expect(b).toEqual({ nominal: 2.88, min: 2.7, max: 3.07, n: 4 });
  expect(bandaDe([null, 1])).toBeNull();
  expect(situar(2.8, b)).toBe('dentro');
  expect(situar(3.08, b)).toBe('encima');
  expect(situar(3.08, b, 0.02)).toBe('exactitud');
  expect(situar(2.6, b, 0.02)).toBe('debajo');
  expect(textoBanda(b, 'V')).toBe('[2,700 V; 3,070 V]');
  expect(lineaValor(2.8752, b, 'V', 'su Brymen', null, 'Brymen')).toBe('La lectura de su Brymen, 2,875 V, cae dentro de la banda de las tolerancias [2,700 V; 3,070 V].');
  expect(lineaValor(3.08, b, 'V', 'su Brymen', 0.02, 'Brymen')).toContain('contando lo que el propio Brymen puede equivocarse (± 20,00 mV)');
  expect(lineaValor(2.5, b, 'V', 'su FNIRSI', null, 'FNIRSI')).toBe('La lectura de su FNIRSI, 2,500 V, cae fuera de la banda de las tolerancias [2,700 V; 3,070 V], por debajo.');
});

const seno = (n: number, periodo: number, fase: number, amp = 1, dc = 0) => Float64Array.from({ length: n }, (_, k) => dc + amp * Math.sin((2 * Math.PI * (k + fase)) / periodo));

test('alinear en el disparo: el cruce del nivel con el flanco pedido, en el centro y con fracción de muestra', () => {
  const v = seno(1000, 100, 0.3);
  const p = cruce(v, 0, true)!;
  // rising zero crossings at k = 100·m − 0.3; the first with 150 samples before it
  expect(p).toBeCloseTo(199.7, 2);
  const a = alinear(v, 0, true);
  expect(a.alineada).toBe(true);
  expect(a.muestras.length).toBe(ANCHO_PANTALLA);
  expect(Math.abs(a.muestras[150]!)).toBeLessThan(2e-3);
  expect(a.muestras[151]!).toBeGreaterThan(a.muestras[149]!);
  // falling edge: the centre is where it goes down
  const c = alinear(v, 0, false);
  expect(Math.abs(c.muestras[150]!)).toBeLessThan(2e-3);
  expect(c.muestras[151]!).toBeLessThan(c.muestras[149]!);
  // a level the wave never reaches: its middle instead
  expect(Math.abs(alinear(v, 5, true).muestras[150]!)).toBeLessThan(2e-3);
  // a flat line or a record too short: not aligned
  expect(alinear(new Float64Array(1000), 0, true).alineada).toBe(false);
  expect(alinear(seno(200, 100, 0), 0, true).alineada).toBe(false);
});

test('la envolvente de las corridas, cada una alineada en su propio cruce, y la cobertura de una traza', () => {
  // the same wave at three phases and two amplitudes: aligned, the envelope is the amplitudes' range
  const corridas = [seno(800, 100, 0, 1), seno(800, 100, 37.2, 0.9), seno(800, 100, 71.9, 1.1)];
  const e = envolvente(corridas, 0, true)!;
  expect(e.n).toBe(3);
  expect(e.alineadas).toBe(3);
  expect(e.max[175]!).toBeCloseTo(1.1, 2);
  expect(e.min[175]!).toBeCloseTo(0.9, 2);
  expect(e.nominal[175]!).toBeCloseTo(1, 2);
  const real = alinear(seno(1023, 100, 13, 1.0), 0, true).muestras;
  expect(cobertura(real, e, 0.01)).toBe(1);
  const diez = alinear(seno(1023, 100, 13, 10), 0, true).muestras;
  expect(cobertura(diez, e, 0.01)).toBeLessThan(COBERTURA_DENTRO);
  // identical runs: no width
  const iguales = envolvente([seno(800, 100, 0), seno(800, 100, 0)], 0, true)!;
  for (let k = 0; k < ANCHO_PANTALLA; k++) expect(iguales.max[k]).toBe(iguales.min[k]);
  // Vpp, mean and frequency of a wave
  const m = medidasOnda(seno(1000, 40, 0, 2, 1), 1e-5);
  expect(m.vpp).toBeCloseTo(4, 2);
  expect(m.media).toBeCloseTo(1, 2);
  expect(m.f!).toBeCloseTo(2500, 0);
});

// ------------------------------------------------------------------ causes

const banda = (nominal: number, min: number, max: number) => ({ nominal, min, max, n: 11 });
const traza = (x: Partial<DatosTraza>): DatosTraza => ({
  vppReal: 3,
  mediaReal: 1.5,
  fReal: 1000,
  vpp: banda(3, 2.9, 3.1),
  media: banda(1.5, 1.45, 1.55),
  f: banda(1000, 990, 1010),
  sondaReal: 10,
  sondaSimulada: 10,
  acoplamientoReal: 'CC',
  acSimulado: false,
  rs: 50,
  muestra: 0.02,
  piezas: [pieza('R1', 10_000, 0.05), pieza('C1', 1e-7, 0.1)],
  generador: null,
  ...x,
});

test('causas: sonda X1/X10 solo con una relación de unas diez veces', () => {
  const diez = causasTraza(traza({ vppReal: 29.6, mediaReal: 15 }));
  expect(diez.map((c) => c.id)).toContain('sonda');
  expect(diez.find((c) => c.id === 'sonda')!.texto).toContain('unas 9,9 veces mayor');
  const decima = causasTraza(traza({ vppReal: 0.31, mediaReal: 0.15 }));
  expect(decima.find((c) => c.id === 'sonda')!.texto).toContain('veces menor');
  expect(causasTraza(traza({ vppReal: 15, mediaReal: 7.5 })).map((c) => c.id)).not.toContain('sonda');
  expect(causasTraza(traza({ vppReal: 0.6 })).map((c) => c.id)).not.toContain('sonda');
});

test('causas: el acoplamiento en CA solo si el real está en CA, el simulado en CC y la continua se ha ido', () => {
  const ca = causasTraza(traza({ vppReal: 3.4, mediaReal: 0.01, acoplamientoReal: 'CA' }));
  expect(ca.map((c) => c.id)).toContain('acoplamiento');
  expect(ca.find((c) => c.id === 'acoplamiento')!.texto).toContain('1,50 V');
  // still the DC there: not the coupling
  expect(causasTraza(traza({ vppReal: 3.4, mediaReal: 1.5, acoplamientoReal: 'CA' })).map((c) => c.id)).not.toContain('acoplamiento');
  // the simulated one on AC too: not a difference
  expect(causasTraza(traza({ vppReal: 3.4, mediaReal: 0.01, acoplamientoReal: 'CA', acSimulado: true })).map((c) => c.id)).not.toContain('acoplamiento');
  // a wave without a DC of its own: nothing to hide
  expect(causasTraza(traza({ vppReal: 3.4, mediaReal: 0.0, media: banda(0.001, -0.002, 0.004), acoplamientoReal: 'CA' })).map((c) => c.id)).not.toContain('acoplamiento');
});

test('causas: la carga de la entrada con la resistencia de fuente del punto y la sonda real distinta de la simulada', () => {
  // practice 2 at 1 MΩ: Rs ≈ 1 MΩ; simulated at X10 (10 MΩ), real at X1 (1 MΩ): 0.5 / (10/11) = 0.55 of the expected
  const d = traza({ rs: 1_000_050, sondaReal: 1, vpp: banda(2.716, 2.69, 2.74), media: banda(1.42, 1.41, 1.43), vppReal: 1.5, mediaReal: 0.78, muestra: 0.002 });
  const c = causasTraza(d).find((x) => x.id === 'carga');
  expect(c, JSON.stringify(causasTraza(d))).toBeTruthy();
  expect(c!.texto).toContain('X1 (1,00 MΩ de entrada)');
  expect(c!.texto).toContain('55 %');
  // the same probe setting on both: loading is in the band already
  expect(causasTraza({ ...d, sondaReal: 10 }).map((x) => x.id)).not.toContain('carga');
  // a reading the other load does not explain either
  expect(causasTraza({ ...d, vppReal: 2.2 }).map((x) => x.id)).not.toContain('carga');
  // a low source resistance: the probe setting makes no difference worth a cause
  expect(causasTraza(traza({ rs: 50, sondaReal: 1, vppReal: 2.5 })).map((x) => x.id)).not.toContain('carga');
});

test('causas: tolerancia hasta el doble de la supuesta, el generador distinto, y ninguna cuando nada lo explica', () => {
  expect(vecesTolerancia(3.15, banda(3, 2.9, 3.1))).toBeCloseTo(1.5, 9);
  expect(vecesTolerancia(2.8, banda(3, 2.9, 3.1))).toBeCloseTo(2, 9);
  expect(vecesTolerancia(3, banda(3, 3, 3))).toBe(1);
  expect(vecesTolerancia(3.2, banda(3, 3, 3))).toBeNull();
  const t = causasTraza(traza({ vppReal: 3.15 }));
  expect(t.map((c) => c.id)).toEqual(['tolerancia']);
  expect(t[0]!.texto).toContain('1,5 veces lo supuesto');
  expect(t[0]!.texto).toContain('R1, C1');
  expect(causasTraza(traza({ vppReal: 3.5 })).map((c) => c.id)).toEqual(['ninguna']);
  // (banco23, found in the browser test) a generator's frequency read through crossings spreads by parts per ten
  // thousand across the runs: that is not the parts, and no tolerance cause may come of it
  expect(causasTraza(traza({ vppReal: 0.3, mediaReal: 0.15, fReal: 100.06, f: banda(100.035, 100.012, 100.077), sondaReal: 1 })).map((c) => c.id)).toEqual(['sonda']);
  // nor of a Vpp band narrower than one sample of the instrument
  expect(causasTraza(traza({ vppReal: 3.0005, vpp: banda(3, 2.9998, 3.0003), muestra: 0.02 })).map((c) => c.id)).toEqual(['ninguna']);
  // a 555's frequency does depend on its parts
  expect(causasTraza(traza({ vppReal: 3, fReal: 17, f: banda(13.82, 11.96, 16.18) })).map((c) => c.id)).toEqual(['tolerancia']);
  expect(causasValor({ real: 2.6, banda: banda(2.88, 2.68, 3.08), unidad: 'V', piezas: [pieza('R1', 1e4, 0.05)] }).map((c) => c.id)).toEqual(['tolerancia']);
  expect(causasValor({ real: 2.0, banda: banda(2.88, 2.68, 3.08), unidad: 'V', piezas: [pieza('R1', 1e4, 0.05)] }).map((c) => c.id)).toEqual(['ninguna']);
  // no parts: tolerance cannot be the cause
  expect(causasValor({ real: 3.15, banda: banda(3, 2.9, 3.1), unidad: 'V', piezas: [] }).map((c) => c.id)).toEqual(['ninguna']);
  // the generator: frequency, amplitude, comparable shapes only
  const gen = (real: { indice: number; frecuencia: number; amplitud: number }) =>
    causasTraza(traza({ vppReal: 3.5, generador: { real: { nombre: 'Cuadrada', ...real }, simulado: { indice: 1, nombre: 'Cuadrada', frecuencia: 100, amplitud: 3 } } })).map((c) => c.id);
  expect(gen({ indice: 1, frecuencia: 1000, amplitud: 3 })).toEqual(['generador']);
  expect(gen({ indice: 1, frecuencia: 100, amplitud: 2 })).toEqual(['generador']);
  expect(gen({ indice: 0, frecuencia: 100, amplitud: 3 })).toEqual(['generador']);
  // (2.3: the tenth wave is «Continua» in both lists, so a real one on it differs from the simulated square)
  expect(gen({ indice: 9, frecuencia: 100, amplitud: 3 })).toEqual(['generador']);
  expect(gen({ indice: 13, frecuencia: 100, amplitud: 3 })).toEqual(['ninguna']);
  expect(gen({ indice: 1, frecuencia: 100.5, amplitud: 3 })).toEqual(['ninguna']);
  expect(formaComparable(9)).toBe(true);
  expect(formaComparable(13)).toBe(false);
  // every cause points at a section of the book
  for (const c of [...causasTraza(traza({ vppReal: 29.6 })), ...gen({ indice: 1, frecuencia: 1000, amplitud: 3 }).map(() => causasTraza(traza({ vppReal: 3.5 }))[0]!)])
    expect(c.label).toBe(SECCIONES[c.id].label);
  expect(textoPiezas([pieza('R1', 1, 0.05), pieza('R2', 1, 0.05), pieza('C1', 1, 0.1)])).toBe('R1 y R2 (±5 %), C1 (±10 %)');
});

// ------------------------------------------------------------------ «Capturar para el libro»

/** A record (56 settings bytes + 1024 samples, base64) through the decoder, as the link delivers it. */
function trazaDe(registro: string, canal: 0 | 1): Traza {
  const b = Array.from(Buffer.from(registro, 'base64'));
  const e = new EnsambladorOsciloscopio();
  const informe = (cab: number[], datos: number[]) => {
    const r = new Array<number>(64).fill(0);
    cab.forEach((x, k) => (r[k] = x));
    datos.forEach((x, k) => (r[8 + k] = x));
    return r;
  };
  e.recibir(informe([0xa0, 1, canal, 56, 0, 0, 0, 0], b.slice(0, 56)));
  let t: Traza | null = null;
  for (let d = 0; d < 1024; d += 56) {
    const n = Math.min(56, 1024 - d);
    t = e.recibir(informe([0xa1, 1, canal, n, d & 0xff, d >> 8, 0, 0], b.slice(56 + d, 56 + d + n))) ?? t;
  }
  return t!;
}

const CLAVES = ['formato', 'fecha', 'aparato', 'practica', 'libro', 'ajustes', 'muestras', 'medidas_aparato', 'simulada'];

test('captura del osciloscopio real (un registro de la unidad): claves, tipos y las 300 muestras alineadas en el disparo', () => {
  const t = trazaDe(REGISTRO_CH1, 0);
  const fecha = new Date('2026-11-28T18:15:07Z');
  const medidas = { frecuencia: 1000, periodo: 1e-3, ciclo: 50.4, cicloNegativo: 49.6, anchoPositivo: 504e-6, anchoNegativo: 496e-6, vmax: 3.12, vmin: -0.08, vpp: 3.2, amplitud: 3.04, valorEficaz: 2.1088, media: 1.4904 };
  const c = capturaOsciloscopio([t, null], [medidas, null], { practica: 2, libro: 'sec-22.2' }, null, fecha)!;
  expect(Object.keys(c).sort()).toEqual([...CLAVES].sort());
  expect(c.formato).toBe('epa-captura-1');
  expect(c.fecha).toBe('2026-11-28T18:15:07.000Z');
  expect(c.aparato).toBe('FNIRSI 2C53T');
  expect([c.practica, c.libro]).toEqual([2, 'sec-22.2']);
  const a = t.ajustes;
  expect(c.ajustes!.base_s_div).toBeCloseTo(a.tiempoDiv, 12);
  expect(c.ajustes!.disparo.canal).toBe(a.canalDisparo === 'CH2' ? 2 : 1);
  expect(['Normal', 'Auto', 'Único', null]).toContain(c.ajustes!.disparo.modo);
  expect(['subida', 'bajada', null]).toContain(c.ajustes!.disparo.flanco);
  expect(c.ajustes!.canales.map((x) => Object.keys(x).sort())).toEqual([0, 1].map(() => ['acoplamiento', 'canal', 'on', 'pos_div', 'sonda', 'v_div']));
  expect(c.ajustes!.canales[0]).toEqual({ canal: 1, on: true, v_div: Number(a.canales[0].voltiosDiv.toPrecision(7)), sonda: a.canales[0].sonda, acoplamiento: a.canales[0].acoplamiento, pos_div: Number(((a.canales[0].cero - 128) / 25).toPrecision(7)) });
  // the samples: 300 volts, the trigger crossing in the middle, the record's own range
  expect(c.muestras!.dt_s).toBeCloseTo(a.periodoMuestra, 15);
  expect(c.muestras!.ch1!.length).toBe(300);
  expect(c.muestras!.ch2).toBeNull();
  const m = medirTraza(t);
  // (300 of the record's 1023 samples, interpolated at the crossing's fraction: inside the record's range, and the
  // square's two levels both there)
  expect(Math.max(...c.muestras!.ch1!)).toBeLessThanOrEqual(m.maximo + 1e-9);
  expect(Math.min(...c.muestras!.ch1!)).toBeGreaterThanOrEqual(m.minimo - 1e-9);
  expect(Math.max(...c.muestras!.ch1!) - Math.min(...c.muestras!.ch1!)).toBeGreaterThan(0.9 * m.picoPico);
  const { nivel, subida } = criterioAlineacion(t);
  const centro = c.muestras!.ch1!;
  const lvl = nivel !== null && nivel > m.minimo && nivel < m.maximo ? nivel : (m.maximo + m.minimo) / 2;
  expect(subida ? centro[149]! <= lvl && centro[151]! >= lvl : centro[149]! >= lvl && centro[151]! <= lvl).toBe(true);
  expect(pantallaAlineada(t).alineada).toBe(true);
  // the instrument's own words with its screen's labels
  expect(c.medidas_aparato!.ch1).toEqual(medidasConRotulos(medidas));
  expect(Object.keys(c.medidas_aparato!.ch1!)).toEqual(['Frec', 'Per', 'Ciclo+', 'Ciclo-', 'Anc+', 'Anc-', 'Vmáx', 'Vmín', 'Vp-p', 'Amp', 'Vef', 'Med']);
  expect(c.medidas_aparato!.ch2).toBeNull();
  expect(c.simulada).toBeNull();
  // with a band: the simulated wave and its envelope on the samples' time axis
  const v = voltiosDe(t);
  const corridas = [v, Float64Array.from(v, (x) => x * 1.02), Float64Array.from(v, (x) => x * 0.98)];
  const env = envolvente(corridas, nivel, subida)!;
  const s = capturaOsciloscopio([t, null], [medidas, null], { practica: 2, libro: 'sec-22.2' }, { env }, fecha)!.simulada!;
  expect(Object.keys(s).sort()).toEqual(['banda_max', 'banda_min', 't_s', 'v']);
  expect(s.t_s.length).toBe(300);
  expect(s.t_s[0]).toBe(0);
  expect(s.t_s[299]).toBeCloseTo(299 * a.periodoMuestra, 12);
  expect(s.v).toEqual(c.muestras!.ch1);
  for (let k = 0; k < 300; k++) expect(s.banda_min![k]!).toBeLessThanOrEqual(s.banda_max![k]!);
  // JSON round trip, the file's text
  const texto = textoCaptura(c);
  expect(texto.endsWith('}\n')).toBe(true);
  expect(JSON.parse(texto)).toEqual(c);
});

test('captura con los dos canales: cada uno alineado, el canal de disparo en su nivel y el otro en su propio medio', () => {
  const t1 = trazaDe(REGISTRO_PAR_CH1, 0);
  const t2 = trazaDe(REGISTRO_PAR_CH2, 1);
  const c = capturaOsciloscopio([t1, t2], [null, null], { practica: null, libro: null }, null)!;
  expect(c.practica).toBeNull();
  expect(c.libro).toBeNull();
  expect(c.ajustes!.canales.map((x) => x.on)).toEqual([t1.ajustes.canales[0].activo, t1.ajustes.canales[1].activo]);
  for (const [k, t] of [[0, t1], [1, t2]] as const) {
    const ch = k === 0 ? c.muestras!.ch1 : c.muestras!.ch2;
    if (!t.ajustes.canales[k].activo) {
      expect(ch).toBeNull();
      continue;
    }
    expect(ch!.length).toBe(300);
    const esDisparo = (t.ajustes.canalDisparo ?? 'CH1') === `CH${k + 1}`;
    expect(criterioAlineacion(t).nivel === null).toBe(!esDisparo);
    for (const x of ch!) expect(Math.abs(x - voltios(t, Math.round((x / t.ajustes.canales[k].voltiosDiv) * 25 + t.ajustes.canales[k].cero)))).toBeLessThan(t.ajustes.canales[k].voltiosDiv / 25 + 1e-9);
  }
  expect(c.medidas_aparato).toEqual({ ch1: null, ch2: null });
});

test('captura de una lectura del Brymen real (paquetes del cable) y nombre del fichero', () => {
  const l = decodificar(construirPaquete({ principal: '2.8752', unidad: 'V', dc: true, auto: true }));
  const c = capturaMedidor('Brymen BM869s', l.principal, funcionBrymen(l), { practica: 1, libro: 'sec-22.1' }, banda(2.8766, 2.6844, 3.0759), new Date('2026-11-28T10:00:00Z'))!;
  expect(Object.keys(c).sort()).toEqual([...CLAVES, 'lectura'].sort());
  expect(c.aparato).toBe('Brymen BM869s');
  expect(c.lectura).toEqual({ valor: 2.8752, unidad: 'V', funcion: 'Tensión continua' });
  expect([c.ajustes, c.muestras, c.medidas_aparato]).toEqual([null, null, null]);
  expect(c.simulada).toEqual({ t_s: [], v: [2.8766], banda_min: [2.6844], banda_max: [3.0759] });
  const ohm = decodificar(construirPaquete({ principal: '3.1970', unidad: 'kΩ' }));
  expect(capturaMedidor('Brymen BM869s', ohm.principal, funcionBrymen(ohm), { practica: null, libro: null }, null)!.lectura).toEqual({ valor: 3197, unidad: 'Ω', funcion: 'Resistencia' });
  const ac = decodificar(construirPaquete({ principal: '4.4722', unidad: 'V', ac: true }));
  expect(funcionBrymen(ac)).toBe('Tensión alterna');
  // OL: nothing to capture
  const ol = decodificar(construirPaquete({ principal: '0L', unidad: 'MΩ' }));
  expect(capturaMedidor('Brymen BM869s', ol.principal, funcionBrymen(ol), { practica: 1, libro: 'sec-22.1' }, null)).toBeNull();
  // the file name: local date and time, then the practice's number or «banco»
  const f = new Date(2026, 10, 28, 9, 5, 7);
  expect(nombreCaptura(f, 4)).toBe('epa-captura-2026-11-28-090507-4.json');
  expect(nombreCaptura(f, null)).toBe('epa-captura-2026-11-28-090507-banco.json');
});

// ------------------------------------------------------------------ every practice step on a real bench

interface Paso {
  n: number;
  paso: number;
  variante: string;
  circuito: string;
  alimentado: boolean;
  piezas: Pieza[];
  corridas: number;
  ms: number;
  faltan: string[];
  igual: boolean;
  medidores: { id: string; unidad: string; acdc: string | null; banda: { nominal: number; min: number; max: number; n: number }; rs: number | null; banco: number | null; conexion: { tipo: string; rojo?: string; negro?: string } | null }[];
  canales: { canal: number; vpp: { nominal: number; min: number; max: number }; f: { nominal: number } | null; rs: number | null; n: number; largo: number; sDiv: number; punta: string }[];
}

let pasos: Paso[] = [];
test.describe('banco real', () => {
  test.beforeAll(() => {
    test.setTimeout(900_000);
    const out = execFileSync('nice', ['node', '--no-warnings', '--import', './tests/laboratorio11/registrar.mjs', 'tests/banco23/banda-node.ts'], {
      cwd: WEB,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      timeout: 880_000,
    });
    pasos = out.split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l) as Paso);
  });

  test('cada paso de las doce prácticas: la corrida 0 es el banco, la banda contiene el nominal, la misma dos veces', () => {
    expect(new Set(pasos.map((p) => p.n))).toEqual(new Set(PRACTICAS.map((p) => p.n)));
    expect(pasos.length).toBe(PRACTICAS.reduce((s, p) => s + p.pasos.length, 0));
    let conAlgo = 0;
    for (const p of pasos) {
      const id = `práctica ${p.n}, paso ${p.paso + 1} (${p.variante})`;
      expect(p.faltan, id).toEqual([]);
      expect(p.igual, `${id}: la misma banda dos veces`).toBe(true);
      expect(p.corridas, id).toBe(p.piezas.length ? 1 + 2 ** p.piezas.length + SORTEOS : 1);
      for (const m of p.medidores) {
        expect(m.banda.n, id).toBe(p.corridas);
        expect(m.banda.min, id).toBeLessThanOrEqual(m.banda.nominal);
        expect(m.banda.max, id).toBeGreaterThanOrEqual(m.banda.nominal);
        if (m.banco !== null && Number.isFinite(m.banco)) expect(Math.abs(m.banda.nominal - m.banco), `${id}: corrida 0 = banco`).toBeLessThanOrEqual(Math.abs(m.banco) * 1e-9 + 1e-15);
        if (!p.piezas.length) expect(m.banda.max - m.banda.min, id).toBe(0);
      }
      for (const c of p.canales) {
        expect(c.n, id).toBe(p.corridas);
        expect(c.largo, id).toBeGreaterThanOrEqual(ANCHO_PANTALLA * 2);
        expect(c.vpp.min, id).toBeLessThanOrEqual(c.vpp.nominal);
        expect(c.vpp.max, id).toBeGreaterThanOrEqual(c.vpp.nominal);
      }
      if (p.medidores.length || p.canales.length) conAlgo++;
      expect(p.ms, `${id}: ${p.ms} ms`).toBeLessThan(30_000);
    }
    // nearly every step has something measuring
    expect(conAlgo).toBeGreaterThanOrEqual(pasos.length - 4);
  });

  test('práctica 1: la banda del divisor es la de su fórmula con las tolerancias y los 10 MΩ del voltímetro', () => {
    const rin = 10e6;
    const par = (a: number, b: number) => (a * b) / (a + b);
    const vout = (r1: number, r2: number) => (9 * par(r2, rin)) / (r1 + par(r2, rin));
    const p2 = pasos.find((p) => p.n === 1 && p.paso === 1)!;
    const m = p2.medidores.find((x) => x.id === 'bm')!;
    expect(m.unidad).toBe('V');
    expect(m.acdc).toBe('cc');
    expect(m.banda.nominal).toBeCloseTo(vout(10e3, 4.7e3), 6);
    expect(m.banda.max).toBeCloseTo(vout(9.5e3, 4.935e3), 6);
    expect(m.banda.min).toBeCloseTo(vout(10.5e3, 4.465e3), 6);
    // the source resistance of «out»: R1 ∥ R2
    expect(m.rs!).toBeCloseTo(par(10e3, 4.7e3), 3);
    // 1 MΩ and 1 MΩ: R1 ∥ R2 = 500 kΩ, and the band is the loaded one (4,29 V, not 4,5 V)
    const alta = pasos.find((p) => p.n === 1 && p.variante === 'p1_alta')!.medidores.find((x) => x.id === 'bm')!;
    expect(alta.rs!).toBeCloseTo(500e3, 0);
    expect(alta.banda.nominal).toBeCloseTo(vout(1e6, 1e6), 6);
    expect(alta.banda.max).toBeCloseTo(vout(0.95e6, 1.05e6), 6);
    // the ohmmeter with the circuit off: R1 ∥ R2 within the tolerances, no source resistance
    const ohm = pasos.find((p) => p.n === 1 && p.paso === 3)!.medidores.find((x) => x.id === 'bm')!;
    expect(ohm.unidad).toBe('Ω');
    expect(ohm.rs).toBeNull();
    expect(ohm.banda.nominal).toBeCloseTo(par(10e3, 4.7e3), 0);
    expect(ohm.banda.max / ohm.banda.nominal).toBeCloseTo(1.05, 3);
    expect(ohm.banda.min / ohm.banda.nominal).toBeCloseTo(0.95, 3);
  });

  test('práctica 2: los canales del RC con su resistencia de fuente y una banda que crece con R = 1 MΩ', () => {
    const rapida = pasos.find((p) => p.n === 2 && p.variante === 'p2' && p.canales.length)!;
    const c = rapida.canales.find((x) => x.punta === 'c')!;
    // R1 and the generator's 50 Ω (the capacitor is open in DC)
    expect(c.rs!).toBeCloseTo(10_050, 0);
    const g = rapida.canales.find((x) => x.punta === 'g')!;
    expect(g.rs!).toBeCloseTo(50, 3);
    expect(g.f!.nominal).toBeCloseTo(100, 0);
    const lenta = pasos.find((p) => p.n === 2 && p.variante === 'p2_lenta')!.canales.find((x) => x.punta === 'c')!;
    expect(lenta.rs!).toBeCloseTo(1_000_050, -1);
    // the generator's own channel hardly moves with R and C; the capacitor's does
    expect((g.vpp.max - g.vpp.min) / g.vpp.nominal).toBeLessThan(0.001);
    expect((lenta.vpp.max - lenta.vpp.min) / lenta.vpp.nominal).toBeGreaterThan(0.005);
  });

  test('práctica 9: la resonancia varía L, C y R (3 piezas, 15 corridas)', () => {
    const p = pasos.find((x) => x.n === 9 && x.canales.length)!;
    expect(p.piezas.map((x) => x.nombre)).toEqual(['L1', 'C1', 'R1']);
    expect(p.corridas).toBe(15);
  });
});
