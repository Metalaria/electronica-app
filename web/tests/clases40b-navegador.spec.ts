// 4.0 (app40b) in the browser: the two main cards of app40b inside app40a's class engine (#/clases/analogica/<bloque>),
// with the pilot class's compiled file served with SYNTHETIC `datos` for its «escalera» and «diseno» cards (and the
// few model values they need: C_E, V_s, f, C_in, C_out) — a fixture of the test, not the class's content:
//   - the ladder: the model's rows, the app's ngspice in its worker (the simulation row), the jump marked, the
//     prediction placed, the bench row measured with the simulated bench of the tests (window.__epaBancoSimulado,
//     app30a's lib/banco30/backend-simulado.ts: never a measurement; the probes moved where each manual step says),
//     its value ± U and «¿La diferencia es real?», and «Rompa el último supuesto» simulating again;
//   - the design: the specifications, the owner's inventory, the nominal checks, the seeded Monte Carlo and its
//     histogram, «Céntrelo» and its suggestion applied, «Comprobar el diseño», a part added to the inventory;
//   - both on the desktop, the owner's phone and the tablet, in the dark, sepia and light themes: axe without findings
//     and no sideways scroll.
//   PLAYWRIGHT_BROWSERS_PATH=… npx playwright test tests/clases40b-navegador.spec.ts
import { test, expect, type Page, type Route } from '@playwright/test';
import { asentar, axe, limpio, sinHallazgos, type Tema } from './accesibilidad10-comun';

type Json = Record<string, unknown>;

const MAG = (sim: string, nombre: string, unidad: string, valor: number) => ({ sim, nombre, unidad, cifras: 3, recortar: true, valor, tipo: 'numero' });

/** The synthetic data of the test for the pilot class's cards (CONTRATO_CLASES.md §5.3 shapes). */
const ESCALERA = {
  magnitud: { rotulo: 'Ganancia', unidad: '', cifras: 3 },
  escalones: [
    { id: 'ideal', titulo: '1 · Ideal', detalle: '−g_{m}·R_{C}', calculo: 'A_v' },
    { id: 'ro', titulo: '2 · Con r_{o}', detalle: 'efecto Early', calculo: 'A_v_ro' },
    { id: 'carga', titulo: '3 · Con la carga', detalle: 'R_{C} ∥ R_{L} ∥ r_{o}', calculo: 'A_v_L' },
  ],
  simulacion: {
    titulo: '4 · Simulación',
    detalle: 'el simulador de la aplicación',
    esquema: {
      nombre: 'emisor-comun',
      piezas: { vcc: 'V_CC', r1: 'R_1', r2: 'R_2', rc: 'R_C', re: 'R_E', ce: 'C_E', beta: 'beta', vbe: 'V_BE', fuente: 'V_s', f: 'f', cin: 'C_in', cout: 'C_out', carga: 'R_L' },
      modelo_transistor: { VAF: 'V_A' },
    },
  },
  banco: {
    titulo: '5 · Su banco',
    detalle: 'salida entre entrada',
    medida: {
      tipo: 'ganancia',
      metodo: 'multimetro',
      puntos: [{ rotulo: 'la base del transistor' }, { rotulo: 'la salida del circuito' }],
      generador: { frecuencia: 'f', amplitud: 'Ponga la amplitud más baja del generador.', entrada: 'la entrada del circuito' },
      lecturas: 3,
      signo: -1,
    },
  },
  comentarios: [{ entre: [1, 2], texto: 'Contaba con algo de pérdida, pero no con toda la de la carga.' }],
  romper: {
    titulo: 'Rompa el último supuesto',
    texto: 'El modelo pide señal pequeña. Suba la entrada.',
    valor: 'V_s',
    min: 0.001,
    max: 0.04,
    paso: 0.001,
    rotulo: 'Amplitud del generador',
    umbral: 0.1,
    iguales: 'Los dos semiciclos son iguales.',
    distintos: 'Los semiciclos ya no son iguales: la ganancia depende de la amplitud.',
  },
};

const DISENO = {
  especificaciones: [
    { valor: 'A_v_L', min: -55, max: -45, rotulo: 'A_{v} con la carga', centrar: true },
    { valor: 'I_C', max: 0.001, unidad: 'A', rotulo: 'I_{C}' },
  ],
  posiciones: [
    { valor: 'R_C', tipo: 'resistencia', rotulo: 'R_{C}', donde: 'entre V_{CC} y el colector' },
    { valor: 'R_E', tipo: 'resistencia', rotulo: 'R_{E}', donde: 'entre el emisor y masa' },
  ],
  max_partes: 3,
  inicio: { R_C: [2000, 330], R_E: 220 },
  // (the final pilot computes V_BE from the author's measured law: what varies from one transistor to another is that
  // law's V_BE at 1 mA, V_0, ± 20 mV as the book's design block says; app40e)
  variaciones: { resistencias: 0.05, valores: { beta: { min: 200, max: 450 }, V_0: { mas_menos: 0.02 } } },
  montecarlo: { muestras: 1000, semilla: 7 },
  exigir: 0.9,
};

/** Serves the pilot class's file with the synthetic data, on the first card of each type. */
async function servirClase(page: Page): Promise<void> {
  await page.route('**/libro/clases40/analogica.json', async (r: Route) => {
    const resp = await r.fetch();
    const d = (await resp.json()) as Json;
    const clase = d.clase as Json;
    const modelo = clase.modelo as { valores: Json };
    Object.assign(modelo.valores, {
      C_E: MAG('C_{E}', 'condensador de desvío', 'F', 1e-3),
      V_s: MAG('V_{s}', 'amplitud de la señal', 'V', 0.001),
      f: MAG('f', 'frecuencia', 'Hz', 1000),
      C_in: MAG('C_{in}', 'acoplo de entrada', 'F', 1e-3),
      C_out: MAG('C_{out}', 'acoplo de salida', 'F', 1e-3),
    });
    for (const b of clase.bloques as { tarjetas?: Json[] }[])
      for (const t of b.tarjetas ?? []) {
        if (t.tipo === 'escalera') t.datos = ESCALERA;
        if (t.tipo === 'diseno') t.datos = DISENO;
      }
    await r.fulfill({ json: d });
  });
}

/** The block of the first card of a type (the engine's route #/clases/analogica/<bloque>/<n>). */
async function rutaDe(page: Page, tipo: string): Promise<string> {
  const d = (await (await page.request.get('/libro/clases40/analogica.json')).json()) as { clase: { bloques: { id: string; tarjetas?: { tipo: string }[] }[] } };
  for (const b of d.clase.bloques) {
    const n = (b.tarjetas ?? []).findIndex((t) => t.tipo === tipo);
    if (n >= 0) return `/clases/analogica/${b.id}${n ? `/${n}` : ''}`;
  }
  throw new Error(`la clase no tiene ninguna tarjeta ${tipo}`);
}

/**
 * A clean profile: the theme, the class's prediction (−110: between the final pilot's rows «con r_o», about −141, and
 * «con la carga», about −9x, where the class file's comment goes; app40e) and its diagnostic test skipped.
 */
async function preparar(page: Page, tema: Tema): Promise<void> {
  await limpio(page, tema, { 'epa:clases': { analogica: { t: 1, prediccion: { valor: -110, t: 1 }, iniciada: 1, diagnosticoSaltado: 1 } } });
  await page.addInitScript(() => {
    const w = window as unknown as { __epaBancoSimulado: unknown; __epaPunto: string };
    w.__epaPunto = 'entrada';
    // (a synthetic stage of gain 2 between the generator and the meters; the Brymen already in AC volts)
    w.__epaBancoSimulado = { modo: 3, funcionBrymen: 'V AC', respuesta: () => (w.__epaPunto === 'salida' ? 2 : 1) };
  });
  await servirClase(page);
}

async function ir(page: Page, ruta: string, sel: string): Promise<void> {
  await page.goto(`/#${ruta}`);
  await asentar(page);
  await expect(page.locator(sel).first()).toBeVisible({ timeout: 60_000 });
}

/** With EPA_CAPTURAS_40B, a screenshot of the page into that folder (to look at the layout by eye). */
async function captura(page: Page, nombre: string): Promise<void> {
  const dir = process.env.EPA_CAPTURAS_40B;
  if (dir) await page.screenshot({ path: `${dir}/${nombre}.png`, fullPage: true });
}

const cabe = async (page: Page) => {
  const { ancho, total } = await page.evaluate(() => ({ ancho: window.innerWidth, total: document.documentElement.scrollWidth }));
  expect(total).toBeLessThanOrEqual(ancho);
};

/** The theme changed in the stored preferences, and the page loaded again with it. */
async function conTema(page: Page, tema: Tema): Promise<void> {
  await page.evaluate((t) => {
    const p = JSON.parse(localStorage.getItem('epa:prefs') ?? '{}') as Record<string, unknown>;
    localStorage.setItem('epa:prefs', JSON.stringify({ ...p, tema: t }));
  }, tema);
  await page.reload();
  await asentar(page);
}

async function simulacionLista(page: Page): Promise<string> {
  const v = page.locator('[data-valor-fila="simulacion"]');
  await expect(v).not.toContainText('simulando', { timeout: 120_000 });
  return (await v.textContent())?.trim() ?? '';
}

test.describe('escritorio', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'escritorio'));

  test('la escalera: modelo, simulación, salto, predicción, su banco con incertidumbre, la diferencia y romper el supuesto', async ({ page }) => {
    test.setTimeout(240_000);
    await preparar(page, 'oscuro');
    const ruta = await rutaDe(page, 'escalera');
    await ir(page, ruta, '[data-escalera]');
    const e = page.locator('[data-escalera]');
    await expect(e.locator('[data-fila]')).toHaveCount(5);
    await expect(e.locator('[data-valor-fila="ideal"]')).toHaveText(/^−\d/);
    const sim = await simulacionLista(page);
    // (the final pilot's model, app40e: about −144 ideal, −9x with r_o and the load — the book's «sobre 91»)
    expect(sim).toMatch(/^−9\d/);
    // (the jump: the load's row, from −14x to −9x)
    await expect(e.locator('[data-salto]')).toHaveAttribute('data-fila', 'carga');
    await expect(e.locator('[data-fila="carga"]')).toContainText('aquí está el salto');
    await expect(e.locator('[data-prediccion-escalera]')).toContainText('Su predicción al empezar la clase');
    await expect(e.locator('[data-prediccion-escalera]')).toContainText('Contaba con algo de pérdida');

    // the bench row: the recipe with the simulated bench, the probes moved where each step says
    const banco = e.locator('[data-banco-escalera]');
    await banco.locator('[data-empezar-circuito]').click();
    const manual = banco.locator('[data-paso-manual-circuito]');
    const fin = banco.locator('[data-valor-medido]');
    const textos: string[] = [];
    for (let k = 0; k < 12; k++) {
      await expect(manual.or(fin).first()).toBeVisible({ timeout: 60_000 });
      if (await fin.count()) break;
      const t = (await manual.locator('.texto').textContent()) ?? '';
      textos.push(t);
      if (/Punta roja [^\n]* a la salida/.test(t)) await page.evaluate(() => ((window as unknown as { __epaPunto: string }).__epaPunto = 'salida'));
      else if (/Punta roja [^\n]* a la base/.test(t)) await page.evaluate(() => ((window as unknown as { __epaPunto: string }).__epaPunto = 'entrada'));
      await manual.locator('[data-hecho-circuito]').click();
      await expect(manual.locator('.texto')).not.toHaveText(t, { timeout: 60_000 }).catch(() => undefined);
    }
    await expect(fin).toContainText('±', { timeout: 120_000 });
    await expect(fin).toHaveText(/^−2,0\d* ± 0,0\d+$/);
    await expect(banco.locator('[data-banco-simulado]')).toBeVisible();
    expect(textos.join('\n')).toContain('Pinza negra del generador del FNIRSI a masa.');
    expect(textos.join('\n')).toContain('no puede cambiar la amplitud por USB');
    await banco.locator('details summary').click();
    await expect(banco.locator('[data-balance] [data-termino]').first()).toBeVisible();
    await expect(banco.locator('[data-balance]')).toContainText('manual del Brymen');
    await expect(e.locator('[data-valor-fila="banco"]')).toContainText('±');
    // (a synthetic stage of gain 2 against a simulation of about −93: the difference is real)
    await expect(e.locator('[data-diferencia-real] [data-veredicto]')).toHaveAttribute('data-veredicto', 'real');
    // (4.1, review of app41-temario finding 2: the measurement goes to the lab notebook with each row of the ladder —
    // the three models and the simulation, legible as plain text: «r_o», not «ro» — and the verdict of each; the
    // simulated bench says so)
    await expect.poll(() => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('epa:clases-cuaderno') ?? '{}')).length)).toBe(1);
    const nota = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('epa:clases-cuaderno') ?? '{}'))[0] as { simulado: boolean; referencias: { rotulo: string; veredicto: string }[] });
    expect(nota.simulado).toBe(true);
    expect(nota.referencias.map((r) => r.rotulo)).toEqual(['1 · Ideal', '2 · Con r_o', '3 · Con la carga', '4 · Simulación']);
    expect(nota.referencias.at(-1)!.veredicto).toBe('real');

    // break the assumption: a big signal, simulated again
    const mando = e.locator('[data-romper-mando]');
    await mando.evaluate((el: HTMLInputElement) => {
      el.value = '0.03';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await expect(e.locator('[data-romper-resultado]')).toBeVisible({ timeout: 120_000 });
    await expect(e.locator('[data-romper-resultado]')).toContainText('Ganancia de la fundamental');
    await expect(e.locator('[data-frase-semiciclos]')).toHaveText('Los semiciclos ya no son iguales: la ganancia depende de la amplitud.');
    await captura(page, 'escalera-escritorio-oscuro');
    sinHallazgos(await axe(page, '[data-escalera]'), 'escalera, oscuro');
    await cabe(page);
    for (const t of ['sepia', 'claro'] as const) {
      await conTema(page, t);
      await expect(e).toBeVisible({ timeout: 60_000 });
      await simulacionLista(page);
      sinHallazgos(await axe(page, '[data-escalera]'), `escalera, ${t}`);
    }
  });

  test('el diseño: especificaciones, inventario, nominal, Monte Carlo, céntrelo, comprobar y una pieza nueva', async ({ page }) => {
    test.setTimeout(240_000);
    await preparar(page, 'sepia');
    await ir(page, await rutaDe(page, 'diseno'), '[data-diseno]');
    const d = page.locator('[data-diseno]');
    await expect(d.locator('[data-especificaciones]')).toContainText('A');
    // (the owner's nine resistors and the 1 kΩ of the book's appendix M, app40e)
    await expect(d.locator('[data-su-inventario] .ficha')).toHaveCount(10);
    await expect(d.locator('[data-posicion="R_C"]')).toContainText('2 kΩ + 330 Ω');
    await expect(d.locator('[data-nominal] li')).toHaveCount(2);
    const mc = d.locator('[data-montecarlo]');
    await expect(mc).toContainText('1000 copias');
    await expect(mc.locator('[data-histograma] svg rect.barra')).not.toHaveCount(0);
    const f1 = await mc.locator('[data-fraccion]').getAttribute('data-fraccion');
    // (seeded: the same copies after a reload)
    await page.reload();
    await asentar(page);
    await expect(mc.locator('[data-fraccion]')).toHaveAttribute('data-fraccion', f1!);
    // «Céntrelo»
    await d.locator('[data-buscar-centro]').click();
    await expect(d.locator('[data-sugerencia]').or(d.locator('[data-sin-sugerencia]'))).toBeVisible();
    if (await d.locator('[data-probar-sugerencia]').count()) {
      await d.locator('[data-probar-sugerencia]').click();
      await expect(d.locator('[data-nominal] li[data-cumple="si"]').first()).toBeVisible();
    }
    await d.locator('[data-comprobar-diseno]').click();
    await expect(d.locator('[data-resultado-diseno]')).toBeVisible();
    // the build list
    await d.locator('[data-montarlo]').click();
    await expect(d.locator('[data-lista-montaje] li')).toHaveCount(2);
    // a part added to the inventory (synchronised store `clases-inventario`)
    await d.locator('[data-su-inventario] details summary').click();
    await d.locator('[data-valor-nuevo]').fill('4k7');
    await d.locator('[data-anadir-pieza] button[type="submit"]').click();
    await expect(d.locator('[data-su-inventario] .ficha')).toHaveCount(11);
    await expect.poll(() => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('epa:clases-inventario') ?? '{}')).length)).toBe(1);
    await captura(page, 'diseno-escritorio-sepia');
    sinHallazgos(await axe(page, '[data-diseno]'), 'diseño, sepia');
    await cabe(page);
    for (const t of ['oscuro', 'claro'] as const) {
      await conTema(page, t);
      await expect(d).toBeVisible({ timeout: 60_000 });
      sinHallazgos(await axe(page, '[data-diseno]'), `diseño, ${t}`);
    }
  });
});

for (const proyecto of ['movil', 'tableta'] as const) {
  test.describe(proyecto, () => {
    test.beforeEach(({}, info) => test.skip(info.project.name !== proyecto, proyecto));

    test(`la escalera y el diseño en ${proyecto === 'movil' ? 'el teléfono del dueño' : 'la tableta'}: sin desplazamiento lateral y axe en los tres temas`, async ({ page }) => {
      test.setTimeout(240_000);
      await preparar(page, 'claro');
      const re = await rutaDe(page, 'escalera');
      const rd = await rutaDe(page, 'diseno');
      for (const t of ['claro', 'sepia', 'oscuro'] as const) {
        if (t !== 'claro') await conTema(page, t);
        await ir(page, re, '[data-escalera]');
        await simulacionLista(page);
        await cabe(page);
        await captura(page, `escalera-${proyecto}-${t}`);
        sinHallazgos(await axe(page, '[data-escalera]'), `escalera, ${proyecto}, ${t}`);
        await ir(page, rd, '[data-diseno]');
        await expect(page.locator('[data-montecarlo]')).toBeVisible();
        await cabe(page);
        await captura(page, `diseno-${proyecto}-${t}`);
        sinHallazgos(await axe(page, '[data-diseno]'), `diseño, ${proyecto}, ${t}`);
      }
    });
  });
}
