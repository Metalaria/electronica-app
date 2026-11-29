<script lang="ts">
  // 2.3 «Erratas anotadas» in the Guía de uso (#/guia/erratas): the notes of «Esto está mal» kept on this device
  // (lib/erratas-locales.svelte.ts), newest first, each linked to its section with the number it has NOW; export as a
  // file for the author (shared format 3), delete one or all. Not in the synchronisation nor in the backups (said here).
  import { onMount } from 'svelte';
  import FileDown from '@lucide/svelte/icons/file-down';
  import { app } from '../../lib/estado.svelte';
  import { erratas, cargarErratas, borrarErrata, borrarTodasErratas, ficheroErratas } from '../../lib/erratas-locales.svelte';
  import { guardarFichero, CANCELADO } from '../../lib/sincronizacion/fichero';
  import { confirmar } from '../../lib/confirmar';
  import { resolverEtiqueta } from '../../lib/etiquetas-libro';
  import { PRACTICA_DE_SECCION } from '../instrumentos/practicas/mapa';
  import Icono from '../Icono.svelte';

  let estado = $state('');
  let error = $state('');

  onMount(() => {
    cargarErratas().catch((e: unknown) => (error = `No se han podido leer las notas: ${e instanceof Error ? e.message : String(e)}`));
  });

  const lista = $derived([...erratas.notas].reverse());

  function donde(label: string, numero: string): { texto: string; href: string | null } {
    const d = resolverEtiqueta(label, app.refs, PRACTICA_DE_SECCION);
    if (!d) return { texto: numero ? `${numero} (ya no está en esta edición)` : label, href: null };
    const cambio = numero && d.num !== numero ? ` (era ${numero})` : '';
    return { texto: `${d.num}${cambio}`, href: d.ruta };
  }

  function fecha(iso: string): string {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' });
  }

  async function exportar() {
    error = '';
    estado = '';
    try {
      const f = ficheroErratas();
      const r = await guardarFichero(f.nombre, f.texto);
      if (r === CANCELADO) return;
      estado = r === 'guardado' ? `Guardado «${f.nombre}».` : `Descargado «${f.nombre}».`;
    } catch (e) {
      error = `No se ha podido guardar el fichero: ${e instanceof Error ? e.message : String(e)}`;
    }
  }

  async function borrarUna(id: string, n: string) {
    if (!(await confirmar({ titulo: `¿Borrar la nota de ${n}?`, aceptar: 'Borrar' }))) return;
    await borrarErrata(id).catch((e: unknown) => (error = `No se ha podido borrar: ${e instanceof Error ? e.message : String(e)}`));
  }

  async function borrarTodas() {
    const n = erratas.notas.length;
    if (!(await confirmar({ titulo: `¿Borrar ${n === 1 ? 'la nota' : `las ${n} notas`}?`, mensaje: 'Se borran de este dispositivo y no se pueden recuperar. Si aún no las ha enviado, expórtelas antes.', aceptar: 'Borrar todas' }))) return;
    await borrarTodasErratas().catch((e: unknown) => (error = `No se ha podido borrar: ${e instanceof Error ? e.message : String(e)}`));
    estado = 'Notas borradas.';
  }
</script>

<section class="erratas" aria-labelledby="h-erratas" data-erratas-anotadas={erratas.notas.length}>
  <p class="intro">
    Lo que ha anotado con «Esto está mal» (el botón de la bandera junto al título de cada sección). Las notas se guardan
    <strong>solo en este dispositivo</strong>: no van en la sincronización ni en las copias de seguridad. Para enviarlas al autor, use «Exportar»: se
    guarda un fichero <code>epa-erratas-…json</code> con la sección, el texto seleccionado y su nota.
  </p>

  <div class="acciones">
    <button class="boton primario" onclick={exportar} disabled={!erratas.notas.length} data-exportar-erratas><FileDown size={18} aria-hidden="true" /> Exportar</button>
    <button class="boton" onclick={borrarTodas} disabled={!erratas.notas.length} data-borrar-erratas><Icono nombre="borrar" tam={17} /> Borrar todas</button>
  </div>
  <p class="estado" role="status">{estado}</p>
  {#if error}<p class="error" role="alert">{error}</p>{/if}

  {#if !erratas.listo && !error}
    <p class="vacio">Cargando…</p>
  {:else if !lista.length}
    <p class="vacio" data-sin-erratas>No hay ninguna nota. Cuando algo del libro le parezca mal, pulse la bandera junto al título de la sección (si antes selecciona el texto, la nota lo incluye).</p>
  {:else}
    <ul class="lista">
      {#each lista as n (n.id)}
        {@const d = donde(n.label, n.numero)}
        <li class="nota" data-errata={n.id}>
          <div class="cab">
            {#if d.href}<a href={d.href}>Sección {d.texto}</a>{:else}<span>Sección {d.texto}</span>{/if}
            <span class="fecha">{fecha(n.fecha)} · {n.dispositivo}</span>
            <button class="boton-icono" aria-label={`Borrar la nota de ${n.numero || n.label}`} onclick={() => borrarUna(n.id, n.numero || n.label)} data-borrar-errata
              ><Icono nombre="borrar" tam={17} /></button
            >
          </div>
          {#if n.cita}<blockquote>«{n.cita}»</blockquote>{/if}
          {#if n.nota}<p class="texto">{n.nota}</p>{/if}
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .erratas {
    max-width: 760px;
  }
  .intro {
    margin: 8px 0 16px;
    color: var(--tinta-suave);
    font-size: 16px;
    line-height: 1.5;
  }
  code {
    font-family: var(--mono);
    font-size: 0.92em;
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
  .error {
    margin: 0 0 8px;
    color: var(--mal-texto);
    font-size: 14px;
  }
  .vacio {
    color: var(--tinta-suave);
    font-size: 15px;
    line-height: 1.5;
  }
  .lista {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .nota {
    padding: 12px 0;
    border-top: 1px solid var(--linea-suave);
  }
  .cab {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 12px;
  }
  .cab a {
    color: var(--acento);
    font-weight: 600;
  }
  .cab .fecha {
    color: var(--tinta-tenue);
    font-size: 13.5px;
  }
  .cab .boton-icono {
    margin-left: auto;
  }
  blockquote {
    margin: 6px 0 0;
    padding-left: 10px;
    border-left: 3px solid var(--linea);
    color: var(--tinta-suave);
    font-family: var(--serif);
    font-style: italic;
  }
  .texto {
    margin: 6px 0 0;
    white-space: pre-wrap;
    line-height: 1.5;
  }
</style>
