<script lang="ts">
  // 2.5 (owner's point 7): the reader's results next to the author's, row by row, with the difference and no verdict
  // (lib/banco24/comparar-autor.ts). The author's are of one unit of each instrument; how much they vary from one unit
  // to another is not known, so the page says what differs and never whether it is right. «Anotar en el cuaderno»
  // keeps the rows in the bench notebook (lib/cuaderno).
  import { diferencia, textoDiferencia, textoSuyo, type FilaComparada } from '../../lib/banco24/comparar-autor';
  import { anotar } from '../../lib/cuaderno/cuaderno.svelte';

  let {
    filas,
    etiqueta,
    titulo = 'Sus resultados al lado de los del autor',
    nombrePractica = '',
  }: { filas: FilaComparada[]; etiqueta: string; titulo?: string; nombrePractica?: string } = $props();

  const conValor = $derived(filas.filter((f) => f.suyo !== null && Number.isFinite(f.suyo)));
  let anotado = $state('');
  let anotando = $state(false);

  const COLUMNAS = ['Qué', 'Suyo', 'Del autor', 'Fecha del autor', 'Diferencia (suyo − autor)'];

  async function alCuaderno() {
    anotando = true;
    try {
      const n = etiqueta.replace('pracM-', '');
      await anotar({
        origen: 'caracterizar',
        titulo: `${nombrePractica ? `M.${n} ${nombrePractica}` : `Práctica M.${n}`}: sus resultados y los del autor`,
        practica: { etiqueta, nombre: `Práctica M.${n}${nombrePractica ? ` · ${nombrePractica}` : ''}`, ruta: `#/instrumentos/caracterizar/${n}` },
        tabla: { columnas: COLUMNAS, filas: conValor.map((f) => [f.que, textoSuyo(f), f.autor.texto, f.autor.fecha, textoDiferencia(f)]) },
        datos: conValor.map((f) => ({ que: f.que, suyo: f.suyo, unidad: f.unidad, autor: f.autor.valor, autor_hasta: f.autor.hasta, diferencia: diferencia(f)?.absoluta ?? null })),
      });
      anotado = 'Anotado en el cuaderno de banco.';
    } catch (e) {
      anotado = `No se ha podido anotar: ${e instanceof Error ? e.message : String(e)}`;
    } finally {
      anotando = false;
    }
  }
</script>

{#if filas.length}
  <section class="cmp" data-compara-autor={etiqueta} aria-labelledby={`cmp-${etiqueta}`}>
    <h3 id={`cmp-${etiqueta}`}>{titulo}</h3>
    <p class="nota">
      Los del autor son de un ejemplar de cada aparato, y no se sabe cuánto varían de una unidad a otra: la diferencia dice cuánto se separan, no si su
      aparato está bien o mal.
    </p>
    <!-- (a scrolling table is reachable by keyboard, as componentes/Tabla.svelte) -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="tabla-cont" role="group" aria-label={titulo} tabindex="0">
      <table>
        <thead>
          <tr><th scope="col">Qué</th><th scope="col">Suyo</th><th scope="col">Del autor</th><th scope="col">Diferencia</th></tr>
        </thead>
        <tbody>
          {#each filas as f (f.que)}
            <tr data-fila-compara={f.que}>
              <th scope="row">{f.que}</th>
              <td>{textoSuyo(f)}</td>
              <td>{f.autor.texto} <span class="fecha">({f.autor.fecha})</span></td>
              <td data-diferencia>{textoDiferencia(f)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p class="nota">Diferencia: lo suyo menos lo del autor; entre paréntesis, respecto a lo del autor. Con un intervalo del autor, respecto a su extremo más cercano.</p>
    <div class="acc">
      <button type="button" class="boton pequeno" disabled={!conValor.length || anotando} onclick={() => void alCuaderno()} data-anotar-cuaderno>Anotar en el cuaderno</button>
      {#if anotado}<span class="nota" role="status">{anotado} <a href="#/instrumentos/cuaderno">Abrir el cuaderno</a></span>{/if}
    </div>
  </section>
{/if}

<style>
  .cmp {
    margin: 16px 0;
  }
  h3 {
    margin: 0 0 6px;
    font-size: 17px;
    color: var(--titulos);
  }
  .nota {
    color: var(--tinta-suave);
    font-size: 14px;
    line-height: 1.45;
    margin: 4px 0;
  }
  .tabla-cont {
    overflow-x: auto;
    max-width: 100%;
  }
  table {
    border-collapse: collapse;
    font-size: 14px;
    font-variant-numeric: tabular-nums;
  }
  th,
  td {
    border-bottom: 1px solid var(--linea);
    padding: 6px 8px;
    text-align: right;
    vertical-align: top;
  }
  th[scope='row'],
  thead th:first-child {
    text-align: left;
    font-weight: 600;
  }
  th[scope='row'] {
    min-width: 8em;
    max-width: 14em;
  }
  /* (the numbers never break; the table scrolls sideways on a narrow screen) */
  td,
  thead th {
    white-space: nowrap;
  }
  .fecha {
    display: block;
    color: var(--tinta-suave);
    font-size: 12.5px;
  }
  .acc {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    margin-top: 6px;
  }
</style>
