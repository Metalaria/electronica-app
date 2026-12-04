<script lang="ts">
  // 2.3 (brymen23): the Brymen BM869s in a lesson card (widget «instrumento», aparato «brymen»): the drawn meter
  // (instrumentos/brymen/Brymen.svelte) on the card's signal, five readings a second, its state published as the
  // variables «inst:…» (lib/leccion12/instrumento/aparatos/brymen.ts). Under it, what a hand does that a pointer
  // cannot: turning the meter on with SELECT or RANGE held (the power-on options), and letting time pass (the auto
  // power-off after about 17 minutes, the backlight that goes off by itself). With the real BM869s connected through its
  // BU-86X cable (lib/brymen-real, the same connection as the bench), the drawn selector follows the real one, as on the
  // bench (instrumentos/brymen/sigueReal.ts): a goal on the position or the function is then met by turning the real
  // dial — the optional last step on the reader's own meter. Nothing is sent to the meter.
  import { onMount, untrack } from 'svelte';
  import BrymenVista from '../../instrumentos/brymen/Brymen.svelte';
  import { APO_MS, Brymen, DBM_REFERENCIAS, LUZ_MS, type DiagnosticoBm } from '../../instrumentos/brymen/logica.svelte.ts';
  import { BM_POSICIONES, type Borne } from '../../instrumentos/motor/dmm.ts';
  import { senalParaBrymen, variablesBrymen, type SenalBm } from '../../../lib/leccion12/instrumento/aparatos/brymen';
  import type { WidgetInstrumento } from '../../../lib/leccion12/instrumento/tipos';
  import { brymenReal } from '../../../lib/brymen-real/conexion.svelte';
  import { claveInferida, inferirPosicion } from '../../instrumentos/brymen/sigueReal';
  // 3.0 (app30c): a Brymen the reader left out of his bench (lib/banco30/eleccion.ts) is not followed
  import { bancoUsa } from '../../../lib/banco30/eleccion.svelte';

  let { w, alCambiar }: { w: WidgetInstrumento; alCambiar: (vars: Record<string, number>) => void } = $props();

  // the meter's clock runs ahead when the reader lets time pass
  let adelanto = 0;
  const m = new Brymen();
  m.reloj = () => Date.now() + adelanto;

  const senal = $derived(w.senal as unknown as SenalBm);

  // the card's starting state
  untrack(() => {
    const ini = w.inicial ?? {};
    const pos = BM_POSICIONES.findIndex((p) => p.id === String(ini.posicion ?? 'vdc'));
    if (typeof ini.diagnostico === 'string') m.diagnostico = ini.diagnostico as DiagnosticoBm;
    if (ini.borne) m.ponerBorne(ini.borne as Borne);
    m.girar(pos < 0 ? 3 : pos);
    if (typeof ini.sub === 'number') m.seguir(m.pos, ini.sub);
    // (the starting state is not something the reader did)
    m.acciones = {};
  });

  function leer() {
    m.leer(senalParaBrymen(senal, m.modelo()));
    alCambiar(variablesBrymen(m, DBM_REFERENCIAS));
  }
  onMount(() => {
    leer();
    const t = setInterval(leer, 200);
    return () => clearInterval(t);
  });

  /** The position the meter is turned on to with a button held: the card's starting position, or V⎓. */
  const posEncender = $derived.by(() => {
    const k = BM_POSICIONES.findIndex((p) => p.id === String(w.inicial?.posicion ?? 'vdc'));
    return k > 0 ? k : BM_POSICIONES.findIndex((p) => p.id === 'vdc');
  });
  function encenderCon(boton: 'select' | 'range') {
    m.encenderCon(boton, m.pos === 0 ? posEncender : m.pos);
    leer();
  }
  function esperar(ms: number) {
    adelanto += ms;
    leer();
  }
  const pan = $derived(m.pantalla);

  // the real meter's selector, followed only when the inferred function changes (a hand on the drawn dial is not fought)
  const inferida = $derived(bancoUsa('brymen') && brymenReal.estado === 'conectado' ? inferirPosicion(brymenReal.lectura) : null);
  const claveReal = $derived(claveInferida(inferida));
  let ultimaClave = '';
  $effect(() => {
    const k = claveReal;
    const x = inferida;
    if (!k || !x || x.pos < 0 || k === ultimaClave) return;
    ultimaClave = k;
    untrack(() => {
      m.seguir(x.pos, x.sub);
      leer();
    });
  });
  $effect(() => {
    if (brymenReal.estado !== 'conectado') ultimaClave = '';
  });
</script>

<div class="bm-leccion" data-brymen-leccion>
  <div class="dibujo"><BrymenVista {m} /></div>
  <p class="estado" aria-live="polite" data-brymen-estado>
    {#if m.posicion.id === 'off'}Apagado.{:else if m.dormido}Apagado por el apagado automático: una pulsación breve de SELECT, RANGE, Δ o HOLD lo despierta.{:else if pan.pitido}Pita.{/if}
  </p>
  <div class="mandos" role="group" aria-label="Lo que se hace con las manos">
    <button type="button" data-encender="select" onclick={() => encenderCon('select')}>Encender con SELECT pulsado</button>
    <button type="button" data-encender="range" onclick={() => encenderCon('range')}>Encender con RANGE pulsado</button>
    <button type="button" data-esperar="apo" onclick={() => esperar(APO_MS + 1000)}>Dejarlo 17 minutos sin tocar</button>
    <button type="button" data-esperar="luz" onclick={() => esperar(LUZ_MS + 1000)}>Esperar un minuto</button>
  </div>
  {#if brymenReal.disponible && !bancoUsa('brymen')}
    <p class="real" data-no-en-banco="brymen">Su banco no usa el Brymen (lo eligió en <a href="#/banco">Banco</a>): el dibujo no sigue al suyo.</p>
  {:else if brymenReal.disponible}
    <div class="real" data-brymen-real-leccion>
      {#if brymenReal.estado === 'conectado'}
        <p>Su Brymen está conectado: el selector del dibujo sigue al suyo. Gire el de verdad.</p>
        <button type="button" onclick={() => brymenReal.desconectar()}>Desconectar su Brymen</button>
      {:else}
        <p>Opcional, con su Brymen y el cable BU-86X: el dibujo seguirá a su selector.</p>
        <button type="button" onclick={() => brymenReal.conectar()} disabled={brymenReal.estado === 'conectando'}>Conectar su Brymen</button>
        {#if brymenReal.mensaje}<p class="aviso">{brymenReal.mensaje}</p>{/if}
      {/if}
    </div>
  {/if}
</div>

<style>
  .bm-leccion {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.5rem;
    width: 100%;
  }
  .dibujo {
    width: min(100%, 300px);
  }
  .estado {
    min-height: 1.4em;
    margin: 0;
    text-align: center;
  }
  .mandos {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.4rem;
  }
  .real {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.3rem;
    text-align: center;
  }
  .real p {
    margin: 0;
  }
  .real button,
  .mandos button {
    min-height: 44px;
    padding: 0.4rem 0.8rem;
    border-radius: 0.6rem;
    border: 1px solid var(--borde, #8884);
    background: var(--fondo-2, transparent);
    color: inherit;
    font: inherit;
  }
</style>
