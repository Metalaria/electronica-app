<script lang="ts">
  // 4.0 (master classes): a card of app40b (escalera, diseno, incertidumbre, hoja, seguridad), mounted by name from
  // componentes/clases40/widgets/<Tipo>.svelte (CONTRATO_CLASES.md §5.2): no registry, a missing component says so.
  import type { Component } from 'svelte';
  import { anotarError, clases40, completarTarjeta, guardarEstado, itemClase, itemTarjeta } from '../../../lib/clases40/almacenes.svelte';
  import { claseDe } from '../../../lib/clases40/datos';
  import type { CursoClases40, PropsWidget40, TarjetaWidget40 } from '../../../lib/clases40/tipos';
  import Texto40 from '../Texto40.svelte';
  import { valorTexto } from '../../../lib/clases40/datos';
  // 4.1 (owner's point 7): a card notes each bench measurement it makes in the lab notebook of the classes with its
  // prop `anotarMedida` (bound here to the class and the card); `completar` notes nothing (review, finding 1)
  import { anotarMedida } from '../../../lib/clases41/cuaderno.svelte';

  let { d, tarjeta, valores, proyectando = false, revelado = 0 }: { d: CursoClases40; tarjeta: TarjetaWidget40; valores: Record<string, number>; proyectando?: boolean; revelado?: number } = $props();

  const modulos = import.meta.glob<{ default: Component<PropsWidget40> }>('../widgets/*.svelte');
  const NOMBRE: Record<string, string> = { escalera: 'Escalera', diseno: 'Diseno', incertidumbre: 'Incertidumbre', hoja: 'Hoja', seguridad: 'Seguridad', pieza: 'Pieza' };
  const cargar = $derived(modulos[`../widgets/${NOMBRE[tarjeta.tipo] ?? ''}.svelte`]);
  const clase = $derived(claseDe(d));
  const item = $derived(itemTarjeta(d.curso, tarjeta.id));
  const p = $derived(itemClase(d.curso)?.prediccion ?? null);
  const resultados = $derived.by(() => {
    const r: NonNullable<PropsWidget40['resultados']> = {};
    const pre = `${d.curso}/`;
    for (const [k, x] of Object.entries(clases40.clases)) {
      const it = x as { resultado?: NonNullable<PropsWidget40['resultados']>[string]; estado?: unknown };
      const res = it.resultado;
      if (!k.startsWith(pre) || !res) continue;
      // (app40g, point 3: what an older result lacks — its k, its degrees of freedom, whether it was the simulated
      // bench — is read from the measurement its card keeps in its state, before anyone supposes k = 2)
      const m = (it.estado && typeof it.estado === 'object' ? (it.estado as { medida?: unknown }).medida : null) as { k?: unknown; simulado?: unknown; resultado?: { balance?: { nuEf?: unknown } } } | null;
      // (only finite degrees of freedom travel: an infinite ν, every term of type B, does not survive JSON)
      const numero = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
      const kGuardada = m && numero(m.k) ? m.k : undefined;
      const nu = res.nuEf ?? (m && numero(m.resultado?.balance?.nuEf) ? (m.resultado!.balance!.nuEf as number) : undefined);
      const simulado = res.simulado ?? (m && typeof m.simulado === 'boolean' ? m.simulado : undefined);
      r[k.slice(pre.length)] = {
        valor: res.valor,
        incertidumbre: res.incertidumbre,
        unidad: res.unidad,
        k: res.k ?? kGuardada,
        ...(nu !== undefined ? { nuEf: nu } : {}),
        ...(simulado !== undefined ? { simulado } : {}),
      };
    }
    return r;
  });
  const vacio = $derived(!tarjeta.datos || (typeof tarjeta.datos === 'object' && !Object.keys(tarjeta.datos as object).length));
  const valor = $derived(valorTexto(d.clase.modelo, valores));
</script>

{#if cargar && !vacio}
  {#await cargar()}
    <p aria-live="polite">Cargando…</p>
  {:then M}
    <M.default
      {tarjeta}
      {clase}
      {valores}
      estado={item?.estado ?? null}
      guardar={(e: unknown) => guardarEstado(d.curso, tarjeta.id, e)}
      completar={(r) => completarTarjeta(d.curso, tarjeta.id, r)}
      anotarMedida={(m) => anotarMedida(d, tarjeta, m)}
      prediccion={p ? { valor: p.valor, opcion: p.opcion, texto: p.texto } : null}
      {proyectando}
      {revelado}
      anotarError={(id: string) => anotarError(d.curso, id, `clase:${d.curso}/${tarjeta.id}`)}
      {resultados}
    />
  {:catch}
    <p class="falta40" data-widget-falta={tarjeta.tipo}>No se ha podido cargar esta parte de la clase.</p>
  {/await}
{:else}
  <h1 class="titulo-tarjeta40"><Texto40 s={tarjeta.titulo} {valor} /></h1>
  <p class="falta40" data-widget-falta={tarjeta.tipo}>
    {vacio ? 'Esta parte de la clase todavía no tiene su contenido.' : 'Esta parte de la clase llega en otra versión.'}
  </p>
{/if}

<style>
  .falta40 {
    padding: 12px 16px;
    border-radius: 14px;
    border: 1px dashed var(--tinta-tenue);
    color: var(--tinta-suave);
    max-width: 40em;
  }
</style>
