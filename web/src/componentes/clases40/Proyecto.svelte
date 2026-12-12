<script lang="ts">
  // 4.0 (#/clases/<curso>/proyecto): the project that runs through the course — its stages in order, each tied to the
  // course's lessons, the class block, the practices of printed chapter 21 and the bench orders, with what the learner
  // ticks and, where a stage has one, the measurement compared with the model. The last stage is the whole thing.
  import { itemEtapa, marcarEtapa, medirEtapa } from '../../lib/clases40/almacenes.svelte';
  import { hrefBloque, hrefClase } from '../../lib/clases40/ruta';
  import { formatearDe, valorTexto, valoresCon } from '../../lib/clases40/datos';
  import { leerValor } from '../calculadoras/unidades';
  import type { CursoClases40, EtapaProyecto40 } from '../../lib/clases40/tipos';
  import Texto40 from './Texto40.svelte';
  import Borrador from './Borrador.svelte';

  let { d }: { d: CursoClases40 } = $props();
  const pr = $derived(d.proyecto ?? null);
  const m = $derived(pr?.modelo);
  const v = $derived(m ? valoresCon(m) : {});
  const valor = $derived(m ? valorTexto(m, v) : (id: string) => id);
  const hecha = (e: EtapaProyecto40) => e.comprobar.every((c) => itemEtapa(d.curso, e.id)?.marcas[c.id]?.v);
  const hechas = $derived(pr ? pr.etapas.filter(hecha).length : 0);
  let medidas: Record<string, string> = $state({});
  function medir(e: EtapaProyecto40) {
    const x = leerValor(medidas[e.id] ?? '', e.medida?.unidad ?? '');
    if (Number.isFinite(x)) medirEtapa(d.curso, e.id, x);
  }
</script>

<div class="pagina21 proyecto40" data-proyecto40={d.curso}>
  <p class="antetitulo21"><a href={hrefClase(d.curso)}>{d.nombreCurso} · {d.tipo === 'capitulo' ? 'Clase del temario' : 'Clase magistral'}</a></p>
  {#if !pr}
    <h1 class="titulo21">Este curso aún no tiene proyecto</h1>
  {:else}
    <h1 class="titulo21"><Texto40 s={pr.titulo} {valor} /></h1>
    <Borrador estado={pr.estado} />
    <p class="subtitulo21"><Texto40 s={pr.texto} {valor} /> · {hechas} de {pr.etapas.length} etapas hechas.</p>
    <ol class="etapas40">
      {#each pr.etapas as e, i (e.id)}
        {@const it = itemEtapa(d.curso, e.id)}
        <li class="etapa40" class:hecha={hecha(e)} class:final={e.final} data-etapa={e.id}>
          <h2>{i + 1} · <Texto40 s={e.titulo} {valor} />{#if e.final}<span class="et40p"> · el proyecto completo</span>{/if}</h2>
          <p><Texto40 s={e.texto} {valor} /></p>
          <div class="enlaces40">
            {#each e.lecciones as l (l)}<a href={`#/leccion/${l}`}>Lección {l.split('/sec-')[1] ?? l}</a>{/each}
            {#if e.clase}<a href={hrefBloque(d.curso, e.clase)}>El bloque de la clase</a>{/if}
            {#each e.practicas as n (n)}<a href={`#/instrumentos/practica/${n}`}>Práctica {n}</a>{/each}
            {#each e.recetas as r (r)}<a href={`#/banco/ordenes/${r}`}>Medir: {r}</a>{/each}
            {#if e.etapa11}<a href={`#/etapas/${e.etapa11}`}>Proyecto por etapas</a>{/if}
            {#each e.en_el_libro ?? [] as l, k (`${k}:${l.parte}#${l.ancla}`)}<a href={`#/${l.parte}${l.ancla ? `/${l.ancla}` : ''}`} data-enlace-libro><Texto40 s={l.texto} {valor} /></a>{/each}
          </div>
          <fieldset class="marcas40">
            <legend class="solo-lector">Lo hecho en esta etapa</legend>
            {#each e.comprobar as c (c.id)}
              <label class="marca40p"><input type="checkbox" checked={!!it?.marcas[c.id]?.v} onchange={(ev) => marcarEtapa(d.curso, e.id, c.id, (ev.currentTarget as HTMLInputElement).checked)} data-marca={c.id} /> <Texto40 s={c.texto} {valor} /></label>
            {/each}
          </fieldset>
          {#if e.medida}
            <div class="medida40">
              <label for={`med-${e.id}`}><Texto40 s={e.medida.texto} {valor} /></label>
              <input id={`med-${e.id}`} class="campo40m" inputmode="decimal" autocomplete="off" bind:value={medidas[e.id]} onchange={() => medir(e)} />
              <span>{e.medida.unidad}</span>
              {#if it?.medida}
                <span class="suave40m" data-medida-etapa>Anotada: {String(it.medida.valor).replace('.', ',')} {e.medida.unidad}{#if e.medida.calculo}; el modelo da {formatearDe(m!, e.medida.calculo, v)}{/if}</span>
              {/if}
            </div>
          {/if}
        </li>
      {/each}
    </ol>
  {/if}
</div>

<style>
  .proyecto40 {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .etapas40 {
    list-style: none;
    padding: 0;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .etapa40 {
    padding: 14px 18px;
    border-radius: 16px;
    background: var(--superficie-2);
    border: 1px solid var(--linea);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .etapa40.hecha {
    border-color: var(--bien);
  }
  .etapa40.final {
    border-width: 2px;
  }
  .etapa40 h2 {
    margin: 0;
    font-size: 18px;
  }
  .etapa40 p {
    margin: 0;
    line-height: 1.5;
  }
  .et40p {
    font-weight: 400;
    color: var(--tinta-suave);
    font-size: 14px;
  }
  .enlaces40 {
    display: flex;
    gap: 14px;
    flex-wrap: wrap;
    font-size: 14px;
  }
  .marcas40 {
    border: none;
    padding: 0;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .marca40p {
    display: flex;
    gap: 8px;
    align-items: center;
    min-height: 48px;
  }
  .marca40p input {
    width: 22px;
    height: 22px;
  }
  .medida40 {
    display: flex;
    gap: 8px;
    align-items: center;
    flex-wrap: wrap;
  }
  .campo40m {
    width: 120px;
    min-height: 48px;
    box-sizing: border-box;
    padding: 0 10px;
    border-radius: 10px;
    border: 1px solid var(--tinta-tenue);
    background: var(--fondo);
    color: var(--tinta);
    font: 500 15px var(--mono);
  }
  .suave40m {
    font-size: 13px;
    color: var(--tinta-suave);
  }
</style>
