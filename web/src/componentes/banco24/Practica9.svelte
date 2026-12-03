<script lang="ts">
  // 2.4, appendix M practice 9: how much a voltmeter loads what it measures, with the two meters alone. a) the Brymen in
  // ohms across the FNIRSI's input; b) the two in series across the generator's DC output (lib/banco24/analisis.ts
  // analizarSerie). Plus the loading error for any source resistance.
  import type { PropsPractica } from '../../lib/banco24/tipos';
  import { resumirPasos, type Lectura, type Medidor, type PasoRegistrado, type Ventana } from '../../lib/banco24/barrido';
  import { analizarSerie, fraccionLeida, mediana } from '../../lib/banco24/analisis';
  import { tablasContinua } from '../../lib/banco24/generador';
  import { rBrymen, recta as rectaUso } from '../../lib/banco24/parametros';
  import { csvPairs, csvSweep } from '../../lib/banco24/csv';
  import { idPerfil, itemREntradaVac, itemREntradaVdc } from '../../lib/banco24/perfil';
  import PanelEjecutar from './PanelEjecutar.svelte';
  import DibujoMontaje from './DibujoMontaje.svelte';
  import TablaDatos from './TablaDatos.svelte';
  import GuardarPerfil from './GuardarPerfil.svelte';
  import { contexto, estadoPerfil, guardarCsv, n, nombreFnirsi, pc, V } from './comun.svelte';
  // 2.5: his results next to the author's (no verdict)
  import ComparaAutor from './ComparaAutor.svelte';
  import { filasM9 } from '../../lib/banco24/comparar-autor';

  let { practica }: PropsPractica = $props();
  const VENTANA: Ventana = { inicio: 3.3, fin: 0.2 };
  const REQ_B = { fnirsi: 'vdc' as const, brymen: 'vdc' as const, amplitud: 3.0, frecuencia: null };

  let lecturasA = $state<Record<Medidor, Lectura[]> | null>(null);
  let pasosB = $state<PasoRegistrado[] | null>(null);
  let aviso = $state('');
  let rFuente = $state(1e6);
  let rEntrada = $state(10e6);

  const ohmios = $derived(lecturasA ? lecturasA.brymen.map((l) => l.valor).filter((v): v is number => v !== null) : []);
  const fueraEscala = $derived(lecturasA ? lecturasA.brymen.filter((l) => l.valor === null).length : 0);
  const med = $derived(mediana(ohmios));
  const cerca = $derived(med === null ? 0 : ohmios.filter((v) => Math.abs(v / med - 1) <= 0.015).length);

  const usoRecta = $derived(rectaUso(estadoPerfil.items, contexto.ref));
  const usoRB = $derived(rBrymen(contexto.ref));
  const serie = $derived(pasosB && usoRecta ? analizarSerie(resumirPasos(pasosB, VENTANA), usoRecta.valor) : null);
  const cocienteMedio = $derived.by(() => {
    const c = serie?.map((p) => p.cociente).filter((x): x is number => x !== null) ?? [];
    return c.length ? c.reduce((s, x) => s + x, 0) / c.length : null;
  });
</script>

<span hidden data-componente-practica={practica.etiqueta}></span>

<h3>a) El Brymen en ohmios mide la entrada del FNIRSI</h3>
<DibujoMontaje tipo="ohmios" />
<PanelEjecutar
  id="p9-ohmios"
  titulo="Registrar 20 s (FNIRSI en tensión alterna, Brymen en ohmios)"
  texto="Registrar"
  requisitos={{ fnirsi: 'vac', brymen: 'ohm', generador: false, amplitud: null, frecuencia: null }}
  registro={{ segundos: 20, fnirsi: 'vac', brymen: 'ohm' }}
  alTerminar={(x) => x.tipo === 'registro' && (lecturasA = x.lecturas)}
/>
{#if lecturasA}
  <p data-ohmios-p9>
    El Brymen dio {ohmios.length} lecturas con número{fueraEscala ? ` y ${fueraEscala} fuera de escala o sin número` : ''}; mediana
    <strong>{med === null ? '—' : `${n(med / 1e6, 2)} MΩ`}</strong>{#if med !== null}, {cerca} de ellas a menos del 1,5 % de la mediana{/if}.
  </p>
  {#if fueraEscala && !ohmios.length}
    <p class="mal">Fuera de escala en todas: puede ser el resultado o que los medidores no estén unidos; con estos datos no se distingue.</p>
  {/if}
  {#if med !== null && cerca >= ohmios.length / 2}
    <GuardarPerfil id={idPerfil('fnirsi', 'r-entrada-vac')} item={itemREntradaVac(nombreFnirsi(), 'pracM-9', med, ohmios.length)} />
  {:else if med !== null}
    <p class="nota">Las lecturas no se agrupan: el autor vio lo mismo con el FNIRSI en tensión continua. No se ofrece guardar este resultado.</p>
  {/if}
  <button type="button" class="boton pequeno" onclick={async () => (aviso = await guardarCsv('pracM-9-ohms-pairs', csvPairs({ fnirsi: { lecturas: lecturasA!.fnirsi, tipo: 'AC Voltage', unidad: 'V' }, brymen: { lecturas: lecturasA!.brymen, tipo: 'Ω', unidad: 'Ω' } })))}>Guardar CSV</button>
{/if}

<h3>b) Los dos medidores en serie</h3>
<DibujoMontaje tipo="serie" />
{#if !usoRecta}
  <p class="mal">Para saber qué da el generador en cada nivel hace falta su recta (la del autor o la de su perfil), y este contenido no la trae.</p>
{:else}
  <p class="nota">Lo que da el generador en cada nivel sale de {usoRecta.origen}.</p>
{/if}
<PanelEjecutar
  id="p9-serie"
  titulo="Siete niveles de 0,5 a 2,9 V (6 s cada uno)"
  requisitos={REQ_B}
  barrido={() =>
    usoRecta
      ? { tablas: tablasContinua(30, usoRecta.valor, { desde: 0.5, hasta: 2.9, puntos: 7 }), permanencia: 6, ventana: VENTANA, requisitos: REQ_B, asentar: true }
      : { error: 'Falta la recta del generador.' }}
  alTerminar={(x) => x.tipo === 'barrido' && (pasosB = x.pasos)}
/>
{#if serie}
  <TablaDatos
    id="p9-serie"
    columnas={['Nivel', 'Generador', 'FNIRSI', 'Brymen', 'FNIRSI / Brymen', 'Suma resp. generador', 'Se mueve']}
    filas={serie.map((p) => ({ celdas: [String(p.n), V(p.generador, 3), V(p.fnirsi), V(p.brymen), n(p.cociente, 3), pc(p.suma), p.movimiento === null ? '—' : `${n(p.movimiento, 1)} %`] }))}
  />
  <p class="nota">
    Que las lecturas se muevan aquí es lo esperado: el punto entre las dos entradas recoge la red. Por eso esta práctica no deja fuera los niveles que se
    mueven: usa la media de cada uno.
  </p>
  {#if cocienteMedio !== null && usoRB}
    <GuardarPerfil id={idPerfil('fnirsi', 'r-entrada-vdc')} item={itemREntradaVdc(nombreFnirsi(), 'pracM-9', cocienteMedio, serie.length, usoRB.valor)} />
  {/if}
  <button type="button" class="boton pequeno" onclick={async () => (aviso = await guardarCsv('pracM-9-series', csvSweep(resumirPasos(pasosB!, VENTANA), pasosB!.map((p) => p.guardadas))))}>Guardar CSV</button>
{/if}
{#if aviso}<p class="nota">{aviso}</p>{/if}
{#if med !== null || cocienteMedio !== null}<ComparaAutor filas={filasM9(contexto.ref, med, cocienteMedio)} etiqueta={practica.etiqueta} nombrePractica={practica.titulo} />{/if}

<h3>Cuánto se equivoca un voltímetro por su entrada</h3>
<p class="nota">V<sub>leída</sub> = V · R<sub>entrada</sub> / (R<sub>fuente</sub> + R<sub>entrada</sub>)</p>
<div class="calc">
  <label>R de la fuente (Ω) <input type="number" min="0" bind:value={rFuente} /></label>
  <label>R de entrada (Ω) <input type="number" min="1" bind:value={rEntrada} /></label>
  <output data-carga-p9>Lee el {n(100 * fraccionLeida(rFuente, rEntrada), 2)} % del valor: {n(100 * (1 - fraccionLeida(rFuente, rEntrada)), 2)} % bajo.</output>
</div>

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
  .calc {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 16px;
    align-items: end;
    font-size: 14.5px;
  }
  .calc label {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  input {
    min-height: 40px;
    font-size: 15px;
    width: 9em;
  }
  input[type='number'] {
    background: var(--superficie);
    color: var(--tinta);
    border: 1px solid var(--linea);
    border-radius: 8px;
  }
</style>
