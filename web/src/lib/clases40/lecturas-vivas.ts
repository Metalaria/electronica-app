// 4.0 (master classes): the bench's live readings a projected step asks for (`proyeccion.lecturas`, `trazas`), read
// from the 3.0 live state of the real instruments (lib/fnirsi-real, lib/brymen-real, as lib/banco30/estado-vivo does)
// in the presenter's window and sent formatted to the audience. Without a fresh reading it says «Sin lectura»: never
// a number that was not measured.

import { fnirsiReal } from '../fnirsi-real/conexion.svelte';
import { brymenReal } from '../brymen-real/conexion.svelte';
import { medirTraza, ventana } from '../fnirsi-real/osciloscopio';
import { textoPantalla } from '../brymen-real/lectura';
import { formatoValor } from '../../componentes/calculadoras/unidades';
import { alturas, signoMedido, type LecturaProyectada } from './proyeccion';
import type { Lectura40 } from './tipos';

const SIN = 'Sin lectura';

/** The readings of a step, now. */
export function lecturasProyectadas(ls: readonly Lectura40[], ahora = Date.now()): LecturaProyectada[] {
  const trazas = fnirsiReal.trazasVigentes(ahora);
  const canal = (f: 'fnirsi-ch1' | 'fnirsi-ch2') => trazas[f === 'fnirsi-ch1' ? 0 : 1];
  return ls.map((l): LecturaProyectada => {
    if ('cociente' in l) {
      const a = canal(l.cociente[0]);
      const b = canal(l.cociente[1]);
      if (!a || !b) return { rotulo: l.rotulo, texto: SIN, vivo: false };
      const pa = medirTraza(a).picoPico;
      const pb = medirTraza(b).picoPico;
      if (!(pb > 0)) return { rotulo: l.rotulo, texto: SIN, vivo: false };
      // (the sign only as measured, from the two traces' phase; otherwise the magnitude, said as such)
      const signo = signoMedido(a, b);
      const g = pa / pb;
      const recortada = a.saturada || b.saturada ? ' (recortada)' : '';
      const texto = signo === null ? `${formatoValor(g, '', 3, false)} en módulo${recortada}` : `${formatoValor(signo * g, '', 3, false)}${recortada}`;
      return { rotulo: l.rotulo, texto, vivo: !a.saturada && !b.saturada };
    }
    if (l.fuente === 'fnirsi-ch1' || l.fuente === 'fnirsi-ch2') {
      const t = canal(l.fuente);
      if (!t) return { rotulo: l.rotulo, texto: SIN, vivo: false };
      const m = medirTraza(t);
      if (l.magnitud === 'frecuencia') return { rotulo: l.rotulo, texto: m.frecuencia === null ? SIN : formatoValor(m.frecuencia, 'Hz', 3, false), vivo: m.frecuencia !== null };
      return { rotulo: l.rotulo, texto: `${formatoValor(m.picoPico, 'V', 3, false)}pp${t.saturada ? ' (recortada)' : ''}`, vivo: !t.saturada };
    }
    if (l.fuente === 'fnirsi-multimetro') {
      const x = fnirsiReal.multimetroVigente(ahora);
      return x && !x.esperando ? { rotulo: l.rotulo, texto: textoPantalla(x.pantalla), vivo: x.fiable && !x.hold } : { rotulo: l.rotulo, texto: SIN, vivo: false };
    }
    const b = brymenReal.vigente(ahora);
    return b ? { rotulo: l.rotulo, texto: textoPantalla(b.principal), vivo: !b.hold } : { rotulo: l.rotulo, texto: SIN, vivo: false };
  });
}

/** The two traces as heights (what the instrument would draw), or null without fresh traces. */
export function trazasProyectadas(ahora = Date.now()): [number[] | null, number[] | null] | null {
  const [a, b] = fnirsiReal.trazasVigentes(ahora);
  if (!a && !b) return null;
  return [a ? alturas(ventana(a).muestras) : null, b ? alturas(ventana(b).muestras) : null];
}

/** Which instruments are connected (the presenter's line «FNIRSI y Brymen conectados»). */
export function aparatosConectados(): { fnirsi: boolean; brymen: boolean } {
  return { fnirsi: fnirsiReal.estado === 'conectado', brymen: brymenReal.estado === 'conectado' };
}
