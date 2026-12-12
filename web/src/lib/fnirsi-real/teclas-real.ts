// 3.1: the key-order procedure (ordenes-tecla.ts) bound to the app's one connection to the real FNIRSI. Nothing is
// sent unless the link announced the key orders (capabilities bit 7, patch 9 built with `--key-orders`); whether the
// user lets the app press keys at all is asked by whoever calls (lib/banco30/eleccion.svelte.ts teclasPermitidas,
// passed to the procedure as `permitido` and checked before every key). Each link object takes the connection's key
// orders for itself (conexion.svelte.ts tomarTeclas): only the procedure holding them can send a KEY request.
// 4.1: the state query outside a procedure (the counters) and the keyboard's lock need no holder: nothing is pressed.
import type { ConexionFnirsi } from './conexion.svelte.ts';
import type { EnlaceTeclas } from './ordenes-tecla.ts';

/** The connection as a link for the procedure; null when its image has no key orders (or it is not connected). */
export function enlaceTeclas(c: ConexionFnirsi): EnlaceTeclas | null {
  if (c.estado !== 'conectado' || !c.info?.ordenesTecla) return null;
  let dueno: object | null = null;
  return {
    pedir: (codigo) => c.pedirTecla(codigo, dueno),
    estado: () => c.estadoTeclas(),
    ahora: () => Date.now(),
    esperar: (ms) => new Promise((r) => setTimeout(r, ms)),
    tomar: () => {
      if (dueno) return false;
      dueno = c.tomarTeclas();
      return !!dueno;
    },
    soltar: () => {
      if (dueno) c.soltarTeclas(dueno);
      dueno = null;
    },
    // (4.1: the query outside a procedure, and the lock only with an image that announces it)
    consultar: () => c.consultarTeclas(),
    ...(c.info.vigilanciaTeclas ? { bloquear: (poner: boolean, dueno?: object) => c.bloquearTeclado(poner, dueno) } : {}),
  };
}
