<script lang="ts">
  // 3.0 (point 6): the bench sheet — the bench's panel (PanelBanco.svelte) over any page, so the instruments are chosen,
  // connected and watched without leaving it. A popover under the header on a wide window, a sheet from the bottom on
  // the phone. As «Aa»: the system's back closes it first (lib/encima.ts), and so do Esc and a tap outside.
  import { onMount } from 'svelte';
  import { abrirEncima } from '../../lib/encima';
  import { app } from '../../lib/estado.svelte';
  import Icono from '../Icono.svelte';
  import PanelBanco from './PanelBanco.svelte';

  let panel: HTMLDivElement | undefined = $state();

  function cerrar() {
    app.hojaBanco = false;
  }

  onMount(() => {
    const quitar = abrirEncima('hoja-banco', cerrar);
    const tecla = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        cerrar();
        document.querySelector<HTMLElement>('[data-chip-banco]')?.focus();
      }
    };
    // another page under it: the sheet belongs to the page that is gone
    const ruta = () => cerrar();
    document.addEventListener('keydown', tecla);
    window.addEventListener('hashchange', ruta);
    panel?.querySelector<HTMLElement>('input:checked, button, a')?.focus();
    return () => {
      quitar();
      document.removeEventListener('keydown', tecla);
      window.removeEventListener('hashchange', ruta);
    };
  });
</script>

<!-- a scrim under the sheet: a tap on it closes the sheet -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="velo" aria-hidden="true" onclick={cerrar}></div>
<div class="hoja" class:abajo={app.compacta} role="dialog" aria-modal="true" aria-labelledby="hoja-banco-titulo" bind:this={panel} data-hoja-banco>
  {#if app.compacta}<span class="asa" aria-hidden="true"></span>{/if}
  <div class="cab">
    <h2 id="hoja-banco-titulo">Su banco</h2>
    <button type="button" class="boton-icono" aria-label="Cerrar" onclick={cerrar} data-cerrar-hoja-banco><Icono nombre="x" tam={22} /></button>
  </div>
  <PanelBanco hoja />
</div>

<style>
  .velo {
    position: fixed;
    inset: 0;
    z-index: 44;
    background: var(--scrim);
  }
  .hoja {
    position: fixed;
    top: calc(64px + env(safe-area-inset-top) + 6px);
    right: 16px;
    z-index: 45;
    display: flex;
    flex-direction: column;
    gap: 16px;
    width: min(460px, calc(100vw - 32px));
    max-height: calc(100dvh - 64px - env(safe-area-inset-top) - 24px);
    overflow-y: auto;
    padding: 20px 20px 16px;
    border: 1px solid var(--v11-linea);
    border-radius: 20px;
    background: var(--v11-fondo);
    box-shadow: var(--sombra-alta);
    font-family: var(--sans);
    overscroll-behavior: contain;
    animation: entrar 0.14s ease-out;
  }
  .hoja.abajo {
    top: auto;
    right: 0;
    bottom: 0;
    left: 0;
    width: auto;
    max-height: 88dvh;
    padding: 10px max(16px, env(safe-area-inset-right)) calc(24px + env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
    border-width: 1px 0 0;
    border-radius: 24px 24px 0 0;
    animation-name: subir;
  }
  @keyframes subir {
    from {
      transform: translateY(24px);
    }
  }
  @keyframes entrar {
    from {
      opacity: 0;
      transform: translateY(-4px);
    }
  }
  .asa {
    align-self: center;
    width: 32px;
    height: 4px;
    border-radius: 2px;
    background: var(--v11-borde);
    opacity: 0.6;
  }
  .cab {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  h2 {
    margin: 0;
    font-size: 20px;
  }
  .cab .boton-icono {
    width: 48px;
    height: 48px;
  }
  @media (prefers-reduced-motion: reduce) {
    .hoja {
      animation: none;
    }
  }
</style>
