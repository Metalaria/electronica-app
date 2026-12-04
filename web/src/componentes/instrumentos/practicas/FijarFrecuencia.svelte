<script lang="ts">
  // 2.5 (owner, 3-dic-2026): the generator's frequency set from the app with order 0x05 of the link (patch 7), as the
  // instrument's own keys set it. Used by the real FNIRSI's card (the reader types the hertz) and by the practices
  // that need one frequency (`hz`: M.1, M.4, M.8): it saves the keys. What the generator really plays is always the
  // one shown, worked out from the divider the link answers with (lib/fnirsi-real/protocolo.ts frecuenciaReal), and
  // it says that the instrument's screen keeps the frequency it drew last until it draws the generator again.
  import { fnirsiReal } from '../../../lib/fnirsi-real/conexion.svelte';
  import { FRECUENCIA_MAXIMA, frecuenciaValida, textoHercios, type FrecuenciaFijada } from '../../../lib/fnirsi-real/protocolo';
  import { leerValor } from '../../editor/valores';

  let {
    hz = null,
    alFijar,
    compacto = false,
  }: {
    /** The frequency the practice needs (null: the reader types it). */
    hz?: number | null;
    alFijar?: (r: FrecuenciaFijada) => void;
    compacto?: boolean;
  } = $props();

  const c = fnirsiReal;
  let escrita = $state('1000');
  let error = $state('');
  let hecho = $state<FrecuenciaFijada | null>(null);

  const conectado = $derived(c.estado === 'conectado');
  const puede = $derived(conectado && !!c.info?.frecuenciaUsb);
  /** The hertz typed (whole; «1k», «1,5 k» are understood), or null. */
  const pedida = $derived.by((): number | null => {
    if (hz !== null) return hz;
    const v = leerValor(escrita.trim().replace(/\s*hz$/i, ''), 'Hz');
    return v.ok && v.v != null && frecuenciaValida(v.v) ? v.v : null;
  });

  async function poner() {
    error = '';
    if (pedida === null) {
      error = `Escriba una frecuencia en hercios enteros, de 1 a ${FRECUENCIA_MAXIMA.toLocaleString('es-ES')}.`;
      return;
    }
    try {
      const r = await c.fijarFrecuencia(pedida);
      hecho = r;
      alFijar?.(r);
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
  }
</script>

{#if c.disponible && conectado}
  <div class="ff" class:compacto data-fijar-frecuencia={hz ?? 'libre'}>
    {#if !puede}
      <p class="ff-tenue" data-sin-frecuencia-usb>
        El enlace de este FNIRSI (parche {c.info?.parche ?? '?'}) no puede poner la frecuencia del generador: hace falta el parche 7. Póngala con las teclas del aparato.
      </p>
    {:else}
      <div class="ff-fila">
        {#if hz === null}
          <label class="ff-campo">Frecuencia del generador (Hz)
            <input type="text" inputmode="decimal" bind:value={escrita} onkeydown={(e) => e.key === 'Enter' && void poner()} data-frecuencia-escrita />
          </label>
        {/if}
        <button type="button" class="boton pequeno" disabled={c.fijandoFrecuencia || pedida === null} onclick={() => void poner()} data-poner-frecuencia>
          {c.fijandoFrecuencia ? 'Poniendo…' : hz === null ? 'Poner con el enlace' : `Poner el generador en ${textoHercios(hz)} con el enlace`}
        </button>
      </div>
      {#if hecho}
        <p class="ff-nota" role="status" data-frecuencia-real={hecho.real}>
          Pedidos {textoHercios(hecho.pedida)}: el generador da <strong>{textoHercios(hecho.real)}</strong> (divisor {hecho.divisor.toLocaleString('es-ES')}, periodo {hecho.periodo}){#if Math.abs(hecho.real - hecho.pedida) > 1e-9}; el temporizador solo da las frecuencias de un divisor entero{/if}.
          {#if !hecho.salida}La salida del generador está detenida: el enlace solo ha guardado el número y no suena nada (lo dice su respuesta). Arránquela en el generador con la tecla azul mantenida y vuelva a poner la frecuencia.{/if}
        </p>
        {#if hecho.pedida === 1}
          <p class="ff-tenue">1 Hz por el enlace (divisor 59 999 y periodo 39) solo se ha probado en el emulador del enlace, no en el aparato.</p>
        {/if}
        <p class="ff-tenue">
          La pantalla del FNIRSI sigue mostrando la frecuencia que dibujó la última vez hasta que vuelve a dibujar el generador (lo dice el código del
          enlace; no se ha mirado en la pantalla).
        </p>
      {/if}
      {#if error}<p class="ff-error" role="alert" data-error-frecuencia>{error}</p>{/if}
    {/if}
  </div>
{/if}

<style>
  .ff {
    margin: 6px 0;
    font-size: 13.5px;
  }
  .ff-fila {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 8px;
  }
  .ff-campo {
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: 12.5px;
    color: var(--tinta-suave);
  }
  .ff-campo input {
    width: 9rem;
    min-height: 36px;
    padding: 0 8px;
    font: inherit;
    font-size: 14px;
    border: 1px solid var(--linea);
    border-radius: 6px;
    background: var(--fondo);
    color: var(--tinta);
  }
  .boton.pequeno {
    min-height: 36px;
    padding: 0 12px;
    font-size: 13.5px;
  }
  @media (pointer: coarse) {
    .boton.pequeno,
    .ff-campo input {
      min-height: 48px;
    }
  }
  .ff-nota {
    margin: 6px 0 0;
  }
  .ff-tenue {
    margin: 4px 0 0;
    color: var(--tinta-tenue);
    font-size: 12px;
  }
  .ff-error {
    margin: 6px 0 0;
    color: var(--c-importante);
    font-size: 12.5px;
  }
</style>
