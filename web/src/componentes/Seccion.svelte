<script lang="ts">
  // Numbered section heading with the reader's bookmark and personal note. 2.3: «Esto está mal» (an errata note for the
  // author, with the text selected in the section: componentes/erratas/FormErrata.svelte).
  import { tick } from 'svelte';
  import type { BH2 } from '../lib/tipos';
  import { prepararHtml, textoPlano } from '../lib/datos';
  import { usuario, alternarMarcador, guardarNota, LARGO_NOTA } from '../lib/usuario.svelte';
  import Icono from './Icono.svelte';
  import BotonSimular from './BotonSimular.svelte';
  import VerAnimacion from './animaciones/VerAnimacion.svelte';
  import VerEn3D from './tres/VerEn3D.svelte';
  import VerPractica from './instrumentos/VerPractica.svelte';
  import VerKit from './fm7303/VerKit.svelte';
  import VerPlaca from './proyectos/VerPlaca.svelte';
  import VerEtapa from './proyectos11/VerEtapa.svelte';
  import MarcaLeida from './aprender/MarcaLeida.svelte';
  import MarcaDominio from './dominio/MarcaDominio.svelte';
  import InsigniaNuevo from './aprender/InsigniaNuevo.svelte';
  import Footprints from '@lucide/svelte/icons/footprints';
  import { rutaLeccion } from '../lib/lecciones.svelte';
  import Flag from '@lucide/svelte/icons/flag';
  import FormErrata from './erratas/FormErrata.svelte';
  import { citaDeSeccion, vigilarSeleccion } from '../lib/seleccion-lectura';

  let { bloque, parte, indice }: { bloque: BH2; parte: string; indice?: number } = $props();

  const label = $derived(bloque.label ?? '');
  const titulo = $derived(textoPlano(bloque.html));
  const datos = $derived({ parte, label, num: bloque.num ?? '', titulo });
  const marcado = $derived(!!label && label in usuario.marcadores);
  const nota = $derived(label ? usuario.notas[label] : undefined);

  let editando = $state(false);
  let borrador = $state('');
  let area: HTMLTextAreaElement | undefined = $state();

  async function editar() {
    errata = null;
    borrador = nota?.texto ?? '';
    editando = true;
    await tick();
    area?.focus();
  }

  function guardar() {
    guardarNota(datos, borrador);
    editando = false;
  }

  // 2.3: «Esto está mal»
  vigilarSeleccion();
  let errata = $state<{ cita: string } | null>(null);
  let anotada = $state(false);
  let relojAnotada: ReturnType<typeof setTimeout> | undefined;

  function abrirErrata() {
    if (errata) {
      errata = null;
      return;
    }
    editando = false;
    anotada = false;
    errata = { cita: citaDeSeccion(parte, indice) };
  }

  function cerrarErrata(guardada: boolean) {
    errata = null;
    if (!guardada) return;
    anotada = true;
    clearTimeout(relojAnotada);
    relojAnotada = setTimeout(() => (anotada = false), 8000);
  }

  function teclas(ev: KeyboardEvent) {
    if (ev.key === 'Escape') {
      ev.stopPropagation();
      editando = false;
    } else if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) {
      guardar();
    }
  }
</script>

<div class="seccion-cab" data-b={indice}>
  <div class="fila">
    <h2 id={label || undefined}>
      {#if bloque.num}<span class="num">{bloque.num}</span>{/if}{@html prepararHtml(bloque.html)}
    </h2>
    {#if label}
      <div class="herramientas">
        <div class="chips">
          <BotonSimular {label} compacto />
          <VerAnimacion {label} compacto />
          <VerEn3D {label} compacto />
          <VerPractica {label} compacto />
          <VerKit {label} compacto />
          <VerPlaca {label} compacto />
          <VerEtapa {label} compacto />
        </div>
        <!-- Owner's decision (0.11 final pass): «Estudiar por pasos» (0.9: the section as a step-by-step lesson) is one
             of these buttons, not the end of the title. Three to a row, as wide as the three of 0.10.1; it goes under
             the bookmark. (0.12: the tools go under the title when beside it they would make it take more lines.) -->
        <div class="iconos">
          <MarcaLeida {parte} {label} />
          <MarcaDominio {parte} {label} />
          <button
            class="boton-icono"
            aria-pressed={!!nota || editando}
            aria-label={nota ? 'Editar la nota de esta sección' : 'Añadir una nota a esta sección'}
            title={nota ? 'Editar nota' : 'Añadir nota'}
            onclick={editar}><Icono nombre="nota" tam={19} /></button
          >
          <button
            class="boton-icono"
            aria-pressed={marcado}
            aria-label={marcado ? 'Quitar el marcador' : 'Marcar esta sección'}
            title={marcado ? 'Quitar marcador' : 'Marcar sección'}
            onclick={() => alternarMarcador(datos)}
            ><Icono nombre={marcado ? 'marcador-lleno' : 'marcador'} tam={19} /></button
          >
          <button
            class="boton-icono"
            aria-pressed={!!errata}
            aria-label="Esto está mal: anotar una errata de esta sección"
            title="Esto está mal"
            onpointerdown={() => citaDeSeccion(parte, indice)}
            onclick={abrirErrata}
            data-esto-esta-mal><Flag size={18} strokeWidth={1.9} aria-hidden="true" /></button
          >
          <a class="boton-icono por-pasos" href={rutaLeccion(parte, label)} title="Estudiar por pasos" aria-label="Estudiar por pasos" data-por-pasos
            ><Footprints size={18} strokeWidth={1.9} aria-hidden="true" /></a
          >
        </div>
      </div>
    {/if}
  </div>
  {#if bloque.ampliacion}
    <!-- 1.1: a section of a book expansion (contenido/ampliaciones11/), not in the book yet; under the title, so the
         title keeps its lines -->
    <p class="ampliacion-sec" data-ampliacion><InsigniaNuevo titulo="Sección nueva de la aplicación: estará en la próxima edición del libro" /></p>
  {/if}
</div>

{#if errata}
  <FormErrata {label} numero={bloque.num ?? ''} cita={errata.cita} cerrar={cerrarErrata} />
{:else if anotada}
  <p class="errata-anotada" role="status" data-errata-anotada>
    Errata anotada en este dispositivo. Puede verlas y exportarlas en <a href="#/guia/erratas">Guía de uso → Erratas anotadas</a>.
  </p>
{/if}

{#if editando}
  <div class="nota-personal">
    <div class="cab">Nota personal · {bloque.num}</div>
    <textarea
      bind:this={area}
      bind:value={borrador}
      maxlength={LARGO_NOTA}
      placeholder="Escriba aquí su nota sobre esta sección…"
      aria-label="Nota personal"
      onkeydown={teclas}
    ></textarea>
    <div class="botones">
      <span class="cuenta">{borrador.length} / {LARGO_NOTA}</span>
      <button class="boton" onclick={() => (editando = false)}>Cancelar</button>
      <button class="boton primario" onclick={guardar}>Guardar</button>
    </div>
  </div>
{:else if nota}
  <div class="nota-personal">
    <div class="cab">
      <Icono nombre="nota" tam={15} /> Nota personal
      <span class="acc">
        <button class="boton-icono" aria-label="Editar la nota" onclick={editar}><Icono nombre="editar" tam={16} /></button>
        <button class="boton-icono" aria-label="Borrar la nota" onclick={() => guardarNota(datos, '')}
          ><Icono nombre="borrar" tam={16} /></button
        >
      </span>
    </div>
    <div class="texto">{nota.texto}</div>
  </div>
{/if}

<style>
  .por-pasos:hover,
  .por-pasos:focus-visible {
    background: var(--acento-tinte);
    color: var(--acento);
  }
  .errata-anotada {
    margin: -0.4em 0 1.2em;
    color: var(--tinta-suave);
    font-family: var(--sans);
    font-size: 0.86em;
  }
  .ampliacion-sec {
    margin: 4px 0 0;
  }
</style>
