// 4.1 (ENCARGO_41 points 2, 5 and 8) in the browser, with the fake link (transporte.ts Falso) of the image of
// 11-dic-2026 handing over the owner's own bench records of that day (tests/pieza41/capturas-2026-12-11.json.gz, as
// 0xA0/0xA1 events): on «Medir › Banco»,
//   - the lock's checkbox, off by default, with the owner's two warnings next to it, only with an image that has it;
//   - «¿Qué pieza es?»: the reference captured (no part), then the resistor marked 330 Ω captured through the real
//     connection and analysed, and its measurement noted in the inventory's «330 Ω».
//   PLAYWRIGHT_BROWSERS_PATH=… npx playwright test tests/pieza41-navegador.spec.ts --project=escritorio
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { test, expect, type Page } from '@playwright/test';
import { asentar, limpio } from './accesibilidad10-comun';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const CAPTURAS = JSON.parse(gunzipSync(readFileSync(path.join(AQUI, 'pieza41', 'capturas-2026-12-11.json.gz'))).toString()) as Record<string, [0 | 1, number, string][]>;

/** One record as the link's events: a 0xA0 header with the 56 settings bytes and 0xA1 reports of up to 56 samples. */
function eventos(clave: string): number[][] {
  const out: number[][] = [];
  let sec = 0;
  for (const [canal, tick, h] of CAPTURAS[clave]!) {
    const b = Array.from(Buffer.from(h, 'hex'));
    sec = (sec + 1) & 0xff;
    const t = [tick & 0xff, (tick >>> 8) & 0xff, (tick >>> 16) & 0xff, (tick >>> 24) & 0xff];
    out.push([0xa0, sec, canal, 56, ...t, ...b.slice(0, 56)]);
    const datos = b.slice(56);
    for (let o = 0; o < datos.length; o += 56) {
      const trozo = datos.slice(o, o + 56);
      const r = [0xa1, sec, canal, trozo.length, o & 0xff, (o >>> 8) & 0xff, 0, 0, ...trozo];
      while (r.length < 64) r.push(0);
      out.push(r);
    }
  }
  return out;
}

async function fnirsiFalso(page: Page, vigilancia: boolean) {
  const enMarcha = Array.from({ length: 56 }, (_, k) => (k === 46 ? 1 : 0));
  await page.addInitScript(
    ([ev, enMarcha, vigilancia]) => {
      (window as unknown as { __epaFnirsiFalso: unknown }).__epaFnirsiFalso = {
        parche: 9,
        ordenesTecla: true,
        vigilanciaTeclas: vigilancia,
        generadorApagadoAlArrancar: vigilancia,
        modo: 2,
        eventos: ev,
        repetir: true,
        memoria: { '200000f8': enMarcha },
      };
    },
    [eventos('2026-12-11_component/same_signal'), enMarcha, vigilancia] as const,
  );
}

async function conectar(page: Page) {
  await page.goto('/#/banco');
  await asentar(page);
  const fn = page.locator('[data-banco] [data-tarjeta-estado="fnirsi"]');
  await fn.locator('[data-conectar="fnirsi"]').click();
  await expect(fn).toHaveAttribute('data-situacion', 'conectado', { timeout: 15_000 });
}

test.describe('escritorio', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'escritorio'));

  test('Banco: la casilla del bloqueo, desmarcada, con sus dos avisos; solo con la imagen que lo tiene', async ({ page }) => {
    await limpio(page, 'claro');
    await fnirsiFalso(page, true);
    await conectar(page);
    const casilla = page.locator('[data-banco] [data-teclas-fnirsi] [data-bloquear-teclado]');
    await expect(casilla).not.toBeChecked();
    await expect(page.locator('[data-banco] [data-aviso-bloqueo]')).toContainText('La pantalla del FNIRSI no avisa del bloqueo');
    await expect(page.locator('[data-banco] [data-aviso-bloqueo]')).toContainText('La tecla de encendido sigue apagando el aparato');
    await expect(page.locator('[data-banco] [data-teclas-vigiladas]')).toContainText('no da la medida por buena');
    await casilla.check();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('epa:banco-instrumentos') ?? '{}').eleccion?.bloqueo?.permitir)).toBe(true);
  });

  test('Banco sin la imagen del 11-dic: no hay casilla de bloqueo', async ({ page }) => {
    await limpio(page, 'claro');
    await fnirsiFalso(page, false);
    await conectar(page);
    await expect(page.locator('[data-banco] [data-teclas-fnirsi] [data-permitir-teclas]')).toBeVisible();
    await expect(page.locator('[data-banco] [data-bloquear-teclado]')).toHaveCount(0);
  });

  test('«¿Qué pieza es?» con los registros del banco del dueño: la referencia, la resistencia de 330 Ω, y su medida en el inventario', async ({ page }) => {
    await limpio(page, 'claro');
    await fnirsiFalso(page, true);
    await conectar(page);
    const seccion = page.locator('[data-banco-pieza]');
    await seccion.locator('summary').click();
    const qp = seccion.locator('[data-que-pieza]');
    await expect(qp.locator('[data-qp-montaje] li').first()).toContainText('Pinza roja del generador del FNIRSI');
    await qp.locator('[data-qp-capturar-referencia]').click();
    await expect(qp).toContainText('Referencia tomada', { timeout: 30_000 });
    // the part: the records of the resistor marked 330 Ω
    await page.evaluate((ev) => ((window as unknown as { __epaFnirsiFalso: { eventos: number[][] } }).__epaFnirsiFalso.eventos = ev), eventos('2026-12-11_component/r330'));
    await qp.locator('[data-qp-capturar-pieza]').click();
    const veredicto = qp.locator('[data-qp-veredicto]');
    await expect(veredicto).toContainText('Una resistencia de 3', { timeout: 30_000 });
    await expect(veredicto).toContainText('Valores de la serie E24 que caben: 330 Ω');
    // (review, I7 and I8: the ground line with the owner's measurement, and the electrolytic not turned round)
    await expect(qp.locator('[data-qp-montaje]')).toContainText('el autor midió circuito abierto (OL)');
    await expect(qp.locator('[data-qp-montaje]')).toContainText('no se gira');
    // a resistor shown: no warning about turning it round
    await expect(qp.locator('[data-qp-no-girar]')).toHaveCount(0);
    // its measurement, noted in the seed's «330 Ω»: the marked value starts empty and the learner writes it
    const alta = qp.locator('[data-qp-dar-alta]');
    const nominal = qp.locator('[data-qp-nominal]');
    await expect(nominal).toHaveValue('');
    await expect(alta).toHaveText('Dar de alta en el inventario');
    await alta.click();
    await expect(qp.locator('[data-qp-alta-hecha]')).toContainText('Escriba el valor marcado de la pieza.');
    await nominal.fill('330');
    await expect(alta).toHaveText('Anotar la medida en «330 Ω»');
    await alta.click();
    await expect(qp.locator('[data-qp-alta-hecha]')).toContainText('Anotada la medida en «330 Ω»');
    const medido = await page.evaluate(() => {
      for (let k = 0; k < localStorage.length; k++) {
        const c = localStorage.key(k)!;
        if (c.includes('clases-inventario')) return JSON.parse(localStorage.getItem(c)!)['r-330']?.medido ?? null;
      }
      return null;
    });
    expect(medido?.texto).toMatch(/^Una resistencia de 3\d\d Ω/);
    expect(medido?.valor).toBeGreaterThan(300);
    // (review, M8: under 1 kΩ in series, nothing is prepared nor captured)
    await qp.locator('[data-qp-ohmios]').fill('330');
    await expect(qp.locator('[data-qp-serie]')).toContainText('1 kΩ o más');
    await expect(qp.locator('[data-qp-capturar-pieza]')).toBeDisabled();
  });
});
