<script lang="ts">
  // «Medir › Banco» (#/banco…), 3.0 (point 6). The 2.5 page gathered the laboratory, the practices, the bench, the
  // guided assemblies, «Caracterizar el banco» and the instruments' lessons; in 3.0 each of those has its own place
  // (the practices: «Montar › Prácticas»; the lessons: «Aprender»; the records: «Medir › Cuaderno»), and this page is
  // the bench itself: which instruments it uses and the real state of each (the same panel as the bench sheet of the
  // header, componentes/banco30/PanelBanco.svelte), its first run, what can be measured, and the notebook's last entries.
  //   #/banco                       this page
  //   #/banco/empezar               the first run of the bench (PrimerArranque.svelte)
  //   #/banco/pantalla              this page with the full-screen view open over it (PantallaBanco.svelte)
  //   #/banco/registros             «Medir › Cuaderno › Registros» (componentes/cuaderno/Cuaderno.svelte)
  //   #/banco/ordenes[/<id>]        «Medir › Medidas»: the book's measurements as orders (componentes/banco30)
  //   #/banco/circuito[/…]          «Medir › Medidas › Del esquema a la medida» (componentes/medida30); the circuit of
  //                                 practice n (#/banco/circuito/practica/<n>) is one of the ways of that practice
  import { onMount } from 'svelte';
  import { app } from '../../lib/estado.svelte';
  import { ruta } from '../../lib/ruta.svelte';
  import { estadoPerfil } from '../../lib/banco24/perfil.svelte';
  import { subrutaBanco } from '../../lib/banco25b/banco';
  import { practicaDeRuta } from '../../lib/navegacion30';
  import { PASOS, TITULO_PASO, avance, textoAvance } from '../../lib/banco25b/primer-arranque';
  import { arranque, estadoArranque } from '../../lib/banco25b/primer-arranque.svelte';
  import { vigilarArranque } from '../../lib/banco25b/vigilar.svelte';
  import { cargarCuaderno, entradasActuales } from '../../lib/cuaderno/cuaderno.svelte';
  import { NOMBRE_ORIGEN, fechaLarga } from '../../lib/cuaderno/cuaderno';
  import PrimerArranque from './PrimerArranque.svelte';
  import PantallaBanco from './PantallaBanco.svelte';
  import PanelBanco from '../banco30/PanelBanco.svelte';
  import MarcoPractica from '../practica30/MarcoPractica.svelte';

  vigilarArranque();
  onMount(() => void cargarCuaderno().catch(() => undefined));

  const sub = $derived(subrutaBanco(ruta.ancla));
  const practica = $derived(practicaDeRuta(ruta));
  const nPerfil = $derived(Object.keys(estadoPerfil.items).length);

  const e = $derived(estadoArranque());
  const av = $derived(avance(e));
  const empezado = $derived(av.hechos + av.saltados > 0);
  const ultimas = $derived(sub === 'portada' ? [...entradasActuales()].sort((a, b) => b.fecha - a.fecha).slice(0, 3) : []);
  const tituloParte = (id: string, defecto: string) => app.indice?.partes[id]?.titulo ?? defecto;

  const abierta = $derived(sub === 'pantalla');
  function cerrarPantalla() {
    location.replace('#/banco');
  }
</script>

<svelte:head><title>{sub === 'registros' ? 'Registros · Cuaderno' : sub === 'ordenes' || sub === 'circuito' ? 'Medidas' : 'Banco'} · Electrónica Práctica Avanzada</title></svelte:head>

{#if sub === 'circuito' && practica}
  <!-- 3.0 (point 6): «Medir con su banco», one of the five ways of practice n -->
  {#key practica.n}
    <MarcoPractica n={practica.n} forma="medir">
      <div class="pagina21 banco" data-banco="circuito">
        {#await import('../medida30/PaginaCircuito.svelte') then C}<C.default enMarco />{/await}
      </div>
    </MarcoPractica>
  {/key}
{:else if sub === 'registros'}
  <!-- 3.0 (point 6): «Abrir registros de fnlink.py» is a part of the bench notebook -->
  {#await import('../cuaderno/Cuaderno.svelte') then C}<C.default apartado="registros" />{/await}
{:else}
  <div class="pagina21 banco" data-banco={sub}>
    {#if sub === 'empezar'}
      <PrimerArranque />
    {:else if sub === 'ordenes'}
      {#await import('../banco30/PaginaOrdenes.svelte') then O}<O.default />{/await}
    {:else if sub === 'circuito'}
      <!-- 3.0 (app30c, point 2): from the schematic to the measurement -->
      {#await import('../medida30/PaginaCircuito.svelte') then C}<C.default />{/await}
    {:else}
      <div class="secciones21">
        <header class="cabeza21">
          <h1 class="titulo21">Su banco</h1>
          <p class="nota21">Sus aparatos, con qué mide y lo que está haciendo cada uno ahora. Lo mismo se ve y se cambia con el botón del banco de la cabecera, desde cualquier página.</p>
        </header>

        <div class="rejilla">
          <div class="secciones21 col">
            <section class="seccion21" aria-labelledby="bn-aparatos">
              <h2 class="etiqueta21" id="bn-aparatos">Sus aparatos</h2>
              <PanelBanco />
            </section>

            {#if arranque.listo}
              <section class="seccion21 arranque" aria-labelledby="bn-arranque" data-arranque-tarjeta={e.terminado ? 'terminado' : empezado ? 'empezado' : 'nuevo'}>
                <h2 class="subtitulo21" id="bn-arranque">Primer arranque del banco</h2>
                {#if e.terminado}
                  <p class="nota21">Lo terminó: {textoAvance(av)}.</p>
                  <a class="boton" href="#/banco/empezar" data-arranque-ir>Repasar el primer arranque</a>
                {:else}
                  <p class="nota21">
                    {#if empezado}
                      {textoAvance(av)}. Lo dejó en «{TITULO_PASO[e.paso]}».
                    {:else}
                      Conectar sus aparatos, comprobar el enlace del FNIRSI y hacer las prácticas M.6 y M.8 para el perfil de su banco: {PASOS.length} pasos, que puede saltar
                      y retomar cuando quiera.
                    {/if}
                  </p>
                  <a class="boton primario" href="#/banco/empezar" data-arranque-ir>{empezado ? 'Seguir donde lo dejó' : 'Empezar'}</a>
                {/if}
              </section>
            {/if}
          </div>

          <div class="secciones21 col">
            <section class="seccion21" aria-labelledby="bn-medir">
              <h2 class="etiqueta21" id="bn-medir">Medir</h2>
              <ul class="filas21">
                <li>
                  <a class="fila21" href="#/banco/ordenes" data-ir-ordenes>
                    <span class="fila21-texto"><span class="fila21-titulo">Medidas del libro</span><span class="fila21-sub">Las figuras y tablas del libro hechas con medidas, para volver a medirlas con sus aparatos.</span></span>
                    <span class="fila21-fin" aria-hidden="true">›</span>
                  </a>
                </li>
                <li>
                  <a class="fila21" href="#/banco/circuito" data-ir-circuito>
                    <span class="fila21-texto"><span class="fila21-titulo">Del esquema a la medida</span><span class="fila21-sub">Un circuito suyo o de una práctica: simularlo, montarlo, medirlo y ver lo medido sobre lo simulado.</span></span>
                    <span class="fila21-fin" aria-hidden="true">›</span>
                  </a>
                </li>
                <li>
                  <a class="fila21" href="#/instrumentos/caracterizar" data-ir-caracterizar>
                    <span class="fila21-texto">
                      <span class="fila21-titulo">Caracterizar el banco</span>
                      <span class="fila21-sub">Las diez prácticas del apéndice M.{estadoPerfil.listo ? (nPerfil ? ` Su perfil tiene ${nPerfil} ${nPerfil === 1 ? 'resultado' : 'resultados'}.` : ' Su perfil todavía está vacío.') : ''}</span>
                    </span>
                    <span class="fila21-fin" aria-hidden="true">›</span>
                  </a>
                </li>
                <li>
                  <a class="fila21" href="#/instrumentos/libre" data-ir-libre>
                    <span class="fila21-texto"><span class="fila21-titulo">Banco virtual</span><span class="fila21-sub">El Brymen y el FNIRSI simulados sobre cualquier circuito del simulador.</span></span>
                    <span class="fila21-fin" aria-hidden="true">›</span>
                  </a>
                </li>
              </ul>
            </section>

            <section class="seccion21" aria-labelledby="bn-cuaderno">
              <h2 class="etiqueta21" id="bn-cuaderno">Último en el cuaderno</h2>
              {#if ultimas.length}
                <ul class="filas21" data-ultimas-cuaderno>
                  {#each ultimas as u (u.id)}
                    <li class="fila21">
                      <span class="fila21-texto"><span class="fila21-titulo">{u.titulo}</span><span class="fila21-sub">{fechaLarga(u.fecha)} · {NOMBRE_ORIGEN[u.origen]}</span></span>
                    </li>
                  {/each}
                </ul>
              {:else}
                <p class="nota21">Todavía no hay nada anotado.</p>
              {/if}
              <a class="boton" href="#/instrumentos/cuaderno" data-ir-cuaderno>Abrir el cuaderno</a>
            </section>

            <!-- 4.1 (app41, point 5): «¿Qué pieza es?», what a part is from two channels of the FNIRSI -->
            <section class="seccion21" aria-labelledby="bn-pieza" data-banco-pieza>
              <h2 class="etiqueta21" id="bn-pieza">¿Qué pieza es?</h2>
              <details class="plegable-inventario">
                <summary>Identificar una pieza con el generador y los dos canales del FNIRSI</summary>
                {#await import('../banco30/QuePieza.svelte') then Q}<Q.default />{/await}
              </details>
            </section>

            <!-- 4.0 (app40b): the learner's component inventory, which the design cards of the classes choose from -->
            <section class="seccion21" aria-labelledby="bn-inventario" data-banco-inventario>
              <h2 class="etiqueta21" id="bn-inventario">Su inventario de componentes</h2>
              <details class="plegable-inventario">
                <summary>Lo que tiene en su banco (lo usan los diseños de las clases)</summary>
                {#await import('../clases40/widgets/partes/Inventario.svelte') then I}<I.default />{/await}
              </details>
            </section>

            <section class="seccion21" aria-labelledby="bn-aprender">
              <h2 class="etiqueta21" id="bn-aprender">¿Primera vez con un aparato?</h2>
              <p class="nota21">
                Las lecciones de cada aparato están en Aprender:
                <a href="#/leccion/brymen/brymen-primer-contacto">{tituloParte('brymen', 'Aprenda a usar el Brymen BM869s')}</a> y
                <a href="#/leccion/fnirsi/fnirsi-primer-contacto">{tituloParte('fnirsi', 'Aprenda a usar el FNIRSI 2C53T')}</a>, dentro del curso
                <a href="#/cursos/taller">«Taller e instrumentos»</a>.
              </p>
            </section>
          </div>
        </div>
      </div>
      <PantallaBanco {abierta} alCerrar={cerrarPantalla} />
    {/if}
  </div>
{/if}

<style>
  .plegable-inventario summary {
    cursor: pointer;
    min-height: 48px;
    display: flex;
    align-items: center;
    font-size: 15px;
  }
  .banco {
    font-family: var(--sans);
  }
  .seccion21 > .boton {
    align-self: flex-start;
  }
  .rejilla {
    display: grid;
    grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
    gap: var(--e21-6);
    align-items: start;
  }
  .col {
    gap: var(--e21-4);
  }
  @media (max-width: 1023px) {
    .rejilla {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
