// 2.3 (fnirsi23): «Aprenda a usar el FNIRSI 2C53T» in Node (no browser):
//   - the aparato «fnirsi» of the widget «instrumento»: the card's signal and starting state, the variables of the
//     start, and what an author gets wrong;
//   - the lists it repeats are the simulated instrument's, and every exploration card of the seven lessons, started as
//     its view starts it, is not met at the start and is met by the keys of its «solucion» (tests/fnirsi23/logica-node.ts);
//   - the part «fnirsi» in the manifest, and its seven lessons through the lesson generator (--comprobar, nothing written).
//   EPA_SIN_SERVIDOR=1 PLAYWRIGHT_BROWSERS_PATH=/tmp/claude-0/pwb EPA_GRUPO=lecciones11 npx playwright test tests/lecciones11-fnirsi-unidad.spec.ts
import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APARATOS } from '../src/lib/leccion12/instrumento/aparatos.ts';
import { condicionInstrumento, widgetInstrumentoDe } from '../src/lib/leccion12/instrumento/widget.ts';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FUENTES = path.join(WEB, '..', 'contenido', 'lecciones11');
const LECCIONES = ['fnirsi-primer-contacto', 'fnirsi-flechas', 'fnirsi-paneles', 'fnirsi-pantalla', 'fnirsi-multimetro', 'fnirsi-generador', 'fnirsi-avanzado'];

function widget(x: Record<string, unknown>) {
  const errores: string[] = [];
  const w = widgetInstrumentoDe({ tipo: 'instrumento', aparato: 'fnirsi', ...x }, { e: (m) => errores.push(m) });
  return { w, errores };
}

test.describe('el aparato «fnirsi»', () => {
  test('está registrado, con su señal y su estado inicial', () => {
    expect(APARATOS.fnirsi?.nombre).toBe('FNIRSI 2C53T');
    const { w, errores } = widget({ senal: { ch1: 'generador', ch2: { pico: 1, f: 1000 }, dmm: { v: 4 } }, inicial: { modo: 'dmm', entrada: 1, ch2: { on: true, vDiv: 0.5 } } });
    expect(errores).toEqual([]);
    expect(w?.aparato).toBe('fnirsi');
    expect(w?.inicial).toMatchObject({ modo: 'dmm', entrada: 1 });
  });

  test('los errores del autor dicen qué falla', () => {
    expect(widget({ senal: {} }).errores.join(' ')).toContain('no dice qué hay en las sondas ni entre las puntas');
    expect(widget({ senal: { ch3: 1 } }).errores.join(' ')).toContain('clave desconocida (ch1, ch2, dmm)');
    expect(widget({ senal: { ch1: { pico: 1 } } }).errores.join(' ')).toContain('necesita su frecuencia');
    expect(widget({ senal: { ch1: { pico: 1, f: 60e6 } } }).errores.join(' ')).toContain('50 MHz');
    expect(widget({ senal: { dmm: { x: 1 } } }).errores.join(' ')).toContain('«widget.senal.dmm.x»');
    expect(widget({ senal: { ch1: 0 }, inicial: { modo: 'xy' } }).errores.join(' ')).toContain('osc, dmm o gen');
    expect(widget({ senal: { ch1: 0 }, inicial: { flechas: 3 } }).errores.join(' ')).toContain('0, 1 o 2');
    expect(widget({ senal: { ch1: 0 }, inicial: { disparo: { modo: 'rolling' } } }).errores.join(' ')).toContain('auto, normal o single');
    expect(widget({ senal: { ch1: 0 }, inicial: { gen: { forma: 'triangular' } } }).errores.join(' ')).toContain('«widget.inicial.gen.forma»');
    expect(widget({ senal: { dmm: { v: 1 } }, inicial: { entrada: 8 } }).errores.join(' ')).toContain('de 0 a 7');
    expect(widget({ senal: { ch1: 0 }, inicial: { ch1: { invertir: true } } }).errores.join(' ')).toContain('«widget.inicial.ch1.invertir»: clave desconocida');
  });

  test('las condiciones pasan a variables «inst:…»', () => {
    const { w } = widget({ senal: { ch1: 'generador' } });
    expect(condicionInstrumento({ instrumento: 'pantalla', valor: 'medidas' }, w!, false)).toEqual({ valor: 'inst:pantalla:medidas', min: 1 });
    expect(condicionInstrumento({ instrumento: 'medida', valor: 'ch1-amp' }, w!, false)).toEqual({ valor: 'inst:medida:ch1-amp', min: 1 });
    expect(condicionInstrumento({ instrumento: 'accion', valor: 'prm-larga' }, w!, false)).toEqual({ valor: 'inst:accion:prm-larga', min: 1 });
    expect(condicionInstrumento({ instrumento: 'sDiv', min: 1e-4 }, w!, false)).toEqual({ valor: 'inst:sDiv', min: 1e-4 });
    // (no inversion and no bandwidth limit on the 2C53T: there is nothing to ask for)
    expect(condicionInstrumento({ instrumento: 'marca', valor: 'ch1-inv' }, w!, false)).toContain('no es un valor de «marca»');
  });

  test('las variables del principio: el modo, los canales y la sonda', () => {
    const v = APARATOS.fnirsi!.variablesIniciales!({ modo: 'osc', ch1: { x10: false }, ch2: { on: true, ac: true } });
    expect(v['inst:modo:osc']).toBe(1);
    expect(v['inst:pantalla:normal']).toBe(1);
    expect(v['inst:flechas:escalas']).toBe(1);
    expect(v['inst:marca:ch1-on']).toBe(1);
    expect(v['inst:marca:ch1-x10']).toBe(0);
    expect(v['inst:marca:ch2-on']).toBe(1);
    expect(v['inst:marca:ch2-ac']).toBe(1);
    expect(v['inst:accion:menu']).toBe(0);
  });
});

test.describe('las lecciones en el FNIRSI simulado', () => {
  let r: {
    listas: Record<string, { aparato: unknown; logica: unknown }> & { primeras: string[] };
    lecciones: Record<string, { errores: string[]; alEmpezar: boolean; fallan: string[] }>;
    sinSolucion: string[];
    soluciones: number;
  };
  test.beforeAll(() => {
    const out = execFileSync(process.execPath, ['--no-warnings', '--import', './tests/laboratorio11/registrar.mjs', 'tests/fnirsi23/logica-node.ts'], { cwd: WEB, encoding: 'utf8', timeout: 120_000 });
    r = JSON.parse(out.trim().split('\n').at(-1)!);
  });

  test('las listas del aparato son las del instrumento simulado', () => {
    expect(r.listas.funciones!.aparato).toEqual(r.listas.funciones!.logica);
    expect(r.listas.medidas!.aparato).toEqual(r.listas.medidas!.logica);
    expect(r.listas.entradas!.aparato).toBe(r.listas.entradas!.logica);
    // (the entries are named after their first function: 0 Auto … 7 the A input; apéndice L, tabla L.4)
    expect(r.listas.primeras).toEqual(['auto', 'vdc', 'cont', 'ohm', 'cap', 'temp', 'idc', 'idc']);
    expect([...(r.listas.modos!.aparato as string[])].sort()).toEqual([...(r.listas.modos!.logica as string[])].sort());
  });

  test('cada exploración empieza sin cumplirse y su solución la cumple', () => {
    expect(r.sinSolucion).toEqual([]);
    expect(Object.keys(r.lecciones)).toHaveLength(r.soluciones);
    for (const [k, x] of Object.entries(r.lecciones)) {
      expect(x.errores, k).toEqual([]);
      expect(x.alEmpezar, `${k}: ya se cumple al empezar`).toBe(false);
      expect(x.fallan, k).toEqual([]);
    }
  });
});

test.describe('la parte «fnirsi»', () => {
  test('el manifiesto y sus siete lecciones', async () => {
    const { instrumentos11 } = await import('../scripts/instrumentos11.mjs');
    const ins = instrumentos11({ fuentes: FUENTES });
    expect(ins.errores).toEqual([]);
    const p = ins.partes();
    expect(p.fnirsi.tipo).toBe('instrumento');
    expect(p.fnirsi.titulo).toBe('Aprenda a usar el FNIRSI 2C53T');
    expect(p.fnirsi.secciones.map((s: { label: string }) => s.label)).toEqual(LECCIONES);
  });

  test('las siete lecciones pasan el generador', () => {
    test.setTimeout(900_000);
    for (const l of LECCIONES) {
      const out = execFileSync(process.execPath, ['scripts/lecciones11.mjs', '--comprobar', '--solo', `fnirsi/${l}`], { cwd: WEB, encoding: 'utf8', timeout: 300_000, stdio: ['ignore', 'pipe', 'pipe'] });
      expect(out, l).toContain('1 lecciones correctas');
    }
  });
});
