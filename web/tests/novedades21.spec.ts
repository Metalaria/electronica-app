// 2.1 (owner's item 10): «Novedades de la 2.1» — shown once on a device an earlier version used (the data's seal says
// 2.0 or older, and there is some progress or preference), never on a fresh install, never over a lesson; a non-modal
// dialog that takes the focus, closed with «Entendido» or Esc for good (the device-local key epa:novedades-21, outside
// the synchronised data).
// 3.0 (point 6): the note is the 3.0 one — the new navigation — on a device used by any version before 3.0 (its own key
// epa:novedades-30; closing it marks the 2.1 one too).
// 3.1 (owner, 4-dic-2026): a device of 3.0 gets the 3.1 note (the FNIRSI's key orders and the PRM guard; key
// epa:novedades-31); an older one gets the 3.0 note with the 3.1 news as its last item; closing either marks all three.
import { expect, test, type Browser, type Page } from '@playwright/test';
import { ESQUEMAS } from '../src/lib/esquemas';

const CLAVE = 'epa:novedades-30';

/** A device a 2.0 app used: its seal and some reading progress (once per context: reloads keep what the app wrote). */
async function usado(page: Page, app = '2.0.0', tema = 'oscuro'): Promise<void> {
  await page.addInitScript(
    ({ app, almacenes, tema }) => {
      if (sessionStorage.getItem('sembrado21')) return;
      sessionStorage.setItem('sembrado21', '1');
      localStorage.setItem('epa:esquemas', JSON.stringify({ formato: 'epa-esquemas', app, almacenes }));
      localStorage.setItem('epa:prefs', JSON.stringify({ tema, tam: 18 }));
      localStorage.setItem('epa:leidas', JSON.stringify({ cap05: { 'sec-5.1': Date.now() - 1000 } }));
      localStorage.setItem('epa:sinc-ajustes', JSON.stringify({ auto: false }));
    },
    { app, almacenes: ESQUEMAS, tema },
  );
}

const nota = (page: Page) => page.getByRole('dialog', { name: 'La 3.0 ordena la aplicación para aprender, montar y medir' });
const nota31 = (page: Page) => page.getByRole('dialog', { name: 'La 3.1 pulsa por usted las teclas del FNIRSI' });

test('instalación nueva: no aparece, y queda marcada para no aparecer después', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('#/');
  await expect(page.locator('nav.carril')).toBeVisible();
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), CLAVE)).toBe('1');
  await expect(nota(page)).toHaveCount(0);
  // the reader reads a little: on the next start it still does not appear
  await page.goto('#/cap05');
  await page.waitForTimeout(800);
  await page.reload();
  await expect(page.locator('nav.carril')).toBeVisible();
  await page.waitForTimeout(800);
  await expect(nota(page)).toHaveCount(0);
});

test('un dispositivo de la 2.0: aparece una vez, con el foco, y Esc la cierra para siempre', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await usado(page);
  await page.goto('#/');
  const n = nota(page);
  await expect(n).toBeVisible();
  // a screen reader gets its title and its text: the dialog has the focus, a name and a description
  await expect(n).toBeFocused();
  await expect(n).toHaveAttribute('aria-describedby', 'novedades21-texto');
  await expect(n).toContainText('Cinco destinos');
  await expect(n).toContainText('Montar (Prácticas, Simulador, Protoboard, Calculadoras, Proyectos)');
  await expect(n).toContainText('Cómo la hace');
  await expect(n).toContainText('botón del banco');
  await expect(n).toContainText('códigos QR del libro');
  // not modal: the page stays usable behind it
  await expect(n).toHaveAttribute('aria-modal', 'false');
  // the keyboard reaches its buttons
  await page.keyboard.press('Tab');
  await expect(n.getByRole('button', { name: 'Entendido' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(n).toHaveCount(0);
  // the focus goes to the page, not to <body>
  await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('main'))).toBe(true);
  expect(await page.evaluate((k) => localStorage.getItem(k), CLAVE)).toBe('1');
  await page.reload();
  await expect(page.locator('nav.carril')).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(nota(page)).toHaveCount(0);
  // the 2.1 note is marked as seen too
  expect(await page.evaluate(() => localStorage.getItem('epa:novedades-21'))).toBe('1');
});

test('un dispositivo de la 2.5 también la ve (la navegación cambió en la 3.0)', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await usado(page, '2.5.0');
  await page.goto('#/');
  await expect(nota(page)).toBeVisible();
});

test('«Entendido» la cierra; «Ver la guía» lleva a la navegación de la guía; nada entra en los datos sincronizados', async ({ browser }) => {
  for (const boton of ['Entendido', 'Ver la guía'] as const) {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    const page = await ctx.newPage();
    await usado(page, '2.0.0', 'sepia');
    await page.goto('#/');
    await expect(nota(page)).toBeVisible();
    if (boton === 'Entendido') await nota(page).getByRole('button', { name: 'Entendido' }).click();
    else {
      await nota(page).getByRole('link', { name: 'Ver la guía' }).click();
      await expect(page).toHaveURL(/#\/guia\/primeros-pasos\/navegar$/);
    }
    await expect(nota(page)).toHaveCount(0);
    expect(await page.evaluate((k) => localStorage.getItem(k), CLAVE)).toBe('1');
    // the mark is not a store of the app's data: not in the seal's list
    const sello = await page.evaluate(() => JSON.parse(localStorage.getItem('epa:esquemas') ?? '{}'));
    expect(Object.keys(sello.almacenes ?? {})).not.toContain('novedades-21');
    expect(Object.keys(sello.almacenes ?? {})).not.toContain('novedades-30');
    await ctx.close();
  }
});

test('3.1: un dispositivo de la 3.0 ve la nota de la 3.1 una vez; uno de la 2.5, la de la 3.0 con lo de la 3.1 al final', async ({ browser }) => {
  for (const app of ['3.0.0', '3.0.1'] as const) {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    const page = await ctx.newPage();
    await usado(page, app);
    await page.goto('#/');
    const n = nota31(page);
    await expect(n).toBeVisible();
    await expect(n).toBeFocused();
    await expect(n).toContainText('parche 9 con órdenes de tecla');
    await expect(n).toContainText('Dejar que la aplicación pulse teclas del FNIRSI');
    await expect(n).toContainText('referencia de PRM');
    await expect(nota(page)).toHaveCount(0);
    // the 3.0 note is not due any more on this device
    expect(await page.evaluate((k) => localStorage.getItem(k), CLAVE)).toBe('1');
    await n.getByRole('button', { name: 'Entendido' }).click();
    await expect(n).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('epa:novedades-31'))).toBe('1');
    await page.reload();
    await expect(page.locator('nav.carril')).toBeVisible();
    await page.waitForTimeout(800);
    await expect(nota31(page)).toHaveCount(0);
    await ctx.close();
  }
  // a 2.5 device: the 3.0 note, with the 3.1 news last; closing it marks the 3.1 one too
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const page = await ctx.newPage();
  await usado(page, '2.5.0');
  await page.goto('#/');
  await expect(nota(page)).toBeVisible();
  await expect(nota(page).locator('[data-novedades31]')).toContainText('Y en la 3.1');
  await nota(page).getByRole('button', { name: 'Entendido' }).click();
  expect(await page.evaluate(() => localStorage.getItem('epa:novedades-31'))).toBe('1');
  await page.reload();
  await expect(page.locator('nav.carril')).toBeVisible();
  await page.waitForTimeout(800);
  await expect(nota31(page)).toHaveCount(0);
  await ctx.close();
  // data of 3.1 already: nothing
  const ctx2 = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const p2 = await ctx2.newPage();
  await usado(p2, '3.1.0');
  await p2.goto('#/');
  await expect(p2.locator('nav.carril')).toBeVisible();
  await expect.poll(() => p2.evaluate(() => localStorage.getItem('epa:novedades-31'))).toBe('1');
  await expect(nota31(p2)).toHaveCount(0);
  await ctx2.close();
});

test('datos ya de la 3.0, o de la 2.0 sin nada del lector: no aparece', async ({ browser }) => {
  // (data sealed by 3.0.0 or a later 3.0.x: the note compares with 3.0.0 and is not shown again)
  for (const caso of ['3.0', '3.0.1', 'vacio'] as const) {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    const page = await ctx.newPage();
    if (caso === '3.0') await usado(page, '3.0.0');
    else if (caso === '3.0.1') await usado(page, '3.0.1');
    else {
      await page.addInitScript((almacenes) => {
        if (sessionStorage.getItem('sembrado21')) return;
        sessionStorage.setItem('sembrado21', '1');
        localStorage.setItem('epa:esquemas', JSON.stringify({ formato: 'epa-esquemas', app: '2.0.0', almacenes }));
      }, ESQUEMAS);
    }
    await page.goto('#/');
    await expect(page.locator('nav.carril')).toBeVisible();
    await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), CLAVE)).toBe('1');
    await expect(nota(page), caso).toHaveCount(0);
    await ctx.close();
  }
});

async function telefono(browser: Browser) {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 3.5, isMobile: true, hasTouch: true });
  return { ctx, page: await ctx.newPage() };
}

test('nunca encima de una lección: espera a que termine; en el teléfono, sobre la barra de abajo', async ({ browser }) => {
  const { ctx, page } = await telefono(browser);
  await usado(page);
  await page.goto('#/leccion/cap01/sec-1.4');
  await expect(page.locator('main h1, main [data-paso], main .leccion').first()).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(1000);
  await expect(nota(page)).toHaveCount(0);
  // out of the lesson: it appears, above the bottom bar, inside the screen
  await page.evaluate(() => (location.hash = '#/'));
  const n = nota(page);
  await expect(n).toBeVisible();
  const caja = (await n.boundingBox())!;
  const barra = (await page.locator('nav.pestanas[aria-label="Secciones de la aplicación"]').boundingBox())!;
  expect(caja.y + caja.height).toBeLessThanOrEqual(barra.y);
  expect(caja.x).toBeGreaterThanOrEqual(0);
  expect(caja.x + caja.width).toBeLessThanOrEqual(412);
  for (const b of await n.locator('a, button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(48);
  await n.getByRole('button', { name: 'Entendido' }).tap();
  await expect(n).toHaveCount(0);
  await ctx.close();
});

test('axe (contraste incluido) en la nota, en claro, sepia y oscuro', async ({ browser }) => {
  const { axe, sinHallazgos } = await import('./accesibilidad10-comun');
  for (const tema of ['claro', 'sepia', 'oscuro']) {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    const page = await ctx.newPage();
    await usado(page, '2.0.0', tema);
    await page.goto('#/');
    await expect(nota(page)).toBeVisible();
    await page.waitForTimeout(400);
    sinHallazgos(await axe(page, '[data-novedades21]'), `novedades · ${tema}`);
    await ctx.close();
  }
});

test('3.1: axe (contraste incluido) en la nota de la 3.1, en claro, sepia y oscuro', async ({ browser }) => {
  const { axe, sinHallazgos } = await import('./accesibilidad10-comun');
  for (const tema of ['claro', 'sepia', 'oscuro']) {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    const page = await ctx.newPage();
    await usado(page, '3.0.0', tema);
    await page.goto('#/');
    await expect(nota31(page)).toBeVisible();
    await page.waitForTimeout(400);
    sinHallazgos(await axe(page, '[data-novedades21]'), `novedades 3.1 · ${tema}`);
    await ctx.close();
  }
});
