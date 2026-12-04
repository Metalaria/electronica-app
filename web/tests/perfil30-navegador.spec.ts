// 3.0 (app30b) in the browser, on the owner's phone (412×915):
//   - the living book: figure M.5 of the reader with the author's data from the book's file
//     (web/public/libro/figuras-medidas.json, libro30), measured again with the simulated bench of the tests
//     (window.__epaBancoSimulado → lib/banco30/backend-simulado.ts, app30a; never a measurement) in its measurement
//     order (3.0, point 6: the reader's «Volver a medir con su banco» leads there), the reader's series over the
//     author's with the difference and no verdict — and nothing in the notebook, being simulated;
//   - the profile that learns from the notebook (3.0: «Medir › Cuaderno › Perfil del banco»): a reading against a
//     known value written by hand, a second one, their count and spread, and an entry deleted from the notebook
//     leaving the profile;
//   - the data of a device that had 2.5 (store `cuaderno-banco` schema 1, a M.8 result kept in the profile): migrated
//     at start, and learnt.
// Every page fits without sideways scrolling and passes axe. With EPA_CAPTURAS_30B the screenshots go to that folder.
//   PLAYWRIGHT_BROWSERS_PATH=… EPA_PUERTO=4890 npx playwright test tests/perfil30-navegador.spec.ts --workers=1
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { axe, asentar, limpio, sinHallazgos } from './accesibilidad10-comun';
import { textoValor } from '../src/lib/libro-vivo/figura-viva.ts';
import { itemEscala } from '../src/lib/banco24/perfil.ts';
import { entradaPerfil } from '../src/lib/cuaderno/desde.ts';
import { ESQUEMAS } from '../src/lib/esquemas.ts';
import type { FiguraMedida } from '../src/lib/banco30/tipos.ts';

test.use({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const FICHERO = JSON.parse(readFileSync(path.join(AQUI, '..', 'public', 'libro', 'figuras-medidas.json'), 'utf8')) as { figuras: Record<string, FiguraMedida> };
const captura = (nombre: string) => (process.env.EPA_CAPTURAS_30B ? path.join(process.env.EPA_CAPTURAS_30B, nombre) : test.info().outputPath(nombre));

async function ir(page: Page, ruta: string, sel: string): Promise<void> {
  await page.goto(`/#${ruta}`);
  await asentar(page);
  await expect(page.locator(sel).first()).toBeVisible({ timeout: 60_000 });
}

async function cabe(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(412);
}

/** Accepts the app's own confirmation dialog (componentes/Confirmacion.svelte ignores its first 300 ms). */
async function aceptar(page: Page): Promise<void> {
  const b = page.locator('.boton.peligro').last();
  await expect(b).toBeVisible();
  await page.waitForTimeout(400);
  await b.click();
}

test('figura M.5 viva: los datos del autor del fichero del libro, vuelta a medir con el banco simulado, superpuesta y al cuaderno', async ({ page }) => {
  const f = FICHERO.figuras['M.tonos']!;
  await page.addInitScript(() => {
    // the simulated bench of app30a (lib/banco30/backend-simulado.ts): a gentle low-pass between the generator and the
    // meters, and the FNIRSI's multimeter already in AC volts (the recipe asks the reader to choose it by hand; the
    // simulated instrument does not change its function by itself)
    (window as unknown as { __epaBancoSimulado: unknown }).__epaBancoSimulado = { funcionFnirsi: 'vac', respuesta: (x: number) => 1 / Math.sqrt(1 + (x / 20000) ** 2) };
  });
  await limpio(page, 'oscuro');
  await ir(page, '/apM/fig-M.5', '[data-figura-medida="M.tonos"]');
  const dm = page.locator('[data-figura-medida="M.tonos"]');
  await dm.locator('[data-abrir-datos-medidos]').click();
  await expect(dm.locator('[data-origen-autor]')).toContainText('con un ejemplar de cada aparato');
  await expect(dm.locator('[data-origen-autor]')).toContainText('2-dic-2026');
  // the author's numbers are the file's, as written by textoValor
  const s0 = f.series[0]!;
  const fila0 = dm.locator('[data-tabla-medida="0"] tbody tr').first();
  await expect(fila0.locator('th')).toHaveText(textoValor(s0.puntos[0]![0], f.ejes.x));
  await expect(fila0).toContainText(textoValor(s0.puntos[0]![1], f.ejes.y));
  await expect(dm.locator('[data-tabla-medida="0"] tbody tr')).toHaveCount(f.series.filter((s) => !(s as { eje_y?: unknown }).eje_y).reduce((n, s) => n + s.puntos.length, 0));
  // (the panels in volts go to a chart and a table of their own)
  await expect(dm.locator('svg[role="img"]')).toHaveCount(2);
  await expect(dm.locator('[data-suyo]')).toHaveCount(0);
  await cabe(page);
  sinHallazgos(await axe(page, '[data-figura-medida]'), 'figura M.5 con los datos del autor');
  await page.screenshot({ path: captura('figura-m5-autor.png'), fullPage: false });

  // measured again with the simulated bench — 3.0 (point 6): in one screen, the figure's measurement order (the reader's
  // button leads there): two steps by hand, then the sweep
  await expect(dm.locator('[data-volver-a-medir]')).toHaveAttribute('href', '#/banco/ordenes/M.tonos');
  await dm.locator('[data-volver-a-medir]').click();
  await expect(page).toHaveURL(/#\/banco\/ordenes\/M\.tonos$/);
  await asentar(page);
  const orden = page.locator('[data-ordenes="M.tonos"]');
  await expect(orden.locator('[data-medir-orden]')).toBeVisible({ timeout: 30_000 });
  await orden.locator('[data-medir-orden]').click();
  for (let k = 0; k < 2; k++) {
    await expect(orden.locator('[data-paso-manual-orden]')).toBeVisible({ timeout: 30_000 });
    await orden.locator('[data-hecho-orden]').click();
  }
  await expect(orden.locator('[data-resultado-orden="terminada"]')).toBeVisible({ timeout: 90_000 });
  await expect(orden.locator('[data-orden-simulada]')).toHaveText('Banco simulado de las pruebas: no es una medida y no se anota.');
  await expect(orden.locator('[data-frecuencias-orden]')).toContainText('Frecuencias del generador:');
  // his series over the author's, in the living book's block of the order: every point of the ratio with a value and a
  // difference, and no verdict
  const dmo = orden.locator('[data-figura-medida="M.tonos"]');
  const suyos = dmo.locator('[data-tabla-medida="0"] [data-suyo]');
  await expect(suyos).toHaveCount(14);
  for (const t of await suyos.allTextContents()) expect(t).toMatch(/^\d+(,\d+)?\s%/);
  for (const t of await dmo.locator('[data-tabla-medida="0"] [data-diferencia]').allTextContents()) expect(t).toMatch(/^[+−]?\d+(,\d+)?\spuntos$|^0\spuntos$/);
  await expect(dmo.locator('[data-sin-veredicto]')).toContainText('no si su aparato está bien o mal');
  await expect(dmo.locator('figcaption').first()).toContainText('Suyo: ');
  await cabe(page);
  sinHallazgos(await axe(page, '[data-ordenes]'), 'figura M.5 vuelta a medir en su orden');
  await page.screenshot({ path: captura('figura-m5-suyo.png'), fullPage: false });
  // simulated: nothing goes to the notebook, so the profile learns nothing from it
  await expect(orden.locator('[data-anotar-orden]')).toBeDisabled();
  await ir(page, '/instrumentos/cuaderno', '[data-cuaderno]');
  await expect(page.locator('[data-entrada-cuaderno]')).toHaveCount(0);
});

test('el perfil aprende del cuaderno: dos lecturas frente a un valor conocido, su cuenta y su dispersión; borrar una entrada la quita', async ({ page }) => {
  await limpio(page, 'sepia');
  await ir(page, '/instrumentos/cuaderno/perfil', '[data-perfil-aprendido]');
  const pa = page.locator('[data-perfil-aprendido]');
  await expect(pa.locator('[data-aprendido-vacio]')).toBeVisible();
  const anotarLectura = async (lectura: string) => {
    await pa.locator('[data-conocido-aparato]').selectOption('brymen');
    await pa.locator('[data-conocido-funcion]').selectOption('V DC');
    await pa.locator('[data-conocido-unidad]').selectOption('V');
    await pa.locator('[data-conocido-lectura]').fill(lectura);
    await pa.locator('[data-conocido-valor]').fill('2,500');
    await pa.locator('[data-conocido-n]').fill('5');
    await pa.locator('[data-conocido-que]').fill('Referencia de tensión de 2,500 V');
    await pa.locator('[data-anotar-conocido]').click();
  };
  await anotarLectura('2,4987');
  await expect(pa.locator('[data-aviso-conocido]')).toContainText('su Brymen lee −0,052 % respecto al valor conocido');
  const c = pa.locator('[data-correccion="brymen|V DC|V/4||conocida"]');
  await expect(c).toBeVisible();
  await expect(c.locator('h3')).toHaveText('Brymen · V DC · en V con cuatro decimales en pantalla');
  await expect(c.locator('[data-media-correccion]')).toHaveText('−0,052 %');
  await expect(c).toContainText('5 lecturas de 1 entrada del cuaderno');
  await expect(c.locator('[data-dispersion]')).toHaveText('Dispersión: siempre −0,052 %.');
  // a second reading: the mean of the ten readings, the spread and the standard deviation between them
  await anotarLectura('2,4993');
  await expect(c).toContainText('10 lecturas de 2 entradas del cuaderno');
  await expect(c.locator('[data-media-correccion]')).toHaveText('−0,040 %');
  await expect(c.locator('[data-dispersion]')).toHaveText('Dispersión: de −0,052 a −0,028 %; desviación típica entre aportes 0,017 puntos.');
  await c.locator('summary').click();
  await expect(c.locator('[data-aporte]')).toHaveCount(2);
  await expect(c.locator('[data-aporte]').first()).toContainText('Referencia de tensión de 2,500 V');
  await cabe(page);
  sinHallazgos(await axe(page, '[data-perfil-aprendido]'), 'perfil aprendido');
  await page.screenshot({ path: captura('perfil-aprendido.png'), fullPage: false });

  // the notebook says what each entry teaches; deleting one takes it out of the profile
  await ir(page, '/instrumentos/cuaderno', '[data-cuaderno]');
  const notas = page.locator('[data-entrada-cuaderno="nota"]');
  await expect(notas).toHaveCount(2);
  await expect(notas.first().locator('[data-aporta-perfil="1"]')).toContainText('El perfil del banco aprende de su medida emparejada');
  await expect(notas.first().locator('table')).toContainText('Referencia de tensión de 2,500 V');
  await notas.first().locator('[data-borrar-entrada]').click();
  await expect(page.locator('[role="alertdialog"]').last()).toContainText('El perfil del banco deja de aprender de ella.');
  await aceptar(page);
  await expect(notas).toHaveCount(1);
  await ir(page, '/instrumentos/cuaderno/perfil', '[data-perfil-aprendido]');
  await expect(c).toContainText('5 lecturas de 1 entrada del cuaderno');
  await expect(c.locator('[data-media-correccion]')).toHaveText('−0,052 %');
});

test('datos de un dispositivo con la 2.5: el cuaderno se migra al arrancar y el perfil aprende de su resultado de M.8', async ({ page }) => {
  const t = Date.UTC(2026, 11, 2, 17);
  const item = itemEscala('2C53T stock-link', 'pracM-8', 3, 0.061, 0.055, 0.067, 30, t);
  const entrada = { ...entradaPerfil(item), id: 'c25', t, nota: '', aparatos: [], fotos: [], datos: item } as Record<string, unknown>;
  await limpio(page, 'oscuro', {
    'epa:esquemas': { formato: 'epa-esquemas', app: '2.5.0', almacenes: { ...ESQUEMAS, 'cuaderno-banco': 1 } },
    'epa:cuaderno-banco': { version: 1, entradas: { c25: entrada } },
  });
  await ir(page, '/instrumentos/cuaderno/perfil', '[data-perfil-aprendido]');
  const c = page.locator('[data-correccion="fnirsi|V DC|V/3||brymen"]');
  await expect(c).toBeVisible();
  await expect(c.locator('[data-media-correccion]')).toHaveText('+0,061 %');
  await expect(c).toContainText('30 lecturas de 1 entrada del cuaderno');
  await expect(c.locator('[data-dispersion]')).toHaveText('Dispersión: de +0,055 a +0,067 %.');
  // stored in schema 2, with its paired measurements
  const guardado = await page.evaluate(() => JSON.parse(localStorage.getItem('epa:cuaderno-banco') ?? 'null'));
  expect(guardado.entradas.c25.medidas).toHaveLength(1);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('epa:esquemas') ?? '{}').almacenes['cuaderno-banco'])).toBe(2);
});
