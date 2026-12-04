// 2.4 (banco24, app24a) in the browser: «Caracterizar el banco» (#/instrumentos/caracterizar):
//   - the page from Instrumentos: the ten practices of appendix M, the author's faults table from the reference file,
//     the bench profile shown and deleted (seeded in storage as the profile's own Guardado writes it);
//   - a practice's sheet: material, assembly, the checks before running (the FNIRSI not connected: «Empezar» off; the
//     Brymen through the fake cable in DC volts: its check passes) and the author's tables from the file, with
//     the Spanish decimal comma; the book's links pracM-N (#/abrir/pracM-10) land on the practice;
//   - axe on the page and on a practice; the phone at 412 px in the dark and sepia themes (no sideways scroll). With
//     EPA_CAPTURAS24=<folder> it also saves the screenshots of the page and of practices 8 and 10 there.
//   3.0 (point 6, app30e): the page is «Medir › Caracterizar» (from «Medir › Banco»); the bench profile is shown and
//   deleted in «Medir › Cuaderno › Perfil del banco», which the page links.
//   PLAYWRIGHT_BROWSERS_PATH=/tmp/claude-0/pwb EPA_GRUPO=banco24 npx playwright test tests/banco24-navegador.spec.ts
import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { asentar, axe, limpio, sinHallazgos } from './accesibilidad10-comun';
import { construirPaquete } from '../src/lib/brymen-real/protocolo.ts';
import { itemRecta, idPerfil } from '../src/lib/banco24/perfil.ts';

const CAPTURAS = process.env.EPA_CAPTURAS24 ?? '';
const RECTA = itemRecta('FNIRSI 2C53T', 'pracM-8', 0.8012e-3, -0.61e-3, 61, Date.UTC(2026, 11, 2, 12));
const PERFIL = { 'epa:banco-perfil': { version: 1, items: { [idPerfil('fnirsi', 'recta-generador')]: RECTA } } };

async function ir(page: Page, ruta: string) {
  await page.goto(`/#${ruta}`);
  await asentar(page);
}

test.describe('escritorio', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'escritorio'));

  test('la página: diez prácticas, los fallos del autor y el perfil, que se borra', async ({ page }) => {
    await limpio(page, 'claro', PERFIL);
    await ir(page, '/banco');
    await page.locator('[data-ir-caracterizar]').click();
    await expect(page).toHaveURL(/#\/instrumentos\/caracterizar$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Caracterizar el banco' })).toBeVisible();
    await expect(page.locator('[data-practica-banco]')).toHaveCount(10);
    await expect(page.locator('[data-practica-banco="10"]')).toContainText('La ley de una unión');
    await expect(page.locator('[data-fallos-autor] tbody tr')).toHaveCount(10);
    // (numbers with the decimal comma and the typographic minus)
    await expect(page.locator('[data-fallos-autor]')).toContainText('−0,0048 V');
    sinHallazgos(await axe(page, '[data-caracterizar]'), 'Caracterizar el banco');
    // the profile: one place, the bench notebook
    await page.locator('[data-perfil-enlace]').click();
    await expect(page).toHaveURL(/#\/instrumentos\/cuaderno\/perfil$/);
    const item = page.locator(`[data-perfil-item="${idPerfil('fnirsi', 'recta-generador')}"]`);
    await expect(item).toContainText('0,8012 mV por cuenta');
    await expect(item).toContainText('Práctica M.8');
    sinHallazgos(await axe(page, '[data-cuaderno]'), 'Cuaderno › Perfil del banco');
    await item.getByRole('button', { name: 'Borrar' }).click();
    await page.locator('[data-perfil-borrar-si]').click();
    await expect(page.locator('[data-perfil-vacio]')).toBeVisible();
    await expect.poll(() => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('epa:banco-perfil') ?? '{}').items ?? {}).length)).toBe(0);
  });

  test('una práctica: comprobaciones antes de empezar, el Brymen falso y las tablas del autor desde el fichero', async ({ page }) => {
    await limpio(page);
    await page.addInitScript(() => {
      (window as unknown as { __epaBrymenFalso: unknown }).__epaBrymenFalso = { respuesta: null, fija: true };
    });
    await ir(page, '/instrumentos/caracterizar/10');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('La ley de una unión');
    await expect(page.locator('[data-componente-practica="pracM-10"]')).toHaveCount(1);
    const panel = page.locator('[data-panel-ejecutar="p10"]');
    await expect(panel.locator('[data-comprobacion="no"]').first()).toContainText('Conecte el FNIRSI');
    await expect(panel.locator('[data-empezar]')).toBeDisabled();
    // the Brymen through the fake cable, in DC volts: its check passes
    await page.locator('[data-brymen-real]').first().getByRole('button', { name: 'Conectar el Brymen real' }).click();
    await page.evaluate((p) => {
      (window as unknown as { __epaBrymenFalso: { respuesta: number[] } }).__epaBrymenFalso.respuesta = p;
    }, Array.from(construirPaquete({ principal: '0.6156', unidad: 'V', dc: true, auto: true })));
    await expect(panel.locator('[data-comprobacion="ok"]')).toContainText('El Brymen está en tensión continua', { timeout: 15_000 });
    await expect(panel.locator('[data-empezar]')).toBeDisabled();
    // the author's table of the junctions, from the reference file
    const ref = page.locator('[data-referencia-autor="pracM-10"]');
    // (the unit is in the column header: «a 100 µA (V)»)
    await expect(ref.locator('[data-tabla-ref="uniones"]')).toContainText('0,5563');
    await expect(ref.locator('[data-tabla-ref="uniones"]')).toContainText('59,4');
    await expect(ref).toContainText('Lo que no está comprobado');
    // the figures the current needs, said with their origin
    await expect(page.locator('.cb')).toContainText('las medidas del autor (un ejemplar)');
    sinHallazgos(await axe(page, '[data-caracterizar]'), 'práctica M.10');
  });

  test('los enlaces del libro pracM-N llevan a la práctica', async ({ page }) => {
    await limpio(page);
    for (const n of [1, 8, 10]) {
      await page.goto(`/#/abrir/pracM-${n}`);
      await expect(page).toHaveURL(new RegExp(`#/instrumentos/caracterizar/${n}$`), { timeout: 30_000 });
      await expect(page.locator(`[data-caracterizar="${n}"]`)).toBeVisible();
    }
  });

  test('práctica 8: los cinco barridos y la tabla de tonos del autor', async ({ page }) => {
    await limpio(page);
    await ir(page, '/instrumentos/caracterizar/8');
    await expect(page.locator('[data-tipo-p8] option')).toHaveCount(5);
    await expect(page.locator('[data-tabla-ref="tonos"]')).toContainText('−0,51 %');
    await expect(page.locator('[data-tabla-ref="pulsos_calculado"]')).toContainText('−8,19 %');
    await page.locator('[data-tipo-p8]').selectOption('tonos');
    await expect(page.locator('[data-panel-ejecutar="p8-tonos"]')).toBeVisible();
  });
});

test.describe('movil', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'movil', 'movil'));

  for (const tema of ['oscuro', 'sepia'] as const) {
    test(`en el teléfono, tema ${tema}: la página y dos prácticas caben y se leen`, async ({ page }) => {
      await limpio(page, tema, PERFIL);
      for (const [ruta, nombre] of [
        ['/instrumentos/caracterizar', 'pagina'],
        ['/instrumentos/caracterizar/8', 'practica8'],
        ['/instrumentos/caracterizar/10', 'practica10'],
      ] as const) {
        await ir(page, ruta);
        await expect(page.locator('[data-caracterizar]')).toBeVisible();
        if (ruta.endsWith('8')) await expect(page.locator('[data-tabla-ref="tonos"]')).toBeVisible();
        const ancho = await page.evaluate(() => document.documentElement.scrollWidth);
        expect(ancho, ruta).toBeLessThanOrEqual(412);
        sinHallazgos(await axe(page, '[data-caracterizar]'), `${nombre} (${tema})`);
        if (CAPTURAS) await page.screenshot({ path: path.join(CAPTURAS, `${nombre}-${tema}.png`), fullPage: true });
      }
    });
  }
});
