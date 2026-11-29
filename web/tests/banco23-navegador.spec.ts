// 2.3 «banco23» in the browser: the band of the tolerances with the real instruments, through the fake links
// (lib/brymen-real/transporte.ts, lib/fnirsi-real/transporte.ts) and single frames:
//   - practice 1 with the Brymen: «Calcular la banda», a reading inside, one outside that a wider tolerance would
//     explain (the cause links to section 2.3), one that nothing the app checks explains, the band «de otro montaje»
//     after the next step, and «Capturar para el libro» as a file of format 2;
//   - practice 2 with the FNIRSI: one synthetic record built from the RC's closed form at the practice's settings
//     (the generator's square of 0 to 3 V at 100 Hz into 10 kΩ + 50 Ω and 100 nF, X10, 0,5 V/div, 1 ms/div) falls
//     inside the band; the same samples with the menu at X1 are a tenth (the probe cause), on AC around zero (the
//     coupling cause), at another time base (no comparison); and the capture with the simulated curve and its band;
//   - nothing of it without a platform that can read a real instrument; axe on the panel, the phone at 412 px in the
//     dark and sepia themes (the owner's).
//   PLAYWRIGHT_BROWSERS_PATH=/tmp/claude-0/pwb EPA_GRUPO=banco23 npx playwright test tests/banco23-navegador.spec.ts
import fs from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { axe, limpio, sinHallazgos } from './accesibilidad10-comun';
import { construirPaquete, type Simulacion } from '../src/lib/brymen-real/protocolo.ts';
import { REGISTRO_CH1 } from './fnirsi-real-datos.ts';

const paquete = (s: Simulacion) => Array.from(construirPaquete(s));

async function conCable(page: Page) {
  await page.addInitScript(() => {
    (window as unknown as { __epaBrymenFalso: unknown }).__epaBrymenFalso = { respuesta: null, fija: true };
  });
}
async function responder(page: Page, p: number[] | null) {
  await page.evaluate((x) => {
    (window as unknown as { __epaBrymenFalso: { respuesta: number[] | null } }).__epaBrymenFalso.respuesta = x;
  }, p);
}
async function conEnlace(page: Page, f: Record<string, unknown>) {
  await page.addInitScript((x) => {
    (window as unknown as { __epaFnirsiFalso: unknown }).__epaFnirsiFalso = x;
  }, f);
}
async function cambiar(page: Page, f: Record<string, unknown>) {
  await page.evaluate((x) => {
    const c = (window as unknown as { __epaFnirsiFalso: Record<string, unknown> }).__epaFnirsiFalso;
    for (const [k, v] of Object.entries(x)) c[k] = v;
  }, f);
}

/** A record as the link sends it: one header event and its data events. */
function informesDe(registro: Uint8Array, canal: number, secuencia: number): number[][] {
  const b = Array.from(registro);
  const v: number[][] = [];
  const informe = (cab: number[], datos: number[]) => {
    const r = new Array<number>(64).fill(0);
    cab.forEach((x, k) => (r[k] = x));
    datos.forEach((x, k) => (r[8 + k] = x));
    return r;
  };
  v.push(informe([0xa0, secuencia, canal, 56, 0, 0, 0, 0], b.slice(0, 56)));
  for (let d = 0; d < 1024; d += 56) {
    const n = Math.min(56, 1024 - d);
    v.push(informe([0xa1, secuencia, canal, n, d & 0xff, d >> 8, 0, 0], b.slice(56 + d, 56 + d + n)));
  }
  return v;
}

/**
 * One synthetic CH1 record: the settings bytes of a real one (REGISTRO_CH1) with the practice's settings, and the
 * capacitor's voltage of practice 2 from its closed form, in sample counts (1 ms/div: 40 µs a sample).
 */
function registroRc(op: { x10?: boolean; ca?: boolean; pos?: number; indiceTiempo?: number; escala?: number } = {}): Uint8Array {
  const b = new Uint8Array(Buffer.from(REGISTRO_CH1, 'base64'));
  const pos = op.pos ?? -75;
  b[0] = op.ca ? 0 : 1; // CH1 coupling: 1 DC, 0 AC
  b[2] = 2; // 50 mV/div at the input (0,5 V/div with X10)
  b[4] = pos & 0xff; // zero volts at sample value 128 + pos
  b[6] = op.x10 === false ? 0 : 1;
  b[20] = 1; // CH1 on
  b[22] = 0; // trigger on CH1, auto, rising
  b[23] = 1;
  b[24] = 0;
  // trigger level 1,5 V: three divisions over the zero, as a count from the middle
  const nivel = pos + 75;
  b[28] = nivel & 0xff;
  b[29] = (nivel >> 8) & 0xff;
  b[45] = op.indiceTiempo ?? 15; // 1 ms/div
  b[47] = 0;
  const tau = 10_050 * 100e-9;
  const T = 10e-3;
  const v0 = (3 * Math.exp(-T / 2 / tau)) / (1 + Math.exp(-T / 2 / tau));
  const v1 = 3 - v0;
  const dt = 1e-3 / 25;
  const escala = op.escala ?? 1;
  const media = op.ca ? 1.5 : 0;
  for (let k = 0; k < 1024; k++) {
    const t = (k * dt + 1.3e-3) % T;
    const v = t < T / 2 ? 3 - (3 - v0) * Math.exp(-t / tau) : v1 * Math.exp(-(t - T / 2) / tau);
    b[56 + k] = Math.max(0, Math.min(255, Math.round(128 + pos + ((v - media) * escala * 25) / 0.5)));
  }
  return b;
}

async function practica(page: Page, n: number) {
  await page.goto(`/#/instrumentos/practica/${n}`);
  await expect(page.locator('section.practica h2')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('.banco .estado')).toContainText('simulado en', { timeout: 90_000 });
}

async function calcular(page: Page) {
  const panel = page.locator('[data-banda-real]');
  await panel.locator('[data-calcular-banda]').click();
  await expect(panel).toHaveAttribute('data-banda-real', 'lista', { timeout: 120_000 });
  return panel;
}

async function descargar(page: Page, boton: ReturnType<Page['locator']>): Promise<{ nombre: string; json: Record<string, unknown> }> {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 120_000 }), boton.click()]);
  const ruta = await d.path();
  return { nombre: d.suggestedFilename(), json: JSON.parse(fs.readFileSync(ruta!, 'utf8')) as Record<string, unknown> };
}

test.describe('escritorio', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'escritorio'));

  test('sin cable ni WebHID no aparece la banda ni la captura', async ({ page }) => {
    await limpio(page);
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'hid', { get: () => undefined, configurable: true }));
    await practica(page, 1);
    await expect(page.locator('[data-banda-real]')).toHaveCount(0);
    await expect(page.locator('[data-capturar-libro]')).toHaveCount(0);
  });

  test('práctica 1 con el Brymen real: dentro, fuera por la tolerancia, fuera sin causa, otro montaje y la captura', async ({ page }) => {
    await limpio(page);
    await conCable(page);
    await practica(page, 1);
    // step 2: V_out on the simulated Brymen
    await page.getByRole('button', { name: 'Preparar este paso en el banco' }).click();
    await page.getByRole('button', { name: 'Siguiente →' }).click();
    await expect(page.locator('tr[data-id="vout"] .medida .valor')).toContainText('2,8', { timeout: 60_000 });
    const panel = await calcular(page);
    await expect(panel.locator('[data-piezas-banda]')).toContainText('R1 y R2 (±5 %)');
    await expect(panel.locator('[data-piezas-banda]')).toContainText('Esas tolerancias son las del libro.');
    await expect(panel.locator('[data-banda-medidor="bm"] .rotulo')).toContainText('Brymen simulado (en continua): [2,684 V; 3,076 V], nominal 2,877 V');
    await expect(panel.locator('[data-banda-medidor="bm"] .rotulo')).toContainText('Resistencia de fuente del punto medido (en continua): 3,20 kΩ');
    sinHallazgos(await axe(page, '[data-banda-real]'), 'banda de tolerancias (sin lectura real)');

    await page.locator('[data-brymen-real]').getByRole('button', { name: 'Conectar el Brymen real' }).click();
    await responder(page, paquete({ principal: '2.8752', unidad: 'V', dc: true, auto: true }));
    const linea = panel.locator('[data-linea-banda="bm"]');
    await expect(linea).toHaveText('La lectura de su Brymen, 2,875 V, cae dentro de la banda de las tolerancias [2,684 V; 3,076 V].');
    await expect(linea).toHaveClass(/ok/);
    await expect(panel.locator('[data-marca-real]')).toHaveCount(1);
    sinHallazgos(await axe(page, '[data-banda-real]'), 'banda de tolerancias con la lectura del Brymen');

    // 2,500 V: outside, below; with 1,96 times the tolerances it would be reached
    await responder(page, paquete({ principal: '2.5000', unidad: 'V', dc: true, auto: true }));
    await expect(linea).toContainText('cae fuera de la banda de las tolerancias [2,684 V; 3,076 V], por debajo.');
    await expect(linea).toHaveClass(/mal/);
    const causa = panel.locator('[data-causas="bm"] [data-causa="tolerancia"]');
    await expect(causa).toContainText('2,0 veces lo supuesto');
    await expect(causa.getByRole('link', { name: 'Sección 2.3 →' })).toHaveAttribute('href', '#/cap02/sec-2.3');
    // 2,000 V: nothing the app checks explains it
    await responder(page, paquete({ principal: '2.0000', unidad: 'V', dc: true, auto: true }));
    await expect(panel.locator('[data-causas="bm"] [data-causa="ninguna"]')).toContainText('Ninguna de las causas');
    await expect(panel.locator('[data-causas="bm"] [data-causa="ninguna"] a')).toHaveAttribute('href', '#/cap22/sec-22.10');
    // the real meter on Ω: the drawn Brymen follows its selector (2.1), so the bench is another one and the band says so;
    // back on V⎓ the bench is the same as before and the band holds again
    await responder(page, paquete({ principal: '3.1970', unidad: 'kΩ' }));
    await expect(panel.locator('[data-banda-obsoleta]')).toBeVisible({ timeout: 30_000 });
    await expect(panel.locator('[data-linea-banda="bm"]')).toHaveCount(0);
    await responder(page, paquete({ principal: '2.8752', unidad: 'V', dc: true, auto: true }));
    await expect(linea).toContainText('cae dentro', { timeout: 30_000 });
    await expect(panel.locator('[data-banda-obsoleta]')).toHaveCount(0);

    // «Capturar para el libro» (format 2): the reading, the practice, the band of the value
    const { nombre, json } = await descargar(page, page.locator('[data-capturar-libro="brymen"] [data-capturar]'));
    expect(nombre).toMatch(/^epa-captura-\d{4}-\d{2}-\d{2}-\d{6}-1\.json$/);
    expect(Object.keys(json).sort()).toEqual(['aparato', 'ajustes', 'fecha', 'formato', 'libro', 'lectura', 'medidas_aparato', 'muestras', 'practica', 'simulada'].sort());
    expect(json).toMatchObject({ formato: 'epa-captura-1', aparato: 'Brymen BM869s', practica: 1, libro: 'sec-22.1', ajustes: null, muestras: null, medidas_aparato: null });
    expect(json.lectura).toEqual({ valor: 2.8752, unidad: 'V', funcion: 'Tensión continua' });
    const s = json.simulada as { t_s: number[]; v: number[]; banda_min: number[]; banda_max: number[] };
    expect(s.t_s).toEqual([]);
    expect(s.v[0]).toBeCloseTo(2.8766, 3);
    expect(s.banda_min[0]).toBeCloseTo(2.6844, 3);
    expect(s.banda_max[0]).toBeCloseTo(3.0759, 3);
    expect(new Date(json.fecha as string).getTime()).toBeGreaterThan(Date.now() - 600_000);
    await expect(page.locator('[data-capturar-libro="brymen"] [data-estado-captura]')).toContainText('Captura descargada');

    // the next step changes the bench: the band is of another set-up
    await page.getByRole('button', { name: 'Siguiente →' }).click();
    await expect(panel.locator('[data-banda-obsoleta]')).toBeVisible({ timeout: 30_000 });
    await expect(panel.locator('[data-calcular-banda]')).toHaveText('Volver a calcular la banda');
  });

  test('práctica 2 con el FNIRSI real: la traza dentro de la banda, la sonda, el acoplamiento, otra base de tiempos y la captura', async ({ page }) => {
    // (dark theme: with sepia, the owner's)
    await limpio(page, 'oscuro');
    await conEnlace(page, { modo: 2, eventos: informesDe(registroRc(), 0, 1), repetir: true });
    await practica(page, 2);
    const panel = await calcular(page);
    await expect(panel.locator('[data-piezas-banda]')).toContainText('R1 (±5 %), C1 (±10 %)');
    await expect(panel.locator('[data-banda-canal="1"]')).toBeVisible();
    await expect(panel.locator('[data-banda-canal="2"]')).toBeVisible();
    await expect(panel.locator('[data-banda-canal="1"] [data-envolvente]')).toHaveCount(1);

    await page.locator('[data-fnirsi-real]').getByRole('button', { name: 'Conectar el FNIRSI real' }).click();
    await expect(page.locator('[data-fnirsi-real]')).toHaveAttribute('data-conexion-fnirsi', 'conectado', { timeout: 15_000 });
    const linea = panel.locator('[data-linea-canal="1"]');
    await expect(linea).toContainText('de la traza real cae dentro de la banda de las tolerancias', { timeout: 15_000 });
    await expect(linea).toContainText(': dentro.');
    await expect(linea).toHaveClass(/ok/);
    await expect(panel.locator('[data-banda-canal="1"] [data-traza-real-banda]')).toHaveCount(1);
    sinHallazgos(await axe(page, '[data-banda-real]'), 'banda de tolerancias con la traza del FNIRSI');
    await panel.screenshot({ path: test.info().outputPath('banda-fnirsi-oscuro.png') });

    // the capture: the samples aligned on the trigger, the simulated curve and its band on the same axis
    const { nombre, json } = await descargar(page, page.locator('[data-capturar-libro="fnirsi"] [data-capturar]'));
    expect(nombre).toMatch(/^epa-captura-\d{4}-\d{2}-\d{2}-\d{6}-2\.json$/);
    expect(json).toMatchObject({ formato: 'epa-captura-1', aparato: 'FNIRSI 2C53T', practica: 2, libro: 'sec-22.2' });
    const a = json.ajustes as { base_s_div: number; disparo: Record<string, unknown>; canales: Record<string, unknown>[] };
    expect(a.base_s_div).toBeCloseTo(1e-3, 9);
    expect(a.disparo).toEqual({ canal: 1, modo: 'Auto', flanco: 'subida', nivel_v: 1.5 });
    expect(a.canales[0]).toEqual({ canal: 1, on: true, v_div: 0.5, sonda: 10, acoplamiento: 'CC', pos_div: -3 });
    const m = json.muestras as { dt_s: number; ch1: number[]; ch2: null };
    expect(m.dt_s).toBeCloseTo(40e-6, 12);
    expect(m.ch1.length).toBe(300);
    expect(m.ch2).toBeNull();
    expect(m.ch1[149]!).toBeLessThanOrEqual(1.5);
    expect(m.ch1[151]!).toBeGreaterThanOrEqual(1.5);
    const s = json.simulada as { t_s: number[]; v: number[]; banda_min: number[]; banda_max: number[] };
    expect([s.t_s.length, s.v.length, s.banda_min.length, s.banda_max.length]).toEqual([300, 300, 300, 300]);
    expect(s.t_s[1]).toBeCloseTo(40e-6, 12);
    let dentro = 0;
    for (let k = 0; k < 300; k++) {
      expect(s.banda_min[k]!).toBeLessThanOrEqual(s.v[k]! + 1e-9);
      expect(s.banda_max[k]!).toBeGreaterThanOrEqual(s.v[k]! - 1e-9);
      if (m.ch1[k]! >= s.banda_min[k]! - 0.04 && m.ch1[k]! <= s.banda_max[k]! + 0.04) dentro++;
    }
    expect(dentro).toBeGreaterThanOrEqual(270);
    expect(json.medidas_aparato).toEqual({ ch1: null, ch2: null });

    // the probe switch and the menu disagree: a tenth of the expected trace
    await cambiar(page, { eventos: informesDe(registroRc({ x10: false }), 0, 2) });
    await expect(linea).toContainText(': fuera.', { timeout: 15_000 });
    await expect(panel.locator('[data-causas-canal="1"] [data-causa="sonda"]')).toContainText('veces menor que la esperada');
    await expect(panel.locator('[data-causas-canal="1"] [data-causa="sonda"] a')).toHaveAttribute('href', '#/cap21/sec-21.8');
    await expect(panel.locator('[data-causas-canal="1"] [data-causa]')).toHaveCount(1);

    // AC coupling: the same wave around zero
    await cambiar(page, { eventos: informesDe(registroRc({ ca: true, pos: 0 }), 0, 3) });
    await expect(panel.locator('[data-causas-canal="1"] [data-causa="acoplamiento"]')).toContainText('Su canal está en CA', { timeout: 15_000 });
    await expect(panel.locator('[data-causas-canal="1"] [data-causa="acoplamiento"] a')).toHaveAttribute('href', '#/cap21/sec-21.7');

    // another time base: no comparison, and it says why
    await cambiar(page, { eventos: informesDe(registroRc({ indiceTiempo: 13 }), 0, 4) });
    await expect(panel.locator('[data-aviso-canal="1"]')).toContainText('no es la del simulado', { timeout: 15_000 });
    await expect(linea).toHaveCount(0);
  });
});

test.describe('movil', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'movil', 'movil'));

  for (const tema of ['oscuro', 'sepia'] as const) {
    test(`práctica 1 en el teléfono, tema ${tema}: el panel cabe y se lee`, async ({ page }) => {
      await limpio(page, tema);
      await conCable(page);
      await practica(page, 1);
      await page.getByRole('button', { name: 'Preparar este paso en el banco' }).click();
      await page.getByRole('button', { name: 'Siguiente →' }).click();
      await expect(page.locator('tr[data-id="vout"] .medida .valor')).toContainText('2,8', { timeout: 60_000 });
      const panel = await calcular(page);
      await page.locator('[data-brymen-real]').getByRole('button', { name: 'Conectar el Brymen real' }).click();
      await responder(page, paquete({ principal: '2.5000', unidad: 'V', dc: true, auto: true }));
      await expect(panel.locator('[data-linea-banda="bm"]')).toContainText('cae fuera');
      const caja = await panel.boundingBox();
      expect(caja!.width).toBeLessThanOrEqual(412);
      const ancho = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(ancho).toBeLessThanOrEqual(412);
      sinHallazgos(await axe(page, '[data-banda-real]'), `banda en el teléfono (${tema})`);
      await panel.screenshot({ path: test.info().outputPath(`banda-${tema}.png`) });
    });
  }
});
