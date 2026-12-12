<script lang="ts">
  // 4.1 (owner, 11-dic-2026, ENCARGO_41 point 5): «¿Qué pieza es?» — the bench tool (on «Medir › Banco») and the class
  // card (componentes/clases40/widgets/Pieza.svelte) that say what a part is from captures of the FNIRSI's two channels
  // in the circuit of `curve` (lib/banco30/pieza.ts: the method, the verdicts, what is not checked). The FNIRSI is set
  // by a recipe of the 3.0 executor (generator in sine, 100 Hz; oscilloscope; the user's leave for keys and for the
  // lock as everywhere), the records come from the live connection (lib/banco30/captura-pieza.ts), and a part measured
  // can be given to the inventory with its measured value (lib/clases40/widgets/inventario.ts `medido`).
  import { onDestroy, onMount } from 'svelte';
  import { fnirsiReal } from '../../lib/fnirsi-real/conexion.svelte';
  import { obtenerBackend } from '../../lib/libro-vivo/banco';
  import { ejecutarReceta, type EjecutorReceta } from '../../lib/banco30/ejecutor';
  import { bancoUsa, bloqueoPermitido, cargarEleccion, eleccionActual, teclasPermitidas } from '../../lib/banco30/eleccion.svelte';
  import type { Paso, ProgresoReceta } from '../../lib/banco30/tipos';
  import { capturarPares } from '../../lib/banco30/captura-pieza';
  import { AVISO_ELECTROLITICO, MANERAS, analizarDos, analizarPieza, analizarTres, conPrefijo, montaje, referencia as hacerReferencia, serieMal, type Manera, type Par, type Referencia, type Veredicto, type VeredictoDos, type VeredictoTres } from '../../lib/banco30/pieza';
  import { anadirAlInventario, cambiarEnInventario, cargarInventario, inventarioActual } from '../../lib/clases40/widgets/inventario.svelte';
  import { textoItem, type ItemInventario, type TipoPieza } from '../../lib/clases40/widgets/inventario';
  import { BloqueoTeclado, veredictoTeclas } from '../../lib/fnirsi-real/vigilancia';
  import { medidaPieza, resultadoPieza } from '../../lib/clases40/widgets/pieza';
  import type { MedidaAnotada, ResultadoTarjeta } from '../../lib/clases40/tipos';
  import type { VigilanciaTeclas } from '../../lib/fnirsi-real/teclas';

  let {
    tresPatas = false,
    ohmiosInicial = 2000,
    alResultado,
    anotarMedida,
  }: {
    /** Start in the three legs' mode (a card may ask for it). */
    tresPatas?: boolean;
    ohmiosInicial?: number;
    /**
     * Told every verdict as a card's result (lib/clases40/widgets/pieza.ts resultadoPieza: the value measured, its
     * unit, what the tool said): the class card completes with it.
     */
    alResultado?: (r: ResultadoTarjeta) => void;
    /**
     * In a class, the card's prop `anotarMedida` (PropsWidget40): every measured value goes to the lab notebook with
     * its references (lib/clases40/widgets/pieza.ts medidaPieza), and again with the value or reference marked on the
     * part when the learner gives it. A bound («más de», «menos de») is not a measurement: not noted (review, M5).
     */
    anotarMedida?: (m: MedidaAnotada) => void;
  } = $props();

  // svelte-ignore state_referenced_locally
  let tres = $state(tresPatas);
  // svelte-ignore state_referenced_locally
  let ohmiosTexto = $state(String(ohmiosInicial));
  let medida = $state<'marca' | 'medida'>('marca');
  const ohmios = $derived(Number(ohmiosTexto.replace(',', '.')));
  /** Review, M8: why the series resistor does not serve ('' when it does): at least 1 kΩ. */
  const serieNo = $derived(serieMal(ohmios));
  const tolerancia = $derived(medida === 'medida' ? 0.01 : 0.05);

  let ref = $state<Referencia | null>(null);
  let errorRef = $state('');
  let capturando = $state('');
  let avance = $state('');
  let error = $state('');
  /** 4.1: keys dropped by the lock during the last capture, or a counter at its top: said. */
  let notaTeclas = $state('');
  let pieza = $state<Par[] | null>(null);
  let girada = $state<Par[] | null>(null);
  let maneras = $state<Partial<Record<Manera, Par[]>>>({});
  let cancelada = false;

  onMount(() => void Promise.all([cargarEleccion(), cargarInventario()]).catch(() => undefined));
  onDestroy(() => {
    cancelada = true;
    ejecutor?.cancelar();
  });

  const conectado = $derived(fnirsiReal.estado === 'conectado');
  const opciones = $derived({ ohmios, tolerancia, referencia: ref });
  const v1 = $derived<Veredicto | string | null>(pieza && ohmios > 0 ? analizarPieza(pieza, opciones) : null);
  const v2 = $derived<Veredicto | string | null>(girada && ohmios > 0 ? analizarPieza(girada, opciones) : null);
  const dos = $derived<VeredictoDos | null>(v1 && v2 && typeof v1 !== 'string' && typeof v2 !== 'string' ? analizarDos(v1, v2) : null);
  const seis = $derived.by((): VeredictoTres | string | null => {
    if (!tres || !(ohmios > 0)) return null;
    const v: Partial<Record<Manera, Veredicto>> = {};
    for (const m of MANERAS) {
      const p = maneras[m];
      if (!p) return null;
      const x = analizarPieza(p, opciones);
      if (typeof x === 'string') return `Pata ${m[0]} a la ${m[1]}: ${x}`;
      v[m] = x;
    }
    return analizarTres(v as Record<Manera, Veredicto>);
  });
  /** The verdict in force: the three legs', both ways', or the part as placed. */
  const final = $derived.by((): { lineas: string[]; sinComprobar: string[] } | null => {
    if (tres) return seis && typeof seis !== 'string' ? seis : null;
    if (dos) return dos;
    return v1 && typeof v1 !== 'string' ? v1 : null;
  });
  /** The verdicts as they are now, for the card's result. */
  const veredictos = () => ({
    uno: v1 && typeof v1 !== 'string' ? v1 : null,
    dos,
    tres: seis && typeof seis !== 'string' ? seis : null,
  });
  let dicho = '';
  $effect(() => {
    const l = final ? final.lineas.join(' ') : '';
    if (l && l !== dicho) {
      dicho = l;
      const v = tres ? { tres: veredictos().tres } : { uno: veredictos().uno, dos };
      const r = alResultado ? resultadoPieza(v) : null;
      if (r) alResultado?.(r);
      const m = anotarMedida ? medidaPieza(v) : null;
      if (m) anotarMedida?.(m);
    }
  });

  /** The FNIRSI's live records as the capture's source. */
  const fuente = {
    estado: () => (fnirsiReal.estado !== 'conectado' ? 'Conecte el FNIRSI.' : fnirsiReal.modo !== 'osciloscopio' ? 'Ponga el FNIRSI en el osciloscopio.' : ''),
    trazas: () => fnirsiReal.trazas,
    pantallaXY: () => fnirsiReal.pantallaXY,
    ahora: () => Date.now(),
    esperar: (ms: number) => new Promise<void>((r) => setTimeout(r, ms)),
  };

  /** The counters of an image with `--key-watch` (null without them, or when the query fails). */
  async function contadores(): Promise<VigilanciaTeclas | null> {
    if (!fnirsiReal.info?.ordenesTecla || !fnirsiReal.info.vigilanciaTeclas) return null;
    try {
      return (await fnirsiReal.consultarTeclas()).vigilancia ?? null;
    } catch {
      return null;
    }
  }

  /**
   * One capture. With an image that counts the keys, as every measurement of the bench (lib/banco30/ejecutor.ts): the
   * lock while it captures when the user wants it, the counters before and after, and a capture during which keys were
   * pressed (and not all dropped by the lock) is not kept.
   */
  async function capturar(que: string): Promise<Par[] | null> {
    error = '';
    notaTeclas = '';
    // (review, M8: never with less than 1 kΩ in series)
    if (serieNo) {
      error = serieNo;
      return null;
    }
    capturando = que;
    avance = '';
    const vigila = !!fnirsiReal.info?.ordenesTecla && !!fnirsiReal.info.vigilanciaTeclas;
    const bloqueo = bloqueoPermitido() && fnirsiReal.info?.vigilanciaTeclas ? new BloqueoTeclado((poner, dueno) => fnirsiReal.bloquearTeclado(poner, dueno), () => Date.now()) : null;
    try {
      if (bloqueo) await bloqueo.poner();
      const antes = await contadores();
      const r = await capturarPares(
        { ...fuente, esperar: async (ms: number) => (await bloqueo?.renovar(), fuente.esperar(ms)) },
        { alAvanzar: (n, de) => (avance = `${n} de ${de} pares`), cancelado: () => cancelada },
      );
      const despues = antes ? await contadores() : null;
      if (typeof r === 'string') {
        error = r;
        return null;
      }
      // (review, M2: with an image that counts the keys, a capture whose counters could not be read before or after
      // is not watched: said, and not kept)
      if (vigila && (!antes || !despues)) {
        error = `No se han podido leer los contadores de teclas del FNIRSI ${!antes ? 'antes' : 'después'} de la captura: no se sabe si se tocó el aparato y la captura no se da por buena. Vuelva a capturar.`;
        return null;
      }
      if (antes && despues) {
        const v = veredictoTeclas(antes, despues, !!bloqueo?.enPie);
        if (!v.buena) {
          error = `${v.texto.replace('La medida no se da por buena: vuelva a medir', 'La captura no se da por buena: vuelva a capturar')}`;
          return null;
        }
        notaTeclas = v.texto;
      }
      return r;
    } finally {
      await bloqueo?.quitar();
      capturando = '';
    }
  }
  async function capturarReferencia() {
    const p = await capturar('referencia');
    if (!p) return;
    const r = hacerReferencia(p);
    errorRef = typeof r === 'string' ? r : '';
    ref = typeof r === 'string' ? null : r;
  }
  async function capturarPieza() {
    const p = await capturar('pieza');
    if (p) {
      pieza = p;
      girada = null;
    }
  }
  async function capturarGirada() {
    const p = await capturar('girada');
    if (p) girada = p;
  }
  async function capturarManera(m: Manera) {
    const p = await capturar(m);
    if (p) maneras = { ...maneras, [m]: p };
  }
  function empezarOtra() {
    pieza = null;
    girada = null;
    maneras = {};
    alta = '';
  }

  // ---------------------------------------------------------------- the FNIRSI set by a recipe

  let ejecutor = $state<EjecutorReceta | null>(null);
  let progreso = $state<ProgresoReceta | null>(null);
  let manual = $state<{ texto: string; resolver: () => void } | null>(null);
  let preparado = $state('');
  const lista = (v: string[]) => v.join('\n');
  const receta = $derived<Paso[]>([
    { accion: 'modo', instrumento: 'fnirsi', modo: 'generador' },
    { accion: 'manual', texto: lista(['Generador del FNIRSI: amplitud de 3,0 V (la aplicación no puede cambiarla por USB).', ...montaje(conPrefijo(ohmios > 0 ? ohmios : 2000, 'Ω')).slice(0, 2), AVISO_ELECTROLITICO, 'Pulse «Hecho».']) },
    { accion: 'onda', tabla: 'seno' },
    { accion: 'generador', frecuencia_hz: 100 },
    { accion: 'modo', instrumento: 'fnirsi', modo: 'osciloscopio' },
    { accion: 'manual', texto: lista([...montaje('').slice(2, 5), 'Osciloscopio: 2 ms por división; CH1 y CH2 encendidos, a 1 V por división, en DC y X1; en RUN y en Y-T.', 'Pulse «Hecho».']) },
  ]);
  async function preparar() {
    preparado = '';
    error = '';
    if (serieNo) {
      error = serieNo;
      return;
    }
    try {
      const backend = await obtenerBackend();
      const r = ejecutarReceta(
        { receta, requiere: { fnirsi: true, brymen: false } },
        {
          backend,
          eleccion: { ...eleccionActual(), fnirsi: true },
          permitirTeclas: teclasPermitidas,
          bloquearTeclado: bloqueoPermitido,
          interfaz: { manual: (p) => new Promise((resolver) => (manual = { texto: p.texto, resolver: () => resolver({}) })) },
          alProgreso: (p) => (progreso = p),
        },
      );
      ejecutor = r.ejecutor;
      const fin = await r.resultado;
      manual = null;
      preparado = fin.fase === 'terminada' ? ['El FNIRSI está listo: seno de 100 Hz en el generador y el osciloscopio para capturar.', ...fin.avisos].join(' ') : fin.fase === 'cancelada' ? 'Preparación cancelada.' : fin.error;
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      ejecutor = null;
      progreso = null;
    }
  }

  // ---------------------------------------------------------------- the inventory

  let alta = $state('');
  /** What the measured part is for the inventory: its kind, value and a reference, from the verdict. */
  const propuesta = $derived.by((): { tipo: TipoPieza; valor: number | null; nominal: number | null; referencia: string; texto: string } | null => {
    if (tres) {
      if (!seis || typeof seis === 'string' || (seis.tipo !== 'npn' && seis.tipo !== 'pnp')) return null;
      return { tipo: 'transistor', valor: null, nominal: null, referencia: '', texto: seis.lineas.slice(0, 2).join(' ') };
    }
    const v = v1 && typeof v1 !== 'string' ? v1 : null;
    if (!v) return null;
    if (v.tipo === 'resistencia') return { tipo: 'resistencia', valor: v.ohmios!, nominal: v.e24?.[0] ?? null, referencia: '', texto: v.lineas[0]! };
    if (v.tipo === 'condensador') return { tipo: 'condensador', valor: v.faradios!, nominal: null, referencia: '', texto: v.lineas[0]! };
    if (v.tipo === 'codo') return { tipo: 'diodo', valor: null, nominal: null, referencia: '', texto: (dos ?? v).lineas[0]! };
    return null;
  });
  let nominalTexto = $state('');
  let referenciaTexto = $state('');
  // (review, I8: the marked value starts empty — the nearest E24 value is not what the part says; the learner writes
  // what is marked on it)
  $effect(() => {
    void propuesta;
    nominalTexto = '';
    referenciaTexto = '';
  });
  /** An item of the inventory that is this part (the same nominal value or reference). */
  const existente = $derived.by((): ItemInventario | null => {
    const p = propuesta;
    if (!p) return null;
    const n = Number(nominalTexto.replace(',', '.'));
    const r = referenciaTexto.trim().toLowerCase();
    return inventarioActual().find((it) => it.tipo === p.tipo && ((p.valor !== null && it.valor !== null && Math.abs(it.valor / n - 1) < 1e-6) || (!!r && it.referencia?.toLowerCase() === r))) ?? null;
  });
  /** In a class: the measurement noted again, now with what the learner says is marked on the part (the lab notebook). */
  function anotarConMarca() {
    const p = propuesta;
    if (!p || !anotarMedida) return;
    const n = Number(nominalTexto.replace(',', '.'));
    const m = medidaPieza(tres ? { tres: veredictos().tres } : { uno: veredictos().uno, dos }, p.valor !== null && n > 0 ? n : null, p.valor === null ? referenciaTexto : '');
    if (m) anotarMedida(m);
  }
  async function darDeAlta() {
    const p = propuesta;
    if (!p) return;
    if (p.valor !== null && !(Number(nominalTexto.replace(',', '.')) > 0)) {
      alta = 'Escriba el valor marcado de la pieza.';
      return;
    }
    const medidoP = { ...(p.valor !== null ? { valor: p.valor } : {}), texto: p.texto.slice(0, 400), fecha: Date.now() };
    try {
      if (existente) {
        await cambiarEnInventario(existente, { medido: medidoP });
        alta = `Anotada la medida en «${textoItem(existente)}» de su inventario.`;
        anotarConMarca();
        return;
      }
      const valor = p.valor !== null ? Number(nominalTexto.replace(',', '.')) : null;
      const ok = await anadirAlInventario({
        tipo: p.tipo,
        ...(valor !== null ? { valor } : {}),
        ...(referenciaTexto.trim() ? { referencia: referenciaTexto.trim() } : {}),
        medido: medidoP,
      });
      alta = ok ? 'Añadida a su inventario, con lo medido.' : p.valor !== null ? 'Escriba el valor marcado de la pieza.' : 'Escriba la referencia de la pieza (por ejemplo, BC547B o 1N4148).';
      if (ok) anotarConMarca();
    } catch {
      alta = 'No se ha podido guardar en el inventario: vuelva a intentarlo.';
    }
  }

  const textoManera = (m: Manera) => {
    const tercera = ['1', '2', '3'].find((x) => !m.includes(x))!;
    return `Pata ${m[0]} al lado de la resistencia, pata ${m[1]} a la pinza negra del generador, pata ${tercera} al aire.`;
  };
</script>

<div class="qp" data-que-pieza>
  <p class="nota21">
    Monte la pieza detrás de una resistencia y la aplicación le dice qué es: nada, un corto, una resistencia (con su valor y los de la serie E24 que caben), un condensador (con su valor), algo que conduce con un codo (de qué familia), y con la pieza girada si es un diodo o un zener; o, con seis capturas, un transistor (NPN o PNP, su base, si es Darlington y, a veces, su colector).
  </p>
  <fieldset class="qp-grupo">
    <legend>La pieza</legend>
    <label><input type="radio" name="qp-patas" checked={!tres} onchange={() => ((tres = false), empezarOtra())} data-qp-dos /> De dos patas</label>
    <label><input type="radio" name="qp-patas" checked={tres} onchange={() => ((tres = true), empezarOtra())} data-qp-tres /> Un transistor (tres patas)</label>
  </fieldset>
  <div class="qp-grupo">
    <label>Resistencia en serie (Ω) <input type="text" inputmode="decimal" bind:value={ohmiosTexto} data-qp-ohmios /></label>
    <label><input type="radio" name="qp-medida" checked={medida === 'marca'} onchange={() => (medida = 'marca')} /> Solo sé lo que marca (± 5 %)</label>
    <label><input type="radio" name="qp-medida" checked={medida === 'medida'} onchange={() => (medida = 'medida')} /> La he medido con un multímetro (± 1 %)</label>
    {#if serieNo}<p class="aviso" role="alert" data-qp-serie>{serieNo}</p>{/if}
  </div>

  <h3 class="qp-titulo">El montaje</h3>
  <ol class="qp-montaje" data-qp-montaje>
    {#each montaje(conPrefijo(ohmios > 0 ? ohmios : 2000, 'Ω')) as l (l)}<li>{l}</li>{/each}
    <li>Solo baja tensión: el generador del FNIRSI da como mucho 3,0 V. Nunca la red.</li>
  </ol>

  {#if fnirsiReal.disponible && bancoUsa('fnirsi')}
    {#if !ejecutor}
      <button type="button" class="boton" onclick={() => void preparar()} disabled={!conectado || !!capturando || !!serieNo} data-qp-preparar>Preparar el FNIRSI</button>
    {:else}
      <div class="qp-progreso" role="status" aria-live="polite">
        <span>{progreso?.texto ?? 'Preparando…'}</span>
        {#if progreso?.aviso}<p class="aviso">{progreso.aviso}</p>{/if}
        {#if manual}
          <p class="qp-manual">{manual.texto}</p>
          <button type="button" class="boton primario" onclick={() => (manual!.resolver(), (manual = null))} data-qp-hecho>Hecho</button>
        {/if}
        <button type="button" class="boton" onclick={() => ejecutor?.cancelar()}>Cancelar</button>
      </div>
    {/if}
    {#if preparado}<p class="nota21" data-qp-preparado>{preparado}</p>{/if}
  {/if}
  {#if !conectado}<p class="nota21" data-qp-sin-fnirsi>Conecte el FNIRSI (en la tarjeta de sus aparatos) para capturar.</p>{/if}

  <h3 class="qp-titulo">Las capturas</h3>
  <div class="qp-capturas">
    <div class="qp-fila">
      <button type="button" class="boton" onclick={() => void capturarReferencia()} disabled={!conectado || !!capturando || !!ejecutor} data-qp-capturar-referencia>
        {ref ? 'Repetir la referencia' : 'Capturar la referencia (sin pieza)'}
      </button>
      <span class="nota21">{ref ? 'Referencia tomada: corrige lo que CH2 lee distinto de CH1.' : 'Recomendada: sin pieza, con CH2 detrás de la resistencia y nada después.'}</span>
    </div>
    {#if errorRef}<p class="aviso" role="alert">{errorRef}</p>{/if}
    {#if !tres}
      <div class="qp-fila">
        <button type="button" class="boton primario" onclick={() => void capturarPieza()} disabled={!conectado || !!capturando || !!ejecutor || !!serieNo} data-qp-capturar-pieza>{pieza ? 'Capturar otra vez' : 'Capturar la pieza'}</button>
        {#if pieza}<button type="button" class="boton" onclick={() => void capturarGirada()} disabled={!conectado || !!capturando || !!ejecutor || !!serieNo} data-qp-capturar-girada>{girada ? 'Capturar otra vez girada' : 'Girar la pieza y capturar'}</button>{/if}
      </div>
      {#if pieza && v1 && typeof v1 !== 'string' && (v1.tipo === 'condensador' || v1.tipo === 'retiene' || v1.tipo === 'memoria')}
        <p class="aviso" role="alert" data-qp-no-girar>{AVISO_ELECTROLITICO}</p>
      {/if}
    {:else}
      <ul class="qp-maneras">
        {#each MANERAS as m (m)}
          <li>
            <button type="button" class="boton" onclick={() => void capturarManera(m)} disabled={!conectado || !!capturando || !!ejecutor || !!serieNo} data-qp-manera={m}>{maneras[m] ? 'Repetir' : 'Capturar'}</button>
            <span>{textoManera(m)}</span>
          </li>
        {/each}
      </ul>
    {/if}
    {#if capturando}<p class="nota21" role="status" aria-live="polite">Capturando{avance ? `: ${avance}` : '…'}</p>{/if}
    {#if notaTeclas && !capturando}<p class="nota21" data-qp-teclas>{notaTeclas}</p>{/if}
    {#if error}<p class="aviso" role="alert" data-qp-error>{error}</p>{/if}
  </div>

  {#if (v1 && typeof v1 === 'string') || (v2 && typeof v2 === 'string') || (seis && typeof seis === 'string')}
    <p class="aviso" role="alert">{typeof v1 === 'string' ? v1 : typeof v2 === 'string' ? v2 : seis}</p>
  {/if}
  {#if final}
    <div class="qp-veredicto" data-qp-veredicto aria-live="polite">
      {#each final.lineas as l, k (k)}<p class:qp-primera={k === 0}>{l}</p>{/each}
      {#if final.sinComprobar.length}
        <p class="nota21" data-qp-sin-comprobar>Sin comprobar: {final.sinComprobar.join(' ')}</p>
      {/if}
      {#if !ref}<p class="nota21">Sin la referencia, la aplicación toma los dos canales por iguales: lo que difieren sale como corriente.</p>{/if}
      {#if propuesta}
        <div class="qp-alta" data-qp-alta>
          {#if propuesta.valor !== null}
            <label>Valor marcado en la pieza ({propuesta.tipo === 'resistencia' ? 'Ω' : 'F'}) <input type="text" inputmode="decimal" bind:value={nominalTexto} placeholder={propuesta.tipo === 'resistencia' ? 'por ejemplo, 330' : 'por ejemplo, 2,2e-6'} data-qp-nominal /></label>
          {:else}
            <label>Referencia (por ejemplo, {propuesta.tipo === 'transistor' ? 'BC547B' : '1N4148 o LED rojo'}) <input type="text" bind:value={referenciaTexto} data-qp-referencia /></label>
          {/if}
          <button type="button" class="boton" onclick={() => void darDeAlta()} data-qp-dar-alta>{existente ? `Anotar la medida en «${textoItem(existente)}»` : 'Dar de alta en el inventario'}</button>
          {#if alta}<p class="nota21" data-qp-alta-hecha>{alta}</p>{/if}
        </div>
      {/if}
      <button type="button" class="boton fantasma" onclick={empezarOtra}>Otra pieza</button>
    </div>
  {/if}
</div>

<style>
  .qp {
    display: flex;
    flex-direction: column;
    gap: 12px;
    font-family: var(--sans);
    min-width: 0;
  }
  .qp-grupo {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 16px;
    align-items: center;
    border: 0;
    padding: 0;
    margin: 0;
  }
  .qp-grupo label {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
  }
  .qp-grupo input[type='text'] {
    width: 8em;
  }
  .qp-titulo {
    margin: 8px 0 0;
    font-size: 15px;
  }
  .qp-montaje,
  .qp-maneras {
    margin: 0;
    padding-left: 20px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 14px;
    line-height: 1.5;
  }
  .qp-maneras {
    list-style: none;
    padding-left: 0;
  }
  .qp-maneras li,
  .qp-fila {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }
  .qp-capturas,
  .qp-progreso,
  .qp-veredicto,
  .qp-alta {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .qp-veredicto {
    border: 1px solid var(--linea);
    border-radius: 14px;
    padding: 12px 14px;
  }
  .qp-veredicto p {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .qp-primera {
    font-weight: 600;
  }
  .qp-manual {
    white-space: pre-line;
    margin: 0;
  }
  .aviso {
    color: var(--c-precaucion);
    font-weight: 600;
    margin: 0;
  }
  .qp-alta label {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }
</style>
