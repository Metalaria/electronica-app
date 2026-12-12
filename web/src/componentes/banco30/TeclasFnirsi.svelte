<script lang="ts">
  // 3.1 (owner, 4-dic-2026): «Dejar que la aplicación pulse teclas del FNIRSI», on by default, in the bench's panel.
  // It only matters with a link image that has the key orders (capabilities bit 7, patch 9 built with
  // `--key-orders`); the word is kept with the instruments chosen (store `banco-instrumentos`, synchronised:
  // lib/banco30/eleccion.ts). What the app may press is fixed in lib/fnirsi-real/teclas.ts: a change of mode, the
  // multimeter from Automático to voltage (and DC/AC there), HOLD off. No keypad.
  // 4.1 (owner, 11-dic-2026): and the generator's output on (the blue key held); and a second checkbox, «Bloquear el
  // teclado del FNIRSI mientras la aplicación mide», OFF by default, only with an image that has the lock (INFO [52]
  // bit 0), with the owner's two warnings next to it (lib/fnirsi-real/vigilancia.ts AVISO_BLOQUEO).
  import { fnirsiReal } from '../../lib/fnirsi-real/conexion.svelte';
  import { bancoUsa, bloqueoPermitido, guardarBloqueo, guardarTeclas, teclasPermitidas } from '../../lib/banco30/eleccion.svelte';
  import { AVISO_BLOQUEO } from '../../lib/fnirsi-real/vigilancia';

  const permitidas = $derived(teclasPermitidas());
  const bloqueo = $derived(bloqueoPermitido());
  /** The connected link's image has them (null: not connected, not known). */
  const admite = $derived(fnirsiReal.estado === 'conectado' && fnirsiReal.info ? fnirsiReal.info.ordenesTecla : null);
  /** 4.1: the connected image counts the keys and can lock the keyboard. */
  const vigila = $derived(fnirsiReal.estado === 'conectado' && !!fnirsiReal.info?.ordenesTecla && !!fnirsiReal.info?.vigilanciaTeclas);
  let error = $state('');

  async function cambiarBloqueo(ev: Event) {
    const marcada = (ev.currentTarget as HTMLInputElement).checked;
    error = '';
    try {
      await guardarBloqueo(marcada);
    } catch {
      error = 'No se ha podido guardar: vuelva a intentarlo.';
    }
  }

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
        Su FNIRSI las admite.{#if permitidas} Cuando una medida lo necesita, la aplicación cambia el modo, pone el multímetro en tensión desde Automático, quita el HOLD y arranca la salida del generador si está apagada; nada más. Si no puede, se lo pide a usted y le dice por qué.{:else} La aplicación no pulsará ninguna: le pedirá los cambios a usted.{/if}
      {:else}
        La imagen de su enlace no las tiene: la aplicación le pide los cambios a usted.
      {/if}
    </p>
    {#if vigila}
      <!-- 4.1: the image of 11-dic-2026 counts the keys (always watched around a measurement) and can lock them -->
      <p class="tf-nota" data-teclas-vigiladas>Su FNIRSI cuenta las teclas que se pulsan en él: antes y después de cada medida del banco la aplicación lo comprueba y, si alguien lo ha tocado, se lo dice y no da la medida por buena.</p>
      <label class="tf-casilla">
        <input type="checkbox" checked={bloqueo} onchange={cambiarBloqueo} data-bloquear-teclado />
        <span>Bloquear el teclado del FNIRSI mientras la aplicación mide</span>
      </label>
      <p class="tf-nota" data-aviso-bloqueo>{AVISO_BLOQUEO}</p>
    {/if}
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
