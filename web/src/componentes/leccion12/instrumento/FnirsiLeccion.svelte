<script lang="ts">
  // 2.3 (fnirsi23): the FNIRSI 2C53T in a lesson card (widget «instrumento», aparato «fnirsi»): the drawn instrument
  // (instrumentos/fnirsi/Fnirsi.svelte, its keys as on the owner's unit) on the card's signal: what is at each probe
  // (a waveform, or the instrument's own generator output) and between the multimeter's leads. It acquires ten times a
  // second and publishes its state as the variables «inst:…» (lib/leccion12/instrumento/aparatos/fnirsi.ts). The
  // optional step on the reader's own FNIRSI is a «banco» card of the lesson; nothing is sent to the instrument here.
  import { onMount, untrack } from 'svelte';
  import FnirsiVista from '../../instrumentos/fnirsi/Fnirsi.svelte';
  import { Fnirsi } from '../../instrumentos/fnirsi/logica.svelte.ts';
  import { muestraForma } from '../../instrumentos/fnirsi/dibujo';
  import { DIV_H, type Entrada } from '../../instrumentos/motor/osciloscopio.ts';
  import { aplicarInicial } from './fnirsiInicial';
  import { senalParaBrymen, type SenalBm } from '../../../lib/leccion12/instrumento/aparatos/brymen';
  import { serieFn, variablesFnirsi, ENTRADAS_FN, type FnirsiLegible, type SenalFn } from '../../../lib/leccion12/instrumento/aparatos/fnirsi';
  import type { WidgetInstrumento } from '../../../lib/leccion12/instrumento/tipos';

  let { w, alCambiar }: { w: WidgetInstrumento; alCambiar: (vars: Record<string, number>) => void } = $props();

  const f = new Fnirsi();
  const senal = $derived(w.senal as unknown as SenalFn);

  // the card's starting state
  untrack(() => aplicarInicial(f, w.inicial, senal));

  /** What each probe sees over a window long enough to find a trigger and show the next screen. */
  function entradas(): { e: Entrada[]; fin: number } {
    const W = DIV_H * f.sDiv;
    const fin = 2.4 * W;
    const e = [senal.ch1, senal.ch2].map((o) => serieFn(o, fin, f.dds, muestraForma));
    return { e, fin };
  }
  function frecuenciaBase(): number | null {
    const fr = [senal.ch1, senal.ch2].map((o) => (o === 'generador' ? (f.dds.salida ? f.dds.frecuencia : 0) : (o?.f ?? 0))).filter((x) => x > 0);
    return fr.length ? Math.min(...fr) : null;
  }
  function alAuto() {
    f.pulsarAuto(entradas().e, frecuenciaBase());
  }

  function paso() {
    if (f.modo === 'osc') {
      const { e, fin } = entradas();
      f.adquirir(e, 0, fin);
    } else if (f.modo === 'dmm') {
      f.leerDmm(senal.dmm ? senalParaBrymen(senal.dmm as unknown as SenalBm, f.modeloDmm()) : { v: 0, i: 0 });
    }
    alCambiar(variablesFnirsi(f as unknown as FnirsiLegible));
  }
  onMount(() => {
    paso();
    const t = setInterval(paso, 100);
    return () => clearInterval(t);
  });

  const entrada = $derived(f.modo === 'dmm' ? (ENTRADAS_FN[f.entradaDmm] ?? '') : '');
</script>

<div class="fn-leccion" data-fnirsi-leccion data-modo-fnirsi={f.modo} data-entrada-fnirsi={entrada}>
  <div class="dibujo"><FnirsiVista {f} {alAuto} /></div>
</div>

<style>
  .fn-leccion {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.5rem;
    width: 100%;
  }
  .dibujo {
    width: min(100%, 340px);
  }
</style>
