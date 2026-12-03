<script lang="ts">
  // 2.5 (owner's point 6): a step of a practice that needs the real FNIRSI in one mode says so («Ponga el FNIRSI en el
  // generador…») and shows when it is done, from the mode the connection follows. With the link held (patch 7 on) the
  // change is seen at once and nothing reconnects; without it, as before: the instrument leaves the USB a moment and
  // the connection comes back by itself (lib/fnirsi-real/conexion.svelte.ts).
  import { fnirsiReal } from '../../lib/fnirsi-real/conexion.svelte';
  import { textoModo, type ModoFnirsi } from '../../lib/fnirsi-real/protocolo';

  let { quiere, para = '' }: { quiere: Exclude<ModoFnirsi, 'otro' | 'eleccion' | 'panel'>; para?: string } = $props();

  const NOMBRE: Record<typeof quiere, string> = { multimetro: 'el multímetro', osciloscopio: 'el osciloscopio', generador: 'el generador' };
  const c = fnirsiReal;
  const listo = $derived(c.estado === 'conectado' && c.modo === quiere);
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
</style>
