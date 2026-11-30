// 2.3 (brymen23): the lesson widget «instrumento» and the instrument parts, in Node (no browser):
//   - the generator side: widgetInstrumentoDe, condicionInstrumento (keys, values, «no» only in hints), cumpleAlEmpezar;
//   - the shell side: variablesDeFoto and variablesInstrumento;
//   - the Brymen: the card's signal (senalParaBrymen) and the drawn meter's state machine against its manual
//     (tests/brymen23/logica-node.ts, with the runes compiled);
//   - the part «brymen»: the manifest (scripts/instrumentos11.mjs), the course «Taller e instrumentos», the index merge
//     (lib/partes-extra.ts), and its eight lessons through the lesson generator (--comprobar, nothing written).
//   EPA_SIN_SERVIDOR=1 PLAYWRIGHT_BROWSERS_PATH=/tmp/claude-0/pwb EPA_GRUPO=lecciones11 npx playwright test tests/lecciones11-instrumento-unidad.spec.ts
import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APARATOS } from '../src/lib/leccion12/instrumento/aparatos.ts';
import { variablesDeFoto, variableInstrumento } from '../src/lib/leccion12/instrumento/tipos.ts';
import { condicionInstrumento, cumpleAlEmpezar, variablesInstrumento, widgetInstrumentoDe } from '../src/lib/leccion12/instrumento/widget.ts';
import { senalParaBrymen, type SenalBm } from '../src/lib/leccion12/instrumento/aparatos/brymen.ts';
import { CURSO, verificarCursos } from '../src/lib/aprendizaje/cursos.ts';
import { esParteExtra, mezclarPartes, PARTES_INSTRUMENTO } from '../src/lib/partes-extra.ts';
import type { Indice } from '../src/lib/tipos.ts';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FUENTES = path.join(WEB, '..', 'contenido', 'lecciones11');

function widget(x: Record<string, unknown>) {
  const errores: string[] = [];
  const w = widgetInstrumentoDe({ tipo: 'instrumento', ...x }, { e: (m) => errores.push(m) });
  return { w, errores };
}

test.describe('el widget «instrumento»', () => {
  test('un aparato que existe, su señal y su estado inicial', () => {
    const { w, errores } = widget({ aparato: 'brymen', senal: { v: 4 }, inicial: { posicion: 'off' } });
    expect(errores).toEqual([]);
    expect(w?.aparato).toBe('brymen');
    expect(w?.inicial).toEqual({ posicion: 'off' });
  });

  test('los errores del autor dicen qué falla', () => {
    expect(widget({ aparato: 'osciloscopio', senal: {} }).errores.join(' ')).toContain('no es un instrumento (brymen');
    expect(widget({ aparato: 'brymen', senal: { x: 1 } }).errores.join(' ')).toContain('clave desconocida (v, i, r, c, diodo, t1, t2)');
    expect(widget({ aparato: 'brymen', senal: {} }).errores.join(' ')).toContain('no dice qué hay entre las puntas');
    expect(widget({ aparato: 'brymen', senal: { v: { ac: 1 } } }).errores.join(' ')).toContain('necesita su frecuencia');
    expect(widget({ aparato: 'brymen', senal: { v: 1 }, inicial: { posicion: 'vdc', sub: 7 } }).errores.join(' ')).toContain('«widget.inicial.sub»');
    expect(widget({ aparato: 'brymen', senal: { v: 1 }, inicial: { posicion: 'vdc', diagnostico: 'C_Er' } }).errores.join(' ')).toContain('con «posicion: off»');
    expect(widget({ aparato: 'brymen', senal: { v: 1 }, mandos: [{ valor: 'x' }] }).errores.join(' ')).toContain('no lleva mandos');
  });

  test('las condiciones pasan a variables «inst:…», y «no» solo va en una pista', () => {
    const { w } = widget({ aparato: 'brymen', senal: { v: 4 } });
    expect(condicionInstrumento({ instrumento: 'posicion', valor: 'vdc', rotulo: 'x' }, w!, false)).toEqual({ valor: 'inst:posicion:vdc', min: 1 });
    expect(condicionInstrumento({ instrumento: 'lectura', min: 1, max: 2 }, w!, false)).toEqual({ valor: 'inst:lectura', min: 1, max: 2 });
    expect(condicionInstrumento({ instrumento: 'marca', valor: 'R', no: true }, w!, true)).toEqual({ valor: 'inst:marca:R', max: 0 });
    expect(condicionInstrumento({ instrumento: 'marca', valor: 'R', no: true }, w!, false)).toContain('solo va en el «cuando» de una pista');
    expect(condicionInstrumento({ instrumento: 'posicion', valor: 'nada' }, w!, false)).toContain('no es un valor de «posicion»');
    expect(condicionInstrumento({ instrumento: 'nada', valor: 'x' }, w!, false)).toContain('no es una clave del Brymen BM869s');
    expect(condicionInstrumento({ instrumento: 'lectura', valor: 'x' }, w!, false)).toContain('es un número');
  });

  test('un objetivo que ya se cumple al empezar es un error', () => {
    const { w } = widget({ aparato: 'brymen', senal: { v: 4 }, inicial: { posicion: 'vdc', sub: 1 } });
    expect(cumpleAlEmpezar(w!, [{ valor: 'inst:posicion:vdc', min: 1 }, { valor: 'inst:secundaria:vac', min: 1 }])).toBe(true);
    expect(cumpleAlEmpezar(w!, [{ valor: 'inst:posicion:vdc', min: 1 }, { valor: 'inst:accion:girar', min: 1 }])).toBe(false);
    expect(cumpleAlEmpezar(w!, [{ valor: 'inst:posicion:ohm', min: 1 }])).toBe(false);
  });

  test('las variables de una foto y las del estado de la tarjeta', () => {
    const a = APARATOS.brymen!;
    const v = variablesDeFoto(a, { opciones: { posicion: 'ohm' }, marcas: { marca: ['OL'] }, acciones: { select: 2 }, numeros: { lectura: null } });
    expect(v[variableInstrumento('posicion', 'ohm')]).toBe(1);
    expect(v[variableInstrumento('posicion', 'vdc')]).toBe(0);
    expect(v[variableInstrumento('marca', 'OL')]).toBe(1);
    expect(v[variableInstrumento('accion', 'select')]).toBe(1);
    expect(v[variableInstrumento('accion', 'range')]).toBe(0);
    expect(Number.isNaN(v[variableInstrumento('lectura')]!)).toBe(true);
    expect(variablesInstrumento({ zona: null, niveles: {}, logica: null, pulsos: 0, tramo: 0, instrumento: { 'inst:x': 1, otra: 2 } })).toEqual({ 'inst:x': 1 });
  });
});

test.describe('el Brymen de la lección', () => {
  const vacia: SenalBm = { v: null, i: null, r: null, c: null, diodo: null, t1: null, t2: null };
  test('la señal según lo que es el aparato en cada momento', () => {
    expect(senalParaBrymen({ ...vacia, r: Infinity }, { tipo: 'ohmimetro', voc: 1.15, rs: 3000 })).toMatchObject({ v: 1.15, i: 0 });
    const r = senalParaBrymen({ ...vacia, r: 1000 }, { tipo: 'ohmimetro', voc: 1.15, rs: 3000 });
    expect((r.v as number) / -(r.i as number)).toBeCloseTo(1000, 6);
    expect(senalParaBrymen({ ...vacia, i: { dc: 0.012, ac: 0, f: 0, forma: 'seno', ciclo: 0.5, caida: null } }, { tipo: 'amperimetro', r: 3.3 }).i).toBe(0.012);
    const d = senalParaBrymen({ ...vacia, diodo: 0.6 }, { tipo: 'ohmimetro', voc: 2.9, rs: 7600 });
    expect(d.v).toBe(0.6);
    const s = senalParaBrymen({ ...vacia, v: { dc: 5, ac: 0, f: 0, forma: 'seno', ciclo: 0.5, caida: { a: 3.1, ms: 12 } } }, { tipo: 'voltimetro', r: 10e6, c: 60e-12, mv: false });
    expect(Math.min(...(s.v as { y: Float64Array }).y)).toBeCloseTo(3.1, 6);
  });

  test('la máquina de estados frente al manual', () => {
    const out = execFileSync(process.execPath, ['--no-warnings', '--import', './tests/laboratorio11/registrar.mjs', 'tests/brymen23/logica-node.ts'], { cwd: WEB, encoding: 'utf8', timeout: 120_000 });
    const r = JSON.parse(out.trim().split('\n').at(-1)!);
    // dBm: the manual's 20 references, 4 … 1200 Ω, 600 Ω to start
    expect(r.dbm).toEqual({ n: 20, primera: 4, ultima: 1200, tiene20: false, inicial: 600 });
    // 4–20 mA: the % on the secondary with the DC mA reading, mA jack only, no SELECT step
    expect(r.lazo.conMA.ids).toEqual(['idc', 'lazo']);
    expect(r.lazo.conMA.subs).toBe(4);
    expect(r.lazo.conMA.sec).toBeCloseTo(50, 0);
    expect(r.lazo.conA).toBeNull();
    // temperature: T1, T2, T1 + T2, T1 − T2 + T2; SELECT to °F
    expect(r.temp.modos.map((x: { marca: string }) => x.marca)).toEqual(['T1', 'T2', 'T1 T2', 'T1−T2']);
    expect(r.temp.modos[0].s).toBeNull();
    expect(r.temp.modos[2].s).toBeCloseTo(25, 0);
    expect(r.temp.modos[3].p).toBeCloseTo(35, 0);
    expect(r.temp.modos[3].s).toBeCloseTo(25, 0);
    expect(r.temp.fahrenheit).toBe(true);
    expect(r.temp.unidad).toBe('°F');
    // REC: R + MAX MIN AVG, then MAX → MIN → AVG → MAX; the long press exits
    expect(r.rec.vistas).toEqual([['R', 'MAX', 'MIN', 'AVG'], ['R', 'MAX'], ['R', 'MIN'], ['R', 'AVG'], ['R', 'MAX']]);
    expect(r.rec.fuera).toBe(false);
    // CREST: C + MAX, then MIN; the dip caught; nothing in Ω
    expect(r.crest.max.marcas).toEqual(['C', 'MAX']);
    expect(r.crest.max.v).toBeCloseTo(5, 1);
    expect(r.crest.min.marcas).toEqual(['C', 'MIN']);
    expect(r.crest.min.v).toBeCloseTo(3.1, 1);
    expect(r.crest.enOhm).toBeNull();
    // 2.3.1: the secondary display goes blank in CREST (the owner's capture of 30-11)
    expect(r.crestSecundaria).toEqual({ antes: true, durante: null });
    // RANGE: AUTO goes off, no «MANU»
    expect(r.range).toEqual({ antes: true, despues: false, manu: false });
    // SELECT held at power-on: no auto power-off; otherwise it sleeps and a short press only wakes it
    expect(r.apo.conSelect).toEqual({ apoInhibido: true, dormido: false });
    expect(r.apo.dormido).toBe(true);
    expect(r.apo.despierto).toBe(true);
    expect(r.apo.sub).toBe(0);
    expect(r.apo.acciones).toMatchObject({ 'encender-select': 1, apo: 1, despertar: 1 });
    // RANGE held at power-on: no beeper, not even the continuity buzzer
    expect(r.pitido).toEqual({ inhibido: true, suena: false });
    // the backlight goes off by itself after about 32 s (the owner's 2014 edition)
    expect(r.luz).toEqual({ encendida: true, despues: false, ms: 32_000 });
    // power-up: the dBm reference for a second, then the reading; C_Er; InEr with its beep
    expect(r.encendido.aviso).toBe('600');
    expect(r.encendido.funcion).toBe('dbm');
    expect(r.encendido.dbm).toBeCloseTo(0, 1);
    expect(r.encendido.cer).toBe('C_Er');
    expect(r.encendido.iner).toBe('InEr');
    expect(r.encendido.beepJack).toBe(true);
    // the lesson's variables of a meter on V⎓
    expect(r.variables).toMatchObject({ posicion: 1, funcion: 1, auto: 1, encendido: 1 });
    expect(r.variables.lectura).toBeCloseTo(4, 2);
  });
});

test.describe('la parte «brymen»', () => {
  test('el curso «Taller e instrumentos» la pone tras el capítulo 53, y la verificación de cursos no la busca en el libro', () => {
    const t = CURSO.get('taller')!;
    expect(t.partes.indexOf('brymen')).toBe(t.partes.indexOf('cap53') + 1);
    expect(t.partes.indexOf('fnirsi')).toBe(t.partes.indexOf('brymen') + 1);
    expect(t.partes.at(-1)).toBe('apL');
    const indice = { edicion: '', tomos: [], partes: { cap53: { tipo: 'capitulo', titulo: 'x', secciones: [] } }, bloques: [] } as unknown as Indice;
    const v = verificarCursos(indice);
    for (const p of PARTES_INSTRUMENTO) expect(v.inexistentes).not.toContain(p);
  });

  test('el índice mezcla la parte con su tipo «instrumento»', () => {
    const indice = { edicion: '', tomos: [], partes: {}, bloques: [] } as unknown as Indice;
    const m = mezclarPartes(indice, { brymen: { tipo: 'instrumento', titulo: 'Aprenda a usar el Brymen BM869s', secciones: [{ num: null, label: 'brymen-selector', titulo: 'x' }] } as never, 'consola-snes': { tipo: 'consola', titulo: 'SNES', secciones: [] } as never });
    expect(m.partes.brymen?.tipo).toBe('instrumento');
    expect(m.partes['consola-snes']?.tipo).toBe('consola');
    expect(esParteExtra(m.partes.brymen)).toBe(true);
  });

  test('el manifiesto y sus ocho lecciones', async () => {
    const { instrumentos11 } = await import('../scripts/instrumentos11.mjs');
    const ins = instrumentos11({ fuentes: FUENTES });
    expect(ins.errores).toEqual([]);
    const p = ins.partes();
    expect(p.brymen.tipo).toBe('instrumento');
    expect(p.brymen.titulo).toBe('Aprenda a usar el Brymen BM869s');
    expect(p.brymen.secciones.map((s: { label: string }) => s.label)).toEqual([
      'brymen-primer-contacto',
      'brymen-selector',
      'brymen-select',
      'brymen-botones',
      'brymen-pantalla',
      'brymen-registro',
      'brymen-especiales',
      'brymen-trampas',
    ]);
    expect(ins.bloques('brymen')?.every((b: { t: string }) => b.t === 'h2')).toBe(true);
  });

  test('las ocho lecciones pasan el generador', () => {
    test.setTimeout(600_000);
    for (const l of ['brymen-primer-contacto', 'brymen-selector', 'brymen-select', 'brymen-botones', 'brymen-pantalla', 'brymen-registro', 'brymen-especiales', 'brymen-trampas']) {
      const out = execFileSync(process.execPath, ['scripts/lecciones11.mjs', '--comprobar', '--solo', `brymen/${l}`], { cwd: WEB, encoding: 'utf8', timeout: 300_000, stdio: ['ignore', 'pipe', 'pipe'] });
      expect(out, l).toContain('1 lecciones correctas');
    }
  });
});
