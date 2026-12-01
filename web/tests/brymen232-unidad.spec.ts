// 2.3.2 (brymen232): the owner's second log of his BM869s through the BU-86X, the afternoon of 30-11-2026, for what
// the first one left open (tests/brymen231/bm869s_dudas_2026-11-30.txt, a copy of Metalaria/fnirsi-2c53t-link,
// sessions/2026-11-30_brymen/bm869s_doubts.txt): block D DC volts alone and the triangle held (500 000 counts),
// block E the leads apart and touching in continuity, block F RANGE in temperature.
//   EPA_SIN_SERVIDOR=1 npx playwright test tests/brymen232-unidad.spec.ts
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodificar, paqueteValido, type LecturaReal } from '../src/lib/brymen-real/protocolo.ts';
import { inferirPosicion } from '../src/componentes/instrumentos/brymen/sigueReal.ts';
import { BM_POSICIONES } from '../src/componentes/instrumentos/motor/dmm.ts';

test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'no browser: once'));

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const REGISTRO = readFileSync(path.join(AQUI, 'brymen231', 'bm869s_dudas_2026-11-30.txt'), 'utf8');

/** Step id → its packets (24 bytes in hex after the time). */
function pasos(): Map<string, Uint8Array[]> {
  const salida = new Map<string, Uint8Array[]>();
  let actual: Uint8Array[] | null = null;
  for (const linea of REGISTRO.split('\n')) {
    const paso = /^step\s+\d+\/\d+\s+(\S+)\s/.exec(linea);
    if (paso) {
      actual = [];
      salida.set(paso[1]!, actual);
      continue;
    }
    const pq = /^\s+[\d.]+ s\s+((?:[0-9a-f]{2} ){23}[0-9a-f]{2})/.exec(linea);
    if (pq && actual) actual.push(Uint8Array.from(pq[1]!.split(' ').map((x) => parseInt(x, 16))));
  }
  return salida;
}

const PASOS = pasos();
const de = (id: string): LecturaReal[] => PASOS.get(id)!.map((p) => decodificar(p));
const donde = (l: LecturaReal) => {
  const x = inferirPosicion(l);
  return x ? `${BM_POSICIONES[x.pos]!.id}/${x.sub}` : null;
};

test('el registro: 16 pasos, 96 paquetes válidos', () => {
  expect(PASOS.size).toBe(16);
  const todos = [...PASOS.values()].flat();
  expect(todos).toHaveLength(96);
  for (const p of todos) expect(paqueteValido(p)).toBe(true);
});

test('500 000 cuentas (D04): seis dígitos en la principal, sin ningún bit que marque el modo', () => {
  const antes = de('D03').at(-1)!;
  const seis = de('D04');
  expect(antes.principal.decimales).toBe(4);
  for (const l of seis) {
    expect(l.principal.texto).toMatch(/^\d\.\d{5}$/);
    expect([l.principal.unidad, l.principal.dc, l.secundaria]).toEqual(['V', true, null]);
    expect(donde(l)).toBe('vdc/0');
  }
  // the packet the owner wrote down
  const p = Uint8Array.from('00 11 10 7c bf 7e fc da a1 00 00 00 00 00 00 00 86 86 86 86 ef 00 00 00'.split(' ').map((x) => parseInt(x, 16)));
  const l = decodificar(p);
  expect([l.principal.texto, l.principal.valor]).toEqual(['5.06921', 5.06921]);
  // only the display's cells differ from a 50 000-count packet of D03: bytes 3 to 8, and in byte 8 the V bit stays
  const a = PASOS.get('D03')!.at(-1)!;
  for (const k of [0, 1, 2, ...Array.from({ length: 15 }, (_, i) => i + 9)]) expect([k, p[k]]).toEqual([k, a[k]]);
  expect(p[8]! & 0x01).toBe(a[8]! & 0x01);
});

test('continuidad con las puntas al aire (E01 a E03): 0.L en Ω, OL, con la marca de continuidad', () => {
  for (const id of ['E01', 'E02', 'E03'])
    for (const l of de(id)) {
      expect([id, l.principal.texto, l.principal.unidad, l.principal.prefijo, l.principal.ol, l.continuidad]).toEqual([id, '0.L', 'Ω', '', true, true]);
      expect(donde(l)).toBe('ohm/1');
    }
});

test('RANGE en temperatura (F01 a F05): T1−T2, T1, T2, T1 T2 y otra vez T1−T2', () => {
  const modos = ['F01', 'F02', 'F03', 'F04', 'F05'].map((id) => [...new Set(de(id).map((l) => l.modoTemp))]);
  expect(modos).toEqual([[3], [0], [1], [2], [3]]);
  for (const id of ['F01', 'F02', 'F03', 'F04', 'F05']) for (const l of de(id)) expect(donde(l)).toBe('temp/0');
});
