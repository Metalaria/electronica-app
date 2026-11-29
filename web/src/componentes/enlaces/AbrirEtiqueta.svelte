<script lang="ts">
  // 2.3 (#/abrir/<label>): a label of the book's QR codes (epa://abrir/<label>, through docs/a/index.html). The page is
  // shown once the book's references are loaded (App.svelte), so it resolves at once: a known label replaces this
  // history entry with its route (the figure, section or exercise in the reader, the practice on the test bench), so
  // «Atrás» goes to wherever the reader was before; an unknown or invalid one stays here with a plain message and the
  // search.
  import SearchX from '@lucide/svelte/icons/search-x';
  import { app } from '../../lib/estado.svelte';
  import { ruta } from '../../lib/ruta.svelte';
  import { abrirBuscador } from '../../lib/acciones';
  import { registrar } from '../../lib/registro';
  import { normalizarEtiqueta, resolverEtiqueta } from '../../lib/etiquetas-libro';
  import { PRACTICA_DE_SECCION } from '../instrumentos/practicas/mapa';
  import Icono from '../Icono.svelte';

  const texto = $derived(ruta.ancla);
  const valida = $derived(normalizarEtiqueta(texto));
  const destino = $derived(resolverEtiqueta(texto, app.refs, PRACTICA_DE_SECCION));
  const edicion = $derived(app.indice?.edicion ?? '');

  $effect(() => {
    const d = destino;
    if (!d) {
      registrar('aviso', 'enlace', `etiqueta desconocida: ${valida ?? '(no válida)'}`);
      return;
    }
    registrar('info', 'enlace', `${d.label} → ${d.ruta}`);
    // (replaces this entry: the hashchange that follows makes the router read the destination)
    location.replace(d.ruta);
  });

  function buscar(): void {
    // (the label's own words, without its kind: «fig-5.3» → «5.3»)
    app.buscarTexto = valida ? valida.replace(/^[a-z]+-/, '') : '';
    abrirBuscador();
  }
</script>

<svelte:head><title>Enlace del libro · Electrónica Práctica Avanzada</title></svelte:head>

{#if !destino}
  <div class="abrir" data-abrir-desconocido={valida ?? ''}>
    <span class="icono" aria-hidden="true"><SearchX size={34} strokeWidth={1.8} /></span>
    <h1 tabindex="-1">No se encuentra lo que pide el enlace</h1>
    {#if valida}
      <p>
        El enlace del libro lleva a <code>{valida}</code>, pero el contenido de esta aplicación{edicion ? ` (edición ${edicion} del libro)` : ''}
        no tiene nada con esa etiqueta. Puede ser de una edición más reciente del libro: cuando actualice la aplicación, el enlace le llevará a su sitio.
      </p>
    {:else}
      <p>El enlace no es uno de los que imprime el libro, así que no lleva a ningún sitio de la aplicación.</p>
    {/if}
    <p>
      Mientras tanto, busque en «Buscar» el código que figura junto al código QR (por ejemplo, <strong>F&nbsp;5.3</strong> para la figura 5.3,
      <strong>S&nbsp;12.4</strong> para una sección o <strong>E&nbsp;13.1</strong> para un ejercicio).
    </p>
    <div class="botones">
      <button class="boton primario" onclick={buscar} data-abrir-buscar><Icono nombre="buscar" tam={18} /> Buscar en el libro</button>
      <a class="boton" href="#/">Ir al inicio</a>
    </div>
  </div>
{:else}
  <p class="espera" aria-live="polite">Abriendo…</p>
{/if}

<style>
  .abrir {
    max-width: 640px;
    margin: 0 auto;
    padding: 48px 24px 64px;
    font-family: var(--sans);
    color: var(--tinta);
  }
  @media (max-width: 600px) {
    .abrir {
      padding: 24px 16px 48px;
    }
  }
  .icono {
    display: inline-grid;
    place-items: center;
    width: 64px;
    height: 64px;
    border-radius: 50%;
    background: var(--v11-azul-tinte);
    color: var(--v11-azul);
  }
  h1 {
    margin: 16px 0 12px;
    color: var(--titulos);
    font-family: var(--titular);
    font-size: 26px;
    line-height: 1.2;
  }
  p {
    margin: 0 0 12px;
    font-size: 16px;
    line-height: 1.55;
  }
  code {
    font-family: var(--mono);
    font-size: 0.92em;
    overflow-wrap: anywhere;
  }
  .espera {
    padding: 48px 24px;
    color: var(--tinta-tenue);
    font-family: var(--sans);
    text-align: center;
  }
  .botones {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 20px;
  }
  .botones .boton {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    text-decoration: none;
  }
</style>
