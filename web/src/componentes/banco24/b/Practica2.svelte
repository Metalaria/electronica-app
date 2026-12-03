<script lang="ts">
  // 2.4: practice 2 of «Caracterizar el banco» (appendix M): the current-voltage curve of a part with the
  // oscilloscope. The generator's own sine of 0 to 3 V sweeps a resistor and the part; the app gathers a reference
  // (both probes on the generator's side) and the part's capture (CH2 on the part), and gives a point per level of
  // CH1 (lib/banco24/curva.ts). Without the instrument it shows the author's curves (from the shared reference file)
  // and how it is done; records of the owner's tool (`fnlink.py scope`) can be opened instead.
  import { onDestroy, onMount } from 'svelte';
  import { Grafica, formatoSI, type Series } from '../../grafica';
  import type { PropsPractica } from '../../../lib/banco24/tipos';
  import { fnirsiReal } from '../../../lib/fnirsi-real/conexion.svelte';
  import { cargarReferencia, conCifras, type BancoReferencia } from '../../../lib/banco24/referencia';
  import { emparejar, type ParRegistros } from '../../../lib/banco24/respuesta';
  import { CORRIENTES_TABLA, MAXIMO_RESTO_REFERENCIA, MINIMO_NIVELES, MINIMO_POR_NIVEL, milivoltiosPorDecada, puntosCurva, referenciaCanales, tensionA, voltiosPorCuenta, type Curva, type Referencia } from '../../../lib/banco24/curva';
  import { ColectorRegistros } from '../../../lib/banco24/registros';
  import { leerFichero } from '../../../lib/banco24/sesiones';
  import type { Traza } from '../../../lib/fnirsi-real/osciloscopio';
  import { num } from '../../../lib/banco24/comun-b';
  import { leerNumero, siCelda, textoPares } from './util';
  import { filasM2, piezasM2 } from '../../../lib/banco24/comparar-autor';
  import ComparaAutor from '../ComparaAutor.svelte';
  import { numeroComa } from '../../../lib/banco24/textos-m';
  // 2.5: the 100 Hz set from here (order 0x05, link patch 7) and the mode the step needs (owner's point 6)
  import FijarFrecuencia from '../../instrumentos/practicas/FijarFrecuencia.svelte';
  import PasoModo from '../PasoModo.svelte';

  let { practica }: PropsPractica = $props();

  // 2.5: the numbers of this text are the app's own (its constants) or the author's from the shared file (`cf`)
  const cf = (t: string) => conCifras(t, ref);

  const PARES = 6;
  const c = fnirsiReal;
  const colector = new ColectorRegistros(() => c.trazasVigentes());
  let ec = $state({ activo: false, mensaje: '', pares: 0, objetivo: 0 });
  colector.alCambiar = () => (ec = { activo: colector.activo, mensaje: colector.mensaje, pares: colector.pares, objetivo: colector.objetivo });
  onDestroy(() => colector.parar());

  let ref = $state<BancoReferencia | null>(null);
  onMount(() => void cargarReferencia().then((r) => (ref = r)));

  let ohmios = $state('');
  let misma = $state<ParRegistros[] | null>(null);
  let pieza = $state<ParRegistros[] | null>(null);
  let origen = $state({ misma: '', pieza: '' });
  let error = $state('');
  let referencia = $state<Referencia | null>(null);
  let curva = $state<Curva | null>(null);

  const conectado = $derived(c.estado === 'conectado');

  async function registrar(cual: 'misma' | 'pieza') {
    error = '';
    try {
      const p = await colector.recoger(PARES);
      if (cual === 'misma') misma = p;
      else pieza = p;
      origen[cual] = 'del FNIRSI';
      calcular();
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
  }

  async function abrir(cual: 'misma' | 'pieza', ev: Event) {
    const input = ev.currentTarget as HTMLInputElement;
    const ficheros = [...(input.files ?? [])];
    const trazas: Traza[] = [];
    const otros: string[] = [];
    for (const f of ficheros) {
      const l = leerFichero(f.name, new Uint8Array(await f.arrayBuffer()));
      if (l.traza) trazas.push(l.traza);
      else otros.push(f.name);
    }
    const p = emparejar(trazas);
    error = otros.length ? `No son registros del osciloscopio: ${otros.join(', ')}.` : '';
    if (cual === 'misma') misma = p;
    else pieza = p;
    origen[cual] = `de ${ficheros.length} ficheros (${p.length} parejas)`;
    input.value = '';
    calcular();
  }

  function calcular() {
    curva = null;
    referencia = null;
    try {
      if (misma) referencia = referenciaCanales(misma);
      if (!pieza) return;
      const r = leerNumero(ohmios);
      if (!r || r <= 0) {
        error = 'Escriba el valor de la resistencia, en ohmios, medido con el multímetro.';
        return;
      }
      if (!referencia) {
        error = 'Falta la referencia (los dos canales en el lado del generador): sin ella lo que difieren los canales sale como corriente.';
        return;
      }
      curva = puntosCurva(pieza, r, referencia, misma ?? undefined);
      error = '';
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
  }

  // 2.5: his part next to the author's of the same kind, chosen by the reader (no verdict)
  let piezaAutor = $state('');
  const piezas = $derived(piezasM2(ref));
  const comparadas = $derived(curva && piezaAutor ? filasM2(ref, piezaAutor, (a) => tensionA(curva!, a)) : []);

  const cuenta = $derived(pieza?.[0] ? voltiosPorCuenta(pieza[0].ch2.ajustes.canales[1].voltiosDiv) : null);
  const pendiente = $derived(curva ? milivoltiosPorDecada(curva) : null);

  // ---- the author's curves, from the shared reference file: a table with a «Corriente» column and one per part
  const autor = $derived.by(() => {
    const p = ref?.practicas[practica.etiqueta];
    if (!ref || !p) return [] as { nombre: string; v: Float64Array; i: Float64Array }[];
    for (const id of p.tablas) {
      const t = ref.tablas[id];
      if (!t || !/corriente/i.test(t.columnas[0] ?? '')) continue;
      const corrientes = t.filas.map((f) => siCelda(f[0] ?? ''));
      return t.columnas.slice(1).map((nombre, k) => {
        const filas = t.filas.map((f, j) => [siCelda(f[k + 1] ?? ''), corrientes[j]] as const).filter(([v, i]) => v !== null && i !== null);
        return { nombre, v: Float64Array.from(filas, (x) => x[0]!), i: Float64Array.from(filas, (x) => x[1]!) };
      }).filter((s) => s.v.length >= 2);
    }
    return [];
  });

  const series = $derived.by(() => {
    const s: Series[] = [];
    if (curva) {
      const p = curva.puntos.filter((x) => x.corriente > 2e-6);
      s.push({ name: 'Su pieza', unit: 'A', x: Float64Array.from(p, (x) => x.tension), y: Float64Array.from(p, (x) => x.corriente) });
    }
    for (const a of autor) s.push({ name: `Autor: ${a.nombre}`, unit: 'A', x: a.v, y: a.i, dashed: true });
    return s;
  });
</script>

<div class="p2" data-practica-b="2">
  <figure class="p2-dibujo">
    <svg viewBox="0 0 320 130" role="img" aria-label="Montaje: generador, resistencia y diodo a masa; CH1 antes de la resistencia y CH2 en el diodo.">
      <g fill="none" stroke="currentColor" stroke-width="1.6">
        <circle cx="30" cy="70" r="16" />
        <path d="M22 70 q4 -8 8 0 t8 0" />
        <path d="M30 54 V24 H90" />
        <path d="M90 16 h50 v16 h-50 z" />
        <path d="M140 24 H210 V50" />
        <path d="M198 50 h24 l-12 16 z" />
        <path d="M198 66 h24" />
        <path d="M210 66 V110 H30 V86" />
      </g>
      <g font-size="11" fill="currentColor" font-family="var(--sans)">
        <text x="52" y="78">Generador</text>
        <text x="96" y="12">R ≈ 1 kΩ</text>
        <text x="228" y="62">Pieza</text>
        <circle cx="70" cy="24" r="3.5" fill="#d99a1c" />
        <text x="54" y="44" fill="#d99a1c">CH1</text>
        <circle cx="180" cy="24" r="3.5" fill="#3b8fd9" />
        <text x="166" y="44" fill="#3b8fd9">CH2</text>
      </g>
    </svg>
    <figcaption>
      La pieza con el ánodo hacia la resistencia. Generador en su seno de fábrica (Sine Wave) de 3,0 V a 100 Hz; los dos canales en continua, X1, 1 V por división y 2 ms por división (los ajustes
      del autor). {cf('[[Con 3,0 V y 1 kΩ no pasan más de {p2_corriente_max}.]]')}
    </figcaption>
  </figure>


  <FijarFrecuencia hz={100} />
  <ol class="p2-pasos">
    <li>
      <p><strong>Referencia:</strong> las dos puntas en el lado del generador de la resistencia. La aplicación toma {PARES} parejas.</p>
      <PasoModo quiere="osciloscopio" para=", en marcha (RUN), con CH1 y CH2 encendidos" />
      <div class="p2-botones">
        <button type="button" class="boton" disabled={!conectado || ec.activo} onclick={() => registrar('misma')} data-registrar-misma>Registrar la referencia</button>
        <label class="boton fichero">Abrir registros de fnlink.py<input type="file" multiple accept=".hex,.bin,.txt" onchange={(e) => abrir('misma', e)} /></label>
      </div>
      {#if misma}<p class="p2-tenue">Referencia: {misma.length} parejas {origen.misma}{referencia ? `; CH2 = ${num(referencia.ganancia, 4)} · CH1 ${referencia.desplazamiento < 0 ? '−' : '+'} ${num(Math.abs(referencia.desplazamiento), 4)} V, con ${Math.round(referencia.resto * 1000)} mV eficaces fuera de la recta y ${referencia.nivelesVistos} niveles de CH1` : ''}.</p>{/if}
    </li>
    <li>
      <p><strong>La pieza:</strong> CH2 en la pieza, sin tocar ningún ajuste de los canales.</p>
      <div class="p2-botones">
        <button type="button" class="boton" disabled={!conectado || ec.activo} onclick={() => registrar('pieza')} data-registrar-pieza>Registrar la pieza</button>
        <label class="boton fichero">Abrir registros de fnlink.py<input type="file" multiple accept=".hex,.bin,.txt" onchange={(e) => abrir('pieza', e)} /></label>
      </div>
      {#if pieza}<p class="p2-tenue">Pieza: {pieza.length} parejas {origen.pieza}.</p>{/if}
      {#if ec.activo}
        <p role="status">{ec.mensaje} {textoPares(ec.pares, ec.objetivo)}. <button type="button" class="boton pequeno" onclick={() => colector.parar()}>Parar</button></p>
      {/if}
    </li>
    <li>
      <label class="p2-campo">
        Resistencia medida con el multímetro (Ω)
        <input type="text" inputmode="decimal" placeholder="por ejemplo 995,9" bind:value={ohmios} onchange={calcular} data-ohmios />
      </label>
    </li>
  </ol>

  {#if error}<p class="p2-rechazo" role="alert" data-rechazo>{error}</p>{/if}

  {#if curva}
    <section data-resultado-curva>
      <h3>Su curva</h3>
      <p class="p2-tenue">
        {curva.puntos.length} puntos (un nivel de CH1 cada uno, de {MINIMO_POR_NIVEL} muestras o más) de {curva.pares} parejas{curva.sinBarrido ? `; ${curva.sinBarrido} parejas en las que CH1 no barre se han dejado fuera` : ''}{curva.sinReferencia ? `; ${curva.sinReferencia} niveles sin referencia` : ''}.
        {#if curva.maximo}El barrido acaba en {formatoSI(curva.maximo.tension, 'V', 4)} y {formatoSI(curva.maximo.corriente, 'A', 3)}.{/if}
      </p>
      <div class="p2-tabla">
        <table>
          <thead><tr><th>Corriente</th><th>Tensión en la pieza</th></tr></thead>
          <tbody>
            {#each CORRIENTES_TABLA as a (a)}
              {@const v = tensionA(curva, a)}
              <tr><td>{formatoSI(a, 'A', 3)}</td><td>{v === null ? 'el barrido no llega' : `${num(v, 3)} V`}</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
      {#if pendiente !== null}
        <p class="p2-aviso">
          De 100 µA a 1 mA la tensión sube {Math.round(pendiente)} mV. No la tome como la pendiente de la unión: con {cuenta ? `${num(cuenta * 1000, 0)} mV` : 'decenas de milivoltios'} por cuenta esta curva sirve para ordenar piezas, no para medir una {cf(
            'pendiente[[ (el autor obtuvo {osciloscopio_pendiente_1n4148} para un 1N4148 frente a {tabla:uniones|^1N4148|mV por década} mV por década con el multímetro)]].',
          )}
        </p>
      {/if}
      {#if piezas.length}
        <label class="p2-campo">
          Compararla con la pieza del autor
          <select bind:value={piezaAutor} data-pieza-autor>
            <option value="">(ninguna)</option>
            {#each piezas as p (p)}<option value={p}>{p}</option>{/each}
          </select>
        </label>
      {/if}
      <ComparaAutor filas={comparadas} etiqueta={practica.etiqueta} nombrePractica={practica.titulo} />
    </section>
  {/if}

  {#if series.length}
    <Grafica {series} xAxis={{ label: 'Tensión en la pieza', unit: 'V', scale: 'linear' }} yAxis={{ label: 'Corriente', unit: 'A', scale: 'log' }} height={260} title="Corriente frente a tensión" ariaLabel="Curva corriente-tensión" help={false} />
    {#if !curva && autor.length}<p class="p2-tenue">Sin medida propia, la gráfica enseña las curvas del autor.</p>{/if}
  {/if}

  <section>
    <h3>Límites que conviene saber</h3>
    <ul class="p2-lista">
      <li>A 1 V por división una cuenta del canal son {numeroComa(voltiosPorCuenta(1) * 1000, 0)} mV. Cada punto promedia las muestras de CH2 de un nivel de CH1, y por eso afina más que una cuenta.</li>
      <li>
        {cf(
          'Los niveles del convertidor no tienen todos la misma anchura[[ (con la misma señal en los dos canales, el autor vio {osciloscopio_niveles} niveles; {osciloscopio_niveles_estrechos} {que:osciloscopio_niveles_estrechos})]]: por eso la referencia se aplica nivel a nivel y no como una recta.',
        )}
      </li>
      <li>
        Se rechaza un registro recortado, una carpeta sin parejas de los dos canales, un CH1 con menos de {MINIMO_NIVELES} niveles (no barre) y una
        referencia que deja más de {numeroComa(MAXIMO_RESTO_REFERENCIA, 1)} V eficaces sin {cf('explicar[[: {que:fallo_referencia_mezclada}, {fallo_referencia_mezclada}]].')}
      </li>
      <li>Una pieza recién tocada está caliente: espere unos minutos sin tocarla antes de registrar.</li>
    </ul>
  </section>
</div>

<style>
  .p2 {
    display: grid;
    gap: 0.6rem;
  }
  .p2 > :global(*) {
    min-width: 0;
  }
  .p2-dibujo {
    margin: 0;
    color: var(--tinta);
  }
  .p2-dibujo svg {
    width: 100%;
    max-width: 30rem;
    height: auto;
  }
  .p2-dibujo figcaption,
  .p2-tenue {
    color: var(--tinta-suave);
    font-size: 0.92rem;
  }
  .p2-pasos {
    display: grid;
    gap: 0.8rem;
    padding-left: 1.3rem;
  }
  .p2-pasos p {
    margin: 0.2rem 0;
  }
  .p2-campo {
    display: grid;
    gap: 0.2rem;
    max-width: 22rem;
  }
  .p2-campo input,
  .p2-campo select {
    font: inherit;
    padding: 0.35rem 0.5rem;
    border: 1px solid var(--linea);
    border-radius: 6px;
    background: var(--fondo);
    color: var(--tinta);
  }
  .p2-botones {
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
  .p2-aviso {
    color: var(--c-precaucion);
    font-size: 0.92rem;
  }
  .p2-rechazo {
    color: var(--c-importante);
    border-left: 3px solid var(--c-importante);
    padding: 0.3rem 0.6rem;
  }
  .p2-tabla {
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
  }
  th:first-child,
  td:first-child {
    text-align: left;
  }
  .p2-lista {
    padding-left: 1.2rem;
    display: grid;
    gap: 0.4rem;
  }
  h3 {
    margin: 0.4rem 0 0.2rem;
    font-family: var(--titulos);
  }
</style>
