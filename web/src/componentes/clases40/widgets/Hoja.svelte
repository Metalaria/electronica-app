<script lang="ts">
  // 4.0 (app40b, owner's point 7): «Lo que dice la hoja» (CONTRATO_CLASES.md §5.3 hoja): a component's key parameters
  // as facts with their source (manufacturer, document, revision, page) and the link to the manufacturer's PDF, which
  // opens outside the app — the datasheet is never copied or embedded. Beside each parameter, the bench's value when
  // there is one (the author's, appendix M; or the learner's measurement on another card) and whether it falls inside the
  // maker's range (lib/clases40/widgets/hoja.ts).
  import { onMount } from 'svelte';
  import type { PropsWidget40 } from '../../../lib/clases40/tipos';
  import { contrastar, enlaceValido, TEXTO_CONTRASTE, valorBanco, type DatosHoja } from '../../../lib/clases40/widgets/hoja';
  import { cargarReferencia, type BancoReferencia } from '../../../lib/banco24/referencia';
  import { formatoValor } from '../../calculadoras/unidades';
  import TextoClase from './partes/TextoClase.svelte';
  import Cabecera from './partes/Cabecera.svelte';

  let { tarjeta, clase, valores, estado, guardar, completar, resultados }: PropsWidget40 = $props();

  const datos = $derived(tarjeta.datos as Partial<DatosHoja> | null);
  const completa = $derived(!!datos && !!datos.fuente && Array.isArray(datos.parametros));
  const d = $derived(datos as DatosHoja);
  const hecha = $derived(!!(estado && typeof estado === 'object' && (estado as { leida?: boolean }).leida));

  let ref = $state<BancoReferencia | null>(null);
  onMount(() => void cargarReferencia().then((r) => (ref = r)));

  // (each figure as the book writes it — «0,55 V», not «550 mV» — when the compiler found it so; app40e, arreglo 2)
  const f = (v: number | undefined, u: string, escrito?: string) => (v === undefined ? null : (escrito ?? formatoValor(v, u, 4, true)));
  function rango(p: DatosHoja['parametros'][number]): string {
    const [a, t, b] = [f(p.min, p.unidad, p.escritos?.min), f(p.tip, p.unidad, p.escritos?.tip), f(p.max, p.unidad, p.escritos?.max)];
    const partes: string[] = [];
    if (a && b) partes.push(`de ${a} a ${b}`);
    else if (a) partes.push(`al menos ${a}`);
    else if (b) partes.push(`como mucho ${b}`);
    if (t) partes.push(`típico ${t}`);
    return partes.join(', ');
  }

  function leida() {
    if (hecha) return;
    guardar({ leida: true });
    // (a card that is only read: done, no XP — XP is for an answer that is checked)
    completar({ resumen: `Hoja de ${d.componente} leída` });
  }
</script>

{#if !completa}
  <p class="nota21" data-hoja-vacia>Esta parte de la clase todavía no tiene su contenido.</p>
{:else}
  <Cabecera {tarjeta} {valores} modelo={clase.modelo} fase="La hoja de características" />
  <div class="hoja" data-hoja>
    <p class="fuente nota21" data-fuente-hoja>
      {d.componente}: {d.fuente.fabricante}, «{d.fuente.documento}», {d.fuente.revision}{d.fuente.fecha ? ` (${d.fuente.fecha})` : ''}.
    </p>
    <ul class="parametros">
      {#each d.parametros as p (p.id)}
        {@const b = valorBanco(p, ref, resultados)}
        <li data-parametro={p.id}>
          <div class="linea">
            <span class="nombre"><TextoClase texto={p.nombre} {valores} modelo={clase.modelo} /></span>
            <span class="mono">{rango(p)}</span>
          </div>
          <span class="nota21">{p.condiciones ? `${p.condiciones} · ` : ''}página {p.pagina} del documento</span>
          {#if b}
            <span class="banco" data-banco-hoja={b.de}>
              {b.de === 'suyo' ? 'Su banco' : 'El banco del autor'}: <span class="mono">{formatoValor(b.valor, p.unidad, 4, true)}{b.hasta !== null ? ` a ${formatoValor(b.hasta, p.unidad, 4, true)}` : ''}{b.U ? ` ± ${formatoValor(b.U, p.unidad, 2, true)}` : ''}</span>
              — {TEXTO_CONTRASTE[contrastar(p, b)]}
            </span>
            <span class="nota21">De: {b.fuente}.</span>
          {/if}
        </li>
      {/each}
    </ul>
    {#if enlaceValido(d.fuente.url)}
      <a class="boton" href={d.fuente.url} target="_blank" rel="noopener noreferrer" onclick={leida} data-pdf-hoja>Abrir el PDF del fabricante</a>
    {/if}
    {#if !hecha}<button type="button" class="boton fantasma" onclick={leida} data-hoja-leida>Ya la he leído</button>{/if}
    <p class="nota21">La aplicación no copia la hoja: solo las cifras que usa la clase, con su página, y el enlace al documento del fabricante.</p>
  </div>
{/if}

<style>
  .hoja {
    display: grid;
    gap: 10px;
    justify-items: start;
    min-width: 0;
  }
  .fuente {
    margin: 0;
  }
  .parametros {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 10px;
    width: 100%;
  }
  .parametros li {
    display: grid;
    gap: 2px;
    border-top: 1px solid var(--v11-linea);
    padding-top: 8px;
  }
  .linea {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 4px 12px;
  }
  .nombre {
    font-weight: 600;
  }
  .mono {
    font-family: var(--v11-mono);
  }
  .banco {
    font-size: 15px;
  }
</style>
