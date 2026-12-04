// 3.0 (app30c) in the browser: point 2, «del esquema a la medida», one complete flow with the simulated bench of the
// tests (window.__epaBancoSimulado → app30a's lib/banco30/backend-simulado.ts through app30b's lib/libro-vivo/banco.ts;
// never a measurement):
//   - an RC low-pass handed to the schematic editor as a netlist («Editar el esquema»), drawn, and sent with «Medir con
//     su banco» to #/banco/circuito/editor;
//   - simulated over its tolerance band (the app's ngspice in its worker), assembled (the virtual breadboard opens; the
//     real one, step by step, to the end), measured at three frequencies with the bench (the reader's steps answered
//     one by one, the simulated probes moved where each step says), the simulated and the measured laid over each other
//     at the REAL frequencies of the divider (1694 Hz asked → 1694,92 Hz), and saved in the bench notebook;
//   - a practice of chapter 21 (practice 1): its DC points, the AC ones declared with their reason, the 2.3 guides;
//   - the owner's phone (412 × 915): the chooser and a practice without sideways scroll; axe.
//   PLAYWRIGHT_BROWSERS_PATH=… EPA_GRUPO=medida30 npx playwright test tests/medida30-navegador.spec.ts --workers=2
import { test, expect, type Page } from '@playwright/test';
import { asentar, axe, limpio, sinHallazgos } from './accesibilidad10-comun';

const RC = `* Paso bajo RC
V1 in 0 DC 0 AC 1 SIN(0 1 1k)
R1 in out 10k
C1 out 0 10n
.tran 1u 5m
.end
`;

async function ir(page: Page, ruta: string, sel: string): Promise<void> {
  await page.goto(`/#${ruta}`);
  await asentar(page);
  await expect(page.locator(sel).first()).toBeVisible({ timeout: 60_000 });
}

const cabe = async (page: Page, ancho: number) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(ancho);

/**
 * The simulated bench: «out» is an RC low-pass 10 kΩ / 10,4 nF (a capacitor 4 % over its nominal, inside its ±10 %);
 * anywhere else, the generator itself. The test moves the probes where each manual step says (window.__epaPunto).
 */
async function bancoSimulado(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __epaBancoSimulado: unknown; __epaPunto: string };
    w.__epaPunto = 'in';
    w.__epaBancoSimulado = {
      modo: 3,
      funcionFnirsi: 'vac',
      respuesta: (f: number) => (w.__epaPunto === 'out' ? 1 / Math.hypot(1, 2 * Math.PI * f * 10e3 * 10.4e-9) : 1),
    };
  });
}

test.describe('escritorio', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'escritorio'));

  test('un RC del editor: simular, montar, medir con el banco simulado, superponer y guardar en el cuaderno', async ({ page }) => {
    test.setTimeout(240_000);
    await limpio(page, 'claro');
    await bancoSimulado(page);
    await page.addInitScript((texto) => {
      if (!sessionStorage.getItem('rc-dado')) {
        sessionStorage.setItem('rc-dado', '1');
        sessionStorage.setItem('epa:editor-traspaso', JSON.stringify({ texto, origen: { tipo: 'texto' } }));
      }
    }, RC);

    // 1. the circuit, from the editor
    await ir(page, '/editor/importar', '[data-medir-con-banco]');
    await expect(page.locator('[data-medir-con-banco]')).toBeEnabled({ timeout: 60_000 });
    await page.locator('[data-medir-con-banco]').click();
    await expect(page).toHaveURL(/#\/banco\/circuito\/editor$/);
    const pagina = page.locator('[data-circuito-medida="editor"]');
    await expect(pagina).toBeVisible({ timeout: 60_000 });
    await expect(pagina.locator('[data-tolerancias]')).toContainText('R1 ± 5 %');
    await expect(pagina.locator('[data-tolerancias]')).toContainText('C1 ± 10 %');
    await expect(pagina.locator('[data-netlist-circuito]')).toContainText('R1 in out');

    // 2. the point (the output's AC voltage, chosen at first), three frequencies, the simulation over the band
    const punto = pagina.locator('[data-punto="vac:out"]');
    await expect(punto).toBeChecked();
    await expect(pagina.locator('[data-declarado="vdc:out"]')).toContainText('ninguna fuente de continua');
    await pagina.locator('[data-frecuencias-circuito]').fill('200; 1694; 2640; 60000');
    await expect(pagina.locator('text=Fuera de lo que admite el generador')).toContainText('60000');
    await pagina.locator('[data-simular-circuito]').click();
    await expect(pagina.locator('[data-simulacion-lista]')).toBeVisible({ timeout: 120_000 });
    await expect(pagina.locator('[data-simulacion-lista]')).toContainText('11 corridas');
    await expect(pagina.locator('[data-simulacion-lista] svg[role="img"]')).toHaveCount(1);

    // 3. the assembly: the virtual breadboard opens over the page (and closes), the real one step by step to the end
    await pagina.locator('button[data-montar-virtual]').click();
    const capa = page.locator('.capa-protoboard[role="dialog"]');
    await expect(capa).toBeVisible({ timeout: 60_000 });
    await capa.locator('button[aria-label="Cerrar y volver al esquema"]').first().click();
    await expect(capa).toHaveCount(0);
    await pagina.locator('[data-montar-real] summary').click();
    const hecho = pagina.locator('[data-montaje-hecho]');
    for (let k = 0; k < 12 && (await hecho.count()); k++) await hecho.click();
    await expect(pagina.locator('[data-montaje-terminado]')).toBeVisible();

    // 4. the measurement: the reader's steps answered, the simulated probes moved where each one says
    await expect(pagina.locator('[data-cambios-circuito]')).toHaveCount(0);
    await pagina.locator('[data-empezar-circuito]').click();
    const manual = pagina.locator('[data-paso-manual-circuito]');
    const fin = pagina.locator('[data-fin-circuito]');
    const textos: string[] = [];
    for (let k = 0; k < 20; k++) {
      await expect(manual.or(fin).first()).toBeVisible({ timeout: 60_000 });
      if (await fin.count()) break;
      const t = (await manual.locator('.texto').textContent()) ?? '';
      textos.push(t);
      const m = /Punta roja [^\n]*?nudo «([^»]+)»/.exec(t);
      if (m) await page.evaluate((p) => ((window as unknown as { __epaPunto: string }).__epaPunto = p), m[1]!);
      await manual.locator('[data-hecho-circuito]').click();
      await expect(manual.locator('.texto')).not.toHaveText(t, { timeout: 60_000 }).catch(() => undefined);
    }
    await expect(fin).toHaveAttribute('data-fin-circuito', 'terminada', { timeout: 120_000 });
    // (one line per clip and probe; the amplitude is the reader's, the output left on)
    expect(textos.join('\n')).toContain('Pinza roja del generador del FNIRSI al nudo «in» del esquema.');
    expect(textos.join('\n')).toContain('Deje la salida encendida');
    expect(textos.some((t) => t.includes('Punta roja del Brymen (borne V) al nudo «out»'))).toBe(true);
    await expect(pagina.locator('[data-banco-simulado-circuito]')).toHaveText('Banco simulado de las pruebas: no es una medida.');
    await expect(pagina.locator('[data-frecuencias-circuito]').last()).toContainText('1694,92 Hz (pedidos 1694)');
    await expect(pagina.locator('[data-frecuencias-circuito]').last()).toContainText('2643,17 Hz (pedidos 2640)');

    // 5. the simulated and the measured: at the real frequencies, inside the band, the difference, no other verdict
    const comp = page.locator('[data-comparacion-circuito="lista"]');
    await expect(comp).toBeVisible({ timeout: 120_000 });
    const filas = comp.locator('[data-tabla-resultado="comparacion-circuito"] tbody tr');
    await expect(filas).toHaveCount(4);
    await expect(filas.nth(2)).toContainText('1,695 kHz');
    for (const k of [1, 2, 3]) {
      await expect(filas.nth(k)).toContainText('Dentro de la banda');
      await expect(filas.nth(k).locator('td').nth(6)).toHaveText(/^[+−]\d/);
    }
    await expect(comp.locator('svg[role="img"]')).toHaveCount(1);
    await expect(comp.locator('figcaption, svg').first()).toBeVisible();
    await expect(comp.locator('[data-lineas-circuito] li')).toHaveCount(3);
    sinHallazgos(await axe(page, '[data-circuito-medida]'), 'del esquema a la medida, comparación');

    // the bench notebook: the run, simulated, from which the profile learns nothing
    await comp.locator('[data-guardar-circuito]').click();
    await expect(comp.locator('[data-guardado-circuito]')).toContainText('el perfil del banco no aprende de él');
    await ir(page, '/instrumentos/cuaderno', '[data-cuaderno]');
    const e = page.locator('[data-entrada-cuaderno="banda"]');
    await expect(e).toHaveCount(1);
    await expect(e.locator('h3')).toHaveText('Banco simulado (no es una medida): del esquema a la medida, «Paso bajo RC»');
    await expect(e.locator('table')).toContainText('Diferencia (medido − simulado)');
    await expect(e.locator('table')).toContainText('Dentro de la banda');
  });

  test('una práctica del libro: sus puntos de continua, la alterna declarada y las guías de montaje de la 2.3', async ({ page }) => {
    await limpio(page, 'oscuro');
    await ir(page, '/banco', '[data-ir-circuito]');
    await page.locator('[data-ir-circuito]').click();
    await expect(page.locator('[data-circuito-medida="elegir"]')).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('[data-circuito-practica]')).toHaveCount(12);
    await page.locator('[data-circuito-practica="1"]').click();
    const pagina = page.locator('[data-circuito-medida="practica-1"]');
    await expect(pagina).toBeVisible({ timeout: 60_000 });
    await expect(pagina.locator('[data-tolerancias]')).toContainText('como dice el libro');
    await expect(pagina.locator('[data-punto="vdc:out"]')).toBeVisible();
    await expect(pagina.locator('[data-punto="idc:R1"]')).toBeVisible();
    await expect(pagina.locator('[data-declarado="vac:out"]')).toContainText('fuente de señal');
    await expect(pagina.locator('a[data-montar-real]')).toHaveAttribute('href', '#/instrumentos/montaje/1');
    await expect(pagina.locator('a[data-montar-virtual]')).toHaveAttribute('href', '#/protoboard/practica/1');
    await pagina.locator('[data-simular-circuito]').click();
    const sim = pagina.locator('[data-simulacion-lista]');
    await expect(sim).toBeVisible({ timeout: 120_000 });
    // (9 V × 4,7 k / 14,7 k with the supply as written: the run redoes it with the supply measured)
    await expect(sim.locator('[data-tabla-resultado="sim-dc"]')).toContainText('2,878 V');
    await expect(pagina.locator('[data-empezar-circuito]')).toBeVisible();
    sinHallazgos(await axe(page, '[data-circuito-medida]'), 'del esquema a la medida, práctica 1');
  });
});

test.describe('móvil', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'movil', 'el teléfono del dueño'));

  test('el teléfono del dueño: la lista y una práctica caben sin desplazamiento lateral', async ({ page }) => {
    await limpio(page, 'sepia');
    await ir(page, '/banco/circuito', '[data-circuito-medida="elegir"]');
    await cabe(page, 412);
    await ir(page, '/banco/circuito/practica/5', '[data-circuito-medida="practica-5"]');
    const pagina = page.locator('[data-circuito-medida="practica-5"]');
    await expect(pagina.locator('[data-punto="vac:out"]')).toBeChecked();
    await pagina.locator('[data-simular-circuito]').click();
    await expect(pagina.locator('[data-simulacion-lista]')).toBeVisible({ timeout: 120_000 });
    await cabe(page, 412);
    sinHallazgos(await axe(page, '[data-circuito-medida]'), 'del esquema a la medida en el teléfono');
  });
});
