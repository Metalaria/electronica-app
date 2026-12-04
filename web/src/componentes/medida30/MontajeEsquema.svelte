<script lang="ts">
  // 3.0 (owner's point 2): a circuit of the schematic editor assembled on the reader's real breadboard, one step per
  // screen, from the virtual guide's own plan (lib/medida30/montaje.ts). The step reached is kept only while the page is
  // open: the practices' guides of 2.3 keep theirs; this plan changes with the drawing.
  import type { DocumentoEsquema } from '../editor/tipos';
  import { montajeDeEsquema } from '../../lib/medida30/montaje';

  let { doc }: { doc: DocumentoEsquema } = $props();

  const montaje = $derived.by(() => {
    try {
      return montajeDeEsquema(doc);
    } catch (e) {
      return { pasos: [], notas: [`No se ha podido colocar el circuito en una protoboard: ${e instanceof Error ? e.message : String(e)}`] };
    }
  });
  let i = $state(0);
  const paso = $derived(montaje.pasos[i] ?? null);
  const fin = $derived(i >= montaje.pasos.length);
</script>

<div class="me" data-montaje-esquema>
  <p class="nota21">
    Los agujeros son los de la colocación automática de la protoboard virtual (filas numeradas y letras, como en la suya). Si su placa es de otro tamaño, lo que
    importa es que cada pata vaya a la tira de su nudo del esquema.
  </p>
  {#each montaje.notas as n, k (k)}<p class="nota21">{n}</p>{/each}
  {#if montaje.pasos.length}
    {#if !fin && paso}
      <div class="paso" data-paso-montaje={i}>
        <p class="cuenta">Paso {i + 1} de {montaje.pasos.length}</p>
        <h3 class="subtitulo21">{paso.titulo}</h3>
        <p class="texto">{paso.texto}</p>
        {#if paso.porQue}<p class="nota21">{paso.porQue}</p>{/if}
      </div>
      <div class="acc">
        <button type="button" class="boton" disabled={i === 0} onclick={() => (i = Math.max(0, i - 1))}>Anterior</button>
        <button type="button" class="boton primario" onclick={() => (i += 1)} data-montaje-hecho>Hecho</button>
      </div>
    {:else}
      <p data-montaje-terminado>Montado: {montaje.pasos.length} {montaje.pasos.length === 1 ? 'paso' : 'pasos'}. Antes de alimentar, revise que ninguna pata de una pieza comparta tira con la otra.</p>
      <button type="button" class="boton" onclick={() => (i = 0)}>Volver a empezar</button>
    {/if}
  {/if}
</div>

<style>
  .me {
    display: grid;
    gap: 6px;
  }
  .paso {
    border-left: 3px solid var(--acento);
    padding: 4px 10px;
  }
  .cuenta {
    font-size: 13px;
    color: var(--tinta-suave);
    margin: 0;
  }
  .texto {
    white-space: pre-line;
    margin: 4px 0;
  }
  .acc {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
</style>
