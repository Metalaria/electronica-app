// 2.3 (brymen23): «Aprenda a usar el Brymen BM869s» in the browser, on a phone (360 px, touch): the course «Taller e
// instrumentos» lists the part after chapter 53 with its eight lessons; the first lesson's cards are done on the drawn
// Brymen (the selector turned from OFF to V⎓, the red lead moved to mA µA until «InEr», RANGE short and long); the
// buttons lesson's power-on option with SELECT held; the recording lesson's CREST catching the dip. No horizontal scroll.
// The build must carry the lessons (lecciones11.mjs run with EPA_LIBRO on the build's libro/ folder).
//   PLAYWRIGHT_BROWSERS_PATH=/tmp/claude-0/pwb EPA_GRUPO=lecciones11 EPA_PRUEBAS=lecciones11-brymen npx playwright test
import { test, expect, type Page } from '@playwright/test';

test.use({ viewport: { width: 360, height: 740 }, hasTouch: true });

async function preparar(page: Page, tema: 'claro' | 'oscuro' | 'sepia') {
  await page.context().route('https://api.github.com/**', (r) => r.fulfill({ status: 404, body: '{}' }));
  await page.addInitScript((t) => {
    if (!sessionStorage.getItem('preparado')) {
      sessionStorage.setItem('preparado', '1');
      localStorage.clear();
      localStorage.setItem('epa:sinc-ajustes', JSON.stringify({ auto: false }));
      localStorage.setItem('epa:prefs', JSON.stringify({ tema: t, tam: 18, sonido: false, vibracion: false }));
    }
  }, tema);
}
const boton = (page: Page) => page.locator('[data-continuar]');
const objetivo = (page: Page) => page.locator('[data-objetivo]');
const sinScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
const brymen = (page: Page) => page.locator('[data-widget-instrumento="brymen"]');
/** A short press of one of the drawn meter's buttons (`pulsacion`: pointer down and up). */
async function pulsar(page: Page, id: string, larga = false) {
  const b = brymen(page).locator(`[data-recorrido="brymen-${id}"]`);
  await b.scrollIntoViewIfNeeded();
  const caja = (await b.boundingBox())!;
  await page.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
  await page.mouse.down();
  if (larga) await page.waitForTimeout(1200);
  await page.mouse.up();
}

test('el curso «Taller e instrumentos» lista la parte del Brymen tras el capítulo 53, con sus ocho lecciones', async ({ page }) => {
  await preparar(page, 'claro');
  await page.goto('#/cursos/taller');
  await page.locator('[data-vista="lista"]').click();
  const parte = page.locator('[data-curso="taller"] [data-capitulo="brymen"]');
  await expect(parte).toBeVisible();
  await expect(parte.locator('.nombre')).toContainText('Aprenda a usar el Brymen BM869s');
  await expect(parte.locator('.cuenta')).toHaveText('0/8');
  const orden = await page.locator('[data-curso="taller"] [data-capitulo]').evaluateAll((xs) => xs.map((x) => x.getAttribute('data-capitulo')));
  expect(orden.indexOf('brymen')).toBe(orden.indexOf('cap53') + 1);
  await parte.locator('.cab-cap').click();
  await expect(parte.locator('.lecciones li')).toHaveCount(8);
  await sinScroll(page);
});

test('primer contacto: encenderlo, el borne equivocado y RANGE breve y largo', async ({ page }) => {
  await preparar(page, 'sepia');
  await page.goto('#/leccion/brymen/brymen-primer-contacto/1');
  await expect(page.locator('[data-tarjeta="explore-encender"]')).toBeVisible();
  await expect(brymen(page)).toBeVisible();
  await expect(objetivo(page)).toHaveAttribute('data-objetivo', 'pendiente');
  await expect(boton(page)).toBeDisabled();
  await brymen(page).locator('[aria-label="Selector en V⎓"]').click();
  await expect(objetivo(page)).toHaveAttribute('data-objetivo', 'logrado');
  await expect(brymen(page).locator('[data-lectura-brymen]')).toHaveAttribute('aria-label', /(3,99|4,00)\d* voltios/);
  await sinScroll(page);
  await boton(page).click();

  await expect(page.locator('[data-tarjeta="explore-inerr"]')).toBeVisible();
  await brymen(page).locator('[aria-label="Mover la punta roja al borne mA µA"]').click();
  await expect(objetivo(page)).toHaveAttribute('data-objetivo', 'logrado');
  await expect(brymen(page).locator('[data-lectura-brymen]')).toHaveAttribute('aria-label', /InEr/);
  await sinScroll(page);
});

test('RANGE breve y largo: AUTO se apaga y vuelve', async ({ page }) => {
  await preparar(page, 'oscuro');
  await page.goto('#/leccion/brymen/brymen-primer-contacto/6');
  await expect(page.locator('[data-tarjeta="explore-auto"]')).toBeVisible();
  await expect(objetivo(page)).toHaveAttribute('data-objetivo', 'pendiente');
  await pulsar(page, 'range');
  await expect(brymen(page).locator('[data-lectura-brymen]')).not.toHaveAttribute('aria-label', /AUTO/);
  await pulsar(page, 'range', true);
  await expect(objetivo(page)).toHaveAttribute('data-objetivo', 'logrado');
  await sinScroll(page);
});

test('los botones: encender con SELECT pulsado desactiva el apagado automático', async ({ page }) => {
  await preparar(page, 'claro');
  await page.goto('#/leccion/brymen/brymen-botones/4');
  await expect(page.locator('[data-tarjeta="explore-sin-apo"]')).toBeVisible();
  await expect(objetivo(page)).toHaveAttribute('data-objetivo', 'pendiente');
  await page.locator('[data-encender="select"]').click();
  await expect(objetivo(page)).toHaveAttribute('data-objetivo', 'logrado');
  await sinScroll(page);
});

test('el registro: CREST caza la caída que REC apenas ve', async ({ page }) => {
  await preparar(page, 'sepia');
  await page.goto('#/leccion/brymen/brymen-registro/5');
  await expect(page.locator('[data-tarjeta="explore-crest"]')).toBeVisible();
  await pulsar(page, 'crest');
  await page.waitForTimeout(500);
  await pulsar(page, 'crest');
  await expect(objetivo(page)).toHaveAttribute('data-objetivo', 'logrado');
  await expect(brymen(page).locator('[data-lectura-brymen]')).toHaveAttribute('aria-label', /3[,.]1/);
  await sinScroll(page);
});
