// 3.0 (owner's point 3): the profile learnt from the bench notebook, for the pages. It is not stored anywhere: it is
// the notebook's paired measurements (lib/cuaderno, store `cuaderno-banco`, schema 2) put together
// (aprendizaje.ts `aprender`), so it follows the notebook — an entry added or deleted here, or arriving or deleted
// through the synchronisation, changes it at once, and two devices with the same notebook learn the same profile.
import { cargarCuaderno, cuaderno } from '../cuaderno/cuaderno.svelte';
import type { EntradaCuaderno } from '../cuaderno/cuaderno';
import { aprender, PERFIL_VACIO, type PerfilAprendido } from './aprendizaje';

let ultimo: { firma: string; perfil: PerfilAprendido } | null = null;

/**
 * The learnt profile now (reactive: read inside a $derived or an effect it follows the notebook). The entries are
 * read as they are (no copy): the result is cached by the ids and times of the entries.
 */
export function perfilAprendido(): PerfilAprendido {
  if (!cuaderno.listo) return PERFIL_VACIO;
  const entradas = Object.values(cuaderno.entradas) as EntradaCuaderno[];
  const firma = entradas.map((e) => `${e.id}@${e.t}`).sort().join(',');
  if (ultimo?.firma === firma) return ultimo.perfil;
  const perfil = aprender($state.snapshot(entradas) as EntradaCuaderno[]);
  ultimo = { firma, perfil };
  return perfil;
}

/** Loads the notebook the profile learns from. */
export function cargarAprendido(): Promise<void> {
  return cargarCuaderno();
}
