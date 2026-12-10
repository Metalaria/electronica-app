<script lang="ts">
  // 4.0 (master classes): a figure of the book cited by a class («cap26#137»), drawn from the book's own file with its
  // number and caption, and a link to it in the reader.
  import { url } from '../../lib/datos';
  import { hrefCita } from '../../lib/clases40/datos';
  import type { CursoClases40 } from '../../lib/clases40/tipos';

  let { d, clave, grande = false }: { d: CursoClases40; clave: string; grande?: boolean } = $props();
  const f = $derived(d.libro[clave]?.figura ?? null);
</script>

{#if f}
  <figure class="figura40" class:grande data-figura40={clave}>
    <img src={url(f.src)} alt={f.pie} loading="lazy" decoding="async" />
    <figcaption>
      <a href={hrefCita(d, clave)}>Figura {f.num}</a>{#if !grande}: {f.pie}{/if}
    </figcaption>
  </figure>
{/if}

<style>
  .figura40 {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  img {
    width: 100%;
    height: auto;
    max-height: 260px;
    object-fit: contain;
    background: var(--placa);
    filter: var(--placa-filtro);
    border-radius: 12px;
    padding: 8px;
    box-sizing: border-box;
  }
  .grande img {
    max-height: 52vh;
  }
  figcaption {
    font-size: 13px;
    color: var(--tinta-suave);
    line-height: 1.45;
  }
</style>
