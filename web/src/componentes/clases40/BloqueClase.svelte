<script lang="ts">
  // 4.0 (#/clases/<curso>/<bloque>[/<n>]): one block of a class, card by card — the header of the mock-up «Deducción
  // guiada» (back to the map, the block's title, a segment per card: done, current, pending), the card, and «Anterior»
  // / «Continuar». Where the learner is is kept (lib/clases40/almacenes.svelte.ts abrirBloque) so the map's «Seguir»
  // comes back here another day. The closing block (id cierre) is the exam problem and the summary (Cierre.svelte).
  import { untrack } from 'svelte';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import { abrirBloque, clases40, itemTarjeta, marcarHecha } from '../../lib/clases40/almacenes.svelte';
  import { hrefBloque, hrefClase } from '../../lib/clases40/ruta';
  import { valorTexto, valoresCon } from '../../lib/clases40/datos';
  import { esCierre, type Bloque40, type CursoClases40 } from '../../lib/clases40/tipos';
  import Texto40 from './Texto40.svelte';
  import Tarjeta from './tarjetas/Tarjeta.svelte';
  import Cierre from './Cierre.svelte';
  import Borrador from './Borrador.svelte';

  let { d, bloqueId, n }: { d: CursoClases40; bloqueId: string; n: number } = $props();
  const clase = $derived(d.clase);
  const indice = $derived(clase.bloques.findIndex((b) => b.id === bloqueId));
  const bloque = $derived(clase.bloques[indice] ?? null);
  const v = $derived(valoresCon(clase.modelo));
  const valor = $derived(valorTexto(clase.modelo, v));
  const tarjetas = $derived(bloque && !esCierre(bloque) ? (bloque as Bloque40).tarjetas : []);
  const k = $derived(Math.max(0, Math.min(n, tarjetas.length - 1)));
  const actual = $derived(tarjetas[k] ?? null);
  const siguiente = $derived(clase.bloques[indice + 1] ?? null);
  let titulo: HTMLElement | undefined = $state();

  $effect(() => {
    const b = bloqueId;
    const x = k;
    untrack(() => {
      if (bloque) abrirBloque(d.curso, b, x);
    });
  });
  $effect(() => {
    void k;
    untrack(() => titulo?.focus({ preventScroll: false }));
  });

  function continuar() {
    // an explanation (nothing to answer) is done when the learner moves on
    if (actual && actual.tipo === 'explicacion') marcarHecha(d.curso, actual.id);
  }
  const hecha = (id: string) => !!(clases40.clases && itemTarjeta(d.curso, id)?.hecho);
</script>

{#if !bloque}
  <div class="pagina21">
    <h1 class="titulo21">Ese bloque no está en la clase</h1>
    <p><a href={hrefClase(d.curso)}>Volver al mapa de la clase</a></p>
  </div>
{:else}
  <div class="bloque40" data-bloque-clase={bloque.id}>
    <header class="cabecera40">
      <a class="volver40" href={hrefClase(d.curso)} data-volver-mapa><ArrowLeft size={18} aria-hidden="true" /> Mapa de la clase</a>
      <span class="donde40">{bloque.id === 'cierre' ? '' : `Bloque ${indice + 1} · `}<Texto40 s={bloque.titulo} {valor} /></span>
      {#if tarjetas.length > 1}
        <div class="segmentos40" role="img" aria-label={`Avance del bloque: paso ${k + 1} de ${tarjetas.length}`} data-avance-bloque>
          {#each tarjetas as t, i (t.id)}
            <span class="seg40" class:hecho={hecha(t.id)} class:actual={i === k}></span>
          {/each}
        </div>
      {/if}
    </header>
    <div class="cuerpo40">
      <Borrador estado={d.estado} />
      {#if esCierre(bloque)}
        <h1 class="solo-lector" tabindex="-1" bind:this={titulo}>Cierre de la clase</h1>
        <Cierre {d} cierre={bloque} />
      {:else if actual}
        <p class="solo-lector" tabindex="-1" bind:this={titulo}>Paso {k + 1} de {tarjetas.length}</p>
        {#key actual.id}
          <Tarjeta {d} tarjeta={actual} />
        {/key}
        <nav class="pie40" aria-label="Pasos del bloque">
          {#if k > 0}
            <a class="boton" href={hrefBloque(d.curso, bloque.id, k - 1)} data-anterior>Anterior</a>
          {/if}
          {#if k < tarjetas.length - 1}
            <a class="boton primario" href={hrefBloque(d.curso, bloque.id, k + 1)} onclick={continuar} data-continuar>Continuar</a>
          {:else if siguiente}
            <a class="boton primario" href={hrefBloque(d.curso, siguiente.id)} onclick={continuar} data-continuar>
              {siguiente.id === 'cierre' ? 'Ir al cierre' : `Seguir con el bloque ${indice + 2}`}
            </a>
          {:else}
            <a class="boton primario" href={hrefClase(d.curso)} onclick={continuar} data-continuar>Volver al mapa</a>
          {/if}
        </nav>
      {/if}
    </div>
  </div>
{/if}

<style>
  .bloque40 {
    display: flex;
    flex-direction: column;
    min-height: 100%;
  }
  .cabecera40 {
    min-height: 64px;
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 8px 32px;
    border-bottom: 1px solid var(--linea);
    flex-wrap: wrap;
  }
  .volver40 {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 48px;
    font-size: 14px;
  }
  .donde40 {
    font-size: 14px;
    color: var(--tinta-suave);
  }
  .segmentos40 {
    margin-left: auto;
    display: flex;
    gap: 6px;
  }
  .seg40 {
    width: 40px;
    height: 6px;
    border-radius: 3px;
    background: var(--linea);
  }
  .seg40.hecho {
    background: var(--bien);
  }
  .seg40.actual {
    background: var(--acento);
  }
  .cuerpo40 {
    padding: 24px 32px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    max-width: 1240px;
    box-sizing: border-box;
  }
  .pie40 {
    display: flex;
    gap: 10px;
    justify-content: flex-end;
    flex-wrap: wrap;
  }
  @media (max-width: 599px) {
    .cabecera40 {
      padding: 6px 16px;
      gap: 8px;
    }
    .segmentos40 {
      margin-left: 0;
      width: 100%;
    }
    .seg40 {
      flex: 1;
      width: auto;
    }
    .cuerpo40 {
      padding: 16px;
    }
    .pie40 .boton {
      flex: 1;
    }
  }
</style>
