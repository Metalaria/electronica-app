<script lang="ts">
  // 4.1 (app41, ENCARGO_41 point 5): the class card «¿Qué pieza es?» (lib/clases40/widgets/pieza.ts): the bench tool
  // (componentes/banco30/QuePieza.svelte) on the learner's own bench. It completes with what the tool measured (value,
  // unit and what it said), notes each measurement in the lab notebook with `anotarMedida` (its references with it),
  // and keeps what it said in the card's state.
  import type { PropsWidget40, ResultadoTarjeta } from '../../../lib/clases40/tipos';
  import Cabecera from './partes/Cabecera.svelte';
  import QuePieza from '../../banco30/QuePieza.svelte';
  import { OHMIOS_PIEZA, datosPiezaValidos } from '../../../lib/clases40/widgets/pieza';

  let { tarjeta, clase, valores, estado, guardar, completar, anotarMedida }: PropsWidget40 = $props();
  const d = $derived(datosPiezaValidos(tarjeta.datos) ? tarjeta.datos : null);
  const ultimo = $derived(estado && typeof estado === 'object' && typeof (estado as { resumen?: unknown }).resumen === 'string' ? (estado as { resumen: string }).resumen : '');

  // (4.1: the card's result goes with `completar`; each measured value, with its references, to the lab notebook through
  // the prop `anotarMedida` (QuePieza calls it), as every other card of the bench does)
  function alResultado(r: ResultadoTarjeta) {
    const resumen = r.resumen ?? '';
    guardar({ resumen });
    completar(r);
  }
</script>

{#if !d}
  <p class="nota21" data-pieza-vacia>Esta parte de la clase todavía no tiene su contenido.</p>
{:else}
  <Cabecera {tarjeta} {valores} modelo={clase.modelo} fase="En su banco" />
  {#if ultimo}<p class="nota21" data-pieza-ultimo>La última vez: {ultimo}</p>{/if}
  <QuePieza tresPatas={d.patas === 3} ohmiosInicial={d.ohmios ?? OHMIOS_PIEZA} {alResultado} {anotarMedida} />
{/if}
