<script lang="ts">
  // 3.0 (point 6): «Medir › Cuaderno › Perfil» (#/instrumentos/cuaderno/perfil): the bench profile in one place — what
  // the reader accepted from «Caracterizar el banco» (the 2.4 profile, lib/banco24/perfil.svelte.ts), visible and
  // deletable, and what the profile learnt from the notebook (PerfilAprendido.svelte). It was a section of
  // «Caracterizar el banco»; the content is the same.
  import { onMount } from 'svelte';
  import { borrarDePerfil } from '../../lib/banco24/perfil.svelte';
  import { fechaPerfil } from '../../lib/banco24/perfil';
  import { cargarContexto, estadoPerfil } from '../banco24/comun.svelte';
  import PerfilAprendido from './PerfilAprendido.svelte';

  onMount(() => void cargarContexto());
  let borrando = $state('');
  const items = $derived(Object.entries(estadoPerfil.items).sort((a, b) => a[0].localeCompare(b[0])));
  const NOMBRE_APARATO: Record<string, string> = { fnirsi: 'FNIRSI 2C53T', brymen: 'Brymen BM869s' };
</script>

<section class="perfil-banco" aria-labelledby="perfil" data-perfil-banco>
  <h2 class="subtitulo21" id="perfil">El perfil de su banco</h2>
  <p class="nota21">
    Lo que usted acepta de las prácticas de <a href="#/instrumentos/caracterizar">Caracterizar el banco</a> se guarda aquí, por aparato (la aplicación los
    distingue solo por su tipo: no lee ningún número de serie). La banda de tolerancias de las prácticas del capítulo 21 y esas mismas prácticas lo usan
    cuando existe, y lo dicen; si no, usan la especificación del fabricante o las medidas del autor. Se sincroniza con el resto de sus datos.
  </p>
  {#if !items.length}
    <p class="vacio" data-perfil-vacio>Todavía no ha guardado ningún resultado.</p>
  {:else}
    <ul class="perfil" data-perfil>
      {#each items as [id, it] (id)}
        <li data-perfil-item={id}>
          <div>
            <strong>{NOMBRE_APARATO[it.aparato]}</strong> · {it.texto}
            <span class="de">Práctica <a href={`#/instrumentos/caracterizar/${it.practica.replace('pracM-', '')}`}>M.{it.practica.replace('pracM-', '')}</a>, {fechaPerfil(it.t)}.</span>
          </div>
          {#if borrando === id}
            <span class="conf"
              >¿Borrar? <button type="button" class="boton pequeno" onclick={() => void borrarDePerfil(id).then(() => (borrando = ''))} data-perfil-borrar-si>Sí, borrar</button>
              <button type="button" class="boton pequeno" onclick={() => (borrando = '')}>No</button></span
            >
          {:else}
            <button type="button" class="boton pequeno" onclick={() => (borrando = id)} data-perfil-borrar={id}>Borrar</button>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
  <PerfilAprendido />
</section>

<style>
  .perfil-banco {
    display: flex;
    flex-direction: column;
    gap: 12px;
    font-family: var(--sans);
  }
  .perfil {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .perfil li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 10px 0;
    border-bottom: 1px solid var(--linea);
    font-size: 14.5px;
  }
  .de {
    display: block;
    color: var(--tinta-suave);
    font-size: 13.5px;
  }
  .vacio {
    margin: 0;
    color: var(--tinta-suave);
    font-style: italic;
  }
</style>
