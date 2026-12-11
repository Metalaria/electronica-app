<script lang="ts">
  // 4.0 (master classes): a guided derivation, as the approved mock-up «Deducción guiada» draws it — the steps in
  // order (done in green, the current one framed, the next ones dashed), the learner writes the next step as an
  // expression and the app checks it SYMBOLICALLY (lib/clases40/simbolico.ts: equivalence at random points of the
  // physical domains, units, sign, a variable left out, a constant factor), recognises the class file's typical wrong
  // forms and explains them; hints by layers, and the solution after the last one (no XP for the card then). Beside
  // it, the equivalent circuit (a figure of the book) and what the model assumes.
  import { anotarError, anotarPista, anotarSolucion, guardarEstado, itemTarjeta, marcarHecha, responder } from '../../../lib/clases40/almacenes.svelte';
  import { MAX_LONGITUD, comprobarPaso, leer, penaliza, pistaNumerica, type Veredicto } from '../../../lib/clases40/simbolico';
  import { escribir } from '../../../lib/clases40/expresion';
  import { formatoValor } from '../../calculadoras/unidades';
  import { hrefBloque } from '../../../lib/clases40/ruta';
  import type { CursoClases40, PasoDeduccion, TarjetaDeduccion } from '../../../lib/clases40/tipos';
  import Texto40 from '../Texto40.svelte';
  import FiguraCita from '../FiguraCita.svelte';

  let { d, tarjeta, valor }: { d: CursoClases40; tarjeta: TarjetaDeduccion; valor: (id: string) => string } = $props();

  interface Intento {
    e: string;
    v: Veredicto['tipo'];
    m: string;
    titulo?: string;
    /** How the app read it («leída como …»). */
    l?: string;
    /** A syntax error's position in `e`. */
    p?: number;
  }
  interface EstadoPaso {
    hecho?: boolean;
    intentos?: Intento[];
    pistas?: number;
    solucion?: boolean;
  }
  interface EstadoDeduccion {
    pasos: Record<string, EstadoPaso>;
  }

  const vars = $derived(tarjeta.variables);
  // (a name the step asks for without declaring it, «v_o», is written with its subscript)
  const sim = $derived((n: string) => vars[n]?.sim ?? n.replace(/_(\w+)$/, '_{$1}'));
  const item = $derived(itemTarjeta(d.curso, tarjeta.id));
  const est = $derived(((item?.estado as EstadoDeduccion | undefined)?.pasos ? (item!.estado as EstadoDeduccion) : { pasos: {} }) as EstadoDeduccion);
  const pedido = (p: PasoDeduccion) => !!p.esperada;
  /** The current step: the first asked step not done (null: all done). */
  const actual = $derived(tarjeta.pasos.findIndex((p) => pedido(p) && !est.pasos[p.id]?.hecho));
  const terminada = $derived(actual < 0);
  const pasoActual = $derived(actual >= 0 ? tarjeta.pasos[actual]! : null);
  const ep = $derived(pasoActual ? (est.pasos[pasoActual.id] ?? {}) : {});
  let entrada = $state('');
  let campo = $state<HTMLInputElement | null>(null);

  function poner(id: string, f: (e: EstadoPaso) => EstadoPaso) {
    const pasos = { ...est.pasos, [id]: f(est.pasos[id] ?? {}) };
    guardarEstado(d.curso, tarjeta.id, { pasos });
    return pasos;
  }

  /** The written form of a step: a given expression, or the asked one once done. */
  function escrita(p: PasoDeduccion): string | null {
    try {
      if (p.expresion)
        return p.expresion
          .split('=')
          .map((x) => escribir(leer(x, vars).nodo, sim))
          .join(' = ');
      if (p.esperada) {
        const forma = escribir(leer(p.muestra ?? p.esperada, vars).nodo, sim);
        return p.pide ? `${sim(p.pide)} = ${forma}` : forma;
      }
    } catch {
      return p.expresion ?? p.esperada ?? null;
    }
    return null;
  }

  function terminar(pasos: Record<string, EstadoPaso>) {
    const todos = tarjeta.pasos.filter(pedido).every((p) => pasos[p.id]?.hecho);
    if (!todos) return;
    const conSolucion = tarjeta.pasos.some((p) => pasos[p.id]?.solucion);
    if (conSolucion) marcarHecha(d.curso, tarjeta.id);
    else responder(d.curso, tarjeta.id, true, { final: true, subtipo: 'deduccion' });
  }

  function comprobar() {
    const p = pasoActual;
    if (!p || !entrada.trim()) return;
    const v = comprobarPaso(entrada, { id: p.id, pide: p.pide, unidad: p.unidad, esperada: p.esperada!, equivalentes: p.equivalentes, muestra: p.muestra, errores: p.errores, limite: p.limite, relaciones: p.relaciones }, vars);
    let m: string;
    let titulo: string | undefined;
    switch (v.tipo) {
      case 'bien':
        m = `La app la ha comparado de forma simbólica, no con un número: equivale a ${v.forma}.`;
        break;
      case 'tipico':
        m = v.explicacion;
        titulo = v.titulo;
        if (v.error) anotarError(d.curso, v.error, `clase:${d.curso}/${tarjeta.id}`);
        break;
      case 'distinta': {
        const pn = pistaNumerica(v, vars, (x, u) => formatoValor(x, u, 3, false));
        m = pn ? `${v.mensaje} ${pn}` : v.mensaje;
        break;
      }
      default:
        m = v.mensaje;
    }
    // (the position of a syntax error, in the text as kept: trimmed at the start)
    const recorte = entrada.length - entrada.trimStart().length;
    const pos = v.tipo === 'sintaxis' && v.pos >= 0 ? Math.max(0, v.pos - recorte) : undefined;
    const intento: Intento = {
      e: entrada.trim().slice(0, MAX_LONGITUD),
      v: v.tipo,
      m: m.slice(0, 600),
      ...(titulo ? { titulo } : {}),
      ...(v.leida ? { l: v.leida.slice(0, 600) } : {}),
      ...(pos !== undefined ? { p: pos } : {}),
    };
    const pasos = poner(p.id, (x) => ({ ...x, intentos: [...(x.intentos ?? []), intento].slice(-6), ...(v.tipo === 'bien' ? { hecho: true } : {}) }));
    if (v.tipo === 'bien') {
      entrada = '';
      terminar(pasos);
      return;
    }
    // (only a verdict that proves the form wrong counts: never a form that cannot be read, nor «sobra»)
    if (penaliza(v) && !item?.hecho) responder(d.curso, tarjeta.id, false, { subtipo: 'deduccion' });
    if (v.tipo === 'sintaxis' && v.pos >= 0 && campo) {
      const k = Math.min(v.pos, entrada.length);
      campo.focus();
      campo.setSelectionRange(k, Math.min(entrada.length, k + 1));
    }
  }

  function pista() {
    const p = pasoActual;
    if (!p) return;
    const n = ep.pistas ?? 0;
    if (n < (p.pistas?.length ?? 0)) {
      poner(p.id, (x) => ({ ...x, pistas: n + 1 }));
      anotarPista(d.curso, tarjeta.id);
    }
  }
  function solucion() {
    const p = pasoActual;
    if (!p) return;
    anotarSolucion(d.curso, tarjeta.id);
    const pasos = poner(p.id, (x) => ({ ...x, hecho: true, solucion: true }));
    terminar(pasos);
  }
  const ordinal = ['Primer', 'Segundo', 'Tercer', 'Cuarto', 'Quinto', 'Sexto'];
  const pistasVistas = $derived(pasoActual?.pistas?.slice(0, ep.pistas ?? 0) ?? []);
  const sinMasPistas = $derived(!!pasoActual && (ep.pistas ?? 0) >= (pasoActual.pistas?.length ?? 0));
  const numeroBloque = $derived(tarjeta.supuestos_enlace ? d.clase.bloques.findIndex((b) => b.id === tarjeta.supuestos_enlace) + 1 : 0);
</script>

<div class="deduccion40" data-deduccion={tarjeta.id}>
  <section class="pasos40">
    <h1 class="titulo-tarjeta40"><Texto40 s={tarjeta.titulo} {valor} /></h1>
    {#if tarjeta.texto}<p class="texto-tarjeta40"><Texto40 s={tarjeta.texto} {valor} /></p>{/if}
    <ol class="lista40">
      {#each tarjeta.pasos as p, i (p.id)}
        {@const hecho = pedido(p) ? !!est.pasos[p.id]?.hecho : terminada || i < actual}
        {@const esActual = i === actual}
        <li class="paso40" class:hecho class:actual={esActual} class:futuro={!hecho && !esActual} data-paso={p.id} data-estado={hecho ? 'hecho' : esActual ? 'actual' : 'futuro'}>
          <span class="num40" aria-hidden="true">{i + 1}</span>
          <div class="contenido40">
            <p class="tit40"><span class="solo-lector">Paso {i + 1}{hecho ? ', hecho' : esActual ? ', el suyo' : ''}: </span><Texto40 s={p.titulo} {valor} /></p>
            {#if hecho || esActual || !pedido(p)}
              {#if p.texto && (esActual || !pedido(p))}<p class="txt40"><Texto40 s={p.texto} {valor} /></p>{/if}
            {/if}
            {#if hecho && escrita(p)}
              <p class="expr40" data-escrita><Texto40 s={escrita(p)} {valor} />{#if est.pasos[p.id]?.solucion}<span class="sol40"> · con la solución</span>{/if}</p>
            {/if}
            {#if esActual}
              <form class="fila40d" onsubmit={(e) => (e.preventDefault(), comprobar())}>
                <label for={`ded-${p.id}`} class="lhs40">{#if p.pide}<Texto40 s={`${sim(p.pide)} =`} {valor} />{:else}Su expresión{/if}</label>
                <input
                  id={`ded-${p.id}`}
                  bind:value={entrada}
                  bind:this={campo}
                  class="entrada40d"
                  maxlength={MAX_LONGITUD}
                  autocomplete="off"
                  autocapitalize="off"
                  spellcheck="false"
                  aria-describedby={`ded-ayuda-${p.id}`}
                  data-entrada-paso
                />
                <button type="submit" class="boton primario" data-comprobar>Comprobar</button>
              </form>
              <div aria-live="polite" class="intentos40">
                {#each (ep.intentos ?? []).slice(-3) as x, k ((ep.intentos?.length ?? 0) + k)}
                  {@const n = (ep.intentos?.length ?? 0) - Math.min(3, ep.intentos?.length ?? 0) + k}
                  <div class="intento40" class:bien={x.v === 'bien'} data-veredicto={x.v}>
                    <p class="it40">
                      {ordinal[n] ?? `${n + 1}.º`} intento:
                      {#if x.p !== undefined && x.p <= x.e.length}
                        <span class="mono40" data-error-en={x.p}>{x.e.slice(0, x.p)}<mark class="marca40">{x.e.slice(x.p, x.p + 1) || ' '}</mark>{x.e.slice(x.p + 1)}</span>
                        <span class="solo-lector"> (el problema está en el signo {x.p + 1})</span>
                      {:else}
                        <span class="mono40">{x.e}</span>
                      {/if}
                      {#if x.titulo} · <Texto40 s={x.titulo} {valor} />{/if}
                    </p>
                    {#if x.l}<p class="leida40" data-leida>Leída como <span class="mono40"><Texto40 s={x.l} {valor} /></span></p>{/if}
                    <p><Texto40 s={x.m} {valor} /></p>
                  </div>
                {/each}
              </div>
              {#each pistasVistas as s, k (k)}
                <p class="pista40" data-pista={k}><strong>Pista {k + 1}:</strong> <Texto40 {s} {valor} /></p>
              {/each}
            {/if}
          </div>
        </li>
      {/each}
    </ol>
    {#if terminada}
      <p class="fin40" aria-live="polite" data-deduccion-hecha>Deducción completa.</p>
    {/if}
  </section>

  <aside class="apoyos40" aria-label="Apoyos de la deducción">
    {#if tarjeta.figura}
      <div class="caja40d">
        <h2>El circuito equivalente</h2>
        <FiguraCita {d} clave={tarjeta.figura} />
      </div>
    {/if}
    {#if tarjeta.supuestos?.length}
      <div class="caja40d">
        <h2>Lo que este modelo supone</h2>
        <ul>
          {#each tarjeta.supuestos as s (s)}<li><Texto40 {s} {valor} /></li>{/each}
        </ul>
        {#if tarjeta.supuestos_enlace && numeroBloque}
          <a href={hrefBloque(d.curso, tarjeta.supuestos_enlace)}>En el bloque {numeroBloque} verá qué pasa cuando cada supuesto falla</a>
        {/if}
      </div>
    {/if}
    {#if pasoActual}
      <div class="botones40">
        {#if !sinMasPistas}
          <button type="button" class="boton" onclick={pista} data-pista-boton>Pista</button>
        {:else}
          <button type="button" class="boton" onclick={solucion} data-solucion-boton>Ver la solución</button>
        {/if}
      </div>
      <p class="nota40d" id={`ded-ayuda-${pasoActual.id}`}>Escriba con * o ·, / y ^; || es «en paralelo». Los nombres, como en el texto: {Object.keys(vars).slice(0, 4).join(', ')}. Como mucho {MAX_LONGITUD} signos.</p>
    {/if}
  </aside>
</div>

<style>
  .deduccion40 {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 330px;
    gap: 28px;
    align-items: start;
  }
  @media (max-width: 899px) {
    .deduccion40 {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .pasos40 {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
  }
  .lista40 {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .paso40 {
    padding: 10px 16px;
    border-radius: 16px;
    background: var(--superficie-2);
    display: flex;
    gap: 14px;
  }
  .paso40.actual {
    background: var(--fondo);
    border: 2px solid var(--acento);
    padding: 14px 18px;
  }
  .paso40.futuro {
    background: transparent;
    border: 1px dashed var(--tinta-tenue);
  }
  .num40 {
    width: 28px;
    height: 28px;
    flex-shrink: 0;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 700;
    font-size: 14px;
    border: 2px solid var(--tinta-tenue);
    color: var(--tinta-suave);
    box-sizing: border-box;
  }
  .hecho .num40 {
    background: var(--bien);
    border-color: var(--bien);
    color: var(--sobre-acento);
  }
  .actual .num40 {
    background: var(--acento);
    border-color: var(--acento);
    color: var(--sobre-acento);
  }
  .contenido40 {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .tit40 {
    margin: 0;
    font-weight: 600;
  }
  .futuro .tit40 {
    font-weight: 400;
    color: var(--tinta-suave);
  }
  .txt40 {
    margin: 0;
    font-size: 14px;
    color: var(--tinta-suave);
    line-height: 1.45;
  }
  .expr40 {
    margin: 0;
    font: 500 16px var(--mono);
    overflow-wrap: anywhere;
  }
  .sol40 {
    font: 400 13px var(--sans);
    color: var(--tinta-suave);
  }
  .fila40d {
    display: flex;
    gap: 10px;
    align-items: center;
    flex-wrap: wrap;
  }
  .lhs40 {
    font: 500 16px var(--mono);
  }
  .entrada40d {
    flex: 1;
    min-width: 180px;
    min-height: 48px;
    box-sizing: border-box;
    padding: 0 14px;
    border-radius: 12px;
    border: 1px solid var(--tinta-tenue);
    background: var(--fondo);
    color: var(--tinta);
    font: 500 17px var(--mono);
  }
  .intentos40 {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .intento40 {
    padding: 8px 12px;
    border-radius: 12px;
    background: var(--mal-tinte);
    color: var(--mal-texto);
  }
  .intento40.bien {
    background: var(--bien-tinte);
    color: var(--bien-texto);
  }
  .intento40 p {
    margin: 0;
    font-size: 14px;
    line-height: 1.45;
  }
  .it40 {
    font-weight: 600;
    font-size: 13px !important;
  }
  .mono40 {
    font-family: var(--mono);
    overflow-wrap: anywhere;
  }
  .marca40 {
    background: var(--mal-texto);
    color: var(--fondo);
    border-radius: 3px;
    padding: 0 1px;
  }
  .leida40 {
    font-size: 13px !important;
  }
  .pista40 {
    margin: 0;
    padding: 8px 12px;
    border-radius: 12px;
    background: var(--acento-tinte);
    font-size: 14px;
  }
  .fin40 {
    margin: 0;
    font-weight: 600;
    color: var(--bien-texto);
  }
  .apoyos40 {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .caja40d {
    background: var(--superficie-2);
    border: 1px solid var(--linea);
    border-radius: 20px;
    padding: 16px 18px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .caja40d h2 {
    margin: 0;
    font-family: var(--titular);
    font-size: 16px;
  }
  .caja40d ul {
    margin: 0;
    padding-left: 18px;
    font-size: 14px;
    color: var(--tinta-suave);
    line-height: 1.55;
  }
  .caja40d a {
    font-size: 14px;
    display: inline-block;
    padding: 4px 0;
    line-height: 1.5;
  }
  .botones40 {
    display: flex;
    gap: 10px;
  }
  .botones40 .boton {
    flex: 1;
  }
  .nota40d {
    margin: 0;
    font-size: 13px;
    color: var(--tinta-suave);
  }
</style>
