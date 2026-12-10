<script lang="ts">
  // 4.0 (app40b): the uncertainty balance of a bench result, as the book's GUM section writes it (sec-new-47-gum,
  // printed 48.4): each term with what it is, how it was evaluated (type A or B and its distribution), the data it
  // comes from, u(xᵢ), cᵢ·u(xᵢ) and its part of u_c², and below u_c, ν_ef, k and U. A list (not a wide table) so that it
  // reads the same on a phone.
  import type { Balance, Entrada } from '../../../../lib/clases40/widgets/incertidumbre';
  import { cifrasES } from '../../../../lib/clases40/widgets/incertidumbre';
  import { formatoValor } from '../../../calculadoras/unidades';

  let { balance, entradas, unidad }: { balance: Balance; entradas: Entrada[]; unidad: string } = $props();

  const unidadDe = $derived(new Map(entradas.map((e) => [e.id, e.unidad])));
  const f = (v: number, u: string) => (u ? formatoValor(v, u, 3, false) : cifrasES(v, 3));
  const pct = (x: number) => `${cifrasES(100 * x, 2)} %`;
  // (a saved balance has lost its Infinity to JSON's null; beyond a thousand the figure says nothing more: k = 2)
  const nu = (x: number | null) => (x === null || !Number.isFinite(x) ? '∞' : x > 1000 ? 'más de 1000' : String(x));
</script>

<div class="balance" data-balance>
  <p class="etiqueta21">Balance de incertidumbre</p>
  <ul class="filas">
    {#each balance.filas as r (r.termino.id)}
      <li data-termino={r.termino.id}>
        <div class="linea1">
          <span class="que">{r.nombreEntrada}: {r.termino.que}</span>
          <span class="parte">{pct(r.parte)}</span>
        </div>
        <div class="linea2 nota21">
          <span>{r.termino.como}</span>
          <span>u = {f(r.termino.u, unidadDe.get(r.entrada) ?? '')}</span>
          <span>c·u = {f(r.cu, unidad)}</span>
          <span>ν = {nu(r.termino.nu)}</span>
        </div>
        <div class="fuente nota21">De: {r.termino.fuente}</div>
      </li>
    {/each}
  </ul>
  <p class="total" data-total-balance>
    u<sub>c</sub> = {f(balance.uc, unidad)} · ν<sub>ef</sub> = {nu(balance.nuEf)} · k = {cifrasES(balance.k, 3)} · U = {f(balance.U, unidad)}
  </p>
  {#if balance.avisos.length}
    <ul class="avisos nota21" data-avisos-balance>
      {#each balance.avisos as a, k (k)}<li>{a}</li>{/each}
    </ul>
  {/if}
</div>

<style>
  .balance {
    display: grid;
    gap: 8px;
    min-width: 0;
  }
  .filas {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 8px;
  }
  .filas li {
    border-top: 1px solid var(--v11-linea);
    padding-top: 8px;
    display: grid;
    gap: 2px;
    min-width: 0;
  }
  .linea1 {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    font-size: 15px;
  }
  .que {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .parte {
    font-family: var(--v11-mono);
    white-space: nowrap;
  }
  .linea2 {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
    font-family: var(--v11-mono);
    font-size: 13px;
  }
  .fuente {
    font-size: 13px;
    overflow-wrap: anywhere;
  }
  .total {
    margin: 0;
    font-family: var(--v11-mono);
    font-size: 14px;
    overflow-wrap: anywhere;
  }
  .avisos {
    margin: 0;
    padding-left: 1.2em;
  }
</style>
