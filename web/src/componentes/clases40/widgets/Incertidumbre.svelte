<script lang="ts">
  // 4.0 (app40b, owner's point 5): «Su medida, con su incertidumbre» (CONTRATO_CLASES.md §5.3 incertidumbre): the
  // class's quantity measured on the learner's bench (MedidaBanco: the 3.0 recipe machinery) as value ± U, its GUM
  // balance (lib/clases40/widgets/incertidumbre.ts, the book's sec-new-47-gum), and «¿La diferencia es real?» against
  // each reference — a calculation of the class's model, or the app's simulation of a schematic of the lessons. A
  // calculation may take some of its values from the learner's own measurements on other cards of the class
  // (`medidas`, app40f: the pilot's gain predicted with HIS V_C, apN#110), with their uncertainty.
  import { onMount } from 'svelte';
  import type { PropsWidget40 } from '../../../lib/clases40/tipos';
  import { medidaGuardadaValida, type MedidaBanco as Medida, type MedidaGuardada } from '../../../lib/clases40/widgets/banco';
  import { compararConReferencia, incertidumbreDeCalculo, referenciaInvalida, valoresConMedidas, type MedidaDeTarjeta } from '../../../lib/clases40/widgets/incertidumbre';
  import { compilarLigero } from '../../../lib/clases40/widgets/modelo';
  import type { Variacion } from '../../../lib/clases40/widgets/diseno';
  import type { EsquemaClase } from '../../../lib/clases40/widgets/sim';
  import { formatoValor } from '../../calculadoras/unidades';
  import { rotuloLegible } from '../../../lib/clases41/referencias';
  import TextoClase from './partes/TextoClase.svelte';
  import Cabecera from './partes/Cabecera.svelte';
  import MedidaBanco from './partes/MedidaBanco.svelte';

  interface DatosIncertidumbre {
    magnitud: { rotulo: string; unidad: string; cifras?: number };
    medida: Medida;
    /** A model value (with how its inputs vary: its own uncertainty) or a simulation of the nominal values (exact). */
    referencias?: ({ rotulo: string; calculo: string; variaciones?: Record<string, Variacion>; cifras?: number; medidas?: MedidaDeTarjeta[] } | { rotulo: string; simulacion: { esquema: EsquemaClase; lectura: string } })[];
  }

  let { tarjeta, clase, valores, estado, guardar, completar, proyectando, resultados, anotarMedida }: PropsWidget40 = $props();

  const datos = $derived(tarjeta.datos as Partial<DatosIncertidumbre> | null);
  const completa = $derived(!!datos && !!datos.magnitud && !!datos.medida);
  const d = $derived(datos as DatosIncertidumbre);
  const guardado = $derived((estado && typeof estado === 'object' ? estado : {}) as { medida?: unknown });
  const medida = $derived(medidaGuardadaValida(guardado.medida) ? (guardado.medida as MedidaGuardada) : null);
  const unidad = $derived(completa ? d.magnitud.unidad : '');
  const fmt = (v: number | null, cifras?: number) => (v === null || !Number.isFinite(v) ? '—' : formatoValor(v, unidad, cifras ?? (completa ? (d.magnitud.cifras ?? 3) : 3), false));

  /** Each reference's value: the model's at once, a simulation's when it has run. */
  let simuladas = $state<Record<number, { valor: number | null; error: string }>>({});
  onMount(() => {
    if (!completa) return;
    (d.referencias ?? []).forEach((r, i) => {
      if (!('simulacion' in r)) return;
      void (async () => {
        const [c, reg, , s] = await Promise.all([import('../../../simulador/cliente.svelte'), import('../../../lib/leccion11/esquemas/registro'), import('../../../lib/leccion11/esquemas/definiciones'), import('../../../lib/clases40/widgets/sim')]);
        const def = reg.esquemaDe(r.simulacion.esquema.nombre);
        if (!def) return void (simuladas = { ...simuladas, [i]: { valor: null, error: `La aplicación no tiene el esquema «${r.simulacion.esquema.nombre}».` } });
        const l = await s.simularLectura((t) => c.simularTexto(t), def, r.simulacion.esquema, valores, r.simulacion.lectura);
        simuladas = { ...simuladas, [i]: { valor: l.valor, error: l.error ?? '' } };
      })();
    });
  });

  const referencias = $derived(
    completa
      ? (d.referencias ?? []).map((r, i) => {
          // (app40f: a calculation with values measured on other cards — each one put in with its U as an input)
          const conMedidas = 'calculo' in r && r.medidas?.length ? valoresConMedidas(valores, r.medidas, resultados) : null;
          const vals = conMedidas ? compilarLigero(clase.modelo).evaluar(conMedidas.valores) : valores;
          const variaciones = conMedidas && 'calculo' in r ? { ...(r.variaciones ?? {}), ...conMedidas.variaciones } : 'calculo' in r ? r.variaciones : undefined;
          // (app40g, I3: a measurement in another unit or outside the model's domain, or a reference that with it is
          // not finite or changes sign, is not used: the class's sentence instead, and no verdict; `faltan` also holds
          // the unusable ones, said apart here)
          const fuera = conMedidas?.fuera ?? [];
          const faltan = (conMedidas?.faltan ?? []).filter((f) => !fuera.some((x) => x.medida === f));
          const calculado = !faltan.length && !fuera.length && 'calculo' in r ? (vals[r.calculo] ?? null) : null;
          const invalida = conMedidas ? (fuera[0]?.motivo ?? ('calculo' in r && !faltan.length ? referenciaInvalida(conMedidas, valores[r.calculo], calculado) : '')) : '';
          const valor = faltan.length || invalida ? null : 'calculo' in r ? calculado : (simuladas[i]?.valor ?? null);
          // (a missing measurement is said apart, with the card's title as the class writes it: TextoClase below)
          const error = faltan.length ? 'falta-medida' : invalida ? 'fuera' : 'calculo' in r ? '' : (simuladas[i]?.error ?? '');
          const usadas = (conMedidas?.usadas ?? []).map((u) => ({ ...u, titulo: u.medida.titulo ?? u.medida.tarjeta }));
          // (the reference's own U: the GUM of the model's inputs when the class says how they vary; else exact, and said)
          const balance = 'calculo' in r && !faltan.length && !invalida ? incertidumbreDeCalculo(clase.modelo, vals, r.calculo, variaciones, unidad) : null;
          const Uref = balance && Number.isFinite(balance.U) ? balance.U : 0;
          // (a model reference with the figures its value asks for: the compiler's `cifras`, from the file or the book)
          const cifras = 'calculo' in r ? r.cifras : undefined;
          const comparacion = medida && valor !== null ? compararConReferencia(medida.valor, medida.U, valor, Uref, { medido: 'su banco', referencia: r.rotulo.toLowerCase() }, unidad, cifras ?? d.magnitud.cifras ?? 3) : null;
          return { rotulo: r.rotulo, valor, cifras, Uref, montecarlo: balance?.metodo === 'montecarlo' ? (balance.muestras ?? 0) : 0, error, simulacion: 'simulacion' in r, simulando: 'simulacion' in r && !simuladas[i], comparacion, usadas, faltan, invalida };
        })
      : [],
  );

  function alMedir(m: MedidaGuardada) {
    guardar({ ...guardado, medida: m });
    // (4.1, owner's point 7: the references and the verdict of THIS measurement go to the lab notebook with it)
    const conReferencias = referencias.map((r) => {
      const c = r.valor !== null ? compararConReferencia(m.valor, m.U, r.valor, r.Uref, { medido: 'su banco', referencia: r.rotulo.toLowerCase() }, unidad, r.cifras ?? d.magnitud.cifras ?? 3) : null;
      return { rotulo: rotuloLegible(r.rotulo, (id) => formatoValor(valores[id] ?? NaN, (clase.modelo.valores[id] ?? clase.modelo.calculos[id])?.unidad ?? '', 3, false)), valor: r.valor, ...(r.Uref > 0 ? { incertidumbre: r.Uref } : {}), unidad, ...(c ? { veredicto: c.veredicto, texto: c.texto } : {}) };
    });
    const resumen = `${d.magnitud.rotulo}: ${m.texto}${m.simulado ? ' (banco simulado)' : ''}`;
    completar({ valor: m.valor, incertidumbre: m.U, k: m.k, ...(Number.isFinite(m.resultado.balance.nuEf) ? { nuEf: m.resultado.balance.nuEf } : {}), simulado: m.simulado, unidad: m.unidad, resumen });
    anotarMedida?.({ valor: m.valor, incertidumbre: m.U, k: m.k, simulado: m.simulado, unidad: m.unidad, resumen, referencias: conReferencias });
  }
</script>

{#if !completa}
  <p class="nota21" data-incertidumbre-vacia>Esta parte de la clase todavía no tiene su contenido.</p>
{:else}
  <Cabecera {tarjeta} {valores} modelo={clase.modelo} fase="En su banco" />
  <div class="incertidumbre" data-incertidumbre>
    <div class="caja">
      <h2 class="caja-titulo"><TextoClase texto={d.magnitud.rotulo} {valores} modelo={clase.modelo} /> en su banco</h2>
      {#if proyectando}
        <p class="mono">{medida ? medida.texto : 'Sin medir todavía.'}</p>
      {:else}
        <MedidaBanco medida={d.medida} {valores} {unidad} guardada={medida} {alMedir} />
      {/if}
    </div>
    {#if referencias.length}
      <div class="caja" data-referencias>
        <h2 class="caja-titulo">¿La diferencia es real?</h2>
        <ul class="refs">
          {#each referencias as r, i (i)}
            <li data-referencia={i} data-veredicto={r.comparacion?.veredicto ?? ''}>
              <span class="linea"><TextoClase texto={r.rotulo} {valores} modelo={clase.modelo} />: <span class="mono">{r.simulando ? 'simulando…' : r.error ? '—' : `${fmt(r.valor, r.cifras)}${r.Uref > 0 ? ` ± ${fmt(r.Uref)}` : ''}`}</span></span>
              {#if !r.error && !r.simulando}<span class="nota21" data-ref-incertidumbre>{r.Uref > 0 ? (r.montecarlo ? `Con su incertidumbre: la mitad del 95 % central de ${r.montecarlo} copias del modelo con las variaciones que da la clase (Monte Carlo; un intervalo tan ancho no se linealiza en el valor nominal).` : 'Con su incertidumbre: la de las tolerancias del modelo que da la clase.') : r.simulacion ? 'Se toma como exacta: la simulación usa los valores nominales.' : 'Se toma como exacta: la clase no da cómo varían sus datos.'}</span>{/if}
              {#if r.invalida}
                <span class="nota21" data-ref-fuera><TextoClase texto={r.invalida} {valores} modelo={clase.modelo} /></span>
              {:else}
                {#each r.usadas as u (u.medida.valor)}
                  {@const un = clase.modelo.valores[u.medida.valor]?.unidad ?? ''}
                  <!-- (app40g, point 3: «que entra en su incertidumbre» only when it has one; the simulated bench and the degrees of freedom said) -->
                  <span class="nota21" data-ref-medida={u.medida.tarjeta}>Con su medida de «<TextoClase texto={u.titulo} {valores} modelo={clase.modelo} />»: {formatoValor(u.valor, un, 4, false)}{u.U > 0 ? ` ± ${formatoValor(u.U, un, 2, false)} (k = ${String(Math.round(u.k * 100) / 100).replace('.', ',')}${u.kSupuesto ? ', supuesto: la tarjeta no lo guardó' : ''}${u.nuEf !== undefined ? `; ${u.nuEf} grados de libertad` : ''}), que entra en su incertidumbre` : ', sin incertidumbre guardada: la referencia la toma como exacta'}.{#if u.simulado}<span data-ref-simulado> Es del banco simulado de las pruebas: no es una medida.</span>{/if}</span>
                {/each}
              {/if}
              {#if r.faltan.length}
                <span class="nota21" data-ref-falta="medida">Esta referencia sale de su propia medida: mida antes en {#each r.faltan as f, j (f.tarjeta)}{j ? ' y en ' : ''}«<TextoClase texto={f.titulo ?? f.tarjeta} {valores} modelo={clase.modelo} />»{/each}.</span>
              {:else if r.error && r.error !== 'fuera'}<span class="nota21">{r.error}</span>{/if}
              {#if r.comparacion}
                <span class="nota21">{r.comparacion.texto}</span>
              {:else if !medida}
                <span class="nota21">Mida primero: entonces se ve si la diferencia cabe en su incertidumbre.</span>
              {/if}
            </li>
          {/each}
        </ul>
      </div>
    {/if}
  </div>
{/if}

<style>
  .incertidumbre {
    display: grid;
    gap: 14px;
    min-width: 0;
  }
  .caja {
    background: var(--v11-fondo);
    border: 1px solid var(--v11-linea);
    border-radius: 18px;
    padding: 14px 16px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
  }
  .caja-titulo {
    margin: 0;
    font-family: var(--v11-titular);
    font-size: 16px;
    font-weight: 600;
  }
  .mono {
    font-family: var(--v11-mono);
  }
  .refs {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 10px;
  }
  .refs li {
    display: grid;
    gap: 2px;
    border-top: 1px solid var(--v11-linea);
    padding-top: 8px;
  }
</style>
