<script lang="ts">
  // 2.3: «Capturar para el libro» in the real Brymen's and the real FNIRSI's cards: what the instrument shows now as a
  // JSON file (lib/banda-real/captura.ts, the format the book's figure tool reads). In a practice the file carries the
  // simulated value or curve with its tolerance band too (computed first when there is none for the bench as it is).
  import { brymenReal } from '../../../lib/brymen-real/conexion.svelte';
  import { noEnVivo } from '../../../lib/brymen-real/lectura';
  import { fnirsiReal } from '../../../lib/fnirsi-real/conexion.svelte';
  import { pantallaFnirsiPara } from '../../../lib/fnirsi-real/comparar';
  import { bandaPractica, type ResultadoBanda } from '../../../lib/banda-real/calculo.svelte';
  import { envolvente, type Envolvente } from '../../../lib/banda-real/banda';
  import {
    capturaMedidor,
    capturaOsciloscopio,
    criterioAlineacion,
    funcionBrymen,
    funcionFnirsi,
    nombreCaptura,
    textoCaptura,
    type Captura,
  } from '../../../lib/banda-real/captura';
  import { CANCELADO, guardarFichero } from '../../../lib/sincronizacion/fichero';
  // 2.5: a capture saved also goes to the bench notebook
  import { anotar } from '../../../lib/cuaderno/cuaderno.svelte';
  import { entradaCaptura } from '../../../lib/cuaderno/desde';
  import type { Traza } from '../../../lib/fnirsi-real/osciloscopio';
  // 3.0 (app30c): an instrument the reader left out of his bench (lib/banco30/eleccion.ts) is not captured
  import { bancoUsa } from '../../../lib/banco30/eleccion.svelte';

  let { aparato }: { aparato: 'brymen' | 'fnirsi' } = $props();

  let ocupado = $state(false);
  let aviso = $state('');
  let error = $state(false);

  const ctx = $derived(bandaPractica.contexto);

  /** The band for the bench as it is (computed now when there is none), or null outside a practice. */
  async function banda(): Promise<ResultadoBanda | null> {
    if (!bandaPractica.contexto) return null;
    if (bandaPractica.vigente) return bandaPractica.resultado;
    aviso = 'Calculando la banda de las tolerancias…';
    return bandaPractica.calcular();
  }

  async function construir(): Promise<{ c: Captura; nota: string } | { aviso: string }> {
    const contexto = { practica: ctx?.practica ?? null, libro: ctx?.libro ?? null };
    if (!bancoUsa(aparato)) return { aviso: `Su banco no usa ${aparato === 'brymen' ? 'el Brymen' : 'el FNIRSI'} (lo eligió en «Banco»): no se captura.` };
    if (aparato === 'brymen') {
      const l = brymenReal.estado === 'conectado' ? brymenReal.lectura : null;
      // (2.3.1: a CREST peak or a REC MAX/MIN/AVG is not the reading the capture names)
      if (noEnVivo(l)) return { aviso: noEnVivo(l)! };
      if (!l || l.principal.valor === null || l.principal.ol) return { aviso: 'Su Brymen no muestra ahora un número que se pueda capturar.' };
      const r = await banda();
      const m = r?.medidores.find((x) => x.id === 'bm' && x.unidad === l.principal.unidad) ?? r?.medidores.find((x) => x.unidad === l.principal.unidad) ?? null;
      const c = capturaMedidor('Brymen BM869s', l.principal, funcionBrymen(l), contexto, m?.banda ?? null);
      return c ? { c, nota: ctx && !m ? ' Sin la banda simulada: en este paso no hay un multímetro simulado midiendo lo mismo.' : '' } : { aviso: 'Su Brymen no muestra ahora un número que se pueda capturar.' };
    }
    const f = fnirsiReal;
    if (f.estado !== 'conectado') return { aviso: 'Su FNIRSI no está conectado.' };
    if (f.modo === 'multimetro') {
      const l = f.multimetro;
      if (!l || l.esperando || !l.fiable) return { aviso: l?.motivo || 'Su FNIRSI no da ahora una lectura fiable del multímetro.' };
      const p = pantallaFnirsiPara(l, l.pantalla.unidad);
      if (!p) return { aviso: 'Su FNIRSI no muestra ahora un número que se pueda capturar.' };
      const r = await banda();
      const m = r?.medidores.find((x) => x.id === 'fn' && x.unidad === p.unidad) ?? r?.medidores.find((x) => x.unidad === p.unidad) ?? null;
      const c = capturaMedidor('FNIRSI 2C53T', p, funcionFnirsi(l.funcion, p), contexto, m?.banda ?? null);
      return c ? { c, nota: ctx && !m ? ' Sin la banda simulada: en este paso no hay un multímetro simulado midiendo lo mismo.' : '' } : { aviso: 'Su FNIRSI no muestra ahora un número que se pueda capturar.' };
    }
    if (f.modo !== 'osciloscopio') return { aviso: 'Ponga su FNIRSI en el multímetro o en el osciloscopio para capturar.' };
    // the records of this moment (a new one may arrive while the band is computed)
    const trazas: (Traza | null)[] = [f.trazas[0] ?? null, f.trazas[1] ?? null];
    const medidas = [f.medidas, f.medidasCh2];
    if (!trazas[0] && !trazas[1]) return { aviso: 'Su FNIRSI todavía no ha enviado ninguna traza.' };
    const r = await banda();
    let simulada: { env: Envolvente } | null = null;
    let nota = '';
    if (r) {
      // CH1 when it has a band and a real trace, else CH2 (the format carries one simulated curve)
      const k = ([0, 1] as const).find((x) => r.canales.some((c) => c.canal === x) && trazas[x]?.ajustes.canales[x].activo);
      const c = k === undefined ? undefined : r.canales.find((x) => x.canal === k);
      const t = k === undefined ? null : trazas[k];
      if (c && t) {
        if (Math.abs(t.ajustes.tiempoDiv - c.sDiv) / c.sDiv > 1e-3) nota = ' Sin la curva simulada: la base de tiempos de su FNIRSI no es la del simulado.';
        else {
          const crit = criterioAlineacion(t);
          const env = envolvente(c.corridas, crit.nivel, crit.subida);
          if (env) simulada = { env };
        }
      } else nota = ' Sin la curva simulada: en este paso no hay un canal simulado midiendo.';
    }
    const c = capturaOsciloscopio(trazas, medidas, contexto, simulada);
    return c ? { c, nota } : { aviso: 'Su FNIRSI todavía no ha enviado ninguna traza.' };
  }

  async function capturar() {
    if (ocupado) return;
    ocupado = true;
    error = false;
    aviso = '';
    try {
      const x = await construir();
      if ('aviso' in x) {
        aviso = x.aviso;
        error = true;
        return;
      }
      const fecha = new Date(x.c.fecha);
      const hecho = await guardarFichero(nombreCaptura(fecha, x.c.practica), textoCaptura(x.c), 'application/json', ['Captura (JSON)', ['json']]);
      if (hecho === CANCELADO) aviso = '';
      else {
        aviso = `${hecho === 'guardado' ? 'Captura guardada.' : 'Captura descargada: está en las descargas del navegador.'}${x.nota}`;
        await anotar(entradaCaptura(x.c)).then(() => (aviso += ' Anotada en el cuaderno de banco.')).catch(() => undefined);
      }
    } catch (e) {
      error = true;
      aviso = `No se pudo guardar la captura: ${e instanceof Error ? e.message : String(e)}`;
    } finally {
      ocupado = false;
    }
  }
</script>

<div class="captura" data-capturar-libro={aparato}>
  <button type="button" class="boton pequeno" disabled={ocupado || !bancoUsa(aparato)} onclick={() => void capturar()} data-capturar>Capturar para el libro</button>
  <span class="tenue">Guarda lo que muestra{ctx ? ', con la curva simulada y su banda,' : ''} en un fichero JSON para las figuras del libro.</span>
  {#if aviso}<p class="estado" class:error role="status" data-estado-captura>{aviso}</p>{/if}
</div>

<style>
  .captura {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
    margin-top: 8px;
  }
  .boton.pequeno {
    min-height: 36px;
    padding: 0 12px;
    font-size: 13.5px;
  }
  @media (pointer: coarse) {
    .boton.pequeno {
      min-height: 48px;
    }
  }
  .tenue {
    color: var(--tinta-suave);
    font-size: 12.5px;
  }
  .estado {
    flex-basis: 100%;
    margin: 2px 0 0;
    color: var(--tinta-suave);
    font-size: 13px;
  }
  .estado.error {
    color: var(--c-importante);
  }
</style>
