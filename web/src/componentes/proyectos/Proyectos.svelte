<script lang="ts">
  // «Proyectos KiCad»: the boards of the four KiCad projects of the book (printed chapters 48-51) in linked
  // views — 3D, flat 2D, schematic, simulation and checks — sharing one selection (a part, a pad or a net).
  // Route: #/proyectos[/<placa>/<vista>[/<seleccion>]] (estado.ts).
  import Recuperable from '../fallos/Recuperable.svelte';
  import { untrack } from 'svelte';
  import { app } from '../../lib/estado.svelte';
  import { ruta, prepararSalto } from '../../lib/ruta.svelte';
  import type { CapaHoja } from '../consolas/datos';
  import { decodificar as decodificarHoja, type Dibujo } from '../consolas/esquema/dibujo';
  import ErrorCarga from '../ErrorCarga.svelte';
  import { cargarCapaEsquema, cargarDibujoEsquema, cargarIndice, cargarPlaca, mm, type DatosPlaca, type IndiceProyectos } from './datos';
  import { enlace, leerAncla, VISTAS, type Seleccion, type Vista } from './estado';
  import { construirGeometria, type Geometria, type Impacto2D, type Lado } from './geometria';
  import type { Aspecto, CapasVisibles } from './pintar';
  import { deHuella, dePad, deRed, resolver } from './seleccion';
  import Ficha from './Ficha.svelte';
  import Placa2D from './Placa2D.svelte';
  import EsquemaPlaca from './EsquemaPlaca.svelte';
  import Simulacion from './Simulacion.svelte';
  import Comprobaciones from './Comprobaciones.svelte';
  import { opciones3d } from './opciones3d.svelte';
  // 3.0 (point 6): the projects by stages (1.1) are part of this page
  import { proyectoDe } from '../../lib/proyectos11/etapas';
  import { cargarProyectos, estadoProyectos, etapaPendiente, etapasHechas } from '../../lib/proyectos11/estado.svelte';
  import { soporteWebGL2 } from '../tres/motor/soporte';

  const actual = $derived(leerAncla(ruta.ancla));
  let indice = $state.raw<IndiceProyectos | null>(null);
  let datos = $state.raw<DatosPlaca | null>(null);
  let geo = $state.raw<Geometria | null>(null);
  let esquema = $state.raw<{ dibujo: Dibujo; capa: CapaHoja } | null>(null);
  let error = $state('');
  let sel = $state<Seleccion | null>(null);
  let enfocar = $state(0);
  const oscuro = $derived(app.tema === 'oscuro');

  // options of the 2D view, kept while switching views
  let lado: Lado = $state('F');
  let aspecto: Aspecto = $state('real');
  let visibles: CapasVisibles = $state({ F: true, B: true, mascara: true, serigrafia: true, fab: false, areas: true });
  let tensiones = $state(false);

  const res = $derived(datos ? resolver(datos, sel) : { huella: null, red: null, pad: null });
  const proyecto = $derived(indice && datos ? indice.proyectos.find((p) => p.id === datos!.proyecto) ?? null : null);
  // WebGL2 or the 2D fallback (tests force it off with window.__epaSinWebGL)
  const webgl = soporteWebGL2();

  // 0.12: the 3D view's code (three.js, about 900 kB) is fetched together with the board's data instead of after it
  // (on a slow network the two downloads were one after the other)
  $effect(() => {
    if (webgl && actual.placa && actual.vista === '3d') import('./Vista3D.svelte').catch(() => {});
  });

  /** «Reintentar» after a failed load: the index, the board and its schematic again. */
  let intento = $state(0);
  let errorEsquema = $state<unknown>(null);

  $effect(() => {
    void intento;
    void cargarProyectos().catch(() => undefined);
    cargarIndice()
      .then((i) => (indice = i))
      .catch((e: unknown) => (error = e instanceof Error ? e.message : String(e)));
  });

  // the route sets the selection (and frames it); selections inside a view only replace the URL
  $effect(() => {
    void ruta.n;
    const s = actual.sel;
    untrack(() => {
      sel = s;
      if (s) enfocar++;
    });
  });

  $effect(() => {
    const id = actual.placa;
    if (!id) return;
    void intento;
    let vivo = true;
    error = '';
    untrack(() => {
      if (datos?.id !== id) {
        datos = null;
        geo = null;
        esquema = null;
      }
    });
    cargarPlaca(id)
      .then((d) => {
        if (!vivo) return;
        geo = construirGeometria(d);
        datos = d;
      })
      .catch((e: unknown) => {
        if (vivo) error = e instanceof Error ? e.message : String(e);
      });
    return () => {
      vivo = false;
    };
  });

  // the schematic (also used for the symbol thumbnails), fetched once the board is up
  $effect(() => {
    const d = datos;
    if (!d) return;
    void intento;
    let vivo = true;
    errorEsquema = null;
    Promise.all([cargarDibujoEsquema(d), cargarCapaEsquema(d)])
      .then(([b, c]) => {
        if (vivo && datos?.id === d.id) esquema = { dibujo: decodificarHoja(b), capa: c };
      })
      .catch((e: unknown) => {
        if (vivo) errorEsquema = e;
      });
    return () => {
      vivo = false;
    };
  });

  function elegir(s: Seleccion | null, enfoca = true): void {
    sel = s;
    if (enfoca && s) enfocar++;
    if (datos) history.replaceState(history.state, '', enlace(datos.id, actual.vista, s));
  }

  function irA(v: Vista, s: Seleccion | null): void {
    if (datos) location.hash = enlace(datos.id, v, s);
  }

  function tocado2D(i: Impacto2D | null): void {
    if (!datos) return;
    if (!i) return elegir(null, false);
    if (i.tipo === 'pad') return elegir(dePad(datos, i.pad), false);
    if (i.tipo === 'huella') return elegir(deHuella(datos, i.huella), false);
    if (i.red >= 0) return elegir(deRed(datos, i.red), false);
    elegir(null, false);
  }

  const grupos = $derived(indice?.proyectos ?? []);
  const CORTOS: Record<string, string> = {
    estacion_iot: 'Estación IoT',
    fuente_laboratorio: 'Fuente de laboratorio',
    'hifi-potencia': 'Hi-Fi · potencia',
    'hifi-preamplificador': 'Hi-Fi · preamplificador',
    'hifi-fuente': 'Hi-Fi · fuente',
    'hifi-proteccion': 'Hi-Fi · protección',
    sdr: 'Receptor SDR',
  };
</script>

<svelte:head><title>Proyectos KiCad · Electrónica Práctica Avanzada</title></svelte:head>

<div class="proyectos" class:con-placa={!!actual.placa}>
  <header>
    <div class="titulo">
      <h1>{actual.placa ? 'Proyectos KiCad' : 'Proyectos'}</h1>
      <p class:oculto={!!actual.placa}>
        Los cuatro proyectos detallados del libro, por etapas en el editor y con sus placas en 3D y en 2D (su esquema, sus redes y sus comprobaciones); el
        Kit FM7303 y las placas de las consolas.
      </p>
    </div>
    {#if indice}
      <nav class="placas" aria-label="Placa">
        {#each grupos as p (p.id)}
          {#each p.placas as pl (pl.id)}
            <a href={enlace(pl.id, actual.placa ? actual.vista : webgl ? '3d' : 'placa')} aria-current={actual.placa === pl.id ? 'page' : undefined} style:--c={`#${p.color}`} title={`${p.titulo} · ${pl.titulo} (capítulo ${p.capitulo})`}>
              <small>{p.capitulo}</small>{CORTOS[pl.id] ?? pl.titulo}
            </a>
          {/each}
        {/each}
      </nav>
    {/if}
  </header>

  {#if error}
    <ErrorCarga titulo="No se pudieron cargar los datos de los proyectos." {error} reintentar={() => ((error = ''), intento++)} />
  {:else if !actual.placa}
    {#if indice}
      <div class="portada">
        {#each indice.proyectos as p (p.id)}
          <article style:--c={`#${p.color}`}>
            <p class="cap">Capítulo {p.capitulo} · {p.capitulo_titulo.replace(/^Proyecto Detallado [IV]+: /, '')}</p>
            <h2>{p.titulo}</h2>
            <p>{p.resumen}</p>
            <ul>
              {#each p.placas as pl (pl.id)}
                <li>
                  <a href={enlace(pl.id, webgl ? '3d' : 'placa')}>
                    <strong>{p.placas.length > 1 ? pl.titulo : 'Abrir la placa'}</strong>
                    <span>{String(pl.ancho).replace('.', ',')} × {String(pl.alto).replace('.', ',')} mm · {pl.componentes} componentes · {pl.redes} redes{pl.tensiones ? ` · ${pl.tensiones} tensiones` : ''}</span>
                  </a>
                </li>
              {/each}
            </ul>
            {#if proyectoDe(p.parte)}
              {@const e = proyectoDe(p.parte)!}
              {@const hechas = etapasHechas(e.parte)}
              {@const pendiente = etapaPendiente(e.parte)}
              <!-- 3.0 (point 6): the same project built stage by stage in the editor (#/etapas/<parte>, 1.1) -->
              <p class="etapas" data-etapas-proyecto={e.parte}>
                <a href={`#/etapas/${e.parte}/${pendiente || 1}`}>{hechas === 0 ? 'Montarlo por etapas' : pendiente ? `Seguir por la etapa ${pendiente}` : 'Repasar las etapas'}</a>
                <span>{estadoProyectos.listo ? `${hechas} de ${e.etapas.length} etapas` : `${e.etapas.length} etapas`} · <a href={`#/etapas/${e.parte}`}>las etapas</a></span>
              </p>
            {/if}
            {#if app.refs[p.figura]}
              <a class="libro" href={`#/${p.parte}/${p.figura}`} onclick={() => prepararSalto({ texto: 'Volver a los proyectos' })}>Figura {app.refs[p.figura]!.num} en el libro</a>
            {/if}
          </article>
        {/each}
      </div>
      <!-- 3.0 (point 6): «Montar › Proyectos» also gathers the FM7303 kit and the consoles' boards -->
      <section class="otros" aria-labelledby="pr-otros">
        <h2 class="etiqueta21" id="pr-otros">Más placas</h2>
        <ul class="filas21">
          <li>
            <a class="fila21" href="#/fm7303" data-ir-fm7303>
              <span class="fila21-texto"><span class="fila21-titulo">Kit FM7303</span><span class="fila21-sub">El receptor de FM del capítulo 15: esquema vivo, señal, alineación y averías.</span></span>
              <span class="fila21-fin" aria-hidden="true">›</span>
            </a>
          </li>
          <li>
            <a class="fila21" href="#/consolas" data-ir-consolas>
              <span class="fila21-texto"><span class="fila21-titulo">Consolas</span><span class="fila21-sub">Las placas base de once consolas: foto interactiva, arquitectura y esquema real.</span></span>
              <span class="fila21-fin" aria-hidden="true">›</span>
            </a>
          </li>
        </ul>
      </section>
    {:else}
      <div class="cargando">Cargando…</div>
    {/if}
  {:else}
    <nav class="pestanas pestanas21" aria-label="Vista">
      {#each VISTAS as v (v.id)}
        <a class="pestana21" href={datos ? enlace(datos.id, v.id, sel) : enlace(actual.placa, v.id, sel)} aria-current={actual.vista === v.id ? 'page' : undefined}>{v.titulo}</a>
      {/each}
    </nav>
    {#if !datos || !geo || datos.id !== actual.placa}
      <div class="cargando">Cargando la placa…</div>
    {:else}
      {@const d = datos}
      {@const g = geo}
      <div class="cuerpo" class:ancha={actual.vista === 'simulacion' || actual.vista === 'comprobaciones'}>
        <section class="vista" aria-label={VISTAS.find((v) => v.id === actual.vista)?.titulo}>
          {#if actual.vista === '3d'}
            {#if webgl}
              {#await import('./Vista3D.svelte')}
                <div class="cargando">Preparando la vista 3D…</div>
              {:then m}
                <!-- 1.0: a failure of the view (or a lost WebGL context) shows «Reintentar» here, not a broken page -->
                <Recuperable zona="la vista 3D de la placa" clave={d.id}>
                  {#key d.id}<m.default datos={d} geo={g} {res} {oscuro} {enfocar} opciones={opciones3d} alElegir={(s) => elegir(s, false)} />{/key}
                </Recuperable>
              {:catch e}
                <ErrorCarga titulo="No se pudo abrir la vista 3D." error={e} />
              {/await}
            {:else}
              <div class="aviso">
                <p>Este equipo no ofrece WebGL 2, así que la placa se muestra en 2D.</p>
              </div>
              <Placa2D datos={d} geo={g} {res} {oscuro} bind:lado bind:aspecto bind:visibles bind:tensiones {enfocar} alTocar={tocado2D} />
            {/if}
          {:else if actual.vista === 'placa'}
            <Placa2D datos={d} geo={g} {res} {oscuro} bind:lado bind:aspecto bind:visibles bind:tensiones {enfocar} alTocar={tocado2D} />
          {:else if actual.vista === 'esquema'}
            {#if esquema}
              <EsquemaPlaca datos={d} dibujo={esquema.dibujo} capa={esquema.capa} {res} {oscuro} {enfocar} alElegir={(s) => elegir(s, false)} />
            {:else if errorEsquema}
              <ErrorCarga titulo="No se pudo cargar el esquema." error={errorEsquema} reintentar={() => intento++} />
            {:else}
              <div class="cargando">Cargando el esquema…</div>
            {/if}
          {:else if actual.vista === 'simulacion' && proyecto}
            <Simulacion datos={d} {proyecto} elegir={(s, v) => { if (v === 'placa') tensiones = true; else opciones3d.tensiones = true; irA(v, s); }} />
          {:else if actual.vista === 'comprobaciones' && proyecto && indice}
            <Comprobaciones datos={d} {proyecto} {indice} />
          {/if}
        </section>
        {#if actual.vista !== 'simulacion' && actual.vista !== 'comprobaciones'}
          <aside class="lado">
            <Ficha datos={d} {res} vista={actual.vista} {esquema} {oscuro} {elegir} {irA} />
          </aside>
        {/if}
      </div>
      <p class="pie">
        {d.proyecto_titulo} · {d.titulo} · {mm(d.placa.ancho, 1)} × {mm(d.placa.alto, 1)} mm · <code>{d.archivo}</code>
      </p>
    {/if}
  {/if}
</div>

<style>
  .proyectos > :global(*) {
    min-width: 0;
  }
  .proyectos {
    max-width: 1600px;
    margin: 0 auto;
    padding: var(--e21-3) var(--e21-margen) var(--e21-6);
    display: grid;
    gap: var(--e21-2);
  }
  header {
    display: grid;
    gap: 8px;
  }
  /* 2.1: the system's page title and secondary text; the boards as quiet pills (no box around them) */
  .con-placa h1 {
    font-size: var(--t21-seccion);
  }
  h1 {
    margin: 0;
    color: var(--v11-tinta);
    font-family: var(--v11-titular);
    font-size: var(--t21-pagina);
    font-weight: 600;
    letter-spacing: -0.01em;
    line-height: 1.15;
  }
  .titulo p {
    margin: 4px 0 0;
    color: var(--v11-tinta-suave);
    font-size: 15px;
  }
  .placas {
    display: flex;
    gap: 4px;
    overflow-x: auto;
    scrollbar-width: thin;
  }
  .placas a {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 40px;
    padding: 0 12px;
    border-radius: 18px;
    color: var(--v11-tinta-suave);
    font-weight: 500;
    font-size: 14px;
    text-decoration: none;
    white-space: nowrap;
  }
  .placas a small {
    display: inline-grid;
    place-items: center;
    min-width: 24px;
    height: 20px;
    padding: 0 4px;
    border-radius: 6px;
    background: var(--c);
    color: #fff;
    font-size: 11px;
    font-weight: 800;
  }
  .placas a[aria-current='page'] {
    background: var(--v11-azul-tinte);
    color: var(--v11-tinta);
    font-weight: 600;
  }
  .oculto {
    display: none;
  }

  .cuerpo {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 340px;
    gap: 14px;
    align-items: start;
  }
  .cuerpo.ancha {
    grid-template-columns: minmax(0, 1fr);
  }
  .vista {
    min-width: 0;
    height: clamp(420px, calc(100dvh - 230px), 1100px);
  }
  .cuerpo.ancha .vista {
    height: auto;
  }
  .lado {
    position: sticky;
    top: 70px;
    max-height: calc(100dvh - 90px);
    overflow: auto;
    padding: 12px 14px;
    border: 1px solid var(--linea);
    border-radius: 14px;
    background: var(--superficie);
  }
  .portada {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
    gap: 14px;
  }
  .etapas {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 12px;
    margin: 0;
    font-size: 14.5px;
  }
  .etapas a {
    display: inline-flex;
    align-items: center;
    min-height: 48px;
  }
  .etapas > a {
    font-weight: 600;
  }
  .etapas span {
    color: var(--tinta-suave);
  }
  .otros {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 32px;
  }
  .portada article {
    display: grid;
    align-content: start;
    gap: 8px;
    padding: 16px;
    border: 1px solid var(--linea);
    border-top: 5px solid var(--c);
    border-radius: 14px;
    background: var(--superficie);
  }
  .portada .cap {
    margin: 0;
    color: var(--tinta-suave);
    font-size: 13px;
    font-weight: 700;
  }
  .portada h2 {
    margin: 0;
    color: var(--titulos);
    font-size: 20px;
  }
  .portada p {
    margin: 0;
    line-height: 1.45;
  }
  .portada ul {
    display: grid;
    gap: 6px;
    margin: 4px 0 0;
    padding: 0;
    list-style: none;
  }
  .portada li a {
    display: grid;
    gap: 2px;
    min-height: 48px;
    padding: 8px 12px;
    border-radius: 10px;
    background: var(--superficie-2);
    color: var(--tinta);
    text-decoration: none;
  }
  .portada li a:hover {
    outline: 2px solid var(--acento-borde);
  }
  .portada li span {
    color: var(--tinta-suave);
    font-size: 13px;
  }
  .libro {
    color: var(--acento);
    font-weight: 700;
    font-size: 14px;
  }
  .pie {
    margin: 0;
    color: var(--tinta-tenue);
    font-size: 12px;
  }
  .cargando,
  .aviso {
    padding: 24px;
    color: var(--tinta-suave);
  }
  /* «Cargando la placa…» only when the board takes a while: a quick one flashed it for a few frames (0.11 QA) */
  .cargando {
    animation: aparecer-tarde 0.2s ease 0.3s both;
  }
  @keyframes aparecer-tarde {
    from {
      opacity: 0;
    }
  }
  @media (max-width: 999px) {
    .cuerpo {
      grid-template-columns: minmax(0, 1fr);
    }
    .vista {
      height: clamp(360px, 62dvh, 900px);
    }
    .lado {
      position: static;
      max-height: none;
    }
  }
  @media (max-width: 599px) {
    .proyectos {
      padding: 16px var(--e21-margen) 32px;
    }
  }
  @media (pointer: coarse) {
    .placas a {
      min-height: 48px;
    }
  }
</style>
