<script lang="ts">
  // 4.0 (#/clases): the master classes, one per thematic course (lib/aprendizaje/cursos.ts), with where the learner
  // is. A course whose class is not written yet says so.
  import { CURSOS } from '../../lib/aprendizaje/cursos';
  import { cargarIndiceClases } from '../../lib/clases40/datos';
  import { itemClase } from '../../lib/clases40/almacenes.svelte';
  import { hrefClase } from '../../lib/clases40/ruta';

  const indice = cargarIndiceClases();
</script>

<div class="pagina21 lista40" data-clases40-lista>
  <header class="cabeza21">
    <p class="antetitulo21">Aprender · Cursos</p>
    <h1 class="titulo21">Clases magistrales</h1>
    <p class="subtitulo21">Una clase de unos 55 minutos por curso: una pregunta al empezar, bloques con su comprobación, un problema de examen y el resumen. Se guarda dónde la deja.</p>
  </header>
  {#await indice}
    <p aria-live="polite">Cargando las clases…</p>
  {:then ind}
    <ul class="filas21" aria-label="Clases">
      {#each CURSOS as c (c.id)}
        {@const e = ind?.cursos[c.id]}
        {@const it = itemClase(c.id)}
        <li>
          {#if e}
            <a class="fila21" href={hrefClase(c.id)} data-clase40={c.id}>
              <span class="fila21-texto">
                <span class="fila21-titulo">{e.titulo}</span>
                <span class="fila21-sub">{c.nombre} · unos {e.minutos} minutos{e.estado !== 'final' ? ' · borrador' : ''}</span>
              </span>
              <span class="fila21-fin">{it?.completada ? 'Hecha' : it?.iniciada ? 'Empezada' : ''}</span>
            </a>
          {:else}
            <div class="fila21 sin40" data-clase40-falta={c.id}>
              <span class="fila21-texto">
                <span class="fila21-titulo">{c.nombre}</span>
                <span class="fila21-sub">Su clase llega con la edición 4.6 del libro.</span>
              </span>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  {/await}
</div>

<style>
  .sin40 .fila21-titulo {
    color: var(--tinta-suave);
  }
</style>
