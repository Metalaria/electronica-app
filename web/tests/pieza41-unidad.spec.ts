// 4.1 (ENCARGO_41 points 5, 6 and 8), in Node: «¿Qué pieza es?» (lib/banco30/pieza.ts), written for this app from the
// method of the link's docs/component.md, against
//   - the owner's bench captures of 11-dic-2026 (fnirsi-2c53t-link, sessions/2026-12-11_component and _transistors,
//     the records as `fnlink.py scope` kept them; here tests/pieza41/capturas-2026-12-11.json.gz), with the figures of
//     the link's test/test_component.py as the reference: every kind the same, and the values within the margins said
//     in each check (this app's own computation, not the link's);
//   - records built here of parts of known value (a sine on CH1, the part on CH2, the two channels made to differ by a
//     gain and an offset, counts of 40 mV and a little noise): the ranges component.md gives;
//   - the capture from the live connection (captura-pieza.ts), the inventory's new part and field, and the bench on
//     the classroom's screen (lib/clases40/widgets/banco-aula.ts, the projection's state).
//   EPA_SIN_SERVIDOR=1 PLAYWRIGHT_BROWSERS_PATH=… npx playwright test tests/pieza41-unidad.spec.ts --project=escritorio
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { gunzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  MANERAS,
  analizarDos,
  analizarPieza,
  analizarTres,
  baseAconsejada,
  e24Entre,
  emparejar,
  frecuenciaAconsejada,
  montaje,
  referencia,
  serieMal,
  AVISO_ELECTROLITICO,
  CONCORDANCIA,
  trazaDeRegistro,
  type Manera,
  type Par,
  type Referencia,
  type Veredicto,
} from '../src/lib/banco30/pieza.ts';
import { ajustesMal, capturarPares } from '../src/lib/banco30/captura-pieza.ts';
import { TEXTO_XY } from '../src/lib/fnirsi-real/protocolo.ts';
import type { Traza } from '../src/lib/fnirsi-real/osciloscopio.ts';
import { SEMILLA, inventarioVigente, itemValido, nuevoItem, textoItem } from '../src/lib/clases40/widgets/inventario.ts';
import { medidaDeTarjeta, proyeccionBanco } from '../src/lib/clases40/widgets/banco-aula.ts';
import { datosPiezaValidos, medidaPieza, resultadoPieza } from '../src/lib/clases40/widgets/pieza.ts';
import { entradaDeResultado } from '../src/lib/clases41/cuaderno.ts';
import { estadoInicial, mensajeValido } from '../src/lib/clases40/proyeccion.ts';
import { TIPOS_WIDGET40, type Tarjeta40 } from '../src/lib/clases40/tipos.ts';

test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'no browser: once'));

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const CAPTURAS = JSON.parse(gunzipSync(readFileSync(path.join(AQUI, 'pieza41', 'capturas-2026-12-11.json.gz'))).toString()) as Record<string, [0 | 1, number, string][]>;
const pares = (k: string): Par[] => {
  const r = CAPTURAS[k];
  if (!r) throw new Error(`no hay captura ${k}`);
  return emparejar(r.map(([c, t, h]) => {
    const b = Buffer.from(h, 'hex');
    return trazaDeRegistro(c, t, b.subarray(0, 56), b.subarray(56))!;
  }));
};
const v = (x: Veredicto | string): Veredicto => {
  if (typeof x === 'string') throw new Error(x);
  return x;
};
const cerca = (x: number, ref: number, rel: number) => Math.abs(x / ref - 1) <= rel;

// ------------------------------------------------------------------ the bench of 11-dic-2026

test('el banco del 11-dic: los once casos de sessions/2026-12-11_component, con el 2 kΩ marcado y su referencia', () => {
  const B = '2026-12-11_component/';
  expect(Object.keys(CAPTURAS).filter((k) => k.startsWith(B))).toHaveLength(12);
  const ref = referencia(pares(B + 'same_signal')) as Referencia;
  expect(typeof ref).toBe('object');
  const o = { ohmios: 2000, referencia: ref };
  const a = (n: string) => v(analizarPieza(pares(B + n), o));
  // nothing; 1 MΩ: open, more than 80 kΩ against the reference (the link said more than 88,9 kΩ)
  for (const n of ['nothing', 'r1m']) expect(a(n)).toMatchObject({ tipo: 'abierto' });
  expect(a('nothing').alMenos!).toBeGreaterThan(80e3);
  expect(v(analizarPieza(pares(B + 'same_signal'), { ohmios: 2000 })).tipo).toBe('abierto');
  // the resistors marked 330 Ω, 5K1, 10 kΩ: test_component.py's 326 Ω, 4818 Ω, 9324 Ω within 1 % (review, I3: CH1's
  // volts, each level weighed by its samples), the marking among the E24 values, the value inside its own range
  for (const [n, ref0, marca] of [
    ['r330', 326, 330],
    ['r5k1', 4818, 5100],
    ['r10k', 9324, 10000],
  ] as const) {
    const x = a(n);
    expect(x.tipo, n).toBe('resistencia');
    expect(cerca(x.ohmios!, ref0, 0.01), `${n}: ${x.ohmios}`).toBe(true);
    expect(x.e24, n).toContain(marca);
    expect(x.desde! < x.ohmios! && x.ohmios! < x.hasta!).toBe(true);
  }
  // without the reference (review, I4 and I5): still resistors (the 10 kΩ one no longer «no sé qué es»), within 1 % of
  // what the link's tool says on the same captures without --base (319 Ω, 4575 Ω, 8598 Ω, run in the review), each
  // inside its own range, and the marking among the E24 values
  for (const [n, ref0, marca] of [
    ['r330', 319, 330],
    ['r5k1', 4575, 5100],
    ['r10k', 8598, 10000],
  ] as const) {
    const x = v(analizarPieza(pares(B + n), { ohmios: 2000 }));
    expect(x.tipo, n).toBe('resistencia');
    expect(cerca(x.ohmios!, ref0, 0.01), `${n} sin referencia: ${x.ohmios}`).toBe(true);
    expect(x.desde! < x.ohmios! && x.ohmios! < x.hasta!, `${n}: ${x.desde} < ${x.ohmios} < ${x.hasta}`).toBe(true);
    expect(x.e24, n).toContain(marca);
  }
  // the ceramic 104: the link's 101 nF within 3 %, a higher frequency advised (near 800 Hz), not checked at it
  const c = a('c104');
  expect(c.tipo).toBe('condensador');
  expect(cerca(c.faradios!, 101e-9, 0.03), String(c.faradios)).toBe(true);
  expect(c.frecuenciaMejor).toBe(800);
  expect(c.baseMejor).toBe(200e-6);
  expect(c.sinComprobar.join(' ')).toContain('no se ha probado');
  // the electrolytic 2,2 µF: 2,24 µF in the second capture within 1 % (2,23 to 2,24 over the pairs); in the first,
  // where the generator's end only swings to 1,68 V, the link said 2,09 µF and this app says within 6 % of it, and that
  // the generator did not swing
  const e2 = a('c2u2_second');
  expect(e2.tipo).toBe('condensador');
  expect(cerca(e2.faradios!, 2.24e-6, 0.01)).toBe(true);
  expect(e2.desde! > 2.21e-6 && e2.hasta! < 2.26e-6).toBe(true);
  expect(e2.frecuenciaMejor).toBeUndefined();
  // (review, I6: no leak said for the real electrolytic — the method's threshold, 0,15 — nor a polarity with two captures)
  expect(e2.paralelo).toBeUndefined();
  expect(e2.lineas.join(' ')).not.toContain('corriente continua');
  expect(analizarDos(e2, e2).fuga).toBeUndefined();
  const e1 = a('c2u2_first');
  expect(e1.tipo).toBe('condensador');
  expect(cerca(e1.faradios!, 2.09e-6, 0.06)).toBe(true);
  expect(e1.medida.generador[1]).toBeLessThan(1.7);
  expect(e1.lineas.join(' ')).toContain('solo sube a 1,68 V');
  // the 1N4148: a small silicon junction, 0,629 V at 1 mA within 3 mV; turned round, open; together, a diode as placed
  const d = a('1n4148');
  expect([d.tipo, d.familia, d.tamano, d.amperios]).toEqual(['codo', 1, 'pequena', 1e-3]);
  expect(Math.abs(d.voltios! - 0.629)).toBeLessThan(0.003);
  const g = a('1n4148_reversed');
  expect(g.tipo).toBe('abierto');
  expect(analizarDos(d, g)).toMatchObject({ tipo: 'diodo', sentido: 'como-esta', familia: 1 });
  expect(analizarDos(g, d)).toMatchObject({ tipo: 'diodo', sentido: 'girada' });
  // the red LED: the LEDs' first row, read at 500 µA (the sweep stops at 0,6 mA), 1,796 V within 3 mV; its colour not told
  const l = a('led_red');
  expect([l.tipo, l.familia, l.amperios]).toEqual(['codo', 3, 500e-6]);
  expect(Math.abs(l.voltios! - 1.796)).toBeLessThan(0.003);
  expect(l.sinComprobar.join(' ')).toContain('Solo se ha comprobado con un LED rojo');
  // parts with no memory leave 4 to 12 mV between the sweep going up and coming down; the capacitors over 250 mV
  for (const n of ['nothing', 'r1m', 'r330', 'r5k1', 'r10k', '1n4148', '1n4148_reversed', 'led_red']) expect(a(n).medida.lazo, n).toBeLessThan(0.012);
  for (const n of ['c104', 'c2u2_first', 'c2u2_second']) expect(a(n).medida.lazo, n).toBeGreaterThan(0.25);
});

test('el banco del 11-dic: cuatro transistores, seis capturas cada uno (sessions/2026-12-11_transistors)', () => {
  const T = '2026-12-11_transistors/';
  const ref = referencia(pares(T + 'same_signal')) as Referencia;
  const seis = (n: string) => {
    const r = {} as Record<Manera, Veredicto>;
    for (const m of MANERAS) r[m] = v(analizarPieza(pares(`${T}${n}_${m}`), { ohmios: 2000, referencia: ref }));
    return { tres: analizarTres(r), maneras: r };
  };
  const dichos = Object.fromEntries(['bc547b', 'bc557b', 'bc517', 'bc516'].map((n) => [n, seis(n)]));
  const resumen = (n: string) => {
    const t = dichos[n]!.tres;
    return [t.tipo, t.base, t.darlington, t.colector, t.emisor];
  };
  // the link: BC547B NPN and BC557B PNP, base on leg 2, collector not told; BC517 NPN Darlington and BC516 PNP
  // Darlington, base 2, collector 1, emitter 3
  expect(resumen('bc547b')).toEqual(['npn', '2', false, null, null]);
  expect(resumen('bc557b')).toEqual(['pnp', '2', false, null, null]);
  expect(resumen('bc517')).toEqual(['npn', '2', true, '1', '3']);
  expect(resumen('bc516')).toEqual(['pnp', '2', true, '1', '3']);
  // their junctions, within 5 mV of the link's figures, each at the current it gave
  const ref0: Record<string, Record<string, [number, number]>> = {
    bc547b: { '1': [0.702, 1e-3], '3': [0.713, 1e-3] },
    bc557b: { '1': [0.715, 1e-3], '3': [0.717, 1e-3] },
    bc517: { '1': [0.715, 1e-3], '3': [1.273, 500e-6] },
    bc516: { '1': [0.703, 1e-3], '3': [1.257, 500e-6] },
  };
  for (const [n, pata] of Object.entries(ref0))
    for (const [p, [voltios, amperios]] of Object.entries(pata)) {
      expect(Math.abs(dichos[n]!.tres.voltios![p]! - voltios), `${n} pata ${p}: ${dichos[n]!.tres.voltios![p]}`).toBeLessThan(0.005);
      expect(dichos[n]!.tres.amperios![p]).toBe(amperios);
    }
  // in every one of the four, the other four ways read nothing
  for (const n of Object.keys(dichos)) expect(Object.values(dichos[n]!.maneras).map((x) => x.tipo).sort()).toEqual(['abierto', 'abierto', 'abierto', 'abierto', 'codo', 'codo']);
  // the first try of the BC547B: one junction, from leg 2 to leg 1 (0,699 V within 5 mV), and leg 3 may make no contact
  const sola = seis('bc547b_no_contact');
  expect(sola.tres).toMatchObject({ tipo: 'union', tercera: '3' });
  expect(sola.tres.lineas[0]).toContain('la pata 3 no conduce con ninguna');
  expect(Math.abs(sola.maneras['21'].voltios! - 0.699)).toBeLessThan(0.005);
  // what was not captured is said
  expect(dichos.bc547b!.tres.sinComprobar.join(' ')).toContain('BC337, BC327, BD139 y BD140 no se han capturado');
});

// ------------------------------------------------------------------ records built here

/** Settings bytes as leerAjustes reads them: both channels in DC, 1 V/div, zero at 28, X1, both on, 2 ms/div. */
const AJUSTES = (() => {
  const a = new Uint8Array(56);
  a[0] = 1;
  a[1] = 1;
  a[2] = 6;
  a[3] = 6;
  a[4] = 0x9c;
  a[5] = 0x9c;
  a[20] = 3;
  a[45] = 16;
  return a;
})();
const OHMS = 995.9;
const GANANCIA = 0.9928;
const DESPLAZAMIENTO = -0.0171;

/** A deterministic generator (no Math.random: the checks repeat). */
function azar(semilla: number) {
  let s = semilla >>> 0 || 1;
  const u = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) + 0.5) / 4294967296;
  return { u, gauss: () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u()) };
}

/**
 * W(e^L): Lambert's W of e^L, the w > 0 with w + ln w = L, by Newton's method from an estimate that is good at both
 * ends (e^L for small arguments, L − ln L for large ones). Taking the logarithm of the argument keeps the junctions of
 * the higher rows, whose argument overflows a double, within reach.
 */
function wDeExp(L: number): number {
  let w = L < 1 ? Math.exp(L) : L - Math.log(L);
  for (let k = 0; k < 60; k++) {
    const siguiente = w - (w + Math.log(w) - L) / (1 + 1 / w);
    const x = siguiente > 0 ? siguiente : w / 2;
    if (Math.abs(x - w) <= 1e-14 * Math.max(1, w)) return x;
    w = x;
  }
  return w;
}

/**
 * The part's voltage, for the generator's v1, of a junction I = Is·(e^{V/nvt} − 1) with `serie` ohms in it, behind
 * OHMS. With Rt = OHMS + serie, v1 = V + Rt·I has the closed form I = (nvt/Rt)·W((Is·Rt/nvt)·e^{(v1 + Is·Rt)/nvt}) − Is,
 * and the part's voltage is what is left of v1 after OHMS. (Is, nVt and the gain of the channels are figures of the
 * link's tests; this solution is the app's own.)
 */
function union(Is: number, nvt: number, serie = 0) {
  const Rt = OHMS + serie;
  return (v1: number) => {
    const L = Math.log((Is * Rt) / nvt) + (v1 + Is * Rt) / nvt;
    const i = (nvt / Rt) * wDeExp(L) - Is;
    return v1 - OHMS * i;
  };
}

/** The voltage of a junction I = Is·(e^{V/nvt} − 1) at current i: its law turned round. */
const tensionDeUnion = (Is: number, nvt: number, i: number) => nvt * Math.log1p(i / Is);

/**
 * Records built here: six pairs of 1023 samples 80 µs apart. CH1, the generator's sine of 100 Hz, 1,5 ± 1,48 V; CH2,
 * the part: `pieza` (one with no memory, its voltage from the generator's) or, in its steady state, a capacitor `C`
 * with `Rp` across it (its divider 1/(1 + R/Rp + jωRC) on the sine, the mean through R/Rp alone). Counts of 40 mV from
 * 28, CH2 read through GANANCIA and DESPLAZAMIENTO, a gaussian noise of 0,4 counts from the seed.
 */
function construir(o: { pieza?: (v: number) => number; C?: number; Rp?: number; semilla?: number }): Par[] {
  const azarDe = azar(o.semilla ?? 7);
  const PASO = 2 * Math.PI * 100 * 80e-6;
  const G = o.Rp ? OHMS / o.Rp : 0;
  const wRC = 2 * Math.PI * 100 * OHMS * (o.C ?? 0);
  const modulo = 1 / Math.hypot(1 + G, wRC);
  const retraso = Math.atan2(wRC, 1 + G);
  const cuentas = (v: number) => Math.min(255, Math.max(0, Math.round(28 + 25 * v + 0.4 * azarDe.gauss())));
  const pares: Par[] = [];
  for (let n = 0; n < 6; n++) {
    const fase = 2 * Math.PI * azarDe.u();
    const generador = (i: number) => 1.5 + 1.48 * Math.sin(PASO * i + fase);
    const parte = o.pieza ? (i: number) => o.pieza!(generador(i)) : (i: number) => 1.5 / (1 + G) + 1.48 * modulo * Math.sin(PASO * i + fase - retraso);
    const d1 = new Uint8Array(1024);
    const d2 = new Uint8Array(1024);
    for (let i = 0; i < 1023; i++) {
      d1[i + 1] = cuentas(generador(i));
      d2[i + 1] = cuentas(GANANCIA * parte(i) + DESPLAZAMIENTO);
    }
    pares.push({ ch1: trazaDeRegistro(0, 1000 + 100 * n, AJUSTES, d1)!, ch2: trazaDeRegistro(1, 1001 + 100 * n, AJUSTES, d2)! });
  }
  return pares;
}

const MISMA = referencia(construir({ pieza: (x) => x, semilla: 3 })) as Referencia;

test('registros construidos: resistencias de 47 Ω a 22 kΩ, nada, 1 MΩ, un cable, 10 Ω y un diodo al revés', () => {
  expect(typeof MISMA).toBe('object');
  for (const [R, dentro] of [
    [100, 0.12],
    [330, 0.06],
    [1000, 0.04],
    [2200, 0.04],
    [10000, 0.1],
    [22000, 0.25],
  ] as const) {
    const visto = (R * 1e6) / (R + 1e6);
    const x = v(analizarPieza(construir({ pieza: (u) => (u * visto) / (visto + OHMS) }), { ohmios: OHMS, referencia: MISMA }));
    expect(x.tipo, `${R}`).toBe('resistencia');
    expect(cerca(x.ohmios!, R, dentro), `${R}: ${x.ohmios}`).toBe(true);
  }
  expect(v(analizarPieza(construir({ pieza: (u) => u }), { ohmios: OHMS, referencia: MISMA })).tipo).toBe('abierto');
  expect(v(analizarPieza(construir({ pieza: (u) => (u * 5e5) / (5e5 + OHMS) }), { ohmios: OHMS, referencia: MISMA })).tipo).toBe('abierto');
  const cable = v(analizarPieza(construir({ pieza: () => 0 }), { ohmios: OHMS, referencia: MISMA }));
  expect(cable.tipo).toBe('corto');
  expect(cable.comoMucho!).toBeLessThan(50);
  expect(cable.sinComprobar.join(' ')).toContain('10 Ω');
  expect(v(analizarPieza(construir({ pieza: (u) => (u * 10) / (10 + OHMS) }), { ohmios: OHMS, referencia: MISMA })).tipo).toBe('corto');
  const reves = v(analizarPieza(construir({ pieza: (u) => u - OHMS * 1e-8 }), { ohmios: OHMS }));
  expect(reves.tipo).toBe('abierto');
  expect(reves.lineas[0]).toContain('gire la pieza');
});

test('registros construidos: condensadores de 22 nF a 22 µF, los que retiene, el de 4,7 nF y uno con fuga', () => {
  for (const [C, dentro] of [
    [63.6e-9, 0.15],
    [100e-9, 0.1],
    [470e-9, 0.05],
    [1e-6, 0.05],
    [4.7e-6, 0.05],
    [22e-6, 0.2],
  ] as const) {
    const x = v(analizarPieza(construir({ C }), { ohmios: OHMS, referencia: MISMA }));
    expect(x.tipo, `${C}`).toBe('condensador');
    expect(cerca(x.faradios!, C, dentro), `${C}: ${x.faradios}`).toBe(true);
  }
  for (const C of [100e-6, 1000e-6]) {
    const x = v(analizarPieza(construir({ C }), { ohmios: OHMS, referencia: MISMA }));
    expect(x.tipo, `${C}`).toBe('retiene');
    expect(x.alMenos! > 20e-6 && x.alMenos! < C, `${x.alMenos}`).toBe(true);
  }
  expect(v(analizarPieza(construir({ C: 4.7e-9 }), { ohmios: OHMS, referencia: MISMA })).tipo).toBe('abierto');
  const fuga = v(analizarPieza(construir({ C: 1e-6, Rp: 2200 }), { ohmios: OHMS, referencia: MISMA }));
  expect(fuga.tipo).toBe('condensador');
  expect(cerca(fuga.faradios!, 1e-6, 0.1)).toBe(true);
  expect(cerca(fuga.paralelo!, 2200, 0.15), String(fuga.paralelo)).toBe(true);
  // both ways: a capacitor that leaks one way only has a polarity
  const sin = v(analizarPieza(construir({ C: 1e-6 }), { ohmios: OHMS, referencia: MISMA }));
  expect(analizarDos(sin, fuga)).toMatchObject({ tipo: 'condensador', fuga: 'girada' });
  expect(analizarDos(sin, sin).fuga).toBeUndefined();
});

test('registros construidos: un codo de cada fila, el zener con las dos capturas, dos uniones enfrentadas', () => {
  const filas: [string, (u: number) => number, number][] = [
    ['schottky', union(2e-7, 0.028), 0],
    ['silicio', union(1e-12, 0.03), 1],
    ['dos uniones', union(1e-12, 0.06), 2],
    ['rojo', union(1e-18, 0.045), 3],
    ['azul', union(1e-27, 0.047, 30), 4],
  ];
  const vistos: Record<string, Veredicto> = {};
  for (const [n, f, fila] of filas) {
    const x = v(analizarPieza(construir({ pieza: f }), { ohmios: OHMS, referencia: MISMA }));
    vistos[n] = x;
    expect([x.tipo, x.familia], n).toEqual(['codo', fila]);
  }
  // the rows not checked on real parts say so
  expect(vistos.schottky!.sinComprobar.join(' ')).toContain('no se ha comprobado con piezas reales');
  expect(vistos.azul!.sinComprobar.join(' ')).toContain('no se ha comprobado con piezas reales');
  expect(vistos.silicio!.sinComprobar).toEqual([]);
  // the silicon one at 1 mA within 6 mV of its own law
  expect(vistos.silicio!.amperios).toBe(1e-3);
  expect(Math.abs(vistos.silicio!.voltios! - tensionDeUnion(1e-12, 0.03, 1e-3))).toBeLessThan(0.006);
  // a zener: a silicon junction one way, a knee 0,3 V or more over it the other
  const zener = v(analizarPieza(construir({ pieza: union(1e-22, 0.045) }), { ohmios: OHMS, referencia: MISMA }));
  const z = analizarDos(vistos.silicio!, zener);
  expect(z).toMatchObject({ tipo: 'zener', sentido: 'girada' });
  expect(z.voltios! > 1.8 && z.voltios! < 2.2).toBe(true);
  expect(z.sinComprobar.join(' ')).toContain('El zener no se ha comprobado');
  expect(analizarDos(zener, vistos.silicio!).sentido).toBe('como-esta');
  expect(analizarDos(vistos.rojo!, vistos.rojo!).tipo).toBe('codos');
  const r = v(analizarPieza(construir({ pieza: (u) => (u * 2200) / (2200 + OHMS) }), { ohmios: OHMS, referencia: MISMA }));
  expect(analizarDos(r, r)).toMatchObject({ tipo: 'resistencia' });
  expect(analizarDos(r, vistos.silicio!).tipo).toBe('dos');
  // (review, M7: a resistor or a capacitor read both ways is one value only within 15 %)
  expect(CONCORDANCIA).toBe(0.15);
  const r2 = v(analizarPieza(construir({ pieza: (u) => (u * 2800) / (2800 + OHMS) }), { ohmios: OHMS, referencia: MISMA }));
  expect(r2.tipo).toBe('resistencia');
  expect(analizarDos(r, r2)).toMatchObject({ tipo: 'dos' });
  expect(analizarDos(r, r2).lineas[0]).toContain('no lo mismo');
  const c1 = v(analizarPieza(construir({ C: 1e-6 }), { ohmios: OHMS, referencia: MISMA }));
  const c2 = v(analizarPieza(construir({ C: 1.5e-6 }), { ohmios: OHMS, referencia: MISMA }));
  expect(analizarDos(c1, c2)).toMatchObject({ tipo: 'dos' });
  expect(analizarDos(c1, c1)).toMatchObject({ tipo: 'condensador' });
  const nada = v(analizarPieza(construir({ pieza: (u) => u }), { ohmios: OHMS }));
  expect(analizarDos(nada, nada).lineas[0]).toContain('No es un diodo puesto al revés');
});

test('tres patas construidas: NPN y PNP con su colector, la base en la pata 3 sin colector, un Darlington, y lo que no es un transistor', () => {
  const abierto = v(analizarPieza(construir({ pieza: (u) => u }), { ohmios: OHMS, referencia: MISMA }));
  const be = v(analizarPieza(construir({ pieza: union(1e-13, 0.0283) }), { ohmios: OHMS, referencia: MISMA }));
  const bc = v(analizarPieza(construir({ pieza: union(1e-12, 0.0283) }), { ohmios: OHMS, referencia: MISMA }));
  const cerca8 = v(analizarPieza(construir({ pieza: union(1.3e-13, 0.0283) }), { ohmios: OHMS, referencia: MISMA }));
  const dos = v(analizarPieza(construir({ pieza: union(1e-12, 0.06) }), { ohmios: OHMS, referencia: MISMA }));
  const res = v(analizarPieza(construir({ pieza: (u) => (u * 2200) / (2200 + OHMS) }), { ohmios: OHMS, referencia: MISMA }));
  const con = (codos: Partial<Record<Manera, Veredicto>>) => analizarTres(Object.fromEntries(MANERAS.map((m) => [m, codos[m] ?? abierto])) as Record<Manera, Veredicto>);
  expect(con({ '21': bc, '23': be })).toMatchObject({ tipo: 'npn', base: '2', darlington: false, colector: '1', emisor: '3' });
  expect(con({ '12': bc, '32': be })).toMatchObject({ tipo: 'pnp', base: '2', colector: '1', emisor: '3' });
  const c = con({ '31': cerca8, '32': be });
  expect(c).toMatchObject({ tipo: 'npn', base: '3', colector: null, emisor: null });
  expect(c.lineas[1]).toContain('no se sabe');
  expect(con({ '13': dos, '12': bc })).toMatchObject({ tipo: 'npn', base: '1', darlington: true, colector: '2', emisor: '3' });
  expect(con({ '31': be })).toMatchObject({ tipo: 'union', tercera: '2' });
  expect(con({}).lineas[0]).toContain('compruebe que las tres hacen contacto');
  expect(con({ '12': be, '23': be }).tipo).toBe('desconocida');
  expect(con({ '12': res, '21': res }).lineas[0]).toContain('se lee una resistencia');
});

test('la referencia que no es la misma señal en los dos canales se rechaza; la serie E24, la frecuencia y la base aconsejadas', () => {
  expect(referencia(construir({ pieza: union(1e-12, 0.03) }))).toMatch(/no es la misma señal en los dos canales/);
  expect(e24Entre(4380, 5320, 4818)).toEqual([4700, 5100]);
  expect(e24Entre(320, 350)).toEqual([330]);
  expect(e24Entre(5200, 5500)).toEqual([]);
  // (the link's capacitor_advice: 100 Hz → 2 ms, 10 Hz → 20 ms, 800 Hz → 200 µs, 1 Hz → 0,2 s, 50 kHz → 5 µs)
  expect([100, 10, 800, 1, 50000].map(baseAconsejada)).toEqual([2e-3, 20e-3, 200e-6, 0.2, 5e-6]);
  expect(frecuenciaAconsejada(2000, 101e-9)).toBe(800);
  expect(frecuenciaAconsejada(995.9, 100e-6)).toBe(2);
  expect(frecuenciaAconsejada(1, 1e-9)).toBe(50000);
  // the assembly, one line per clip and probe
  const m = montaje('2 kΩ');
  expect(m[0]).toBe('Pinza roja del generador del FNIRSI a un extremo de la resistencia de 2 kΩ.');
  expect(m.some((l) => l.startsWith('Sonda de CH1'))).toBe(true);
  expect(m.some((l) => l.startsWith('Sonda de CH2'))).toBe(true);
  // (review, I7: the owner's measurement, nothing supposed; I8: the electrolytic is not turned round)
  expect(m).toContain('Las sondas no llevan pinza de masa: la única masa que se conecta en el montaje es la pinza negra del generador, como en las capturas del autor. Con el FNIRSI apagado, sin USB y sin sondas, el autor midió circuito abierto (OL) entre esa pinza y el anillo exterior del BNC de CH1; el de CH2 no se midió.');
  expect(m.join(' ')).not.toContain('dentro del FNIRSI');
  expect(m).toContain(AVISO_ELECTROLITICO);
  expect(AVISO_ELECTROLITICO).toContain('no se gira');
  // (review, M8: at least 1 kΩ in series; the link's captures used 995,9 Ω and 2 kΩ)
  expect(serieMal(2000)).toBe('');
  expect(serieMal(995.9)).toBe('');
  expect(serieMal(330)).toContain('1 kΩ o más');
  expect(serieMal(10)).toContain('casi en cortocircuito');
  expect(serieMal(0)).toContain('Escriba');
  // refusals: no series resistor, a clipped record, a channel in AC, a CH1 that does not sweep
  const p = construir({ pieza: (u) => u });
  expect(analizarPieza(p, { ohmios: 0 })).toMatch(/resistencia en serie/);
  const quieto = p.map((x) => ({ ...x, ch1: { ...x.ch1, muestras: x.ch1.muestras.map(() => 60) } }));
  expect(analizarPieza(quieto, { ohmios: OHMS })).toMatch(/el generador no barre/);
  const ac = trazaDeRegistro(0, 1, Uint8Array.from(AJUSTES, (x, k) => (k === 0 ? 0 : x)), [0, ...p[0]!.ch1.muestras])!;
  expect(analizarPieza([{ ...p[0]!, ch1: ac }], { ohmios: OHMS })).toMatch(/acoplamiento AC/);
});

// ------------------------------------------------------------------ the capture from the live connection

test('la captura: 12 pares de los registros que llegan, los ajustes que pide, X-Y dicho con la vuelta a mano', async () => {
  const registros = pares('2026-12-11_component/r330').flatMap((x) => [x.ch1, x.ch2]);
  let t = 0;
  let k = 0;
  const fuente = (sacar: () => [Traza | null, Traza | null], xy: boolean | null = null, estado = '') => ({
    estado: () => estado,
    trazas: sacar,
    pantallaXY: () => xy,
    ahora: () => t,
    esperar: async (ms: number) => void (t += ms),
  });
  // records arriving one channel after the other, each twice (the connection keeps the last of each)
  const cola: [Traza | null, Traza | null][] = [];
  let actual: [Traza | null, Traza | null] = [null, null];
  for (const r of [...registros, ...registros]) {
    actual = r.canal === 0 ? [r, actual[1]] : [actual[0], r];
    cola.push(actual, actual);
  }
  const p = await capturarPares(fuente(() => cola[Math.min(k++, cola.length - 1)]!), { pares: 6 });
  expect(Array.isArray(p) && p.length).toBe(6);
  // the settings the tool needs, on every record
  const malo = trazaDeRegistro(0, 1, Uint8Array.from(AJUSTES, (x, i) => (i === 45 ? 13 : x)), new Uint8Array(1024).fill(60))!;
  expect(ajustesMal(malo)).toContain('2 ms por división');
  expect(ajustesMal(trazaDeRegistro(0, 1, Uint8Array.from(AJUSTES, (x, i) => (i === 3 ? 7 : x)), new Uint8Array(1024))!)).toContain('1 V por división');
  t = 0;
  expect(await capturarPares(fuente(() => [malo, null]), { limite: 1000 })).toContain('2 ms por división');
  // nothing arrives and the display reads X-Y
  t = 0;
  expect(await capturarPares(fuente(() => [null, null], true))).toBe(TEXTO_XY);
  t = 0;
  expect(await capturarPares(fuente(() => [null, null], false), { limite: 1000 })).toContain('compruebe que el osciloscopio está en RUN');
  expect(await capturarPares(fuente(() => [null, null], null, 'Conecte el FNIRSI.'))).toBe('Conecte el FNIRSI.');
});

// ------------------------------------------------------------------ the inventory

test('inventario (4.1): el electrolítico de 2,2 µF de la nota del 11-dic, sin cantidad; lo demás que nombra ya estaba; lo medido se guarda', () => {
  const vig = inventarioVigente({});
  const e = vig.find((i) => i.id === 'c-electrolitico-2u2')!;
  expect(e).toMatchObject({ tipo: 'condensador', valor: 2.2e-6, dielectrico: 'electrolitico', tensiones: [50], cantidad: null });
  expect(textoItem(e)).toBe('2,2 µF electrolítico');
  // (review, M6: the note's two figures, the first one with the generator at 1,68 V and unexplained)
  expect(e.nota).toContain('2,24 µF');
  expect(e.nota).toContain('2,09 µF en una primera captura con el generador a 1,68 V, sin explicar');
  // BC557B, BC517, BC516, 1N4148 and 2 kΩ, 330 Ω, 5,1 kΩ, 10 kΩ, once each
  for (const r of ['BC557B', 'BC517', 'BC516', '1N4148']) expect(SEMILLA.filter((i) => i.referencia === r)).toHaveLength(1);
  for (const r of [2000, 330, 5100, 10000]) expect(SEMILLA.filter((i) => i.tipo === 'resistencia' && i.valor === r)).toHaveLength(1);
  expect(SEMILLA.filter((i) => i.tipo === 'condensador' && i.valor === 2.2e-6)).toHaveLength(1);
  expect(SEMILLA.every((i) => i.cantidad === null && itemValido(i))).toBe(true);
  // the compiler's seed agrees
  const py = execFileSync('python3', ['-c', 'import json, clases40_inventario as i; print(json.dumps({"s": list(i.ELECTROLITICOS_SUELTOS), "e": i.en_inventario(2.2e-6, "F", "electrolitico"), "n": i.piezas_semilla("condensador")}))'], { cwd: path.join(AQUI, '..', '..', 'contenido'), encoding: 'utf8' });
  expect(JSON.parse(py)).toEqual({ s: [2.2e-6], e: null, n: 2 });
  // `medido`: a new optional field, checked
  const medido = { valor: 326, texto: 'Una resistencia de 326 Ω.', fecha: 5 };
  const it = nuevoItem({ tipo: 'resistencia', valor: 330, medido }, 9, 'a')!;
  expect(it.medido).toEqual(medido);
  expect(itemValido({ ...it, medido: { texto: 'x', fecha: -1 } })).toBe(false);
  expect(itemValido({ ...it, medido: { valor: -3, texto: 'x', fecha: 1 } })).toBe(false);
  expect(itemValido(nuevoItem({ tipo: 'transistor', referencia: 'BC517', medido: { texto: 'NPN Darlington', fecha: 1 } }, 9, 'b'))).toBe(true);
});

// ------------------------------------------------------------------ the bench on the classroom's screen

test('el banco en la pantalla del aula: la tarjeta de banco activa dice qué lecturas y trazas se proyectan', () => {
  const base = { id: 't', titulo: 'x', libro: [] };
  const medida = (m: object) => ({ tipo: 'tension', puntos: [{ rotulo: 'la base' }], ...m });
  const gan = { ...base, tipo: 'incertidumbre', datos: { medida: medida({ tipo: 'ganancia', metodo: 'osciloscopio', signo: -1, puntos: [{ rotulo: 'la entrada' }, { rotulo: 'el colector' }] }) } } as unknown as Tarjeta40;
  expect(proyeccionBanco(gan, { fnirsi: true, brymen: true })).toEqual({
    lecturas: [
      { fuente: 'fnirsi-ch1', magnitud: 'pp', rotulo: 'CH1, la entrada' },
      { fuente: 'fnirsi-ch2', magnitud: 'pp', rotulo: 'CH2, el colector' },
      { cociente: ['fnirsi-ch2', 'fnirsi-ch1'], signo: -1, rotulo: 'CH2 / CH1' },
    ],
    trazas: true,
  });
  const esc = { ...base, tipo: 'escalera', datos: { banco: { titulo: 'x', medida: medida({}) } } } as unknown as Tarjeta40;
  expect(proyeccionBanco(esc, { fnirsi: true, brymen: true })).toEqual({ lecturas: [{ fuente: 'brymen', magnitud: 'pantalla', rotulo: 'El Brymen' }], trazas: false });
  expect(proyeccionBanco(esc, { fnirsi: true, brymen: false })!.lecturas[0]!.fuente).toBe('fnirsi-multimetro');
  const dis = { ...base, tipo: 'diseno', datos: { banco: medida({ metodo: 'osciloscopio' }) } } as unknown as Tarjeta40;
  expect(proyeccionBanco(dis, { fnirsi: true, brymen: false })).toMatchObject({ trazas: true, lecturas: [{ fuente: 'fnirsi-ch1', rotulo: 'CH1, la base' }] });
  const pieza = { ...base, tipo: 'pieza', datos: { patas: 2 } } as unknown as Tarjeta40;
  expect(proyeccionBanco(pieza, { fnirsi: true, brymen: false })!.trazas).toBe(true);
  expect(datosPiezaValidos({ patas: 3, ohmios: 2000 })).toBe(true);
  expect(datosPiezaValidos({ patas: 4 })).toBe(false);
  // (review, M8: never under 1 kΩ in series)
  expect(datosPiezaValidos({ patas: 2, ohmios: 330 })).toBe(false);
  expect(datosPiezaValidos({ patas: 2, ohmios: 10 })).toBe(false);
  // a card without a bench measurement, or no card: nothing
  expect(proyeccionBanco({ ...base, tipo: 'concepto', opciones: [] } as unknown as Tarjeta40, { fnirsi: true, brymen: true })).toBeNull();
  expect(medidaDeTarjeta({ ...base, tipo: 'escalera', datos: {} } as unknown as Tarjeta40)).toBeNull();
  expect(proyeccionBanco(null, { fnirsi: true, brymen: true })).toBeNull();
  // the projection's state carries it, checked like the rest
  const e = { ...estadoInicial('analogica', 'claro'), banco: 'trazas' as const, lecturas: [{ rotulo: 'CH1, la entrada', texto: '1,2 Vpp', vivo: true }] };
  expect(mensajeValido({ tipo: 'estado', estado: e })).toBe(true);
  expect(mensajeValido({ tipo: 'estado', estado: { ...e, banco: 'otra' } })).toBe(false);
  expect(mensajeValido({ tipo: 'estado', estado: { ...e, banco: undefined } })).toBe(true);
});

// ------------------------------------------------------------------ the class card in the compiler

test('la tarjeta «pieza» en el compilador: patas 2 o 3, la resistencia en serie del inventario del dueño, nada más', () => {
  const codigo = `
import json, sys
sys.path.insert(0, '../../contenido')
import clases40_widgets as w, clases40 as c
class Ctx:
    tarjeta = {'id': 't', 'libro': []}
    def __init__(self): self.e = []; self.a = []
    def error(self, m): self.e.append(m)
    def aviso(self, m): self.a.append(m)
    def valores(self, fijar=None): return {}
def v(d):
    x = Ctx(); out = w.validar('pieza', d, x); return {'e': x.e, 'out': out}
print(json.dumps({'tipos': list(c.TIPOS_APP40B), 'widgets': list(w.TIPOS), 'en_tema': 'pieza' in c.FUNCIONES_DONDE_TEMA,
  'bien2': v({'patas': 2}), 'bien3': v({'patas': 3, 'ohmios': 2000}), 'patas': v({'patas': 4}), 'ohm': v({'patas': 2, 'ohmios': 1500}),
  'diez': v({'patas': 2, 'ohmios': 10}), 'r330': v({'patas': 2, 'ohmios': 330}),
  'clave': v({'patas': 2, 'resultado': 'x'}), 'vacio': v({})}))`;
  const r = JSON.parse(execFileSync('python3', ['-c', codigo], { cwd: AQUI, encoding: 'utf8' })) as Record<string, { e: string[]; out: unknown } | string[] | boolean>;
  expect(r.tipos).toContain('pieza');
  expect(r.widgets).toContain('pieza');
  // (optional in a class: not one of the functions a class must say it has or not)
  expect(r.en_tema).toBe(false);
  expect(TIPOS_WIDGET40).toContain('pieza');
  expect(readFileSync(path.join(AQUI, '..', 'src', 'componentes', 'clases40', 'tarjetas', 'Widget.svelte'), 'utf8')).toContain("pieza: 'Pieza'");
  const x = r as Record<string, { e: string[]; out: unknown }>;
  expect(x.bien2!.e).toEqual([]);
  expect(x.bien3!).toEqual({ e: [], out: { patas: 3, ohmios: 2000 } });
  expect(x.patas!.e.join(' ')).toContain('2 (una pieza de dos patas) o 3');
  expect(x.ohm!.e.join(' ')).toContain('no tiene una resistencia de 1,5 kΩ');
  // (review, M8: the owner's 10 Ω and 330 Ω are in his inventory, but under 1 kΩ in series a short would almost short
  // the generator)
  for (const k of ['diez', 'r330']) expect(x[k]!.e.join(' '), k).toContain('1 kΩ o más');
  expect(x.clave!.e.join(' ')).toContain('clave desconocida «resultado»');
  // (an empty card: a warning, as the other types)
  expect(x.vacio!.e).toEqual([]);
});

test('la tarjeta «pieza» en el cuaderno de laboratorio: anota con `anotarMedida` el valor medido, su tipo y lo marcado como referencias; las cotas no', () => {
  const B = '2026-12-11_component/';
  const ref = referencia(pares(B + 'same_signal')) as Referencia;
  const a = (n: string) => v(analizarPieza(pares(B + n), { ohmios: 2000, referencia: ref }));
  const r = a('r330');
  // the card's result (completar): the value, its unit and what the tool said; no references in it any more
  const res = resultadoPieza({ uno: r })!;
  expect(res).toEqual({ valor: r.ohmios, unidad: 'Ω', resumen: res.resumen });
  expect(res.resumen).toMatch(/^Una resistencia de 3\d\d Ω/);
  expect('referencias' in res).toBe(false);
  // the notebook's measurement (anotarMedida), with the marking and the nearest E24 value as references
  const m = medidaPieza({ uno: r }, 330)!;
  expect(m).toMatchObject({ valor: r.ohmios, unidad: 'Ω' });
  expect(m.referencias).toEqual([
    { rotulo: 'Valor marcado en la pieza', valor: 330, unidad: 'Ω', veredicto: 'cabe', texto: 'Cabe en el margen de la medida.' },
    { rotulo: 'Valor E24 más cercano', valor: 330, unidad: 'Ω' },
  ]);
  expect(medidaPieza({ uno: r }, 470)!.referencias![0]).toMatchObject({ veredicto: 'real' });
  // the notebook's entry (lib/clases41/cuaderno.ts, as Widget.svelte's anotarMedida writes it)
  const e = entradaDeResultado('cap05', 'pieza-r', { clase: 'Curso · Clase', titulo: '¿Qué pieza es?' }, m, 1000)!;
  expect(e).toMatchObject({ valor: r.ohmios, unidad: 'Ω', referencias: [{ rotulo: 'Valor marcado en la pieza', veredicto: 'cabe' }, { valor: 330 }] });
  // a capacitor, a diode both ways with its reference, a transistor, and a verdict with no number (resumen only)
  expect(medidaPieza({ uno: a('c104') }, 100e-9)).toMatchObject({ unidad: 'F', referencias: [{ valor: 100e-9, texto: 'El margen de esta medida no se da: se anota al lado.' }] });
  const d = medidaPieza({ uno: a('1n4148'), dos: analizarDos(a('1n4148'), a('1n4148_reversed')) }, null, '1N4148')!;
  expect(d).toMatchObject({ unidad: 'V', referencias: [{ rotulo: 'Referencia de la pieza', valor: null, texto: '1N4148' }] });
  expect(Math.abs(d.valor - 0.629)).toBeLessThan(0.003);
  const T = '2026-12-11_transistors/';
  const refT = referencia(pares(T + 'same_signal')) as Referencia;
  const seis = Object.fromEntries(MANERAS.map((x) => [x, v(analizarPieza(pares(`${T}bc517_${x}`), { ohmios: 2000, referencia: refT }))])) as Record<Manera, Veredicto>;
  const t = medidaPieza({ tres: analizarTres(seis) }, null, 'BC517')!;
  expect(t).toMatchObject({ unidad: 'V' });
  expect(t.resumen).toContain('NPN Darlington');
  expect(entradaDeResultado('x', 'y', { clase: 'c', titulo: 't' }, t, 1)).not.toBeNull();
  const nada = analizarTres({ ...seis, '23': seis['12'] });
  expect(medidaPieza({ tres: nada })).toBeNull();
  expect(resultadoPieza({ tres: nada })!.valor).toBeUndefined();
  // (review, M5: a bound is not a measurement — «abierto», «corto», «retiene»: no value to the card nor to the notebook)
  const abierto = a('nothing');
  expect(abierto.tipo).toBe('abierto');
  expect(medidaPieza({ uno: abierto }, 330)).toBeNull();
  expect(resultadoPieza({ uno: abierto })).toEqual({ resumen: expect.stringContaining('más de') });
  const retiene = v(analizarPieza(construir({ C: 1000e-6 }), { ohmios: OHMS, referencia: MISMA }));
  expect(retiene.tipo).toBe('retiene');
  expect(medidaPieza({ uno: retiene })).toBeNull();
  expect(resultadoPieza({ uno: retiene })!.valor).toBeUndefined();
  const corto = v(analizarPieza(construir({ pieza: () => 0 }), { ohmios: OHMS, referencia: MISMA }));
  expect(corto.tipo).toBe('corto');
  expect(medidaPieza({ uno: corto })).toBeNull();
  // the transitional path is gone: Widget.svelte notes nothing through `completar`, and the result type has no references
  const raiz = path.join(AQUI, '..', 'src');
  const widget = readFileSync(path.join(raiz, 'componentes', 'clases40', 'tarjetas', 'Widget.svelte'), 'utf8');
  expect(widget).not.toContain("tarjeta.tipo === 'pieza'");
  expect(widget).toContain('completar={(r) => completarTarjeta(d.curso, tarjeta.id, r)}');
  const tipos = readFileSync(path.join(raiz, 'lib', 'clases40', 'tipos.ts'), 'utf8');
  const resultado = tipos.slice(tipos.indexOf('export interface ResultadoTarjeta'), tipos.indexOf('}', tipos.indexOf('export interface ResultadoTarjeta')));
  expect(resultado).not.toContain('referencias');
  expect(readFileSync(path.join(raiz, 'componentes', 'clases40', 'widgets', 'Pieza.svelte'), 'utf8')).toContain('{anotarMedida}');
});
