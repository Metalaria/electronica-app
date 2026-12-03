<script lang="ts">
  // 3.0 (owner, 3-dic-2026, point 1): the real state of each instrument of the bench, always visible where the bench is
  // used (Banco, the practices, the full-screen bench view, the measurement orders). Only what the app really knows,
  // and what it does not know said so (lib/banco30/estado.ts). It reads the two connections the app already has; it
  // opens nothing. The instruments the user left out of his bench (lib/banco30/eleccion.ts) are said to be left out.
  import { onMount } from 'svelte';
  import { cargarEleccion, aparatosBanco } from '../../lib/banco30/eleccion.svelte';
  import { TITULO_APARATOS } from '../../lib/banco30/eleccion';
  // 3.0 (point 6): the same cards as the bench strip and the header's chip (lib/banco30/estado-vivo.svelte.ts)
  import { conectar, desconectar, tarjetasBanco } from '../../lib/banco30/estado-vivo.svelte';
  let {
    compacto = false,
    conCambiar = true,
    conConectar = false,
    nivel = 3,
  }: {
    /** Only the essentials (one line per instrument and its reading); the rest under «Detalles». */
    compacto?: boolean;
    /** A link to «Banco» to change the choice. */
    conCambiar?: boolean;
    /** 3.0: «Conectar» for an instrument of the bench not connected, «Desconectar» for one connected. */
    conConectar?: boolean;
    /** Heading level of each instrument's name (the page's outline: 2 right under its h1). */
    nivel?: 2 | 3 | 4;
  } = $props();
  let ahora = $state(Date.now());
  onMount(() => {
    void cargarEleccion().catch(() => undefined);
    const t = setInterval(() => (ahora = Date.now()), 500);
    return () => clearInterval(t);
  });
  const tarjetas = $derived(tarjetasBanco(ahora));
  /** The essentials of the compact strip. */
  const ESENCIALES = new Set(['modo', 'multimetro', 'funcion', 'frecuencia-real', 'salida', 'enlace']);
</script>

<section class="ea" class:compacto aria-label="Estado de sus aparatos" data-estado-aparatos={aparatosBanco()}>
  {#if conCambiar}
    <!-- (3.0: without «Cambiar» the choice is right above, in the bench's panel) -->
    <p class="ea-banco">
      <span>Su banco: <strong data-eleccion-texto>{TITULO_APARATOS[aparatosBanco()]}</strong>.</span>
      <a href="#/banco" data-cambiar-aparatos>Cambiar</a>
    </p>
  {/if}
  <div class="ea-tarjetas">
    {#each tarjetas as t (t.instrumento)}
      <article class="ea-t" data-tarjeta-estado={t.instrumento} data-situacion={t.situacion} aria-labelledby={`ea-${t.instrumento}`}>
        <header>
          <svelte:element this={`h${nivel}`} class="ea-h" id={`ea-${t.instrumento}`}>{t.titulo}</svelte:element>
          {#if t.lectura}<span class="ea-lectura" class:apagada={!t.vivo} data-lectura-estado>{t.lectura}</span>{/if}
        </header>
        <p class="ea-estado">{t.estado}</p>
        {#if t.aviso}<p class="ea-aviso" data-aviso-estado>{t.aviso}</p>{/if}
        {#if t.lineas.length}
          {#if compacto}
            <dl class="ea-lineas">
              {#each t.lineas.filter((l) => ESENCIALES.has(l.id)) as l (l.id)}
                <div data-linea={l.id} class:desconocido={l.desconocido}><dt>{l.etiqueta}</dt><dd>{l.valor}</dd></div>
              {/each}
            </dl>
            <details class="ea-mas">
              <summary>Detalles</summary>
              <dl class="ea-lineas">
                {#each t.lineas.filter((l) => !ESENCIALES.has(l.id)) as l (l.id)}
                  <div data-linea={l.id} class:desconocido={l.desconocido}><dt>{l.etiqueta}</dt><dd>{l.valor}</dd></div>
                {/each}
              </dl>
            </details>
          {:else}
            <dl class="ea-lineas">
              {#each t.lineas as l (l.id)}
                <div data-linea={l.id} class:desconocido={l.desconocido}><dt>{l.etiqueta}</dt><dd>{l.valor}</dd></div>
              {/each}
            </dl>
          {/if}
        {/if}
        {#if conConectar && t.enBanco && (t.situacion === 'sin-conectar' || t.situacion === 'error')}
          <button type="button" class="boton pequeno" onclick={() => conectar(t.instrumento)} data-conectar={t.instrumento}>
            Conectar el {t.instrumento === 'fnirsi' ? 'FNIRSI' : 'Brymen'}
          </button>
        {:else if conConectar && t.enBanco && (t.situacion === 'conectado' || t.situacion === 'conectando')}
          <button type="button" class="boton pequeno" onclick={() => desconectar(t.instrumento)} data-desconectar={t.instrumento}>
            Desconectar el {t.instrumento === 'fnirsi' ? 'FNIRSI' : 'Brymen'}
          </button>
        {/if}
      </article>
    {/each}
  </div>
</section>

<style>
  .ea {
    display: flex;
    flex-direction: column;
    gap: 8px;
    font-family: var(--sans);
  }
  .ea-banco {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 12px;
    margin: 0;
    font-size: 15px;
  }
  .ea-banco a {
    color: var(--a21, currentColor);
    font-weight: 600;
  }
  .ea-tarjetas {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
    gap: 12px;
  }
  .ea-t {
    min-width: 0;
    padding: 12px 14px;
    border: 1px solid var(--linea);
    border-radius: 12px;
    background: var(--superficie);
  }
  .ea-t[data-situacion='no-usado'] {
    opacity: 0.75;
  }
  .ea-t header {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 4px 12px;
  }
  .ea-t :global(.ea-h) {
    margin: 0;
    font-size: 16px;
    font-weight: 700;
  }
  .ea-lectura {
    font-variant-numeric: tabular-nums;
    font-size: 20px;
    font-weight: 700;
    overflow-wrap: anywhere;
  }
  .ea-lectura.apagada {
    color: var(--tinta-suave);
  }
  .ea-estado,
  .ea-aviso {
    margin: 4px 0 0;
    font-size: 14px;
    overflow-wrap: anywhere;
  }
  .ea-aviso {
    font-weight: 600;
  }
  .ea-lineas {
    margin: 8px 0 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 14px;
  }
  .ea-lineas div {
    display: grid;
    grid-template-columns: minmax(7em, 34%) 1fr;
    gap: 8px;
  }
  .ea-lineas dt {
    color: var(--tinta-suave);
  }
  .ea-lineas dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .ea-lineas .desconocido dd {
    font-style: italic;
    color: var(--tinta-suave);
  }
  .ea-mas summary {
    min-height: 32px;
    padding-top: 6px;
    font-size: 14px;
    cursor: pointer;
  }
  .compacto .ea-t {
    padding: 8px 12px;
  }
</style>
