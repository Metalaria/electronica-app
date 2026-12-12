<script lang="ts">
  // 4.0 (app40b): a class's measurement on the learner's own bench — the recipe of lib/clases40/widgets/banco.ts for
  // the instruments he chose in «Banco», run by the 3.0 executor through «Del esquema a la medida»'s own runner
  // (componentes/medida30/MedirCircuito.svelte: the progress, the manual steps one line per clip and probe, the safety
  // guard's stops, cancelling), then the value with its uncertainty (GUM: banco.ts resultadoMedida) and its balance.
  import { onMount } from 'svelte';
  import MedirCircuito from '../../../medida30/MedirCircuito.svelte';
  import Balance from './Balance.svelte';
  import { eleccionActual, cargarEleccion } from '../../../../lib/banco30/eleccion.svelte';
  import { planificar } from '../../../../lib/banco30/plan';
  import type { ResultadoReceta } from '../../../../lib/banco30/tipos';
  import { perfilAprendido, cargarAprendido } from '../../../../lib/perfil30/aprendido.svelte';
  import { cargarReferencia, type BancoReferencia } from '../../../../lib/banco24/referencia';
  import { recetaMedida, resultadoMedida, type MedidaBanco, type MedidaGuardada } from '../../../../lib/clases40/widgets/banco';
  import { resultado as textoResultado } from '../../../../lib/clases40/widgets/incertidumbre';
  import { AISLAMIENTO_FNIRSI } from '../../../../lib/clases40/widgets/seguridad';
  import { conNumerosImpresos } from '../../../../lib/datos';

  let {
    medida,
    valores,
    unidad,
    guardada,
    alMedir,
  }: {
    medida: MedidaBanco;
    valores: Record<string, number>;
    unidad: string;
    guardada: MedidaGuardada | null;
    alMedir: (m: MedidaGuardada) => void;
  } = $props();

  let ref = $state<BancoReferencia | null>(null);
  let listo = $state(false);
  let error = $state('');
  let midiendo = $state(false);

  onMount(() => {
    void Promise.all([cargarEleccion(), cargarAprendido(), cargarReferencia().then((r) => (ref = r))]).finally(() => (listo = true));
  });

  const eleccion = $derived(eleccionActual());
  const receta = $derived(recetaMedida(medida, valores, eleccion));
  const plan = $derived(planificar(receta.figura, eleccion));

  function alResultado(r: ResultadoReceta | null) {
    if (!r) return;
    midiendo = false;
    if (r.fase !== 'terminada') return;
    const m = resultadoMedida(medida, r, receta.instrumento, perfilAprendido(), ref);
    if (!m) {
      // (4.1: keys of the FNIRSI pressed during the readings: said as the executor said it)
      error = r.avisos.find((a) => a.includes('no se da por buena')) ?? 'La medida no ha dado una lectura que se pueda usar en todos sus puntos.';
      return;
    }
    error = '';
    const t = textoResultado(m.balance.valor, m.balance.U, unidad, m.balance.k);
    alMedir({
      valor: m.balance.valor,
      U: m.balance.U,
      k: m.balance.k,
      unidad,
      texto: t.texto,
      cobertura: t.cobertura,
      simulado: r.identidad.simulado,
      manual: m.manual,
      fecha: Date.now(),
      frecuencia: m.frecuencia,
      resultado: m,
    });
  }
</script>

<div class="medida" data-medida-banco>
  {#if guardada && !midiendo}
    <p class="valor" data-valor-medido>{guardada.texto}</p>
    <p class="nota21">{guardada.cobertura}{guardada.frecuencia ? ` · a ${String(Number(guardada.frecuencia.toFixed(2))).replace('.', ',')} Hz` : ''}</p>
    {#if guardada.simulado}<p class="aviso21" data-banco-simulado>Banco simulado de las pruebas: no es una medida.</p>{/if}
    {#if guardada.manual}<p class="nota21">Alguna lectura la escribió usted a mano.</p>{/if}
    <details class="plegable">
      <summary>De dónde sale la incertidumbre</summary>
      <Balance balance={guardada.resultado.balance} entradas={guardada.resultado.entradas} {unidad} />
    </details>
    <button type="button" class="boton" onclick={() => (midiendo = true)} data-medir-otra-vez>Medir otra vez</button>
  {:else if !listo}
    <p class="nota21">Preparando su banco…</p>
  {:else if !receta.figura.receta}
    <p class="nota21" data-no-se-puede>{receta.figura.sin_receta}</p>
  {:else if !plan.realizable}
    <p class="nota21" data-no-se-puede>{plan.motivo}</p>
  {:else}
    {#if receta.avisos.length || plan.cambios.length}
      <ul class="avisos nota21">
        {#each [...receta.avisos, ...plan.cambios] as a, k (k)}<li>{a}</li>{/each}
      </ul>
    {/if}
    <MedirCircuito figura={receta.figura} {eleccion} total={plan.total} {alResultado} />
  {/if}
  {#if error}<p class="aviso21" role="alert">{error}</p>{/if}
  {#if receta.instrumento === 'fnirsi' || receta.figura.requiere.fnirsi}<p class="nota21" data-aislamiento-fnirsi>{conNumerosImpresos(AISLAMIENTO_FNIRSI)}</p>{/if}
</div>

<style>
  .medida {
    display: grid;
    gap: 8px;
    min-width: 0;
  }
  .valor {
    margin: 0;
    font-family: var(--v11-mono);
    font-size: 20px;
    font-weight: 500;
  }
  .avisos {
    margin: 0;
    padding-left: 1.2em;
  }
  .plegable summary {
    cursor: pointer;
    font-size: 15px;
    min-height: 48px;
  }
</style>
