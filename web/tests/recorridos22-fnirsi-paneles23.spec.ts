// 2.3 (fnirsi23): the simulated FNIRSI's panels and long presses, aligned with what is verified on the real 2C53T
// (firmware V1.2.0). CH1 and CH2 open the channel's panel with the rows of the real one («Canal», «Sonda»,
// «Acoplamiento», «FFT», photographs of the owner's unit) plus the probe's own switch; TRIGGER the trigger's panel
// («Modo», «Flanco», «Canal»: the level goes with the arrows); PRM the grid where the measurements are chosen, and held
// it shows or hides them (FNIRSI's manual); a short MENU closes those panels (owner's key log); MOVE and TRIGGER held
// are the quick accesses to the multimeter and the generator, and the blue key held starts and stops the generator's
// output (manual). The state is read from the figure's data-teclas-fnirsi (componentes/instrumentos/banco/Aparatos.svelte).
import { test, expect, type Page } from '@playwright/test';

test.skip(({ isMobile }) => isMobile, 'one window is enough: the logic is the same');

interface Teclas {
  menu: string | null;
  item: number;
  modo: string;
  prm: boolean;
  mates: string;
  medidas: string[][];
  x10: [boolean, boolean];
  ac: [boolean, boolean];
  disparo: string;
  subida: boolean;
  salida: boolean;
  filas: string[];
}

const fnirsi = (page: Page) => page.locator('figure[data-modo-fnirsi]');
const tecla = (page: Page, nombre: string) => page.locator(`[data-recorrido="fnirsi-${nombre}"]`);
const flecha = (page: Page, f: string) => page.locator(`[data-recorrido="fnirsi-flecha"][aria-label="${f}"]`);
const estado = async (page: Page): Promise<Teclas> => JSON.parse((await fnirsi(page).getAttribute('data-teclas-fnirsi')) ?? '{}') as Teclas;

async function mantener(page: Page, nombre: string, ms = 1150) {
  const c = (await tecla(page, nombre).boundingBox())!;
  await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(ms);
  await page.mouse.up();
}

async function abrir(page: Page) {
  await page.addInitScript(() => localStorage.setItem('epa:sinc-ajustes', JSON.stringify({ auto: false })));
  await page.goto('#/instrumentos/libre');
  await expect(fnirsi(page)).toHaveAttribute('data-modo-fnirsi', 'osc');
  await expect(page.locator('.cabeza21 .estado')).toContainText('simulado en', { timeout: 60_000 });
  await page.waitForTimeout(500);
}

/** Moves the panel's cursor to the row called `fila`. */
async function aFila(page: Page, fila: string) {
  const i = (await estado(page)).filas.indexOf(fila);
  expect(i, `fila «${fila}»`).toBeGreaterThanOrEqual(0);
  for (let k = 0; k < 20 && (await estado(page)).item !== i; k++) await flecha(page, '▼').click();
  expect((await estado(page)).item).toBe(i);
}

test('CH1: el panel del real (Canal, Sonda, Acoplamiento, FFT), sin inversión; MENU corta lo cierra', async ({ page }) => {
  await abrir(page);
  await tecla(page, 'ch1').click();
  let e = await estado(page);
  expect(e.menu).toBe('ch1');
  expect(e.filas).toEqual(['Canal', 'Sonda', 'Acoplamiento', 'FFT', 'Conmutador de la sonda']);
  const x10 = e.x10[0];
  await aFila(page, 'Sonda');
  await flecha(page, '►').click();
  expect((await estado(page)).x10[0]).toBe(!x10);
  await flecha(page, '►').click();
  await aFila(page, 'Acoplamiento');
  await flecha(page, '►').click();
  expect((await estado(page)).ac[0]).toBe(true);
  await flecha(page, '►').click();
  await aFila(page, 'FFT');
  await flecha(page, '►').click();
  expect((await estado(page)).mates).toBe('fft1');
  await flecha(page, '►').click();
  expect((await estado(page)).mates).toBe('no');
  await tecla(page, 'menu').click();
  e = await estado(page);
  expect(e.menu).toBeNull();
  // (the drawing says what the screen shows: the panel's title)
  await expect(fnirsi(page)).toHaveAttribute('data-modo-fnirsi', 'osc');
});

test('TRIGGER: modo, flanco y canal; el nivel no está en el panel; MENU corta lo cierra', async ({ page }) => {
  await abrir(page);
  await tecla(page, 'trigger').click();
  let e = await estado(page);
  expect(e.menu).toBe('disparo');
  expect(e.filas).toEqual(['Modo', 'Flanco', 'Canal']);
  expect(e.item).toBe(0);
  const subida = e.subida;
  await aFila(page, 'Flanco');
  await flecha(page, '►').click();
  expect((await estado(page)).subida).toBe(!subida);
  await flecha(page, '►').click();
  await tecla(page, 'menu').click();
  e = await estado(page);
  expect(e.menu).toBeNull();
});

test('PRM: corta abre la rejilla de las medidas (por canal, con A-on / A-off); mantenida las muestra u oculta', async ({ page }) => {
  await abrir(page);
  await tecla(page, 'prm').click();
  let e = await estado(page);
  expect(e.menu).toBe('medidas');
  expect(e.filas).toEqual(['Canal', 'Freq', 'Peri', 'Duty+', 'Duty-', 'Wid+', 'Wid-', 'Vmax', 'Vmin', 'Vp-p', 'Amp', 'Vrms', 'Avg', 'A-on / A-off']);
  const antes = e.medidas[0]!.includes('amp');
  await aFila(page, 'Amp');
  await flecha(page, '►').click();
  expect((await estado(page)).medidas[0]!.includes('amp')).toBe(!antes);
  await aFila(page, 'A-on / A-off');
  await flecha(page, '◄').click();
  expect((await estado(page)).medidas[0]).toEqual([]);
  await flecha(page, '►').click();
  expect((await estado(page)).medidas[0]).toHaveLength(12);
  await tecla(page, 'menu').click();
  expect((await estado(page)).menu).toBeNull();
  const prm = (await estado(page)).prm;
  await mantener(page, 'prm');
  e = await estado(page);
  expect(e.prm).toBe(!prm);
  expect(e.menu).toBeNull();
  await mantener(page, 'prm');
  expect((await estado(page)).prm).toBe(prm);
});

test('MOVE y TRIGGER mantenidas llevan al multímetro y al generador; la tecla azul mantenida arranca y para la salida', async ({ page }) => {
  await abrir(page);
  await mantener(page, 'move');
  await expect(fnirsi(page)).toHaveAttribute('data-modo-fnirsi', 'dmm');
  // back to the oscilloscope through the mode screen, then TRIGGER held
  await mantener(page, 'menu');
  await expect.poll(async () => (await estado(page)).menu).toBe('principal');
  for (let k = 0; k < 4 && (await estado(page)).item !== 1; k++) await flecha(page, '►').click();
  await tecla(page, 'run').click();
  await expect(fnirsi(page)).toHaveAttribute('data-modo-fnirsi', 'osc');
  await mantener(page, 'trigger');
  await expect(fnirsi(page)).toHaveAttribute('data-modo-fnirsi', 'gen');
  const salida = (await estado(page)).salida;
  await mantener(page, 'run');
  expect((await estado(page)).salida).toBe(!salida);
  await mantener(page, 'run');
  expect((await estado(page)).salida).toBe(salida);
});
