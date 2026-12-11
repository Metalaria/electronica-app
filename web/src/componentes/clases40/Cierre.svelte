<script lang="ts">
  // 4.0 (master classes): the closing block — an exam problem of the book graded with its rubric (Problema.svelte),
  // then the summary that answers the class's question, with the learner's prediction set against the model and the
  // bench (`pregunta_inicial.comparar`). Delivering and correcting the problem completes the class. The attempt is kept
  // in `clases-examenes` («<curso>/cierre»), merged like an exam's: a «solution seen» is never lost between devices.
  import { clases40, completarClase, guardarExamen, intentoCierre, itemClase, itemTarjeta, marcarHecha } from '../../lib/clases40/almacenes.svelte';
  import { compararPrediccion, idCierre, type ItemExamen } from '../../lib/clases40/progreso';
  import { formatearDe, tarjetaDe, valorTexto, valoresCon } from '../../lib/clases40/datos';
  import { formatoValor } from '../calculadoras/unidades';
  import { hrefClase } from '../../lib/clases40/ruta';
  import type { Cierre40, CursoClases40 } from '../../lib/clases40/tipos';
  import Texto40 from './Texto40.svelte';
  import FiguraCita from './FiguraCita.svelte';
  import Problema from './Problema.svelte';

  let { d, cierre }: { d: CursoClases40; cierre: Cierre40 } = $props();
  const m = $derived(d.clase.modelo);
  const v = $derived(valoresCon(m));
  const valor = $derived(valorTexto(m, v));
  const item = $derived(itemTarjeta(d.curso, 'cierre'));
  const intento = $derived((void clases40.examenes, intentoCierre(d.curso)) ?? { t: 0, inicio: 0, limite: cierre.minutos, partes: {} });
  const hecho = $derived(!!item?.hecho);
  const pred = $derived(itemClase(d.curso)?.prediccion);
  const p = $derived(d.clase.pregunta_inicial);

  function guardar(it: ItemExamen) {
    guardarExamen(idCierre(d.curso), { ...it, inicio: it.inicio || Date.now() });
  }
  function evaluado() {
    marcarHecha(d.curso, 'cierre');
    completarClase(d.curso);
  }

  const comparaciones = $derived.by(() => {
    void clases40.clases;
    return p.comparar.map((c) => {
      if ('calculo' in c) return { rotulo: c.rotulo, valor: v[c.calculo], texto: formatearDe(m, c.calculo, v), u: undefined as number | undefined };
      const r = itemTarjeta(d.curso, c.tarjeta)?.resultado;
      const unidad = r?.unidad ?? (p.respuesta.tipo === 'numero' ? p.respuesta.unidad : '');
      return {
        rotulo: c.rotulo,
        valor: r?.valor,
        u: r?.incertidumbre,
        texto: r?.valor !== undefined ? `${formatoValor(r.valor, unidad, 3, false)}${r.incertidumbre !== undefined ? ` ± ${formatoValor(r.incertidumbre, unidad, 2, false)}` : ''}` : `todavía sin medir (${tarjetaDe(d, c.tarjeta)?.titulo ?? c.tarjeta})`,
      };
    });
  });
  const SENTIDO: Record<string, string> = { igual: 'casi igual', corto: 'se quedó corto', pasado: 'se pasó', signo: 'con el signo cambiado' };
</script>

<section class="cierre40" data-cierre>
  <h2 class="tit40c"><Texto40 s={cierre.titulo} {valor} /></h2>
  <div class="problema40">
    <p class="enun40c"><Texto40 s={cierre.problema.enunciado} {valor} /></p>
    {#if cierre.problema.figura}<FiguraCita {d} clave={cierre.problema.figura} />{/if}
    <Problema partes={cierre.problema.partes} modelo={m} {intento} {guardar} idXp={`clase40-${d.curso}-cierre`} alEvaluar={evaluado} />
  </div>

  {#if hecho}
    <div class="resumen40" data-resumen-clase>
      <h2>La respuesta a la pregunta de la clase</h2>
      <p class="pregunta40c"><Texto40 s={p.texto} {valor} /></p>
      <p><Texto40 s={cierre.resumen_final.respuesta} {valor} /></p>
      <dl class="compara40" data-comparacion>
        <div>
          <dt>Su predicción</dt>
          <dd data-su-prediccion>{pred ? (pred.valor !== undefined ? formatoValor(pred.valor, p.respuesta.tipo === 'numero' ? p.respuesta.unidad : '', 3, true) : pred.texto ?? (p.respuesta.tipo === 'opciones' && pred.opcion !== undefined ? p.respuesta.opciones[pred.opcion]?.texto : '')) : 'no la escribió'}</dd>
        </div>
        {#each comparaciones as c (c.rotulo)}
          <div>
            <dt><Texto40 s={c.rotulo} {valor} /></dt>
            <dd>{c.texto}{#if pred?.valor !== undefined && c.valor !== undefined && Number.isFinite(c.valor)}{@const x = compararPrediccion(pred.valor, c.valor)}<span class="sentido40"> · {SENTIDO[x.sentido]}{x.sentido !== 'igual' && x.sentido !== 'signo' ? ` (${Math.round(Math.abs(x.relativa) * 100)} %)` : ''}</span>{/if}</dd>
          </div>
        {/each}
      </dl>
      <ul class="ideas40">
        {#each cierre.resumen_final.ideas as i (i.titulo)}
          <li><strong><Texto40 s={i.titulo} {valor} /></strong> <Texto40 s={i.texto} {valor} /></li>
        {/each}
      </ul>
      <a class="boton primario" href={hrefClase(d.curso)}>Volver al mapa de la clase</a>
    </div>
  {/if}
</section>

<style>
  .cierre40 {
    display: flex;
    flex-direction: column;
    gap: 16px;
    max-width: 52em;
  }
  .tit40c {
    margin: 0;
    font-family: var(--titular);
    font-size: clamp(22px, 3vw, 28px);
  }
  .problema40 {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .enun40c {
    margin: 0;
    font-size: 16px;
    line-height: 1.5;
  }
  .resumen40 {
    padding: 20px 24px;
    border-radius: 20px;
    background: var(--acento-tinte);
    border: 1px solid var(--acento-borde);
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .resumen40 h2 {
    margin: 0;
    font-family: var(--titular);
    font-size: 20px;
  }
  .resumen40 p {
    margin: 0;
    line-height: 1.5;
  }
  .pregunta40c {
    color: var(--tinta-suave);
    font-style: italic;
  }
  .compara40 {
    margin: 0;
    display: grid;
    gap: 6px;
  }
  .compara40 div {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
  }
  .compara40 dt {
    font-weight: 600;
    min-width: 12em;
  }
  .compara40 dd {
    margin: 0;
    font-family: var(--mono);
  }
  .sentido40 {
    font-family: var(--sans);
    color: var(--tinta-suave);
  }
  .ideas40 {
    margin: 0;
    padding-left: 20px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    line-height: 1.5;
  }
  .resumen40 .boton {
    align-self: flex-start;
  }
</style>
