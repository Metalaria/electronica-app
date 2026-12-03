<script lang="ts">
  // 2.4, appendix M practice 6: what the generator really gives. A) flat tables over the whole reach read by the Brymen:
  // the line from a stored count to the output; B) the output resistance from the output with no load and with a known
  // resistor (this app's method: the author used two loads, see his results). Both can go to the bench profile.
  import type { PropsPractica } from '../../lib/banco24/tipos';
  import { resumirPasos, textoMovidos, type PasoRegistrado, type Ventana } from '../../lib/banco24/barrido';
  import { analizarContinua, resistenciaConCarga } from '../../lib/banco24/analisis';
  import { cuentaGuardada, muestraParaCuenta, tablasContinuaCuentas } from '../../lib/banco24/generador';
  import { rectaAutor, recta as rectaUso } from '../../lib/banco24/parametros';
  import { csvSweep } from '../../lib/banco24/csv';
  import { idPerfil, itemRSalida, itemRecta } from '../../lib/banco24/perfil';
  import { PUNTOS_ONDA } from '../../lib/fnirsi-real/ondas';
  import PanelEjecutar from './PanelEjecutar.svelte';
  import DibujoMontaje from './DibujoMontaje.svelte';
  import GraficaXY from './GraficaXY.svelte';
  import TablaDatos from './TablaDatos.svelte';
  import GuardarPerfil from './GuardarPerfil.svelte';
  import { contexto, estadoPerfil, guardarCsv, n, nombreFnirsi, V } from './comun.svelte';
  // 2.5: his results next to the author's (no verdict)
  import ComparaAutor from './ComparaAutor.svelte';
  import { filasRecta } from '../../lib/banco24/comparar-autor';

  let { practica }: PropsPractica = $props();
  const AMPLITUD = 30;
  const VENTANA: Ventana = { inicio: 3.3, fin: 0.2 };
  const REQ = { fnirsi: 'vdc' as const, brymen: 'vdc' as const, amplitud: 3.0, frecuencia: null };

  let puntos = $state(61);
  let pasos = $state<PasoRegistrado[] | null>(null);
  let aviso = $state('');
  const resumen = $derived(pasos ? resumirPasos(pasos, VENTANA) : null);
  const an = $derived(resumen ? analizarContinua(resumen) : null);
  const autor = $derived(rectaAutor(contexto.ref));

  // ---- B) output resistance
  let cuentaCarga = $state(3100);
  let rCarga = $state(995.9);
  let vVacio = $state<number | null>(null);
  let vCarga = $state<number | null>(null);
  const tablaCarga = $derived([{ nombre: 'nivel plano', muestras: Array.from({ length: PUNTOS_ONDA }, () => muestraParaCuenta(cuentaCarga, AMPLITUD)) }]);
  const usoRecta = $derived(rectaUso(estadoPerfil.items, contexto.ref));
  const rOut = $derived.by(() => {
    if (vVacio === null || vCarga === null) return null;
    try {
      return resistenciaConCarga(vVacio, vCarga, rCarga);
    } catch {
      return null;
    }
  });
  const filasAutor = $derived(filasRecta(contexto.ref, an?.recta ?? null, rOut));
  function uno(pasosB: PasoRegistrado[]): number | null {
    const r = resumirPasos(pasosB, VENTANA)[0];
    return r && r.brymen.quieto ? r.brymen.media : null;
  }
</script>

<span hidden data-componente-practica={practica.etiqueta}></span>

<h3>A) La recta de continua</h3>
<DibujoMontaje tipo="paralelo" />
<label class="opc">Niveles <input type="number" min="5" max="121" bind:value={puntos} /></label>
<PanelEjecutar
  id="p6-recta"
  titulo="Barrido de continua por todo el alcance (6 s por nivel)"
  requisitos={REQ}
  barrido={() => {
    try {
      return { tablas: tablasContinuaCuentas(AMPLITUD, puntos), permanencia: 6, ventana: VENTANA, requisitos: REQ, asentar: true };
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  }}
  alTerminar={(x) => x.tipo === 'barrido' && (pasos = x.pasos)}
/>

{#if an && resumen}
  {#if an.recta}
    <p data-recta-p6>
      Por el {an.rectaPor === 'brymen' ? 'Brymen' : 'FNIRSI'}, en {an.recta.puntos} niveles: <strong>{n(an.recta.pendiente * 1000, 4)} mV por cuenta</strong> y
      <strong>{n(an.recta.ordenada * 1000, 2)} mV</strong> de desplazamiento; ningún nivel a más de {n(an.recta.desvioMax * 1000, 2)} mV de la recta.
      {#if autor}La del autor (un ejemplar): {n(autor.pendiente * 1000, 4)} mV por cuenta y {n(autor.desplazamiento * 1000, 2)} mV.{/if}
    </p>
    <GraficaXY
      etiqueta="Distancia de cada nivel a la recta"
      series={[{ nombre: 'distancia a la recta', puntos: an.pasos.filter((p) => p.valido && p.brymen !== null).map((p) => [p.cuenta, ((an.rectaPor === 'brymen' ? p.brymen! : p.fnirsi!) - (an.recta!.ordenada + an.recta!.pendiente * p.cuenta)) * 1000]) }]}
      ejeX={{ titulo: 'cuenta de la tabla' }}
      ejeY={{ titulo: 'mV' }}
    />
    <GuardarPerfil id={idPerfil('fnirsi', 'recta-generador')} item={itemRecta(nombreFnirsi(), 'pracM-6', an.recta.pendiente, an.recta.ordenada, an.recta.puntos)} />
  {/if}
  {#if textoMovidos(resumen)}<p class="mal">{textoMovidos(resumen)}</p>{/if}
  <TablaDatos
    id="p6"
    columnas={['Paso', 'Cuenta', 'Brymen', 'FNIRSI', 'Decimales']}
    filas={an.pasos.map((p) => ({ aparte: !p.valido, celdas: [String(p.n), n(p.cuenta, 0), V(p.brymen), V(p.fnirsi), p.decimales === null ? '—' : String(p.decimales)] }))}
  />
  <button type="button" class="boton pequeno" onclick={async () => (aviso = await guardarCsv('pracM-6-sweep', csvSweep(resumen, pasos!.map((p) => p.guardadas))))}>Guardar CSV</button>
  {#if aviso}<span class="nota">{aviso}</span>{/if}
{/if}

<h3>B) La resistencia de salida</h3>
<DibujoMontaje tipo="carga" />
<p class="nota">
  La aplicación deja una tabla plana en el generador, lee la salida con el Brymen sin carga, le pide que ponga la resistencia entre las pinzas y la vuelve a
  leer: R<sub>salida</sub> = R·(V<sub>0</sub> − V<sub>1</sub>)/V<sub>1</sub>. Este método no lo ha ejecutado el autor.
</p>
<div class="opc2">
  <label>Cuenta de la tabla <input type="number" min="20" max={cuentaGuardada(4094, AMPLITUD)} bind:value={cuentaCarga} /></label>
  <label>Su resistencia de carga (Ω) <input type="number" min="10" step="0.1" bind:value={rCarga} /></label>
  {#if usoRecta}<span class="nota">Con {usoRecta.origen}, la cuenta {cuentaCarga} son unos {n(usoRecta.valor.pendiente * cuentaCarga + usoRecta.valor.desplazamiento, 3)} V.</span>{/if}
</div>
<PanelEjecutar
  id="p6-vacio"
  titulo="1. Sin carga: solo el Brymen en las pinzas"
  texto="Medir sin carga"
  requisitos={REQ}
  barrido={() => ({ tablas: tablaCarga, permanencia: 6, ventana: VENTANA, requisitos: REQ, asentar: false })}
  alTerminar={(x) => x.tipo === 'barrido' && (vVacio = uno(x.pasos))}
/>
<PanelEjecutar
  id="p6-carga"
  titulo="2. Con la resistencia entre las pinzas (el Brymen sigue en ellas)"
  texto="Medir con carga"
  requisitos={REQ}
  barrido={() => ({ tablas: tablaCarga, permanencia: 6, ventana: VENTANA, requisitos: REQ, asentar: false })}
  alTerminar={(x) => x.tipo === 'barrido' && (vCarga = uno(x.pasos))}
/>
{#if vVacio !== null || vCarga !== null}
  <p data-rsalida-p6>
    Sin carga: {V(vVacio)} · con carga: {V(vCarga)}{#if rOut !== null}
      · <strong>R<sub>salida</sub> = {n(rOut, 1)} Ω</strong>{/if}
  </p>
  {#if rOut !== null}<GuardarPerfil id={idPerfil('fnirsi', 'r-salida')} item={itemRSalida(nombreFnirsi(), 'pracM-6', rOut, 2)} />{/if}
{/if}
{#if an?.recta || rOut !== null}<ComparaAutor filas={filasAutor} etiqueta={practica.etiqueta} nombrePractica={practica.titulo} />{/if}

<style>
  h3 {
    margin: 18px 0 6px;
    color: var(--titulos);
  }
  .opc,
  .opc2 label {
    display: inline-flex;
    flex-direction: column;
    gap: 4px;
    font-size: 14.5px;
    margin: 6px 14px 6px 0;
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
    font-size: 14px;
  }
  input[type='number'] {
    background: var(--superficie);
    color: var(--tinta);
    border: 1px solid var(--linea);
    border-radius: 8px;
  }
</style>
