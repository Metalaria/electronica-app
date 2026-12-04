<script lang="ts" module>
  import { FORMAS_PRACTICA, rutaForma, type FormaPractica } from '../../lib/navegacion30';

  /** The names of the five ways, in the order of «Cómo la hace». */
  export const NOMBRE_FORMA: Record<FormaPractica, string> = {
    banco: 'Banco virtual',
    laboratorio: 'Laboratorio guiado',
    protoboard: 'Protoboard virtual',
    montaje: 'Su protoboard',
    medir: 'Medir con su banco',
  };
  export { FORMAS_PRACTICA, rutaForma };
</script>

<script lang="ts">
  // 3.0 (point 6): one practice of printed chapter 21, one page. The five ways of doing practice n were five pages
  // with nothing joining them; each keeps its address (the book's QR codes open #/instrumentos/practica/<n>) and now
  // shows inside this frame: «Prácticas › Práctica n», the practice's title (the book's), where it is in the book, and
  // «Cómo la hace» with the five ways and how far the guided lab went. The way itself is the page under it, unchanged.
  import type { Snippet } from 'svelte';
  import { onMount } from 'svelte';
  import { app } from '../../lib/estado.svelte';
  import { prepararSalto } from '../../lib/ruta.svelte';
  import { PRACTICA_DE_SECCION, PASOS_LAB } from '../instrumentos/practicas/mapa';
  import { cargarLaboratorio, registroLab } from '../../lib/laboratorio.svelte';

  let { n, forma, children }: { n: number; forma: FormaPractica; children: Snippet } = $props();

  let lista: HTMLUListElement | undefined = $state();
  onMount(() => {
    void cargarLaboratorio().catch(() => undefined);
    // the phone: the row of ways keeps the current one in view (as the header's tabs do)
    const a = lista?.querySelector<HTMLElement>('[aria-current="page"]');
    if (lista && a && lista.scrollWidth > lista.clientWidth) lista.scrollLeft = a.offsetLeft + a.offsetWidth - lista.clientWidth + 16 - lista.offsetLeft;
  });

  const seccion = $derived(Object.keys(PRACTICA_DE_SECCION).find((s) => PRACTICA_DE_SECCION[s] === n) ?? '');
  const info = $derived(app.indice?.partes['cap22']?.secciones?.find((s) => s.label === seccion));
  /** The book's title without its «Práctica n — ». */
  const titulo = $derived(info ? info.titulo.replace(/^Práctica \d+\s*[—–-]\s*/, '') : `Práctica ${n}`);
  const capitulo = $derived(String(app.indice?.partes['cap22']?.num ?? '21'));
  const avanceLab = $derived.by(() => {
    const r = registroLab(n);
    const total = PASOS_LAB[n] ?? 0;
    if (!r || !total) return '';
    return r.c ? 'hecho' : r.h.length ? `${Math.min(r.h.length, total)}/${total}` : '';
  });
  const hay = (m: number) => Object.values(PRACTICA_DE_SECCION).includes(m);
</script>

<div class="marco-practica" data-marco-practica={n} data-forma={forma}>
  <header class="cabeza-practica">
    <nav class="miga" aria-label="Ruta"><a href="#/instrumentos">Prácticas</a> › <span>Práctica {n}</span></nav>
    <h1 class="titulo21" tabindex="-1">{titulo}</h1>
    <p class="libro">
      Práctica {n} · Capítulo {capitulo}{info?.num ? `, sección ${info.num}` : ''}
      {#if seccion}· <a href={`#/cap22/${seccion}`} onclick={() => prepararSalto({ texto: `Volver a la práctica ${n}` })} data-leer-practica>Leer en el libro</a>{/if}
    </p>
    <nav class="como" aria-labelledby="como-la-hace">
      <h2 class="etiqueta21" id="como-la-hace">Cómo la hace</h2>
      <ul class="formas" bind:this={lista}>
        {#each FORMAS_PRACTICA as f (f)}
          <li>
            <a class="forma" class:activa={f === forma} href={rutaForma(f, n)} aria-current={f === forma ? 'page' : undefined} data-forma-practica={f}>
              {NOMBRE_FORMA[f]}{#if f === 'laboratorio' && avanceLab}<span class="av">{avanceLab === 'hecho' ? ' · hecho' : ` · ${avanceLab}`}</span>{/if}
            </a>
          </li>
        {/each}
      </ul>
    </nav>
  </header>

  {@render children()}

  <nav class="vecinas" aria-label="Otras prácticas">
    {#if hay(n - 1)}<a class="boton" href={rutaForma(forma, n - 1)} data-practica-anterior>‹ Práctica {n - 1}</a>{/if}
    <a class="boton" href="#/instrumentos">Todas las prácticas</a>
    {#if hay(n + 1)}<a class="boton" href={rutaForma(forma, n + 1)} data-practica-siguiente>Práctica {n + 1} ›</a>{/if}
  </nav>
</div>

<style>
  .marco-practica {
    font-family: var(--sans);
  }
  .cabeza-practica,
  .vecinas {
    max-width: 1500px;
    margin: 0 auto;
    padding: var(--e21-4) var(--e21-margen) 0;
  }
  .cabeza-practica {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .miga,
  .libro {
    margin: 0;
    color: var(--v11-tinta-suave);
    font-size: 15px;
  }
  /* (links inside a line of text are underlined: axe link-in-text-block) */
  .miga a,
  .libro a {
    color: var(--a21);
    text-underline-offset: 2px;
  }
  .como {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: var(--e21-2);
  }
  .formas {
    display: flex;
    gap: 8px;
    margin: 0;
    padding: 0 0 2px;
    overflow-x: auto;
    list-style: none;
    scrollbar-width: none;
  }
  .formas::-webkit-scrollbar {
    display: none;
  }
  /* (the phone scrolls the row; from a tablet up, the five ways wrap instead of hiding the last one) */
  @media (min-width: 600px) {
    .formas {
      flex-wrap: wrap;
      overflow-x: visible;
    }
  }
  .forma {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 0 14px;
    border: 1px solid var(--v11-linea);
    border-radius: 12px;
    color: var(--v11-tinta);
    font-size: 14.5px;
    font-weight: 500;
    text-decoration: none;
    white-space: nowrap;
  }
  .forma:hover {
    border-color: var(--v11-borde);
  }
  .forma .av {
    margin-left: 4px;
    color: var(--v11-tinta-suave);
    font-size: 13px;
  }
  .forma.activa {
    border-color: var(--a21);
    background: var(--a21-tinte);
    font-weight: 600;
  }
  .vecinas {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 8px;
    padding-bottom: var(--e21-6);
  }
  @media (pointer: coarse) {
    .forma {
      min-height: 48px;
    }
  }
</style>
