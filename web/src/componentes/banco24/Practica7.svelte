<script lang="ts">
  // 2.4, appendix M practice 7: an Arduino's staircase read by the two meters; the app finds the levels
  // (lib/banco24/analisis.ts encontrarEscalones) and compares the FNIRSI with the Brymen on each, by the decimals the
  // FNIRSI showed. The sketch shown is this app's own (a trivial PWM staircase), not the author's (GPL, in his repository).
  import type { PropsPractica } from '../../lib/banco24/tipos';
  import type { Lectura, Medidor } from '../../lib/banco24/barrido';
  import { encontrarEscalones } from '../../lib/banco24/analisis';
  import { csvSteps } from '../../lib/banco24/csv';
  import { idPerfil, itemEscala } from '../../lib/banco24/perfil';
  import PanelEjecutar from './PanelEjecutar.svelte';
  import DibujoMontaje from './DibujoMontaje.svelte';
  import GraficaXY from './GraficaXY.svelte';
  import TablaDatos from './TablaDatos.svelte';
  import GuardarPerfil from './GuardarPerfil.svelte';
  import { conCifras } from '../../lib/banco24/referencia';
  import { contexto, guardarCsv, n, nombreFnirsi, pc, V } from './comun.svelte';
  // 2.5: his results next to the author's (no verdict)
  import ComparaAutor from './ComparaAutor.svelte';
  import { filasM7 } from '../../lib/banco24/comparar-autor';

  let { practica }: PropsPractica = $props();
  let segundos = $state(300);
  let lecturas = $state<Record<Medidor, Lectura[]> | null>(null);
  let aviso = $state('');
  let verPrograma = $state(false);

  const escalones = $derived(lecturas ? encontrarEscalones(lecturas.fnirsi, lecturas.brymen) : []);
  const grupos = $derived.by(() => {
    const g = new Map<number, number[]>();
    for (const e of escalones) if (e.diferencia !== null && !e.mueve) g.set(e.decimales, [...(g.get(e.decimales) ?? []), e.diferencia]);
    return [...g].sort((a, b) => b[0] - a[0]).map(([d, v]) => ({ d, n: v.length, min: Math.min(...v), max: Math.max(...v), media: v.reduce((s, x) => s + x, 0) / v.length }));
  });

  const PROGRAMA = `// Staircase for appendix M, practice 7 (written for the app; not the author's sketch).
// Pin 5 -> 1 kOhm -> output; 100 uF from the output to GND.
// 17 levels from 0 to the supply, up and down, 8 s each, then 20 s at 0.
const int PIN = 5;
const unsigned long STEP_MS = 8000;

void level(int k) {
  int duty = k * 16;
  if (duty > 255) duty = 255;
  analogWrite(PIN, duty);
  delay(STEP_MS);
}

void setup() {
  pinMode(PIN, OUTPUT);
}

void loop() {
  for (int k = 0; k <= 16; k++) level(k);
  for (int k = 15; k >= 0; k--) level(k);
  analogWrite(PIN, 0);
  delay(20000);
}`;
</script>

<span hidden data-componente-practica={practica.etiqueta}></span>

<DibujoMontaje tipo="escalera" />
<p class="nota">
  El programa del autor está en su repositorio (licencia GPL) y no se copia aquí. La aplicación le ofrece uno propio, trivial, que hace lo mismo que describe
  el autor (17 niveles k·16/255 del pin 5, subiendo y bajando, 8 s cada uno, y 20 s a cero). <strong>No se ha compilado ni probado en una placa.</strong>
</p>
<button type="button" class="boton pequeno" aria-expanded={verPrograma} onclick={() => (verPrograma = !verPrograma)}>{verPrograma ? 'Ocultar' : 'Ver'} el programa para Arduino</button>
{#if verPrograma}<pre class="prog" data-programa-arduino>{PROGRAMA}</pre>{/if}

<label class="opc">Segundos de registro <input type="number" min="30" max="1200" step="10" bind:value={segundos} /></label>
<PanelEjecutar
  id="p7"
  titulo="Registrar la escalera con los dos medidores"
  texto="Registrar"
  requisitos={{ fnirsi: 'vdc', brymen: 'vdc', generador: false, amplitud: null, frecuencia: null }}
  registro={{ segundos, fnirsi: 'vdc', brymen: 'vdc' }}
  alTerminar={(x) => x.tipo === 'registro' && (lecturas = x.lecturas)}
/>

{#if lecturas}
  <h3>Escalones encontrados: {escalones.length}</h3>
  {#if !escalones.length}
    <p class="mal">Ningún nivel ha durado 4 s o más en la lectura del FNIRSI. ¿Está el programa cargado y el condensador puesto?</p>
  {:else}
    <TablaDatos
      id="p7-grupos"
      columnas={['El FNIRSI muestra', 'Escalones', 'FNIRSI respecto al Brymen', 'Media']}
      filas={grupos.map((g) => ({ celdas: [`${g.d} decimales`, String(g.n), `${pc(g.min, 3)} a ${pc(g.max, 3)}`, pc(g.media, 3)] }))}
    />
    {#each grupos as g (g.d)}
      <GuardarPerfil id={idPerfil('fnirsi', 'escala-vdc', g.d)} item={itemEscala(nombreFnirsi(), 'pracM-7', g.d, g.media, g.min, g.max, g.n)} />
    {/each}
    <ComparaAutor filas={filasM7(contexto.ref, grupos)} etiqueta={practica.etiqueta} nombrePractica={practica.titulo} />
    <TablaDatos
      id="p7"
      columnas={['Desde (s)', 'Hasta (s)', 'FNIRSI', 'Brymen', 'Decimales', 'Diferencia']}
      filas={escalones.map((e) => ({ aparte: e.mueve, celdas: [n(e.desde, 1), n(e.hasta, 1), V(e.fnirsi, e.decimales), V(e.brymen), String(e.decimales), pc(e.diferencia, 3)] }))}
    />
    {#if escalones.some((e) => e.mueve)}
      <p class="nota">Tachados: escalones en que un medidor siguió moviéndose en la parte que se usa. {conCifras('[[El autor vio {escalera_cola} durante {escalera_cola_tiempo} tras cada escalón, y no era de los medidores.]]', contexto.ref)}</p>
    {/if}
  {/if}
  <GraficaXY
    etiqueta="Las dos lecturas frente al tiempo"
    series={[
      { nombre: 'FNIRSI', puntos: lecturas.fnirsi.filter((l) => l.valor !== null).map((l) => [l.t, l.valor!]) },
      { nombre: 'Brymen', puntos: lecturas.brymen.filter((l) => l.valor !== null).map((l) => [l.t, l.valor!]) },
    ]}
    ejeX={{ titulo: 'segundos' }}
    ejeY={{ titulo: 'V' }}
  />
  <button type="button" class="boton pequeno" onclick={async () => (aviso = await guardarCsv('pracM-7-steps', csvSteps(escalones)))}>Guardar CSV</button>
  {#if aviso}<span class="nota">{aviso}</span>{/if}
{/if}

<style>
  h3 {
    margin: 16px 0 6px;
    color: var(--titulos);
  }
  .opc {
    display: inline-flex;
    flex-direction: column;
    gap: 4px;
    margin: 10px 0 4px;
    font-size: 14.5px;
  }
  input {
    min-height: 40px;
    font-size: 15px;
    width: 8em;
  }
  .nota {
    color: var(--tinta-suave);
    font-size: 14px;
  }
  .mal {
    color: var(--mal-texto, var(--mal));
  }
  .prog {
    overflow-x: auto;
    padding: 10px;
    background: var(--codigo-fondo, var(--superficie));
    border-radius: 8px;
    font-family: var(--mono);
    font-size: 12.5px;
  }
  input[type='number'] {
    background: var(--superficie);
    color: var(--tinta);
    border: 1px solid var(--linea);
    border-radius: 8px;
  }
</style>
