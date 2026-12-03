<script lang="ts">
  // 2.4, appendix M practice 8: the generator as a programmable source. Five sweeps (lib/banco24/generador.ts builds
  // the tables, motor.ts plays them and records both meters, analisis.ts sums them up): DC levels, the FNIRSI's change
  // of range, the amplitude of a sine, pulses of one RMS and tones of 1 to 10 periods; and the pulses' fall computed
  // from a response (the reader's tones, his profile's, or the author's) against what was measured.
  import type { PropsPractica } from '../../lib/banco24/tipos';
  import { resumirPasos, textoMovidos, type PasoRegistrado, type ResumenPaso, type Ventana } from '../../lib/banco24/barrido';
  import { analizarAmplitud, analizarContinua, analizarCresta, analizarTonos, respuestaDeTonos } from '../../lib/banco24/analisis';
  import { ANCHOS_PULSO, PERIODOS_TONO, crestaCalculada, formaTabla, tablasAmplitud, tablasContinua, tablasContinuaCuentas, tablasCresta, tablasTonos, type PasoTabla, type Respuesta } from '../../lib/banco24/generador';
  import { recta as rectaUso, respuesta as respuestaUso } from '../../lib/banco24/parametros';
  import { csvSweep } from '../../lib/banco24/csv';
  import { idPerfil, itemEscala, itemRecta, itemRespuesta } from '../../lib/banco24/perfil';
  import type { Requisitos } from '../../lib/banco24/motor';
  import PanelEjecutar from './PanelEjecutar.svelte';
  import DibujoMontaje from './DibujoMontaje.svelte';
  import GraficaXY from './GraficaXY.svelte';
  import TablaDatos from './TablaDatos.svelte';
  import GuardarPerfil from './GuardarPerfil.svelte';
  import { contexto, estadoPerfil, guardarCsv, n, nombreFnirsi, pc, V } from './comun.svelte';
  // 2.5: his results next to the author's (no verdict)
  import ComparaAutor from './ComparaAutor.svelte';
  import { filasM8 } from '../../lib/banco24/comparar-autor';

  let { practica }: PropsPractica = $props();
  type Tipo = 'continua' | 'escala' | 'amplitud' | 'cresta' | 'tonos';
  const TIPOS: { id: Tipo; nombre: string; permanencia: number; ventana: Ventana; funcion: 'vdc' | 'vac' }[] = [
    { id: 'continua', nombre: 'Continua: 61 niveles por todo el alcance (6 s)', permanencia: 6, ventana: { inicio: 3.3, fin: 0.2 }, funcion: 'vdc' },
    { id: 'escala', nombre: 'Cambio de escala: 1,5 a 2,2 V en 36 niveles, ida y vuelta (6 s)', permanencia: 6, ventana: { inicio: 3.3, fin: 0.2 }, funcion: 'vdc' },
    { id: 'amplitud', nombre: 'Amplitud: seno del 10 al 100 %, ida y vuelta (20 s)', permanencia: 20, ventana: { inicio: 14.5, fin: 0.5 }, funcion: 'vac' },
    { id: 'cresta', nombre: 'Pulsos de un mismo valor eficaz (8 s)', permanencia: 8, ventana: { inicio: 5.3, fin: 0.2 }, funcion: 'vac' },
    { id: 'tonos', nombre: 'Tonos: seno de 1 a 10 periodos en la tabla (8 s)', permanencia: 8, ventana: { inicio: 5.3, fin: 0.2 }, funcion: 'vac' },
  ];
  const AMPLITUD = 30;

  let tipo = $state<Tipo>('continua');
  let hzTonos = $state(1000);
  const t = $derived(TIPOS.find((x) => x.id === tipo)!);
  let resultados = $state<Partial<Record<Tipo, { pasos: PasoRegistrado[]; hz: number }>>>({});
  let aviso = $state('');

  const req = $derived<Requisitos>({ fnirsi: t.funcion, brymen: t.funcion, amplitud: 3.0, frecuencia: tipo === 'tonos' ? hzTonos : 50 });
  const usoRecta = $derived(rectaUso(estadoPerfil.items, contexto.ref));

  function tablas(): PasoTabla[] {
    switch (tipo) {
      case 'continua':
        return tablasContinuaCuentas(AMPLITUD, 61);
      case 'escala':
        if (!usoRecta) throw new Error('Para elegir los niveles de 1,5 a 2,2 V hace falta la recta del generador (la del autor o la de su perfil), y este contenido no la trae.');
        return tablasContinua(AMPLITUD, usoRecta.valor, { desde: 1.5, hasta: 2.2, puntos: 36, vuelta: true });
      case 'amplitud':
        return tablasAmplitud(10, true);
      case 'cresta':
        return tablasCresta();
      case 'tonos':
        return tablasTonos();
    }
  }

  const resumen = (k: Tipo): ResumenPaso[] | null => {
    const r = resultados[k];
    return r ? resumirPasos(r.pasos, TIPOS.find((x) => x.id === k)!.ventana) : null;
  };
  const rc = $derived(resumen('continua'));
  const re = $derived(resumen('escala'));
  const ra = $derived(resumen('amplitud'));
  const rcr = $derived(resumen('cresta'));
  const rt = $derived(resumen('tonos'));
  const ac = $derived(rc ? analizarContinua(rc) : null);
  const ae = $derived(re ? analizarContinua(re) : null);
  const aa = $derived(ra ? analizarAmplitud(ra) : null);
  const acr = $derived(rcr ? analizarCresta(rcr) : null);
  const at = $derived(rt ? analizarTonos(rt, [...PERIODOS_TONO, 1], resultados.tonos!.hz) : null);
  const filasAutor = $derived(filasM8(contexto.ref, ac?.recta ?? null, [...(ac?.porEscala ?? []), ...(ae?.porEscala ?? [])].filter((g, i, v) => v.findIndex((x) => x.decimales === g.decimales) === i), at?.pasos ?? []));

  /** The response the crest comparison uses: the tones measured here (generator on 1 kHz), else the profile's or the author's. */
  const respuesta = $derived.by((): { valor: Respuesta; origen: string } | null => {
    if (at && resultados.tonos!.hz >= 1000 && at.respuesta.length >= 3) return { valor: respuestaDeTonos(at.respuesta), origen: 'los tonos que acaba de medir' };
    const u = respuestaUso(estadoPerfil.items, contexto.ref);
    return u ? { valor: u.valor, origen: u.origen } : null;
  });
  const calculado = $derived(respuesta ? crestaCalculada(respuesta.valor, 50, AMPLITUD) : null);
  const crestas = tablasCresta().map((x) => formaTabla(x.muestras).cresta);

  const ESCALA_TXT: Record<number, string> = { 4: 'cuatro', 3: 'tres' };
</script>

<span hidden data-componente-practica={practica.etiqueta}></span>

<DibujoMontaje tipo="paralelo" />
<label class="opc">Barrido
  <select bind:value={tipo} data-tipo-p8>
    {#each TIPOS as x (x.id)}<option value={x.id}>{x.nombre}</option>{/each}
  </select>
</label>
{#if tipo === 'tonos'}
  <label class="opc">Generador en
    <select bind:value={hzTonos}>
      <option value={1000}>1 kHz (tonos de 1 a 10 kHz)</option>
      <option value={50}>50 Hz (tonos de 50 a 500 Hz)</option>
    </select>
  </label>
{/if}

{#key tipo + hzTonos}
  <PanelEjecutar
    id={`p8-${tipo}`}
    titulo={t.nombre}
    requisitos={req}
    barrido={() => {
      try {
        return { tablas: tablas(), permanencia: t.permanencia, ventana: t.ventana, requisitos: req, asentar: true };
      } catch (e) {
        return { error: e instanceof Error ? e.message : String(e) };
      }
    }}
    alTerminar={(x) => {
      if (x.tipo === 'barrido') resultados[tipo] = { pasos: x.pasos, hz: tipo === 'tonos' ? hzTonos : 50 };
    }}
  />
{/key}

{#snippet continua(a: NonNullable<typeof ac>, r: ResumenPaso[], k: Tipo)}
  {#if textoMovidos(r)}<p class="mal">{textoMovidos(r)}</p>{/if}
  {#if a.recta && k === 'continua'}
    <p>Por el {a.rectaPor === 'brymen' ? 'Brymen' : 'FNIRSI'}: {n(a.recta.pendiente * 1000, 4)} mV por cuenta, {n(a.recta.ordenada * 1000, 2)} mV de desplazamiento, ningún nivel a más de {n(a.recta.desvioMax * 1000, 2)} mV.</p>
    <GuardarPerfil id={idPerfil('fnirsi', 'recta-generador')} item={itemRecta(nombreFnirsi(), 'pracM-8', a.recta.pendiente, a.recta.ordenada, a.recta.puntos)} />
  {/if}
  {#each a.cambios as c, i (i)}
    <p data-cambio-escala>{c.sentido === 'sube' ? 'Subiendo' : 'Bajando'}, la pantalla del FNIRSI pasa de {c.de} a {c.a} decimales entre {V(c.ultimaAntes, c.de)} y {V(c.primeraDespues, c.a)}.</p>
  {/each}
  {#if a.porEscala.length}
    <TablaDatos
      id={`p8-${k}-escalas`}
      columnas={['El FNIRSI muestra', 'Pasos', 'FNIRSI respecto al Brymen', 'Media']}
      filas={a.porEscala.map((g) => ({ celdas: [`${ESCALA_TXT[g.decimales] ?? g.decimales} decimales`, String(g.pasos), `${pc(g.minimo, 3)} a ${pc(g.maximo, 3)}`, pc(g.media, 3)] }))}
    />
    {#each a.porEscala as g (g.decimales)}
      <GuardarPerfil id={idPerfil('fnirsi', 'escala-vdc', g.decimales)} item={itemEscala(nombreFnirsi(), 'pracM-8', g.decimales, g.media, g.minimo, g.maximo, g.pasos)} />
    {/each}
  {/if}
  <GraficaXY
    etiqueta="FNIRSI respecto al Brymen frente a la tensión"
    series={[...new Set(a.pasos.map((p) => p.decimales))].filter((d) => d !== null).map((d, i) => ({ nombre: `${d} decimales`, color: i, puntos: a.pasos.filter((p) => p.decimales === d && p.diferencia !== null).map((p) => [p.brymen!, p.diferencia!] as [number, number]) }))}
    ejeX={{ titulo: 'V (Brymen)' }}
    ejeY={{ titulo: '% respecto al Brymen' }}
  />
  <TablaDatos
    id={`p8-${k}`}
    columnas={['Paso', 'Cuenta', 'Brymen', 'FNIRSI', 'Decimales', 'Diferencia']}
    filas={a.pasos.map((p) => ({ aparte: !p.valido, celdas: [String(p.n), n(p.cuenta, 0), V(p.brymen), V(p.fnirsi, p.decimales ?? 4), p.decimales === null ? '—' : String(p.decimales), pc(p.diferencia, 3)] }))}
  />
{/snippet}

{#if ac && rc}<h3>Continua</h3>{@render continua(ac, rc, 'continua')}{/if}
{#if ae && re}<h3>Cambio de escala</h3>{@render continua(ae, re, 'escala')}{/if}

{#if aa && ra}
  <h3>Alterna frente a la amplitud</h3>
  {#if textoMovidos(ra)}<p class="mal">{textoMovidos(ra)}</p>{/if}
  <p class="nota">Cada medidor respecto al valor eficaz de la tabla, con su propia lectura del seno mayor como escala (V por cuenta eficaz: FNIRSI {n((aa.voltiosPorCuenta.fnirsi ?? NaN) * 1000, 4)} mV, Brymen {n((aa.voltiosPorCuenta.brymen ?? NaN) * 1000, 4)} mV).</p>
  <TablaDatos
    id="p8-amplitud"
    columnas={['Paso', 'Seno', 'FNIRSI', 'Brymen', 'FNIRSI resp. tabla', 'Brymen resp. tabla', 'Frecuencia (FNIRSI)']}
    filas={aa.pasos.map((p) => ({ aparte: !p.valido, celdas: [String(p.n), p.nombre, V(p.fnirsi), V(p.brymen), pc(p.fnirsiPct), pc(p.brymenPct), p.frecuencias.length ? p.frecuencias.join(', ') + ' Hz' : '—'] }))}
  />
  <GraficaXY
    etiqueta="Cada medidor respecto a la tabla frente a la amplitud"
    series={[
      { nombre: 'FNIRSI', puntos: aa.pasos.filter((p) => p.fnirsiPct !== null).map((p) => [p.eficazCuentas, p.fnirsiPct!]) },
      { nombre: 'Brymen', puntos: aa.pasos.filter((p) => p.brymenPct !== null).map((p) => [p.eficazCuentas, p.brymenPct!]) },
    ]}
    ejeX={{ titulo: 'valor eficaz de la tabla (cuentas)' }}
    ejeY={{ titulo: '% respecto a la tabla' }}
  />
{/if}

{#if at && rt}
  <h3>Tonos (generador en {resultados.tonos!.hz} Hz)</h3>
  {#if textoMovidos(rt)}<p class="mal">{textoMovidos(rt)}</p>{/if}
  <TablaDatos
    id="p8-tonos"
    columnas={['Tono', 'FNIRSI', 'Brymen', 'FNIRSI resp. Brymen', 'Brymen resp. su primer tono', 'Frecuencia (FNIRSI)']}
    filas={at.pasos.map((p) => ({ aparte: !p.valido, celdas: [p.hz >= 1000 ? `${n(p.hz / 1000, 0)} kHz` : `${p.hz} Hz`, V(p.fnirsi), V(p.brymen), pc(p.fnirsiPct), pc(p.brymenPct), p.frecuencias.length ? p.frecuencias.join(', ') + ' Hz' : '—'] }))}
  />
  {#if at.menosTresDb}<p>Interpolando entre los tonos, el FNIRSI cae 3 dB a {n(at.menosTresDb / 1000, 2)} kHz.</p>{/if}
  {#if resultados.tonos!.hz === 50}<p class="nota">Con el generador en 50 Hz, a 250, 350 y 500 Hz parte de lo que falta es de la tabla (un seno de diez periodos en cien muestras son diez escalones por periodo), no del medidor.</p>{/if}
  <GraficaXY etiqueta="Respuesta en frecuencia del FNIRSI" series={[{ nombre: 'FNIRSI / Brymen', linea: true, puntos: at.respuesta.map(([f, h]) => [f, h]) }]} ejeX={{ titulo: 'Hz', log: true }} ejeY={{ titulo: 'FNIRSI / Brymen' }} />
  {#if resultados.tonos!.hz >= 1000 && at.respuesta.length >= 3}
    <GuardarPerfil id={idPerfil('fnirsi', 'respuesta-vac')} item={itemRespuesta(nombreFnirsi(), 'pracM-8', at.respuesta)} />
  {/if}
{/if}

<ComparaAutor filas={filasAutor.filter((f) => f.suyo !== null)} etiqueta={practica.etiqueta} nombrePractica={practica.titulo} />

{#if acr && rcr}
  <h3>Pulsos de un mismo valor eficaz</h3>
  {#if textoMovidos(rcr)}<p class="mal">{textoMovidos(rcr)}</p>{/if}
  <TablaDatos
    id="p8-cresta"
    columnas={['Tabla', 'Factor de cresta', 'FNIRSI', 'Brymen', 'Calculado', 'Frecuencia (FNIRSI)']}
    filas={acr.map((p, i) => ({
      aparte: !p.valido,
      celdas: [p.nombre, n(crestas[i] ?? NaN, 2), pc(p.fnirsiPct), pc(p.brymenPct), i >= 1 && i <= ANCHOS_PULSO.length && calculado ? pc(calculado[i - 1]) : '', p.frecuencias.length ? p.frecuencias.join(', ') + ' Hz' : '—'],
    }))}
  />
  {#if calculado && respuesta}
    {@const pares = acr.slice(1, 1 + ANCHOS_PULSO.length).map((p, i) => (p.fnirsiPct === null ? null : Math.abs(p.fnirsiPct - calculado[i]!))).filter((x) => x !== null)}
    <p data-cresta-comparada>
      «Calculado»: lo que el FNIRSI debería perder en cada pulso solo por su respuesta en frecuencia ({respuesta.origen}).
      {#if pares.length}La pareja medido/calculado que más se separa lo hace en {n(Math.max(...pares), 2)} puntos.{/if}
    </p>
  {:else}
    <p class="nota">Para calcular la columna «Calculado» hace falta una respuesta en frecuencia: mida los tonos con el generador en 1 kHz, o use la del autor si este contenido la trae.</p>
  {/if}
{/if}

{#each Object.entries(resultados) as [k, r] (k)}
  {@const res = resumen(k as Tipo)}
  {#if res && r}
    <button type="button" class="boton pequeno csv" onclick={async () => (aviso = await guardarCsv(`pracM-8-${k}`, csvSweep(res, r.pasos.map((p) => p.guardadas))))}>Guardar CSV ({k})</button>
  {/if}
{/each}
{#if aviso}<p class="nota">{aviso}</p>{/if}

<style>
  h3 {
    margin: 18px 0 6px;
    color: var(--titulos);
  }
  .opc {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 8px 0;
    font-size: 14.5px;
  }
  select {
    min-height: 40px;
    font-size: 15px;
    max-width: 100%;
  }
  .nota {
    color: var(--tinta-suave);
    font-size: 14px;
  }
  .mal {
    color: var(--mal-texto, var(--mal));
    font-size: 14px;
  }
  .csv {
    margin: 4px 6px 4px 0;
  }
  select {
    background: var(--superficie);
    color: var(--tinta);
    border: 1px solid var(--linea);
    border-radius: 8px;
  }
</style>
