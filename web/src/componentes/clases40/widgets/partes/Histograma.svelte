<script lang="ts">
  // 4.0 (app40b): the histogram of a design's Monte Carlo (lib/clases40/widgets/diseno.ts monteCarlo) with the
  // specification's band: the bars inside the band in blue, those outside in orange, the band tinted with dashed edges,
  // and the learner's own measured copy as a line (with its ± U) when he has measured it. The numbers are said in the
  // aria-label and in the text next to it.
  import type { Histograma } from '../../../../lib/clases40/widgets/estadistica';
  import { formatoValor } from '../../../calculadoras/unidades';

  let {
    h,
    min,
    max,
    unidad,
    medida = null,
    etiqueta,
  }: { h: Histograma; min?: number; max?: number; unidad: string; medida?: { valor: number; U: number } | null; etiqueta: string } = $props();

  const W = 600;
  const H = 200;
  const lo = $derived(Math.min(h.bordes[0] ?? 0, min ?? Infinity, medida ? medida.valor - medida.U : Infinity));
  const hi = $derived(Math.max(h.bordes[h.bordes.length - 1] ?? 1, max ?? -Infinity, medida ? medida.valor + medida.U : -Infinity));
  const x = (v: number) => (hi > lo ? ((v - lo) / (hi - lo)) * W : W / 2);
  const tope = $derived(Math.max(1, ...h.cuentas));
  const dentro = (a: number, b: number) => (min === undefined || a >= min - 1e-12) && (max === undefined || b <= max + 1e-12);
  // (the ends of the band and of the data; one too close to a label already kept — a seventh of the width — is left out)
  const marcas = $derived.by(() => {
    const r: number[] = [];
    for (const v of [...(min !== undefined ? [min] : []), ...(max !== undefined ? [max] : []), lo, hi]) if (r.every((w) => Math.abs(x(w) - x(v)) > W / 7)) r.push(v);
    return r.sort((a, b) => a - b);
  });
  const fmt = (v: number) => formatoValor(v, unidad, 3, false);
</script>

<figure class="hist" data-histograma>
  <svg viewBox={`0 -6 ${W} ${H + 28}`} role="img" aria-label={etiqueta} preserveAspectRatio="none">
    {#if min !== undefined || max !== undefined}
      <rect class="banda" x={x(min ?? lo)} y="0" width={Math.max(0, x(max ?? hi) - x(min ?? lo))} height={H} />
      {#if min !== undefined}<line class="borde" x1={x(min)} x2={x(min)} y1="0" y2={H} />{/if}
      {#if max !== undefined}<line class="borde" x1={x(max)} x2={x(max)} y1="0" y2={H} />{/if}
    {/if}
    {#each h.cuentas as c, i (i)}
      {@const a = h.bordes[i]!}
      {@const b = h.bordes[i + 1]!}
      <rect class="barra" class:fuera={!dentro(a, b)} x={x(a) + 1} y={H - (c / tope) * H} width={Math.max(1, x(b) - x(a) - 2)} height={(c / tope) * H} />
    {/each}
    {#if medida}
      <line class="medida" x1={x(medida.valor)} x2={x(medida.valor)} y1="-6" y2={H} />
      <line class="bigote" x1={x(medida.valor - medida.U)} x2={x(medida.valor + medida.U)} y1="4" y2="4" />
    {/if}
    <line class="eje" x1="0" x2={W} y1={H} y2={H} />
  </svg>
  <div class="marcas" aria-hidden="true">
    {#each marcas as m (m)}<span style:left={`${((x(m) / W) * 100).toFixed(2)}%`}>{fmt(m)}</span>{/each}
  </div>
</figure>

<style>
  .hist {
    margin: 0;
    display: grid;
    gap: 2px;
  }
  svg {
    width: 100%;
    height: 200px;
    display: block;
  }
  .banda {
    fill: var(--v11-bien-tinte);
  }
  .borde {
    stroke: var(--v11-bien);
    stroke-width: 2;
    stroke-dasharray: 6 4;
    vector-effect: non-scaling-stroke;
  }
  .barra {
    fill: var(--v11-azul);
  }
  .barra.fuera {
    fill: var(--v11-naranja);
  }
  .eje {
    stroke: var(--v11-borde);
    vector-effect: non-scaling-stroke;
  }
  .medida {
    stroke: var(--v11-tinta);
    stroke-width: 2;
    vector-effect: non-scaling-stroke;
  }
  .bigote {
    stroke: var(--v11-tinta);
    stroke-width: 3;
    vector-effect: non-scaling-stroke;
  }
  .marcas {
    position: relative;
    height: 18px;
    font: 400 12px var(--v11-mono);
    color: var(--v11-tinta-suave);
  }
  .marcas span {
    position: absolute;
    transform: translateX(-50%);
    white-space: nowrap;
  }
  .marcas span:first-child {
    transform: none;
  }
  .marcas span:last-child {
    transform: translateX(-100%);
  }
</style>
