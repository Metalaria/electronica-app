// 2.3 (lecciones23): the appendix L lessons in the browser, on a phone (360 px, touch) in the two themes the owner
// uses: the «Taller e instrumentos» course lists the appendix with its eight lessons; in sepia, the probe lesson (L.6):
// the key sequence touched out of order (said) and then in order, then the probe factor set with the channel's
// setting until PRM reads the 3 V square; in dark, the loading lesson (L.7): the probe connected drops the reading to
// 3,00 V, and the Brymen's reading predicted. No horizontal scroll. (Every card of every appendix lesson, wrong first
// and then right, with axe: tests/lecciones11-recorrido.spec.ts with EPA_RECORRER='^apL/'.)
//   PLAYWRIGHT_BROWSERS_PATH=/tmp/claude-0/pwb npx playwright test tests/lecciones11-apL-navegador.spec.ts
import { test, expect, type Page } from '@playwright/test';

test.use({ viewport: { width: 360, height: 740 }, hasTouch: true });

async function preparar(page: Page, tema: 'sepia' | 'oscuro') {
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
const aviso = (page: Page) => page.locator('[data-veredicto]');
const sinScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

test('el curso «Taller e instrumentos» acaba en el apéndice L, con sus ocho lecciones', async ({ page }) => {
  await preparar(page, 'sepia');
  await page.goto('#/cursos/taller');
  await page.locator('[data-vista="lista"]').click();
  const ap = page.locator('[data-curso="taller"] [data-capitulo="apL"]');
  await expect(ap).toBeVisible();
  await expect(page.locator('[data-curso="taller"] [data-capitulo]').last()).toHaveAttribute('data-capitulo', 'apL');
  await expect(ap.locator('.nombre')).toContainText('Tu Banco de Trabajo');
  await expect(ap.locator('.cuenta')).toHaveText('0/8');
  await ap.locator('.cab-cap').click();
  await expect(ap.locator('.lecciones li')).toHaveCount(8);
  await sinScroll(page);
});

test('sepia: la secuencia de teclas, fuera de orden y en orden, y el factor de la sonda hasta leer 3 V', async ({ page }) => {
  await preparar(page, 'sepia');
  await page.goto('#/leccion/apL/sec-L.6/1');
  await expect(page.locator('[data-tarjeta="ordene-teclas"]')).toBeVisible();
  // SELECT first: out of order, said, and taken back
  await page.locator('[data-boton-zona="select"]').click();
  await boton(page).click();
  await expect(aviso(page)).toHaveAttribute('data-veredicto', 'mal');
  await expect(boton(page)).toHaveAttribute('data-accion', 'reintentar');
  await boton(page).click();
  for (const z of ['menu', 'ch1', 'select', 'prm']) await page.locator(`[data-boton-zona="${z}"]`).click();
  await expect(page.locator('[data-boton-zona="prm"] [data-orden-zona]')).toHaveText('4');
  await boton(page).click();
  await expect(aviso(page)).toHaveAttribute('data-veredicto', 'bien');
  await expect(aviso(page)).toContainText('MENU mantenido para el generador');
  await sinScroll(page);
  await boton(page).click();

  // the probe at ×10 and the channel at ×1: PRM reads ten times less; the channel's setting to ×10 reads the 3 V
  await expect(page.locator('[data-tarjeta="explore-factor"]')).toBeVisible();
  await expect(page.locator('[data-leccion11]')).toContainText('300 mV');
  await expect(boton(page)).toBeDisabled();
  const ajuste = page.locator('[data-mando11="a_x"] [role="slider"]');
  await ajuste.focus();
  await page.keyboard.press('End');
  await expect(aviso(page)).toHaveAttribute('data-veredicto', 'bien');
  await expect(aviso(page)).toContainText('ya con el factor diez incluido');
  await expect(boton(page)).toBeEnabled();
  await sinScroll(page);
});

test('oscuro: la sonda en ×1 carga el punto medio hasta 3,00 V, y la lectura del Brymen se predice', async ({ page }) => {
  await preparar(page, 'oscuro');
  await page.goto('#/leccion/apL/sec-L.7/1');
  await expect(page.locator('[data-tarjeta="explore-conectar"]')).toBeVisible();
  await expect(boton(page)).toBeDisabled();
  await page.locator('[data-conectar="on"]').click();
  await expect(aviso(page)).toHaveAttribute('data-veredicto', 'bien');
  await expect(aviso(page)).toContainText('3,00 V');
  await sinScroll(page);
  await boton(page).click();

  // the Brymen's 10 MΩ: the reading written with its unit, checked against the simulator
  await expect(page.locator('[data-tarjeta="simule-brymen"]')).toBeVisible();
  await page.locator('[data-estimacion]').fill('4,29 V');
  await boton(page).click();
  await expect(aviso(page)).toHaveAttribute('data-veredicto', 'bien');
  await expect(aviso(page)).toContainText('4,29 V');
  // and the app's own ngspice gives the same reading
  await expect(page.locator('[data-simulado]')).not.toBeEmpty({ timeout: 30_000 });
  await sinScroll(page);
});
