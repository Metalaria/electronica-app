// 2.5 (app25c) in the browser, on the owner's phone (412×915), dark and sepia themes:
//   - the bench notebook (#/instrumentos/cuaderno): empty, a note written by hand, a photo of the set-up, its note
//     changed, and the whole notebook as a ZIP (read back here);
//   - M.1 and M.2 with the author's figures from the shared file (none typed in the app);
//   - the reader's results next to the author's (M.4 with the fake FNIRSI and the fake Brymen), noted in the notebook;
//   - a practice of chapter 22 with the book's own text (set-up, warnings, «En el banco»).
// Every page fits without sideways scrolling and passes axe. With EPA_CAPTURAS_25C the screenshots go to that folder.
//   PLAYWRIGHT_BROWSERS_PATH=… EPA_GRUPO=banco25c EPA_PUERTO=4880 npx playwright test tests/banco25c-navegador.spec.ts --project=movil
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { axe, asentar, limpio, sinHallazgos, type Tema } from './accesibilidad10-comun';
import { construirPaquete } from '../src/lib/brymen-real/protocolo.ts';
import { leerZip } from '../src/lib/cuaderno/cuaderno.ts';

test.use({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, acceptDownloads: true });

const captura = (nombre: string) => (process.env.EPA_CAPTURAS_25C ? path.join(process.env.EPA_CAPTURAS_25C, nombre) : test.info().outputPath(nombre));

async function ir(page: Page, ruta: string, sel: string): Promise<void> {
  await page.goto(`/#${ruta}`);
  await asentar(page);
  await expect(page.locator(sel).first()).toBeVisible({ timeout: 60_000 });
}

async function cabe(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(412);
}

// a 2×2 red PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP4z8DAwMDAxMDAwMDAAAANBQEC2Zv2aAAAAABJRU5ErkJggg==', 'base64');

for (const tema of ['oscuro', 'sepia'] as Tema[])
  test(`cuaderno de banco, tema ${tema}: vacío, una nota, una foto, la nota cambiada y el ZIP`, async ({ page }) => {
    await limpio(page, tema);
    await ir(page, '/instrumentos/cuaderno', '[data-cuaderno]');
    await expect(page.locator('[data-cuaderno-vacio]')).toBeVisible();
    await expect(page.locator('[data-sincronizacion-cuaderno]')).toContainText('Las fotos se quedan solo en este dispositivo');
    await expect(page.locator('[data-exportar-cuaderno]')).toBeDisabled();
    await cabe(page);
    sinHallazgos(await axe(page, '[data-cuaderno]'), `cuaderno vacío (${tema})`);
    await page.screenshot({ path: captura(`cuaderno-vacio-${tema}.png`), fullPage: true });

    // a note written by hand
    await page.locator('[data-nueva-nota]').fill('Puntas nuevas en el FNIRSI\nCambiadas las dos sondas ×10.');
    await page.locator('[data-anotar-nota]').click();
    const entrada = page.locator('[data-entrada-cuaderno="nota"]');
    await expect(entrada).toHaveCount(1);
    await expect(entrada.locator('h3')).toHaveText('Puntas nuevas en el FNIRSI');
    await expect(entrada.locator('[data-aparatos]')).toHaveText('Sin aparatos conectados');
    // a photo of the set-up (the device's own file picker; here a file)
    await entrada.locator('[data-foto-entrada]').setInputFiles({ name: 'montaje.png', mimeType: 'image/png', buffer: PNG });
    await expect(entrada.locator('.fotos img')).toHaveCount(1, { timeout: 15_000 });
    // the note changed, and kept
    await entrada.locator('[data-nota-entrada]').fill('Cambiadas las dos sondas ×10; compensadas.');
    await entrada.locator('[data-guardar-nota]').click();
    await expect(entrada.locator('[data-guardar-nota]')).toHaveCount(0);
    await cabe(page);
    sinHallazgos(await axe(page, '[data-cuaderno]'), `cuaderno con una entrada (${tema})`);
    await page.screenshot({ path: captura(`cuaderno-entrada-${tema}.png`), fullPage: true });

    // after a reload: the entry, its note and its photo are still there
    await page.reload();
    await asentar(page);
    await expect(page.locator('[data-entrada-cuaderno="nota"] [data-nota-entrada]')).toHaveValue('Cambiadas las dos sondas ×10; compensadas.', { timeout: 15_000 });
    await expect(page.locator('[data-entrada-cuaderno="nota"] .fotos img')).toHaveCount(1, { timeout: 15_000 });

    // the whole notebook as a ZIP
    const [descarga] = await Promise.all([page.waitForEvent('download'), page.locator('[data-exportar-cuaderno]').click()]);
    expect(descarga.suggestedFilename()).toMatch(/^cuaderno-banco-\d{4}-\d{2}-\d{2}\.zip$/);
    const ficheros = leerZip(new Uint8Array(readFileSync((await descarga.path())!)));
    const nombres = ficheros.map((f) => f.nombre);
    expect(nombres).toContain('cuaderno.json');
    expect(nombres).toContain('cuaderno.csv');
    expect(nombres.filter((n) => /^fotos\/.*\.jpg$/.test(n))).toHaveLength(1);
    const json = JSON.parse(new TextDecoder().decode(ficheros.find((f) => f.nombre === 'cuaderno.json')!.bytes));
    expect(json.entradas[0].nota).toBe('Cambiadas las dos sondas ×10; compensadas.');
    await expect(page.locator('[data-aviso-cuaderno]')).toContainText('1 entradas');
  });

test('M.1 y M.2: las cifras del autor salen del fichero; las que el libro aún no tiene se callan', async ({ page }) => {
  await limpio(page, 'oscuro');
  await ir(page, '/instrumentos/caracterizar/1', '[data-practica-b="1"]');
  const p1 = page.locator('[data-caracterizar="1"]');
  // (104,8 µF, 2,2035 Hz, 106,7 µF and −91,7° from the file; the last two came with the book's 4.3 of 3-dic)
  await expect(page.locator('[data-cifras-autor]')).toContainText('104,8 µF, con un ejemplar');
  await expect(p1).toContainText('el condensador salió en 106,7 µF y la fase de uno de los tonos en −91,7°,');
  await expect(p1).toContainText('reproduce 2,2035 Hz con «USB Wave»');
  await expect(p1).toContainText('dura 81,8 ms');
  await expect(p1).toContainText('0,172 del recorrido');
  for (const t of ['(cifra pendiente)', '[[', '{']) await expect(p1).not.toContainText(t);
  await cabe(page);
  await page.screenshot({ path: captura('m1-cifras-oscuro.png'), fullPage: true });

  await ir(page, '/instrumentos/caracterizar/2', '[data-practica-b="2"]');
  const p2 = page.locator('[data-caracterizar="2"]');
  await expect(p2).toContainText('no pasan más de 3 mA');
  await expect(p2).toContainText('el autor vio 75 niveles; 11 de ellos, con menos de 20 muestras');
  await expect(p2).toContainText('con una referencia de dos capturas mezcladas, 0,873 V');
  await expect(p2.locator('table.fallos')).toContainText('0,873 V un 1N4148');
  for (const t of ['(cifra pendiente)', '[[']) await expect(p2).not.toContainText(t);
  await cabe(page);
  sinHallazgos(await axe(page, '[data-caracterizar]'), 'M.2');
});

test('M.4 con enlaces falsos: su resultado al lado del del autor, con la diferencia, y anotado en el cuaderno', async ({ page }) => {
  const seno = Array.from({ length: 100 }, (_, i) => Math.floor((Math.round(2047 + 2047 * Math.sin((2 * Math.PI * i) / 100)) * 30) / 33) + 20);
  await page.addInitScript((t) => {
    const w = window as unknown as { __epaFnirsiFalso: unknown; __epaBrymenFalso: unknown };
    w.__epaFnirsiFalso = { modo: 1, parche: 6, entradaUsb: 17, tabla: t };
    w.__epaBrymenFalso = { respuesta: null, fija: true };
  }, seno);
  await limpio(page, 'sepia');
  await ir(page, '/instrumentos/caracterizar/4', '[data-practica-b="4"]');
  await page.locator('[data-conectar-fnirsi]').first().click();
  await expect(page.locator('[data-desconectar-fnirsi]').first()).toBeVisible({ timeout: 15_000 });
  await page.locator('[data-brymen-real]').first().getByRole('button', { name: 'Conectar el Brymen real' }).click();
  await page.evaluate((p) => {
    (window as unknown as { __epaBrymenFalso: { respuesta: number[] } }).__epaBrymenFalso.respuesta = p;
  }, Array.from(construirPaquete({ principal: '1.0527', unidad: 'V', ac: true, auto: true })));
  await page.locator('[data-tomar-forma]').click();
  const cmp = page.locator('[data-compara-autor="pracM-4"]');
  await expect(cmp).toBeVisible({ timeout: 30_000 });
  const fila = cmp.locator('tbody tr').first();
  await expect(fila).toContainText('Brymen / su lectura del seno');
  await expect(fila).toContainText('1,0000');
  await expect(fila.locator('[data-diferencia]')).toHaveText('0,0000 (0,00 %)');
  await expect(cmp).toContainText('no si su aparato está bien o mal');
  await cabe(page);
  sinHallazgos(await axe(page, '[data-compara-autor]'), 'comparación M.4');
  await page.screenshot({ path: captura('m4-comparacion-sepia.png'), fullPage: true });
  await cmp.locator('[data-anotar-cuaderno]').click();
  await expect(cmp).toContainText('Anotado en el cuaderno de banco.');
  await ir(page, '/instrumentos/cuaderno', '[data-cuaderno]');
  const e = page.locator('[data-entrada-cuaderno="caracterizar"]');
  await expect(e).toHaveCount(1);
  await expect(e).toContainText('Práctica M.4');
  await expect(e.locator('[data-aparatos]')).toContainText('FNIRSI 2C53T (enlace «2C53T stock-link');
  await expect(e.locator('[data-aparatos]')).toContainText('parche 6, protocolo 1) · Brymen BM869s (cable «BU-86X');
  await expect(e.locator('table')).toContainText('Diferencia (suyo − autor)');
  await cabe(page);
  sinHallazgos(await axe(page, '[data-cuaderno]'), 'cuaderno con M.4');
  await page.screenshot({ path: captura('cuaderno-m4-sepia.png'), fullPage: true });
});

for (const tema of ['oscuro', 'sepia'] as Tema[])
  test(`capítulo 22, tema ${tema}: la práctica 2 con el texto del libro (montaje, avisos, «En el banco»)`, async ({ page }) => {
    await limpio(page, tema);
    await ir(page, '/instrumentos/practica/2', 'section.practica');
    const s = page.locator('section.practica');
    await expect(s.locator('h2').first()).toHaveText('Carga y Descarga de un Condensador (RC)');
    await expect(s.locator('.objetivo')).toContainText('el instrumento forma parte del circuito');
    await expect(s.locator('[data-cierre-libro]')).toContainText('calcular τ a partir de la curva medida');
    const libro = s.locator('[data-libro-practica="sec-22.2"]');
    await libro.locator('summary').click();
    await expect(libro).toContainText('cinco constantes de tiempo');
    await expect(libro).toContainText('Frecuencia demasiado alta');
    await expect(libro.locator('figure, .figura').first()).toBeVisible();
    await cabe(page);
    sinHallazgos(await axe(page, 'section.practica'), `práctica 2 del capítulo 22 (${tema})`);
    await page.screenshot({ path: captura(`cap22-p2-${tema}.png`), fullPage: true });
  });
