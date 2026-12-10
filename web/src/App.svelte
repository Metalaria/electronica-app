<script lang="ts">
  import ErrorCarga from './componentes/ErrorCarga.svelte';
  import { onMount, untrack } from 'svelte';
  import { app } from './lib/estado.svelte';
  import { ruta, iniciarRuta } from './lib/ruta.svelte';
  import { usuario, cargarUsuario, volcar } from './lib/usuario.svelte';
  import { iniciar } from './lib/datos';
  import { cargarRefsSpice } from './simulador/datos.svelte';
  import { acentos, type TemaEfectivo } from './lib/color';
  import { abrirBuscador, cerrarLateral } from './lib/acciones';
  import Lateral from './componentes/Lateral.svelte';
  import Carril from './componentes/Carril.svelte';
  import Pestanas from './componentes/Pestanas.svelte';
  import { indiceOculto, recordarRuta } from './lib/navegacion.svelte';
  import { usaBanco } from './lib/navegacion30';
  import { esAula } from './lib/clases40/ruta';
  import Barra from './componentes/Barra.svelte';
  import Lector from './componentes/Lector.svelte';
  import Glosario from './componentes/Glosario.svelte';
  import Marcadores from './componentes/Marcadores.svelte';
  import Busqueda from './componentes/Busqueda.svelte';
  import VisorFigura from './componentes/VisorFigura.svelte';
  import Arranque from './componentes/sincronizacion/Arranque.svelte';
  import ArranqueProgreso from './componentes/progreso/ArranqueProgreso.svelte';
  import Recuperable from './componentes/fallos/Recuperable.svelte';
  import AvisoFallo from './componentes/fallos/AvisoFallo.svelte';
  import { capaProtoboard } from './lib/protoboard.svelte';
  import { enfocarContenido, focoTrasRuta } from './lib/foco-ruta';
  import { iniciarEnlaces } from './lib/enlaces-app';
  import { iniciarUso } from './lib/uso-local.svelte';
  import { novedades, comprobarNovedades } from './lib/novedades21.svelte';
  import { vigilarVentana } from './lib/ventana';
  import { vigilarEscalaTexto } from './lib/escala-texto';
  import Novedades21 from './componentes/Novedades21.svelte';
  import CapaRecorridos from './componentes/recorridos/CapaRecorridos.svelte';

  let oscuroSistema = $state(false);
  // 4.0: the audience's screen of a projected class (#/clases/<curso>/proyeccion/aula) has no rail, bar nor header
  const aula = $derived(esAula(ruta.vista, ruta.ancla));

  // Effective theme.
  const tema: TemaEfectivo = $derived(
    usuario.prefs.tema === 'auto' ? (oscuroSistema ? 'oscuro' : 'claro') : usuario.prefs.tema,
  );

  // Accent colour: the part on screen, the glossary's, or the book's navy.
  const color = $derived.by(() => {
    if (ruta.vista === 'parte' || ruta.vista === 'glosario' || ruta.vista === 'leccion') return app.indice?.partes[ruta.parte]?.color ?? app.color;
    return '1A3A5C';
  });

  $effect(() => {
    app.tema = tema;
    const raiz = document.documentElement;
    raiz.dataset.tema = tema;
    const vars = acentos(color, tema);
    for (const [k, v] of Object.entries(vars)) raiz.style.setProperty(k, v);
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute('content', tema === 'oscuro' ? '#161a20' : tema === 'sepia' ? '#f8f1e3' : '#ffffff');
  });

  $effect(() => {
    document.documentElement.style.setProperty('--tam', `${usuario.prefs.tam}px`);
  });

  // Room taken by the navigation: the rail and the index panel on the left (desktop), the tab bar at the
  // bottom (phone). Fixed elements centre themselves with --ancho-lateral and clear the tabs with --hueco-inferior.
  $effect(() => {
    const raiz = document.documentElement.style;
    // 2.2: by Material window size class — compact: no rail (bottom bar); medium: the rail alone (the index is a
    // drawer); expanded: the rail and, while reading, the index panel
    // (edge to edge: the rail also covers the left safe area — a display cutout or the 3-button bar in landscape)
    const izquierda = app.compacta
      ? '0px'
      : app.cajon || indiceOculto()
        ? 'calc(var(--ancho-carril) + env(safe-area-inset-left))'
        : 'calc(var(--ancho-carril) + env(safe-area-inset-left) + var(--ancho-panel))';
    raiz.setProperty('--ancho-lateral', izquierda);
    // 2.2: the Material rail is 80 dp in a medium window (tablet portrait), 88 px as in 2.1 on a wide one
    raiz.setProperty('--ancho-carril', app.ventana === 'media' ? '80px' : '88px');
    // 2.1: the header is 64 px (the group's tabs on its edge, or the phone's title bar), 56 px for the reading bar
    raiz.setProperty('--alto-barra', ruta.vista === 'parte' ? '56px' : '64px');
    // 2.2: the Material navigation bar, 80 dp
    // (12 sp labels that grow at most 1.3× with the system's text size: 64 + their line, 80 at 100 %)
    raiz.setProperty('--alto-pestanas', app.compacta ? 'calc(64px + 16px * min(var(--escala-texto, 1), 1.3))' : '0px');
    // 0.9: a lesson («Estudiar por pasos») is full screen: no rail, index panel or tab bar
    if (ruta.vista === 'leccion') {
      raiz.setProperty('--ancho-lateral', '0px');
      raiz.setProperty('--alto-pestanas', '0px');
    }
  });

  // 1.0 accessibility: after a route change the focus goes to the new page's heading (lib/foco-ruta.ts), so a
  // screen reader announces it and Tab starts from the top of the page. Not on the first load, nor when only the
  // history entry was read again for the same route.
  let rutaAnterior: string | null = null;
  $effect(() => {
    void ruta.n;
    const clave = `${ruta.vista}|${ruta.parte}|${ruta.ancla}|${ruta.sim}`;
    untrack(() => {
      const primera = rutaAnterior === null;
      const igual = clave === rutaAnterior;
      rutaAnterior = clave;
      if (primera || igual) return;
      focoTrasRuta(ruta.vista === 'parte' || ruta.vista === 'glosario' ? ruta.ancla || null : null);
    });
  });

  // 2.1: each group remembers where it was left (this session), so its rail entry returns there
  $effect(() => {
    void ruta.n;
    void ruta.vista;
    void ruta.parte;
    untrack(recordarRuta);
  });

  function saltar(ev: MouseEvent) {
    // the hash is the router's: the link only moves the focus
    ev.preventDefault();
    enfocarContenido();
  }

  // No page scroll under an overlay.
  $effect(() => {
    const bloquear = app.buscador || !!app.figura || (app.cajon && app.lateral) || (app.hojaBanco && app.compacta);
    document.documentElement.classList.toggle('bloqueado', bloquear);
  });

  // Leaving the drawer's window sizes closes the drawer.
  $effect(() => {
    if (!app.cajon && app.lateral) cerrarLateral();
  });

  function teclas(ev: KeyboardEvent) {
    const mod = ev.ctrlKey || ev.metaKey;
    if (mod && ev.key.toLowerCase() === 'k') {
      ev.preventDefault();
      abrirBuscador();
      return;
    }
    const enCampo = (ev.target as HTMLElement | null)?.closest?.('input, textarea, [contenteditable="true"]');
    if (!enCampo && !mod && !ev.altKey && ev.key === '/') {
      ev.preventDefault();
      abrirBuscador();
    }
  }

  onMount(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    oscuroSistema = mq.matches;
    const cambioTema = (e: MediaQueryListEvent) => (oscuroSistema = e.matches);
    mq.addEventListener('change', cambioTema);

    const mqMovil = window.matchMedia('(max-width: 1023px)');
    app.movil = mqMovil.matches;
    const cambioMovil = (e: MediaQueryListEvent) => (app.movil = e.matches);
    mqMovil.addEventListener('change', cambioMovil);
    // 2.2: the window size class of the shell (compact / medium / expanded)
    const dejarVentana = vigilarVentana();
    // 2.2: the system's text size, for the labels that grow at most 1.3× (lib/escala-texto.ts)
    const dejarEscala = vigilarEscalaTexto();

    const ocultar = () => {
      if (document.visibilityState === 'hidden') volcar();
    };
    document.addEventListener('visibilitychange', ocultar);
    window.addEventListener('pagehide', volcar);

    iniciarRuta();
    // 2.1: «Novedades de la 2.1» on a device an earlier version used — decided before the modules write their stores
    void comprobarNovedades();
    // 1.1: the book's QR links (epa://leccion/…) given by the native shell — at start and while the app runs
    void iniciarEnlaces();
    // 2.3: «Uso de la app», the per-device counters (lib/uso-local.svelte.ts; never leave the device)
    iniciarUso();
    // Opening on the start page: fetch its chunk while the index loads.
    if (ruta.vista === 'inicio') void import('./componentes/Inicio.svelte');
    Promise.all([iniciar(), cargarUsuario()])
      .then(([datos]) => {
        app.indice = datos.indice;
        app.refs = datos.refs;
        app.modo = datos.modo;
        app.cargado = true;
        // The map of «Simular» buttons, once the reader is up and idle.
        const pedir = () => void cargarRefsSpice();
        if ('requestIdleCallback' in window) window.requestIdleCallback(pedir, { timeout: 3000 });
        else setTimeout(pedir, 1200);
      })
      .catch((e: unknown) => {
        app.error = e instanceof Error ? e.message : String(e);
      });

    return () => {
      mq.removeEventListener('change', cambioTema);
      mqMovil.removeEventListener('change', cambioMovil);
      dejarVentana();
      dejarEscala();
      document.removeEventListener('visibilitychange', ocultar);
      window.removeEventListener('pagehide', volcar);
    };
  });
</script>

<svelte:window onkeydown={teclas} />

<!-- 1.0 accessibility: the first stop of Tab on every page (WCAG 2.4.1), visible only while it has the focus -->
<a class="saltar-contenido" href="#contenido" data-saltar-contenido onclick={saltar}>Saltar al contenido</a>
<div class="app" class:movil={app.movil} class:compacta={app.compacta} class:aula data-ventana={app.ventana} data-vista={ruta.vista}>
  {#if app.cargado && ruta.vista !== 'leccion' && !aula}
    {#if app.compacta}
      <Pestanas inerte={app.lateral} />
    {:else}
      <Carril />
    {/if}
    <Lateral />
  {/if}
  <!-- 2.1: while the phone's index drawer is open (a scrim over the page), the page behind it is inert: a screen reader
       or the keyboard does not wander under the drawer -->
  <div class="principal" inert={app.cajon && app.lateral}>
    {#if ruta.vista !== 'leccion' && !aula}<Barra />{/if}
    {#if app.cargado && usaBanco(ruta)}
      <!-- 3.0 (point 6): the bench strip under the header on the pages that use the instruments (its own chunk) -->
      {#await import('./componentes/banco30/FranjaBanco.svelte') then F}<F.default />{/await}
    {/if}
    <main id="contenido">
      <!-- 1.0: a page that throws while it renders shows «No se ha podido mostrar esta página» with «Reintentar»
           (componentes/fallos/Recuperable.svelte) instead of a blank page; another route tries again. -->
      <Recuperable zona="esta página" clave={`${ruta.vista}|${ruta.parte}|${ruta.vista === 'parte' ? '' : ruta.ancla}`} grande>
      {#if app.error}
        <ErrorCarga grande titulo="No se pudo abrir el libro" error={app.error} />
      {:else if !app.cargado || !usuario.listo}
        <div class="cargando" aria-live="polite"><span class="punto"></span> Abriendo el libro…</div>
      {:else if ruta.vista === 'inicio'}
        <!-- The start page (the book's map) is its own chunk: the reader's start-up does not carry it. -->
        {#await import('./componentes/Inicio.svelte') then m}
          <m.default />
        {:catch e}
          <ErrorCarga grande titulo="No se pudo abrir el inicio" error={e} />
        {/await}
      {:else if ruta.vista === 'glosario'}
        <Glosario />
      {:else if ruta.vista === 'marcadores'}
        <Marcadores />
      {:else if ruta.vista === 'simulador'}
        <!-- Loaded on demand: the reader's start-up does not include the simulator. -->
        {#await import('./componentes/simulador/Simulador.svelte')}
          <div class="cargando" aria-live="polite"><span class="punto"></span> Abriendo el simulador…</div>
        {:then m}
          <m.default />
        {:catch e}
          <ErrorCarga grande titulo="No se pudo abrir el simulador" error={e} />
        {/await}
      {:else if ruta.vista === 'proyectos'}
        <!-- The KiCad boards of the book in 3D and 2D, loaded on demand. -->
        {#await import('./componentes/proyectos/Proyectos.svelte')}
          <div class="cargando" aria-live="polite"><span class="punto"></span> Abriendo los proyectos KiCad…</div>
        {:then m}
          <m.default />
        {:catch e}
          <ErrorCarga grande titulo="No se pudieron abrir los proyectos KiCad" error={e} />
        {/await}
      {:else if ruta.vista === 'consolas'}
        <!-- NES and Neo Geo mainboards, loaded on demand. -->
        {#await import('./componentes/consolas/Consolas.svelte')}
          <div class="cargando" aria-live="polite"><span class="punto"></span> Abriendo las consolas…</div>
        {:then m}
          <m.default />
        {:catch e}
          <ErrorCarga grande titulo="No se pudieron abrir las consolas" error={e} />
        {/await}
      {:else if ruta.vista === 'fm7303'}
        <!-- The FM7303 kit of chapter 15, live: loaded on demand. -->
        {#await import('./componentes/fm7303/Kit.svelte')}
          <div class="cargando" aria-live="polite"><span class="punto"></span> Abriendo el kit FM7303…</div>
        {:then m}
          <m.default />
        {:catch e}
          <ErrorCarga grande titulo="No se pudo abrir el kit FM7303" error={e} />
        {/await}
      {:else if ruta.vista === 'instrumentos'}
        <!-- Virtual Brymen BM869s and FNIRSI 2C53T on a test bench, loaded on demand. -->
        {#await import('./componentes/instrumentos/Instrumentos.svelte')}
          <div class="cargando" aria-live="polite"><span class="punto"></span> Abriendo los instrumentos…</div>
        {:then m}
          <m.default />
        {:catch e}
          <ErrorCarga grande titulo="No se pudieron abrir los instrumentos" error={e} />
        {/await}
      {:else if ruta.vista === 'banco'}
        <!-- 2.5: «Banco», the one entry of the bench: its page, first run, full-screen view and records (componentes/banco25b). -->
        {#await import('./componentes/banco25b/PaginaBanco.svelte')}
          <div class="cargando" aria-live="polite"><span class="punto"></span> Abriendo el banco…</div>
        {:then m}
          <m.default />
        {:catch e}
          <ErrorCarga grande titulo="No se pudo abrir el banco" error={e} />
        {/await}
      {:else if ruta.vista === 'conceptos'}
        <!-- Concept animations (phasors, Fourier, aliasing, feedback…), loaded on demand. -->
        {#await import('./componentes/Conceptos.svelte')}
          <div class="cargando" aria-live="polite"><span class="punto"></span> Abriendo las animaciones…</div>
        {:then m}
          <m.default />
        {:catch e}
          <ErrorCarga grande titulo="No se pudieron abrir las animaciones" error={e} />
        {/await}
      {:else if ruta.vista === 'calculadoras'}
        <!-- Formula calculators: the catalogue (formulas.json) is fetched only here. -->
        {#await import('./componentes/calculadoras/Calculadoras.svelte')}
          <div class="cargando" aria-live="polite"><span class="punto"></span> Abriendo las calculadoras…</div>
        {:then m}
          <m.default />
        {:catch e}
          <ErrorCarga grande titulo="No se pudieron abrir las calculadoras" error={e} />
        {/await}
      {:else if ruta.vista === 'repaso'}
        <!-- Glossary flashcards and chapter quizzes, loaded on demand. -->
        {#await import('./componentes/repaso/Repaso.svelte')}
          <div class="cargando" aria-live="polite"><span class="punto"></span> Abriendo el repaso…</div>
        {:then m}
          <m.default />
        {:catch e}
          <ErrorCarga grande titulo="No se pudo abrir el repaso" error={e} />
        {/await}
      {:else if ruta.vista === 'ejercicios'}
        <!-- Exercises and problems by chapter, with the review of the failed ones: loaded on demand. -->
        {#await import('./componentes/aprender/PaginaEjercicios.svelte')}
          <div class="cargando" aria-live="polite"><span class="punto"></span> Abriendo los ejercicios…</div>
        {:then m}
          <m.default />
        {:catch e}
          <ErrorCarga grande titulo="No se pudieron abrir los ejercicios" error={e} />
        {/await}
      {:else if ruta.vista === 'diagnostico'}
        <!-- Performance diagnostic of this device (from «Ajustes»): nothing runs until «Empezar». -->
        {#await import('./componentes/diagnostico/Diagnostico.svelte')}
          <div class="cargando" aria-live="polite"><span class="punto"></span> Abriendo el diagnóstico…</div>
        {:then m}
          <m.default />
        {:catch e}
          <ErrorCarga grande titulo="No se pudo abrir el diagnóstico" error={e} />
        {/await}
      {:else if ruta.vista === 'cursos'}
        <!-- 0.11: thematic courses, one course, or its placement test («Prueba de nivel»). -->
        {#await import('./componentes/cursos/PaginaCursos.svelte')}
          <div class="cargando" aria-live="polite"><span class="punto"></span> Abriendo los cursos…</div>
        {:then m}
          <m.default />
        {:catch e}
          <ErrorCarga grande titulo="No se pudieron abrir los cursos" error={e} />
        {/await}
      {:else if ruta.vista === 'clases'}
        <!-- 4.0: the master classes (componentes/clases40/): the list, a class map, a block, the course's diagnostic
             test, exam simulation, project, misconceptions and the projection (presenter and audience). -->
        {#await import('./componentes/clases40/PaginaClases.svelte')}
          <div class="cargando" aria-live="polite"><span class="punto"></span> Abriendo la clase…</div>
        {:then m}
          <m.default />
        {:catch e}
          <ErrorCarga grande titulo="No se pudo abrir la clase" error={e} />
        {/await}
      {:else if ruta.vista === 'progreso' && ruta.ancla === 'dominio'}
        <!-- 0.11 group B: mastery per concept, weakest first, with «Practicar esto». -->
        {#await import('./componentes/dominio/PaginaDominio.svelte')}
          <div class="cargando" aria-live="polite"><span class="punto"></span> Abriendo el dominio…</div>
        {:then m}
          <m.default />
        {:catch e}
          <ErrorCarga grande titulo="No se pudo abrir el dominio" error={e} />
        {/await}
      {:else if ruta.vista === 'progreso'}
        <!-- 0.11: level, XP, streak and achievements. -->
        {#await import('./componentes/progreso/PaginaProgreso.svelte')}
          <div class="cargando" aria-live="polite"><span class="punto"></span> Abriendo el progreso…</div>
        {:then m}
          <m.default />
        {:catch e}
          <ErrorCarga grande titulo="No se pudo abrir el progreso" error={e} />
        {/await}
      {:else if ruta.vista === 'practicar'}
        <!-- 0.11 group B: «Práctica inteligente», a session chosen for the reader (or on one chapter or section). -->
        {#await import('./componentes/practicar/SesionPractica.svelte')}
          <div class="cargando" aria-live="polite"><span class="punto"></span> Preparando la práctica…</div>
        {:then m}
          {#key ruta.ancla}
            <m.default alcance={ruta.ancla} />
          {/key}
        {:catch e}
          <ErrorCarga grande titulo="No se pudo abrir la práctica" error={e} />
        {/await}
      {:else if ruta.vista === 'etapas'}
        <!-- 1.1: the four detailed projects built stage by stage in the editor, each stage checked by simulation. -->
        {#await import('./componentes/proyectos11/PaginaEtapas.svelte')}
          <div class="cargando" aria-live="polite"><span class="punto"></span> Abriendo los proyectos por etapas…</div>
        {:then m}
          <m.default ancla={ruta.ancla} />
        {:catch e}
          <ErrorCarga grande titulo="No se pudieron abrir los proyectos por etapas" error={e} />
        {/await}
      {:else if ruta.vista === 'problema'}
        <!-- 0.11 group B: the problem of the day (or yesterday's, with its solution). -->
        {#await import('./componentes/problema/PaginaProblema.svelte')}
          <div class="cargando" aria-live="polite"><span class="punto"></span> Abriendo el problema del día…</div>
        {:then m}
          {#key ruta.ancla}
            <m.default ayer={ruta.ancla === 'ayer'} />
          {/key}
        {:catch e}
          <ErrorCarga grande titulo="No se pudo abrir el problema del día" error={e} />
        {/await}
      {:else if ruta.vista === 'docente'}
        <!-- 1.0: own courses and exams with the book's exercises, taken in the app and exported to PDF. -->
        {#await import('./componentes/docente/PaginaDocente.svelte')}
          <div class="cargando" aria-live="polite"><span class="punto"></span> Abriendo el modo docente…</div>
        {:then m}
          <m.default />
        {:catch e}
          <ErrorCarga grande titulo="No se pudo abrir el modo docente" error={e} />
        {/await}
      {:else if ruta.vista === 'guia'}
        <!-- 1.0: the in-app user guide (its content is bundled with this chunk: it works offline). -->
        {#await import('./componentes/guia/PaginaGuia.svelte')}
          <div class="cargando" aria-live="polite"><span class="punto"></span> Abriendo la guía…</div>
        {:then m}
          <m.default />
        {:catch e}
          <ErrorCarga grande titulo="No se pudo abrir la guía" error={e} />
        {/await}
      {:else if ruta.vista === 'sincronizacion'}
        <!-- GitHub token, data repository, «Sincronizar ahora» and the update check. -->
        {#await import('./componentes/sincronizacion/PaginaSincronizacion.svelte')}
          <div class="cargando" aria-live="polite"><span class="punto"></span> Abriendo la sincronización…</div>
        {:then m}
          <m.default />
        {:catch e}
          <ErrorCarga grande titulo="No se pudo abrir la sincronización" error={e} />
        {/await}
      {:else if ruta.vista === 'componentes'}
        <!-- Component animations, also loaded on demand. -->
        {#await import('./componentes/Componentes.svelte')}
          <div class="cargando" aria-live="polite"><span class="punto"></span> Abriendo las animaciones…</div>
        {:then m}
          <m.default />
        {:catch e}
          <ErrorCarga grande titulo="No se pudieron abrir las animaciones" error={e} />
        {/await}
      {:else if ruta.vista === 'abrir'}
        <!-- 2.3: a label of the book's QR codes (epa://abrir/<label>), replaced by its route (componentes/enlaces). -->
        {#await import('./componentes/enlaces/AbrirEtiqueta.svelte')}
          <div class="cargando" aria-live="polite"><span class="punto"></span> Abriendo el enlace…</div>
        {:then m}
          <m.default />
        {:catch e}
          <ErrorCarga grande titulo="No se pudo abrir el enlace del libro" error={e} />
        {/await}
      {:else if ruta.vista === 'leccion'}
        <!-- 0.9 «Estudiar por pasos»: a section as a lesson, one screen per step, full screen; loaded on demand.
             1.1: the hand-authored lesson when the section has one (componentes/leccion11/ElegirLeccion.svelte). -->
        {#await import('./componentes/leccion11/ElegirLeccion.svelte')}
          <div class="cargando" aria-live="polite"><span class="punto"></span> Abriendo la lección…</div>
        {:then m}
          {#key `${ruta.parte}/${ruta.ancla.split('/')[0]}`}
            <m.default parte={ruta.parte} seccion={ruta.ancla.split('/')[0] ?? ''} />
          {/key}
        {:catch e}
          <ErrorCarga grande titulo="No se pudo abrir la lección" error={e} />
        {/await}
      {:else}
        {#key ruta.parte}
          <Lector parte={ruta.parte} />
        {/key}
      {/if}
      </Recuperable>
    </main>
  </div>
</div>

{#if app.cargado}
  <Busqueda />
{/if}
{#if app.figura}
  <VisorFigura />
{/if}
{#if app.hojaBanco}
  <!-- 3.0 (point 6): the bench sheet, from the header's chip or the strip, over any page -->
  {#await import('./componentes/banco30/HojaBanco.svelte') then H}<H.default />{/await}
{/if}
{#if capaProtoboard.fuente}
  <!-- «Ver en protoboard»: the breadboard sandbox over a schematic, its own chunk. -->
  {#await import('./componentes/protoboard/CapaProtoboard.svelte') then m}
    {#key capaProtoboard.n}
      <m.default fuente={capaProtoboard.fuente} />
    {/key}
  {/await}
{/if}
<Arranque />
{#if novedades.mostrar && app.cargado && usuario.listo}
  <Novedades21 />
{/if}
<!-- 2.2: the app tour and the tools' tutorials (componentes/recorridos, recorridos22) -->
{#if app.cargado && usuario.listo}
  <CapaRecorridos />
{/if}
<!-- 0.11: «+10 XP», new level and achievement toasts (own chunk, mounted on the first one); daily reminder check. -->
<ArranqueProgreso />
<!-- 1.0: the notice after a failure («Ver el informe») and what feeds the local «Informe de fallos». -->
<AvisoFallo />
<style>
  .saltar-contenido {
    position: fixed;
    top: 8px;
    left: 8px;
    z-index: 1000;
    padding: 10px 16px;
    min-height: 48px;
    display: inline-flex;
    align-items: center;
    border-radius: 10px;
    background: var(--banda);
    color: #fff;
    font-family: var(--sans);
    font-weight: 600;
    text-decoration: none;
    transform: translateY(-200%);
  }
  .saltar-contenido:focus,
  .saltar-contenido:focus-visible {
    transform: none;
    outline: 3px solid var(--acento);
    outline-offset: 2px;
  }
  .app {
    min-height: 100vh;
    min-height: 100dvh;
  }
  .principal {
    margin-left: var(--ancho-lateral);
    min-width: 0;
    /* 2.2 edge to edge: nothing of the page under a cutout or the system's bar on the right (landscape) */
    padding-right: env(safe-area-inset-right);
  }
  .app.compacta .principal {
    margin-left: 0;
    padding-left: env(safe-area-inset-left);
  }
  /* a lesson is full screen (no rail): its own sides */
  .app[data-vista='leccion'] .principal,
  .app.aula .principal {
    margin-left: 0;
    padding-left: env(safe-area-inset-left);
  }
  main {
    /* its own block formatting context: a page's first margin stays inside it, so the page arriving after the loading
       notice does not move main itself (and with it everything) 28 px down (0.11 final QA, CLS 0.2 on the desktop) */
    display: flow-root;
    min-height: calc(100vh - var(--alto-barra));
    padding-bottom: var(--hueco-inferior);
  }
  .cargando {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 30vh 20px;
    color: var(--tinta-suave);
    font-family: var(--sans);
    /* shown only when loading takes a while: a quick load would flash «Abriendo…» for a few frames (0.11 QA) */
    animation: aparecer-tarde 0.2s ease 0.3s both;
  }
  @keyframes aparecer-tarde {
    from {
      opacity: 0;
    }
  }
  .punto {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--acento);
    animation: latido 1s ease-in-out infinite;
  }
  @keyframes latido {
    50% {
      opacity: 0.25;
      transform: scale(0.7);
    }
  }
</style>
