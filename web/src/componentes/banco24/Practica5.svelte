<script lang="ts">
  // 2.4, appendix M practice 5: the two multimeters logged together on the same point, and the FNIRSI against the
  // Brymen (lib/banco24/analisis.ts compararPareja). Nothing is written in the instrument.
  import type { PropsPractica } from '../../lib/banco24/tipos';
  import type { Lectura, Medidor } from '../../lib/banco24/barrido';
  import { compararPareja } from '../../lib/banco24/analisis';
  import { csvPairs, nombreCsv } from '../../lib/banco24/csv';
  import { guardarFichero, CANCELADO } from '../../lib/sincronizacion/fichero';
  import PanelEjecutar from './PanelEjecutar.svelte';
  import DibujoMontaje from './DibujoMontaje.svelte';
  import GraficaXY from './GraficaXY.svelte';
  import TablaDatos from './TablaDatos.svelte';
  import { contexto, n, pc } from './comun.svelte';
  // 2.5: his results next to the author's (no verdict)
  import ComparaAutor from './ComparaAutor.svelte';
  import { filasM5 } from '../../lib/banco24/comparar-autor';

  let { practica }: PropsPractica = $props();
  let funcion = $state<'vdc' | 'vac'>('vdc');
  let segundos = $state(20);
  let lecturas = $state<Record<Medidor, Lectura[]> | null>(null);
  let aviso = $state('');

  const r = $derived(lecturas ? compararPareja(lecturas.fnirsi, lecturas.brymen) : null);
  const frecuencias = $derived(lecturas ? [...new Set(lecturas.fnirsi.map((l) => l.frecuencia).filter((f) => f !== null))] : []);
  const filasAutor = $derived(r ? filasM5(contexto.ref, funcion, r.diferencia, frecuencias) : []);

  async function guardarCsv() {
    if (!lecturas) return;
    const tipo = funcion === 'vdc' ? 'DC Voltage' : 'AC Voltage';
    const texto = csvPairs({ fnirsi: { lecturas: lecturas.fnirsi, tipo, unidad: 'V' }, brymen: { lecturas: lecturas.brymen, tipo: funcion === 'vdc' ? 'V DC' : 'V AC', unidad: 'V' } });
    try {
      const h = await guardarFichero(nombreCsv('pracM-5-pairs'), texto, 'text/csv;charset=utf-8', ['Datos (CSV)', ['csv']]);
      aviso = h === CANCELADO ? '' : 'CSV guardado (columnas de «fnlink.py pairs --csv»).';
    } catch (e) {
      aviso = `No se pudo guardar: ${e instanceof Error ? e.message : String(e)}`;
    }
  }
</script>

<span hidden data-componente-practica={practica.etiqueta}></span>

<DibujoMontaje tipo="paralelo" fuente="5 V o generador" />

<div class="opc">
  <label>Magnitud
    <select bind:value={funcion} data-funcion-p5>
      <option value="vdc">Tensión continua</option>
      <option value="vac">Tensión alterna</option>
    </select>
  </label>
  <label>Segundos <input type="number" min="5" max="600" step="5" bind:value={segundos} /></label>
</div>
<p class="nota">La aplicación compara aquí tensiones; la comparación de corrientes del autor está en su tabla de referencia.</p>

<PanelEjecutar
  id="p5"
  titulo="Registrar los dos medidores"
  texto="Registrar"
  requisitos={{ fnirsi: funcion, brymen: funcion, generador: false, amplitud: null, frecuencia: null }}
  registro={{ segundos, fnirsi: funcion, brymen: funcion }}
  alTerminar={(x) => x.tipo === 'registro' && (lecturas = x.lecturas)}
/>

{#if r && lecturas}
  <h3>Su registro</h3>
  <TablaDatos
    id="p5"
    columnas={['Medidor', 'Lecturas', 'Por segundo', 'Mínima', 'Máxima', 'Primera', 'Última', 'Media']}
    filas={(['fnirsi', 'brymen'] as const).map((m) => {
      const s = r[m];
      return { celdas: [m === 'fnirsi' ? 'FNIRSI' : 'Brymen', String(s.n), n(s.ritmo, 2), n(s.minimo, 4), n(s.maximo, 4), n(s.primera, 4), n(s.ultima, 4), n(s.media, 5)] };
    })}
  />
  <p data-diferencia-p5>FNIRSI respecto al Brymen, entre las medias: <strong>{pc(r.diferencia)}</strong>.
    {#if !r.fnirsi.quieto || !r.brymen.quieto}<br /><span class="mal">Un medidor no se ha quedado quieto durante el registro: mire las lecturas una a una antes de fiarse de la media.</span>{/if}
  </p>
  <ComparaAutor filas={filasAutor} etiqueta={practica.etiqueta} nombrePractica={practica.titulo} />
  {#if funcion === 'vac'}
    <p class="nota">Frecuencias en las tramas del FNIRSI: {frecuencias.length ? frecuencias.join(', ') + ' Hz' : 'ninguna'}. «0 Hz» no es un fallo de decodificación.</p>
  {/if}
  <GraficaXY
    etiqueta="Lecturas de los dos medidores frente al tiempo"
    series={[
      { nombre: 'FNIRSI', puntos: lecturas.fnirsi.filter((l) => l.valor !== null).map((l) => [l.t, l.valor!]) },
      { nombre: 'Brymen', puntos: lecturas.brymen.filter((l) => l.valor !== null).map((l) => [l.t, l.valor!]) },
    ]}
    ejeX={{ titulo: 'segundos' }}
    ejeY={{ titulo: 'V' }}
  />
  <button type="button" class="boton pequeno" onclick={() => void guardarCsv()} data-csv-p5>Guardar CSV</button>
  {#if aviso}<span class="nota">{aviso}</span>{/if}
{/if}

<style>
  .opc {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 18px;
    margin: 8px 0;
    font-size: 14.5px;
  }
  .opc label {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  input,
  select {
    min-height: 40px;
    font-size: 15px;
  }
  input {
    width: 7em;
  }
  .nota {
    color: var(--tinta-suave);
    font-size: 14px;
  }
  .mal {
    color: var(--mal-texto, var(--mal));
  }
  h3 {
    margin: 16px 0 6px;
    color: var(--titulos);
  }
  select,
  input[type='number'] {
    background: var(--superficie);
    color: var(--tinta);
    border: 1px solid var(--linea);
    border-radius: 8px;
  }
</style>
