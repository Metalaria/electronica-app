<script lang="ts">
  // 4.1 (owner's point 10, #/clases/repaso): the spaced review of the misconceptions the learner showed in the classes
  // (lib/clases41/repaso.ts: due the day after, then 3, 7 and 14 days after each right answer; four in a row master
  // it; a failure or a new showing starts over). Each due misconception comes back as a concept question of its class
  // (or of its diagnostic test) that has it as a wrong option; one without such a question is recalled — its name and
  // explanation — and the learner says whether it is clear. Nothing here gives XP: the class's cards already did.
  import { onMount } from 'svelte';
  import { clases40 } from '../../lib/clases40/almacenes.svelte';
  import { valorTexto, valoresCon, bloqueDeTarjeta } from '../../lib/clases40/datos';
  import { hrefClase, hrefClases, rutaDeDonde } from '../../lib/clases40/ruta';
  import type { CursoClases40 } from '../../lib/clases40/tipos';
  import { cargarClasesRepaso, clasesRepaso, repasables, repaso41, responderRepaso } from '../../lib/clases41/repaso.svelte';
  import { DIAS_REPASO, ACIERTOS_PARA_DOMINAR, diaLocal, inicioDia, ordenOpciones, pendienteHoy, preguntaDeRonda, preguntasDeError } from '../../lib/clases41/repaso';
  import { cuandoRepaso } from '../../lib/aprendizaje/camino';
  import { ahoraMinuto } from '../../lib/aprendizaje/minuto.svelte';
  import Texto40 from '../clases40/Texto40.svelte';

  let listo = $state(false);
  /** The answer just given (shown until «Siguiente»): which item, which option, right or not. */
  let contestada = $state<{ k: string; opcion: number | null; bien: boolean } | null>(null);

  onMount(() => {
    void cargarClasesRepaso().then(() => (listo = true));
  });

  const ahora = $derived(ahoraMinuto());
  const hoy = $derived(diaLocal(ahora));
  /** Every misconception shown, of a class that loads and is in its catalogue (the same list «#/clases» counts). */
  const todos = $derived((void repaso41.items, void clases40.errores, void clasesRepaso.clases, repasables()));
  const pendientes = $derived(todos.filter((x) => pendienteHoy(x.estado, hoy)).sort((a, b) => a.estado.proximo - b.estado.proximo || a.estado.ultimoError - b.estado.ultimoError));
  const proximos = $derived(todos.filter((x) => !x.estado.dominado && !pendienteHoy(x.estado, hoy)).sort((a, b) => a.estado.proximo - b.estado.proximo));
  const dominados = $derived(todos.filter((x) => x.estado.dominado));
  // (the item on screen: the one just answered stays until «Siguiente», even though it is no longer due)
  const actual = $derived(contestada ? (todos.find((x) => `${x.clave}/${x.error}` === contestada!.k) ?? null) : (pendientes[0] ?? null));

  const pregunta = $derived.by(() => {
    if (!actual?.d) return null;
    const ps = preguntasDeError(actual.d, actual.error);
    // (the round's question: by the answers given before this one)
    const n = actual.estado.respuestas - (contestada ? 1 : 0);
    const p = preguntaDeRonda(ps, Math.max(0, n));
    if (!p) return null;
    const v = valoresCon(p.modelo, p.fijar);
    return { ...p, valor: valorTexto(p.modelo, v), orden: ordenOpciones(p.tarjeta.opciones.length, `${actual.clave}/${actual.error}/${n}`) };
  });

  function elegir(i: number) {
    if (!actual || !pregunta || contestada) return;
    const o = pregunta.tarjeta.opciones[i]!;
    const k = `${actual.clave}/${actual.error}`;
    contestada = { k, opcion: i, bien: !!o.bien };
    responderRepaso(actual.clave, actual.error, pregunta.id, !!o.bien, o.error);
  }
  function recordar(bien: boolean) {
    if (!actual || contestada) return;
    contestada = { k: `${actual.clave}/${actual.error}`, opcion: null, bien };
    responderRepaso(actual.clave, actual.error, 'recordar', bien);
  }
  const valorPlano = (id: string) => id;
  const nombreClase = (d: CursoClases40 | null) => (d ? `${d.nombreCurso} · ${d.clase.titulo.replace(/\*\*/g, '')}` : '');
  const dondeVuelve = (x: NonNullable<typeof actual>) =>
    (x.e?.reaparece ?? [])
      .map((r) => ({ ...r, href: rutaDeDonde(r.donde, (c, id) => (c === x.clave && x.d ? (bloqueDeTarjeta(x.d, id)?.id ?? null) : null), (p, n) => x.d?.libro[`${p}#${n}`]?.ancla ?? null) }))
      .filter((r) => r.href);
</script>

<div class="pagina21 repaso41" data-repaso41>
  <header class="cabeza21">
    <p class="antetitulo21"><a href={hrefClases()}>Clases</a> · Repaso</p>
    <h1 class="titulo21">Repaso de los errores de concepto</h1>
    <p class="subtitulo21">Los errores que cometió vuelven hasta que los domina.</p>
    <p class="nota21" data-repaso-calendario>
      Los errores que ha cometido en las clases vuelven como preguntas: al día siguiente y, con cada acierto, a los {DIAS_REPASO[1]}, {DIAS_REPASO[2]} y {DIAS_REPASO[3]} días. Con {ACIERTOS_PARA_DOMINAR} aciertos seguidos queda dominado; un fallo, o volver a cometerlo en una clase, lo empieza de nuevo.
    </p>
  </header>

  {#if !listo}
    <p aria-live="polite">Cargando el repaso…</p>
  {:else if !todos.length}
    <p class="nota21" data-repaso-vacio>Todavía no hay nada que repasar: los errores de concepto se anotan al fallar una pregunta de una clase o de su prueba de diagnóstico.</p>
  {:else}
    <p class="nota21" data-repaso-cuenta={`${pendientes.length}/${proximos.length}/${dominados.length}`}>
      {pendientes.length === 0 ? 'Nada para hoy.' : pendientes.length === 1 ? 'Uno para hoy.' : `${pendientes.length} para hoy.`}
      {proximos.length ? ` ${proximos.length} más en días próximos.` : ''}
      {dominados.length ? ` ${dominados.length} ${dominados.length === 1 ? 'dominado' : 'dominados'}.` : ''}
    </p>

    {#if actual && actual.d && actual.e}
      <section class="caja40 tarjeta41" aria-live="polite" data-repaso-actual={`${actual.clave}/${actual.error}`}>
        <p class="suave40"><a href={hrefClase(actual.clave)}>{nombreClase(actual.d)}</a></p>
        {#if pregunta}
          <h2 id="pregunta41"><Texto40 s={pregunta.tarjeta.titulo} valor={pregunta.valor} /></h2>
          {#if pregunta.tarjeta.texto}<p><Texto40 s={pregunta.tarjeta.texto} valor={pregunta.valor} /></p>{/if}
          <div class="opciones41" role="group" aria-labelledby="pregunta41">
            {#each pregunta.orden as i (i)}
              {@const o = pregunta.tarjeta.opciones[i]!}
              <button type="button" aria-pressed={contestada?.opcion === i} class:bien={contestada && o.bien} class:mal={contestada?.opcion === i && !o.bien} disabled={!!contestada} onclick={() => elegir(i)} data-opcion-repaso={i}>
                <Texto40 s={o.texto} valor={pregunta.valor} />
              </button>
            {/each}
          </div>
        {:else}
          <h2>{actual.e.nombre}</h2>
          <p><Texto40 s={actual.e.explicacion} valor={valorPlano} /></p>
          <p class="suave40">Esta clase no tiene una pregunta para este error: ¿lo tiene claro?</p>
          <div class="opciones41">
            <button type="button" disabled={!!contestada} onclick={() => recordar(true)} data-recordar="si">Sí, lo tengo claro</button>
            <button type="button" disabled={!!contestada} onclick={() => recordar(false)} data-recordar="no">Aún no</button>
          </div>
        {/if}
        {#if contestada}
          {@const s = actual.estado}
          <div class="veredicto41" class:bien={contestada.bien} data-repaso-veredicto={contestada.bien ? 'bien' : 'mal'}>
            {#if pregunta && contestada.opcion !== null}
              {@const o = pregunta.tarjeta.opciones[contestada.opcion]!}
              <p><strong>{contestada.bien ? 'Eso es.' : actual.e.nombre}</strong></p>
              <p><Texto40 s={contestada.bien ? o.porque : (o.porque ?? actual.e.explicacion)} valor={pregunta.valor} /></p>
            {/if}
            <p class="suave40" data-repaso-siguiente-fecha>
              {s.dominado ? 'Dominado: no volverá a salir, salvo que lo cometa de nuevo en una clase.' : `Vuelve ${cuandoRepaso(inicioDia(s.proximo), ahora)}.`}
            </p>
            {#if !contestada.bien}
              {#each dondeVuelve(actual) as r (r.donde)}<p class="suave40"><a href={r.href}><Texto40 s={r.texto} valor={valorPlano} /></a></p>{/each}
            {/if}
            <button type="button" class="boton primario pequeno" onclick={() => (contestada = null)} data-repaso-siguiente>Siguiente</button>
          </div>
        {/if}
      </section>
    {/if}

    {#if proximos.length}
      <h2 class="h41">Próximos</h2>
      <ul class="lista41">
        {#each proximos as x (`${x.clave}/${x.error}`)}
          <li data-repaso-proximo={`${x.clave}/${x.error}`}><strong>{x.e!.nombre}</strong> · {nombreClase(x.d)} · {cuandoRepaso(inicioDia(x.estado.proximo), ahora)} · {x.estado.aciertos} de {ACIERTOS_PARA_DOMINAR} aciertos</li>
        {/each}
      </ul>
    {/if}
    {#if dominados.length}
      <h2 class="h41">Dominados</h2>
      <ul class="lista41">
        {#each dominados as x (`${x.clave}/${x.error}`)}
          <li data-repaso-dominado={`${x.clave}/${x.error}`}><strong>{x.e!.nombre}</strong> · {nombreClase(x.d)}</li>
        {/each}
      </ul>
    {/if}
  {/if}
</div>

<style>
  .tarjeta41 {
    max-width: 44em;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .tarjeta41 h2 {
    margin: 0;
    font-size: 19px;
  }
  .opciones41 {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .opciones41 button {
    text-align: left;
    min-height: 48px;
    padding: 10px 14px;
    border-radius: 12px;
    border: 1px solid var(--linea, #ccc);
    background: var(--fondo-tarjeta, transparent);
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .opciones41 button.bien {
    border-color: var(--bien, #2e7d32);
  }
  .opciones41 button.mal {
    border-color: var(--error, #b3261e);
  }
  .veredicto41 {
    display: flex;
    flex-direction: column;
    gap: 6px;
    align-items: flex-start;
  }
  .veredicto41 p {
    margin: 0;
  }
  .h41 {
    font-size: 17px;
    margin: 22px 0 6px;
  }
  .lista41 {
    margin: 0;
    padding-left: 20px;
    display: grid;
    gap: 4px;
  }
</style>
