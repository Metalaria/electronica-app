<script lang="ts">
  // 2.4: «Caracterizar el banco» (#/instrumentos/caracterizar, #/instrumentos/caracterizar/<n>): the ten practices of
  // the book's appendix M (lib/banco24/practicas.ts; 1-4 by practicas-b.ts, 5-10 by practicas-a.ts), run by the app
  // with the real FNIRSI 2C53T and Brymen BM869s; the author's reference results of each (libro/banco-referencia.json);
  // and the reader's bench profile, visible and deletable here (lib/banco24/perfil.svelte.ts).
  import { onMount } from 'svelte';
  import { practicaPorId, practicas, TITULOS_APENDICE } from '../../lib/banco24/practicas';
  import type { IdPractica } from '../../lib/banco24/tipos';
  import { borrarDePerfil } from '../../lib/banco24/perfil.svelte';
  import { fechaPerfil } from '../../lib/banco24/perfil';
  import BrymenReal from '../instrumentos/practicas/BrymenReal.svelte';
  import FnirsiReal from '../instrumentos/practicas/FnirsiReal.svelte';
  import ReferenciaAutor from './ReferenciaAutor.svelte';
  import AbrirRegistros from './b/AbrirRegistros.svelte';
  import { cargarContexto, contexto, estadoPerfil } from './comun.svelte';
  import { celdaES, conCifras, fechaRef } from '../../lib/banco24/referencia';

  let { n = null }: { n?: number | null } = $props();
  const practica = $derived(n ? practicaPorId(n) : undefined);
  const IDS: IdPractica[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  let borrando = $state('');
  // 2.5: the author's figures in the practice's text come from the shared file (`{id}` in practicas-a/b.ts)
  const cf = (t: string) => conCifras(t, contexto.ref);

  onMount(() => void cargarContexto());

  const items = $derived(Object.entries(estadoPerfil.items).sort((a, b) => a[0].localeCompare(b[0])));
  const NOMBRE_APARATO: Record<string, string> = { fnirsi: 'FNIRSI 2C53T', brymen: 'Brymen BM869s' };
  const APARATO: Record<string, string> = {
    'fnirsi-multimetro': 'Multímetro del FNIRSI',
    'fnirsi-generador': 'Generador del FNIRSI',
    'fnirsi-osciloscopio': 'Osciloscopio del FNIRSI',
    brymen: 'Brymen',
    arduino: 'Arduino',
    otro: 'Otro',
  };
</script>

<svelte:head><title>{practica ? `Práctica M.${practica.id} · ` : ''}Caracterizar el banco · Electrónica Práctica Avanzada</title></svelte:head>

<div class="cb" data-caracterizar={n ?? 'portada'}>
  <nav class="miga" aria-label="Ruta">
    <!-- 2.5: the breadcrumb starts at «Banco», the tab these pages are under now (componentes/banco25b) -->
    <a href="#/banco">Banco</a> ›
    {#if n}<a href="#/instrumentos/caracterizar">Caracterizar el banco</a> › <span>Práctica M.{n}</span>{:else}<span>Caracterizar el banco</span>{/if}
  </nav>

  {#if !n}
    <h1>Caracterizar el banco</h1>
    <p class="intro">
      Las diez prácticas del apéndice M del libro: medir los propios instrumentos antes de fiarse de ellos. La aplicación las ejecuta con su FNIRSI 2C53T (con
      el firmware del enlace USB) y su Brymen BM869s: escribe la tabla del generador y, con el parche 7 del enlace, su frecuencia (es lo único que escribe en el aparato), y lee los dos multímetros.
      Sin los aparatos, cada práctica enseña cómo se hace y los resultados de referencia del autor, medidos con un ejemplar de cada instrumento.
    </p>
    <ol class="lista">
      {#each IDS as id (id)}
        {@const p = practicaPorId(id)}
        <li>
          <a href={`#/instrumentos/caracterizar/${id}`} data-practica-banco={id}>
            <span class="num">M.{id}</span>
            <span class="t">{p?.titulo ?? TITULOS_APENDICE[id]}</span>
            <span class="o">{p?.ensena ?? ''}</span>
          </a>
        </li>
      {/each}
    </ol>

    {#if contexto.ref?.tablas['fallos']}
      {@const f = contexto.ref.tablas['fallos']}
      <h2>Lo que sale mal, y cómo se reconoce en los datos</h2>
      <p class="intro">{celdaES(f.titulo)} (el autor, {fechaRef(f.fecha)}).</p>
      <!-- (a scrolling table is reachable by keyboard, as componentes/Tabla.svelte) -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div class="tabla-cont" role="group" aria-label="Lo que sale mal" tabindex="0">
        <table class="fallos" data-fallos-autor>
          <thead><tr>{#each f.columnas as c, i (i)}<th scope="col">{celdaES(c)}</th>{/each}</tr></thead>
          <tbody>{#each f.filas as fila, i (i)}<tr>{#each fila as c, j (j)}<td>{celdaES(c)}</td>{/each}</tr>{/each}</tbody>
        </table>
      </div>
    {/if}

    <h2>Sus aparatos</h2>
    <div class="aparatos">
      <FnirsiReal compacto sinConectar="Sin conectar: necesita el FNIRSI 2C53T con el firmware del enlace USB." />
      <BrymenReal compacto sinConectar="Sin conectar: conecte el cable BU-86X del Brymen." />
    </div>

    <p class="intro">
      Sus resultados, al lado de los del autor, se pueden anotar en el <a href="#/instrumentos/cuaderno" data-cuaderno-enlace>cuaderno de banco</a>, con sus
      notas y fotos del montaje.
    </p>

    <h2 id="registros">Abrir registros de fnlink.py</h2>
    <AbrirRegistros />

    <h2 id="perfil">El perfil de su banco</h2>
    <p class="intro">
      Lo que usted acepta de estas prácticas se guarda aquí, por aparato (la aplicación los distingue solo por su tipo: no lee ningún número de
      serie). La banda de tolerancias de las prácticas del capítulo 21 y estas mismas prácticas lo usan cuando existe, y lo dicen; si no, usan la
      especificación del fabricante o las medidas del autor. Se sincroniza con el resto de sus datos.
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
              <span class="conf">¿Borrar? <button type="button" class="boton pequeno" onclick={() => void borrarDePerfil(id).then(() => (borrando = ''))} data-perfil-borrar-si>Sí, borrar</button>
                <button type="button" class="boton pequeno" onclick={() => (borrando = '')}>No</button></span>
            {:else}
              <button type="button" class="boton pequeno" onclick={() => (borrando = id)} data-perfil-borrar={id}>Borrar</button>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  {:else if !practica}
    <h1>Práctica M.{n}</h1>
    <p class="intro">{TITULOS_APENDICE[n as IdPractica] ?? ''}</p>
    <p class="vacio" data-practica-pendiente>Esta práctica todavía no está en la aplicación.</p>
    {#if n >= 1 && n <= 10}<ReferenciaAutor etiqueta={`pracM-${n}`} />{/if}
  {:else}
    <h1><span class="num-t">Práctica M.{practica.id}</span> {practica.titulo}</h1>
    <p class="ensena">Qué enseña: {practica.ensena}</p>
    <p class="intro">{cf(practica.resumen)}</p>

    <details class="bloque" open>
      <summary><h2 class="sum">Material y montaje</h2></summary>
      <h3>Material</h3>
      <ul>{#each practica.material as m, i (i)}<li>{cf(m)}</li>{/each}</ul>
      <h3>Montaje</h3>
      <ol>{#each practica.montaje as m, i (i)}<li>{cf(m)}</li>{/each}</ol>
      <h3>Cada aparato, antes de empezar</h3>
      <ul class="req">{#each practica.requisitos as r, i (i)}<li><strong>{APARATO[r.aparato]}:</strong> {cf(r.texto)}</li>{/each}</ul>
    </details>

    <div class="aparatos compactos">
      <FnirsiReal compacto sinConectar="Sin conectar: necesita el FNIRSI 2C53T con el firmware del enlace USB." />
      <BrymenReal compacto sinConectar="Sin conectar: conecte el cable BU-86X del Brymen." />
    </div>

    <section class="ejecutar" aria-label="Hacer la práctica">
      <h2>Hacer la práctica</h2>
      {#key practica.id}
        {#await practica.componente()}
          <p class="vacio">Cargando…</p>
        {:then C}
          <C.default {practica} />
        {:catch}
          <p class="vacio">No se pudo cargar esta práctica.</p>
        {/await}
      {/key}
    </section>

    {#if practica.fallos?.length}
      <h2>Lo que sale mal, y cómo se ve en los datos</h2>
      <!-- (a scrolling table is reachable by keyboard, as componentes/Tabla.svelte) -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div class="tabla-cont" role="group" aria-label="Fallos de montaje" tabindex="0">
        <table class="fallos">
          <thead><tr><th scope="col">Lo que se ve</th><th scope="col">Lo que era</th></tr></thead>
          <tbody>{#each practica.fallos as f, i (i)}<tr><td>{cf(f.seVe)}</td><td>{cf(f.era)}</td></tr>{/each}</tbody>
        </table>
      </div>
    {/if}

    <ReferenciaAutor etiqueta={practica.etiqueta} extraNoComprobado={practica.noComprobado ?? []} />

    <nav class="pasar" aria-label="Otras prácticas">
      {#if practica.id > 1}<a class="boton" href={`#/instrumentos/caracterizar/${practica.id - 1}`}>‹ Práctica M.{practica.id - 1}</a>{/if}
      {#if practica.id < 10}<a class="boton" href={`#/instrumentos/caracterizar/${practica.id + 1}`}>Práctica M.{practica.id + 1} ›</a>{/if}
    </nav>
  {/if}
  {#if !n && practicas.length < 10}
    <p class="vacio">({practicas.length} de las 10 prácticas están ya en la aplicación.)</p>
  {/if}
</div>

<style>
  .cb {
    max-width: 980px;
    margin: 0 auto;
    padding: 16px 16px 60px;
    font-family: var(--sans);
    color: var(--tinta);
    overflow-wrap: anywhere;
  }
  .miga {
    font-size: 14px;
    color: var(--tinta-suave);
    margin-bottom: 8px;
  }
  .miga a {
    color: var(--acento);
  }
  h1 {
    margin: 0 0 8px;
    color: var(--titulos);
    font-size: 26px;
    line-height: 1.25;
  }
  .num-t {
    display: block;
    font-size: 15px;
    color: var(--tinta-suave);
    font-weight: 600;
  }
  h2 {
    margin: 26px 0 10px;
    color: var(--titulos);
    font-size: 19px;
  }
  h3 {
    margin: 12px 0 4px;
    font-size: 15.5px;
    color: var(--titulos);
  }
  .intro,
  .ensena {
    color: var(--tinta-suave);
    max-width: 46em;
    line-height: 1.5;
  }
  .ensena {
    font-weight: 600;
    color: var(--tinta);
  }
  .lista {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    gap: 10px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .lista a {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 2px 10px;
    height: 100%;
    padding: 12px;
    border: 1px solid var(--linea);
    border-radius: 12px;
    background: var(--superficie);
    color: var(--tinta);
    text-decoration: none;
    min-height: 48px;
  }
  .lista a:hover {
    border-color: var(--acento-borde);
    background: var(--acento-tinte);
  }
  .num {
    grid-row: span 2;
    display: inline-grid;
    place-items: center;
    min-width: 40px;
    height: 34px;
    padding: 0 6px;
    border-radius: 17px;
    background: var(--acento);
    color: var(--sobre-acento);
    font-weight: 800;
    font-size: 14px;
  }
  .t {
    font-weight: 700;
    color: var(--titulos);
  }
  .o {
    color: var(--tinta-suave);
    font-size: 13.5px;
  }
  .aparatos {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
    gap: 10px;
    margin: 10px 0;
  }
  .perfil {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  .perfil li {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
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
    color: var(--tinta-suave);
    font-style: italic;
  }
  .bloque {
    margin: 12px 0;
    padding: 6px 12px 10px;
    border: 1px solid var(--linea);
    border-radius: 12px;
    background: var(--superficie);
  }
  .sum {
    margin: 0;
    font-size: 17px;
    display: inline;
  }
  summary {
    cursor: pointer;
    font-weight: 700;
    min-height: 40px;
    display: flex;
    align-items: center;
  }
  .bloque ul,
  .bloque ol {
    padding-left: 1.3em;
    line-height: 1.5;
    font-size: 14.5px;
  }
  .tabla-cont {
    overflow-x: auto;
  }
  .fallos {
    border-collapse: collapse;
    font-size: 14px;
  }
  .fallos th,
  .fallos td {
    border: 1px solid var(--linea);
    padding: 6px 8px;
    vertical-align: top;
    text-align: left;
  }
  .pasar {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    margin-top: 24px;
  }
</style>
