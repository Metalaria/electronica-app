// Practices 5-10 of appendix M (owner: app24a): what each one is, its material and assembly, and what the app adds as
// not checked. 2.4 (owner, 2-dic 17:29): no figure of the author is written here; the sheet shows his results from
// libro/banco-referencia.json (referencia.ts, ReferenciaAutor.svelte). Spanish of Spain, «usted».
import type { PracticaBanco } from './tipos';

const p5: PracticaBanco = {
  id: 5,
  etiqueta: 'pracM-5',
  titulo: 'Dos multímetros a la vez',
  ensena: 'Comparar instrumentos',
  resumen:
    'La aplicación registra a la vez el multímetro del FNIRSI y el Brymen durante los segundos que usted elija y da, de cada uno, cuántas lecturas hubo, la mínima, la máxima, la primera, la última y la media, y la diferencia entre los dos en porcentaje.',
  material: [
    'FNIRSI 2C53T con el firmware del enlace USB',
    'Brymen BM869s con su cable BU-86X',
    'Una tensión que medir: el pin de 5 V de un Arduino, o el generador del FNIRSI con una resistencia de 1 kΩ',
    'Para comparar corrientes: una resistencia de 1 kΩ y la fuente de 5 V',
    'Cables con pinzas de cocodrilo',
  ],
  montaje: [
    'Tensión: las dos puntas rojas en el mismo punto y las dos negras en la misma masa. Los dos medidores en la misma función (voltios de continua o de alterna).',
    'Corriente: la fuente, la resistencia y los dos medidores en serie, cada uno en su entrada de mA. Ningún amperímetro va entre la fuente y masa.',
    'Conecte los dos medidores a la aplicación y pulse «Registrar».',
  ],
  requisitos: [
    { aparato: 'fnirsi-multimetro', texto: 'Multímetro del FNIRSI en la misma función que el Brymen (no en Automático).' },
    { aparato: 'brymen', texto: 'Brymen en la misma función, sin HOLD, REL, MAX ni MIN.' },
  ],
  noComprobado: ['Esta aplicación pide al Brymen unas tres lecturas por segundo; las cifras de ritmo del autor son de su propia herramienta.'],
  fallos: [{ seVe: 'Un amperímetro marca una corriente enorme', era: 'Estaba entre la fuente y masa, no en serie (le pasó al autor el 30-nov-2026).' }],
  componente: () => import('../../componentes/banco24/Practica5.svelte'),
};

const p6: PracticaBanco = {
  id: 6,
  etiqueta: 'pracM-6',
  titulo: 'Lo que da de verdad el generador',
  ensena: 'Resistencia de salida; no fiarse de la etiqueta',
  resumen:
    'La aplicación escribe tablas planas en el generador y lee su salida con el Brymen: primero la recta que une la cuenta de la tabla con la tensión, y después la resistencia de salida, comparando la salida sin carga y con una resistencia conocida.',
  material: [
    'FNIRSI 2C53T con el enlace USB y la entrada «USB Wave» en el generador (parche 6)',
    'Brymen BM869s con su cable BU-86X',
    'Una resistencia de 1 kΩ (mida su valor con el Brymen y anótelo)',
    'Cables con pinzas de cocodrilo',
  ],
  montaje: [
    'Pinzas del generador a las puntas del Brymen (roja con roja, negra con negra). Puede colgar también las puntas del multímetro del FNIRSI de las mismas pinzas.',
    'Generador del FNIRSI en «USB Wave», amplitud 3,0 V; el aparato en su multímetro, en tensión continua.',
    'Para la resistencia de salida, la aplicación le pedirá que ponga la resistencia de 1 kΩ entre las dos pinzas, con el Brymen todavía en ellas.',
  ],
  requisitos: [
    { aparato: 'fnirsi-generador', funcion: 'usb-wave', texto: 'Generador en «USB Wave», 3,0 V.' },
    { aparato: 'fnirsi-multimetro', funcion: 'vdc', texto: 'Multímetro del FNIRSI en tensión continua (el barrido lo exige aunque sus puntas no se usen).' },
    { aparato: 'brymen', funcion: 'vdc', texto: 'Brymen en voltios de continua.' },
  ],
  noComprobado: [
    'El método de esta aplicación para la resistencia de salida (sin carga y con una resistencia conocida) no lo ha ejecutado el autor: el resultado que dé es suyo, no una referencia.',
  ],
  componente: () => import('../../componentes/banco24/Practica6.svelte'),
};

const p7: PracticaBanco = {
  id: 7,
  etiqueta: 'pracM-7',
  titulo: 'Escalera de tensiones con un Arduino',
  ensena: 'Comparar en toda una escala',
  resumen:
    'Un Arduino da 17 tensiones de 0 a su alimentación, subiendo y bajando, 8 s cada una. La aplicación registra los dos multímetros a la vez y encuentra los escalones: los niveles en que la lectura del FNIRSI se queda 4 s o más. En cada uno deja fuera los 2 primeros segundos y el último segundo y medio, y da la media de cada medidor y la diferencia.',
  material: [
    'Un Arduino Mega 2560 (cualquiera con una salida PWM en el pin 5 sirve para el montaje; el del autor es un Mega)',
    'Una resistencia de 1 kΩ y un condensador electrolítico de 100 µF',
    'Placa de pruebas y cables',
    'FNIRSI 2C53T con el enlace USB y Brymen BM869s con su cable BU-86X',
  ],
  montaje: [
    'Pin 5 del Arduino a un extremo de la resistencia de 1 kΩ; el otro extremo es la salida.',
    'Condensador de 100 µF de la salida a masa, con el negativo a masa. Masa al pin GND del Arduino.',
    'Los dos multímetros entre la salida y masa, en voltios de continua. Ningún medidor va en corriente.',
  ],
  requisitos: [
    { aparato: 'arduino', texto: 'Arduino con el programa de la escalera cargado (17 niveles, 8 s cada uno, subiendo y bajando, y 20 s a cero).' },
    { aparato: 'fnirsi-multimetro', funcion: 'vdc', texto: 'Multímetro del FNIRSI en tensión continua.' },
    { aparato: 'brymen', funcion: 'vdc', texto: 'Brymen en voltios de continua.' },
  ],
  noComprobado: [
    'El programa de Arduino que muestra esta página está escrito para la aplicación; no es el del autor (que está en su repositorio, con licencia GPL) y no se ha compilado ni cargado en una placa.',
  ],
  componente: () => import('../../componentes/banco24/Practica7.svelte'),
};

const p8: PracticaBanco = {
  id: 8,
  etiqueta: 'pracM-8',
  titulo: 'El generador como fuente programable',
  ensena: 'Barridos; ancho de banda frente a factor de cresta',
  resumen:
    'La aplicación guarda una tabla en el generador, registra unos segundos los dos multímetros y guarda la siguiente, sin que nadie toque nada. Cinco barridos: niveles de continua, el cambio de escala del FNIRSI, la amplitud de un seno, pulsos de un mismo valor eficaz y tonos de 1 a 10 periodos. Con los tonos calcula lo que deberían perder los pulsos y lo compara con lo medido.',
  material: [
    'FNIRSI 2C53T con el enlace USB y la entrada «USB Wave» en el generador (parche 6)',
    'Brymen BM869s con su cable BU-86X',
    'Cables con pinzas de cocodrilo (no hace falta placa)',
  ],
  montaje: [
    'Cada pinza del generador en la punta de un solo medidor (la del FNIRSI) y la del otro colgada de ella con un cable de cocodrilo: así lo hizo el autor en los barridos que salieron limpios.',
    'Generador en «USB Wave», 3,0 V, 50 Hz (los tonos de 1 a 10 kHz: 1 kHz).',
    'El FNIRSI en su multímetro: tensión continua para los barridos de continua y de escala, tensión alterna para los demás. El Brymen en la misma.',
  ],
  requisitos: [
    { aparato: 'fnirsi-generador', funcion: 'usb-wave', texto: 'Generador en «USB Wave», 3,0 V; 50 Hz (1 kHz para los tonos de 1 a 10 kHz).' },
    { aparato: 'fnirsi-multimetro', texto: 'Multímetro del FNIRSI en tensión continua o alterna según el barrido (no en Automático).' },
    { aparato: 'brymen', texto: 'Brymen en la misma función que el FNIRSI.' },
  ],
  noComprobado: [
    'Lo que la aplicación deja de cada paso (los segundos del principio y del final que descarta) es su propia elección; el autor lo describe para su herramienta.',
  ],
  fallos: [
    { seVe: 'En continua, el FNIRSI da lecturas sueltas hacia cero y el Brymen, en el mismo punto, no', era: 'Una punta del FNIRSI pierde el contacto a ratos. La aplicación marca ese paso y lo deja fuera.' },
    { seVe: 'En alterna, el FNIRSI sube y muestra «50 Hz» con una señal pequeña, y el Brymen no', era: 'Lo mismo: con la punta al aire recoge la red.' },
    { seVe: 'El Brymen lee bajo en el paso más pequeño de alterna con pasos cortos', era: 'Aún no había llegado a su lectura: el barrido de amplitud de la aplicación da 20 s por paso, como el del autor que salió bien.' },
  ],
  componente: () => import('../../componentes/banco24/Practica8.svelte'),
};

const p9: PracticaBanco = {
  id: 9,
  etiqueta: 'pracM-9',
  titulo: 'Resistencia de entrada de un voltímetro',
  ensena: 'Efecto de carga; captación de red',
  resumen:
    'Dos maneras de medir cuánto carga un voltímetro lo que mide, con los dos medidores y nada más: a) el Brymen en ohmios mide la entrada del FNIRSI; b) los dos en serie se reparten una tensión conocida del generador, y lo que marca cada uno dice la relación entre sus entradas.',
  material: ['Los dos multímetros con sus puntas', 'Dos cables con pinzas de cocodrilo', 'Para b): el generador del FNIRSI en «USB Wave»'],
  montaje: [
    'a) Puntas rojas unidas entre sí y negras unidas entre sí. El FNIRSI en tensión alterna; el Brymen en ohmios.',
    'b) Pinza roja del generador a la punta roja del FNIRSI; su punta negra a la roja del Brymen; la negra del Brymen a la pinza negra. Los dos en voltios de continua.',
  ],
  requisitos: [
    { aparato: 'fnirsi-multimetro', texto: 'a) FNIRSI en tensión alterna; b) en tensión continua.' },
    { aparato: 'brymen', texto: 'a) Brymen en ohmios; b) en voltios de continua.' },
    { aparato: 'fnirsi-generador', funcion: 'usb-wave', texto: 'b) Generador en «USB Wave», 3,0 V.' },
  ],
  noComprobado: [],
  fallos: [
    { seVe: 'Los dos medidores en serie no se quedan quietos', era: 'El punto entre dos entradas de alta impedancia recoge la red.' },
    { seVe: 'Un medidor en ohmios marca fuera de escala y el otro 0 V', era: 'Puede ser el resultado o que no estén unidos: no se distingue.' },
  ],
  componente: () => import('../../componentes/banco24/Practica9.svelte'),
};

const p10: PracticaBanco = {
  id: 10,
  etiqueta: 'pracM-10',
  titulo: 'La ley de una unión',
  ensena: 'Factor de idealidad; temperatura',
  resumen:
    'El generador recorre cien tensiones continuas a través de una resistencia de 1 kΩ y la pieza; el Brymen mide la tensión en la pieza con la resolución de su escala de 5 V. La aplicación calcula la corriente de cada nivel con la recta del generador, su resistencia de salida y la entrada del Brymen (las de su perfil o, si no, las del autor y del manual), y ajusta V = a·ln I + b + r·I desde 20 µA: da los mV por década, n a 25 °C, la corriente de saturación, la resistencia en serie y lo que deja el ajuste.',
  material: [
    'FNIRSI 2C53T con el enlace USB y la entrada «USB Wave» en el generador (parche 6)',
    'Brymen BM869s con su cable BU-86X',
    'Una resistencia de 1 kΩ (mida su valor con el Brymen y escríbalo en la práctica)',
    'La pieza: un diodo (1N4148), un LED, o un transistor conectado como diodo (BD139, BC547B: base unida a colector)',
    'Placa de pruebas y cables',
  ],
  montaje: [
    'Pinza roja del generador a un extremo de la resistencia; el otro extremo al ánodo; el cátodo a la pinza negra.',
    'Transistor como diodo: base unida a colector, y de ahí al emisor (NPN: colector y base hacia la resistencia, emisor a la pinza negra).',
    'El Brymen entre ánodo y cátodo, en voltios de continua. El multímetro del FNIRSI en tensión continua (el barrido lo exige) con sus puntas al aire.',
    'Coloque la pieza y déjela tres minutos sin tocar antes de empezar: la mano la calienta (el autor lo vio en sus datos).',
  ],
  requisitos: [
    { aparato: 'fnirsi-generador', funcion: 'usb-wave', texto: 'Generador en «USB Wave», 3,0 V.' },
    { aparato: 'fnirsi-multimetro', funcion: 'vdc', texto: 'Multímetro del FNIRSI en tensión continua, puntas al aire.' },
    { aparato: 'brymen', funcion: 'vdc', texto: 'Brymen en voltios de continua, en la pieza.' },
  ],
  noComprobado: [],
  fallos: [
    { seVe: 'La curva tiene corriente de más a las corrientes más bajas', era: 'La pieza estaba caliente: el barrido del autor empezó justo después de mover un puente a su lado.' },
    { seVe: 'En pasos de pocos milivoltios el Brymen no salta a su lectura', era: 'Se acerca a ella poco a poco: por eso se usan las tres últimas lecturas de cada paso.' },
    { seVe: 'Al coger el transistor, el Brymen salta a la tensión del generador', era: 'Una pata se salió de su agujero.' },
    { seVe: 'Un BD139 colocado como decían las instrucciones no conduce', era: 'Girado media vuelta, sí: compruebe el patillaje de su encapsulado.' },
    { seVe: 'Un diodo «da» una tensión muy alta a 1 mA con el osciloscopio', era: 'La referencia mezclaba dos capturas distintas.' },
  ],
  componente: () => import('../../componentes/banco24/Practica10.svelte'),
};

export const practicasA: PracticaBanco[] = [p5, p6, p7, p8, p9, p10];
