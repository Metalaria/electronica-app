<script lang="ts">
  // 2.3 (montajes23): «Montar en su protoboard» (#/instrumentos/montaje/<n>): practice n built on the owner's real ELEGOO
  // board from the same plan as the virtual guide (protoboard/montajes.ts, guia-real.ts). One step per screen: a large
  // drawing of the board upright with the step's holes lit, the hole in the board's printed notation, «Hecho». Before
  // power, checks with the real Brymen (or the FNIRSI's multimeter) confirmed by themselves from its readings, or by
  // hand («He leído …»); after power, DC readings against the tolerance band (montaje-banda.ts, computed in the app's
  // simulator with the supply the user read). Where the step is: this device only (lib/almacen).
  import { onDestroy, untrack } from 'svelte';
  import { MONTAJE } from '../../protoboard/montajes';
  import { pasosReales, type PasoReal } from '../../protoboard/guia-real';
  import { svgVertical, ventanaFilas } from '../../protoboard/dibujo-vertical';
  import { Confirmador, juzgar, textoEsperado, textoValor, voltiosCC, type Juicio, type LecturaMedidor } from '../../protoboard/comprobar-montaje';
  import { bandaTension } from './montaje-banda';
  import { lineaValor, textoBanda, type BandaValor } from '../../../lib/banda-real/banda';
  import { simularTexto } from '../../../simulador/cliente.svelte';
  import { brymenReal } from '../../../lib/brymen-real/conexion.svelte';
  import { noEnVivo } from '../../../lib/brymen-real/lectura';
  import { fnirsiReal } from '../../../lib/fnirsi-real/conexion.svelte';
  // (3.1: with the PRM reference on, the FNIRSI's value is not the voltage at the probes: said, not judged)
  import { TEXTO_PRM } from '../../../lib/fnirsi-real/multimetro';
  // 3.0 (app30a): the instruments the user chose for his bench; one he left out is not read here
  import { bancoUsa } from '../../../lib/banco30/eleccion.svelte';
  import { leerValor } from '../../editor/valores';
  import { obtenerAlmacen } from '../../../lib/almacen';
  // 2.5: the checks and readings of the build into the bench notebook
  import { anotar } from '../../../lib/cuaderno/cuaderno.svelte';
  import { entradaMontaje } from '../../../lib/cuaderno/desde';
  import type { PantallaReal } from '../../../lib/brymen-real/protocolo';
  import type { Pt } from '../../protoboard/tipos';

  let { n }: { n: number } = $props();

  const m = $derived(MONTAJE.get(n) ?? null);
  const pasos = $derived(m ? pasosReales(n) : []);
  let i = $state(0);
  /** The supply the user read (V), for the bands. */
  let vin = $state<number | null>(null);
  /** Outcome of each check and reading by step key. */
  let hechos = $state<Record<string, { estado: 'ok' | 'mal' | 'sin'; texto: string; valor?: number | null }>>({});
  let todaLaPlaca = $state(false);
  const CLAVE = $derived(`montaje-real/${n}`);

  // ---- where the step is (this device)
  let cargado = false;
  $effect(() => {
    const k = CLAVE;
    void (async () => {
      try {
        const a = await obtenerAlmacen();
        const g = await a.leer<{ i: number; vin: number | null; hechos: typeof hechos }>(k);
        if (g) untrack(() => ((i = Math.min(g.i ?? 0, Math.max(0, pasos.length - 1))), (vin = g.vin ?? null), (hechos = g.hechos ?? {})));
      } catch {
        /* nothing stored, or storage blocked: start from the first step */
      }
      cargado = true;
    })();
  });
  $effect(() => {
    const dato = { i, vin, hechos: $state.snapshot(hechos) };
    const k = CLAVE;
    if (!cargado) return;
    void obtenerAlmacen()
      .then((a) => a.escribir(k, dato))
      .catch(() => {});
  });

  const paso = $derived<PasoReal | null>(pasos[i] ?? null);

  // ---- the drawing: what is mounted before this step, the holes of this one
  const montado = $derived.by(() => {
    const s = new Set<string>();
    pasos.slice(0, i).forEach((p) => (p.tipo === 'montar' || p.tipo === 'alimentar') && s.add(p.clave));
    return s;
  });
  const movido = $derived.by(() => {
    let r: { clave: string; a: Pt } | undefined;
    pasos.slice(0, i + 1).forEach((p) => {
      if (p.tipo === 'cambio' && m) {
        const w = m.medidas.find((x) => `c:${x.id}` === p.clave)?.cambio;
        if (w) r = { clave: w.clave, a: p.a };
      }
    });
    return r;
  });
  const dibujo = $derived.by(() => {
    if (!m || !paso) return null;
    const luz = 'agujeros' in paso ? paso.agujeros : [];
    return svgVertical(m, { hechos: montado, resaltar: luz, filas: todaLaPlaca || !luz.length ? undefined : ventanaFilas(luz), movido });
  });
  const nombresLuz = $derived(paso && 'agujeros' in paso ? paso.agujeros.map((q) => `${q[0]}`) : []);

  // ---- a real meter's reading (the Brymen, or the FNIRSI's multimeter when it is connected)
  let tic = $state(0);
  const reloj = setInterval(() => tic++, 250);
  onDestroy(() => clearInterval(reloj));
  const lectura = $derived.by((): { l: LecturaMedidor; id: number; de: string } | null => {
    void tic;
    const b = bancoUsa('brymen') && brymenReal.disponible ? brymenReal.vigente() : null;
    if (b) return { l: { pantalla: b.principal, diodo: b.diodo, continuidad: b.continuidad, hold: b.hold, fiable: true, noEnVivo: noEnVivo(b) }, id: brymenReal.paquetes, de: 'su Brymen' };
    const f = bancoUsa('fnirsi') && fnirsiReal.disponible ? fnirsiReal.multimetroVigente() : null;
    if (f) return { l: { pantalla: f.funcion === 'vac' ? { ...f.pantalla, ac: true } : f.pantalla, diodo: f.pantalla.unidad === 'V' && f.funcion === 'diodo', continuidad: f.continuidad, hold: f.hold, fiable: f.fiable, noEnVivo: f.prm ? TEXTO_PRM : null }, id: f.tick, de: 'su FNIRSI' };
    return null;
  });
  const medidor = $derived(lectura ? lectura.de : null);

  // ---- a check before power
  const confirmador = new Confirmador();
  let juicio = $state<Juicio | null>(null);
  $effect(() => {
    void i;
    untrack(() => {
      confirmador.reiniciar();
      juicio = null;
      manual = '';
      banda = null;
      errorBanda = '';
    });
  });
  $effect(() => {
    const p = paso;
    const l = lectura;
    if (!p || p.tipo !== 'comprobacion' || !l) return;
    untrack(() => {
      const j = juzgar(p.esp, l.l);
      juicio = j;
      const d = confirmador.anotar(l.id, j);
      if (d && hechos[p.clave]?.estado !== d) hechos[p.clave] = { estado: d, texto: `${l.de}: ${j.texto}`, valor: j.valor };
    });
  });

  // ---- by hand: «He leído …»
  let manual = $state('');
  function pantallaDe(texto: string, unidad: string): PantallaReal | null {
    const t = texto.trim().replace(/\s+/g, '').replace(/(Ω|ohm|ohmios|V|F)$/i, '');
    if (/^o\.?l$/i.test(t)) return { texto: 'OL', valor: null, unidad: unidad as PantallaReal['unidad'], prefijo: '', ac: false, dc: unidad === 'V', ol: true, decimales: 0 };
    const v = leerValor(t, unidad);
    if (!v.ok || v.v == null) return null;
    return { texto: t, valor: v.v, unidad: unidad as PantallaReal['unidad'], prefijo: '', ac: false, dc: unidad === 'V', ol: false, decimales: 3 };
  }
  let avisoManual = $state('');
  function heLeido(ol = false) {
    const p = paso;
    if (!p) return;
    avisoManual = '';
    if (p.tipo === 'comprobacion') {
      const pt = pantallaDe(ol ? 'OL' : manual, p.esp.unidad);
      if (!pt) return void (avisoManual = 'Escriba el número que marca el aparato, por ejemplo «10,02k» u «OL».');
      const j = juzgar(p.esp, { pantalla: pt, diodo: p.esp.funcion === 'diodo', continuidad: false, hold: false, fiable: true });
      juicio = j;
      hechos[p.clave] = { estado: j.estado === 'ok' ? 'ok' : 'mal', texto: `Anotado a mano: ${j.texto}`, valor: j.valor };
    } else if (p.tipo === 'medida') {
      const pt = pantallaDe(manual, 'V');
      if (!pt || pt.ol) return void (avisoManual = 'Escriba la tensión que marca el aparato, por ejemplo «2,91».');
      anotarTension(pt.valor!, 'a mano');
    }
  }

  // ---- a reading after power, against the band
  let banda = $state<BandaValor | null>(null);
  let calculando = $state(false);
  let errorBanda = $state('');
  $effect(() => {
    const p = paso;
    if (!p || p.tipo !== 'medida' || !p.def.variante) return;
    const v = vin;
    untrack(() => {
      calculando = true;
      errorBanda = '';
      bandaTension(p.def.variante!, p.def.nodo, p.def.ref, p.nominal, v, (t) => simularTexto(t))
        .then((r) => {
          if (pasos[i] === p) banda = r.banda;
        })
        .catch((e) => (errorBanda = `No se ha podido calcular la banda: ${e instanceof Error ? e.message : String(e)}`))
        .finally(() => (calculando = false));
    });
  });
  const confirmaV = new Confirmador();
  $effect(() => {
    const p = paso;
    const l = lectura;
    if (!p || p.tipo !== 'medida' || !l) return;
    untrack(() => {
      const r = voltiosCC(l.l);
      const j: Juicio = r.v === null ? { estado: 'sin-lectura', texto: r.texto, valor: null } : { estado: 'ok', texto: r.texto, valor: r.v };
      juicio = j;
      if (confirmaV.anotar(l.id, j) === 'ok' && r.v !== null && hechos[p.clave]?.valor !== r.v) anotarTension(r.v, l.de);
    });
  });
  $effect(() => {
    void i;
    untrack(() => confirmaV.reiniciar());
  });

  function anotarTension(v: number, de: string) {
    const p = paso;
    if (!p || p.tipo !== 'medida') return;
    const d = p.def;
    if (d.id === 'vin') {
      vin = v;
      const nom = p.nominal;
      const lejos = nom !== null && Math.abs(v - nom) / nom > 0.15;
      hechos[p.clave] = { estado: 'ok', texto: `${de === 'a mano' ? 'Anotado a mano' : de}: ${textoValor(v, 'V')}. ${lejos ? `Está lejos de los ${nom} V nominales: revise la fuente. ` : ''}Las bandas siguientes se calculan con esta tensión.`, valor: v };
      return;
    }
    if (!d.variante) {
      const ref = vin;
      const ok = ref !== null && Math.abs(v - ref) <= 0.02 * Math.abs(ref) + 0.02;
      hechos[p.clave] = { estado: ref === null ? 'sin' : ok ? 'ok' : 'mal', texto: `${textoValor(v, 'V')}: ${ref === null ? 'mida antes la alimentación' : ok ? 'la misma que la de la fuente' : `distinta de la de la fuente (${textoValor(ref, 'V')}). ${d.siFuera}`}`, valor: v };
      return;
    }
    if (!banda) {
      hechos[p.clave] = { estado: 'sin', texto: `${textoValor(v, 'V')}: la banda aún se está calculando.`, valor: v };
      return;
    }
    const linea = lineaValor(v, banda, 'V', de === 'a mano' ? 'su lectura' : de, null, 'aparato');
    const dentro = v >= banda.min && v <= banda.max;
    hechos[p.clave] = { estado: dentro ? 'ok' : 'mal', texto: `${linea}${dentro ? '' : ` ${d.siFuera}`}`, valor: v };
  }
  // the band arrives after a reading: judge it again
  $effect(() => {
    const b = banda;
    const p = paso;
    if (!b || !p || p.tipo !== 'medida') return;
    untrack(() => {
      const h = hechos[p.clave];
      if (h && h.valor != null && h.estado === 'sin') anotarTension(h.valor, 'su lectura');
    });
  });

  const hecho = $derived(paso ? hechos[paso.clave] : undefined);
  function siguiente() {
    if (i < pasos.length - 1) i++;
    window.scrollTo?.({ top: 0 });
  }
  function anterior() {
    if (i > 0) i--;
  }
  let anotado = $state('');
  async function alCuaderno() {
    const filas = pasos
      .map((p, k) => [p, k] as const)
      .filter(([p]) => hechos[p.clave])
      .map(([p, k]) => [String(k + 1), p.titulo.replace(/<[^>]+>/g, ''), hechos[p.clave]!.texto.replace(/<[^>]+>/g, '')]);
    try {
      await anotar(entradaMontaje(n, m?.titulo ?? '', filas));
      anotado = 'Anotado en el cuaderno de banco.';
    } catch (e) {
      anotado = `No se ha podido anotar: ${e instanceof Error ? e.message : String(e)}`;
    }
  }

  function reiniciar() {
    i = 0;
    vin = null;
    hechos = {};
  }
</script>

{#if !m}
  <p class="mr-nada">No hay montaje para la práctica {n}.</p>
{:else if paso}
  <section class="montaje-real" aria-label={`Montar la práctica ${n} en su protoboard`} data-montaje-real={n} data-paso={paso.clave}>
    <header class="mr-cab">
      <!-- (3.0: the way back to the practice's other ways is the frame's «Cómo la hace», componentes/practica30) -->
      <span class="mr-cuenta" aria-live="polite">Paso {i + 1} de {pasos.length}</span>
      <div class="mr-barra" role="progressbar" aria-valuemin={0} aria-valuemax={pasos.length} aria-valuenow={i + 1} aria-label="Pasos del montaje">
        <span style:width={`${((i + 1) / pasos.length) * 100}%`}></span>
      </div>
    </header>

    <div class="mr-cuerpo">
      <div class="mr-titulo">
        <h2>{paso.titulo}</h2>
        <p class="mr-ahora">{@html paso.texto}</p>
      </div>
      {#if dibujo}
        <figure class="mr-placa">
          <svg viewBox={dibujo.viewBox} role="img" aria-label={`Su protoboard en vertical${nombresLuz.length ? `, con los agujeros de este paso marcados` : ''}`}>
            {@html dibujo.svg}
          </svg>
          <button type="button" class="boton pequeno" onclick={() => (todaLaPlaca = !todaLaPlaca)} aria-pressed={todaLaPlaca}>{todaLaPlaca ? 'Ver de cerca' : 'Ver toda la placa'}</button>
        </figure>
      {/if}

      <div class="mr-texto">

        {#if paso.tipo === 'inicio'}
          <h3>Necesitará</h3>
          <ul class="mr-material">
            {#each paso.material as x (x)}<li>{x}</li>{/each}
          </ul>
          <p class="mr-nota">En la placa virtual (<a href={`#/protoboard/practica/${n}`}>móntela antes allí</a>) la placa está tumbada: la fila 1 a la izquierda y las columnas f–j arriba. Es la misma placa girada, con los mismos nombres de agujero.</p>
        {:else if paso.tipo === 'montar' || paso.tipo === 'alimentar'}
          {#if paso.porQue}<p class="mr-porque">{paso.porQue}</p>{/if}
          {#if paso.tipo === 'alimentar' && paso.aviso}<p class="mr-aviso" role="note">{paso.aviso}</p>{/if}
        {:else if paso.tipo === 'cambio'}
          <p class="mr-porque">El dibujo muestra el cable ya en su sitio nuevo.</p>
        {:else if paso.tipo === 'comprobacion'}
          <p class="mr-espera">Debe leer <strong>{textoEsperado(paso.esp)}</strong>.</p>
          <div class="mr-medidor" data-estado={hecho?.estado ?? juicio?.estado ?? 'sin-lectura'}>
            {#if medidor}
              <p role="status" aria-live="polite">{medidor === 'su Brymen' ? 'Su Brymen' : 'Su FNIRSI'}: {juicio?.texto ?? 'esperando una lectura…'}</p>
            {:else}
              <p class="mr-sin">Sin aparato conectado: escriba lo que lea.</p>
              {#if brymenReal.disponible && brymenReal.estado !== 'conectado'}
                <button type="button" class="boton pequeno" onclick={() => void brymenReal.conectar()} data-conectar-brymen>Conectar el Brymen real</button>
              {/if}
            {/if}
          </div>
        {:else if paso.tipo === 'medida'}
          {#if paso.def.variante}
            <p class="mr-espera">
              {#if calculando}Calculando la banda de las tolerancias{vin !== null ? ` con su alimentación de ${textoValor(vin, 'V')}` : ''}…{:else if banda}Banda de las tolerancias{vin !== null ? ` (con su alimentación de ${textoValor(vin, 'V')})` : ''}: <strong data-banda>{textoBanda(banda, 'V')}</strong>.{:else if errorBanda}{errorBanda}{/if}
            </p>
          {/if}
          {#if medidor}<p class="mr-medidor" role="status" aria-live="polite">{medidor === 'su Brymen' ? 'Su Brymen' : 'Su FNIRSI'}: {juicio?.texto ?? 'esperando una lectura…'}</p>{/if}
        {:else if paso.tipo === 'banco'}
          <p class="mr-porque">{@html m.banco}</p>
          <a class="boton primario" href={`#/instrumentos/practica/${n}`} data-ir-banco>Ir al banco</a>
        {/if}

        {#if paso.tipo === 'comprobacion' || paso.tipo === 'medida'}
          <form class="mr-mano" onsubmit={(e) => (e.preventDefault(), heLeido())}>
            <label for="mr-leido">He leído</label>
            <input id="mr-leido" inputmode="decimal" autocomplete="off" bind:value={manual} placeholder={paso.tipo === 'medida' ? '2,91' : paso.esp.unidad === 'F' ? '98n' : paso.esp.unidad === 'V' ? '0,62' : '10,02k'} />
            <button type="submit" class="boton pequeno">Anotar</button>
            {#if paso.tipo === 'comprobacion' && (paso.esp.olVale || paso.esp.funcion !== 'capacidad')}<button type="button" class="boton pequeno" onclick={() => heLeido(true)}>Marca OL</button>{/if}
          </form>
          {#if avisoManual}<p class="mr-aviso" role="alert">{avisoManual}</p>{/if}
          {#if hecho}
            <p class={`mr-resultado ${hecho.estado}`} role="status" data-resultado={hecho.estado}>{hecho.estado === 'ok' ? '✓ ' : hecho.estado === 'mal' ? '✗ ' : ''}{@html hecho.texto}</p>
            {#if hecho.estado === 'mal' && paso.tipo === 'comprobacion'}<p class="mr-arreglo" data-arreglo>{paso.def.siFalla}</p>{/if}
          {/if}
        {/if}

        <nav class="mr-nav">
          <button type="button" class="boton" onclick={anterior} disabled={i === 0}>← Anterior</button>
          {#if paso.tipo === 'fin'}
            <a class="boton primario" href={`#/instrumentos/practica/${n}`}>Ir al banco</a>
            <button type="button" class="boton" onclick={reiniciar}>Empezar de nuevo</button>
            {#if Object.keys(hechos).length}
              <button type="button" class="boton" onclick={() => void alCuaderno()} data-anotar-montaje>Anotar en el cuaderno</button>
            {/if}
          {:else if paso.tipo === 'comprobacion' || paso.tipo === 'medida'}
            <button type="button" class={`boton ${hecho?.estado === 'ok' ? 'primario' : ''}`} onclick={siguiente} data-siguiente>{hecho?.estado === 'ok' ? 'Siguiente →' : 'Seguir sin comprobar →'}</button>
          {:else}
            <button type="button" class="boton primario" onclick={siguiente} data-hecho>{paso.tipo === 'inicio' || paso.tipo === 'banco' ? 'Empezar →' : 'Hecho'}</button>
          {/if}
        </nav>
        {#if anotado}<p class="mr-anotado" role="status">{anotado} <a href="#/instrumentos/cuaderno">Abrir el cuaderno</a></p>{/if}
      </div>
    </div>
  </section>
{/if}

<style>
  .montaje-real {
    max-width: 1500px;
    margin: 0 auto;
    padding: 12px var(--e21-margen) 32px;
    font-family: var(--sans);
    color: var(--tinta);
  }
  .mr-cab {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 14px;
    margin-bottom: 10px;
  }
  .mr-cuenta {
    color: var(--tinta-suave);
    font-size: 13.5px;
    font-weight: 600;
  }
  .mr-barra {
    flex: 1 1 160px;
    height: 6px;
    border-radius: 3px;
    background: var(--linea);
    overflow: hidden;
  }
  .mr-barra span {
    display: block;
    height: 100%;
    background: var(--ambar-relleno, var(--acento));
  }
  .mr-cuerpo {
    display: grid;
    grid-template-columns: minmax(240px, 400px) minmax(0, 1fr);
    grid-template-areas: 'placa titulo' 'placa texto';
    grid-template-rows: auto 1fr;
    column-gap: 18px;
    align-items: start;
  }
  .mr-titulo {
    grid-area: titulo;
  }
  .mr-texto {
    grid-area: texto;
  }
  .mr-placa {
    grid-area: placa;
    margin: 0;
    position: sticky;
    top: 8px;
    display: grid;
    gap: 6px;
    justify-items: center;
  }
  .mr-placa svg {
    width: 100%;
    max-height: 78vh;
  }
  .mr-placa :global(.mv-luz) {
    animation: mr-luz 1.1s ease-in-out infinite;
  }
  @keyframes mr-luz {
    50% {
      opacity: 0.35;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .mr-placa :global(.mv-luz) {
      animation: none;
    }
  }
  h2 {
    margin: 0 0 6px;
    color: var(--titulos);
    font-size: 21px;
    line-height: 1.25;
  }
  h3 {
    margin: 14px 0 6px;
    color: var(--titulos);
    font-size: 16px;
  }
  .mr-ahora {
    margin: 0 0 10px;
    font-size: 17px;
    font-weight: 600;
    line-height: 1.4;
  }
  .mr-porque,
  .mr-nota,
  .mr-espera {
    margin: 8px 0;
    color: var(--tinta-suave);
    font-size: 15px;
    line-height: 1.45;
  }
  .mr-material {
    margin: 0;
    padding-left: 20px;
    line-height: 1.5;
  }
  .mr-aviso {
    margin: 8px 0;
    padding: 8px 10px;
    border-left: 4px solid var(--c-precaucion);
    background: color-mix(in srgb, var(--c-precaucion) 9%, var(--superficie));
    font-size: 14.5px;
  }
  .mr-medidor {
    margin: 8px 0;
    padding: 8px 10px;
    border: 1px solid var(--linea);
    border-radius: 10px;
    background: var(--superficie);
    font-size: 15px;
  }
  .mr-medidor p {
    margin: 0 0 6px;
  }
  .mr-sin {
    color: var(--tinta-suave);
  }
  .mr-mano {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin: 10px 0 4px;
  }
  .mr-mano label {
    font-weight: 600;
  }
  .mr-mano input {
    width: 9em;
    min-height: 44px;
    padding: 0 10px;
    border: 1px solid var(--linea);
    border-radius: 8px;
    background: var(--fondo);
    color: var(--tinta);
    font: inherit;
  }
  .mr-resultado {
    margin: 8px 0;
    padding: 8px 10px;
    border-radius: 10px;
    font-size: 15px;
    line-height: 1.4;
  }
  .mr-resultado.ok {
    border: 1px solid color-mix(in srgb, var(--c-ejemplo) 45%, transparent);
    background: color-mix(in srgb, var(--c-ejemplo) 10%, var(--superficie));
  }
  .mr-resultado.mal {
    border: 1px solid color-mix(in srgb, var(--c-precaucion) 45%, transparent);
    background: color-mix(in srgb, var(--c-precaucion) 9%, var(--superficie));
  }
  .mr-resultado.sin {
    border: 1px solid var(--linea);
  }
  .mr-arreglo {
    margin: 4px 0 8px;
    font-size: 15px;
    font-weight: 600;
  }
  .mr-nav {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 16px;
  }
  .mr-nav .boton,
  .mr-texto > .boton {
    min-height: 48px;
  }
  .mr-nada {
    padding: 40px 16px;
    text-align: center;
  }
  @media (max-width: 720px) {
    /* the phone: what to do first, then the board, then the checks and the buttons */
    .mr-cuerpo {
      grid-template-columns: minmax(0, 1fr);
      grid-template-areas: 'titulo' 'placa' 'texto';
      grid-template-rows: auto;
    }
    .mr-placa {
      position: static;
    }
    .mr-placa svg {
      max-height: 50vh;
    }
    .mr-ahora {
      font-size: 16px;
    }
  }
</style>
