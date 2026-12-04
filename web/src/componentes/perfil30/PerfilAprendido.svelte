<script lang="ts">
  // 3.0 (owner's point 3): what the bench profile has learnt from the bench notebook (lib/perfil30/aprendizaje.ts), on
  // the page of the profile (Caracterizar el banco › El perfil de su banco): one correction per instrument, function,
  // range and, in AC, frequency band, with what it rests on — how many readings and entries, their spread and dates —
  // and every contribution with its entry. Nothing else says how sure it is. Below, a reading against a value known
  // beforehand, written by hand, goes into the notebook as one more contribution.
  import { onMount } from 'svelte';
  import { anotar } from '../../lib/cuaderno/cuaderno.svelte';
  import { entradaConocida } from '../../lib/cuaderno/desde';
  import { cargarAprendido, perfilAprendido } from '../../lib/perfil30/aprendido.svelte';
  import {
    FUNCIONES_APRENDIDAS,
    NOMBRE_APARATO,
    NOMBRE_REFERENCIA,
    esAlterna,
    fechaCorta,
    medidaConocida,
    pct,
    textoBanda,
    textoBase,
    textoDispersion,
    textoHz,
    textoRango,
    type AparatoAprendido,
    type FuncionAprendida,
  } from '../../lib/perfil30/aprendizaje';

  onMount(() => void cargarAprendido().catch(() => undefined));

  const perfil = $derived(perfilAprendido());

  // ---------------------------------------------------------------- the form

  const UNIDADES: Record<FuncionAprendida, string[]> = {
    'V DC': ['mV', 'V'],
    'V AC': ['mV', 'V'],
    'A DC': ['µA', 'mA', 'A'],
    'A AC': ['µA', 'mA', 'A'],
    Ω: ['Ω', 'kΩ', 'MΩ'],
    Hz: ['Hz', 'kHz'],
    F: ['nF', 'µF', 'mF'],
  };
  const PREFIJO: Record<string, number> = { n: 1e-9, µ: 1e-6, m: 1e-3, '': 1, k: 1e3, M: 1e6 };
  // (the prefix of the unit shown: «mV» → 1e-3; «V», «Ω», «Hz» → 1)
  const factor = (u: string) => (u.length > 1 && u !== 'Hz' ? (PREFIJO[u[0]!] ?? 1) : 1);

  let aparato = $state<AparatoAprendido>('brymen');
  let funcion = $state<FuncionAprendida>('V DC');
  let unidad = $state('V');
  let lectura = $state('');
  let conocido = $state('');
  let frecuencia = $state('');
  let lecturas = $state('1');
  let que = $state('');
  let nota = $state('');
  let aviso = $state('');
  let error = $state('');

  $effect(() => {
    if (!UNIDADES[funcion].includes(unidad)) unidad = UNIDADES[funcion].includes('V') ? 'V' : UNIDADES[funcion][0]!;
  });

  const numero = (t: string) => Number(t.trim().replace(/\s/g, '').replace('−', '-').replace(',', '.'));

  async function anotarConocida(ev: SubmitEvent) {
    ev.preventDefault();
    aviso = '';
    error = '';
    const t = lectura.trim();
    // (the decimals of the display: the figures he typed after the decimal sign, as the meter shows them)
    const coma = t.search(/[.,]/);
    const decimales = /^[−-]?\d+([.,]\d+)?$/.test(t) ? (coma >= 0 ? t.length - coma - 1 : 0) : null;
    const k = factor(unidad);
    const m = medidaConocida({
      aparato,
      funcion,
      unidad,
      decimales,
      frecuencia: esAlterna(funcion) && frecuencia.trim() ? numero(frecuencia) : null,
      medido: numero(lectura) * k,
      conocido: numero(conocido) * k,
      n: numero(lecturas),
      que,
    });
    if (decimales === null || !m) {
      error = 'Escriba su lectura tal como la marca el aparato, el valor conocido (distinto de cero) y cuántas lecturas son.';
      return;
    }
    if (!que.trim()) {
      error = 'Diga qué es el valor conocido (por ejemplo, «referencia de tensión de 2,500 V»): queda en el cuaderno.';
      return;
    }
    try {
      await anotar(entradaConocida(m, `${t.replace('.', ',')} ${unidad}`, `${conocido.trim().replace('.', ',')} ${unidad}`, nota.trim()));
      aviso = `Anotado en el cuaderno: su ${NOMBRE_APARATO[aparato]} lee ${pct(m.desvio)} respecto al valor conocido.`;
      lectura = '';
      conocido = '';
      nota = '';
    } catch (e) {
      error = `No se ha podido anotar: ${e instanceof Error ? e.message : String(e)}`;
    }
  }

  const dondeTexto = (c: { funcion: FuncionAprendida; rango: string; banda: string }) =>
    [c.funcion, esAlterna(c.funcion) ? textoBanda(c.banda) : '', c.rango ? textoRango(c.rango) : 'escala sin anotar'].filter(Boolean).join(' · ');
</script>

<section class="pa" aria-labelledby="perfil-aprendido" data-perfil-aprendido>
  <h2 id="perfil-aprendido">Lo que su banco ha aprendido del cuaderno</h2>
  <p class="intro">
    Cada entrada del <a href="#/instrumentos/cuaderno">cuaderno de banco</a> en la que se midió lo mismo con los dos aparatos (el FNIRSI frente al Brymen) o
    frente a un valor conocido enseña algo al perfil: cuánto se separa cada aparato, por función, por escala (los decimales que muestra) y, en alterna,
    por banda de frecuencia. Se guarda cada aportación con su entrada: si borra la entrada, deja de contar aquí, también en sus otros dispositivos al
    sincronizar. La banda de tolerancias y la vista de banco corrigen la lectura con esto cuando lo hay, y lo dicen; si no, con los resultados de arriba.
    Lo seguro que es se ve en cuántas lecturas y entradas hay detrás y en cuánto se separan entre sí; la aplicación no da otra cifra.
  </p>

  {#if !perfil.correcciones.length}
    <p class="vacio" data-aprendido-vacio>
      Todavía no ha aprendido nada: guarde en el cuaderno una medida hecha con los dos aparatos en el mismo punto (la tabla de comparaciones del registro de
      los aparatos, una figura del libro vuelta a medir, un resultado de las prácticas M.7 u M.8) o anote abajo una lectura frente a un valor conocido.
    </p>
  {:else}
    <p class="resumen" data-resumen-aprendido>
      {perfil.correcciones.length} {perfil.correcciones.length === 1 ? 'corrección' : 'correcciones'}, de {perfil.aportes}
      {perfil.aportes === 1 ? 'aportación' : 'aportaciones'} en {perfil.entradas} {perfil.entradas === 1 ? 'entrada' : 'entradas'} del cuaderno.
    </p>
    <ul class="lista" data-correcciones>
      {#each perfil.correcciones as c (c.clave)}
        <li data-correccion={c.clave}>
          <h3>{NOMBRE_APARATO[c.aparato]} · {dondeTexto(c)}</h3>
          <p class="cifra">
            Lee <strong data-media-correccion>{pct(c.media)}</strong> respecto a {NOMBRE_REFERENCIA[c.referencia]}
            <span class="base">(media de {textoBase(c)}).</span>
          </p>
          <p class="det" data-dispersion>Dispersión: {textoDispersion(c)}.</p>
          <p class="det">
            {c.primera === c.ultima || fechaCorta(c.primera) === fechaCorta(c.ultima) ? `Del ${fechaCorta(c.ultima)}.` : `Del ${fechaCorta(c.primera)} al ${fechaCorta(c.ultima)}.`}
          </p>
          <details>
            <summary>De qué entradas sale ({c.aportes.length})</summary>
            <ul class="aportes">
              {#each c.aportes as a (a.id)}
                <li data-aporte={a.entrada}>
                  <span class="fecha">{fechaCorta(a.fecha)}</span> · {a.titulo}{a.practica ? ` (${a.practica})` : ''}:
                  {pct(a.desvio)}{a.min !== undefined && a.max !== undefined ? ` (de ${pct(a.min).replace(' %', '')} a ${pct(a.max)})` : ''},
                  {a.n} {a.n === 1 ? 'lectura' : 'lecturas'}{a.frecuencia ? `, a ${textoHz(a.frecuencia)}` : ''}{a.que ? `; ${a.que}` : ''}.
                </li>
              {/each}
            </ul>
            <a href="#/instrumentos/cuaderno">Abrir el cuaderno</a>
          </details>
        </li>
      {/each}
    </ul>
  {/if}

  <h3 class="sub">Anotar una lectura frente a un valor conocido</h3>
  <form class="form" onsubmit={(ev) => void anotarConocida(ev)} data-form-conocido>
    <label>Aparato
      <select bind:value={aparato} data-conocido-aparato>
        <option value="brymen">Brymen BM869s</option>
        <option value="fnirsi">FNIRSI 2C53T (multímetro)</option>
      </select>
    </label>
    <label>Función
      <select bind:value={funcion} data-conocido-funcion>
        {#each FUNCIONES_APRENDIDAS as f (f)}<option value={f}>{f}</option>{/each}
      </select>
    </label>
    <label>Unidad de la pantalla
      <select bind:value={unidad} data-conocido-unidad>
        {#each UNIDADES[funcion] as u (u)}<option value={u}>{u}</option>{/each}
      </select>
    </label>
    <label>Lo que marca, como en su pantalla
      <input type="text" inputmode="decimal" bind:value={lectura} placeholder="2,4987" data-conocido-lectura />
    </label>
    <label>Valor conocido, en la misma unidad
      <input type="text" inputmode="decimal" bind:value={conocido} placeholder="2,500" data-conocido-valor />
    </label>
    {#if esAlterna(funcion)}
      <label>Frecuencia (Hz)
        <input type="text" inputmode="decimal" bind:value={frecuencia} data-conocido-frecuencia />
      </label>
    {/if}
    <label>Lecturas en que se apoya
      <input type="text" inputmode="numeric" bind:value={lecturas} data-conocido-n />
    </label>
    <label class="ancho">Qué es el valor conocido
      <input type="text" bind:value={que} placeholder="Referencia de tensión de 2,500 V (±0,1 %)" data-conocido-que />
    </label>
    <label class="ancho">Nota (opcional)
      <textarea rows="2" bind:value={nota}></textarea>
    </label>
    <div class="ancho acc">
      <button type="submit" class="boton" data-anotar-conocido>Anotar en el cuaderno</button>
      {#if aviso}<span class="ok" role="status" data-aviso-conocido>{aviso}</span>{/if}
      {#if error}<span class="mal" role="alert">{error}</span>{/if}
    </div>
  </form>
</section>

<style>
  .pa {
    margin: 18px 0;
  }
  .intro,
  .vacio,
  .resumen {
    color: var(--tinta-suave);
    line-height: 1.5;
    font-size: 15px;
  }
  .lista {
    list-style: none;
    padding: 0;
    margin: 8px 0;
    display: grid;
    gap: 10px;
  }
  .lista > li {
    border: 1px solid var(--linea);
    border-radius: 8px;
    padding: 8px 12px;
  }
  h3 {
    margin: 0 0 4px;
    font-size: 16px;
    color: var(--titulos);
  }
  .sub {
    margin-top: 18px;
  }
  .cifra {
    margin: 2px 0;
  }
  .base,
  .det,
  .fecha {
    color: var(--tinta-suave);
    font-size: 14px;
  }
  .det {
    margin: 2px 0;
  }
  .aportes {
    font-size: 14px;
    padding-left: 1.2em;
    margin: 4px 0;
  }
  summary {
    cursor: pointer;
    font-size: 14px;
  }
  .form {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr));
    gap: 8px 14px;
    margin: 8px 0;
  }
  .form label {
    display: grid;
    gap: 4px;
    font-size: 14px;
  }
  .form .ancho {
    grid-column: 1 / -1;
  }
  .form input,
  .form select,
  .form textarea {
    max-width: 100%;
    box-sizing: border-box;
    /* (3.0: its own colours — in «Medir › Cuaderno» no page style gives them, and the browser's are unreadable in the
       dark theme) */
    min-height: 44px;
    padding: 6px 8px;
    border: 1px solid var(--linea);
    border-radius: 6px;
    background: var(--fondo);
    color: var(--tinta);
    font: inherit;
  }
  .acc {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }
  .ok {
    color: var(--bien);
    font-size: 14px;
  }
  .mal {
    color: var(--mal);
    font-size: 14px;
  }
</style>
