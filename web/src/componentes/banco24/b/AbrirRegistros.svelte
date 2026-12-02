<script lang="ts">
  // 2.4: «Abrir registros de fnlink.py»: the files the owner's tool writes (meter logs with or without the Brymen,
  // sweeps, bu86x.py logs, generator tables and oscilloscope records), read and decoded by the app
  // (lib/banco24/sesiones.ts) and shown with the analyses of «Caracterizar el banco»: the two meters compared, the
  // steps of a sweep or of a staircase, a table's rms value, the records' traces. Response and curve are in
  // practices 1 and 2, which open the same records.
  import { Grafica, formatoSI, type Series } from '../../grafica';
  import { leerFichero, pasosRegistrados, type FicheroSesion } from '../../../lib/banco24/sesiones';
  import { compararPareja, encontrarEscalones } from '../../../lib/banco24/analisis';
  import { resumirPasos } from '../../../lib/banco24/barrido';
  import { formaDeTabla } from '../../../lib/banco24/eficaz';
  import { emparejar } from '../../../lib/banco24/respuesta';
  import { voltios } from '../../../lib/fnirsi-real/osciloscopio';
  import { NOTA_CERO_HZ } from '../../../lib/fnirsi-real/cero-hz';
  import { num, porcentaje } from '../../../lib/banco24/comun-b';

  let ficheros = $state<FicheroSesion[]>([]);
  let leyendo = $state(false);

  async function abrir(ev: Event) {
    const input = ev.currentTarget as HTMLInputElement;
    const lista = [...(input.files ?? [])];
    input.value = '';
    leyendo = true;
    const v: FicheroSesion[] = [];
    for (const f of lista) v.push(leerFichero(f.name, new Uint8Array(await f.arrayBuffer())));
    ficheros = v;
    leyendo = false;
  }

  const registros = $derived(ficheros.filter((f) => f.traza).map((f) => f.traza!));
  const pares = $derived(emparejar(registros));
  const otros = $derived(ficheros.filter((f) => f.tipo !== 'osciloscopio'));

  const TIPO: Record<FicheroSesion['tipo'], string> = {
    osciloscopio: 'registro del osciloscopio',
    medidores: 'registro de los multímetros (fnlink.py meter)',
    brymen: 'registro del Brymen (bu86x.py)',
    tabla: 'tabla del generador',
    desconocido: 'no es un fichero que la aplicación conozca',
  };

  const valor = (v: number | null, unidad = 'V') => (v === null ? '—' : formatoSI(v, unidad, 5));

  function serieTiempo(f: FicheroSesion): Series[] {
    const s: Series[] = [];
    for (const m of ['fnirsi', 'brymen'] as const) {
      const l = (f.lecturas?.[m] ?? []).filter((x) => x.valor !== null);
      if (l.length >= 2) s.push({ name: m === 'fnirsi' ? 'FNIRSI' : 'Brymen', unit: '', x: Float64Array.from(l, (x) => x.t - l[0]!.t), y: Float64Array.from(l, (x) => x.valor!) });
    }
    return s;
  }

  function serieTabla(t: number[]): Series[] {
    return [{ name: 'Tabla', unit: '', x: Float64Array.from(t, (_, i) => i), y: Float64Array.from(t) }];
  }

  const seriePar = $derived.by((): Series[] => {
    const p = pares[0];
    if (!p) return [];
    const dt = p.ch1.ajustes.periodoMuestra;
    return [p.ch1, p.ch2].map((t) => ({ name: `CH${t.canal + 1}`, unit: 'V', x: Float64Array.from(t.muestras, (_, i) => i * dt), y: Float64Array.from(t.muestras, (m) => voltios(t, m)) }));
  });
</script>

<section class="ar" data-abrir-registros>
  <p>
    Abra uno o varios ficheros de una sesión de la herramienta del autor (repositorio Metalaria/fnirsi-2c53t-link, carpeta <code>sessions/</code>):
    registros de <code>fnlink.py meter</code> (con o sin el Brymen, y los de <code>sweep</code>), de <code>bu86x.py read</code>, tablas de
    <code>wave --show --out</code> y registros de <code>scope</code> (<code>.hex</code> o <code>.bin</code>). Se leen con los decodificadores de esta
    aplicación; nada sale del dispositivo.
  </p>
  <label class="boton primario fichero">{leyendo ? 'Leyendo…' : 'Abrir ficheros'}<input type="file" multiple accept=".txt,.hex,.bin,.log" onchange={abrir} data-abrir-ficheros /></label>

  {#if registros.length}
    <article class="ar-fichero" data-registros-osciloscopio>
      <h3>{registros.length} registros del osciloscopio · {pares.length} parejas de CH1 y CH2</h3>
      {#if pares[0]}
        <p class="ar-tenue">
          {formatoSI(pares[0].ch1.ajustes.tiempoDiv, 's', 3)} por división; CH1 a {formatoSI(pares[0].ch1.ajustes.canales[0].voltiosDiv, 'V', 3)} y CH2 a
          {formatoSI(pares[0].ch2.ajustes.canales[1].voltiosDiv, 'V', 3)} por división{registros.some((t) => t.saturada) ? '; hay registros recortados' : ''}. Para
          la respuesta en frecuencia o la curva de una pieza, ábralos en las prácticas 1 y 2 (la referencia y la medida por separado).
        </p>
        <Grafica series={seriePar} xAxis={{ label: 'Tiempo', unit: 's', scale: 'linear' }} yAxis={{ label: 'Tensión', unit: 'V', scale: 'linear' }} height={200} title="La primera pareja" ariaLabel="La primera pareja de registros" help={false} />
      {/if}
    </article>
  {/if}

  {#each otros as f (f.nombre)}
    <article class="ar-fichero" data-fichero-sesion={f.tipo}>
      <h3>{f.nombre} · {TIPO[f.tipo]}</h3>
      {#each f.avisos as a (a)}<p class="ar-aviso">{a}</p>{/each}
      {#if f.saltadas}<p class="ar-tenue">{f.saltadas} líneas que no son lecturas se han saltado.</p>{/if}

      {#if f.tipo === 'medidores' || f.tipo === 'brymen'}
        {@const l = f.lecturas!}
        {@const par = compararPareja(l.fnirsi, l.brymen)}
        <table>
          <thead><tr><th></th><th>Lecturas</th><th>Mínima</th><th>Máxima</th><th>Media</th></tr></thead>
          <tbody>
            {#each [['FNIRSI', par.fnirsi], ['Brymen', par.brymen]] as const as [nombre, r] (nombre)}
              {#if r.n}<tr><td>{nombre}</td><td>{r.n}</td><td>{valor(r.minimo)}</td><td>{valor(r.maximo)}</td><td>{valor(r.media)}</td></tr>{/if}
            {/each}
          </tbody>
        </table>
        {#if par.diferencia !== null}<p>FNIRSI respecto al Brymen, entre las medias: <strong>{porcentaje(par.diferencia)}</strong>.</p>{/if}
        {#if l.fnirsi.some((x) => x.frecuencia === 0)}<p class="ar-tenue">{NOTA_CERO_HZ}</p>{/if}
        {#if f.pasos?.length}
          {@const r = resumirPasos(pasosRegistrados(f), { inicio: 2, fin: 0.5 })}
          <p class="ar-tenue">Barrido: {f.barrido ?? `${f.pasos.length} pasos`}. De cada paso se dejan fuera sus 2 primeros segundos y el último medio segundo; «se mueve» marca un medidor que no se quedó quieto.</p>
          <div class="ar-tabla">
            <table>
              <thead><tr><th>Paso</th><th>Tabla</th><th>Cuenta media</th><th>FNIRSI</th><th>Brymen</th><th>Diferencia</th><th></th></tr></thead>
              <tbody>
                {#each r as p (p.n)}
                  <tr>
                    <td>{p.n}</td>
                    <td>{p.nombre}</td>
                    <td>{num(p.cuenta, 2)}</td>
                    <td>{valor(p.fnirsi.media)}</td>
                    <td>{valor(p.brymen.media)}</td>
                    <td>{p.fnirsi.media !== null && p.brymen.media ? porcentaje((p.fnirsi.media / p.brymen.media - 1) * 100, 3) : '—'}</td>
                    <td>{p.mueve.length ? 'se mueve' : ''}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {:else if f.tipo === 'medidores'}
          {@const e = encontrarEscalones(l.fnirsi, l.brymen)}
          {#if e.length > 1}
            <p class="ar-tenue">{e.length} escalones donde la lectura del FNIRSI se queda 4 s o más (se dejan fuera sus 2 primeros segundos y los 1,5 últimos):</p>
            <div class="ar-tabla">
              <table>
                <thead><tr><th>Desde</th><th>FNIRSI</th><th>Brymen</th><th>Diferencia</th><th></th></tr></thead>
                <tbody>
                  {#each e as x (x.desde)}
                    <tr><td>{num(x.desde - (l.fnirsi[0]?.t ?? 0), 1)} s</td><td>{valor(x.fnirsi)}</td><td>{valor(x.brymen)}</td><td>{x.diferencia === null ? '—' : porcentaje(x.diferencia, 3)}</td><td>{x.mueve ? 'se mueve' : ''}</td></tr>
                  {/each}
                </tbody>
              </table>
            </div>
          {/if}
        {/if}
        {@const s = serieTiempo(f)}
        {#if s.length}<Grafica series={s} xAxis={{ label: 'Tiempo', unit: 's', scale: 'linear' }} yAxis={{ label: 'Lectura', unit: '', scale: 'linear' }} height={200} title="Lecturas a lo largo del registro" ariaLabel="Lecturas frente al tiempo" help={false} />{/if}
      {:else if f.tipo === 'tabla'}
        {@const t = formaDeTabla(f.tabla!)}
        <p>
          {f.tabla!.length} muestras de {t.bajo} a {t.alto}; media {num(t.media, 2)}; valor eficaz {num(t.eficaz, 2)} y media rectificada {num(t.rectificada, 2)} cuentas
          (respecto a su media). Para compararla con el seno, ábrala en la práctica 4.
        </p>
        <Grafica series={serieTabla(f.tabla!)} xAxis={{ label: 'Muestra', unit: '', scale: 'linear' }} yAxis={{ label: 'Cuenta', unit: '', scale: 'linear' }} height={180} title="La tabla del generador" ariaLabel="La tabla del generador" help={false} />
      {/if}
    </article>
  {/each}
</section>

<style>
  .ar {
    display: grid;
    gap: 0.6rem;
  }
  .fichero {
    position: relative;
    overflow: hidden;
    justify-self: start;
  }
  .fichero input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }
  .ar-fichero {
    border: 1px solid var(--linea);
    border-radius: 8px;
    padding: 0.5rem 0.7rem;
    background: var(--superficie);
    display: grid;
    gap: 0.4rem;
    min-width: 0;
  }
  .ar-fichero h3 {
    margin: 0;
    font-family: var(--titulos);
    overflow-wrap: anywhere;
  }
  .ar-tenue {
    color: var(--tinta-suave);
    font-size: 0.92rem;
  }
  .ar-aviso {
    color: var(--c-precaucion);
  }
  .ar-tabla {
    overflow-x: auto;
    max-height: 22rem;
    overflow-y: auto;
  }
  table {
    border-collapse: collapse;
    font-size: 0.88rem;
    font-variant-numeric: tabular-nums;
  }
  th,
  td {
    border-bottom: 1px solid var(--linea);
    padding: 0.2rem 0.45rem;
    text-align: right;
    white-space: nowrap;
  }
  th:first-child,
  td:first-child {
    text-align: left;
  }
</style>
