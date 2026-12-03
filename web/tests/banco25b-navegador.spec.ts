// 2.5 (app25b) in the browser: points 1, 3 and 5 of the nine.
//   - one «Banco» (#/banco): the Taller tab «Banco» is current on #/banco and on every #/instrumentos… route; the four
//     intents in the order of what is connected (nothing; then the Brymen through the fake cable); the links to the
//     routes that already existed (practices, labs, assemblies, the virtual breadboard, the lessons, «Caracterizar el
//     banco»), each still opening its page; #/banco/registros; the book's labels still land where they did;
//   - the first run (#/banco/empezar): the Brymen's step done by its first reading, the FNIRSI's and the link's by the
//     fake link (patch 8: its capabilities and «M.6 y M.8» said), a step skipped, the place kept after a reload and on
//     «Banco» («Seguir donde lo dejó»), the stored state the synchronised store reads;
//   - the full-screen view: #/banco/pantalla (the Brymen's reading large, the FNIRSI's mode, Esc back to #/banco), and
//     over a practice of chapter 21 («Atrás» closes it, the practice stays);
//   - the phone (412 × 915) in the dark and sepia themes and the desktop: no sideways scroll, axe on each page and on the
//     view. With EPA_CAPTURAS25B=<folder> it saves the screenshots there.
//   PLAYWRIGHT_BROWSERS_PATH=/tmp/claude-0/pwb EPA_GRUPO=banco25b npx playwright test tests/banco25b-navegador.spec.ts
import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { asentar, axe, limpio, sinHallazgos } from './accesibilidad10-comun';
import { construirPaquete } from '../src/lib/brymen-real/protocolo.ts';
import { MULTIMETRO } from './fnirsi-real-datos.ts';

const CAPTURAS = process.env.EPA_CAPTURAS25B ?? '';
const deHex = (h: string) => Array.from(Buffer.from(h, 'hex'));
const PAQUETE_5V = Array.from(construirPaquete({ principal: '4.8712', unidad: 'V', dc: true, auto: true }));

async function ir(page: Page, ruta: string) {
  await page.goto(`/#${ruta}`);
  await asentar(page);
}

/** The fake Brymen cable (lib/brymen-real/transporte.ts), answering with `paquete` once connected. */
async function brymenFalso(page: Page, paquete: number[] | null = PAQUETE_5V) {
  await page.addInitScript((p) => {
    (window as unknown as { __epaBrymenFalso: unknown }).__epaBrymenFalso = { respuesta: p, fija: true };
  }, paquete);
}

/** The fake FNIRSI link (lib/fnirsi-real/transporte.ts): patch 8, its «USB Wave» entry, in the multimeter (9 V). */
async function fnirsiFalso(page: Page, modo = 1) {
  await page.addInitScript(
    ([m, e]) => {
      (window as unknown as { __epaFnirsiFalso: unknown }).__epaFnirsiFalso = { modo: m, parche: 8, entradaUsb: 14, eventos: [e], repetir: true };
    },
    [modo, deHex(MULTIMETRO.pila9V!)] as const,
  );
}

const sinScroll = async (page: Page, ancho: number) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(ancho);

test.describe('escritorio', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'escritorio'));

  test('Banco: la pestaña única, las cuatro intenciones por lo conectado y los enlaces de siempre', async ({ page }) => {
    await limpio(page, 'oscuro');
    await brymenFalso(page);
    await ir(page, '/banco');
    await expect(page.getByRole('heading', { level: 1, name: 'Banco' })).toBeVisible();
    const pestana = page.locator('header.barra nav.grupo-pestanas a[aria-current="page"]');
    await expect(pestana).toHaveText('Banco');
    // nothing connected: learning first, measuring after the practices
    const orden = () => page.locator('[data-intencion]').evaluateAll((s) => s.map((x) => x.getAttribute('data-intencion')));
    await expect.poll(orden).toEqual(['aprender', 'montar', 'medir', 'registros']);
    // the Brymen through the fake cable: the practices first, its guides on the breadboard first in each practice
    await page.locator('[data-conectar-brymen]').click();
    await expect(page.locator('[data-aparato="brymen"]')).toHaveAttribute('data-situacion', 'conectado', { timeout: 15_000 });
    await expect.poll(orden).toEqual(['montar', 'aprender', 'medir', 'registros']);
    const p1 = page.locator('[data-practica-libro="1"]');
    await p1.locator('summary').click();
    await expect(p1.locator('[data-forma]').first()).toHaveAttribute('data-forma', 'montaje');
    await expect(p1.locator('a[href="#/instrumentos/montaje/1"]')).toBeVisible();
    await expect(p1.locator('a[href="#/instrumentos/laboratorio/1"]')).toBeVisible();
    await expect(p1.locator('a[href="#/instrumentos/practica/1"]')).toBeVisible();
    await expect(p1.locator('a[href="#/protoboard/practica/1"]')).toBeVisible();
    await expect(page.locator('[data-practica-libro]')).toHaveCount(12);
    sinHallazgos(await axe(page, '[data-banco]'), 'Banco');
    if (CAPTURAS) await page.screenshot({ path: path.join(CAPTURAS, 'banco-escritorio-oscuro.png'), fullPage: true });
    // the routes that already existed: each opens, under the same tab
    await ir(page, '/instrumentos');
    await expect(page.getByRole('heading', { level: 1, name: 'Instrumentos' })).toBeVisible();
    await expect(pestana).toHaveText('Banco');
    await ir(page, '/instrumentos/caracterizar');
    await expect(page.getByRole('heading', { level: 1, name: 'Caracterizar el banco' })).toBeVisible();
    await expect(pestana).toHaveText('Banco');
    await page.goto('/#/abrir/pracM-8');
    await expect(page).toHaveURL(/#\/instrumentos\/caracterizar\/8$/, { timeout: 30_000 });
    await ir(page, '/banco/registros');
    await expect(page.getByRole('heading', { level: 1, name: 'Abrir registros' })).toBeVisible();
    await expect(page.locator('[data-abrir-registros]')).toBeVisible();
    sinHallazgos(await axe(page, '[data-banco]'), 'Abrir registros');
  });

  test('primer arranque: pasos hechos por los aparatos, uno saltado, y el sitio recordado', async ({ page }) => {
    await limpio(page, 'sepia');
    await brymenFalso(page);
    await fnirsiFalso(page);
    await ir(page, '/banco');
    await expect(page.locator('[data-arranque-tarjeta]')).toHaveAttribute('data-arranque-tarjeta', 'nuevo');
    await page.locator('[data-arranque-ir]').click();
    await expect(page).toHaveURL(/#\/banco\/empezar$/);
    await asentar(page, 300);
    const pa = page.locator('[data-primer-arranque]');
    await expect(pa).toHaveAttribute('data-primer-arranque', 'brymen');
    // step 1: the Brymen's first reading marks it done
    await page.locator('[data-brymen-real]').getByRole('button', { name: 'Conectar el Brymen real' }).click();
    await expect(page.locator('[data-paso-hecho]')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('[data-paso="brymen"]')).toHaveAttribute('data-situacion', 'hecho');
    await page.locator('[data-siguiente]').click();
    await expect(pa).toHaveAttribute('data-primer-arranque', 'fnirsi');
    // step 2: the link identified
    await page.locator('[data-fnirsi-real]').getByRole('button', { name: 'Conectar el FNIRSI real' }).click();
    await expect(page.locator('[data-paso="fnirsi"]')).toHaveAttribute('data-situacion', 'hecho', { timeout: 15_000 });
    // step 3 is done with it: patch 8, its capabilities and what M.6 and M.8 need
    await expect(page.locator('[data-paso="enlace"]')).toHaveAttribute('data-situacion', 'hecho');
    await page.locator('[data-siguiente]').click();
    await expect(page.locator('[data-enlace-parche]')).toHaveText('8');
    await expect(page.locator('[data-capacidad="ondas"]')).toHaveAttribute('data-tiene', 'true');
    await expect(page.locator('[data-capacidad="entrada-usb"]')).toHaveAttribute('data-tiene', 'true');
    await expect(page.locator('[data-falta-m6m8="no"]')).toBeVisible();
    sinHallazgos(await axe(page, '[data-primer-arranque]'), 'primer arranque, enlace');
    if (CAPTURAS) await page.screenshot({ path: path.join(CAPTURAS, 'arranque-enlace-escritorio-sepia.png'), fullPage: true });
    // step 4 skipped: on to M.8
    await page.locator('[data-siguiente]').click();
    await expect(pa).toHaveAttribute('data-primer-arranque', 'm6');
    await expect(page.locator('[data-abrir-practica="M.6"]')).toHaveAttribute('href', '#/instrumentos/caracterizar/6');
    await page.locator('[data-saltar]').click();
    await expect(pa).toHaveAttribute('data-primer-arranque', 'm8');
    await expect(page.locator('[data-paso="m6"]')).toHaveAttribute('data-situacion', 'saltado');
    // kept: a reload opens it where it was; the stored state is the store's
    await expect
      .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('epa:banco-primer-arranque') ?? '{}').estado?.paso))
      .toBe('m8');
    await page.reload();
    await asentar(page, 300);
    await expect(pa).toHaveAttribute('data-primer-arranque', 'm8');
    await page.locator('[data-mas-tarde]').click();
    await expect(page).toHaveURL(/#\/banco$/);
    await expect(page.locator('[data-arranque-tarjeta]')).toHaveAttribute('data-arranque-tarjeta', 'empezado');
    await expect(page.locator('[data-arranque-ir]')).toHaveText('Seguir donde lo dejó');
    // the last step: the proposals, and «Terminar»
    await page.locator('[data-arranque-ir]').click();
    await page.locator('[data-paso="practicas"]').click();
    // (after the reload nothing is connected: no assembly on the breadboard proposed, the practices on the bench are)
    await expect(page.locator('[data-propuesta="practicas"]')).toHaveAttribute('href', '#/instrumentos');
    await expect(page.locator('[data-propuesta="montaje-1"]')).toHaveCount(0);
    await page.locator('[data-terminar]').click();
    await page.locator('[data-mas-tarde]').click();
    await expect(page.locator('[data-arranque-tarjeta]')).toHaveAttribute('data-arranque-tarjeta', 'terminado');
  });

  test('vista de banco: por su ruta, con la lectura en grande y el modo del FNIRSI; Esc vuelve a Banco', async ({ page }) => {
    await limpio(page, 'oscuro');
    await brymenFalso(page);
    await fnirsiFalso(page, 2);
    await ir(page, '/banco/pantalla');
    const vista = page.locator('dialog[data-pantalla-banco]');
    await expect(vista).toBeVisible();
    await expect(vista.getByRole('heading', { name: 'Vista de banco' })).toBeVisible();
    await vista.locator('[data-tarjeta="brymen"]').getByRole('button', { name: 'Conectar el Brymen' }).click();
    await expect(vista.locator('[data-valor-brymen]')).toHaveText('4,8712 V ⎓', { timeout: 15_000 });
    await vista.locator('[data-tarjeta="fnirsi"]').getByRole('button', { name: 'Conectar el FNIRSI' }).click();
    // (out of the multimeter, its card says the mode instead of a reading; patch 8 holds the link: said under it)
    await expect(vista.locator('[data-tarjeta="fnirsi"]')).toContainText('El FNIRSI está en el osciloscopio', { timeout: 15_000 });
    await expect(vista.locator('[data-modo-fnirsi]')).toContainText('El enlace se mantiene al cambiar de modo');
    sinHallazgos(await axe(page, 'dialog[data-pantalla-banco]'), 'vista de banco');
    if (CAPTURAS) await page.screenshot({ path: path.join(CAPTURAS, 'pantalla-escritorio-oscuro.png') });
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/#\/banco$/);
    await expect(vista).toBeHidden();
  });

  test('vista de banco sobre una práctica: «Atrás» la cierra y la práctica sigue', async ({ page }) => {
    await limpio(page, 'sepia');
    await brymenFalso(page);
    await ir(page, '/instrumentos/practica/1');
    await page.locator('[data-abrir-vista-banco]').first().click();
    const vista = page.locator('dialog[data-pantalla-banco]').first();
    await expect(vista).toBeVisible();
    // the practice's band is offered under the readings
    await expect(vista.locator('[data-banda-pantalla]')).toBeVisible();
    await page.goBack();
    await expect(vista).toBeHidden();
    await expect(page).toHaveURL(/#\/instrumentos\/practica\/1$/);
    await expect(page.locator('[data-abrir-vista-banco]').first()).toBeVisible();
  });
});

test.describe('movil', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'movil', 'movil'));

  for (const tema of ['oscuro', 'sepia'] as const) {
    test(`en el teléfono, tema ${tema}: Banco, el primer arranque y la vista caben y se leen`, async ({ page }) => {
      await limpio(page, tema);
      await brymenFalso(page);
      for (const [ruta, nombre, sel] of [
        ['/banco', 'banco', '[data-banco]'],
        ['/banco/empezar', 'arranque', '[data-primer-arranque]'],
      ] as const) {
        await ir(page, ruta);
        await expect(page.locator(sel)).toBeVisible();
        await sinScroll(page, 412);
        sinHallazgos(await axe(page, sel), `${nombre} (${tema})`);
        if (CAPTURAS) await page.screenshot({ path: path.join(CAPTURAS, `${nombre}-movil-${tema}.png`), fullPage: true });
      }
      await ir(page, '/banco/pantalla');
      const vista = page.locator('dialog[data-pantalla-banco]');
      await vista.locator('[data-tarjeta="brymen"]').getByRole('button', { name: 'Conectar el Brymen' }).click();
      await expect(vista.locator('[data-valor-brymen]')).toHaveText('4,8712 V ⎓', { timeout: 15_000 });
      // upright: one card above the other; turned: side by side
      const [a, b] = await Promise.all(['brymen', 'fnirsi'].map((t) => vista.locator(`[data-tarjeta="${t}"]`).boundingBox()));
      expect(b!.y).toBeGreaterThan(a!.y + a!.height - 1);
      expect(await vista.evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true);
      sinHallazgos(await axe(page, 'dialog[data-pantalla-banco]'), `vista (${tema})`);
      if (CAPTURAS) await page.screenshot({ path: path.join(CAPTURAS, `pantalla-movil-${tema}.png`) });
      await page.setViewportSize({ width: 915, height: 412 });
      const [c, d] = await Promise.all(['brymen', 'fnirsi'].map((t) => vista.locator(`[data-tarjeta="${t}"]`).boundingBox()));
      expect(Math.abs(c!.y - d!.y)).toBeLessThan(2);
      expect(d!.x).toBeGreaterThan(c!.x + c!.width - 1);
      if (CAPTURAS) await page.screenshot({ path: path.join(CAPTURAS, `pantalla-movil-horizontal-${tema}.png`) });
    });
  }
});
