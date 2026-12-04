<script lang="ts">
  // 2.1 (owner's item 10): «Novedades», shown once on a device an earlier version used — since 3.0 (point 6), the note
  // of the 3.0 navigation (the 2.1 one described five groups that are gone)
  // (lib/novedades21.svelte.ts decides and keeps the «seen» mark). A non-modal card: bottom right on the desktop, above
  // the bottom bar on the phone; it takes the focus when it appears (a screen reader reads its title and text), Esc or
  // «Entendido» closes it for good and gives the focus to the page. Never over a lesson (it waits until the lesson ends).
  import { tick } from 'svelte';
  import { ruta } from '../lib/ruta.svelte';
  import { cerrarNovedades, novedades } from '../lib/novedades21.svelte';
  // 3.1 (owner, 4-dic-2026): the 3.1 note (the FNIRSI's key orders and the PRM guard) on a device of 3.0, or the 3.0
  // note with the 3.1 news as its last item on an older one.
  import { enfocarContenido } from '../lib/foco-ruta';

  let caja: HTMLElement | undefined = $state();
  const visible = $derived(ruta.vista !== 'leccion');

  $effect(() => {
    if (!visible || !caja) return;
    const c = caja;
    void tick().then(() => c.focus({ preventScroll: true }));
  });

  function cerrar() {
    cerrarNovedades();
    enfocarContenido();
  }

  function teclas(ev: KeyboardEvent) {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      cerrar();
    }
  }
</script>

{#if visible}
  <div
    class="novedades"
    role="dialog"
    aria-modal="false"
    aria-labelledby="novedades21-titulo"
    aria-describedby="novedades21-texto"
    tabindex="-1"
    bind:this={caja}
    onkeydown={teclas}
    data-novedades21
  >
    <p class="etiqueta21">Novedades</p>
    {#if novedades.nota === '31'}
      <h2 id="novedades21-titulo">La 3.1 pulsa por usted las teclas del FNIRSI</h2>
      <div id="novedades21-texto" data-novedades31>
        <ul>
          <li>
            Con la imagen del enlace del <strong>parche 9 con órdenes de tecla</strong>, la aplicación cambia el FNIRSI de modo, pone su multímetro en
            tensión desde Automático (continua o alterna) y le quita el HOLD cuando una medida lo necesita: una tecla cada vez, y comprueba cada una.
          </li>
          <li>Nunca pulsa otras teclas. Si no puede, se lo pide a usted y le dice por qué. Se desactiva en el panel del banco: «Dejar que la aplicación pulse teclas del FNIRSI».</li>
          <li>Con la <strong>referencia de PRM</strong> puesta, la lectura del multímetro del FNIRSI no es la tensión en las puntas: la aplicación no la toma y le pide que la quite.</li>
        </ul>
      </div>
      <div class="acciones">
        <button class="boton primario" type="button" onclick={cerrar}>Entendido</button>
        <a class="boton fantasma" href="#/banco" onclick={() => cerrarNovedades()}>Ir al banco</a>
      </div>
    {:else}
    <h2 id="novedades21-titulo">La 3.0 ordena la aplicación para aprender, montar y medir</h2>
    <div id="novedades21-texto">
      <ul>
        <li>
          <strong>Cinco destinos</strong>: Inicio, Libro (Índice, Glosario, Marcadores), Aprender (Cursos, Ejercicios, Repaso, Animaciones, Progreso),
          Montar (Prácticas, Simulador, Protoboard, Calculadoras, Proyectos) y Medir (Banco, Medidas, Caracterizar, Cuaderno).
        </li>
        <li>Cada <strong>práctica</strong> del capítulo de instrumentación es una sola página, con «Cómo la hace»: del banco virtual a medirla con su banco.</li>
        <li>El <strong>botón del banco</strong> de la cabecera dice cómo están sus aparatos y los elige y conecta desde cualquier página.</li>
        <li>Las direcciones de antes, las de los códigos QR del libro incluidas, siguen llevando al mismo sitio, y Buscar entiende los nombres de antes.</li>
        <li data-novedades31>
          <strong>Y en la 3.1</strong>: con la imagen del enlace del parche 9 con órdenes de tecla, la aplicación cambia el FNIRSI de modo, pone su multímetro en
          tensión desde Automático y le quita el HOLD cuando una medida lo necesita (se desactiva en el panel del banco); con la referencia de PRM puesta no toma
          la lectura y le pide que la quite.
        </li>
      </ul>
    </div>
    <div class="acciones">
      <button class="boton primario" type="button" onclick={cerrar}>Entendido</button>
      <a class="boton fantasma" href="#/guia/primeros-pasos/navegar" onclick={() => cerrarNovedades()}>Ver la guía</a>
    </div>
    {/if}
  </div>
{/if}

<style>
  .novedades {
    position: fixed;
    right: 24px;
    bottom: calc(24px + var(--hueco-inferior));
    z-index: 45;
    width: min(420px, calc(100vw - 32px));
    max-height: calc(100dvh - var(--alto-barra) - var(--hueco-inferior) - 48px);
    overflow-y: auto;
    padding: var(--e21-3);
    border: 1px solid var(--v11-linea);
    border-radius: 16px;
    background: var(--v11-fondo);
    box-shadow: var(--sombra-alta);
    color: var(--v11-tinta);
    font-family: var(--sans);
    animation: entrar 0.18s ease-out;
  }
  :global(:root[data-tema='oscuro']) .novedades {
    background: var(--v11-panel);
  }
  .novedades:focus {
    outline: none;
  }
  .novedades:focus-visible {
    outline: 2px solid var(--v11-foco);
    outline-offset: 2px;
  }
  @keyframes entrar {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
  }
  h2 {
    margin: 4px 0 var(--e21-2);
    font-size: 20px;
    font-weight: 600;
    line-height: 1.25;
  }
  ul {
    display: grid;
    gap: 8px;
    margin: 0;
    padding-left: 1.1em;
    color: var(--v11-tinta-suave);
    font-size: 15px;
    line-height: 1.45;
  }
  strong {
    color: var(--v11-tinta);
    font-weight: 600;
  }
  .acciones {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-top: var(--e21-3);
  }
  @media (max-width: 1023px) {
    .novedades {
      right: 16px;
      left: 16px;
      bottom: calc(16px + var(--hueco-inferior));
      width: auto;
      margin: 0 auto;
      max-width: 520px;
    }
  }
</style>
