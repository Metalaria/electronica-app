<script lang="ts">
  // 3.0 (owner, 3-dic-2026, point 1: «cualquier medida del libro como una orden»): #/banco/ordenes lists the book's
  // figures and tables with measured data (libro/figuras-medidas.json, lib/banco30/figuras.ts) and runs one of their
  // recipes with the instruments the user chose (#/banco/ordenes/<id>): its plan in words, the instruments' real
  // state, the choice of instrument per measurement when the bench has both, the progress, the manual steps,
  // cancelling, and the result as a table and a chart next to the author's, with «Anotar en el cuaderno».
  import { onDestroy, onMount } from 'svelte';
  import { ruta } from '../../lib/ruta.svelte';
  import { cargarFiguras, type FigurasLeidas } from '../../lib/banco30/figuras';
  import { medidasElegibles, planificar } from '../../lib/banco30/plan';
  import { ejecutarReceta, type EjecutorReceta } from '../../lib/banco30/ejecutor';
  import { cargarEleccion, eleccionActual, teclasPermitidas, bloqueoPermitido } from '../../lib/banco30/eleccion.svelte';
  import { entradaOrden, seriesGrafica, tablaResultado, textoIdentidad, textoPaso } from '../../lib/banco30/resultado';
  import type { FiguraMedida, Instrumento, PasoPlan, ProgresoReceta, ResultadoReceta } from '../../lib/banco30/tipos';
  import { obtenerBackend } from '../../lib/libro-vivo/banco';
  import { textoHercios } from '../../lib/fnirsi-real/protocolo';
  import { anotar } from '../../lib/cuaderno/cuaderno.svelte';
  import GraficaXY from '../banco24/GraficaXY.svelte';
  import TablaDatos from '../banco24/TablaDatos.svelte';
  import DatosMedidos from '../libro-vivo/DatosMedidos.svelte';

  let leidas = $state<FigurasLeidas | null>(null);
  let listo = $state(false);
  onMount(() => {
    void cargarEleccion().catch(() => undefined);
    void cargarFiguras().then((l) => {
      leidas = l;
      listo = true;
    });
  });

  /** #/banco/ordenes/<id> */
  const id = $derived(decodeURIComponent(ruta.ancla.split('/').slice(1).join('/')));
  const eleccion = $derived(eleccionActual());
  const figuras = $derived(leidas?.figuras ?? []);
  const actual = $derived(id ? (figuras.find(([k]) => k === id) ?? null) : null);

  const REQ = (f: FiguraMedida) =>
    f.requiere.fnirsi && f.requiere.brymen ? 'el FNIRSI y el Brymen' : f.requiere.fnirsi ? 'el FNIRSI' : f.requiere.brymen ? 'el Brymen' : 'cualquiera de los dos';

  // ---------------------------------------------------------------- one recipe

  let porMedida = $state<Record<string, Instrumento>>({});
  const elegibles = $derived(actual ? medidasElegibles(actual[1].receta, eleccion) : []);
  const plan = $derived(actual ? planificar(actual[1], eleccion, porMedida) : null);
  const errores = $derived(actual && leidas ? (leidas.errores[actual[0]] ?? []) : []);

  let ejecutor = $state<EjecutorReceta | null>(null);
  let progreso = $state<ProgresoReceta | null>(null);
  let resultado = $state<ResultadoReceta | null>(null);
  let error = $state('');
  let manual = $state<{ texto: string; anotar?: { a: string; magnitud: string; unidad: string }; resolver: (v: { valor?: number }) => void } | null>(null);
  let valorManual = $state('');
  let errorManual = $state('');
  let anotado = $state('');
  let anotando = $state(false);
  const midiendo = $derived(!!ejecutor && !resultado);

  // a new recipe on screen starts clean
  let visto = '';
  $effect(() => {
    if (id !== visto) {
      visto = id;
      ejecutor?.cancelar();
      ejecutor = null;
      progreso = null;
      resultado = null;
      error = '';
      anotado = '';
      porMedida = {};
      manual = null;
    }
  });

  async function medir() {
    if (!actual) return;
    const [, f] = actual;
    error = '';
    anotado = '';
    resultado = null;
    try {
      const backend = await obtenerBackend();
      const r = ejecutarReceta(f, {
        backend,
        eleccion,
        porMedida: { ...porMedida },
        // (3.1: the user's word on the FNIRSI's key orders, «Banco»: asked again before every key, so turning it off in
        // the middle of a run stops them; no while the stored word is not read yet)
        permitirTeclas: teclasPermitidas,
        // (4.1: the user's word on the keyboard's lock, «Banco»: off by default)
        bloquearTeclado: bloqueoPermitido,
        interfaz: {
          manual: (p) =>
            new Promise((resolver) => {
              valorManual = '';
              errorManual = '';
              manual = { texto: p.texto, ...(p.anotar ? { anotar: p.anotar } : {}), resolver };
            }),
        },
        alProgreso: (p) => (progreso = p),
      });
      ejecutor = r.ejecutor;
      const fin = await r.resultado;
      manual = null;
      resultado = fin;
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
      ejecutor = null;
    }
  }

  function hecho() {
    const m = manual;
    if (!m) return;
    if (m.anotar) {
      const t = valorManual.trim();
      const v = Number(t.replace(/\s/g, '').replace('−', '-').replace(',', '.'));
      if (t && !Number.isFinite(v)) {
        errorManual = 'Escriba el número que marca su aparato (con coma o punto decimal), o déjelo vacío si no tiene lectura.';
        return;
      }
      manual = null;
      m.resolver(t ? { valor: v } : {});
    } else {
      manual = null;
      m.resolver({});
    }
  }

  function otraVez() {
    ejecutor = null;
    progreso = null;
    resultado = null;
    anotado = '';
  }

  async function alCuaderno() {
    if (!actual || !resultado) return;
    anotando = true;
    try {
      await anotar(entradaOrden(actual[0], actual[1], resultado));
      anotado = 'Anotado en el cuaderno de banco.';
    } catch (e) {
      anotado = `No se ha podido anotar: ${e instanceof Error ? e.message : String(e)}`;
    } finally {
      anotando = false;
    }
  }

  onDestroy(() => ejecutor?.cancelar());

  const tabla = $derived(resultado && actual ? tablaResultado(resultado, actual[1].ejes.x.unidad) : null);
  const series = $derived(actual ? seriesGrafica(resultado, actual[1]) : []);
  /** The book's label of a figure (`<fig-M.4>` → `fig-M.4`). */
  const etiquetaLibro = (x: FiguraMedida) => x.etiqueta.replace(/^<|>$/g, '');
</script>

<svelte:head><title>{actual ? `${actual[1].titulo} · ` : ''}Medidas · Electrónica Práctica Avanzada</title></svelte:head>

{#snippet pasos(lista: PasoPlan[])}
  <ol class="pasos">
    {#each lista as pp, k (k)}
      <li class:omitido={!!pp.omitido} class:amano={!!pp.manual} data-paso-plan={pp.paso.accion}>
        {textoPaso(pp)}
        {#if pp.interiores?.length}{@render pasos(pp.interiores)}{/if}
      </li>
    {/each}
  </ol>
{/snippet}

<div class="secciones21 ordenes" data-ordenes={actual ? actual[0] : 'lista'}>
  {#if actual}<nav class="miga" aria-label="Ruta"><a href="#/banco/ordenes">Medidas</a> › <span>{actual[1].titulo}</span></nav>{/if}

  {#if !actual}
    <header class="cabeza21">
      <h1 class="titulo21">Medidas</h1>
      <p class="nota21">
        Lo que puede medir con su banco: un circuito suyo, o las figuras y tablas del libro hechas con medidas, cada una con la receta para volver a medirla.
        La aplicación solo escribe en el FNIRSI la tabla del generador y su frecuencia; la amplitud, la pone usted en el aparato.
      </p>
    </header>
    <ul class="filas21" data-medidas-circuito>
      <li>
        <a class="fila21" href="#/banco/circuito" data-ir-circuito>
          <span class="fila21-texto"><span class="fila21-titulo">Del esquema a la medida</span><span class="fila21-sub">Un circuito del editor o de una práctica: simularlo, montarlo, medirlo con sus aparatos y ver lo medido sobre lo simulado.</span></span>
          <span class="fila21-fin" aria-hidden="true">›</span>
        </a>
      </li>
    </ul>
    <h2 class="etiqueta21">Las medidas del libro</h2>
    {#if !listo}
      <p class="nota21" aria-live="polite">Leyendo las figuras…</p>
    {:else if id && !actual}
      <p class="nota21" data-orden-desconocida>No hay ninguna figura «{id}» en esta versión del contenido.</p>
    {/if}
    {#if listo && !figuras.length}
      <p class="nota21" data-sin-ordenes>Esta versión del contenido no tiene todavía figuras del libro con medidas que volver a hacer.</p>
    {:else}
      <ul class="filas21" data-lista-ordenes>
        {#each figuras as [k, f] (k)}
          {@const p = planificar(f, eleccion)}
          <li>
            <a class="fila21" href={`#/banco/ordenes/${encodeURIComponent(k)}`} data-orden={k} data-realizable={p.realizable}>
              <span class="fila21-texto">
                <span class="fila21-titulo">{f.titulo}</span>
                <span class="fila21-sub">
                  {f.seccion}. Necesita {REQ(f)}.
                  {#if !p.realizable}<strong>{f.receta ? p.motivo : 'No se vuelve a medir con la aplicación.'}</strong>{:else}{p.total} pasos.{/if}
                </span>
              </span>
              <span class="fila21-fin" aria-hidden="true">›</span>
            </a>
          </li>
        {/each}
      </ul>
      {#if leidas?.descartadas.length}
        <p class="nota21">Figuras del fichero que la aplicación no puede leer: {leidas.descartadas.map((d) => `${d.id} (${d.motivo})`).join('; ')}.</p>
      {/if}
    {/if}
  {:else}
    {@const f = actual[1]}
    <header class="cabeza21">
      <h1 class="titulo21">{f.titulo}</h1>
      <p class="nota21">
        {f.seccion}{f.practica ? ` · ${f.practica}` : ''}. Datos del autor: {f.fuente} ({f.fecha}).
        <a href={`#/abrir/${etiquetaLibro(f)}`} data-ver-en-libro>Verla en el libro</a>
      </p>
    </header>
    <!-- 3.0 (point 6): the author's data with the reader's run over them (the living book's block, the same as under the
         figure in the reader, which now leads here to measure again) -->
    <DatosMedidos label={etiquetaLibro(f)} tipo={etiquetaLibro(f).startsWith('tab-') ? 'tabla' : 'figura'} {resultado} enOrden />

    <!-- (3.0, point 6: the instruments' state, Conectar included, is the bench strip and its sheet) -->

    {#if plan && !plan.realizable}
      <p class="aviso" data-no-realizable>{plan.motivo}</p>
      {#if errores.length}<ul class="cambios">{#each errores as e, i (i)}<li>{e}</li>{/each}</ul>{/if}
    {:else if plan}
      <section class="seccion21" aria-labelledby="or-plan">
        <h2 class="subtitulo21" id="or-plan">Lo que va a hacer</h2>
        {#if plan.cambios.length}<ul class="cambios" data-cambios-plan>{#each plan.cambios as c, i (i)}<li>{c}</li>{/each}</ul>{/if}
        {#if elegibles.length && !midiendo}
          <fieldset class="quien" data-elegir-medidor>
            <legend>Quién mide cada medida (por defecto, lo que dice la receta; el Brymen es la referencia)</legend>
            {#each elegibles as m (m.clave)}
              <label data-medida-elegible={m.clave}>
                <span>Paso {m.clave}: «{m.magnitud}» (serie «{m.a}»)</span>
                <select bind:value={() => porMedida[m.clave] ?? m.recomendado, (v) => (porMedida = { ...porMedida, [m.clave]: v })}>
                  {#each m.posibles as i (i)}<option value={i}>{i === 'brymen' ? 'el Brymen' : 'el multímetro del FNIRSI'}</option>{/each}
                </select>
              </label>
            {/each}
          </fieldset>
        {/if}
        <details class="plegable21" open={!midiendo && !resultado}>
          <summary>Los {plan.total} pasos</summary>
          {@render pasos(plan.pasos)}
        </details>
        {#if !ejecutor}
          <button type="button" class="boton primario" onclick={() => void medir()} data-medir-orden>Medir con su banco</button>
        {/if}
      </section>
    {/if}

    {#if midiendo}
      <section class="seccion21 progreso" aria-label="Progreso" data-progreso-orden={progreso?.fase ?? 'preparada'}>
        <progress max={progreso?.total || 1} value={progreso?.hecho ?? 0}></progress>
        <p role="status" aria-live="polite">
          {progreso ? `Paso ${Math.min(progreso.hecho + 1, progreso.total)} de ${progreso.total}` : 'Preparando…'}{progreso?.punto
            ? ` · punto ${progreso.punto.i + 1} de ${progreso.punto.de}`
            : ''}{progreso?.texto ? `: ${progreso.texto}` : ''}
        </p>
        {#if progreso?.aviso}<p class="aviso" data-aviso-orden>{progreso.aviso}</p>{/if}
        {#if manual}
          <div class="manual" data-paso-manual-orden>
            <p>{manual.texto}</p>
            {#if manual.anotar}
              <label>
                Lo que marca su aparato ({manual.anotar.magnitud}{manual.anotar.unidad ? `, en ${manual.anotar.unidad}` : ''})
                <input type="text" inputmode="decimal" bind:value={valorManual} data-valor-manual-orden />
              </label>
              {#if errorManual}<p class="aviso">{errorManual}</p>{/if}
            {/if}
            <button type="button" class="boton primario" onclick={hecho} data-hecho-orden>Hecho</button>
          </div>
        {/if}
        <button type="button" class="boton" onclick={() => ejecutor?.cancelar()} data-cancelar-orden>Cancelar</button>
      </section>
    {/if}

    {#if error}<p class="aviso" role="alert">{error}</p>{/if}

    {#if resultado}
      <section class="seccion21" aria-labelledby="or-res" data-resultado-orden={resultado.fase}>
        <h2 class="subtitulo21" id="or-res">Su resultado</h2>
        <p>
          {resultado.fase === 'terminada'
            ? 'Terminado.'
            : resultado.fase === 'cancelada'
              ? 'Cancelado: lo medido hasta entonces se conserva.'
              : resultado.fase === 'no-realizable'
                ? resultado.error
                : `La medida se paró: ${resultado.error}`}
        </p>
        <p class="nota21" data-identidad-orden>Medido con {textoIdentidad(resultado)}</p>
        {#if resultado.frecuencias.length}
          <p class="nota21" data-frecuencias-orden>
            Frecuencias del generador: {resultado.frecuencias.map((x) => (x.real === null ? `${x.pedida} Hz (pedida; la real no se sabe)` : `${textoHercios(x.real)} (pedidos ${x.pedida})`)).join(', ')}.
          </p>
        {/if}
        {#if resultado.avisos.length}<ul class="cambios" data-avisos-orden>{#each resultado.avisos as a, i (i)}<li>{a}</li>{/each}</ul>{/if}
        {#if series.some((s) => s.puntos.length)}
          <GraficaXY
            {series}
            etiqueta={`${f.titulo}: sus medidas y las del autor`}
            ejeX={{ titulo: `${f.ejes.x.magnitud}${f.ejes.x.unidad ? ` (${f.ejes.x.unidad})` : ''}`, log: f.ejes.x.escala === 'log' }}
            ejeY={{ titulo: `${f.ejes.y.magnitud}${f.ejes.y.unidad ? ` (${f.ejes.y.unidad})` : ''}`, log: f.ejes.y.escala === 'log' }}
          />
        {/if}
        {#if tabla && tabla.filas.length}<TablaDatos columnas={tabla.columnas} filas={tabla.filas} titulo="Sus medidas: mediana y dispersión de las lecturas estables" id="orden" />{/if}
        <div class="acciones">
          {#if resultado.fase === 'terminada' || resultado.fase === 'cancelada'}
            <button type="button" class="boton" disabled={anotando || !!anotado || resultado.identidad.simulado} onclick={() => void alCuaderno()} data-anotar-orden>Anotar en el cuaderno</button>
          {/if}
          <button type="button" class="boton" onclick={otraVez} data-otra-vez-orden>Medir otra vez</button>
        </div>
        {#if resultado.identidad.simulado}<p class="nota21" data-orden-simulada>Banco simulado de las pruebas: no es una medida y no se anota.</p>{/if}
        {#if anotado}<p class="nota21" role="status" data-anotado-orden>{anotado} <a href="#/instrumentos/cuaderno">Abrir el cuaderno</a></p>{/if}
      </section>
    {/if}
  {/if}
</div>

<style>
  .ordenes {
    font-family: var(--sans);
  }
  .miga {
    color: var(--tinta-suave);
    font-size: 15px;
  }
  .aviso {
    margin: 8px 0;
    font-weight: 600;
  }
  .cambios {
    margin: 4px 0;
    padding-left: 20px;
    font-size: 15px;
  }
  .pasos {
    margin: 4px 0;
    padding-left: 24px;
    font-size: 15px;
  }
  .pasos li {
    margin: 2px 0;
  }
  .pasos .omitido {
    color: var(--tinta-suave);
    text-decoration: line-through;
  }
  .pasos .amano {
    font-style: italic;
  }
  .quien {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 8px 0;
    padding: 10px 12px;
    border: 1px solid var(--linea);
    border-radius: 12px;
  }
  .quien label {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 12px;
  }
  .quien select {
    min-height: 40px;
    padding: 4px 8px;
    border: 1px solid var(--linea);
    border-radius: 8px;
    background: var(--superficie);
    color: var(--tinta);
    font: inherit;
  }
  .progreso progress {
    width: 100%;
  }
  .manual {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px;
    border: 1px solid var(--linea);
    border-radius: 12px;
    background: var(--superficie);
  }
  .manual label {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .manual input {
    min-height: 40px;
    max-width: 16em;
  }
  .acciones {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .seccion21 > .boton {
    align-self: flex-start;
  }
</style>
