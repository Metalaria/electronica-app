<script lang="ts">
  // 4.0 (#/clases/<curso>/errores): the course's misconception catalogue — each one with its explanation and where it
  // comes back — and, first, the ones the learner has shown (how many times, where), the newest first.
  import { erroresMostrados, clases40 } from '../../lib/clases40/almacenes.svelte';
  import { bloqueDeTarjeta, valorTexto, valoresCon } from '../../lib/clases40/datos';
  import { hrefClase, rutaDeDonde } from '../../lib/clases40/ruta';
  import type { CursoClases40 } from '../../lib/clases40/tipos';
  import Texto40 from './Texto40.svelte';

  let { d }: { d: CursoClases40 } = $props();
  const valor = $derived(valorTexto(d.clase.modelo, valoresCon(d.clase.modelo)));
  const mostrados = $derived((void clases40.errores, erroresMostrados(d.curso)));
  const veces = $derived(new Map(mostrados.map((x) => [x.id, x])));
  const lista = $derived([...(d.errores?.errores ?? [])].sort((a, b) => (veces.get(b.id)?.ultima ?? 0) - (veces.get(a.id)?.ultima ?? 0)));
  const href = (donde: string) => rutaDeDonde(donde, (c, id) => (c === d.curso ? (bloqueDeTarjeta(d, id)?.id ?? null) : null), (p, n) => d.libro[`${p}#${n}`]?.ancla ?? null);
</script>

<div class="pagina21 errores40" data-errores40={d.curso}>
  <p class="antetitulo21"><a href={hrefClase(d.curso)}>{d.nombreCurso} · {d.tipo === 'capitulo' ? 'Clase del temario' : 'Clase magistral'}</a></p>
  <h1 class="titulo21">Errores que vigilar</h1>
  <p class="subtitulo21">{mostrados.length ? `Ha mostrado ${mostrados.length} de los ${lista.length} del curso.` : 'Todavía no ha mostrado ninguno de los errores del curso.'}</p>
  <ul class="lista40e">
    {#each lista as e (e.id)}
      {@const x = veces.get(e.id)}
      <li class="error40" class:visto={!!x} data-error={e.id}>
        <h2><Texto40 s={e.nombre} {valor} />{#if x}<span class="veces40"> · {x.veces === 1 ? 'una vez' : `${x.veces} veces`}</span>{/if}</h2>
        <p><Texto40 s={e.explicacion} {valor} /></p>
        <p class="suave40x">Vuelve a salir en:</p>
        <ul class="donde40">
          {#each e.reaparece as r (r.donde)}
            {@const h = href(r.donde)}
            <li>{#if h}<a href={h}><Texto40 s={r.texto} {valor} /></a>{:else}<Texto40 s={r.texto} {valor} />{/if}</li>
          {/each}
        </ul>
      </li>
    {/each}
  </ul>
</div>

<style>
  .lista40e {
    list-style: none;
    padding: 0;
    margin: 16px 0 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .error40 {
    padding: 14px 18px;
    border-radius: 16px;
    background: var(--superficie-2);
    border: 1px solid var(--linea);
  }
  .error40.visto {
    border: 2px solid var(--ambar-relleno);
  }
  .error40 h2 {
    margin: 0 0 6px;
    font-size: 17px;
  }
  .error40 p {
    margin: 0 0 6px;
    line-height: 1.5;
  }
  .veces40 {
    font-weight: 400;
    color: var(--ambar);
    font-size: 14px;
  }
  .suave40x {
    font-size: 13px;
    color: var(--tinta-suave);
  }
  .donde40 {
    margin: 0;
    padding-left: 18px;
    font-size: 14px;
  }
  .donde40 a {
    display: inline-block;
    padding: 4px 0;
    line-height: 1.5;
  }
</style>
