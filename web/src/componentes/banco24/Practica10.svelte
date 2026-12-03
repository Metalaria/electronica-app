<script lang="ts">
  // 2.4, appendix M practice 10: the law of a junction. A hundred DC levels through the reader's resistor and the
  // part, the Brymen across the part (its last three readings of each step); the current from the generator's line,
  // its output resistance and the Brymen's input, and the fit V = a·ln I + b + r·I from 20 µA
  // (lib/banco24/analisis.ts analizarUnion). Every figure it needs comes from the profile or the author's file.
  import type { PropsPractica } from '../../lib/banco24/tipos';
  import { resumirPasos, type PasoRegistrado, type Ventana } from '../../lib/banco24/barrido';
  import { CORRIENTE_MINIMA_AJUSTE, analizarUnion, factorTemperatura, idaYVuelta } from '../../lib/banco24/analisis';
  import { tablasContinuaCuentas } from '../../lib/banco24/generador';
  import { rBrymen, rSalida, recta as rectaUso } from '../../lib/banco24/parametros';
  import { csvJunction } from '../../lib/banco24/csv';
  import PanelEjecutar from './PanelEjecutar.svelte';
  import DibujoMontaje from './DibujoMontaje.svelte';
  import GraficaXY from './GraficaXY.svelte';
  import TablaDatos from './TablaDatos.svelte';
  import { contexto, estadoPerfil, guardarCsv, n, V } from './comun.svelte';
  // 2.5: his results next to the author's (no verdict)
  import ComparaAutor from './ComparaAutor.svelte';
  import { filasM10, piezasM10 } from '../../lib/banco24/comparar-autor';

  let { practica }: PropsPractica = $props();
  const VENTANA: Ventana = { inicio: 1.0, fin: 0.05, ultimas: 3 };
  const REQ = { fnirsi: 'vdc' as const, brymen: 'vdc' as const, amplitud: 3.0, frecuencia: null };

  let rSerie = $state<number | null>(null);
  let vuelta = $state(false);
  let pasos = $state<PasoRegistrado[] | null>(null);
  let vueltaHecha = $state(false);
  let aviso = $state('');

  const usoRecta = $derived(rectaUso(estadoPerfil.items, contexto.ref));
  const usoRS = $derived(rSalida(estadoPerfil.items, contexto.ref));
  const usoRB = $derived(rBrymen(contexto.ref));
  const faltan = $derived([!usoRecta && 'la recta del generador', !usoRS && 'su resistencia de salida', !usoRB && 'la entrada del Brymen'].filter(Boolean) as string[]);

  const resumen = $derived(pasos ? resumirPasos(pasos, VENTANA, ['brymen']) : null);
  const mitad = $derived(resumen ? (vueltaHecha ? Math.ceil(resumen.length / 2) : resumen.length) : 0);
  const opciones = $derived(
    usoRecta && usoRS && usoRB && rSerie ? { r: rSerie, rSalida: usoRS.valor, rMedidor: usoRB.valor, voltiosPorCuenta: usoRecta.valor.pendiente } : null,
  );
  const subida = $derived(resumen && opciones ? analizarUnion(resumen.slice(0, mitad), opciones) : null);
  const bajada = $derived(resumen && opciones && subida && vueltaHecha ? analizarUnion(resumen.slice(mitad - 1), { ...opciones, desplazamiento: subida.desplazamiento }) : null);
  // (the part of the author's table the reader compares his with: he says which it is)
  let piezaAutor = $state('');
  const tensionSubida = (a: number) => subida?.en.find((e) => Math.abs(e.i / a - 1) < 0.01)?.v ?? null;
  const filasAutor = $derived(subida && piezaAutor ? filasM10(contexto.ref, piezaAutor, subida.ajuste, tensionSubida) : []);
  const iv = $derived.by(() => {
    if (!resumen || !subida || !vueltaHecha) return null;
    const desde = subida.puntos.find((p) => p.i >= CORRIENTE_MINIMA_AJUSTE)?.cuenta ?? 0;
    const d = idaYVuelta(resumen, desde).map((x) => x.diferencia * 1000);
    // (the central one of the tables, as the author's tool gives it)
    return d.length ? { n: d.length, min: Math.min(...d), max: Math.max(...d), mediana: [...d].sort((x, y) => x - y)[d.length >> 1]! } : null;
  });
</script>

<span hidden data-componente-practica={practica.etiqueta}></span>

<DibujoMontaje tipo="union" />
{#if faltan.length}
  <p class="mal">Para calcular la corriente hace falta {faltan.join(', ')}: ni su perfil ni este contenido de la aplicación lo traen.</p>
{:else}
  <p class="nota">
    Corriente en cada nivel: I = (V<sub>generador</sub> − V<sub>pieza</sub>) / (R + R<sub>salida</sub>) − V<sub>pieza</sub> / R<sub>Brymen</sub>. Recta: {usoRecta!.origen};
    R<sub>salida</sub> = {n(usoRS!.valor, 1)} Ω ({usoRS!.origen}); R<sub>Brymen</sub> = {n(usoRB!.valor / 1e6, 0)} MΩ ({usoRB!.origen}). El desplazamiento de la recta se toma
    del primer paso, donde ninguna unión conduce.
  </p>
{/if}
<div class="opc">
  <label>Su resistencia en serie, medida (Ω) <input type="number" min="100" step="0.1" bind:value={rSerie} placeholder="p. ej. 997,3" data-r-p10 /></label>
  <label class="chk"><input type="checkbox" bind:checked={vuelta} /> Ida y vuelta (12 min)</label>
</div>
<p class="nota">Antes de empezar, deje la pieza tres minutos sin tocar: la mano la calienta y se ve en la curva.</p>

<PanelEjecutar
  id="p10"
  titulo="Cien niveles de continua, 3,5 s cada uno"
  requisitos={REQ}
  barrido={() => {
    if (!rSerie) return { error: 'Escriba el valor de su resistencia en serie, medido con el Brymen.' };
    const t = tablasContinuaCuentas(30, 100);
    return { tablas: vuelta ? [...t, ...t.slice(0, -1).reverse()] : t, permanencia: 3.5, ventana: VENTANA, requisitos: REQ, asentar: true };
  }}
  alTerminar={(x) => {
    if (x.tipo === 'barrido') {
      vueltaHecha = vuelta;
      pasos = x.pasos;
    }
  }}
/>

{#snippet ajuste(a: NonNullable<typeof subida>, titulo: string)}
  {#if a.rechazo}
    <p class="mal" data-rechazo-p10>{a.rechazo}</p>
  {:else if a.ajuste}
    {@const j = a.ajuste}
    <p data-ajuste-p10>
      {titulo}: <strong>{n(j.mvDecada, 1)} mV por década</strong>, n = <strong>{n(j.n25, 2)}</strong> a 25 °C, I<sub>s</sub> = {j.is.toExponential(2).replace('.', ',')} A, r =
      {n(j.r, 1)} Ω en serie; el ajuste deja {n(j.resto * 1000, 2)} mV eficaces en {j.puntos} puntos de {n(j.desde * 1e6, 0)} µA a {n(j.hasta * 1000, 2)} mA.
    </p>
  {/if}
{/snippet}

{#if subida}
  <h3>Su pieza</h3>
  {@render ajuste(subida, vueltaHecha ? 'Subiendo' : 'Ajuste')}
  {#if bajada}{@render ajuste(bajada, 'Bajando')}{/if}
  {#if iv}<p>En la misma tabla, la pieza marca {n(iv.mediana, 2)} mV {iv.mediana < 0 ? 'menos' : 'más'} al bajar que al subir (valor central de {iv.n} tablas; de {n(iv.min, 2)} a {n(iv.max, 2)} mV).</p>{/if}
  <TablaDatos id="p10" columnas={['Corriente', 'Tensión en la pieza']} filas={subida.en.map((e) => ({ celdas: [e.i >= 1e-3 ? `${n(e.i * 1000, 0)} mA` : `${n(e.i * 1e6, 0)} µA`, e.v === null ? '(el barrido no llega)' : V(e.v)] }))} />
  <p class="nota">Desplazamiento de la recta tomado del primer paso: {n(subida.desplazamiento * 1000, 2)} mV.</p>
  {#if piezasM10(contexto.ref).length}
    <label class="opc">
      Compararla con la pieza del autor
      <select bind:value={piezaAutor} data-pieza-autor>
        <option value="">(ninguna)</option>
        {#each piezasM10(contexto.ref) as p (p)}<option value={p}>{p}</option>{/each}
      </select>
    </label>
  {/if}
  <ComparaAutor filas={filasAutor} etiqueta={practica.etiqueta} nombrePractica={practica.titulo} />
  <GraficaXY
    etiqueta="Tensión en la pieza frente a la corriente, escala logarítmica"
    series={[
      { nombre: vueltaHecha ? 'subiendo' : 'medido', puntos: subida.puntos.filter((p) => p.i > 0).map((p) => [p.i, p.v]) },
      ...(bajada ? [{ nombre: 'bajando', puntos: bajada.puntos.filter((p) => p.i > 0).map((p) => [p.i, p.v] as [number, number]) }] : []),
    ]}
    ejeX={{ titulo: 'A', log: true }}
    ejeY={{ titulo: 'V' }}
  />
  <ul class="avisos">
    <li>n se da a 25 °C: la temperatura de su sala no se mide. Con 5 °C menos, n sube un {n(100 * (factorTemperatura(5) - 1), 1)} %.</li>
    <li>Si la pieza estaba recién tocada o al lado de algo que se acaba de mover, a las corrientes más bajas la curva puede tener corriente de más: repita de ida y vuelta.</li>
    <li>En pasos de pocos milivoltios el Brymen se acerca despacio a su lectura: por eso se usan sus tres últimas lecturas de cada paso.</li>
    <li>Si el ajuste se rechaza, compruebe que el Brymen está en la pieza y que la pieza conduce como está colocada (un BD139 del autor solo condujo girado media vuelta).</li>
  </ul>
  <button
    type="button"
    class="boton pequeno"
    onclick={async () => (aviso = await guardarCsv('pracM-10-junction', csvJunction(subida!.puntos, bajada?.puntos ?? [])))}
    data-csv-p10>Guardar CSV</button
  >
  {#if aviso}<span class="nota">{aviso}</span>{/if}
{/if}

<style>
  h3 {
    margin: 18px 0 6px;
    color: var(--titulos);
  }
  .nota {
    color: var(--tinta-suave);
    font-size: 14px;
  }
  .mal {
    color: var(--mal-texto, var(--mal));
    font-size: 14px;
  }
  .opc {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 16px;
    align-items: end;
    font-size: 14.5px;
    margin: 8px 0;
  }
  .opc label {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .opc .chk {
    flex-direction: row;
    align-items: center;
    min-height: 40px;
  }
  input[type='number'] {
    min-height: 40px;
    font-size: 15px;
    width: 9em;
  }
  .avisos {
    font-size: 14px;
    color: var(--tinta-suave);
    padding-left: 1.2em;
    line-height: 1.45;
  }
  input[type='number'] {
    background: var(--superficie);
    color: var(--tinta);
    border: 1px solid var(--linea);
    border-radius: 8px;
  }
</style>
