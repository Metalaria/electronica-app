// 3.0 (point 6, approved 3-dic-2026) in the browser: the navigation around learning, building and measuring.
//   - every label with a QR code in the book 4.3 (tests/navegacion30/enlaces-app-4.3.json, 381) opened for real as the
//     QR's page hands it over (#/abrir/<label>): the app replaces it with the route lib/etiquetas-libro.ts gives, and
//     the page is not «no encontrada» (desktop);
//   - the five destinations and their tabs: the rail (or the bottom bar) marks the destination, the header the tab;
//   - one practice, one page: the five ways of practice 1 in the same frame (one h1, «Cómo la hace» with the way on
//     screen), the old routes as they were, the frame's links;
//   - #/etapas → #/proyectos (replaceState: «Atrás» does not go back to it);
//   - the bench: the chip in the header, the sheet (choose, connect with the fake cable and link, Esc and «Atrás» close
//     it) and the strip on a practice, with the readings of the fakes;
//   - axe in dark, sepia and light on the new pages; the owner's phone (412 × 915: the bottom bar's five, the sheet from
//     the bottom, no sideways scroll) and the tablet (800 × 1280: the rail).
//   PLAYWRIGHT_BROWSERS_PATH=… EPA_GRUPO=navegacion30 npx playwright test tests/navegacion30-navegador.spec.ts --workers=2
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, type Page } from '@playwright/test';
import { asentar, axe, limpio, sinHallazgos, type Tema } from './accesibilidad10-comun';
import { resolverEtiqueta } from '../src/lib/etiquetas-libro.ts';
import { PRACTICA_DE_SECCION } from '../src/componentes/instrumentos/practicas/mapa.ts';
import { construirPaquete } from '../src/lib/brymen-real/protocolo.ts';
import { MULTIMETRO } from './fnirsi-real-datos.ts';
import type { Refs } from '../src/lib/tipos.ts';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const REFS = JSON.parse(readFileSync(path.join(AQUI, '..', 'public', 'libro', 'refs.json'), 'utf8')) as Refs;
const ETIQUETAS = (JSON.parse(readFileSync(path.join(AQUI, 'navegacion30', 'enlaces-app-4.3.json'), 'utf8')) as { etiquetas: string[] }).etiquetas;
const PAQUETE_DC = Array.from(construirPaquete({ principal: '2.8812', unidad: 'V', dc: true, auto: true }));
const deHex = (h: string) => Array.from(Buffer.from(h, 'hex'));

async function ir(page: Page, ruta: string) {
  await page.goto(`/#${ruta}`);
  await asentar(page);
}

/** The fake Brymen cable and the fake FNIRSI link (patch 8, in the multimeter) of app30a's tests. */
async function falsos(page: Page) {
  await page.addInitScript(
    ([p, e]) => {
      (window as unknown as { __epaBrymenFalso: unknown }).__epaBrymenFalso = { respuesta: p, fija: true };
      (window as unknown as { __epaFnirsiFalso: unknown }).__epaFnirsiFalso = { modo: 1, parche: 8, entradaUsb: 17, eventos: [e], repetir: true };
    },
    [PAQUETE_DC, deHex(MULTIMETRO.pila9V!)] as const,
  );
}

/** The destination marked in the rail or the bottom bar, and the tab marked in the header. */
async function marcado(page: Page): Promise<{ grupo: string | null; parte: string | null }> {
  return page.evaluate(() => ({
    grupo: document.querySelector('[data-grupo][aria-current="page"]')?.getAttribute('data-grupo') ?? null,
    parte: document.querySelector('[data-grupo-pestanas] [aria-current="page"]')?.getAttribute('data-parte') ?? null,
  }));
}

const sinScroll = async (page: Page, ancho: number) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(ancho);

test.describe('escritorio', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'escritorio'));

  test('las 381 etiquetas con QR del libro se abren por #/abrir/… donde dicen', async ({ page }) => {
    test.setTimeout(900_000);
    await limpio(page, 'oscuro');
    await ir(page, '/');
    const fallos: string[] = [];
    for (const l of ETIQUETAS) {
      const d = resolverEtiqueta(l, REFS, PRACTICA_DE_SECCION);
      if (!d) {
        fallos.push(`${l}: no se resuelve`);
        continue;
      }
      await page.evaluate((h) => (location.hash = h), `#/abrir/${l}`);
      try {
        await page.waitForFunction((r) => location.hash === r, d.ruta, { timeout: 20_000 });
      } catch {
        fallos.push(`${l}: se quedó en ${await page.evaluate(() => location.hash)} (esperaba ${d.ruta})`);
        continue;
      }
      if (await page.locator('[data-abrir-desconocido], [data-leccion-no-encontrada]').count()) fallos.push(`${l}: «no encontrada»`);
    }
    expect(fallos).toEqual([]);
  });

  test('los cinco destinos y sus pestañas', async ({ page }) => {
    await limpio(page, 'sepia');
    const casos: [string, string, string | null][] = [
      ['/', 'inicio', null],
      ['/cap05/sec-5.3', 'libro', 'indice'],
      ['/glosario', 'libro', 'glosario'],
      ['/marcadores', 'libro', 'marcadores'],
      ['/cursos', 'aprender', 'cursos'],
      ['/ejercicios', 'aprender', 'ejercicios'],
      ['/repaso', 'aprender', 'repaso'],
      ['/conceptos', 'aprender', 'animaciones'],
      ['/componentes', 'aprender', 'animaciones'],
      ['/progreso', 'aprender', 'progreso'],
      ['/instrumentos', 'montar', 'practicas'],
      ['/instrumentos/laboratorio/2', 'montar', 'practicas'],
      ['/simulador', 'montar', 'simulador'],
      ['/protoboard', 'montar', 'protoboard'],
      ['/calculadoras', 'montar', 'calculadoras'],
      ['/proyectos', 'montar', 'proyectos'],
      ['/consolas', 'montar', 'proyectos'],
      ['/fm7303', 'montar', 'proyectos'],
      ['/banco', 'medir', 'banco'],
      ['/instrumentos/libre', 'medir', 'banco'],
      ['/banco/ordenes', 'medir', 'medidas'],
      ['/banco/circuito', 'medir', 'medidas'],
      ['/instrumentos/caracterizar', 'medir', 'caracterizar'],
      ['/instrumentos/cuaderno', 'medir', 'cuaderno'],
      ['/instrumentos/cuaderno/perfil', 'medir', 'cuaderno'],
      ['/banco/registros', 'medir', 'cuaderno'],
    ];
    await ir(page, '/');
    for (const [r, g, p] of casos) {
      await page.evaluate((h) => (location.hash = h), `#${r}`);
      await expect.poll(() => marcado(page), r).toEqual({ grupo: g, parte: p });
      await expect(page.getByRole('heading', { level: 1 }), r).toHaveCount(1);
    }
    // the rail: the five, in the approved order
    await expect(page.locator('nav [data-grupo]')).toHaveText(['Inicio', 'Libro', 'Aprender', 'Montar', 'Medir'].map((t) => new RegExp(t)));
    // the notebook's parts and the profile, which was in «Caracterizar el banco»
    await ir(page, '/instrumentos/cuaderno/perfil');
    await expect(page.locator('[data-apartado-cuaderno="perfil"]')).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('[data-perfil-banco]')).toBeVisible();
    await ir(page, '/banco/registros');
    await expect(page.locator('[data-apartado-cuaderno="registros"]')).toHaveAttribute('aria-current', 'page');
    // one gallery of animations with three filters
    await ir(page, '/conceptos');
    await expect(page.locator('[data-filtro-animacion="conceptos"]')).toHaveAttribute('aria-current', 'page');
    await page.locator('[data-filtro-animacion="componentes"]').click();
    await expect(page).toHaveURL(/#\/componentes$/);
  });

  test('una práctica, una página: las cinco formas en el mismo marco', async ({ page }) => {
    await limpio(page, 'oscuro');
    const formas: [string, string][] = [
      ['/instrumentos/practica/1', 'banco'],
      ['/instrumentos/laboratorio/1', 'laboratorio'],
      ['/protoboard/practica/1', 'protoboard'],
      ['/instrumentos/montaje/1', 'montaje'],
      ['/banco/circuito/practica/1', 'medir'],
    ];
    for (const [r, f] of formas) {
      await ir(page, r);
      const marco = page.locator('[data-marco-practica="1"]');
      await expect(marco, r).toHaveAttribute('data-forma', f, { timeout: 30_000 });
      await expect(page.getByRole('heading', { level: 1 }), r).toHaveText('Ley de Ohm y Divisor de Tensión');
      await expect(marco.locator('[data-forma-practica]'), r).toHaveCount(5);
      await expect(marco.locator(`[data-forma-practica="${f}"]`), r).toHaveAttribute('aria-current', 'page');
      expect(await marcado(page), r).toEqual({ grupo: 'montar', parte: 'practicas' });
      // the bench strip is on every way of a practice
      await expect(page.locator('[data-franja-banco]'), r).toBeVisible();
    }
    // the frame's links: another way, the next practice in the same way, the book
    await ir(page, '/instrumentos/practica/1');
    await page.locator('[data-forma-practica="laboratorio"]').click();
    await expect(page).toHaveURL(/#\/instrumentos\/laboratorio\/1$/);
    await page.locator('[data-practica-siguiente]').click();
    await expect(page).toHaveURL(/#\/instrumentos\/laboratorio\/2$/);
    await expect(page.locator('[data-leer-practica]')).toHaveAttribute('href', '#/cap22/sec-22.2');
    sinHallazgos(await axe(page, '[data-marco-practica]'), 'práctica 2 como laboratorio, en su marco');
    // the list of «Prácticas»: the twelve, each with its other ways
    await ir(page, '/instrumentos');
    await expect(page.locator('[data-practica-lista]')).toHaveCount(12);
    await expect(page.locator('[data-forma-lista="medir"]').first()).toHaveAttribute('href', '#/banco/circuito/practica/1');
  });

  test('#/etapas se sustituye por #/proyectos y «Atrás» no vuelve a ella', async ({ page }) => {
    await limpio(page, 'claro');
    await ir(page, '/');
    await page.evaluate(() => (location.hash = '#/etapas'));
    await expect(page).toHaveURL(/#\/proyectos$/);
    await expect(page.locator('[data-etapas-proyecto]')).toHaveCount(4, { timeout: 30_000 });
    await page.goBack();
    await expect(page).toHaveURL(/#\/$/);
    // a project's stages keep their address
    await ir(page, '/etapas/cap50');
    await expect(page.locator('[data-proyecto="cap50"]')).toBeVisible();
    expect(await marcado(page)).toEqual({ grupo: 'montar', parte: 'proyectos' });
  });

  test('el banco: chip, hoja y franja con los aparatos falsos', async ({ page }) => {
    await limpio(page, 'oscuro');
    await falsos(page);
    await ir(page, '/instrumentos/practica/1');
    const chip = page.locator('[data-chip-banco]');
    await expect(chip).toHaveAttribute('data-chip-banco', 'ambos');
    await expect(chip.locator('[data-chip-aparato="brymen"]')).toHaveAttribute('data-situacion', 'sin-conectar');
    // the sheet over the practice: connect both, without leaving the page
    await chip.click();
    const hoja = page.locator('[data-hoja-banco]');
    await expect(hoja).toBeVisible();
    await hoja.locator('[data-conectar="brymen"]').click();
    await hoja.locator('[data-conectar="fnirsi"]').click();
    await expect(hoja.locator('[data-tarjeta-estado="brymen"]')).toHaveAttribute('data-situacion', 'conectado', { timeout: 15_000 });
    await expect(hoja.locator('[data-tarjeta-estado="fnirsi"]')).toHaveAttribute('data-situacion', 'conectado', { timeout: 15_000 });
    await expect(hoja.locator('[data-tarjeta-estado="brymen"] [data-lectura-estado]')).toContainText('2,8812 V');
    sinHallazgos(await axe(page, '[data-hoja-banco]'), 'hoja del banco');
    await page.keyboard.press('Escape');
    await expect(hoja).toHaveCount(0);
    await expect(page).toHaveURL(/#\/instrumentos\/practica\/1$/);
    // the strip says what each instrument does and its reading
    const franja = page.locator('[data-franja-banco]');
    await expect(franja.locator('[data-franja-aparato="brymen"]')).toHaveAttribute('data-situacion', 'conectado');
    await expect(franja.locator('[data-franja-aparato="brymen"] [data-franja-lectura]')).toContainText('2,8812 V');
    await expect(franja.locator('[data-franja-aparato="fnirsi"]')).toContainText('Multímetro');
    // only the Brymen, from the strip's sheet: the FNIRSI leaves the strip and the chip
    await franja.locator('[data-abrir-hoja-banco]').click();
    await hoja.locator('[data-opcion-aparatos="brymen"] input').check();
    await expect(franja).toHaveAttribute('data-franja-banco', 'brymen');
    await expect(franja.locator('[data-franja-aparato="fnirsi"]')).toHaveCount(0);
    await expect(chip.locator('[data-chip-aparato]')).toHaveCount(1);
    // «Atrás» closes the sheet first
    await page.goBack();
    await expect(hoja).toHaveCount(0);
    await expect(page).toHaveURL(/#\/instrumentos\/practica\/1$/);
    // the strip's full-screen view
    await franja.locator('[data-abrir-vista-banco]').click();
    await expect(page.getByRole('dialog').first()).toBeVisible();
  });

  for (const tema of ['oscuro', 'sepia', 'claro'] as Tema[])
    test(`axe en ${tema}: Inicio, Prácticas, Medir › Banco, Medidas, Cuaderno › Perfil, Proyectos`, async ({ page }) => {
      await limpio(page, tema);
      for (const r of ['/', '/instrumentos', '/banco', '/banco/ordenes', '/instrumentos/cuaderno/perfil', '/proyectos', '/componentes']) {
        await ir(page, r);
        sinHallazgos(await axe(page), `${r} en ${tema}`);
      }
    });
});

test.describe('móvil', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'movil', 'móvil'));

  test('el teléfono del dueño: los cinco abajo, la hoja desde abajo, sin desplazamiento lateral', async ({ page }) => {
    await limpio(page, 'oscuro');
    await falsos(page);
    await ir(page, '/');
    await expect(page.locator('nav [data-grupo]')).toHaveText(['Inicio', 'Libro', 'Aprender', 'Montar', 'Medir'].map((t) => new RegExp(t)));
    for (const r of ['/', '/instrumentos', '/instrumentos/practica/1', '/protoboard/practica/1', '/banco', '/banco/ordenes', '/instrumentos/cuaderno', '/proyectos']) {
      await ir(page, r);
      await sinScroll(page, 412);
    }
    await ir(page, '/instrumentos/practica/1');
    await page.locator('[data-chip-banco]').click();
    const hoja = page.locator('[data-hoja-banco]');
    await expect(hoja).toBeVisible();
    // a sheet from the bottom of the screen
    await expect.poll(async () => { const c = await hoja.boundingBox(); return Math.round((c?.y ?? 0) + (c?.height ?? 0)); }).toBeGreaterThanOrEqual(914);
    await hoja.locator('[data-conectar="brymen"]').click();
    await expect(hoja.locator('[data-tarjeta-estado="brymen"]')).toHaveAttribute('data-situacion', 'conectado', { timeout: 15_000 });
    sinHallazgos(await axe(page, '[data-hoja-banco]'), 'hoja del banco en el teléfono');
    await page.goBack();
    await expect(hoja).toHaveCount(0);
    await expect(page.locator('[data-franja-aparato="brymen"] [data-franja-lectura]')).toContainText('2,8812 V');
    sinHallazgos(await axe(page, '[data-marco-practica]'), 'práctica en el teléfono');
  });
});

test.describe('tableta', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'tableta', 'tableta'));

  test('la tableta en vertical: el carril con los cinco y la práctica en su marco', async ({ page }) => {
    await limpio(page, 'sepia');
    await ir(page, '/instrumentos/practica/1');
    await expect(page.locator('nav [data-grupo]')).toHaveText(['Inicio', 'Libro', 'Aprender', 'Montar', 'Medir'].map((t) => new RegExp(t)));
    expect(await marcado(page)).toEqual({ grupo: 'montar', parte: 'practicas' });
    await sinScroll(page, 800);
    sinHallazgos(await axe(page), 'práctica en la tableta');
  });
});
