<script lang="ts">
  // 3.0 (point 6): Inicio's «Montar · Medir» — beside «Su curso» (learning), where the reader left a practice of
  // chapter 21 in this session (the group's last place, lib/navegacion.svelte.ts; nothing is stored) and his bench: the
  // choice and how each instrument stands (lib/banco30/estado-vivo.svelte.ts).
  import { onMount } from 'svelte';
  import { app } from '../../lib/estado.svelte';
  import { ultimaDeGrupo } from '../../lib/navegacion.svelte';
  import { practicaDeRuta } from '../../lib/navegacion30';
  import { leerRuta } from '../../lib/ruta-pura';
  import { PRACTICA_DE_SECCION } from '../instrumentos/practicas/mapa';
  import { NOMBRE_FORMA } from '../practica30/MarcoPractica.svelte';
  import { aparatosBanco, cargarEleccion } from '../../lib/banco30/eleccion.svelte';
  import { bancoVisible, resumenTarjeta, tarjetasBanco } from '../../lib/banco30/estado-vivo.svelte';
  import Icono from '../Icono.svelte';

  let ahora = $state(Date.now());
  onMount(() => {
    void cargarEleccion().catch(() => undefined);
    const t = setInterval(() => (ahora = Date.now()), 1000);
    return () => clearInterval(t);
  });

  const ultima = ultimaDeGrupo('montar');
  const practica = ultima ? practicaDeRuta(leerRuta(decodeURIComponent(ultima.replace(/^#\/?/, '')))) : null;
  const tituloPractica = $derived.by(() => {
    if (!practica) return '';
    const s = Object.keys(PRACTICA_DE_SECCION).find((k) => PRACTICA_DE_SECCION[k] === practica.n);
    const t = app.indice?.partes['cap22']?.secciones?.find((x) => x.label === s)?.titulo ?? '';
    return t.replace(/^Práctica \d+\s*[—–-]\s*/, '');
  });
  const tarjetas = $derived(tarjetasBanco(ahora).filter((t) => t.enBanco));
  const NOMBRE: Record<string, string> = { fnirsi: 'FNIRSI', brymen: 'Brymen' };
  const BANCO: Record<string, string> = { ambos: 'los dos aparatos', fnirsi: 'solo el FNIRSI', brymen: 'solo el Brymen' };
  const capitulo = $derived(String(app.indice?.partes['cap22']?.num ?? '21'));
</script>

<section class="seccion21 montar-medir" aria-labelledby="tit-montar-medir" data-montar-medir>
  <h2 class="etiqueta21" id="tit-montar-medir">Montar · Medir</h2>
  <ul class="filas21">
    <li>
      <a class="fila21 con-icono" href={practica && ultima ? ultima : '#/instrumentos'} data-inicio-montar>
        <span class="ico" aria-hidden="true"><Icono nombre="protoboard" tam={22} /></span>
        <span class="fila21-texto">
          {#if practica}
            <span class="fila21-titulo">Práctica {practica.n}{tituloPractica ? ` · ${tituloPractica}` : ''}</span>
            <span class="fila21-sub">Seguir: {NOMBRE_FORMA[practica.forma]}</span>
          {:else}
            <span class="fila21-titulo">Las prácticas del capítulo {capitulo}</span>
            <span class="fila21-sub">Doce prácticas, cada una de cinco maneras: del banco virtual a medirla con su banco.</span>
          {/if}
        </span>
        <span class="fila21-fin" aria-hidden="true"><Icono nombre="chevron" tam={20} grosor={2} /></span>
      </a>
    </li>
    <li>
      <a class="fila21 con-icono" href="#/banco" data-inicio-medir>
        <span class="ico" aria-hidden="true"><Icono nombre="instrumentos" tam={22} /></span>
        <span class="fila21-texto">
          <span class="fila21-titulo">Su banco: {BANCO[aparatosBanco()]}</span>
          <span class="fila21-sub">
            {#if bancoVisible()}
              {tarjetas.map((t) => `${NOMBRE[t.instrumento]}: ${resumenTarjeta(t).toLowerCase()}${t.lectura ? `, ${t.lectura}` : ''}`).join(' · ')}
            {:else}
              Esta plataforma no lee sus aparatos; el banco virtual y las medidas del autor, sí.
            {/if}
          </span>
        </span>
        <span class="fila21-fin" aria-hidden="true"><Icono nombre="chevron" tam={20} grosor={2} /></span>
      </a>
    </li>
  </ul>
</section>

<style>
  .con-icono {
    justify-content: flex-start;
  }
  .con-icono .fila21-texto {
    flex: 1;
  }
  .ico {
    display: grid;
    flex: none;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 12px;
    background: var(--v11-azul-tinte);
    color: var(--v11-azul);
  }
</style>
