<script lang="ts">
  // 3.0 (point 6): «Aprender › Animaciones» is one gallery with three filters — the component animations
  // (#/componentes), the concept animations (#/conceptos) and the components in 3D (#/componentes/3d). They were two
  // galleries in two groups; each keeps its address.
  let { actual }: { actual: 'componentes' | 'conceptos' | '3d' } = $props();
  const FILTROS = [
    { id: 'componentes', texto: 'Componentes', href: '#/componentes' },
    { id: 'conceptos', texto: 'Conceptos', href: '#/conceptos' },
    { id: '3d', texto: 'Componentes en 3D', href: '#/componentes/3d' },
  ] as const;
</script>

<nav class="pestanas21 filtro-animaciones" aria-label="Animaciones" data-filtro-animaciones={actual}>
  {#each FILTROS as x (x.id)}
    <a class="pestana21" href={x.href} aria-current={actual === x.id ? 'page' : undefined} data-filtro-animacion={x.id}>{x.texto}</a>
  {/each}
</nav>

<style>
  .filtro-animaciones {
    margin: 16px 0;
  }
</style>
