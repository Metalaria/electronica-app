<script lang="ts">
  // 3.0 (owner's point 2): the circuit's recipe run on the bench by app30a's executor (lib/banco30/ejecutor.ts), on the
  // app's real connections (lib/libro-vivo/banco.ts obtenerBackend, app30b's; the tests install the simulated bench
  // there): its progress, the steps the reader does by hand (one line per clip and probe), the safety guard's stops
  // (the executor's), cancelling at any moment. The result goes back to the page, which lays it over the simulation.
  import { onDestroy } from 'svelte';
  import type { EleccionInstrumentos, FiguraMedida, ProgresoReceta, ResultadoReceta } from '../../lib/banco30/tipos';
  import { ejecutarReceta, type EjecutorReceta } from '../../lib/banco30/ejecutor';
  import { obtenerBackend } from '../../lib/libro-vivo/banco';
  import { teclasPermitidas, bloqueoPermitido } from '../../lib/banco30/eleccion.svelte';

  let {
    figura,
    eleccion,
    total,
    alResultado,
  }: {
    figura: Pick<FiguraMedida, 'receta' | 'requiere' | 'sin_receta'>;
    eleccion: EleccionInstrumentos;
    total: number;
    alResultado: (r: ResultadoReceta | null) => void;
  } = $props();

  let ejecutor = $state<EjecutorReceta | null>(null);
  let progreso = $state<ProgresoReceta | null>(null);
  let terminado = $state<ResultadoReceta | null>(null);
  let error = $state('');
  let manual = $state<{ texto: string; anotar?: { a: string; magnitud: string; unidad: string }; resolver: (v: { valor?: number }) => void } | null>(null);
  let valorManual = $state('');
  let errorManual = $state('');
  const midiendo = $derived(!!ejecutor && !terminado);

  async function empezar() {
    error = '';
    terminado = null;
    alResultado(null);
    try {
      const backend = await obtenerBackend();
      const r = ejecutarReceta(figura, {
        backend,
        eleccion: { ...eleccion },
        // (3.1: the user's word on the FNIRSI's key orders, «Banco»: asked again before every key, so turning it off in
        // the middle of a run stops them; no while the stored word is not read yet)
        permitirTeclas: teclasPermitidas,
        // (4.1: the user's word on the keyboard's lock, «Banco»: off by default)
        bloquearTeclado: bloqueoPermitido,
        interfaz: {
          manual: (p) =>
            new Promise((resolver) => {
              valorManual = '';
              errorManual = '';
              manual = { texto: p.texto, ...(p.anotar ? { anotar: p.anotar } : {}), resolver };
            }),
        },
        alProgreso: (p) => (progreso = p),
      });
      ejecutor = r.ejecutor;
      const fin = await r.resultado;
      manual = null;
      terminado = fin;
      alResultado(fin);
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
      ejecutor = null;
    }
  }

  function hecho() {
    const m = manual;
    if (!m) return;
    if (m.anotar) {
      const t = valorManual.trim();
      const v = Number(t.replace(/\s/g, '').replace('−', '-').replace(',', '.'));
      if (!t || !Number.isFinite(v)) {
        errorManual = 'Escriba el número que marca su aparato (con coma o punto decimal).';
        return;
      }
      manual = null;
      m.resolver({ valor: v });
    } else {
      manual = null;
      m.resolver({});
    }
  }

  function otraVez() {
    ejecutor = null;
    progreso = null;
    terminado = null;
    alResultado(null);
  }

  onDestroy(() => ejecutor?.cancelar());
</script>

<div class="mc" data-medir-circuito>
  {#if !ejecutor}
    <button type="button" class="boton primario" onclick={() => void empezar()} data-empezar-circuito>Empezar a medir ({total} {total === 1 ? 'paso' : 'pasos'})</button>
  {/if}
  {#if midiendo}
    <div class="progreso" role="status" aria-live="polite" data-progreso-circuito={progreso?.fase ?? 'preparada'}>
      <progress max={progreso?.total || 1} value={progreso?.hecho ?? 0}></progress>
      <span>{progreso ? `Paso ${Math.min(progreso.hecho + 1, progreso.total)} de ${progreso.total}` : 'Preparando…'}{progreso?.texto && !manual ? `: ${progreso.texto}` : ''}</span>
      {#if progreso?.punto}<span class="nota21">Punto {progreso.punto.i + 1} de {progreso.punto.de} del barrido.</span>{/if}
      {#if progreso?.aviso}<p class="aviso" data-aviso-circuito>{progreso.aviso}</p>{/if}
    </div>
    {#if manual}
      <div class="manual" data-paso-manual-circuito>
        <p class="texto">{manual.texto}</p>
        {#if manual.anotar}
          <label>
            Lo que marca ({manual.anotar.magnitud}{manual.anotar.unidad ? `, en ${manual.anotar.unidad}` : ''})
            <input type="text" inputmode="decimal" bind:value={valorManual} data-valor-manual-circuito />
          </label>
          {#if errorManual}<p class="aviso">{errorManual}</p>{/if}
        {/if}
        <button type="button" class="boton primario" onclick={hecho} data-hecho-circuito>Hecho</button>
      </div>
    {/if}
    <button type="button" class="boton" onclick={() => ejecutor?.cancelar()} data-cancelar-circuito>Cancelar</button>
  {/if}
  {#if error}<p class="aviso" role="alert">{error}</p>{/if}
  {#if terminado}
    <div data-fin-circuito={terminado.fase}>
      <p>
        {terminado.fase === 'terminada'
          ? 'Medida terminada: lo medido está sobre lo simulado, abajo.'
          : terminado.fase === 'cancelada'
            ? 'Medida cancelada: lo medido hasta entonces está abajo.'
            : terminado.fase === 'no-realizable'
              ? terminado.error
              : `La medida se paró: ${terminado.error}`}
      </p>
      {#if terminado.identidad.simulado}<p class="aviso" data-banco-simulado-circuito>Banco simulado de las pruebas: no es una medida.</p>{/if}
      {#if terminado.frecuencias.length}
        <p class="nota21" data-frecuencias-circuito>
          Frecuencias del generador: {terminado.frecuencias
            .map((x) => (x.real === null ? `${x.pedida} Hz (pedida; no se sabe la real)` : `${String(Number(x.real.toFixed(2))).replace('.', ',')} Hz (pedidos ${x.pedida})`))
            .join('; ')}.
        </p>
      {/if}
      {#if terminado.avisos.length}<ul class="cambios">{#each terminado.avisos as a, k (k)}<li>{a}</li>{/each}</ul>{/if}
      <button type="button" class="boton" onclick={otraVez} data-medir-otra-vez-circuito>Medir otra vez</button>
    </div>
  {/if}
</div>

<style>
  .mc {
    display: grid;
    gap: 8px;
    justify-items: start;
  }
  .progreso {
    display: grid;
    gap: 4px;
    font-size: 14px;
    width: 100%;
  }
  progress {
    width: 100%;
  }
  .manual {
    border-left: 3px solid var(--acento);
    padding: 4px 10px;
    width: 100%;
    box-sizing: border-box;
  }
  .manual label {
    display: grid;
    gap: 4px;
    font-size: 14px;
    margin: 6px 0;
  }
  .manual input {
    max-width: 12em;
  }
  .texto {
    white-space: pre-line;
  }
  .aviso {
    color: var(--mal);
    font-size: 14px;
    margin: 4px 0;
  }
  .cambios {
    font-size: 14px;
    color: var(--tinta-suave);
    padding-left: 1.2em;
    margin: 4px 0;
  }
</style>
