// 4.1 (owner's point 7): the lab notebook of the classes in memory (shapes and report: cuaderno.ts), saved through its
// Guardado and synchronised as store `clases-cuaderno` (sincronizacion/registro.svelte.ts). An entry is written when a
// card of a class notes a bench measurement — `anotarMedida`, passed to every widget as the prop of the same name by
// componentes/clases40/tarjetas/Widget.svelte —, never changed afterwards; the learner may remove one (quitarEntrada).

import { guardadoDeRegistro } from '../sincronizacion/guardado';
import { textoPlano, analizarTexto } from '../leccion11/texto';
import type { CursoClases40, MedidaAnotada } from '../clases40/tipos';
import { CLAVE_CUADERNO_CLASES, entradaCuadernoValida, entradaDeResultado, idEntradaCuaderno, planAnotar, unirEntradaCuaderno, type EntradaCuadernoClase } from './cuaderno';

export const cuaderno41 = $state({ listo: false, entradas: {} as Record<string, EntradaCuadernoClase> });

export const guardadoCuaderno41 = guardadoDeRegistro<EntradaCuadernoClase>({
  claveAlmacen: CLAVE_CUADERNO_CLASES,
  claveSinc: CLAVE_CUADERNO_CLASES,
  obtener: () => cuaderno41.entradas,
  tiempo: (v) => v.t,
  unir: (a, b) => (entradaCuadernoValida(a) && entradaCuadernoValida(b) ? unirEntradaCuaderno(a, b) : entradaCuadernoValida(a) ? a : b),
});

let carga: Promise<void> | null = null;

export function cargarCuaderno41(): Promise<void> {
  carga ??= (async () => {
    try {
      await guardadoCuaderno41.cargar((m) => {
        const r = { ...cuaderno41.entradas };
        for (const [k, v] of Object.entries(m)) if (entradaCuadernoValida(v)) r[k] = r[k] ? unirEntradaCuaderno(r[k]!, v) : v;
        cuaderno41.entradas = r;
      });
    } catch {
      carga = null;
    }
    cuaderno41.listo = true;
  })();
  return carga;
}

if (typeof window !== 'undefined') {
  queueMicrotask(() => void cargarCuaderno41().catch(() => undefined));
  const volcar = () => void guardadoCuaderno41.volcar().catch(() => undefined);
  window.addEventListener('pagehide', volcar);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && volcar());
}

/**
 * The public way to note a measurement: card `tarjeta` of class `d` measured `m` on the bench (its value, its U and k,
 * its unit, a one-line summary, whether the bench was the simulated one, and the references it was compared with, each
 * with its verdict). A new entry of the notebook, written at once — unless it repeats the card's newest entry within
 * the hour; the card's oldest entries beyond the maximum go. A widget does not call this directly: it calls its prop
 * `anotarMedida(m)` (PropsWidget40), which Widget.svelte binds to its class and card.
 */
export function anotarMedida(d: CursoClases40, tarjeta: { id: string; titulo: string }, m: MedidaAnotada): void {
  const t = Date.now();
  const plano = (s: string) => textoPlano(analizarTexto(s), (id) => id);
  const e = entradaDeResultado(d.curso, tarjeta.id, { clase: `${d.nombreCurso} · ${plano(d.clase.titulo)}`, titulo: plano(tarjeta.titulo) }, m, t);
  if (!e) return;
  void cargarCuaderno41().then(() => {
    const id = idEntradaCuaderno(d.curso, tarjeta.id, t);
    const plan = planAnotar(cuaderno41.entradas, id, e);
    if (!plan.escribir) return;
    cuaderno41.entradas[id] = e;
    for (const k of plan.quitar) delete cuaderno41.entradas[k];
    guardadoCuaderno41.guardar();
    void guardadoCuaderno41.escribir().catch(() => undefined);
  });
}

/** The learner removes an entry of the notebook (synchronised as a deletion). */
export function quitarEntrada(id: string): void {
  if (!(id in cuaderno41.entradas)) return;
  delete cuaderno41.entradas[id];
  guardadoCuaderno41.guardar();
  void guardadoCuaderno41.escribir().catch(() => undefined);
}
