// The whole regular test suite in shards, for the owner's computer (npm run pruebas:completas [-- options]).
// It builds the web once, serves that build once and runs `playwright test --shard=k/N` for every part against it
// (EPA_SIN_SERVIDOR=1), one part after another or several at a time, each part with its own log. With --seguir it
// runs again only the parts that did not pass (after a cut, a sleep of the computer or a fix).
//   npm run pruebas:completas                                  6 parts, one after another, half the CPUs each
//   npm run pruebas:completas -- --partes 8 --trabajadores 4 --a-la-vez 2
//   npm run pruebas:completas -- --seguir                      only the parts not passed yet
//   npm run pruebas:completas -- --solo 3                      only part 3
//   npm run pruebas:completas -- --project=movil               anything else goes to playwright test as it is
// Logs and summary in test-results/completas/ (parte-<k>-de-<N>.log, estado.json, resumen.txt).
// EPA_PUERTO and EPA_DIST as in playwright.config.ts; EPA_SIN_COMPILAR=1 serves EPA_DIST without building.
// Part sizes: Playwright splits by test count, but a file in serial mode (lecciones11-recorrido, 832 lessons) is
// never split, so the part that gets it is the longest; EPA_RECORRER can split that file by hand (see its header).
import { spawn, spawnSync } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = fileURLToPath(new URL('..', import.meta.url));
const SALIDA = join(WEB, 'test-results', 'completas');
const puerto = Number(process.env.EPA_PUERTO ?? 4173);
const dist = process.env.EPA_DIST ?? join(tmpdir(), 'epa-dist-pruebas');
const url = `http://localhost:${puerto}/`;

const opciones = { partes: 6, trabajadores: '50%', aLaVez: 1, seguir: false, solo: null };
const resto = [];
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--partes') opciones.partes = Number(args[++i]);
  else if (a === '--trabajadores') opciones.trabajadores = args[++i];
  else if (a === '--a-la-vez') opciones.aLaVez = Number(args[++i]);
  else if (a === '--seguir') opciones.seguir = true;
  else if (a === '--solo') opciones.solo = Number(args[++i]);
  else resto.push(a);
}
if (!(opciones.partes >= 1) || !(opciones.aLaVez >= 1) || (opciones.solo !== null && !(opciones.solo >= 1 && opciones.solo <= opciones.partes))) {
  console.error('Opciones: --partes N, --trabajadores W (número o «50%»), --a-la-vez K, --seguir, --solo k (1..N)');
  process.exit(2);
}

mkdirSync(SALIDA, { recursive: true });
const ESTADO = join(SALIDA, 'estado.json');
let estado = { partes: opciones.partes, resultado: {} };
if (opciones.seguir && existsSync(ESTADO)) {
  const previo = JSON.parse(readFileSync(ESTADO, 'utf8'));
  if (previo.partes !== opciones.partes) {
    console.error(`--seguir: la pasada anterior se partió en ${previo.partes}; use --partes ${previo.partes}`);
    process.exit(2);
  }
  estado = previo;
}
const guardar = () => writeFileSync(ESTADO, JSON.stringify(estado, null, 1));

async function responde() {
  try {
    await fetch(url, { signal: AbortSignal.timeout(2000) });
    return true;
  } catch {
    return false;
  }
}

if (await responde()) {
  console.error(`Ya hay un servidor en el puerto ${puerto}: párelo o use otro con EPA_PUERTO=…`);
  process.exit(2);
}

if (!process.env.EPA_SIN_COMPILAR) {
  for (const orden of [['node', ['scripts/ngspice.mjs']], ['npx', ['vite', 'build', '--outDir', dist, '--emptyOutDir']]]) {
    const r = spawnSync(orden[0], orden[1], { cwd: WEB, stdio: 'inherit' });
    if (r.status !== 0) process.exit(r.status ?? 1);
  }
}

// The preview server in its own process group, so that stopping it also stops vite's children.
const servidor = spawn('npx', ['vite', 'preview', '--outDir', dist, '--port', String(puerto), '--strictPort'], { cwd: WEB, detached: true, stdio: 'ignore' });
const hijos = new Set();
function parar() {
  for (const h of hijos) {
    try {
      process.kill(-h.pid, 'SIGTERM');
    } catch {
      /* already gone */
    }
  }
  try {
    process.kill(-servidor.pid, 'SIGTERM');
  } catch {
    /* already gone */
  }
}
process.on('SIGINT', () => {
  parar();
  process.exit(130);
});
process.on('SIGTERM', () => {
  parar();
  process.exit(143);
});

for (let t = 0; !(await responde()); t++) {
  if (t > 120 || servidor.exitCode !== null) {
    console.error(`El servidor de ${dist} no responde en ${url}`);
    parar();
    process.exit(1);
  }
  await new Promise((r) => setTimeout(r, 500));
}

function resumenDe(log) {
  const texto = readFileSync(log, 'utf8').replace(/\x1b\[[0-9;]*m/g, '');
  return texto
    .split('\n')
    .filter((l) => /^\s+\d+ (passed|failed|flaky|skipped|did not run|interrupted)/.test(l))
    .map((l) => l.trim())
    .join(', ');
}

function correr(k) {
  const log = join(SALIDA, `parte-${k}-de-${opciones.partes}.log`);
  const t0 = Date.now();
  return new Promise((resolver) => {
    const salida = createWriteStream(log);
    const h = spawn('npx', ['playwright', 'test', `--shard=${k}/${opciones.partes}`, `--workers=${opciones.trabajadores}`, '--reporter=list', ...resto], {
      cwd: WEB,
      detached: true,
      env: { ...process.env, EPA_SIN_SERVIDOR: '1', EPA_PUERTO: String(puerto) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    hijos.add(h);
    h.stdout.pipe(salida, { end: false });
    h.stderr.pipe(salida, { end: false });
    console.log(`parte ${k}/${opciones.partes}: en marcha (${log})`);
    h.on('close', (rc) => {
      hijos.delete(h);
      salida.end(() => {
        const s = Math.round((Date.now() - t0) / 1000);
        estado.resultado[k] = { rc, segundos: s, resumen: resumenDe(log) };
        guardar();
        console.log(`parte ${k}/${opciones.partes}: ${rc === 0 ? 'bien' : `FALLA (código ${rc})`} en ${s} s · ${estado.resultado[k].resumen}`);
        resolver();
      });
    });
  });
}

const pendientes = [];
for (let k = 1; k <= opciones.partes; k++) {
  if (opciones.solo !== null && k !== opciones.solo) continue;
  if (opciones.seguir && estado.resultado[k]?.rc === 0) continue;
  pendientes.push(k);
}
guardar();
await Promise.all(
  Array.from({ length: Math.min(opciones.aLaVez, pendientes.length) }, async () => {
    while (pendientes.length) await correr(pendientes.shift());
  }),
);
parar();

const lineas = [];
for (let k = 1; k <= opciones.partes; k++) {
  const r = estado.resultado[k];
  lineas.push(`parte ${k}/${opciones.partes}: ${r ? `${r.rc === 0 ? 'bien' : `FALLA (${r.rc})`} ${r.segundos} s · ${r.resumen}` : 'sin pasar'}`);
}
writeFileSync(join(SALIDA, 'resumen.txt'), `${lineas.join('\n')}\n`);
console.log(`\n${lineas.join('\n')}\n(registros en ${SALIDA})`);
// Exit 0 when the parts asked for (one with --solo, else all of them) have passed.
const pedidas = opciones.solo !== null ? [opciones.solo] : Array.from({ length: opciones.partes }, (_, i) => i + 1);
process.exit(pedidas.every((k) => estado.resultado[k]?.rc === 0) ? 0 : 1);
