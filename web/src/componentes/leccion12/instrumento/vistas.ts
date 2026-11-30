// 2.3 (brymen23): the views of the lesson widget «instrumento», by the id of the instrument (lib/leccion12/instrumento/
// aparatos.ts). Each view runs its simulated instrument on the card's signal and calls `alCambiar` with the variables of
// its state («inst:…»); it is loaded on demand. To add one (fnirsi23), add a line here with the same id.

import type { Component } from 'svelte';

export const VISTAS: Record<string, () => Promise<{ default: Component<any> }>> = {
  brymen: () => import('./BrymenLeccion.svelte'),
  fnirsi: () => import('./FnirsiLeccion.svelte'),
};
