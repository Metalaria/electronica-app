<script lang="ts">
  // 2.4: practice 4 of «Caracterizar el banco» (appendix M): the rms value by waveform. For each waveform the reader
  // selects on the generator, the app reads the table the generator is playing (order 0x02, only inside that table),
  // gives its rms value and rectified average over the sine's (lib/banco24/eficaz.ts), and reads the Brymen and the
  // FNIRSI's own multimeter for three seconds. A table saved by the owner's tool (`fnlink.py wave --show --out`) can
  // be opened instead of read.
  import { onDestroy, onMount } from 'svelte';
  import { Grafica, type Series } from '../../grafica';
  import type { PropsPractica } from '../../../lib/banco24/tipos';
  import { fnirsiReal } from '../../../lib/fnirsi-real/conexion.svelte';
  import { brymenReal } from '../../../lib/brymen-real/conexion.svelte';
  import { cargarReferencia, type BancoReferencia } from '../../../lib/banco24/referencia';
  import { compararFormas, formaDeTabla, notaFrecuencia, type MedidaForma } from '../../../lib/banco24/eficaz';
  import { deBrymen, deFnirsi } from '../../../lib/banco24/corriente';
  import { leerFichero } from '../../../lib/banco24/sesiones';
  import { num, porcentaje } from '../../../lib/banco24/comun-b';
  import { columna, tablaConColumnas } from './util';
  // 2.5: his ratios next to the author's (no verdict)
  import { filasM4 } from '../../../lib/banco24/comparar-autor';
  import ComparaAutor from '../ComparaAutor.svelte';
  // 2.5: the 50 Hz set from here (order 0x05, link patch 7), the mode each step needs, and the safety guard
  import FijarFrecuencia from '../../instrumentos/practicas/FijarFrecuencia.svelte';
  import PasoModo from '../PasoModo.svelte';
  import { altoBrymen, altoFnirsi } from '../../../lib/guarda-medidor';

  let { practica }: PropsPractica = $props();

  const FORMAS = ['Sine Wave', 'Square Wave', 'Sawtooth wave', 'Half-wave', 'Full Wave'] as const;
  const NOMBRES: Record<string, string> = {
    'Sine Wave': 'Senoidal',
    'Square Wave': 'Cuadrada',
    'Sawtooth wave': 'Diente de sierra al 50 % (triangular)',
    'Half-wave': 'Media onda',
    'Full Wave': 'Onda completa',
  };
  const SEGUNDOS = 3;

  const c = fnirsiReal;
  const b = brymenReal;
  let ref = $state<BancoReferencia | null>(null);
  onMount(() => void cargarReferencia().then((r) => (ref = r)));

  let forma = $state<string>('Sine Wave');
  let filas = $state<MedidaForma[]>([]);
  let tomando = $state(false);
  let error = $state('');
  let tablaAbierta = $state<number[] | null>(null);
  let cancelado = false;
  onDestroy(() => (cancelado = true));

  // (the waveform the status stream says is selected, while the reader has not chosen one)
  let tocado = false;
  $effect(() => {
    const g = c.generador;
    if (!tocado && g && g.forma <= 4) forma = FORMAS[g.forma]!;
  });

  const seno = $derived(filas.find((f) => f.nombre === 'Sine Wave') ?? null);
  const comparadas = $derived(seno ? compararFormas(filas, seno) : []);
  const filasAutor = $derived(filasM4(ref, comparadas, NOMBRES));

  const espera = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

  async function tomar() {
    error = '';
    tomando = true;
    try {
      // (2.5: a meter in current while this practice measures AC volts: nothing is taken, lib/guarda-medidor.ts)
      const alto = () => altoBrymen(b.vigente(), 'V') ?? altoFnirsi(c.multimetroVigente(), 'V');
      if (alto()) throw new Error(alto()!);
      let tabla = tablaAbierta;
      if (!tabla) {
        if (c.estado !== 'conectado') throw new Error('Conecte el FNIRSI para leer su tabla, o abra la tabla guardada con fnlink.py.');
        tabla = await c.leerTablaOnda();
      }
      const t = formaDeTabla(tabla);
      const vb: number[] = [];
      const vf: number[] = [];
      let frecuencia: number | null = null;
      let hb = 0;
      let hf = 0;
      const fin = Date.now() + SEGUNDOS * 1000;
      while (Date.now() < fin && !cancelado) {
        await espera(150);
        if (alto()) throw new Error(alto()!);
        if (b.hora !== hb) {
          hb = b.hora;
          const l = deBrymen(b.vigente());
          if (l && l.magnitud === 'V' && l.naturaleza === 'CA' && l.valor !== null) vb.push(l.valor);
        }
        if (c.horaMultimetro !== hf) {
          hf = c.horaMultimetro;
          const lf = c.multimetroVigente();
          const l = deFnirsi(lf);
          if (l && l.magnitud === 'V' && l.naturaleza === 'CA' && l.valor !== null) {
            vf.push(l.valor);
            frecuencia = lf?.frecuencia ?? null;
          }
        }
      }
      const media = (v: number[]) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : null);
      const fila: MedidaForma = { nombre: forma, tabla: t, brymen: media(vb), fnirsi: media(vf), frecuenciaFnirsi: vf.length ? frecuencia : null };
      filas = [...filas.filter((f) => f.nombre !== forma), fila].sort((a, x) => FORMAS.indexOf(a.nombre as 'Sine Wave') - FORMAS.indexOf(x.nombre as 'Sine Wave'));
      if (fila.brymen === null && fila.fnirsi === null) error = 'Ningún multímetro dio una lectura de tensión alterna en esos tres segundos: la tabla sí está, sin medidas.';
      tablaAbierta = null;
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      tomando = false;
    }
  }

  async function abrirTabla(ev: Event) {
    const input = ev.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    const l = leerFichero(f.name, new Uint8Array(await f.arrayBuffer()));
    if (l.tabla) {
      tablaAbierta = l.tabla;
      error = '';
    } else error = `«${f.name}» no es una tabla de 100 muestras del generador.`;
  }

  const autor = $derived(tablaConColumnas(ref, practica.etiqueta, [/eficaz/i, /rectificada/i]));
  const series = $derived.by(() => {
    const s: Series[] = [];
    const diagonal = Float64Array.from([0.4, 1.6]);
    s.push({ name: 'Sigue el valor eficaz', unit: '', x: diagonal, y: diagonal, dashed: true });
    const pon = (nombre: string, x: (number | null)[], y: (number | null)[]) => {
      const k = x.map((_, i) => i).filter((i) => x[i] !== null && y[i] !== null).sort((a, z) => x[a]! - x[z]!);
      if (k.length >= 2) s.push({ name: nombre, unit: '', x: Float64Array.from(k, (i) => x[i]!), y: Float64Array.from(k, (i) => y[i]!) });
    };
    if (comparadas.length >= 2) {
      const x = comparadas.map((f) => f.eficazRel);
      pon('Su Brymen', x, comparadas.map((f) => f.brymenRel));
      pon('Su FNIRSI', x, comparadas.map((f) => f.fnirsiRel));
      pon('Un medidor de valor medio', x, comparadas.map((f) => f.rectificadaRel));
    } else if (autor) {
      const x = columna(autor, /eficaz/i);
      pon('Autor: Brymen', x, columna(autor, /brymen \/|su lectura del seno/i));
      pon('Un medidor de valor medio', x, columna(autor, /rectificada/i));
    }
    return s.length > 1 ? s : [];
  });
</script>

<div class="p4" data-practica-b="4" data-etiqueta={practica.etiqueta}>
  <figure class="p4-dibujo">
    <svg viewBox="0 0 340 124" role="img" aria-label="Montaje: las pinzas del generador del FNIRSI a las puntas del Brymen y del multímetro del FNIRSI, sin nada más.">
      <g fill="none" stroke="currentColor" stroke-width="1.6">
        <rect x="10" y="35" width="80" height="50" rx="6" />
        <rect x="200" y="10" width="128" height="36" rx="6" />
        <rect x="200" y="70" width="128" height="36" rx="6" />
        <path d="M90 70 H170 V38 H200 M170 70 V98 H200" />
      </g>
      <path d="M90 50 H150 V22 H200 M150 50 V82 H200" fill="none" stroke="#d9452b" stroke-width="1.6" />
      <g font-size="12" fill="currentColor" font-family="var(--sans)">
        <text x="20" y="64">Generador</text>
        <text x="210" y="33">FNIRSI · V~</text>
        <text x="210" y="93">Brymen · V~</text>
        <text x="10" y="120">Nada más conectado: 50 Hz, 3,0 V.</text>
      </g>
    </svg>
    <figcaption>
      Las pinzas del generador a las puntas de los dos multímetros, los dos en voltios de alterna. En la placa del autor, con algo más conectado, las
      lecturas salieron más bajas que en las pinzas.
    </figcaption>
  </figure>


  <ol class="p4-pasos">
    <li>
      En el generador del FNIRSI, elija la forma de onda (empiece por el seno) a 50 Hz y 3,0 V, y vuelva al multímetro, en tensión alterna.
      <FijarFrecuencia hz={50} />
      {#if c.modo !== 'multimetro'}<PasoModo quiere="generador" para=" para elegir la forma de onda" />{/if}
      <PasoModo quiere="multimetro" para=", en tensión alterna, para leer" />
    </li>
    <li>
      <label>
        La forma elegida
        <select bind:value={forma} onchange={() => (tocado = true)} data-forma>
          {#each FORMAS as f (f)}<option value={f}>{NOMBRES[f]} ({f})</option>{/each}
        </select>
      </label>
    </li>
    <li>
      <div class="p4-botones">
        <button type="button" class="boton primario" disabled={tomando} onclick={tomar} data-tomar-forma>
          {tomando ? `Leyendo (${SEGUNDOS} s)…` : tablaAbierta ? 'Tomar con la tabla abierta' : 'Leer la tabla y los multímetros'}
        </button>
        <label class="boton fichero">Abrir una tabla de fnlink.py<input type="file" accept=".txt" onchange={abrirTabla} /></label>
      </div>
      {#if tablaAbierta}<p class="p4-tenue">Tabla abierta: {tablaAbierta.length} muestras, de {Math.min(...tablaAbierta)} a {Math.max(...tablaAbierta)}.</p>{/if}
    </li>
  </ol>

  {#if error}<p class="p4-rechazo" role="alert" data-rechazo>{error}</p>{/if}

  {#if filas.length}
    {#if !seno}<p class="p4-aviso">Tome también el seno: las demás formas se comparan con él.</p>{/if}
    <div class="p4-tabla" data-resultado-eficaz>
      <table>
        <thead>
          <tr>
            <th>Forma</th><th>Eficaz / seno</th><th>Media rect. / seno</th><th>Valor medio frente a eficaz</th><th>Brymen</th><th>Brymen / su seno</th>
            <th>FNIRSI</th><th>FNIRSI frente al Brymen</th>
          </tr>
        </thead>
        <tbody>
          {#each seno ? comparadas : [] as f (f.nombre)}
            <tr>
              <td>{NOMBRES[f.nombre] ?? f.nombre}</td>
              <td>{num(f.eficazRel, 4)}</td>
              <td>{num(f.rectificadaRel, 4)}</td>
              <td>{porcentaje(f.medioFrenteEficaz, 1)}</td>
              <td>{f.brymen === null ? '—' : `${num(f.brymen, 4)} V`}</td>
              <td>{f.brymenRel === null ? '—' : `${num(f.brymenRel, 4)}${f.brymenFrenteEficaz === null ? '' : ` (${porcentaje(f.brymenFrenteEficaz)})`}`}</td>
              <td>{f.fnirsi === null ? '—' : `${num(f.fnirsi, 4)} V${f.frecuenciaFnirsi !== null ? ` · ${f.frecuenciaFnirsi} Hz` : ''}`}</td>
              <td>{f.fnirsiFrenteBrymen === null ? '—' : porcentaje(f.fnirsiFrenteBrymen)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    {#each comparadas as f (f.nombre)}
      {@const nota = f.fnirsi !== null ? notaFrecuencia(f.fnirsi, f.frecuenciaFnirsi) : null}
      {#if nota}<p class="p4-tenue" data-nota-0hz>{NOMBRES[f.nombre]}: {nota}</p>{/if}
    {/each}
    <p class="p4-tenue">
      «Valor medio frente a eficaz»: cuánto de más o de menos marcaría, con esa tabla, un medidor que rectifica, promedia y multiplica por 1,111 (correcto
      solo con senos). Entre paréntesis, el Brymen frente al valor eficaz de la tabla.
    </p>
    <ComparaAutor filas={filasAutor} etiqueta={practica.etiqueta} nombrePractica={practica.titulo} />
  {/if}

  {#if series.length}
    <Grafica {series} xAxis={{ label: 'Eficaz de la tabla / el del seno', unit: '', scale: 'linear' }} yAxis={{ label: 'Lectura / la del seno', unit: '', scale: 'linear' }} height={240} title="¿Qué columna sigue cada medidor?" ariaLabel="Lectura de cada medidor frente al valor eficaz de la tabla" help={false} />
    {#if comparadas.length < 2 && autor}<p class="p4-tenue">Sin medida propia, la gráfica enseña la del autor: {autor.titulo}.</p>{/if}
  {/if}
</div>

<style>
  .p4 {
    display: grid;
    gap: 0.6rem;
  }
  .p4 > :global(*) {
    min-width: 0;
  }
  .p4-dibujo {
    margin: 0;
    color: var(--tinta);
  }
  .p4-dibujo svg {
    width: 100%;
    max-width: 30rem;
    height: auto;
  }
  .p4-dibujo figcaption,
  .p4-tenue {
    color: var(--tinta-suave);
    font-size: 0.92rem;
  }
  .p4-pasos {
    display: grid;
    gap: 0.6rem;
    padding-left: 1.3rem;
  }
  .p4-pasos label {
    display: grid;
    gap: 0.2rem;
    max-width: 24rem;
  }
  select {
    width: 100%;
    max-width: 100%;
    font: inherit;
    padding: 0.3rem;
    border: 1px solid var(--linea);
    border-radius: 6px;
    background: var(--fondo);
    color: var(--tinta);
  }
  .p4-botones {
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
  .p4-aviso {
    color: var(--c-precaucion);
  }
  .p4-rechazo {
    color: var(--c-importante);
    border-left: 3px solid var(--c-importante);
    padding: 0.3rem 0.6rem;
  }
  .p4-tabla {
    overflow-x: auto;
  }
  table {
    border-collapse: collapse;
    font-size: 0.88rem;
    font-variant-numeric: tabular-nums;
  }
  th,
  td {
    border-bottom: 1px solid var(--linea);
    padding: 0.25rem 0.45rem;
    text-align: right;
    white-space: nowrap;
  }
  th:first-child,
  td:first-child {
    text-align: left;
  }
</style>
