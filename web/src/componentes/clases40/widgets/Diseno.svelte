<script lang="ts">
  // 4.0 (app40b, owner's point 4): «Diseño con especificaciones» of a class (CONTRATO_CLASES.md §5.3 diseno; the
  // approved mockup «Diseño»): the specifications, the learner's inventory (store `clases-inventario`, editable here and
  // in «Medir › Banco»), his design — each position a combination of up to N parts of it in series and parallel —, the
  // nominal checks with the class's model, the seeded Monte Carlo of a thousand copies with its histogram and the
  // specification's band, «Céntrelo» (the inventory's combination that brings the nominal to the centre), and «Montarlo y
  // medirlo» (the build list and the bench measurement, placed among the copies). lib/clases40/widgets/diseno.ts. app40f:
  // a card may turn its Monte Carlo off (`montecarlo: false`, as apN#152's «Aquí no hace falta Monte Carlo»; 4.1,
  // app41-motor5: the note then says only that the nominal decides, diseno.ts notaVeredicto) and ask a
  // quantity «lo más baja posible» (`optimo`): then the design must reach the best value its inventory gives.
  import { onMount } from 'svelte';
  import type { PropsWidget40 } from '../../../lib/clases40/tipos';
  import {
    bandaPosicion,
    catalogosDiseno,
    centrar,
    cercanas,
    combinacionInicial,
    combinacionMasCercana,
    comprobarNominal,
    conMonteCarlo,
    notaVeredicto,
    textoMaxPartes,
    optimoDiseno,
    alcanzaOptimo,
    excesoCantidades,
    especificacionCentrar,
    centroEspecificacion,
    guardarDiseno,
    monteCarlo,
    recuperarDiseno,
    semillaDiseno,
    type Catalogo,
    type DatosDiseno,
    type Diseno,
    type DisenoGuardado,
    type Sugerencia,
    type Variacion,
  } from '../../../lib/clases40/widgets/diseno';
  import { hojas } from '../../../lib/clases40/widgets/combinaciones';
  import { textoItem, textoTolerancia, textoValor } from '../../../lib/clases40/widgets/inventario';
  import { cargarInventario, inventario, inventarioActual } from '../../../lib/clases40/widgets/inventario.svelte';
  import { medidaGuardadaValida, type MedidaGuardada } from '../../../lib/clases40/widgets/banco';
  import { cifrasES } from '../../../lib/clases40/widgets/incertidumbre';
  import { leer } from '../../../lib/magnitudes';
  import { formatoValor } from '../../calculadoras/unidades';
  import { referenciasDiseno, rotuloLegible } from '../../../lib/clases41/referencias';
  import TextoClase from './partes/TextoClase.svelte';
  import Cabecera from './partes/Cabecera.svelte';
  import Histograma from './partes/Histograma.svelte';
  import Inventario from './partes/Inventario.svelte';
  import MedidaBanco from './partes/MedidaBanco.svelte';

  let { tarjeta, clase, valores, estado, guardar, completar, proyectando, anotarMedida }: PropsWidget40 = $props();

  const datos = $derived(tarjeta.datos as Partial<DatosDiseno> | null);
  const completa = $derived(!!datos && Array.isArray(datos.especificaciones) && Array.isArray(datos.posiciones) && !!datos.variaciones);
  const d = $derived(datos as DatosDiseno);
  const guardado = $derived((estado && typeof estado === 'object' ? estado : {}) as Partial<DisenoGuardado> & { medida?: unknown; bien?: boolean; centrado?: boolean });
  const medida = $derived(medidaGuardadaValida(guardado.medida) ? (guardado.medida as MedidaGuardada) : null);
  const modelo = $derived(clase.modelo);

  onMount(() => void cargarInventario());

  const unidadDe = (id: string) => modelo.valores[id]?.unidad ?? modelo.calculos[id]?.unidad ?? '';
  /** A bound of the specification as written («−55», «1 mA»). */
  const fmtB = (id: string, v: number | undefined) => (v === undefined || !Number.isFinite(v) ? '—' : formatoValor(v, unidadDe(id), 4, true));
  const fmt = (id: string, v: number | undefined) => (v === undefined || !Number.isFinite(v) ? '—' : formatoValor(v, unidadDe(id), 3, false));

  // ---------------------------------------------------------------- catalogues and the design
  const items = $derived(inventarioActual());
  // (the inventory's networks are searched after the card is drawn, with a notice: never inside a derivation that
  // would block the page; the search itself is bounded, combinaciones.ts)
  let catalogos = $state.raw<Record<string, Catalogo>>({});
  let calculando = $state(true);
  $effect(() => {
    const its = items;
    const pos = completa ? d.posiciones : [];
    const mp = completa ? d.max_partes : 1;
    const base = { ...valores };
    const mod = modelo;
    const datosAhora = completa ? { ...d, posiciones: pos, max_partes: mp } : null;
    calculando = true;
    const h = setTimeout(() => {
      // (each position listed near its nominal value and near the values that centre the specification)
      const r: Record<string, Catalogo> = datosAhora ? catalogosDiseno(its, mod, base, datosAhora) : {};
      catalogos = r;
      calculando = false;
    }, 0);
    return () => clearTimeout(h);
  });

  let propio = $state<Diseno | null>(null);
  const diseno = $derived.by((): Diseno => {
    if (!completa || calculando) return {};
    if (propio) return propio;
    const g = recuperarDiseno(guardado.posiciones, catalogos);
    const r: Diseno = {};
    for (const p of d.posiciones) {
      const cat = catalogos[p.valor];
      if (!cat) continue;
      const c = g[p.valor]?.combinacion ?? combinacionInicial(cat, d.inicio?.[p.valor]) ?? combinacionMasCercana(cat, valores[p.valor] ?? 1);
      if (c) r[p.valor] = { partes: cat.partes, combinacion: c };
    }
    return r;
  });
  const faltan = $derived(completa && !calculando ? d.posiciones.filter((p) => !diseno[p.valor]) : []);
  const listo = $derived(completa && !calculando && !faltan.length);

  function poner(nuevo: Diseno) {
    propio = nuevo;
    sugerencia = null;
    buscado = false;
    guardar({ ...guardado, posiciones: guardarDiseno(nuevo) });
  }

  // ---------------------------------------------------------------- nominal and Monte Carlo
  const nominal = $derived(listo ? comprobarNominal(modelo, diseno, valores, d.especificaciones) : []);
  const cumpleNominal = $derived(nominal.length > 0 && nominal.every((x) => x.cumple));
  const semilla = $derived(completa ? semillaDiseno(d, tarjeta.id) : 0);
  const mc = $derived(listo && conMonteCarlo(d) ? monteCarlo(modelo, diseno, valores, d, semilla) : null);
  // (app40f: «lo más baja posible» — the best the inventory gives with the other specifications met)
  const optimo = $derived(listo ? optimoDiseno(modelo, valores, d, catalogos) : null);
  const alcanza = $derived.by(() => {
    if (!completa || !d.especificaciones.some((e) => e.optimo)) return true;
    // (the best value only counts among designs that meet the rest: a design outside the limits does not reach it)
    if (!optimo || !cumpleNominal) return false;
    const n = nominal.find((x) => x.especificacion === optimo.especificacion);
    return !!n && alcanzaOptimo(optimo, n.valor);
  });
  const espHist = $derived(mc && completa ? (d.especificaciones.find((e) => e.valor === mc.valor) ?? null) : null);
  const excesos = $derived(listo ? excesoCantidades(diseno, d.posiciones) : []);
  const pasa = $derived(cumpleNominal && alcanza && !excesos.length && (!completa || d.exigir === undefined || (mc !== null && mc.fraccion >= d.exigir - 1e-12)));

  function textoVariacion(id: string, v: Variacion): string {
    const sim = modelo.valores[id]?.sim ?? id;
    const u = unidadDe(id);
    if (typeof v === 'number') return `${sim} ± ${cifrasES(100 * v, 2)} %`;
    if ('min' in v) return `${sim} de ${formatoValor(v.min, u, 3, true)} a ${formatoValor(v.max, u, 3, true)}`;
    if ('mas_menos' in v) return `${sim} ± ${formatoValor(v.mas_menos, u, 3, true)}`;
    if ('sigma' in v) return `${sim} con σ = ${formatoValor(v.sigma, u, 3, true)}`;
    return `${sim} con σ = ${cifrasES(100 * v.sigma_rel, 2)} %`;
  }
  const variaciones = $derived.by(() => {
    if (!completa) return '';
    const r: string[] = [];
    if (d.variaciones.resistencias !== undefined) r.push(`resistencias ± ${cifrasES(100 * d.variaciones.resistencias, 2)} % (las que no tengan la suya en el inventario)`);
    if (d.variaciones.condensadores !== undefined) r.push(`condensadores ± ${cifrasES(100 * d.variaciones.condensadores, 2)} %`);
    for (const [k, v] of Object.entries(d.variaciones.valores ?? {})) r.push(textoVariacion(k, v));
    return r.join(', ');
  });

  // ---------------------------------------------------------------- «Céntrelo»
  let sugerencia = $state<Sugerencia | null>(null);
  let buscado = $state(false);
  // (a design that asks for the best possible value is not centred: app40f)
  const espCentrar = $derived(completa && !d.especificaciones.some((e) => e.optimo) ? especificacionCentrar(d.especificaciones) : null);
  function buscar() {
    sugerencia = centrar(modelo, diseno, valores, d, catalogos);
    buscado = true;
  }
  /** «Céntrelo» applied: the app found the design, so it counts as a solution seen (the card gives no XP from then). */
  function probarSugerencia(sg: Sugerencia) {
    poner(sg.diseno);
    guardar({ ...guardado, posiciones: guardarDiseno(sg.diseno), centrado: true });
    completar({ solucion: true });
  }

  // ---------------------------------------------------------------- choosing a position
  let abierta = $state<string | null>(null);
  let deseado = $state('');
  const propuestas = $derived.by(() => {
    if (!abierta || !catalogos[abierta]) return [];
    const p = d.posiciones.find((x) => x.valor === abierta)!;
    const l = deseado.trim() ? leer(deseado, p.tipo === 'resistencia' ? 'Ω' : 'F') : null;
    const objetivo = l && !('error' in l) && l.valor > 0 ? l.valor : (diseno[abierta]?.combinacion.valor ?? valores[abierta] ?? 1);
    // (searched for the value written, not only among the networks listed for the card)
    return cercanas(catalogos[abierta]!, objetivo, 8);
  });

  // ---------------------------------------------------------------- checking and the bench
  function comprobarDiseno() {
    guardar({ ...guardado, posiciones: guardarDiseno(diseno), bien: pasa });
    const e = espHist ?? d.especificaciones[0];
    completar({
      bien: pasa,
      ...(e && nominal.find((x) => x.especificacion === e) ? { valor: nominal.find((x) => x.especificacion === e)!.valor, unidad: unidadDe(e.valor) } : {}),
      resumen: mc ? `Cumplen ${mc.cumplen} de ${mc.muestras} copias` : 'Diseño comprobado',
    });
  }
  let montar = $state(false);
  /**
   * The quantity the bench measures: the histogram's (diseno.ts monteCarlo: `histograma.valor`, else the one to centre,
   * else the first), with or without a Monte Carlo.
   */
  const espBanco = $derived.by(() => {
    if (!completa) return null;
    const cual = d.histograma?.valor ?? d.especificaciones.find((e) => e.centrar)?.valor ?? d.especificaciones[0]?.valor;
    return d.especificaciones.find((e) => e.valor === cual) ?? null;
  });
  function alMedir(m: MedidaGuardada) {
    guardar({ ...guardado, posiciones: guardarDiseno(diseno), medida: m });
    // (4.1, owner's point 7, review finding 1: the copy measured goes to the lab notebook — not the nominal value of
    // «Comprobar el diseño», which the model works out —, with the design's nominal value and its verdict, the
    // specification's band and, with the Monte Carlo, where it falls among the copies)
    const e = espBanco;
    const n = e ? nominal.find((x) => x.especificacion === e) : undefined;
    const u = e ? unidadDe(e.valor) : m.unidad;
    const plano = (s: string) => rotuloLegible(s, (id) => formatoValor(valores[id] ?? NaN, unidadDe(id), 3, false));
    const pc = mc && e && mc.valor === e.valor ? mc.valores.filter((v) => v <= m.valor).length / mc.valores.length : null;
    const referencias = e ? referenciasDiseno({ valor: m.valor, U: m.U }, { especificacion: plano(e.rotulo), min: e.min, max: e.max, nominal: n?.valor ?? null, unidad: u, percentil: pc, muestras: mc?.muestras }) : [];
    anotarMedida?.({ valor: m.valor, incertidumbre: m.U, k: m.k, simulado: m.simulado, unidad: m.unidad, resumen: `Su copia del diseño, medida: ${m.texto}${m.simulado ? ' (banco simulado)' : ''}`, referencias });
  }
  const percentil = $derived(medida && mc ? mc.valores.filter((v) => v <= medida.valor).length / mc.valores.length : null);
  const usados = $derived(new Set(Object.values(diseno).flatMap((e) => hojas(e.combinacion.red).map((i) => e.partes[i]!.valor))));
</script>

{#if !completa}
  <p class="nota21" data-diseno-vacio>Esta parte de la clase todavía no tiene su contenido.</p>
{:else}
  <Cabecera {tarjeta} {valores} modelo={clase.modelo} fase="Diseño con especificaciones" />
  <div class="contenedor">
  <div class="diseno" data-diseno>
    <section class="izquierda">
      <div class="caja" data-especificaciones>
        <h2 class="etiqueta21">Especificaciones</h2>
        <ul class="specs">
          {#each d.especificaciones as e (e.valor)}
            <li>
              <TextoClase texto={e.rotulo} {valores} {modelo} />:
              {#if e.min !== undefined && e.max !== undefined}entre {fmtB(e.valor, e.min)} y {fmtB(e.valor, e.max)}{:else if e.min !== undefined}al menos {fmtB(e.valor, e.min)}{:else if e.max !== undefined}como mucho {fmtB(e.valor, e.max)}{/if}{#if e.optimo}{e.min !== undefined || e.max !== undefined ? ', y ' : ''}{e.optimo === 'minimo' ? 'lo más baja posible' : 'lo más alta posible'} con su inventario{/if}
            </li>
          {/each}
          <li data-max-partes={d.max_partes}>{textoMaxPartes(d.max_partes)}</li>
        </ul>
      </div>

      <div class="caja-sin" data-su-inventario>
        <h2 class="etiqueta21">Su inventario</h2>
        <div class="fichas">
          {#each items.filter((i) => d.posiciones.some((p) => p.tipo === i.tipo)) as it (it.id)}
            <span class="ficha" class:usada={it.valor !== null && usados.has(it.valor)}>{textoItem(it)}</span>
          {/each}
        </div>
        {#if !proyectando}
          <details class="editar">
            <summary>Editar su inventario</summary>
            <Inventario compacto />
          </details>
        {/if}
      </div>

      <div class="caja" data-su-diseno>
        <h2 class="etiqueta21">Su diseño</h2>
        {#if !inventario.listo}<p class="nota21">Leyendo su inventario…</p>{/if}
        {#if calculando}<p class="nota21" role="status" data-calculando>Calculando las combinaciones de su inventario…</p>{/if}
        <ul class="posiciones">
          {#each d.posiciones as p (p.valor)}
            {@const e = diseno[p.valor]}
            <li data-posicion={p.valor}>
              <div class="pos-linea">
                <span class="mono"><TextoClase texto={p.rotulo} {valores} {modelo} /> = {e ? e.combinacion.texto : '—'}</span>
                {#if e}<span class="nota21">{textoValor(e.combinacion.valor, p.tipo === 'resistencia' ? 'Ω' : 'F')}</span>{/if}
                {#if !proyectando}
                  <button type="button" class="boton fantasma pequeno" onclick={() => ((abierta = abierta === p.valor ? null : p.valor), (deseado = ''))} aria-expanded={abierta === p.valor} data-cambiar-posicion={p.valor}>Cambiar</button>
                {/if}
              </div>
              {#if e}
                {@const b = bandaPosicion(e, p, d.variaciones)}
                <span class="nota21 banda">con las tolerancias, de {cifrasES(100 * b.abajo, 2)} % a +{cifrasES(100 * b.arriba, 2)} %{e.partes.some((x) => x.porConfirmar) && hojas(e.combinacion.red).some((i) => e.partes[i]!.porConfirmar) ? ' · un valor de la serie que su inventario no tiene anotado: compruébelo' : ''}</span>
              {/if}
              {#if abierta === p.valor}
                <div class="elegir">
                  <label>Valor que busca<input type="text" bind:value={deseado} placeholder={p.tipo === 'resistencia' ? '2k66' : '22u'} data-valor-deseado /></label>
                  <ul class="propuestas">
                    {#each propuestas as c, k (k)}
                      <li>
                        <button type="button" class="boton pequeno" onclick={() => (poner({ ...diseno, [p.valor]: { partes: catalogos[p.valor]!.partes, combinacion: c } }), (abierta = null))} data-propuesta={k}>
                          {c.texto} = {textoValor(c.valor, p.tipo === 'resistencia' ? 'Ω' : 'F')}
                        </button>
                      </li>
                    {/each}
                  </ul>
                </div>
              {/if}
            </li>
          {/each}
        </ul>
        {#if faltan.length}<p class="aviso21">Su inventario no tiene piezas para {faltan.map((p) => p.rotulo).join(', ')}: añádalas.</p>{/if}
        {#if excesos.length}
          <p class="aviso21" data-exceso>
            El diseño entero usa más piezas de las que tiene: {excesos.map((x) => `${textoValor(x.valor, x.tipo === 'resistencia' ? 'Ω' : 'F')} (usa ${x.usadas}, tiene ${x.tiene})`).join(', ')}.
          </p>
        {/if}
      </div>

      <ul class="nominal" data-nominal>
        {#each nominal as n (n.especificacion.valor)}
          <li class:bien={n.cumple} class:mal={!n.cumple} data-cumple={n.cumple ? 'si' : 'no'}>
            <span><TextoClase texto={n.especificacion.rotulo} {valores} {modelo} /> nominal</span>
            <span class="mono">{fmt(n.especificacion.valor, n.valor)} {n.cumple ? '✓ cumple' : '✗ no cumple'}</span>
          </li>
          {#if n.especificacion.optimo}
            <li class:bien={alcanza} class:mal={!alcanza} data-optimo={alcanza ? 'si' : 'no'}>
              <span>{n.especificacion.optimo === 'minimo' ? 'Lo más baja posible' : 'Lo más alta posible'} con su inventario</span>
              <span class="mono">{alcanza ? '✓ no hay otro diseño que cumpla y la deje mejor' : !cumpleNominal ? '✗ antes tiene que cumplir el resto' : optimo ? `✗ su inventario permite ${n.especificacion.optimo === 'minimo' ? 'una más baja' : 'una más alta'} que cumple lo demás` : '✗ ningún diseño de su inventario cumple lo demás'}</span>
            </li>
            {#if optimo && !optimo.exacto}<li class="nota21">Su inventario es grande: lo mejor se ha buscado entre las redes listadas, no entre todas.</li>{/if}
          {/if}
        {/each}
      </ul>
    </section>

    <section class="derecha">
      {#if mc}
        <div class="caja" data-montecarlo>
          <div class="mc-cabeza">
            <h2 class="caja-titulo">Monte Carlo: {mc.muestras} copias de su circuito</h2>
            <span class="nota21"><TextoClase texto={variaciones} {valores} {modelo} /></span>
          </div>
          <Histograma
            h={mc.histograma}
            min={espHist?.min}
            max={espHist?.max}
            unidad={unidadDe(mc.valor)}
            medida={medida ? { valor: medida.valor, U: medida.U } : null}
            etiqueta={`Histograma de ${espHist?.rotulo ?? mc.valor}: ${mc.cumplen} de ${mc.muestras} copias cumplen todas las especificaciones`}
          />
          <p class="resumen-mc" data-fraccion={mc.fraccion.toFixed(4)}>
            <strong>Cumplen {mc.cumplen} de {mc.muestras} copias ({cifrasES(100 * mc.fraccion, 3)} %).</strong>
            Media {fmt(mc.valor, mc.media)}, desviación típica {fmt(mc.valor, mc.desviacion)}; el 95 % central, de {fmt(mc.valor, mc.p025)} a {fmt(mc.valor, mc.p975)}.
            {#if cumpleNominal && mc.fraccion < 1}Con los valores nominales cumple, pero las tolerancias sacan a algunas copias de la especificación.{/if}
          </p>
          <p class="nota21">Semilla {mc.semilla}: las mismas copias en todos sus dispositivos.</p>
        </div>
      {/if}

      <div class="pareja">
        {#if espCentrar && !proyectando}
          <div class="caja tinte" data-centrar>
            <h2 class="caja-titulo">Céntrelo</h2>
            <p>Busque el centro de la especificación: {fmtB(espCentrar.valor, centroEspecificacion(espCentrar))} nominal{espCentrar.escala === 'log' ? ' (centrado en escala logarítmica)' : ''}.</p>
            {#if !buscado}
              <button type="button" class="boton primario" onclick={buscar} data-buscar-centro>Buscar en su inventario</button>
            {:else if sugerencia}
              <p data-sugerencia>
                Con {sugerencia.cambios.map((c) => `${d.posiciones.find((p) => p.valor === c.posicion)?.rotulo ?? c.posicion} = ${c.despues.texto}`).join(' y ')} sale {fmt(espCentrar.valor, sugerencia.valor)}.
              </p>
              <button type="button" class="boton primario" onclick={() => probarSugerencia(sugerencia!)} data-probar-sugerencia>
                Probar con {sugerencia.cambios.map((c) => textoValor(c.despues.valor, d.posiciones.find((p) => p.valor === c.posicion)?.tipo === 'condensador' ? 'F' : 'Ω')).join(' y ')}
              </button>
            {:else}
              <p class="nota21" data-sin-sugerencia>Con su inventario no hay un diseño más centrado que cumpla todas las especificaciones.</p>
            {/if}
          </div>
        {/if}
        {#if d.sobre_el_papel}
          <!-- (4.1, app41-motor4: a design that stays on paper is neither built nor measured) -->
          <div class="caja" data-sobre-el-papel>
            <h2 class="caja-titulo">Solo sobre el papel</h2>
            <p class="nota21">Este diseño se queda sobre el papel: en esta clase no se monta ni se mide. Lo que se comprueba es el modelo{mc ? ` y sus ${mc.muestras} copias simuladas` : ''}.</p>
          </div>
        {:else}
        <div class="caja" data-montar>
          <h2 class="caja-titulo">Después, en su banco</h2>
          {#if !montar}
            <p class="nota21">La aplicación le dice qué piezas poner y dónde, y{d.banco ? ' mide su copia con su banco' : ' usted la mide'}{mc ? `: su copia es una de las ${mc.muestras}` : ''}.</p>
            {#if !proyectando}<button type="button" class="boton" onclick={() => (montar = true)} data-montarlo>Montarlo y medirlo</button>{/if}
          {:else}
            <ol class="montaje" data-lista-montaje>
              {#each d.posiciones as p (p.valor)}
                {@const e = diseno[p.valor]}
                {#if e}
                  <li>
                    <TextoClase texto={p.rotulo} {valores} {modelo} />: {e.combinacion.n === 1 ? e.combinacion.texto : `${e.combinacion.texto} (${e.combinacion.red.t === 'serie' ? 'en serie' : e.combinacion.red.t === 'paralelo' ? 'en paralelo' : 'combinadas'})`}{#if p.donde}, <TextoClase texto={p.donde} {valores} {modelo} />{/if}.
                    <span class="nota21">Piezas: {hojas(e.combinacion.red).map((i) => `${textoValor(e.partes[i]!.valor, p.tipo === 'resistencia' ? 'Ω' : 'F')} (${textoTolerancia(e.partes[i]!.tolerancia)})`).join(', ')}.</span>
                  </li>
                {/if}
              {/each}
            </ol>
            {#if d.banco}
              <MedidaBanco medida={d.banco} {valores} unidad={espHist ? unidadDe(espHist.valor) : ''} guardada={medida} {alMedir} />
              {#if medida && percentil !== null}
                <p class="nota21" data-percentil>Su copia queda por encima del {cifrasES(100 * percentil, 2)} % de las copias simuladas.</p>
              {/if}
            {/if}
          {/if}
        </div>
        {/if}
      </div>
      {#if !proyectando}
        <div class="comprobar">
          <button type="button" class="boton primario" onclick={comprobarDiseno} disabled={!listo} data-comprobar-diseno>Comprobar el diseño</button>
          {#if guardado.centrado}<p class="nota21" data-centrado>Ha probado el diseño de «Céntrelo»: es la solución de la aplicación, así que esta tarjeta ya no da XP.</p>{/if}
          {#if guardado.bien !== undefined}
            <p class="aviso21" data-resultado-diseno={guardado.bien ? 'bien' : 'mal'}>
              {guardado.bien ? 'Su diseño cumple la especificación.' : excesos.length ? 'Le faltan piezas: el diseño entero usa más de las que tiene en su inventario.' : cumpleNominal && !alcanza ? 'Cumple los límites, pero su inventario permite un diseño mejor en lo que la especificación pide lo mejor posible.' : cumpleNominal ? `Con los valores nominales cumple, pero solo ${mc ? cifrasES(100 * mc.fraccion, 3) : '—'} % de las copias; hace falta el ${cifrasES(100 * (d.exigir ?? 1), 3)} %.` : 'Con los valores nominales no cumple: mire qué especificación falla.'}
            </p>
          {/if}
        </div>
      {/if}
      <p class="nota21" data-nota-veredicto>{notaVeredicto(mc ? mc.muestras : null)}</p>
    </section>
  </div>
  </div>
{/if}

<style>
  .contenedor {
    container-type: inline-size;
    min-width: 0;
  }
  .diseno {
    display: grid;
    gap: 24px;
    min-width: 0;
  }
  @container (min-width: 900px) {
    .diseno {
      grid-template-columns: 380px minmax(0, 1fr);
    }
  }
  .izquierda,
  .derecha {
    display: flex;
    flex-direction: column;
    gap: 14px;
    min-width: 0;
  }
  .caja {
    background: var(--v11-fondo);
    border: 1px solid var(--v11-linea);
    border-radius: 18px;
    padding: 14px 16px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
  }
  .caja.tinte {
    background: var(--v11-azul-tinte);
  }
  .caja-sin {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .caja p {
    margin: 0;
  }
  .caja-titulo {
    margin: 0;
    font-family: var(--v11-titular);
    font-size: 16px;
    font-weight: 600;
  }
  .specs {
    margin: 0;
    padding-left: 18px;
    font-size: 15px;
    line-height: 1.6;
  }
  .fichas {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .ficha {
    padding: 6px 10px;
    border-radius: 999px;
    background: var(--v11-panel);
    font: 500 13px var(--v11-mono);
    border: 1px solid transparent;
  }
  .ficha.usada {
    border-color: var(--v11-azul);
    background: var(--v11-azul-tinte);
  }
  .editar summary {
    cursor: pointer;
    min-height: 48px;
    font-size: 15px;
    color: var(--v11-azul);
  }
  .posiciones,
  .nominal,
  .propuestas {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 6px;
  }
  .pos-linea {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 10px;
  }
  .mono {
    font-family: var(--v11-mono);
    font-size: 14px;
  }
  .banda {
    font-size: 13px;
    display: block;
  }
  .elegir {
    display: grid;
    gap: 6px;
    padding: 8px 0;
  }
  .elegir label {
    display: grid;
    gap: 2px;
    font-size: 13px;
    color: var(--v11-tinta-suave);
  }
  .elegir input {
    min-height: 48px;
    max-width: 10em;
    font: inherit;
    color: var(--v11-tinta);
    background: var(--v11-fondo);
    border: 1px solid var(--v11-borde);
    border-radius: 10px;
    padding: 0 8px;
  }
  .nominal li {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    font-size: 14px;
  }
  .nominal li.bien .mono {
    color: var(--v11-bien-texto);
  }
  .nominal li.mal .mono {
    color: var(--v11-mal-texto);
  }
  .mc-cabeza {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 12px;
  }
  .resumen-mc {
    font-size: 15px;
    line-height: 1.5;
  }
  .pareja {
    display: grid;
    gap: 14px;
  }
  @container (min-width: 700px) {
    .pareja {
      grid-template-columns: 1fr 1fr;
    }
  }
  .montaje {
    margin: 0;
    padding-left: 1.2em;
    display: grid;
    gap: 6px;
    font-size: 15px;
  }
  .montaje .nota21 {
    display: block;
    font-size: 13px;
  }
  .comprobar {
    display: grid;
    gap: 8px;
    justify-items: start;
  }
</style>
