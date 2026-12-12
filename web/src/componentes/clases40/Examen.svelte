<script lang="ts">
  // 4.0 (#/clases/<curso>/examen): the course's exam simulation — a long multi-part problem of the book, timed
  // (the clock runs from «Empezar»; when the time is over it says so and the attempt can still be finished, marked
  // «fuera de tiempo»), graded with the rubric (Problema.svelte). Every attempt is kept and synchronised.
  import { onDestroy } from 'svelte';
  import { guardarExamen, intentosExamen } from '../../lib/clases40/almacenes.svelte';
  import { notaExamen, type ItemExamen } from '../../lib/clases40/progreso';
  import { hrefClase } from '../../lib/clases40/ruta';
  import { valorTexto, valoresCon } from '../../lib/clases40/datos';
  import type { CursoClases40 } from '../../lib/clases40/tipos';
  import Texto40 from './Texto40.svelte';
  import FiguraCita from './FiguraCita.svelte';
  import Problema from './Problema.svelte';
  import Borrador from './Borrador.svelte';

  let { d }: { d: CursoClases40 } = $props();
  const ex = $derived(d.examen ?? null);
  const intentos = $derived(intentosExamen(d.curso));
  let elegido: string | null = $state(null);
  const actual = $derived(elegido ? (intentos.find(([k]) => k === elegido) ?? null) : (intentos.find(([, it]) => !it.evaluado) ?? null));
  let ahora = $state(Date.now());
  const reloj = setInterval(() => (ahora = Date.now()), 1000);
  onDestroy(() => clearInterval(reloj));

  function empezar() {
    if (!ex) return;
    const inicio = Date.now();
    const id = `${d.curso}/${inicio.toString(36)}`;
    guardarExamen(id, { t: inicio, inicio, limite: ex.minutos, partes: {} });
    elegido = id;
  }
  const restante = $derived(actual ? actual[1].inicio + actual[1].limite * 60_000 - ahora : 0);
  const mmss = (ms: number) => {
    const s = Math.max(0, Math.round(ms / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  const v = $derived(ex ? valoresCon(ex.modelo) : {});
  const valor = $derived(ex ? valorTexto(ex.modelo, v) : (id: string) => id);
  const fecha = (t: number) => new Date(t).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
</script>

<div class="pagina21 examen40" data-examen40={d.curso}>
  <p class="antetitulo21"><a href={hrefClase(d.curso)}>{d.nombreCurso} · {d.tipo === 'capitulo' ? 'Clase del temario' : 'Clase magistral'}</a></p>
  {#if !ex}
    <h1 class="titulo21">Este curso aún no tiene simulacro de examen</h1>
  {:else}
    <h1 class="titulo21"><Texto40 s={ex.titulo} {valor} /></h1>
    <Borrador estado={ex.estado} />
    {#if !actual}
      <p class="subtitulo21">Un problema largo del libro en {ex.partes.length} partes, con {ex.minutos} minutos. Se corrige con una rúbrica que mira el planteamiento, no solo el número: lo que no puede comprobar la app lo puntúa usted con la solución delante. Abrir la solución de una parte antes de entregar la deja sin XP.</p>
      <button type="button" class="boton primario" onclick={empezar} data-empezar-examen>Empezar ({ex.minutos} min)</button>
    {:else}
      {@const it = actual[1]}
      <div class="reloj40" class:fuera={restante <= 0 && !it.entregado} role="timer" aria-live="off" data-reloj>
        {#if it.entregado}Entregado{it.fueraDeTiempo ? ' fuera de tiempo' : ''}{:else if restante > 0}Quedan {mmss(restante)}{:else}Se acabó el tiempo: puede terminar, pero contará como fuera de tiempo{/if}
      </div>
      <p class="enunciado40x"><Texto40 s={ex.enunciado} {valor} /></p>
      {#if ex.figura}<FiguraCita {d} clave={ex.figura} />{/if}
      <Problema partes={ex.partes} modelo={ex.modelo} intento={it} guardar={(x: ItemExamen) => guardarExamen(actual[0], x)} idXp={`clase40-${d.curso}-examen`} />
      {#if it.evaluado}
        <button type="button" class="boton" onclick={() => ((elegido = null), empezar())} data-otro-intento>Otro intento</button>
      {/if}
    {/if}
    {#if intentos.filter(([, it]) => it.evaluado).length}
      <h2>Intentos anteriores</h2>
      <ul class="filas21" data-intentos>
        {#each intentos.filter(([, it]) => it.evaluado) as [k, it] (k)}
          {@const n = notaExamen(ex.partes, it)}
          <li><button type="button" class="fila21" onclick={() => (elegido = k)}><span class="fila21-texto"><span class="fila21-titulo">{fecha(it.inicio)}</span><span class="fila21-sub">{String(n.puntos).replace('.', ',')} de {n.total}{it.fueraDeTiempo ? ' · fuera de tiempo' : ''}</span></span></button></li>
        {/each}
      </ul>
    {/if}
  {/if}
</div>

<style>
  .examen40 {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .reloj40 {
    position: sticky;
    top: 8px;
    z-index: 2;
    align-self: flex-start;
    padding: 8px 14px;
    border-radius: 999px;
    background: var(--superficie-2);
    border: 1px solid var(--linea);
    font: 500 15px var(--mono);
  }
  .reloj40.fuera {
    background: var(--ambar-tinte);
    color: var(--ambar);
  }
  .enunciado40x {
    margin: 0;
    line-height: 1.55;
    font-size: 16px;
  }
  .filas21 button {
    width: 100%;
    text-align: left;
    background: none;
    border: none;
    color: inherit;
    font: inherit;
  }
</style>
