<script lang="ts">
  // 3.1 (owner, 4-dic-2026): «Dejar que la aplicación pulse teclas del FNIRSI», on by default, in the bench's panel.
  // It only matters with a link image that has the key orders (capabilities bit 7, patch 9 built with
  // `--key-orders`); the word is kept with the instruments chosen (store `banco-instrumentos`, synchronised:
  // lib/banco30/eleccion.ts). What the app may press is fixed in lib/fnirsi-real/teclas.ts: a change of mode, the
  // multimeter from Automático to voltage (and DC/AC there), HOLD off. No keypad.
  import { fnirsiReal } from '../../lib/fnirsi-real/conexion.svelte';
  import { bancoUsa, guardarTeclas, teclasPermitidas } from '../../lib/banco30/eleccion.svelte';

  const permitidas = $derived(teclasPermitidas());
  /** The connected link's image has them (null: not connected, not known). */
  const admite = $derived(fnirsiReal.estado === 'conectado' && fnirsiReal.info ? fnirsiReal.info.ordenesTecla : null);
  let error = $state('');

  async function cambiar(ev: Event) {
    const marcada = (ev.currentTarget as HTMLInputElement).checked;
    error = '';
    try {
      await guardarTeclas(marcada);
    } catch {
      error = 'No se ha podido guardar: vuelva a intentarlo.';
    }
  }
</script>

{#if fnirsiReal.disponible && bancoUsa('fnirsi')}
  <div class="tf" data-teclas-fnirsi>
    <label class="tf-casilla">
      <input type="checkbox" checked={permitidas} onchange={cambiar} data-permitir-teclas />
      <span>Dejar que la aplicación pulse teclas del FNIRSI</span>
    </label>
    <p class="tf-nota" data-teclas-admite={admite === null ? 'desconocido' : admite ? 'si' : 'no'}>
      {#if admite === null}
        Solo con la imagen del enlace del parche 9 hecha con órdenes de tecla: se sabe al conectar el FNIRSI.
      {:else if admite}
        Su FNIRSI las admite.{#if permitidas} Cuando una medida lo necesita, la aplicación cambia el modo, pone el multímetro en tensión desde Automático y quita el HOLD; nada más. Si no puede, se lo pide a usted y le dice por qué.{:else} La aplicación no pulsará ninguna: le pedirá los cambios a usted.{/if}
      {:else}
        La imagen de su enlace no las tiene: la aplicación le pide los cambios a usted.
      {/if}
    </p>
    {#if error}<p class="tf-error" role="alert">{error}</p>{/if}
  </div>
{/if}

<style>
  .tf {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-family: var(--sans);
  }
  .tf-casilla {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
    font-size: 15px;
    font-weight: 600;
    cursor: pointer;
  }
  .tf-casilla input {
    width: 20px;
    height: 20px;
    flex: none;
  }
  .tf-nota,
  .tf-error {
    margin: 0;
    font-size: 14px;
    color: var(--tinta-suave);
    overflow-wrap: anywhere;
  }
  .tf-error {
    color: var(--c-precaucion);
    font-weight: 600;
  }
</style>
