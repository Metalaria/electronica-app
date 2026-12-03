<script lang="ts">
  // 2.5 (point 3, app25b): «Vista de banco» from a bench (a practice, a guided lab, the free bench): the full-screen
  // view as an overlay with its own history entry, so «Atrás» closes it and the practice under it (and its band) stays
  // as it was. The view itself: PantallaBanco.svelte.
  import { abrirCapa, cerrarCapa } from '../../lib/ruta.svelte';
  import PantallaBanco from './PantallaBanco.svelte';
  import { brymenReal } from '../../lib/brymen-real/conexion.svelte';
  import { fnirsiReal } from '../../lib/fnirsi-real/conexion.svelte';

  // 3.0 (point 6): the bench strip and the bench sheet use this same button, smaller
  let { pequeno = false, texto = 'Vista de banco a pantalla completa' }: { pequeno?: boolean; texto?: string } = $props();
  const CAPA = 'vista-banco';
  let abierta = $state(false);

  function abrir() {
    abierta = true;
    abrirCapa(CAPA, () => (abierta = false));
  }
</script>

<!-- (only where this platform can read one of the real instruments: the view shows nothing else) -->
{#if brymenReal.disponible || fnirsiReal.disponible}
  <button type="button" class="boton vb" class:pequeno onclick={abrir} data-abrir-vista-banco>{texto}</button>
  <PantallaBanco {abierta} alCerrar={() => cerrarCapa(CAPA)} />
{/if}

<style>
  .vb {
    align-self: flex-start;
  }
</style>
