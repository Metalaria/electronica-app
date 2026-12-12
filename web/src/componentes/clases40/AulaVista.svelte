<script lang="ts">
  // 4.0 (master classes): what the audience sees of a projected step (mock-up «Modo proyección en el aula», left) —
  // big type, the step's title, what has been revealed so far (texts, figures of the book, a concept question's answer,
  // a derivation's steps), the live readings of the bench and its traces. Drawn from the projection's state only
  // (lib/clases40/proyeccion.ts): the same component in the presenter's preview, in aula.html and in the app's own
  // audience route. Never shows the presenter's notes.
  import { detallePaso, pasosProyeccion, type EstadoProyeccion } from '../../lib/clases40/proyeccion';
  import { escribir } from '../../lib/clases40/expresion';
  import { leer } from '../../lib/clases40/simbolico';
  import { formatearDe, valorTexto, valoresCon } from '../../lib/clases40/datos';
  import type { CursoClases40, TarjetaDeduccion } from '../../lib/clases40/tipos';
  import Texto40 from './Texto40.svelte';
  import FiguraCita from './FiguraCita.svelte';

  let { d, e, vista = false }: { d: CursoClases40; e: EstadoProyeccion; vista?: boolean } = $props();
  const pasos = $derived(pasosProyeccion(d.clase));
  const paso = $derived(pasos[Math.min(e.paso, pasos.length - 1)]);
  const det = $derived(detallePaso(d.clase, paso));
  const m = $derived(d.clase.modelo);
  const v = $derived(valoresCon(m, det.tarjeta?.fijar));
  const valor = $derived(valorTexto(m, v));
  const revelar = $derived(det.proyeccion?.revelar ?? []);
  const titulo = $derived(det.proyeccion?.titulo ?? det.tarjeta?.titulo ?? det.bloque?.titulo ?? d.clase.titulo);

  function escritaPaso(t: TarjetaDeduccion, k: number): string | null {
    const p = t.pasos[k]!;
    try {
      const sim = (n: string) => t.variables[n]?.sim ?? n;
      if (p.expresion) return p.expresion.split('=').map((x) => escribir(leer(x, t.variables).nodo, sim)).join(' = ');
      if (p.esperada) return `${p.pide ? `${sim(p.pide)} = ` : ''}${escribir(leer(p.muestra ?? p.esperada, t.variables).nodo, sim)}`;
    } catch {
      return null;
    }
    return null;
  }
  const alto = 150;
  const camino = (h: number[]) => h.map((y, i) => `${i === 0 ? 'M' : 'L'}${((i / Math.max(1, h.length - 1)) * 520).toFixed(1)} ${(alto - y * alto).toFixed(1)}`).join(' ');
</script>

<div class="aula40" class:vista data-aula-paso={e.paso} data-revelado={e.revelado}>
  {#if det.bloque}
    <p class="ante40a">{det.bloque.id === 'cierre' ? 'Cierre' : `Bloque ${det.numeroBloque}`} · <Texto40 s={det.bloque.titulo} {valor} /></p>
  {/if}
  <h1 class="titulo40a" data-aula-titulo><Texto40 s={paso?.tipo === 'pregunta' ? 'La pregunta de la clase' : titulo} {valor} /></h1>

  {#if paso?.tipo === 'pregunta'}
    <p class="grande40a"><Texto40 s={d.clase.pregunta_inicial.texto} {valor} /></p>
    <p class="suave40a">Escriba su predicción antes de seguir.</p>
  {:else if det.tarjeta?.tipo === 'concepto' && !revelar.length}
    <ol class="opciones40a" type="A">
      {#each det.tarjeta.opciones as o, k (k)}
        <li class:bien={e.revelado > 0 && o.bien} data-aula-opcion={k}><Texto40 s={o.texto} {valor} />{#if e.revelado > 0 && o.bien}<span class="solo-lector"> (correcta)</span>{/if}</li>
      {/each}
    </ol>
  {:else if det.tarjeta?.tipo === 'deduccion' && !revelar.length}
    <ol class="pasos40a">
      {#each det.tarjeta.pasos as p, k (p.id)}
        <li class:oculto={k >= e.revelado}>
          <span><Texto40 s={p.titulo} {valor} /></span>
          {#if k < e.revelado && escritaPaso(det.tarjeta, k)}<span class="expr40a"><Texto40 s={escritaPaso(det.tarjeta, k)} {valor} /></span>{/if}
        </li>
      {/each}
    </ol>
  {:else if det.tarjeta?.tipo === 'ejemplo' && !revelar.length}
    <p class="grande40a"><Texto40 s={det.tarjeta.enunciado} {valor} /></p>
    <ol class="pasos40a">
      {#each det.tarjeta.pasos as p, k (k)}
        <li class:oculto={k >= e.revelado}><Texto40 s={p.texto} {valor} />{#if k < e.revelado}<strong class="expr40a"> = {formatearDe(m, p.resultado, v)}</strong>{/if}</li>
      {/each}
    </ol>
  {:else if det.tarjeta?.tipo === 'estimar' && !revelar.length}
    <p class="grande40a"><Texto40 s={det.tarjeta.texto ?? det.tarjeta.titulo} {valor} /></p>
    {#if e.revelado > 0}<p class="grande40a" data-aula-resultado>El cálculo da {formatearDe(m, det.tarjeta.objetivo, v)}.</p>{/if}
  {:else if det.tarjeta?.tipo === 'explicacion' && !revelar.length}
    {#if det.tarjeta.texto}<p class="grande40a"><Texto40 s={det.tarjeta.texto} {valor} /></p>{/if}
    {#if det.tarjeta.figura}<FiguraCita {d} clave={det.tarjeta.figura} grande />{/if}
  {:else if paso?.tipo === 'cierre' && !revelar.length}
    {@const c = d.clase.bloques.find((b) => b.id === 'cierre')}
    {#if c && 'problema' in c}
      <p class="grande40a"><Texto40 s={c.problema.enunciado} {valor} /></p>
      {#if e.revelado > 0}<p class="grande40a"><Texto40 s={c.resumen_final.respuesta} {valor} /></p>{/if}
    {/if}
  {/if}

  {#if !det.proyeccion?.lecturas?.length && e.banco && e.lecturas.length}
    <!-- 4.1 (app41, point 6): the live readings of the bench card being projected, with the labels the presenter sent -->
    <div class="lecturas40a" data-aula-lecturas data-aula-banco={e.banco}>
      {#each e.lecturas as x, k (k)}
        <div class="lectura40a">
          <p class="rot40a"><Texto40 s={x.rotulo} {valor} /></p>
          <p class="val40a" class:sin={!x.vivo} data-lectura={k}>{x.texto}</p>
        </div>
      {/each}
    </div>
  {/if}

  {#if det.proyeccion?.lecturas?.length}
    <div class="lecturas40a" data-aula-lecturas>
      {#each det.proyeccion.lecturas as l, k (k)}
        {@const x = e.lecturas[k]}
        <div class="lectura40a" class:cociente={'cociente' in l}>
          <p class="rot40a"><Texto40 s={l.rotulo} {valor} /></p>
          <p class="val40a" class:sin={!x || !x.vivo} data-lectura={k}>{x?.texto ?? 'Sin lectura'}</p>
        </div>
      {/each}
    </div>
  {/if}

  {#if revelar.length}
    <div class="revelar40a">
      {#each revelar.slice(0, e.revelado) as r, k (k)}
        {#if 'texto' in r}<p class="grande40a" data-revelado-paso={k}><Texto40 s={r.texto} {valor} /></p>{:else}<FiguraCita {d} clave={r.figura} grande />{/if}
      {/each}
    </div>
  {/if}

  {#if det.proyeccion?.trazas || e.banco === 'trazas'}
    {#if e.trazas}
      <svg class="trazas40a" role="img" aria-label="Las dos trazas del osciloscopio: CH1 en azul y CH2 en naranja" viewBox={`0 0 520 ${alto}`} preserveAspectRatio="none" data-aula-trazas>
        <path d={`M0 ${alto / 2}h520`} class="eje40a" />
        {#if e.trazas[0]}<path d={camino(e.trazas[0])} class="ch1" />{/if}
        {#if e.trazas[1]}<path d={camino(e.trazas[1])} class="ch2" />{/if}
      </svg>
    {:else}
      <p class="suave40a">Sin trazas del osciloscopio: conecte el FNIRSI en la ventana del profesor.</p>
    {/if}
  {/if}
</div>

<style>
  .aula40 {
    display: flex;
    flex-direction: column;
    gap: 22px;
    padding: 28px 32px;
    box-sizing: border-box;
    min-height: 100%;
    background: var(--superficie-2);
    color: var(--tinta);
    font-size: 22px;
  }
  .aula40.vista {
    font-size: 15px;
    gap: 12px;
    padding: 18px 20px;
    border-radius: 20px;
    border: 1px solid var(--linea);
  }
  .ante40a {
    margin: 0;
    font-size: 0.7em;
    color: var(--tinta-suave);
  }
  .titulo40a {
    margin: 0;
    font-family: var(--titular);
    font-size: 1.6em;
    font-weight: 600;
    line-height: 1.15;
  }
  .grande40a {
    margin: 0;
    font-size: 1.1em;
    line-height: 1.4;
  }
  .suave40a {
    margin: 0;
    color: var(--tinta-suave);
    font-size: 0.8em;
  }
  .opciones40a,
  .pasos40a {
    margin: 0;
    padding-left: 1.4em;
    display: flex;
    flex-direction: column;
    gap: 0.5em;
    line-height: 1.35;
  }
  .opciones40a li.bien {
    color: var(--bien-texto);
    font-weight: 600;
  }
  .pasos40a li {
    display: flex;
    flex-direction: column;
  }
  .pasos40a li.oculto {
    color: var(--tinta-suave);
  }
  .expr40a {
    font-family: var(--mono);
    font-weight: 500;
  }
  .lecturas40a {
    display: flex;
    gap: 18px;
    flex-wrap: wrap;
  }
  .lectura40a {
    flex: 1;
    min-width: 8em;
    padding: 0.7em 0.9em;
    border-radius: 16px;
    background: var(--fondo);
  }
  .lectura40a.cociente {
    border: 2px solid var(--acento);
  }
  .rot40a {
    margin: 0;
    font-size: 0.7em;
    color: var(--tinta-suave);
  }
  .val40a {
    margin: 0;
    font: 500 1.7em var(--mono);
  }
  .val40a.sin {
    font-size: 1em;
    color: var(--tinta-suave);
  }
  .revelar40a {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .trazas40a {
    width: 100%;
    max-width: 900px;
    height: 150px;
  }
  .eje40a {
    stroke: var(--linea);
    stroke-width: 1;
    fill: none;
  }
  .ch1 {
    stroke: var(--acento);
    stroke-width: 2.5;
    fill: none;
  }
  .ch2 {
    stroke: var(--ambar-relleno);
    stroke-width: 2.5;
    fill: none;
  }
</style>
