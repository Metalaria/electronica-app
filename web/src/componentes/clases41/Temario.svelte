<script lang="ts">
  // 4.1 (owner's point 11, #/clases/<curso>/temario): a course's page of the classes — its course class of 4.0 first
  // (the opening class), then one class per chapter in the order of lib/aprendizaje/cursos.ts, each with where the
  // learner is. A chapter not written yet says so; a chapter in two courses is the same class, and says where else.
  import { CURSO } from '../../lib/aprendizaje/cursos';
  import { cargarIndiceClases, cargarIndiceTemario } from '../../lib/clases40/datos';
  import { clases40 } from '../../lib/clases40/almacenes.svelte';
  import { hrefClase, hrefClases, hrefRepaso, hrefCuaderno, hrefTemario } from '../../lib/clases40/ruta';
  import { avanceTemario, clasesDelCurso, cursosDeClase, estadoClase } from '../../lib/clases41/temario';
  import { rotuloParte, tituloCorto } from '../../lib/datos';

  let { curso }: { curso: string } = $props();

  const c = $derived(CURSO.get(curso));
  // (#/clases/<parte>/temario: a chapter's class has no course page of its own — the pages of its courses; finding 11)
  const deLaParte = $derived(c ? [] : cursosDeClase(curso));
  const indices = Promise.all([cargarIndiceClases(), cargarIndiceTemario()]);
  const ESTADO = { hecha: 'Hecha', empezada: 'Empezada', 'sin-empezar': '' } as const;

  function nombreParte(p: string): string {
    try {
      return `${rotuloParte(p)} · ${tituloCorto(p).replace(/^[\dA-Z]+ · /, '')}`;
    } catch {
      return p;
    }
  }
</script>

<div class="pagina21 temario41" data-temario41={curso}>
  {#if !c && deLaParte.length}
    <header class="cabeza21">
      <p class="antetitulo21"><a href={hrefClases()}>Clases</a> · {nombreParte(curso)}</p>
      <h1 class="titulo21">{nombreParte(curso)}</h1>
      <p class="subtitulo21">Su clase está en {deLaParte.length === 1 ? 'el curso' : 'los cursos'}:</p>
    </header>
    <ul class="filas21" aria-label="Cursos de esta clase" data-temario-de-parte={curso}>
      {#each deLaParte as x (x.id)}
        <li><a class="fila21" href={hrefTemario(x.id)} data-temario-curso={x.id}><span class="fila21-texto"><span class="fila21-titulo">Las clases de {x.nombre}</span></span></a></li>
      {/each}
    </ul>
    <p class="nota21"><a href={hrefClase(curso)}>Ir a la clase</a></p>
  {:else if !c}
    <p>Este curso no existe. <a href={hrefClases()}>Ver las clases</a></p>
  {:else}
    <header class="cabeza21">
      <p class="antetitulo21"><a href={hrefClases()}>Clases</a> · {c.nombre}</p>
      <h1 class="titulo21">Las clases de {c.nombre}</h1>
      <p class="subtitulo21">La clase del curso y una por {c.unidades === 'consolas' ? 'consola' : 'capítulo'}, en su orden.</p>
    </header>
    {#await indices}
      <p aria-live="polite">Cargando las clases…</p>
    {:then [i40, i41]}
      {@const lista = clasesDelCurso(curso, i40, i41)}
      {@const av = avanceTemario(clases40.clases, lista)}
      <p class="nota21" data-avance-temario={`${av.hechas}/${av.escritas}/${av.total}`}>
        {av.hechas} de {av.escritas} {av.escritas === 1 ? 'clase escrita hecha' : 'clases escritas hechas'}{av.escritas < av.total ? ` · ${av.total - av.escritas} por escribir` : ''}.
        <a href={hrefRepaso()}>Repaso de errores</a> · <a href={hrefCuaderno()}>Cuaderno de laboratorio</a>
      </p>
      <ol class="filas21" aria-label={`Clases de ${c.nombre}`}>
        {#each lista as x, k (x.clave)}
          {@const e = estadoClase(clases40.clases, x.clave)}
          <li>
            {#if x.titulo !== null}
              <a class="fila21" href={hrefClase(x.clave)} data-clase-temario={x.clave} data-estado={e.estado}>
                <span class="fila21-texto">
                  <span class="fila21-sub">{x.tipo === 'curso' ? 'Clase del curso · la de apertura' : nombreParte(x.parte!)}</span>
                  <span class="fila21-titulo">{x.titulo.replace(/\*\*/g, '')}</span>
                  <span class="fila21-sub">unos {x.minutos} minutos{x.estado !== 'final' ? ' · borrador' : ''}{x.otrosCursos.length ? ` · también en ${x.otrosCursos.map((o) => CURSO.get(o)?.nombre ?? o).join(' y ')}` : ''}</span>
                </span>
                <span class="fila21-fin">{ESTADO[e.estado]}{e.estado === 'empezada' && e.tarjetas ? ` · ${e.tarjetas} ${e.tarjetas === 1 ? 'tarjeta' : 'tarjetas'}` : ''}</span>
              </a>
            {:else}
              <div class="fila21 sin41" data-clase-temario-falta={x.clave}>
                <span class="fila21-texto">
                  <span class="fila21-sub">{x.tipo === 'curso' ? 'Clase del curso' : nombreParte(x.parte!)}</span>
                  <span class="fila21-titulo">{k === 0 ? 'La clase del curso aún no está escrita' : 'Su clase aún no está escrita'}</span>
                </span>
              </div>
            {/if}
          </li>
        {/each}
      </ol>
      <p class="nota21"><a href={`#/cursos/${curso}`}>Las lecciones del curso</a></p>
    {/await}
  {/if}
</div>

<style>
  .sin41 .fila21-titulo {
    color: var(--tinta-suave);
  }
  .temario41 ol {
    padding: 0;
  }
</style>
