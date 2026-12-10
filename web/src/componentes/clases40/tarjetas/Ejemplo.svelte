<script lang="ts">
  // 4.0 (master classes): a worked example that fades — first fully solved, then with gaps (the steps the class file
  // names are asked), then alone (only the statement; every result asked), each phase with its own values (its
  // `fijar`) so the learner cannot copy the previous one. A result is read with its unit and SI prefix («419 µA»,
  // «0,419 m») and accepted within the step's tolerance. If an estimate came before it (antes_de), it is recalled.
  import { formatoValor, leerValor } from '../../calculadoras/unidades';
  import { guardarEstado, itemTarjeta, marcarHecha, responder, anotarSolucion, clases40 } from '../../../lib/clases40/almacenes.svelte';
  import { formatearDe, valorTexto, valoresCon } from '../../../lib/clases40/datos';
  import type { Bloque40, CursoClases40, TarjetaEjemplo, TarjetaEstimar } from '../../../lib/clases40/tipos';
  import Texto40 from '../Texto40.svelte';

  let { d, tarjeta }: { d: CursoClases40; tarjeta: TarjetaEjemplo } = $props();

  interface EstadoEjemplo {
    fase: number;
    /** Written answers of the current phase, by step index. */
    escritas?: Record<string, string>;
    /** Per phase done: whether it was right without the solution. */
    hechas?: Record<string, boolean>;
    solucion?: boolean;
  }
  const m = $derived(d.clase.modelo);
  const item = $derived(itemTarjeta(d.curso, tarjeta.id));
  const est = $derived((item?.estado as EstadoEjemplo | undefined) ?? { fase: 0 });
  let vista = $state(-1);
  const fase = $derived(vista >= 0 ? vista : Math.min(est.fase, 2));
  const f = $derived(tarjeta.fases[fase]!);
  const fijar = $derived({ ...(tarjeta.fijar ?? {}), ...(f.fijar ?? {}) });
  const v = $derived(valoresCon(m, fijar));
  const valor = $derived(valorTexto(m, v));
  const hueco = (k: number) => f.modo === 'solo' || (f.modo === 'huecos' && !!f.huecos?.includes(k));
  let escritas: Record<string, string> = $state({});
  let comprobado = $state(false);
  let errores: Record<string, boolean> = $state({});
  const unidadDe = (id: string) => (m.calculos[id] ?? m.valores[id])?.unidad ?? '';
  const NOMBRES = ['Resuelto', 'Con huecos', 'Usted solo'];

  // the estimate made before this calculation, if any
  const estimacion = $derived.by(() => {
    for (const b of d.clase.bloques) {
      if (b.id === 'cierre') continue;
      for (const t of (b as Bloque40).tarjetas) {
        if (t.tipo !== 'estimar' || (t as TarjetaEstimar).antes_de !== tarjeta.id) continue;
        const e = (clases40.clases[`${d.curso}/${t.id}`] as { estado?: { estimacion?: number } } | undefined)?.estado?.estimacion;
        if (e !== undefined) return { t: t as TarjetaEstimar, e };
      }
    }
    return null;
  });

  function ir(k: number) {
    vista = k;
    escritas = {};
    comprobado = false;
    errores = {};
  }
  function siguienteFase() {
    const n = Math.min(fase + 1, 2);
    guardarEstado(d.curso, tarjeta.id, { ...est, fase: Math.max(est.fase, n) });
    ir(n);
  }
  function comprobar() {
    comprobado = true;
    const e: Record<string, boolean> = {};
    tarjeta.pasos.forEach((p, k) => {
      if (!hueco(k)) return;
      const x = leerValor(escritas[k] ?? '', unidadDe(p.resultado));
      const ref = v[p.resultado] ?? NaN;
      e[k] = !(Number.isFinite(x) && Math.abs(x - ref) <= p.tol * Math.abs(ref));
    });
    errores = e;
    const bien = !Object.values(e).some(Boolean);
    const hechas = { ...(est.hechas ?? {}), ...(bien ? { [fase]: true } : {}) };
    guardarEstado(d.curso, tarjeta.id, { ...est, hechas, fase: Math.max(est.fase, bien && fase < 2 ? fase + 1 : fase) });
    if (fase === 2) {
      if (bien && !item?.hecho) responder(d.curso, tarjeta.id, true, { final: true, subtipo: 'ejemplo' });
      else if (!bien && !item?.hecho) responder(d.curso, tarjeta.id, false, { subtipo: 'ejemplo' });
    }
  }
  function verSolucion() {
    anotarSolucion(d.curso, tarjeta.id);
    guardarEstado(d.curso, tarjeta.id, { ...est, solucion: true, fase: Math.max(est.fase, fase < 2 ? fase + 1 : 2) });
    if (fase === 2) marcarHecha(d.curso, tarjeta.id);
    for (const [k, p] of tarjeta.pasos.entries()) if (hueco(k)) escritas[k] = formatearDe(m, p.resultado, v);
    comprobado = true;
    errores = {};
  }
  const faseBien = $derived(comprobado && !Object.values(errores).some(Boolean));
</script>

<p class="fase40">{tarjeta.fase ?? 'Ejemplo'}</p>
<h1 class="titulo-tarjeta40"><Texto40 s={tarjeta.titulo} {valor} /></h1>

<div class="fases40" role="tablist" aria-label="Fases del ejemplo">
  {#each tarjeta.fases as x, k (k)}
    <button
      type="button"
      role="tab"
      aria-selected={k === fase}
      disabled={k > est.fase && k > fase}
      onclick={() => ir(k)}
      data-fase={x.modo}
    >{k + 1} · {NOMBRES[k]}{est.hechas?.[k] ? ' ✓' : ''}</button>
  {/each}
</div>

<div class="ejemplo40" role="tabpanel" data-ejemplo-fase={f.modo}>
  <p class="enunciado40e"><Texto40 s={tarjeta.enunciado} {valor} /></p>
  {#if f.modo !== 'resuelto' && f.fijar}<p class="nota40e">Ahora con otros valores.</p>{/if}
  <ol class="pasos40e">
    {#each tarjeta.pasos as p, k (k)}
      <li>
        <span class="txt40e"><Texto40 s={p.texto} {valor} /></span>
        {#if hueco(k)}
          <span class="hueco40">
            <label class="solo-lector" for={`ej-${tarjeta.id}-${k}`}>Resultado del paso {k + 1}</label>
            <input
              id={`ej-${tarjeta.id}-${k}`}
              class="entrada40e"
              class:mal={comprobado && errores[k]}
              inputmode="decimal"
              autocomplete="off"
              bind:value={escritas[k]}
              aria-invalid={comprobado && errores[k] ? 'true' : undefined}
              data-hueco={k}
            />
            {#if unidadDe(p.resultado)}<span class="u40">{unidadDe(p.resultado)}</span>{/if}
            {#if comprobado}<span class="marca40" class:mal={errores[k]}>{errores[k] ? 'No' : 'Bien'}</span>{/if}
          </span>
        {:else}
          <strong class="res40" data-resultado>= {formatearDe(m, p.resultado, v)}</strong>
        {/if}
      </li>
    {/each}
  </ol>
  <div class="acciones40e" aria-live="polite">
    {#if f.modo === 'resuelto'}
      <button type="button" class="boton primario" onclick={siguienteFase} data-siguiente-fase>Ahora con huecos</button>
    {:else}
      <button type="button" class="boton primario" onclick={comprobar} data-comprobar>Comprobar</button>
      <button type="button" class="boton fantasma" onclick={verSolucion} data-solucion-boton>Ver la solución</button>
      {#if faseBien && fase < 2}
        <button type="button" class="boton" onclick={siguienteFase} data-siguiente-fase>Ahora usted solo</button>
      {/if}
      {#if comprobado}
        <p class="veredicto40e" class:bien={faseBien}>{faseBien ? (fase === 2 ? 'Hecho: lo ha resuelto usted solo.' : 'Bien.') : 'Hay pasos por revisar (marcados).'}</p>
      {/if}
    {/if}
    {#if estimacion && fase === 2 && faseBien}
      <p class="nota40e" data-recuerda-estimacion>Antes de calcular estimó {formatoValor(estimacion.e, estimacion.t.unidad, 2, true)}; con los valores del montaje sale {formatearDe(m, estimacion.t.objetivo, valoresCon(m, estimacion.t.fijar))}.</p>
    {/if}
  </div>
</div>

<style>
  .fases40 {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }
  .fases40 button {
    min-height: 48px;
    padding: 0 14px;
    border-radius: 999px;
    border: 1px solid var(--linea);
    background: var(--superficie-2);
    color: var(--tinta);
    font: 500 14px var(--sans);
  }
  .fases40 button[aria-selected='true'] {
    border: 2px solid var(--acento);
  }
  .fases40 button:disabled {
    opacity: 0.6;
  }
  .ejemplo40 {
    display: flex;
    flex-direction: column;
    gap: 10px;
    max-width: 48em;
  }
  .enunciado40e {
    margin: 0;
    font-size: 16px;
    line-height: 1.5;
  }
  .pasos40e {
    margin: 0;
    padding-left: 22px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .pasos40e li {
    line-height: 1.5;
  }
  .hueco40 {
    display: inline-flex;
    gap: 6px;
    align-items: center;
    margin-left: 6px;
    flex-wrap: wrap;
  }
  .entrada40e {
    width: 130px;
    min-height: 48px;
    box-sizing: border-box;
    padding: 0 10px;
    border-radius: 10px;
    border: 1px solid var(--tinta-tenue);
    background: var(--fondo);
    color: var(--tinta);
    font: 500 15px var(--mono);
  }
  .entrada40e.mal {
    border: 2px solid var(--mal);
  }
  .u40 {
    font-family: var(--mono);
  }
  .marca40 {
    font-size: 13px;
    font-weight: 600;
    color: var(--bien-texto);
  }
  .marca40.mal {
    color: var(--mal-texto);
  }
  .res40 {
    font-family: var(--mono);
    font-weight: 500;
    margin-left: 6px;
  }
  .acciones40e {
    display: flex;
    gap: 10px;
    align-items: center;
    flex-wrap: wrap;
  }
  .veredicto40e {
    margin: 0;
    font-weight: 600;
    color: var(--mal-texto);
  }
  .veredicto40e.bien {
    color: var(--bien-texto);
  }
  .nota40e {
    margin: 0;
    font-size: 14px;
    color: var(--tinta-suave);
  }
</style>
