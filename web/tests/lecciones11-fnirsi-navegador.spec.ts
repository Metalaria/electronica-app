// 2.3 (fnirsi23): «Aprenda a usar el FNIRSI 2C53T» in the browser, on a phone (360 px, touch): the course «Taller e
// instrumentos» lists the part after the Brymen's with its seven lessons; cards done on the drawn FNIRSI with its keys
// (MENU held for the mode screen; PRM's grid and a measurement chosen in it; MOVE in the multimeter; the blue key held
// in the generator). No horizontal scroll. The build must carry the lessons (lecciones11.mjs run with EPA_LIBRO on the
// build's libro/ folder, lesson by lesson).
//   PLAYWRIGHT_BROWSERS_PATH=/tmp/claude-0/pwb EPA_GRUPO=lecciones11 EPA_PRUEBAS=lecciones11-fnirsi npx playwright test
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
const fnirsi = (page: Page) => page.locator('[data-widget-instrumento="fnirsi"]');
/** A press of one of the drawn instrument's keys (pointer down and up; held for 1,2 s when `larga`). */
async function pulsar(page: Page, id: string, larga = false) {
  const b = id.startsWith('flecha:') ? fnirsi(page).locator(`[data-recorrido="fnirsi-flecha"][aria-label="${id.slice(7)}"]`) : fnirsi(page).locator(`[data-recorrido="fnirsi-${id}"]`);
  await b.scrollIntoViewIfNeeded();
  const caja = (await b.boundingBox())!;
  await page.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(larga ? 1200 : 60);
  await page.mouse.up();
  await page.waitForTimeout(60);
}

test('el curso «Taller e instrumentos» lista la parte del FNIRSI tras la del Brymen, con sus siete lecciones', async ({ page }) => {
  await preparar(page, 'claro');
  await page.goto('#/cursos/taller');
  await page.locator('[data-vista="lista"]').click();
  const parte = page.locator('[data-curso="taller"] [data-capitulo="fnirsi"]');
  await expect(parte).toBeVisible();
  await expect(parte.locator('.nombre')).toContainText('Aprenda a usar el FNIRSI 2C53T');
  await expect(parte.locator('.cuenta')).toHaveText('0/7');
  const orden = await page.locator('[data-curso="taller"] [data-capitulo]').evaluateAll((xs) => xs.map((x) => x.getAttribute('data-capitulo')));
  expect(orden.indexOf('fnirsi')).toBe(orden.indexOf('brymen') + 1);
  await parte.locator('.cab-cap').click();
  await expect(parte.locator('.lecciones li')).toHaveCount(7);
  await sinScroll(page);
});

test('primer contacto: MENU mantenida abre la pantalla de modos', async ({ page }) => {
  await preparar(page, 'sepia');
  await page.goto('#/leccion/fnirsi/fnirsi-primer-contacto/1');
  await expect(page.locator('[data-tarjeta="explore-modos"]')).toBeVisible();
  await expect(fnirsi(page)).toBeVisible();
  await expect(objetivo(page)).toHaveAttribute('data-objetivo', 'pendiente');
  await expect(boton(page)).toBeDisabled();
  // (a short press does not change mode)
  await pulsar(page, 'menu');
  await expect(objetivo(page)).toHaveAttribute('data-objetivo', 'pendiente');
  await pulsar(page, 'menu', true);
  await expect(objetivo(page)).toHaveAttribute('data-objetivo', 'logrado');
  await sinScroll(page);
});

test('los paneles: PRM abre la rejilla y en ella se elige Amp', async ({ page }) => {
  await preparar(page, 'oscuro');
  await page.goto('#/leccion/fnirsi/fnirsi-paneles/6');
  await expect(page.locator('[data-tarjeta="explore-medidas"]')).toBeVisible();
  await expect(objetivo(page)).toHaveAttribute('data-objetivo', 'pendiente');
  await pulsar(page, 'prm');
  for (let k = 0; k < 10; k++) await pulsar(page, 'flecha:▼');
  await pulsar(page, 'flecha:►');
  await expect(objetivo(page)).toHaveAttribute('data-objetivo', 'logrado');
  await sinScroll(page);
});

test('el multímetro: MOVE pasa la tensión a alterna', async ({ page }) => {
  await preparar(page, 'claro');
  await page.goto('#/leccion/fnirsi/fnirsi-multimetro/2');
  await expect(page.locator('[data-tarjeta="explore-alterna"]')).toBeVisible();
  await expect(fnirsi(page).locator('[data-fnirsi-leccion]')).toHaveAttribute('data-entrada-fnirsi', 'tension');
  await expect(objetivo(page)).toHaveAttribute('data-objetivo', 'pendiente');
  await pulsar(page, 'move');
  await expect(objetivo(page)).toHaveAttribute('data-objetivo', 'logrado');
  await sinScroll(page);
});

test('el generador: la tecla azul mantenida arranca la salida', async ({ page }) => {
  await preparar(page, 'sepia');
  await page.goto('#/leccion/fnirsi/fnirsi-generador/4');
  await expect(page.locator('[data-tarjeta="explore-salida"]')).toBeVisible();
  await expect(fnirsi(page).locator('[data-fnirsi-leccion]')).toHaveAttribute('data-modo-fnirsi', 'gen');
  await expect(objetivo(page)).toHaveAttribute('data-objetivo', 'pendiente');
  // (short, the blue key goes one level in: the output stays stopped)
  await pulsar(page, 'run');
  await expect(objetivo(page)).toHaveAttribute('data-objetivo', 'pendiente');
  await pulsar(page, 'run', true);
  await expect(objetivo(page)).toHaveAttribute('data-objetivo', 'logrado');
  await sinScroll(page);
});
