<script lang="ts">
  // 4.0 (master classes): a concept question against misconceptions (Mazur's style; mock-up «Pregunta de concepto en
  // el teléfono»). Each wrong option is a named misconception of the course's catalogue: choosing it records it
  // (lib/clases40/almacenes.svelte.ts anotarError) and shows its name, its explanation and «Este error vuelve a salir
  // en…» with the places where it comes back. The first answer counts (XP, misconceptions); one may try again.
  // Projected, the answer stays hidden until the presenter reveals it.
  import { anotarError, guardarEstado, itemTarjeta, responder } from '../../../lib/clases40/almacenes.svelte';
  import { bloqueDeTarjeta } from '../../../lib/clases40/datos';
  import { rutaDeDonde } from '../../../lib/clases40/ruta';
  import type { CursoClases40, TarjetaConcepto } from '../../../lib/clases40/tipos';
  import Texto40 from '../Texto40.svelte';

  let { d, tarjeta, valor, proyectando = false, revelado = 0 }: { d: CursoClases40; tarjeta: TarjetaConcepto; valor: (id: string) => string; proyectando?: boolean; revelado?: number } = $props();

  const item = $derived(itemTarjeta(d.curso, tarjeta.id));
  const elegidas = $derived(((item?.estado as { elegidas?: number[] } | undefined)?.elegidas ?? []).filter((k) => Number.isInteger(k) && k >= 0 && k < tarjeta.opciones.length));
  const ultima = $derived(elegidas.length ? elegidas[elegidas.length - 1]! : null);
  const acertada = $derived(elegidas.some((k) => tarjeta.opciones[k]?.bien));
  const opcion = $derived(ultima !== null ? tarjeta.opciones[ultima]! : null);
  const error = $derived(opcion?.error ? (d.errores?.errores.find((e) => e.id === opcion.error) ?? null) : null);
  const aqui = $derived(`clase:${d.curso}/${tarjeta.id}`);
  const vuelve = $derived(
    (error?.reaparece ?? [])
      .filter((r) => r.donde !== aqui)
      .map((r) => ({ ...r, href: rutaDeDonde(r.donde, (c, id) => (c === d.curso ? (bloqueDeTarjeta(d, id)?.id ?? null) : null), (p, n) => (d.libro[`${p}#${n}`]?.ancla ?? null)) }))
      .filter((r) => r.href),
  );
  const mostrar = $derived(!proyectando || revelado > 0);

  function elegir(k: number) {
    if (acertada || elegidas.includes(k)) return;
    const o = tarjeta.opciones[k]!;
    guardarEstado(d.curso, tarjeta.id, { elegidas: [...elegidas, k] });
    if (!proyectando) responder(d.curso, tarjeta.id, !!o.bien, { subtipo: 'concepto' });
    if (!o.bien && o.error) anotarError(d.curso, o.error, aqui);
  }
</script>

{#if tarjeta.fase}<p class="fase40">{tarjeta.fase}</p>{/if}
<h1 class="titulo-tarjeta40" id={`t-${tarjeta.id}`}><Texto40 s={tarjeta.titulo} {valor} /></h1>
{#if tarjeta.aviso}<p class="suave40c"><Texto40 s={tarjeta.aviso} {valor} /></p>{/if}
{#if tarjeta.texto}<p class="texto-tarjeta40"><Texto40 s={tarjeta.texto} {valor} /></p>{/if}

<!-- (each option answers at once: plain buttons, pressed when chosen; not a radio group, which would need arrow keys and a separate «answer») -->
<div class="opciones40c" role="group" aria-labelledby={`t-${tarjeta.id}`} data-concepto={tarjeta.id}>
  {#each tarjeta.opciones as o, k (k)}
    {@const elegida = elegidas.includes(k)}
    <button
      type="button"
      aria-pressed={elegida}
      class:bien={mostrar && elegida && o.bien}
      class:mal={mostrar && elegida && !o.bien}
      class:correcta={proyectando && revelado > 0 && o.bien}
      disabled={!proyectando && (acertada || (elegida && !o.bien))}
      onclick={() => elegir(k)}
      data-opcion={k}
    >
      <Texto40 s={o.texto} {valor} />{#if mostrar && elegida}<span class="solo-lector">{o.bien ? ' · correcta' : ' · su respuesta, incorrecta'}</span>{/if}
    </button>
  {/each}
</div>

<div aria-live="polite">
  {#if mostrar && opcion}
    {#if opcion.bien}
      <div class="caja40c bien" data-veredicto="bien">
        <p class="tit40c">Eso es.</p>
        {#if opcion.porque}<p><Texto40 s={opcion.porque} {valor} /></p>{/if}
      </div>
    {:else}
      <div class="caja40c mal" data-veredicto="mal" data-error-mostrado={opcion.error}>
        <p class="tit40c">{error ? error.nombre : 'Por qué no'}</p>
        <p><Texto40 s={opcion.porque ?? error?.explicacion} {valor} /></p>
        {#if opcion.porque && error}<p class="suave40c"><Texto40 s={error.explicacion} {valor} /></p>{/if}
      </div>
      {#if vuelve.length}
        <div class="caja40c" data-vuelve>
          <p class="suave40c">Este error vuelve a salir en</p>
          {#each vuelve as r (r.donde)}<a href={r.href}><Texto40 s={r.texto} {valor} /></a>{/each}
        </div>
      {/if}
      {#if !acertada}<p class="suave40c">Pruebe otra respuesta.</p>{/if}
    {/if}
  {/if}
</div>

{#if tarjeta.accion && (acertada || elegidas.length) && !proyectando}
  <a class="boton primario" href={tarjeta.accion.ref} data-accion-concepto><Texto40 s={tarjeta.accion.texto} {valor} /></a>
{/if}

<style>
  .opciones40c {
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-width: 44em;
  }
  .opciones40c button {
    min-height: 48px;
    padding: 10px 14px;
    border-radius: 14px;
    border: 1px solid var(--linea);
    background: var(--superficie-2);
    color: var(--tinta);
    text-align: left;
    font: 400 15px var(--sans);
    cursor: pointer;
  }
  .opciones40c button:disabled {
    cursor: default;
  }
  .opciones40c button.bien,
  .opciones40c button.correcta {
    border: 2px solid var(--bien);
    background: var(--bien-tinte);
    color: var(--bien-texto);
  }
  .opciones40c button.mal {
    border: 2px solid var(--mal);
    background: var(--mal-tinte);
    color: var(--mal-texto);
  }
  .opciones40c button:focus-visible {
    outline: 3px solid var(--acento);
    outline-offset: 2px;
  }
  .caja40c {
    padding: 12px 14px;
    border-radius: 14px;
    background: var(--superficie-2);
    display: flex;
    flex-direction: column;
    gap: 6px;
    max-width: 44em;
    margin-top: 8px;
  }
  .caja40c p {
    margin: 0;
    font-size: 14px;
    line-height: 1.45;
  }
  .caja40c.bien {
    background: var(--bien-tinte);
    color: var(--bien-texto);
  }
  .caja40c.mal {
    background: var(--mal-tinte);
    color: var(--mal-texto);
  }
  .tit40c {
    font-weight: 600;
  }
  .suave40c {
    margin: 0;
    font-size: 13px;
    color: var(--tinta-suave);
  }
  .caja40c.mal .suave40c {
    color: inherit;
  }
  .caja40c a {
    font-size: 14px;
    display: inline-block;
    padding: 4px 0;
    line-height: 1.5;
  }
</style>
