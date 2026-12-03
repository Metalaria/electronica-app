<script lang="ts">
  // 2.4: practice 3 of «Caracterizar el banco» (appendix M): the check before measuring a current. The app reads the
  // chosen multimeter (the Brymen by its cable or the FNIRSI's own) and goes through the four readings by itself
  // (lib/banco24/corriente.ts), stopping at the first that does not agree. Nobody presses anything once it starts.
  import { onDestroy } from 'svelte';
  import type { PropsPractica } from '../../../lib/banco24/tipos';
  import { fnirsiReal } from '../../../lib/fnirsi-real/conexion.svelte';
  import { brymenReal } from '../../../lib/brymen-real/conexion.svelte';
  import { ComprobacionCorriente, INDICACION, deBrymen, deFnirsi, type EstadoComprobacion } from '../../../lib/banco24/corriente';
  import { formatoSI } from '../../grafica';
  import { leerNumero } from './util';
  // 2.5: his readings next to the author's (no verdict)
  import { filasM3 } from '../../../lib/banco24/comparar-autor';
  import { cargarReferencia, type BancoReferencia } from '../../../lib/banco24/referencia';
  import ComparaAutor from '../ComparaAutor.svelte';
  import { onMount } from 'svelte';
  // 2.5: the mode the FNIRSI's multimeter needs, shown as it is followed (owner's point 6)
  import PasoModo from '../PasoModo.svelte';

  let { practica }: PropsPractica = $props();

  let medidor = $state<'brymen' | 'fnirsi'>('brymen');
  let limite = $state('20');
  let tensionMaxima = $state('5,5');
  let estado = $state<EstadoComprobacion | null>(null);
  let comprobacion: ComprobacionCorriente | null = null;
  let reloj = $state<ReturnType<typeof setInterval> | null>(null);
  let ultimaHora = 0;
  onDestroy(() => parar());

  const listo = $derived(medidor === 'brymen' ? brymenReal.estado === 'conectado' : fnirsiReal.estado === 'conectado');

  function parar() {
    if (reloj) clearInterval(reloj);
    reloj = null;
  }

  function empezar() {
    parar();
    const l = (leerNumero(limite) ?? 20) / 1000;
    const v = leerNumero(tensionMaxima) ?? 5.5;
    comprobacion = new ComprobacionCorriente({ limite: l, tensionMaxima: v });
    estado = comprobacion.estado;
    ultimaHora = 0;
    reloj = setInterval(() => {
      const ahora = Date.now();
      let lectura = null;
      if (medidor === 'brymen') {
        if (brymenReal.hora !== ultimaHora) {
          ultimaHora = brymenReal.hora;
          lectura = deBrymen(brymenReal.vigente(ahora));
        }
      } else if (fnirsiReal.horaMultimetro !== ultimaHora) {
        ultimaHora = fnirsiReal.horaMultimetro;
        lectura = deFnirsi(fnirsiReal.multimetroVigente(ahora));
      }
      comprobacion!.leer(lectura, ahora / 1000);
      estado = comprobacion!.estado;
      if (estado.fase === 'hecho' || estado.fase === 'parado') parar();
    }, 150);
  }

  let ref = $state<BancoReferencia | null>(null);
  onMount(() => void cargarReferencia().then((r) => (ref = r)));
  const comparadas = $derived(estado && estado.fase === 'hecho' ? filasM3(ref, estado) : []);

  const pasos = [1, 2, 3, 4] as const;
  const valor = (s: EstadoComprobacion, k: 1 | 2 | 3 | 4): string => {
    if (k === 1) return s.resistencia === null ? '' : formatoSI(s.resistencia, 'Ω', 4);
    if (k === 2) return s.fuente === null ? '' : formatoSI(s.fuente, 'V', 4);
    if (k === 3) return s.tras === null ? '' : formatoSI(s.tras, 'V', 4);
    return s.corriente === null ? '' : formatoSI(s.corriente, 'A', 3);
  };
  const situacion = (s: EstadoComprobacion | null, k: number): 'hecho' | 'ahora' | 'parado' | '' => {
    if (!s) return '';
    const f = s.fase;
    if (f === 'hecho') return 'hecho';
    if (f === 'parado') return k <= s.hechos.length ? 'hecho' : k === s.hechos.length + 1 ? 'parado' : '';
    return k < f ? 'hecho' : k === f ? 'ahora' : '';
  };
  const NOMBRES = ['La resistencia, con la fuente desconectada', 'La tensión de la fuente', 'La tensión después de la resistencia', 'La corriente, comparada con V/R'];
</script>

<div class="p3" data-practica-b="3" data-etiqueta={practica.etiqueta}>
  <figure class="p3-dibujo">
    <svg viewBox="0 0 340 120" role="img" aria-label="Bien: el amperímetro en serie con la resistencia. Mal: el amperímetro entre la fuente y masa.">
      <g fill="none" stroke="currentColor" stroke-width="1.6">
        <path d="M20 90 V20 H50 M50 12 h40 v16 h-40 z M90 20 H120" />
        <circle cx="135" cy="20" r="13" />
        <path d="M148 20 H160 V90 H20" />
        <path d="M14 60 h12 M17 66 h6" />
        <path d="M200 90 V20 H230 M230 12 h40 v16 h-40 z M270 20 H300 V90 H200" />
        <path d="M194 60 h12 M197 66 h6" />
        <path d="M215 20 V45" stroke="var(--c-importante)" />
        <circle cx="215" cy="58" r="13" stroke="var(--c-importante)" />
        <path d="M215 71 V90" stroke="var(--c-importante)" />
      </g>
      <g font-size="11" fill="currentColor" font-family="var(--sans)">
        <text x="129" y="24">A</text>
        <text x="62" y="8">R</text>
        <text x="40" y="112">Bien: en serie</text>
        <text x="209" y="62" fill="var(--c-importante)">A</text>
        <text x="242" y="8">R</text>
        <text x="190" y="112" fill="var(--c-importante)">Mal: entre la fuente y masa</text>
      </g>
    </svg>
    <figcaption>
      El amperímetro tiene una resistencia muy pequeña: entre la fuente y masa es casi un cortocircuito. Así, con el Brymen en mA, pasaron 258 mA en el
      banco del autor (30-nov-2026).
    </figcaption>
  </figure>

  <fieldset class="p3-medidor">
    <legend>Con qué multímetro</legend>
    <label><input type="radio" bind:group={medidor} value="brymen" /> Brymen BM869s (por su cable)</label>
    <label><input type="radio" bind:group={medidor} value="fnirsi" /> El multímetro del FNIRSI</label>
  </fieldset>
  {#if medidor === 'fnirsi'}
    <p class="p3-tenue">Con el multímetro del FNIRSI esta comprobación no la ha hecho el autor todavía: solo con el Brymen.</p>
    <PasoModo quiere="multimetro" />
  {/if}

  <div class="p3-opciones">
    <label>Corriente máxima del circuito (mA) <input type="text" inputmode="decimal" bind:value={limite} /></label>
    <label>Tensión máxima de la fuente (V) <input type="text" inputmode="decimal" bind:value={tensionMaxima} /></label>
  </div>
  <button type="button" class="boton primario" disabled={!listo || !!reloj} onclick={empezar} data-empezar-comprobacion>
    {estado && !reloj ? 'Empezar de nuevo' : 'Empezar la comprobación'}
  </button>
  {#if !listo}<p class="p3-tenue">Conecte el multímetro elegido para empezar. Sin él, estos son los cuatro pasos que la aplicación sigue:</p>{/if}

  <ol class="p3-pasos" data-pasos-comprobacion>
    {#each pasos as k (k)}
      {@const s = situacion(estado, k)}
      <li class={s} data-paso={k} data-situacion={s}>
        <strong>{NOMBRES[k - 1]}</strong>
        {#if estado && valor(estado, k)}<span class="p3-valor">{valor(estado, k)}</span>{/if}
        {#if !estado}<p class="p3-tenue">{INDICACION[k]}</p>{/if}
      </li>
    {/each}
  </ol>

  {#if estado}
    <p class="p3-indicacion" role="status" aria-live="polite" data-indicacion>{estado.indicacion}</p>
    {#if estado.conclusion}
      <p class={estado.fase === 'hecho' ? 'p3-bien' : 'p3-mal'} role="alert" data-conclusion>{estado.conclusion}</p>
    {/if}
    <ComparaAutor filas={comparadas} etiqueta={practica.etiqueta} nombrePractica={practica.titulo} />
  {/if}

  <section>
    <h3>Cómo decide</h3>
    <ul class="p3-lista">
      <li>Cada paso espera a que cuatro lecturas seguidas coincidan; OL (circuito abierto), las puntas al aire y una corriente de nada no son lecturas.</li>
      <li>Paso 1: con la tensión máxima, esa resistencia no debe dejar pasar más que la corriente máxima; si no, se para antes de pedir ninguna tensión.</li>
      <li>Paso 3: la punta tiene que salir del punto de la fuente; si después de la resistencia llega menos del 98 % de su tensión, hay otro camino a masa y dice de cuánto.</li>
      <li>
        Paso 4: una sola lectura de más de vez y media lo esperado lo para en el acto; la corriente asentada tiene que quedar a menos del 10 % de la fuente
        entre la resistencia. (Estos umbrales son de la aplicación, no medidas del autor.)
      </li>
    </ul>
  </section>
</div>

<style>
  .p3 {
    display: grid;
    gap: 0.6rem;
  }
  .p3 > :global(*) {
    min-width: 0;
  }
  .p3-dibujo {
    margin: 0;
    color: var(--tinta);
  }
  .p3-dibujo svg {
    width: 100%;
    max-width: 30rem;
    height: auto;
  }
  .p3-dibujo figcaption,
  .p3-tenue {
    color: var(--tinta-suave);
    font-size: 0.92rem;
  }
  .p3-medidor {
    border: 1px solid var(--linea);
    border-radius: 8px;
    display: grid;
    gap: 0.3rem;
  }
  .p3-opciones {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
  }
  .p3-opciones label {
    display: grid;
    gap: 0.2rem;
  }
  .p3-opciones input {
    font: inherit;
    width: 8rem;
    padding: 0.3rem 0.5rem;
    border: 1px solid var(--linea);
    border-radius: 6px;
    background: var(--fondo);
    color: var(--tinta);
  }
  .p3-pasos {
    display: grid;
    gap: 0.4rem;
    padding-left: 1.4rem;
  }
  .p3-pasos li {
    padding: 0.3rem 0.5rem;
    border-left: 3px solid var(--linea);
  }
  .p3-pasos li.ahora {
    border-left-color: var(--acento);
  }
  .p3-pasos li.parado {
    border-left-color: var(--c-importante);
  }
  .p3-pasos li.hecho {
    border-left-color: var(--c-ejemplo);
  }
  .p3-pasos p {
    margin: 0.2rem 0 0;
  }
  .p3-valor {
    margin-left: 0.5rem;
    font-family: var(--mono);
  }
  .p3-indicacion {
    font-weight: 600;
  }
  .p3-bien {
    color: var(--c-ejemplo);
    border-left: 3px solid var(--c-ejemplo);
    padding: 0.3rem 0.6rem;
  }
  .p3-mal {
    color: var(--c-importante);
    border-left: 3px solid var(--c-importante);
    padding: 0.3rem 0.6rem;
  }
  .p3-lista {
    padding-left: 1.2rem;
    display: grid;
    gap: 0.3rem;
  }
  h3 {
    margin: 0.4rem 0 0.2rem;
    font-family: var(--titulos);
  }
</style>
