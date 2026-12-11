<script lang="ts">
  // 4.0 (#/clases/<curso>/proyeccion/aula): the audience's view inside the app itself, without the app's chrome — for a
  // tablet or phone whose screen is mirrored to the projector (Android has no second window). It follows a presenter's
  // window when one is sending (the desktop app or another browser window); otherwise it is driven from here by a
  // small bar (previous · reveal · next) and reads the bench in this same window.
  import { onDestroy, onMount, untrack } from 'svelte';
  import { app } from '../../lib/estado.svelte';
  import { hrefPaginaCurso } from '../../lib/clases40/ruta';
  import { abrirCanal, detallePaso, estadoInicial, pasosProyeccion, revelablesDe, type EstadoProyeccion } from '../../lib/clases40/proyeccion';
  import { lecturasProyectadas, trazasProyectadas } from '../../lib/clases40/lecturas-vivas';
  import type { CursoClases40 } from '../../lib/clases40/tipos';
  import AulaVista from './AulaVista.svelte';

  let { d }: { d: CursoClases40 } = $props();
  const pasos = $derived(pasosProyeccion(d.clase));
  let local: EstadoProyeccion = $state(estadoInicial(untrack(() => d.curso), app.tema));
  let remoto = $state<EstadoProyeccion | null>(null);
  let ahora = $state(Date.now());
  const siguiendo = $derived(!!remoto && ahora - remoto.t < 5000);
  const e = $derived(siguiendo ? remoto! : local);
  const det = $derived(detallePaso(d.clase, pasos[local.paso]));
  const revelables = $derived(revelablesDe(det));
  const canal = abrirCanal((m) => {
    if (m.tipo === 'estado' && m.estado.curso === d.curso) remoto = m.estado;
  });
  function leer() {
    const ls = det.proyeccion?.lecturas ?? [];
    local.lecturas = ls.length ? lecturasProyectadas(ls) : [];
    local.trazas = det.proyeccion?.trazas ? trazasProyectadas() : null;
  }
  function ir(k: number) {
    local.paso = Math.max(0, Math.min(pasos.length - 1, k));
    local.revelado = 0;
    leer();
  }
  function siguiente() {
    if (local.revelado < revelables) local.revelado++;
    else ir(local.paso + 1);
  }
  let latido: ReturnType<typeof setInterval> | undefined;
  onMount(() => {
    canal.enviar({ tipo: 'hola', curso: d.curso });
    leer();
    latido = setInterval(() => {
      ahora = Date.now();
      if (!siguiendo) leer();
    }, 1000);
  });
  onDestroy(() => {
    clearInterval(latido);
    canal.cerrar();
  });
</script>

<div class="aula40r" data-aula-app={d.curso} data-siguiendo={siguiendo ? 'si' : 'no'}>
  <AulaVista {d} {e} />
  {#if !siguiendo}
    <nav class="mando40" aria-label="Pasos de la proyección">
      <button type="button" class="boton pequeno" onclick={() => ir(local.paso - 1)} disabled={local.paso === 0} data-anterior>Anterior</button>
      <button type="button" class="boton pequeno" onclick={() => local.revelado < revelables && local.revelado++} disabled={local.revelado >= revelables} data-revelar>Revelar</button>
      <button type="button" class="boton primario pequeno" onclick={siguiente} data-siguiente>Siguiente</button>
      <a class="boton fantasma pequeno" href={hrefPaginaCurso(d.curso, 'proyeccion')}>Salir</a>
    </nav>
  {/if}
</div>

<style>
  .aula40r {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    background: var(--superficie-2);
  }
  .aula40r :global(.aula40) {
    flex: 1;
  }
  .mando40 {
    position: sticky;
    bottom: 0;
    display: flex;
    gap: 8px;
    justify-content: flex-end;
    padding: 8px 16px calc(8px + env(safe-area-inset-bottom));
    background: var(--fondo);
    border-top: 1px solid var(--linea);
    opacity: 0.92;
  }
</style>
