<script lang="ts">
  // 2.3 «Esto está mal» under a section's heading (Seccion.svelte): the text the reader had selected in the section (if
  // any, editable) and what is wrong. Stored on this device only (lib/erratas-locales.svelte.ts); the notes are listed,
  // exported and deleted on «Guía de uso → Erratas anotadas».
  import { tick } from 'svelte';
  import { anotarErrata } from '../../lib/erratas-locales.svelte';
  import { LARGO_CITA, LARGO_NOTA_ERRATA } from '../../lib/erratas';
  import { olvidarSeleccion } from '../../lib/seleccion-lectura';

  let {
    label,
    numero,
    cita: citaInicial,
    cerrar,
  }: { label: string; numero: string; cita: string; cerrar: (guardada: boolean) => void } = $props();

  // (the quotation offered when the form opened; the reader may edit or clear it)
  // svelte-ignore state_referenced_locally
  let cita = $state(citaInicial.replace(/\s+/g, ' ').trim().slice(0, LARGO_CITA));
  let nota = $state('');
  let error = $state('');
  let guardando = $state(false);
  let area: HTMLTextAreaElement | undefined = $state();
  const id = $derived(`errata-${label}`);

  $effect(() => {
    void tick().then(() => area?.focus());
  });

  async function guardar() {
    if (!nota.trim() && !cita.trim()) {
      error = 'Escriba qué está mal (o deje el texto seleccionado).';
      return;
    }
    guardando = true;
    error = '';
    try {
      await anotarErrata({ label, numero, cita, nota });
      olvidarSeleccion();
      cerrar(true);
    } catch (e) {
      error = `No se ha podido guardar la nota: ${e instanceof Error ? e.message : String(e)}`;
    } finally {
      guardando = false;
    }
  }

  function teclas(ev: KeyboardEvent) {
    if (ev.key === 'Escape') {
      ev.stopPropagation();
      cerrar(false);
    } else if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) {
      void guardar();
    }
  }
</script>

<div class="nota-personal errata" data-form-errata={label}>
  <div class="cab">Esto está mal · {numero}</div>
  <label class="rotulo" for={`${id}-cita`}>Texto del libro{cita ? '' : ' (opcional: seleccione el texto antes de pulsar el botón, o péguelo aquí)'}</label>
  <textarea id={`${id}-cita`} class="cita" bind:value={cita} maxlength={LARGO_CITA} rows="2" onkeydown={teclas} data-errata-cita></textarea>
  <label class="rotulo" for={`${id}-nota`}>Qué está mal</label>
  <textarea
    id={`${id}-nota`}
    bind:this={area}
    bind:value={nota}
    maxlength={LARGO_NOTA_ERRATA}
    placeholder="Por ejemplo: la tensión debería ser 2,88 V, no 2,8 V."
    onkeydown={teclas}
    data-errata-nota
  ></textarea>
  <p class="aviso">Se guarda solo en este dispositivo (no va en la sincronización ni en las copias de seguridad). Para enviarlas al autor, expórtelas desde «Guía de uso → Erratas anotadas».</p>
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  <div class="botones">
    <span class="cuenta">{nota.length} / {LARGO_NOTA_ERRATA}</span>
    <button class="boton" onclick={() => cerrar(false)}>Cancelar</button>
    <button class="boton primario" onclick={guardar} disabled={guardando} data-errata-guardar>Guardar</button>
  </div>
</div>

<style>
  .errata {
    border-color: var(--linea);
    background: var(--superficie-2, var(--superficie));
  }
  .rotulo {
    display: block;
    margin: 8px 0 4px;
    color: var(--tinta-suave);
    font-family: var(--sans);
    font-size: 13.5px;
    font-weight: 600;
  }
  .cita {
    min-height: 0;
    font-style: italic;
  }
  .aviso {
    margin: 8px 0 0;
    color: var(--tinta-tenue);
    font-family: var(--sans);
    font-size: 13px;
    line-height: 1.4;
  }
  .error {
    margin: 8px 0 0;
    color: var(--mal-texto);
    font-family: var(--sans);
    font-size: 14px;
  }
</style>
