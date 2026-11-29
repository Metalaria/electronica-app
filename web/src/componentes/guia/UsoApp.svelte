<script lang="ts">
  // 2.3 «Uso de la app» in the Guía de uso (#/guia/uso): the per-device counters (lib/uso-local.svelte.ts): every page
  // of the app from the most to the least used (the never opened ones last), the most and least read sections of the
  // book, «Copiar informe» (plain text on the clipboard) and «Poner a cero». The figures never leave the device.
  import { onMount } from 'svelte';
  import ClipboardCopy from '@lucide/svelte/icons/clipboard-copy';
  import { app } from '../../lib/estado.svelte';
  import { uso, refrescarUso, reiniciarUso } from '../../lib/uso-local.svelte';
  import { duracion, fechaCorta, filasHerramientas, filasSecciones, informeUso, menosLeidas } from '../../lib/uso';
  import { confirmar } from '../../lib/confirmar';
  import Icono from '../Icono.svelte';

  let estado = $state('');
  let textoCopia = $state('');

  onMount(() => {
    void refrescarUso();
    const t = setInterval(() => void refrescarUso(), 30_000);
    return () => clearInterval(t);
  });

  /** «5.8 · Diodos Zener» for a section label, from the index (null for a label this edition no longer has). */
  function nombreSeccion(label: string): string | null {
    const r = app.refs[label];
    if (!r) return null;
    const t = app.indice?.partes[r.parte]?.secciones?.find((s) => s.label === label)?.titulo;
    return t ? `${r.num} · ${t}` : `Sección ${r.num}`;
  }

  const herramientas = $derived(filasHerramientas(uso.datos));
  const usadas = $derived(herramientas.filter((f) => f.v > 0 || f.s > 0));
  const nunca = $derived(herramientas.filter((f) => !(f.v > 0 || f.s > 0)));
  const secciones = $derived(filasSecciones(uso.datos, nombreSeccion));
  const totalSecciones = $derived(Object.values(app.indice?.partes ?? {}).reduce((n, p) => n + (p?.secciones?.length ?? 0), 0));
  const maximo = $derived(Math.max(1, ...usadas.map((f) => f.s)));

  function veces(n: number): string {
    return `${n} ${n === 1 ? 'vez' : 'veces'}`;
  }

  function dispositivo(): string {
    const ua = navigator.userAgent;
    if (/Android/i.test(ua)) return /Mobile/i.test(ua) ? 'Android, teléfono' : 'Android, tableta';
    if (/Mac OS X|Macintosh/i.test(ua)) return 'Mac';
    if (/Windows/i.test(ua)) return 'Windows';
    if (/Linux/i.test(ua)) return 'Linux';
    return 'navegador';
  }

  async function copiar() {
    await refrescarUso();
    const texto = informeUso(uso.datos, secciones, totalSecciones, dispositivo(), Date.now());
    textoCopia = '';
    try {
      await navigator.clipboard.writeText(texto);
      estado = 'Informe copiado. Péguelo donde quiera: no se envía a ningún sitio.';
    } catch {
      // (a WebView without clipboard permission: the text is shown to be selected and copied by hand)
      textoCopia = texto;
      estado = 'No se ha podido copiar solo: seleccione el texto de abajo y cópielo.';
    }
  }

  async function poner0() {
    if (!(await confirmar({ titulo: '¿Poner a cero el uso de la app?', mensaje: 'Se borran los contadores de este dispositivo y se empieza a contar desde ahora.', aceptar: 'Poner a cero' }))) return;
    await reiniciarUso();
    textoCopia = '';
    estado = 'Contadores a cero.';
  }
</script>

{#snippet filas(lista: typeof herramientas, barras: boolean)}
  <ul class="filas">
    {#each lista as f (f.zona)}
      <li data-uso={f.zona}>
        <span class="nombre">{f.nombre}</span>
        <span class="dato">{veces(f.v)} · {duracion(f.s)}{f.u ? ` · ${fechaCorta(f.u)}` : ''}</span>
        {#if barras}<span class="barra" aria-hidden="true"><span style:width={`${Math.max(2, (100 * f.s) / maximo)}%`}></span></span>{/if}
      </li>
    {/each}
  </ul>
{/snippet}

<section class="uso" data-uso-app={uso.listo ? 'listo' : 'cargando'}>
  <p class="intro">
    Qué partes de la aplicación usa más y cuáles menos en <strong>este dispositivo</strong>, desde el {fechaCorta(uso.datos.desde)}: cuántas veces
    las ha abierto, cuánto tiempo han estado en pantalla (redondeado al minuto) y cuándo las usó por última vez. Estos datos
    <strong>no salen nunca del dispositivo</strong>: no van en la sincronización, ni en las copias de seguridad, ni en el informe de fallos.
  </p>

  <div class="acciones">
    <button class="boton primario" onclick={copiar} data-copiar-uso><ClipboardCopy size={18} aria-hidden="true" /> Copiar informe</button>
    <button class="boton" onclick={poner0} data-reiniciar-uso><Icono nombre="restablecer" tam={17} /> Poner a cero</button>
  </div>
  <p class="estado" role="status">{estado}</p>
  {#if textoCopia}
    <textarea class="copia" readonly rows="10" aria-label="Informe de uso" data-texto-uso>{textoCopia}</textarea>
  {/if}

  <h2 class="etiqueta21">Partes de la aplicación, de más a menos usada</h2>
  {#if usadas.length}
    {@render filas(usadas, true)}
  {:else}
    <p class="vacio">Todavía no hay datos.</p>
  {/if}
  {#if nunca.length}
    <p class="nunca" data-uso-nunca={nunca.length}><strong>Sin abrir:</strong> {nunca.map((f) => f.nombre).join(', ')}.</p>
  {/if}

  <h2 class="etiqueta21">Secciones del libro</h2>
  <p class="vacio">Abiertas en este dispositivo: {secciones.length} de {totalSecciones}.</p>
  {#if secciones.length}
    <h3>Las más leídas</h3>
    {@render filas(secciones.slice(0, 10), false)}
    {#if secciones.length > 10}
      <h3>Las menos leídas (de las abiertas)</h3>
      {@render filas(menosLeidas(secciones), false)}
    {/if}
  {/if}
</section>

<style>
  .uso {
    max-width: 760px;
  }
  .intro {
    margin: 8px 0 16px;
    color: var(--tinta-suave);
    font-size: 16px;
    line-height: 1.5;
  }
  .acciones {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .acciones .boton {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
  }
  .estado {
    min-height: 1.4em;
    margin: 8px 0;
    color: var(--tinta-suave);
    font-size: 14px;
  }
  .copia {
    width: 100%;
    padding: 8px;
    border: 1px solid var(--linea);
    border-radius: 8px;
    background: var(--superficie);
    color: var(--tinta);
    font-family: var(--mono);
    font-size: 13px;
  }
  h2 {
    margin: 24px 0 8px;
  }
  h3 {
    margin: 16px 0 4px;
    color: var(--titulos);
    font-size: 16px;
  }
  .filas {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .filas li {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 2px 12px;
    padding: 8px 0;
    border-top: 1px solid var(--linea-suave);
  }
  .nombre {
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .dato {
    color: var(--tinta-suave);
    font-size: 14px;
    font-variant-numeric: tabular-nums;
    text-align: right;
  }
  .barra {
    grid-column: 1 / -1;
    height: 6px;
    border-radius: 3px;
    background: var(--linea-suave);
    overflow: hidden;
  }
  .barra > span {
    display: block;
    height: 100%;
    border-radius: 3px;
    background: var(--v11-azul);
  }
  .vacio,
  .nunca {
    color: var(--tinta-suave);
    font-size: 15px;
    line-height: 1.5;
  }
  @media (max-width: 600px) {
    .filas li {
      grid-template-columns: 1fr;
    }
    .dato {
      text-align: left;
    }
  }
</style>
