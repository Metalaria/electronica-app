<script lang="ts">
  // 4.0 (app40b): the head of a card of app40b — its phase label, its title and its text, with the engine's own classes
  // (componentes/clases40/tarjetas/Tarjeta.svelte styles .fase40, .titulo-tarjeta40, .texto-tarjeta40): the engine
  // leaves them to the widget it mounts.
  import type { TarjetaWidget40, ModeloClase } from '../../../../lib/clases40/tipos';
  import TextoClase from './TextoClase.svelte';

  let { tarjeta, valores, modelo, fase }: { tarjeta: TarjetaWidget40; valores: Record<string, number>; modelo: ModeloClase; fase: string } = $props();
</script>

<p class="fase40">{tarjeta.fase ?? fase}</p>
<h1 class="titulo-tarjeta40"><TextoClase texto={tarjeta.titulo} {valores} {modelo} /></h1>
{#if tarjeta.texto}<p class="texto-tarjeta40"><TextoClase texto={tarjeta.texto} {valores} {modelo} /></p>{/if}
