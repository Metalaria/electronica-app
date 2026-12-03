<script lang="ts">
  // 1.1 «Proyectos por etapas» (#/etapas/<parte>[/<n>]): the four detailed projects of the book (printed chapters
  // 48–51), each built stage by stage in the schematic editor; one project's stages; or a stage (Etapa.svelte).
  // 3.0 (point 6): #/etapas alone goes to #/proyectos (lib/ruta-pura.ts), where each project links to its stages, so
  // the former index of the four is gone.
  // Printed chapter 47 (file cap48) is their common introduction: its four designs are these projects' block maps, with
  // no values to design (lib/proyectos11/etapas.ts), so it is linked here, not staged.
  import Check from '@lucide/svelte/icons/check';
  import { onMount } from 'svelte';
  import { infoParte, rotuloParte } from '../../lib/datos';
  import { proyectoDe } from '../../lib/proyectos11/etapas';
  import { cargarProyectos, etapasHechas, registroEtapa } from '../../lib/proyectos11/estado.svelte';
  import Etapa from './Etapa.svelte';

  let { ancla = '' }: { ancla?: string } = $props();

  const partes = $derived(ancla.split('/').filter(Boolean));
  const proyecto = $derived(partes[0] ? proyectoDe(partes[0]) : undefined);
  const etapa = $derived(proyecto && partes[1] ? proyecto.etapas.find((e) => String(e.n) === partes[1]) : undefined);
  const capitulo = (parte: string) => {
    const i = infoParte(parte);
    return i ? `${rotuloParte(parte)}` : parte;
  };

  onMount(() => void cargarProyectos());
</script>

<div class="pagina">
  {#if etapa && proyecto}
    <nav class="miga" aria-label="Ruta"><a href="#/proyectos">Proyectos</a> › <a href={`#/etapas/${proyecto.parte}`}>{proyecto.corto}</a></nav>
    {#key etapa.id}
      <Etapa {proyecto} {etapa} />
    {/key}
  {:else if proyecto && !partes[1]}
    <nav class="miga" aria-label="Ruta"><a href="#/proyectos">Proyectos</a></nav>
    <section class="proyecto" data-proyecto={proyecto.parte}>
      <p class="etiqueta">{capitulo(proyecto.parte)} · {etapasHechas(proyecto.parte)} de {proyecto.etapas.length} etapas superadas</p>
      <h1>{proyecto.titulo}</h1>
      <p>{@html proyecto.resumen}</p>
      <ol class="etapas">
        {#each proyecto.etapas as e (e.id)}
          {@const r = registroEtapa(e.id)}
          <li>
            <a class="fila" href={`#/etapas/${proyecto.parte}/${e.n}`} data-etapa-lista={e.id}>
              <span class="marca" class:hecha={!!r?.h} aria-hidden="true">{#if r?.h}<Check size={16} strokeWidth={3} />{:else}{e.n}{/if}</span>
              <span class="txt"><strong>Etapa {e.n}: {@html e.titulo}</strong><span class="sub">{@html e.objetivo}</span></span>
              <span class="estado">{r?.h ? 'Superada' : r?.n ? `${r.n} ${r.n === 1 ? 'comprobación' : 'comprobaciones'}` : 'Sin empezar'}</span>
            </a>
          </li>
        {/each}
      </ol>
      <p class="enlaces">
        <a href={`#/${proyecto.parte}`}>Leer el capítulo</a>
        {#if proyecto.placa}<a href={`#/proyectos/${proyecto.placa}`}>Ver la placa del proyecto</a>{/if}
      </p>
    </section>
  {:else if partes.length}
    <p class="aviso" role="alert">No existe ese proyecto o esa etapa. <a href="#/proyectos">Ver los proyectos</a>.</p>
  {/if}
</div>

<style>
  .pagina {
    display: grid;
    gap: var(--e21-2);
    /* 2.1: the page of the system sheet (gutters, 36 px title) */
    max-width: calc(760px + 2 * var(--e21-margen));
    padding: var(--e21-4) var(--e21-margen) var(--e21-8);
    overflow-wrap: anywhere;
    color: var(--v11-tinta);
    font-family: var(--v11-texto);
    font-size: 15px;
    line-height: 1.5;
  }
  .miga {
    color: var(--v11-tinta-suave);
    font-size: 14px;
  }
  .miga a,
  .enlaces a,
  .aviso a {
    display: inline-flex;
    align-items: center;
    min-height: 48px;
    color: var(--v11-azul);
    font-weight: 600;
  }
  h1 {
    margin: 0;
    font-family: var(--v11-titular);
    font-size: var(--t21-pagina);
    font-weight: 600;
    line-height: 1.15;
  }
  p {
    margin: 0;
  }
  .proyecto {
    display: grid;
    gap: 12px;
  }
  .etiqueta {
    color: var(--v11-tinta-suave);
    font-size: 12.5px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .aviso {
    padding: 10px 12px;
    border-radius: var(--v11-radio-panel);
    background: var(--v11-mal-tinte);
    color: var(--v11-mal-texto);
  }
  .etapas {
    display: grid;
    gap: 12px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .fila {
    display: grid;
    grid-template-columns: 34px minmax(0, 1fr) auto;
    gap: 10px;
    align-items: center;
    min-height: 56px;
    padding: 12px;
    border: 1px solid var(--v11-linea);
    border-radius: var(--v11-radio-panel);
    background: var(--v11-fondo);
    color: var(--v11-tinta);
    text-decoration: none;
  }
  .fila:hover {
    border-color: var(--v11-borde);
  }
  .marca {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border: 2px solid var(--v11-borde);
    border-radius: 50%;
    font-weight: 700;
  }
  .marca.hecha {
    border-color: var(--v11-azul);
    background: var(--v11-azul);
    color: var(--v11-sobre-azul);
  }
  .txt {
    display: grid;
    gap: 2px;
  }
  .sub,
  .estado {
    color: var(--v11-tinta-suave);
    font-size: 13.5px;
  }
  @media (max-width: 520px) {
    .fila {
      grid-template-columns: 34px minmax(0, 1fr);
    }
    .estado {
      grid-column: 2;
    }
  }
  .fila:focus-visible,
  a:focus-visible {
    outline: 3px solid var(--v11-foco);
    outline-offset: 2px;
  }
</style>
