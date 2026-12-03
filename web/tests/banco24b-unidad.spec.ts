// 2.4 «banco24b» in Node, no browser: the logic of practices 1 to 4 of «Caracterizar el banco» (appendix M).
//   - practice 1 (lib/banco24/respuesta.ts): the table of odd tones (each 0.172 of the table's span, as the owner
//     says), the fit of a mean and seven sinusoids on records built in steps of 40 mV, the fundamental found within
//     ±0.5 %, a built low-pass corrected by a built reference, the capacitor fitted (ideal and with a loss tangent),
//     every refusal of the owner's tool (short records with the time base they take, a fundamental at the edge and
//     which way, tones that leave CH1 unexplained, clipped records, a reference at another time base, no pairs), the
//     table's images, and the capacitor fitted from the owner's own tables of gain and phase (104,8 µF and 58,3 nF);
//   - practice 2 (curva.ts): a part of known curve behind 995,9 Ω, the channels made to differ as the owner's do:
//     the voltages at 100 µA, 500 µA and 1 mA within 5 mV, no current below conduction with the reference and a false
//     one without it, a resistor as a straight line, and the refusals (no sweep, clipped, no pairs, a mixed
//     reference, a reference with another scale);
//   - practice 3 (corriente.ts): the four steps on scripted readings (the owner's circuits: 995,9 Ω, 5,066 V, 5,050 mA;
//     the ammeter across the source; leads in the air; 100 Ω over the limit; a meter left in mA; a lead that never
//     leaves the source; a second path to ground; AC for DC), and real Brymen packets and real FNIRSI frames read
//     as readings;
//   - practice 4 (eficaz.ts): shapes of known figures, the generator's five tables rebuilt and the owner's ratios
//     (1,4143 and 1,5713 for the square…), the Brymen and FNIRSI comparisons with the owner's readings, the note on
//     the frequency 0.
// Data of the FNIRSI: built records and single real frames (tests/fnirsi-real-datos.ts), no whole records.
//   EPA_SIN_SERVIDOR=1 npx playwright test tests/banco24b-unidad.spec.ts
import { test, expect } from '@playwright/test';
import { leerAjustes, type Traza } from '../src/lib/fnirsi-real/osciloscopio';
import { formaOnda, guardadas, leerArmonicos } from '../src/lib/fnirsi-real/ondas';
import { decodificarMultimetro } from '../src/lib/fnirsi-real/multimetro';
import { decodificar } from '../src/lib/brymen-real/protocolo';
import { MULTIMETRO } from './fnirsi-real-datos';
import { RechazoBanco, complejo, faseGrados, modulo, polar, dividir, type Complejo } from '../src/lib/banco24/comun-b';
import {
  ARMONICOS_TONOS,
  FRECUENCIA_REAL_1HZ,
  TONOS_IMPARES,
  afinarFundamental,
  ajustarCondensador,
  ajustarTonos,
  calcularRespuesta,
  emparejar,
  fundamentalDeAjuste,
  imagenesTabla,
  pasoBajo,
  tablaTonos,
  type ParRegistros,
} from '../src/lib/banco24/respuesta';
import { puntosCurva, referenciaCanales, tensionA, milivoltiosPorDecada, voltiosPorCuenta } from '../src/lib/banco24/curva';
import { ComprobacionCorriente, deBrymen, deFnirsi, type LecturaComprobacion } from '../src/lib/banco24/corriente';
import { compararFormas, formaDeTabla, notaFrecuencia, tablaDeBytes, type MedidaForma } from '../src/lib/banco24/eficaz';

// ------------------------------------------------------------------ built records

/** Header bytes of a record: both channels DC, X1, `vdiv` index (6 = 1 V), time index (16 = 2 ms, 19 = 20 ms). */
function cabecera(tiempo: number, pos1 = 9, pos2 = -46, vdiv = 6): Uint8Array {
  const c = new Uint8Array(56);
  c[0] = 1;
  c[1] = 1;
  c[2] = vdiv;
  c[3] = vdiv;
  c[4] = pos1 & 0xff;
  c[5] = pos2 & 0xff;
  c[20] = 3;
  c[45] = tiempo;
  return c;
}

/** A record of `canal` from sample values (the filler already dropped), as the assembler gives it. */
function traza(canal: 0 | 1, muestras: number[], tick: number, tiempo: number, pos1 = 9, pos2 = -46, vdiv = 6): Traza {
  const m = Uint8Array.from(muestras, (x) => Math.min(255, Math.max(0, Math.round(x))));
  const ajustes = leerAjustes(cabecera(tiempo, pos1, pos2, vdiv))!;
  const min = Math.min(...m);
  const max = Math.max(...m);
  return { canal, secuencia: tick & 0xff, tick, ajustes, muestras: m, saturada: min <= 5 || max >= 244 };
}

/** Sample values of `volts` on a channel whose zero is `cero` at 1 V per division (25 counts a volt). */
const cuentas = (volts: number[], cero: number, ruido: () => number = () => 0) => volts.map((v) => cero + v * 25 + ruido());

/** A seeded generator (mulberry32) and a Gaussian from it. */
function azar(semilla: number): { u: () => number; gauss: (s: number) => number } {
  let a = semilla >>> 0;
  const u = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { u, gauss: (s: number) => s * Math.sqrt(-2 * Math.log(u() || 1e-12)) * Math.cos(2 * Math.PI * u()) };
}

function rechazo(f: () => unknown): RechazoBanco | null {
  try {
    f();
  } catch (e) {
    if (e instanceof RechazoBanco) return e;
    throw e;
  }
  return null;
}

// ------------------------------------------------------------------ practice 1

const PERIODO_2MS = 80e-6;

/** Seven tones of 0.3 V on 1.2 V through `h`, at `f0`, sampled every `periodo`, in steps of 40 mV. */
function tonos(f0: number, periodo: number, h: (f: number) => Complejo = () => complejo(1), ordenes: readonly number[] = TONOS_IMPARES, fases = ARMONICOS_TONOS.map((a) => a.fase)): number[] {
  return Array.from({ length: 1023 }, (_, i) => {
    let v = 1.2;
    ordenes.forEach((k, j) => {
      const z = h(k * f0);
      v += 0.3 * modulo(z) * Math.cos(2 * Math.PI * k * f0 * periodo * i + ((fases[j] ?? 0) * Math.PI) / 180 + Math.atan2(z.im, z.re));
    });
    return Math.round(v / 0.04) * 0.04;
  });
}

function pares(n: number, f0: number, tiempo: number, h: (f: number) => Complejo, opciones: { ordenes?: readonly number[]; fases?: number[]; alto?: number; solo1?: boolean } = {}): ParRegistros[] {
  const periodo = tiempo === 16 ? PERIODO_2MS : 0.8e-3;
  const v: Traza[] = [];
  for (let k = 0; k < n; k++) {
    const t = 1000 + 900 * k;
    v.push(traza(0, cuentas(tonos(f0, periodo, () => complejo(1), opciones.ordenes, opciones.fases), 137), t, tiempo));
    if (!opciones.solo1) v.push(traza(1, cuentas(tonos(f0, periodo, h, opciones.ordenes, opciones.fases), 82 + (opciones.alto ?? 0)), t + 2, tiempo));
  }
  return emparejar(v);
}

const rc = (r: number, c: number, tan = 0) => (f: number) => pasoBajo(f, r, c, tan);

test('práctica 1: la tabla de tonos impares, cada tono 0,172 del recorrido de la tabla (como dice el dueño)', () => {
  const t = guardadas(tablaTonos(), 30);
  const recorrido = Math.max(...t) - Math.min(...t);
  for (const k of TONOS_IMPARES) {
    let re = 0;
    let im = 0;
    t.forEach((x, i) => {
      re += x * Math.cos((2 * Math.PI * k * i) / 100);
      im -= x * Math.sin((2 * Math.PI * k * i) / 100);
    });
    expect(Math.round(((Math.hypot(re, im) * 2) / 100 / recorrido) * 1000) / 1000).toBe(0.172);
  }
  // the same table as the owner's line, read by the app's own parser
  expect(formaOnda('armonicos', 50, leerArmonicos('1:1:0;3:1:-165;5:1:-100;7:1:-175;11:1:-55;15:1:60;21:1:10'))).toEqual(tablaTonos());
});

test('práctica 1: el ajuste devuelve siete tonos de 0,3 V a 3 mV y 0,7° de un registro en escalones de 40 mV, y la fundamental', () => {
  // (the owner's built record: his first line of tones, 1, 2, 3, 5, 8, 13 and 21, with its phases)
  const SUMAS = [1, 2, 3, 5, 8, 13, 21];
  const FASES = [0, -51, -154, -309, -154, -51, 0];
  const a = ajustarTonos(tonos(100, PERIODO_2MS, () => complejo(1), SUMAS, FASES), PERIODO_2MS, 100, SUMAS);
  expect(Math.abs(a.media - 1.2)).toBeLessThan(0.002);
  expect(a.resto).toBeLessThan(0.02);
  a.amplitudes.forEach((z, j) => {
    expect(Math.abs(modulo(z) - 0.3)).toBeLessThan(0.003);
    expect(Math.abs(faseGrados(dividir(z, polar(1, FASES[j]!))))).toBeLessThan(0.7);
  });
  // the odd tones: the same within 3 mV and 1°
  const v = tonos(100, PERIODO_2MS);
  ajustarTonos(v, PERIODO_2MS, 100, TONOS_IMPARES).amplitudes.forEach((z, j) => {
    expect(Math.abs(modulo(z) - 0.3)).toBeLessThan(0.003);
    expect(Math.abs(faseGrados(dividir(z, polar(1, ARMONICOS_TONOS[j]!.fase))))).toBeLessThan(1);
  });
  expect(Math.abs(afinarFundamental(tonos(100.02, PERIODO_2MS), PERIODO_2MS, 100, TONOS_IMPARES) - 100.02)).toBeLessThan(0.003);
  expect(Math.abs(afinarFundamental(tonos(99.6, PERIODO_2MS), PERIODO_2MS, 100, TONOS_IMPARES) - 99.6)).toBeLessThan(0.003);
  expect(rechazo(() => ajustarTonos(v.slice(0, 10), PERIODO_2MS, 100, TONOS_IMPARES))?.tipo).toBe('pocas-muestras');
});

test('práctica 1: un paso bajo de 1 kΩ y 100 nF construido, con su referencia: ganancia al 1 %, fase a 1°, y el condensador', () => {
  const ref = pares(3, 100, 16, () => complejo(1));
  const med = pares(3, 100, 16, rc(1000, 100e-9));
  const r = calcularRespuesta(med, ref, 100);
  expect(r.pares).toBe(3);
  expect(r.paresReferencia).toBe(3);
  expect(r.imagenes).toEqual([]);
  for (const t of r.tonos) {
    const w = pasoBajo(t.frecuencia, 1000, 100e-9);
    // (the owner's 1 % was with his first line of tones; with the odd ones the 40 mV steps leave up to 0.011 here)
    expect(Math.abs(t.ganancia - modulo(w))).toBeLessThan(0.015);
    expect(Math.abs(t.fase - faseGrados(w))).toBeLessThan(1);
  }
  const c = ajustarCondensador(r.tonos.map((t) => t.frecuencia), r.tonos.map((t) => t.h), 1000);
  expect(Math.abs(c.ideal.faradios / 100e-9 - 1)).toBeLessThan(0.02);
  expect(Math.abs(c.conPerdidas.faradios / 100e-9 - 1)).toBeLessThan(0.02);
  // (built in 40 mV steps with the odd tones: a loss tangent of about 0.01 comes out of the steps alone)
  expect(c.conPerdidas.tan).toBeLessThan(0.02);
  // a lossy capacitor is told from an ideal one
  const fs = TONOS_IMPARES.map((k) => 100 * k);
  const p = ajustarCondensador(fs, fs.map((f) => pasoBajo(f, 1000, 60e-9, 0.1)), 1000);
  expect(Math.abs(p.conPerdidas.faradios / 60e-9 - 1)).toBeLessThan(0.01);
  expect(Math.abs(p.conPerdidas.tan - 0.1)).toBeLessThan(0.005);
  expect(p.conPerdidas.rms).toBeLessThan(0.001);
  expect(p.ideal.rms).toBeGreaterThan(0.001);
});

test('práctica 1: lo que rechaza el dueño, con el motivo', () => {
  const ref = pares(2, 100, 16, () => complejo(1));
  const med = pares(2, 100, 16, rc(1000, 100e-9));
  // records shorter than one period, with the time base they take (81,8 ms and 1 Hz: 24,4 ms per division)
  const corto = rechazo(() => calcularRespuesta(med, ref, 1));
  expect(corto?.tipo).toBe('corto');
  expect(corto?.message).toContain('81,8 ms');
  expect(corto?.message).toContain('24,4 ms por división');
  // a fundamental at the edge, saying which way
  const alta = rechazo(() => calcularRespuesta(med, ref, 99));
  expect(alta?.tipo).toBe('borde');
  expect(alta?.message).toContain('es más alta');
  expect(rechazo(() => calcularRespuesta(med, ref, 103))?.message).toContain('es más baja');
  expect(rechazo(() => calcularRespuesta(med, ref, 100.4))).toBeNull();
  // tones that are not the ones played leave most of CH1 unexplained
  const sumas = pares(2, 100, 16, () => complejo(1), { ordenes: [1, 2, 3, 5, 8, 13, 21], fases: [0, -51, -154, -309, -154, -51, 0] });
  const se = rechazo(() => calcularRespuesta(sumas, null, 100));
  expect(se?.tipo).toBe('sin-explicar');
  expect(se?.message).toMatch(/sin explicar el \d+ % de CH1/);
  // clipped, a reference at another time base, one channel alone
  expect(rechazo(() => calcularRespuesta(pares(1, 100, 16, () => complejo(1), { alto: 120 }), null, 100))?.tipo).toBe('recortado');
  const lenta = pares(1, 2.2035, 19, () => complejo(1));
  const b = rechazo(() => calcularRespuesta(med, lenta, 100));
  expect(b?.tipo).toBe('base-distinta');
  expect(b?.message).toContain('a 20 ms por división y la medida a 2 ms');
  expect(rechazo(() => calcularRespuesta(pares(2, 100, 16, () => complejo(1), { solo1: true }), null, 100))?.tipo).toBe('sin-pares');
});

test('práctica 1: el generador en «1 Hz» con el firmware de fábrica se ajusta con 2,2035 Hz, y a 20 ms por división sus registros valen', () => {
  // (2.5: at 1 Hz the reader says what the instrument carries; FNIRSI's factory firmware plays 2.2035 Hz there)
  const a = fundamentalDeAjuste(1, 'fabrica');
  expect(a.f0).toBe(FRECUENCIA_REAL_1HZ);
  expect(a.aviso).toContain('«USB Wave»');
  expect(a.aviso).toContain('--generator-1hz');
  expect(fundamentalDeAjuste(5)).toEqual({ f0: 5, aviso: null });
  const med = pares(2, 2.2035, 19, rc(995.9, 104.95e-6));
  const ref = pares(2, 2.2035, 19, () => complejo(1));
  const r = calcularRespuesta(med, ref, a.f0);
  expect(r.fundamentales.every((f) => Math.abs(f - 2.2035) < 0.001)).toBe(true);
  // taken at its word, 1 Hz is refused: a record of 818 ms is shorter than a second
  expect(rechazo(() => calcularRespuesta(med, ref, 1))?.tipo).toBe('corto');
});

test('práctica 1: las imágenes de la tabla de 100 escalones (las de 21, 13 y 8 en 4, 12 y 17 a 2 ms; ninguna en los tonos impares)', () => {
  const sumas = [1, 2, 3, 5, 8, 13, 21];
  expect(imagenesTabla(sumas, 100, PERIODO_2MS)).toEqual([]);
  expect(imagenesTabla([12, 13], 100, PERIODO_2MS)).toContainEqual({ de: 13, sobre: 12 });
  const todas = imagenesTabla([4, 8, 12, 13, 17, 21], 100, PERIODO_2MS);
  for (const x of [{ de: 21, sobre: 4 }, { de: 13, sobre: 12 }, { de: 8, sobre: 17 }]) expect(todas).toContainEqual(x);
  expect(imagenesTabla(TONOS_IMPARES, 100, PERIODO_2MS)).toEqual([]);
  expect(imagenesTabla(TONOS_IMPARES, 2.2035, 0.8e-3)).toEqual([]);
});

test('práctica 1: el condensador ajustado a las tablas del dueño: 104,8 µF (tonos impares, 1-dic) y 58,3 nF (100 Hz, 30-nov)', () => {
  // docs/response.md: gain and phase, divided by the capture of the same signal, as published (rounded)
  const g1 = [0.564, 0.22, 0.128, 0.105, 0.077, 0.045, 0.033];
  const p1 = [-54.6, -70.0, -81.9, -76.7, -85.9, -89.6, -78.9];
  const f1 = TONOS_IMPARES.map((k) => k * 2.2035);
  const c1 = ajustarCondensador(f1, g1.map((g, k) => polar(g, p1[k]!)), 995.9);
  // (from the rounded table the fit gives 104,74 µF; the owner's 104,8 comes from the unrounded ratios)
  expect(Math.abs(c1.ideal.faradios * 1e6 - 104.8)).toBeLessThan(0.1);
  expect(Math.round(c1.ideal.rms * 1000) / 1000).toBe(0.014);
  expect(Math.abs(c1.conPerdidas.tan - 0.04)).toBeLessThan(0.002);
  // the owner: within 0.014 of an ideal 104.95 µF at every tone
  g1.forEach((g, k) => expect(Math.abs(g - modulo(pasoBajo(f1[k]!, 995.9, 104.95e-6)))).toBeLessThan(0.0145));
  const g2 = [0.992, 0.986, 0.978, 0.96, 0.939, 0.876, 0.764];
  const p2 = [-2.7, -4.2, -6.8, -10.4, -15.9, -24.9, -34.7];
  const f2 = [1, 2, 3, 5, 8, 13, 21].map((k) => k * 100);
  const c2 = ajustarCondensador(f2, g2.map((g, k) => polar(g, p2[k]!)), 995.9);
  expect(Math.abs(c2.ideal.faradios * 1e9 - 58.3)).toBeLessThan(0.1);
  expect(Math.round(c2.ideal.rms * 1000) / 1000).toBe(0.026);
  expect(Math.abs(c2.conPerdidas.tan - 0.095)).toBeLessThan(0.002);
  expect(c2.conPerdidas.rms).toBeLessThan(c2.ideal.rms);
});

// ------------------------------------------------------------------ practice 2

const R = 995.9;
const IS = 1e-18;
const NVT = 0.045;
const GANANCIA = 0.9928;
const DESPLAZAMIENTO = -0.0171;
const por = (v: number) => IS * (Math.exp(v / NVT) - 1);

function resolverBis(f: (x: number) => number, objetivo: number, alto: number): number {
  let lo = 0;
  let hi = alto;
  for (let k = 0; k < 60; k++) {
    const m = (lo + hi) / 2;
    if (f(m) > objetivo) hi = m;
    else lo = m;
  }
  return lo;
}
const enPieza = (v1: number) => resolverBis((v) => v + R * por(v), v1, Math.max(v1, 0));

function capturaCurva(pieza: (v: number) => number, opciones: { pares?: number; barrido?: number; alto?: number; semilla?: number } = {}): ParRegistros[] {
  const z = azar(opciones.semilla ?? 2);
  const v: Traza[] = [];
  for (let n = 0; n < (opciones.pares ?? 6); n++) {
    const fase = z.u() * 2 * Math.PI;
    const v1 = Array.from({ length: 1023 }, (_, i) => 1.5 + (opciones.barrido ?? 1.48) * Math.sin(2 * Math.PI * 100 * PERIODO_2MS * i + fase));
    v.push(traza(0, v1.map((x) => 137 + x * 25 + z.gauss(0.4) + (opciones.alto ?? 0)), 1000 + 100 * n, 16));
    v.push(traza(1, v1.map((x) => 82 + (GANANCIA * pieza(x) + DESPLAZAMIENTO) * 25 + z.gauss(0.4)), 1001 + 100 * n, 16));
  }
  return emparejar(v);
}

test('práctica 2: la referencia nivel a nivel y un punto por nivel de CH1; tensiones a 5 mV de las de la pieza', () => {
  const misma = capturaCurva((x) => x);
  const ref = referenciaCanales(misma);
  expect(Math.abs(ref.ganancia - GANANCIA)).toBeLessThan(0.002);
  expect(ref.resto).toBeLessThan(0.03);
  expect(ref.nivelesVistos).toBeGreaterThanOrEqual(70);
  const curva = puntosCurva(capturaCurva(enPieza), R, ref, misma);
  expect(curva.pares).toBe(6);
  expect(curva.puntos.length).toBeGreaterThanOrEqual(65);
  expect(curva.puntos.every((p) => p.n >= 8)).toBe(true);
  for (const a of [100e-6, 500e-6, 1e-3]) {
    const quiere = resolverBis(por, a, 3);
    expect(Math.abs(tensionA(curva, a)! - quiere)).toBeLessThan(0.005);
  }
  expect(tensionA(curva, 5e-3)).toBeNull();
  // the slope from 100 µA to 1 mA of this part: n·VT·ln 10 = 103,6 mV (within the 40 mV counts, a few mV)
  expect(Math.abs(milivoltiosPorDecada(curva)! - NVT * Math.log(10) * 1000)).toBeLessThan(8);
  const quietos = curva.puntos.filter((p) => p.tension < 0.4).map((p) => p.corriente);
  expect(Math.abs(quietos.reduce((s, x) => s + x, 0) / quietos.length)).toBeLessThan(5e-6);
  // without the reference the channels' difference comes out as a current that is not there
  const sin = puntosCurva(capturaCurva(enPieza), R, null);
  const falsos = sin.puntos.filter((p) => p.tension < 0.4).map((p) => p.corriente);
  expect(Math.abs(falsos.reduce((s, x) => s + x, 0) / falsos.length)).toBeGreaterThan(10e-6);
  // a resistor of 2,2 kΩ in the part's place: a straight line of its value within 4 %
  const linea = puntosCurva(capturaCurva((x) => (x * 2200) / (2200 + R)), R, ref, misma);
  for (const p of linea.puntos.filter((p) => p.corriente > 200e-6)) expect(Math.abs(p.tension / p.corriente / 2200 - 1)).toBeLessThan(0.04);
  expect(voltiosPorCuenta(1)).toBeCloseTo(0.04, 12);
});

test('práctica 2: lo que rechaza el dueño (sin barrido, recortado, sin parejas, referencia mezclada) y la escala distinta', () => {
  const misma = capturaCurva((x) => x);
  const ref = referenciaCanales(misma);
  expect(rechazo(() => puntosCurva(capturaCurva(enPieza, { barrido: 0 }), R, ref))?.message).toContain('CH1 no barre en ninguna de las 6 parejas');
  expect(rechazo(() => puntosCurva(capturaCurva(enPieza, { alto: 60 }), R, ref))?.tipo).toBe('recortado');
  expect(rechazo(() => puntosCurva([], R, ref))?.tipo).toBe('sin-pares');
  expect(rechazo(() => puntosCurva(capturaCurva(enPieza), 0, ref))?.tipo).toBe('resistencia');
  // a folder with two captures mixed: three pairs of the same signal and three with CH2 already on the part
  const mezcla = [...capturaCurva((x) => x, { pares: 3 }), ...capturaCurva(enPieza, { pares: 3, semilla: 5 })];
  const m = rechazo(() => referenciaCanales(mezcla));
  expect(m?.tipo).toBe('referencia-mezclada');
  expect(m?.message).toContain('mV eficaces');
  // a pair in which CH1 does not sweep, among others in which it does, is left out and counted
  const quieta = capturaCurva(enPieza, { pares: 2, barrido: 0, semilla: 9 });
  const curva = puntosCurva([...capturaCurva(enPieza), ...quieta], R, ref, misma);
  expect(curva.sinBarrido).toBe(2);
  expect(curva.pares).toBe(6);
  // the app's own: the levels are counts, so a reference with another position cannot be compared
  const movida = emparejar(misma.flatMap((p) => [traza(0, Array.from(p.ch1.muestras), p.ch1.tick, 16, 12), traza(1, Array.from(p.ch2.muestras), p.ch2.tick, 16, 12)]));
  expect(rechazo(() => puntosCurva(capturaCurva(enPieza), R, ref, movida))?.tipo).toBe('escala-distinta');
});

// ------------------------------------------------------------------ practice 3

const L = (magnitud: LecturaComprobacion['magnitud'], valor: number | null, naturaleza: LecturaComprobacion['naturaleza'] = '', abierto = false): LecturaComprobacion => ({
  magnitud,
  naturaleza,
  valor,
  abierto,
});
const ABIERTO = L('Ω', null, '', true);
const OHM = [ABIERTO, ABIERTO, ABIERTO, ...Array(5).fill(L('Ω', 995.9))];
const AIRE_V = Array(4).fill(L('V', 0.0003, 'CC'));
const FUENTE = Array(5).fill(L('V', 5.066, 'CC'));
const TRAS = Array(5).fill(L('V', 5.065, 'CC'));
const AIRE_A = Array(4).fill(L('A', 0, 'CC'));

function ejecutar(guion: LecturaComprobacion[], opciones: { espera?: number } = {}) {
  const c = new ComprobacionCorriente({ espera: opciones.espera ?? 100 });
  const pasos = new Set<number | string>();
  guion.forEach((l, k) => {
    c.leer(l, k * 0.2);
    pasos.add(c.estado.fase);
  });
  // (the time goes on without readings, so that a step waiting gives up)
  for (let k = 0; k < 2000 && c.estado.fase !== 'hecho' && c.estado.fase !== 'parado'; k++) c.leer(null, guion.length * 0.2 + k * 0.2);
  return { e: c.estado, pasos };
}

test('práctica 3: el circuito del dueño pasa los cuatro pasos (995,9 Ω, 5,066 V, 5,065 V, 5,050 mA: un 0,7 % por debajo)', () => {
  const { e, pasos } = ejecutar([...OHM, ...AIRE_V, ...FUENTE, ...AIRE_V, ...TRAS, ...AIRE_A, ...Array(5).fill(L('A', 0.00505, 'CC'))]);
  expect(e.fase).toBe('hecho');
  expect([...pasos]).toEqual([1, 2, 3, 4, 'hecho']);
  expect(e.resistencia).toBeCloseTo(995.9, 6);
  expect(e.hechos[0]).toContain('995,9 Ω');
  expect(e.conclusion).toContain('−0,7 %');
  expect(e.conclusion).toContain('5,09 mA');
});

test('práctica 3: se para en la primera que no cuadra y dice por qué', () => {
  const base = [...OHM, ...AIRE_V, ...FUENTE, ...AIRE_V, ...TRAS, ...AIRE_A];
  // the ammeter across the source (258 mA, 30-nov): stopped at the first reading
  let r = ejecutar([...base, L('A', 0.2581, 'CC')]);
  expect(r.e.fase).toBe('parado');
  expect(r.e.conclusion).toContain('MÁS de lo que deja pasar la resistencia');
  expect(r.e.conclusion).toContain('Quite las puntas');
  // leads in the air in ohms pass nothing: OL is not a reading
  r = ejecutar(Array(40).fill(ABIERTO), { espera: 5 });
  expect(r.e.fase).toBe('parado');
  expect(r.e.conclusion).toContain('No hay una resistencia estable');
  expect(r.e.hechos).toEqual([]);
  // 100 Ω with up to 5,5 V is 55 mA, over 20: stopped before any voltage is asked for
  r = ejecutar(Array(5).fill(L('Ω', 99.8)));
  expect(r.e.conclusion).toContain('55,1 mA');
  expect(r.pasos.has(2)).toBe(false);
  // a meter left in mA at step 2 is not asked to touch the source
  const c = new ComprobacionCorriente({ espera: 4 });
  [...OHM, ...Array(30).fill(L('A', 0, 'CC'))].forEach((l, k) => {
    c.leer(l, k * 0.2);
    expect(c.estado.indicacion).not.toContain('conecte la fuente');
  });
  expect(c.estado.conclusion).toContain('no ha pasado a voltios de continua');
  // a lead that never leaves the source's point does not pass step 3 on the same voltage
  r = ejecutar([...OHM, ...AIRE_V, ...FUENTE, ...Array(30).fill(L('V', 5.066, 'CC'))], { espera: 6 });
  expect(r.e.fase).toBe('parado');
  expect(r.e.conclusion).toContain('la punta no se ha movido del punto de la fuente');
  // a second path to ground: 3,482 of 5,066 V is 69 %, about 2,19 kΩ
  r = ejecutar([...OHM, ...AIRE_V, ...FUENTE, ...AIRE_V, ...Array(5).fill(L('V', 3.482, 'CC'))]);
  expect(r.e.conclusion).toContain('solo llega el 69 %');
  expect(r.e.conclusion).toContain('2,189 kΩ');
  // a source above the maximum
  r = ejecutar([...OHM, ...AIRE_V, ...Array(5).fill(L('V', 9.41, 'CC'))]);
  expect(r.e.conclusion).toContain('más que los 5,500 V');
  // much less current than expected
  r = ejecutar([...base, ...Array(5).fill(L('A', 0.0031, 'CC'))]);
  expect(r.e.conclusion).toContain('menos corriente de la esperada');
  // AC current is not taken for DC
  r = ejecutar([...base, ...Array(30).fill(L('A', 0.00102, 'CA'))], { espera: 5 });
  expect(r.e.conclusion).toContain('no ha pasado a corriente continua');
  // readings that jump are waited out: the resistance taken is that of the four that agree
  r = ejecutar([...[990, 1010, 985, 1020, 995.9, 995.9, 995.8, 995.9].map((v) => L('Ω', v)), ...AIRE_V, ...FUENTE, ...AIRE_V, ...TRAS, ...AIRE_A, ...Array(5).fill(L('A', 0.00505, 'CC'))]);
  expect(r.e.fase).toBe('hecho');
  expect(Math.abs(r.e.resistencia! - 995.875)).toBeLessThan(0.01);
});

const hex = (s: string) => Uint8Array.from(s.split(/\s+/).filter(Boolean).map((x) => parseInt(x, 16)));
const evento = (s: string) => Uint8Array.from(s.match(/../g)!.map((x) => parseInt(x, 16)));

test('práctica 3: paquetes reales del Brymen y tramas reales del FNIRSI como lecturas', () => {
  // the owner's packets (Metalaria/fnirsi-2c53t-link, test/test_current_check.py): 0.9941 kΩ, 0.L, 5.0660 V DC, HOLD
  const resistencia = deBrymen(decodificar(hex('00 01 10 be fd fc e4 a0 00 00 00 00 00 00 00 50 86 86 86 86 00 00 00 00')));
  expect(resistencia?.magnitud).toBe('Ω');
  expect(resistencia?.valor).toBeCloseTo(994.1, 6);
  const abierto = deBrymen(decodificar(hex('00 00 10 00 00 be 17 00 00 00 01 00 00 00 00 10 86 86 86 86 ff 00 00 00')));
  expect(abierto).toMatchObject({ magnitud: 'Ω', abierto: true, valor: null });
  const v = hex('00 11 10 7c bf 7e 7e be 01 00 00 00 00 00 00 00 86 86 86 86 ef 00 00 00');
  expect(deBrymen(decodificar(v))).toMatchObject({ magnitud: 'V', naturaleza: 'CC', valor: 5.066 });
  const retenido = Uint8Array.from(v);
  retenido[1]! |= 0x08;
  expect(deBrymen(decodificar(retenido))).toBeNull();
  // single frames of the FNIRSI's multimeter (tests/fnirsi-real-datos.ts)
  expect(deFnirsi(decodificarMultimetro(evento(MULTIMETRO.ohm10k!)))?.magnitud).toBe('Ω');
  expect(deFnirsi(decodificarMultimetro(evento(MULTIMETRO.ohmOL!)))).toMatchObject({ magnitud: 'Ω', abierto: true });
  expect(deFnirsi(decodificarMultimetro(evento(MULTIMETRO.pila9V!)))).toMatchObject({ magnitud: 'V', naturaleza: 'CC' });
  expect(deFnirsi(decodificarMultimetro(evento(MULTIMETRO.maNegativo!)))).toMatchObject({ magnitud: 'A', naturaleza: 'CC' });
  expect(deFnirsi(decodificarMultimetro(evento(MULTIMETRO.acmACero!)))).toMatchObject({ magnitud: 'A', naturaleza: 'CA' });
  expect(deFnirsi(decodificarMultimetro(evento(MULTIMETRO.holdActivo!)))).toBeNull();
});

// ------------------------------------------------------------------ practice 4

test('práctica 4: formas de cifras conocidas (seno, cuadrada, triangular) y la tabla leída en bytes', () => {
  const seno = formaDeTabla(Array.from({ length: 1000 }, (_, k) => 2047 + 2000 * Math.sin((2 * Math.PI * (k + 0.5)) / 1000)));
  expect(Math.abs(seno.eficaz - 2000 / Math.SQRT2)).toBeLessThan(0.01);
  expect(Math.abs(seno.rectificada - 4000 / Math.PI)).toBeLessThan(0.01);
  const cuadrada = formaDeTabla([...Array(500).fill(4047), ...Array(500).fill(47)]);
  expect(cuadrada.eficaz).toBe(2000);
  expect(cuadrada.rectificada).toBe(2000);
  expect(Math.abs(cuadrada.rectificada / seno.rectificada / (cuadrada.eficaz / seno.eficaz) - Math.PI / (2 * Math.SQRT2))).toBeLessThan(1e-4);
  const tri = formaDeTabla([...Array.from({ length: 500 }, (_, k) => 47 + 8 * k), ...Array.from({ length: 500 }, (_, k) => 4047 - 8 * k)]);
  expect(Math.abs(tri.eficaz / 4000 - 1 / (2 * Math.sqrt(3)))).toBeLessThan(0.001);
  expect(Math.abs(tri.rectificada / 4000 - 0.25)).toBeLessThan(0.001);
  expect(rechazo(() => formaDeTabla([7, 7, 7]))?.tipo).toBe('tabla-quieta');
  const bytes = Array.from({ length: 100 }, (_, k) => [k * 37 & 0xff, (k * 37) >> 8]).flat();
  expect(tablaDeBytes(bytes)).toEqual(Array.from({ length: 100 }, (_, k) => k * 37));
  expect(rechazo(() => tablaDeBytes(bytes.slice(2)))?.tipo).toBe('tabla');
});

/** The generator's five tables at 3,0 V, rebuilt: sine, square and half-wave sample for sample as the owner read them. */
const st = (x: number) => Math.floor((x * 30) / 33) + 20;
const TABLAS: Record<string, number[]> = {
  seno: Array.from({ length: 100 }, (_, i) => st(Math.round(2047 + 2047 * Math.sin((2 * Math.PI * i) / 100)))),
  cuadrada: Array.from({ length: 100 }, (_, i) => st(i < 50 ? 4095 : 0)),
  sierra: Array.from({ length: 100 }, (_, i) => st(i <= 50 ? (4095 * i) / 50 : (4095 * (100 - i)) / 50)),
  mediaOnda: Array.from({ length: 100 }, (_, i) => st(i < 50 ? Math.round(2047 + 2047 * Math.sin((2 * Math.PI * i) / 100)) : 2048)),
  ondaCompleta: Array.from({ length: 100 }, (_, i) => st(2047 + Math.round(2048 * Math.abs(Math.sin((Math.PI * i) / 100))))),
};

test('práctica 4: las cinco tablas del generador dan las relaciones del dueño, y lo que marcaría un medidor de valor medio', () => {
  const s = formaDeTabla(TABLAS.seno!);
  expect([s.bajo, s.alto]).toEqual([20, 3741]);
  const rel = (n: string) => {
    const f = formaDeTabla(TABLAS[n]!);
    return [f.eficaz / s.eficaz, f.rectificada / s.rectificada];
  };
  // sine, square and half-wave: the owner's figures to four decimals (1,4143 1,5713; 0,5452 0,5511)
  expect(rel('cuadrada').map((x) => x.toFixed(4))).toEqual(['1.4143', '1.5713']);
  expect(rel('mediaOnda').map((x) => x.toFixed(4))).toEqual(['0.5452', '0.5511']);
  // the other two rebuilt within a few counts: within 0.0003 of 0,8169 0,7857 and 0,4354 0,4211
  rel('sierra').forEach((x, k) => expect(Math.abs(x - [0.8169, 0.7857][k]!)).toBeLessThan(3e-4));
  rel('ondaCompleta').forEach((x, k) => expect(Math.abs(x - [0.4354, 0.4211][k]!)).toBeLessThan(3e-4));
  // the Brymen on the clips (1-dic): 1,0527, 1,48935, 0,8598, 0,5735, 0,4573 V; against the rms +0,04 −0,01 −0,08 −0,22 %
  const brymen = [1.0527, (1.4893 + 1.4894) / 2, 0.8598, 0.5735, 0.4573];
  const filas: MedidaForma[] = Object.keys(TABLAS).map((n, k) => ({ nombre: n, tabla: formaDeTabla(TABLAS[n]!), brymen: brymen[k]!, fnirsi: null, frecuenciaFnirsi: null }));
  const c = compararFormas(filas, filas[0]!);
  const contra = c.slice(1).map((f) => f.brymenFrenteEficaz!);
  // (exact for the square and the half-wave, whose tables are the owner's; looser for the two rebuilt ones)
  [0.04, -0.01, -0.08, -0.22].forEach((x, k) => expect(Math.abs(contra[k]! - x)).toBeLessThan(k === 0 || k === 2 ? 0.006 : 0.07));
  expect(c[1]!.brymenFrenteMedia!).toBeCloseTo(-9.96, 1);
  // a meter that averages over one that measures the rms: +11,1, −3,8, +1,1, −3,3 % (the owner's `shapes`)
  expect(c.slice(1).map((f) => f.medioFrenteEficaz.toFixed(1))).toEqual(['11.1', '-3.8', '1.1', '-3.3']);
});

test('práctica 4: el FNIRSI frente al Brymen con la misma señal (en la placa) y la frecuencia 0, que no es un fallo', () => {
  const brymen = [1.00905, 1.4312, 0.8224, 0.54565, 0.4351];
  const fnirsi = [1.0085, 1.4259, 0.8221, 0.5458, 0.4357];
  const frec = [50, 50, 0, 0, 0];
  const filas: MedidaForma[] = Object.keys(TABLAS).map((n, k) => ({ nombre: n, tabla: formaDeTabla(TABLAS[n]!), brymen: brymen[k]!, fnirsi: fnirsi[k]!, frecuenciaFnirsi: frec[k]! }));
  const c = compararFormas(filas, filas[0]!);
  [-0.05, -0.37, -0.04, 0.03, 0.14].forEach((x, k) => expect(Math.abs(c[k]!.fnirsiFrenteBrymen! - x)).toBeLessThan(0.01));
  expect(c.every((f) => Math.abs(f.fnirsiFrenteBrymen!) <= 0.4)).toBe(true);
  expect(notaFrecuencia(0.8221, 0)).toContain('no es un fallo');
  expect(notaFrecuencia(0.98, 0)).toContain('no se ha medido');
  expect(notaFrecuencia(1.0085, 50)).toBeNull();
  expect(notaFrecuencia(1.2, 0)).toBeNull();
});

// ------------------------------------------------------------------ the simulated oscilloscope, sampled as the real one

test('osciloscopio simulado: 25 muestras por división (300 por pantalla) y el alias del libro (251 kHz a 1 ms/div parecen 1 kHz)', async () => {
  const { adquirir, medir, MUESTRAS, MUESTRAS_DIV, DIV_H } = await import('../src/componentes/instrumentos/motor/osciloscopio');
  expect([MUESTRAS_DIV, DIV_H, MUESTRAS]).toEqual([25, 12, 300]);
  const n = 400_000;
  const fin = 0.04;
  const t = Float64Array.from({ length: n }, (_, k) => (k * fin) / (n - 1));
  const y = Float64Array.from(t, (x) => Math.sin(2 * Math.PI * 251e3 * x));
  const canal = { on: true, vDiv: 0.5, pos: 0, ac: false, sondaX10: false, menuX10: false, invertir: false };
  const c = adquirir([canal], [{ t, y }], 1e-3, 0, { modo: 'auto', fuente: 0, subida: true, nivel: 0 }, 0, fin, { ruido: false, azar: () => 0.5 })!;
  expect(c.y[0]!.length).toBe(300);
  expect(c.dt).toBeCloseTo(40e-6, 12);
  expect(Math.abs(medir(c.y[0]!, c.dt).f! - 1000)).toBeLessThan(20);
});

// ------------------------------------------------------------------ the shared reference file against the app's own sums

test('las cifras de referencia del fichero compartido (banco-referencia.json) salen con la lógica de la app', async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const fichero = fileURLToPath(new URL('../public/libro/banco-referencia.json', import.meta.url));
  test.skip(!existsSync(fichero), 'este contenido no trae banco-referencia.json');
  const { numeroCifra, numeroCelda } = await import('../src/lib/banco24/referencia');
  const ref = JSON.parse(readFileSync(fichero, 'utf8'));
  // practice 1: the capacitor fitted to the file's table of gains and phases is the file's figure, within 0.1 µF
  const t = ref.tablas['p1_filtro'];
  const h = t.filas.map((f: string[]) => polar(numeroCelda(f[1]!)!, numeroCelda(f[2]!)!));
  const fs = t.filas.map((f: string[]) => numeroCelda(f[0]!)!);
  const c = ajustarCondensador(fs, h, 995.9);
  expect(Math.abs(c.ideal.faradios * 1e6 - numeroCifra(ref, 'p1_electrolitico_ajuste')!)).toBeLessThan(0.1);
  expect(numeroCifra(ref, 'p1_busqueda')).toBe(0.5);
  expect(numeroCifra(ref, 'p1_rechazo_ch1')).toBe(50);
  // practice 4: the square and the half-wave of the rebuilt tables give the file's figures to four decimals
  const s = formaDeTabla(TABLAS.seno!);
  for (const [n, fila] of [['cuadrada', 'Cuadrada'], ['mediaOnda', 'Media onda']] as const) {
    const r = ref.tablas['formas_onda'].filas.find((f: string[]) => f[0] === fila);
    const f = formaDeTabla(TABLAS[n]!);
    expect((f.eficaz / s.eficaz).toFixed(4)).toBe(r[1]);
    expect((f.rectificada / s.rectificada).toFixed(4)).toBe(r[2]);
  }
});
