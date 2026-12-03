<script lang="ts">
  // 2.5 (owner's point 2): «Cuaderno de banco» (#/instrumentos/cuaderno): everything measured with the real
  // instruments in one timeline (lib/cuaderno/cuaderno.ts), newest first, a day at a time: each entry with its date,
  // instruments (and the FNIRSI's link patch), the practice it came from, what was measured, the reader's note and the
  // photos of the set-up (taken with the device's camera or chosen from its files; kept only on this device). The
  // whole notebook leaves as one ZIP (cuaderno.json, cuaderno.csv, a CSV per entry and the photos).
  import { onMount } from 'svelte';
  import { NOMBRE_ORIGEN, fechaLarga, hora, porDias, textoAparatos, zipCuaderno, MAXIMO_FOTOS, type EntradaCuaderno, type OrigenCuaderno } from '../../lib/cuaderno/cuaderno';
  import { adjuntarFoto, anotar, borrarEntrada, cambiarNota, cargarCuaderno, cuaderno, entradasActuales, quitarFoto } from '../../lib/cuaderno/cuaderno.svelte';
  import { leerFoto, leerFotos } from '../../lib/cuaderno/fotos';
  import { confirmar } from '../../lib/confirmar';
  // 3.0: the paired measurements of an entry, which the bench profile learns from (lib/perfil30/aprendizaje.ts)
  import { medidasDeEntrada } from '../../lib/perfil30/aprendizaje';
  import { CANCELADO, guardarBinario } from '../../lib/sincronizacion/fichero';

  // 3.0 (point 6): the notebook's three parts — its entries (#/instrumentos/cuaderno), the bench profile
  // (#/instrumentos/cuaderno/perfil, which was a section of «Caracterizar el banco») and the records of fnlink.py
  // (#/banco/registros, which was in «Banco» and again in «Caracterizar el banco»)
  let { apartado = 'entradas' }: { apartado?: 'entradas' | 'perfil' | 'registros' } = $props();
  const APARTADOS = [
    { id: 'entradas', texto: 'Entradas', href: '#/instrumentos/cuaderno' },
    { id: 'perfil', texto: 'Perfil del banco', href: '#/instrumentos/cuaderno/perfil' },
    { id: 'registros', texto: 'Registros de fnlink.py', href: '#/banco/registros' },
  ] as const;

  onMount(() => void cargarCuaderno());

  let filtro = $state<'' | OrigenCuaderno>('');
  let nuevaNota = $state('');
  let aviso = $state('');
  let exportando = $state(false);
  /** Notes being edited, by entry (what the reader typed and has not saved). */
  let borradores = $state<Record<string, string>>({});
  /** The photos of this device, by id (null: not on this device). */
  let fotos = $state<Record<string, string | null>>({});
  let errorFoto = $state<Record<string, string>>({});

  const todas = $derived(Object.values(cuaderno.entradas) as EntradaCuaderno[]);
  const origenes = $derived([...new Set(todas.map((e) => e.origen))]);
  const dias = $derived(porDias(filtro ? todas.filter((e) => e.origen === filtro) : todas));
  const conFotos = $derived(todas.reduce((s, e) => s + e.fotos.length, 0));

  // (the photos are loaded once each, when their entry is on the page)
  $effect(() => {
    for (const e of todas)
      for (const id of e.fotos)
        if (!(id in fotos)) {
          fotos[id] = null;
          void leerFoto(id).then((d) => (fotos[id] = d));
        }
  });

  async function anotarNota() {
    const t = nuevaNota.trim();
    if (!t) return;
    await anotar({ origen: 'nota', titulo: t.split('\n')[0]!.slice(0, 80), nota: t });
    nuevaNota = '';
  }

  async function guardarNota(e: EntradaCuaderno) {
    const t = borradores[e.id];
    if (t === undefined) return;
    await cambiarNota(e.id, t);
    delete borradores[e.id];
  }

  async function foto(e: EntradaCuaderno, ev: Event) {
    const input = ev.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    errorFoto[e.id] = '';
    try {
      await adjuntarFoto(e.id, f);
    } catch (x) {
      errorFoto[e.id] = x instanceof Error ? x.message : String(x);
    }
  }

  async function borrar(e: EntradaCuaderno) {
    const aporta = medidasDeEntrada(e).length;
    const perfil = aporta ? ' El perfil del banco deja de aprender de ella.' : '';
    if (!(await confirmar({ titulo: `¿Borrar «${e.titulo}»?`, mensaje: `Se borra en todos sus dispositivos al sincronizar, con su nota y sus fotos.${perfil}`, aceptar: 'Borrar' }))) return;
    await borrarEntrada(e.id);
  }

  async function exportar() {
    exportando = true;
    aviso = '';
    try {
      const entradas = entradasActuales();
      const { zip, sinFoto } = zipCuaderno(entradas, await leerFotos(entradas.flatMap((e) => e.fotos)));
      const d = new Date();
      const nombre = `cuaderno-banco-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.zip`;
      const r = await guardarBinario(nombre, zip, 'application/zip', ['Cuaderno de banco (ZIP)', ['zip']]);
      if (r !== CANCELADO)
        aviso = `${r === 'guardado' ? 'Cuaderno guardado' : 'Cuaderno descargado: está en las descargas del navegador'} (${entradas.length} entradas${sinFoto ? `; ${sinFoto} fotos no están en este dispositivo y no van en el ZIP` : ''}).`;
    } catch (x) {
      aviso = `No se ha podido guardar el cuaderno: ${x instanceof Error ? x.message : String(x)}`;
    } finally {
      exportando = false;
    }
  }
</script>

<svelte:head><title>Cuaderno de banco · Electrónica Práctica Avanzada</title></svelte:head>

<div class="cu" data-cuaderno={apartado}>
  <h1>Cuaderno de banco</h1>
  <nav class="pestanas21 apartados" aria-label="Partes del cuaderno">
    {#each APARTADOS as x (x.id)}
      <a class="pestana21" href={x.href} aria-current={apartado === x.id ? 'page' : undefined} data-apartado-cuaderno={x.id}>{x.texto}</a>
    {/each}
  </nav>
  {#if apartado === 'perfil'}
    {#await import('../perfil30/PerfilBanco.svelte') then P}<P.default />{/await}
  {:else if apartado === 'registros'}
    <h2 class="subtitulo21">Abrir registros de fnlink.py</h2>
    <p class="intro">Los ficheros que escribe fnlink.py (multímetros, barridos, tablas del generador y registros del osciloscopio), leídos aquí con los análisis de «Caracterizar el banco».</p>
    {#await import('../banco24/b/AbrirRegistros.svelte') then A}<A.default />{/await}
  {:else}
  <p class="intro">
    Todo lo que mide con sus aparatos reales, en una sola línea de tiempo: los resultados de «Caracterizar el banco» que anota o guarda en el perfil,
    las capturas para el libro, la banda de tolerancias, los registros y los montajes guiados. En cada entrada puede escribir una nota y añadir fotos
    del montaje.
  </p>
  <p class="intro" data-sincronizacion-cuaderno>
    Las entradas y sus notas se sincronizan con el resto de sus datos. <strong>Las fotos se quedan solo en este dispositivo</strong>: ocupan demasiado
    para el fichero de sincronización. El ZIP del cuaderno lleva las fotos que hay en el dispositivo desde el que se exporta.
  </p>

  <div class="barra">
    <button type="button" class="boton primario" disabled={exportando || !todas.length} onclick={() => void exportar()} data-exportar-cuaderno>
      {exportando ? 'Preparando el ZIP…' : 'Exportar el cuaderno (ZIP)'}
    </button>
    {#if origenes.length > 1}
      <label class="filtro">
        Ver
        <select bind:value={filtro} data-filtro-cuaderno>
          <option value="">todo</option>
          {#each origenes as o (o)}<option value={o}>{NOMBRE_ORIGEN[o]}</option>{/each}
        </select>
      </label>
    {/if}
  </div>
  {#if aviso}<p class="aviso" role="status" data-aviso-cuaderno>{aviso}</p>{/if}

  <form class="nueva" onsubmit={(ev) => (ev.preventDefault(), void anotarNota())}>
    <label for="cu-nueva">Anotar algo a mano (una medida, un cambio en el banco…)</label>
    <textarea id="cu-nueva" rows="2" bind:value={nuevaNota} data-nueva-nota></textarea>
    <button type="submit" class="boton" disabled={!nuevaNota.trim()} data-anotar-nota>Anotar</button>
  </form>

  {#if !cuaderno.listo}
    <p class="vacio">Cargando el cuaderno…</p>
  {:else if !todas.length}
    <p class="vacio" data-cuaderno-vacio>
      Todavía no hay nada anotado. En cada práctica de <a href="#/instrumentos/caracterizar">Caracterizar el banco</a>, «Anotar en el cuaderno» guarda sus
      resultados al lado de los del autor; lo que guarda en el perfil del banco, las capturas para el libro y los registros también llegan aquí.
    </p>
  {:else}
    <p class="resumen">{todas.length} {todas.length === 1 ? 'entrada' : 'entradas'}{conFotos ? `, ${conFotos} ${conFotos === 1 ? 'foto' : 'fotos'}` : ''}.</p>
    {#each dias as d (d.dia)}
      <section class="dia" aria-label={d.dia}>
        <h2>{d.dia}</h2>
        <ol class="entradas">
          {#each d.entradas as e (e.id)}
            <li class="entrada" data-entrada-cuaderno={e.origen}>
              <article aria-labelledby={`cu-t-${e.id}`}>
                <header>
                  <span class="hora">{hora(e.fecha)}</span>
                  <span class="origen">{NOMBRE_ORIGEN[e.origen]}</span>
                </header>
                <h3 id={`cu-t-${e.id}`}>{e.titulo}</h3>
                <dl class="meta">
                  {#if e.practica}<dt>Práctica</dt><dd><a href={e.practica.ruta}>{e.practica.nombre}</a></dd>{/if}
                  <dt>Aparatos</dt><dd data-aparatos>{textoAparatos(e.aparatos)}</dd>
                  {#if e.fecha !== e.t && fechaLarga(e.t) !== fechaLarga(e.fecha)}<dt>Cambiada</dt><dd>{fechaLarga(e.t)}</dd>{/if}
                </dl>
                {#if e.tabla}
                  <!-- (a scrolling table is reachable by keyboard, as componentes/Tabla.svelte) -->
                  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
                  <div class="tabla-cont" role="group" aria-label={`Datos de «${e.titulo}»`} tabindex="0">
                    <table>
                      <thead><tr>{#each e.tabla.columnas as c, i (i)}<th scope="col">{c}</th>{/each}</tr></thead>
                      <tbody>{#each e.tabla.filas as f, i (i)}<tr>{#each f as c, j (j)}<td>{c}</td>{/each}</tr>{/each}</tbody>
                    </table>
                  </div>
                {/if}
                {#if medidasDeEntrada(e).length}
                  {@const k = medidasDeEntrada(e).length}
                  <p class="aporta" data-aporta-perfil={k}>
                    El perfil del banco aprende de {k === 1 ? 'su medida emparejada' : `sus ${k} medidas emparejadas`}: <a href="#/instrumentos/caracterizar">ver lo aprendido</a>.
                  </p>
                {/if}
                <div class="nota">
                  <label for={`cu-n-${e.id}`}>Su nota</label>
                  <textarea
                    id={`cu-n-${e.id}`}
                    rows="2"
                    value={borradores[e.id] ?? e.nota}
                    oninput={(ev) => (borradores[e.id] = (ev.currentTarget as HTMLTextAreaElement).value)}
                    data-nota-entrada></textarea>
                  {#if borradores[e.id] !== undefined && borradores[e.id] !== e.nota}
                    <button type="button" class="boton pequeno" onclick={() => void guardarNota(e)} data-guardar-nota>Guardar la nota</button>
                  {/if}
                </div>
                {#if e.fotos.length}
                  <ul class="fotos" aria-label="Fotos del montaje">
                    {#each e.fotos as id, k (id)}
                      <li>
                        {#if fotos[id]}
                          <img src={fotos[id]} alt={`Foto ${k + 1} del montaje de «${e.titulo}»`} loading="lazy" />
                        {:else}
                          <span class="sin-foto">Foto {k + 1}: está en el dispositivo que la tomó.</span>
                        {/if}
                        <button type="button" class="boton pequeno" onclick={() => void quitarFoto(e.id, id)} aria-label={`Quitar la foto ${k + 1}`}>Quitar</button>
                      </li>
                    {/each}
                  </ul>
                {/if}
                <div class="acciones">
                  {#if e.fotos.length < MAXIMO_FOTOS}
                    <label class="boton pequeno fichero">
                      Añadir una foto del montaje
                      <input type="file" accept="image/*" capture="environment" onchange={(ev) => void foto(e, ev)} data-foto-entrada />
                    </label>
                  {/if}
                  <button type="button" class="boton pequeno discreto" onclick={() => void borrar(e)} data-borrar-entrada>Borrar la entrada</button>
                </div>
                {#if errorFoto[e.id]}<p class="aviso" role="alert">{errorFoto[e.id]}</p>{/if}
              </article>
            </li>
          {/each}
        </ol>
      </section>
    {/each}
  {/if}
  {/if}
</div>

<style>
  .cu {
    max-width: 980px;
    padding: var(--e21-4) var(--e21-margen) 60px;
    font-family: var(--sans);
    color: var(--tinta);
    overflow-wrap: anywhere;
  }
  .apartados {
    margin-bottom: 16px;
  }
  a:not(.pestana21) {
    color: var(--acento);
  }
  h1 {
    margin: 0 0 8px;
    color: var(--titulos);
    font-size: 26px;
  }
  h2 {
    margin: 26px 0 8px;
    color: var(--titulos);
    font-size: 18px;
  }
  h3 {
    margin: 2px 0 6px;
    font-size: 16.5px;
    color: var(--titulos);
  }
  .intro,
  .resumen,
  .vacio {
    color: var(--tinta-suave);
    line-height: 1.5;
    max-width: 46em;
  }
  .barra {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 16px;
    align-items: end;
    margin: 12px 0;
  }
  .filtro {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 14px;
  }
  select,
  textarea {
    font: inherit;
    color: var(--tinta);
    background: var(--fondo);
    border: 1px solid var(--linea);
    border-radius: 6px;
    padding: 6px 8px;
    min-height: 44px;
  }
  textarea {
    width: 100%;
    box-sizing: border-box;
    resize: vertical;
  }
  .nueva {
    display: grid;
    gap: 6px;
    margin: 10px 0 4px;
    max-width: 40em;
  }
  .nueva label,
  .nota label {
    font-size: 14px;
    color: var(--tinta-suave);
  }
  .nueva .boton {
    justify-self: start;
  }
  .aviso {
    font-size: 14px;
    color: var(--tinta);
  }
  .entradas {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 12px;
  }
  .entrada article {
    border: 1px solid var(--linea);
    border-radius: 12px;
    padding: 12px 14px;
    background: var(--fondo-tarjeta, var(--fondo));
    min-width: 0;
  }
  header {
    display: flex;
    gap: 10px;
    font-size: 13.5px;
    color: var(--tinta-suave);
  }
  .origen {
    font-weight: 600;
  }
  .meta {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 2px 10px;
    margin: 4px 0 8px;
    font-size: 14px;
  }
  .meta dt {
    color: var(--tinta-suave);
  }
  .meta dd {
    margin: 0;
    min-width: 0;
  }
  .aporta {
    font-size: 14px;
    color: var(--tinta-suave);
    margin: 6px 0;
  }
  .tabla-cont {
    overflow-x: auto;
    max-width: 100%;
    margin: 6px 0;
  }
  table {
    border-collapse: collapse;
    font-size: 13.5px;
    font-variant-numeric: tabular-nums;
  }
  th,
  td {
    border-bottom: 1px solid var(--linea);
    padding: 5px 8px;
    text-align: left;
    vertical-align: top;
  }
  .nota {
    display: grid;
    gap: 4px;
    margin-top: 8px;
  }
  .nota .boton {
    justify-self: start;
  }
  .fotos {
    list-style: none;
    padding: 0;
    margin: 10px 0 0;
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .fotos li {
    display: grid;
    gap: 4px;
    justify-items: start;
  }
  .fotos img {
    width: 160px;
    max-width: 100%;
    height: auto;
    border-radius: 8px;
    border: 1px solid var(--linea);
  }
  .sin-foto {
    font-size: 13.5px;
    color: var(--tinta-suave);
    max-width: 14em;
  }
  .acciones {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 10px;
  }
  .fichero {
    position: relative;
    overflow: hidden;
  }
  .fichero input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }
  .fichero:focus-within {
    outline: 2px solid var(--acento);
    outline-offset: 2px;
  }
</style>
