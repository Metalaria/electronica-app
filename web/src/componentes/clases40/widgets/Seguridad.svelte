<script lang="ts">
  // 4.0 (app40b, owner's point 13): «Antes de medir» (CONTRATO_CLASES.md §5.3 seguridad): CAT categories, isolation and
  // grounds tied to the instruments of the learner's bench. The texts are the book's own blocks (the compiler copies
  // them, with the reader's route of their section); a label the book does not have yet is shown as a reference to
  // edition 4.6; with the FNIRSI, the owner's note that its multimeter's isolation from the USB ground is not verified
  // (lib/clases40/widgets/seguridad.ts). app40f: each block is shown as what it is, a literal quotation of the book
  // (between «», in a quotation's style, with its section), so that its «tú» reads as the book's and not the app's.
  import { onMount } from 'svelte';
  import type { PropsWidget40 } from '../../../lib/clases40/tipos';
  import Cabecera from './partes/Cabecera.svelte';
  import { AISLAMIENTO_FNIRSI, NOMBRE_INSTRUMENTO, bloquesAMostrar, etiquetasDe, instrumentosDe, pieCita, type DatosSeguridad } from '../../../lib/clases40/widgets/seguridad';
  import { conNumerosImpresos } from '../../../lib/datos';
  import { cargarEleccion, eleccionActual } from '../../../lib/banco30/eleccion.svelte';

  let { tarjeta, clase, valores, estado, guardar, completar, proyectando }: PropsWidget40 = $props();

  const datos = $derived(tarjeta.datos as Partial<DatosSeguridad> | null);
  const completa = $derived(!!datos && Array.isArray(datos.referencias));
  const d = $derived(datos as DatosSeguridad);
  const hecha = $derived(!!(estado && typeof estado === 'object' && (estado as { leida?: boolean }).leida));

  onMount(() => void cargarEleccion());
  const instrumentos = $derived(completa ? instrumentosDe(d, eleccionActual()) : []);
  const bloques = $derived(completa ? bloquesAMostrar(d, instrumentos) : []);
  const etiquetas = $derived(completa ? etiquetasDe(d) : []);

  function leida() {
    guardar({ leida: true });
    // (a card that is only read: done, no XP)
    completar({ resumen: 'Seguridad leída' });
  }
</script>

{#if !completa}
  <p class="nota21" data-seguridad-vacia>Esta parte de la clase todavía no tiene su contenido.</p>
{:else}
  <Cabecera {tarjeta} {valores} modelo={clase.modelo} fase="Seguridad al medir" />
  <div class="seguridad" data-seguridad>
    <p class="nota21">Su banco: {instrumentos.length ? instrumentos.map((i) => NOMBRE_INSTRUMENTO[i]).join(' y ') : 'ningún aparato elegido'}. Lo que dice el libro, con sus palabras:</p>
    <ul class="bloques">
      {#each bloques as b (b.clave)}
        <li data-bloque-seguridad={b.clave} data-instrumento={b.instrumento ?? ''}>
          {#if b.instrumento}<span class="etiqueta21">{NOMBRE_INSTRUMENTO[b.instrumento]}</span>{/if}
          <figure class="cita-libro">
            <blockquote>«{b.texto}»</blockquote>
            <figcaption class="pie" data-pie-cita>{pieCita(b)} <a href={b.ruta} class="enlace">Leer en el libro</a></figcaption>
          </figure>
        </li>
      {/each}
    </ul>
    {#if etiquetas.length}
      <ul class="etiquetas">
        {#each etiquetas as e (e.etiqueta)}
          <li data-etiqueta={e.etiqueta}>
            {#if e.existe && e.parte}
              <a href={`#/${e.parte}/${e.etiqueta}`}>Sección {e.num} del libro</a>
            {:else}
              <span class="nota21">La edición 4.6 del libro añade la sección «{e.etiqueta}»: todavía no está en esta copia del libro.</span>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
    {#if instrumentos.includes('fnirsi')}
      <p class="aviso21" data-aislamiento-fnirsi>{conNumerosImpresos(AISLAMIENTO_FNIRSI)}</p>
    {/if}
    {#if !proyectando && !hecha}<button type="button" class="boton" onclick={leida} data-seguridad-leida>Entendido</button>{/if}
  </div>
{/if}

<style>
  .seguridad {
    display: grid;
    gap: 10px;
    justify-items: start;
    min-width: 0;
  }
  .bloques,
  .etiquetas {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 12px;
    width: 100%;
  }
  .cita-libro {
    margin: 4px 0;
    padding: 8px 12px;
    border-left: 3px solid var(--acento-borde);
    background: var(--acento-tinte);
    border-radius: 0 10px 10px 0;
  }
  blockquote {
    margin: 0;
    font-family: var(--v11-titular, inherit);
    font-style: italic;
    font-size: 15px;
    line-height: 1.5;
  }
  .pie {
    margin-top: 6px;
    font-size: 13px;
    color: var(--tinta-suave);
  }
  .enlace {
    font-size: 13px;
  }
</style>
