<script lang="ts">
  // 4.0: the light page of the audience's screen (aula.html#<curso>), opened by the presenter as a second window or a
  // presentation (lib/clases40/proyeccion.ts). It loads only the course's compiled class and draws what the presenter
  // sends: no stores, no synchronisation, no instruments (the presenter's window reads them).
  import { onDestroy, onMount } from 'svelte';
  import { abrirCanal, mensajeValido, type EstadoProyeccion, type MensajeProyeccion } from '../../lib/clases40/proyeccion';
  import type { CursoClases40 } from '../../lib/clases40/tipos';
  import AulaVista from './AulaVista.svelte';
  import { CURSO } from '../../lib/aprendizaje/cursos';

  const curso = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/')[0] ?? '';
  let d: CursoClases40 | null = $state(null);
  let fallo = $state('');
  let e: EstadoProyeccion | null = $state(null);
  let terminada = $state(false);

  const recibir = (m: MensajeProyeccion) => {
    if (m.tipo === 'estado' && m.estado.curso === curso) {
      e = m.estado;
      terminada = false;
      document.documentElement.dataset.tema = m.estado.tema;
    } else if (m.tipo === 'cerrar' && m.curso === curso) terminada = true;
  };
  const canal = abrirCanal(recibir);
  // a presentation's receiver page (Presentation API): its connections carry the same messages
  const receptor = (navigator as unknown as { presentation?: { receiver?: { connectionList: Promise<{ connections: { onmessage: ((ev: MessageEvent) => void) | null }[]; onconnectionavailable: ((ev: { connection: { onmessage: ((ev: MessageEvent) => void) | null } }) => void) | null }> } } }).presentation?.receiver;
  if (receptor)
    void receptor.connectionList.then((l) => {
      const escuchar = (c: { onmessage: ((ev: MessageEvent) => void) | null }) => (c.onmessage = (ev) => {
        try {
          // (a message from the connection: checked field by field, like the channel's, and bounded in size)
          const s = String(ev.data);
          if (s.length > 200_000) return;
          const m: unknown = JSON.parse(s);
          if (mensajeValido(m)) recibir(m);
        } catch {
          // not a message of ours
        }
      });
      l.connections.forEach(escuchar);
      l.onconnectionavailable = (ev) => escuchar(ev.connection);
    });

  onMount(() => {
    // (4.1: a course id or a book part of the syllabus, whose class is in libro/clases41/)
    if (!/^[A-Za-z0-9-]{1,40}$/.test(curso)) {
      fallo = 'Falta el curso en la dirección.';
      return;
    }
    fetch(`libro/${CURSO.has(curso) ? 'clases40' : 'clases41'}/${curso}.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((x: CursoClases40) => (d = x))
      .catch((x: unknown) => (fallo = `No se ha podido cargar la clase: ${x instanceof Error ? x.message : String(x)}`));
    canal.enviar({ tipo: 'hola', curso });
    const t = setInterval(() => !e && canal.enviar({ tipo: 'hola', curso }), 1500);
    return () => clearInterval(t);
  });
  onDestroy(() => canal.cerrar());

  const enApp = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
  function teclas(ev: KeyboardEvent) {
    if (ev.key !== 'Escape') return;
    // (the app's audience window cannot change its own window: it asks the presenter's; a browser handles Esc itself)
    if (enApp) canal.enviar({ tipo: 'salir-pantalla-completa', curso });
  }
  function completa() {
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
  }
</script>

<svelte:window onkeydown={teclas} />

<main class="pagina-aula40" data-aula-ventana={curso}>
  {#if fallo}
    <p class="espera40">{fallo}</p>
  {:else if !d}
    <p class="espera40">Cargando la clase…</p>
  {:else if terminada}
    <p class="espera40" data-aula-terminada>La proyección ha terminado.</p>
  {:else if !e}
    <p class="espera40" data-aula-esperando>Esperando a la ventana del profesor…</p>
  {:else}
    <AulaVista {d} {e} />
  {/if}
  {#if !enApp && document.fullscreenEnabled}
    <button type="button" class="boton fantasma completa40" onclick={completa} data-aula-completa>Pantalla completa (Esc para salir)</button>
  {/if}
</main>

<style>
  .pagina-aula40 {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    background: var(--superficie-2);
    color: var(--tinta);
    font-family: var(--sans);
  }
  .pagina-aula40 :global(.aula40) {
    flex: 1;
  }
  .completa40 {
    position: fixed;
    right: 12px;
    bottom: 12px;
    min-height: 48px;
    background: var(--fondo);
  }
  :global(:fullscreen) .completa40 {
    display: none;
  }
  .espera40 {
    margin: auto;
    font-size: 22px;
    color: var(--tinta-suave);
  }
</style>
