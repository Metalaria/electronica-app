<script lang="ts">
  import type { BTabla } from '../lib/tipos';
  import { prepararHtml, textoPlano } from '../lib/datos';
  // 3.0: the living book — the author's measured data of this table and «Volver a medir con su banco»
  import DatosMedidos from './libro-vivo/DatosMedidos.svelte';

  let { bloque, indice }: { bloque: BTabla; indice?: number } = $props();

  const cabecera = $derived(bloque.cabecera !== false && bloque.filas.length > 1 ? bloque.filas[0] : null);
  const cuerpo = $derived(cabecera ? bloque.filas.slice(1) : bloque.filas);
  // a name of its own (axe: several regions called just «Tabla» on one page): its number, its caption or its headers
  const nombre = $derived(
    bloque.num
      ? `Tabla ${bloque.num}`
      : textoPlano(bloque.pie) ||
          (cabecera ? `Tabla: ${cabecera.map((c) => textoPlano(c)).filter(Boolean).join(', ')}`.slice(0, 90) : '') ||
          'Tabla',
  );

  function alinear(k: number): string {
    const a = bloque.align?.[k] ?? 'left';
    return a === 'right' || a === 'center' ? a : 'left';
  }
</script>

<figure class="tabla" id={bloque.label || undefined} data-b={indice}>
  {#if bloque.num || bloque.pie}
    <figcaption class="pie">
      {#if bloque.num}<span class="rot">Tabla {bloque.num} —</span>{/if}
      {@html prepararHtml(bloque.pie)}
    </figcaption>
  {/if}
  <!-- 0.12 QA: always reachable with the keyboard (it may scroll), as a named group, not a region: every table was a
       region named by its headers, and two with the same headers on one page were two landmarks with one name (axe
       «landmark-unique», cap31 and cap46). Not only while it overflows (desplazable): a table that overflowed by 2 px
       once its cells had grown was not seen (cap00 on the phone). -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="tabla-scroll" tabindex="0" role="group" aria-label={nombre}>
    <table>
      {#if cabecera}
        <thead>
          <tr>
            <!-- (an empty corner cell is not a column header: axe «empty-table-header», 0.12 QA) -->
            {#each cabecera as c, k (k)}{#if textoPlano(c).trim() || /<(img|svg|math)\b/i.test(c)}<th scope="col" style:text-align={alinear(k)}>{@html prepararHtml(c)}</th>{:else}<td></td>{/if}{/each}
          </tr>
        </thead>
      {/if}
      <tbody>
        {#each cuerpo as fila, j (j)}
          <tr>
            {#each fila as c, k (k)}<td style:text-align={alinear(k)}>{@html prepararHtml(c)}</td>{/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  {#if bloque.label}<DatosMedidos label={bloque.label} num={bloque.num ?? null} tipo="tabla" />{/if}
</figure>
