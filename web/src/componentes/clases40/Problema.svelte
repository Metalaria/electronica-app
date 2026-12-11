<script lang="ts">
  // 4.0 (master classes): a long multi-part problem graded with a rubric that looks at the approach, not only at the
  // number (the closing problem of a class and the exam simulation, CONTRATO_CLASES.md §7.1). Each part: the
  // learner's approach (free text), the number or expression when the part has one, «Ver la solución». On delivery
  // the automatic criteria are graded (a number within its tolerance, an expression checked symbolically) and the
  // others are self-assessed against the rubric (cumplido · a medias · no) with the solution in view. XP: only the
  // parts delivered without having opened their solution before (the rule of the whole app), once per part.
  import { formatoValor, leerValor } from '../calculadoras/unidades';
  import { comprobarPaso } from '../../lib/clases40/simbolico';
  import { autoevaluacionCompleta, notaExamen, puntosParte, type ItemExamen, type ParteIntento } from '../../lib/clases40/progreso';
  import { valorTexto, valoresCon } from '../../lib/clases40/datos';
  import { emitir } from '../../lib/aprendizaje/eventos';
  import type { ModeloClase, ParteExamen } from '../../lib/clases40/tipos';
  import Texto40 from './Texto40.svelte';

  let {
    partes,
    modelo,
    intento,
    guardar,
    idXp,
    bloqueado = false,
    alEvaluar,
  }: {
    partes: ParteExamen[];
    modelo: ModeloClase;
    intento: ItemExamen;
    guardar: (it: ItemExamen) => void;
    /** Prefix of the XP ids of the parts (one award per part and context). */
    idXp: string;
    /** No more changes to the answers (time over and delivered, or a past attempt). */
    bloqueado?: boolean;
    alEvaluar?: (nota: { puntos: number; total: number }) => void;
  } = $props();

  const entregado = $derived(!!intento.entregado);
  const evaluado = $derived(!!intento.evaluado);
  const parte = (id: string): ParteIntento => intento.partes[id] ?? {};

  /** A part changed: its own time goes with it (a merge keeps the newer part). */
  const tParte = (id: string) => Math.max(Date.now(), (parte(id).t ?? 0) + 1);
  function cambiar(id: string, c: Partial<ParteIntento>) {
    guardar({ ...intento, partes: { ...intento.partes, [id]: { ...parte(id), ...c, t: tParte(id) } } });
  }

  function verSolucion(p: ParteExamen) {
    if (!parte(p.id).solucion) cambiar(p.id, { solucion: Date.now() });
  }

  function autoDe(p: ParteExamen): boolean {
    const r = p.respuesta;
    const x = parte(p.id).respuesta ?? '';
    if (!r || !x.trim()) return false;
    if (r.tipo === 'numero') {
      const ref = valoresCon(modelo, p.fijar)[r.calculo] ?? NaN;
      const y = leerValor(x, r.unidad);
      return Number.isFinite(y) && Math.abs(y - ref) <= r.tol * Math.abs(ref);
    }
    // (the seed is the part's id, as in the compiler: both check at the same points)
    return comprobarPaso(x, { id: p.id, pide: r.pide, esperada: r.esperada, equivalentes: r.equivalentes, errores: r.errores, limite: r.limite, relaciones: r.relaciones }, r.variables).tipo === 'bien';
  }

  function entregar() {
    const t = Date.now();
    const ps = { ...intento.partes };
    for (const p of partes) {
      const bien = autoDe(p);
      const auto: Record<string, boolean> = {};
      for (const c of p.rubrica) if (c.auto) auto[c.id] = bien;
      ps[p.id] = { ...(ps[p.id] ?? {}), auto, t: tParte(p.id) };
    }
    guardar({ ...intento, partes: ps, entregado: t, fueraDeTiempo: t > intento.inicio + intento.limite * 60_000 });
  }

  function autoevaluar(p: ParteExamen, criterio: string, x: 0 | 0.5 | 1) {
    cambiar(p.id, { autoevaluacion: { ...(parte(p.id).autoevaluacion ?? {}), [criterio]: x } });
  }

  function terminar() {
    const nota = notaExamen(partes, intento);
    guardar({ ...intento, evaluado: Date.now() });
    // XP for each part right enough, never for one whose solution was opened before delivering
    for (const p of partes) {
      const pi = parte(p.id);
      const conSolucion = !!pi.solucion && (!intento.entregado || pi.solucion < intento.entregado);
      if (puntosParte(p.rubrica, pi) >= p.puntos / 2)
        emitir({ tipo: 'ejercicio-resuelto', id: `${idXp}-${p.id}`, intentos: 1, fallos: 0, pistas: 0, conSolucion });
    }
    alEvaluar?.(nota);
  }

  const completa = $derived(autoevaluacionCompleta(partes, intento));
  const nota = $derived(notaExamen(partes, intento));
</script>

<ol class="partes40" data-problema>
  {#each partes as p, i (p.id)}
    {@const v = valoresCon(modelo, p.fijar)}
    {@const valor = valorTexto(modelo, v)}
    {@const pi = parte(p.id)}
    <li class="parte40" data-parte40={p.id}>
      <p class="enun40"><strong>{String.fromCharCode(97 + i)})</strong> <Texto40 s={p.enunciado} {valor} /> <span class="pts40">({p.puntos} {p.puntos === 1 ? 'punto' : 'puntos'})</span></p>
      <label class="et40" for={`pl-${idXp}-${p.id}`}>Su planteamiento</label>
      <textarea
        id={`pl-${idXp}-${p.id}`}
        rows="3"
        class="campo40"
        value={pi.planteamiento ?? ''}
        readonly={entregado || bloqueado}
        onchange={(e) => cambiar(p.id, { planteamiento: (e.currentTarget as HTMLTextAreaElement).value.slice(0, 8000) })}
        data-planteamiento
      ></textarea>
      {#if p.respuesta}
        <div class="fila40p">
          <label class="et40" for={`rs-${idXp}-${p.id}`}>{p.respuesta.tipo === 'expresion' ? `Su expresión${p.respuesta.pide ? ` (${p.respuesta.pide} = …)` : ''}` : 'Su resultado'}</label>
          <input
            id={`rs-${idXp}-${p.id}`}
            class="campo40 corto"
            autocomplete="off"
            value={pi.respuesta ?? ''}
            readonly={entregado || bloqueado}
            onchange={(e) => cambiar(p.id, { respuesta: (e.currentTarget as HTMLInputElement).value.slice(0, 500) })}
            data-respuesta
          />
          {#if p.respuesta.tipo === 'numero' && p.respuesta.unidad}<span class="u40p">{p.respuesta.unidad}</span>{/if}
        </div>
      {/if}
      {#if !entregado && !pi.solucion && !bloqueado}
        <button type="button" class="boton fantasma pequeno" onclick={() => verSolucion(p)} data-solucion-boton>Ver la solución (esta parte no dará XP)</button>
      {/if}
      {#if pi.solucion || entregado}
        <div class="solucion40" data-solucion>
          <p class="et40">Solución{pi.solucion && (!intento.entregado || pi.solucion < intento.entregado) ? ' (vista antes de entregar: sin XP)' : ''}</p>
          <p><Texto40 s={p.solucion} {valor} /></p>
          {#if p.respuesta?.tipo === 'numero'}<p class="suave40p">El modelo da {formatoValor(v[p.respuesta.calculo] ?? NaN, p.respuesta.unidad, 3, false)}.</p>{/if}
        </div>
      {/if}
      {#if entregado}
        <fieldset class="rubrica40" data-rubrica>
          <legend>Rúbrica</legend>
          {#each p.rubrica as c (c.id)}
            <div class="criterio40" data-criterio={c.id}>
              <span class="crit40"><Texto40 s={c.criterio} {valor} /> <span class="pts40">({c.puntos})</span></span>
              {#if c.auto}
                <span class="auto40" class:bien={pi.auto?.[c.id]} data-auto={pi.auto?.[c.id] ? 'si' : 'no'}>{pi.auto?.[c.id] ? 'Cumplido (lo comprueba la app)' : 'No cumplido (lo comprueba la app)'}</span>
              {:else}
                <span class="opciones40p" role="group" aria-label={`Autoevaluación: ${c.criterio}`}>
                  {#each [[1, 'Cumplido'], [0.5, 'A medias'], [0, 'No']] as [x, t] (x)}
                    <button type="button" aria-pressed={pi.autoevaluacion?.[c.id] === x} disabled={evaluado} onclick={() => autoevaluar(p, c.id, x as 0 | 0.5 | 1)} data-autoevaluar={x}>{t}</button>
                  {/each}
                </span>
              {/if}
            </div>
          {/each}
        </fieldset>
      {/if}
    </li>
  {/each}
</ol>

<div class="acciones40p" aria-live="polite">
  {#if !entregado}
    <button type="button" class="boton primario" onclick={entregar} disabled={bloqueado} data-entregar>Entregar</button>
  {:else if !evaluado}
    <button type="button" class="boton primario" onclick={terminar} disabled={!completa} data-terminar-correccion>Terminar la corrección</button>
    {#if !completa}<span class="suave40p">Puntúe cada criterio con la solución delante.</span>{/if}
  {:else}
    <p class="nota40p" data-nota>Nota: {String(nota.puntos).replace('.', ',')} de {nota.total}{intento.fueraDeTiempo ? ' · entregado fuera de tiempo' : ''}</p>
  {/if}
</div>

<style>
  .partes40 {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 18px;
  }
  .parte40 {
    padding: 14px 18px;
    border-radius: 16px;
    background: var(--superficie-2);
    border: 1px solid var(--linea);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .enun40 {
    margin: 0;
    line-height: 1.5;
  }
  .pts40 {
    color: var(--tinta-suave);
    font-size: 13px;
  }
  .et40 {
    margin: 0;
    font-size: 13px;
    font-weight: 600;
    color: var(--tinta-suave);
  }
  .campo40 {
    width: 100%;
    box-sizing: border-box;
    min-height: 48px;
    padding: 8px 12px;
    border-radius: 12px;
    border: 1px solid var(--tinta-tenue);
    background: var(--fondo);
    color: var(--tinta);
    font: 400 15px var(--sans);
  }
  .campo40.corto {
    width: 240px;
    max-width: 100%;
    font-family: var(--mono);
  }
  .fila40p {
    display: flex;
    gap: 8px;
    align-items: center;
    flex-wrap: wrap;
  }
  .u40p {
    font-family: var(--mono);
  }
  .solucion40 {
    padding: 10px 12px;
    border-radius: 12px;
    background: var(--acento-tinte);
  }
  .solucion40 p {
    margin: 0;
    line-height: 1.45;
  }
  .rubrica40 {
    border: 1px solid var(--linea);
    border-radius: 12px;
    padding: 10px 12px;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .criterio40 {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
  }
  .crit40 {
    flex: 1;
    min-width: 200px;
  }
  .auto40 {
    font-size: 13px;
    font-weight: 600;
    color: var(--mal-texto);
  }
  .auto40.bien {
    color: var(--bien-texto);
  }
  .opciones40p {
    display: inline-flex;
    gap: 6px;
  }
  .opciones40p button {
    min-height: 48px;
    padding: 0 12px;
    border-radius: 999px;
    border: 1px solid var(--linea);
    background: var(--fondo);
    color: var(--tinta);
    font: 500 14px var(--sans);
  }
  .opciones40p button[aria-pressed='true'] {
    border: 2px solid var(--acento);
    background: var(--acento-tinte);
  }
  .acciones40p {
    display: flex;
    gap: 10px;
    align-items: center;
    flex-wrap: wrap;
    margin-top: 10px;
  }
  .suave40p {
    margin: 0;
    font-size: 13px;
    color: var(--tinta-suave);
  }
  .nota40p {
    margin: 0;
    font-weight: 600;
    font-size: 18px;
  }
</style>
