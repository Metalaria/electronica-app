<script lang="ts">
  // 4.0 (app40b): a short text of the class (the lessons' markup, lib/leccion11/texto.ts: {{calculo}}, R₁, V_{BE},
  // **bold**), run by run — never as HTML — with the live values of the class's model in their units.
  import { analizarTexto } from '../../../../lib/leccion11/texto';
  import TextoVivo from '../../../leccion11/TextoVivo.svelte';
  import { formatoValor } from '../../../calculadoras/unidades';
  import type { ModeloClase } from '../../../../lib/clases40/tipos';

  let { texto, valores, modelo }: { texto: string | undefined; valores: Record<string, number>; modelo: ModeloClase | undefined } = $props();

  const runs = $derived(texto ? analizarTexto(texto) : []);

  function valor(id: string): string {
    const v = valores[id];
    if (v === undefined || !Number.isFinite(v)) return '—';
    const m = modelo?.valores[id] ?? modelo?.calculos[id];
    return m ? formatoValor(v, m.unidad, m.cifras ?? 3, m.recortar ?? false) : formatoValor(v, '', 3, true);
  }
</script>

<TextoVivo texto={runs} {valor} />
