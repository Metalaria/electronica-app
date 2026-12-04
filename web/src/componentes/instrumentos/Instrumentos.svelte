<script lang="ts">
  // «Instrumentos» view (#/instrumentos…): the virtual Brymen BM869s and FNIRSI 2C53T on a test bench.
  //   #/instrumentos                      practices of printed chapter 21 and the free bench
  //   #/instrumentos/practica/<n>         guided practice n (1 … 12)
  //   #/instrumentos/laboratorio/<n>      1.1: practice n as a guided lab (practicas/PanelLaboratorio.svelte)
  //   #/instrumentos/circuito/<parte>/<nombre>   a netlist of the simulator's catalogue on the bench
  //   #/instrumentos/libre                the free bench (choose any netlist)
  //   #/instrumentos/montaje/<n>          2.3: practice n built on the owner's real breadboard (practicas/MontajeReal.svelte)
  //   #/instrumentos/caracterizar[/<n>]   2.4: «Caracterizar el banco», the practices of the book's appendix M
  //                                       (componentes/banco24/CaracterizarBanco.svelte)
  //   #/instrumentos/cuaderno[/perfil]    2.5: the bench notebook (componentes/cuaderno/Cuaderno.svelte); 3.0: its profile
  // Loaded on demand from App.svelte.
  //   3.0 (point 6): #/instrumentos is «Montar › Prácticas» (Portada.svelte); a practice, as a bench, a lab or on the
  //   reader's breadboard, shows inside the practice's frame (componentes/practica30/MarcoPractica.svelte);
  //   #/instrumentos/cuaderno/perfil is the bench profile, a part of the notebook.
  import { ruta } from '../../lib/ruta.svelte';
  import { practicaDeRuta } from '../../lib/navegacion30';
  import Portada from './Portada.svelte';
  import VistaBanco from './VistaBanco.svelte';
  import MarcoPractica from '../practica30/MarcoPractica.svelte';

  const partes = $derived(ruta.ancla.split('/'));
  const practica = $derived(practicaDeRuta(ruta));
</script>

{#if !ruta.ancla}
  <Portada />
{:else if partes[0] === 'caracterizar'}
  {#await import('../banco24/CaracterizarBanco.svelte') then C}
    {#key ruta.ancla}<C.default n={partes[1] ? Number(partes[1]) : null} />{/key}
  {/await}
{:else if partes[0] === 'cuaderno'}
  {#await import('../cuaderno/Cuaderno.svelte') then C}<C.default apartado={partes[1] === 'perfil' ? 'perfil' : 'entradas'} />{/await}
{:else if partes[0] === 'montaje' && practica}
  {#key ruta.ancla}
    <MarcoPractica n={practica.n} forma="montaje">
      {#await import('./practicas/MontajeReal.svelte') then M}<M.default n={practica.n} />{/await}
    </MarcoPractica>
  {/key}
{:else if partes[0] === 'montaje'}
  {#await import('./practicas/MontajeReal.svelte') then M}
    {#key ruta.ancla}<M.default n={Number(partes[1])} />{/key}
  {/await}
{:else if practica}
  {#key ruta.ancla}
    <MarcoPractica n={practica.n} forma={practica.forma}>
      <VistaBanco tipo={partes[0] ?? ''} id={partes.slice(1).join('/')} enMarco />
    </MarcoPractica>
  {/key}
{:else}
  {#key ruta.ancla}
    <VistaBanco tipo={partes[0] ?? ''} id={partes.slice(1).join('/')} />
  {/key}
{/if}
