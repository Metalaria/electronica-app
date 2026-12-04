// 3.0 (point 1): whether a practice of «Caracterizar el banco» (appendix M) can be done with the instruments the user
// chose. Each practice says which instruments it uses (lib/banco24/tipos.ts RequisitoAparato); these practices measure
// one instrument against the other (the Brymen is the reference the FNIRSI is compared with), so a practice that uses
// an instrument the bench does not have is declared «no se puede con este banco» rather than done with something
// else. Pure: runs in Node.

import type { RequisitoAparato } from '../banco24/tipos.ts';
import type { EleccionInstrumentos } from './tipos.ts';

export interface PracticaPosible {
  posible: boolean;
  /** Why not, or '' when it can be done. */
  texto: string;
  necesita: { fnirsi: boolean; brymen: boolean };
}

export function practicaPosible(requisitos: readonly RequisitoAparato[], e: EleccionInstrumentos): PracticaPosible {
  const necesita = { fnirsi: requisitos.some((r) => r.aparato.startsWith('fnirsi')), brymen: requisitos.some((r) => r.aparato === 'brymen') };
  const faltan = [necesita.fnirsi && !e.fnirsi ? 'el FNIRSI 2C53T' : '', necesita.brymen && !e.brymen ? 'el Brymen BM869s' : ''].filter(Boolean);
  if (!faltan.length) return { posible: true, texto: '', necesita };
  const usa = e.fnirsi && e.brymen ? 'los dos' : e.fnirsi ? 'solo el FNIRSI' : e.brymen ? 'solo el Brymen' : 'ningún aparato';
  return {
    posible: false,
    texto: `No se puede con este banco: esta práctica usa ${faltan.join(' y ')} y su banco usa ${usa}. Puede leer cómo se hace y los resultados del autor, o cambiar sus aparatos en «Banco».`,
    necesita,
  };
}
