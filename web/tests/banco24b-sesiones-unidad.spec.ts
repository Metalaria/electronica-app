// 2.4 «banco24b» in Node: the files of the owner's tool opened in the app (lib/banco24/sesiones.ts), the gathering of
// record pairs (registros.svelte.ts) and the note on the FNIRSI's 0 Hz (lib/fnirsi-real/cero-hz.ts).
// The files are small ones built from single real lines of Metalaria/fnirsi-2c53t-link/sessions (frames of the
// FNIRSI's multimeter and packets of the Brymen, one line each, times changed where the test needs them) and a
// built oscilloscope record (no whole record of the FNIRSI is used).
//   EPA_SIN_SERVIDOR=1 npx playwright test tests/banco24b-sesiones-unidad.spec.ts
import { test, expect } from '@playwright/test';
import { leerFichero, leerTexto, pasosRegistrados } from '../src/lib/banco24/sesiones';
import { resumirPasos } from '../src/lib/banco24/barrido';
import { calcularRespuesta, emparejar, pasoBajo } from '../src/lib/banco24/respuesta';
import { ColectorRegistros } from '../src/lib/banco24/registros';
import { decodificarMultimetro } from '../src/lib/fnirsi-real/multimetro';
import { NOTA_CERO_HZ, notaCeroHz } from '../src/lib/fnirsi-real/cero-hz';
import { leerAjustes, type Traza } from '../src/lib/fnirsi-real/osciloscopio';
import { modulo, complejo, type Complejo } from '../src/lib/banco24/comun-b';
import { MULTIMETRO } from './fnirsi-real-datos';

// Single real lines (sessions/2026-12-02_sweep/dc.txt, 2026-12-01_rms, 2026-11-30_two_meters).
const DC_1 = ' 2941.572 s  1.5071 V       DC V       raw 5a a5 ce e7 8b 0a 0a 00 82 00 00 fd  state 4d070000000101ff007c6b46040001010100000000000000000000000000000050fcc03f66763c44';
const DC_2 = ' 2942.064 s  0.0152 V       DC V       raw 5a a5 e6 0b ca a7 0d 00 82 00 00 fd  state 14000000000101ff00001843040001010100000000000000000000000000000050fcc03f66763c44';
const B_1 = '             second    1.5055 V DC                          bm869s 00 11 10 a0 7d be 7c 7c 01 00 00 00 00 00 00 00 86 86 86 86 00 00 00 00';
const B_2 = '             second    0.0151 V DC                          bm869s 00 11 10 be bf a0 7c a0 01 00 00 00 00 00 00 00 86 86 86 86 00 00 00 00';
const SIERRA = ' 8366.015 s  0.8221 V 0Hz   AC V       raw 5a a5 e5 af ad 0d 0a 00 82 00 00 00  state 5e000000000102ff007400460400020101000000000000000000000000000000c3f56040c3f5e03f';
const SENO = ' 8053.700 s  1.0085 V 50Hz  AC V       raw 5a a5 ed eb eb cf 07 00 82 00 00 32  state e3060000000102ff00941d4604000201010032000000000000000000000000008716813f0020fc43';
const MA = '  959.596 s  5.038 mA       DC mA      raw 5a a5 c6 f7 8b ef 0f 01 01 00 01 11  state e3060000000608ff00709d45030001010b0000000000000000000000000000007d3fa1402fdd2040';
const AUTO = '    6.327 s  Auto           func 0x00  raw 5a a5 e4 2e 63 25 07 00 00 00 00 a8  state e3060000000000000000000000010000ff0000000000000000000000000000000000c07f0000c07f';
const BU86X = '    0.101 s  00 01 11 a0 bf 7c da a8 01 00 7c be bf be 04 00 86 86 86 86 00 00 00 00  1.0527 V AC | 50.00 Hz';

const conHora = (linea: string, s: number) => linea.replace(/^\s*[\d.]+ s/, ` ${s.toFixed(3)} s`);

test('un registro de `meter` con barrido: lecturas de los dos medidores, pasos y su resumen con el motor de app24a', () => {
  const lineas = [
    '             sweep     dc: 2 steps of 2 s; generator on USB Wave, 50 Hz, 3.0 V',
    '             sweep     step 1 of 2: flat; table 1225 to 1225, mean 1225.00, rms 0.00',
    ...[0, 0.17, 0.33, 0.5, 0.67, 0.83, 1.0].flatMap((d, k) => [conHora(DC_1, 100 + d), ...(k % 2 ? [] : [B_1])]),
    '             sweep     step 2 of 2: flat; table 20 to 20, mean 20.00, rms 0.00',
    ...[1.2, 1.37, 1.53, 1.7, 1.87, 2.03, 2.2].flatMap((d, k) => [conHora(DC_2, 100 + d), ...(k % 2 ? [] : [B_2])]),
    '# a comment',
  ];
  const f = leerTexto('dc.txt', lineas.join('\n'));
  expect(f.tipo).toBe('medidores');
  expect(f.barrido).toContain('dc: 2 steps');
  expect(f.lecturas!.fnirsi.length).toBe(14);
  expect(f.lecturas!.brymen.length).toBe(8);
  expect(f.lecturas!.fnirsi[0]).toMatchObject({ t: 100, valor: 1.5071, decimales: 4 });
  expect(f.lecturas!.brymen[0]!.valor).toBeCloseTo(1.5055, 9);
  expect(f.funciones).toEqual(['vdc']);
  expect(f.pasos!.map((p) => [p.n, p.nombre, p.media])).toEqual([[1, 'flat', 1225], [2, 'flat', 20]]);
  expect(f.saltadas).toBe(1);
  const r = resumirPasos(pasosRegistrados(f), { inicio: 0.1, fin: 0 });
  expect(r.map((x) => x.cuenta)).toEqual([1225, 20]);
  [[1.5071, 1.5055], [0.0152, 0.0151]].forEach(([f, b], k) => {
    expect(r[k]!.fnirsi.media!).toBeCloseTo(f!, 9);
    expect(r[k]!.brymen.media!).toBeCloseTo(b!, 9);
  });
  // an interrupted sweep is said so
  expect(leerTexto('x.txt', lineas.slice(0, 9).join('\n')).avisos[0]).toContain('anuncia 2 pasos y el registro tiene 1');
});

test('tramas reales de alterna, corriente y Automático; la nota de los 0 Hz', () => {
  const f = leerTexto('rms.txt', [SIERRA, SENO, MA, AUTO].join('\n'));
  const l = f.lecturas!.fnirsi;
  expect(l.map((x) => [x.valor, x.frecuencia])).toEqual([[0.8221, 0], [1.0085, 50], [0.005038, null], [null, null]]);
  // the note: AC volts with 0 Hz, and only then; the value is not touched
  const ev = (s: string) => Uint8Array.from(s.match(/../g)!.map((x) => parseInt(x, 16)));
  expect(notaCeroHz(decodificarMultimetro(ev(MULTIMETRO.acvCero!)))).toBe(NOTA_CERO_HZ);
  expect(notaCeroHz(decodificarMultimetro(ev(MULTIMETRO.acvMano!)))).toBeNull();
  expect(notaCeroHz(decodificarMultimetro(ev(MULTIMETRO.pila9V!)))).toBeNull();
  expect(NOTA_CERO_HZ).toContain('0,9473 V o menos');
  expect(NOTA_CERO_HZ).toContain('1,0085 V o más');
  expect(NOTA_CERO_HZ).toContain('no está medido');
});

test('un registro de bu86x.py y una tabla del generador', () => {
  const b = leerTexto('brymen_sine.txt', [BU86X, conHora(BU86X, 0.478)].join('\n'));
  expect(b.tipo).toBe('brymen');
  expect(b.lecturas!.brymen.map((x) => [x.t, x.valor])).toEqual([[0.101, 1.0527], [0.478, 1.0527]]);
  const tabla = Array.from({ length: 100 }, (_, i) => Math.floor((Math.round(2047 + 2047 * Math.sin((2 * Math.PI * i) / 100)) * 30) / 33) + 20);
  const t = leerFichero('table_sine.txt', new TextEncoder().encode(tabla.join('\n') + '\n'));
  expect(t.tipo).toBe('tabla');
  expect(t.tabla).toEqual(tabla);
  expect(leerTexto('otra.txt', 'hola\nmundo').tipo).toBe('desconocido');
});

/** A built `scope` record: the settings of 20 ms and 1 V per division, both channels on, and 1024 samples. */
function registroHex(canal: 0 | 1, volts: number[]): string {
  const c = new Array(56).fill(0);
  c[0] = 1;
  c[1] = 1;
  c[2] = 6;
  c[3] = 6;
  c[4] = 9;
  c[5] = 0xd2;
  c[20] = 3;
  c[45] = 19;
  const cero = canal === 0 ? 137 : 82;
  const m = [0, ...volts.map((v) => Math.round(cero + v * 25))];
  const hex = [...c, ...m].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `# built record\n${hex.match(/.{1,64}/g)!.join('\n')}\n`;
}

test('registros `scope` en hexadecimal: el canal y el reloj por el nombre, y la respuesta calculada con ellos', () => {
  const f0 = 2.2035;
  const T = 0.8e-3;
  const tonos = (h: (f: number) => Complejo) =>
    Array.from({ length: 1023 }, (_, i) => {
      let v = 1.2;
      [1, 3, 5, 7, 11, 15, 21].forEach((k, j) => {
        const z = h(k * f0);
        v += 0.3 * modulo(z) * Math.cos(2 * Math.PI * k * f0 * T * i + ([0, -165, -100, -175, -55, 60, 10][j]! * Math.PI) / 180 + Math.atan2(z.im, z.re));
      });
      return v;
    });
  const trazas = (h: (f: number) => Complejo) =>
    [0, 1, 2].flatMap((n) => [
      leerFichero(`scope_${String(2 * n).padStart(6, '0')}_ch1_t${1000 + 900 * n}.hex`, new TextEncoder().encode(registroHex(0, tonos(() => complejo(1))))).traza!,
      leerFichero(`scope_${String(2 * n + 1).padStart(6, '0')}_ch2_t${1001 + 900 * n}.hex`, new TextEncoder().encode(registroHex(1, tonos(h)))).traza!,
    ]);
  const ref = trazas(() => complejo(1));
  expect(ref[1]).toMatchObject({ canal: 1, tick: 1001, saturada: false });
  expect(ref[0]!.muestras.length).toBe(1023);
  expect(ref[0]!.ajustes.tiempoDiv).toBeCloseTo(0.02, 12);
  const r = calcularRespuesta(emparejar(trazas((f) => pasoBajo(f, 995.9, 104.95e-6))), emparejar(ref), f0);
  expect(r.pares).toBe(3);
  expect(Math.abs(r.tonos[0]!.ganancia - modulo(pasoBajo(f0, 995.9, 104.95e-6)))).toBeLessThan(0.015);
  // the same bytes as binary
  const bin = new Uint8Array(1080);
  bin[2] = 6;
  bin[3] = 6;
  bin[45] = 19;
  bin.fill(128, 56);
  const b = leerFichero('scope_000001_ch2_t5.bin', bin);
  expect(b.tipo).toBe('osciloscopio');
  expect(b.traza!.canal).toBe(1);
  expect(leerFichero('record.hex', new TextEncoder().encode(registroHex(0, Array(1023).fill(0)))).avisos[0]).toContain('se toma como CH1');
});

test('el colector junta parejas nuevas de los dos canales y avisa si no llegan', async () => {
  const ajustes = leerAjustes(Object.assign(new Array(56).fill(0), { 2: 6, 3: 6, 20: 3, 45: 19 }))!;
  const t = (canal: 0 | 1, tick: number): Traza => ({ canal, tick, secuencia: 0, ajustes, muestras: new Uint8Array(1023), saturada: false });
  let actual: [Traza | null, Traza | null] = [t(0, 1), t(1, 2)];
  let reloj = 0;
  const colector = new ColectorRegistros(() => actual, () => reloj);
  const promesa = colector.recoger(2);
  // (what was there before does not count)
  for (const tick of [100, 900, 1700]) {
    await new Promise((r) => setTimeout(r, 120));
    actual = [t(0, tick), t(1, tick + 2)];
  }
  const pares = await promesa;
  expect(pares.map((p) => [p.ch1.tick, p.ch2.tick])).toEqual([[100, 102], [900, 902]]);
  const otro = colector.recoger(3);
  reloj = 10_000;
  await expect(otro).rejects.toThrow('no envía registros de los dos canales');
});
