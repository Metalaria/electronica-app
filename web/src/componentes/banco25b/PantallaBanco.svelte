<script lang="ts">
  // 2.5 (point 3 of the nine, app25b): «Vista de banco» — the real Brymen's reading and the real FNIRSI multimeter's,
  // large, side by side (one above the other on an upright phone), the FNIRSI's mode, and under them the band of the
  // practice on screen when there is one (lib/banda-real/calculo.svelte.ts bandaPractica, set by the practice's own
  // panel). For a phone resting on the bench: a modal <dialog> over the whole window (so it stays over the practice,
  // which keeps computing underneath), the screen kept on while it is open where the platform allows it, and the
  // system's full screen on request. What each card says: lib/banco25b/pantalla.ts. (3.0: in the Android app the screen
  // is kept on by the window's own flag, through the app's plugin: lib/banco25b/pantalla.svelte.ts.)
  import { onMount, untrack } from 'svelte';
  import { brymenReal } from '../../lib/brymen-real/conexion.svelte';
  import { fnirsiReal } from '../../lib/fnirsi-real/conexion.svelte';
  import { textoModo } from '../../lib/fnirsi-real/protocolo';
  import { bandaPractica } from '../../lib/banda-real/calculo.svelte';
  import { cargarPerfil, estadoPerfil } from '../../lib/banco24/perfil.svelte';
  import { cargarAprendido, perfilAprendido } from '../../lib/perfil30/aprendido.svelte';
  import { barraBanda, lineasBanda, modoFnirsi, tarjetaBrymen, tarjetaFnirsi, textoPosicion } from '../../lib/banco25b/pantalla';
  import { textoMantener, enlaceVisto } from '../../lib/banco25b/primer-arranque';
  import { Vela, hayPantallaCompleta, textoVela } from '../../lib/banco25b/pantalla.svelte';
  // 3.0 (app30a, point 1): the instruments the user chose, and their real state under the readings
  import { bancoUsa } from '../../lib/banco30/eleccion.svelte';
  import EstadoAparatos from '../banco30/EstadoAparatos.svelte';

  let { abierta, alCerrar }: { abierta: boolean; alCerrar: () => void } = $props();

  let dlg = $state<HTMLDialogElement | null>(null);
  const vela = new Vela();
  let ahora = $state(Date.now());
  let completa = $state(false);
  const conPantallaCompleta = hayPantallaCompleta();

  $effect(() => {
    const d = dlg;
    if (!d) return;
    if (abierta && !d.open) {
      d.showModal();
      untrack(() => {
        void vela.mantener();
        void cargarPerfil().catch(() => undefined);
        void cargarAprendido().catch(() => undefined);
      });
    } else if (!abierta && d.open) {
      d.close();
      untrack(salir);
    }
  });

  function salir() {
    void vela.soltar();
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  }

  onMount(() => {
    const t = setInterval(() => {
      if (abierta) ahora = Date.now();
    }, 500);
    const cambio = () => (completa = !!document.fullscreenElement);
    document.addEventListener('fullscreenchange', cambio);
    return () => {
      clearInterval(t);
      document.removeEventListener('fullscreenchange', cambio);
      salir();
    };
  });

  function alternarCompleta() {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else void document.documentElement.requestFullscreen().catch(() => undefined);
  }

  /** Esc (the dialog's «cancel»): closed the app's way, so «Atrás» and the address stay right. */
  function cancelar(ev: Event) {
    ev.preventDefault();
    alCerrar();
  }

  // ---------------------------------------------------------------- the two cards

  const bm = brymenReal;
  const fn = fnirsiReal;
  /** The FNIRSI's mode in words: its mode byte as the connection follows it (2.5), else the mode it knows. */
  const modo = $derived(modoFnirsi({ conectado: fn.estado === 'conectado', numero: fn.modoNumero, modo: fn.modo, texto: textoModo }));
  const enMultimetro = $derived(fn.estado === 'conectado' && fn.modo === 'multimetro');
  const NO_USADO = { valor: '', detalle: '', estado: 'Su banco no lo usa (lo eligió en «Banco»).', aviso: '', vivo: false };
  const brymen = $derived(
    bancoUsa('brymen') ? tarjetaBrymen({ disponible: bm.disponible, estado: bm.estado, mensaje: bm.mensaje, lectura: bm.lectura, vigente: !!bm.vigente(ahora) }) : NO_USADO,
  );
  const fnirsi = $derived(
    !bancoUsa('fnirsi') ? NO_USADO : tarjetaFnirsi({
      disponible: fn.disponible,
      estado: fn.estado,
      mensaje: fn.mensaje,
      enMultimetro,
      lectura: fn.multimetro,
      vigente: !!fn.multimetroVigente(ahora),
      modo: modo ?? '',
    }),
  );
  /** Only when this session asked the link to stay on the bus (2.5: lib/fnirsi-real/conexion.svelte.ts `mantiene`). */
  const mantener = $derived(fn.estado === 'conectado' && fn.mantiene && fn.info ? textoMantener(enlaceVisto(fn.info, 0)) : null);

  // ---------------------------------------------------------------- the band of the practice on screen

  const B = bandaPractica;
  const lineas = $derived.by(() => {
    const r = B.resultado;
    if (!r || !B.vigente) return [];
    return lineasBanda(r.medidores, bancoUsa('brymen') ? bm.vigente(ahora) : null, enMultimetro && bancoUsa('fnirsi') ? fn.multimetroVigente(ahora) : null, estadoPerfil.items, perfilAprendido());
  });
  const conBanda = $derived(!!B.contexto);
</script>

<dialog bind:this={dlg} class="pb" aria-labelledby="pb-titulo" oncancel={cancelar} data-pantalla-banco>
  {#if abierta}
    <div class="marco">
      <header class="cab">
        <h2 id="pb-titulo">Vista de banco</h2>
        <div class="acciones">
          {#if conPantallaCompleta}
            <button type="button" class="boton" aria-pressed={completa} onclick={alternarCompleta} data-pantalla-completa>
              {completa ? 'Salir de pantalla completa' : 'Pantalla completa'}
            </button>
          {/if}
          <button type="button" class="boton primario" onclick={alCerrar} data-cerrar-pantalla>Cerrar</button>
        </div>
        {#if textoVela(vela.estado)}<p class="vela" data-vela={vela.estado} data-vela-via={vela.via ?? ''}>{textoVela(vela.estado)}</p>{/if}
      </header>

      <div class="lecturas">
        <section class="tarjeta" aria-labelledby="pb-brymen" data-tarjeta="brymen">
          <h3 id="pb-brymen">Brymen BM869s</h3>
          <!-- (not an <output>: its implicit live region would read every reading aloud, several a second) -->
          {#if brymen.valor}<p class="valor" class:apagado={!brymen.vivo} data-valor-brymen>{brymen.valor}</p>{/if}
          {#if brymen.detalle}<p class="detalle">{brymen.detalle}</p>{/if}
          {#if brymen.estado}<p class="estado">{brymen.estado}</p>{/if}
          {#if brymen.aviso}<p class="aviso">{brymen.aviso}</p>{/if}
          {#if bancoUsa('brymen') && bm.disponible && (bm.estado === 'desconectado' || bm.estado === 'error')}
            <button type="button" class="boton" onclick={() => void bm.conectar()}>Conectar el Brymen</button>
          {/if}
        </section>
        <section class="tarjeta" aria-labelledby="pb-fnirsi" data-tarjeta="fnirsi">
          <h3 id="pb-fnirsi">Multímetro del FNIRSI 2C53T</h3>
          <!-- (not an <output>: its implicit live region would read every reading aloud, several a second) -->
          {#if fnirsi.valor}<p class="valor" class:apagado={!fnirsi.vivo} data-valor-fnirsi>{fnirsi.valor}</p>{/if}
          {#if fnirsi.detalle}<p class="detalle">{fnirsi.detalle}</p>{/if}
          {#if fnirsi.estado}<p class="estado">{fnirsi.estado}</p>{/if}
          {#if fnirsi.aviso}<p class="aviso">{fnirsi.aviso}</p>{/if}
          <!-- (out of the multimeter the state line above already says the mode) -->
          {#if bancoUsa('fnirsi') && modo && (enMultimetro || mantener)}
            <p class="modo" data-modo-fnirsi>{enMultimetro ? `El FNIRSI está ${modo}.` : ''}{enMultimetro && mantener ? ' ' : ''}{mantener ?? ''}</p>
          {/if}
          {#if bancoUsa('fnirsi') && fn.disponible && (fn.estado === 'desconectado' || fn.estado === 'error')}
            <button type="button" class="boton" onclick={() => void fn.conectar()}>Conectar el FNIRSI</button>
          {/if}
        </section>
      </div>

      <EstadoAparatos compacto />

      {#if conBanda}
        <section class="banda" aria-labelledby="pb-banda" data-banda-pantalla>
          <h3 id="pb-banda">Banda de tolerancias de la práctica {B.contexto?.practica}</h3>
          {#if B.estado === 'calculando'}
            <p class="nota" aria-live="polite">Calculando la banda… {B.hechas} de {B.total}</p>
          {:else if B.estado === 'error'}
            <p class="aviso">{B.mensaje || 'No se pudo calcular la banda.'}</p>
          {:else if !B.vigente}
            <p class="nota">La banda se calcula con el montaje de la práctica tal como está ahora.</p>
            <button type="button" class="boton" onclick={() => void B.calcular()} data-calcular-banda-pantalla>Calcular la banda</button>
          {:else if !lineas.length}
            <p class="nota">Conecte su Brymen o el multímetro de su FNIRSI para ver su lectura sobre la banda.</p>
          {:else}
            <ul class="lineas">
              {#each lineas as l (l.de)}
                {@const bar = barraBanda(l.min, l.max, l.x)}
                <li data-linea-banda={l.de}>
                  <p class="cab-linea"><strong>Su {l.de}</strong> · banda del {l.medidor} simulado {l.banda}</p>
                  {#if l.aviso}
                    <p class="aviso">{l.aviso}</p>
                  {:else}
                    <div class="barra" aria-hidden="true">
                      <span class="tramo" style:left={`${bar.a}%`} style:width={`${Math.max(0.5, bar.z - bar.a)}%`}></span>
                      {#if bar.x !== null}<span class="marca" class:fuera={l.posicion === 'encima' || l.posicion === 'debajo'} style:left={`${bar.x}%`}></span>{/if}
                    </div>
                    <p class="veredicto" class:fuera={l.posicion === 'encima' || l.posicion === 'debajo'} data-posicion={l.posicion}>
                      {l.lectura}: {textoPosicion(l.posicion)}
                    </p>
                    {#if l.corregida}<p class="nota">{l.corregida}</p>{/if}
                  {/if}
                </li>
              {/each}
            </ul>
          {/if}
        </section>
      {/if}
    </div>
  {/if}
</dialog>

<style>
  dialog.pb {
    position: fixed;
    inset: 0;
    width: 100vw;
    height: 100vh;
    height: 100dvh;
    max-width: none;
    max-height: none;
    margin: 0;
    padding: 0;
    border: 0;
    background: var(--fondo);
    color: var(--tinta);
    font-family: var(--sans);
    overflow: auto;
  }
  dialog.pb::backdrop {
    background: var(--fondo);
  }
  .marco {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 16px;
    min-height: 100%;
    padding: max(12px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
  }
  .cab {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 16px;
  }
  .cab h2 {
    flex: 1 1 auto;
    margin: 0;
    font-family: var(--titular);
    font-size: 22px;
    font-weight: 600;
  }
  .acciones {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .vela {
    flex-basis: 100%;
    margin: 0;
    color: var(--tinta-suave);
    font-size: 14px;
  }
  .lecturas {
    flex: 1 1 auto;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
    min-height: 0;
  }
  /* an upright phone: one card above the other, so each value can be large */
  @media (max-aspect-ratio: 1/1) and (max-width: 760px) {
    .lecturas {
      grid-template-columns: 1fr;
    }
  }
  .tarjeta {
    container-type: inline-size;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 8px;
    min-width: 0;
    min-height: 160px;
    padding: 16px;
    border: 1px solid var(--linea);
    border-radius: var(--radio-tarjeta, 16px);
    background: var(--superficie);
  }
  .tarjeta h3 {
    margin: 0;
    color: var(--tinta-suave);
    font-size: 15px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .valor {
    display: block;
    margin: 0;
    color: var(--tinta);
    font-family: var(--mono);
    font-size: clamp(34px, 13cqi, 150px);
    font-variant-numeric: tabular-nums;
    font-weight: 600;
    line-height: 1.05;
    overflow-wrap: anywhere;
  }
  .valor.apagado {
    color: var(--tinta-suave);
  }
  .detalle {
    margin: 0;
    font-size: clamp(16px, 4.5cqi, 26px);
  }
  .aviso {
    margin: 0;
    color: var(--ambar);
    font-size: 15px;
    line-height: 1.4;
  }
  .estado {
    margin: 0;
    color: var(--tinta);
    font-size: clamp(16px, 4.5cqi, 22px);
    line-height: 1.4;
  }
  .modo {
    margin: 0;
    color: var(--tinta-suave);
    font-size: 15px;
    line-height: 1.4;
  }
  .tarjeta .boton {
    align-self: flex-start;
  }
  .banda {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-top: 8px;
    border-top: 1px solid var(--linea);
  }
  .banda h3 {
    margin: 0;
    font-size: 17px;
    font-weight: 600;
  }
  .banda .boton {
    align-self: flex-start;
  }
  .nota {
    margin: 0;
    color: var(--tinta-suave);
    font-size: 15px;
  }
  .lineas {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 16px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .lineas li {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }
  .cab-linea {
    margin: 0;
    font-size: 15px;
  }
  .barra {
    position: relative;
    height: 14px;
    border-radius: 7px;
    background: var(--linea);
  }
  .tramo {
    position: absolute;
    top: 0;
    bottom: 0;
    border-radius: 7px;
    background: var(--bien);
    opacity: 0.55;
  }
  .marca {
    position: absolute;
    top: -5px;
    width: 4px;
    height: 24px;
    margin-left: -2px;
    border-radius: 2px;
    background: var(--tinta);
  }
  .marca.fuera {
    background: var(--mal);
  }
  .veredicto {
    margin: 0;
    color: var(--bien-texto);
    font-size: 18px;
    font-weight: 600;
  }
  .veredicto.fuera {
    color: var(--mal-texto);
  }
</style>
