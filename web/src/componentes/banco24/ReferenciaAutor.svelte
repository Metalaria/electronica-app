<script lang="ts">
  // 2.4: the author's reference results of one practice of appendix M, from libro/banco-referencia.json (the book's
  // Fuentes/datos/banco-referencia.json): its tables and figures, each with its date, and what he did not check. No
  // figure of the author is written in the app (lib/banco24/referencia.ts).
  import { onMount } from 'svelte';
  import { cargarReferencia, celdaES, conCifras, deLaPractica, fechaRef, textoCifra, type BancoReferencia } from '../../lib/banco24/referencia';

  let { etiqueta, extraNoComprobado = [] }: { etiqueta: string; extraNoComprobado?: string[] } = $props();

  let ref = $state<BancoReferencia | null>(null);
  let cargado = $state(false);
  onMount(() => {
    void cargarReferencia().then((r) => {
      ref = r;
      cargado = true;
    });
  });
  const d = $derived(deLaPractica(ref, etiqueta));
</script>

<section class="ref" data-referencia-autor={etiqueta}>
  <h3>Resultados de referencia del autor</h3>
  {#if !cargado}
    <p class="nota">Cargando las cifras de referencia…</p>
  {:else if !d}
    <p class="nota" data-referencia-falta>
      Este contenido de la aplicación no trae las cifras de referencia de esta práctica (el fichero <code>banco-referencia.json</code> del libro). Se
      añaden al actualizar el contenido.
    </p>
  {:else}
    <p class="nota">{ref?.ejemplar} Son medidas de un ejemplar de cada instrumento, no especificaciones del fabricante.</p>
    {#each d.tablas as [id, t] (id)}
      <!-- (a scrolling table is reachable by keyboard, as componentes/Tabla.svelte) -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div class="tabla-cont" data-tabla-ref={id} role="group" aria-label={celdaES(t.titulo)} tabindex="0">
        <table>
          <caption>{celdaES(t.titulo)} <span class="fecha">({fechaRef(t.fecha)})</span></caption>
          <!-- (2.5: a column without a header in the file, the rows' names, gets an empty cell, not an empty header) -->
          <thead><tr>{#each t.columnas as c, i (i)}{#if c}<th scope="col">{celdaES(c)}</th>{:else}<td></td>{/if}{/each}</tr></thead>
          <tbody>
            {#each t.filas as f, i (i)}
              <tr>{#each f as c, j (j)}{#if j === 0}<th scope="row">{celdaES(c)}</th>{:else}<td>{celdaES(c)}</td>{/if}{/each}</tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/each}
    {#if d.cifras.length}
      <ul class="cifras">
        {#each d.cifras as [id, c] (id)}
          <li data-cifra-ref={id}><span class="que">{celdaES(c.que)}:</span> <strong>{textoCifra(c)}</strong> <span class="fecha">({fechaRef(c.fecha)})</span></li>
        {/each}
      </ul>
    {/if}
  {/if}
  {#if (d?.practica.no_comprobado.length ?? 0) + extraNoComprobado.length}
    <h4>Lo que no está comprobado</h4>
    <ul class="no">
      {#each d?.practica.no_comprobado ?? [] as t, i (i)}<li>{celdaES(t)}</li>{/each}
      {#each extraNoComprobado as t, i (i)}<li>{conCifras(t, ref)}</li>{/each}
    </ul>
  {/if}
</section>

<style>
  .ref {
    margin: 18px 0;
  }
  h3 {
    margin: 0 0 6px;
    font-size: 17px;
    color: var(--titulos);
  }
  h4 {
    margin: 14px 0 6px;
    font-size: 15px;
    color: var(--titulos);
  }
  .nota {
    color: var(--tinta-suave);
    font-size: 14px;
    line-height: 1.45;
  }
  .tabla-cont {
    overflow-x: auto;
    margin: 10px 0;
    -webkit-overflow-scrolling: touch;
  }
  table {
    border-collapse: collapse;
    font-size: 13.5px;
    min-width: 100%;
  }
  caption {
    text-align: left;
    padding: 4px 0;
    color: var(--tinta);
    font-weight: 600;
  }
  th,
  td {
    border: 1px solid var(--linea);
    padding: 5px 7px;
    text-align: left;
    white-space: nowrap;
  }
  thead th {
    background: var(--superficie-2, var(--superficie));
  }
  tbody th {
    font-weight: 600;
    white-space: normal;
    min-width: 9em;
  }
  .fecha {
    color: var(--tinta-suave);
    font-weight: 400;
    font-size: 0.92em;
  }
  .cifras,
  .no {
    margin: 6px 0;
    padding-left: 1.2em;
    line-height: 1.5;
    font-size: 14.5px;
  }
  .que {
    color: var(--tinta);
  }
</style>
