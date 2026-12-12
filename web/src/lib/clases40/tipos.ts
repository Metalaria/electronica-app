// 4.0 (master classes): the compiled data of a course's class, diagnostic test, exam simulation, project and
// misconception catalogue, as contenido/clases40.py writes it to web/public/libro/clases40/<curso>.json
// (CONTRATO_CLASES.md). Texts are the lessons' markup (lib/leccion11/texto.ts), parsed when shown.

import type { DominioVariable, ErrorTipico, Limite } from './simbolico.ts';

export interface CitaClase {
  cita: string;
  parte: string;
  bloque: number;
  tipo: string;
  /** The reader's anchor nearest the block (#/<parte>/<ancla>). */
  ancla: string;
  /**
   * 4.1 (app41-motor4): where it is in the printed book, with the book's printed numbers: «sección 48.13», «figura 48.6»,
   * «tabla 48.1», «los ejercicios del capítulo 48», «apéndice O» (contenido/clases40.py donde_impreso). '' when the part
   * has no number; absent in a file compiled before 4.1.
   */
  donde?: string;
  figura?: { src: string; num: string | null; pie: string; label: string | null };
}

export interface MagnitudClase {
  sim: string;
  nombre: string;
  unidad: string;
  cifras: number;
  recortar: boolean;
}

export interface ModeloClase {
  valores: Record<string, MagnitudClase & { valor: number; tipo: 'numero' | 'interruptor' }>;
  calculos: Record<string, MagnitudClase & { expr?: string; si?: string; entonces?: string; sino?: string }>;
  orden: string[];
}

export type Lectura40 =
  | { fuente: 'fnirsi-ch1' | 'fnirsi-ch2'; magnitud: 'pp' | 'frecuencia'; rotulo: string }
  | { fuente: 'fnirsi-multimetro' | 'brymen'; magnitud: 'pantalla'; rotulo: string }
  | { cociente: ['fnirsi-ch1' | 'fnirsi-ch2', 'fnirsi-ch1' | 'fnirsi-ch2']; signo: 1 | -1; rotulo: string };

export interface Proyeccion40 {
  titulo?: string;
  guion?: string[];
  si_algo_sale_raro?: string[];
  revelar?: ({ texto: string } | { figura: string })[];
  lecturas?: Lectura40[];
  trazas?: boolean;
  minutos?: number;
}

interface TarjetaBase {
  id: string;
  titulo: string;
  texto?: string;
  libro: string[];
  fase?: string;
  fijar?: Record<string, number>;
  proyeccion?: Proyeccion40;
}

export interface TarjetaExplicacion extends TarjetaBase {
  tipo: 'explicacion';
  figura?: string;
}

export interface PasoDeduccion {
  id: string;
  titulo: string;
  texto?: string;
  libro?: string[];
  /** A given step, written («v_be = v_i»). */
  expresion?: string;
  pide?: string;
  unidad?: string;
  esperada?: string;
  equivalentes?: string[];
  muestra?: string;
  errores?: ErrorTipico[];
  pistas?: string[];
  solucion?: string;
  limite?: Record<string, Limite>;
  /** The relations the checker binds in this step (the derivation's and the step's own, merged by the compiler). */
  relaciones?: Record<string, string>;
}

export interface TarjetaDeduccion extends TarjetaBase {
  tipo: 'deduccion';
  variables: Record<string, DominioVariable>;
  figura?: string;
  supuestos?: string[];
  supuestos_enlace?: string;
  pasos: PasoDeduccion[];
}

export interface FaseEjemplo {
  modo: 'resuelto' | 'huecos' | 'solo';
  huecos?: number[];
  fijar?: Record<string, number>;
}

export interface TarjetaEjemplo extends TarjetaBase {
  tipo: 'ejemplo';
  enunciado: string;
  pasos: { texto: string; resultado: string; tol: number }[];
  fases: FaseEjemplo[];
}

export interface TarjetaEstimar extends TarjetaBase {
  tipo: 'estimar';
  objetivo: string;
  unidad: string;
  decadas: [number, number];
  tolerancia: number;
  antes_de?: string;
  comentarios: { bien: string; alto: string; bajo: string };
}

export interface OpcionConcepto {
  texto: string;
  bien?: boolean;
  error?: string;
  porque?: string;
}

export interface TarjetaConcepto extends TarjetaBase {
  tipo: 'concepto';
  aviso?: string;
  opciones: OpcionConcepto[];
  accion?: { texto: string; ref: string };
}

// (4.1, app41 point 5: 'pieza', «¿Qué pieza es?» on the learner's bench: lib/clases40/widgets/pieza.ts)
export type TipoWidget40 = 'escalera' | 'diseno' | 'incertidumbre' | 'hoja' | 'seguridad' | 'pieza';
export const TIPOS_WIDGET40: readonly TipoWidget40[] = ['escalera', 'diseno', 'incertidumbre', 'hoja', 'seguridad', 'pieza'];

/** A card of app40b (CONTRATO_CLASES.md §5): the common fields and its own `datos`. */
export interface TarjetaWidget40 extends TarjetaBase {
  tipo: TipoWidget40;
  datos: unknown;
}

export type Tarjeta40 = TarjetaExplicacion | TarjetaDeduccion | TarjetaEjemplo | TarjetaEstimar | TarjetaConcepto | TarjetaWidget40;

export interface Bloque40 {
  id: string;
  titulo: string;
  minutos: number;
  resumen: string;
  libro: string[];
  tarjetas: Tarjeta40[];
  comprobacion: string;
  proyeccion?: Proyeccion40;
}

export type RespuestaParte =
  | { tipo: 'numero'; calculo: string; unidad: string; tol: number }
  | { tipo: 'expresion'; variables: Record<string, DominioVariable>; esperada: string; equivalentes: string[]; pide?: string; limite?: Record<string, Limite>; relaciones?: Record<string, string>; errores: ErrorTipico[] };

export interface CriterioRubrica {
  id: string;
  criterio: string;
  puntos: number;
  auto?: boolean;
}

export interface ParteExamen {
  id: string;
  enunciado: string;
  libro: string[];
  puntos: number;
  solucion: string;
  fijar?: Record<string, number>;
  respuesta?: RespuestaParte;
  rubrica: CriterioRubrica[];
}

export interface Problema40 {
  enunciado: string;
  libro: string[];
  partes: ParteExamen[];
  figura?: string;
}

export interface Cierre40 {
  id: 'cierre';
  titulo: string;
  minutos: number;
  resumen: string;
  libro: string[];
  problema: Problema40;
  resumen_final: { respuesta: string; ideas: { titulo: string; texto: string }[] };
  proyeccion?: Proyeccion40;
}

export type RespuestaInicial = { tipo: 'numero'; unidad: string } | { tipo: 'opciones'; opciones: { texto: string; bien?: boolean }[] } | { tipo: 'texto' };

export interface PreguntaInicial {
  texto: string;
  libro: string[];
  respuesta: RespuestaInicial;
  comparar_en?: string;
  comparar: ({ calculo: string; rotulo: string } | { tarjeta: string; rotulo: string })[];
}

export interface ClaseCompilada {
  id: string;
  titulo: string;
  minutos: number;
  estado: 'borrador' | 'final';
  modelo: ModeloClase;
  montaje?: { texto: string; libro: string[]; figura?: string };
  material?: string;
  en_el_libro: { texto: string; parte: string; ancla: string }[];
  pregunta_inicial: PreguntaInicial;
  bloques: (Bloque40 | Cierre40)[];
  no_aplica: Partial<Record<TipoWidget40 | 'proyeccion', string>>;
}

export interface ErrorConceptual {
  id: string;
  nombre: string;
  explicacion: string;
  libro: string[];
  reaparece: { donde: string; texto: string }[];
}

export interface Diagnostico40 {
  titulo: string;
  minutos: number;
  estado: 'borrador' | 'final';
  modelo: ModeloClase;
  preguntas: (TarjetaConcepto | TarjetaEstimar)[];
}

export interface Examen40 {
  titulo: string;
  minutos: number;
  estado: 'borrador' | 'final';
  modelo: ModeloClase;
  enunciado: string;
  figura?: string;
  partes: ParteExamen[];
}

export interface EtapaProyecto40 {
  id: string;
  titulo: string;
  texto: string;
  libro: string[];
  lecciones: string[];
  clase?: string;
  practicas: number[];
  recetas: string[];
  etapa11?: string;
  /** app40f: links to the reader for sections without a lesson (as the class's «En el libro»). */
  en_el_libro?: { texto: string; parte: string; ancla: string }[];
  comprobar: { id: string; texto: string }[];
  /** Set beside the model's value and judged by nobody (app40g: the compiler refuses a `tol`, which nothing would use). */
  medida?: { texto: string; unidad: string; calculo?: string };
  final?: boolean;
}

export interface Proyecto40 {
  titulo: string;
  texto: string;
  estado: 'borrador' | 'final';
  modelo: ModeloClase;
  etapas: EtapaProyecto40[];
}

/** One course's file (libro/clases40/<curso>.json). */
export interface CursoClases40 {
  version: 1;
  curso: string;
  nombreCurso: string;
  estado: 'borrador' | 'final';
  clase: ClaseCompilada;
  errores?: { errores: ErrorConceptual[]; estado: string };
  diagnostico?: Diagnostico40;
  examen?: Examen40;
  proyecto?: Proyecto40;
  libro: Record<string, CitaClase>;
  /**
   * 4.1 (complete syllabus): a chapter's class (libro/clases41/<parte>.json) instead of a course's. Its `curso` is then
   * the book part («cap01», «apK», «consola-nes», «brymen») — the class's key everywhere (routes, stores, projection) —,
   * `nombreCurso` the part's name («Capítulo 1 · …») and `cursos` the courses that list it (a part in two courses is
   * one class).
   */
  tipo?: 'capitulo';
  parte?: string;
  cursos?: string[];
}

/** 4.1: libro/clases41/indice.json — the chapter classes, and each course's in the order of cursos.ts. */
export interface IndiceTemario41 {
  version: 1;
  clases: Record<string, { id: string; titulo: string; minutos: number; estado: 'borrador' | 'final'; bloques: number; tiene: string[]; nombre: string; cursos: string[] }>;
  cursos: Record<string, string[]>;
}

/** libro/clases40/indice.json */
export interface IndiceClases40 {
  version: 1;
  cursos: Record<string, { id: string; titulo: string; minutos: number; estado: 'borrador' | 'final'; bloques: number; tiene: string[] }>;
}

/** What app40b's widgets get as `clase` (CONTRATO_CLASES.md §5.2). */
export type Clase40 = ClaseCompilada & { curso: string; nombreCurso: string; libro: Record<string, CitaClase> };

export interface ResultadoTarjeta {
  bien?: boolean;
  solucion?: boolean;
  valor?: number;
  incertidumbre?: number;
  /** The coverage factor of `incertidumbre` (app40f: a reference that uses this measurement takes u = U/k). */
  k?: number;
  /** The effective degrees of freedom of `incertidumbre` (app40g; Infinity when every term is type B). */
  nuEf?: number;
  /** The value came from the simulated bench of the tests: not a measurement (app40g). */
  simulado?: boolean;
  unidad?: string;
  resumen?: string;
}

/**
 * 4.1 (lab notebook): a value the measurement was compared with when it was made — its label, value (with its own U
 * when it has one), and the verdict of «¿La diferencia es real?» with its sentence (lib/clases41/cuaderno.ts).
 */
export interface ReferenciaMedida {
  rotulo: string;
  valor: number | null;
  incertidumbre?: number;
  unidad?: string;
  veredicto?: 'cabe' | 'real' | 'sin-incertidumbre';
  texto?: string;
}

/**
 * 4.1 (lab notebook): a measurement a card made on the learner's bench (or the simulated bench of the tests, said with
 * `simulado`), as the card notes it with `anotarMedida` (PropsWidget40): only bench measurements go to the notebook —
 * never a value the card worked out with the class's model.
 */
export interface MedidaAnotada {
  valor: number;
  incertidumbre?: number;
  k?: number;
  unidad?: string;
  resumen?: string;
  simulado?: boolean;
  referencias?: ReferenciaMedida[];
}

/** The props of a widget of app40b (CONTRATO_CLASES.md §5.2). */
export interface PropsWidget40 {
  tarjeta: TarjetaWidget40;
  clase: Clase40;
  valores: Record<string, number>;
  estado: unknown | null;
  guardar: (estado: unknown) => void;
  completar: (r: ResultadoTarjeta) => void;
  prediccion: { valor?: number; opcion?: number; texto?: string } | null;
  proyectando: boolean;
  revelado: number;
  anotarError: (id: string) => void;
  /** What the class's cards published with `completar`, by card id (app40b's `hoja` shows the learner's value). */
  resultados?: Record<string, { valor?: number; incertidumbre?: number; unidad?: string; k?: number; nuEf?: number; simulado?: boolean }>;
  /**
   * 4.1 (lab notebook): notes a bench measurement in the lab notebook of the classes, with the references it was
   * compared with and their verdicts (a new entry each call; lib/clases41/cuaderno.svelte.ts). `completar` no longer
   * notes anything: a card calls this when (and only when) it has measured.
   */
  anotarMedida?: (m: MedidaAnotada) => void;
}

export const esCierre = (b: Bloque40 | Cierre40): b is Cierre40 => b.id === 'cierre';
