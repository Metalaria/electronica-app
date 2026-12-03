// 2.5 (point 1, app25b): the first run of the bench notes by itself what the app sees — the real Brymen reading, the
// FNIRSI's link identified (and what it said), results of M.6 and M.8 in the bench profile — while its page or the
// «Banco» page is on screen. Apart from the store (primer-arranque.svelte.ts) so that the synchronisation, which loads
// the store at start, does not load the instruments' connections with it.
import { untrack } from 'svelte';
import { brymenReal } from '../brymen-real/conexion.svelte';
import { fnirsiReal } from '../fnirsi-real/conexion.svelte';
import { cargarPerfil, estadoPerfil } from '../banco24/perfil.svelte';
import { anotarHechos, enlaceVisto, type HechosBanco } from './primer-arranque';
import { arranque, cargarArranque, estadoArranque, guardarArranque } from './primer-arranque.svelte';

/**
 * Notes what the live connections and the bench profile show (a step done, the link seen) while the calling component
 * is on screen. Call it during a component's initialisation.
 */
export function vigilarArranque(): void {
  $effect(() => void cargarArranque());
  $effect(() => void cargarPerfil().catch(() => undefined));
  $effect(() => {
    if (!arranque.listo || !estadoPerfil.listo) return;
    const info = fnirsiReal.estado === 'conectado' ? fnirsiReal.info : null;
    const h: HechosBanco = {
      brymenLeyendo: brymenReal.estado === 'conectado' && !!brymenReal.lectura,
      fnirsiConectado: !!info,
      enlace: info ? enlaceVisto(info, Date.now()) : null,
      perfil: estadoPerfil.items,
    };
    const e = estadoArranque();
    untrack(() => {
      const n = anotarHechos(e, h, Date.now());
      if (n !== e) void guardarArranque(n).catch(() => undefined);
    });
  });
}

