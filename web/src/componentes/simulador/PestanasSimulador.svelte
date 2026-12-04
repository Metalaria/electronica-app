<script lang="ts">
  // The simulator's tabs: the book's netlists, the free netlist and the schematic editor. (3.0, point 6: the
  // breadboard is a tab of «Montar» of its own, not a second time here.)
  import { ruta } from '../../lib/ruta.svelte';

  const actual = $derived(
    ruta.sim === 'nuevo' ? 'nuevo' : ruta.sim === 'editor' || ruta.sim.startsWith('editor/') ? 'editor' : ruta.sim ? '' : 'libro',
  );
</script>

<!-- 2.1: the system's underline tabs (estilos/sistema21.css .pestanas21) -->
<nav class="pestanas-sim pestanas21" aria-label="Simulador">
  <a class="pestana21" href="#/simulador" aria-current={actual === 'libro' ? 'page' : undefined}>Netlists del libro</a>
  <a class="pestana21" href="#/simulador/nuevo" aria-current={actual === 'nuevo' ? 'page' : undefined}>Netlist libre</a>
  <a class="pestana21" href="#/editor" aria-current={actual === 'editor' ? 'page' : undefined}>Editor de esquemas</a>
</nav>

<style>
  .pestanas-sim {
    font-family: var(--sans);
  }
</style>
