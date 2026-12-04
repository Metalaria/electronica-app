<script lang="ts">
  // 2.5 (owner's point 6): a step of a practice that needs the real FNIRSI in one mode says so («Ponga el FNIRSI en el
  // generador…») and shows when it is done, from the mode the connection follows. With the link held (patch 7 on) the
  // change is seen at once and nothing reconnects; without it, as before: the instrument leaves the USB a moment and
  // the connection comes back by itself (lib/fnirsi-real/conexion.svelte.ts).
  // 3.1 (owner, 4-dic-2026): with a link image that has the key orders (bit 7) and the user's leave (the bench's panel),
  // a button changes the mode with one key order (17, 18 or 19; lib/fnirsi-real/ordenes-tecla.ts) and the line says
  // what was done; when it cannot, it says why and the manual instruction stays. Only on the reader's click: a page may
  // show two of these steps at once, and they must never press keys by themselves. The same rule as the bench's
  // setting: only while the bench uses the FNIRSI and the user lets the app press its keys, asked again before every
  // key; leaving the page stops it.
  import { onDestroy } from 'svelte';
  import { fnirsiReal } from '../../lib/fnirsi-real/conexion.svelte';
  import { textoModo, type ModoFnirsi } from '../../lib/fnirsi-real/protocolo';
  import { enlaceTeclas } from '../../lib/fnirsi-real/teclas-real';
  import { llevarConTeclas, textoSinTeclas } from '../../lib/fnirsi-real/ordenes-tecla';
  import { bancoUsa, teclasPermitidas } from '../../lib/banco30/eleccion.svelte';

  let { quiere, para = '' }: { quiere: Exclude<ModoFnirsi, 'otro' | 'eleccion' | 'panel'>; para?: string } = $props();

  const NOMBRE: Record<typeof quiere, string> = { multimetro: 'el multímetro', osciloscopio: 'el osciloscopio', generador: 'el generador' };
  const MODO = { multimetro: 1, osciloscopio: 2, generador: 3 } as const;
  const AL: Record<typeof quiere, string> = { multimetro: 'al multímetro', osciloscopio: 'al osciloscopio', generador: 'al generador' };
  const c = fnirsiReal;
  const listo = $derived(c.estado === 'conectado' && c.modo === quiere);
  /** 3.1: the user's leave for the keys now: the bench uses the FNIRSI and the setting is on (as the bench's casilla). */
  const permitido = () => bancoUsa('fnirsi') && teclasPermitidas();
  /** 3.1: the button is offered (image with the key orders, the user's leave, nothing else pressing keys). */
  const conTeclas = $derived(c.estado === 'conectado' && !!c.info?.ordenesTecla && permitido() && !listo);
  let pulsando = $state(false);
  let dicho = $state('');
  let fuera = false;
  onDestroy(() => (fuera = true));

  async function cambiar() {
    if (pulsando || !permitido()) return;
    const e = enlaceTeclas(c);
    if (!e) return;
    pulsando = true;
    dicho = '';
    try {
      const r = await llevarConTeclas(e, [{ tipo: 'modo', modo: MODO[quiere] }], { cancelado: () => fuera, permitido });
      if (fuera) return;
      dicho = r.ok ? r.hecho || `Su FNIRSI ya estaba en ${NOMBRE[quiere]}.` : `${textoSinTeclas(r.motivo)} Póngalo usted en ${NOMBRE[quiere]}.`;
    } finally {
      pulsando = false;
    }
  }
</script>

{#if c.disponible && (c.estado === 'conectado' || c.estado === 'reconectando')}
  <p class="pm" class:listo data-paso-modo={quiere} data-paso-modo-listo={listo ? 'si' : 'no'} role="status" aria-live="polite">
    {#if listo}
      <span aria-hidden="true">✓</span> Su FNIRSI está {textoModo(c.modoNumero)}.
    {:else if c.estado === 'reconectando'}
      Ponga el FNIRSI en {NOMBRE[quiere]}{para}. El FNIRSI ha dejado el USB al cambiar de modo; la aplicación se vuelve a conectar sola.
    {:else}
      Ponga el FNIRSI en {NOMBRE[quiere]}{para}: ahora está {textoModo(c.modoNumero)}.{#if c.mantiene} El enlace sigue conectado: la aplicación lo verá en cuanto lo cambie.{:else} Al cambiar de modo deja el USB un momento y la aplicación se vuelve a conectar sola.{/if}
    {/if}
  </p>
  {#if conTeclas || pulsando}
    <button type="button" class="boton pequeno" onclick={cambiar} disabled={pulsando || c.pulsandoTeclas} data-paso-modo-tecla={quiere}>
      {pulsando ? 'Cambiando de modo…' : `Que la aplicación lo pase ${AL[quiere]}`}
    </button>
  {/if}
  {#if dicho}<p class="pm-dicho" data-paso-modo-dicho role="status">{dicho}</p>{/if}
{/if}

<style>
  .pm {
    margin: 4px 0;
    font-size: 13.5px;
    color: var(--c-precaucion);
  }
  .pm.listo {
    color: var(--tinta-suave);
  }
  .pm.listo span {
    color: var(--bien);
  }
  .pm-dicho {
    margin: 4px 0;
    font-size: 13.5px;
  }
</style>
