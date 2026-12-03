<script lang="ts">
  // 2.4: «Guardar en el perfil del banco»: a result the reader accepts goes to his bench profile (lib/banco24/perfil),
  // replacing the one of the same kind; the band of tolerances and the practices use it from then on.
  import { aceptarEnPerfil, estadoPerfil } from '../../lib/banco24/perfil.svelte';
  import { fechaPerfil, type ItemPerfil } from '../../lib/banco24/perfil';
  // 2.5: what goes to the profile also goes to the bench notebook
  import { anotar } from '../../lib/cuaderno/cuaderno.svelte';
  import { entradaPerfil } from '../../lib/cuaderno/desde';

  let { id, item }: { id: string; item: ItemPerfil | null } = $props();
  let hecho = $state('');
  const anterior = $derived(estadoPerfil.items[id]);

  async function guardar() {
    if (!item) return;
    try {
      const guardado = { ...item, t: Date.now() };
      await aceptarEnPerfil(id, guardado);
      hecho = 'Guardado en el perfil de su banco.';
      await anotar(entradaPerfil(guardado))
        .then(() => (hecho = 'Guardado en el perfil de su banco y anotado en el cuaderno.'))
        .catch(() => undefined);
    } catch (e) {
      hecho = `No se pudo guardar: ${e instanceof Error ? e.message : String(e)}`;
    }
  }
</script>

{#if item}
  <div class="gp" data-guardar-perfil={id}>
    <p class="txt">{item.texto}</p>
    {#if anterior}<p class="ant">Ahora el perfil tiene: {anterior.texto} ({fechaPerfil(anterior.t)}). Guardar lo sustituye.</p>{/if}
    <button type="button" class="boton pequeno" onclick={() => void guardar()}>Guardar en el perfil del banco</button>
    {#if hecho}<span class="hecho" role="status">{hecho}</span>{/if}
  </div>
{/if}

<style>
  .gp {
    margin: 10px 0;
    padding: 10px 12px;
    border-left: 3px solid var(--acento);
    background: var(--acento-tinte);
    border-radius: 6px;
    font-size: 14px;
  }
  .txt {
    margin: 0 0 6px;
  }
  .ant {
    margin: 0 0 6px;
    color: var(--tinta-suave);
  }
  .hecho {
    margin-left: 8px;
    color: var(--tinta-suave);
  }
</style>
