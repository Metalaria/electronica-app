<script lang="ts">
  // 2.4: runs a sweep of the generator (lib/banco24/motor.ts MotorBarrido) or a record of the two meters
  // (RegistradorPareja) for a practice of appendix M: the checks before starting, live; «Empezar» only when none fails;
  // the progress; «Detener». The result goes to the practice through `alTerminar`. Without the instruments the panel
  // says what is missing and nothing runs (the practice keeps showing the author's results).
  import { onDestroy, onMount } from 'svelte';
  import { MotorBarrido, RegistradorPareja, comprobacionesPrevias, duracion, type Comprobacion, type OpcionesMotor, type OpcionesRegistro, type ProgresoMotor, type Requisitos } from '../../lib/banco24/motor';
  import { dependenciasReales, estadoBrymen, estadoFnirsi, hayBrymen, hayFnirsi } from '../../lib/banco24/motor-real';
  import type { Lectura, Medidor, PasoRegistrado } from '../../lib/banco24/barrido';
  // 2.5: the frequency a sweep needs, set from here with the link (order 0x05, patch 7): no keys to press
  import FijarFrecuencia from '../instrumentos/practicas/FijarFrecuencia.svelte';

  type Resultado = { tipo: 'barrido'; pasos: PasoRegistrado[]; amplitud: number | null } | { tipo: 'registro'; lecturas: Record<Medidor, Lectura[]> };

  let {
    id,
    titulo,
    requisitos,
    barrido = null,
    registro = null,
    alTerminar,
    texto = 'Empezar',
  }: {
    /** For data-* hooks of the tests. */
    id: string;
    titulo: string;
    requisitos: Requisitos;
    /** A sweep: its options (null when it cannot be built: `error`). */
    barrido?: (() => OpcionesMotor | { error: string }) | null;
    /** Or a record of the two meters. */
    registro?: OpcionesRegistro | null;
    alTerminar: (r: Resultado) => void;
    texto?: string;
  } = $props();

  let comprobaciones = $state<Comprobacion[]>([]);
  let progreso = $state<ProgresoMotor | null>(null);
  let enMarcha = $state(false);
  let error = $state('');
  let actual: MotorBarrido | RegistradorPareja | null = null;

  const disponible = hayFnirsi() || hayBrymen();
  function revisar() {
    comprobaciones = comprobacionesPrevias(estadoFnirsi(), estadoBrymen(), requisitos);
  }
  let reloj: ReturnType<typeof setInterval> | null = null;
  onMount(() => {
    revisar();
    reloj = setInterval(() => !enMarcha && revisar(), 700);
  });
  onDestroy(() => {
    if (reloj) clearInterval(reloj);
    actual?.cancelar();
  });

  // (a record needs only the meters it names: the FNIRSI's lines are dropped when the record does not want it)
  const lista = $derived(registro && !registro.fnirsi ? comprobaciones.filter((c) => !/FNIRSI|generador/.test(c.texto)) : comprobaciones);
  const puede = $derived(!enMarcha && lista.length > 0 && lista.every((c) => c.ok !== false));
  const opciones = $derived(barrido ? barrido() : null);
  const segundos = $derived(opciones && !('error' in opciones) ? duracion(opciones) : registro ? registro.segundos : 0);

  const mmss = (s: number) => `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, '0')} s`;

  async function empezar() {
    error = '';
    revisar();
    if (!puede) return;
    enMarcha = true;
    const d = dependenciasReales();
    try {
      if (opciones && !('error' in opciones)) {
        const m = new MotorBarrido(d, opciones, (p) => (progreso = { ...p }));
        actual = m;
        const pasos = await m.ejecutar();
        if (m.progreso.fase === 'error') error = m.progreso.mensaje;
        if (pasos.length) alTerminar({ tipo: 'barrido', pasos, amplitud: m.amplitud });
      } else if (registro) {
        const r = new RegistradorPareja(d, registro, (p) => (progreso = { ...p }));
        actual = r;
        const lecturas = await r.ejecutar();
        if (r.progreso.fase === 'error') error = r.progreso.mensaje;
        if (lecturas.fnirsi.length || lecturas.brymen.length) alTerminar({ tipo: 'registro', lecturas });
      }
    } finally {
      enMarcha = false;
      actual = null;
    }
  }
</script>

<section class="ejec" data-panel-ejecutar={id} aria-label={titulo}>
  <p class="titulo">{titulo}</p>
  {#if !disponible}
    <p class="nota" data-sin-aparatos>
      Esta plataforma no puede leer los aparatos (hace falta la aplicación instalada o un navegador de escritorio con WebHID). Abajo tiene los resultados de
      referencia del autor y cómo se hace.
    </p>
  {:else}
    {#if opciones && 'error' in opciones}
      <p class="error" role="alert">{opciones.error}</p>
    {/if}
    <ul class="compr" data-comprobaciones>
      {#each lista as c, i (i)}
        <li class={c.ok === true ? 'ok' : c.ok === false ? 'no' : 'duda'} data-comprobacion={c.ok === true ? 'ok' : c.ok === false ? 'no' : 'duda'}>
          <span aria-hidden="true">{c.ok === true ? '✓' : c.ok === false ? '✗' : '?'}</span>
          {c.texto}
        </li>
      {/each}
    </ul>
    {#if requisitos.frecuencia !== null && requisitos.generador !== false && !enMarcha}
      <FijarFrecuencia hz={requisitos.frecuencia} alFijar={() => revisar()} />
    {/if}
    <div class="botones">
      {#if enMarcha}
        <button type="button" class="boton" onclick={() => actual?.cancelar()} data-detener>Detener</button>
      {:else}
        <button type="button" class="boton primario" disabled={!puede || (!!opciones && 'error' in opciones)} onclick={() => void empezar()} data-empezar>{texto}</button>
      {/if}
      {#if segundos}<span class="dur">Duración: {mmss(segundos)}</span>{/if}
    </div>
    {#if progreso && (enMarcha || progreso.mensaje)}
      <div class="prog" role="status" aria-live="polite" data-progreso={progreso.fase}>
        {#if enMarcha}
          {#if progreso.fase === 'asentando'}Reproduciendo la primera tabla una vez antes de empezar a contar…{:else if progreso.total > 1}Paso {progreso.paso} de {progreso.total} ·
            {mmss(progreso.t)}{:else}{mmss(progreso.t)} de {mmss(segundos)}{/if}
          <progress max={segundos || 1} value={Math.min(progreso.t, segundos || 1)}></progress>
        {:else}
          {progreso.mensaje}
        {/if}
      </div>
    {/if}
    {#if error}<p class="error" role="alert" data-error-ejecutar>{error}</p>{/if}
  {/if}
</section>

<style>
  .ejec {
    margin: 14px 0;
    padding: 12px;
    border: 1px solid var(--linea);
    border-radius: 12px;
    background: var(--superficie);
  }
  .titulo {
    margin: 0 0 8px;
    font-weight: 700;
    font-size: 15.5px;
    color: var(--titulos);
  }
  .compr {
    list-style: none;
    margin: 0 0 10px;
    padding: 0;
    font-size: 14px;
    line-height: 1.45;
  }
  .compr li {
    display: grid;
    grid-template-columns: 1.3em 1fr;
    gap: 4px;
    margin: 3px 0;
  }
  .ok span {
    color: var(--bien);
  }
  .no span {
    color: var(--mal);
  }
  .duda span {
    color: var(--ambar);
  }
  .botones {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }
  .dur,
  .nota {
    color: var(--tinta-suave);
    font-size: 14px;
  }
  .prog {
    margin-top: 10px;
    font-size: 14px;
  }
  progress {
    display: block;
    width: 100%;
    margin-top: 6px;
  }
  .error {
    color: var(--mal-texto, var(--mal));
    font-size: 14px;
  }
</style>
