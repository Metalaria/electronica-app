// 2.4 «banco24b» in the browser: practices 1 to 4 of «Caracterizar el banco» on the owner's phone (412×915), dark
// and sepia themes: each page opens, fits without sideways scrolling and passes axe; and, with the fake link of
// lib/fnirsi-real/transporte.ts, practice 1 writes the odd tones into the generator's table and practice 4 reads the
// table that is playing. With EPA_CAPTURAS_24B the screenshots go to that folder (the owner's review), otherwise to
// the test's output.
//   EPA_PUERTO=4850 npx playwright test tests/banco24b-navegador.spec.ts
import { test, expect, type Page } from '@playwright/test';
import path from 'node:path';
import { axe, asentar, limpio, sinHallazgos, type Tema } from './accesibilidad10-comun';
import { tablaTonos } from '../src/lib/banco24/respuesta';

test.use({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });

const captura = (nombre: string) => (process.env.EPA_CAPTURAS_24B ? path.join(process.env.EPA_CAPTURAS_24B, nombre) : test.info().outputPath(nombre));

async function abrir(page: Page, n: number): Promise<void> {
  await page.goto(`/#/instrumentos/caracterizar/${n}`);
  await asentar(page);
  await expect(page.locator(`[data-practica-b="${n}"]`)).toBeVisible({ timeout: 60_000 });
}

for (const tema of ['oscuro', 'sepia'] as Tema[])
  for (const n of [1, 2, 3, 4])
    test(`práctica ${n}, tema ${tema}: se abre, cabe en el teléfono y pasa axe`, async ({ page }) => {
      await limpio(page, tema);
      await abrir(page, n);
      const ancho = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(ancho).toBeLessThanOrEqual(412);
      sinHallazgos(await axe(page, `[data-practica-b="${n}"]`), `práctica ${n} (${tema})`);
      await page.screenshot({ path: captura(`practica${n}-${tema}.png`), fullPage: true });
    });

test('práctica 1 con un enlace falso: escribe los siete tonos impares en la tabla del generador', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __epaFnirsiFalso: unknown }).__epaFnirsiFalso = { modo: 2, parche: 6, entradaUsb: 17, memoria: { '20000f50': [0, 17, 0, 0, 1, 0, 0, 0, 50, 30] } };
  });
  await limpio(page, 'oscuro');
  await abrir(page, 1);
  await page.locator('[data-conectar-fnirsi]').first().click();
  await expect(page.locator('[data-escribir-tonos]')).toBeEnabled({ timeout: 15_000 });
  await page.locator('[data-escribir-tonos]').click();
  await expect(page.locator('[data-practica-b="1"]')).toContainText('Tabla escrita y comprobada', { timeout: 15_000 });
  const tabla = await page.evaluate(() => (window as unknown as { __epaFnirsiFalso: { tabla: number[] } }).__epaFnirsiFalso.tabla);
  expect(tabla).toEqual(tablaTonos().map((x) => Math.floor((x * 30) / 33) + 20));
  // the generator at «1 Hz» by the status stream: the 2,2035 Hz warning
  await expect(page.locator('[data-aviso-1hz]')).toContainText('2,2035 Hz');
});

test('práctica 4 con un enlace falso: lee la tabla que suena (un seno) y la pone en la tabla de resultados', async ({ page }) => {
  const seno = Array.from({ length: 100 }, (_, i) => Math.floor((Math.round(2047 + 2047 * Math.sin((2 * Math.PI * i) / 100)) * 30) / 33) + 20);
  await page.addInitScript((t) => {
    (window as unknown as { __epaFnirsiFalso: unknown }).__epaFnirsiFalso = { modo: 1, parche: 6, entradaUsb: 17, tabla: t };
  }, seno);
  await limpio(page, 'sepia');
  await abrir(page, 4);
  await page.locator('[data-conectar-fnirsi]').first().click();
  await expect(page.locator('[data-desconectar-fnirsi]').first()).toBeVisible({ timeout: 15_000 });
  await page.locator('[data-tomar-forma]').click();
  const fila = page.locator('[data-resultado-eficaz] tbody tr');
  await expect(fila).toHaveCount(1, { timeout: 15_000 });
  await expect(fila).toContainText('Senoidal');
  await expect(fila).toContainText('1,0000');
  await expect(page.locator('[data-rechazo]')).toContainText('Ningún multímetro');
  await page.screenshot({ path: captura('practica4-tabla-sepia.png'), fullPage: true });
});
