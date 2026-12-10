<script lang="ts">
  // 4.0 (master classes): estimate before calculating — the order of magnitude on a logarithmic slider (ten steps a
  // decade), compared with the model's result within a tolerance in decades; the class file's comment says how far.
  // The estimate is kept: the long calculation that comes after it (antes_de) recalls it next to its result.
  import { formatoValor } from '../../calculadoras/unidades';
  import { anotarSolucion, guardarEstado, itemTarjeta, marcarHecha, responder } from '../../../lib/clases40/almacenes.svelte';
  import { efectoEstimar, posicionesEstimar, veredictoEstimacion } from '../../../lib/clases40/progreso';
  import { formatearDe, valoresCon } from '../../../lib/clases40/datos';
  import type { CursoClases40, ModeloClase, TarjetaEstimar } from '../../../lib/clases40/tipos';
  import Texto40 from '../Texto40.svelte';

  let {
    d,
    tarjeta,
    valor,
    modelo,
    alResponder,
  }: { d: CursoClases40; tarjeta: TarjetaEstimar; valor: (id: string) => string; modelo?: ModeloClase; alResponder?: (estimacion: number, bien: boolean) => void } = $props();

  const m = $derived(modelo ?? d.clase.modelo);
  const v = $derived(valoresCon(m, tarjeta.fijar));
  const objetivo = $derived(v[tarjeta.objetivo] ?? NaN);
  const posiciones = $derived(posicionesEstimar(tarjeta.decadas));
  const item = $derived(alResponder ? undefined : itemTarjeta(d.curso, tarjeta.id));
  const guardado = $derived(item?.estado as { estimacion?: number; comprobada?: boolean } | undefined);
  let indice = $state(-1);
  let comprobadaAqui = $state(false);
  $effect(() => {
    if (indice < 0) {
      const e = guardado?.estimacion;
      indice = e !== undefined ? posiciones.reduce((b, x, k) => (Math.abs(Math.log10(x / e)) < Math.abs(Math.log10(posiciones[b]! / e)) ? k : b), 0) : Math.floor(posiciones.length / 2);
    }
  });
  const estimacion = $derived(posiciones[Math.max(0, indice)] ?? 1);
  const comprobada = $derived(comprobadaAqui || !!guardado?.comprobada);
  const veredicto = $derived(veredictoEstimacion(estimacion, objetivo, tarjeta.tolerancia));
  const texto = (x: number) => formatoValor(x, tarjeta.unidad, 2, true);
  const extra = $derived({ estimacion: texto(estimacion), decadas: String(Math.round(Math.abs(veredicto.decadas) * 10) / 10).replace('.', ',') });
  const valorExtra = $derived((id: string) => (id in extra ? extra[id as keyof typeof extra] : valor(id)));

  function comprobar() {
    comprobadaAqui = true;
    if (alResponder) {
      alResponder(estimacion, veredicto.bien);
      return;
    }
    guardarEstado(d.curso, tarjeta.id, { estimacion, comprobada: true });
    // (a wrong first estimate shows the result: its solution from then; a later try never grades: progreso.ts)
    const e = efectoEstimar(!!item?.primera, veredicto.bien);
    if (e.responder !== null) responder(d.curso, tarjeta.id, e.responder, { final: true, subtipo: 'estimar' });
    if (e.solucion) anotarSolucion(d.curso, tarjeta.id);
    if (e.hecha) marcarHecha(d.curso, tarjeta.id);
  }
</script>

{#if !alResponder}
  <p class="fase40">{tarjeta.fase ?? 'Estime'}</p>
  <h1 class="titulo-tarjeta40"><Texto40 s={tarjeta.titulo} {valor} /></h1>
{:else}
  <h2 class="titulo-tarjeta40"><Texto40 s={tarjeta.titulo} {valor} /></h2>
{/if}
{#if tarjeta.texto}<p class="texto-tarjeta40"><Texto40 s={tarjeta.texto} {valor} /></p>{/if}

<div class="estimar40" data-estimar40={tarjeta.id}>
  <label for={`est-${tarjeta.id}`}>Su estimación: <strong data-estimacion>{texto(estimacion)}</strong></label>
  <input
    id={`est-${tarjeta.id}`}
    type="range"
    min="0"
    max={posiciones.length - 1}
    step="1"
    bind:value={indice}
    disabled={comprobada}
    aria-valuetext={texto(estimacion)}
  />
  <div class="extremos40" aria-hidden="true"><span>{texto(posiciones[0]!)}</span><span>{texto(posiciones[posiciones.length - 1]!)}</span></div>
  {#if !comprobada}
    <button type="button" class="boton primario" onclick={comprobar} data-comprobar>Comprobar</button>
  {/if}
</div>
<div aria-live="polite">
  {#if comprobada}
    <div class="veredicto40" class:bien={veredicto.bien} class:mal={!veredicto.bien} data-veredicto={veredicto.sentido}>
      <p class="tit40e">{veredicto.bien ? 'Buena estimación.' : 'Lejos.'} El cálculo da {formatearDe(m, tarjeta.objetivo, v)}.</p>
      <p><Texto40 s={tarjeta.comentarios[veredicto.sentido]} valor={valorExtra} /></p>
    </div>
  {/if}
</div>

<style>
  .estimar40 {
    display: flex;
    flex-direction: column;
    gap: 10px;
    max-width: 40em;
  }
  input[type='range'] {
    width: 100%;
    min-height: 48px;
    accent-color: var(--acento);
  }
  .extremos40 {
    display: flex;
    justify-content: space-between;
    font-size: 13px;
    color: var(--tinta-suave);
  }
  .estimar40 .boton {
    align-self: flex-start;
  }
  .veredicto40 {
    padding: 10px 14px;
    border-radius: 14px;
    max-width: 40em;
  }
  .veredicto40 p {
    margin: 0;
    line-height: 1.45;
  }
  .veredicto40.bien {
    background: var(--bien-tinte);
    color: var(--bien-texto);
  }
  .veredicto40.mal {
    background: var(--mal-tinte);
    color: var(--mal-texto);
  }
  .tit40e {
    font-weight: 600;
  }
</style>
