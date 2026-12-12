// 3.0 (owner, 3-dic-2026, point 1: «instrumento virtual del banco»): the types of the measurement recipes shared by
// the app (app30a owns them; app30b builds on them) and the book (libro30 writes the file). The contract is
// scratchpad/encargo30/CONTRATO_RECETAS.md («epa-figuras-medidas-1»); this file is its TypeScript form and the
// executor's public shapes. Pure types and a few constants: runs in Node.
//
// Where the recipes live: the book's Fuentes/datos/figuras-medidas.json, copied by contenido/figuras_medidas.py to
// web/public/libro/figuras-medidas.json (lib/banco30/figuras.ts reads and checks it).

import type { LecturaReal } from '../brymen-real/protocolo.ts';
import type { LecturaFnirsi } from '../fnirsi-real/multimetro.ts';
import type { Traza } from '../fnirsi-real/osciloscopio.ts';
import type { AjustesGenerador } from '../fnirsi-real/estado.ts';
import type { FrecuenciaFijada, ModoFnirsi } from '../fnirsi-real/protocolo.ts';
import type { EnlaceTeclas } from '../fnirsi-real/ordenes-tecla.ts';

export const FORMATO_FIGURAS = 'epa-figuras-medidas-1';

// ------------------------------------------------------------------ the file

export type Instrumento = 'fnirsi' | 'brymen';
/** 3.0 (CONTRATO, change 5): «categorias» — x is the index (from 0) of `categorias` (M.3's five waveforms). */
export type EscalaEje = 'log' | 'lineal' | 'categorias';

export interface EjeFigura {
  magnitud: string;
  unidad: string;
  escala: EscalaEje;
  categorias?: string[];
}

/** One series of the author's data (the values the book prints). */
export interface SerieAutor {
  id: string;
  nombre: string;
  puntos: [number, number][];
}

/** One figure or table of the book that holds measured data, and its recipe. */
export interface FiguraMedida {
  /** The Typst label of the figure or table («<fig-M.tonos>»). */
  etiqueta: string;
  titulo: string;
  seccion: string;
  /** The practice it belongs to («pracM-6»), or null. */
  practica: string | null;
  /** When the author measured it (ISO date) and where the data come from. */
  fecha: string;
  fuente: string;
  ejes: { x: EjeFigura; y: EjeFigura };
  series: SerieAutor[];
  /** Instruments without which the recipe makes no sense. */
  requiere: { fnirsi: boolean; brymen: boolean };
  /** null: the figure cannot be measured again (`sin_receta` says why). */
  receta: Paso[] | null;
  sin_receta?: string;
}

export interface FicheroFiguras {
  formato: typeof FORMATO_FIGURAS;
  figuras: Record<string, FiguraMedida>;
}

// ------------------------------------------------------------------ the steps

export type ModoPedido = 'generador' | 'multimetro' | 'osciloscopio';
export type FuncionBrymen = 'V AC' | 'V DC' | 'Hz' | 'Ω' | 'F' | 'A AC' | 'A DC' | '°C';
/** The tables the app writes with order 0x04: «seno», «cuadrada», «triangular», or the id of a shape of lib/fnirsi-real/ondas.ts. */
export type TablaOnda = string;
/**
 * What `medir` takes. Brymen: the functions above. FNIRSI multimeter: «V DC», «V AC», «Hz» (the frequency its AC
 * frames carry), «Ω», «A DC», «A AC». FNIRSI oscilloscope (CH1 unless `canal`): «Vpp», «Vmax», «Vmin», «Vrms» (the AC rms,
 * about the mean, over the whole periods of the record), «Vfund» (4.0, app40f: the rms of the fundamental at the
 * generator's frequency, by the least-squares sine fit of practice M.1), «Hz» (from its rising crossings).
 */
export type Magnitud = string;

export interface PasoManual {
  accion: 'manual';
  /** What the user does, «usted». */
  texto: string;
  /**
   * 3.0 extension (CONTRATO, change 1): the user also types a value he read, which goes to series `a` as a manual
   * reading (the app made this step from a `medir` of an instrument the bench does not use).
   */
  anotar?: { a: string; magnitud: Magnitud };
}
export interface PasoModo {
  accion: 'modo';
  instrumento: 'fnirsi';
  modo: ModoPedido;
}
export interface PasoBrymen {
  accion: 'brymen';
  funcion: FuncionBrymen;
}
export interface PasoGenerador {
  accion: 'generador';
  frecuencia_hz: number;
}
/**
 * 3.0 (CONTRATO, change 5, libro30's request): tables with a parameter, built as 2.4's sweeps build them
 * (lib/banco24/generador.ts): «plana» at `voltios` by the generator's line (the bench profile's, else the author's),
 * «seno» at a `parte` of the full scale or of `periodos` periods in the table, «pulso» of `ancho` samples whose height
 * keeps the RMS of tablasCresta. Inside a sweep over that parameter the sweep fills it.
 */
export interface PasoOnda {
  accion: 'onda';
  tabla: TablaOnda;
  voltios?: number;
  /** Change 7: a flat table of this many stored counts (20..4094, as tablasContinuaCuentas; no line needed). */
  cuenta?: number;
  parte?: number;
  ancho?: number;
  periodos?: number;
}
export interface PasoEsperar {
  accion: 'esperar';
  s: number;
}
export interface PasoMedir {
  accion: 'medir';
  /**
   * 3.0 (CONTRATO, change 2): «cualquiera» — whichever the bench has; with both, the Brymen (the reference) unless the
   * user chooses the FNIRSI for this measurement. The plan always resolves it to one instrument.
   */
  instrumento: Instrumento | 'cualquiera';
  magnitud: Magnitud;
  /** «y», «x» or a series id. */
  a: string;
  /** Stable readings to take (the median and the spread are kept). */
  lecturas: number;
  /** FNIRSI oscilloscope only: 1 (default) or 2. */
  canal?: 1 | 2;
  /**
   * 4.0 (app40g, point I4): FNIRSI oscilloscope only — the input coupling the trace must have been taken with (the
   * learner sets it by hand; the app cannot). A trace with the other coupling is refused («Ponga CH1 en acoplamiento
   * AC»), read from the record's settings (fnirsi-real/osciloscopio.ts AjustesCanal.acoplamiento, 'CA'/'CC'). Absent:
   * any coupling.
   */
  acoplamiento?: 'AC' | 'DC';
}
/** What a sweep goes through: the generator's frequency, or a parameter of the inner «onda» steps (change 5). */
export type VariableBarrido = 'frecuencia_hz' | 'voltios' | 'cuenta' | 'parte' | 'ancho' | 'periodos' | 'tabla';

export interface PasoBarrer {
  accion: 'barrer';
  variable: VariableBarrido;
  /** Numbers; names of tables for «tabla». */
  valores?: (number | string)[];
  desde?: number;
  hasta?: number;
  puntos?: number;
  escala?: EscalaEje;
  pasos: Paso[];
}
export interface PasoCalcular {
  accion: 'calcular';
  /** Change 7: «cociente_pct» = 100·a/b in % (100: equal). */
  que: 'cociente' | 'cociente_pct' | 'diferencia_pct' | 'db';
  de: [string, string];
  a: string;
}

export type Paso = PasoManual | PasoModo | PasoBrymen | PasoGenerador | PasoOnda | PasoEsperar | PasoMedir | PasoBarrer | PasoCalcular;
export type Accion = Paso['accion'];

// ------------------------------------------------------------------ the instruments chosen for the bench

/** Which instruments the bench uses (lib/banco30/eleccion.ts; the user chooses it on «Banco» and in the first run). */
export interface EleccionInstrumentos {
  fnirsi: boolean;
  brymen: boolean;
}

// ------------------------------------------------------------------ what the executor reads of the bench

/** The FNIRSI as the executor needs it (lib/banco30/backend-real.ts from fnirsiReal; backend-simulado.ts in tests). */
export interface EstadoFnirsiBanco {
  conectado: boolean;
  /** The mode the app follows (2.5: the mode byte with the link held; the identification after a reconnection). */
  modo: ModoFnirsi;
  modoNumero: number | null;
  mantiene: boolean;
  parche: number | null;
  protocolo: number | null;
  /** Order 0x05 (patch 7), order 0x04 (patch 4), the menu entry that plays what is sent (0: none). */
  frecuenciaUsb: boolean;
  ondasAMedida: boolean;
  entradaUsb: number;
  /** The multimeter's fresh reading and when it arrived (ms, the backend's clock). */
  lectura: LecturaFnirsi | null;
  horaLectura: number;
  /** The fresh traces of CH1 and CH2 and when the last arrived. */
  trazas: [Traza | null, Traza | null];
  horaTraza: number;
  /** The generator's settings from the status stream (patch 3), or null when not known. */
  generador: AjustesGenerador | null;
  /** The last frequency set with order 0x05 in this connection, or null. */
  frecuenciaFijada: FrecuenciaFijada | null;
  /** 3.1: the link's image has the key orders (capabilities bit 7; patch 9 built with `--key-orders`). */
  ordenesTecla: boolean;
  /**
   * 4.1 (owner's note of 11-dic-2026): the image counts the keyboard's keys and can lock it (INFO [52] bit 0), its
   * generator's output starts off at power-on (bit 1), the generator's output from the status stream (byte 0 of its
   * block; null: not known) and the oscilloscope's display read as X-Y (true), Y-T (false) or not read (null).
   * Optional: a backend that does not say them is taken as an image without them.
   */
  vigilanciaTeclas?: boolean;
  apagadoAlArrancar?: boolean;
  salidaGenerador?: boolean | null;
  pantallaXY?: boolean | null;
}

export interface EstadoBrymenBanco {
  conectado: boolean;
  /** The fresh reading and when its packet arrived. */
  lectura: LecturaReal | null;
  hora: number;
}

/** Who measured: the link's and the cable's own names and the FNIRSI link's patch and protocol (no serial numbers exist). */
export interface IdentidadBanco {
  fnirsi: { nombre: string; parche: number | null; protocolo: number | null } | null;
  brymen: { nombre: string } | null;
  /** The simulated bench of the tests: nothing it gives is a measurement. */
  simulado: boolean;
}

/** What the executor runs against. */
export interface BackendBanco {
  fnirsi(): EstadoFnirsiBanco | null;
  brymen(): EstadoBrymenBanco | null;
  identidad(): IdentidadBanco;
  /** Order 0x05; throws a sentence when it cannot. */
  fijarFrecuencia(hz: number): Promise<FrecuenciaFijada>;
  /**
   * Order 0x04 (and its read-back inside the table); `sonando` false: the «USB Wave» entry is not the one selected;
   * `amplitud`: the generator's amplitude the link scaled by (V).
   */
  enviarOnda(muestras: number[]): Promise<{ sonando: boolean; amplitud: number }>;
  /** The generator's line (output volts per stored count) and whose it is, for «plana»; null: neither the profile nor the author's file has it. */
  recta(): { pendiente: number; desplazamiento: number; de: string } | null;
  ahora(): number;
  esperar(ms: number): Promise<void>;
  /**
   * Optional: told what the executor is waiting for the user to do on an instrument (the simulated bench of the tests
   * does it by itself; the real one does nothing: the page shows the request).
   */
  pedir?(p: { instrumento: 'fnirsi'; modo: ModoPedido } | { instrumento: 'brymen'; funcion: FuncionBrymen }): void;
  /**
   * 3.1 (optional): the FNIRSI's key orders as a link for lib/fnirsi-real/ordenes-tecla.ts; null when the bench's FNIRSI
   * has none (no bit 7, not connected). Whether the user lets the app press keys is the executor's option. 4.1: its
   * `consultar` (the counters) and `bloquear` (the keyboard's lock) when the image has them.
   */
  teclas?(): EnlaceTeclas | null;
}

/** What the executor asks of the user (the page answers; the tests answer by themselves). */
export interface InterfazUsuario {
  /** A manual step: resolves when the user presses «Hecho» (with the value typed when `anotar`). */
  manual(p: { texto: string; anotar?: { a: string; magnitud: Magnitud; unidad: string } }): Promise<{ valor?: number }>;
}

// ------------------------------------------------------------------ the plan and the results

/**
 * A step as it will run with the chosen instruments (lib/banco30/plan.ts): the recipe's own step, or the manual step
 * the app made of it (`manual`: what the user is asked; with `anotar` he also types the value he read), or a step left
 * out (`omitido`: why). A sweep carries its inner steps planned the same way.
 */
export interface PasoPlan {
  paso: Paso;
  /** The app put this step in place of the recipe's own (the FNIRSI's multimeter for the Brymen…): why, in words. */
  sustituye?: string;
  manual?: { texto: string; anotar?: { a: string; magnitud: Magnitud } };
  omitido?: string;
  interiores?: PasoPlan[];
}

export interface PlanReceta {
  /** False: «no se puede con este banco» (`motivo` says why). */
  realizable: boolean;
  motivo: string;
  pasos: PasoPlan[];
  /** One line per step the app changed (made manual or left out), in words. */
  cambios: string[];
  /** Steps the executor will go through (a sweep counts each value). */
  total: number;
}

/**
 * A measurement whose instrument the user may choose (both instruments in the bench and a quantity both meters take):
 * `clave` is its place in the recipe («4», or «2.3» for the third step inside the sweep that is step 2).
 */
export interface MedidaElegible {
  clave: string;
  magnitud: Magnitud;
  a: string;
  /** What the recipe says, resolved (the Brymen for «cualquiera»). */
  recomendado: Instrumento;
  posibles: Instrumento[];
}

/** Where the x of a point comes from. */
export type OrigenX = 'real' | 'pedida' | 'medida' | 'indice' | 'variable';

export interface PuntoSerie {
  /** The sweep's index (0, 1, …; 0 outside a sweep). */
  i: number;
  x: number;
  origenX: OrigenX;
  /** Median of the readings kept, and their spread (max − min), in `unidad`; null: no usable reading. */
  mediana: number | null;
  dispersion: number | null;
  n: number;
  lecturas: number[];
  /** The N readings kept stayed still (2.4's rule: ≤ 3 counts or ≤ 0,1 % of the value). */
  estable: boolean;
  /** Typed by the user (a manual step), not read from an instrument. */
  manual?: boolean;
  /**
   * 3.0 (app30d): the display all the readings kept were read on, «<prefixed unit>/<decimals>» («V/3», «mV/2»; the
   * key of the bench profile's corrections, lib/perfil30/aprendizaje.ts rangoDe). Absent when it is not known: a
   * trace of the oscilloscope, the FNIRSI's frequency, a typed value, a calculation, or readings kept over two scales
   * (the meter changed range while it settled).
   */
  escala?: string;
  /**
   * 4.1 (owner, 11-dic-2026, point 4): keys of the FNIRSI's keyboard were found pressed between the counters read right
   * before and right after this point's readings (lib/fnirsi-real/vigilancia.ts): the sentence that says which. The
   * point is kept, marked not stable, and is not taken as good (a class's measurement leaves it out).
   */
  tocado?: string;
}

export interface SerieResultado {
  id: string;
  magnitud: string;
  unidad: string;
  origen: Instrumento | 'calculo' | 'manual';
  puntos: PuntoSerie[];
}

export type FaseEjecucion = 'preparada' | 'ejecutando' | 'esperando-usuario' | 'terminada' | 'cancelada' | 'error' | 'no-realizable';

export interface ProgresoReceta {
  fase: FaseEjecucion;
  /** Steps gone through, of `total`. */
  hecho: number;
  total: number;
  /** The step running and what it is waiting for, in words («usted»). */
  texto: string;
  /** A stop of the safety guard or a condition the user must fix; '' when none. */
  aviso: string;
  /** The sweep's point (index and real x) while inside one. */
  punto: { i: number; de: number; x: number | null } | null;
}

export interface ResultadoReceta {
  fase: 'terminada' | 'cancelada' | 'error' | 'no-realizable';
  error: string;
  series: Record<string, SerieResultado>;
  identidad: IdentidadBanco;
  eleccion: EleccionInstrumentos;
  /** ms (epoch) at start and end. */
  inicio: number;
  fin: number;
  /** Each frequency asked of the generator and the real one its divider makes (or null without the link). */
  frecuencias: { pedida: number; real: number | null }[];
  /** What the plan changed and what the run noticed (a point that did not settle, a frequency only asked for). */
  avisos: string[];
}
