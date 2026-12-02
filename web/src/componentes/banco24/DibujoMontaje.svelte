<script lang="ts">
  // 2.4: a simple drawing of each assembly of appendix M's practices 5-10 (what goes where; not to scale).
  //   paralelo  a source and the two meters on the same two points (5, 6, 8)
  //   carga     the generator, a load resistor and the Brymen on its clips (6, output resistance)
  //   escalera  Arduino pin 5, 1 kΩ, 100 µF to ground, the two meters across (7)
  //   ohmios    the two meters joined red to red and black to black (9 a)
  //   serie     the generator and the two meters in series (9 b)
  //   union     the generator, 1 kΩ and the part; the Brymen across the part (10)
  let { tipo, fuente = 'generador «USB Wave»' }: { tipo: 'paralelo' | 'carga' | 'escalera' | 'ohmios' | 'serie' | 'union'; fuente?: string } = $props();
</script>

<svg class="dm" viewBox="0 0 340 170" role="img" aria-label={`Montaje: ${tipo}`} data-dibujo-montaje={tipo}>
  <defs>
    <marker id="dm-punto" viewBox="0 0 6 6" refX="3" refY="3" markerWidth="5" markerHeight="5"><circle cx="3" cy="3" r="2.5" class="nodo" /></marker>
  </defs>
  {#snippet medidor(x: number, y: number, nombre: string, sub: string)}
    <rect {x} {y} width="78" height="40" rx="7" class="caja" />
    <text x={x + 39} y={y + 17} text-anchor="middle" class="t">{nombre}</text>
    <text x={x + 39} y={y + 31} text-anchor="middle" class="s">{sub}</text>
  {/snippet}
  {#snippet resistencia(x: number, y: number, vertical: boolean, rotulo: string)}
    {#if vertical}
      <rect x={x - 6} {y} width="12" height="34" class="pieza" />
      <text x={x + 10} y={y + 21} class="s">{rotulo}</text>
    {:else}
      <rect {x} y={y - 6} width="34" height="12" class="pieza" />
      <text x={x + 17} y={y - 10} text-anchor="middle" class="s">{rotulo}</text>
    {/if}
  {/snippet}
  {#if tipo === 'paralelo'}
    <rect x="6" y="55" width="116" height="60" rx="8" class="caja fuente" />
    <text x="64" y="82" text-anchor="middle" class="t">Fuente</text>
    <text x="64" y="98" text-anchor="middle" class="s">{fuente.length > 22 ? fuente.slice(0, 21) + '…' : fuente}</text>
    <path d="M122 70 H160" class="cable rojo" />
    <path d="M122 100 H150" class="cable negro" />
    <path d="M160 70 V28 H210 M160 70 V122 H210" class="cable rojo" />
    <path d="M150 100 V58 H210 M150 100 V152 H210" class="cable negro" />
    {@render medidor(210, 18, 'FNIRSI', 'multímetro')}
    {@render medidor(210, 112, 'Brymen', 'BM869s')}
  {:else if tipo === 'carga'}
    <rect x="10" y="55" width="96" height="60" rx="8" class="caja fuente" />
    <text x="58" y="82" text-anchor="middle" class="t">Generador</text>
    <text x="58" y="98" text-anchor="middle" class="s">tabla plana</text>
    <path d="M106 70 H150 V60 M150 94 V100 M106 100 H150" class="cable rojo" />
    <path d="M106 100 H150" class="cable negro" />
    {@render resistencia(150, 60, true, '1 kΩ (carga)')}
    <path d="M150 70 H200 V40 H230 M106 100 H200 V130 H230" class="cable" />
    {@render medidor(230, 64, 'Brymen', 'V continua')}
    <path d="M230 40 V64 M230 130 V104" class="cable" />
  {:else if tipo === 'escalera'}
    <rect x="6" y="50" width="70" height="70" rx="8" class="caja fuente" />
    <text x="41" y="80" text-anchor="middle" class="t">Arduino</text>
    <text x="41" y="96" text-anchor="middle" class="s">pin 5 · GND</text>
    <path d="M76 66 H92" class="cable rojo" />
    {@render resistencia(92, 66, false, '1 kΩ')}
    <path d="M126 66 H170" class="cable rojo" />
    <path d="M150 66 V88 M140 88 H160 M140 96 H160 M150 96 V112" class="cable" />
    <text x="164" y="96" class="s">100 µF</text>
    <path d="M76 112 H200" class="cable negro" />
    <path d="M170 66 V28 H230 M170 66 V122 H230" class="cable rojo" />
    <path d="M200 112 V58 H230 M200 112 V152 H230" class="cable negro" />
    {@render medidor(230, 18, 'FNIRSI', 'V continua')}
    {@render medidor(230, 112, 'Brymen', 'V continua')}
  {:else if tipo === 'ohmios'}
    {@render medidor(30, 64, 'FNIRSI', 'V alterna')}
    {@render medidor(232, 64, 'Brymen', 'ohmios')}
    <path d="M108 76 H232" class="cable rojo" />
    <path d="M108 94 H232" class="cable negro" />
    <text x="170" y="70" text-anchor="middle" class="s">rojas unidas</text>
    <text x="170" y="110" text-anchor="middle" class="s">negras unidas</text>
  {:else if tipo === 'serie'}
    <rect x="10" y="60" width="80" height="50" rx="8" class="caja fuente" />
    <text x="50" y="84" text-anchor="middle" class="t">Generador</text>
    <text x="50" y="99" text-anchor="middle" class="s">continua</text>
    <path d="M90 72 H120 V30 H140" class="cable rojo" />
    {@render medidor(140, 12, 'FNIRSI', 'V continua')}
    <path d="M218 32 H250 V95 H230" class="cable" />
    {@render medidor(152, 78, 'Brymen', 'V continua')}
    <path d="M152 100 H120 V100 H90" class="cable negro" />
    <text x="256" y="66" class="s">negra del FNIRSI</text>
    <text x="256" y="78" class="s">a roja del Brymen</text>
  {:else}
    <rect x="6" y="55" width="80" height="60" rx="8" class="caja fuente" />
    <text x="46" y="82" text-anchor="middle" class="t">Generador</text>
    <text x="46" y="98" text-anchor="middle" class="s">«USB Wave»</text>
    <path d="M86 70 H104" class="cable rojo" />
    {@render resistencia(104, 70, false, '1 kΩ')}
    <path d="M138 70 H170 V78" class="cable rojo" />
    <path d="M160 78 H180 L170 96 Z" class="pieza" />
    <path d="M160 96 H180" class="cable" />
    <text x="186" y="92" class="s">pieza</text>
    <path d="M170 96 V110 H86" class="cable negro" />
    <path d="M170 74 H236 M170 110 H236" class="cable" />
    {@render medidor(236, 70, 'Brymen', 'en la pieza')}
    <text x="10" y="150" class="s">Multímetro del FNIRSI en V continua, puntas al aire.</text>
  {/if}
</svg>

<style>
  .dm {
    display: block;
    width: 100%;
    max-width: 520px;
    height: auto;
    margin: 8px 0 12px;
    font-family: var(--sans);
  }
  .caja {
    fill: var(--superficie);
    stroke: var(--tinta-suave);
  }
  .fuente {
    fill: var(--acento-tinte);
  }
  .pieza {
    fill: var(--superficie-2, var(--superficie));
    stroke: var(--tinta);
  }
  .cable {
    fill: none;
    stroke: var(--tinta);
    stroke-width: 1.6;
  }
  .rojo {
    stroke: var(--mal);
  }
  .negro {
    stroke: var(--tinta);
  }
  .nodo {
    fill: var(--tinta);
  }
  .t {
    font-size: 12px;
    font-weight: 700;
    fill: var(--tinta);
  }
  .s {
    font-size: 9.5px;
    fill: var(--tinta-suave);
  }
</style>
