<script lang="ts">
  // 4.0 (app40b, owner's point 4): the learner's component inventory, editable — the parts the design cards of the
  // classes choose from (store `clases-inventario`, synchronised; the owner's list is the seed: lib/clases40/widgets/
  // inventario.ts). Shown in «Medir › Banco» and inside a design card. Each part: its value or reference, its
  // tolerance and how many he has (both optional), change or remove; a removed part can be put back (an owner's part as
  // he listed it, one the learner added as it was) and removing one he added asks first and can be undone at once;
  // a new part by value («5,1k», «100n», «4k7») or by reference.
  import { onMount } from 'svelte';
  import { leer } from '../../../../lib/magnitudes';
  import { NOMBRE_TIPO, NOTA_SEMILLA, SEMILLA, TIPOS_CON_VALOR, TIPOS_PIEZA, textoItem, textoTolerancia, unidadDeTipo, type Dielectrico, type ItemInventario, type LeyPotenciometro, type TipoPieza } from '../../../../lib/clases40/widgets/inventario';
  import { anadirAlInventario, cambiarEnInventario, cargarInventario, inventario, inventarioActual, quitarDelInventario, restaurarSemilla } from '../../../../lib/clases40/widgets/inventario.svelte';

  let { compacto = false }: { compacto?: boolean } = $props();

  onMount(() => void cargarInventario());

  const items = $derived(inventarioActual());
  const quitados = $derived(SEMILLA.filter((s) => inventario.items[s.id]?.quitado).map((s) => ({ semilla: s, guardado: inventario.items[s.id]! })));
  /** The parts the learner added and then removed (kept as removed items: they can come back). */
  const quitadosPropios = $derived(Object.values(inventario.items).filter((x) => x.quitado && !SEMILLA.some((s) => s.id === x.id)));
  let confirmar = $state<string | null>(null);
  let deshacer = $state<ItemInventario | null>(null);
  const esPropia = (it: ItemInventario) => !SEMILLA.some((s) => s.id === it.id);
  async function quitar(it: ItemInventario) {
    // (a part he added: asked first, since only he knows it; one of the owner's list comes back from its list)
    if (esPropia(it) && confirmar !== it.id) return void (confirmar = it.id);
    confirmar = null;
    await quitarDelInventario(it);
    deshacer = esPropia(it) ? it : null;
  }
  async function volverAPoner(it: ItemInventario) {
    deshacer = null;
    const actual = inventario.items[it.id] ?? it;
    await cambiarEnInventario(actual, { quitado: false });
  }
  const grupos = $derived(TIPOS_PIEZA.map((t) => ({ tipo: t, items: items.filter((i) => i.tipo === t) })).filter((g) => g.items.length));

  let editando = $state<string | null>(null);
  let tol = $state('');
  let cant = $state('');
  let errorEdicion = $state('');

  function editar(it: ItemInventario) {
    editando = it.id;
    tol = it.tolerancia === null ? '' : String(Number((it.tolerancia * 100).toPrecision(4))).replace('.', ',');
    cant = it.cantidad === null ? '' : String(it.cantidad);
    errorEdicion = '';
  }

  function leerTolerancia(s: string): number | null | undefined {
    const t = s.trim().replace('%', '').replace(',', '.').replace('±', '').trim();
    if (!t) return null;
    const v = Number(t);
    return Number.isFinite(v) && v >= 0 && v < 100 ? v / 100 : undefined;
  }
  function leerCantidad(s: string): number | null | undefined {
    const t = s.trim();
    if (!t) return null;
    const v = Number(t);
    return Number.isInteger(v) && v >= 0 ? v : undefined;
  }

  async function guardarEdicion(it: ItemInventario) {
    const t = leerTolerancia(tol);
    const c = leerCantidad(cant);
    if (t === undefined) return void (errorEdicion = 'La tolerancia es un porcentaje: «5» o «1».');
    if (c === undefined) return void (errorEdicion = 'La cantidad es un número entero (déjela vacía si no las ha contado).');
    await cambiarEnInventario(it, { tolerancia: t, cantidad: c });
    editando = null;
  }

  // ---------------------------------------------------------------- adding
  let tipo = $state<TipoPieza>('resistencia');
  let valorNuevo = $state('');
  let refNueva = $state('');
  let leyNueva = $state<LeyPotenciometro | ''>('');
  let dielectricoNuevo = $state<Dielectrico | ''>('');
  let tolNueva = $state('');
  let cantNueva = $state('');
  let errorNuevo = $state('');
  let anadido = $state('');

  async function anadir() {
    errorNuevo = '';
    anadido = '';
    const porValor = TIPOS_CON_VALOR.includes(tipo);
    let valor: number | null = null;
    if (porValor) {
      const l = leer(valorNuevo, unidadDeTipo(tipo)!);
      if ('error' in l || !(l.valor > 0)) return void (errorNuevo = unidadDeTipo(tipo) === 'Ω' ? 'Escriba el valor: «5,1k», «4k7», «330».' : 'Escriba el valor: «100n», «10u», «4,7 µF».');
      valor = l.valor;
    }
    const t = leerTolerancia(tolNueva);
    const c = leerCantidad(cantNueva);
    if (t === undefined) return void (errorNuevo = 'La tolerancia es un porcentaje: «5» o «1».');
    if (c === undefined) return void (errorNuevo = 'La cantidad es un número entero (déjela vacía si no las ha contado).');
    const ok = await anadirAlInventario({
      tipo,
      valor,
      referencia: porValor ? undefined : refNueva,
      ...(tipo === 'potenciometro' && leyNueva ? { ley: leyNueva } : {}),
      ...(tipo === 'condensador' && dielectricoNuevo ? { dielectrico: dielectricoNuevo } : {}),
      tolerancia: t,
      cantidad: c,
    });
    if (!ok) return void (errorNuevo = 'Falta la referencia de la pieza («BC547B», «1N4148», «NE555»).');
    anadido = 'Añadida a su inventario.';
    valorNuevo = '';
    refNueva = '';
    leyNueva = '';
    dielectricoNuevo = '';
    tolNueva = '';
    cantNueva = '';
  }
</script>

<div class="inventario" class:compacto data-inventario>
  <p class="nota21">{NOTA_SEMILLA} La tolerancia y la cantidad, si no las anota, no se saben: el diseño usa entonces las de la clase y no cuenta las piezas.</p>
  {#each grupos as g (g.tipo)}
    <div class="grupo" data-grupo={g.tipo}>
      <h3 class="etiqueta21">{NOMBRE_TIPO[g.tipo]}</h3>
      <ul class="lista">
        {#each g.items as it (it.id)}
          <li data-item={it.id}>
            {#if editando === it.id}
              <div class="edicion">
                <span class="pieza">{textoItem(it)}</span>
                <label>Tolerancia (%)<input type="text" inputmode="decimal" bind:value={tol} data-editar-tolerancia /></label>
                <label>Cantidad<input type="text" inputmode="numeric" bind:value={cant} data-editar-cantidad /></label>
                <div class="acciones">
                  <button type="button" class="boton primario pequeno" onclick={() => void guardarEdicion(it)} data-guardar-item>Guardar</button>
                  <button type="button" class="boton fantasma pequeno" onclick={() => (editando = null)}>Cancelar</button>
                </div>
                {#if errorEdicion}<p class="aviso21" role="alert">{errorEdicion}</p>{/if}
              </div>
            {:else}
              <span class="pieza">{textoItem(it)}</span>
              <span class="nota21 detalle">{textoTolerancia(it.tolerancia)} · {it.cantidad === null ? 'sin contar' : `${it.cantidad} ${it.cantidad === 1 ? 'pieza' : 'piezas'}`}{it.nota ? ` · ${it.nota}` : ''}</span>
              <span class="acciones">
                <button type="button" class="boton fantasma pequeno" onclick={() => editar(it)} aria-label={`Cambiar ${textoItem(it)}`}>Cambiar</button>
                {#if confirmar === it.id}
                  <span class="nota21" role="alert">¿Quitar {textoItem(it)}, que añadió usted?</span>
                  <button type="button" class="boton pequeno" onclick={() => void quitar(it)} data-confirmar-quitar>Sí, quitarla</button>
                  <button type="button" class="boton fantasma pequeno" onclick={() => (confirmar = null)}>No</button>
                {:else}
                  <button type="button" class="boton fantasma pequeno" onclick={() => void quitar(it)} aria-label={`Quitar ${textoItem(it)}`} data-quitar-item>Quitar</button>
                {/if}
              </span>
            {/if}
          </li>
        {/each}
      </ul>
    </div>
  {/each}
  {#if deshacer}
    <p class="nota21" role="status" data-deshacer>
      Ha quitado {textoItem(deshacer)}.
      <button type="button" class="boton fantasma pequeno" onclick={() => void volverAPoner(deshacer!)} data-deshacer-quitar>Deshacer</button>
    </p>
  {/if}
  {#if quitados.length || quitadosPropios.length}
    <details class="quitados">
      <summary>Piezas que ha quitado ({quitados.length + quitadosPropios.length})</summary>
      <ul class="lista">
        {#each quitados as q (q.semilla.id)}
          <li>
            <span class="pieza">{textoItem(q.semilla)}</span>
            <button type="button" class="boton fantasma pequeno" onclick={() => void restaurarSemilla(q.guardado, q.semilla)} data-restaurar-item>Volver a ponerla</button>
          </li>
        {/each}
        {#each quitadosPropios as q (q.id)}
          <li>
            <span class="pieza">{textoItem(q)}</span>
            <button type="button" class="boton fantasma pequeno" onclick={() => void volverAPoner(q)} data-restaurar-propia>Volver a ponerla</button>
          </li>
        {/each}
      </ul>
    </details>
  {/if}
  <form class="nueva" onsubmit={(e) => (e.preventDefault(), void anadir())} data-anadir-pieza>
    <h3 class="etiqueta21">Añadir una pieza</h3>
    <div class="campos">
      <label>
        Tipo
        <select bind:value={tipo} data-tipo-nuevo>
          {#each TIPOS_PIEZA as t (t)}<option value={t}>{NOMBRE_TIPO[t]}</option>{/each}
        </select>
      </label>
      {#if TIPOS_CON_VALOR.includes(tipo)}
        <label>Valor<input type="text" bind:value={valorNuevo} placeholder={tipo === 'condensador' ? '100n' : tipo === 'potenciometro' ? '10k' : '4k7'} data-valor-nuevo /></label>
        {#if tipo === 'potenciometro'}
          <label>
            Ley
            <select bind:value={leyNueva} data-ley-nueva>
              <option value="">Sin anotar</option>
              <option value="lin">Lineal</option>
              <option value="log">Logarítmica</option>
            </select>
          </label>
        {:else if tipo === 'condensador'}
          <label>
            Tipo de condensador
            <select bind:value={dielectricoNuevo} data-dielectrico-nuevo>
              <option value="">Sin anotar</option>
              <option value="ceramico">Cerámico</option>
              <option value="electrolitico">Electrolítico</option>
            </select>
          </label>
        {/if}
      {:else}
        <label>Referencia<input type="text" bind:value={refNueva} placeholder={tipo === 'integrado' ? 'NE555' : tipo === 'pulsador' || tipo === 'interruptor' ? 'de 6 mm' : 'BC547B'} data-ref-nueva /></label>
      {/if}
      <label>Tolerancia (%)<input type="text" inputmode="decimal" bind:value={tolNueva} data-tolerancia-nueva /></label>
      <label>Cantidad<input type="text" inputmode="numeric" bind:value={cantNueva} data-cantidad-nueva /></label>
    </div>
    <button type="submit" class="boton">Añadir</button>
    {#if errorNuevo}<p class="aviso21" role="alert">{errorNuevo}</p>{/if}
    {#if anadido}<p class="nota21" role="status">{anadido}</p>{/if}
  </form>
</div>

<style>
  .inventario {
    display: grid;
    gap: 16px;
    min-width: 0;
  }
  .grupo {
    display: grid;
    gap: 6px;
  }
  .lista {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 2px;
  }
  .lista li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 12px;
    border-top: 1px solid var(--v11-linea);
    padding: 4px 0;
    min-width: 0;
  }
  .pieza {
    font-family: var(--v11-mono);
    font-size: 15px;
    min-width: 7em;
  }
  .detalle {
    flex: 1 1 12em;
    min-width: 0;
    font-size: 13px;
  }
  .acciones {
    display: flex;
    gap: 4px;
    flex-wrap: wrap;
  }
  .edicion {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 12px;
    align-items: end;
    width: 100%;
  }
  label {
    display: grid;
    gap: 2px;
    font-size: 13px;
    color: var(--v11-tinta-suave);
  }
  input,
  select {
    min-height: 48px;
    font: inherit;
    font-size: 15px;
    max-width: 10em;
    color: var(--v11-tinta);
    background: var(--v11-fondo);
    border: 1px solid var(--v11-borde);
    border-radius: 10px;
    padding: 0 8px;
  }
  .nueva {
    display: grid;
    gap: 8px;
    justify-items: start;
  }
  .campos {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 12px;
  }
  .quitados summary {
    cursor: pointer;
    min-height: 48px;
    font-size: 15px;
  }
</style>
