<script lang="ts">
  // 3.0 (point 6): the bench in one panel — which instruments it uses, the real state of each (with Conectar and
  // Desconectar) and the full-screen bench view. The same component is the bench sheet (HojaBanco.svelte, opened from
  // the header's chip or the strip, anywhere in the app) and the top of «Medir › Banco» (componentes/banco25b).
  import { brymenReal } from '../../lib/brymen-real/conexion.svelte';
  import { fnirsiReal } from '../../lib/fnirsi-real/conexion.svelte';
  import ElegirAparatos from './ElegirAparatos.svelte';
  import EstadoAparatos from './EstadoAparatos.svelte';
  import TeclasFnirsi from './TeclasFnirsi.svelte';
  import BotonVistaBanco from '../banco25b/BotonVistaBanco.svelte';

  let {
    hoja = false,
    nivel = 3,
  }: {
    /** In the sheet: compact cards (the rest under «Detalles») and a link to «Medir › Banco». */
    hoja?: boolean;
    /** Heading level of each instrument's name. */
    nivel?: 2 | 3 | 4;
  } = $props();
</script>

<div class="panel-banco" class:hoja data-panel-banco>
  <ElegirAparatos compacto />
  <EstadoAparatos compacto={hoja} conCambiar={false} conConectar {nivel} />
  <!-- (3.1: the FNIRSI's key orders, on by default with an image that has them) -->
  <TeclasFnirsi />
  <div class="acciones">
    {#if brymenReal.disponible || fnirsiReal.disponible}
      <!-- (on «Medir › Banco» the view is its own route, #/banco/pantalla, over that page) -->
      {#if hoja}<BotonVistaBanco texto="Vista de banco" />{:else}<a class="boton" href="#/banco/pantalla" data-vista-banco>Vista de banco a pantalla completa</a>{/if}
    {/if}
    {#if hoja}<a class="boton" href="#/banco" data-ir-banco>Ir a Medir › Banco</a>{/if}
  </div>
</div>

<style>
  .panel-banco {
    display: flex;
    flex-direction: column;
    gap: 16px;
    min-width: 0;
    font-family: var(--sans);
  }
  .acciones {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .acciones:empty {
    display: none;
  }
</style>
