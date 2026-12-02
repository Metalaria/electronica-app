// 2.4 (banco24, app24a): the logic of «Caracterizar el banco» without a browser: the generator's tables and the pulses
// computed through a response, the steps of a sweep and what «did not stay still» means, the sweep engine against a
// fake bench (what it checks, what stops it), the analyses of practices 5-10 (the junction with the author's Brymen
// readings, tests/banco24/union_*.json: only the Brymen's lines of his logs), the CSV layouts, the bench profile, the
// reference file shared with the book and the book's links pracM-N.
//   PLAYWRIGHT_BROWSERS_PATH=/tmp/claude-0/pwb EPA_GRUPO=banco24 EPA_SIN_SERVIDOR=1 npx playwright test tests/banco24-unidad.spec.ts
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { guardadas } from '../src/lib/fnirsi-real/ondas.ts';
import { decodificarMultimetro, type LecturaFnirsi } from '../src/lib/fnirsi-real/multimetro.ts';
import type { LecturaReal } from '../src/lib/brymen-real/protocolo.ts';
import {
  ANCHOS_PULSO,
  caidaTresDb,
  crestaCalculada,
  cuentaGuardada,
  formaTabla,
  tablasAmplitud,
  tablasContinua,
  tablasContinuaCuentas,
  tablasCresta,
  tablasTonos,
  voltiosDeCuenta,
} from '../src/lib/banco24/generador.ts';
import { resumirMedidor, resumirPasos, seMueve, textoMovidos, type Lectura, type PasoRegistrado } from '../src/lib/banco24/barrido.ts';
import {
  ajustarRecta,
  analizarAmplitud,
  analizarContinua,
  analizarSerie,
  analizarTonos,
  analizarUnion,
  compararPareja,
  encontrarEscalones,
  factorTemperatura,
  idaYVuelta,
  mediana,
  resistenciaConCarga,
} from '../src/lib/banco24/analisis.ts';
import { MotorBarrido, RegistradorPareja, comprobacionesPrevias, type DependenciasMotor, type EstadoFnirsiMotor, type Requisitos } from '../src/lib/banco24/motor.ts';
import { csvJunction, csvPairs, csvSteps, csvSweep } from '../src/lib/banco24/csv.ts';
import { corregirFnirsi, idPerfil, itemEscala, itemPerfilValido, itemRecta, itemRespuesta, rectaGenerador, type Perfil } from '../src/lib/banco24/perfil.ts';
import { celdaES, deLaPractica, fechaRef, numeroES, referenciaValida, textoCifra, type BancoReferencia } from '../src/lib/banco24/referencia.ts';
import { rBrymen, recta, rectaAutor, respuestaAutor, rSalida } from '../src/lib/banco24/parametros.ts';
import { leerCodigoCorto, normalizarEtiqueta, resolverCodigo, resolverEtiqueta } from '../src/lib/etiquetas-libro.ts';
import { ESQUEMAS } from '../src/lib/esquemas.ts';

test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'no browser: once'));

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const REF = JSON.parse(readFileSync(path.join(AQUI, '..', 'public', 'libro', 'banco-referencia.json'), 'utf8')) as BancoReferencia;
const num = (t: string) => Number(/[-+]?\d+(\.\d+)?/.exec(t)![0]);
const fila = (tabla: string, primera: string) => REF.tablas[tabla]!.filas.find((f) => f[0]!.startsWith(primera))!;

// ------------------------------------------------------------------ the reference file

test('the reference file copied from the book is valid and its practices point at existing figures and tables', () => {
  expect(referenciaValida(REF)).toBe(true);
  for (let n = 1; n <= 10; n++) {
    const d = deLaPractica(REF, `pracM-${n}`);
    expect(d, `pracM-${n}`).not.toBeNull();
    expect(d!.cifras.length + d!.tablas.length).toBe(d!.practica.cifras.length + d!.practica.tablas.length);
  }
  expect(numeroES('-0.73')).toBe('−0,73');
  expect(numeroES('12345.5')).toBe('12 345,5');
  expect(celdaES('1N4148 a 0.5006 V')).toBe('1N4148 a 0,5006 V');
  expect(celdaES('-1.02 %')).toBe('−1,02 %');
  expect(fechaRef('2026-12-02')).toBe('2-dic-2026');
  expect(fechaRef(null)).toBe('del manual');
  expect(textoCifra({ valor: '0.055', hasta: '0.067', unidad: '%', que: '', fecha: '2026-12-02' })).toBe('0,055 a 0,067\u00a0%');
});

test('the figures the calculations read come from the file: the line, the output resistance, the Brymen, the response', () => {
  const r = rectaAutor(REF)!;
  expect(r.pendiente).toBeCloseTo(num(REF.cifras['generador_mv_por_cuenta']!.valor) * 1e-3, 12);
  expect(r.desplazamiento).toBeCloseTo(num(REF.cifras['generador_desplazamiento']!.valor) * 1e-3, 12);
  expect(rSalida({}, REF)!.valor).toBe(num(REF.cifras['generador_r_salida']!.valor));
  expect(rBrymen(REF)!.valor).toBe(num(REF.cifras['brymen_entrada_dc']!.valor) * 1e6);
  const resp = respuestaAutor(REF)!;
  expect(resp.length).toBe(2 + 7);
  expect(resp[2]).toEqual([1000, 1 + num(fila('tonos', 'FNIRSI')[1]!) / 100]);
  // without the file nothing is invented
  expect(rectaAutor(null)).toBeNull();
  expect(recta({}, null)).toBeNull();
  expect(respuestaAutor(null)).toBeNull();
});

// ------------------------------------------------------------------ the tables

test('the tables: flat levels, sines of each part of the scale, pulses of one RMS and their crest factors, tones', () => {
  const dc = tablasContinuaCuentas(30, 61);
  expect(dc.length).toBe(61);
  expect(cuentaGuardada(dc[0]!.muestras[0]!, 30)).toBe(20);
  expect(cuentaGuardada(dc[60]!.muestras[0]!, 30)).toBe(cuentaGuardada(4094, 30));
  expect(dc.every((t) => new Set(t.muestras).size === 1)).toBe(true);
  const linea = rectaAutor(REF)!;
  const rango = tablasContinua(30, linea, { desde: 1.5, hasta: 2.2, puntos: 36, vuelta: true });
  expect(rango.length).toBe(71);
  expect(voltiosDeCuenta(cuentaGuardada(rango[0]!.muestras[0]!, 30), linea)).toBeCloseTo(1.5, 3);
  expect(voltiosDeCuenta(cuentaGuardada(rango[35]!.muestras[0]!, 30), linea)).toBeCloseTo(2.2, 3);
  expect(rango[70]).toEqual(rango[0]);
  expect(() => tablasContinua(30, linea, { hasta: 3.5 })).toThrow(/el generador va de/);
  const amp = tablasAmplitud(10, true).map((t) => formaTabla(guardadas(t.muestras, 30)).eficaz);
  expect(amp.length).toBe(19);
  for (let k = 0; k < 10; k++) expect(Math.abs(amp[k]! - (amp[9]! * (k + 1)) / 10)).toBeLessThan(1);
  const cr = tablasCresta().map((t) => formaTabla(guardadas(t.muestras, 30)));
  expect(cr.map((f) => +f.cresta.toFixed(2))).toEqual([1.41, 1, 2, 3, 4.36, 5.69, 7, 9.95, 1.41]);
  expect(Math.max(...cr.map((f) => f.eficaz)) / Math.min(...cr.map((f) => f.eficaz))).toBeLessThan(1.001);
  const tonos = tablasTonos().map((t) => formaTabla(t.muestras).eficaz);
  expect(tonos.length).toBe(8);
  expect(Math.max(...tonos) / Math.min(...tonos)).toBeLessThan(1.0002);
});

test('the pulses through the author response give his «calculado» row, and the response falls 3 dB near 3.9 kHz', () => {
  const r = respuestaAutor(REF)!;
  const calc = crestaCalculada(r, 50, 30).map((x) => +x.toFixed(2));
  const suyo = fila('pulsos_calculado', 'Calculado').slice(1).map(num);
  expect(calc).toEqual(suyo);
  expect(calc.length).toBe(ANCHOS_PULSO.length);
  const f3 = caidaTresDb(r)!;
  expect(f3).toBeGreaterThan(3850);
  expect(f3).toBeLessThan(3960);
});

// ------------------------------------------------------------------ the steps

const L = (t: number, valor: number | null, decimales = 4, extra: Partial<Lectura> = {}): Lectura => ({ t, valor, decimales, prefijo: '', texto: String(valor), frecuencia: null, ...extra });

test('what a step keeps and when a meter «did not stay still»', () => {
  const paso = { inicio: 10, fin: 16 };
  const quieto = [10.1, 11, 13.5, 14, 14.5, 15, 15.5, 15.9].map((t, i) => L(t, i < 2 ? 1.7 : 1.8 + (i % 2) * 0.0001));
  const r = resumirMedidor(quieto, paso, { inicio: 3.3, fin: 0.2 });
  expect(r.n).toBe(5);
  expect(r.quieto).toBe(true);
  expect(r.media).toBeCloseTo(1.80004, 6);
  // a lead without contact: a reading towards zero in the kept part, as the author saw
  const suelto = [...quieto.slice(0, 5), L(14.6, 1.31), ...quieto.slice(5)];
  expect(resumirMedidor(suelto, paso, { inicio: 3.3, fin: 0.2 }).quieto).toBe(false);
  // a meter still creeping: half a millivolt a second at 0.6 V
  expect(seMueve([0.6042, 0.6045, 0.6048, 0.6052], 1e-4)).toBe(true);
  expect(seMueve([0.6051, 0.6052, 0.6052], 1e-4)).toBe(false);
  // the last three only (the junction)
  expect(resumirMedidor(quieto, paso, { inicio: 3.3, fin: 0.2, ultimas: 3 }).media).toBeCloseTo((1.8 + 1.8001 + 1.8) / 3, 9);
  // a blank among numbers is not still either
  expect(resumirMedidor([...quieto, L(15.2, null)], paso, { inicio: 3.3, fin: 0.2 }).quieto).toBe(false);
});

// ------------------------------------------------------------------ the engine against a fake bench

function lecturaFnirsi(v: number, funcion: 'vdc' | 'vac' = 'vdc', extra: Partial<LecturaFnirsi> = {}): LecturaFnirsi {
  return {
    pantalla: { texto: v.toFixed(4), valor: +v.toFixed(4), unidad: 'V', prefijo: '', ac: funcion === 'vac', dc: funcion === 'vdc', ol: false, decimales: 4 },
    funcion,
    esperando: false,
    continuidad: false,
    fiable: true,
    motivo: '',
    hold: false,
    frecuencia: funcion === 'vac' ? 0 : null,
    tick: 0,
    menu: { entrada: 1, funcion: funcion === 'vdc' ? 1 : 2, variante: funcion === 'vdc' ? 1 : 2 },
    crudo: '',
    ...extra,
  };
}
function lecturaBrymen(v: number, ac = false): LecturaReal {
  return {
    principal: { texto: v.toFixed(4), valor: +v.toFixed(4), unidad: 'V', prefijo: '', ac, dc: !ac, ol: false, decimales: 4 },
    secundaria: null,
    auto: true,
    hold: false,
    rel: false,
    max: false,
    min: false,
    media: false,
    diodo: false,
    continuidad: false,
    bateriaBaja: false,
    vfd: false,
    rec: false,
    crest: false,
    modoTemp: null,
  };
}

/** A bench whose output is 0.8 mV a stored count; the FNIRSI frames every 166 ms, the Brymen every 200 ms. */
function banco(o: { sonando?: boolean; amplitud?: number; cambiaFuncionEn?: number; callaBrymenEn?: number } = {}) {
  let ahora = 1_000_000;
  let salida = 0;
  const escritas: number[][] = [];
  const d: DependenciasMotor = {
    async enviarOnda(m) {
      escritas.push(m);
      ahora += 120;
      const g = guardadas(m, Math.round((o.amplitud ?? 3) * 10));
      salida = (g.reduce((s, x) => s + x, 0) / g.length) * 0.8e-3;
      return { amplitud: o.amplitud ?? 3, forma: 17, sonando: o.sonando ?? true, entrada: 17 };
    },
    fnirsi: () => {
      const hora = ahora - (ahora % 166);
      const f = o.cambiaFuncionEn !== undefined && escritas.length >= o.cambiaFuncionEn ? 'vac' : 'vdc';
      return { hora, lectura: lecturaFnirsi(salida * 1.0006, f) };
    },
    brymen: () => {
      const hora = o.callaBrymenEn !== undefined && escritas.length >= o.callaBrymenEn ? 999_000 : ahora - (ahora % 200);
      return { hora, lectura: lecturaBrymen(salida) };
    },
    ahora: () => ahora,
    esperar: async (ms) => void (ahora += ms),
  };
  return { d, escritas };
}

const REQ: Requisitos = { fnirsi: 'vdc', brymen: 'vdc', amplitud: 3, frecuencia: null };

test('the engine writes each table, plays the first once, records both meters and the steps come out still', async () => {
  const { d, escritas } = banco();
  const tablas = tablasContinuaCuentas(30, 5);
  const m = new MotorBarrido(d, { tablas, permanencia: 6, ventana: { inicio: 3.3, fin: 0.2 }, requisitos: REQ, asentar: true });
  const pasos = await m.ejecutar();
  expect(m.progreso.fase).toBe('terminado');
  expect(escritas.length).toBe(6);
  expect(pasos.length).toBe(5);
  expect(m.amplitud).toBe(3);
  const r = resumirPasos(pasos, { inicio: 3.3, fin: 0.2 });
  expect(r.every((p) => p.valido)).toBe(true);
  expect(r.every((p) => p.fnirsi.n >= 12 && p.brymen.n >= 10)).toBe(true);
  const a = analizarContinua(r);
  expect(a.recta!.pendiente).toBeCloseTo(0.8e-3, 6);
  expect(a.porEscala[0]!.media).toBeCloseTo(0.06, 1);
  expect(csvSweep(r, pasos.map((p) => p.guardadas)).split('\n')[0]).toBe('step,table,low,high,mean,rms,stock_volts,stock_frames,second_volts,second_packets,moving');
});

test('the engine stops: generator not on «USB Wave», wrong amplitude, a meter that changes function or goes silent', async () => {
  const tablas = tablasContinuaCuentas(30, 3);
  const o = { tablas, permanencia: 6, ventana: { inicio: 3.3, fin: 0.2 }, requisitos: REQ, asentar: true };
  let m = new MotorBarrido(banco({ sonando: false }).d, o);
  await m.ejecutar();
  expect(m.progreso.fase).toBe('error');
  expect(m.progreso.mensaje).toMatch(/USB Wave/);
  m = new MotorBarrido(banco({ amplitud: 2 }).d, o);
  await m.ejecutar();
  expect(m.progreso.mensaje).toMatch(/2,0 V de amplitud/);
  m = new MotorBarrido(banco({ cambiaFuncionEn: 2 }).d, o);
  await m.ejecutar();
  expect(m.progreso.mensaje).toMatch(/cambiado de función/);
  m = new MotorBarrido(banco({ callaBrymenEn: 2 }).d, o);
  await m.ejecutar();
  expect(m.progreso.mensaje).toMatch(/Brymen ha dejado de enviar/);
  // cancelled: what was taken stays
  const b = banco();
  m = new MotorBarrido(b.d, o, (p) => p.paso === 2 && m.cancelar());
  const pasos = await m.ejecutar();
  expect(m.progreso.fase).toBe('cancelado');
  expect(pasos.length).toBe(2);
});

test('the record of the two meters writes nothing and stops when a required meter is silent', async () => {
  const { d, escritas } = banco();
  const r = new RegistradorPareja(d, { segundos: 20, fnirsi: 'vdc', brymen: 'vdc' });
  const l = await r.ejecutar();
  expect(escritas.length).toBe(0);
  expect(l.fnirsi.length).toBeGreaterThan(110);
  expect(l.brymen.length).toBeGreaterThan(90);
  const p = compararPareja(l.fnirsi, l.brymen);
  expect(p.fnirsi.ritmo!).toBeCloseTo(6, 0);
  const csv = csvPairs({ fnirsi: { lecturas: l.fnirsi, tipo: 'DC Voltage', unidad: 'V' }, brymen: { lecturas: l.brymen, tipo: 'V DC', unidad: 'V' } }).split('\n');
  expect(csv[0]).toBe('seconds,meter,kind,value,unit,si');
  expect(csv[1]).toMatch(/^\d+\.\d{3},(2C53T|second),(DC Voltage|V DC),\d+\.\d{4},V,/);
});

test('the checks before a sweep: Automatic refused (a real frame of 30-11), the generator unknown without patch 3, the Brymen', () => {
  // the owner's frame of 2026-11-30 (Automatic, measuring DC, the word of AC V): one frame, as the rules ask
  const informe = new Array<number>(64).fill(0);
  informe[0] = 0x90;
  informe[2] = 1;
  [0x5a, 0xa5, 0xce, 0xe7, 0xcb, 0x07, 0x0a, 0x00, 0x82, 0x00, 0x01, 0x27].forEach((b, k) => (informe[8 + k] = b));
  informe[20] = 0x0d;
  informe[21] = 1;
  const estado = 'e3060000000001011ea7c03f040001010100ab0c0000000000000000000000000000c07f0000c07f';
  for (let k = 0; k < 40; k++) informe[24 + k] = parseInt(estado.slice(2 * k, 2 * k + 2), 16);
  const auto = decodificarMultimetro(informe);
  const base: EstadoFnirsiMotor = { conectado: true, ondasAMedida: true, parche: 6, entradaUsb: 17, modo: 'multimetro', lectura: auto, generador: null };
  const b = { conectado: true, lectura: lecturaBrymen(1.5) };
  let c = comprobacionesPrevias(base, b, REQ);
  expect(c.find((x) => /Automático/.test(x.texto))?.ok).toBe(false);
  c = comprobacionesPrevias({ ...base, lectura: lecturaFnirsi(1.5) }, b, REQ);
  expect(c.filter((x) => x.ok === false)).toEqual([]);
  expect(c.find((x) => /USB Wave/.test(x.texto))?.ok).toBeNull();
  c = comprobacionesPrevias({ ...base, lectura: lecturaFnirsi(1.5), generador: { forma: 0, nombre: 'Senoidal', rotulo: 'Sine Wave', frecuencia: 50, ciclo: 50, amplitud: 3 } }, b, REQ);
  expect(c.find((x) => /USB Wave/.test(x.texto))?.ok).toBe(false);
  c = comprobacionesPrevias({ ...base, lectura: lecturaFnirsi(1.5), ondasAMedida: false, parche: 3 }, b, REQ);
  expect(c.find((x) => /parche 4/.test(x.texto))?.ok).toBe(false);
  c = comprobacionesPrevias({ ...base, lectura: lecturaFnirsi(1.5, 'vac') }, { conectado: true, lectura: lecturaBrymen(1.5, true) }, REQ);
  expect(c.filter((x) => x.ok === false).length).toBe(2);
  // a record of the meters asks nothing of the generator
  c = comprobacionesPrevias({ ...base, lectura: lecturaFnirsi(1.5), ondasAMedida: false, entradaUsb: 0 }, b, { ...REQ, generador: false });
  expect(c.every((x) => x.ok === true)).toBe(true);
});

// ------------------------------------------------------------------ practice 10: the junction, from the author's Brymen readings

interface Registro {
  pasos: { n: number; media: number; desde: number; brymen: [number, string][] }[];
}
function pasosDe(nombre: string): PasoRegistrado[] {
  const d = JSON.parse(readFileSync(path.join(AQUI, 'banco24', `union_${nombre}.json`), 'utf8')) as Registro;
  const t0 = d.pasos[0]!.desde;
  return d.pasos.map((p, i) => ({
    n: p.n,
    nombre: 'nivel plano',
    muestras: [],
    guardadas: Array(100).fill(p.media),
    inicio: p.desde - t0,
    fin: (d.pasos[i + 1]?.desde ?? p.desde + 3.5) - t0,
    lecturas: { fnirsi: [], brymen: p.brymen.map(([t, v]) => L(p.desde - t0 + t, Number(v), v.split('.')[1]!.length)) },
  }));
}
const VENTANA_UNION = { inicio: 0, fin: 0.05, ultimas: 3 };
function opcionesUnion() {
  return { r: num(REF.cifras['union_resistencia']!.valor), rSalida: rSalida({}, REF)!.valor, rMedidor: rBrymen(REF)!.valor, voltiosPorCuenta: rectaAutor(REF)!.pendiente };
}

test('the junction of each part gives the author figures: mV a decade, n, r, what is left, V at 100 µA, 1 mA and 2 mA', () => {
  const t = REF.tablas['uniones']!;
  // (the book's 4.3 file writes the unit in the header: «r (Ω)», «a 100 µA (V)»)
  const col = (c: string) => t.columnas.findIndex((x) => (c === 'r' ? x === c || x.startsWith('r (') : x.startsWith(c)));
  for (const [archivo, pieza] of [
    ['bd139', 'BD139'],
    ['1n4148', '1N4148'],
    ['led', 'LED'],
  ] as const) {
    const suya = t.filas.find((f) => f[0]!.includes(pieza))!;
    const a = analizarUnion(resumirPasos(pasosDe(archivo), VENTANA_UNION, ['brymen']), opcionesUnion());
    expect(a.ajuste, archivo).not.toBeNull();
    const j = a.ajuste!;
    expect(Math.abs(j.mvDecada - num(suya[col('mV')]!)), archivo).toBeLessThanOrEqual(0.06);
    expect(Math.abs(j.n25 - num(suya[col('n ')]!)), archivo).toBeLessThanOrEqual(0.006);
    expect(Math.abs(j.r - num(suya[col('r')]!)), archivo).toBeLessThanOrEqual(0.06);
    expect(Math.abs(j.resto * 1000 - num(suya[col('Queda')]!)), archivo).toBeLessThanOrEqual(0.006);
    for (const [k, c] of [
      [0, 'a 100'],
      [1, 'a 1 mA'],
      [2, 'a 2 mA'],
    ] as const) {
      const celda = suya[col(c)]!;
      if (/^\d/.test(celda)) expect(a.en[k]!.v!.toFixed(4), `${archivo} ${c}`).toBe(num(celda).toFixed(4));
      else expect(a.en[k]!.v, `${archivo} ${c}`).toBeNull();
    }
  }
});

test('the BC547B up and back: 60.5 and 60.7 mV a decade and 0.47 mV less coming down (the file), and what is refused', () => {
  const r = resumirPasos(pasosDe('bc547b_up_and_back'), VENTANA_UNION, ['brymen']);
  const sube = analizarUnion(r.slice(0, 100), opcionesUnion());
  const baja = analizarUnion(r.slice(99), { ...opcionesUnion(), desplazamiento: sube.desplazamiento });
  const t = REF.tablas['uniones_bc547b']!;
  const mv = t.columnas.findIndex((x) => x.startsWith('mV'));
  const subiendo = t.filas.find((f) => /subiendo/.test(f[0]!))!;
  const bajando = t.filas.find((f) => /bajando/.test(f[0]!))!;
  expect(Math.abs(sube.ajuste!.mvDecada - num(subiendo[mv]!))).toBeLessThanOrEqual(0.06);
  expect(Math.abs(baja.ajuste!.mvDecada - num(bajando[mv]!))).toBeLessThanOrEqual(0.06);
  const desde = sube.puntos.find((p) => p.i >= 20e-6)!.cuenta;
  const d = idaYVuelta(r, desde).map((x) => x.diferencia * 1000);
  // (the central one of the tables, as the author gives it)
  expect([...d].sort((x, y) => x - y)[d.length >> 1]!.toFixed(2)).toBe('-0.47');
  expect(mediana(d)!).toBeLessThan(0);
  expect(Math.min(...d).toFixed(2)).toBe('-0.97');
  expect(Math.max(...d).toFixed(2)).toBe('0.10');
  // a record that is not a junction (the generator's own line across a resistor) is refused by what the fit leaves
  const falso = resumirPasos(pasosDe('bd139'), VENTANA_UNION, ['brymen']).map((p) => ({ ...p, brymen: { ...p.brymen, media: p.cuenta * 0.0004 + (p.n % 2) * 0.01 } }));
  expect(analizarUnion(falso, opcionesUnion()).rechazo).toMatch(/no es el de una unión/);
  expect(factorTemperatura(5)).toBeCloseTo(1.017, 3);
});

// ------------------------------------------------------------------ the other analyses

test('ranges and hysteresis, amplitude, tones, the series and the staircase', () => {
  // a FNIRSI with four decimals +0.06 % below 1.95 V going up and above 1.78 V coming down, three decimals −0.03 % above
  const linea = rectaAutor(REF)!;
  const tablas = tablasContinua(30, linea, { desde: 1.5, hasta: 2.2, puntos: 36, vuelta: true });
  let escala = 4;
  const pasos: PasoRegistrado[] = tablas.map((t, i) => {
    const g = guardadas(t.muestras, 30);
    const v = g[0]! * 0.8e-3;
    if (escala === 4 && v > 1.95) escala = 3;
    if (escala === 3 && v < 1.78) escala = 4;
    const f = +(v * (escala === 4 ? 1.0006 : 0.9997)).toFixed(escala);
    return { n: i + 1, nombre: t.nombre, muestras: t.muestras, guardadas: g, inicio: 6 * i, fin: 6 * i + 6, lecturas: { fnirsi: [L(6 * i + 4, f, escala), L(6 * i + 5, f, escala)], brymen: [L(6 * i + 4, v), L(6 * i + 5, v)] } };
  });
  const a = analizarContinua(resumirPasos(pasos, { inicio: 3.3, fin: 0.2 }));
  expect(a.cambios.map((c) => `${c.de}>${c.a} ${c.sentido}`)).toEqual(['4>3 sube', '3>4 baja']);
  expect(a.cambios[0]!.primeraDespues).toBeGreaterThan(1.95);
  expect(a.cambios[1]!.primeraDespues).toBeLessThan(1.78);
  expect(a.porEscala.map((g) => g.decimales)).toEqual([4, 3]);
  expect(a.porEscala[0]!.media).toBeCloseTo(0.06, 1);
  expect(a.porEscala[1]!.media).toBeCloseTo(-0.03, 1);
  // amplitude: each meter against the table's RMS with its own reading of the largest sine
  const am = tablasAmplitud(10).map((t, i) => {
    const g = guardadas(t.muestras, 30);
    const e = formaTabla(g).eficaz * 0.8e-3;
    return { n: i + 1, nombre: t.nombre, muestras: t.muestras, guardadas: g, inicio: 20 * i, fin: 20 * i + 20, lecturas: { fnirsi: [L(20 * i + 16, e)], brymen: [L(20 * i + 16, e * (i === 0 ? 0.99 : 1))] } };
  });
  const aa = analizarAmplitud(resumirPasos(am, { inicio: 14.5, fin: 0.5 }));
  expect(aa.pasos[0]!.brymenPct!).toBeCloseTo(-1, 1);
  expect(aa.pasos[9]!.fnirsiPct!).toBeCloseTo(0, 6);
  // tones: the FNIRSI against the Brymen at each, and −3 dB
  const caida = [0.995, 0.963, 0.87, 0.697, 0.494, 0.209, 0.048, 0.995];
  const tn = tablasTonos().map((t, i) => ({ n: i + 1, nombre: t.nombre, muestras: t.muestras, guardadas: guardadas(t.muestras, 30), inicio: 8 * i, fin: 8 * i + 8, lecturas: { fnirsi: [L(8 * i + 6, 1.05 * caida[i]!)], brymen: [L(8 * i + 6, 1.05)] } }));
  const at = analizarTonos(resumirPasos(tn, { inicio: 5.3, fin: 0.2 }), [1, 2, 3, 4, 5, 7, 10, 1], 1000);
  expect(at.respuesta.length).toBe(7);
  expect(at.menosTresDb!).toBeGreaterThan(3800);
  expect(at.menosTresDb!).toBeLessThan(4000);
  // the series: each meter half, the ratio, the sum
  const se = tablasContinua(30, linea, { desde: 0.5, hasta: 2.9, puntos: 7 }).map((t, i) => {
    const g = guardadas(t.muestras, 30);
    const v = linea.pendiente * g[0]! + linea.desplazamiento;
    return { n: i + 1, nombre: t.nombre, muestras: t.muestras, guardadas: g, inicio: 6 * i, fin: 6 * i + 6, lecturas: { fnirsi: [L(6 * i + 4, (v / 2) * 1.01), L(6 * i + 5, (v / 2) * 0.99)], brymen: [L(6 * i + 4, v / 2)] } };
  });
  const sr = analizarSerie(resumirPasos(se, { inicio: 3.3, fin: 0.2 }), linea);
  expect(sr.every((p) => Math.abs(p.cociente! - 1) < 0.001 && Math.abs(p.suma!) < 0.1)).toBe(true);
  expect(sr[0]!.movimiento!).toBeCloseTo(2, 1);
  // a staircase with the 1-2 mV tail after each step, as the author saw: levels found, first 2 s and last 1.5 s out
  const f: Lectura[] = [];
  const b: Lectura[] = [];
  for (let k = 0; k < 5; k++)
    for (let t = 0; t < 8; t += 1 / 6) {
      const v = k * 0.3 + 0.3 + (t < 3 ? 0.002 * (1 - t / 3) : 0);
      f.push(L(8 * k + t, +(v * 1.0005).toFixed(4)));
      b.push(L(8 * k + t + 0.05, +v.toFixed(4)));
    }
  const es = encontrarEscalones(f, b);
  expect(es.length).toBe(5);
  expect(es.every((e) => Math.abs(e.diferencia! - 0.05) < 0.05)).toBe(true);
  expect(csvSteps(es).split('\n')[0]).toBe('from_s,to_s,unit,stock,stock_frames,second,second_packets,stock_decimals,moving');
  expect(csvJunction([{ n: 1, cuenta: 20, generador: 0.015, v: 0.0153, i: 1e-7 }]).split('\n')).toEqual(['table,volts,amperes,way', '20.00,0.0153,1e-7,up', '']);
  expect(resistenciaConCarga(2.5, 2.37, 1000)).toBeCloseTo(54.85, 2);
  expect(ajustarRecta([0, 1, 2], [1, 3, 5]).pendiente).toBe(2);
  expect(textoMovidos(resumirPasos(se, { inicio: 3.3, fin: 0.2 }))).toMatch(/no se quedó quieto/);
});

// ------------------------------------------------------------------ the bench profile

test('the profile: items valid, the profile wins over the author with its origin said, and the FNIRSI corrected', () => {
  const recta1 = itemRecta('FNIRSI 2C53T', 'pracM-8', 0.8013e-3, -0.5e-3, 61, Date.UTC(2026, 11, 2));
  const esc = itemEscala('FNIRSI 2C53T', 'pracM-7', 4, 0.058, 0.015, 0.108, 11, Date.UTC(2026, 11, 2));
  const resp = itemRespuesta('FNIRSI 2C53T', 'pracM-8', [[1000, 0.995], [2000, 0.963], [3000, 0.87]], Date.UTC(2026, 11, 2));
  for (const i of [recta1, esc, resp]) expect(itemPerfilValido(i)).toBe(true);
  expect(itemPerfilValido({ ...recta1, practica: 'prac-8' })).toBe(false);
  expect(itemPerfilValido({ ...recta1, valores: [NaN] })).toBe(false);
  const p: Perfil = { [idPerfil('fnirsi', 'recta-generador')]: recta1, [idPerfil('fnirsi', 'escala-vdc', 4)]: esc, [idPerfil('fnirsi', 'respuesta-vac')]: resp };
  const u = recta(p, REF)!;
  expect(u.dePerfil).toBe(true);
  expect(u.valor.pendiente).toBe(0.8013e-3);
  expect(u.origen).toMatch(/perfil de su banco \(práctica M\.8/);
  expect(recta({}, REF)!.origen).toMatch(/autor/);
  expect(rectaGenerador({}, { pendiente: 1, desplazamiento: 0 }).dePerfil).toBe(false);
  const c = corregirFnirsi(p, 1.5009, { ac: false, decimales: 4, frecuencia: null })!;
  expect(c.valor).toBeCloseTo(1.5009 / 1.00058, 9);
  expect(c.texto).toMatch(/perfil de su banco/);
  expect(corregirFnirsi(p, 4.97, { ac: false, decimales: 3, frecuencia: null })).toBeNull();
  expect(corregirFnirsi(p, 1.0, { ac: true, decimales: 4, frecuencia: 0 })).toBeNull();
  expect(corregirFnirsi(p, 1.0, { ac: true, decimales: 4, frecuencia: 2000 })!.valor).toBeCloseTo(1 / 0.963, 6);
  expect(ESQUEMAS['banco-perfil']).toBe(1);
});

// ------------------------------------------------------------------ the book's links

test('the book links pracM-1 … pracM-10 and the short code «P M.n», in the app and in the links page', () => {
  const refs = {};
  for (let n = 1; n <= 10; n++) {
    expect(normalizarEtiqueta(`pracM-${n}`)).toBe(`pracm-${n}`);
    const d = resolverEtiqueta(`pracM-${n}`, refs, {})!;
    expect(d).toMatchObject({ label: `pracM-${n}`, tipo: 'practica', num: `M.${n}`, ruta: `#/instrumentos/caracterizar/${n}`, codigo: `P M.${n}` });
    expect(resolverCodigo(leerCodigoCorto(`P M.${n}`)!, refs, {})!.ruta).toBe(`#/instrumentos/caracterizar/${n}`);
  }
  expect(resolverEtiqueta('pracM-11', refs, {})).toBeNull();
  expect(leerCodigoCorto('P M.11')).toBeNull();
  const pagina = readFileSync(path.join(AQUI, '..', '..', 'docs', 'a', 'index.html'), 'utf8');
  const datos = JSON.parse(/\/\*TABLA-INICIO\*\/(.*?)\/\*TABLA-FIN\*\//s.exec(pagina)![1]!) as { codigos: Record<string, string> };
  for (let n = 1; n <= 10; n++) expect(datos.codigos[`pracm-${n}`]).toBe(`P M.${n}`);
  expect(pagina).toContain('(fig|sec|ej|ejs|prac|pracm|tab|prob|cap|ap)');
});
