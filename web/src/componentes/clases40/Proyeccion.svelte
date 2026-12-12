<script lang="ts">
  // 4.0 (#/clases/<curso>/proyeccion): projection mode, the presenter's view (mock-up «Modo proyección en el aula»):
  // on the left what the audience sees (the same drawing as the audience's screen), on the right only for the teacher
  // the step's script, «Si algo sale raro», which instruments are connected, the class clock, and previous · reveal ·
  // next. «Abrir la pantalla del aula» opens the audience's screen where the platform can (lib/clases40/proyeccion.ts):
  // a second window in the desktop app, a presentation or a window in the browser; on Android the audience view is
  // shown in the app itself to mirror the screen. The live readings are read here and sent to the audience.
  import { onDestroy, onMount, untrack } from 'svelte';
  import { app } from '../../lib/estado.svelte';
  import { hrefAula, hrefClase } from '../../lib/clases40/ruta';
  import {
    abrirAula,
    abrirCanal,
    abrirVentanaAula,
    prepararPresentacion,
    comoAbrirAula,
    detallePaso,
    estadoInicial,
    pasosProyeccion,
    reloj,
    revelablesDe,
    transcurrido,
    type AulaAbierta,
    type EstadoProyeccion,
    type Presentacion,
  } from '../../lib/clases40/proyeccion';
  import { aparatosConectados, lecturasProyectadas, trazasProyectadas } from '../../lib/clases40/lecturas-vivas';
  import { valorTexto, valoresCon } from '../../lib/clases40/datos';
  import { proyeccionBanco } from '../../lib/clases40/widgets/banco-aula';
  import { eleccionActual } from '../../lib/banco30/eleccion.svelte';
  import type { CursoClases40 } from '../../lib/clases40/tipos';
  import AulaVista from './AulaVista.svelte';
  import Texto40 from './Texto40.svelte';

  let { d }: { d: CursoClases40 } = $props();
  const pasos = $derived(pasosProyeccion(d.clase));
  let e: EstadoProyeccion = $state(estadoInicial(untrack(() => d.curso), app.tema));
  const det = $derived(detallePaso(d.clase, pasos[e.paso]));
  const revelables = $derived(revelablesDe(det));
  const valor = $derived(valorTexto(d.clase.modelo, valoresCon(d.clase.modelo, det.tarjeta?.fijar)));
  let ahora = $state(Date.now());
  let aula: AulaAbierta | null = $state(null);
  let presentacion: Presentacion | null = null;
  let aviso = $state('');
  let pantallaCompleta = $state(false);
  let ofrecerVentana = $state(false);
  /** A presentation started and waiting for the teacher to pick a display (no second start() meanwhile). */
  let esperando = $state(false);
  let destruido = false;
  const como = comoAbrirAula();
  /** While a presentation is waiting or connected, «Abrir la pantalla del aula» does nothing (one connection). */
  const ocupada = $derived(esperando || (aula as AulaAbierta | null)?.como === 'presentacion');
  const conectados = $derived((void ahora, aparatosConectados()));

  const canal = abrirCanal((m) => {
    if (m.tipo === 'hola' && m.curso === d.curso) enviar();
    // (Esc on the audience's screen: this window takes it out of full screen, the audience's window cannot)
    else if (m.tipo === 'salir-pantalla-completa' && m.curso === d.curso) void ponerPantallaCompleta(false);
  }, { enviar: (s) => aula?.enviar?.(s) });
  async function ponerPantallaCompleta(si: boolean) {
    if (!aula?.pantallaCompleta) return;
    await aula.pantallaCompleta(si);
    pantallaCompleta = si;
  }

  function enviar() {
    e.t = Date.now();
    e.tema = app.tema;
    canal.enviar({ tipo: 'estado', estado: $state.snapshot(e) as EstadoProyeccion });
  }
  function leerBanco() {
    // (4.1, app41 point 6: a bench card whose readings the class did not name shows those of its own measurement)
    const auto = det.proyeccion?.lecturas?.length || det.proyeccion?.trazas ? null : proyeccionBanco(det.tarjeta, eleccionActual());
    const ls = det.proyeccion?.lecturas ?? auto?.lecturas ?? [];
    e.lecturas = ls.length ? lecturasProyectadas(ls) : [];
    e.trazas = det.proyeccion?.trazas || auto?.trazas ? trazasProyectadas() : null;
    e.banco = auto ? (auto.trazas ? 'trazas' : 'lecturas') : null;
  }
  function ir(k: number) {
    e.paso = Math.max(0, Math.min(pasos.length - 1, k));
    e.revelado = 0;
    leerBanco();
    enviar();
  }
  function revelar() {
    if (e.revelado < revelables) {
      e.revelado++;
      enviar();
    }
  }
  function siguiente() {
    if (e.revelado < revelables) revelar();
    else ir(e.paso + 1);
  }
  function relojPulsar() {
    const t = Date.now();
    if (e.inicio === null) e.inicio = t;
    else if (e.pausa === null) e.pausa = t;
    else {
      e.pausado += t - e.pausa;
      e.pausa = null;
    }
    enviar();
  }
  const AVISO: Record<string, string> = {
    bloqueada: 'El navegador no ha dejado abrir la ventana: permita las ventanas emergentes de esta página y vuelva a pulsar.',
    presentacion: 'Pantalla del aula abierta en la presentación.',
    'presentacion-esperando': 'Elija la pantalla del aula en el diálogo del navegador.',
    'presentacion-cancelada': 'No se ha elegido ninguna pantalla de presentación. Puede abrir el aula en otra ventana del navegador.',
    ventana: 'Pantalla del aula abierta en otra ventana: llévela al proyector y póngala a pantalla completa.',
    'ventana-app': 'Pantalla del aula abierta en una segunda ventana de la aplicación.',
  };
  function abierta(a: AulaAbierta) {
    aula = a;
    aviso = AVISO[a.como] ?? '';
    ofrecerVentana = a.como === 'presentacion-cancelada';
    setTimeout(enviar, 600);
  }
  function abrir() {
    if (ocupada) return;
    ofrecerVentana = false;
    if (presentacion && presentacion.disponible !== false) esperando = true;
    // (called straight from the click: the presentation's start() and window.open run inside the gesture)
    abrirAula(d.curso, presentacion)
      .then(async (a) => {
        // (the projection ended meanwhile: nothing is left open behind it)
        if (destruido) return a.cerrar();
        abierta(a);
        if (a.conexion) {
          const b = await a.conexion;
          esperando = false;
          if (destruido) return b.cerrar();
          abierta(b);
          b.alCerrar?.(() => {
            if (aula !== b) return;
            aula = null;
            aviso = 'La presentación del aula se ha cerrado: puede volver a abrirla.';
          });
        } else if (a.como === 'ventana-app') pantallaCompleta = !!a.enPantallaCompleta;
      })
      .catch((x: unknown) => (aviso = `No se ha podido abrir la pantalla del aula: ${x instanceof Error ? x.message : String(x)}`))
      .finally(() => (esperando = false));
  }
  function abrirEnVentana() {
    ofrecerVentana = false;
    abierta(abrirVentanaAula(d.curso));
  }
  function teclas(ev: KeyboardEvent) {
    const t = ev.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
    if (ev.key === 'ArrowRight' || ev.key === 'PageDown') (ev.preventDefault(), siguiente());
    else if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') (ev.preventDefault(), ir(e.paso - 1));
    else if (ev.key === 'r' || ev.key === 'R') revelar();
  }
  let latido: ReturnType<typeof setInterval> | undefined;
  onMount(() => {
    presentacion = prepararPresentacion(d.curso);
    leerBanco();
    enviar();
    latido = setInterval(() => {
      ahora = Date.now();
      if (det.proyeccion?.lecturas?.length || det.proyeccion?.trazas || e.banco) leerBanco();
      enviar();
    }, 1000);
  });
  onDestroy(() => {
    destruido = true;
    clearInterval(latido);
    canal.enviar({ tipo: 'cerrar', curso: d.curso });
    canal.cerrar();
    // (the projection ends: its audience window too)
    aula?.cerrar();
  });
  const TEXTO_COMO: Record<string, string> = {
    'ventana-app': 'Se abre como segunda ventana de la aplicación.',
    presentacion: 'Se abre en una presentación (otra pantalla o un receptor) o, si no hay, en otra ventana.',
    ventana: 'Se abre en otra ventana del navegador.',
    'sin-ventanas': 'Aquí no se puede abrir una segunda pantalla: proyecte la vista del aula de la aplicación (duplicando la pantalla) y lleve el guion en otro aparato.',
  };
</script>

<svelte:window onkeydown={teclas} />

<div class="proy40" data-proyeccion={d.curso}>
  <header class="cab40p">
    <span class="pildora40">Proyectando</span>
    <span class="donde40p">{d.clase.titulo} · {det.bloque ? (det.bloque.id === 'cierre' ? 'Cierre' : `Bloque ${det.numeroBloque}`) : 'La pregunta'}</span>
    <span class="reloj40p" role="timer" data-reloj-clase>{reloj(transcurrido(e, ahora))} / {d.clase.minutos}:00</span>
  </header>
  <div class="cuerpo40p">
    <section class="aula40p" aria-label="Lo que ve el aula">
      <p class="et40p">Pantalla del aula</p>
      <AulaVista {d} {e} vista />
    </section>
    <aside class="profe40p" aria-label="Solo lo ve usted">
      <p class="et40p naranja">Solo lo ve usted</p>
      <div class="caja40p">
        <h2>Guion de este paso</h2>
        {#if det.proyeccion?.guion?.length}
          <ol>{#each det.proyeccion.guion as g (g)}<li><Texto40 s={g} {valor} /></li>{/each}</ol>
        {:else}
          <p class="suave40p">Este paso no tiene guion.</p>
        {/if}
      </div>
      {#if det.proyeccion?.si_algo_sale_raro?.length}
        <div class="caja40p">
          <h2>Si algo sale raro</h2>
          {#each det.proyeccion.si_algo_sale_raro as s (s)}<p class="suave40p"><Texto40 {s} {valor} /></p>{/each}
        </div>
      {/if}
      <div class="caja40p fila40pp" data-aparatos>
        <span class="punto40" class:si={conectados.fnirsi || conectados.brymen} aria-hidden="true"></span>
        <span>{conectados.fnirsi && conectados.brymen ? 'FNIRSI y Brymen conectados' : conectados.fnirsi ? 'FNIRSI conectado' : conectados.brymen ? 'Brymen conectado' : 'Sin aparatos conectados'}</span>
      </div>
      <div class="caja40p">
        <button type="button" class="boton" onclick={abrir} data-abrir-aula disabled={como === 'sin-ventanas' || ocupada} aria-describedby="aviso-aula40">Abrir la pantalla del aula</button>
        {#if ofrecerVentana}<button type="button" class="boton" onclick={abrirEnVentana} data-abrir-aula-ventana>Abrir en otra ventana del navegador</button>{/if}
        {#if aula?.pantallaCompleta}
          <button type="button" class="boton" onclick={() => void ponerPantallaCompleta(!pantallaCompleta)} aria-pressed={pantallaCompleta} data-pantalla-completa>
            {pantallaCompleta ? 'Quitar la pantalla completa del aula' : 'Poner el aula a pantalla completa'}
          </button>
          <p class="suave40p">En la pantalla del aula, Esc la saca de la pantalla completa.</p>
        {/if}
        <p class="suave40p">{TEXTO_COMO[como]}</p>
        <a href={hrefAula(d.curso)} class="suave40p">Vista del aula en esta ventana</a>
        <p class="suave40p" aria-live="polite" id="aviso-aula40" data-aviso-aula>{aviso}</p>
      </div>
      <div class="nav40p">
        <button type="button" class="boton" onclick={() => ir(e.paso - 1)} disabled={e.paso === 0} data-anterior>Anterior</button>
        <button type="button" class="boton" onclick={revelar} disabled={e.revelado >= revelables} data-revelar>Revelar{revelables ? ` (${e.revelado}/${revelables})` : ''}</button>
        <button type="button" class="boton primario" onclick={siguiente} disabled={e.paso >= pasos.length - 1 && e.revelado >= revelables} data-siguiente>Siguiente</button>
      </div>
      <div class="fila40pp">
        <button type="button" class="boton fantasma pequeno" onclick={relojPulsar} data-reloj-boton>{e.inicio === null ? 'Empezar el reloj' : e.pausa === null ? 'Pausar el reloj' : 'Seguir el reloj'}</button>
        <span class="suave40p">Paso {e.paso + 1} de {pasos.length} · ← → y R</span>
      </div>
      <a href={hrefClase(d.curso)} class="suave40p">Salir de la proyección</a>
    </aside>
  </div>
</div>

<style>
  .proy40 {
    display: flex;
    flex-direction: column;
    min-height: 100%;
  }
  .cab40p {
    min-height: 56px;
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 0 24px;
    border-bottom: 1px solid var(--linea);
    flex-wrap: wrap;
  }
  .pildora40 {
    padding: 4px 10px;
    border-radius: 999px;
    background: var(--ambar-tinte);
    color: var(--ambar);
    font-size: 12px;
    font-weight: 600;
  }
  .donde40p {
    font-size: 14px;
    color: var(--tinta-suave);
  }
  .reloj40p {
    margin-left: auto;
    font: 500 15px var(--mono);
  }
  .cuerpo40p {
    flex: 1;
    display: flex;
    gap: 20px;
    padding: 20px 24px;
  }
  .aula40p {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .profe40p {
    width: 360px;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  @media (max-width: 899px) {
    .cuerpo40p {
      flex-direction: column;
      padding: 16px;
    }
    .profe40p {
      width: auto;
    }
  }
  .et40p {
    margin: 0;
    font-size: 12px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--tinta-suave);
  }
  .et40p.naranja {
    color: var(--ambar);
  }
  .caja40p {
    background: var(--superficie-2);
    border: 1px solid var(--linea);
    border-radius: 18px;
    padding: 14px 16px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .caja40p h2 {
    margin: 0;
    font-size: 15px;
  }
  .caja40p ol {
    margin: 0;
    padding-left: 18px;
    font-size: 14px;
    color: var(--tinta-suave);
    line-height: 1.55;
  }
  .suave40p {
    margin: 0;
    font-size: 14px;
    color: var(--tinta-suave);
    line-height: 1.5;
  }
  .fila40pp {
    display: flex;
    gap: 10px;
    align-items: center;
    flex-direction: row;
    flex-wrap: wrap;
  }
  .punto40 {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    border: 2px solid var(--tinta-tenue);
    box-sizing: border-box;
  }
  .punto40.si {
    background: var(--bien);
    border-color: var(--bien);
  }
  .nav40p {
    display: flex;
    gap: 10px;
  }
  .nav40p .boton {
    flex: 1;
    padding-left: 6px;
    padding-right: 6px;
  }
</style>
