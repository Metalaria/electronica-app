<script lang="ts">
  // 4.0 (master classes): a text of a class file in the lessons' markup ({{valor}}, _{sub}, ^{sup}, **negrita**),
  // rendered run by run (never as HTML), with the model's live values.
  import { analizarTexto } from '../../lib/leccion11/texto';
  import TextoVivo from '../leccion11/TextoVivo.svelte';

  let { s, valor }: { s: string | undefined | null; valor: (id: string) => string } = $props();
  const runs = $derived(s ? analizarTexto(s) : []);
</script>

<TextoVivo texto={runs} {valor} />
