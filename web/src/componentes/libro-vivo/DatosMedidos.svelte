<script lang="ts">
  // 3.0 (owner's point 4): the living book in the reader. Under a figure or table of the book that holds measured data
  // (web/public/libro/figuras-medidas.json, lib/libro-vivo/figura-viva.ts), its numbers as the author measured them —
  // from that one file, never typed in the app — drawn and listed; and, when the figure has a recipe, «Volver a medir
  // con su banco».
  // 3.0 (point 6): measuring again is one screen, the figure's measurement order (#/banco/ordenes/<id>, «Medir ›
  // Medidas»): the reader's button leads there, and the order shows this same block with the reader's series over the
  // author's, the difference and no verdict (the author's are of one unit of each instrument).
  import { onMount } from 'svelte';
  import type { FiguraMedida, ResultadoReceta } from '../../lib/banco30/tipos';
  import { cargarFiguras } from '../../lib/banco30/figuras';
  import { compararFigura, fechaFigura, figuraDeEtiqueta, gruposDeEjes, textoDiferencia, textoValor, type SerieComparada } from '../../lib/libro-vivo/figura-viva';
  import GraficaXY from '../banco24/GraficaXY.svelte';
  import type { SerieXY } from '../banco24/grafica';

  let {
    label,
    num = null,
    tipo = 'figura',
    resultado = null,
    enOrden = false,
  }: {
    label: string;
    num?: string | null;
    tipo?: 'figura' | 'tabla';
    /** 3.0: the reader's run of the figure's recipe (the measurement order's), drawn over the author's. */
    resultado?: ResultadoReceta | null;
    /** 3.0: shown in the measurement order itself (open, no link to it). */
    enOrden?: boolean;
  } = $props();

  let encontrada = $state<{ id: string; figura: FiguraMedida } | null>(null);
  // svelte-ignore state_referenced_locally
  let abierta = $state(enOrden);

  onMount(() => {
    let vivo = true;
    void cargarFiguras().then((f) => {
      if (vivo) encontrada = figuraDeEtiqueta(f, label);
    });
    return () => {
      vivo = false;
    };
  });

  const f = $derived(encontrada?.figura ?? null);
  const comparadas = $derived(f ? compararFigura(f, resultado) : []);
  const conSuyo = $derived(comparadas.some((s) => s.puntos.some((p) => p.ySuyo !== null)));
  const nombre = $derived(num ? `${tipo === 'tabla' ? 'la tabla' : 'la figura'} ${num}` : tipo === 'tabla' ? 'esta tabla' : 'esta figura');

  /** One chart and one table per y axis (a figure's panels in another unit go apart). */
  const grupos = $derived.by(() => {
    if (!f) return [];
    return gruposDeEjes(f).map((g, n) => {
      const ids = new Set(g.series.map((x) => x.id));
      const cmp = comparadas.filter((c) => ids.has(c.id));
      const series: SerieXY[] = g.series.map((x, k) => ({ nombre: `Autor: ${x.nombre}`, puntos: x.puntos, color: k % 2 === 0 ? 0 : 3, linea: f.ejes.x.escala !== 'categorias' }));
      cmp.forEach((c, k) => {
        const pts = c.puntos.filter((p) => p.xSuyo !== null && p.ySuyo !== null).map((p) => [p.xSuyo!, p.ySuyo!] as [number, number]);
        if (pts.length) series.push({ nombre: `Suyo: ${c.nombre}`, puntos: pts, color: k % 2 === 0 ? 1 : 2, linea: f.ejes.x.escala !== 'categorias' });
      });
      return { n, eje: g.eje, series, cmp, puntos: cmp.reduce((t, c) => t + c.puntos.length, 0) };
    });
  });

  /** Tables longer than this start folded (a record of minutes has hundreds of points). */
  const LARGA = 30;
  const conSuyoEn = (cmp: SerieComparada[]) => cmp.some((c) => c.puntos.some((p) => p.ySuyo !== null));

  const titulo = (m: string, u: string) => `${m ? m[0]!.toUpperCase() + m.slice(1) : ''}${u ? ` (${u})` : ''}`;
</script>

{#if f && encontrada}
  <details class="dm" bind:open={abierta} data-figura-medida={encontrada.id}>
    <summary data-abrir-datos-medidos>Datos medidos de {nombre}{f.receta ? ' · volver a medir con su banco' : ''}</summary>
    {#if abierta}
      <p class="nota" data-origen-autor>
        Medidas del autor del {fechaFigura(f.fecha)}, con un ejemplar de cada aparato; salen del mismo fichero de datos que usa el libro ({f.fuente}).
      </p>
      {#each grupos as g (g.n)}
        <GraficaXY
          series={g.series}
          etiqueta={`${f.titulo}${grupos.length > 1 ? ` (${g.eje.magnitud})` : ''}: ${resultado ? 'sus medidas sobre las del autor' : 'medidas del autor'}`}
          ejeX={{ titulo: titulo(f.ejes.x.magnitud, f.ejes.x.unidad), log: f.ejes.x.escala === 'log', formato: f.ejes.x.escala === 'categorias' ? (v: number) => textoValor(v, f.ejes.x) : undefined }}
          ejeY={{ titulo: titulo(g.eje.magnitud, g.eje.unidad), log: g.eje.escala === 'log' }}
        />
        {@const suyo = conSuyoEn(g.cmp)}
        <details class="puntos" open={g.puntos <= LARGA || suyo}>
          <summary>{g.puntos} {g.puntos === 1 ? 'punto' : 'puntos'}{grupos.length > 1 ? ` de ${g.eje.magnitud}` : ''}</summary>
          <!-- (a scrolling table is reachable by keyboard, as componentes/Tabla.svelte) -->
          <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
          <div class="tabla-cont" role="group" aria-label={`Datos de ${nombre}${grupos.length > 1 ? `: ${g.eje.magnitud}` : ''}`} tabindex="0">
            <table data-tabla-medida={g.n}>
              <thead>
                <tr>
                  <th scope="col">{titulo(f.ejes.x.magnitud, '') || 'x'}</th>
                  {#if g.cmp.length > 1}<th scope="col">Serie</th>{/if}
                  <th scope="col">Del autor</th>
                  {#if suyo}<th scope="col">Suyo</th><th scope="col">Diferencia</th>{/if}
                </tr>
              </thead>
              <tbody>
                {#each g.cmp as s (s.id)}
                  {#each s.puntos as p, i (i)}
                    <tr data-punto-medido={`${s.id}:${i}`}>
                      <th scope="row">{textoValor(p.xAutor, f.ejes.x)}</th>
                      {#if g.cmp.length > 1}<td class="izq">{s.nombre}</td>{/if}
                      <td>{textoValor(p.yAutor, g.eje)}</td>
                      {#if suyo}
                        <td data-suyo>{p.ySuyo === null ? '—' : textoValor(p.ySuyo, g.eje)}{#if p.manual}<span class="marca"> (a mano)</span>{:else if p.ySuyo !== null && !p.estable}<span class="marca"> (sin asentarse)</span>{/if}</td>
                        <td data-diferencia>{textoDiferencia(p.diferencia, g.eje)}</td>
                      {/if}
                    </tr>
                  {/each}
                {/each}
              </tbody>
            </table>
          </div>
        </details>
      {/each}
      {#if conSuyo}
        <p class="nota" data-sin-veredicto>
          Diferencia: lo suyo menos lo del autor, en el mismo punto (su frecuencia real puede separarse hasta un 2 % de la del autor). Los del autor son de
          un ejemplar de cada aparato, y no se sabe cuánto varían de una unidad a otra: la diferencia dice cuánto se separan, no si su aparato está bien o mal.
        </p>
        {#each comparadas.filter((s) => s.motivo) as s (s.id)}<p class="nota">{s.motivo}</p>{/each}
      {/if}

      {#if enOrden}
        <!-- (the order's page runs the recipe) -->
      {:else if f.receta}
        <a class="boton" href={`#/banco/ordenes/${encodeURIComponent(encontrada.id)}`} data-volver-a-medir>Volver a medir con su banco</a>
      {:else}
        <p class="nota" data-sin-receta>{f.sin_receta?.trim() || 'Esta figura no se puede volver a medir con la aplicación.'}</p>
      {/if}
    {/if}
  </details>
{/if}

<style>
  .dm {
    margin: 6px 0 14px;
    border: 1px solid var(--linea);
    border-radius: 8px;
    padding: 6px 12px;
    background: var(--fondo-suave, transparent);
  }
  summary {
    cursor: pointer;
    font-weight: 600;
    color: var(--titulos);
    padding: 4px 0;
  }
  .nota {
    color: var(--tinta-suave);
    font-size: 14px;
    line-height: 1.45;
    margin: 6px 0;
  }
  .tabla-cont {
    overflow-x: auto;
    max-width: 100%;
  }
  table {
    border-collapse: collapse;
    font-size: 14px;
    font-variant-numeric: tabular-nums;
  }
  th,
  td {
    border-bottom: 1px solid var(--linea);
    padding: 5px 8px;
    text-align: right;
    white-space: nowrap;
  }
  .izq,
  thead th:first-child,
  th[scope='row'] {
    text-align: left;
  }
  .puntos summary {
    cursor: pointer;
    font-size: 14px;
    color: var(--tinta-suave);
  }
  .marca {
    color: var(--tinta-suave);
    font-size: 12.5px;
  }
  .boton {
    margin: 8px 0;
  }
</style>
