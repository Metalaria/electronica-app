<script lang="ts">
  // «Montar › Prácticas» (#/instrumentos), 3.0 (point 6): the twelve practices of printed chapter 21, each with its
  // five ways (componentes/practica30/MarcoPractica.svelte), and the free bench. «Caracterizar el banco» and the
  // notebook, which were here, are in «Medir».
  import { onMount } from 'svelte';
  import { PRACTICAS } from './practicas/practicas';
  import { app } from '../../lib/estado.svelte';
  // 1.1: each practice also as a guided lab, with its progress
  import { cargarLaboratorio, registroLab } from '../../lib/laboratorio.svelte';
  import { laboratorioDe } from './practicas/laboratorios';
  import { labCompletado } from '../../lib/laboratorio';
  import { NOMBRE_FORMA, rutaForma } from '../practica30/MarcoPractica.svelte';

  onMount(() => void cargarLaboratorio());
  function avanceLab(n: number): string {
    const r = registroLab(n);
    const total = laboratorioDe(n)?.pasos.length ?? 0;
    // (review 11a: completed by `c` or by the steps done — after a merge of two devices only `h` may cover it)
    if (labCompletado(r, laboratorioDe(n)?.pasos.map((x) => x.id) ?? [])) return 'completado';
    return r?.h.length ? `${Math.min(r.h.length, total)} de ${total} pasos` : `${total} pasos`;
  }
</script>

<div class="pagina21 portada" data-practicas>
  <div class="secciones21">
    <header class="cabeza21">
      <h1 class="titulo21">Prácticas</h1>
      <p class="nota21">
        Las doce prácticas del capítulo {app.indice?.partes['cap22']?.num ?? '21'}, cada una de cinco maneras: en el banco virtual (el Brymen BM869s y el FNIRSI
        2C53T dibujados, midiendo el circuito que simula ngspice), como laboratorio guiado, en la protoboard virtual, en su protoboard paso a paso y medida con
        su banco real.
      </p>
    </header>

    <ol class="practicas">
      {#each PRACTICAS as p (p.n)}
        <li>
          <a class="principal" href={`#/instrumentos/practica/${p.n}`} data-practica-lista={p.n}>
            <span class="n" aria-hidden="true">{p.n}</span>
            <span class="t"><span class="solo-lector">Práctica {p.n}: </span>{p.titulo}</span>
          </a>
          <ul class="otras" aria-label={`Otras maneras de hacer la práctica ${p.n}`}>
            <li><a class="lab" href={`#/instrumentos/laboratorio/${p.n}`} data-laboratorio-enlace={p.n}>Laboratorio guiado <span class="avance">· {avanceLab(p.n)}</span></a></li>
            {#each ['protoboard', 'montaje', 'medir'] as const as f (f)}
              <li><a class="lab" href={rutaForma(f, p.n)} data-forma-lista={f}>{NOMBRE_FORMA[f]}</a></li>
            {/each}
          </ul>
        </li>
      {/each}
    </ol>

    <section class="seccion21" aria-labelledby="pr-libre">
      <h2 class="subtitulo21" id="pr-libre">Banco libre</h2>
      <p class="nota21">Cualquier netlist del simulador en el banco virtual: elija el circuito, conecte los instrumentos y mida.</p>
      <a class="boton primario libre" href="#/instrumentos/libre">Abrir el banco libre</a>
    </section>
  </div>
</div>

<style>
  .portada {
    font-family: var(--sans);
  }
  .practicas {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
    gap: 12px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .practicas > li {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 14px 16px 10px;
    border: 1px solid var(--v11-linea);
    border-radius: var(--v11-radio-panel);
    background: var(--v11-panel);
  }
  .principal {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 48px;
    color: var(--v11-tinta);
    text-decoration: none;
  }
  .principal:hover .t {
    color: var(--a21);
  }
  .n {
    display: inline-grid;
    flex: none;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: var(--a21-tinte);
    color: var(--a21);
    font-weight: 700;
  }
  .t {
    font-size: 17px;
    font-weight: 600;
    line-height: 1.3;
  }
  .otras {
    display: flex;
    flex-wrap: wrap;
    gap: 0 16px;
    margin: 0;
    padding: 0 0 0 44px;
    list-style: none;
  }
  .lab {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    color: var(--a21);
    font-size: 14.5px;
    font-weight: 600;
    text-decoration: none;
  }
  .lab:hover {
    text-decoration: underline;
  }
  .avance {
    margin-left: 4px;
    color: var(--v11-tinta-suave);
    font-weight: 400;
  }
  .libre {
    align-self: flex-start;
  }
  @media (pointer: coarse) {
    .lab {
      min-height: 48px;
    }
  }
</style>
