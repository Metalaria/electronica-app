// The real FNIRSI 2C53T: what its own firmware keeps in memory and the link's two measuring streams do not carry.
// A link with the status stream (protocolo.ts, event 0xB0) sends these blocks by itself; from one without it the
// connection reads them on request (order 0x02), each as it is at one instant, a few times a second. Nothing is
// written in the instrument.
//
// Addresses and layouts are those of FNIRSI's firmware V1.2.0, the only one the link exists for, found on a real
// unit on 2026-11-24 by reading its memory with one setting changed between two readings and a photograph of its
// screen next to each (github.com/Metalaria/fnirsi-2c53t-link, docs/stock_v120_notes.md):
//
//   signal generator, 10 bytes at 0x20000F50
//     [1]     waveform: its place in the instrument's menu, 0 to 12
//     [4…7]   frequency in Hz
//     [8]     duty cycle in %
//     [9]     amplitude in tenths of a volt
//     ([0] goes between 0 and 1 while the generator screen is operated; not understood, not used)
//     4.1 (owner's note of 11-dic-2026, §2.1): [0] is the output: 1 on, 0 off («byte 0 del bloque 1 del flujo de
//     estado»; the link's logs of that day read it 0 after a start with the output off and 1 once it was turned on).
//     salidaGenerador reads it; decodificarGenerador leaves it out, as before.
//
//   oscilloscope, FNIRSI's own measurements of CH1 as its screen shows them, 12 words at 0x20000208
//     [0] frequency in Hz, [1] period in ns, [2] and [3] positive and negative duty in 0.01 %, [4] and [5]
//     positive and negative pulse width in ns, [6] Vmax, [7] Vmin and [8] Vpp in µV, signed
//     Checked against two photographs of the stopped screen (40.23KHz 64.51% 114.0mV; 50.18KHz 50.50% 220.0mV).
//     2.2 (owner, 26-11, on his unit): [3] is the negative duty ([2] + [3] = 10000 or 9999, e.g. 5040 + 4960), and
//     [9], [10], [11] are what the screen shows after Amp, Vrms and Avg, signed µV like [6…8]. With the probe at X10
//     all of them already include the factor (X1: 316000, 208000, 148000; X10: 3040000, 2108800, 1490400): the
//     application never multiplies them.
//     While the oscilloscope runs they are a running average; stopped, those of the frozen acquisition. All zeros
//     outside the oscilloscope. CH2's follow CH1's but were only seen with the channel off: not read here.
//
//   oscilloscope state, 56 bytes at 0x200000F8 (the same block that heads every record): [46] is 1 while it
//     runs and 0 once stopped (RUN/STOP). A stopped oscilloscope sends no records, so this is the only way to tell
//     it from one that sends nothing for another reason.
//     2.2 (owner, 26-11, on his unit): [20] the channels on (bit 0 CH1, bit 1 CH2; the record header's [20] is the
//     same byte at the time of its acquisition) and [47] the step of the AUTO key's sequence (0: none; while it is
//     not 0 the settings are the instrument's own trials). The rest of the block's bytes: osciloscopio.ts.

export const DIR_GENERADOR = 0x20000f50;
export const LARGO_GENERADOR = 10;
export const DIR_ESTADO_OSCILOSCOPIO = 0x200000f8;
export const LARGO_ESTADO_OSCILOSCOPIO = 56;
export const DIR_MEDIDAS_CH1 = 0x20000208;
export const LARGO_MEDIDAS = 48;

/**
 * The waveforms whose place in the menu is established, with the instrument's own label. 1 to 12 were read on
 * the unit one by one on 2026-11-25: each entry selected on the generator's screen, its label typed as the screen
 * showed it and the index read from the instrument's memory. The Spanish names of 7 to 12 are a reading of those
 * labels ("Index" being the instrument's word for an exponential); their shapes were not looked at on the
 * oscilloscope. The labels are spelled as the firmware's own table of names has them (thirteen per language, in
 * this order). Index 0, one step before Square Wave in the menu, is the first of that table, «Sine Wave»; the
 * firmware builds it from a table of samples that is a sine.
 */
const FORMAS: Record<number, { nombre: string; rotulo: string }> = {
  0: { nombre: 'Senoidal', rotulo: 'Sine Wave' },
  1: { nombre: 'Cuadrada', rotulo: 'Square Wave' },
  2: { nombre: 'Diente de sierra', rotulo: 'Sawtooth wave' },
  3: { nombre: 'Media onda', rotulo: 'Half-wave' },
  4: { nombre: 'Onda completa', rotulo: 'Full Wave' },
  5: { nombre: 'Escalera', rotulo: 'Step Wave' },
  6: { nombre: 'Escalera inversa', rotulo: 'Reverse Step Wave' },
  7: { nombre: 'Exponencial creciente', rotulo: 'Index Up' },
  8: { nombre: 'Exponencial decreciente', rotulo: 'Index Decrease' },
  9: { nombre: 'Continua', rotulo: 'Direct current' },
  10: { nombre: 'Multitono', rotulo: 'Multi-audio' },
  11: { nombre: 'Pulso sinc', rotulo: 'Sink Pulse' },
  12: { nombre: 'Lorentziana', rotulo: 'Lorentz waves' },
};
/**
 * The last index that can be a waveform: the firmware's own list ends at 12, and a link from patch 5 on may add up
 * to eight entries after it (github.com/Metalaria/fnirsi-2c53t-link, `--menu-wave`). Those have no name here: the
 * card gives their place in the menu.
 * 2.1.1 (owner, 26-11): the link's identification has base English labels for them, and whoever builds the image
 * may give each one a name of its own per language on the instrument's screen, so a label would not match what the
 * screen shows. The app named them by their place only (2.2: see NOMBRES_ANADIDAS), and never reads the instrument's table of names (the
 * identification's bytes 48 to 51 point there and are not read), and says which one plays what is sent from here
 * (the identification's `entradaUsb`).
 */
const PRIMERA_ANADIDA = 13;
const ULTIMA_FORMA = 12 + 8;
/**
 * 2.2 (owner, 27-11): the Spanish names the owner's unit shows for the entries its link image adds (13 to 17),
 * checked byte by byte against the image installed on it. Another image may add other entries: an index without a
 * name here keeps being named by its place.
 */
const NOMBRES_ANADIDAS: Record<number, string> = {
  13: 'Triangular 25/75',
  14: 'Campana de Gauss',
  15: 'Ráfaga de 10 ciclos',
  16: 'Portadora modulada (AM)',
  17: 'Onda USB',
};

/**
 * A waveform of the instrument's menu as the card names it: «Cuadrada (Square Wave)»; an entry the link added, by
 * its place: «la entrada n.º 14 de su menú, añadida por el enlace». `entradaUsb`: the index of the added entry that
 * plays the waveform sent from here (0: none). `entradasMenu`: how many entries the link's identification says it
 * added (undefined: not known).
 */
export function nombreForma(forma: number, entradaUsb = 0, entradasMenu?: number): string {
  const f = FORMAS[forma];
  if (f) return `${f.nombre} (${f.rotulo})`;
  // (2.2: with the identification read, only as many added entries as it says exist, its payload's byte 37:
  // protocolo.ts `entradasMenu`; without it, up to eight as before)
  const ultima = entradasMenu === undefined ? ULTIMA_FORMA : Math.min(ULTIMA_FORMA, PRIMERA_ANADIDA - 1 + entradasMenu);
  if (forma >= PRIMERA_ANADIDA && forma <= ultima) {
    const usb = forma === entradaUsb ? ', la que reproduce la onda que se le envía' : '';
    const nombre = NOMBRES_ANADIDAS[forma];
    if (nombre) return `${nombre} (entrada n.º ${forma + 1} de su menú, añadida por el enlace${usb})`;
    return `la entrada n.º ${forma + 1} de su menú, añadida por el enlace${usb ? ` (${usb.slice(2)})` : ''}`;
  }
  return `la forma n.º ${forma + 1} de su menú`;
}

export interface AjustesGenerador {
  /** Place of the waveform in the instrument's menu (0 to 12; 13 to 20 for the entries a link added). */
  forma: number;
  /** Its name in Spanish and the instrument's own label (null for an index the table of names does not hold: 13 to 20). */
  nombre: string | null;
  rotulo: string | null;
  /** Hz. */
  frecuencia: number;
  /** Duty cycle, %. */
  ciclo: number;
  /** Amplitude as the instrument's screen gives it, V. */
  amplitud: number;
}

/** 4.1: the generator's output from its ten bytes ([0]: 1 on, 0 off); null for any other value or a short block. */
export function salidaGenerador(b: ArrayLike<number>): boolean | null {
  if (b.length < LARGO_GENERADOR) return null;
  return b[0] === 1 ? true : b[0] === 0 ? false : null;
}

/** The generator's settings from its ten bytes; null when they cannot be settings (another firmware, a bad read). */
export function decodificarGenerador(b: ArrayLike<number>): AjustesGenerador | null {
  if (b.length < LARGO_GENERADOR) return null;
  const forma = b[1] ?? 0xff;
  const ciclo = b[8] ?? 0xff;
  const frecuencia = ((b[4] ?? 0) | ((b[5] ?? 0) << 8) | ((b[6] ?? 0) << 16) | ((b[7] ?? 0) << 24)) >>> 0;
  if (forma > ULTIMA_FORMA || ciclo > 100 || frecuencia === 0) return null;
  const f = FORMAS[forma];
  return { forma, nombre: f?.nombre ?? null, rotulo: f?.rotulo ?? null, frecuencia, ciclo, amplitud: (b[9] ?? 0) / 10 };
}

export interface MedidasOsciloscopio {
  /** Hz. */
  frecuencia: number;
  /** s. */
  periodo: number;
  /** Positive duty cycle, %. */
  ciclo: number;
  /** 2.2: negative duty cycle, % (shown after «Ciclo-:», as the instrument's screen). */
  cicloNegativo: number;
  /** Positive and negative pulse widths, s. */
  anchoPositivo: number;
  anchoNegativo: number;
  /** V, as the instrument's screen gives them. */
  vmax: number;
  vmin: number;
  vpp: number;
  /** 2.2: V, what the screen shows after Amp, Vrms and Avg (the probe's factor already in, as in the three above). */
  amplitud: number;
  valorEficaz: number;
  media: number;
}

/** FNIRSI's own measurements of a channel from its twelve words; null when it has none (all zeros). */
export function decodificarMedidas(b: ArrayLike<number>): MedidasOsciloscopio | null {
  if (b.length < LARGO_MEDIDAS) return null;
  const v = new DataView(Uint8Array.from({ length: LARGO_MEDIDAS }, (_, k) => b[k] ?? 0).buffer);
  const u = (i: number) => v.getUint32(4 * i, true);
  const s = (i: number) => v.getInt32(4 * i, true);
  if (Array.from({ length: 12 }, (_, i) => u(i)).every((x) => x === 0)) return null;
  return {
    frecuencia: u(0),
    periodo: u(1) * 1e-9,
    ciclo: u(2) / 100,
    cicloNegativo: u(3) / 100,
    anchoPositivo: u(4) * 1e-9,
    anchoNegativo: u(5) * 1e-9,
    vmax: s(6) * 1e-6,
    vmin: s(7) * 1e-6,
    vpp: s(8) * 1e-6,
    amplitud: s(9) * 1e-6,
    valorEficaz: s(10) * 1e-6,
    media: s(11) * 1e-6,
  };
}

/** Whether the oscilloscope runs, from its 56 state bytes: true RUN, false STOP, null when the byte is neither. */
export function osciloscopioEnMarcha(estado: ArrayLike<number>): boolean | null {
  const x = estado[46];
  return x === 1 ? true : x === 0 ? false : null;
}

/** 2.2: what decides whether the instrument's own measurements are shown, from the oscilloscope's state bytes. */
export interface EstadoMedidas {
  /** CH1 and CH2 on ([20], bits 0 and 1). */
  canales: [boolean, boolean];
  /** The AUTO key's sequence is under way ([47] not 0): the settings, and so the measurements, are its trials. */
  ajustando: boolean;
}

/** The state bytes' channels on and AUTO step; null when there are not enough bytes. */
export function leerEstadoMedidas(estado: ArrayLike<number>): EstadoMedidas | null {
  if (estado.length <= 47) return null;
  const m = estado[20] ?? 0;
  return { canales: [(m & 1) !== 0, (m & 2) !== 0], ajustando: (estado[47] ?? 0) !== 0 };
}
