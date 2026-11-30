// 2.3 «enlaces23» in the browser (group enlaces23 of playwright.config.ts):
//   - #/abrir/<label> (what epa://abrir/<label> opens; also as the hash #epa://abrir/…): the figure, section or exercise
//     block in the reader, the practice on the bench, the history entry replaced; an unknown label: the message and
//     the search;
//   - the search takes the printed short codes (F 5.3, E 14, P 3);
//   - «Esto está mal»: the selected text as the quotation, the list on «Guía de uso → Erratas anotadas», the export
//     (format 3), deleting one and all, kept after a reload;
//   - «Uso de la app»: views and time per place, «Copiar informe», «Poner a cero»;
//   - the new pages in the dark and sepia themes (the owner's) and light: axe, and 360 px without horizontal scroll.
//   PLAYWRIGHT_BROWSERS_PATH=/tmp/claude-0/pwb EPA_GRUPO=enlaces23 npx playwright test tests/enlaces23-navegador.spec.ts
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { asentar, axe, limpio, sinHallazgos, type Tema } from './accesibilidad10-comun';

function vigilar(page: Page): string[] {
  const errores: string[] = [];
  page.on('pageerror', (e) => errores.push(e.message));
  return errores;
}

const CAPTURAS = process.env.EPA_CAPTURAS ?? '';

test('#/abrir/<etiqueta> lleva a la figura, la sección, los ejercicios o la práctica, y «Atrás» no vuelve al enlace', async ({ page }) => {
  const errores = vigilar(page);
  await limpio(page);
  await page.goto('/#/glosario');
  await asentar(page, 200);
  await page.goto('/#/abrir/sec-5.8');
  await expect(page).toHaveURL(/#\/cap05\/sec-5\.8$/, { timeout: 30_000 });
  await expect(page.locator('h2[id="sec-5.8"]')).toBeVisible({ timeout: 60_000 });
  await page.goBack();
  await expect(page).toHaveURL(/#\/glosario$/);
  // as a hash link (the browser build's fallback), a label of printed chapter 14 (part cap15)
  await page.goto('/#epa://abrir/fig-15.3');
  await expect(page).toHaveURL(/#\/cap15\/fig-15\.3$/, { timeout: 30_000 });
  await expect(page.locator('[id="fig-15.3"]')).toBeVisible({ timeout: 60_000 });
  // the exercise block of the part labelled cap-15, at its first exercise
  await page.goto('/#/abrir/ejs-15');
  await expect(page).toHaveURL(/#\/cap15\/ej-15\.1$/, { timeout: 30_000 });
  await expect(page.locator('[id="ej-15.1"]')).toBeVisible({ timeout: 60_000 });
  // an appendix written in capitals
  await page.goto('/#/abrir/SEC-A.1');
  await expect(page).toHaveURL(/#\/apA\/sec-A\.1$/, { timeout: 30_000 });
  // a practice
  await page.goto('/#/abrir/prac-3');
  await expect(page).toHaveURL(/#\/instrumentos\/practica\/3$/, { timeout: 30_000 });
  expect(errores).toEqual([]);
});

test('#/abrir con una etiqueta desconocida o no válida: mensaje claro y la búsqueda', async ({ page }) => {
  const errores = vigilar(page);
  await limpio(page);
  await page.goto('/#/abrir/fig-99.9');
  const aviso = page.locator('[data-abrir-desconocido="fig-99.9"]');
  await expect(aviso).toBeVisible({ timeout: 60_000 });
  await expect(aviso.getByRole('heading', { level: 1 })).toHaveText('No se encuentra lo que pide el enlace');
  await expect(aviso).toContainText('fig-99.9');
  await expect(aviso).toContainText('edición 4.');
  await aviso.locator('[data-abrir-buscar]').click();
  await expect(page.getByRole('dialog', { name: 'Buscar en el libro' })).toBeVisible();
  await expect(page.getByRole('searchbox', { name: 'Buscar en el libro' })).toHaveValue('99.9');
  await page.keyboard.press('Escape');
  for (const h of ['#/abrir', '#/abrir/..%2Fsincronizacion', '#epa://abrir/fig-5.3/otra']) {
    await page.goto(`/${h}`);
    await expect(page.locator('[data-abrir-desconocido=""]'), h).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText('El enlace no es uno de los que imprime el libro')).toBeVisible();
  }
  expect(errores).toEqual([]);
});

test('la búsqueda acepta los códigos impresos: F 5.3, E 14, P 3', async ({ page }) => {
  const errores = vigilar(page);
  await limpio(page);
  await page.goto('/#/');
  await asentar(page, 200);
  for (const [codigo, lugar, texto, ruta] of [
    ['F 5.3', 'codigo-fig-5.3', /^Figura 5\.3/, /#\/cap05\/fig-5\.3$/],
    ['e 14', 'codigo-ejs-15', /^Ejercicios del capítulo 14/, /#\/cap15\/ej-15\.1$/],
    ['P 3', 'codigo-prac-3', /^Práctica 3 · /, /#\/instrumentos\/practica\/3$/],
    ['S 5.8', 'codigo-sec-5.8', /^Sección 5\.8 · /, /#\/cap05\/sec-5\.8$/],
  ] as const) {
    await page.keyboard.press('Control+k');
    const campo = page.getByRole('searchbox', { name: 'Buscar en el libro' });
    await expect(campo).toBeVisible();
    await campo.fill(codigo);
    const primero = page.locator('#res-0');
    await expect(primero, codigo).toHaveAttribute('data-lugar', lugar, { timeout: 30_000 });
    await expect(primero.locator('.tit')).toHaveText(texto);
    await expect(primero.locator('.donde')).toContainText(/código [FSEP] /);
    await campo.press('Enter');
    await expect(page, codigo).toHaveURL(ruta, { timeout: 30_000 });
    await asentar(page, 200);
  }
  expect(errores).toEqual([]);
});

/** Selects the first words of the first paragraph after a section's heading; returns them. */
async function seleccionar(page: Page, label: string): Promise<string> {
  return page.evaluate((l) => {
    let el = document.getElementById(l)!.closest('.seccion-cab')!.nextElementSibling;
    while (el && !(el.tagName === 'P' && el.hasAttribute('data-b'))) el = el.nextElementSibling;
    const texto = [...el!.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim().length > 20)!;
    const r = document.createRange();
    r.setStart(texto, 0);
    r.setEnd(texto, 20);
    const s = document.getSelection()!;
    s.removeAllRanges();
    s.addRange(r);
    return r.toString();
  }, label);
}

test('«Esto está mal»: con el texto seleccionado, en la lista de la guía, exportado (formato 3), borrado y guardado al recargar', async ({ page }) => {
  const errores = vigilar(page);
  await limpio(page);
  await page.goto('/#/cap05/sec-5.8');
  const boton = page.locator('.seccion-cab:has(h2[id="sec-5.8"]) [data-esto-esta-mal]');
  await expect(boton).toBeVisible({ timeout: 60_000 });
  await asentar(page, 300);
  const sel = await seleccionar(page, 'sec-5.8');
  await page.waitForTimeout(100);
  // (a tap collapses the selection first: the one remembered is used)
  await page.evaluate(() => document.getSelection()!.removeAllRanges());
  await boton.click();
  const form = page.locator('[data-form-errata="sec-5.8"]');
  await expect(form).toBeVisible();
  await expect(form.locator('[data-errata-cita]')).toHaveValue(sel.replace(/\s+/g, ' ').trim());
  await expect(form.locator('[data-errata-nota]')).toBeFocused();
  await form.locator('[data-errata-nota]').fill('Aquí falta una coma.');
  await form.locator('[data-errata-guardar]').click();
  await expect(page.locator('.seccion-cab:has(h2[id="sec-5.8"]) + [data-errata-anotada]')).toBeVisible();
  // another section, nothing selected: no quotation
  await page.goto('/#/cap05/sec-5.7');
  const otro = page.locator('.seccion-cab:has(h2[id="sec-5.7"]) [data-esto-esta-mal]');
  await expect(otro).toBeVisible({ timeout: 60_000 });
  await otro.click();
  const form2 = page.locator('[data-form-errata="sec-5.7"]');
  await expect(form2.locator('[data-errata-cita]')).toHaveValue('');
  // nothing written: not saved, a hint instead
  await form2.locator('[data-errata-guardar]').click();
  await expect(form2.getByRole('alert')).toContainText('Escriba qué está mal');
  await form2.locator('[data-errata-nota]').fill('La figura no coincide con el texto.');
  await form2.locator('[data-errata-guardar]').click();
  await expect(page.locator('.seccion-cab:has(h2[id="sec-5.7"]) + [data-errata-anotada]')).toBeVisible();

  // the list, after a reload (stored on the device)
  await page.goto('/#/guia/erratas');
  await page.reload();
  const lista = page.locator('[data-erratas-anotadas="2"]');
  await expect(lista).toBeVisible({ timeout: 60_000 });
  await expect(lista.locator('[data-errata]')).toHaveCount(2);
  await expect(lista.locator('[data-errata]').first()).toContainText('La figura no coincide con el texto.');
  await expect(lista).toContainText('no van en la sincronización ni en las copias de seguridad');
  // export: format 3
  const [descarga] = await Promise.all([page.waitForEvent('download'), lista.locator('[data-exportar-erratas]').click()]);
  expect(descarga.suggestedFilename()).toMatch(/^epa-erratas-\d{4}-\d{2}-\d{2}\.json$/);
  const datos = JSON.parse(readFileSync((await descarga.path())!, 'utf8'));
  expect(datos.formato).toBe('epa-erratas-1');
  expect(datos.edicion).toMatch(/^4\.\d+\.\d+$/);
  expect(datos.notas.map((n: Record<string, unknown>) => [n.label, n.numero, n.cita, n.nota])).toEqual([
    ['sec-5.8', '5.8', sel.replace(/\s+/g, ' ').trim(), 'Aquí falta una coma.'],
    ['sec-5.7', '5.7', '', 'La figura no coincide con el texto.'],
  ]);
  for (const n of datos.notas) {
    expect(Object.keys(n)).toEqual(['label', 'numero', 'cita', 'nota', 'fecha', 'dispositivo']);
    expect(Number.isNaN(Date.parse(n.fecha))).toBe(false);
    expect(n.dispositivo).toMatch(/navegador$/);
  }
  // each one links to its section
  await expect(lista.locator('[data-errata]').last().getByRole('link', { name: 'Sección 5.8' })).toHaveAttribute('href', '#/cap05/sec-5.8');
  // delete one, then all
  await lista.locator('[data-errata]').first().locator('[data-borrar-errata]').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Borrar' }).click();
  await expect(page.locator('[data-erratas-anotadas="1"]')).toBeVisible();
  await page.locator('[data-borrar-erratas]').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Borrar todas' }).click();
  await expect(page.locator('[data-sin-erratas]')).toBeVisible();
  await page.reload();
  await expect(page.locator('[data-sin-erratas]')).toBeVisible({ timeout: 60_000 });
  expect(errores).toEqual([]);
});

test('«Uso de la app»: vistas y tiempo por sitio, «Copiar informe» y «Poner a cero»', async ({ page, context }) => {
  const errores = vigilar(page);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await limpio(page);
  await page.goto('/#/calculadoras');
  await asentar(page, 1500);
  await page.goto('/#/cap05/sec-5.8');
  await expect(page.locator('h2[id="sec-5.8"]')).toBeVisible({ timeout: 60_000 });
  await asentar(page, 1500);
  await page.goto('/#/calculadoras');
  await asentar(page, 300);
  await page.goto('/#/guia/uso');
  const pagina = page.locator('[data-uso-app="listo"]');
  await expect(pagina).toBeVisible({ timeout: 60_000 });
  await expect(pagina.locator('[data-uso="h:calculadoras"]')).toContainText('2 veces');
  await expect(pagina.locator('[data-uso="s:sec-5.8"]')).toContainText('1 vez');
  await expect(pagina.locator('[data-uso="s:sec-5.8"]')).toContainText('5.8 · ');
  await expect(pagina.locator('[data-uso-nunca]')).toContainText('Consolas');
  await pagina.locator('[data-copiar-uso]').click();
  await expect(pagina.getByRole('status')).toContainText('Informe copiado');
  const informe = await page.evaluate(() => navigator.clipboard.readText());
  expect(informe).toContain('Uso de la aplicación «Electrónica Práctica Avanzada» en este dispositivo');
  expect(informe).toContain('- Calculadoras: 2 veces');
  expect(informe).toMatch(/Secciones del libro abiertas: [1-9]\d* de \d{3,}\./);
  // stored on the device, under its own key
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('epa:uso-local') ?? '{}').zonas ?? {}))).toContain('h:calculadoras');
  await pagina.locator('[data-reiniciar-uso]').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Poner a cero' }).click();
  await expect(pagina.getByRole('status')).toHaveText('Contadores a cero.');
  await expect(pagina.locator('[data-uso="h:calculadoras"]')).toHaveCount(0);
  // the guide itself is now the one place counted
  await expect(pagina.locator('[data-uso="h:guia"]')).toContainText('1 vez');
  expect(errores).toEqual([]);
});

for (const tema of ['oscuro', 'sepia', 'claro'] as Tema[])
  test(`páginas nuevas accesibles (${tema}) y a 360 px sin desplazamiento horizontal`, async ({ page }) => {
    await limpio(page, tema, {
      'epa:erratas-locales': [{ id: 'x1', label: 'sec-5.8', numero: '5.8', cita: 'una cita del libro', nota: 'Una nota de prueba bastante larga para ver cómo se parte en el teléfono.', fecha: '2026-11-28T10:00:00.000Z', dispositivo: 'Linux · navegador' }],
    });
    await page.setViewportSize({ width: 360, height: 740 });
    for (const h of ['#/guia/erratas', '#/guia/uso', '#/abrir/fig-99.9', '#/guia']) {
      await page.goto(`/${h}`);
      await asentar(page, 400);
      sinHallazgos(await axe(page), `${h} · ${tema}`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), h).toBe(true);
      if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/${tema}-${h.replace(/[#/]+/g, '_')}.png`, fullPage: true });
    }
    // the form under a section
    await page.goto('/#/cap05/sec-5.8');
    const boton = page.locator('.seccion-cab:has(h2[id="sec-5.8"]) [data-esto-esta-mal]');
    await expect(boton).toBeVisible({ timeout: 60_000 });
    await boton.click();
    await expect(page.locator('[data-form-errata="sec-5.8"]')).toBeVisible();
    await asentar(page, 300);
    sinHallazgos(await axe(page, '[data-form-errata]'), `formulario · ${tema}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    if (CAPTURAS) await page.locator('[data-form-errata]').screenshot({ path: `${CAPTURAS}/${tema}-formulario.png` });
  });
