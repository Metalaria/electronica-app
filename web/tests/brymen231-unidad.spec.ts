// 2.3.1 (brymen231): the decoder against the first real packets of the owner's BM869s, taken through its BU-86X
// cable on 30-11-2026, function by function (tests/brymen231/bm869s_2026-11-30.txt, a copy of
// Metalaria/fnirsi-2c53t-link, sessions/2026-11-30_brymen/bm869s_functions.txt). The file holds three runs; the third
// takes all 75 steps of the guide, six packets each: block A every selector position with SELECT presses, block B the
// buttons on V⎓, block C the leads in Ω, continuity, diode and V⎓.
//   EPA_SIN_SERVIDOR=1 npx playwright test tests/brymen231-unidad.spec.ts
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodificar, paqueteValido, type LecturaReal } from '../src/lib/brymen-real/protocolo.ts';
import { noEnVivo, pantallaPara, porQueNo } from '../src/lib/brymen-real/lectura.ts';
import { inferirPosicion } from '../src/componentes/instrumentos/brymen/sigueReal.ts';
import { BM_POSICIONES } from '../src/componentes/instrumentos/motor/dmm.ts';

test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'no browser: once'));

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const REGISTRO = readFileSync(path.join(AQUI, 'brymen231', 'bm869s_2026-11-30.txt'), 'utf8');

interface Paso {
  id: string;
  texto: string;
  paquetes: Uint8Array[];
}

/** The runs of the log, each a list of steps with their packets (24 bytes in hex after the time). */
function ejecuciones(): Paso[][] {
  const salida: Paso[][] = [];
  for (const linea of REGISTRO.split('\n')) {
    if (linea.startsWith('bu86x ')) {
      salida.push([]);
      continue;
    }
    const paso = /^step\s+\d+\/\d+\s+(\S+)\s+(.*)$/.exec(linea);
    if (paso) {
      salida.at(-1)!.push({ id: paso[1]!, texto: paso[2]!, paquetes: [] });
      continue;
    }
    const pq = /^\s+[\d.]+ s\s+((?:[0-9a-f]{2} ){23}[0-9a-f]{2})/.exec(linea);
    if (pq) salida.at(-1)!.at(-1)!.paquetes.push(Uint8Array.from(pq[1]!.split(' ').map((x) => parseInt(x, 16))));
  }
  return salida;
}

const RUNS = ejecuciones();
const COMPLETA = RUNS[2]!;
const lecturas = (p: Paso): LecturaReal[] => p.paquetes.map((x) => decodificar(x));
const pasosCon = (f: (l: LecturaReal) => boolean) => COMPLETA.filter((p) => lecturas(p).every(f)).map((p) => p.id);
const pasosAlguno = (f: (l: LecturaReal) => boolean) => COMPLETA.filter((p) => lecturas(p).some(f)).map((p) => p.id);

test('el registro: tres ejecuciones, la tercera con los 75 pasos y 450 paquetes válidos', () => {
  expect(RUNS.map((r) => r.reduce((n, p) => n + p.paquetes.length, 0))).toEqual([18, 24, 450]);
  expect(COMPLETA).toHaveLength(75);
  for (const r of RUNS) for (const p of r) for (const x of p.paquetes) expect(paqueteValido(x)).toBe(true);
  // every packet decodes
  for (const r of RUNS) for (const p of r) expect(() => lecturas(p)).not.toThrow();
});

test('VFD, REC y CREST: cada bit en los pasos de su función y en ninguno más', () => {
  expect(pasosAlguno((l) => l.vfd)).toEqual(['A01', 'A02', 'A03']);
  expect(pasosCon((l) => l.vfd)).toEqual(['A01', 'A02', 'A03']);
  expect(pasosAlguno((l) => l.rec)).toEqual(['B14', 'B15', 'B16', 'B17']);
  expect(pasosCon((l) => l.rec)).toEqual(['B14', 'B15', 'B16', 'B17']);
  expect(pasosAlguno((l) => l.crest)).toEqual(['B19', 'B20', 'B21']);
  expect(pasosCon((l) => l.crest && (l.max || l.min))).toEqual(['B19', 'B20', 'B21']);
  // CREST: the secondary display blank
  expect(pasosCon((l) => l.crest && l.secundaria === null)).toEqual(['B19', 'B20', 'B21']);
});

test('REC en vivo y REC o CREST con un valor guardado: solo la lectura en vivo se puede usar', () => {
  const ultimo = (id: string) => lecturas(COMPLETA.find((p) => p.id === id)!).at(-1)!;
  // REC with MAX, MIN and AVG lit together: the live reading, usable
  for (const id of ['B14', 'B15']) {
    const l = ultimo(id);
    expect(l.rec && !l.max && !l.min && !l.media).toBe(true);
    expect(noEnVivo(l)).toBeNull();
    expect(pantallaPara(l, 'V')).not.toBeNull();
  }
  // REC on MAX (B16) and on MIN (B17), CREST on MAX and MIN: not the live reading
  for (const [id, palabra] of [['B16', 'máximo registrado'], ['B17', 'mínimo registrado'], ['B19', 'pico máximo'], ['B20', 'pico mínimo'], ['B21', 'pico máximo']] as const) {
    const l = ultimo(id);
    expect(noEnVivo(l), id).toContain(palabra);
    expect(pantallaPara(l, 'V'), id).toBeNull();
    expect(porQueNo(l, 'V'), id).toBe(noEnVivo(l));
  }
  // HOLD stays usable (the user froze it on purpose)
  expect(noEnVivo(ultimo('B12'))).toBeNull();
  expect(ultimo('B12').hold).toBe(true);
});

test('una secundaria que marca «0.L» es OL, como la principal (el primer paquete del paso A35)', () => {
  const a35 = COMPLETA.find((p) => p.id === 'A35')!;
  const l = decodificar(a35.paquetes[0]!);
  expect(l.secundaria?.texto).toBe('0.L');
  expect(l.secundaria?.ol).toBe(true);
  expect(l.secundaria?.valor).toBeNull();
  // the same packet as the owner wrote it down
  const p = Uint8Array.from('00 11 01 00 00 01 00 00 00 26 00 be 17 00 80 04 86 86 86 86 00 00 00 00'.split(' ').map((x) => parseInt(x, 16)));
  expect(decodificar(p).secundaria?.ol).toBe(true);
  // no other secondary display of the capture is OL
  const otros = COMPLETA.flatMap((x) => lecturas(x).map((y, k) => ({ id: x.id, k, ol: !!y.secundaria?.ol }))).filter((y) => y.ol);
  expect(otros).toEqual([{ id: 'A35', k: 0, ol: true }]);
});

test('temperatura: SELECT cambia °C y °F; RANGE recorre T1, T2, T1 T2 y T1−T2', () => {
  const modos = (id: string) => [...new Set(lecturas(COMPLETA.find((p) => p.id === id)!).map((l) => `${l.principal.unidad} ${l.modoTemp}`))];
  expect(['A22', 'A23', 'A24', 'A25', 'A26', 'A27'].map(modos)).toEqual([['°C 0'], ['°F 0'], ['°C 0'], ['°C 1'], ['°C 2'], ['°C 3']]);
  // outside temperature there is no mode
  expect(pasosAlguno((l) => l.modoTemp !== null)).toEqual(['A22', 'A23', 'A24', 'A25', 'A26', 'A27']);
});

test('la posición del selector: 42 de los 44 pasos del bloque A; los dos de dBm en mV∿ quedan marcados como dudosos', () => {
  const POS: [RegExp, string][] = [
    [/VFD/, 'vfd'],
    [/en mV=/, 'mvdc'],
    [/en mV~/, 'mvac'],
    [/en V~/, 'vac'],
    [/en V=/, 'vdc'],
    [/temperatura/, 'temp'],
    [/ohmios/, 'ohm'],
    [/capacidad/, 'cap'],
    [/en A mA/, 'amA'],
    [/en uA/, 'ua'],
  ];
  let actual = '';
  const fallos: string[] = [];
  let bien = 0;
  const bloqueA = COMPLETA.filter((p) => p.id.startsWith('A'));
  expect(bloqueA).toHaveLength(44);
  for (const p of bloqueA) {
    if (/Selector en/.test(p.texto)) actual = POS.find(([r]) => r.test(p.texto))![1];
    const x = inferirPosicion(lecturas(p).at(-1)!);
    if (x && BM_POSICIONES[x.pos]!.id === actual) bien++;
    else fallos.push(`${p.id}:${x ? BM_POSICIONES[x.pos]!.id : '-'}:${x?.dudosa ? 'dudosa' : 'segura'}`);
  }
  expect(bien).toBe(42);
  // (the mV∿ position started in dBm, and came back to it after three SELECT presses)
  expect(fallos).toEqual(['A18:vac:dudosa', 'A21:vac:dudosa']);
});
