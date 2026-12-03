// 2.5: the bench notebook's entries made from what each part of the app measured (cuaderno.ts): a result kept in the
// bench profile, a capture for the book, the band of tolerances, a record of the instruments, a guided build. Pure:
// it only shapes the entry; cuaderno.svelte.ts `anotar` adds it (with the instruments connected at that moment).
import type { EntradaCuaderno } from './cuaderno.ts';
import type { ItemPerfil } from '../banco24/perfil.ts';
import type { Captura } from '../banda-real/captura.ts';

type Nueva = Partial<EntradaCuaderno> & Pick<EntradaCuaderno, 'origen' | 'titulo'>;

const coma = (v: number, d = 4) => String(Number(v.toPrecision(d))).replace('.', ',').replace('-', '−');

/** A result the reader kept in his bench profile (Caracterizar el banco). */
export function entradaPerfil(item: ItemPerfil): Nueva {
  const n = item.practica.replace('pracM-', '');
  return {
    origen: 'perfil',
    titulo: `Guardado en el perfil del banco: ${item.texto}`,
    fecha: item.t,
    practica: { etiqueta: item.practica, nombre: `Práctica M.${n}`, ruta: `#/instrumentos/caracterizar/${n}` },
    tabla: { columnas: ['Aparato', 'Resultado', 'Medidas en que se apoya'], filas: [[item.nombre, item.texto, String(item.n)]] },
    datos: item,
  };
}

/** The practice of chapter 21 (printed) a capture or a band belongs to. */
function practicaCap22(n: number | null, libro: string | null): EntradaCuaderno['practica'] {
  if (n === null) return null;
  return { etiqueta: libro ?? `practica-${n}`, nombre: `Práctica ${n} del capítulo de prácticas`, ruta: `#/instrumentos/practica/${n}` };
}

/** A capture for the book (componentes/instrumentos/practicas/CapturarLibro.svelte), with its JSON as the data. */
export function entradaCaptura(c: Captura): Nueva {
  const filas: string[][] = [];
  if (c.lectura) filas.push(['Lectura', `${coma(c.lectura.valor, 6)} ${c.lectura.unidad}`, c.lectura.funcion]);
  if (c.ajustes) {
    filas.push(['Base de tiempos', `${coma(c.ajustes.base_s_div)} s/div`, `disparo en CH${c.ajustes.disparo.canal}`]);
    for (const k of c.ajustes.canales) if (k.on) filas.push([`CH${k.canal}`, `${coma(k.v_div)} V/div`, `×${k.sonda}${k.acoplamiento ? `, ${k.acoplamiento}` : ''}`]);
  }
  if (c.muestras) filas.push(['Muestras', String((c.muestras.ch1 ?? c.muestras.ch2 ?? []).length), `cada ${coma(c.muestras.dt_s)} s`]);
  return {
    origen: 'captura',
    titulo: `Captura para el libro: ${c.aparato}${c.lectura ? '' : ' (osciloscopio)'}`,
    fecha: Date.parse(c.fecha) || Date.now(),
    practica: practicaCap22(c.practica, c.libro),
    tabla: { columnas: ['Qué', 'Valor', 'Detalle'], filas },
    datos: c,
  };
}

/** The real readings against the band of tolerances of a practice (BandaReal.svelte): one line each, as shown. */
export function entradaBanda(practica: number | null, libro: string | null, lineas: { que: string; linea: string }[]): Nueva {
  return {
    origen: 'banda',
    titulo: 'Su medida frente a la banda de tolerancias',
    practica: practicaCap22(practica, libro),
    tabla: { columnas: ['Instrumento', 'Lectura y banda'], filas: lineas.map((l) => [l.que, l.linea]) },
  };
}

/** A record of the real instruments (RegistroReal.svelte): its figures per instrument, and its CSV when small. */
export function entradaRegistro(filas: string[][], csv: string, duracion: string): Nueva {
  return {
    origen: 'registro',
    titulo: `Registro de los aparatos (${duracion})`,
    tabla: { columnas: ['Aparato', 'Lecturas', 'Mínima', 'Máxima', 'Media', 'Duración'], filas },
    datos: csv,
  };
}

/** A guided build on the reader's breadboard (MontajeReal.svelte): the readings taken in it. */
export function entradaMontaje(n: number, titulo: string, filas: string[][]): Nueva {
  return {
    origen: 'montaje',
    titulo: `Montaje guiado: práctica ${n}, ${titulo}`,
    practica: { etiqueta: `montaje-${n}`, nombre: `Montar la práctica ${n} en su protoboard`, ruta: `#/instrumentos/montaje/${n}` },
    tabla: { columnas: ['Paso', 'Comprobación', 'Lectura'], filas },
  };
}
