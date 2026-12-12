// 4.0 (app40a): the master classes in the browser, on the pilot class (Electrónica analógica, «El amplificador en
// emisor común»): the class map as the mock-up draws it, the prediction kept, resuming another day (a reload), a
// guided derivation checked symbolically (the mock-up's two attempts), a concept question that records a
// misconception and says where it comes back, the closing problem with its rubric and the prediction compared, the
// exam's clock, the projection with two windows (the presenter's and aula.html), axe in dark, sepia and light, and no
// horizontal scroll on the phone (412 px), the tablet (800 px) and the desktop.
//   PLAYWRIGHT_BROWSERS_PATH=… EPA_DIST=… EPA_PUERTO=… npx playwright test tests/clases40-navegador.spec.ts
import { test, expect, type Page } from '@playwright/test';
import { asentar, axe, limpio, sinHallazgos, type Tema } from './accesibilidad10-comun';

async function ir(page: Page, ruta: string) {
  await page.goto(`/#${ruta}`);
  await asentar(page);
}
const sinScroll = async (page: Page) => {
  const [sw, w] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  expect(sw).toBeLessThanOrEqual(w);
};

test('el mapa de la clase: la pregunta, la predicción, los bloques, seguir y proyectar; en el teléfono, la tableta y el ordenador', async ({ page }) => {
  await limpio(page, 'oscuro');
  await ir(page, '/clases');
  await expect(page.locator('[data-clase40="analogica"]')).toBeVisible();
  // (4.0 final: every course has its class from edition 4.6, none is missing)
  await expect(page.locator('[data-clase40-falta]')).toHaveCount(0);
  await page.locator('[data-clase40="analogica"]').click();
  await asentar(page);
  const mapa = page.locator('[data-mapa-clase="analogica"]');
  await expect(mapa.getByRole('heading', { level: 1 })).toHaveText('El amplificador en emisor común');
  await expect(mapa.locator('[data-pregunta-clase]')).toContainText('La pregunta de la clase');
  await expect(mapa.locator('[data-pregunta-clase]')).toContainText('¿cuánto cree que medirá en su banco');
  await expect(mapa.locator('[data-bloque40]')).toHaveCount(5);
  await expect(mapa.locator('[data-bloque40="cierre"]')).toContainText('Cierre: problema de examen y resumen');
  await expect(mapa.locator('[data-bloque40="pequena-senal"]')).toContainText('12 min');
  await expect(mapa.locator('[data-seguir-clase]')).toHaveText('Empezar la clase');
  await expect(mapa.locator('[data-proyectar]')).toBeVisible();
  await expect(mapa.getByRole('complementary', { name: 'Para esta clase' })).toContainText('El montaje');
  await expect(mapa.locator('[data-del-curso]')).toContainText('Simulacro de examen');
  await expect(mapa.locator('[data-borrador40]')).toHaveCount(0);
  // (app40e) the FNIRSI note gives the book's section by its number, and the question is compared with the bench
  await expect(mapa.locator('[data-aislamiento-fnirsi]')).toContainText('el libro lo recoge en la sección 48.13');
  await expect(mapa.locator('[data-aislamiento-fnirsi]')).not.toContainText('sec-new-47-cat');
  await expect(mapa.locator('[data-pregunta-clase]')).toContainText('La guarda la app y la compara con su medida en el bloque 3.');
  // «Aprender › Cursos» is marked
  await expect(page.locator('[data-grupo="aprender"][aria-current="page"]').first()).toBeAttached();
  await sinScroll(page);
  // (app40e) a class whose question is compared only with the model does not promise a measurement
  await ir(page, '/clases/sensores');
  const sensores = page.locator('[data-mapa-clase="sensores"] [data-pregunta-clase]');
  await expect(sensores).toContainText('La guarda la app y la compara en el bloque 3.');
  await expect(sensores).not.toContainText('con su medida');
});

test('la predicción se guarda, reanudar otro día lleva donde lo dejó, y la predicción queda fija al empezar', async ({ page }) => {
  await limpio(page, 'claro');
  await ir(page, '/clases/analogica');
  await page.locator('[data-diagnostico-oferta] button').click();
  await page.locator('[data-prediccion]').fill('−100');
  await page.locator('[data-prediccion]').press('Enter');
  await page.waitForTimeout(500);
  await page.reload();
  await asentar(page);
  await expect(page.locator('[data-prediccion]')).toHaveValue('−100');
  await expect(page.locator('[data-diagnostico-oferta]')).toHaveCount(0);
  // into block 2, its second card
  await ir(page, '/clases/analogica/pequena-senal/1');
  await expect(page.locator('[data-tarjeta40="ejemplo-ganancia"]')).toBeVisible();
  await page.waitForTimeout(600);
  // another day: the map says where to go on
  await ir(page, '/clases/analogica');
  await expect(page.locator('[data-seguir-clase]')).toHaveText('Seguir con el bloque 2');
  await expect(page.locator('[data-seguir-clase]')).toHaveAttribute('href', '#/clases/analogica/pequena-senal/1');
  await expect(page.locator('[data-bloque40="pequena-senal"]')).toHaveAttribute('data-estado', 'en-curso');
  await expect(page.locator('[data-prediccion]')).toHaveAttribute('readonly', '');
  await page.reload();
  await asentar(page);
  await expect(page.locator('[data-seguir-clase]')).toHaveAttribute('href', '#/clases/analogica/pequena-senal/1');
});

test('la deducción guiada: los dos intentos de la maqueta, comprobados de forma simbólica, y las pistas por capas', async ({ page }) => {
  await limpio(page, 'sepia');
  await ir(page, '/clases/analogica/pequena-senal');
  const d = page.locator('[data-deduccion="deduccion-ganancia"]');
  await expect(d.locator('[data-paso="paso-vo"]')).toHaveAttribute('data-estado', 'actual');
  await expect(d.locator('[data-paso="modelo-pequena-senal"]')).toHaveAttribute('data-estado', 'hecho');
  await expect(d.locator('[data-paso="paso-vbe"] [data-escrita]')).toContainText('v');
  const campo = d.locator('[data-entrada-paso]');
  // first attempt of the mock-up: no sign, no r_o
  await campo.fill('gm*vbe*RC');
  await d.locator('[data-comprobar]').click();
  await expect(d.locator('[data-veredicto="tipico"]')).toContainText('Primer intento');
  await expect(d.locator('[data-veredicto="tipico"]')).toContainText('Falta el signo');
  // a hint, then the right answer as the mock-up writes it
  await d.locator('[data-pista-boton]').click();
  await expect(d.locator('[data-pista="0"]')).toContainText('entre el colector y masa');
  await campo.fill('-gm*vbe*(RC||ro)');
  await d.locator('[data-comprobar]').click();
  await expect(d.locator('[data-paso="paso-vo"]')).toHaveAttribute('data-estado', 'hecho');
  await expect(d.locator('[data-paso="paso-vo"] [data-escrita]')).toContainText('R');
  // the last step: a missing r_o is fine there (its limit), the sign is not
  await expect(d.locator('[data-paso="paso-ganancia"]')).toHaveAttribute('data-estado', 'actual');
  await campo.fill('IC*RC/VT');
  await d.locator('[data-comprobar]').click();
  await expect(d.locator('[data-veredicto="tipico"]').last()).toContainText('El signo');
  await campo.fill('-IC*RC/VT');
  await d.locator('[data-comprobar]').click();
  await expect(d.locator('[data-deduccion-hecha]')).toBeVisible();
  sinHallazgos(await axe(page), 'deducción (sepia)');
  // the block's check is done: the map marks the block
  await ir(page, '/clases/analogica');
  await expect(page.locator('[data-bloque40="pequena-senal"]')).toHaveAttribute('data-estado', 'hecho');
});

test('la pregunta de concepto: el error con su nombre, «vuelve a salir en…», y el catálogo lo recuerda', async ({ page }) => {
  await limpio(page, 'oscuro');
  await ir(page, '/clases/analogica/diseno/3');
  const c = page.locator('[data-concepto="concepto-ce"]');
  await c.locator('[data-opcion="2"]').click();
  await expect(page.locator('[data-veredicto="mal"]')).toContainText('Confunde polarización y señal');
  await expect(page.locator('[data-vuelve]')).toContainText('Este error vuelve a salir en');
  await expect(page.locator('[data-vuelve] a').first()).toHaveAttribute('href', /#\/(clases|leccion|cap)/);
  await c.locator('[data-opcion="1"]').click();
  await expect(page.locator('[data-veredicto="bien"]')).toContainText('Eso es.');
  sinHallazgos(await axe(page), 'pregunta de concepto (oscuro)');
  await ir(page, '/clases/analogica/errores');
  await expect(page.locator('[data-error="polarizacion-vs-senal"]')).toContainText('una vez');
});

test('estimar antes de calcular, el ejemplo que se desvanece y el cierre con la rúbrica y la predicción comparada', async ({ page }) => {
  await limpio(page, 'claro');
  await ir(page, '/clases/analogica');
  await page.locator('[data-diagnostico-oferta] button').click();
  await page.locator('[data-prediccion]').fill('-60');
  await page.locator('[data-prediccion]').press('Enter');
  await ir(page, '/clases/analogica/polarizacion/3');
  const e = page.locator('[data-estimar40="estimar-vc"]');
  await e.locator('[data-comprobar]').click();
  await expect(page.locator('[data-veredicto]')).toContainText('El cálculo da');
  // the example: solved → gaps → alone
  await ir(page, '/clases/analogica/pequena-senal/1');
  await expect(page.locator('[data-ejemplo-fase="resuelto"] [data-resultado]')).toHaveCount(4);
  await page.locator('[data-siguiente-fase]').click();
  await expect(page.locator('[data-ejemplo-fase="huecos"] [data-hueco]')).toHaveCount(2);
  await page.locator('[data-solucion-boton]').click();
  await page.locator('[data-siguiente-fase]').click();
  await expect(page.locator('[data-ejemplo-fase="solo"] [data-hueco]')).toHaveCount(4);
  // the closing problem: deliver, self-assess, the summary
  await ir(page, '/clases/analogica/cierre');
  await page.locator('[data-parte40="cierre-a"] [data-planteamiento]').fill('Thévenin del divisor y malla base-emisor.');
  await page.locator('[data-parte40="cierre-a"] [data-respuesta]').fill('0,42 m');
  await page.locator('[data-parte40="cierre-b"] [data-respuesta]').fill('-IC*RC/VT');
  await page.locator('[data-parte40="cierre-b"] [data-respuesta]').press('Tab');
  await page.locator('[data-entregar]').click();
  await expect(page.locator('[data-parte40="cierre-b"] [data-criterio="expresion"] [data-auto]')).toHaveAttribute('data-auto', 'si');
  for (const b of await page.locator('[data-autoevaluar="1"]').all()) await b.click();
  await page.locator('[data-terminar-correccion]').click();
  await expect(page.locator('[data-nota]')).toContainText('de 5');
  await expect(page.locator('[data-resumen-clase]')).toBeVisible();
  await expect(page.locator('[data-su-prediccion]')).toContainText('−60');
  await expect(page.locator('[data-comparacion]')).toContainText('La fórmula del libro');
  sinHallazgos(await axe(page), 'cierre (claro)');
  await sinScroll(page);
});

test('el simulacro de examen con su reloj y la prueba de diagnóstico', async ({ page }) => {
  await limpio(page, 'oscuro');
  await ir(page, '/clases/analogica/examen');
  await page.locator('[data-empezar-examen]').click();
  await expect(page.locator('[data-reloj]')).toContainText(/Quedan 4[45]:/);
  await expect(page.locator('[data-problema] > [data-parte40]')).toHaveCount(7);
  await page.locator('[data-parte40="examen-a"] [data-solucion-boton]').click();
  await expect(page.locator('[data-parte40="examen-a"] [data-solucion]')).toContainText('sin XP');
  sinHallazgos(await axe(page), 'simulacro (oscuro)');
  await ir(page, '/clases/analogica/diagnostico');
  // one question at a time: option 1 (a wrong one in the pilot) for a concept question, «Comprobar» for an estimate
  for (let k = 0; k < 5; k++) {
    await expect(page.locator('[data-opcion="1"]').or(page.locator('[data-comprobar]')).first()).toBeVisible();
    if (await page.locator('[data-opcion="1"]').count()) await page.locator('[data-opcion="1"]').first().click();
    else await page.locator('[data-comprobar]').click();
    await page.waitForTimeout(300);
  }
  await expect(page.locator('[data-aciertos]')).toContainText('de 5');
  await expect(page.locator('[data-error-diagnostico]').first()).toBeVisible();
  await ir(page, '/clases/analogica/proyecto');
  await page.locator('[data-etapa="etapa-preamplificador"] [data-marca="montado"]').check();
  await page.reload();
  await asentar(page);
  await expect(page.locator('[data-etapa="etapa-preamplificador"] [data-marca="montado"]')).toBeChecked();
});

test('la proyección: el profesor abre la pantalla del aula en otra ventana y la lleva paso a paso', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'escritorio', 'dos ventanas: en el ordenador');
  await limpio(page, 'oscuro');
  await ir(page, '/clases/analogica/proyeccion');
  const p = page.locator('[data-proyeccion="analogica"]');
  await expect(p.getByRole('complementary', { name: 'Solo lo ve usted' })).toContainText('Guion de este paso');
  await expect(p.locator('[data-aparatos]')).toContainText('Sin aparatos conectados');
  const [aula] = await Promise.all([context.waitForEvent('page', { timeout: 20_000 }), p.locator('[data-abrir-aula]').click()]);
  await aula.waitForLoadState();
  expect(new URL(aula.url()).pathname).toMatch(/aula\.html$/);
  await expect(aula.locator('[data-aula-titulo]')).toContainText('La pregunta de la clase', { timeout: 20_000 });
  // the audience never sees the presenter's notes
  await expect(aula.getByText('Solo lo ve usted')).toHaveCount(0);
  await expect(aula.getByText('Guion de este paso')).toHaveCount(0);
  // next: block 1; then its first card
  await p.locator('[data-siguiente]').click();
  await expect(aula.locator('[data-aula-paso="1"]')).toBeVisible();
  await p.locator('[data-siguiente]').click();
  await expect(aula.locator('[data-aula-paso="2"]')).toBeVisible();
  // to the card with the live readings the class names: without instruments it says «Sin lectura», never a number
  // (4.1, app41 point 6: a bench card before it shows its own measurement's readings, data-aula-banco; also «Sin
  // lectura» without instruments)
  const deLaClase = '[data-aula-lecturas]:not([data-aula-banco])';
  for (let k = 0; k < 30 && !(await aula.locator(deLaClase).count()); k++) {
    if (await aula.locator('[data-aula-banco]').count()) await expect(aula.locator('[data-aula-banco] [data-lectura="0"]')).toHaveText('Sin lectura');
    await p.locator('[data-siguiente]').click();
  }
  await expect(aula.locator(`${deLaClase} [data-lectura="0"]`)).toHaveText('Sin lectura');
  await p.locator('[data-revelar]').click();
  await expect(aula.locator('[data-revelado-paso="0"]')).toContainText('invertida');
  sinHallazgos(await axe(aula, '.pagina-aula40'), 'pantalla del aula');
  sinHallazgos(await axe(page), 'vista del profesor');
  // the presenter leaves: the projection ends and its audience window is closed (review of 4.0, app40c)
  const cerrada = aula.waitForEvent('close', { timeout: 20_000 });
  await ir(page, '/clases/analogica');
  await cerrada;
  expect(aula.isClosed()).toBe(true);
});

test('la vista del aula dentro de la aplicación (pantalla duplicada), sin el carril ni la barra', async ({ page }) => {
  await limpio(page, 'claro');
  await ir(page, '/clases/analogica/proyeccion/aula');
  await expect(page.locator('[data-aula-app="analogica"]')).toBeVisible();
  await expect(page.locator('nav[aria-label="Secciones de la aplicación"]')).toHaveCount(0);
  await page.locator('[data-aula-app] [data-siguiente]').click();
  await expect(page.locator('[data-aula-paso="1"]')).toBeVisible();
  await sinScroll(page);
});

for (const tema of ['oscuro', 'sepia', 'claro'] as Tema[]) {
  test(`axe en ${tema}: la lista, el mapa, un bloque y los errores`, async ({ page }) => {
    await limpio(page, tema);
    for (const r of ['/clases', '/clases/analogica', '/clases/analogica/polarizacion', '/clases/analogica/errores', '/clases/analogica/proyecto']) {
      await ir(page, r);
      sinHallazgos(await axe(page), `${r} (${tema})`);
      await sinScroll(page);
    }
  });
}
