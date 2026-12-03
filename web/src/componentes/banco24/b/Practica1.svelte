<script lang="ts">
  // 2.4: practice 1 of «Caracterizar el banco» (appendix M): the response of an RC from one capture with seven tones.
  // The app writes the odd tones into the generator's table (order 0x04), gathers pairs of records of both channels
  // (a reference with both probes on one point, then the measurement with CH2 at the output), fits them
  // (lib/banco24/respuesta.ts) and fits the capacitor for the resistor the reader gives. Without the instrument it
  // shows the author's results (from the shared reference file) and how it is done; records kept by the owner's tool
  // (`fnlink.py scope`) can be opened instead of gathered.
  import { onDestroy, onMount } from 'svelte';
  import { Grafica, formatoSI, type Series } from '../../grafica';
  import type { PropsPractica } from '../../../lib/banco24/tipos';
  import { fnirsiReal } from '../../../lib/fnirsi-real/conexion.svelte';
  import { cargarReferencia, conCifras, type BancoReferencia } from '../../../lib/banco24/referencia';
  import { RechazoBanco, num } from '../../../lib/banco24/comun-b';
  import { duracionRegistro, fraccionPorTono, listaY, numeroComa, porcentaje, textoSegundos } from '../../../lib/banco24/textos-m';
  import { voltiosPorCuenta } from '../../../lib/banco24/curva';
  import {
    BUSQUEDA,
    LINEA_TONOS,
    MAXIMO_SIN_EXPLICAR,
    TONOS_IMPARES,
    ajustarCondensador,
    calcularRespuesta,
    emparejar,
    fundamentalDeAjuste,
    pasoBajo,
    tablaTonos,
    textoFase,
    textoGanancia,
    type AjusteCondensador,
    type ParRegistros,
    type Respuesta,
    type Firmware1Hz,
    FRECUENCIA_REAL_1HZ,
  } from '../../../lib/banco24/respuesta';
  // 2.5: the generator's frequency set from here (order 0x05, link patch 7), and the mode each step needs
  import FijarFrecuencia from '../../instrumentos/practicas/FijarFrecuencia.svelte';
  import PasoModo from '../PasoModo.svelte';
  import { textoHercios, type FrecuenciaFijada } from '../../../lib/fnirsi-real/protocolo';
  import { ColectorRegistros } from '../../../lib/banco24/registros';
  import { filasM1 } from '../../../lib/banco24/comparar-autor';
  import ComparaAutor from '../ComparaAutor.svelte';
  import { leerFichero } from '../../../lib/banco24/sesiones';
  import type { Traza } from '../../../lib/fnirsi-real/osciloscopio';
  import { columna, leerNumero, tablaConColumnas, textoPares } from './util';

  let { practica }: PropsPractica = $props();

  // 2.5: the numbers of this text are the app's own (computed from its constants) or the author's from the shared
  // file (`cf`); none is typed here
  const cf = (t: string) => conCifras(t, ref);
  const CUENTA_1V = voltiosPorCuenta(1);
  const ESCALONES = tablaTonos().length;

  const PARES = 6;
  const c = fnirsiReal;
  const colector = new ColectorRegistros(() => c.trazasVigentes());
  let ec = $state({ activo: false, mensaje: '', pares: 0, objetivo: 0 });
  colector.alCambiar = () => (ec = { activo: colector.activo, mensaje: colector.mensaje, pares: colector.pares, objetivo: colector.objetivo });
  onDestroy(() => colector.parar());

  let ref = $state<BancoReferencia | null>(null);
  onMount(() => void cargarReferencia().then((r) => (ref = r)));

  let textoEscritura = $state('');
  let escribiendo = $state(false);
  let puesta = $state('1');
  let ohmios = $state('');
  let referencia = $state<ParRegistros[] | null>(null);
  let medida = $state<ParRegistros[] | null>(null);
  let origen = $state<{ referencia: string; medida: string }>({ referencia: '', medida: '' });
  let error = $state('');
  let calculando = $state(false);
  let resultado = $state<Respuesta | null>(null);
  let condensador = $state<{ ideal: AjusteCondensador; conPerdidas: AjusteCondensador } | null>(null);

  const conectado = $derived(c.estado === 'conectado');
  // 2.5: at 1 Hz set with the keys the reader says what the instrument carries (the app cannot know); a frequency set
  // with the link is fitted as the link's divider makes it, while the field still says that frequency
  let firmware1Hz = $state<Firmware1Hz | null>(null);
  let fijada = $state<FrecuenciaFijada | null>(null);
  const puestaNumero = $derived(leerNumero(puesta));
  const realUsada = $derived(fijada && puestaNumero === fijada.pedida ? fijada.real : null);
  const ajuste = $derived(fundamentalDeAjuste(puestaNumero ?? NaN, firmware1Hz, realUsada));
  const entera = $derived(puestaNumero !== null && Number.isInteger(puestaNumero) && puestaNumero >= 1 && puestaNumero <= 50000 ? puestaNumero : null);
  const generador = $derived(c.generador);
  const enUsb = $derived(!!generador && !!c.info?.entradaUsb && generador.forma === c.info.entradaUsb);

  // (the generator's frequency as the status stream gives it, when the reader has not typed one)
  let tocado = false;
  $effect(() => {
    if (!tocado && generador) puesta = String(generador.frecuencia);
  });

  async function escribir() {
    escribiendo = true;
    textoEscritura = '';
    try {
      const r = await c.enviarOnda(tablaTonos());
      textoEscritura = r.sonando
        ? `Tabla escrita y comprobada: el generador reproduce los siete tonos (amplitud ${num(r.amplitud, 1)} V).`
        : `Tabla guardada para la entrada «USB Wave» (n.º ${r.entrada + 1} de su menú): selecciónela en el generador para que suene.`;
    } catch (e) {
      textoEscritura = e instanceof Error ? e.message : String(e);
    } finally {
      escribiendo = false;
    }
  }

  async function registrar(cual: 'referencia' | 'medida') {
    error = '';
    try {
      const p = await colector.recoger(PARES);
      if (cual === 'referencia') referencia = p;
      else medida = p;
      origen[cual] = 'del FNIRSI';
      calcular();
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
  }

  async function abrir(cual: 'referencia' | 'medida', ev: Event) {
    const input = ev.currentTarget as HTMLInputElement;
    const ficheros = [...(input.files ?? [])];
    error = '';
    const trazas: Traza[] = [];
    const otros: string[] = [];
    for (const f of ficheros) {
      const l = leerFichero(f.name, new Uint8Array(await f.arrayBuffer()));
      if (l.traza) trazas.push(l.traza);
      else otros.push(f.name);
    }
    const p = emparejar(trazas);
    if (otros.length) error = `No son registros del osciloscopio: ${otros.join(', ')}.`;
    if (cual === 'referencia') referencia = p;
    else medida = p;
    origen[cual] = `de ${ficheros.length} ficheros (${p.length} parejas)`;
    input.value = '';
    calcular();
  }

  function calcular() {
    resultado = null;
    condensador = null;
    if (!medida) return;
    calculando = true;
    // (the fit takes a moment: let the page draw «Calculando…» first)
    setTimeout(() => {
      try {
        if (puestaNumero === 1 && !Number.isFinite(ajuste.f0))
          throw new RechazoBanco('frecuencia', 'Con el generador en 1 Hz, diga si su FNIRSI lleva el firmware de fábrica o la imagen hecha con --generator-1hz (o ponga la frecuencia con el enlace).');
        if (!Number.isFinite(ajuste.f0) || ajuste.f0 <= 0) throw new RechazoBanco('frecuencia', 'Escriba la frecuencia puesta en el generador, en hercios.');
        resultado = calcularRespuesta(medida!, referencia, ajuste.f0);
        const r = leerNumero(ohmios);
        if (r && r > 0) condensador = ajustarCondensador(resultado.tonos.map((t) => t.frecuencia), resultado.tonos.map((t) => t.h), r);
        error = '';
      } catch (e) {
        error = e instanceof Error ? e.message : String(e);
      } finally {
        calculando = false;
      }
    }, 20);
  }

  // 2.5: his results next to the author's (no verdict)
  const comparadas = $derived(resultado ? filasM1(ref, resultado.tonos, condensador?.ideal.faradios ?? null) : []);

  // ---- the plots
  const tablaAutor = $derived(tablaConColumnas(ref, practica.etiqueta, [/ganancia/i, /fase/i]));
  const autor = $derived.by(() => {
    if (!tablaAutor) return null;
    const f = columna(tablaAutor, /tono|frecuencia/i);
    const g = columna(tablaAutor, /^ganancia/i);
    const p = columna(tablaAutor, /^fase/i);
    const k = f.map((_, i) => i).filter((i) => f[i] !== null && g[i] !== null && p[i] !== null);
    if (k.length < 2) return null;
    return { f: Float64Array.from(k, (i) => f[i]!), g: Float64Array.from(k, (i) => g[i]!), p: Float64Array.from(k, (i) => p[i]!), titulo: tablaAutor.titulo };
  });

  function ideal(): { f: Float64Array; g: Float64Array; p: Float64Array } | null {
    const r = leerNumero(ohmios);
    if (!resultado || !condensador || !r) return null;
    const f0 = resultado.tonos[0]!.frecuencia / 2;
    const f1 = resultado.tonos[resultado.tonos.length - 1]!.frecuencia * 2;
    const n = 60;
    const f = Float64Array.from({ length: n }, (_, k) => f0 * (f1 / f0) ** (k / (n - 1)));
    const h = Array.from(f, (x) => pasoBajo(x, r, condensador!.ideal.faradios));
    return { f, g: Float64Array.from(h, (z) => Math.hypot(z.re, z.im)), p: Float64Array.from(h, (z) => (Math.atan2(z.im, z.re) * 180) / Math.PI) };
  }

  const series = $derived.by(() => {
    const g: Series[] = [];
    const p: Series[] = [];
    if (resultado) {
      const f = Float64Array.from(resultado.tonos, (t) => t.frecuencia);
      g.push({ name: 'Su medida', unit: '', x: f, y: Float64Array.from(resultado.tonos, (t) => t.ganancia) });
      p.push({ name: 'Su medida', unit: '°', x: f, y: Float64Array.from(resultado.tonos, (t) => t.fase) });
      const i = ideal();
      if (i) {
        g.push({ name: 'Condensador ajustado', unit: '', x: i.f, y: i.g, dashed: true });
        p.push({ name: 'Condensador ajustado', unit: '°', x: i.f, y: i.p, dashed: true });
      }
    }
    if (autor) {
      g.push({ name: 'Autor (1-dic-2026)', unit: '', x: autor.f, y: autor.g });
      p.push({ name: 'Autor (1-dic-2026)', unit: '°', x: autor.f, y: autor.p });
    }
    return { g, p };
  });
</script>

<div class="p1" data-practica-b="1">
  <figure class="p1-dibujo">
    <svg viewBox="0 0 320 130" role="img" aria-label="Montaje: generador, resistencia y condensador a masa; CH1 antes de la resistencia y CH2 en el condensador.">
      <g fill="none" stroke="currentColor" stroke-width="1.6">
        <circle cx="30" cy="70" r="16" />
        <path d="M22 70 q4 -8 8 0 t8 0" />
        <path d="M30 54 V24 H90" />
        <path d="M90 16 h50 v16 h-50 z" />
        <path d="M140 24 H210 V56" />
        <path d="M196 56 h28 M196 64 h28" />
        <path d="M210 64 V110 H30 V86" />
        <path d="M200 110 h20 M204 114 h12 M208 118 h4" />
      </g>
      <g font-size="11" fill="currentColor" font-family="var(--sans)">
        <text x="52" y="78">Generador</text>
        <text x="96" y="12">R</text>
        <text x="230" y="64">C</text>
        <circle cx="70" cy="24" r="3.5" fill="#d99a1c" />
        <text x="54" y="44" fill="#d99a1c">CH1</text>
        <circle cx="180" cy="24" r="3.5" fill="#3b8fd9" />
        <text x="166" y="44" fill="#3b8fd9">CH2</text>
      </g>
    </svg>
    <figcaption>CH1 en el lado del generador de la resistencia; CH2, primero en el mismo punto (referencia) y después en el condensador (medida). Los dos canales en continua (DC), X1 y 1 V por división.</figcaption>
  </figure>


  <ol class="p1-pasos">
    <li>
      <p>
        <strong>Escriba la tabla de tonos.</strong> Siete tonos a la vez, {listaY(TONOS_IMPARES)} veces la frecuencia del generador, con las
        fases del autor (<code>{LINEA_TONOS}</code>). Cada tono ocupa {numeroComa(fraccionPorTono(), 3)} del recorrido de la tabla.
      </p>
      <button type="button" class="boton primario" disabled={!conectado || escribiendo || !c.info?.ondasAMedida} onclick={escribir} data-escribir-tonos>
        {escribiendo ? 'Escribiendo…' : 'Escribir la tabla en el generador'}
      </button>
      {#if conectado && !c.info?.ondasAMedida}<p class="p1-aviso">El enlace de este FNIRSI no admite ondas a medida (hace falta el parche 4).</p>{/if}
      {#if textoEscritura}<p class="p1-nota" role="status">{textoEscritura}</p>{/if}
      {#if generador && c.info?.entradaUsb && !enUsb}<p class="p1-aviso">El generador no está en «USB Wave»: la tabla solo suena con esa entrada seleccionada.</p>{/if}
      {#if c.info?.entradaUsb && !enUsb}<PasoModo quiere="generador" para=" para elegir «USB Wave»" />{/if}
    </li>
    <li>
      <label class="p1-campo">
        Frecuencia puesta en el generador (Hz)
        <input type="text" inputmode="decimal" bind:value={puesta} oninput={() => (tocado = true)} onchange={calcular} data-frecuencia-puesta />
      </label>
      {#if entera !== null}
        <FijarFrecuencia hz={entera} alFijar={(r) => { fijada = r; tocado = true; calcular(); }} />
      {/if}
      {#if realUsada !== null}
        <p class="p1-nota" data-frecuencia-ajuste>La aplicación ajusta con la frecuencia que da el generador, {textoHercios(realUsada)}, calculada con el divisor que devolvió el enlace.</p>
      {/if}
      {#if ajuste.aviso}
        <p class="p1-nota" data-aviso-1hz>{cf(ajuste.aviso)}</p>
        <fieldset class="p1-firmware" data-firmware-1hz>
          <legend>Su FNIRSI, puesto en 1 Hz con las teclas</legend>
          <label><input type="radio" name="p1-firmware" value="fabrica" bind:group={firmware1Hz} onchange={calcular} /> Firmware de fábrica (la aplicación ajusta con {textoHercios(FRECUENCIA_REAL_1HZ)})</label>
          <label><input type="radio" name="p1-firmware" value="generador-1hz" bind:group={firmware1Hz} onchange={calcular} /> Imagen del enlace hecha con --generator-1hz (1 Hz)</label>
        </fieldset>
      {/if}
      <p class="p1-tenue">
        Cada registro tiene que durar al menos un periodo de la fundamental: a 2 ms por división un registro dura {textoSegundos(duracionRegistro(0.002))},
        y a 20 ms por división (la base que usó el autor con el generador en «1 Hz»), {textoSegundos(duracionRegistro(0.02))}. Uno más corto que un
        periodo se rechaza.
      </p>
    </li>
    <li>
      <p><strong>Referencia:</strong> CH2 en el mismo punto que CH1. La aplicación toma {PARES} parejas de registros.</p>
      <PasoModo quiere="osciloscopio" para=", en marcha (RUN), con CH1 y CH2 encendidos" />
      <div class="p1-botones">
        <button type="button" class="boton" disabled={!conectado || ec.activo} onclick={() => registrar('referencia')} data-registrar-referencia>Registrar la referencia</button>
        <label class="boton fichero">Abrir registros de fnlink.py<input type="file" multiple accept=".hex,.bin,.txt" onchange={(e) => abrir('referencia', e)} /></label>
      </div>
      {#if referencia}<p class="p1-tenue">Referencia: {referencia.length} parejas {origen.referencia}.</p>{/if}
    </li>
    <li>
      <p><strong>Medida:</strong> CH2 en el condensador.</p>
      <div class="p1-botones">
        <button type="button" class="boton" disabled={!conectado || ec.activo} onclick={() => registrar('medida')} data-registrar-medida>Registrar la medida</button>
        <label class="boton fichero">Abrir registros de fnlink.py<input type="file" multiple accept=".hex,.bin,.txt" onchange={(e) => abrir('medida', e)} /></label>
      </div>
      {#if medida}<p class="p1-tenue">Medida: {medida.length} parejas {origen.medida}.</p>{/if}
      {#if ec.activo}
        <p class="p1-nota" role="status">{ec.mensaje} {textoPares(ec.pares, ec.objetivo)}. <button type="button" class="boton pequeno" onclick={() => colector.parar()}>Parar</button></p>
      {/if}
    </li>
    <li>
      <label class="p1-campo">
        Resistencia medida con el multímetro (Ω)
        <input type="text" inputmode="decimal" placeholder="por ejemplo 995,9" bind:value={ohmios} onchange={calcular} data-ohmios />
      </label>
    </li>
  </ol>

  {#if calculando}<p class="p1-nota" role="status">Calculando…</p>{/if}
  {#if error}<p class="p1-rechazo" role="alert" data-rechazo>{error}</p>{/if}

  {#if resultado}
    <section class="p1-resultado" data-resultado-respuesta>
      <h3>Su resultado</h3>
      <p class="p1-tenue">
        {resultado.pares} parejas{resultado.paresReferencia ? `, divididas por la media de las ${resultado.paresReferencia} de la referencia` : ', sin referencia (lo que difieren los canales queda en el resultado)'};
        fundamental encontrada de {formatoSI(Math.min(...resultado.fundamentales), 'Hz', 5)} a {formatoSI(Math.max(...resultado.fundamentales), 'Hz', 5)};
        los tonos dejan sin explicar del {Math.round(resultado.sinExplicar[0] * 100)} al {Math.round(resultado.sinExplicar[1] * 100)} % de {cf(
          'CH1[[ (con los tonos correctos, {p1_sin_explicar} en el aparato del autor)]].',
        )}
      </p>
      <div class="p1-tabla">
        <table>
          <thead><tr><th>Tono</th><th>Ganancia</th><th>de … a</th><th>Fase</th><th>Tono en CH2</th>{#if condensador}<th>Con el C ajustado</th>{/if}</tr></thead>
          <tbody>
            {#each resultado.tonos as t (t.orden)}
              {@const r = leerNumero(ohmios)}
              {@const w = condensador && r ? pasoBajo(t.frecuencia, r, condensador.ideal.faradios) : null}
              <tr>
                <td>{formatoSI(t.frecuencia, 'Hz', 4)}</td>
                <td>{textoGanancia(t.ganancia)}</td>
                <td>{textoGanancia(t.gananciaMin)} a {textoGanancia(t.gananciaMax)}</td>
                <td>{textoFase(t.fase)}</td>
                <td>{formatoSI(t.amplitudCh2, 'V', 3)}</td>
                {#if condensador}<td>{w ? `${textoGanancia(Math.hypot(w.re, w.im))}, ${textoFase((Math.atan2(w.im, w.re) * 180) / Math.PI)}` : '—'}</td>{/if}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      {#if condensador}
        <p data-condensador>
          Condensador ajustado: <strong>{formatoSI(condensador.ideal.faradios, 'F', 4)}</strong> como condensador ideal (diferencia eficaz
          {num(condensador.ideal.rms, 3)} sobre las siete razones), y {formatoSI(condensador.conPerdidas.faradios, 'F', 4)} con una tangente de
          pérdidas de {num(condensador.conPerdidas.tan, 3)} ({num(condensador.conPerdidas.rms, 3)}).
        </p>
      {:else}
        <p class="p1-tenue">Escriba el valor de la resistencia para ajustar el condensador.</p>
      {/if}
      {#if resultado.imagenes.length}
        <p class="p1-aviso">
          Imágenes de la tabla de 100 escalones sobre tonos medidos: {resultado.imagenes.map((i) => `la del tono ${i.de} cae en el ${i.sobre}`).join('; ')}.
        </p>
      {/if}
      {#if resultado.tonos.some((t) => t.amplitudCh2 < 3 * CUENTA_1V)}
        <p class="p1-tenue">
          Algunos tonos miden en CH2 menos de tres cuentas (a 1 V por división una cuenta son {numeroComa(CUENTA_1V * 1000, 0)} mV): sus fases son las
          menos seguras. Con CH2 en una escala más fina no está probado.
        </p>
      {/if}
    </section>
    <ComparaAutor filas={comparadas} etiqueta={practica.etiqueta} nombrePractica={practica.titulo} />
  {/if}

  {#if series.g.length}
    <div class="p1-graficas">
      <Grafica series={series.g} xAxis={{ label: 'Frecuencia', unit: 'Hz', scale: 'log' }} yAxis={{ label: 'Ganancia', unit: '', scale: 'linear' }} height={220} title="Ganancia (CH2 entre CH1)" ariaLabel="Ganancia frente a la frecuencia" help={false} />
      <Grafica series={series.p} xAxis={{ label: 'Frecuencia', unit: 'Hz', scale: 'log' }} yAxis={{ label: 'Fase', unit: '°', scale: 'linear' }} height={220} title="Fase" ariaLabel="Fase frente a la frecuencia" help={false} />
    </div>
    {#if !resultado && autor}<p class="p1-tenue">Sin medida propia, las gráficas enseñan los resultados del autor: {autor.titulo}.</p>{/if}
  {/if}

  <section class="p1-sabe">
    <h3>Por qué los tonos son impares, y lo que la aplicación rechaza</h3>
    <ul>
      <li data-cifras-autor>
        {cf(
          'Con la primera línea de tonos del autor[[ ({p1_tonos_primera_linea})]], lo que no es del todo lineal crea tonos en la suma y la diferencia de dos de ellos, y caían sobre tonos medidos[[: el condensador salió en {p1_tonos_pares_condensador} y la fase de uno de los tonos en {p1_tonos_pares_fase}, que ninguna resistencia con un condensador puede dar]]. Con tonos impares la suma y la diferencia son pares y caen entre ellos[[: {p1_electrolitico_ajuste}, con un ejemplar]].',
        )}
      </li>
      <li>
        La tabla de {ESCALONES} escalones pone una imagen de cada tono en {ESCALONES} − k y {ESCALONES} + k veces la fundamental; muestreadas, se pliegan.
        {cf('[[A 2 ms por división y 100 Hz, con la primera línea de tonos, las imágenes de los tonos {p1_imagenes_de} caían sobre los tonos {p1_imagenes_sobre}.]]')} Con los tonos impares ninguna cae sobre un
        tono medido. La aplicación avisa si alguna cae.
      </li>
      <li>
        Se rechaza: un registro más corto que un periodo (y se dice qué base de tiempos hace falta), una fundamental en el borde de la búsqueda de
        ±{porcentaje(BUSQUEDA)} (y si la real es más alta o más baja), tonos que dejan sin explicar más del {porcentaje(MAXIMO_SIN_EXPLICAR, 0)} de CH1, un
        registro recortado y una referencia tomada con otra base de tiempos.
      </li>
    </ul>
  </section>
</div>

<style>
  .p1 {
    display: grid;
    gap: 0.6rem;
  }
  .p1 > :global(*) {
    min-width: 0;
  }
  .p1-dibujo {
    margin: 0;
    color: var(--tinta);
  }
  .p1-dibujo svg {
    width: 100%;
    max-width: 30rem;
    height: auto;
  }
  .p1-dibujo figcaption,
  .p1-tenue {
    color: var(--tinta-suave);
    font-size: 0.92rem;
  }
  .p1-pasos {
    display: grid;
    gap: 0.8rem;
    padding-left: 1.3rem;
  }
  .p1-pasos p {
    margin: 0.2rem 0;
  }
  .p1-campo {
    display: grid;
    gap: 0.2rem;
    max-width: 22rem;
  }
  .p1-firmware {
    display: grid;
    gap: 0.3rem;
    margin: 0.3rem 0 0;
    padding: 0.4rem 0.6rem;
    border: 1px solid var(--linea);
    border-radius: 6px;
    font-size: 0.92rem;
  }
  .p1-firmware label {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    min-height: 32px;
  }
  .p1-campo input {
    font: inherit;
    padding: 0.35rem 0.5rem;
    border: 1px solid var(--linea);
    border-radius: 6px;
    background: var(--fondo);
    color: var(--tinta);
  }
  .p1-botones {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .fichero {
    position: relative;
    overflow: hidden;
  }
  .fichero input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }
  .p1-nota {
    color: var(--tinta);
    font-size: 0.92rem;
  }
  .p1-aviso {
    color: var(--c-precaucion);
    font-size: 0.92rem;
  }
  .p1-rechazo {
    color: var(--c-importante);
    border-left: 3px solid var(--c-importante);
    padding: 0.3rem 0.6rem;
  }
  .p1-tabla {
    overflow-x: auto;
  }
  table {
    border-collapse: collapse;
    font-size: 0.9rem;
    font-variant-numeric: tabular-nums;
  }
  th,
  td {
    border-bottom: 1px solid var(--linea);
    padding: 0.25rem 0.5rem;
    text-align: right;
    white-space: nowrap;
  }
  th:first-child,
  td:first-child {
    text-align: left;
  }
  .p1-graficas {
    display: grid;
    gap: 0.6rem;
  }
  .p1-sabe ul {
    padding-left: 1.2rem;
    display: grid;
    gap: 0.4rem;
  }
  h3 {
    margin: 0.4rem 0 0.2rem;
    font-family: var(--titulos);
  }
</style>
