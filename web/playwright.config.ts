// Playwright: the one configuration of the app's tests (2.3). It replaces the 77 playwright.*.config.ts files that
// each block used to add: every former configuration that gave its specs something of their own (devices, timeout,
// browser options) is a «group» below, with the same file pattern, and becomes one project per device; every other
// spec runs in the default group «escritorio» (1366×900), as the former base configuration ran it. All of them share
// ONE build and ONE server (no configuration needed a build of its own: no build-time flag is read by the app).
//
//   npm test                          the whole regular suite (builds into EPA_DIST, serves it on EPA_PUERTO)
//   npm run pruebas:rapidas           the smoke set (RAPIDAS below): every area, < 10 min with 2 workers
//   npm run pruebas:completas         the whole regular suite in shards, one after another (scripts/pruebas-completas.mjs)
//   npm run pruebas:qa                the QA harness (tests/qa/, EPA_ARNES=qa); npm run pruebas:monos: the monkey
//   npx playwright test tests/x.spec.ts [--project=movil]    one file, in every device of its group (or one)
//   EPA_GRUPO=fnirsi-real npx playwright test                exactly what «-c playwright.fnirsi-real.config.ts» ran
//
// Environment (all optional):
//   EPA_PUERTO (default 4173) and EPA_DIST (build folder, default <system temp>/epa-dist-pruebas);
//   EPA_SIN_SERVIDOR=1: no build and no server (Node-only specs, or a server already up on EPA_PUERTO);
//   EPA_SIN_COMPILAR=1 (or QA_SIN_COMPILAR=1): serve EPA_DIST as it is, without building;
//   EPA_GRUPO=a,b: only those groups (ids below; «escritorio» is the default group);
//   EPA_PRUEBAS (or EPA_SPECS; TODO=1 means every spec), only with EPA_GRUPO: a regular expression of the spec files
//     the selected groups run instead of their own, with their devices and options (as material22, taller21… had);
//   EPA_CONJUNTO=rapidas: only the smoke set; EPA_ARNES=qa | monos: the QA harness or the monkey instead of the suite;
//   EPA_SALIDA: Playwright's output folder (default test-results).
// The specs' own variables (EPA_RECORRER, QA_MODO, MONO_*…) are described in the specs and in README.md.
import { readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices, type PlaywrightTestOptions, type Project } from '@playwright/test';
import { PERFILES, VARIANTES } from './tests/qa/perfiles';

type Uso = Partial<PlaywrightTestOptions> & Record<string, unknown>;

const entorno = process.env;
const puerto = Number(entorno.EPA_PUERTO ?? 4173);
const dist = entorno.EPA_DIST ?? join(tmpdir(), 'epa-dist-pruebas');
const sinCompilar = !!(entorno.EPA_SIN_COMPILAR || entorno.QA_SIN_COMPILAR);
const arnes = entorno.EPA_ARNES ?? '';
const conjunto = entorno.EPA_CONJUNTO ?? '';
const WEB = fileURLToPath(new URL('.', import.meta.url));
const PRUEBAS = join(WEB, 'tests');

if (arnes && arnes !== 'qa' && arnes !== 'monos') throw new Error(`EPA_ARNES=${arnes}: tiene que ser «qa» o «monos»`);
if (conjunto && conjunto !== 'rapidas') throw new Error(`EPA_CONJUNTO=${conjunto}: el único conjunto es «rapidas»`);

// ---- Devices (each keeps the project name its specs look at with testInfo.project.name) ----

const ESCRITORIO: Uso = { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } };
// The owner's Pixel 8 Pro in CSS px (412×915, DPR 3.5) with the desktop UA (banco23, brymen13, fnirsi-real,
// material22's «telefono», recorridos22, taller21)…
const MOVIL: Uso = { ...devices['Desktop Chrome'], viewport: { width: 412, height: 915 }, deviceScaleFactor: 3.5, hasTouch: true, isMobile: true };
// …and with the Pixel 7 descriptor's Android UA (contenido14, n64ps1).
const PIXEL: Uso = { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, deviceScaleFactor: 3.5, hasTouch: true, isMobile: true };
// The Xiaomi Pad 6 (800×1280, DPR 2.5), upright and turned.
const TABLETA: Uso = { ...devices['Desktop Chrome'], viewport: { width: 800, height: 1280 }, deviceScaleFactor: 2.5, hasTouch: true, isMobile: true };
const APAISADA: Uso = { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2.5, hasTouch: true, isMobile: true };
// A small phone (accesibilidad10).
const TELEFONO_360: Uso = { ...devices['Desktop Chrome'], viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
// The tablet of rendimiento12: the WebView's real UA, light theme, reduced motion.
const UA_TABLETA =
  'Mozilla/5.0 (Linux; Android 14; 23043RP34G Build/UKQ1.230804.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.100 Safari/537.36';
const MEMORIA = { args: ['--js-flags=--expose-gc', '--enable-precise-memory-info'] };

// ---- Groups: one per former configuration with specs of its own ----

interface Grupo {
  /** The former playwright.<id>.config.ts. */
  id: string;
  /** Its testMatch (tested, as Playwright does, against the spec's absolute path). */
  ficheros: RegExp;
  timeout?: number;
  /** Options for every device of the group. */
  uso?: Uso;
  /** [project name, device]; by default the desktop. */
  dispositivos?: [string, Uso][];
}

const SOLO_ESCRITORIO: [string, Uso][] = [['escritorio', ESCRITORIO]];
const ES = { locale: 'es-ES' };

export const GRUPOS: Grupo[] = [
  { id: 'accesibilidad10', ficheros: /accesibilidad10.*\.spec\.ts/, timeout: 1_800_000, dispositivos: [['escritorio', ESCRITORIO], ['telefono', TELEFONO_360]] },
  { id: 'banco23', ficheros: /banco23.*\.spec\.ts/, timeout: 240_000, dispositivos: [['escritorio', ESCRITORIO], ['movil', MOVIL]] },
  // 2.4: «Caracterizar el banco» (appendix M): app24a's banco24-*, app24b's banco24b-*; desktop and the owner's phone
  { id: 'banco24', ficheros: /banco24.*\.spec\.ts/, timeout: 240_000, dispositivos: [['escritorio', ESCRITORIO], ['movil', MOVIL]] },
  // 2.5 (app25b): «Banco», its first run and the full-screen bench view; desktop and the owner's phone
  { id: 'banco25b', ficheros: /banco25b.*\.spec\.ts/, timeout: 240_000, dispositivos: [['escritorio', ESCRITORIO], ['movil', MOVIL]] },
  // 2.5 (app25c): the bench notebook, the author's results next to the reader's, chapter 22 from the book
  { id: 'banco25c', ficheros: /banco25c.*\.spec\.ts/, timeout: 240_000, dispositivos: [['escritorio', ESCRITORIO], ['movil', MOVIL]] },
  // 3.0 (app30a): the bench's instruments chosen, their real state, the book's measurements as orders
  { id: 'banco30', ficheros: /banco30-.*\.spec\.ts/, timeout: 240_000, dispositivos: [['escritorio', ESCRITORIO], ['movil', MOVIL]] },
  // 3.0 (app30c): from the schematic to the measurement (circuit, simulation, assembly, the bench, the overlay)
  { id: 'medida30', ficheros: /medida30-.*\.spec\.ts/, timeout: 240_000, dispositivos: [['escritorio', ESCRITORIO], ['movil', MOVIL]] },
  // 3.0 (app30e, point 6): the navigation around learning, building and measuring — every route, every QR label of the
  // book, the practice's frame, the bench's chip, sheet and strip; desktop, the owner's phone and the tablet
  { id: 'navegacion30', ficheros: /navegacion30-.*\.spec\.ts/, timeout: 600_000, dispositivos: [['escritorio', ESCRITORIO], ['movil', MOVIL], ['tableta', TABLETA]] },
  // 3.1 (app31a): the FNIRSI's key orders (link patch 9) — the rules, the procedure, the simulated image, the PRM
  // reference; in the browser, the bench's setting and card, a practice's mode step and a recipe with keys
  { id: 'teclas31', ficheros: /teclas31-.*\.spec\.ts/, timeout: 240_000, dispositivos: [['escritorio', ESCRITORIO], ['movil', MOVIL]] },
  // 4.0 (app40b): the master classes' ladder of models, design with specifications, uncertainty, datasheet and safety
  // cards; the owner's phone, the tablet and the desktop
  { id: 'clases40b', ficheros: /clases40b-.*\.spec\.ts/, timeout: 240_000, dispositivos: [['escritorio', ESCRITORIO], ['movil', MOVIL], ['tableta', TABLETA]] },
  // 4.0 (app40a): the master classes — the expression language and its symbolic check, the compiler, the stores, the
  // routes (Node); the class map, a derivation, a concept question, resuming, projection with two windows, the
  // themes (browser); desktop, the owner's phone and the tablet
  { id: 'clases40', ficheros: /clases40-.*\.spec\.ts/, timeout: 300_000, dispositivos: [['escritorio', ESCRITORIO], ['movil', MOVIL], ['tableta', TABLETA]] },
  { id: 'brilliant10', ficheros: /brilliant10.*\.spec\.ts/, timeout: 240_000 },
  { id: 'brymen13', ficheros: /brymen1(3|41).*\.spec\.ts/, timeout: 240_000, dispositivos: [['escritorio', ESCRITORIO], ['movil', MOVIL]] },
  { id: 'contenido14', ficheros: /contenido14.*\.spec\.ts/, timeout: 180_000, dispositivos: [['telefono', PIXEL], ['escritorio', ESCRITORIO]] },
  { id: 'docente10', ficheros: /docente10.*\.spec\.ts/, timeout: 300_000, uso: { acceptDownloads: true } },
  { id: 'ejercicios10', ficheros: /ejercicios10.*\.spec\.ts/ },
  { id: 'ejnuevos11', ficheros: /ejnuevos11.*\.spec\.ts/, timeout: 180_000 },
  { id: 'enlaces11', ficheros: /enlaces11.*\.spec\.ts/, timeout: 240_000 },
  { id: 'enlaces23', ficheros: /enlaces23.*\.spec\.ts/, timeout: 240_000 },
  { id: 'erratas11', ficheros: /erratas11.*\.spec\.ts/ },
  { id: 'fnirsi-real', ficheros: /fnirsi-real.*\.spec\.ts/, timeout: 240_000, dispositivos: [['escritorio', ESCRITORIO], ['movil', MOVIL]] },
  { id: 'guia10', ficheros: /guia10.*\.spec\.ts/, timeout: 180_000 },
  { id: 'laboratorio11', ficheros: /laboratorio11.*\.spec\.ts/, timeout: 240_000 },
  { id: 'lecciones11', ficheros: /lecciones11.*\.spec\.ts/ },
  { id: 'lecciones12', ficheros: /lecciones12.*\.spec\.ts/ },
  // its specs open their own contexts (412×915 and the board's sizes): the project has no device
  { id: 'libro14', ficheros: /libro14.*\.spec\.ts/, timeout: 180_000, dispositivos: [['chromium', {}]] },
  {
    id: 'material22',
    ficheros: /material22-.*\.spec\.ts/,
    timeout: 240_000,
    dispositivos: [['escritorio', ESCRITORIO], ['telefono', MOVIL], ['tableta', TABLETA], ['apaisada', APAISADA]],
  },
  { id: 'n64ps1', ficheros: /consolas-n64ps1.*\.spec\.ts/, timeout: 180_000, dispositivos: [['escritorio', ESCRITORIO], ['telefono', PIXEL]] },
  { id: 'plataforma12', ficheros: /(actualizador-ci|actualizador12|confirmacion12)\.spec\.ts/ },
  { id: 'proyectos11', ficheros: /proyectos11.*\.spec\.ts/, timeout: 240_000 },
  { id: 'razonar11', ficheros: /razonar11.*\.spec\.ts/ },
  { id: 'recorridos22', ficheros: /recorridos22-.*\.spec\.ts/, timeout: 180_000, dispositivos: [['escritorio', ESCRITORIO], ['movil', MOVIL], ['tableta', TABLETA]] },
  { id: 'regresiones12', ficheros: /regresiones12\.spec\.ts/ },
  {
    id: 'rendimiento10',
    ficheros: /rendimiento10-.*\.spec\.ts/,
    timeout: 240_000,
    uso: { ...ES, permissions: ['clipboard-read', 'clipboard-write'] },
  },
  // the former config matched every spec; it was written for, and only ever run with, rendimiento12.spec.ts
  {
    id: 'rendimiento12',
    ficheros: /rendimiento12\.spec\.ts/,
    timeout: 300_000,
    uso: { launchOptions: MEMORIA },
    dispositivos: [
      ['tableta', { viewport: { width: 800, height: 1280 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true, userAgent: UA_TABLETA, ...ES, colorScheme: 'light', reducedMotion: 'reduce' }],
      ['escritorio', { ...ESCRITORIO, ...ES, colorScheme: 'light', reducedMotion: 'reduce' }],
    ],
  },
  { id: 'repaso', ficheros: /repaso\.spec\.ts/ },
  { id: 'revision10c', ficheros: /revision10c-.*\.spec\.ts/, timeout: 300_000, uso: { acceptDownloads: true, ...ES } },
  { id: 'revision10d', ficheros: /revision10d-.*\.spec\.ts/, timeout: 300_000, uso: ES },
  { id: 'revision10e', ficheros: /revision10e-.*\.spec\.ts/, timeout: 300_000, uso: ES },
  { id: 'revision10f', ficheros: /revision10f-.*\.spec\.ts/, timeout: 300_000, uso: { acceptDownloads: true, ...ES } },
  { id: 'revision10g', ficheros: /revision10g-.*\.spec\.ts/, timeout: 300_000, uso: ES },
  { id: 'revision10h', ficheros: /revision10h-.*\.spec\.ts/, timeout: 300_000, uso: { acceptDownloads: true, ...ES } },
  { id: 'revision10i', ficheros: /revision10i-.*\.spec\.ts/, timeout: 300_000, uso: ES },
  // Node only (no browser)
  { id: 'revision10j', ficheros: /revision10j-.*\.spec\.ts/, timeout: 300_000, dispositivos: [['node', {}]] },
  { id: 'revision11c', ficheros: /revision11c-.*\.spec\.ts/, timeout: 240_000 },
  { id: 'revision12p', ficheros: /revision12p-.*\.spec\.ts/ },
  { id: 'revision12q', ficheros: /revision12q-.*\.spec\.ts/ },
  { id: 'revision12r', ficheros: /revision12r-.*\.spec\.ts/ },
  { id: 'revision12s', ficheros: /revision12s-.*\.spec\.ts/ },
  { id: 'sincronizacion', ficheros: /(sincronizacion|consolas-placas)\.spec\.ts/ },
  // Node only (no browser)
  { id: 'sync41', ficheros: /sync41.*\.spec\.ts/, dispositivos: [['node', {}]] },
  { id: 'taller21', ficheros: /taller21-.*\.spec\.ts/, timeout: 240_000, dispositivos: [['escritorio', ESCRITORIO], ['movil', MOVIL], ['tableta', TABLETA]] },
];

// The default group: every other spec of tests/ (not tests/qa/ nor tests/monos/), on the desktop, as the former
// base configuration ran them. New specs land here unless their name matches a group above.
const FUERA = ['qa/**', 'monos/**'];
const BASE = { id: 'escritorio', timeout: 120_000 };

// ---- The smoke set (npm run pruebas:rapidas): one or two cheap specs of every area, in every device of their
// group, chosen from the measured times of the 2.3 run: 761 tests (632 run, 129 skipped by their own project checks),
// 9.0 min with the build, 2 workers on 2 CPU shared with other jobs (load 5–8). A spec here keeps its group's devices
// unless «en» lists some of them. ----

interface Rapida {
  f: string;
  en?: string[];
}
export const RAPIDAS: Rapida[] = [
  // instruments: the real FNIRSI and Brymen (protocol, WebHID, bench), the bands of 2.3, the simulated FNIRSI's keys
  { f: 'fnirsi-real-unidad.spec.ts' },
  { f: 'fnirsi-real-22-unidad.spec.ts' },
  { f: 'fnirsi-real-webhid-unidad.spec.ts' },
  { f: 'fnirsi-real-22-navegador.spec.ts' },
  // 2.5: the link's patches 7 and 8 (FREQ, the held link, the mode) and the meters' safety guard
  { f: 'fnirsi-real-25-unidad.spec.ts' },
  { f: 'fnirsi-real-25-conexion-unidad.spec.ts' },
  { f: 'fnirsi-real-25-navegador.spec.ts' },
  { f: 'brymen13-unidad.spec.ts' },
  { f: 'brymen141-unidad.spec.ts' },
  { f: 'brymen141-navegador.spec.ts' },
  { f: 'brymen231-unidad.spec.ts' },
  { f: 'brymen232-unidad.spec.ts' },
  { f: 'banco23-navegador.spec.ts' },
  // 2.4: practices 1 to 4 of «Caracterizar el banco», the reader of fnlink.py's files and the simulated scope's sampling
  { f: 'banco24-unidad.spec.ts' },
  { f: 'banco24-navegador.spec.ts' },
  { f: 'banco24b-unidad.spec.ts' },
  { f: 'banco24b-sesiones-unidad.spec.ts' },
  // 2.5: «Banco» (app25b): first run, full-screen view, the one entry
  { f: 'banco25b-unidad.spec.ts' },
  // 2.5 (app25c): notebook, comparisons, figures from the file, chapter 22 from the book
  { f: 'banco25c-unidad.spec.ts' },
  // 3.0 (app30a): the recipe executor (simulated bench), the choice of instruments, the state strip, the orders page
  { f: 'banco30-unidad.spec.ts' },
  { f: 'banco30-navegador.spec.ts' },
  // 3.0 (app30b): the bench profile that learns from the notebook, and the living book (figures measured again)
  { f: 'perfil30-unidad.spec.ts' },
  { f: 'perfil30-navegador.spec.ts' },
  // 3.0 (app30c): from the schematic to the measurement — the recipe of a circuit, its band, the whole flow
  { f: 'medida30-unidad.spec.ts' },
  { f: 'medida30-navegador.spec.ts' },
  // 3.0 (app30e): the navigation — every route and QR label in Node; in the browser, the destinations, the practice's
  // frame and the bench's chip, sheet and strip
  { f: 'navegacion30-unidad.spec.ts' },
  { f: 'navegacion30-navegador.spec.ts' },
  // 3.1 (app31a): the FNIRSI's key orders — every rule in Node; the setting, the card, a mode step and a recipe
  { f: 'teclas31-unidad.spec.ts' },
  { f: 'teclas31-navegador.spec.ts' },
  // 4.1 (app41-fnirsi): the image of 11-dic-2026 (the filters, the generator's output, the lock, X-Y, the counters) and
  // «¿Qué pieza es?» against the owner's bench captures, in Node; the lock's checkbox and the tool in the browser
  { f: 'fnirsi41-unidad.spec.ts' },
  { f: 'pieza41-unidad.spec.ts' },
  { f: 'pieza41-navegador.spec.ts' },
  // 4.0 (app40a): the master classes — the symbolic check, the compiler and the stores in Node; in the browser the
  // map, a derivation, a concept question, resuming and projection
  { f: 'clases40-unidad.spec.ts' },
  { f: 'clases40-navegador.spec.ts' },
  // 4.0 (app40c): the independent review's findings, each as a test in Node
  { f: 'clases40-revision.spec.ts' },
  // 4.0 (app40b): the ladder, the design and the uncertainty in Node; the two main cards in the browser
  { f: 'clases40b-unidad.spec.ts' },
  { f: 'clases40b-navegador.spec.ts' },
  // 4.1 (app41-temario): the complete syllabus, the printed pieces, the spaced review and the lab notebook, in Node and
  // in the browser
  { f: 'clases41-unidad.spec.ts' },
  { f: 'clases41-navegador.spec.ts' },
  { f: 'recorridos22-unidad.spec.ts' },
  { f: 'recorridos22-fnirsi-menu.spec.ts' },
  { f: 'taller21-unidad.spec.ts' },
  { f: 'taller21-navegador.spec.ts', en: ['tableta'] },
  { f: 'material22-unidad.spec.ts' },
  { f: 'qa131-brymen-navegador.spec.ts' },
  // simulator, editor, breadboard, faults
  { f: 'xspice.spec.ts' },
  { f: 'editor.spec.ts' },
  { f: 'qa131-protoboard-navegador.spec.ts' },
  { f: 'tactil13-unidad.spec.ts' },
  { f: 'averias13-unidad.spec.ts' },
  // lessons (engines of 1.1–1.3, labs, staged projects)
  { f: 'lecciones11-ui12-unidad.spec.ts' },
  { f: 'lecciones12-unidad.spec.ts' },
  { f: 'lecciones12-digital-unidad.spec.ts' },
  { f: 'lecciones121-unidad.spec.ts' },
  { f: 'lecciones121-navegador.spec.ts' },
  { f: 'lecciones13-motor-unidad.spec.ts' },
  { f: 'lecciones13-motor-navegador.spec.ts' },
  { f: 'lecciones13b-montar-unidad.spec.ts' },
  { f: 'lecciones13b-motor-unidad.spec.ts' },
  { f: 'laboratorio11-unidad.spec.ts' },
  { f: 'laboratorio11-navegador.spec.ts' },
  { f: 'proyectos11-navegador.spec.ts' },
  // exercises, reasoning, review, teacher mode, calculators, concepts
  { f: 'ejercicios10-qa10b.spec.ts' },
  { f: 'ejercicios10-contenido.spec.ts' },
  { f: 'ejnuevos11-unidad.spec.ts' },
  { f: 'razonar11-unidad.spec.ts' },
  { f: 'erratas11-unidad.spec.ts' },
  { f: 'erratas11-navegador.spec.ts' },
  { f: 'revision11a-unidad.spec.ts' },
  { f: 'revision11c-unidad.spec.ts' },
  { f: 'docente10-navegador.spec.ts' },
  { f: 'calculadoras.spec.ts' },
  { f: 'conceptos.spec.ts' },
  // reader, links of 2.3, guide, start, accessibility, themes (dark and sepia), what is new
  { f: 'enlaces11-unidad.spec.ts' },
  { f: 'enlaces23-unidad.spec.ts' },
  { f: 'enlaces23-navegador.spec.ts' },
  { f: 'guia10-contenido.spec.ts' },
  { f: 'importes-mayusculas-unidad.spec.ts' },
  { f: 'accesibilidad10-unidad.spec.ts' },
  { f: 'qa131-temas-unidad.spec.ts' },
  { f: 'qa131-temas-navegador.spec.ts' },
  { f: 'libro14-temas.spec.ts' },
  { f: 'pestanas20-tactil.spec.ts' },
  { f: 'novedades21.spec.ts' },
  { f: 'contenido14-zonas-unidad.spec.ts' },
  { f: 'contenido14-zonas-navegador.spec.ts' },
  // consoles, 3D boards, orbit
  { f: 'consolas20-placas-unidad.spec.ts' },
  { f: 'consolas20-selector.spec.ts' },
  { f: 'consolas-n64ps1-unidad.spec.ts' },
  { f: 'contenido14-consolas-unidad.spec.ts' },
  { f: 'fotograma20-direccion.spec.ts' },
  { f: 'libro14-placa3d.spec.ts' },
  { f: 'orbita13-unidad.spec.ts' },
  { f: 'qa131-orbita-unidad.spec.ts' },
  // data, synchronisation, platform (updater, CI, README commands), performance
  { f: 'sync41-unidad.spec.ts' },
  { f: 'sync41-ampliaciones-unidad.spec.ts' },
  { f: 'revision10j-union.spec.ts' },
  { f: 'datos12-pestanas.spec.ts' },
  { f: 'confirmacion12.spec.ts' },
  { f: 'actualizador-ci.spec.ts' },
  { f: 'revision12s-readme-ci.spec.ts' },
  { f: 'qa131-plataforma-unidad.spec.ts' },
  { f: 'rendimiento10-unidad.spec.ts' },
];

// ---- Projects ----

function proyectosDe(id: string, ficheros: RegExp, ignorar: (string | RegExp)[], timeout: number, uso: Uso, dispositivos: [string, Uso][]): Project[] {
  return dispositivos.map(([nombre, dispositivo]) => ({
    name: nombre,
    testMatch: ficheros,
    testIgnore: ignorar,
    timeout,
    use: { ...uso, ...dispositivo },
    metadata: { grupo: id },
  }));
}

function suite(): Project[] {
  const elegidos = entorno.EPA_GRUPO ? entorno.EPA_GRUPO.split(',').map((g) => g.trim()).filter(Boolean) : null;
  const conocidos = [BASE.id, ...GRUPOS.map((g) => g.id)];
  for (const g of elegidos ?? []) if (!conocidos.includes(g)) throw new Error(`EPA_GRUPO: no hay grupo «${g}» (hay: ${conocidos.join(', ')})`);
  const otras = entorno.EPA_PRUEBAS ?? entorno.EPA_SPECS ?? (entorno.TODO ? '.*\\.spec\\.ts' : '');
  if (otras && !elegidos) throw new Error('EPA_PRUEBAS / EPA_SPECS / TODO solo valen con EPA_GRUPO (el grupo cuyos dispositivos usan)');
  const propio = (g: { id: string }) => !elegidos || elegidos.includes(g.id);
  const sustituto = otras ? new RegExp(otras) : null;
  const proyectos: Project[] = [];
  if (propio(BASE)) {
    proyectos.push(...proyectosDe(BASE.id, sustituto ?? /.*\.spec\.ts/, sustituto ? FUERA : [...FUERA, ...GRUPOS.map((g) => g.ficheros)], BASE.timeout, {}, SOLO_ESCRITORIO));
  }
  for (const g of GRUPOS.filter(propio)) {
    proyectos.push(...proyectosDe(g.id, sustituto ?? g.ficheros, FUERA, g.timeout ?? BASE.timeout, g.uso ?? {}, g.dispositivos ?? SOLO_ESCRITORIO));
  }
  return conjunto === 'rapidas' ? soloRapidas(proyectos) : proyectos;
}

/** Narrows every project to the smoke specs it would run (a project left with none is dropped). */
function soloRapidas(proyectos: Project[]): Project[] {
  const todos = (readdirSync(PRUEBAS, { recursive: true }) as string[]).filter((f) => f.endsWith('.spec.ts') && !/^(qa|monos)\//.test(f));
  const encaja = (p: string | RegExp | (string | RegExp)[] | undefined, abs: string): boolean =>
    p === undefined ? false : Array.isArray(p) ? p.some((x) => encaja(x, abs)) : typeof p === 'string' ? abs.includes(`/${p.replace('/**', '/')}`) : p.test(abs);
  const salida: Project[] = [];
  for (const p of proyectos) {
    const suyos = RAPIDAS.filter((r) => {
      const abs = join(PRUEBAS, r.f);
      return todos.includes(r.f) && encaja(p.testMatch, abs) && !encaja(p.testIgnore, abs) && (!r.en || r.en.includes(p.name!));
    }).map((r) => r.f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (suyos.length) salida.push({ ...p, testMatch: new RegExp(`/tests/(${suyos.join('|')})$`) });
  }
  return salida;
}

// The QA harness (tests/qa/, former playwright.qa.config.ts): three device profiles, plus the seven layout variants
// that only run fase2-maquetacion; global set-up and report (tests/qa/preparar.ts, informe.ts).
function qa(): Project[] {
  const uso: Uso = { actionTimeout: 30_000, navigationTimeout: 60_000, screenshot: 'off', video: 'off', launchOptions: MEMORIA };
  const comun = { testDir: 'tests/qa', timeout: 30 * 60_000, fullyParallel: true, expect: { timeout: 30_000 }, metadata: { grupo: 'qa' } };
  return [
    ...PERFILES.map((p) => ({ ...comun, name: p.id, testMatch: /.*\.spec\.ts/, testIgnore: /fase2-maquetacion/, use: { ...uso, ...p.uso } })),
    ...VARIANTES.map((p) => ({ ...comun, name: p.id, testMatch: /fase2-maquetacion\.spec\.ts/, use: { ...uso, ...p.uso } })),
  ];
}

// The whole-app monkey and route sweep (tests/monos/, former playwright.monos.config.ts).
function monos(): Project[] {
  const uso: Uso = { actionTimeout: 15_000, navigationTimeout: 60_000, launchOptions: MEMORIA, locale: 'es-ES', timezoneId: 'Europe/Madrid' };
  const comun = { testDir: 'tests/monos', testMatch: /(^|\/)(monos|barrido|qa131-temas)\.spec\.ts$/, timeout: 60 * 60_000, fullyParallel: true, expect: { timeout: 5_000 }, metadata: { grupo: 'monos' } };
  return [
    { ...comun, name: 'telefono', use: { ...uso, viewport: { width: 412, height: 915 }, deviceScaleFactor: 3.5, isMobile: true, hasTouch: true, colorScheme: 'dark' } },
    { ...comun, name: 'tableta', use: { ...uso, viewport: { width: 834, height: 1334 }, deviceScaleFactor: 2.25, isMobile: true, hasTouch: true, colorScheme: 'light' } },
    { ...comun, name: 'escritorio', use: { ...uso, viewport: { width: 1366, height: 900 }, deviceScaleFactor: 1, colorScheme: 'light', reducedMotion: 'reduce' } },
    { ...comun, name: 'escritorio-hd', use: { ...uso, viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, colorScheme: 'dark', forcedColors: 'active' } },
  ];
}

const trabajadores = arnes === 'qa' ? Number(entorno.QA_WORKERS ?? 1) : arnes === 'monos' ? Number(entorno.MONO_WORKERS ?? 1) : conjunto === 'rapidas' ? 2 : 1;

export default defineConfig({
  testDir: 'tests',
  timeout: BASE.timeout,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: trabajadores,
  retries: 0,
  reporter: [['list']],
  outputDir: entorno.EPA_SALIDA ?? 'test-results',
  ...(arnes === 'qa' ? { globalSetup: './tests/qa/preparar.ts', globalTeardown: './tests/qa/informe.ts' } : {}),
  use: {
    baseURL: `http://localhost:${puerto}/`,
    trace: 'off',
  },
  webServer: entorno.EPA_SIN_SERVIDOR
    ? undefined
    : {
        command: `${sinCompilar ? '' : `node scripts/ngspice.mjs && npx vite build --outDir ${dist} --emptyOutDir && `}npx vite preview --outDir ${dist} --port ${puerto} --strictPort`,
        url: `http://localhost:${puerto}/`,
        reuseExistingServer: true,
        timeout: 600_000,
      },
  projects: arnes === 'qa' ? qa() : arnes === 'monos' ? monos() : suite(),
});
