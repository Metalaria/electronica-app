<script lang="ts">
  // 2.5 (point 1 of the nine, app25b): «Primer arranque del banco» (#/banco/empezar) — connect the Brymen and the
  // FNIRSI, check the link's patch and capabilities (its INFO), do practices M.6 and M.8 of appendix M to fill the bench
  // profile, and then the practices it proposes. Each step can be skipped; leaving and coming back opens it where the
  // reader was (lib/banco25b/primer-arranque.svelte.ts, synchronised). A step is marked done by what the app sees
  // (lib/banco25b/vigilar.svelte.ts): the Brymen reading, the link identified, a result of M.6 or M.8 in the profile.
  import { app } from '../../lib/estado.svelte';
  import { brymenReal } from '../../lib/brymen-real/conexion.svelte';
  import { fnirsiReal } from '../../lib/fnirsi-real/conexion.svelte';
  import { estadoPerfil } from '../../lib/banco24/perfil.svelte';
  import { fechaPerfil } from '../../lib/banco24/perfil';
  import { practicaPorId } from '../../lib/banco24/practicas';
  import BrymenReal from '../instrumentos/practicas/BrymenReal.svelte';
  import FnirsiReal from '../instrumentos/practicas/FnirsiReal.svelte';
  // 3.0 (app30a, point 1): the instruments the bench uses, chosen here too
  import ElegirAparatos from '../banco30/ElegirAparatos.svelte';
  import {
    CAPACIDADES,
    PASOS,
    TITULO_PASO,
    avance,
    avanzar,
    enlaceVisto,
    faltaParaM6M8,
    irA,
    propuestas,
    reiniciar,
    saltar,
    situacion,
    terminar,
    textoAvance,
    textoMantener,
    type EnlaceVisto,
  } from '../../lib/banco25b/primer-arranque';
  import { arranque, estadoArranque, guardarArranque } from '../../lib/banco25b/primer-arranque.svelte';
  import { vigilarArranque } from '../../lib/banco25b/vigilar.svelte';

  vigilarArranque();

  const e = $derived(estadoArranque());
  const paso = $derived(e.paso);
  const av = $derived(avance(e));
  let titulo = $state<HTMLHeadingElement | null>(null);

  function cambiar(f: (x: typeof e, ahora: number) => typeof e) {
    void guardarArranque(f(e, Date.now())).catch(() => undefined);
    // (the step's own heading takes the focus, so a screen reader hears where it is)
    queueMicrotask(() => titulo?.focus());
  }

  const SIN_PLATAFORMA =
    'Esta plataforma no puede leer sus aparatos: hace falta la aplicación instalada (Windows, macOS o Android) o un navegador de escritorio con WebHID (Chrome o Edge). Puede saltar este paso.';
  const SITUACION: Record<string, string> = { hecho: 'hecho', saltado: 'saltado', pendiente: 'pendiente' };

  // ---------------------------------------------------------------- the link

  const enlaceAhora = $derived(fnirsiReal.estado === 'conectado' && fnirsiReal.info ? enlaceVisto(fnirsiReal.info, Date.now()) : null);
  /** What the step shows: the link now, or the one seen before. */
  const enlace = $derived<EnlaceVisto | null>(enlaceAhora ?? e.enlace);
  const falta = $derived(enlace ? faltaParaM6M8(enlace) : null);
  const mantener = $derived(enlace ? textoMantener(enlace) : null);

  // ---------------------------------------------------------------- the practices of the profile

  function enPerfil(practica: string) {
    return Object.values(estadoPerfil.items).filter((x) => x.practica === practica);
  }
  const capitulo = $derived(app.indice?.partes['cap22']?.num ?? '21');
  const lista = $derived(
    propuestas({
      brymen: brymenReal.estado === 'conectado',
      fnirsi: fnirsiReal.estado === 'conectado',
      perfil: estadoPerfil.items,
      capitulo: String(capitulo),
      puedeLeer: brymenReal.disponible || fnirsiReal.disponible,
    }),
  );
</script>

<svelte:head><title>Primer arranque del banco · Electrónica Práctica Avanzada</title></svelte:head>

<div class="pa" data-primer-arranque={paso}>
  <nav class="miga" aria-label="Ruta"><a href="#/banco">Banco</a> › <span>Primer arranque</span></nav>
  <header class="cabeza21">
    <h1 class="titulo21">Primer arranque del banco</h1>
    <p class="nota21">
      Seis pasos para dejar listos sus aparatos y el perfil de su banco. Puede saltar cualquiera y dejarlo para otro momento: la aplicación recuerda por dónde
      iba, y lo sincroniza con el resto de sus datos.
    </p>
  </header>

  <ElegirAparatos titulo="Antes de empezar: ¿con qué aparatos mide?" />

  {#if !arranque.listo}
    <p class="nota21" aria-live="polite">Cargando…</p>
  {:else}
    <ol class="pasos" aria-label="Pasos">
      {#each PASOS as p, k (p)}
        {@const s = situacion(e, p)}
        <li>
          <button
            type="button"
            class="paso"
            class:actual={p === paso}
            aria-current={p === paso ? 'step' : undefined}
            onclick={() => cambiar((x, t) => irA(x, p, t))}
            data-paso={p}
            data-situacion={s}
          >
            <span class="num" class:hecho={s === 'hecho'} aria-hidden="true">{s === 'hecho' ? '✓' : k + 1}</span>
            <span class="txt">{TITULO_PASO[p]}<span class="solo-lector"> ({SITUACION[s]})</span></span>
          </button>
        </li>
      {/each}
    </ol>
    <p class="nota21" data-avance>{textoAvance(av)}.</p>

    <section class="panel" aria-labelledby="pa-paso">
      <h2 class="subtitulo21" id="pa-paso" tabindex="-1" bind:this={titulo}>{PASOS.indexOf(paso) + 1}. {TITULO_PASO[paso]}</h2>
      {#if situacion(e, paso) === 'hecho' && paso !== 'practicas'}
        <p class="aviso21 bien" role="status" data-paso-hecho>Hecho{e.hechos[paso] ? ` el ${fechaPerfil(e.hechos[paso]!)}` : ''}.</p>
      {/if}

      {#if paso === 'brymen'}
        <p>
          Enchufe el cable BU-86X al Brymen BM869s y al equipo, encienda el Brymen en cualquier función y pulse «Conectar el Brymen real». El paso queda
          hecho cuando llega su primera lectura.
        </p>
        {#if !brymenReal.disponible}<p class="aviso21" data-sin-plataforma>{SIN_PLATAFORMA}</p>{/if}
        <BrymenReal compacto sinConectar="Sin conectar." />
      {:else if paso === 'fnirsi'}
        <p>
          Encienda el FNIRSI 2C53T en el multímetro, el osciloscopio o el generador, conéctelo por USB y pulse «Conectar el FNIRSI real». Necesita el
          firmware de fábrica con el parche del enlace USB. El paso queda hecho cuando el enlace se identifica.
        </p>
        {#if !fnirsiReal.disponible}<p class="aviso21" data-sin-plataforma>{SIN_PLATAFORMA}</p>{/if}
        <FnirsiReal compacto sinConectar="Sin conectar." />
      {:else if paso === 'enlace'}
        {#if !enlace}
          <p>Conecte antes el FNIRSI (paso 2): la aplicación lee la identificación de su enlace (protocolo, parche y capacidades) al conectar.</p>
        {:else}
          <p data-enlace-origen={enlaceAhora ? 'ahora' : 'antes'}>
            {enlaceAhora ? 'Lo que dice ahora el enlace de su FNIRSI:' : `Lo que dijo el enlace de su FNIRSI el ${fechaPerfil(enlace.t)} (ahora no está conectado):`}
          </p>
          <dl class="info" data-enlace-info>
            <dt>Protocolo</dt>
            <dd>{enlace.protocolo}</dd>
            <dt>Parche</dt>
            <dd data-enlace-parche>{enlace.parche}</dd>
          </dl>
          <ul class="filas21 capacidades" aria-label="Capacidades del enlace">
            {#each CAPACIDADES as c (c.id)}
              {@const si = enlace.capacidades.includes(c.id)}
              <li class="fila21" data-capacidad={c.id} data-tiene={si}>
                <span class="fila21-texto"><span class="fila21-titulo">{c.nombre}</span><span class="fila21-sub">Desde el parche {c.parche}</span></span>
                <span class="fila21-fin" class:si>{si ? 'Sí' : 'No'}</span>
              </li>
            {/each}
          </ul>
          {#if falta}
            <p class="aviso21 mal" data-falta-m6m8>{falta}</p>
          {:else}
            <p class="aviso21 bien" data-falta-m6m8="no">Con este enlace puede hacer las prácticas M.6 y M.8.</p>
          {/if}
          {#if mantener}<p class="nota21" data-mantener>{mantener}</p>{/if}
        {/if}
      {:else if paso === 'm6' || paso === 'm8'}
        {@const n = paso === 'm6' ? 6 : 8}
        {@const pr = practicaPorId(n)}
        {@const hechos = enPerfil(`pracM-${n}`)}
        <p class="nota21">{pr?.ensena}</p>
        <p>{pr?.resumen}</p>
        <p>
          Al terminar la práctica, pulse «Guardar en el perfil del banco» en los resultados que quiera conservar y vuelva aquí con «Atrás». El paso queda hecho
          cuando su perfil tiene un resultado de la práctica M.{n}.
        </p>
        {#if hechos.length}
          <ul class="filas21" data-perfil-paso>
            {#each hechos as h (h.tipo + h.texto)}
              <li class="fila21"><span class="fila21-texto"><span class="fila21-titulo">{h.texto}</span><span class="fila21-sub">{fechaPerfil(h.t)}</span></span></li>
            {/each}
          </ul>
        {/if}
        {#if enlace && falta}<p class="aviso21 mal">{falta}</p>{/if}
        <a class="boton primario" href={`#/instrumentos/caracterizar/${n}`} data-abrir-practica={`M.${n}`}>Abrir la práctica M.{n}</a>
      {:else}
        <p>Con lo que la aplicación sabe ahora de su banco, le propone:</p>
        <ul class="filas21" data-propuestas>
          {#each lista as p (p.id)}
            <li>
              <a class="fila21" href={p.href} data-propuesta={p.id}>
                <span class="fila21-texto"><span class="fila21-titulo">{p.titulo}</span><span class="fila21-sub">{p.porque}</span></span>
                <span class="fila21-fin" aria-hidden="true">›</span>
              </a>
            </li>
          {/each}
        </ul>
      {/if}

      <div class="botones">
        {#if paso === 'practicas'}
          <button type="button" class="boton primario" onclick={() => cambiar(terminar)} data-terminar>{e.terminado ? 'Terminado' : 'Terminar'}</button>
        {:else}
          <button type="button" class={situacion(e, paso) === 'hecho' ? 'boton primario' : 'boton'} onclick={() => cambiar(avanzar)} data-siguiente>Siguiente</button>
          {#if situacion(e, paso) !== 'hecho'}<button type="button" class="boton fantasma" onclick={() => cambiar(saltar)} data-saltar>Saltar este paso</button>{/if}
        {/if}
        <a class="boton fantasma" href="#/banco" data-mas-tarde>Dejarlo para más tarde</a>
      </div>
    </section>

    {#if av.hechos || av.saltados}
      <p class="nota21"><button type="button" class="boton fantasma pequeno" onclick={() => cambiar(reiniciar)} data-reiniciar>Empezar de nuevo</button></p>
    {/if}
  {/if}
</div>

<style>
  .pa {
    display: flex;
    flex-direction: column;
    gap: 24px;
    max-width: 860px;
  }
  .miga {
    color: var(--tinta-suave);
    font-size: 15px;
  }
  .pasos {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .paso {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    min-height: 48px;
    padding: 8px 12px;
    border: 1px solid var(--linea);
    border-radius: 12px;
    background: none;
    color: var(--tinta);
    font: inherit;
    font-size: 15px;
    text-align: left;
    cursor: pointer;
  }
  .paso.actual {
    border-color: var(--a21);
    background: var(--a21-tinte);
    font-weight: 600;
  }
  .paso:focus-visible {
    outline: 3px solid var(--v11-foco);
    outline-offset: 2px;
  }
  .num {
    display: inline-grid;
    flex: none;
    place-items: center;
    width: 28px;
    height: 28px;
    border: 1px solid var(--linea);
    border-radius: 50%;
    font-weight: 700;
  }
  .num.hecho {
    border-color: var(--bien);
    background: var(--bien-tinte);
    color: var(--bien-texto);
  }
  .panel {
    display: flex;
    flex-direction: column;
    gap: 16px;
    min-width: 0;
  }
  .panel p {
    margin: 0;
    line-height: 1.5;
  }
  .panel h2:focus {
    outline: none;
  }
  .panel h2:focus-visible {
    outline: 3px solid var(--v11-foco);
    outline-offset: 2px;
  }
  .info {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 4px 16px;
    margin: 0;
  }
  .info dt {
    color: var(--tinta-suave);
  }
  .info dd {
    margin: 0;
    font-weight: 600;
  }
  .capacidades .fila21-fin {
    color: var(--tinta-suave);
    font-weight: 600;
  }
  .capacidades .fila21-fin.si {
    color: var(--bien-texto);
  }
  .botones {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .botones .boton,
  .panel > .boton {
    align-self: flex-start;
  }
</style>
