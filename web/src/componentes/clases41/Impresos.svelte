<script lang="ts">
  // 4.1 (owner's point 9): «Para imprimir» of a class — its notes as a PDF, and its exam simulation, diagnostic test and
  // project as sheets with their solutions apart (lib/clases41/impresos.ts). The same PDF on Windows, macOS, Android and
  // the browser: made in the app and saved with the system's dialog or downloaded (lib/clases41/impresos-app.ts).
  import FileDown from '@lucide/svelte/icons/file-down';
  import type { CursoClases40 } from '../../lib/clases40/tipos';
  import { NOMBRE_IMPRESO, impresosDe, type TipoImpreso } from '../../lib/clases41/impresos';

  let { d }: { d: CursoClases40 } = $props();

  const tipos = $derived(impresosDe(d));
  let trabajando = $state<TipoImpreso | null>(null);
  let mensaje = $state('');
  let fallo = $state(false);
  let sinGlifo = $state<string[]>([]);
  /** Figures of the book that did not load (a gap in the PDF), said like the missing glyphs. */
  let sinFigura = $state(0);
  let aviso = $state('');

  async function imprimir(t: TipoImpreso) {
    if (trabajando) return;
    trabajando = t;
    fallo = false;
    sinGlifo = [];
    sinFigura = 0;
    mensaje = 'Preparando el PDF…';
    // (the module is loaded inside the try: a chunk that does not load says so and frees the buttons; finding 9)
    let m: typeof import('../../lib/clases41/impresos-app') | null = null;
    try {
      m = await import('../../lib/clases41/impresos-app');
      const h = await m.exportarImpreso(d, t);
      sinGlifo = h.faltan;
      sinFigura = h.fallidos.length;
      aviso = sinFigura ? m.avisoFiguras(sinFigura) : '';
      mensaje = m.mensajeHecho(h);
    } catch (e) {
      fallo = true;
      mensaje = m ? m.mensajeFallo(e) : 'No se pudo hacer el PDF: no se ha podido cargar esta parte de la aplicación (¿sin conexión?). Vuelva a intentarlo.';
    } finally {
      trabajando = null;
    }
  }
</script>

<!-- (the class map puts it in its side box: its own styles are scoped there) -->
<div class="impresos41" data-impresos41={d.curso}>
  <p class="suave40">En PDF, igual en el ordenador, en la tableta y en el navegador. Las soluciones van en una hoja aparte.</p>
  <div class="botones41">
    {#each tipos as t (t)}
      <button type="button" class="boton pequeno" disabled={!!trabajando} onclick={() => void imprimir(t)} data-impreso={t}>
        <FileDown size={16} aria-hidden="true" />
        {trabajando === t ? 'Preparando…' : NOMBRE_IMPRESO[t]}
      </button>
    {/each}
  </div>
  <p class="suave40 estado41" class:fallo role={fallo ? 'alert' : 'status'} data-impreso-estado>{mensaje}</p>
  {#if sinGlifo.length}
    <p class="estado41 fallo" role="alert" data-impreso-sin-glifo>
      Atención: {sinGlifo.length === 1 ? 'un carácter' : `${sinGlifo.length} caracteres`} ({sinGlifo.map((c) => `«${c}»`).join(', ')}) no {sinGlifo.length === 1 ? 'está' : 'están'} en las fuentes de la aplicación y en el PDF {sinGlifo.length === 1 ? 'sale' : 'salen'} como «?».
    </p>
  {/if}
  {#if sinFigura}
    <p class="estado41 fallo" role="alert" data-impreso-sin-figura={sinFigura}>{aviso}</p>
  {/if}
</div>

<style>
  .impresos41 {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .suave40 {
    margin: 0;
    color: var(--tinta-suave);
    font-size: 14px;
  }
  .botones41 {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .botones41 .boton {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    text-align: left;
  }
  .estado41:empty {
    display: none;
  }
  .estado41.fallo {
    color: var(--error, #b3261e);
  }
</style>
