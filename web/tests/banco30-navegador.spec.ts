// 3.0 (app30a) in the browser: point 1, «instrumento virtual del banco».
//   - the choice of instruments on «Banco» (both by default; «Solo el FNIRSI»: the Brymen's card says it is not used,
//     the choice is stored in the synchronised store and kept after a reload) and in the first run;
//   - the strip of the instruments' real state with the fake cable and the fake link (patch 8): the Brymen's function,
//     range and reading; the FNIRSI's link, mode byte and multimeter;
//   - the measurements of the book as orders (#/banco/ordenes) with the fixture tests/banco30/figuras-medidas.json
//     served in place of libro/figuras-medidas.json: the list, «no se puede con este banco» with only the Brymen, and a
//     recipe run through the real connections over the fake transports — a manual step, FREQ to 447 Hz (the real
//     447,09 Hz of the divider), the Brymen's three stable readings — its table and «Anotar en el cuaderno»; without
//     the file the page says there are none;
//   - the owner's phone (412 × 915): no sideways scroll on «Banco» and on the orders; axe on the pages.
//   3.0 (point 6, app30e): the state and its Conectar buttons are the bench panel's (componentes/banco30/PanelBanco.svelte)
//   on «Medir › Banco», and the bench sheet's elsewhere: an order opens the sheet from the bench strip.
//   PLAYWRIGHT_BROWSERS_PATH=… EPA_GRUPO=banco30 npx playwright test tests/banco30-navegador.spec.ts --workers=2
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, type Page } from '@playwright/test';
import { asentar, axe, limpio, sinHallazgos } from './accesibilidad10-comun';
import { construirPaquete } from '../src/lib/brymen-real/protocolo.ts';
import { MULTIMETRO } from './fnirsi-real-datos.ts';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = readFileSync(path.join(AQUI, 'banco30', 'figuras-medidas.json'), 'utf8');
const deHex = (h: string) => Array.from(Buffer.from(h, 'hex'));
const PAQUETE_AC = Array.from(construirPaquete({ principal: '1.0536', unidad: 'V', ac: true, auto: true }));

async function ir(page: Page, ruta: string) {
  await page.goto(`/#${ruta}`);
  await asentar(page);
}

async function brymenFalso(page: Page, paquete: number[] = PAQUETE_AC) {
  await page.addInitScript((p) => {
    (window as unknown as { __epaBrymenFalso: unknown }).__epaBrymenFalso = { respuesta: p, fija: true };
  }, paquete);
}

/** The fake link: patch 8 (hold, FREQ), its «USB Wave» entry, in the multimeter (9 V DC frames). */
async function fnirsiFalso(page: Page) {
  await page.addInitScript((e) => {
    (window as unknown as { __epaFnirsiFalso: unknown }).__epaFnirsiFalso = { modo: 1, parche: 8, entradaUsb: 17, eventos: [e], repetir: true };
  }, deHex(MULTIMETRO.pila9V!));
}

/** The fixture in place of the content's file (or a 404: no file). */
async function figuras(page: Page, hay = true) {
  await page.route('**/figuras-medidas.json', (r) => (hay ? r.fulfill({ status: 200, contentType: 'application/json', body: FIXTURE }) : r.fulfill({ status: 404, body: '' })));
}

const sinScroll = async (page: Page, ancho: number) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(ancho);

test.describe('escritorio', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'escritorio'));

  test('Banco: elegir los aparatos y ver su estado real', async ({ page }) => {
    await limpio(page, 'oscuro');
    await brymenFalso(page);
    await fnirsiFalso(page);
    await ir(page, '/banco');
    const elegir = page.locator('[data-banco] [data-elegir-aparatos]');
    await expect(elegir).toHaveAttribute('data-elegir-aparatos', 'ambos');
    await expect(elegir).toHaveAttribute('data-elegido', 'false');
    const franja = page.locator('[data-banco] [data-estado-aparatos]');
    await expect(franja.locator('[data-tarjeta-estado="brymen"]')).toHaveAttribute('data-situacion', 'sin-conectar');
    // the Brymen through the fake cable: its function, range and reading
    await franja.locator('[data-conectar="brymen"]').click();
    const bm = franja.locator('[data-tarjeta-estado="brymen"]');
    await expect(bm).toHaveAttribute('data-situacion', 'conectado', { timeout: 15_000 });
    await expect(bm.locator('[data-lectura-estado]')).toHaveText('1,0536 V ∿');
    await expect(bm.locator('[data-linea="funcion"] dd')).toHaveText('V AC');
    await expect(bm.locator('[data-linea="rango"] dd')).toContainText('automático (AUTO)');
    // the FNIRSI through the fake link: patch 8, held, in the multimeter
    await franja.locator('[data-conectar="fnirsi"]').click();
    const fn = franja.locator('[data-tarjeta-estado="fnirsi"]');
    await expect(fn).toHaveAttribute('data-situacion', 'conectado', { timeout: 15_000 });
    await expect(fn.locator('[data-linea="enlace"] dd')).toContainText('parche 8');
    await expect(fn.locator('[data-linea="modo"] dd')).toContainText('en el multímetro');
    await expect(fn.locator('[data-linea="multimetro"] dd')).toHaveText('Tensión continua');
    // nothing set from the app: the generator's real frequency and output are said to be unknown
    await expect(fn.locator('[data-linea="frecuencia-real"]')).toHaveClass(/desconocido/);
    await expect(fn.locator('[data-linea="salida"]')).toHaveClass(/desconocido/);
    sinHallazgos(await axe(page, '[data-banco]'), 'Banco con la elección y el estado');
    // only the FNIRSI: kept in the store, the Brymen's card says it is not used
    await elegir.locator('[data-opcion-aparatos="fnirsi"] input').check();
    await expect(elegir).toHaveAttribute('data-elegir-aparatos', 'fnirsi');
    await expect(bm).toHaveAttribute('data-situacion', 'no-usado');
    await expect(franja).toHaveAttribute('data-estado-aparatos', 'fnirsi');
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('epa:banco-instrumentos') ?? '{}').eleccion?.aparatos)).toBe('fnirsi');
    await page.reload();
    await asentar(page);
    await expect(page.locator('[data-banco] [data-elegir-aparatos]')).toHaveAttribute('data-elegir-aparatos', 'fnirsi');
    await expect(page.locator('[data-banco] [data-elegir-aparatos]')).toHaveAttribute('data-elegido', 'true');
    // the practices of chapter 21 read only the instruments of the bench
    await ir(page, '/instrumentos/practica/1');
    await expect(page.locator('[data-no-en-banco="brymen"]').first()).toBeVisible();
    // the first run asks the same question
    await ir(page, '/banco/empezar');
    await expect(page.locator('[data-primer-arranque] [data-elegir-aparatos], [data-elegir-aparatos]').first()).toHaveAttribute('data-elegir-aparatos', 'fnirsi');
  });

  test('órdenes de medida: la lista, «no se puede con este banco» y una receta medida con los aparatos falsos', async ({ page }) => {
    await limpio(page, 'claro');
    await figuras(page);
    await brymenFalso(page);
    await fnirsiFalso(page);
    await ir(page, '/banco');
    await page.locator('[data-ir-ordenes]').click();
    await expect(page).toHaveURL(/#\/banco\/ordenes$/);
    await asentar(page);
    const lista = page.locator('[data-lista-ordenes] [data-orden]');
    await expect(lista).toHaveCount(5);
    await expect(page.locator('[data-orden="prueba.fnirsi-frente-brymen"]')).toHaveAttribute('data-realizable', 'true');
    await expect(page.locator('[data-orden="prueba.sin-receta"]')).toHaveAttribute('data-realizable', 'false');
    sinHallazgos(await axe(page, '[data-ordenes]'), 'Órdenes de medida');
    // only the Brymen: the comparison with the FNIRSI cannot be done with this bench
    await page.evaluate(() =>
      localStorage.setItem('epa:banco-instrumentos', JSON.stringify({ eleccion: { aparatos: 'brymen', elegido: true, cambios: [{ aparatos: 'brymen', t: 1 }], t: 1 } })),
    );
    await page.reload();
    await asentar(page);
    await expect(page.locator('[data-orden="prueba.fnirsi-frente-brymen"]')).toHaveAttribute('data-realizable', 'false');
    await page.locator('[data-orden="prueba.fnirsi-frente-brymen"]').click();
    await expect(page.locator('[data-no-realizable]')).toContainText('No se puede con este banco');
    await expect(page.locator('[data-medir-orden]')).toHaveCount(0);

    // both again: one point at 447 Hz with the Brymen
    await page.evaluate(() => localStorage.removeItem('epa:banco-instrumentos'));
    await page.goto('/#/banco/ordenes/prueba.punto');
    await page.reload();
    await asentar(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Una tensión alterna a 447 Hz (fichero de prueba)');
    // (3.0: the page has no state of its own; the bench strip under the header opens the bench sheet)
    await expect(page.locator('[data-ordenes] [data-estado-aparatos]')).toHaveCount(0);
    await page.locator('[data-franja-banco] [data-abrir-hoja-banco]').click();
    const franja = page.locator('[data-hoja-banco] [data-estado-aparatos]');
    await expect(franja).toBeVisible();
    await franja.locator('[data-tarjeta-estado="brymen"]').getByRole('button', { name: 'Conectar el Brymen' }).click();
    await franja.locator('[data-tarjeta-estado="fnirsi"]').getByRole('button', { name: 'Conectar el FNIRSI' }).click();
    await expect(franja.locator('[data-tarjeta-estado="fnirsi"]')).toHaveAttribute('data-situacion', 'conectado', { timeout: 15_000 });
    await expect(franja.locator('[data-tarjeta-estado="brymen"]')).toHaveAttribute('data-situacion', 'conectado', { timeout: 15_000 });
    await page.locator('[data-cerrar-hoja-banco]').click();
    await expect(page.locator('[data-hoja-banco]')).toHaveCount(0);
    await expect(page.locator('[data-franja-banco] [data-franja-aparato="brymen"]')).toHaveAttribute('data-situacion', 'conectado');
    // the Brymen's V AC can be measured by the FNIRSI's multimeter too: the user may choose (the Brymen by default)
    await expect(page.locator('[data-medida-elegible="4"] select')).toHaveValue('brymen');
    await page.locator('[data-medir-orden]').click();
    // the manual step first
    await expect(page.locator('[data-paso-manual-orden]')).toContainText('Una las pinzas del generador a las puntas del Brymen.');
    await page.locator('[data-hecho-orden]').click();
    await expect(page.locator('[data-resultado-orden]')).toHaveAttribute('data-resultado-orden', 'terminada', { timeout: 30_000 });
    // the real frequency of the divider, the three readings, who measured
    await expect(page.locator('[data-frecuencias-orden]')).toContainText('447,09 Hz (pedidos 447)');
    await expect(page.locator('[data-identidad-orden]')).toContainText('parche 8, protocolo 1');
    await expect(page.locator('[data-identidad-orden]')).toContainText('BU-86X (simulado para pruebas)');
    const fila = page.locator('[data-tabla-resultado="orden"] tbody tr').first();
    await expect(fila).toContainText('447,09');
    await expect(fila).toContainText('(real)');
    await expect(fila).toContainText('1,0536');
    await expect(fila.locator('td').nth(4)).toHaveText('3');
    // (3.0: the author's data of the figure are on the same page, with their own chart: this one is the run's)
    await expect(page.locator('[data-ordenes] [data-resultado-orden] figure svg')).toBeVisible();
    // the link received the frequency: the fake records it
    expect(await page.evaluate(() => (window as unknown as { __epaFnirsiFalso: { frecuencias?: number[] } }).__epaFnirsiFalso.frecuencias)).toEqual([447]);
    sinHallazgos(await axe(page, '[data-ordenes]'), 'Orden medida');
    // into the bench notebook
    await page.locator('[data-anotar-orden]').click();
    await expect(page.locator('[data-anotado-orden]')).toContainText('Anotado en el cuaderno de banco.');
    await expect
      .poll(() => page.evaluate(() => JSON.stringify(Object.values(JSON.parse(localStorage.getItem('epa:cuaderno-banco') ?? '{}').entradas ?? {}).map((e) => (e as { titulo: string }).titulo))))
      .toContain('Orden del banco: Una tensión alterna a 447 Hz');
  });

  test('órdenes de medida: sin el fichero, la página dice que no hay', async ({ page }) => {
    await limpio(page, 'sepia');
    await figuras(page, false);
    await ir(page, '/banco/ordenes');
    await expect(page.locator('[data-sin-ordenes]')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('[data-lista-ordenes]')).toHaveCount(0);
  });
});

test.describe('móvil', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'movil', 'móvil'));

  test('Banco y órdenes sin desplazamiento lateral en el teléfono del dueño', async ({ page }) => {
    await limpio(page, 'oscuro');
    await figuras(page);
    await brymenFalso(page);
    await ir(page, '/banco');
    await page.locator('[data-banco] [data-conectar="brymen"]').click();
    await expect(page.locator('[data-banco] [data-tarjeta-estado="brymen"]')).toHaveAttribute('data-situacion', 'conectado', { timeout: 15_000 });
    await sinScroll(page, 412);
    await ir(page, '/banco/ordenes');
    await expect(page.locator('[data-lista-ordenes] [data-orden]')).toHaveCount(5);
    await sinScroll(page, 412);
    await ir(page, '/banco/ordenes/prueba.fnirsi-frente-brymen');
    await expect(page.locator('[data-medir-orden]')).toBeVisible();
    await sinScroll(page, 412);
    sinHallazgos(await axe(page, '[data-ordenes]'), 'Orden en el móvil');
  });
});
