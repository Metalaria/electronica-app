<script lang="ts">
  // 3.0 (owner, 3-dic-2026, point 1): which instruments the bench uses — the FNIRSI alone, the Brymen alone or both —
  // in one place: «Banco» and its first run show this. Kept as user data and synchronised (store
  // `banco-instrumentos`, lib/banco30/eleccion.svelte.ts); everything that measures reads it.
  import { onMount } from 'svelte';
  import { APARATOS, DETALLE_APARATOS, TITULO_APARATOS, type Aparatos } from '../../lib/banco30/eleccion';
  import { cargarEleccion, estadoEleccion, guardarEleccion } from '../../lib/banco30/eleccion.svelte';

  let {
    titulo = '¿Con qué aparatos mide?',
    compacto = false,
  }: {
    titulo?: string;
    /** 3.0 (point 6): the three as one segmented row, the chosen one's explanation under it (the bench sheet, «Banco»). */
    compacto?: boolean;
  } = $props();
  const CORTO: Record<Aparatos, string> = { ambos: 'Los dos', fnirsi: 'Solo el FNIRSI', brymen: 'Solo el Brymen' };

  onMount(() => void cargarEleccion().catch(() => undefined));
  const e = $derived(estadoEleccion());
  let error = $state('');

  async function elegir(a: Aparatos) {
    error = '';
    try {
      await guardarEleccion(a);
    } catch {
      error = 'No se pudo guardar la elección en este dispositivo.';
    }
  }
</script>

<fieldset class="elegir" class:compacto data-elegir-aparatos={e.aparatos} data-elegido={e.elegido}>
  <legend class:etiqueta21={compacto}>{titulo}</legend>
  {#if compacto}
    <div class="segmentos">
      {#each APARATOS as a (a)}
        <label class="segmento" class:activo={e.aparatos === a} data-opcion-aparatos={a} title={TITULO_APARATOS[a]}>
          <input type="radio" name="aparatos-banco" value={a} checked={e.aparatos === a} onchange={() => void elegir(a)} />
          <span>{CORTO[a]}</span>
        </label>
      {/each}
    </div>
    <p class="nota">{DETALLE_APARATOS[e.aparatos]}</p>
  {:else}
  {#each APARATOS as a (a)}
    <label class="opcion" data-opcion-aparatos={a}>
      <input type="radio" name="aparatos-banco" value={a} checked={e.aparatos === a} onchange={() => void elegir(a)} />
      <span>
        <span class="t">{TITULO_APARATOS[a]}</span>
        <span class="d">{DETALLE_APARATOS[a]}</span>
      </span>
    </label>
  {/each}
  {/if}
  {#if !e.elegido}<p class="nota">Mientras no elija, el banco usa los dos.</p>{/if}
  {#if error}<p class="nota" role="alert">{error}</p>{/if}
</fieldset>

<style>
  .elegir {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 12px 14px;
    border: 1px solid var(--linea);
    border-radius: 12px;
    font-family: var(--sans);
  }
  legend {
    padding: 0 4px;
    font-weight: 700;
  }
  .opcion {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    min-height: 44px;
    padding: 6px 0;
    cursor: pointer;
  }
  .opcion input {
    margin-top: 4px;
    width: 20px;
    height: 20px;
    flex: none;
  }
  .t {
    display: block;
    font-weight: 600;
  }
  .d,
  .nota {
    display: block;
    color: var(--tinta-suave);
    font-size: 14px;
  }
  .nota {
    margin: 0;
  }
  /* 3.0: the segmented row (the look of the bench's Circuito · Brymen · FNIRSI control) */
  .elegir.compacto {
    gap: 8px;
    padding: 0;
    border: 0;
  }
  .elegir.compacto legend {
    margin-bottom: 8px;
    padding: 0;
  }
  .segmentos {
    display: flex;
    gap: 4px;
    padding: 4px;
    border-radius: 14px;
    background: var(--v11-panel);
  }
  .segmento {
    position: relative;
    display: grid;
    flex: 1;
    place-items: center;
    min-width: 0;
    min-height: 44px;
    padding: 0 8px;
    border-radius: 11px;
    color: var(--v11-tinta-suave);
    font-size: 14.5px;
    font-weight: 500;
    text-align: center;
    cursor: pointer;
  }
  .segmento input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }
  .segmento.activo {
    background: var(--v11-fondo);
    color: var(--v11-tinta);
    font-weight: 600;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);
  }
  :global(:root[data-tema='sepia']) .segmento.activo {
    background: #e3d5b8;
  }
  :global(:root[data-tema='oscuro']) .segmento.activo {
    background: #2c343e;
  }
  .segmento:has(input:focus-visible) {
    outline: 3px solid var(--v11-foco);
    outline-offset: 2px;
  }
</style>
