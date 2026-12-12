<script lang="ts">
  // 4.0 (#/clases): the master classes, one per thematic course (lib/aprendizaje/cursos.ts), with where the learner
  // is. A course whose class is not written yet says so.
  import { CURSOS } from '../../lib/aprendizaje/cursos';
  import { cargarIndiceClases } from '../../lib/clases40/datos';
  import { itemClase } from '../../lib/clases40/almacenes.svelte';
  import { hrefClase, hrefCuaderno, hrefRepaso, hrefTemario } from '../../lib/clases40/ruta';
  // 4.1: each course's syllabus (one class per chapter), the review of the misconceptions and the lab notebook
  import { cargarIndiceTemario } from '../../lib/clases40/datos';
  import { cargarClasesRepaso, clasesRepaso, repasables, repaso41 } from '../../lib/clases41/repaso.svelte';
  import { diaLocal, pendienteHoy } from '../../lib/clases41/repaso';
  import { clases40 } from '../../lib/clases40/almacenes.svelte';
  import { ahoraMinuto } from '../../lib/aprendizaje/minuto.svelte';

  const indice = cargarIndiceClases();
  const temario = cargarIndiceTemario();
  void cargarClasesRepaso();
  // (the same list as the review page: a misconception of a class that loads and is still in its catalogue; finding 4)
  const paraHoy = $derived((void clases40.errores, void repaso41.items, void clasesRepaso.clases, repasables().filter((x) => pendienteHoy(x.estado, diaLocal(ahoraMinuto()))).length));
</script>

<div class="pagina21 lista40" data-clases40-lista>
  <header class="cabeza21">
    <p class="antetitulo21">Aprender · Cursos</p>
    <h1 class="titulo21">Clases magistrales</h1>
    <p class="subtitulo21">Una clase de unos 55 minutos por curso: una pregunta al empezar, bloques con su comprobación, un problema de examen y el resumen. Se guarda dónde la deja.</p>
    <p class="nota21 enlaces41">
      <a href={hrefRepaso()} data-ir-repaso>Repaso de los errores de concepto{paraHoy ? ` · ${paraHoy} para hoy` : ''}</a>
      · <a href={hrefCuaderno()} data-ir-cuaderno>Cuaderno de laboratorio</a>
    </p>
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
            <!-- 4.1: the course's classes, one per chapter (lib/clases41/temario.ts) -->
            {#await temario then t}
              {@const n = t?.cursos[c.id]?.length ?? 0}
              <a class="temario41" href={hrefTemario(c.id)} data-ir-temario={c.id}>Las clases del curso: la de apertura{n ? ` y ${n} ${n === 1 ? 'de capítulo' : 'de capítulos'}` : ''} ({c.partes.length} {c.unidades ?? 'capítulos'})</a>
            {/await}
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
  .temario41 {
    display: inline-block;
    margin: 2px 0 10px 16px;
    font-size: 14px;
  }
  .sin40 .fila21-titulo {
    color: var(--tinta-suave);
  }
</style>
