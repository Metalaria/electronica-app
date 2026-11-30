// 2.3 «montajes23» in the browser: the twelve practices of chapter 22 on the owner's ELEGOO board.
//   - the virtual guide (#/protoboard/practica/<n>): every practice starts on the 830-point board with its own rail
//     polarity, «Hazlo por mí» to the end, and «¡Montada!» offers «Ir al banco», which opens the practice's bench;
//     the chooser of «Monta este circuito» lists the twelve;
//   - the real guide (#/instrumentos/montaje/<n>) with the fake Brymen cable (lib/brymen-real/transporte.ts, packets
//     built from the documented layout): the rail checked end to end and confirmed by itself, a wrong resistor with
//     what to fix, then the right one, a check by hand («He leído»), the supply read and the output against the band
//     computed with it; every practice's guide walked to the end;
//   - the phone (412 px) and the desktop, in the owner's dark and sepia themes: no sideways scroll, axe on the page,
//     screenshots in the test output.
//   PLAYWRIGHT_BROWSERS_PATH=/tmp/claude-0/pwb EPA_PUERTO=4827 EPA_DIST=/tmp/claude-0/epa-23e npx playwright test tests/montajes23-navegador.spec.ts
import { test, expect, type Page } from '@playwright/test';
import { axe, limpio, sinHallazgos } from './accesibilidad10-comun';
import { construirPaquete, type Simulacion } from '../src/lib/brymen-real/protocolo.ts';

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

async function guiaVirtual(page: Page, n: number) {
  await page.goto(`/#/protoboard/practica/${n}`);
  const guia = page.locator('section.guia');
  await expect(guia).toBeVisible({ timeout: 60_000 });
  await expect(guia.locator('.cuenta')).toContainText(`Práctica ${n}:`);
  return guia;
}

async function terminarVirtual(page: Page) {
  const fiesta = page.locator('.fiesta');
  for (let k = 0; k < 40 && !(await fiesta.isVisible()); k++) {
    await page.getByRole('button', { name: 'Hazlo por mí' }).click();
    await page.waitForTimeout(150);
  }
  await expect(fiesta.getByRole('heading', { name: '¡Montada!' })).toBeVisible();
  return fiesta;
}

async function guiaReal(page: Page, n: number) {
  await page.goto(`/#/instrumentos/montaje/${n}`);
  const s = page.locator(`[data-montaje-real="${n}"]`);
  await expect(s).toBeVisible({ timeout: 60_000 });
  return s;
}

const pasoActual = (page: Page) => page.locator('[data-montaje-real]').getAttribute('data-paso');

async function hastaPaso(page: Page, clave: string) {
  for (let k = 0; k < 60 && (await pasoActual(page)) !== clave; k++) {
    const b = page.locator('[data-hecho], [data-siguiente]').first();
    await b.click();
  }
  expect(await pasoActual(page)).toBe(clave);
}

async function sinScrollLateral(page: Page, ancho: number) {
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(w).toBeLessThanOrEqual(ancho);
}

test.describe('escritorio', () => {
  test.use({ viewport: { width: 1366, height: 900 } });

  test('la guía virtual de la práctica 1 en la placa ELEGOO, hasta «Ir al banco» (oscuro)', async ({ page }) => {
    await limpio(page, 'oscuro');
    const guia = await guiaVirtual(page, 1);
    await expect(guia.locator('.ahora')).toContainText('carril + (rojo) de abajo');
    await page.screenshot({ path: test.info().outputPath('virtual-p1-inicio-oscuro.png') });
    const fiesta = await terminarVirtual(page);
    await page.screenshot({ path: test.info().outputPath('virtual-p1-fin-oscuro.png') });
    await fiesta.locator('[data-ir-banco]').click();
    await expect(page).toHaveURL(/#\/instrumentos\/practica\/1$/);
    await expect(page.locator('section.practica h2')).toContainText('Ley de Ohm', { timeout: 60_000 });
    await expect(page.locator('[data-montaje-real]').first()).toBeVisible();
  });

  test('las doce prácticas empiezan y se terminan en la placa virtual; el selector las lista', async ({ page }) => {
    test.setTimeout(240_000);
    await limpio(page, 'sepia');
    for (const n of [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
      await guiaVirtual(page, n);
      await terminarVirtual(page);
      if (n === 7 || n === 10 || n === 8) await page.screenshot({ path: test.info().outputPath(`virtual-p${n}-fin-sepia.png`) });
    }
    await page.locator('.fiesta').getByRole('button', { name: 'Otro circuito' }).click();
    const elegir = page.getByRole('dialog', { name: 'Monta este circuito' });
    await expect(elegir.locator('[data-guiado^="prac-"]')).toHaveCount(12);
    await elegir.locator('[data-guiado="prac-5"]').click();
    await expect(page.locator('section.guia .cuenta')).toContainText('Práctica 5:');
  });

  test('la guía real de la práctica 1 con el Brymen: carril, una resistencia equivocada, la buena, la banda (sepia)', async ({ page }) => {
    test.setTimeout(240_000);
    await limpio(page, 'sepia');
    await conCable(page);
    const s = await guiaReal(page, 1);
    await expect(s.locator('h2')).toContainText('Práctica 1');
    await expect(s.locator('.mr-material')).toContainText('resistencia R1 de 10 kΩ');
    await page.screenshot({ path: test.info().outputPath('real-p1-inicio-sepia.png') });
    await s.locator('[data-hecho]').click();
    // the rail, end to end: the meter's readings confirm it by themselves
    expect(await pasoActual(page)).toBe('k:rielL+');
    await expect(s.locator('.mr-ahora')).toContainText('carril + izquierdo (línea roja, junto al borde), a la altura de la fila 3');
    await s.locator('[data-conectar-brymen]').click();
    await responder(page, paquete({ principal: '000.40', unidad: 'Ω', auto: true }));
    await expect(s.locator('[data-resultado="ok"]')).toContainText('su Brymen', { timeout: 15_000 });
    await page.screenshot({ path: test.info().outputPath('real-p1-riel-sepia.png') });
    // R1: a 4,7 kΩ where the 10 kΩ goes, and what to fix
    await hastaPaso(page, 'k:r1');
    await responder(page, paquete({ principal: '4.7012', unidad: 'kΩ', auto: true }));
    await expect(s.locator('[data-resultado="mal"]')).toContainText('se esperaba entre', { timeout: 15_000 });
    await expect(s.locator('[data-arreglo]')).toContainText('marrón, negro, naranja');
    await responder(page, paquete({ principal: '9.9870', unidad: 'kΩ', auto: true }));
    await expect(s.locator('[data-resultado="ok"]')).toBeVisible({ timeout: 15_000 });
    // R2 by hand
    await s.locator('[data-siguiente]').click();
    await responder(page, null);
    await page.evaluate(() => {
      (window as unknown as { __epaBrymenFalso: { respuesta: null } }).__epaBrymenFalso.respuesta = null;
    });
    expect(await pasoActual(page)).toBe('k:r2');
    // (the cable is still connected: a reading by hand replaces it)
    await s.getByLabel('He leído').fill('4,68k');
    await s.getByRole('button', { name: 'Anotar' }).click();
    await expect(s.locator('[data-resultado="ok"]')).toContainText('Anotado a mano');
    // the supply, then V_out against the band computed with it
    await hastaPaso(page, 'm:vin');
    await responder(page, paquete({ principal: '9.4000', unidad: 'V', dc: true, auto: true }));
    await expect(s.locator('[data-resultado="ok"]')).toContainText('Las bandas siguientes', { timeout: 15_000 });
    await s.locator('[data-siguiente]').click();
    expect(await pasoActual(page)).toBe('m:vout');
    await expect(s.locator('[data-banda]')).toBeVisible({ timeout: 90_000 });
    await responder(page, paquete({ principal: '3.0012', unidad: 'V', dc: true, auto: true }));
    await expect(s.locator('[data-resultado="ok"]')).toContainText('cae dentro de la banda', { timeout: 15_000 });
    await page.screenshot({ path: test.info().outputPath('real-p1-vout-sepia.png') });
    await responder(page, paquete({ principal: '2.5000', unidad: 'V', dc: true, auto: true }));
    await expect(s.locator('[data-resultado="mal"]')).toContainText('cae fuera', { timeout: 15_000 });
    await expect(s.locator('[data-resultado="mal"]')).toContainText('Mire R1 y R2');
    await s.locator('[data-siguiente]').click();
    await expect(s.locator('[data-ir-banco]')).toBeVisible();
    sinHallazgos(await axe(page, '[data-montaje-real]'), 'guía real, escritorio');
  });

  test('cada guía real se recorre hasta el final sin errores', async ({ page }) => {
    test.setTimeout(240_000);
    await limpio(page, 'oscuro');
    const errores: string[] = [];
    page.on('pageerror', (e) => errores.push(String(e)));
    for (let n = 1; n <= 12; n++) {
      await guiaReal(page, n);
      await hastaPaso(page, 'banco');
      await page.locator('[data-ir-banco]').isVisible();
      await page.locator('[data-hecho]').click();
      expect(await pasoActual(page)).toBe('fin');
      if (n === 7) await page.screenshot({ path: test.info().outputPath('real-p7-fin-oscuro.png'), fullPage: true });
    }
    expect(errores).toEqual([]);
  });
});

test.describe('teléfono', () => {
  test.use({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });

  for (const tema of ['oscuro', 'sepia'] as const) {
    test(`la guía real de la práctica 7 en el teléfono, tema ${tema}`, async ({ page }) => {
      test.setTimeout(180_000);
      await limpio(page, tema);
      const s = await guiaReal(page, 7);
      await s.locator('[data-hecho]').click();
      await sinScrollLateral(page, 412);
      await page.screenshot({ path: test.info().outputPath(`real-p7-riel-${tema}.png`) });
      await hastaPaso(page, 'U1');
      await expect(s.locator('.mr-ahora')).toContainText('muesca hacia la fila 1');
      await sinScrollLateral(page, 412);
      await page.screenshot({ path: test.info().outputPath(`real-p7-chip-${tema}.png`) });
      sinHallazgos(await axe(page, '[data-montaje-real]'), `guía real en el teléfono (${tema})`);
    });

    test(`la guía virtual de la práctica 8 en el teléfono, tema ${tema}`, async ({ page }) => {
      test.setTimeout(180_000);
      await limpio(page, tema);
      await guiaVirtual(page, 8);
      await sinScrollLateral(page, 412);
      await page.screenshot({ path: test.info().outputPath(`virtual-p8-${tema}.png`) });
      await terminarVirtual(page);
      await expect(page.locator('.fiesta [data-ir-banco]')).toBeVisible();
      await page.screenshot({ path: test.info().outputPath(`virtual-p8-fin-${tema}.png`) });
    });
  }
});
