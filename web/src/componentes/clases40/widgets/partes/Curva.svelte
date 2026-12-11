<script lang="ts">
  // 4.0 (app40b): a small drawing of a simulated curve (the output of «Rompa el último supuesto»): its points as one
  // line over the zero axis, scaled to the box. Decorative next to the numbers that say the same (aria-label).
  let { t, v, etiqueta }: { t: number[]; v: number[]; etiqueta: string } = $props();

  const W = 300;
  const H = 90;
  const puntos = $derived.by(() => {
    if (!t.length) return '';
    const t1 = t[t.length - 1] || 1;
    const m = Math.max(1e-12, ...v.map((x) => Math.abs(x)));
    return t.map((x, i) => `${((x / t1) * W).toFixed(1)},${(H / 2 - (v[i]! / m) * (H / 2 - 4)).toFixed(1)}`).join(' ');
  });
</script>

<svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={etiqueta} class="curva" preserveAspectRatio="none">
  <line x1="0" y1={H / 2} x2={W} y2={H / 2} class="eje" />
  <polyline points={puntos} class="linea" />
</svg>

<style>
  .curva {
    width: 100%;
    height: 90px;
    display: block;
  }
  .eje {
    stroke: var(--v11-linea);
    stroke-width: 1;
  }
  .linea {
    fill: none;
    stroke: var(--v11-violeta);
    stroke-width: 2;
    vector-effect: non-scaling-stroke;
  }
</style>
