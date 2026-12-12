<script lang="ts">
  // 4.0 (#/clases/<curso>): the class map, as the approved mock-up «Mapa de la clase» draws it — the course and the
  // minutes, the title, the class's question with the learner's prediction (kept, compared at the end), the blocks
  // with their minutes and where the learner is (done · step n of m · pending), «Seguir», «Proyectar la clase», and
  // beside it the set-up, what is needed and where it is in the book. Under it, the course's diagnostic test, exam
  // simulation, project and misconceptions, and what this class does not have and why.
  import Check from '@lucide/svelte/icons/check';
  import { clases40, guardarPrediccion, itemClase, saltarDiagnostico } from '../../lib/clases40/almacenes.svelte';
  import { avanceBloque, comparaConMedida, dondeSeguir, estadoBloque } from '../../lib/clases40/progreso';
  import { hrefBloque, hrefCuaderno, hrefPaginaCurso, hrefRepaso, hrefTemario } from '../../lib/clases40/ruta';
  import { valorTexto, valoresCon } from '../../lib/clases40/datos';
  import type { CursoClases40 } from '../../lib/clases40/tipos';
  import Texto40 from './Texto40.svelte';
  import FiguraCita from './FiguraCita.svelte';
  import Borrador from './Borrador.svelte';
  import { AISLAMIENTO_FNIRSI } from '../../lib/clases40/widgets/seguridad';
  import { conNumerosImpresos } from '../../lib/datos';
  import { leer } from '../../lib/magnitudes';
  // 4.1: the course's classes (the syllabus), the printed pieces, the review and the lab notebook
  import { CURSO } from '../../lib/aprendizaje/cursos';
  import Impresos from '../clases41/Impresos.svelte';

  let { d }: { d: CursoClases40 } = $props();
  const clase = $derived(d.clase);
  const v = $derived(valoresCon(clase.modelo));
  const valor = $derived(valorTexto(clase.modelo, v));
  const item = $derived(itemClase(d.curso));
  const p = $derived(clase.pregunta_inicial);
  const seguir = $derived(dondeSeguir(clases40.clases, clase, d.curso));
  const indiceSeguir = $derived(seguir ? clase.bloques.findIndex((b) => b.id === seguir.bloque) : -1);
  const numeroBloque = (id: string) => clase.bloques.findIndex((b) => b.id === id) + 1;
  const bloquados = $derived(!!item?.iniciada);
  // («la compara con su medida» only when a card of the comparison measures on the bench)
  const conMedida = $derived(comparaConMedida(clase));

  let texto = $state('');
  let aviso = $state('');
  $effect(() => {
    const pr = item?.prediccion;
    if (pr && !texto) texto = pr.valor !== undefined ? String(pr.valor).replace('.', ',').replace('-', '−') : (pr.texto ?? '');
  });

  function guardarNumero() {
    if (!texto.trim()) return;
    // 4.1: a prefix or the unit may be typed («250 µ», «0,25 mV», «4k7»); the prediction is kept in the base unit
    const l = leer(texto.replace(/−/g, '-'), p.respuesta.tipo === 'numero' ? (p.respuesta.unidad ?? '') : '');
    const x = 'error' in l ? NaN : l.valor;
    if (!Number.isFinite(x)) {
      aviso = 'Escriba un número, con prefijo si quiere (por ejemplo, −100 o 250 µ).';
      return;
    }
    aviso = guardarPrediccion(d.curso, { valor: x }) ? 'Guardada.' : '';
  }
  function guardarTexto() {
    if (texto.trim()) aviso = guardarPrediccion(d.curso, { texto: texto.trim().slice(0, 2000) }) ? 'Guardada.' : '';
  }
  function elegir(k: number) {
    guardarPrediccion(d.curso, { opcion: k });
  }

  const diagnosticoPendiente = $derived(!!d.diagnostico && !clases40.diagnosticos[d.curso]?.terminado && !item?.diagnosticoSaltado && !item?.iniciada);
  const NOMBRES: Record<string, string> = { escalera: 'escalera de modelos', diseno: 'diseño con especificaciones', incertidumbre: 'medida en su banco con su incertidumbre', hoja: 'hoja de características', seguridad: 'tarjeta de seguridad', proyeccion: 'notas para proyectar' };
</script>

<div class="mapa40" data-mapa-clase={d.curso}>
  <section class="principal40">
    <div class="cabeza40">
      <p class="ante40">{d.nombreCurso} · {d.tipo === 'capitulo' ? 'Clase del temario' : 'Clase magistral'} · unos {clase.minutos} minutos</p>
      <h1 class="titulo40">{clase.titulo}</h1>
    </div>
    <Borrador estado={d.estado} />

    {#if diagnosticoPendiente}
      <div class="diag40" data-diagnostico-oferta>
        <p><strong>Antes de empezar:</strong> una prueba de diagnóstico de unos {d.diagnostico!.minutos} minutos dice qué errores conviene vigilar en esta clase.</p>
        <div class="fila40">
          <a class="boton primario pequeno" href={hrefPaginaCurso(d.curso, 'diagnostico')}>Hacer la prueba</a>
          <button type="button" class="boton fantasma pequeno" onclick={() => saltarDiagnostico(d.curso)}>Ahora no</button>
        </div>
      </div>
    {/if}

    <div class="pregunta40" data-pregunta-clase>
      <p class="etiqueta40">La pregunta de la clase</p>
      <p class="enunciado40"><Texto40 s={p.texto} {valor} /></p>
      {#if p.respuesta.tipo === 'numero'}
        <div class="fila40">
          <label for="prediccion40" class="suave40">Su predicción</label>
          <input
            id="prediccion40"
            class="entrada40 corta"
            inputmode="decimal"
            autocomplete="off"
            bind:value={texto}
            readonly={bloquados}
            onchange={guardarNumero}
            onkeydown={(e) => e.key === 'Enter' && guardarNumero()}
            data-prediccion
          />
          {#if p.respuesta.unidad}<span>{p.respuesta.unidad}</span>{/if}
          <span class="suave40 nota40">
            {#if bloquados}Su predicción queda así hasta el final de la clase.{:else}La guarda la app y la compara {p.comparar_en ? `${conMedida ? 'con su medida ' : ''}en el bloque ${numeroBloque(p.comparar_en)}` : 'al final'}.{/if}
          </span>
        </div>
      {:else if p.respuesta.tipo === 'opciones'}
        <div class="opciones40" role="group" aria-label="Su predicción">
          {#each p.respuesta.opciones as o, k (k)}
            <button type="button" aria-pressed={item?.prediccion?.opcion === k} disabled={bloquados} onclick={() => elegir(k)}><Texto40 s={o.texto} {valor} /></button>
          {/each}
        </div>
      {:else}
        <label for="prediccion40" class="suave40">Su predicción, con su porqué</label>
        <textarea id="prediccion40" class="entrada40" rows="2" bind:value={texto} readonly={bloquados} onchange={guardarTexto} data-prediccion></textarea>
      {/if}
      <p class="solo-lector" aria-live="polite">{aviso}</p>
    </div>

    <ol class="bloques40" aria-label="Bloques de la clase">
      {#each clase.bloques as b, i (b.id)}
        {@const e = estadoBloque(clases40.clases, d.curso, b)}
        {@const a = avanceBloque(clases40.clases, d.curso, b)}
        <li>
          <a class="bloque40" class:actual={i === indiceSeguir} class:hecho={e === 'hecho'} href={hrefBloque(d.curso, b.id)} data-bloque40={b.id} data-estado={e}>
            <span class="num40" aria-hidden="true">{#if e === 'hecho'}<Check size={18} strokeWidth={3} />{:else}{i + 1}{/if}</span>
            <span class="texto40">
              <span class="tit40">{b.id === 'cierre' ? '' : `${i + 1} · `}<Texto40 s={b.titulo} {valor} /></span>
              <span class="sub40">{b.minutos} min · <Texto40 s={b.resumen} {valor} /></span>
            </span>
            <span class="est40">
              {#if e === 'hecho'}Hecho{:else if e === 'en-curso' && b.id !== 'cierre'}Paso {Math.min(a.hechas + 1, a.total)} de {a.total}{/if}
              <span class="solo-lector">{e === 'pendiente' ? 'Pendiente' : ''}</span>
            </span>
          </a>
        </li>
      {/each}
    </ol>

    <div class="acciones40">
      {#if seguir}
        <a class="boton primario" href={hrefBloque(d.curso, seguir.bloque, seguir.n)} data-seguir-clase>
          {item?.iniciada ? `Seguir con el bloque ${indiceSeguir + 1}` : 'Empezar la clase'}
        </a>
      {:else}
        <a class="boton primario" href={hrefBloque(d.curso, clase.bloques[0]!.id)} data-seguir-clase>Repasar la clase</a>
      {/if}
      <a class="boton" href={hrefPaginaCurso(d.curso, 'proyeccion')} data-proyectar>Proyectar la clase</a>
      <span class="suave40 nota40">Se guarda dónde lo deja: puede retomarla otro día.</span>
    </div>
  </section>

  <aside class="lado40" aria-label="Para esta clase">
    {#if clase.montaje}
      <div class="caja40">
        <h2>El montaje</h2>
        {#if clase.montaje.figura}<FiguraCita {d} clave={clase.montaje.figura} />{/if}
        <p class="suave40"><Texto40 s={clase.montaje.texto} {valor} /></p>
      </div>
    {/if}
    {#if clase.material}
      <div class="caja40">
        <h2>Lo que necesita</h2>
        <p class="suave40"><Texto40 s={clase.material} {valor} /></p>
        {#if /FNIRSI/i.test(clase.material)}<p class="suave40" data-aislamiento-fnirsi>{conNumerosImpresos(AISLAMIENTO_FNIRSI)}</p>{/if}
      </div>
    {/if}
    {#if clase.en_el_libro.length}
      <div class="caja40">
        <h2>En el libro</h2>
        {#each clase.en_el_libro as e, k (`${k}:${e.parte}#${e.ancla}`)}
          <a href={`#/${e.parte}${e.ancla ? `/${e.ancla}` : ''}`}><Texto40 s={e.texto} {valor} /></a>
        {/each}
      </div>
    {/if}
    <div class="caja40" data-del-curso>
      <h2>{d.tipo === 'capitulo' ? 'De esta clase' : 'Del curso'}</h2>
      {#if d.diagnostico}<a href={hrefPaginaCurso(d.curso, 'diagnostico')}>Prueba de diagnóstico</a>{/if}
      {#if d.examen}<a href={hrefPaginaCurso(d.curso, 'examen')}>Simulacro de examen · {d.examen.minutos} min</a>{/if}
      {#if d.proyecto}<a href={hrefPaginaCurso(d.curso, 'proyecto')}>Proyecto: <Texto40 s={d.proyecto.titulo} {valor} /></a>{/if}
      {#if d.errores}<a href={hrefPaginaCurso(d.curso, 'errores')}>Errores que vigilar</a>{/if}
    </div>
    <!-- 4.1: the course's classes — from a course class its syllabus; from a chapter's, the syllabus of each course that lists it -->
    <div class="caja40" data-temario-enlaces>
      <h2>{d.tipo === 'capitulo' ? 'En el curso' : 'Las clases del curso'}</h2>
      {#if d.tipo === 'capitulo'}
        {#each d.cursos ?? [] as c (c)}<a href={hrefTemario(c)} data-temario-de={c}>Las clases de {CURSO.get(c)?.nombre ?? c}</a>{/each}
      {:else}
        <a href={hrefTemario(d.curso)} data-temario-de={d.curso}>Esta clase y una por {CURSO.get(d.curso)?.unidades === 'consolas' ? 'consola' : 'capítulo'}</a>
      {/if}
      <a href={hrefRepaso()}>Repaso de los errores de concepto</a>
      <a href={hrefCuaderno()}>Cuaderno de laboratorio</a>
    </div>
    <div class="caja40">
      <h2>Para imprimir</h2>
      <Impresos {d} />
    </div>
    {#if Object.keys(clase.no_aplica).length}
      <div class="caja40" data-no-aplica>
        <h2>Lo que esta clase no tiene</h2>
        {#each Object.entries(clase.no_aplica) as [k, t] (k)}
          <p class="suave40"><strong>{NOMBRES[k] ?? k}:</strong> <Texto40 s={t} {valor} /></p>
        {/each}
      </div>
    {/if}
  </aside>
</div>

<style>
  .mapa40 {
    display: flex;
    gap: 28px;
    padding: 32px 40px;
    box-sizing: border-box;
    max-width: 1240px;
  }
  .principal40 {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .lado40 {
    width: 300px;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  @media (max-width: 899px) {
    .mapa40 {
      flex-direction: column;
      padding: 20px 16px;
    }
    .lado40 {
      width: auto;
    }
  }
  .cabeza40 {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .ante40 {
    margin: 0;
    font-size: 13px;
    color: var(--tinta-suave);
  }
  .titulo40 {
    margin: 0;
    font-family: var(--titular);
    font-size: clamp(26px, 4vw, 34px);
    font-weight: 600;
    line-height: 1.15;
  }
  .pregunta40 {
    background: var(--acento-tinte);
    border: 1px solid var(--acento-borde);
    border-radius: 20px;
    padding: 20px 24px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .etiqueta40 {
    margin: 0;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--acento);
  }
  .enunciado40 {
    margin: 0;
    font-family: var(--titular);
    font-size: 19px;
    line-height: 1.35;
  }
  .fila40 {
    display: flex;
    gap: 10px;
    align-items: center;
    flex-wrap: wrap;
  }
  .suave40 {
    color: var(--tinta-suave);
    font-size: 14px;
    line-height: 1.5;
    margin: 0;
  }
  .nota40 {
    font-size: 13px;
  }
  .entrada40 {
    min-height: 48px;
    box-sizing: border-box;
    padding: 0 12px;
    border-radius: 12px;
    border: 1px solid var(--tinta-tenue);
    background: var(--fondo);
    color: var(--tinta);
    font: 500 16px var(--mono);
    width: 100%;
  }
  textarea.entrada40 {
    padding: 10px 12px;
    font: 400 15px var(--sans);
  }
  .entrada40.corta {
    width: 110px;
  }
  .opciones40 {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .opciones40 button {
    min-height: 48px;
    text-align: left;
    padding: 10px 14px;
    border-radius: 14px;
    border: 1px solid var(--linea);
    background: var(--fondo);
    color: var(--tinta);
    font: 400 15px var(--sans);
  }
  .opciones40 button[aria-pressed='true'] {
    border: 2px solid var(--acento);
  }
  .diag40 {
    padding: 14px 18px;
    border-radius: 16px;
    background: var(--superficie-2);
    border: 1px solid var(--linea);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .diag40 p {
    margin: 0;
  }
  .bloques40 {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .bloque40 {
    display: flex;
    gap: 14px;
    align-items: center;
    padding: 10px 18px;
    min-height: 56px;
    border-radius: 16px;
    background: var(--superficie-2);
    border: 1px solid var(--linea);
    color: var(--tinta);
    text-decoration: none;
  }
  .bloque40.actual {
    border: 2px solid var(--acento);
  }
  .bloque40:focus-visible {
    outline: 3px solid var(--acento);
    outline-offset: 2px;
  }
  .num40 {
    width: 32px;
    height: 32px;
    flex-shrink: 0;
    border-radius: 50%;
    border: 2px solid var(--tinta-tenue);
    color: var(--tinta-suave);
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 700;
    box-sizing: border-box;
  }
  .actual .num40 {
    background: var(--acento);
    border-color: var(--acento);
    color: var(--sobre-acento);
  }
  .hecho .num40 {
    background: var(--bien);
    border-color: var(--bien);
    color: var(--sobre-acento);
  }
  .texto40 {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .tit40 {
    font-weight: 600;
  }
  .sub40 {
    font-size: 13px;
    color: var(--tinta-suave);
  }
  .est40 {
    font-size: 13px;
    color: var(--acento);
    white-space: nowrap;
  }
  .hecho .est40 {
    color: var(--bien-texto);
  }
  .acciones40 {
    display: flex;
    gap: 12px;
    align-items: center;
    flex-wrap: wrap;
  }
  .caja40 {
    background: var(--superficie-2);
    border: 1px solid var(--linea);
    border-radius: 20px;
    padding: 18px 20px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .caja40 h2 {
    margin: 0;
    font-family: var(--titular);
    font-size: 17px;
  }
  .caja40 a {
    font-size: 14px;
    display: inline-block;
    padding: 4px 0;
    line-height: 1.5;
  }
</style>
