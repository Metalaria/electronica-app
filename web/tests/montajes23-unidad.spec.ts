// 2.3 «montajes23» in Node, no browser: the twelve breadboard layouts of chapter 22's practices on the owner's ELEGOO
// board (componentes/protoboard/montajes.ts), the virtual guide's step checker on them, the checks of the real guide
// and their judgement of the real meter's readings.
//   - the board model: 830 points (630 strip holes and 4 rails of 50), the polarity printed on the owner's board seen
//     upright (left «+» at the edge, right «−» at the edge) and the strips' letters, a real turn of the board (a DIP
//     placed with patasDip has its notch towards row 1 and pin 1 in column e, as on the real board);
//   - plan ↔ netlist: each layout, built on the virtual board, gives its practice's netlist connectivity
//     (practicas/circuitos.ts): every element with its designator between the same nodes (a one-to-one map of nets),
//     once the netlist's modelling elements are merged or dropped, the elements a chip models found on its pins, and
//     every board part the netlist does not have listed with the book's reason; every piece in free holes, no two
//     leads in one hole, the board's netlist written without errors;
//   - the step checker (guia.ts evaluar) on each plan: the start board has nothing done, the target has everything
//     done, a reversed polar part asks to «Voltear», a leg in the wrong strip asks to move it;
//   - the checks before power: every one sound (no semiconductor decides it, a capacitance only where nothing else
//     joins the probes, a diode only where it is the one path), the expected ranges against hand-computed values;
//   - the meter: single packets of the Brymen built from the documented layout (the same builder as brymen13's tests:
//     no real capture of this meter exists) decoded and judged — right function, wrong function, OL, HOLD — and the
//     confirmation after three readings in a row, a moving probe not counting;
//   - the real guide's steps: the rails first, the chip after the checks it would spoil, the leads after the checks,
//     the readings after the leads;
//   - the export for the book (format epa-montaje-1).
//   EPA_SIN_SERVIDOR=1 npx playwright test tests/montajes23-unidad.spec.ts
import { test, expect } from '@playwright/test';
import { CIRCUITOS } from '../src/componentes/instrumentos/practicas/circuitos';
import { leerCircuito } from '../src/componentes/instrumentos/motor/circuito';
import { MONTAJES, MONTAJE, objetivoPractica, planPractica, hueco, nombreDeHueco, exportarMontaje, rielesUsados, clavesEquipos } from '../src/componentes/protoboard/montajes';
import { comprobacionesDe, comprobacionesRiel, esperado, juzgar, Confirmador, voltiosCC, type LecturaMedidor } from '../src/componentes/protoboard/comprobar-montaje';
import { pasosReales } from '../src/componentes/protoboard/guia-real';
import { agujeros, agujero, MODELOS_PLACA, signoRiel } from '../src/componentes/protoboard/placa';
import { patasDip } from '../src/componentes/protoboard/encapsulados';
import { conexiones, conductorEn, netlistProtoboard } from '../src/componentes/protoboard/conexiones';
import { motivoInvalida, motivoExtremo } from '../src/componentes/protoboard/edicion';
import { comprobar } from '../src/componentes/protoboard/comprobaciones';
import { evaluar } from '../src/componentes/protoboard/guia';
import { clavePin, type DocumentoProtoboard, type Pieza } from '../src/componentes/protoboard/tipos';
import { construirPaquete, decodificar, type Simulacion } from '../src/lib/brymen-real/protocolo';
import { netlistsBanda } from '../src/componentes/instrumentos/practicas/montaje-banda';

// ------------------------------------------------------------------ the board

test('la placa ELEGOO: 830 puntos, la polaridad impresa y las letras de un giro real', () => {
  const cfg = { placas: 1, columnas: 63, modelo: 'elegoo830' };
  const todos = agujeros(cfg);
  expect(todos.length).toBe(830);
  expect(todos.filter((a) => a.tipo === 'riel').length).toBe(200);
  expect(MODELOS_PLACA.elegoo830!.rielCol.length).toBe(50);
  expect(MODELOS_PLACA.elegoo830!.rielCol[0]).toBe(3);
  expect(MODELOS_PLACA.elegoo830!.rielCol.at(-1)).toBe(61);
  // upright: the left pair (bottom here) is + at the edge and − inside; the right pair (top here) + inside, − at the edge
  expect(signoRiel(cfg, 3)).toBe('+'); // y 17: left edge
  expect(signoRiel(cfg, 2)).toBe('−'); // y 16: left, inside
  expect(signoRiel(cfg, 1)).toBe('+'); // y 1: right, inside
  expect(signoRiel(cfg, 0)).toBe('−'); // y 0: right edge
  // the app's own board is untouched
  expect([0, 1, 2, 3].map((i) => signoRiel({}, i))).toEqual(['+', '−', '−', '+']);
  expect(agujero({ placas: 1, columnas: 63 }, 63, 0)).not.toBeNull();
  expect(agujero(cfg, 63, 0)).toBeNull();
  // names: «c10» is strip 10 of the a–e half, next to the left rails
  expect(agujero(cfg, ...hueco('c10'))!.fila).toBe('c');
  expect(agujero(cfg, ...hueco('f22'))!.fila).toBe('f');
  expect(agujero(cfg, ...hueco('c10'))!.nodo).toBe(agujero(cfg, ...hueco('e10'))!.nodo);
  expect(agujero(cfg, ...hueco('e10'))!.nodo).not.toBe(agujero(cfg, ...hueco('f10'))!.nodo);
  for (const n of ['a1', 'j63', 'L+@3', 'L−@61', 'R+@30', 'R−@57']) expect(nombreDeHueco(hueco(n))).toBe(n);
  // a DIP placed as the engine places it: pin 1 in column e, pin 8 in column f of the same row (notch towards row 1)
  const dip = patasDip(hueco('e22'), [1, 0], 8).map(nombreDeHueco);
  expect(dip).toEqual(['e22', 'e23', 'e24', 'e25', 'f25', 'f24', 'f23', 'f22']);
});

// ------------------------------------------------------------------ plan ↔ netlist

// (B: a behavioural source standing for a bench generator, practice 11's AM)
const PINES: Record<string, string[]> = { R: ['start', 'end'], C: ['start', 'end'], L: ['start', 'end'], D: ['start', 'end'], V: ['end', 'start'], B: ['end', 'start'], Q: ['collector', 'base', 'emitter'] };

class UF {
  p = new Map<string, string>();
  r(x: string): string {
    if (!this.p.has(x)) this.p.set(x, x);
    let y = x;
    while (this.p.get(y) !== y) y = this.p.get(y)!;
    this.p.set(x, y);
    return y;
  }
  u(a: string, b: string) {
    this.p.set(this.r(a), this.r(b));
  }
}

/** Net index of a pin or of a leg of a piece. */
function redDeLeg(doc: DocumentoProtoboard, con: ReturnType<typeof conexiones>, p: Pieza, i: number): number {
  const pin = p.patas[i];
  if (pin) {
    const r = con.redDePin.get(clavePin(p, pin));
    if (r != null) return r;
  }
  const c = conductorEn(doc, p.pos[i]![0], p.pos[i]![1]);
  return c != null ? (con.redDeConductor.get(c) ?? -1) : -1;
}

for (const m of MONTAJES) {
  test(`práctica ${m.n}: el montaje da la conectividad del netlist ${m.variante}`, () => {
    const doc = objetivoPractica(m.n);
    // every piece in free holes, every wire end in a hole or on a terminal, no lead in another's hole
    for (const p of doc.piezas) expect(motivoInvalida(doc, p), p.comp.nombre).toBeNull();
    for (const w of doc.cables) for (const q of [w.a, w.b]) expect(motivoExtremo(doc, q, new Set([w.id])), w.id).toBeNull();
    const con = conexiones(doc);
    expect(con.dobles).toEqual([]);
    expect(con.sueltas).toEqual([]);
    expect(con.extremosSueltos).toEqual([]);
    expect(netlistProtoboard(doc, con).errores).toEqual([]);
    // and nothing for the board's own checks to say (no two named nets joined, no loose leg, a chip's supply wired)
    expect(comprobar(doc, con).filter((o) => o.nivel === 'aviso' || o.nivel === 'error').map((o) => o.texto)).toEqual([]);

    // the netlist, reduced
    const c = leerCircuito(CIRCUITOS[m.variante]!);
    const eq = m.equivalencia;
    const uf = new UF();
    for (const [a, b] of eq.unir ?? []) uf.u(a.toLowerCase(), b.toLowerCase());
    const quitar = new Set([...(eq.quitar ?? []), ...(eq.chip?.modela ?? [])].map((x) => x.toUpperCase()));
    for (const q of quitar) expect(c.elementos.some((e) => e.nombre.toUpperCase() === q), `${q} existe en el netlist`).toBe(true);
    const nodoDe = new Map<string, number>();
    const redA = new Map<number, string>();
    const unir = (nodo: string, red: number, que: string) => {
      const k = uf.r(nodo.toLowerCase());
      expect(red, `${que}: en una red`).toBeGreaterThanOrEqual(0);
      const ya = nodoDe.get(k);
      if (ya != null) expect(red, `${que}: el nodo ${k} es una sola red`).toBe(ya);
      else nodoDe.set(k, red);
      const otro = redA.get(red);
      if (otro != null) expect(otro, `${que}: la red de ${k} no es la de otro nodo`).toBe(k);
      else redA.set(red, k);
    };
    const usadas = new Set<string>();
    for (const e of c.elementos) {
      if (quitar.has(e.nombre.toUpperCase())) continue;
      const tipo = e.tipo === 'V' ? 'V' : e.tipo;
      const pines = PINES[tipo];
      expect(pines, `${e.nombre}: tipo ${e.tipo}`).toBeTruthy();
      const nombre = eq.alias?.[e.nombre] ?? e.nombre;
      const p = doc.piezas.find((x) => x.comp.nombre.toUpperCase() === nombre.toUpperCase());
      expect(p, `${e.nombre} en la placa como ${nombre}`).toBeTruthy();
      usadas.add(p!.comp.nombre);
      e.terminales.forEach((t, i) => {
        const pin = pines![i]!;
        const k = p!.patas.indexOf(pin);
        expect(k, `${nombre}.${pin}`).toBeGreaterThanOrEqual(0);
        unir(t.nodo, redDeLeg(doc, con, p!, k), `${e.nombre}.${pin}`);
      });
    }
    if (eq.chip) {
      const p = doc.piezas.find((x) => x.comp.nombre === eq.chip!.pieza)!;
      usadas.add(p.comp.nombre);
      for (const [nodo, patas] of Object.entries(eq.chip.nodos)) for (const k of patas) unir(nodo, redDeLeg(doc, con, p, k), `${p.comp.nombre} patilla ${k + 1}`);
    }
    // every other part of the board is an extra with a reason, and every extra is on the board
    const sobran = doc.piezas.map((p) => p.comp.nombre).filter((x) => !usadas.has(x));
    expect(sobran.sort()).toEqual(Object.keys(eq.extras).sort());
    for (const r of Object.values(eq.extras)) expect(r.length).toBeGreaterThan(10);
    // the nets the plan names are the board's
    for (const p of m.piezas) {
      const pieza = doc.piezas.find((x) => x.comp.nombre === p.nombre)!;
      for (const [pin, red] of Object.entries(p.redes)) {
        const r = con.redDePin.get(clavePin(pieza, pin));
        expect(con.redes[r!]?.nombre, `${p.nombre}.${pin}`).toBe(red);
      }
    }
  });
}

// ------------------------------------------------------------------ the virtual guide's checker

test('el comprobador de pasos: nada hecho al empezar, todo al final, una pieza al revés o fuera de su tira', () => {
  for (const m of MONTAJES) {
    const plan = planPractica(m.n);
    expect(plan.pasos.some((p) => p.tipo === 'simular')).toBe(false);
    expect(plan.pasos.length).toBe(m.orden.length + clavesEquipos(m).length);
    expect(evaluar(plan, plan.inicio).actual).toBe(0);
    const fin = evaluar(plan, plan.objetivo);
    expect(fin.hechos.every(Boolean), `práctica ${m.n}`).toBe(true);
    expect(fin.error).toBeNull();
  }
  // practice 3: the diode the other way round, then R1 one strip off
  const plan = planPractica(3);
  const d = JSON.parse(JSON.stringify(plan.objetivo)) as DocumentoProtoboard;
  const d1 = d.piezas.find((p) => p.comp.nombre === 'D1')!;
  d1.pos.reverse();
  let e = evaluar(plan, d, conexiones(d), false, ['d1']);
  expect(e.error?.arreglo).toBe('voltear');
  expect(e.error?.texto).toContain('franja');
  const d2 = JSON.parse(JSON.stringify(plan.objetivo)) as DocumentoProtoboard;
  d2.piezas.find((p) => p.comp.nombre === 'R1')!.pos[1] = hueco('c13');
  e = evaluar(plan, d2, conexiones(d2), false, ['r1']);
  expect(e.error?.arreglo).toBe('mover');
  expect(e.error?.texto).toContain('la columna 14');
  // practice 8: the transistor the other way round
  const p8 = planPractica(8);
  const d3 = JSON.parse(JSON.stringify(p8.objetivo)) as DocumentoProtoboard;
  d3.piezas.find((p) => p.comp.nombre === 'Q1')!.pos.reverse();
  expect(evaluar(p8, d3, conexiones(d3), false, ['q1']).error?.arreglo).toBe('voltear');
});

// ------------------------------------------------------------------ checks before power

test('cada comprobación con el Brymen es válida en la placa de ese momento, con los valores esperados', () => {
  for (const m of MONTAJES) {
    for (const c of [...comprobacionesRiel(rielesUsados(m)), ...m.comprobaciones]) {
      const e = esperado(m, c);
      expect(e.valida, `práctica ${m.n}, ${c.id}`).toBe(true);
    }
  }
  const val = (n: number, id: string) => comprobacionesDe(n).find((x) => x.def.id === id)!.esp;
  // practice 1: R1 alone, R2 alone, R1 + R2 between the rails
  expect(val(1, 'r1').nominal).toBeCloseTo(10_000, 6);
  expect(val(1, 'r2').nominal).toBeCloseTo(4_700, 6);
  expect(val(1, 'serie').nominal).toBeCloseTo(14_700, 6);
  // 5 % parts and the meter's margin: 10 kΩ → [0,95·10 k·0,99 − 0,5; 1,05·10 k·1,01 + 0,5]
  expect(val(1, 'r1').min).toBeCloseTo(9_500 * 0.99 - 0.5, 6);
  expect(val(1, 'r1').max).toBeCloseTo(10_500 * 1.01 + 0.5, 6);
  // practice 7, before the 555: RA and RB alone; C1 alone (an electrolytic: ±20 %); no short between the rails
  expect(val(7, 'ra').nominal).toBeCloseTo(10_000, 6);
  expect(val(7, 'rb').nominal).toBeCloseTo(47_000, 6);
  expect(val(7, 'c1').nominal).toBeCloseTo(1e-6, 12);
  expect(val(7, 'c1').min).toBeCloseTo(0.8e-6 * 0.98, 12);
  expect(val(7, 'corto').olVale).toBe(true);
  // practice 4: RL with C1 across it reads RL
  expect(val(4, 'rl').nominal).toBeCloseTo(110, 6);
  // practice 12: the 100 µF electrolytic; practice 2: the 100 nF film (±10 %)
  expect(val(12, 'c1').max).toBeCloseTo(120e-6 * 1.02, 12);
  expect(val(2, 'c1').max).toBeCloseTo(110e-9 * 1.02, 14);
  // a check that a semiconductor would decide is refused: practice 8's RL measured with the LED and Q1 in place
  const m8 = MONTAJE.get(8)!;
  expect(esperado(m8, { id: 'x', tipo: 'resistencia', roja: 'c10', negra: 'L−@17', que: 'x', siFalla: '' }).valida).not.toBe(true);
  // a capacitance with another path across it is refused: practice 7's C1 once C3 and the bridges are in
  const m7 = MONTAJE.get(7)!;
  expect(esperado(m7, { id: 'x', tipo: 'capacidad', roja: 'b23', negra: 'L−@21', que: 'x', antesDe: 'U1', siFalla: '' }).valida).not.toBe(true);
});

// ------------------------------------------------------------------ the meter's readings

const lectura = (s: Simulacion, extra: Partial<LecturaMedidor> = {}): LecturaMedidor => {
  const l = decodificar(construirPaquete(s));
  return { pantalla: l.principal, diodo: l.diodo, continuidad: l.continuidad, hold: l.hold, fiable: true, ...extra };
};

test('el Brymen real: paquetes sueltos juzgados contra lo esperado y confirmados tras tres lecturas seguidas', () => {
  const r1 = val1();
  function val1() {
    return comprobacionesDe(1).find((x) => x.def.id === 'r1')!.esp;
  }
  // 9,987 kΩ in Ω: right
  expect(juzgar(r1, lectura({ principal: '9.987', unidad: 'kΩ', auto: true })).estado).toBe('ok');
  // 4,701 kΩ: the other resistor
  const mal = juzgar(r1, lectura({ principal: '4.701', unidad: 'kΩ' }));
  expect(mal.estado).toBe('mal');
  expect(mal.texto).toContain('se esperaba entre');
  // OL: not joined
  expect(juzgar(r1, lectura({ principal: '0L', unidad: 'MΩ' })).estado).toBe('mal');
  // volts: the wrong function
  const f = juzgar(r1, lectura({ principal: '2.8812', unidad: 'V', dc: true }));
  expect(f.estado).toBe('funcion');
  expect(f.texto).toContain('Ω');
  // HOLD
  expect(juzgar(r1, lectura({ principal: '9.987', unidad: 'kΩ', hold: true })).estado).toBe('hold');
  // no reading
  expect(juzgar(r1, null).estado).toBe('sin-lectura');
  // an open check: OL passes
  const corto = comprobacionesDe(7).find((x) => x.def.id === 'corto')!.esp;
  expect(juzgar(corto, lectura({ principal: '0L', unidad: 'MΩ' })).estado).toBe('ok');
  expect(juzgar(corto, lectura({ principal: '0.012', unidad: 'kΩ' })).estado).toBe('mal');
  // a continuity: 0,40 Ω (six cells: a point before the last digit would be the V annunciator, protocolo.ts)
  const riel = esperado(MONTAJE.get(1)!, comprobacionesRiel(['L+'])[0]!);
  expect(juzgar(riel, lectura({ principal: '000.40', unidad: 'Ω' })).estado).toBe('ok');
  expect(juzgar(riel, lectura({ principal: '0L', unidad: 'Ω' })).estado).toBe('mal');
  // a capacitance: 98,2 nF for 100 nF
  const c1 = comprobacionesDe(2).find((x) => x.def.id === 'c1')!.esp;
  expect(juzgar(c1, lectura({ principal: '098.20', unidad: 'nF' })).estado).toBe('ok');
  // a diode: 0,62 V in the diode function (the decoder's «diodo» flag), and 0,62 V in V⎓ is the wrong function
  const d1 = comprobacionesDe(3).find((x) => x.def.id === 'd1')!.esp;
  expect(juzgar(d1, lectura({ principal: '0.6214', unidad: 'V', dc: true }, { diodo: true })).estado).toBe('ok');
  expect(juzgar(d1, lectura({ principal: '0.6214', unidad: 'V', dc: true })).estado).toBe('funcion');
  expect(juzgar(d1, lectura({ principal: '0L', unidad: 'V' }, { diodo: true })).estado).toBe('mal');

  // confirmation: three readings in a row; the same packet twice counts once; a moving probe restarts the count
  const k = new Confirmador();
  const ok = juzgar(r1, lectura({ principal: '9.987', unidad: 'kΩ' }));
  const no = juzgar(r1, lectura({ principal: '0L', unidad: 'MΩ' }));
  expect(k.anotar(1, no)).toBeNull();
  expect(k.anotar(2, ok)).toBeNull();
  expect(k.anotar(2, ok)).toBeNull();
  expect(k.anotar(3, ok)).toBeNull();
  expect(k.anotar(4, ok)).toBe('ok');
  k.reiniciar();
  [1, 2, 3].forEach((i) => k.anotar(i, no));
  expect(k.decidido).toBe('mal');
  // after power: a DC voltage, refused in AC or in HOLD
  expect(voltiosCC(lectura({ principal: '2.9011', unidad: 'V', dc: true })).v).toBeCloseTo(2.9011, 6);
  expect(voltiosCC(lectura({ principal: '2.9011', unidad: 'V', ac: true })).v).toBeNull();
  expect(voltiosCC(lectura({ principal: '2.9011', unidad: 'V', dc: true, hold: true })).v).toBeNull();
});

// ------------------------------------------------------------------ the real guide

test('la guía real: los carriles primero, el chip después de sus comprobaciones, los cables de alimentación al final', () => {
  for (const m of MONTAJES) {
    const p = pasosReales(m.n);
    expect(p[0]!.tipo).toBe('inicio');
    expect(p.at(-1)!.tipo).toBe('fin');
    const tipos = p.map((x) => x.tipo);
    const rieles = rielesUsados(m);
    // the first checks are the rails, end to end
    expect(p.slice(1, 1 + rieles.length).every((x) => x.tipo === 'comprobacion' && x.riel)).toBe(true);
    // every check before the first lead, every reading after the last lead
    const primerCable = tipos.indexOf('alimentar');
    const ultimoCable = tipos.lastIndexOf('alimentar');
    p.forEach((x, i) => {
      if (x.tipo === 'comprobacion') expect(i, `${m.n} ${x.clave}`).toBeLessThan(primerCable);
      if (x.tipo === 'medida') expect(i).toBeGreaterThan(ultimoCable);
    });
    // a check with «antesDe» comes before that part
    for (const c of m.comprobaciones.filter((x) => x.antesDe)) expect(p.findIndex((x) => x.clave === `k:${c.id}`)).toBeLessThan(p.findIndex((x) => x.clave === c.antesDe));
    // every mounting step in the virtual guide's order
    expect(p.filter((x) => x.tipo === 'montar').map((x) => x.clave)).toEqual(m.orden);
    // the text names holes as printed
    for (const x of p) if (x.tipo === 'montar') expect(x.texto).toMatch(/[a-j]\d+|carril/);
  }
  // practice 7: the 555 with its notch towards row 1; practice 8: the transistor's flat face; the 74AC04
  const t7 = pasosReales(7).find((x) => x.clave === 'U1')!;
  expect(t7.texto).toContain('muesca hacia la fila 1');
  expect(t7.texto).toContain('e22–e25');
  const t8 = pasosReales(8).find((x) => x.clave === 'Q1')!;
  expect(t8.texto).toContain('cara plana mirando hacia la columna j');
  expect(t8.texto).toContain('emisor en b17');
  expect(pasosReales(10).find((x) => x.clave === 'U1')!.texto).toContain('74AC04');
  // a resistor with its colour code; the electrolytic's stripe; the transformer's warning
  expect(pasosReales(1).find((x) => x.clave === 'R1')!.texto).toContain('marrón, negro, naranja');
  expect(pasosReales(12).find((x) => x.clave === 'C1')!.texto).toContain('franja (−)');
  expect(pasosReales(4).some((x) => x.tipo === 'alimentar' && x.aviso?.includes('primario'))).toBe(true);
  // practice 8: the change of the control wire before the second reading
  const p8 = pasosReales(8);
  const cambio = p8.findIndex((x) => x.tipo === 'cambio');
  expect(cambio).toBeGreaterThan(0);
  expect(p8[cambio + 1]!.clave).toBe('m:vce5');
});

// ------------------------------------------------------------------ the band's netlists, the export

test('las redes de la banda en continua: la alimentación medida, el voltímetro de 10 MΩ, un punto de trabajo', () => {
  const { textos, partes } = netlistsBanda('p1', 'out', '0', 9, 9.4);
  expect(partes).toEqual(['R1', 'R2']);
  expect(textos.length).toBe(1 + 4 + 6);
  expect(textos[0]).toMatch(/^V1 a 0 DC 9\.400000e\+0$/m);
  expect(textos[0]).toContain('Rvm__ out 0 10000000');
  expect(textos[0]).toMatch(/^\.op$/m);
  // practice 8 with the base tied to the supply: the base source follows the measured supply too
  const p8 = netlistsBanda('p8_5', 'c', '0', 5, 4.9).textos[0]!;
  expect(p8).toMatch(/^VCC vcc 0 DC 4\.900000e\+0$/m);
  expect(p8).toMatch(/^VB ctl 0 DC 4\.900000e\+0$/m);
});

test('la exportación para el libro (epa-montaje-1)', () => {
  for (const m of MONTAJES) {
    const x = exportarMontaje(m.n);
    expect(x.formato).toBe('epa-montaje-1');
    expect(x.label).toBe(`prac-${m.n}`);
    expect(x.placa.filas).toBe(63);
    for (const p of x.piezas) for (const h of p.patas) expect(() => hueco(h)).not.toThrow();
    for (const w of x.cables) expect(['rojo', 'negro', 'amarillo', 'azul', 'verde']).toContain(w.color);
    expect(x.orden).toEqual([...m.orden, ...clavesEquipos(m)]);
  }
});
