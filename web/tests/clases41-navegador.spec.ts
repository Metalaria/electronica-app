// 4.1 (app41-temario) in the browser: the course page of the classes (the course class, then one per chapter in the
// order of cursos.ts), the example chapter class (capítulo 1) with its map, its links to the syllabus and «Para
// imprimir» (the notes and the sheets as PDFs, downloaded in the browser), the spaced review of a misconception shown
// in the class (tomorrow; then due, answered, back in 3 days), the lab notebook with its report, the projection of a
// chapter class (aula.html with a part as the key), and no horizontal scroll on the phone. Screenshots for the review
// go to EPA_CAPTURAS41 when it is set.
//   PLAYWRIGHT_BROWSERS_PATH=… EPA_DIST=… EPA_PUERTO=… npx playwright test tests/clases41-navegador.spec.ts
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { asentar, limpio } from './accesibilidad10-comun';

const CAPTURAS = process.env.EPA_CAPTURAS41;

async function ir(page: Page, ruta: string) {
  await page.goto(`/#${ruta}`);
  await asentar(page);
}
const sinScroll = async (page: Page) => {
  const [sw, w] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  expect(sw).toBeLessThanOrEqual(w);
};
async function captura(page: Page, nombre: string) {
  if (!CAPTURAS) return;
  mkdirSync(CAPTURAS, { recursive: true });
  await page.screenshot({ path: path.join(CAPTURAS, `${nombre}.png`), fullPage: true });
}

test('la página del curso: la clase del curso arriba y luego una por capítulo; la clase del capítulo 1, su mapa y sus enlaces', async ({ page }) => {
  await limpio(page, 'claro');
  await ir(page, '/clases');
  await expect(page.locator('[data-ir-temario="fundamentos"]')).toContainText('la de apertura y 7 de capítulos');
  await expect(page.locator('[data-ir-repaso]')).toBeVisible();
  await page.locator('[data-ir-temario="fundamentos"]').click();
  await asentar(page);
  const t = page.locator('[data-temario41="fundamentos"]');
  await expect(t.getByRole('heading', { level: 1 })).toHaveText('Las clases de Fundamentos');
  const filas = t.locator('[data-clase-temario], [data-clase-temario-falta]');
  await expect(filas).toHaveCount(8);
  await expect(filas.nth(0)).toHaveAttribute('data-clase-temario', 'fundamentos');
  await expect(filas.nth(0)).toContainText('Clase del curso · la de apertura');
  await expect(filas.nth(1)).toHaveAttribute('data-clase-temario', 'cap00');
  await expect(filas.nth(2)).toHaveAttribute('data-clase-temario', 'cap01');
  await expect(filas.nth(2)).toContainText('Capítulo 1 · Fundamentos de Electricidad');
  await expect(filas.nth(2)).toContainText('La fuente real: el generador del FNIRSI como Thévenin');
  await expect(filas.nth(2)).not.toContainText('borrador');
  await expect(t.locator('[data-avance-temario]')).toHaveAttribute('data-avance-temario', '0/8/8');
  await captura(page, 'temario-fundamentos');
  await filas.nth(2).click();
  await asentar(page);
  const mapa = page.locator('[data-mapa-clase="cap01"]');
  await expect(mapa.getByRole('heading', { level: 1 })).toHaveText('La fuente real: el generador del FNIRSI como Thévenin');
  await expect(mapa).toContainText('Capítulo 1 · Fundamentos de Electricidad y Teoría de Circuitos · Clase del temario · unos 55 minutos');
  await expect(mapa.locator('[data-borrador40]')).toHaveCount(0);
  await expect(mapa.locator('[data-bloque40]')).toHaveCount(4);
  await expect(mapa.locator('[data-del-curso]')).toContainText('De esta clase');
  await expect(mapa.locator('[data-temario-de="fundamentos"]')).toHaveText('Las clases de Fundamentos');
  await expect(mapa.locator('[data-impreso]')).toHaveCount(7);
  await captura(page, 'mapa-cap01');
  // the course page of the lessons links the syllabus; the course class links it too
  await ir(page, '/cursos/fundamentos');
  await expect(page.locator('[data-temario-del-curso="fundamentos"]')).toHaveAttribute('href', '#/clases/fundamentos/temario');
  await ir(page, '/clases/fundamentos');
  await expect(page.locator('[data-mapa-clase="fundamentos"] [data-temario-de="fundamentos"]')).toHaveAttribute('href', '#/clases/fundamentos/temario');
  // (a 4.0 link stays as it was)
  await ir(page, '/clases/analogica/pequena-senal/1');
  await expect(page.locator('[data-tarjeta40="ejemplo-ganancia"]')).toBeVisible();
});

test('la clase del capítulo se recorre: su deducción y su concepto guardan el avance con su parte como clave', async ({ page }) => {
  await limpio(page, 'claro');
  await ir(page, '/clases/cap01');
  await page.locator('[data-diagnostico-oferta] button').click();
  await ir(page, '/clases/cap01/modelo/1');
  await expect(page.locator('[data-tarjeta40="deduccion-dos-lecturas"]')).toBeVisible();
  await ir(page, '/clases/cap01/lo-que-engana');
  await page.locator('[data-concepto="pila-vacio"] [data-opcion="0"]').click();
  await expect(page.locator('[data-error-mostrado="vacio-dice-estado"]')).toContainText('Cree que el vacío dice el estado');
  await page.waitForTimeout(600);
  const guardado = await page.evaluate(() => [JSON.parse(localStorage.getItem('epa:clases') ?? '{}'), JSON.parse(localStorage.getItem('epa:clases-errores') ?? '{}')]);
  expect(Object.keys(guardado[0])).toEqual(expect.arrayContaining(['cap01', 'cap01/pila-vacio']));
  expect(Object.keys(guardado[1])).toEqual(['cap01/vacio-dice-estado']);
  // the review lists it for tomorrow
  await ir(page, '/clases/repaso');
  await expect(page.locator('[data-repaso-cuenta]')).toHaveAttribute('data-repaso-cuenta', '0/1/0');
  await expect(page.locator('[data-repaso-proximo="cap01/vacio-dice-estado"]')).toContainText('mañana');
  await ir(page, '/clases/fundamentos/temario');
  await expect(page.locator('[data-clase-temario="cap01"]')).toHaveAttribute('data-estado', 'empezada');
});

test('el repaso espaciado: un error de hace dos días vuelve hoy como pregunta; al acertar, vuelve en 3 días', async ({ page }) => {
  const T = Date.now() - 2 * 86_400_000;
  await limpio(page, 'claro', { 'epa:clases-errores': { 'cap01/vacio-dice-estado': { t: T, eventos: [{ o: 'clase:cap01/pila-vacio', t: T }] } } });
  await ir(page, '/clases');
  await expect(page.locator('[data-ir-repaso]')).toContainText('1 para hoy');
  await ir(page, '/clases/repaso');
  await expect(page.locator('[data-repaso-cuenta]')).toHaveAttribute('data-repaso-cuenta', '1/0/0');
  const q = page.locator('[data-repaso-actual="cap01/vacio-dice-estado"]');
  await expect(q).toContainText('Una pila marca 1,5 V sin carga. ¿Está bien?');
  await captura(page, 'repaso-pregunta');
  await q.getByRole('button', { name: /No se sabe/ }).click();
  await expect(q.locator('[data-repaso-veredicto="bien"]')).toBeVisible();
  await expect(q.locator('[data-repaso-siguiente-fecha]')).toHaveText('Vuelve en 3 días.');
  await captura(page, 'repaso-acierto');
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => JSON.parse(localStorage.getItem('epa:clases-repaso') ?? '{}'));
  expect(r['cap01/vacio-dice-estado'].respuestas).toEqual([expect.objectContaining({ bien: true, p: 'clase:pila-vacio' })]);
  await q.locator('[data-repaso-siguiente]').click();
  await expect(page.locator('[data-repaso-cuenta]')).toHaveAttribute('data-repaso-cuenta', '0/1/0');
  await expect(page.locator('[data-repaso-proximo="cap01/vacio-dice-estado"]')).toContainText('1 de 4 aciertos');
  await page.setViewportSize({ width: 412, height: 915 });
  await sinScroll(page);
});

test('para imprimir: los apuntes y el simulacro con sus soluciones aparte salen como PDF', async ({ page }) => {
  test.setTimeout(120_000);
  await limpio(page, 'claro');
  await ir(page, '/clases/cap01');
  const caja = page.locator('[data-impresos41="cap01"]');
  for (const [tipo, nombre] of [
    ['apuntes', 'La fuente real el generador del FNIRSI como Thévenin — apuntes de la clase.pdf'],
    ['examen-soluciones', 'La fuente real el generador del FNIRSI como Thévenin — soluciones del simulacro.pdf'],
  ] as const) {
    const descarga = page.waitForEvent('download');
    await caja.locator(`[data-impreso="${tipo}"]`).click();
    const d = await descarga;
    // (the file's name is said on the page; headless Chromium names a download started after an await «download»)
    expect(readFileSync((await d.path())!).subarray(0, 5).toString()).toBe('%PDF-');
    await expect(caja.locator('[data-impreso-estado]')).toContainText(`PDF descargado`);
    await expect(caja.locator('[data-impreso-estado]')).toContainText(`«${nombre}»`);
    const inf = await page.evaluate(() => (window as unknown as { __epaUltimoPdf: { paginas: number; faltan: string[]; graficos: { fallidos: string[] } } }).__epaUltimoPdf);
    expect(inf.paginas).toBeGreaterThan(0);
    expect(inf.faltan).toEqual([]);
    expect(inf.graficos.fallidos).toEqual([]);
  }
  // a course class of 4.0 prints its project too
  await ir(page, '/clases/fundamentos');
  await expect(page.locator('[data-impresos41="fundamentos"] [data-impreso]')).toHaveCount(7);
});

test('el cuaderno de laboratorio: las medidas por clase con sus referencias y su veredicto, y el informe en PDF', async ({ page }) => {
  test.setTimeout(120_000);
  const t = Date.UTC(2026, 11, 11, 10);
  const entrada = {
    t,
    clave: 'analogica',
    tarjeta: 'banco-ganancia',
    clase: 'Electrónica analógica · El amplificador en emisor común',
    titulo: 'Su medida, con su incertidumbre',
    valor: -80.2,
    incertidumbre: 2.1,
    k: 2,
    unidad: '',
    referencias: [{ rotulo: 'El modelo con la carga', valor: -79.8, unidad: '', veredicto: 'cabe', texto: 'Cabe en la incertidumbre.' }],
  };
  await limpio(page, 'claro', { 'epa:clases-cuaderno': { [`analogica/banco-ganancia/${t.toString(36)}`]: entrada } });
  await ir(page, '/clases/cuaderno');
  const c = page.locator('[data-cuaderno41]');
  await expect(c.locator('[data-cuaderno-entrada="analogica/banco-ganancia"]')).toContainText('Su medida, con su incertidumbre');
  await expect(c.locator('[data-cuaderno-veredicto="cabe"]')).toContainText('la diferencia cabe en la incertidumbre');
  await captura(page, 'cuaderno');
  const descarga = page.waitForEvent('download');
  await c.locator('[data-cuaderno-exportar]').click();
  expect(readFileSync((await (await descarga).path())!).subarray(0, 5).toString()).toBe('%PDF-');
  await expect(c.locator('[data-cuaderno-estado]')).toContainText('PDF descargado');
  await expect(c.locator('[data-cuaderno-estado]')).toContainText('«Informe de prácticas.pdf»');
  await page.setViewportSize({ width: 412, height: 915 });
  await sinScroll(page);
});

test('la proyección de una clase del capítulo: la pantalla del aula con la parte como clave', async ({ page }) => {
  await limpio(page, 'claro');
  await page.goto('/aula.html#cap01');
  await expect(page.locator('[data-aula-ventana="cap01"]')).toBeVisible();
  await expect(page.locator('[data-aula-esperando]')).toBeVisible();
  await expect(page.locator('body')).not.toContainText('Falta el curso en la dirección');
  await expect(page.locator('body')).not.toContainText('No se ha podido cargar la clase');
  await ir(page, '/clases/cap01/proyeccion');
  await expect(page.locator('[data-proyeccion="cap01"]')).toBeVisible();
});

// ------------------------------------------------------------------ review of app41-temario (findings 1, 4, 8, 9, 10, 11)

test('revisión 1 y 8: «Comprobar el diseño» no deja nada en el cuaderno; una entrada se puede quitar', async ({ page }) => {
  test.setTimeout(120_000);
  const t = Date.UTC(2026, 11, 11, 10);
  const entrada = { t, clave: 'analogica', tarjeta: 'banco-ganancia', clase: 'Electrónica analógica · El amplificador', titulo: 'Su medida', valor: -80.2, incertidumbre: 2.1, k: 2, unidad: '' };
  await limpio(page, 'claro', { 'epa:clases-cuaderno': { [`analogica/banco-ganancia/${t.toString(36)}`]: entrada } });
  await ir(page, '/clases/analisis/diseno');
  const d = page.locator('[data-diseno]');
  await expect(d.locator('[data-comprobar-diseno]')).toBeEnabled({ timeout: 60_000 });
  for (let i = 0; i < 3; i++) {
    await d.locator('[data-comprobar-diseno]').click();
    await expect(d.locator('[data-resultado-diseno]')).toBeVisible();
  }
  await page.waitForTimeout(800);
  // (the card keeps its result, as in 4.0; the notebook only the entry it had)
  const [clases, cuaderno] = await page.evaluate(() => [JSON.parse(localStorage.getItem('epa:clases') ?? '{}'), JSON.parse(localStorage.getItem('epa:clases-cuaderno') ?? '{}')]);
  expect(Object.keys(clases).some((k) => k.startsWith('analisis/'))).toBe(true);
  expect(Object.keys(cuaderno)).toEqual([`analogica/banco-ganancia/${t.toString(36)}`]);
  await ir(page, '/clases/cuaderno');
  const c = page.locator('[data-cuaderno41]');
  await expect(c.locator('[data-cuaderno-entrada]')).toHaveCount(1);
  await expect(c.locator('[data-cuaderno-antiguas]')).toHaveCount(0);
  await c.locator('[data-cuaderno-quitar]').click();
  await c.locator('[data-cuaderno-quitar-si]').click();
  await expect(c.locator('[data-cuaderno-vacio]')).toBeVisible();
  await expect.poll(() => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('epa:clases-cuaderno') ?? '{}')).length)).toBe(0);
});

test('revisión 4: «n para hoy» en #/clases cuenta lo mismo que el repaso (sin errores de clases que ya no los tienen)', async ({ page }) => {
  const T = Date.now() - 2 * 86_400_000;
  const ev = (o: string) => ({ t: T, eventos: [{ o, t: T }] });
  await limpio(page, 'claro', { 'epa:clases-errores': { 'cap01/ya-no-existe': ev('clase:cap01/x'), 'cap07/algo': ev('clase:cap07/x') } });
  await ir(page, '/clases');
  await page.waitForTimeout(800);
  await expect(page.locator('[data-ir-repaso]')).not.toContainText('para hoy');
  await ir(page, '/clases/repaso');
  await expect(page.locator('[data-repaso-vacio]')).toBeVisible();
  // (with one that exists, both say one)
  await page.evaluate((T) => localStorage.setItem('epa:clases-errores', JSON.stringify({ 'cap01/ya-no-existe': { t: T, eventos: [{ o: 'clase:cap01/x', t: T }] }, 'cap01/vacio-dice-estado': { t: T, eventos: [{ o: 'clase:cap01/pila-vacio', t: T }] } })), T);
  await page.reload();
  await ir(page, '/clases');
  await expect(page.locator('[data-ir-repaso]')).toContainText('1 para hoy');
  await ir(page, '/clases/repaso');
  await expect(page.locator('[data-repaso-cuenta]')).toHaveAttribute('data-repaso-cuenta', '1/0/0');
});

test('revisión 9 y 10: un PDF cuya parte de la app no carga lo dice y libera el botón; una figura que no carga se avisa', async ({ page }) => {
  test.setTimeout(120_000);
  await limpio(page, 'claro');
  await page.route(/\/fig\/1\.11\.svg/, (r) => r.abort());
  await ir(page, '/clases/cap01');
  const caja = page.locator('[data-impresos41="cap01"]');
  const descarga = page.waitForEvent('download');
  await caja.locator('[data-impreso="apuntes"]').click();
  await descarga;
  await expect(caja.locator('[data-impreso-estado]')).toContainText('PDF descargado');
  await expect(caja.locator('[data-impreso-sin-figura]')).toContainText('una figura del libro no se ha podido cargar');
  // the module that makes PDFs does not load (a new page, so it is not in memory yet)
  const otra = await page.context().newPage();
  await otra.route(/impresos-app[^/]*\.js/, (r) => r.abort());
  await otra.goto('/#/clases/cap01');
  await asentar(otra);
  const c2 = otra.locator('[data-impresos41="cap01"]');
  await c2.locator('[data-impreso="examen"]').click();
  await expect(c2.locator('[data-impreso-estado]')).toContainText('no se ha podido cargar esta parte de la aplicación');
  await expect(c2.locator('[data-impreso="examen"]')).toBeEnabled();
  await expect(c2.locator('[data-impreso="examen"]')).not.toContainText('Preparando');
});

test('revisión 11: «#/clases/cap01/temario» lleva a las clases de su curso', async ({ page }) => {
  await limpio(page, 'claro');
  await ir(page, '/clases/cap01/temario');
  const t = page.locator('[data-temario-de-parte="cap01"]');
  await expect(t.locator('[data-temario-curso="fundamentos"]')).toHaveAttribute('href', '#/clases/fundamentos/temario');
  await expect(page.locator('body')).not.toContainText('Este curso no existe');
  // (a part in two courses lists both)
  await ir(page, '/clases/cap52/temario');
  await expect(page.locator('[data-temario-de-parte="cap52"] [data-temario-curso]')).toHaveCount(2);
  await ir(page, '/clases/no-existe/temario');
  await expect(page.locator('body')).toContainText('Este curso no existe');
});

test('4.1 (app41-motor4): un diseño «sobre el papel» no ofrece montarlo ni medirlo, y lo dice; uno que se monta, sí', async ({ page }) => {
  test.setTimeout(180_000);
  await limpio(page, 'claro');
  for (const [parte, bloque] of [['cap04', 'proteccion'], ['cap39', 'bateria'], ['cap50', 'peor-caso']] as const) {
    await ir(page, `/clases/${parte}/${bloque}/3`);
    const d = page.locator('[data-diseno]');
    await expect(d.locator('[data-comprobar-diseno]'), parte).toBeEnabled({ timeout: 60_000 });
    await expect(d.locator('[data-sobre-el-papel]'), parte).toContainText('Este diseño se queda sobre el papel: en esta clase no se monta ni se mide.');
    await expect(d.locator('[data-montarlo]'), parte).toHaveCount(0);
    await expect(d.locator('[data-montar]'), parte).toHaveCount(0);
    await expect(d, parte).not.toContainText('usted la mide');
    await sinScroll(page);
  }
  // (a design that is built keeps «Montarlo y medirlo»)
  await ir(page, '/clases/analisis/diseno');
  const d = page.locator('[data-diseno]');
  await expect(d.locator('[data-comprobar-diseno]')).toBeEnabled({ timeout: 60_000 });
  await expect(d.locator('[data-montarlo]')).toBeVisible();
  await expect(d.locator('[data-sobre-el-papel]')).toHaveCount(0);
});

test('4.1 (app41-motor5): el diseño sin Monte Carlo no dice «como dice el libro»; con una pieza por posición, ni serie ni paralelo', async ({ page }) => {
  test.setTimeout(180_000);
  await limpio(page, 'claro');
  // cap39: max_partes 1 and montecarlo: false (the book says nothing about a Monte Carlo there)
  await ir(page, '/clases/cap39/bateria/3');
  let d = page.locator('[data-diseno]');
  await expect(d.locator('[data-comprobar-diseno]')).toBeEnabled({ timeout: 60_000 });
  await expect(d.locator('[data-max-partes="1"]')).toHaveText('Una pieza de su inventario por posición');
  await expect(d.locator('[data-especificaciones]')).not.toContainText('en serie y en paralelo');
  await expect(d.locator('[data-nota-veredicto]')).toHaveText('Lo nominal de su diseño: el modelo de la clase. Esta tarjeta no hace Monte Carlo: el veredicto es el del diseño nominal.');
  await expect(d).not.toContainText('como dice el libro');
  await sinScroll(page);
  // digital (4.0): two parts and no Monte Carlo — the class's own text says why (apN#152), the note stays neutral
  await ir(page, '/clases/digital/diseno');
  d = page.locator('[data-diseno]');
  await expect(d.locator('[data-comprobar-diseno]')).toBeEnabled({ timeout: 60_000 });
  await expect(d.locator('[data-max-partes="2"]')).toHaveText('Hasta 2 piezas de su inventario por posición, en serie y en paralelo');
  await expect(d.locator('[data-nota-veredicto]')).toContainText('Esta tarjeta no hace Monte Carlo');
  await expect(d).not.toContainText('como dice el libro');
  await expect(page.locator('[data-tarjeta40="diseno-rb"]')).toContainText('Sin Monte Carlo: decide el peor caso, β = 200.');
  // analisis (4.0): three parts and a Monte Carlo
  await ir(page, '/clases/analisis/diseno');
  d = page.locator('[data-diseno]');
  await expect(d.locator('[data-comprobar-diseno]')).toBeEnabled({ timeout: 60_000 });
  await expect(d.locator('[data-max-partes="3"]')).toHaveText('Hasta 3 piezas de su inventario por posición, en serie y en paralelo');
  await expect(d.locator('[data-nota-veredicto]')).toHaveText(/^Lo nominal de su diseño: el modelo de la clase\. El histograma: el mismo modelo con \d+ copias de sus piezas\.$/);
});

test('4.1 (app41-motor4): la fila de simulación de una escalera que lee un transitorio desde t = 0, con su curva', async ({ page }) => {
  test.setTimeout(180_000);
  // (a SYNTHETIC card of the test, put into the published class: an RC of τ = RC = 1 s charged from 9 V, whose 63,2 %
  // the app's simulator reaches at 1 s; no class of the syllabus has such a ladder yet)
  const clase = JSON.parse(readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'public', 'libro', 'clases41', 'cap04.json'), 'utf8'));
  const v = (sim: string, unidad: string, valor: number) => ({ sim, nombre: sim, unidad, cifras: 3, recortar: true, valor, tipo: 'numero' });
  Object.assign(clase.clase.modelo.valores, { Vf_t: v('V_{F}', 'V', 9), R_t: v('R', 'Ω', 10000), C_t: v('C', 'F', 1e-4), tau_t: v('τ', 's', 1), V63_t: v('V', 'V', 9 * (1 - Math.exp(-1))), t_fin_t: v('t', 's', 5) });
  clase.clase.bloques[0].tarjetas.unshift({
    id: 'escalera-transitorio-prueba',
    tipo: 'escalera',
    titulo: 'El 63 % de la carga',
    libro: [],
    datos: {
      magnitud: { rotulo: 'Tiempo hasta el 63 %', unidad: 's', cifras: 3 },
      escalones: [{ id: 'tau', titulo: '1 · τ = RC', calculo: 'tau_t' }, { id: 'otra', titulo: '2 · Otra vez', calculo: 'tau_t' }],
      simulacion: { titulo: '3 · Simulación', esquema: { nombre: 'carga-rc', piezas: { fuente: 'Vf_t', r: 'R_t', c: 'C_t' } }, transitorio: { curva: 'vc', hasta: 't_fin_t', nivel: 'V63_t' } },
    },
  });
  await page.route('**/libro/clases41/cap04.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(clase) }));
  await limpio(page, 'claro');
  await ir(page, `/clases/cap04/${clase.clase.bloques[0].id}`);
  const e = page.locator('[data-escalera]');
  await expect(e.locator('[data-valor-fila="simulacion"]')).toHaveText(/^1,00\s?s$/, { timeout: 90_000 });
  await expect(e.locator('[data-curva-transitorio] svg polyline')).toHaveCount(1);
  await expect(e.locator('[data-romper]')).toHaveCount(0);
  await sinScroll(page);
});
