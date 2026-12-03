// Practices 1-4 of appendix M (owner: app24b). The method of each is the one the owner documented for his tool
// (Metalaria/fnirsi-2c53t-link, docs/ and README); the app's own code is in respuesta.ts, curva.ts, corriente.ts and
// eficaz.ts. The author's reference figures are NOT written here: the page and the practices' components read them
// from the shared file (referencia.ts, `cargarReferencia`). What the owner did not check is said as such.
// Spanish of Spain, «usted».
import type { PracticaBanco } from './tipos';
// 2.5 (owner's point 8): the app's own numbers come from its constants; the author's figures are written as `{id}` of
// the shared file and filled in by the page (referencia.ts `conCifras`; `[[…]]` is left out while the file lacks one)
import { TONOS_IMPARES } from './respuesta';
import { duracionRegistro, listaY, textoSegundos } from './textos-m';

const p1: PracticaBanco = {
  id: 1,
  etiqueta: 'pracM-1',
  titulo: 'Respuesta en frecuencia de un RC con siete tonos a la vez',
  ensena: 'Ganancia y fase; por qué los tonos son impares',
  resumen:
    `La aplicación escribe en la tabla del generador siete tonos a la vez (${listaY(TONOS_IMPARES)} veces su frecuencia), registra los dos canales del osciloscopio, primero en el mismo punto y después con CH2 a la salida, ajusta cada tono en los dos canales y da la ganancia y la fase corregidas con la referencia. Con la resistencia que usted mida, ajusta el condensador.`,
  material: [
    'FNIRSI 2C53T con el enlace USB y la entrada «USB Wave» en el generador',
    'Una resistencia de 1 kΩ (mida su valor con el multímetro y anótelo)',
    'Un condensador: el autor usó un electrolítico de 100 µF (y, con otros tonos, un cerámico marcado 104)',
    'Placa de pruebas y cables',
  ],
  montaje: [
    'Pinza roja del generador a un extremo de la resistencia; el otro extremo al condensador; el otro terminal del condensador (el negativo, si es electrolítico) a la pinza negra.',
    'CH1 en el lado del generador de la resistencia. CH2, primero en ese mismo punto (referencia) y después en el condensador (medida).',
    'Los dos canales en continua (DC), X1 y 1 V por división; generador en «USB Wave» a 3,0 V.',
    'Con el generador en «1 Hz» y 20 ms por división, como el autor[[; puesto en «1 Hz», el generador de fábrica del autor reproduce {generador_1hz} con «USB Wave»]][[, y con su imagen hecha con --generator-1hz, {generador_1hz_imagen}]].',
  ],
  requisitos: [
    { aparato: 'fnirsi-generador', funcion: 'usb-wave', texto: 'Generador en «USB Wave», 3,0 V.' },
    { aparato: 'fnirsi-osciloscopio', texto: 'Osciloscopio en marcha (RUN), CH1 y CH2 encendidos, en DC, X1 y 1 V por división.' },
  ],
  referencia: [],
  // (2.5: what the file's own list of the practice says is not repeated here)
  noComprobado: [
    'Con la cuadrada de fábrica a 1 Hz no se ha medido la frecuencia real[[: los {generador_1hz} son con «USB Wave»]].',
    'Tonos por encima de 21 veces la fundamental, bases de tiempos distintas de 2 y 20 ms por división y amplitudes distintas de 3,0 V.',
  ],
  fallos: [
    { seVe: 'Registros rechazados por cortos', era: `La base de tiempos era demasiado rápida para la frecuencia: a 2 ms por división un registro dura ${textoSegundos(duracionRegistro(0.002))}.` },
    { seVe: 'La fundamental queda en el borde de la búsqueda', era: 'La frecuencia indicada no es la que reproduce el generador[[ (puesto en «1 Hz», el de fábrica del autor dio {generador_1hz})]].' },
  ],
  componente: () => import('../../componentes/banco24/b/Practica1.svelte'),
};

const p2: PracticaBanco = {
  id: 2,
  etiqueta: 'pracM-2',
  titulo: 'Curva corriente-tensión con el osciloscopio',
  ensena: 'La forma de la curva; el límite de 8 bits',
  resumen:
    'El generador barre de 0 a 3 V con su seno; la corriente es la caída en la resistencia dividida por su valor. La aplicación registra una referencia con los dos canales en el mismo punto y después la pieza, y da un punto por cada nivel de CH1.',
  material: [
    'FNIRSI 2C53T con el enlace USB',
    'Una resistencia de 1 kΩ (mida su valor y anótelo)',
    'La pieza: un diodo (1N4148, 1N4007) o un LED',
    'Placa de pruebas y cables',
  ],
  montaje: [
    'Pinza roja del generador a un extremo de la resistencia; el otro extremo al ánodo de la pieza; el cátodo a la pinza negra.',
    'CH1 en el lado del generador de la resistencia. Para la referencia, CH2 en ese mismo punto; para la medida, CH2 en el ánodo de la pieza.',
    'Generador en su seno de 3,0 V a 100 Hz; los dos canales en DC, X1, 1 V por división; 2 ms por división.',
  ],
  requisitos: [
    { aparato: 'fnirsi-generador', texto: 'Generador en el seno de fábrica (Sine Wave), 100 Hz, 3,0 V.' },
    { aparato: 'fnirsi-osciloscopio', texto: 'Osciloscopio en marcha (RUN), CH1 y CH2 encendidos, en DC, X1 y 1 V por división, 2 ms por división.' },
  ],
  referencia: [],
  // (2.5: what the file's own list of the practice says is not repeated here)
  noComprobado: ['Transistores con este método, salvo como diodos (el autor midió así el BC547B y el BC517).'],
  fallos: [
    { seVe: 'Un diodo «da» a 1 mA una tensión que no puede ser[[ ({fallo_referencia_mezclada} un 1N4148)]]', era: 'La referencia mezclaba dos capturas distintas (ahora se rechaza).' },
    { seVe: 'La curva tiene corriente de más al principio', era: 'La pieza estaba caliente de la mano.' },
  ],
  componente: () => import('../../componentes/banco24/b/Practica2.svelte'),
};

const p3: PracticaBanco = {
  id: 3,
  etiqueta: 'pracM-3',
  titulo: 'Comprobación antes de medir una corriente',
  ensena: 'El amperímetro va en serie',
  resumen:
    'La aplicación solo lee el multímetro y pide cuatro lecturas seguidas: la resistencia que limitará la corriente (con la fuente desconectada), la tensión de la fuente, la tensión después de la resistencia y, solo entonces, la corriente, que compara con tensión entre resistencia. Pasa de un paso a otro con las lecturas; se para en la primera que no cuadra y dice por qué. Ningún paso se da por bueno con el circuito abierto.',
  material: [
    'Brymen BM869s con su cable BU-86X (o el multímetro del FNIRSI)',
    'Una fuente de unos 5 V (el autor usó los 5 V de un Arduino)',
    'Una resistencia de 1 kΩ',
    'Placa de pruebas y cables',
  ],
  montaje: [
    'La resistencia en la placa, con un extremo hacia la fuente y el otro hacia donde irá el amperímetro. La fuente, todavía sin conectar.',
    'Siga los pasos que va dando la aplicación: no hace falta pulsar nada entre uno y otro.',
  ],
  requisitos: [{ aparato: 'brymen', texto: 'El Brymen conectado (o el multímetro del FNIRSI). Al empezar, en ohmios.' }],
  referencia: [],
  noComprobado: [
    'La comprobación con el multímetro del FNIRSI no la ha hecho el autor.',
    'Con un circuito que la haga pararse solo se ha probado con lecturas guionizadas, no con un aparato.',
  ],
  fallos: [{ seVe: 'Un amperímetro marca 258 mA', era: 'Estaba entre la fuente y masa, no en serie (30-nov-2026).' }],
  componente: () => import('../../componentes/banco24/b/Practica3.svelte'),
};

const p4: PracticaBanco = {
  id: 4,
  etiqueta: 'pracM-4',
  titulo: 'Valor eficaz según la forma de onda',
  ensena: 'Verdadero valor eficaz frente a valor medio',
  resumen:
    'La aplicación lee la tabla de 100 muestras que el generador está reproduciendo y calcula de ella el valor eficaz y la media rectificada respecto a las del seno: así se sabe qué debe marcar un voltímetro de alterna con cada forma de onda sin usar el osciloscopio. Después lo compara con lo que leen el Brymen y el multímetro del FNIRSI.',
  material: ['FNIRSI 2C53T con el enlace USB', 'Brymen BM869s con su cable BU-86X', 'Cables con pinzas de cocodrilo'],
  montaje: [
    'Las pinzas del generador a las puntas del Brymen y a las del multímetro del FNIRSI, sin nada más conectado.',
    'Generador a 50 Hz y 3,0 V; los dos multímetros en voltios de alterna.',
    'Para cada forma de onda (seno, cuadrada, diente de sierra al 50 %, media onda, onda completa): elíjala en el generador, vuelva al multímetro y pulse «Leer la tabla y los multímetros».',
  ],
  requisitos: [
    { aparato: 'fnirsi-multimetro', funcion: 'vac', texto: 'Multímetro del FNIRSI en tensión alterna (no en Automático).' },
    { aparato: 'brymen', funcion: 'vac', texto: 'Brymen en voltios de alterna.' },
  ],
  referencia: [],
  noComprobado: [
    'El multímetro del FNIRSI no se leyó en las pinzas sin carga, solo en la placa.',
    'Qué había conectado en la placa del autor.',
    'En qué punto entre 0,947 y 1,009 V empieza el FNIRSI a dar la frecuencia.',
  ],
  fallos: [{ seVe: 'El FNIRSI da 0 Hz con la triangular, la media onda o la onda completa', era: 'No es un fallo: en las medidas del autor, con 0,9473 V o menos sus tramas no llevan frecuencia (2-dic-2026).' }],
  componente: () => import('../../componentes/banco24/b/Practica4.svelte'),
};

export const practicasB: PracticaBanco[] = [p1, p2, p3, p4];
