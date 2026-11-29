<script lang="ts">
  // 2.3 (brymen23): the «instrumento» widget of a lesson card — a simulated bench instrument on the card's signal
  // (lib/leccion12/instrumento/). The instrument's view (vistas.ts) publishes its state as the variables «inst:…»,
  // kept in the card's widget state, which a goal `{ instrumento: … }` looks at (variablesWidget12).
  import type { EstadoTarjeta } from '../../../lib/leccion11/motor';
  import type { Tarjeta } from '../../../lib/leccion11/tipos';
  import type { WidgetInstrumento } from '../../../lib/leccion12/instrumento/tipos';
  import { VISTAS } from './vistas';

  let { t, w, e, cambiar }: { t: Tarjeta; w: WidgetInstrumento; e: EstadoTarjeta; cambiar: (c: Partial<EstadoTarjeta>) => void } = $props();

  let ultimo = '';
  function alCambiar(vars: Record<string, number>) {
    const clave = JSON.stringify(vars);
    if (clave === ultimo) return;
    ultimo = clave;
    const w12 = e.widget12 ?? { zona: null, niveles: {}, logica: null, pulsos: 0, tramo: 0 };
    const movidos = e.movidos.includes('instrumento') ? e.movidos : [...e.movidos, 'instrumento'];
    cambiar({ widget12: { ...w12, instrumento: vars }, movidos });
  }
  const cargar = $derived(VISTAS[w.aparato]);
</script>

<div class="a12-instrumento" data-widget-instrumento={w.aparato} data-tarjeta-instrumento={t.id}>
  {#if cargar}
    {#await cargar()}
      <p class="a12-suave" aria-live="polite">Preparando el instrumento…</p>
    {:then m}
      <m.default {w} {alCambiar} />
    {:catch}
      <p class="a12-suave">No se ha podido abrir el instrumento.</p>
    {/await}
  {:else}
    <p class="a12-suave">Este instrumento no está disponible en esta versión.</p>
  {/if}
</div>

<style>
  .a12-instrumento {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.5rem;
    margin: 0.5rem 0;
  }
  .a12-suave {
    color: var(--texto-suave, inherit);
  }
</style>
