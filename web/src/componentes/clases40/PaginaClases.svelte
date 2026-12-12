<script lang="ts">
  // 4.0 (master classes, #/clases…): the page of a route of the classes (lib/clases40/ruta.ts). Loads the index or the
  // course's compiled file and the learner's stores, and hands over to the list, the class map, a block, the
  // diagnostic test, the exam simulation, the project, the misconceptions or the projection. 4.1: the class key is a
  // course id or a book part (a chapter's class of the syllabus: lib/clases40/datos.ts cargarCursoClases).
  import { ruta } from '../../lib/ruta.svelte';
  import { leerRutaClase } from '../../lib/clases40/ruta';
  import { cargarCursoClases } from '../../lib/clases40/datos';
  import { cargarClases40 } from '../../lib/clases40/almacenes.svelte';
  import ErrorCarga from '../ErrorCarga.svelte';
  import ListaClases from './ListaClases.svelte';
  import MapaClase from './MapaClase.svelte';
  import BloqueClase from './BloqueClase.svelte';
  import Diagnostico from './Diagnostico.svelte';
  import Examen from './Examen.svelte';
  import Proyecto from './Proyecto.svelte';
  import Errores from './Errores.svelte';
  import Proyeccion from './Proyeccion.svelte';
  import Aula from './Aula.svelte';
  // 4.1: a course's classes (its course class and one per chapter), the review of the misconceptions, the lab notebook
  import Temario from '../clases41/Temario.svelte';
  import Repaso from '../clases41/Repaso.svelte';
  import Cuaderno from '../clases41/Cuaderno.svelte';

  const r = $derived(leerRutaClase(ruta.ancla));
  const almacenes = cargarClases40();
</script>

{#await almacenes then}
  {#if r.pagina === 'lista'}
    <ListaClases />
  {:else if r.pagina === 'repaso'}
    <Repaso />
  {:else if r.pagina === 'cuaderno'}
    <Cuaderno />
  {:else if r.pagina === 'temario'}
    {#key r.curso}<Temario curso={r.curso} />{/key}
  {:else}
    {#await cargarCursoClases(r.curso)}
      <div class="cargando40" aria-live="polite">Abriendo la clase…</div>
    {:then d}
      {#if r.pagina === 'mapa'}
        <MapaClase {d} />
      {:else if r.pagina === 'bloque'}
        {#key `${r.curso}/${r.bloque}`}
          <BloqueClase {d} bloqueId={r.bloque} n={r.n} />
        {/key}
      {:else if r.pagina === 'diagnostico'}
        <Diagnostico {d} />
      {:else if r.pagina === 'examen'}
        <Examen {d} />
      {:else if r.pagina === 'proyecto'}
        <Proyecto {d} />
      {:else if r.pagina === 'errores'}
        <Errores {d} />
      {:else if r.pagina === 'proyeccion'}
        <Proyeccion {d} />
      {:else if r.pagina === 'aula'}
        <Aula {d} />
      {/if}
    {:catch e}
      <div class="pagina21">
        <ErrorCarga titulo="Esta clase aún no está escrita" error={e} />
        <p><a href="#/clases">Ver las clases</a></p>
      </div>
    {/await}
  {/if}
{/await}

<style>
  .cargando40 {
    padding: 30vh 20px;
    text-align: center;
    color: var(--tinta-suave);
  }
</style>
