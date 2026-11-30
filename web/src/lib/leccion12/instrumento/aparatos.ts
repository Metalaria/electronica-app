// 2.3 (brymen23): the instruments a lesson card can show with the widget «instrumento» (GUIA §14). Each entry is pure
// (the generator imports it); its view is registered in componentes/leccion12/instrumento/vistas.ts under the same id.
// To add one (fnirsi23: the FNIRSI 2C53T), write aparatos/<id>.ts with its AparatoLeccion and add one line here.

import type { AparatoLeccion } from './tipos';
import { APARATO_BRYMEN } from './aparatos/brymen';
import { APARATO_FNIRSI } from './aparatos/fnirsi';

export const APARATOS: Record<string, AparatoLeccion> = {
  brymen: APARATO_BRYMEN,
  fnirsi: APARATO_FNIRSI,
};
