<script lang="ts">
  // 3.0 (owner, 3-dic-2026, point 2): «Del esquema a la medida» (#/banco/circuito…, lib/medida30/fuente.ts), one guided
  // flow: the circuit (the schematic editor's, or a practice's of chapter 21) → its simulation over the tolerance band
  // (the app's ngspice, lib/medida30/simulacion.ts) → its assembly on the virtual breadboard and on the reader's own
  // (the 2.3 guides for a practice; the virtual guide's plan for a drawing) → its measurement with the real bench (a
  // recipe of the chosen points, lib/medida30/receta.ts, run by app30a's executor with the instruments the reader
  // chose) → the simulated and the measured laid over each other with the band, the difference and nothing more
  // (lib/medida30/superponer.ts) → the bench notebook, whose paired measurements the bench profile learns from.
  import { onMount, untrack } from 'svelte';
  import { ruta } from '../../lib/ruta.svelte';
  import { abrirProtoboard } from '../../lib/protoboard.svelte';
  import { cargarEleccion, eleccionActual } from '../../lib/banco30/eleccion.svelte';
  import { planificar } from '../../lib/banco30/plan';
  import type { ResultadoReceta } from '../../lib/banco30/tipos';
  import { simularTexto, SimulacionCancelada } from '../../simulador/cliente.svelte';
  import { anotar } from '../../lib/cuaderno/cuaderno.svelte';
  import { cargarCircuitos, listaCircuitos, leerBorrador } from '../editor/circuitos.svelte';
  import { MONTAJES } from '../protoboard/montajes';
  import { circuitoDeRuta, type CircuitoCargado } from '../../lib/medida30/fuente';
  import { textoTolerancias } from '../../lib/medida30/circuito';
  import { conNumerosImpresos } from '../../lib/datos';
  import { NO_SE_OFRECE, leerFrecuencias, puntoDeClave, puntosPosibles, serie125, frecuenciasValidas, type PuntoMedida } from '../../lib/medida30/puntos';
  import { recetaDeCircuito, nodosDePlaca } from '../../lib/medida30/receta';
  import { necesita, simularCircuito, type SimulacionCircuito } from '../../lib/medida30/simulacion';
  import { alimentacionMedida, compararCircuito, textoPosicion, textosFila, type Comparacion } from '../../lib/medida30/superponer';
  import { entradaCircuito } from '../../lib/medida30/cuaderno';
  import { formatoSI } from '../grafica/formato';
  import { textoBanda } from '../../lib/banda-real/banda';
  import GraficaXY from '../banco24/GraficaXY.svelte';
  import TablaDatos from '../banco24/TablaDatos.svelte';
  import MedirCircuito from './MedirCircuito.svelte';
  import MontajeEsquema from './MontajeEsquema.svelte';

  // ---------------------------------------------------------------- 1. the circuit

  // 3.0 (point 6): inside the frame of a practice (componentes/practica30/MarcoPractica.svelte), which has the page's h1
  let { enMarco = false }: { enMarco?: boolean } = $props();
  let cargado = $state.raw<CircuitoCargado>(null);
  let cargando = $state(true);
  let circuitosEditor = $state.raw<{ id: string; nombre: string }[]>([]);
  let hayBorrador = $state(false);

  onMount(() => {
    void cargarEleccion().catch(() => undefined);
    void cargarCircuitos()
      .then(() => (circuitosEditor = listaCircuitos().map((c) => ({ id: c.id, nombre: c.nombre }))))
      .catch(() => undefined);
    hayBorrador = !!leerBorrador()?.componentes.length;
  });

  let vista = '';
  $effect(() => {
    const a = ruta.ancla;
    if (a === vista) return;
    vista = a;
    untrack(() => {
      cargando = true;
      reiniciar();
      void circuitoDeRuta(a)
        .then((c) => (cargado = c))
        .catch((e: unknown) => (cargado = { error: e instanceof Error ? e.message : String(e) }))
        .finally(() => (cargando = false));
    });
  });

  const c = $derived(cargado && 'circuito' in cargado ? cargado.circuito : null);
  const doc = $derived(cargado && 'circuito' in cargado ? cargado.doc : null);
  const practica = $derived(c?.origen.tipo === 'practica' ? c.origen.n : null);

  // ---------------------------------------------------------------- 2. points and simulation

  const eleccion = $derived(eleccionActual());
  const placa = $derived(c ? nodosDePlaca(c) : null);
  const posibles = $derived.by(() => {
    if (!c) return [];
    return puntosPosibles(c, eleccion).map((p) =>
      p.disponible && placa && p.punto.tipo !== 'idc' && !placa.has(p.punto.nodo.toLowerCase())
        ? { ...p, disponible: false, motivo: 'Es un nudo del modelo del circuito (la resistencia del cobre de una bobina, la interna de una fuente…), no un punto de su placa.' }
        : p,
    );
  });
  let elegidos = $state<string[]>([]);
  let textoFrecuencias = $state('');
  let lecturas = $state(3);
  let ambos = $state(false);

  function reiniciar() {
    elegidos = [];
    textoFrecuencias = '';
    simulacion = null;
    errorSim = '';
    resultado = null;
    comparacion = null;
    guardado = '';
  }

  // (the first time a circuit is on screen: its first available AC point, else its first DC point, chosen)
  $effect(() => {
    const p = posibles;
    if (!c || elegidos.length || !p.length) return;
    untrack(() => {
      const ac = p.find((x) => x.disponible && x.punto.tipo === 'vac');
      const dc = p.find((x) => x.disponible && x.punto.tipo === 'vdc');
      const primero = ac ?? dc;
      if (primero) elegidos = [primero.clave];
      if (!textoFrecuencias) textoFrecuencias = serie125(20, 20_000).join('; ');
    });
  });

  const puntos = $derived(elegidos.map(puntoDeClave).filter((p): p is PuntoMedida => !!p));
  const conAlterna = $derived(puntos.some((p) => p.tipo === 'vac'));
  const frecuencias = $derived(frecuenciasValidas(leerFrecuencias(textoFrecuencias)));
  const receta = $derived(c ? recetaDeCircuito(c, puntos, eleccion, { frecuencias: frecuencias.validas, lecturas, ambos: ambos && eleccion.fnirsi && eleccion.brymen }) : null);
  const plan = $derived(receta ? planificar(receta.figura, eleccion) : null);

  function alternar(k: string, si: boolean) {
    elegidos = si ? [...new Set([...elegidos, k])] : elegidos.filter((x) => x !== k);
    simulacion = null;
    resultado = null;
    comparacion = null;
  }

  let simulacion = $state.raw<{ clave: string; sim: SimulacionCircuito; fmin: number; fmax: number } | null>(null);
  let simulando = $state(false);
  let avance = $state({ hechas: 0, total: 0 });
  let errorSim = $state('');

  /** One run of the app's simulator; tried again when another run replaces it (the editor's, the board's). */
  async function simular(texto: string) {
    for (let intento = 0; ; intento++) {
      try {
        return await simularTexto(texto);
      } catch (e) {
        if (!(e instanceof SimulacionCancelada) || intento >= 5) throw e;
        await new Promise((r) => setTimeout(r, 600));
      }
    }
  }

  const rango = (fs: readonly number[]) => ({ fmin: Math.max(1, Math.min(...fs, 20) / 2), fmax: Math.max(...fs, 20_000) * 2 });
  const claveSim = $derived(`${elegidos.join(',')}|${frecuencias.validas.join(',')}`);

  async function simularAhora() {
    if (!c) return;
    simulando = true;
    errorSim = '';
    try {
      const { fmin, fmax } = rango(frecuencias.validas.length ? frecuencias.validas : [20, 20_000]);
      const sim = await simularCircuito(c, puntos, simular, { fmin, fmax, alAvanzar: (h, t) => (avance = { hechas: h, total: t }) });
      simulacion = { clave: claveSim, sim, fmin, fmax };
      if (sim.errores.length) errorSim = `El simulador ha dado errores: ${sim.errores.join(' ')}`;
    } catch (e) {
      errorSim = e instanceof Error ? e.message : String(e);
    } finally {
      simulando = false;
    }
  }

  const graficasSim = $derived.by(() => {
    const s = simulacion?.sim.ac;
    if (!s) return [];
    return puntos
      .filter((p): p is { tipo: 'vac'; nodo: string } => p.tipo === 'vac')
      .map((p) => {
        const b = s.nodos[p.nodo.toLowerCase()];
        if (!b) return null;
        const xy = (y: number[]) => s.f.map((f, k) => [f, y[k]!] as [number, number]);
        return {
          nodo: p.nodo,
          series: [
            { nombre: 'Banda (borde inferior)', puntos: xy(b.min), color: 1, linea: true },
            { nombre: 'Banda (borde superior)', puntos: xy(b.max), color: 1, linea: true },
            { nombre: 'Nominal', puntos: xy(b.nominal), color: 0, linea: true },
          ],
        };
      })
      .filter((x) => !!x);
  });

  const filasDcSim = $derived.by(() => {
    const d = simulacion?.sim.dc;
    if (!d || !c) return [];
    return puntos
      .filter((p) => p.tipo !== 'vac')
      .map((p) => {
        const k = p.tipo === 'idc' ? `i:${p.pieza}` : `v:${p.nodo.toLowerCase()}`;
        const u = p.tipo === 'idc' ? 'A' : 'V';
        const b = d[k];
        return { celdas: [p.tipo === 'idc' ? `Corriente por ${p.pieza}` : `Nudo «${p.nodo}»`, b ? formatoSI(b.nominal, u, 4) : '—', b ? textoBanda(b, u) : '—'] };
      });
  });

  // ---------------------------------------------------------------- 4 and 5. measuring, laying over, the notebook

  let resultado = $state.raw<ResultadoReceta | null>(null);
  let comparacion = $state.raw<Comparacion | null>(null);
  let comparando = $state(false);
  let errorComparar = $state('');
  let guardado = $state('');
  let guardando = $state(false);

  async function alResultado(r: ResultadoReceta | null) {
    resultado = r;
    comparacion = null;
    guardado = '';
    errorComparar = '';
    if (!r || !c || !receta || r.fase === 'no-realizable') return;
    comparando = true;
    try {
      const n = necesita(puntos);
      let ac: SimulacionCircuito | null = null;
      if (n.ac) {
        // (the simulation must cover the frequencies the generator really gave)
        const xs = r.frecuencias.map((f) => f.real ?? f.pedida);
        const quiere = rango(xs.length ? xs : frecuencias.validas);
        if (simulacion && simulacion.sim.ac && simulacion.fmin <= quiere.fmin && simulacion.fmax >= quiere.fmax) ac = simulacion.sim;
        else ac = await simularCircuito(c, puntos, simular, { ...quiere, dc: false, ac: true });
      }
      const dc = n.dc ? await simularCircuito(c, puntos, simular, { alimentacion: alimentacionMedida(receta, r), dc: true, ac: false }) : null;
      comparacion = compararCircuito(c, receta, r, { dc, ac });
    } catch (e) {
      errorComparar = e instanceof Error ? e.message : String(e);
    } finally {
      comparando = false;
    }
  }

  async function alCuaderno() {
    if (!c || !receta || !resultado || !comparacion) return;
    guardando = true;
    try {
      const e = entradaCircuito(c, puntos, receta, resultado, comparacion);
      await anotar(e);
      const n = e.medidas?.length ?? 0;
      guardado = resultado.identidad.simulado
        ? 'Guardado en el cuaderno de banco. Es el banco simulado de las pruebas: el perfil del banco no aprende de él.'
        : n
          ? `Guardado en el cuaderno de banco. El perfil del banco aprende de sus ${n} ${n === 1 ? 'medida emparejada' : 'medidas emparejadas'} (el FNIRSI frente al Brymen en el mismo punto).`
          : 'Guardado en el cuaderno de banco. No hay medidas del FNIRSI y del Brymen en el mismo punto: el perfil del banco no cambia.';
    } catch (e) {
      guardado = `No se ha podido guardar: ${e instanceof Error ? e.message : String(e)}`;
    } finally {
      guardando = false;
    }
  }

  const tablaComparacion = $derived(
    comparacion
      ? comparacion.filas.map((f) => {
          const t = textosFila(f);
          return { celdas: [f.nombre, f.instrumento === 'brymen' ? 'Brymen' : 'FNIRSI', t.x, t.medido, t.simulado, t.banda, t.diferencia, textoPosicion(f.posicion)] };
        })
      : [],
  );
  const usa = $derived(eleccion.fnirsi && eleccion.brymen ? 'el FNIRSI y el Brymen' : eleccion.fnirsi ? 'solo el FNIRSI' : eleccion.brymen ? 'solo el Brymen' : 'ningún aparato');
  /** 3.0 (point 6): the circuit on the virtual bench (the simulated Brymen and FNIRSI, its drawing made automatically). */
  async function bancoVirtual() {
    if (!c) return;
    const { medirCircuitoEditor } = await import('../instrumentos/editor.ts');
    medirCircuitoEditor({ texto: c.texto, titulo: c.titulo, plano: null, volver: location.hash });
  }
</script>

<svelte:head><title>Del esquema a la medida · Medir · Electrónica Práctica Avanzada</title></svelte:head>

<div class="secciones21 circuito30" data-circuito-medida={c ? (c.origen.tipo === 'practica' ? `practica-${c.origen.n}` : 'editor') : 'elegir'}>
  {#if !enMarco}
    <nav class="miga" aria-label="Ruta"><a href="#/banco/ordenes">Medidas</a> › {#if c}<a href="#/banco/circuito">Del esquema a la medida</a> › <span>{c.titulo}</span>{:else}<span>Del esquema a la medida</span>{/if}</nav>
  {/if}
  <header class="cabeza21">
    {#if enMarco}<h2 class="subtitulo21">Del esquema a la medida</h2>{:else}<h1 class="titulo21">Del esquema a la medida</h1>{/if}
    <p class="nota21">
      Un circuito, su simulación con la banda de las tolerancias, su montaje y su medida con su banco ({usa}; se cambia con el botón del banco), lo
      simulado y lo medido superpuestos y el resultado en el cuaderno de banco.
    </p>
  </header>

  {#if cargando}
    <p class="nota21" aria-live="polite">Leyendo el circuito…</p>
  {:else if cargado && 'error' in cargado}
    <p class="aviso" role="alert" data-error-circuito>{cargado.error}</p>
    <p class="nota21"><a href="#/banco/circuito">Elegir otro circuito</a></p>
  {:else if !c}
    <section class="seccion21" aria-labelledby="ci-elegir">
      <h2 class="subtitulo21" id="ci-elegir">1. Elija el circuito</h2>
      <p class="nota21">Desde el editor de esquemas, el botón «Medir con su banco» trae aquí el circuito que esté dibujando.</p>
      <h3 class="etiqueta21">Del editor de esquemas</h3>
      <ul class="filas21" data-circuitos-editor>
        {#if hayBorrador}
          <li><a class="fila21" href="#/banco/circuito/editor"><span class="fila21-texto"><span class="fila21-titulo">El circuito que tiene abierto en el editor</span></span><span class="fila21-fin" aria-hidden="true">›</span></a></li>
        {/if}
        {#each circuitosEditor as k (k.id)}
          <li><a class="fila21" href={`#/banco/circuito/editor/${encodeURIComponent(k.id)}`}><span class="fila21-texto"><span class="fila21-titulo">{k.nombre}</span><span class="fila21-sub">Mis circuitos</span></span><span class="fila21-fin" aria-hidden="true">›</span></a></li>
        {/each}
        {#if !hayBorrador && !circuitosEditor.length}<li class="nota21">Todavía no tiene circuitos en el <a href="#/editor">editor</a>.</li>{/if}
      </ul>
      <h3 class="etiqueta21">Las prácticas del libro</h3>
      <ul class="filas21" data-circuitos-practicas>
        {#each MONTAJES as m (m.n)}
          <li>
            <a class="fila21" href={`#/banco/circuito/practica/${m.n}`} data-circuito-practica={m.n}>
              <span class="fila21-texto"><span class="fila21-titulo">Práctica {m.n}: {m.titulo}</span></span>
              <span class="fila21-fin" aria-hidden="true">›</span>
            </a>
          </li>
        {/each}
      </ul>
    </section>
  {:else}
    <section class="seccion21" aria-labelledby="ci-circuito">
      <h2 class="subtitulo21" id="ci-circuito">1. El circuito</h2>
      <p>
        <strong>{c.titulo}</strong>
        {#if c.origen.tipo === 'editor'} · del editor de esquemas (<a href={c.origen.id ? `#/editor/${c.origen.id}` : '#/editor'}>abrirlo</a>){:else} · el circuito del banco de la práctica {c.origen.n}{/if}
      </p>
      {#if c.origen.tipo === 'editor'}
        <!-- 3.0 (point 6): the same circuit with the simulated instruments, before the real ones -->
        <p class="nota21"><button type="button" class="boton pequeno" onclick={() => void bancoVirtual()} data-banco-virtual-circuito>Probarlo en el banco virtual</button></p>
      {/if}
      <p class="nota21" data-tolerancias>{textoTolerancias(c)}</p>
      {#each c.notas as n, k (k)}<p class="nota21">{n}</p>{/each}
      <details class="plegable21">
        <summary>La netlist</summary>
        <pre class="netlist" data-netlist-circuito>{c.texto}</pre>
      </details>
    </section>

    <section class="seccion21" aria-labelledby="ci-sim">
      <h2 class="subtitulo21" id="ci-sim">2. Qué medir y la simulación</h2>
      <fieldset class="puntos" data-puntos-circuito>
        <legend>Puntos de medida (todos respecto a masa)</legend>
        {#each posibles.filter((p) => p.disponible) as p (p.clave)}
          <label><input type="checkbox" checked={elegidos.includes(p.clave)} onchange={(e) => alternar(p.clave, e.currentTarget.checked)} data-punto={p.clave} /> {p.nombre}</label>
        {/each}
        {#if !posibles.some((p) => p.disponible)}<p class="aviso" data-sin-puntos>Este circuito no tiene ningún punto que este flujo sepa medir con su banco.</p>{/if}
      </fieldset>
      {#if conAlterna}
        <label class="campo">
          Frecuencias del barrido (Hz, separadas por espacios o punto y coma; de 1 a 50 000)
          <input type="text" bind:value={textoFrecuencias} oninput={() => (simulacion = null)} data-frecuencias-circuito />
        </label>
        {#if frecuencias.fuera.length}<p class="aviso">Fuera de lo que admite el generador por USB (1 a 50 000 Hz): {frecuencias.fuera.join(', ')} Hz.</p>{/if}
      {/if}
      <label class="campo corto">Lecturas estables por punto <input type="number" min="1" max="20" bind:value={lecturas} data-lecturas-circuito /></label>
      {#if eleccion.fnirsi && eleccion.brymen}
        <label><input type="checkbox" bind:checked={ambos} data-ambos-circuito /> Medir cada punto con los dos aparatos a la vez (el perfil de su banco aprende de esas parejas)</label>
      {/if}
      <details class="plegable21" data-declarados>
        <summary>Lo que no se mide, y por qué</summary>
        <ul class="cambios">
          {#each posibles.filter((p) => !p.disponible) as p (p.clave)}<li data-declarado={p.clave}>{p.nombre}: {p.motivo}</li>{/each}
          {#each NO_SE_OFRECE as t, k (k)}<li>{conNumerosImpresos(t)}</li>{/each}
        </ul>
      </details>
      <button type="button" class="boton primario" disabled={simulando || !puntos.length} onclick={() => void simularAhora()} data-simular-circuito>
        {simulando ? `Simulando… (${avance.hechas} de ${avance.total})` : 'Simular con la banda de las tolerancias'}
      </button>
      {#if errorSim}<p class="aviso" role="alert">{errorSim}</p>{/if}
      {#if simulacion && simulacion.clave === claveSim}
        <div data-simulacion-lista>
          <p class="nota21">
            {simulacion.sim.corridas} corridas del simulador por análisis: los valores nominales y cada combinación de las tolerancias (la banda de la 2.3).
          </p>
          {#if filasDcSim.length}
            <TablaDatos
              id="sim-dc"
              titulo={`Continua con la fuente a lo que dice el circuito (${Object.entries(simulacion.sim.alimentacion).map(([k, v]) => `${k} = ${formatoSI(v.v, 'V', 4)}`).join(', ') || 'sin fuente'}); tras medirla se rehace con su valor`}
              columnas={['Punto', 'Simulado (nominal)', 'Banda de las tolerancias']}
              filas={filasDcSim}
            />
          {/if}
          {#each graficasSim as g (g.nodo)}
            <GraficaXY
              series={g.series}
              etiqueta={`Nudo «${g.nodo}»: ganancia simulada frente a la frecuencia, con su banda`}
              ejeX={{ titulo: 'Frecuencia (Hz)', log: true }}
              ejeY={{ titulo: `|V(${g.nodo})| / |V(entrada)|` }}
            />
          {/each}
        </div>
      {/if}
    </section>

    <section class="seccion21" aria-labelledby="ci-montar">
      <h2 class="subtitulo21" id="ci-montar">3. El montaje</h2>
      {#if practica !== null}
        <ul class="filas21">
          <li><a class="fila21" href={`#/protoboard/practica/${practica}`} data-montar-virtual><span class="fila21-texto"><span class="fila21-titulo">En la protoboard virtual</span><span class="fila21-sub">«Monta este circuito», con el plan de la práctica sobre su placa ELEGOO.</span></span><span class="fila21-fin" aria-hidden="true">›</span></a></li>
          <li><a class="fila21" href={`#/instrumentos/montaje/${practica}`} data-montar-real><span class="fila21-texto"><span class="fila21-titulo">En su protoboard</span><span class="fila21-sub">Paso a paso, con las comprobaciones con el multímetro antes de alimentar.</span></span><span class="fila21-fin" aria-hidden="true">›</span></a></li>
        </ul>
      {:else if doc}
        <button type="button" class="boton" onclick={() => abrirProtoboard({ tipo: 'documento', doc: JSON.parse(JSON.stringify(doc)), titulo: c.titulo })} data-montar-virtual>
          Montarlo en la protoboard virtual
        </button>
        <details class="plegable21" data-montar-real>
          <summary>Montarlo en su protoboard, paso a paso</summary>
          <MontajeEsquema {doc} />
        </details>
      {/if}
    </section>

    <section class="seccion21" aria-labelledby="ci-medir">
      <h2 class="subtitulo21" id="ci-medir">4. La medida con su banco</h2>
      <!-- (3.0, point 6: the instruments' state is the bench strip under the header) -->
      {#if receta}
        {#if receta.avisos.length}<ul class="cambios" data-avisos-receta>{#each receta.avisos as a, k (k)}<li>{a}</li>{/each}</ul>{/if}
        {#if plan && !plan.realizable}
          <p class="aviso" data-no-realizable-circuito>{plan.motivo}</p>
        {:else if plan}
          {#if plan.cambios.length}<ul class="cambios" data-cambios-circuito>{#each plan.cambios as x, k (k)}<li>{x}</li>{/each}</ul>{/if}
          <p class="nota21">
            La aplicación solo escribe en el FNIRSI la tabla del generador (un seno) y su frecuencia; la amplitud y su fuente de alimentación las pone usted. La guarda de los
            medidores se aplica antes de cada lectura.
          </p>
          {#key `${elegidos.join(',')}|${frecuencias.validas.join(',')}|${lecturas}|${ambos}|${eleccion.fnirsi}${eleccion.brymen}`}
            <MedirCircuito figura={receta.figura} {eleccion} total={plan.total} alResultado={(r) => void alResultado(r)} />
          {/key}
        {/if}
      {/if}
    </section>

    {#if resultado && resultado.fase !== 'no-realizable'}
      <section class="seccion21" aria-labelledby="ci-comparar" data-comparacion-circuito={comparacion ? 'lista' : comparando ? 'calculando' : 'no'}>
        <h2 class="subtitulo21" id="ci-comparar">5. Lo simulado y lo medido</h2>
        {#if comparando}<p class="nota21" aria-live="polite">Simulando a las frecuencias reales y con la fuente medida…</p>{/if}
        {#if errorComparar}<p class="aviso" role="alert">{errorComparar}</p>{/if}
        {#if comparacion}
          <p class="nota21">
            La banda es lo que puede dar el circuito con sus piezas dentro de su tolerancia; no cuenta lo que pueden equivocarse los aparatos. La aplicación solo dice si cada
            lectura cae dentro o fuera de ella, y la diferencia con el valor nominal.
          </p>
          {#if comparacion.avisos.length}<ul class="cambios">{#each comparacion.avisos as a, k (k)}<li>{a}</li>{/each}</ul>{/if}
          {#each comparacion.graficas as g (g.nodo)}
            <GraficaXY series={g.series} etiqueta={g.titulo} ejeX={{ titulo: 'Frecuencia real del generador (Hz)', log: true }} ejeY={{ titulo: 'Tensión alterna eficaz (V)' }} />
          {/each}
          <TablaDatos
            id="comparacion-circuito"
            titulo="Cada lectura frente a la simulación"
            columnas={['Medida', 'Aparato', 'Frecuencia', 'Medido', 'Simulado (nominal)', 'Banda de las tolerancias', 'Diferencia (medido − simulado)', 'Respecto a la banda']}
            filas={tablaComparacion}
          />
          <ul class="lineas" data-lineas-circuito>
            {#each comparacion.filas.filter((f) => f.banda) as f, k (k)}<li>{f.x !== null ? `${f.nombre}, ${textosFila(f).x}: ` : `${f.nombre}: `}{f.linea}</li>{/each}
          </ul>
          <div class="acc">
            <button type="button" class="boton" disabled={guardando || !!guardado} onclick={() => void alCuaderno()} data-guardar-circuito>Guardar en el cuaderno</button>
          </div>
          {#if guardado}<p class="nota21" role="status" data-guardado-circuito>{guardado} <a href="#/instrumentos/cuaderno">Abrir el cuaderno</a></p>{/if}
        {/if}
      </section>
    {/if}
  {/if}
</div>

<style>
  .netlist {
    font-size: 13px;
    overflow-x: auto;
    background: var(--fondo-suave, transparent);
    padding: 6px 8px;
    white-space: pre;
  }
  .puntos {
    display: grid;
    gap: 6px;
    border: 1px solid var(--borde, currentColor);
    border-radius: 6px;
    padding: 8px 10px;
    margin: 0 0 8px;
  }
  .campo {
    display: grid;
    gap: 4px;
    margin: 6px 0;
    font-size: 14px;
  }
  .campo input {
    max-width: 100%;
    box-sizing: border-box;
  }
  .campo.corto input {
    max-width: 6em;
  }
  .aviso {
    color: var(--mal);
    font-size: 14px;
    margin: 6px 0;
  }
  .cambios,
  .lineas {
    font-size: 14px;
    color: var(--tinta-suave);
    padding-left: 1.2em;
    margin: 4px 0 8px;
  }
  .acc {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
</style>
