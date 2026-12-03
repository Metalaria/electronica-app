<script lang="ts">
  // 2.5 (point 5 of the nine, app25b): «Banco» (#/banco), the one entry of the bench. Laboratory, practices, the bench
  // itself, the guided assemblies, «Caracterizar el banco» and the instruments' lessons were separate entries; here
  // they are gathered by what the reader wants to do, ordered by the instruments connected now
  // (lib/banco25b/banco.ts). Every former route is unchanged and is where these links lead.
  //   #/banco             this page
  //   #/banco/empezar     the first run of the bench (point 1, PrimerArranque.svelte)
  //   #/banco/pantalla    this page with the full-screen view open over it (point 3, PantallaBanco.svelte)
  //   #/banco/registros   «Abrir registros de fnlink.py» (componentes/banco24/b/AbrirRegistros.svelte)
  import { app } from '../../lib/estado.svelte';
  import { ruta } from '../../lib/ruta.svelte';
  import { brymenReal } from '../../lib/brymen-real/conexion.svelte';
  import { fnirsiReal } from '../../lib/fnirsi-real/conexion.svelte';
  import { textoModo } from '../../lib/fnirsi-real/protocolo';
  import { estadoPerfil } from '../../lib/banco24/perfil.svelte';
  import { PRACTICAS } from '../instrumentos/practicas/practicas';
  import { ordenarIntenciones, situacionAparato, subrutaBanco, type IdIntencion } from '../../lib/banco25b/banco';
  import { modoFnirsi } from '../../lib/banco25b/pantalla';
  import { PASOS, TITULO_PASO, avance, textoAvance } from '../../lib/banco25b/primer-arranque';
  import { arranque, estadoArranque } from '../../lib/banco25b/primer-arranque.svelte';
  import { vigilarArranque } from '../../lib/banco25b/vigilar.svelte';
  import PrimerArranque from './PrimerArranque.svelte';
  import PantallaBanco from './PantallaBanco.svelte';

  vigilarArranque();

  const sub = $derived(subrutaBanco(ruta.ancla));
  const bm = brymenReal;
  const fn = fnirsiReal;

  const sitBm = $derived(situacionAparato(bm));
  const sitFn = $derived(situacionAparato(fn));
  const nPerfil = $derived(Object.keys(estadoPerfil.items).length);
  const intenciones = $derived(ordenarIntenciones({ brymen: sitBm, fnirsi: sitFn, perfilVacio: estadoPerfil.listo ? nPerfil === 0 : null }));

  const e = $derived(estadoArranque());
  const av = $derived(avance(e));
  const empezado = $derived(av.hechos + av.saltados > 0);

  const modo = $derived(modoFnirsi({ conectado: fn.estado === 'conectado', numero: fn.modoNumero, modo: fn.modo, texto: textoModo }));

  const ESTADO_BM: Record<string, string> = {
    desconectado: 'Sin conectar',
    conectando: 'Conectando…',
    conectado: 'Conectado',
    'sin-respuesta': 'Conectado, sin respuesta',
    error: 'No se pudo conectar',
  };
  const ESTADO_FN: Record<string, string> = {
    desconectado: 'Sin conectar',
    conectando: 'Conectando…',
    conectado: 'Conectado',
    reconectando: 'Reconectando…',
    error: 'No se pudo conectar',
  };

  const capitulo = $derived(String(app.indice?.partes['cap22']?.num ?? '21'));
  const tituloParte = (id: string, defecto: string) => app.indice?.partes[id]?.titulo ?? defecto;

  /** The ways of doing a practice of the book, the one that uses the connected Brymen first. */
  const formas = $derived.by(() => {
    const f = [
      { id: 'banco', texto: 'En el banco', href: (n: number) => `#/instrumentos/practica/${n}` },
      { id: 'laboratorio', texto: 'Laboratorio guiado', href: (n: number) => `#/instrumentos/laboratorio/${n}` },
      { id: 'montaje', texto: 'En su protoboard', href: (n: number) => `#/instrumentos/montaje/${n}` },
      { id: 'virtual', texto: 'En la protoboard virtual', href: (n: number) => `#/protoboard/practica/${n}` },
    ];
    return sitBm === 'conectado' ? [f[2]!, f[0]!, f[1]!, f[3]!] : f;
  });

  const abierta = $derived(sub === 'pantalla');
  function cerrarPantalla() {
    location.replace('#/banco');
  }
  const INTENCION_ID: Record<IdIntencion, string> = { aprender: 'bn-aprender', montar: 'bn-montar', medir: 'bn-medir', registros: 'bn-registros' };
</script>

<svelte:head><title>{sub === 'registros' ? 'Abrir registros · ' : ''}Banco · Electrónica Práctica Avanzada</title></svelte:head>

<div class="pagina21 banco" data-banco={sub}>
  {#if sub === 'empezar'}
    <PrimerArranque />
  {:else if sub === 'registros'}
    <div class="secciones21">
      <nav class="miga" aria-label="Ruta"><a href="#/banco">Banco</a> › <span>Abrir registros</span></nav>
      <header class="cabeza21">
        <h1 class="titulo21">Abrir registros</h1>
        <p class="nota21">Los ficheros que escribe fnlink.py (multímetros, barridos, tablas del generador y registros del osciloscopio), leídos aquí con los análisis de «Caracterizar el banco».</p>
      </header>
      <p class="nota21">Lo que mide la aplicación con sus aparatos está en el <a href="#/instrumentos/cuaderno">cuaderno de banco</a>.</p>
      {#await import('../banco24/b/AbrirRegistros.svelte') then A}<A.default />{/await}
    </div>
  {:else}
    <div class="secciones21">
      <header class="cabeza21">
        <h1 class="titulo21">Banco</h1>
        <p class="nota21">
          Sus aparatos, las prácticas del libro y la medida de su banco, en un solo sitio, ordenado por lo que tiene conectado. Lo que estaba en
          Instrumentos sigue en las mismas direcciones (los enlaces y los QR del libro llevan al mismo sitio).
        </p>
      </header>

      <section class="seccion21" aria-labelledby="bn-aparatos">
        <h2 class="etiqueta21" id="bn-aparatos">Sus aparatos</h2>
        <ul class="filas21" data-aparatos>
          <li class="fila21" data-aparato="brymen" data-situacion={sitBm}>
            <span class="fila21-texto">
              <span class="fila21-titulo">Brymen BM869s</span>
              <span class="fila21-sub">{sitBm === 'no-disponible' ? 'Esta plataforma no puede leer su cable BU-86X.' : (ESTADO_BM[bm.estado] ?? '') + (bm.mensaje && bm.estado !== 'conectado' ? `: ${bm.mensaje}` : '.')}</span>
            </span>
            {#if bm.disponible}
              {#if bm.estado === 'desconectado' || bm.estado === 'error'}
                <button type="button" class="boton pequeno" onclick={() => void bm.conectar()} aria-label="Conectar el Brymen" data-conectar-brymen>Conectar</button>
              {:else}
                <button type="button" class="boton pequeno" onclick={() => void bm.desconectar()} aria-label="Desconectar el Brymen">Desconectar</button>
              {/if}
            {/if}
          </li>
          <li class="fila21" data-aparato="fnirsi" data-situacion={sitFn}>
            <span class="fila21-texto">
              <span class="fila21-titulo">FNIRSI 2C53T</span>
              <span class="fila21-sub">
                {#if sitFn === 'no-disponible'}
                  Esta plataforma no puede leer su enlace USB.
                {:else}
                  {ESTADO_FN[fn.estado] ?? ''}{fn.estado === 'conectado' && fn.info ? ` (enlace: parche ${fn.info.parche}${fn.mantiene ? ', mantenido al cambiar de modo' : ''})` : ''}{modo ? `; está ${modo}` : ''}.{fn.mensaje && fn.estado !== 'conectado' ? ` ${fn.mensaje}` : ''}
                {/if}
              </span>
            </span>
            {#if fn.disponible}
              {#if fn.estado === 'desconectado' || fn.estado === 'error'}
                <button type="button" class="boton pequeno" onclick={() => void fn.conectar()} aria-label="Conectar el FNIRSI" data-conectar-fnirsi-banco>Conectar</button>
              {:else}
                <button type="button" class="boton pequeno" onclick={() => void fn.desconectar()} aria-label="Desconectar el FNIRSI">Desconectar</button>
              {/if}
            {/if}
          </li>
        </ul>
        {#if bm.disponible || fn.disponible}<a class="boton primario" href="#/banco/pantalla" data-vista-banco>Vista de banco a pantalla completa</a>{/if}
      </section>

      {#if arranque.listo}
        <section class="seccion21 arranque" aria-labelledby="bn-arranque" data-arranque-tarjeta={e.terminado ? 'terminado' : empezado ? 'empezado' : 'nuevo'}>
          <h2 class="subtitulo21" id="bn-arranque">Primer arranque del banco</h2>
          {#if e.terminado}
            <p class="nota21">Lo terminó: {textoAvance(av)}.</p>
            <a class="boton" href="#/banco/empezar" data-arranque-ir>Repasar el primer arranque</a>
          {:else}
            <p class="nota21">
              {#if empezado}
                {textoAvance(av)}. Lo dejó en «{TITULO_PASO[e.paso]}».
              {:else}
                Conectar sus aparatos, comprobar el enlace del FNIRSI y hacer las prácticas M.6 y M.8 para el perfil de su banco: {PASOS.length} pasos, que puede saltar
                y retomar cuando quiera.
              {/if}
            </p>
            <a class="boton primario" href="#/banco/empezar" data-arranque-ir>{empezado ? 'Seguir donde lo dejó' : 'Empezar'}</a>
          {/if}
        </section>
      {/if}

      {#each intenciones as it (it.id)}
        <section class="seccion21" aria-labelledby={INTENCION_ID[it.id]} data-intencion={it.id}>
          <h2 class="subtitulo21" id={INTENCION_ID[it.id]}>{it.titulo}</h2>
          {#if it.porque}<p class="nota21" data-porque>{it.porque}</p>{/if}
          {#if it.id === 'aprender'}
            <ul class="filas21">
              <li>
                <a class="fila21" href="#/leccion/brymen/brymen-primer-contacto">
                  <span class="fila21-texto"><span class="fila21-titulo">{tituloParte('brymen', 'Aprenda a usar el Brymen BM869s')}</span><span class="fila21-sub">Lecciones con el Brymen dibujado: rueda, botones y pantalla.</span></span>
                  <span class="fila21-fin" aria-hidden="true">›</span>
                </a>
              </li>
              <li>
                <a class="fila21" href="#/leccion/fnirsi/fnirsi-primer-contacto">
                  <span class="fila21-texto"><span class="fila21-titulo">{tituloParte('fnirsi', 'Aprenda a usar el FNIRSI 2C53T')}</span><span class="fila21-sub">Lecciones con el FNIRSI dibujado: teclas, paneles, multímetro y generador.</span></span>
                  <span class="fila21-fin" aria-hidden="true">›</span>
                </a>
              </li>
              <li>
                <a class="fila21" href="#/cursos/taller">
                  <span class="fila21-texto"><span class="fila21-titulo">Curso «Taller e instrumentos»</span><span class="fila21-sub">Las dos partes anteriores con el resto del curso.</span></span>
                  <span class="fila21-fin" aria-hidden="true">›</span>
                </a>
              </li>
            </ul>
          {:else if it.id === 'montar'}
            <p class="nota21">Las doce prácticas del capítulo {capitulo}; cada una de cuatro maneras.</p>
            <div class="practicas" data-practicas-libro>
              {#each PRACTICAS as p (p.n)}
                <details class="plegable21" data-practica-libro={p.n}>
                  <summary><span><span class="n">{p.n}</span> {p.titulo}</span></summary>
                  <ul class="formas">
                    {#each formas as f (f.id)}
                      <li><a href={f.href(p.n)} data-forma={f.id}>{f.texto}</a></li>
                    {/each}
                  </ul>
                </details>
              {/each}
            </div>
            <ul class="filas21">
              <li>
                <a class="fila21" href="#/instrumentos">
                  <span class="fila21-texto"><span class="fila21-titulo">Todas las prácticas del capítulo {capitulo} y el banco libre</span><span class="fila21-sub">La página de siempre de los instrumentos.</span></span>
                  <span class="fila21-fin" aria-hidden="true">›</span>
                </a>
              </li>
              <li>
                <a class="fila21" href="#/instrumentos/libre">
                  <span class="fila21-texto"><span class="fila21-titulo">Banco libre</span><span class="fila21-sub">Cualquier circuito del simulador en el banco.</span></span>
                  <span class="fila21-fin" aria-hidden="true">›</span>
                </a>
              </li>
            </ul>
          {:else if it.id === 'medir'}
            <ul class="filas21">
              <li>
                <a class="fila21" href="#/instrumentos/caracterizar" data-ir-caracterizar>
                  <span class="fila21-texto">
                    <span class="fila21-titulo">Caracterizar el banco</span>
                    <span class="fila21-sub">Las diez prácticas del apéndice M.{estadoPerfil.listo ? (nPerfil ? ` Su perfil tiene ${nPerfil} ${nPerfil === 1 ? 'resultado' : 'resultados'}.` : ' Su perfil todavía está vacío.') : ''}</span>
                  </span>
                  <span class="fila21-fin" aria-hidden="true">›</span>
                </a>
              </li>
              <li>
                <a class="fila21" href="#/instrumentos/caracterizar/6">
                  <span class="fila21-texto"><span class="fila21-titulo">Práctica M.6: lo que da de verdad el generador</span><span class="fila21-sub">La recta de la tabla y la resistencia de salida.</span></span>
                  <span class="fila21-fin" aria-hidden="true">›</span>
                </a>
              </li>
              <li>
                <a class="fila21" href="#/instrumentos/caracterizar/8">
                  <span class="fila21-texto"><span class="fila21-titulo">Práctica M.8: el generador como fuente programable</span><span class="fila21-sub">El barrido de continua con los dos multímetros.</span></span>
                  <span class="fila21-fin" aria-hidden="true">›</span>
                </a>
              </li>
            </ul>
          {:else}
            <ul class="filas21">
              <li>
                <a class="fila21" href="#/instrumentos/cuaderno" data-ir-cuaderno>
                  <span class="fila21-texto"><span class="fila21-titulo">Cuaderno de banco</span><span class="fila21-sub">Todo lo que ha medido con sus aparatos, en una sola línea de tiempo.</span></span>
                  <span class="fila21-fin" aria-hidden="true">›</span>
                </a>
              </li>
              <li>
                <a class="fila21" href="#/banco/registros" data-ir-registros>
                  <span class="fila21-texto"><span class="fila21-titulo">Abrir registros de fnlink.py</span><span class="fila21-sub">Multímetros, barridos, tablas del generador y registros del osciloscopio.</span></span>
                  <span class="fila21-fin" aria-hidden="true">›</span>
                </a>
              </li>
            </ul>
          {/if}
        </section>
      {/each}
    </div>
    <PantallaBanco {abierta} alCerrar={cerrarPantalla} />
  {/if}
</div>

<style>
  .banco {
    font-family: var(--sans);
  }
  .miga {
    color: var(--tinta-suave);
    font-size: 15px;
  }
  .seccion21 > .boton {
    align-self: flex-start;
  }
  .practicas summary .n {
    display: inline-grid;
    place-items: center;
    width: 28px;
    height: 28px;
    margin-right: 6px;
    border-radius: 50%;
    background: var(--a21-tinte);
    color: var(--tinta);
    font-size: 14px;
    font-weight: 700;
  }
  .formas {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
    margin: 0;
    padding: 0 0 12px 34px;
    list-style: none;
  }
  .formas a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    color: var(--a21);
    font-weight: 600;
  }
</style>
