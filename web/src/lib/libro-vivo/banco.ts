// 3.0 (owner's point 4): the bench a living figure's recipe runs on — the real one (lib/banco30/backend-real.ts, the
// app's two connections), loaded only when the reader asks to measure again. The reader's tests (never normal use)
// install `window.__epaBancoSimulado` before the page loads: the options of app30a's simulated bench
// (lib/banco30/backend-simulado.ts, loaded only then). Its identity says `simulado`, so the page says it is not a
// measurement and the bench profile learns nothing from it (lib/libro-vivo/figura-viva.ts medidasDeResultado).
import type { BackendBanco } from '../banco30/tipos';
import type { OpcionesSimulado } from '../banco30/backend-simulado';

declare global {
  interface Window {
    __epaBancoSimulado?: OpcionesSimulado;
  }
}

export async function obtenerBackend(): Promise<BackendBanco> {
  if (typeof window !== 'undefined' && window.__epaBancoSimulado) {
    const { BancoSimulado } = await import('../banco30/backend-simulado');
    return conRespiro(new BancoSimulado(window.__epaBancoSimulado));
  }
  const [{ backendReal }, { cargarReferencia }] = await Promise.all([import('../banco30/backend-real'), import('../banco24/referencia')]);
  return backendReal(await cargarReferencia());
}

/**
 * The simulated bench with a virtual clock: its `esperar` resolves at once, so a recipe of minutes runs in a moment —
 * but in a page, a loop that only awaits resolved promises never lets the browser handle a click or paint (the
 * executor polls the instruments every 100 ms of that clock). Each wait also gives the page a turn (a message, not a
 * timer: no 4 ms clamping), and the virtual clock is untouched.
 */
function conRespiro<T extends BackendBanco>(b: T): BackendBanco {
  const ceder = () =>
    new Promise<void>((r) => {
      const c = new MessageChannel();
      c.port1.onmessage = () => {
        c.port1.close();
        r();
      };
      c.port2.postMessage(0);
    });
  return new Proxy(b, {
    get(t, k) {
      if (k === 'esperar')
        return async (ms: number) => {
          await t.esperar(ms);
          await ceder();
        };
      const v = Reflect.get(t, k, t) as unknown;
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
    },
  });
}
