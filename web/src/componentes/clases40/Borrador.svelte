<script lang="ts">
  // 4.0: the strip of a class whose content is still a draft (estado: borrador in its file).
  let { estado }: { estado: string } = $props();
</script>

{#if estado !== 'final'}
  <p class="borrador40" data-borrador40>Borrador: contenido provisional. Lo definitivo se escribe desde la edición 4.6 del libro.</p>
{/if}

<style>
  .borrador40 {
    margin: 0;
    padding: 8px 14px;
    border-radius: 12px;
    background: var(--ambar-tinte);
    color: var(--ambar);
    font-size: 13px;
    font-weight: 600;
  }
</style>
