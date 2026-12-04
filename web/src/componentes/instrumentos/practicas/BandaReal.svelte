<script lang="ts">
  // 2.3: «Su medida frente a la banda de tolerancias». The expected result of the practice's bench as a band: the
  // simulated instruments' readings across several runs with each R, C and L drawn within its tolerance
  // (lib/banda-real), and the real Brymen's or FNIRSI's reading, or the real FNIRSI's trace aligned on the trigger,
  // over it, with one line saying whether it falls inside and, when it does not, the causes the application can check
  // (causas.ts), each with its section of the book. Shown only where the platform can read a real instrument.
  import { untrack } from 'svelte';
  import type { Practica } from './tipos';
  import type { Banco } from '../banco.svelte.ts';
  import { varianteDe } from './aplicar';
  import { prepararSalto } from '../../../lib/ruta.svelte';
  import { formatoSI } from '../../grafica/formato';
  import { brymenReal } from '../../../lib/brymen-real/conexion.svelte';
  import { incertidumbre } from '../../../lib/brymen-real/comparar';
  import { noEnVivo } from '../../../lib/brymen-real/lectura';
  import { altoBrymen, altoFnirsi } from '../../../lib/guarda-medidor';
  import { fnirsiReal } from '../../../lib/fnirsi-real/conexion.svelte';
  // 3.0 (app30a): the instruments the user chose for his bench; one he left out is not read here
  import { bancoUsa } from '../../../lib/banco30/eleccion.svelte';
  import { pantallaFnirsiPara } from '../../../lib/fnirsi-real/comparar';
  import { exactitudFnirsi } from '../../../lib/registro-real/comparar';
  import { nombreForma } from '../../../lib/fnirsi-real/estado';
  import { CUENTAS_POR_DIVISION, DIVISIONES_X, DIVISIONES_Y, MUESTRAS_POR_DIVISION, medirTraza, type Traza } from '../../../lib/fnirsi-real/osciloscopio';
  import { bandaPractica, type BandaCanal, type BandaMedidor } from '../../../lib/banda-real/calculo.svelte';
  import { COBERTURA_DENTRO, cobertura, envolvente, lineaValor, situar, textoBanda, type Envolvente } from '../../../lib/banda-real/banda';
  import { causasTraza, causasValor, textoPiezas, type Causa } from '../../../lib/banda-real/causas';
  import { TOLERANCIA_DEFECTO } from '../../../lib/banda-real/tolerancias';
  import { criterioAlineacion, pantallaAlineada, voltiosDe } from '../../../lib/banda-real/captura';
  import type { PantallaReal } from '../../../lib/brymen-real/protocolo';
  // 2.4: the reader's bench profile (appendix M): a FNIRSI reading corrected by what his practices measured, said so
  import { cargarPerfil, estadoPerfil } from '../../../lib/banco24/perfil.svelte';
  // 3.0: first what the profile learnt from the bench notebook (its range, its frequency band), then the 2.4 results
  import { corregirLecturaBrymen, corregirLecturaFnirsi } from '../../../lib/perfil30/corregir';
  import { cargarAprendido, perfilAprendido } from '../../../lib/perfil30/aprendido.svelte';
  // 2.5: the lines of this band, as shown, into the bench notebook
  import { anotar } from '../../../lib/cuaderno/cuaderno.svelte';
  import { entradaBanda } from '../../../lib/cuaderno/desde';

  let { p, b, nivel = 3 }: { p: Practica; b: Banco; /** Heading level: 4 inside a lab's step card, whose title is an h3. */ nivel?: 3 | 4 } = $props();

  // 2.4: the profile is read once (it is small); nothing else changes without it
  $effect(() => void cargarPerfil().catch(() => undefined));
  $effect(() => void cargarAprendido().catch(() => undefined));
  $effect(() => {
    const practica = p;
    const banco = b;
    const ctx = { practica: practica.n, libro: practica.label, banco, circuito: () => varianteDe(practica, banco.variante).circuito };
    untrack(() => bandaPractica.fijar(ctx));
    return () => bandaPractica.soltar(ctx);
  });

  const B = bandaPractica;
  let anotadaBanda = $state('');
  const disponible = $derived(brymenReal.disponible || fnirsiReal.disponible);
  const r = $derived(B.resultado);
  const vigente = $derived.by(() => {
    void b.plan.netlist;
    return B.vigente;
  });
  const pct = (x: number) => `${Math.round(x * 100)} %`;
  const tolTexto = $derived(
    `Si el libro no da otra cifra, se suponen resistencias del ±${pct(TOLERANCIA_DEFECTO.R)}, condensadores del ±${pct(TOLERANCIA_DEFECTO.C)} y bobinas del ±${pct(TOLERANCIA_DEFECTO.L)}.`,
  );
  const piezasTexto = $derived.by(() => {
    if (!r) return '';
    if (!r.piezas.length) return 'Este montaje no tiene en la aplicación piezas con tolerancia (lo demás son modelos): la banda es solo el valor simulado.';
    const libro = r.piezas.filter((x) => x.origen !== 'defecto');
    const delLibro = libro.length === r.piezas.length ? ' Esas tolerancias son las del libro.' : libro.length ? ` La de ${libro.map((x) => x.nombre).join(' y ')} es la del libro.` : '';
    return `Piezas variadas: ${textoPiezas(r.piezas)}.${delLibro} Los diodos, LED, transistores y las fuentes son modelos y no se varían.`;
  });

  function seguir(c: Causa) {
    void c;
    prepararSalto({ texto: `Volver a la práctica ${p.n}` });
  }

  // ---------------------------------------------------------------- multimeters

  const NOMBRE_ACDC: Record<string, string> = { cc: 'en continua', ca: 'en alterna', cacc: 'en alterna + continua' };
  const f4 = (v: number, u: string) => formatoSI(v, u, 4);

  /** The real display for a band of a meter, or why it cannot be compared. */
  function lecturaPara(m: BandaMedidor, pantalla: PantallaReal | null, de: string): { p: PantallaReal } | { aviso: string } | null {
    if (!pantalla) return null;
    if (pantalla.valor === null || pantalla.ol) return { aviso: `${de} no muestra un número que se pueda comparar.` };
    if (pantalla.unidad !== m.unidad) return { aviso: `${de} mide en ${pantalla.prefijo}${pantalla.unidad || '—'} y la banda es en ${m.unidad}: elija la misma función.` };
    if (m.acdc) {
      const acdc = pantalla.ac && pantalla.dc ? 'cacc' : pantalla.ac ? 'ca' : 'cc';
      if (acdc !== m.acdc) return { aviso: `${de} mide ${NOMBRE_ACDC[acdc]} y la banda es ${NOMBRE_ACDC[m.acdc]}: elija la misma función.` };
    }
    return { p: pantalla };
  }

  interface ComparacionValor {
    de: string;
    linea: string;
    /** 2.4: the reading was corrected with the bench profile: the sentence that says how (else absent). */
    perfil?: string;
    dentro: boolean;
    x: number;
    causas: Causa[];
  }

  /** One real reading over one band, in words. */
  function comparar(m: BandaMedidor, x: number, u: number | null, de: string, instrumento: string): ComparacionValor {
    const pos = situar(x, m.banda, u);
    const dentro = pos === 'dentro' || pos === 'exactitud';
    return { de, x, linea: lineaValor(x, m.banda, m.unidad, de, u, instrumento), dentro, causas: dentro || !r ? [] : causasValor({ real: x, banda: m.banda, unidad: m.unidad, piezas: r.piezas }) };
  }

  // The real Brymen over the simulated Brymen's band (or the only band there is), the real FNIRSI's multimeter over the
  // simulated FNIRSI multimeter's band (or the only one).
  const comparacionesValor = $derived.by((): { m: BandaMedidor; cs: (ComparacionValor | { aviso: string })[] }[] => {
    if (!r || !vigente) return [];
    const lb = bancoUsa('brymen') && brymenReal.estado === 'conectado' ? brymenReal.lectura : null;
    const lf = bancoUsa('fnirsi') && fnirsiReal.estado === 'conectado' && fnirsiReal.modo === 'multimetro' ? fnirsiReal.multimetro : null;
    const paraBrymen = r.medidores.find((x) => x.id === 'bm') ?? r.medidores[0];
    const paraFnirsi = r.medidores.find((x) => x.id === 'fn') ?? r.medidores[0];
    return r.medidores.map((m) => {
      const cs: (ComparacionValor | { aviso: string })[] = [];
      // (2.5: the safety guard comes first: the real meter in current for a voltage band, or the other way round)
      if (lb && m === paraBrymen && altoBrymen(lb, m.unidad)) cs.push({ aviso: altoBrymen(lb, m.unidad)! });
      else if (lb && m === paraBrymen && noEnVivo(lb)) cs.push({ aviso: noEnVivo(lb)! });
      else if (lb && m === paraBrymen) {
        const t = lecturaPara(m, lb.principal, 'Su Brymen');
        if (t && 'p' in t) {
          // (3.0: corrected only with what the profile learnt against values known beforehand, and said so)
          const corr = corregirLecturaBrymen(perfilAprendido(), t.p.valor!, { unidad: t.p.unidad, prefijo: t.p.prefijo, decimales: t.p.decimales, ac: t.p.ac, frecuencia: null });
          const u = incertidumbre(t.p, lb);
          cs.push(corr ? { ...comparar(m, corr.valor, u, 'su Brymen, corregida', 'Brymen'), perfil: `Lectura ${corr.texto}.` } : comparar(m, t.p.valor!, u, 'su Brymen', 'Brymen'));
        }
        else if (t) cs.push(t);
      }
      if (lf && m === paraFnirsi) {
        if (altoFnirsi(lf, m.unidad)) cs.push({ aviso: altoFnirsi(lf, m.unidad)! });
        else if (lf.esperando) cs.push({ aviso: 'Su FNIRSI está en Auto y no detecta nada en las puntas: elija la función.' });
        else if (!lf.fiable) cs.push({ aviso: lf.motivo || 'Su FNIRSI no da ahora una lectura fiable.' });
        else {
          const t = lecturaPara(m, pantallaFnirsiPara(lf, m.unidad) ?? lf.pantalla, 'Su FNIRSI');
          if (t && 'p' in t) {
            const u = exactitudFnirsi({ ...lf, pantalla: t.p }).incertidumbre;
            // 2.4: with the bench profile, the reading corrected by what his practices measured (and said so); without
            // it, the manufacturer's accuracy as before
            const corr = corregirLecturaFnirsi(estadoPerfil.items, perfilAprendido(), t.p.valor!, { unidad: t.p.unidad, prefijo: t.p.prefijo, ac: t.p.ac, decimales: t.p.decimales, frecuencia: lf.frecuencia });
            cs.push(corr ? { ...comparar(m, corr.valor, u, 'su FNIRSI, corregida', 'FNIRSI'), perfil: `Lectura ${corr.texto}.` } : comparar(m, t.p.valor!, u, 'su FNIRSI', 'FNIRSI'));
          }
          else if (t) cs.push(t);
        }
      }
      return { m, cs };
    });
  });

  /** The bar of a value band: its domain and the positions (0–300) of the band, the nominal value and the reading. */
  function barra(m: BandaMedidor, xs: number[]) {
    const lo0 = Math.min(m.banda.min, ...xs);
    const hi0 = Math.max(m.banda.max, ...xs);
    const ancho = hi0 - lo0 || Math.abs(m.banda.nominal) * 0.02 || 1;
    const lo = lo0 - ancho * 0.15;
    const hi = hi0 + ancho * 0.15;
    const px = (v: number) => 10 + ((v - lo) / (hi - lo)) * 280;
    return { a: px(m.banda.min), z: px(m.banda.max), n: px(m.banda.nominal), x: xs.map(px) };
  }

  // ---------------------------------------------------------------- oscilloscope channels

  const ANCHO = DIVISIONES_X * MUESTRAS_POR_DIVISION;
  const ALTO = DIVISIONES_Y * CUENTAS_POR_DIVISION;
  const COLOR = ['#d99a1c', '#3b8fd9'] as const;
  const rejilla = { x: Array.from({ length: DIVISIONES_X - 1 }, (_, k) => (k + 1) * MUESTRAS_POR_DIVISION), y: Array.from({ length: DIVISIONES_Y - 1 }, (_, k) => (k + 1) * CUENTAS_POR_DIVISION) };

  // The real traces arrive several times a second: the comparison follows them once a second (as FnirsiReal's).
  let trazas = $state.raw<(Traza | null)[]>([null, null]);
  $effect(() => {
    const leer = () => {
      const ts = bancoUsa('fnirsi') && fnirsiReal.estado === 'conectado' && fnirsiReal.modo === 'osciloscopio' ? fnirsiReal.trazas : [null, null];
      if (ts[0] !== trazas[0] || ts[1] !== trazas[1]) trazas = [ts[0] ?? null, ts[1] ?? null];
    };
    untrack(leer);
    const t = setInterval(leer, 1000);
    return () => clearInterval(t);
  });
  // (at once when a channel appears or goes)
  $effect(() => {
    const ts = bancoUsa('fnirsi') && fnirsiReal.estado === 'conectado' && fnirsiReal.modo === 'osciloscopio' ? fnirsiReal.trazas : [null, null];
    untrack(() => {
      if (!ts[0] !== !trazas[0] || !ts[1] !== !trazas[1]) trazas = [ts[0] ?? null, ts[1] ?? null];
    });
  });

  interface VistaCanal {
    c: BandaCanal;
    env: Envolvente;
    real: { t: Traza; v: Float64Array; alineada: boolean } | null;
    aviso: string;
    linea: string;
    dentro: boolean | null;
    causas: Causa[];
    /** Screen mapping: volts per division and the zero's height in divisions from the centre. */
    vDiv: number;
    cero: number;
  }

  const vistas = $derived.by((): VistaCanal[] => {
    if (!r || !vigente) return [];
    return r.canales.map((c) => {
      const t = trazas[c.canal] ?? null;
      const ch = `CH${c.canal + 1}`;
      const simCh = b.fnirsi.canales[c.canal]!;
      let aviso = '';
      let real: VistaCanal['real'] = null;
      if (t) {
        const rel = Math.abs(t.ajustes.tiempoDiv - c.sDiv) / c.sDiv;
        if (rel > 1e-3) aviso = `La base de tiempos de su FNIRSI (${formatoSI(t.ajustes.tiempoDiv, 's', 3)}/div) no es la del simulado (${formatoSI(c.sDiv, 's', 3)}/div): póngalas iguales para comparar con la banda.`;
        else if (!t.ajustes.canales[c.canal].activo) aviso = `${ch} de su FNIRSI está apagado.`;
        else {
          const a = pantallaAlineada(t);
          real = { t, v: a.muestras, alineada: a.alineada };
        }
      }
      const crit = real ? criterioAlineacion(real.t) : c.disparo;
      const env = envolvente(c.corridas, crit.nivel, crit.subida, ANCHO)!;
      const vDiv = real ? real.t.ajustes.canales[c.canal].voltiosDiv : simCh.vDiv;
      const cero = real ? (real.t.ajustes.canales[c.canal].cero - 128) / CUENTAS_POR_DIVISION : simCh.pos;
      let linea = '';
      let dentro: boolean | null = null;
      let causas: Causa[] = [];
      if (real) {
        const muestra = vDiv / CUENTAS_POR_DIVISION;
        const cob = cobertura(real.v, env, 2 * muestra);
        const m = medirTraza(real.t);
        dentro = cob >= COBERTURA_DENTRO && !real.t.saturada;
        const vpp = `Vpp ${formatoSI(m.picoPico, 'V', 3)}; banda ${textoBanda(c.vpp, 'V')}`;
        linea = real.t.saturada
          ? `${ch}: la señal real se sale de la escala de su FNIRSI: suba los V/div antes de comparar con la banda.`
          : `${ch}: el ${Math.round(cob * 100)} % de la traza real cae dentro de la banda de las tolerancias (${vpp}): ${dentro ? 'dentro' : 'fuera'}.`;
        if (!real.alineada) linea += ' (En el registro no hay un flanco con sitio a los dos lados: la traza va sin alinear.)';
        if (!dentro && !real.t.saturada) {
          const vs = voltiosDe(real.t);
          let s = 0;
          for (const x of vs) s += x;
          const g = fnirsiReal.generador;
          causas = causasTraza({
            vppReal: m.picoPico,
            mediaReal: vs.length ? s / vs.length : 0,
            fReal: m.frecuencia,
            vpp: c.vpp,
            media: c.media,
            f: c.f,
            sondaReal: real.t.ajustes.canales[c.canal].sonda,
            sondaSimulada: c.x10 ? 10 : 1,
            acoplamientoReal: real.t.ajustes.canales[c.canal].acoplamiento,
            acSimulado: c.ac,
            rs: c.rs,
            muestra,
            piezas: r.piezas,
            generador: r.generador
              ? { real: g ? { indice: g.forma, nombre: nombreForma(g.forma, fnirsiReal.info?.entradaUsb ?? 0, fnirsiReal.info?.entradasMenu).replace(/ \(.*$/, ''), frecuencia: g.frecuencia, amplitud: g.amplitud } : null, simulado: r.generador }
              : null,
          });
        }
      }
      return { c, env, real, aviso, linea, dentro, causas, vDiv, cero };
    });
  });

  /** Screen y (0 at the top) of `v` volts. */
  const yDe = (v: number, vista: VistaCanal) => Math.max(-2, Math.min(ALTO + 2, ALTO / 2 - (v / vista.vDiv + vista.cero) * CUENTAS_POR_DIVISION));
  function poligono(vista: VistaCanal): string {
    const e = vista.env;
    let s = '';
    for (let k = 0; k < e.max.length; k++) s += `${k},${yDe(e.max[k]!, vista).toFixed(1)} `;
    for (let k = e.min.length - 1; k >= 0; k--) s += `${k},${yDe(e.min[k]!, vista).toFixed(1)} `;
    return s;
  }
  function linea(v: Float64Array, vista: VistaCanal): string {
    let s = '';
    for (let k = 0; k < v.length; k++) s += `${k},${yDe(v[k]!, vista).toFixed(1)} `;
    return s;
  }
</script>

{#snippet alCuaderno()}
  {@const lineas = [
    ...comparacionesValor.flatMap(({ m, cs }) => cs.filter((c): c is ComparacionValor => 'linea' in c).map((c) => ({ que: `${m.nombre} (${c.de})`, linea: c.linea }))),
    ...vistas.filter((v) => v.linea).map((v) => ({ que: `CH${v.c.canal + 1}`, linea: v.linea })),
  ]}
  {#if lineas.length}
    <button
      type="button"
      class="boton pequeno"
      onclick={() => void anotar(entradaBanda(B.contexto?.practica ?? null, B.contexto?.libro ?? null, lineas)).then(() => (anotadaBanda = 'Anotado en el cuaderno de banco.'))}
      data-anotar-banda>Anotar en el cuaderno</button
    >
    {#if anotadaBanda}<span class="tenue" role="status">{anotadaBanda}</span>{/if}
  {/if}
{/snippet}

{#if disponible}
  <section class="banda" aria-label="Su medida frente a la banda de tolerancias" data-banda-real={B.estado}>
    <svelte:element this={`h${nivel}`} class="titulo-banda">Su medida frente a la banda de tolerancias</svelte:element>
    <p class="nota">
      La aplicación simula este paso del banco varias veces con cada resistencia, condensador y bobina dentro de su tolerancia: lo que lea su instrumento real
      debería caer en esa banda. {tolTexto}
    </p>
    <div class="acciones">
      <button type="button" class="boton primario pequeno" disabled={B.estado === 'calculando'} onclick={() => void B.calcular()} data-calcular-banda>
        {r && !vigente ? 'Volver a calcular la banda' : r ? 'Recalcular la banda' : 'Calcular la banda'}
      </button>
      {#if B.estado === 'calculando'}<span class="tenue" role="status" data-progreso-banda>Calculando: {B.hechas} de {B.total || '…'} simulaciones…</span>{/if}
      {#if r && vigente}{@render alCuaderno()}{/if}
    </div>
    {#if B.estado === 'error'}<p class="aviso" role="alert" data-error-banda>{B.mensaje}</p>{/if}
    {#if r && !vigente && B.estado !== 'calculando'}<p class="aviso" data-banda-obsoleta>La banda es de otro montaje o de otros ajustes: vuelva a calcularla para este paso.</p>{/if}
    {#if r && vigente}
      <p class="tenue" data-piezas-banda>{piezasTexto} {r.corridas} simulaciones.</p>
      {#if !r.medidores.length && !r.canales.length}
        <p class="tenue" data-banda-vacia>En este paso no hay ningún instrumento simulado midiendo (ni un multímetro con las puntas puestas ni un canal del osciloscopio): prepare el paso en el banco.</p>
      {/if}
      {#each comparacionesValor as { m, cs } (m.id)}
        {@const reales = cs.filter((c): c is ComparacionValor => 'linea' in c)}
        {@const bar = barra(m, reales.map((c) => c.x))}
        <div class="medidor" data-banda-medidor={m.id}>
          <p class="rotulo">
            {m.nombre} simulado{m.acdc ? ` (${NOMBRE_ACDC[m.acdc]})` : ''}: {textoBanda(m.banda, m.unidad)}, nominal {f4(m.banda.nominal, m.unidad)}.
            {#if m.rs !== null && m.unidad === 'V' && m.rs > 0}<span class="tenue">Resistencia de fuente del punto medido (en continua): {formatoSI(m.rs, 'Ω', 3)}.</span>{/if}
          </p>
          <svg class="barra" viewBox="0 0 300 34" role="img" aria-label={reales.length ? reales.map((c) => c.linea).join(' ') : `Banda ${textoBanda(m.banda, m.unidad)}`}>
            <line x1="10" y1="17" x2="290" y2="17" class="eje" />
            <rect x={bar.a} y="8" width={Math.max(2, bar.z - bar.a)} height="18" rx="3" class="zona" />
            <line x1={bar.n} y1="5" x2={bar.n} y2="29" class="nominal" />
            {#each reales as c, i (c.de)}<circle cx={bar.x[i]} cy="17" r="5.5" class={c.dentro ? 'real dentro' : 'real fuera'} data-marca-real />{/each}
          </svg>
          {#each cs as c, i (i)}
            {#if 'linea' in c}
              <p class:ok={c.dentro} class:mal={!c.dentro} data-linea-banda={m.id}>{c.linea}</p>
              {#if c.perfil}<p class="perfil-banco" data-perfil-banda>{c.perfil}</p>{/if}
              {#if c.causas.length}
                <ul class="causas" data-causas={m.id}>
                  {#each c.causas as k (k.id)}
                    <li data-causa={k.id}>{k.texto} <a href={`#/${k.parte}/${k.label}`} onclick={() => seguir(k)}>Sección {k.label.replace('sec-', '')} →</a></li>
                  {/each}
                </ul>
              {/if}
            {:else}
              <p class="aviso" data-aviso-banda={m.id}>{c.aviso}</p>
            {/if}
          {:else}
            <p class="tenue">Conecte su Brymen o su FNIRSI (en multímetro) para ver su lectura sobre la banda.</p>
          {/each}
        </div>
      {/each}
      {#each vistas as v (v.c.canal)}
        {@const ch = `CH${v.c.canal + 1}`}
        <div class="canal" data-banda-canal={v.c.canal + 1}>
          <p class="rotulo">
            {ch} simulado: Vpp {textoBanda(v.c.vpp, 'V')}{v.c.f ? ` · frecuencia ${textoBanda(v.c.f, 'Hz')}` : ''}.
          </p>
          <svg class="pantalla" viewBox="0 0 {ANCHO} {ALTO}" role="img" aria-label={v.linea || `Banda de ${ch} con las tolerancias, alineada en el disparo`}>
            {#each rejilla.x as gx (gx)}<line x1={gx} y1="0" x2={gx} y2={ALTO} class="rejilla" />{/each}
            {#each rejilla.y as gy (gy)}<line x1="0" y1={gy} x2={ANCHO} y2={gy} class="rejilla" />{/each}
            <polygon points={poligono(v)} class="zona" data-envolvente />
            <polyline points={linea(v.env.nominal, v)} fill="none" class="nominal" vector-effect="non-scaling-stroke" />
            {#if v.real}<polyline points={linea(v.real.v, v)} fill="none" stroke={COLOR[v.c.canal]} stroke-width="1.4" vector-effect="non-scaling-stroke" data-traza-real-banda />{/if}
          </svg>
          <p class="leyenda tenue"><span class="m-zona"></span> banda{' · '}<span class="m-nominal"></span> valores nominales{#if v.real}{' · '}<span class="m-real" style:background={COLOR[v.c.canal]}></span> su FNIRSI{/if}{' · '}alineadas en el disparo, en el centro.</p>
          {#if v.aviso}<p class="aviso" data-aviso-canal={v.c.canal + 1}>{v.aviso}</p>{/if}
          {#if v.linea}<p class:ok={v.dentro === true} class:mal={v.dentro === false} data-linea-canal={v.c.canal + 1}>{v.linea}</p>{/if}
          {#if v.causas.length}
            <ul class="causas" data-causas-canal={v.c.canal + 1}>
              {#each v.causas as k (k.id)}
                <li data-causa={k.id}>{k.texto} <a href={`#/${k.parte}/${k.label}`} onclick={() => seguir(k)}>Sección {k.label.replace('sec-', '')} →</a></li>
              {/each}
            </ul>
          {/if}
          {#if !v.real && !v.aviso}<p class="tenue">Conecte su FNIRSI (en osciloscopio, {ch} encendido) para ver su traza sobre la banda.</p>{/if}
        </div>
      {/each}
    {/if}
  </section>
{/if}

<style>
  .perfil-banco {
    font-size: 13.5px;
    color: var(--tinta-suave);
  }
  .banda {
    margin: 12px 0;
    padding: 10px 12px;
    border: 1px solid var(--linea);
    border-radius: 10px;
    background: var(--superficie);
    font-family: var(--sans);
    font-size: 14px;
  }
  .titulo-banda {
    margin: 0 0 4px;
    color: var(--titulos);
    font-size: 15px;
  }
  .nota,
  .tenue {
    color: var(--tinta-suave);
    font-size: 13px;
    line-height: 1.45;
  }
  .nota {
    margin: 0 0 6px;
  }
  .acciones {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .boton.pequeno {
    min-height: 36px;
    padding: 0 12px;
    font-size: 13.5px;
  }
  @media (pointer: coarse) {
    .boton.pequeno {
      min-height: 48px;
    }
  }
  .aviso {
    color: var(--c-importante);
    font-size: 13.5px;
  }
  .medidor,
  .canal {
    margin-top: 10px;
    padding-top: 8px;
    border-top: 1px solid var(--linea-suave);
  }
  .rotulo {
    margin: 0 0 4px;
    font-weight: 600;
  }
  .rotulo .tenue {
    display: block;
    font-weight: 400;
  }
  p.ok {
    color: var(--c-ejemplo);
  }
  p.mal {
    color: var(--c-precaucion);
  }
  .barra {
    display: block;
    width: 100%;
    max-width: 420px;
    height: auto;
  }
  .barra .eje {
    stroke: var(--linea);
    stroke-width: 1;
  }
  .zona {
    fill: color-mix(in srgb, var(--acento) 22%, transparent);
    stroke: color-mix(in srgb, var(--acento) 60%, transparent);
    stroke-width: 1;
  }
  .nominal {
    stroke: var(--tinta-suave);
    stroke-width: 1.5;
    stroke-dasharray: 4 3;
  }
  .real {
    stroke: var(--superficie);
    stroke-width: 2;
  }
  .real.dentro {
    fill: var(--c-ejemplo);
  }
  .real.fuera {
    fill: var(--c-precaucion);
  }
  .pantalla {
    display: block;
    width: 100%;
    max-width: 480px;
    height: auto;
    background: #10151c;
    border-radius: 6px;
  }
  .pantalla .rejilla {
    stroke: rgba(255, 255, 255, 0.12);
    stroke-width: 0.5;
  }
  .pantalla .zona {
    fill: rgba(120, 200, 140, 0.25);
    stroke: rgba(120, 200, 140, 0.55);
  }
  .pantalla .nominal {
    stroke: rgba(230, 236, 240, 0.85);
    stroke-width: 1;
  }
  .leyenda span {
    display: inline-block;
    width: 14px;
    height: 8px;
    margin-right: 3px;
    vertical-align: middle;
    border-radius: 2px;
  }
  .m-zona {
    background: rgba(120, 200, 140, 0.5);
  }
  .m-nominal {
    border-top: 2px dashed var(--tinta-suave);
    height: 0 !important;
  }
  .causas {
    margin: 4px 0 0;
    padding-left: 18px;
    font-size: 13.5px;
    line-height: 1.45;
  }
  .causas li + li {
    margin-top: 4px;
  }
  .causas a {
    display: inline-block;
    min-height: 24px;
    font-weight: 600;
  }
</style>
