<script lang="ts">
  // 3.0 (point 6, owner's choice A): the bench in the header of the whole app — a dot per instrument the bench uses
  // (filled: connected; a ring: not connected; amber: connecting; none: left out of the bench) and, on a wide window,
  // the choice and the live readings. It opens the bench sheet (HojaBanco.svelte). Not shown on a platform that can
  // read neither instrument while no choice was ever made (lib/banco30/estado-vivo.svelte.ts bancoVisible). With the
  // strip on the page (FranjaBanco.svelte) it keeps to the icon and the dots: the strip already says the readings.
  import { onMount } from 'svelte';
  import { app } from '../../lib/estado.svelte';
  import { ruta } from '../../lib/ruta.svelte';
  import { usaBanco } from '../../lib/navegacion30';
  import { aparatosBanco, cargarEleccion } from '../../lib/banco30/eleccion.svelte';
  import { TITULO_APARATOS } from '../../lib/banco30/eleccion';
  import { bancoVisible, resumenTarjeta, tarjetasBanco } from '../../lib/banco30/estado-vivo.svelte';
  import Icono from '../Icono.svelte';

  let ahora = $state(Date.now());
  onMount(() => {
    void cargarEleccion().catch(() => undefined);
    const t = setInterval(() => (ahora = Date.now()), 500);
    return () => clearInterval(t);
  });
  const tarjetas = $derived(tarjetasBanco(ahora).filter((t) => t.enBanco));
  const corto = $derived(app.compacta || app.ventana === 'media' || usaBanco(ruta));
  const CORTO: Record<string, string> = { ambos: 'Los dos', fnirsi: 'FNIRSI', brymen: 'Brymen' };
  const NOMBRE: Record<string, string> = { fnirsi: 'FNIRSI', brymen: 'Brymen' };
  const etiqueta = $derived(
    `Su banco: ${TITULO_APARATOS[aparatosBanco()]}. ${tarjetas.map((t) => `${NOMBRE[t.instrumento]}: ${t.lectura ? `${t.lectura}, ` : ''}${resumenTarjeta(t)}`).join('. ')}. Abrir el banco`,
  );
</script>

{#if bancoVisible()}
  <button
    type="button"
    class="chip"
    class:abierto={app.hojaBanco}
    aria-label={etiqueta}
    aria-haspopup="dialog"
    aria-expanded={app.hojaBanco}
    data-chip-banco={aparatosBanco()}
    onclick={() => (app.hojaBanco = !app.hojaBanco)}
  >
    <Icono nombre="instrumentos" tam={20} />
    {#if !corto}<span class="eleccion">{CORTO[aparatosBanco()]}</span>{/if}
    {#each tarjetas as t (t.instrumento)}
      <span class="ap" data-chip-aparato={t.instrumento} data-situacion={t.situacion}>
        <span class="punto" class:lleno={t.situacion === 'conectado'} class:ambar={t.situacion === 'conectando' || t.situacion === 'error'} aria-hidden="true"></span>
        {#if !corto && t.situacion === 'conectado' && t.lectura}<span class="lect">{t.instrumento === 'brymen' ? 'B' : 'F'} <b>{t.lectura}</b></span>{/if}
      </span>
    {/each}
  </button>
{/if}

<style>
  .chip {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 8px;
    min-height: 40px;
    max-width: 46vw;
    margin-right: 4px;
    padding: 0 12px 0 10px;
    overflow: hidden;
    border: 1px solid var(--v11-linea);
    border-radius: 20px;
    background: var(--v11-fondo);
    color: var(--v11-tinta);
    font-family: var(--sans);
    font-size: 14px;
    white-space: nowrap;
    cursor: pointer;
  }
  /* a 48 px touch target around the 40 px chip */
  @media (pointer: coarse) {
    .chip {
      position: relative;
    }
    .chip::after {
      content: '';
      position: absolute;
      inset: -4px 0;
    }
  }
  .chip:hover {
    border-color: var(--v11-borde);
  }
  .chip.abierto {
    border-color: var(--a21);
    background: var(--a21-tinte);
  }
  .eleccion {
    color: var(--v11-tinta-suave);
    font-weight: 500;
  }
  .ap {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .lect {
    color: var(--v11-tinta-suave);
  }
  .lect b {
    color: var(--v11-tinta);
    font-variant-numeric: tabular-nums;
    font-weight: 600;
  }
  .punto {
    display: inline-block;
    flex: none;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    box-shadow: inset 0 0 0 1.6px var(--v11-borde);
  }
  .punto.lleno {
    background: var(--v11-bien);
    box-shadow: none;
  }
  /* connecting or failed: a square, not only another colour */
  .punto.ambar {
    border-radius: 2px;
    background: var(--v11-naranja);
    box-shadow: none;
  }
</style>
