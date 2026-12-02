<script lang="ts">
  // 2.4: a plain table of a practice's results (appendix M). Rows marked `aparte` are steps left out (shown dimmed).
  let { columnas, filas, titulo = '', id = '' }: { columnas: string[]; filas: { celdas: string[]; aparte?: boolean }[]; titulo?: string; id?: string } = $props();
</script>

<!-- (a scrolling table is reachable by keyboard, as componentes/Tabla.svelte) -->

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->

<div class="td" data-tabla-resultado={id} role="group" aria-label={titulo || 'Resultados'} tabindex="0">
  <table>
    {#if titulo}<caption>{titulo}</caption>{/if}
    <thead><tr>{#each columnas as c, i (i)}<th scope="col">{c}</th>{/each}</tr></thead>
    <tbody>
      {#each filas as f, i (i)}
        <tr class:aparte={f.aparte} data-aparte={f.aparte ? '' : undefined}>{#each f.celdas as c, j (j)}<td>{c}</td>{/each}</tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .td {
    overflow-x: auto;
    margin: 8px 0;
    max-height: 420px;
    overflow-y: auto;
  }
  table {
    border-collapse: collapse;
    font-size: 13.5px;
    min-width: 100%;
    font-variant-numeric: tabular-nums;
  }
  caption {
    text-align: left;
    font-weight: 600;
    padding: 4px 0;
  }
  th,
  td {
    border: 1px solid var(--linea);
    padding: 4px 7px;
    white-space: nowrap;
    text-align: right;
  }
  th {
    background: var(--superficie-2, var(--superficie));
    text-align: center;
    position: sticky;
    top: 0;
  }
  td:first-child {
    text-align: left;
  }
  tr.aparte td {
    color: var(--tinta-tenue, var(--tinta-suave));
    text-decoration: line-through;
    text-decoration-color: var(--mal);
  }
</style>
