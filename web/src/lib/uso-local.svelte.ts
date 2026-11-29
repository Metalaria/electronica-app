// 2.3 «Uso de la app»: the per-device counters (lib/uso.ts), kept under the almacen key `uso-local`. Device-only: not a
// synchronised store (sincronizacion/registro.svelte.ts does not register it), so never in the synchronisation file,
// a backup or the «Informe de fallos». Counted from the router (ruta.vista, the simulator's tab) and the reader's scroll
// spy (app.seccion): a view when the place on screen changes (coming back to the app on the same place is not a new
// view), time only while the page is visible, in slices of at most TOPE_TRAMO (a device asleep with the app open does
// not count). Written every GUARDAR_CADA ms when something changed, when the page is hidden and before the app quits.

import { obtenerAlmacen, registrarVolcado } from './almacen';
import { app } from './estado.svelte';
import { ruta } from './ruta.svelte';
import { paraGuardar, sumarTiempo, sumarVista, usoValido, zonaDeRuta, type DatosUso } from './uso';

export const CLAVE_USO = 'uso-local';
const TICK = 15_000;
const TOPE_TRAMO = 60_000;
const GUARDAR_CADA = 60_000;

/** Reactive copy for the page (refreshed on every write and on demand). */
export const uso = $state({ listo: false, datos: { desde: Date.now(), zonas: {} } as DatosUso });

let datos: DatosUso = { desde: Date.now(), zonas: {} };
let cargado = false;
let actual: string | null = null;
let ultimaZona: string | null = null;
let desde = 0;
let sucio = false;
let ultimaEscritura = 0;
let escritura: Promise<void> = Promise.resolve();
let iniciado = false;

const visible = () => typeof document === 'undefined' || document.visibilityState === 'visible';

function acumular(ahora: number): void {
  if (actual && desde) {
    sumarTiempo(datos, actual, Math.min(ahora - desde, TOPE_TRAMO), ahora);
    sucio = true;
  }
  desde = actual ? ahora : 0;
}

function poner(zona: string | null): void {
  const ahora = Date.now();
  acumular(ahora);
  const z = visible() ? zona : null;
  if (z && z !== ultimaZona) {
    sumarVista(datos, z, ahora);
    sucio = true;
    ultimaZona = z;
  }
  actual = z;
  desde = z ? ahora : 0;
}

function zonaAhora(): string | null {
  return zonaDeRuta(ruta.vista, ruta.sim, app.seccion, ruta.parte);
}

function guardar(): Promise<void> {
  if (!cargado || !sucio) return escritura;
  sucio = false;
  ultimaEscritura = Date.now();
  const valor = paraGuardar(datos);
  uso.datos = valor;
  escritura = escritura
    .catch(() => undefined)
    .then(async () => (await obtenerAlmacen()).escribir(CLAVE_USO, valor))
    // (another tab is the active one, or the storage is full: these counters are not worth a notice; next time)
    .catch(() => undefined);
  return escritura;
}

/** Writes what is counted so far now (the page's figures, the app quitting). */
export function volcarUso(): Promise<void> {
  acumular(Date.now());
  return guardar();
}
registrarVolcado(volcarUso);

/** Starts counting (once; App.svelte at start). */
export function iniciarUso(): void {
  if (iniciado || typeof window === 'undefined') return;
  iniciado = true;
  void (async () => {
    try {
      const a = await obtenerAlmacen();
      const previo = usoValido(await a.leer<unknown>(CLAVE_USO), Date.now());
      // (what was counted before the load is added to the stored counters)
      for (const [k, r] of Object.entries(datos.zonas)) {
        const p = (previo.zonas[k] ??= { v: 0, s: 0, u: r.u });
        p.v += r.v;
        p.s += r.s;
        p.u = Math.max(p.u, r.u);
      }
      datos = previo;
    } catch {
      // (storage unreadable: counting starts again, in memory, and is written when it can be)
    }
    cargado = true;
    sucio = true;
    uso.datos = paraGuardar(datos);
    uso.listo = true;
  })();
  $effect.root(() => {
    $effect(() => {
      void ruta.n;
      poner(zonaAhora());
    });
  });
  document.addEventListener('visibilitychange', () => {
    poner(visible() ? zonaAhora() : null);
    if (!visible()) void guardar();
  });
  window.addEventListener('pagehide', () => void volcarUso());
  setInterval(() => {
    if (!visible()) return;
    acumular(Date.now());
    if (Date.now() - ultimaEscritura >= GUARDAR_CADA) void guardar();
  }, TICK);
}

/** The page's figures, up to date (writes what is pending first). */
export async function refrescarUso(): Promise<void> {
  acumular(Date.now());
  sucio = true;
  await guardar();
  uso.datos = paraGuardar(datos);
}

/** «Poner a cero»: starts counting again from now. */
export async function reiniciarUso(): Promise<void> {
  const ahora = Date.now();
  datos = { desde: ahora, zonas: {} };
  ultimaZona = null;
  actual = null;
  desde = 0;
  sucio = true;
  await guardar();
  poner(zonaAhora());
  uso.datos = paraGuardar(datos);
}
