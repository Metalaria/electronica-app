<script lang="ts">
  // 4.1 (owner's point 7, #/clases/cuaderno): the lab notebook of the classes — every measurement made in a class, with
  // its uncertainty, the references it was compared with and the verdict, by class and in time order; exported as a lab
  // report (PDF, the machinery of the printed pieces: lib/clases41/impresos-app.ts). Measurements made before 4.1 (the
  // result each card keeps) are listed as such, without references.
  import { onMount } from 'svelte';
  import FileDown from '@lucide/svelte/icons/file-down';
  import { clases40, cargarClases40 } from '../../lib/clases40/almacenes.svelte';
  import { cargarCursoClases, tarjetaDe } from '../../lib/clases40/datos';
  import { hrefClase, hrefClases } from '../../lib/clases40/ruta';
  import type { CursoClases40 } from '../../lib/clases40/tipos';
  import { cargarCuaderno41, cuaderno41, quitarEntrada } from '../../lib/clases41/cuaderno.svelte';
  import { VEREDICTO, documentoCuaderno, idEntradaCuaderno, resultadosSinEntrada, valorConU, type EntradaCuadernoClase } from '../../lib/clases41/cuaderno';
  import { analizarTexto, textoPlano } from '../../lib/leccion11/texto';

  let clases = $state<Record<string, CursoClases40 | null>>({});
  let listo = $state(false);
  let filtro = $state('');
  let trabajando = $state(false);
  let mensaje = $state('');
  let fallo = $state(false);

  const plano = (s: string) => textoPlano(analizarTexto(s), (id) => id);
  const entradas = $derived(Object.values(cuaderno41.entradas).sort((a, b) => a.t - b.t));
  const antiguas = $derived(
    resultadosSinEntrada(clases40.clases, entradas).map((x) => {
      const d = clases[x.clave];
      const t = d ? tarjetaDe(d, x.tarjeta) : null;
      return { ...x, clase: d ? `${d.nombreCurso} · ${plano(d.clase.titulo)}` : x.clave, titulo: t ? plano(t.titulo) : x.tarjeta };
    }),
  );
  /** The classes the notebook has something of, for the filter (key → name). */
  const conMedidas = $derived([...new Map([...entradas.map((e) => [e.clave, e.clase] as const), ...antiguas.map((a) => [a.clave, a.clase] as const)])]);
  const vistas = $derived(filtro ? entradas.filter((e) => e.clave === filtro) : entradas);
  const vistasAntiguas = $derived(filtro ? antiguas.filter((a) => a.clave === filtro) : antiguas);

  onMount(() => {
    void (async () => {
      await Promise.all([cargarClases40(), cargarCuaderno41()]);
      const claves = [...new Set([...Object.keys(clases40.clases).filter((k) => k.includes('/')).map((k) => k.split('/')[0]!)])];
      const r: Record<string, CursoClases40 | null> = {};
      await Promise.all(claves.map((c) => cargarCursoClases(c).then((d) => (r[c] = d)).catch(() => (r[c] = null))));
      clases = r;
      listo = true;
    })();
  });

  async function exportar() {
    if (trabajando) return;
    trabajando = true;
    fallo = false;
    mensaje = 'Preparando el informe…';
    // (the module is loaded inside the try: a chunk that does not load says so and frees the button; finding 9)
    let m: typeof import('../../lib/clases41/impresos-app') | null = null;
    try {
      m = await import('../../lib/clases41/impresos-app');
      const nombre = filtro ? (conMedidas.find(([k]) => k === filtro)?.[1] ?? '') : '';
      const doc = documentoCuaderno(vistas, vistasAntiguas, { fecha: Date.now(), titulo: nombre ? `Informe de prácticas: ${nombre}` : 'Informe de prácticas' });
      const archivo = `${(nombre ? `Informe de prácticas — ${nombre}` : 'Informe de prácticas').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100)}.pdf`;
      const h = await m.exportarDocumento(doc, archivo);
      mensaje = m.mensajeHecho(h) + (h.faltan.length ? ` Atención: ${h.faltan.length} ${h.faltan.length === 1 ? 'carácter sale' : 'caracteres salen'} como «?».` : '') + (h.fallidos.length ? ` ${m.avisoFiguras(h.fallidos.length)}` : '');
    } catch (e) {
      fallo = true;
      mensaje = m ? m.mensajeFallo(e) : MENSAJE_SIN_MODULO;
    } finally {
      trabajando = false;
    }
  }
  const MENSAJE_SIN_MODULO = 'No se pudo hacer el PDF: no se ha podido cargar esta parte de la aplicación (¿sin conexión?). Vuelva a intentarlo.';
  /** «Quitar» asks once: the entry whose removal is being confirmed. */
  let quitando = $state<string | null>(null);
  const fecha = (t: number) => new Date(t).toLocaleString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const grupos = (es: EntradaCuadernoClase[]) => {
    const m = new Map<string, EntradaCuadernoClase[]>();
    for (const e of es) m.set(e.clase, [...(m.get(e.clase) ?? []), e]);
    return [...m];
  };
</script>

<div class="pagina21 cuaderno41" data-cuaderno41>
  <header class="cabeza21">
    <p class="antetitulo21"><a href={hrefClases()}>Clases</a> · Cuaderno</p>
    <h1 class="titulo21">Cuaderno de laboratorio de las clases</h1>
    <p class="subtitulo21">Cada medida que hace en una clase, con su incertidumbre, aquello con lo que se comparó y el veredicto. Se exporta como informe de prácticas, en PDF.</p>
  </header>

  {#if !listo}
    <p aria-live="polite">Cargando el cuaderno…</p>
  {:else}
    <div class="barra41">
      {#if conMedidas.length > 1}
        <label class="campo41">
          <span>Clase</span>
          <select bind:value={filtro} data-cuaderno-filtro>
            <option value="">Todas</option>
            {#each conMedidas as [k, n] (k)}<option value={k}>{n}</option>{/each}
          </select>
        </label>
      {/if}
      <button type="button" class="boton primario pequeno" disabled={trabajando} onclick={() => void exportar()} data-cuaderno-exportar>
        <FileDown size={16} aria-hidden="true" />
        {trabajando ? 'Preparando…' : 'Exportar el informe de prácticas'}
      </button>
    </div>
    <p class="suave41" class:fallo role={fallo ? 'alert' : 'status'} data-cuaderno-estado>{mensaje}</p>

    {#if !vistas.length && !vistasAntiguas.length}
      <p class="nota21" data-cuaderno-vacio>Todavía no hay medidas: se anotan solas al medir en una tarjeta de banco de una clase («Su medida, con su incertidumbre», la fila de su banco de una escalera o de un diseño).</p>
    {/if}
    {#each grupos(vistas) as [clase, es] (clase)}
      <section class="caja40 grupo41">
        <h2><a href={hrefClase(es[0]!.clave)}>{clase}</a></h2>
        <ol class="medidas41">
          {#each es as e (`${e.clave}/${e.tarjeta}/${e.t}`)}
            {@const id = idEntradaCuaderno(e.clave, e.tarjeta, e.t)}
            <li data-cuaderno-entrada={`${e.clave}/${e.tarjeta}`}>
              <p><strong>{e.titulo}</strong> · <span class="mono41">{valorConU(e.valor, e.incertidumbre, e.unidad, e.k)}</span> · {fecha(e.t)}{e.simulado ? ' · banco simulado: no es una medida' : ''}</p>
              {#if e.referencias?.length}
                <ul>
                  {#each e.referencias as r, i (i)}
                    {#if r.valor === null}
                      <li data-cuaderno-veredicto={r.veredicto ?? ''}>{r.rotulo}{r.texto ? `: ${r.texto}` : ''}</li>
                    {:else}
                      <li data-cuaderno-veredicto={r.veredicto ?? ''}>{r.rotulo}: <span class="mono41">{valorConU(r.valor, r.incertidumbre, r.unidad ?? e.unidad)}</span>{r.veredicto ? ` — ${VEREDICTO[r.veredicto]}` : ''}</li>
                    {/if}
                  {/each}
                </ul>
              {:else}
                <p class="suave41">Sin referencias: la tarjeta no la comparó con ningún valor.</p>
              {/if}
              {#if quitando === id}
                <p class="quitar41" role="group" aria-label="Quitar esta medida">
                  ¿Quitarla del cuaderno? No se puede deshacer.
                  <button type="button" class="boton pequeno" onclick={() => { quitarEntrada(id); quitando = null; }} data-cuaderno-quitar-si>Quitarla</button>
                  <button type="button" class="boton pequeno" onclick={() => (quitando = null)}>No</button>
                </p>
              {:else}
                <p><button type="button" class="enlace41" onclick={() => (quitando = id)} data-cuaderno-quitar={id}>Quitar</button></p>
              {/if}
            </li>
          {/each}
        </ol>
      </section>
    {/each}
    {#if vistasAntiguas.length}
      <section class="caja40 grupo41" data-cuaderno-antiguas>
        <h2>De antes de la 4.1</h2>
        <p class="suave41">Se guardaron sin sus referencias: el veredicto está en su tarjeta, en la clase.</p>
        <ul class="medidas41">
          {#each vistasAntiguas as a (`${a.clave}/${a.tarjeta}`)}
            <li><a href={hrefClase(a.clave)}>{a.clase}</a> · <strong>{a.titulo}</strong> · <span class="mono41">{valorConU(a.resultado.valor!, a.resultado.incertidumbre, a.resultado.unidad, a.resultado.k)}</span></li>
          {/each}
        </ul>
      </section>
    {/if}
  {/if}
</div>

<style>
  .barra41 {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: flex-end;
  }
  .barra41 .boton {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .campo41 {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 14px;
  }
  .campo41 select {
    min-height: 44px;
    max-width: 100%;
  }
  .suave41 {
    color: var(--tinta-suave);
    font-size: 14px;
  }
  .suave41:empty {
    display: none;
  }
  .suave41.fallo {
    color: var(--error, #b3261e);
  }
  .grupo41 {
    margin-top: 16px;
  }
  .grupo41 h2 {
    margin: 0 0 8px;
    font-size: 17px;
  }
  .medidas41 {
    margin: 0;
    padding-left: 20px;
    display: grid;
    gap: 10px;
  }
  .medidas41 p {
    margin: 0;
  }
  .mono41 {
    font-family: var(--mono, monospace);
  }
  .enlace41 {
    background: none;
    border: none;
    padding: 0;
    min-height: 44px;
    color: var(--enlace, var(--tinta-suave));
    text-decoration: underline;
    cursor: pointer;
    font: inherit;
    font-size: 14px;
  }
  .quitar41 {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    font-size: 14px;
  }
</style>
