<script lang="ts">
  // 4.0 (master classes): one card of a block, by its type (CONTRATO_CLASES.md §3.3–§3.9, §5): an explanation, a guided
  // derivation, a worked example that fades, an estimate before calculating, a concept question, or a card of app40b
  // (ladder, design, uncertainty, datasheet, safety), mounted by name from componentes/clases40/widgets/.
  import { valorTexto, valoresCon } from '../../../lib/clases40/datos';
  import type { CursoClases40, Tarjeta40 } from '../../../lib/clases40/tipos';
  import Texto40 from '../Texto40.svelte';
  import FiguraCita from '../FiguraCita.svelte';
  import Deduccion from './Deduccion.svelte';
  import Ejemplo from './Ejemplo.svelte';
  import Estimar from './Estimar.svelte';
  import Concepto from './Concepto.svelte';
  import Widget from './Widget.svelte';

  let { d, tarjeta, proyectando = false, revelado = 0 }: { d: CursoClases40; tarjeta: Tarjeta40; proyectando?: boolean; revelado?: number } = $props();
  const m = $derived(d.clase.modelo);
  const v = $derived(valoresCon(m, tarjeta.fijar));
  const valor = $derived(valorTexto(m, v));
</script>

<article class="tarjeta40" data-tarjeta40={tarjeta.id} data-tipo={tarjeta.tipo}>
  {#if tarjeta.tipo === 'deduccion'}
    <Deduccion {d} {tarjeta} {valor} />
  {:else if tarjeta.tipo === 'ejemplo'}
    <Ejemplo {d} {tarjeta} />
  {:else if tarjeta.tipo === 'estimar'}
    <Estimar {d} {tarjeta} {valor} />
  {:else if tarjeta.tipo === 'concepto'}
    <Concepto {d} {tarjeta} {valor} {proyectando} {revelado} />
  {:else if tarjeta.tipo === 'explicacion'}
    {#if tarjeta.fase}<p class="fase40">{tarjeta.fase}</p>{/if}
    <h1 class="titulo-tarjeta40"><Texto40 s={tarjeta.titulo} {valor} /></h1>
    <div class="explicacion40">
      {#if tarjeta.texto}<p class="texto-tarjeta40"><Texto40 s={tarjeta.texto} {valor} /></p>{/if}
      {#if tarjeta.figura}<FiguraCita {d} clave={tarjeta.figura} grande={proyectando} />{/if}
    </div>
  {:else}
    <Widget {d} {tarjeta} valores={v} {proyectando} {revelado} />
  {/if}
</article>

<style>
  .tarjeta40 {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .tarjeta40 :global(.titulo-tarjeta40) {
    margin: 0;
    font-family: var(--titular);
    font-size: clamp(22px, 3vw, 28px);
    font-weight: 600;
    line-height: 1.2;
  }
  .tarjeta40 :global(.texto-tarjeta40) {
    margin: 0;
    font-size: 16px;
    line-height: 1.55;
    max-width: 44em;
  }
  .tarjeta40 :global(.fase40) {
    margin: 0;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--acento);
  }
  .explicacion40 {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 360px);
    gap: 24px;
    align-items: start;
  }
  @media (max-width: 799px) {
    .explicacion40 {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
