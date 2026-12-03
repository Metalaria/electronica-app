// 2.5 (owner, 3-dic-2026; link patches 7 and 8): the real FNIRSI's card with the fake link (lib/fnirsi-real/transporte.ts)
// of patch 8: the mode line follows the instrument without reconnecting, and «Frecuencia del generador» sets the
// frequency with order 0x05 and shows the one the divider makes; with patch 6 the card is as before (no mode line, no
// frequency). The fake link leaves the bus as the link's notes say (emulated, not a capture).
//   EPA_GRUPO=fnirsi-real npx playwright test tests/fnirsi-real-25-navegador.spec.ts
import { test, expect, type Page } from '@playwright/test';
import { axe, limpio, sinHallazgos } from './accesibilidad10-comun';

const BANCO = '/#/instrumentos/circuito/cap05/sec-5.3_led_150ohm';

test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'escritorio'));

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
const falso = (page: Page) => page.evaluate(() => (window as unknown as { __epaFnirsiFalso: { aperturas?: number; frecuencias?: number[] } }).__epaFnirsiFalso);
async function conectar(page: Page) {
  await page.goto(BANCO);
  await expect(page.locator('.banco h1')).toBeVisible({ timeout: 60_000 });
  if (await page.locator('[data-usar-aparato-real]').count()) {
    await page.locator('[data-usar-aparato-real]').click();
    await expect(page.locator('.elegir h2')).toBeVisible({ timeout: 60_000 });
  }
  const panel = page.locator('.elegir [data-fnirsi-real]');
  await panel.getByRole('button', { name: 'Conectar el FNIRSI real' }).click();
  await expect(panel).toHaveAttribute('data-conexion-fnirsi', 'conectado', { timeout: 15_000 });
  return panel;
}

test('parche 8: la tarjeta dice el modo y lo sigue sin reconectar, y pone la frecuencia con la real del divisor', async ({ page }) => {
  await limpio(page);
  await conEnlace(page, { modo: 3, parche: 8, entradaUsb: 13, memoria: { '20000f50': [0, 0, 0, 0, 1, 0, 0, 0, 50, 30] } });
  const panel = await conectar(page);
  const modo = panel.locator('[data-modo-fnirsi]');
  await expect(modo).toContainText('Su FNIRSI está en el generador de señales', { timeout: 10_000 });
  await expect(modo).toContainText('con un panel o el menú del osciloscopio abierto (parche 8)');
  // the generator's frequency, set from the card
  await panel.locator('[data-frecuencia-fnirsi] summary').click();
  await panel.locator('[data-frecuencia-escrita]').fill('447');
  await panel.locator('[data-poner-frecuencia]').click();
  const real = panel.locator('[data-frecuencia-real]');
  await expect(real).toContainText('Pedidos 447 Hz: el generador da 447,09 Hz (divisor 2683, periodo 1)', { timeout: 10_000 });
  await expect(panel).toContainText('La pantalla del FNIRSI sigue mostrando la frecuencia que dibujó la última vez');
  expect((await falso(page)).frecuencias).toEqual([447]);
  // out of range: refused before it is sent
  await panel.locator('[data-frecuencia-escrita]').fill('60000');
  await expect(panel.locator('[data-poner-frecuencia]')).toBeDisabled();
  sinHallazgos(await axe(page, '[data-fnirsi-real]'), 'tarjeta del FNIRSI real con el parche 8');
  // a change of mode: followed, no reconnection
  await cambiar(page, { modo: 0 });
  await expect(modo).toContainText('en la pantalla donde se elige el modo', { timeout: 10_000 });
  await cambiar(page, { modo: 9 });
  await expect(modo).toContainText('en el osciloscopio, con un panel o su menú abierto', { timeout: 10_000 });
  await expect(panel).toHaveAttribute('data-conexion-fnirsi', 'conectado');
  expect((await falso(page)).aperturas).toBe(1);
});

test('parche 6: la tarjeta como antes, sin la línea del modo ni la frecuencia', async ({ page }) => {
  await limpio(page);
  await conEnlace(page, { modo: 3, parche: 6, entradaUsb: 13, memoria: { '20000f50': [0, 0, 0, 0, 1, 0, 0, 0, 50, 30] } });
  const panel = await conectar(page);
  await expect(panel.locator('[data-generador-fnirsi]')).toBeVisible({ timeout: 10_000 });
  await expect(panel.locator('[data-modo-fnirsi]')).toHaveCount(0);
  await expect(panel.locator('[data-frecuencia-fnirsi]')).toHaveCount(0);
});
