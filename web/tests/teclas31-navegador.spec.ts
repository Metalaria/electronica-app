// 3.1 (owner, 4-dic-2026; link patch 9 built with `--key-orders`) in the browser, with the fake link (transporte.ts
// Falso, which answers KEY as the image does: lib/fnirsi-real/teclas-simuladas.ts; not a capture):
//   - «Banco»: the FNIRSI's card says «Órdenes de tecla: sí» (bit 7) or «no» (patch 8), and the setting «Dejar que la
//     aplicación pulse teclas del FNIRSI» (on by default) is kept in the store `banco-instrumentos` and said in the card;
//   - a practice's mode step (M.3 with the FNIRSI's multimeter): «Que la aplicación lo pase al multímetro» sends 17,
//     the link leaves the bus and comes back, and the line says what was done; without bit 7 there is no button;
//   - a recipe on the orders page (#/banco/ordenes, fixture tests/teclas31/figuras-medidas.json) through the real
//     connection: the generator → the multimeter (17), Automático → voltage (14), DC → AC (4), three readings; the run's
//     notes list the keys; every request reaching the link was a KEY with an allowed code;
//   - the safety review (M5): the mode step's button only while the bench uses the FNIRSI and the casilla is on;
//   - the owner's phone: no sideways scroll on «Banco»; axe on the panel.
//   PLAYWRIGHT_BROWSERS_PATH=… EPA_GRUPO=teclas31 npx playwright test tests/teclas31-navegador.spec.ts
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, type Page } from '@playwright/test';
import { asentar, axe, limpio, sinHallazgos } from './accesibilidad10-comun';
import { MULTIMETRO } from './fnirsi-real-datos.ts';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = readFileSync(path.join(AQUI, 'teclas31', 'figuras-medidas.json'), 'utf8');
const deHex = (h: string) => Array.from(Buffer.from(h, 'hex'));

type Falso = { teclasRecibidas?: number[]; multimetro?: { entrada: number; funcion: number }; modo?: number; aperturas?: number };

/** The fake link with patch 9 (or another), in `modo`, its multimeter's entry and function, the 9 V frame repeated. */
async function fnirsiFalso(page: Page, o: { parche?: number; ordenesTecla?: boolean; modo?: number; entrada?: number; funcion?: number } = {}) {
  await page.addInitScript(
    ([e, o]) => {
      (window as unknown as { __epaFnirsiFalso: unknown }).__epaFnirsiFalso = {
        parche: o.parche ?? 9,
        ordenesTecla: o.ordenesTecla ?? true,
        pantallasImagen: true,
        modo: o.modo ?? 1,
        entradaUsb: 17,
        eventos: [e],
        repetir: true,
        multimetro: { entrada: o.entrada ?? 1, funcion: o.funcion ?? 1 },
        reenumeracionMs: 1200,
      };
    },
    [deHex(MULTIMETRO.pila9V!), o] as const,
  );
}

const falso = (page: Page) => page.evaluate(() => (window as unknown as { __epaFnirsiFalso: Falso }).__epaFnirsiFalso);
const teclas = async (page: Page) => ((await falso(page)).teclasRecibidas ?? []).filter((c) => c !== 0);

async function ir(page: Page, ruta: string) {
  await page.goto(`/#${ruta}`);
  await asentar(page);
}

/** Connects the FNIRSI from «Banco» (the connection is one for the whole app). */
async function conectar(page: Page) {
  await ir(page, '/banco');
  const fn = page.locator('[data-banco] [data-tarjeta-estado="fnirsi"]');
  await fn.locator('[data-conectar="fnirsi"]').click();
  await expect(fn).toHaveAttribute('data-situacion', 'conectado', { timeout: 15_000 });
  return fn;
}

test.describe('escritorio', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'escritorio'));

  test('Banco: «Órdenes de tecla: sí», la casilla marcada por defecto, y el «no» del usuario guardado', async ({ page }) => {
    await limpio(page, 'oscuro');
    await fnirsiFalso(page);
    const fn = await conectar(page);
    await expect(fn.locator('[data-linea="teclas"] dd')).toContainText('sí: la aplicación puede cambiar el modo');
    await expect(fn.locator('[data-linea="pantallas"] dd')).toContainText('dos pantallas');
    const casilla = page.locator('[data-banco] [data-teclas-fnirsi] [data-permitir-teclas]');
    await expect(casilla).toBeChecked();
    await expect(page.locator('[data-banco] [data-teclas-admite]')).toHaveAttribute('data-teclas-admite', 'si');
    sinHallazgos(await axe(page, '[data-banco]'), 'Banco con las órdenes de tecla');
    // the user says no: the card says it, the store keeps it, and a reload keeps it
    await casilla.uncheck();
    await expect(fn.locator('[data-linea="teclas"] dd')).toContainText('usted no deja que la aplicación pulse teclas');
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('epa:banco-instrumentos') ?? '{}').eleccion?.teclas?.permitir)).toBe(false);
    await page.reload();
    await asentar(page);
    await expect(page.locator('[data-banco] [data-teclas-fnirsi] [data-permitir-teclas]')).not.toBeChecked();
    // nothing was pressed by looking at the bench
    expect(await teclas(page)).toEqual([]);
  });

  test('Banco con el parche 8: «Órdenes de tecla: no», y el paso de modo de una práctica sin botón', async ({ page }) => {
    await limpio(page, 'claro');
    await fnirsiFalso(page, { parche: 8, ordenesTecla: false, modo: 3 });
    const fn = await conectar(page);
    await expect(fn.locator('[data-linea="teclas"] dd')).toContainText('no: la imagen de su enlace no las tiene');
    await expect(page.locator('[data-banco] [data-teclas-admite]')).toHaveAttribute('data-teclas-admite', 'no');
    await page.evaluate(() => (location.hash = '#/instrumentos/caracterizar/3'));
    await asentar(page);
    await page.getByLabel('El multímetro del FNIRSI').check();
    await expect(page.locator('[data-paso-modo="multimetro"]')).toHaveAttribute('data-paso-modo-listo', 'no');
    await expect(page.locator('[data-paso-modo-tecla]')).toHaveCount(0);
  });

  test('una práctica: «Que la aplicación lo pase al multímetro» envía 17, el enlace vuelve y lo dice', async ({ page }) => {
    await limpio(page, 'sepia');
    await fnirsiFalso(page, { modo: 3 });
    await conectar(page);
    await page.evaluate(() => (location.hash = '#/instrumentos/caracterizar/3'));
    await asentar(page);
    await page.getByLabel('El multímetro del FNIRSI').check();
    const paso = page.locator('[data-paso-modo="multimetro"]');
    await expect(paso).toHaveAttribute('data-paso-modo-listo', 'no');
    // a page with mode steps presses nothing by itself
    await page.waitForTimeout(800);
    expect(await teclas(page)).toEqual([]);
    await expect(page.locator('[data-paso-modo-tecla="multimetro"]')).toHaveText('Que la aplicación lo pase al multímetro');
    await page.locator('[data-paso-modo-tecla="multimetro"]').click();
    await expect(page.locator('[data-paso-modo-dicho]')).toHaveText('La aplicación ha puesto el FNIRSI en el multímetro.', { timeout: 20_000 });
    await expect(paso).toHaveAttribute('data-paso-modo-listo', 'si');
    expect(await teclas(page)).toEqual([17]);
    // the link left the bus and was opened again
    expect((await falso(page)).aperturas).toBeGreaterThanOrEqual(2);
  });

  test('revisión M5: el botón del paso de modo solo con el FNIRSI en el banco y la casilla marcada', async ({ page }) => {
    await limpio(page, 'claro');
    await fnirsiFalso(page, { modo: 3 });
    await conectar(page);
    const practica = async () => {
      await page.evaluate(() => (location.hash = '#/instrumentos/caracterizar/3'));
      await asentar(page);
      await page.getByLabel('El multímetro del FNIRSI').check();
      await expect(page.locator('[data-paso-modo="multimetro"]')).toHaveAttribute('data-paso-modo-listo', 'no');
    };
    await practica();
    await expect(page.locator('[data-paso-modo-tecla="multimetro"]')).toHaveCount(1);
    // the bench uses only the Brymen: no button (the same rule as the bench's casilla)
    await ir(page, '/banco');
    await page.locator('input[name="aparatos-banco"][value="brymen"]').first().check();
    await practica();
    await expect(page.locator('[data-paso-modo-tecla]')).toHaveCount(0);
    // the FNIRSI back in the bench, and the user's «no»: no button either
    await ir(page, '/banco');
    await page.locator('input[name="aparatos-banco"][value="ambos"]').first().check();
    await page.locator('[data-banco] [data-teclas-fnirsi] [data-permitir-teclas]').uncheck();
    await practica();
    await expect(page.locator('[data-paso-modo-tecla]')).toHaveCount(0);
    expect(await teclas(page)).toEqual([]);
  });

  test('una receta con órdenes de tecla: el generador al multímetro, Automático a tensión, continua a alterna, y tres lecturas', async ({ page }) => {
    await limpio(page, 'claro', { 'epa:banco-instrumentos': { eleccion: { aparatos: 'fnirsi', elegido: true, cambios: [{ aparatos: 'fnirsi', t: 1 }], t: 1 } } });
    await page.route('**/figuras-medidas.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: FIXTURE }));
    await fnirsiFalso(page, { modo: 3, entrada: 1, funcion: 1 });
    await conectar(page);
    await page.evaluate(() => (location.hash = '#/banco/ordenes/prueba.teclas'));
    await asentar(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tensión alterna con órdenes de tecla (fichero de prueba)');
    // every line the progress says, kept (they pass quickly)
    await page.evaluate(() => {
      const w = window as unknown as { __textos: string[] };
      w.__textos = [];
      new MutationObserver(() => {
        for (const p of document.querySelectorAll('[data-progreso-orden] [role="status"], [data-aviso-orden]')) {
          const t = p.textContent ?? '';
          if (t && w.__textos[w.__textos.length - 1] !== t) w.__textos.push(t);
        }
      }).observe(document.body, { subtree: true, childList: true, characterData: true });
    });
    await page.locator('[data-medir-orden]').click();
    await expect(page.locator('[data-resultado-orden]')).toHaveAttribute('data-resultado-orden', 'terminada', { timeout: 60_000 });
    const textos = (await page.evaluate(() => (window as unknown as { __textos: string[] }).__textos)).join('\n');
    expect(textos).toContain('La aplicación ha puesto el FNIRSI en el multímetro.');
    expect(textos).toContain('La aplicación ha puesto el FNIRSI en el multímetro, tensión alterna.');
    const avisos = page.locator('[data-avisos-orden]');
    await expect(avisos).toContainText('Órdenes de tecla enviadas al FNIRSI: al multímetro.');
    await expect(avisos).toContainText('Órdenes de tecla enviadas al FNIRSI: derecha, MOVE.');
    // three readings of the multimeter in AC V
    const fila = page.locator('[data-tabla-resultado="orden"] tbody tr').first();
    await expect(fila.locator('td').nth(4)).toHaveText('3');
    // the keys the link received, in order, and the instrument where it should be
    expect(await teclas(page)).toEqual([17, 14, 4]);
    const f = await falso(page);
    expect([f.modo, f.multimetro?.entrada, f.multimetro?.funcion]).toEqual([1, 1, 2]);
  });
});

test.describe('teléfono', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'movil', 'el teléfono del dueño'));

  test('Banco en el teléfono del dueño: la casilla y la tarjeta caben, sin desplazamiento lateral', async ({ page }) => {
    await limpio(page, 'claro');
    await fnirsiFalso(page);
    const fn = await conectar(page);
    await expect(fn.locator('[data-linea="teclas"]')).toBeVisible();
    const casilla = page.locator('[data-banco] [data-teclas-fnirsi]');
    await expect(casilla).toBeVisible();
    expect((await casilla.locator('label').boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(412);
  });
});
