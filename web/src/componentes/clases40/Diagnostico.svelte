<script lang="ts">
  // 4.0 (#/clases/<curso>/diagnostico): the short diagnostic test at the start of a course — concept questions and
  // estimates, one after another, without feedback until the end. Each wrong option is a misconception of the
  // course's catalogue: the result lists the ones shown, with their explanation and the block of the class where
  // they are treated; they are recorded (origin «diagnostico:<curso>») so the class brings them back. No XP.
  import { anotarError, clases40, guardarDiagnostico } from '../../lib/clases40/almacenes.svelte';
  import { bloqueDeTarjeta, valorTexto, valoresCon } from '../../lib/clases40/datos';
  import { hrefClase, rutaDeDonde } from '../../lib/clases40/ruta';
  import type { CursoClases40, TarjetaConcepto, TarjetaEstimar } from '../../lib/clases40/tipos';
  import Texto40 from './Texto40.svelte';
  import Estimar from './tarjetas/Estimar.svelte';
  import Borrador from './Borrador.svelte';

  let { d }: { d: CursoClases40 } = $props();
  const dg = $derived(d.diagnostico ?? null);
  const guardado = $derived(clases40.diagnosticos[d.curso]);
  let repetir = $state(false);
  let k = $state(0);
  let respuestas: Record<string, { opcion?: number; estimacion?: number; bien: boolean }> = $state({});
  const terminado = $derived(!!guardado?.terminado && !repetir);
  const preguntas = $derived(dg?.preguntas ?? []);
  const q = $derived(preguntas[k] ?? null);
  const m = $derived(dg?.modelo);
  const valor = $derived(m ? valorTexto(m, valoresCon(m, q?.fijar)) : (id: string) => id);

  function responderOpcion(t: TarjetaConcepto, o: number) {
    respuestas[t.id] = { opcion: o, bien: !!t.opciones[o]?.bien };
    avanzar();
  }
  function responderEstimacion(t: TarjetaEstimar, e: number, bien: boolean) {
    respuestas[t.id] = { estimacion: e, bien };
    avanzar();
  }
  function avanzar() {
    if (k < preguntas.length - 1) {
      k++;
      return;
    }
    for (const t of preguntas) {
      const r = respuestas[t.id];
      if (t.tipo === 'concepto' && r?.opcion !== undefined) {
        const err = t.opciones[r.opcion]?.error;
        if (err) anotarError(d.curso, err, `diagnostico:${d.curso}/${t.id}`);
      }
    }
    guardarDiagnostico(d.curso, { respuestas: { ...respuestas }, terminado: Date.now() });
    repetir = false;
  }
  function otraVez() {
    respuestas = {};
    k = 0;
    repetir = true;
  }
  const errores = $derived.by(() => {
    const r = guardado?.respuestas ?? {};
    const ids = new Set<string>();
    for (const t of preguntas) if (t.tipo === 'concepto' && r[t.id]?.opcion !== undefined) {
      const e = t.opciones[r[t.id]!.opcion!]?.error;
      if (e) ids.add(e);
    }
    return (d.errores?.errores ?? []).filter((e) => ids.has(e.id));
  });
  const aciertos = $derived(Object.values(guardado?.respuestas ?? {}).filter((x) => x.bien).length);
  const enClase = (donde: string[]) => {
    const x = donde.find((s) => s.startsWith(`clase:${d.curso}`));
    return x ? rutaDeDonde(x, (c, id) => (c === d.curso ? (bloqueDeTarjeta(d, id)?.id ?? null) : null), () => null) : null;
  };
</script>

<div class="pagina21 diag40" data-diagnostico40={d.curso}>
  <p class="antetitulo21"><a href={hrefClase(d.curso)}>{d.nombreCurso} · {d.tipo === 'capitulo' ? 'Clase del temario' : 'Clase magistral'}</a></p>
  {#if !dg}
    <h1 class="titulo21">Este curso aún no tiene prueba de diagnóstico</h1>
  {:else if terminado}
    <h1 class="titulo21">Resultado de la prueba</h1>
    <p class="subtitulo21" data-aciertos>{aciertos} de {preguntas.length} sin error. {errores.length ? 'Estos errores conviene vigilarlos en la clase:' : 'Ningún error de los que vigila el curso.'}</p>
    {#each errores as e (e.id)}
      {@const href = enClase(e.reaparece.map((r) => r.donde))}
      <div class="caja40g" data-error-diagnostico={e.id}>
        <p class="tit40g"><Texto40 s={e.nombre} {valor} /></p>
        <p><Texto40 s={e.explicacion} {valor} /></p>
        {#if href}<a {href}>Dónde se trata en la clase</a>{/if}
      </div>
    {/each}
    <div class="fila40g">
      <a class="boton primario" href={hrefClase(d.curso)}>Ir a la clase</a>
      <button type="button" class="boton" onclick={otraVez} data-repetir>Repetir la prueba</button>
    </div>
  {:else if q}
    <h1 class="titulo21"><Texto40 s={dg.titulo} {valor} /></h1>
    <Borrador estado={dg.estado} />
    <p class="subtitulo21">Pregunta {k + 1} de {preguntas.length}. Conteste lo que crea: al final verá qué errores conviene vigilar. No da XP.</p>
    {#key q.id}
      {#if q.tipo === 'concepto'}
        <h2 class="tit40g2" id={`dq-${q.id}`}><Texto40 s={q.titulo} {valor} /></h2>
        <div class="opciones40g" role="group" aria-labelledby={`dq-${q.id}`}>
          {#each q.opciones as o, i (i)}
            <button type="button" class="boton" onclick={() => responderOpcion(q, i)} data-opcion={i}><Texto40 s={o.texto} {valor} /></button>
          {/each}
          <button type="button" class="boton fantasma" onclick={() => ((respuestas[q.id] = { bien: false }), avanzar())} data-no-lo-se>No lo sé</button>
        </div>
      {:else}
        <Estimar {d} tarjeta={q} {valor} modelo={m} alResponder={(e, b) => responderEstimacion(q, e, b)} />
      {/if}
    {/key}
  {/if}
</div>

<style>
  .diag40 {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .opciones40g {
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-width: 40em;
  }
  .opciones40g .boton {
    justify-content: flex-start;
    text-align: left;
    height: auto;
    min-height: 48px;
  }
  .tit40g2 {
    margin: 0;
    font-size: 20px;
  }
  .caja40g {
    padding: 12px 16px;
    border-radius: 14px;
    background: var(--superficie-2);
    border: 1px solid var(--linea);
    max-width: 44em;
  }
  .caja40g p {
    margin: 0 0 4px;
    line-height: 1.45;
  }
  .tit40g {
    font-weight: 600;
  }
  .fila40g {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
  }
</style>
