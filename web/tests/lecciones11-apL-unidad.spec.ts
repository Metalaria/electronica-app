// 2.3 (lecciones23): the lessons of appendix L of book 4.2, «Tu Banco de Trabajo», in the «Taller e instrumentos»
// course, in Node (no browser, no server): the course path, each lesson published and up to date with its source, the
// numbers its models give against the book's, the two points left out on purpose (the FNIRSI's internal sampling rate
// and the trigger types, pending the owner's decision), the zones on the panel and the Brymen photo, the appendix's
// review quiz, and the lessons and data of the book's 4.2 corrections (25 samples and 25 levels per division).
// (In the browser, end to end: tests/lecciones11-recorrido.spec.ts with EPA_RECORRER='^apL/', and
// tests/lecciones11-apL-navegador.spec.ts.)
//   EPA_SIN_SERVIDOR=1 PLAYWRIGHT_BROWSERS_PATH=/tmp/claude-0/pwb npx playwright test tests/lecciones11-apL-unidad.spec.ts
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { generarLeccion, type ContextoLibro } from '../src/lib/leccion11/generar.ts';
import { compilarModelo, type Valores } from '../src/lib/leccion11/modelo.ts';
import { textoPlano } from '../src/lib/leccion11/texto.ts';
import type { Leccion11, Tarjeta } from '../src/lib/leccion11/tipos.ts';
import { CURSO, leccionesDeCurso, verificarCursos } from '../src/lib/aprendizaje/cursos.ts';
import type { Indice } from '../src/lib/tipos.ts';
// @ts-expect-error (a plain .mjs module of the scripts: no types)
import { cargarEsquemas11 } from '../scripts/esquemas11.mjs';
// @ts-expect-error (a plain .mjs module of the scripts: no types)
import { recursosLibro } from '../scripts/recursos11.mjs';

await cargarEsquemas11();

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const raiz = path.join(web, '..');
const libro = path.join(web, 'public', 'libro');
const FUENTES = path.join(raiz, 'contenido', 'lecciones11');
const J = <T = unknown>(f: string): T => JSON.parse(fs.readFileSync(f, 'utf8')) as T;
const INDICE = J<Indice>(path.join(libro, 'indice.json'));
const contexto: ContextoLibro = {
  bloques: (p) => {
    const f = path.join(libro, 'partes', `${p}.json`);
    return fs.existsSync(f) ? J<{ bloques: unknown[] }>(f).bloques : null;
  },
  // the figures by label and their sizes, as the generator script passes them (the «figura» widget)
  recursos: recursosLibro(libro, path.join(web, 'public')),
};

/** The sections of appendix L with a hand-made lesson: all but L.1, the index of where the book treats each measure. */
const CON_LECCION = ['sec-L.2', 'sec-L.3', 'sec-L.4', 'sec-L.5', 'sec-L.6', 'sec-L.7', 'sec-L.8'];
const publicada = (label: string) => J<Leccion11>(path.join(libro, 'lecciones11', 'apL', `${label}.json`));
const tarjeta = (l: Leccion11, id: string) => l.tarjetas.find((t) => t.id === id)!;
/** The model's values in the state a card shows (its fixed values over the model's own). */
const valores = (l: Leccion11, id: string, mas: Valores = {}) => compilarModelo(l.modelo).evaluar({ ...(tarjeta(l, id).fijar ?? {}), ...mas });
/** Every text of a lesson a reader can see, flat. */
function textos(l: Leccion11): string {
  // (the cards only: the section's own title, «Ancho de Banda, Muestreo y Tiempo de Subida», is the book's)
  const fuera: string[] = [];
  const recorrer = (x: unknown): void => {
    if (Array.isArray(x)) {
      if (x.every((y) => y && typeof y === 'object' && 't' in (y as object))) fuera.push(textoPlano(x as never));
      else x.forEach(recorrer);
    } else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) k === 'expr' || k === 'fuente' ? undefined : recorrer(v);
    else if (typeof x === 'string') fuera.push(x);
  };
  recorrer(l.tarjetas);
  return fuera.join('\n');
}

test.describe('apéndice L en «Taller e instrumentos»', () => {
  test('el curso acaba en el apéndice L, con sus ocho secciones como lecciones, en orden', () => {
    const taller = CURSO.get('taller')!;
    expect(taller.partes.at(-1)).toBe('apL');
    expect(INDICE.partes.apL!.titulo).toBe('Tu Banco de Trabajo');
    const ls = leccionesDeCurso(taller, INDICE).filter((s) => s.parte === 'apL');
    // (since the book 4.6 the appendix ends with the GUM section, sec-new-L-gum, a lesson of the course without a
    // hand-made lesson of its own)
    expect(ls.map((s) => s.label)).toEqual(['sec-L.1', ...CON_LECCION, 'sec-new-L-gum']);
    const v = verificarCursos(INDICE);
    expect(v.sinCurso).toEqual([]);
    expect(v.inexistentes).toEqual([]);
  });

  test('cada lección publicada está al día con su fuente y la del índice L.1 no existe (abre la clásica)', () => {
    const hechas = J<{ lecciones: Record<string, unknown> }>(path.join(libro, 'lecciones11', 'indice.json')).lecciones;
    for (const s of CON_LECCION) {
      const id = `apL/${s}`;
      const r = generarLeccion(parse(fs.readFileSync(path.join(FUENTES, `${id}.yaml`), 'utf8')), contexto, id);
      expect(r.errores, id).toEqual([]);
      expect(r.leccion, id).toEqual(publicada(s));
      expect(hechas[id], id).toBeTruthy();
    }
    expect(fs.existsSync(path.join(FUENTES, 'apL', 'sec-L.1.yaml'))).toBe(false);
    expect(hechas['apL/sec-L.1']).toBeUndefined();
  });

  test('el generador las da por buenas con el simulador (y no escribe nada)', () => {
    test.setTimeout(240_000);
    for (const s of CON_LECCION) {
      const r = spawnSync(process.execPath, ['scripts/lecciones11.mjs', '--comprobar', '--solo', `apL/${s}`], { cwd: web, encoding: 'utf8' });
      expect(r.status, `${s}: ${r.stdout}${r.stderr}`).toBe(0);
      expect(r.stdout).toContain('nada escrito');
    }
  });

  test('aprender haciendo: la mayoría de las tarjetas se hacen, con como mucho dos de opciones por lección', () => {
    for (const s of CON_LECCION) {
      const l = publicada(s);
      const preguntas = l.tarjetas.filter((t) => t.tipo !== 'resumen');
      const opciones = preguntas.filter((t) => (t as Tarjeta & { opciones?: unknown[] }).opciones?.length);
      expect(opciones.length, s).toBeLessThanOrEqual(2);
      const hechas = preguntas.filter((t) => t.actividad || (t as Tarjeta & { objetivo?: unknown }).objetivo);
      expect(hechas.length / preguntas.length, s).toBeGreaterThanOrEqual(0.7);
    }
  });

  test('no enseñan lo pendiente de decisión: ni la frecuencia de muestreo del aparato ni los tipos de disparo', () => {
    for (const s of CON_LECCION) {
      const t = textos(publicada(s));
      expect(t, s).not.toMatch(/muestreo|muestras por división|[kM]?S\/s/i);
      expect(t, s).not.toMatch(/ancho de pulso|anchura del pulso|\bSingle\b|\bNormal\b|\bÚnico\b|flanco de bajada/);
    }
  });

  test('las zonas del panel (figura 20.3) y de la foto del Brymen (figura 55.16) caben en la figura y se tocan', () => {
    const vista = new Map<string, [number, number]>();
    for (const p of ['cap21', 'cap53'])
      for (const b of (contexto.bloques(p) ?? []) as { t: string; label?: string; svg_vista?: number[]; img_tam?: number[] }[])
        if (b.t === 'figura' && b.label) vista.set(b.label, (b.svg_vista ? [b.svg_vista[2], b.svg_vista[3]] : b.img_tam) as [number, number]);
    let n = 0;
    for (const s of CON_LECCION)
      for (const t of publicada(s).tarjetas) {
        const w = t.widget as unknown as { tipo: string; fuente?: { src: string; vista?: number[] }; zonas?: { id: string; rects?: number[][] }[] } | undefined;
        if (w?.tipo !== 'figura' || !w.fuente) continue;
        // the published widget carries the figure's source and its own coordinate space (viewBox, or the photo's pixels)
        const [W, H] = w.fuente.vista ? [w.fuente.vista[2]!, w.fuente.vista[3]!] : vista.get(w.fuente.src === 'img/foto_autor_brymen.jpg' ? 'fig-53.9' : '')!;
        for (const z of w.zonas ?? []) {
          const [x, y, a, h] = z.rects![0]!;
          expect(x >= 0 && y >= 0 && x + a <= W && y + h <= H, `${s}/${t.id}/${z.id}`).toBe(true);
          // 24 px on a phone's 312 px figure, without zoom (tests/contenido14-zonas-unidad.spec.ts)
          expect((Math.min(a, h) * 312) / W, `${s}/${t.id}/${z.id}`).toBeGreaterThanOrEqual(24);
          n++;
        }
      }
    expect(n).toBeGreaterThan(40);
  });
});

test.describe('apéndice L: los números de los modelos son los del libro', () => {
  test('L.5: el límite del Brymen, su típica, el medio escalón y la banda del divisor de la práctica 1', () => {
    const l = publicada('sec-L.5');
    const v = valores(l, 'simule-limite');
    // (2.3, book 4.2 after brymen23: 0,02 % + 2 counts of 100 µV, the Brymen's manual)
    expect(v.L_l! * 1000).toBeCloseTo(0.776, 3); // ±0,78 mV
    expect(v.u_l! * 1000).toBeCloseTo(0.448, 3); // 0,45 mV
    const o = valores(l, 'simule-osciloscopio');
    expect(o.esc).toBeCloseTo(0.02, 9); // 500 mV/div ÷ 25
    expect(o.rel).toBeCloseTo(0.667, 3); // ±0,7 %
    const b = (R_1: number, R_2: number) => compilarModelo(l.modelo).evaluar({ R_1, R_2 }).V_out!;
    expect(b(10000, 4700)).toBeCloseTo(2.878, 3);
    expect(b(10500, 4465)).toBeCloseTo(2.685, 3);
    expect(b(9500, 4935)).toBeCloseTo(3.077, 3);
    // the bench card compares a real reading with the ±7 % band
    const banco = tarjeta(l, 'banco-banda').actividad as unknown as { esperado: string; tol: number; ficha: { n: number } };
    expect(banco.tol).toBe(0.07);
    expect(banco.ficha.n).toBe(25);
  });

  test('L.6: el factor de sonda equivocado da diez veces exactas; los dos en ×10, la cuadrada de 3 V', () => {
    const l = publicada('sec-L.6');
    expect(valores(l, 'prediga-factor').V_pp).toBeCloseTo(0.3, 9);
    const m = compilarModelo(l.modelo);
    expect(m.evaluar({ s_x: 10, a_x: 10 }).V_pp).toBe(3);
    expect(m.evaluar({ s_x: 1, a_x: 10 }).V_pp).toBe(30);
    const orden = tarjeta(l, 'ordene-teclas').actividad as unknown as { bien: string[]; orden: boolean };
    expect(orden).toMatchObject({ bien: ['menu', 'ch1', 'select', 'prm'], orden: true });
  });

  test('L.7: el punto medio del divisor de 1 MΩ leído con 1 MΩ y con 10 MΩ, y un nodo que no se deja cargar', () => {
    const l = publicada('sec-L.7');
    expect(valores(l, 'explore-conectar', { on: 1 }).V_l).toBeCloseTo(3.0, 6);
    expect(valores(l, 'simule-brymen').V_l).toBeCloseTo(4.286, 3);
    const m = compilarModelo(l.modelo);
    expect(m.evaluar({ R_d: 1000000 }).d_pct).toBeGreaterThan(25);
    expect(m.evaluar({ R_d: 10000 }).d_pct).toBeLessThan(1);
  });

  test('L.8: un flanco de 10 ns se ve de unos 12 ns en ×10 y de unos 60 ns en ×1', () => {
    const l = publicada('sec-L.8');
    expect(valores(l, 'simule-x10').t_o).toBeCloseTo(7e-9, 12);
    expect(valores(l, 'simule-x10').t_m! * 1e9).toBeCloseTo(12.2, 1);
    expect(valores(l, 'simule-x1').t_m! * 1e9).toBeCloseTo(59.6, 1);
    // three times faster than the 10 ns edge: 105 MHz or more
    const m = compilarModelo(l.modelo);
    expect(m.evaluar({ BW_a: 100000000 }).r_3).toBeLessThan(3);
    expect(m.evaluar({ BW_a: 105000000 }).r_3).toBeGreaterThanOrEqual(3);
  });
});

test.describe('apéndice L: repaso y enlaces', () => {
  test('el repaso del apéndice son las seis preguntas de su autoevaluación, con su cita en la sección', () => {
    const r = J<{ preguntas: { id: string; ref: string; cita: string; valor?: number }[] }>(path.join(libro, 'repaso', 'apL.json'));
    expect(r.preguntas.map((q) => q.id)).toEqual(['apL-01', 'apL-02', 'apL-03', 'apL-04', 'apL-05', 'apL-06']);
    const texto = JSON.stringify(contexto.bloques('apL')).replace(/<[^>]+>/g, '');
    for (const q of r.preguntas) expect(texto, q.id).toContain(q.cita.replace(/\(sección 48\.4\)/, '(sección 48.4)'));
    expect(r.preguntas.find((q) => q.id === 'apL-05')!.valor).toBe(3);
  });

  test('la página de los QR (docs/a) tiene los códigos de las secciones y los ejercicios del apéndice', () => {
    const pagina = fs.readFileSync(path.join(raiz, 'docs', 'a', 'index.html'), 'utf8');
    // (the page's table has the labels in lower case, as the app reads them: lib/etiquetas-libro.ts)
    for (const [l, c] of [['sec-l.1', 'S L.1'], ['sec-l.8', 'S L.8'], ['ej-l.1', 'E L.1'], ['ej-l.8', 'E L.8'], ['ejs-l', 'E L']]) expect(pagina, l).toContain(`"${l}":"${c}"`);
    const r = spawnSync(process.execPath, ['scripts/pagina-enlaces.mjs', '--comprobar'], { cwd: web, encoding: 'utf8' });
    expect(r.status, r.stdout + r.stderr).toBe(0);
  });
});

test.describe('libro 4.2: lo corregido del 2C53T, también en la app', () => {
  test('las lecciones de las secciones corregidas ya no dicen 1 000 puntos, 256 niveles ni «Enter»', () => {
    const ids = ['cap21/sec-21.1', 'cap21/sec-21.3', 'cap21/sec-21.4', 'cap21/sec-21.10', 'cap21/sec-21.17', 'cap21/sec-21.20', 'cap30/sec-30.4', 'cap34/sec-34.8', 'cap53/sec-53.22'];
    for (const id of ids) {
      const t = textos(J<Leccion11>(path.join(libro, 'lecciones11', `${id}.json`)));
      expect(t, id).not.toMatch(/1\s?000 puntos|83(,3)? kS\/s|256 niveles|tecla «Enter»|alterna el canal activo|31 mV/);
    }
    // the corrected numbers
    const l = J<Leccion11>(path.join(libro, 'lecciones11', 'cap21', 'sec-21.17.json'));
    expect(compilarModelo(l.modelo).evaluar({ v_div: 1 }).esc).toBeCloseTo(0.04, 9);
  });

  test('el ejercicio 55.14, el repaso y los datos de las figuras regeneradas siguen al libro', () => {
    const ej = J<{ items: Record<string, { respuestas: { valor: number }[] }> }>(path.join(libro, 'ejercicios.json')).items['ej-53.6']!;
    expect(ej.respuestas.map((r) => r.valor)).toEqual([25000, 12500000]);
    const rep = J<{ preguntas: { id: string; valor?: number; opciones?: string[]; correcta?: number }[] }>(path.join(libro, 'repaso', 'cap21.json')).preguntas;
    // (2.3 close-out: as the book's self-test, the time between the trace's samples, 40 µs at 1 ms/div)
    expect(rep.find((q) => q.id === 'cap21-17')!.valor).toBe(40);
    const q18 = rep.find((q) => q.id === 'cap21-18')!;
    expect(q18.opciones![q18.correcta!]).toContain('40 mV');
    const titulos = (n: string) => J<{ ejes: { titulo: string | null }[] }>(path.join(libro, 'datos', `${n}.json`)).ejes.map((e) => e.titulo).join(' | ');
    expect(titulos('21.36')).toContain('25,0 kS/s');
    expect(titulos('21.37')).toContain('escalón de 40 mV');
    expect(titulos('21.42')).toContain('5 µs/div');
    expect(titulos('21.43')).toContain('Muestreo: 25 por división');
    for (const n of ['21.36', '21.37', '21.42', '21.43']) expect(titulos(n), n).not.toMatch(/83,3|1 000 puntos|31 mV|20,8 MS/);
  });
});
