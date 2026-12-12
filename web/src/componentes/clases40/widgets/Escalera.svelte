<script lang="ts">
  // 4.0 (app40b, owner's point 3): «La escalera de modelos» of a class (CONTRATO_CLASES.md §5.3 escalera; the approved
  // mockup «Escalera»): the same quantity row after row — the class's model, ever more real (lib/clases40/widgets/
  // escalera.ts), the app's SPICE simulation of the circuit (sim.ts, the WebAssembly ngspice loaded on demand), and the
  // learner's bench measurement with its uncertainty (MedidaBanco: the 3.0 recipe machinery, the GUM balance). The bar
  // of the step where the jump is stands out; the class's prediction is placed among the rows; «¿La diferencia es
  // real?» weighs the simulation against the bench; «Rompa el último supuesto» moves a value of the model (the signal's
  // amplitude) and simulates again. Two columns when the card is wide, one on a phone (a container query).
  import { onMount } from 'svelte';
  import type { PropsWidget40 } from '../../../lib/clases40/tipos';
  import { anchos, diferenciaReal, filasModelo, salto, situarPrediccion, textoSemiciclos, type DatosEscalera, type FilaEscalera } from '../../../lib/clases40/widgets/escalera';
  import { medidaGuardadaValida, type MedidaGuardada } from '../../../lib/clases40/widgets/banco';
  import type { Transitorio } from '../../../lib/clases40/widgets/sim';
  import { cifrasES } from '../../../lib/clases40/widgets/incertidumbre';
  import { formatoValor } from '../../calculadoras/unidades';
  import { referenciasEscalera, rotuloLegible } from '../../../lib/clases41/referencias';
  import TextoClase from './partes/TextoClase.svelte';
  import Cabecera from './partes/Cabecera.svelte';
  import MedidaBanco from './partes/MedidaBanco.svelte';
  import Curva from './partes/Curva.svelte';

  let { tarjeta, clase, valores, estado, guardar, completar, prediccion, proyectando, revelado, anotarError, anotarMedida }: PropsWidget40 = $props();

  const datos = $derived(tarjeta.datos as Partial<DatosEscalera> | null);
  const completa = $derived(!!datos && Array.isArray(datos.escalones) && !!datos.magnitud);
  const d = $derived(datos as DatosEscalera);
  const guardado = $derived((estado && typeof estado === 'object' ? estado : {}) as { medida?: unknown; completada?: boolean; amplitud?: number; contaba?: boolean });
  const medida = $derived(medidaGuardadaValida(guardado.medida) ? (guardado.medida as MedidaGuardada) : null);

  const unidad = $derived(completa ? d.magnitud.unidad : '');
  const cifras = $derived(completa ? (d.magnitud.cifras ?? 3) : 3);
  const fmt = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : formatoValor(v, unidad, cifras, false));

  // ---------------------------------------------------------------- the simulation row
  let sim = $state<{ estado: 'nada' | 'simulando' | 'hecha' | 'error'; valor: number | null; error: string }>({ estado: 'nada', valor: null, error: '' });

  type Herramientas = { simular: (texto: string) => Promise<import('../../../simulador/motor/simular').Simulacion>; esquemaDe: (n: string) => import('../../../lib/leccion11/esquemas/tipos').DefinicionEsquema | undefined; transitorio: typeof import('../../../lib/clases40/widgets/sim').simularTransitorio; medidaTransitoria: typeof import('../../../lib/clases40/widgets/sim').simularMedidaTransitoria };
  let herramientas: Promise<Herramientas> | null = null;
  function cargarHerramientas(): Promise<Herramientas> {
    herramientas ??= Promise.all([import('../../../simulador/cliente.svelte'), import('../../../lib/leccion11/esquemas/registro'), import('../../../lib/leccion11/esquemas/definiciones'), import('../../../lib/clases40/widgets/sim')]).then(([c, r, , s]) => ({
      simular: (t: string) => c.simularTexto(t),
      esquemaDe: r.esquemaDe,
      transitorio: s.simularTransitorio,
      medidaTransitoria: s.simularMedidaTransitoria,
    }));
    return herramientas;
  }

  async function simular(v: Record<string, number>): Promise<{ t: Transitorio | null; error: string }> {
    if (!d.simulacion) return { t: null, error: '' };
    const h = await cargarHerramientas();
    const def = h.esquemaDe(d.simulacion.esquema.nombre);
    if (!def) return { t: null, error: `La aplicación no tiene el esquema «${d.simulacion.esquema.nombre}».` };
    const r = await h.transitorio(h.simular, def, d.simulacion.esquema, v, d.simulacion.entrada, d.simulacion.salida);
    return { t: r.resultado, error: r.error ?? '' };
  }

  // (4.1, app41-motor4: a transient from t = 0 — an RC, an RL, a step —: one value of one curve, and the curve drawn)
  let curvaTransitorio = $state<{ t: number[]; v: number[] } | null>(null);
  async function simularTransitorioFila(): Promise<void> {
    const tr = d.simulacion!.transitorio!;
    const h = await cargarHerramientas();
    const def = h.esquemaDe(d.simulacion!.esquema.nombre);
    if (!def) {
      sim = { estado: 'error', valor: null, error: `La aplicación no tiene el esquema «${d.simulacion!.esquema.nombre}».` };
      return;
    }
    const r = await h.medidaTransitoria(h.simular, def, d.simulacion!.esquema, valores, tr);
    curvaTransitorio = r.curva ?? null;
    sim = r.valor !== null ? { estado: 'hecha', valor: r.valor, error: '' } : { estado: 'error', valor: null, error: r.error || 'El simulador no ha dado ese valor.' };
  }

  async function simularFila() {
    sim = { estado: 'simulando', valor: null, error: '' };
    try {
      if (d.simulacion?.transitorio) return await simularTransitorioFila();
      const r = await simular(valores);
      sim = r.t ? { estado: 'hecha', valor: r.t.ganancia, error: '' } : { estado: 'error', valor: null, error: r.error || 'El simulador no ha dado la ganancia.' };
    } catch (x) {
      sim = { estado: 'error', valor: null, error: x instanceof Error ? x.message : String(x) };
    }
  }

  onMount(() => {
    if (completa && d.simulacion) void simularFila();
  });

  // ---------------------------------------------------------------- the rows
  const filas = $derived.by((): FilaEscalera[] => {
    if (!completa) return [];
    const r = filasModelo(d, valores);
    if (d.simulacion) r.push({ id: 'simulacion', titulo: d.simulacion.titulo, detalle: d.simulacion.detalle ?? '', origen: 'simulacion', valor: sim.valor, ...(sim.estado === 'error' ? { error: sim.error } : {}) });
    if (d.banco) r.push({ id: 'banco', titulo: d.banco.titulo, detalle: d.banco.detalle ?? '', origen: 'banco', valor: medida?.valor ?? null, U: medida?.U ?? null });
    return r;
  });
  // (the jump is looked for along the models and the simulation: the bench against them is «¿La diferencia es real?»)
  const idxSalto = $derived(salto(filas.map((f) => (f.origen === 'banco' ? { ...f, valor: null } : f)), completa ? d.salto : undefined));
  const largos = $derived(anchos(filas));
  const maximo = $derived(Math.max(0, ...filas.map((f) => (f.valor === null ? 0 : Math.abs(f.valor) + (f.U ?? 0)))));
  /** In projection, the rows are revealed one by one with «Revelar» (the first is always there). */
  const visibles = $derived(proyectando ? Math.max(1, revelado) : filas.length);

  // 4.1: the class's prediction is placed among the rows only when it is in the ladder's own unit (a ladder in seconds
  // under a prediction in metres would show «0,849 s»)
  const unidadPrediccion = $derived(clase.pregunta_inicial.respuesta.tipo === 'numero' ? clase.pregunta_inicial.respuesta.unidad : null);
  const pred = $derived(prediccion?.valor !== undefined && Number.isFinite(prediccion.valor) && unidadPrediccion === unidad ? prediccion.valor : null);
  const situacion = $derived(pred !== null && completa ? situarPrediccion(pred, filas, d) : null);
  const diferencia = $derived(diferenciaReal(sim.valor, medida?.valor ?? null, medida?.U ?? null, unidad));


  // ---------------------------------------------------------------- the bench
  function alMedir(m: MedidaGuardada) {
    guardar({ ...guardado, medida: m, completada: true });
    const resumen = `${d.banco?.titulo ?? 'Su banco'}: ${m.texto}${m.simulado ? ' (banco simulado)' : ''}`;
    completar({ valor: m.valor, incertidumbre: m.U, k: m.k, ...(Number.isFinite(m.resultado.balance.nuEf) ? { nuEf: m.resultado.balance.nuEf } : {}), simulado: m.simulado, unidad: m.unidad, resumen });
    // (4.1, owner's point 7, review finding 2: to the lab notebook with the rows it is set against on the card — each
    // model and the simulation —, each with the verdict of «¿La diferencia es real?»)
    const plano = (s: string) => rotuloLegible(s, (id) => formatoValor(valores[id] ?? NaN, (clase.modelo.valores[id] ?? clase.modelo.calculos[id])?.unidad ?? '', 3, false));
    const referencias = referenciasEscalera(
      filas.map((f) => ({ rotulo: plano(f.titulo), origen: f.origen, valor: f.valor })),
      { valor: m.valor, U: m.U },
      unidad,
      cifras,
    );
    anotarMedida?.({ valor: m.valor, incertidumbre: m.U, k: m.k, simulado: m.simulado, unidad: m.unidad, resumen, referencias });
  }

  $effect(() => {
    // (without a bench row, the ladder is done once every row is there)
    if (!completa || d.banco || guardado.completada) return;
    if (d.simulacion && sim.estado !== 'hecha' && sim.estado !== 'error') return;
    guardar({ ...guardado, completada: true });
    // (seen, not answered: done, no XP)
    completar({ resumen: `${filas.length} escalones` });
  });

  // ---------------------------------------------------------------- «Rompa el último supuesto»
  const rp = $derived(completa ? d.romper : undefined);
  let amplitud = $state<number | null>(null);
  $effect(() => {
    if (amplitud === null && rp) amplitud = typeof guardado.amplitud === 'number' ? guardado.amplitud : (valores[rp.valor] ?? rp.min);
  });
  let rotura = $state<{ estado: 'nada' | 'simulando' | 'hecha' | 'error'; t: Transitorio | null; error: string; para: number | null }>({ estado: 'nada', t: null, error: '', para: null });
  let temporizador: ReturnType<typeof setTimeout> | null = null;

  function moverAmplitud(x: number) {
    amplitud = x;
    if (temporizador) clearTimeout(temporizador);
    temporizador = setTimeout(() => void romper(x), 350);
  }

  async function romper(x: number) {
    if (!rp) return;
    rotura = { ...rotura, estado: 'simulando', para: x };
    try {
      const r = await simular({ ...valores, [rp.valor]: x });
      if (amplitud !== x) return;
      rotura = r.t ? { estado: 'hecha', t: r.t, error: '', para: x } : { estado: 'error', t: null, error: r.error, para: x };
      guardar({ ...guardado, amplitud: x });
      // (moving the control breaks the model, not the learner: the misconception is noted only if he says he held it)
    } catch (e) {
      rotura = { estado: 'error', t: null, error: e instanceof Error ? e.message : String(e), para: x };
    }
  }
  const unidadRomper = $derived(rp ? (clase.modelo.valores[rp.valor]?.unidad ?? '') : '');
  const fraseSemiciclos = $derived(rotura.t && rp ? textoSemiciclos(rp, rotura.t.semiciclos.asimetria) : null);
  const roto = $derived(!!rotura.t && !!rp && rp.umbral !== undefined && Math.abs(rotura.t.semiciclos.asimetria) > rp.umbral);
  /** The learner's answer to «¿Contaba con esto?» once the model broke: «no» is the misconception, in his own words. */
  function contaba(si: boolean) {
    if (guardado.contaba !== undefined) return;
    guardar({ ...guardado, contaba: si });
    if (!si && rp?.error) anotarError(rp.error);
  }
</script>

{#if !completa}
  <p class="nota21" data-escalera-vacia>Esta parte de la clase todavía no tiene su contenido.</p>
{:else}
  <Cabecera {tarjeta} {valores} modelo={clase.modelo} fase="La escalera de modelos" />
  <div class="contenedor">
  <div class="escalera" data-escalera>
    <section class="principal">
      <div role="table" aria-label={`${d.magnitud.rotulo} según el modelo`} class="filas">
        {#each filas as f, i (f.id)}
          {@const oculta = i >= visibles}
          <div role="row" class="fila" class:salto={i === idxSalto && !oculta} data-fila={f.id} data-origen={f.origen} data-salto={i === idxSalto ? '' : undefined}>
            <div role="cell" class="nombre">
              <p class="titulo"><TextoClase texto={f.titulo} {valores} modelo={clase.modelo} /></p>
              {#if f.detalle || i === idxSalto}
                <p class="detalle">
                  {#if f.detalle}<TextoClase texto={f.detalle} {valores} modelo={clase.modelo} />{/if}{#if i === idxSalto && !oculta}{f.detalle ? ' · ' : ''}aquí está el salto{/if}
                </p>
              {/if}
            </div>
            <div role="cell" class="barra" aria-hidden="true">
              {#if !oculta && f.valor !== null}
                <div class="relleno {f.origen}" style:width={`${(100 * largos[i]!).toFixed(1)}%`}></div>
                {#if f.U && maximo > 0}
                  <div class="bigote" style:left={`${(100 * Math.max(0, (Math.abs(f.valor) - f.U) / maximo)).toFixed(1)}%`} style:width={`${(100 * Math.min(1, (2 * f.U) / maximo)).toFixed(1)}%`}></div>
                {/if}
              {/if}
            </div>
            <div role="cell" class="valor" data-valor-fila={f.id}>
              {#if oculta}¿?
              {:else if f.origen === 'simulacion' && sim.estado === 'simulando'}<span class="nota21">simulando…</span>
              {:else if f.error}<span class="nota21">—</span>
              {:else if f.origen === 'banco' && f.valor !== null}{medida?.texto ?? fmt(f.valor)}
              {:else if f.valor !== null}{fmt(f.valor)}
              {:else}<span class="nota21">sin medir</span>{/if}
            </div>
          </div>
          {#if f.error && !oculta}<p class="error nota21">{f.titulo}: {f.error}</p>{/if}
        {/each}
      </div>

      {#if pred !== null && !proyectando}
        <div class="prediccion" data-prediccion-escalera>
          <span>
            Su predicción al empezar la clase: <strong class="mono">{formatoValor(pred, unidad, cifras, true)}</strong>.
            {#if situacion?.entre}
              Queda entre «<TextoClase texto={filas[situacion.entre[0]]?.titulo} {valores} modelo={clase.modelo} />» y «<TextoClase texto={filas[situacion.entre[1]]?.titulo} {valores} modelo={clase.modelo} />».
            {:else if situacion}
              Queda más cerca de «<TextoClase texto={filas[situacion.cercana]?.titulo} {valores} modelo={clase.modelo} />».
            {/if}
            {#if situacion?.comentario}<TextoClase texto={situacion.comentario} {valores} modelo={clase.modelo} />{/if}
          </span>
        </div>
      {/if}
      <p class="nota21 origenes">
        Escalones del modelo: cálculo con los valores de la clase.{d.simulacion ? ' Simulación: el simulador de la aplicación con el mismo circuito.' : ''}{d.banco ? ' Su banco: lo que mida, con su incertidumbre.' : ''}
      </p>
    </section>

    <aside class="lado" aria-label="Interpretar la escalera">
      {#if d.banco}
        <div class="caja" data-banco-escalera>
          <h2 class="caja-titulo">Su banco</h2>
          {#if !proyectando}
            <MedidaBanco medida={d.banco.medida} {valores} {unidad} guardada={medida} {alMedir} />
          {:else if medida}
            <p class="mono">{medida.texto}</p>
          {:else}
            <p class="nota21">Sin medir todavía.</p>
          {/if}
        </div>
      {/if}
      {#if d.simulacion && d.banco}
        <div class="caja" data-diferencia-real>
          <h2 class="caja-titulo">¿La diferencia es real?</h2>
          {#if diferencia}
            <p class="nota21">{diferencia.texto}</p>
            <p class="veredicto" class:cabe={diferencia.veredicto === 'cabe'} class:real={diferencia.veredicto === 'real'} data-veredicto={diferencia.veredicto}>
              {diferencia.veredicto === 'cabe' ? 'Cabe en la incertidumbre: no hay nada que explicar.' : diferencia.veredicto === 'real' ? 'No cabe: la diferencia es real.' : 'Sin incertidumbre no se puede decir.'}
            </p>
            {#if medida?.resultado.balance.dominante}
              <p class="nota21">Lo que más pesa en la incertidumbre: «{medida.resultado.balance.dominante.termino.que}».</p>
            {/if}
          {:else}
            <p class="nota21">Cuando tenga la simulación y su medida, aquí se ve si la diferencia cabe en la incertidumbre de su banco.</p>
          {/if}
        </div>
      {/if}
      {#if d.simulacion?.transitorio && curvaTransitorio && filas.findIndex((f) => f.origen === 'simulacion') < visibles}
        <div class="caja" data-curva-transitorio>
          <h2 class="caja-titulo">La curva simulada</h2>
          <Curva t={curvaTransitorio.t} v={curvaTransitorio.v} etiqueta="Simulación desde t = 0" />
        </div>
      {/if}
      {#if rp && d.simulacion && !d.simulacion.transitorio}
        <div class="caja" data-romper>
          <h2 class="caja-titulo"><TextoClase texto={rp.titulo} {valores} modelo={clase.modelo} /></h2>
          <p class="nota21"><TextoClase texto={rp.texto} {valores} modelo={clase.modelo} /></p>
          {#if !proyectando}
            <label class="rotulo" for={`romper-${tarjeta.id}`}><TextoClase texto={rp.rotulo} {valores} modelo={clase.modelo} />: {amplitud !== null ? formatoValor(amplitud, unidadRomper, 3, true) : '—'}</label>
            <input
              id={`romper-${tarjeta.id}`}
              type="range"
              min={rp.min}
              max={rp.max}
              step={rp.paso}
              value={amplitud ?? rp.min}
              aria-valuetext={amplitud !== null ? formatoValor(amplitud, unidadRomper, 3, true) : ''}
              oninput={(e) => moverAmplitud(Number((e.currentTarget as HTMLInputElement).value))}
              data-romper-mando
            />
          {/if}
          {#if rotura.estado === 'simulando'}
            <p class="nota21" role="status">Simulando…</p>
          {:else if rotura.estado === 'error'}
            <p class="nota21" role="status">{rotura.error}</p>
          {:else if rotura.t}
            <div role="status" data-romper-resultado>
              <p class="mono">Ganancia de la fundamental: {fmt(rotura.t.ganancia)} · distorsión {cifrasES(100 * rotura.t.thd, 2)} %</p>
              <p class="nota21">
                Semiciclo positivo {formatoValor(rotura.t.semiciclos.positivo, 'V', 3, false)}, negativo {formatoValor(rotura.t.semiciclos.negativo, 'V', 3, false)} ({cifrasES(100 * Math.abs(rotura.t.semiciclos.asimetria), 2)} % de diferencia).
              </p>
              {#if fraseSemiciclos}<p class="frase" data-frase-semiciclos><TextoClase texto={fraseSemiciclos} {valores} modelo={clase.modelo} /></p>{/if}
              {#if roto && rp?.error && !proyectando}
                {#if guardado.contaba === undefined}
                  <div class="contaba" data-contaba>
                    <p class="nota21">¿Contaba usted con que la ganancia cambiara con la amplitud?</p>
                    <button type="button" class="boton pequeno" onclick={() => contaba(true)} data-contaba-si>Sí, contaba con ello</button>
                    <button type="button" class="boton pequeno" onclick={() => contaba(false)} data-contaba-no>No: creía que no dependía de la amplitud</button>
                  </div>
                {:else}
                  <p class="nota21" data-contaba-respuesta>{guardado.contaba ? 'Bien: ningún modelo vale fuera de sus supuestos, y usted contaba con ello.' : 'Queda anotado entre sus errores que vigilar: este bloque le enseña por qué ocurre.'}</p>
                {/if}
              {/if}
              <Curva t={rotura.t.curva.t} v={rotura.t.curva.v} etiqueta="Salida simulada, dos periodos" />
            </div>
          {:else}
            <p class="nota21">Mueva el mando: la aplicación vuelve a simular con esa amplitud.</p>
          {/if}
        </div>
      {/if}
    </aside>
  </div>
  </div>
{/if}

<style>
  .contaba {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }
  .contaba .boton {
    min-height: 48px;
  }
  .contenedor {
    container-type: inline-size;
    min-width: 0;
  }
  .escalera {
    display: grid;
    gap: 24px;
    min-width: 0;
  }
  @container (min-width: 860px) {
    .escalera {
      grid-template-columns: minmax(0, 1fr) 340px;
      gap: 28px;
    }
  }
  .principal,
  .lado {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
  }
  .filas {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .fila {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-areas: 'nombre valor' 'barra barra';
    gap: 8px 16px;
    align-items: center;
    padding: 12px 16px;
    border-radius: 14px;
    background: var(--v11-fondo);
    border: 1px solid var(--v11-linea);
  }
  @container (min-width: 600px) {
    .fila {
      grid-template-columns: 220px minmax(0, 1fr) minmax(96px, auto);
      grid-template-areas: 'nombre barra valor';
    }
  }
  .fila.salto {
    border: 2px solid var(--v11-naranja);
    background: var(--v11-panel);
  }
  .nombre {
    grid-area: nombre;
    min-width: 0;
  }
  .titulo {
    margin: 0;
    font-weight: 600;
  }
  .detalle {
    margin: 2px 0 0;
    font-size: 13px;
    color: var(--v11-tinta-suave);
  }
  .fila.salto .detalle {
    color: var(--v11-naranja-texto);
  }
  .barra {
    grid-area: barra;
    position: relative;
    height: 14px;
  }
  .relleno {
    position: absolute;
    left: 0;
    top: 0;
    height: 14px;
    border-radius: 7px;
    background: var(--v11-azul);
  }
  .relleno.simulacion {
    background: var(--v11-violeta);
  }
  .relleno.banco {
    background: var(--v11-verde);
  }
  .fila.salto .relleno {
    background: var(--v11-naranja);
  }
  .bigote {
    position: absolute;
    top: -4px;
    height: 22px;
    border-left: 2px solid var(--v11-tinta);
    border-right: 2px solid var(--v11-tinta);
    box-sizing: border-box;
  }
  .valor {
    grid-area: valor;
    font: 500 18px var(--v11-mono);
    text-align: right;
    white-space: nowrap;
  }
  .prediccion {
    padding: 12px 16px;
    border-radius: 14px;
    background: var(--v11-azul-tinte);
    color: var(--v11-tinta);
    font-size: 15px;
  }
  .mono {
    font-family: var(--v11-mono);
    margin: 0;
  }
  .origenes {
    font-size: 13px;
  }
  .error {
    margin: -4px 0 0 16px;
  }
  .caja {
    background: var(--v11-fondo);
    border: 1px solid var(--v11-linea);
    border-radius: 20px;
    padding: 14px 16px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
  }
  .caja-titulo {
    margin: 0;
    font-family: var(--v11-titular);
    font-size: 16px;
    font-weight: 600;
  }
  .caja p {
    margin: 0;
  }
  .veredicto {
    padding: 8px 12px;
    border-radius: 10px;
    background: var(--v11-panel);
    font-size: 15px;
  }
  .veredicto.cabe {
    background: var(--v11-bien-tinte);
    color: var(--v11-bien-texto);
  }
  .veredicto.real {
    background: var(--v11-mal-tinte);
    color: var(--v11-mal-texto);
  }
  .rotulo {
    font-size: 14px;
    color: var(--v11-tinta-suave);
  }
  input[type='range'] {
    width: 100%;
    accent-color: var(--v11-azul);
    min-height: 48px;
  }
  .frase {
    color: var(--v11-naranja-texto);
    font-size: 14px;
  }
</style>
