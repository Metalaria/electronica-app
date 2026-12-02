<script lang="ts">
  // 2.4: a small X-Y chart for the bench practices (appendix M): points and lines of up to four series, linear or
  // logarithmic axes, the theme's colours. Plain SVG, scales with its box.
  import type { SerieXY } from './grafica';

  let {
    series,
    ejeX,
    ejeY,
    alto = 220,
    etiqueta,
  }: {
    series: SerieXY[];
    ejeX: { titulo: string; log?: boolean; formato?: (v: number) => string };
    ejeY: { titulo: string; log?: boolean; formato?: (v: number) => string };
    alto?: number;
    /** Accessible name of the chart. */
    etiqueta: string;
  } = $props();

  const ANCHO = 360;
  const M = { i: 52, d: 10, a: 10, b: 38 };
  const COLORES = ['var(--acento)', 'var(--ambar)', 'var(--mal)', 'var(--bien)'];

  const todos = $derived(series.flatMap((s) => s.puntos).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y) && (!ejeX.log || x > 0) && (!ejeY.log || y > 0)));
  function dominio(v: number[], log?: boolean): [number, number] {
    if (!v.length) return [0, 1];
    let a = Math.min(...v);
    let b = Math.max(...v);
    if (log) return [Math.log10(a) - 0.05, Math.log10(b) + 0.05];
    if (a === b) {
      a -= Math.abs(a) * 0.05 || 1;
      b += Math.abs(b) * 0.05 || 1;
    }
    const m = (b - a) * 0.06;
    return [a - m, b + m];
  }
  const dx = $derived(dominio(todos.map((p) => p[0]), ejeX.log));
  const dy = $derived(dominio(todos.map((p) => p[1]), ejeY.log));
  const px = (x: number) => M.i + (((ejeX.log ? Math.log10(x) : x) - dx[0]) / (dx[1] - dx[0])) * (ANCHO - M.i - M.d);
  const py = (y: number) => alto - M.b - (((ejeY.log ? Math.log10(y) : y) - dy[0]) / (dy[1] - dy[0])) * (alto - M.a - M.b);

  function marcas(d: [number, number], log?: boolean): number[] {
    if (log) {
      const r: number[] = [];
      for (let e = Math.floor(d[0]); e <= Math.ceil(d[1]); e++) if (e >= d[0] && e <= d[1]) r.push(10 ** e);
      return r.length >= 2 ? r : [10 ** d[0], 10 ** d[1]];
    }
    const paso0 = (d[1] - d[0]) / 4;
    const e = 10 ** Math.floor(Math.log10(paso0));
    const paso = [1, 2, 5, 10].map((k) => k * e).find((k) => k >= paso0) ?? paso0;
    const r: number[] = [];
    for (let v = Math.ceil(d[0] / paso) * paso; v <= d[1] + 1e-12; v += paso) r.push(Math.abs(v) < paso * 1e-9 ? 0 : v);
    return r;
  }
  const fmt = (v: number) => (Math.abs(v) >= 1000 || (Math.abs(v) < 0.01 && v !== 0) ? v.toExponential(0) : String(+v.toPrecision(3))).replace('.', ',').replace('-', '−');
</script>

<figure class="gxy">
  <svg viewBox={`0 0 ${ANCHO} ${alto}`} role="img" aria-label={etiqueta}>
    {#each marcas(dx, ejeX.log) as v (v)}
      <line x1={px(v)} x2={px(v)} y1={M.a} y2={alto - M.b} class="rejilla" />
      <text x={px(v)} y={alto - M.b + 13} text-anchor="middle">{(ejeX.formato ?? fmt)(v)}</text>
    {/each}
    {#each marcas(dy, ejeY.log) as v (v)}
      <line x1={M.i} x2={ANCHO - M.d} y1={py(v)} y2={py(v)} class="rejilla" />
      <text x={M.i - 4} y={py(v) + 3} text-anchor="end">{(ejeY.formato ?? fmt)(v)}</text>
    {/each}
    <rect x={M.i} y={M.a} width={ANCHO - M.i - M.d} height={alto - M.a - M.b} class="marco" />
    {#each series as s, k (s.nombre)}
      {@const pts = s.puntos.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y) && (!ejeX.log || x > 0) && (!ejeY.log || y > 0))}
      {#if s.linea && pts.length > 1}
        <polyline points={pts.map(([x, y]) => `${px(x)},${py(y)}`).join(' ')} fill="none" stroke={COLORES[s.color ?? k % 4]} stroke-width="1.6" />
      {/if}
      {#each pts as [x, y], i (i)}
        <circle cx={px(x)} cy={py(y)} r="2.6" fill={s.huecos ? 'none' : COLORES[s.color ?? k % 4]} stroke={COLORES[s.color ?? k % 4]} stroke-width="1.2" />
      {/each}
    {/each}
    <text x={(M.i + ANCHO - M.d) / 2} y={alto - 6} text-anchor="middle" class="titulo">{ejeX.titulo}</text>
    <text x="10" y={(M.a + alto - M.b) / 2} text-anchor="middle" class="titulo" transform={`rotate(-90 10 ${(M.a + alto - M.b) / 2})`}>{ejeY.titulo}</text>
  </svg>
  {#if series.length > 1}
    <figcaption>
      {#each series as s, k (s.nombre)}
        <span class="ley"><span class="pt" class:hueco={s.huecos} style={`--c:${COLORES[s.color ?? k % 4]}`}></span>{s.nombre}</span>
      {/each}
    </figcaption>
  {/if}
</figure>

<style>
  .gxy {
    margin: 8px 0 12px;
  }
  svg {
    display: block;
    width: 100%;
    height: auto;
    max-width: 640px;
    font-family: var(--sans);
  }
  text {
    font-size: 9.5px;
    fill: var(--tinta-suave);
  }
  .titulo {
    font-size: 10.5px;
    fill: var(--tinta);
  }
  .rejilla {
    stroke: var(--linea-suave, var(--linea));
    stroke-width: 0.6;
  }
  .marco {
    fill: none;
    stroke: var(--linea);
  }
  figcaption {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
    font-size: 13px;
    color: var(--tinta-suave);
  }
  .ley {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .pt {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--c);
    border: 1.5px solid var(--c);
  }
  .pt.hueco {
    background: none;
  }
</style>
