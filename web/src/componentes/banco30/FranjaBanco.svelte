<script lang="ts">
  // 3.0 (point 6): the bench strip — one line under the header on every page that uses the instruments (the five ways
  // of a practice, the free bench, «Caracterizar el banco», the measurement orders, «Del esquema a la medida»): the
  // choice («Su banco: Los dos ▾», which opens the bench sheet), each instrument with its dot, what it is doing and its
  // reading, and the full-screen bench view. The state is lib/banco30/estado.ts's (what the app really knows); the
  // whole of it is in the sheet. On the phone it is the readings alone; the rest is one tap away.
  import { onMount } from 'svelte';
  import { app } from '../../lib/estado.svelte';
  import { aparatosBanco, cargarEleccion } from '../../lib/banco30/eleccion.svelte';
  import { resumenTarjeta, tarjetasBanco } from '../../lib/banco30/estado-vivo.svelte';
  import { brymenReal } from '../../lib/brymen-real/conexion.svelte';
  import { fnirsiReal } from '../../lib/fnirsi-real/conexion.svelte';
  import Icono from '../Icono.svelte';
  import BotonVistaBanco from '../banco25b/BotonVistaBanco.svelte';

  let ahora = $state(Date.now());
  onMount(() => {
    void cargarEleccion().catch(() => undefined);
    const t = setInterval(() => (ahora = Date.now()), 500);
    return () => clearInterval(t);
  });
  const tarjetas = $derived(tarjetasBanco(ahora).filter((t) => t.enBanco));
  const CORTO: Record<string, string> = { ambos: 'Los dos', fnirsi: 'Solo el FNIRSI', brymen: 'Solo el Brymen' };
  const NOMBRE: Record<string, string> = { fnirsi: 'FNIRSI', brymen: 'Brymen' };
</script>

<section class="franja" aria-label="Su banco" data-franja-banco={aparatosBanco()}>
  <button type="button" class="eleccion" aria-haspopup="dialog" aria-expanded={app.hojaBanco} onclick={() => (app.hojaBanco = !app.hojaBanco)} data-abrir-hoja-banco>
    <Icono nombre="instrumentos" tam={18} />
    <span><span class="largo">{'Su banco: '}</span>{CORTO[aparatosBanco()]}</span>
    <Icono nombre="chevron-abajo" tam={16} />
  </button>
  {#each tarjetas as t (t.instrumento)}
    <span class="ap" data-franja-aparato={t.instrumento} data-situacion={t.situacion}>
      <span class="punto" class:lleno={t.situacion === 'conectado'} class:ambar={t.situacion === 'conectando' || t.situacion === 'error'} aria-hidden="true"></span>
      <strong>{NOMBRE[t.instrumento]}</strong>
      <span class="resumen">{resumenTarjeta(t)}</span>
      {#if t.lectura}<span class="lect" class:apagada={!t.vivo} data-franja-lectura>{t.lectura}</span>{/if}
    </span>
  {/each}
  {#if brymenReal.disponible || fnirsiReal.disponible}
    <span class="fin"><BotonVistaBanco pequeno texto="Vista de banco" /></span>
  {/if}
</section>

<style>
  .franja {
    position: sticky;
    top: calc(var(--alto-barra) + env(safe-area-inset-top));
    z-index: 15;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 20px;
    min-height: 52px;
    padding: 6px 32px 6px 40px;
    border-bottom: 1px solid var(--v11-linea);
    background: var(--v11-panel);
    font-family: var(--sans);
    font-size: 14px;
  }
  .eleccion {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 48px;
    padding: 0 10px;
    border: 1px solid var(--v11-linea);
    border-radius: 10px;
    background: var(--v11-fondo);
    color: var(--v11-tinta);
    font: inherit;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
  }
  .eleccion[aria-expanded='true'] {
    border-color: var(--a21);
  }
  .ap {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    color: var(--v11-tinta-suave);
    white-space: nowrap;
  }
  .ap strong {
    color: var(--v11-tinta);
    font-weight: 600;
  }
  .lect {
    color: var(--v11-tinta);
    font-family: var(--v11-titular);
    font-size: 16px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .lect.apagada {
    color: var(--v11-tinta-suave);
  }
  .fin {
    margin-left: auto;
  }
  .fin :global(.boton) {
    min-height: 36px;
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
  .punto.ambar {
    border-radius: 2px;
    background: var(--v11-naranja);
    box-shadow: none;
  }
  /* the phone: one line — the choice, then each instrument's dot, name and reading (the rest is in the sheet) */
  @media (max-width: 599px) {
    .franja {
      flex-wrap: nowrap;
      gap: 18px;
      min-height: 48px;
      padding: 4px max(16px, env(safe-area-inset-right)) 4px max(16px, env(safe-area-inset-left));
      overflow-x: auto;
      scrollbar-width: none;
      font-size: 13.5px;
    }
    .franja::-webkit-scrollbar {
      display: none;
    }
    .largo,
    .resumen,
    .fin {
      display: none;
    }
    .lect {
      font-size: 15px;
    }
  }
  /* a tablet in portrait: the readings, not what each instrument is doing */
  @media (min-width: 600px) and (max-width: 1023px) {
    .resumen {
      display: none;
    }
  }
</style>
