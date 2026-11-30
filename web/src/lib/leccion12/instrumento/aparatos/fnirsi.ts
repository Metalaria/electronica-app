// 2.3 (fnirsi23): the FNIRSI 2C53T as an «aparato» of the lesson widget «instrumento» (GUIA §14): what a goal may ask
// of it, the card's signal (what is at each probe and between the multimeter's leads) and starting state, and the
// snapshot of the simulated instrument (componentes/instrumentos/fnirsi/logica.svelte.ts) as variables. Pure: the
// generator imports it; the view (FnirsiLeccion.svelte) runs the instrument. The lists below repeat ids of the
// simulated instrument (which is not imported here: it holds Svelte runes); tests/lecciones11-fnirsi-unidad.spec.ts
// checks they stay the same.

import { FORMAS } from '../../../../componentes/instrumentos/motor/generador.ts';
import type { Serie } from '../../../../componentes/instrumentos/motor/senal.ts';
import { APARATO_BRYMEN } from './brymen';
import { variablesDeFoto, type AparatoLeccion } from '../tipos';

const esObjeto = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const esNumero = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** The modes (the mode-selection screen is «pantalla: modos»). */
export const MODOS_FN = ['osc', 'dmm', 'gen'];
/** What is open over the screen: nothing, the mode screen, a panel or the functions menu. */
export const PANTALLAS_FN = ['normal', 'modos', 'ch1', 'ch2', 'disparo', 'medidas', 'funciones'];
/** What the arrows do in the oscilloscope (SELECT's three modes). */
export const FLECHAS_FN = ['escalas', 'posiciones', 'disparo'];
/** The multimeter's eight entries, in the order ◄ ► go through them (logica.svelte.ts ENTRADAS_DMM). */
export const ENTRADAS_FN = ['auto', 'tension', 'continuidad', 'resistencia', 'capacidad', 'temperatura', 'ma', 'a'];
/** The multimeter's functions (logica.svelte.ts FN_DMM_LISTA ids). */
export const FUNCIONES_FN = ['auto', 'vdc', 'vac', 'ohm', 'cont', 'diodo', 'cap', 'temp', 'idc', 'iac'];
/** The twelve automatic measurements (logica.svelte.ts MEDIDAS_FNIRSI ids). */
export const MEDIDAS_IDS_FN = ['freq', 'peri', 'duty+', 'duty-', 'wid+', 'wid-', 'vmax', 'vmin', 'vpp', 'amp', 'vrms', 'avg'];
/** The generator's levels: the wave list, the settings rows, editing a value. */
export const NIVELES_GEN_FN = ['ondas', 'ajustes', 'edicion'];
/** What the screen shows or the instrument has on (one or more at once). */
export const MARCAS_FN = [
  'run', 'stop', 'espera', 'ch1-on', 'ch2-on', 'ch1-x10', 'ch2-x10', 'sonda1-x10', 'sonda2-x10', 'ch1-ac', 'ch2-ac',
  'fft-ch1', 'fft-ch2', 'medidas', 'hold', 'salida', 'xy', 'cursores-tiempo', 'cursores-tension', 'mates', 'cajas',
];
/** The keys, short and held (Fnirsi.svelte counts them with `anotar`). */
export const ACCIONES_FN = [
  'menu', 'menu-larga', 'select', 'select-larga', 'move', 'move-larga', 'trigger', 'trigger-larga', 'prm', 'prm-larga',
  'ch1', 'ch2', 'auto', 'save', 'run', 'run-larga', 'arriba', 'abajo', 'izq', 'der', 'power',
];

export const APARATO_FNIRSI: AparatoLeccion = {
  id: 'fnirsi',
  nombre: 'FNIRSI 2C53T',
  claves: {
    modo: { tipo: 'opcion', valores: MODOS_FN, texto: 'el instrumento en uso: osciloscopio, multímetro o generador' },
    pantalla: { tipo: 'opcion', valores: PANTALLAS_FN, texto: 'lo que hay abierto: nada, la pantalla de modos, un panel o las funciones' },
    flechas: { tipo: 'opcion', valores: FLECHAS_FN, texto: 'lo que hacen las flechas del osciloscopio' },
    canal: { tipo: 'opcion', valores: ['CH1', 'CH2'], texto: 'el canal sobre el que actúan ▲ ▼' },
    disparo: { tipo: 'opcion', valores: ['auto', 'normal', 'single'], texto: 'el modo de disparo' },
    flanco: { tipo: 'opcion', valores: ['subida', 'bajada'], texto: 'el flanco de disparo' },
    canalDisparo: { tipo: 'opcion', valores: ['CH1', 'CH2'], texto: 'el canal de disparo' },
    entrada: { tipo: 'opcion', valores: ENTRADAS_FN, texto: 'la entrada del multímetro (◄ ►)' },
    funcion: { tipo: 'opcion', valores: FUNCIONES_FN, texto: 'la función del multímetro' },
    borne: { tipo: 'opcion', valores: ['V', 'mA', 'A'], texto: 'el borne de la punta roja del multímetro' },
    nivelGen: { tipo: 'opcion', valores: NIVELES_GEN_FN, texto: 'el nivel del menú del generador' },
    forma: { tipo: 'opcion', valores: FORMAS.map((f) => f.id), texto: 'la forma de onda del generador' },
    marca: { tipo: 'marca', valores: MARCAS_FN, texto: 'lo que muestra la pantalla o está activado' },
    medida: { tipo: 'marca', valores: ['ch1', 'ch2'].flatMap((c) => MEDIDAS_IDS_FN.map((m) => `${c}-${m}`)), texto: 'una medida automática elegida con PRM («ch1-freq»)' },
    accion: { tipo: 'accion', valores: ACCIONES_FN, texto: 'una tecla pulsada («prm») o mantenida («prm-larga»)' },
    sDiv: { tipo: 'numero', texto: 'la base de tiempos (s/div)' },
    vDiv1: { tipo: 'numero', texto: 'la escala de CH1 que dice la pantalla (V/div, con la sonda aplicada)' },
    vDiv2: { tipo: 'numero', texto: 'la escala de CH2 que dice la pantalla (V/div)' },
    pos1: { tipo: 'numero', texto: 'la posición vertical de CH1 (divisiones desde el centro)' },
    hpos: { tipo: 'numero', texto: 'la posición horizontal (s)' },
    nivel: { tipo: 'numero', texto: 'el nivel de disparo (V)' },
    freq1: { tipo: 'numero', texto: 'la frecuencia que mide el osciloscopio en CH1 (Hz)' },
    vpp1: { tipo: 'numero', texto: 'el pico a pico que mide en CH1 (V, como lo dice la pantalla)' },
    freq2: { tipo: 'numero', texto: 'la frecuencia que mide en CH2 (Hz)' },
    vpp2: { tipo: 'numero', texto: 'el pico a pico que mide en CH2 (V)' },
    deltaT: { tipo: 'numero', texto: 'la distancia entre los cursores de tiempo (s)' },
    deltaV: { tipo: 'numero', texto: 'la distancia entre los cursores de tensión (V)' },
    lectura: { tipo: 'numero', texto: 'la lectura del multímetro (SI)' },
    max: { tipo: 'numero', texto: 'la casilla MAX del multímetro (SI)' },
    min: { tipo: 'numero', texto: 'la casilla MIN del multímetro (SI)' },
    mean: { tipo: 'numero', texto: 'la casilla MEAN del multímetro, (máx + mín)/2 (SI)' },
    frecuenciaGen: { tipo: 'numero', texto: 'la frecuencia del generador (Hz)' },
    amplitudGen: { tipo: 'numero', texto: 'la amplitud del generador (V)' },
    cifraGen: { tipo: 'numero', texto: 'el paso de la cifra que se edita en la frecuencia (1, 10 o 100 Hz)' },
  },
  senal: senalFn,
  inicial: inicialFn,
  variablesIniciales(ini) {
    const modo = String(ini?.modo ?? 'osc');
    const ch1 = esObjeto(ini?.ch1) ? ini!.ch1 : {};
    const ch2 = esObjeto(ini?.ch2) ? ini!.ch2 : {};
    const d = esObjeto(ini?.disparo) ? ini!.disparo : {};
    const marcas: string[] = [];
    if (ch1.on !== false) marcas.push('ch1-on');
    if (ch2.on === true) marcas.push('ch2-on');
    if (ch1.x10 !== false) marcas.push('ch1-x10', 'sonda1-x10');
    if (ch2.x10 !== false) marcas.push('ch2-x10', 'sonda2-x10');
    if (ch1.ac === true) marcas.push('ch1-ac');
    if (ch2.ac === true) marcas.push('ch2-ac');
    return variablesDeFoto(APARATO_FNIRSI, {
      opciones: {
        modo,
        pantalla: 'normal',
        flechas: FLECHAS_FN[Number(ini?.flechas ?? 0)] ?? 'escalas',
        canal: 'CH1',
        disparo: String(d.modo ?? 'auto'),
        flanco: d.subida === false ? 'bajada' : 'subida',
        canalDisparo: d.canal === 2 ? 'CH2' : 'CH1',
        entrada: modo === 'dmm' ? (ENTRADAS_FN[Number(ini?.entrada ?? 0)] ?? 'auto') : null,
        funcion: null,
        borne: String(ini?.borne ?? 'V'),
        nivelGen: 'ondas',
        forma: esObjeto(ini?.gen) && typeof ini!.gen.forma === 'string' ? ini!.gen.forma : 'cuadrada',
      },
      marcas: { marca: marcas, medida: [] },
      acciones: {},
      numeros: {},
    });
  },
};

// ------------------------------------------------------------------ the card's signal

/** What is at a probe: a number (DC, volts at the tip), a waveform, or «generador» (the instrument's own output). */
export interface OndaFn {
  dc: number;
  /** Peak of the AC part (V at the probe tip). */
  pico: number;
  f: number;
  forma: 'seno' | 'cuadrada';
  /** Duty of the square (0…1). */
  ciclo: number;
}

export interface SenalFn {
  ch1: OndaFn | 'generador' | null;
  ch2: OndaFn | 'generador' | null;
  /** Between the multimeter's leads: the Brymen widget's signal (v, i, r, c, diodo, t1), checked by its own parser. */
  dmm: Record<string, unknown> | null;
}

function ondaFn(x: unknown, d: string, e: (m: string) => void): OndaFn | 'generador' | null {
  if (x == null) return null;
  if (x === 'generador') return 'generador';
  if (esNumero(x)) return { dc: x, pico: 0, f: 0, forma: 'seno', ciclo: 0.5 };
  if (!esObjeto(x)) {
    e(`«${d}»: un número (continua), «generador» o { dc, pico, f, forma, ciclo }`);
    return null;
  }
  for (const k of Object.keys(x)) if (!['dc', 'pico', 'f', 'forma', 'ciclo'].includes(k)) e(`«${d}.${k}»: clave desconocida (dc, pico, f, forma, ciclo)`);
  const forma = x.forma == null ? 'seno' : x.forma;
  if (forma !== 'seno' && forma !== 'cuadrada') e(`«${d}.forma»: seno o cuadrada`);
  const pico = esNumero(x.pico) ? x.pico : 0;
  const f = esNumero(x.f) ? x.f : 0;
  if (pico > 0 && !(f > 0)) e(`«${d}.f»: una alterna necesita su frecuencia (Hz)`);
  if (f > 50e6) e(`«${d}.f»: como mucho 50 MHz, el ancho de banda del 2C53T`);
  const ciclo = esNumero(x.ciclo) ? x.ciclo : 0.5;
  if (ciclo <= 0 || ciclo >= 1) e(`«${d}.ciclo»: entre 0 y 1`);
  return { dc: esNumero(x.dc) ? x.dc : 0, pico, f, forma: forma as OndaFn['forma'], ciclo };
}

function senalFn(x: unknown, e: (m: string) => void): Record<string, unknown> | null {
  if (!esObjeto(x)) {
    e('«widget.senal»: { ch1, ch2, dmm } (al menos una)');
    return null;
  }
  for (const k of Object.keys(x)) if (!['ch1', 'ch2', 'dmm'].includes(k)) e(`«widget.senal.${k}»: clave desconocida (ch1, ch2, dmm)`);
  const s: SenalFn = {
    ch1: ondaFn(x.ch1, 'widget.senal.ch1', e),
    ch2: ondaFn(x.ch2, 'widget.senal.ch2', e),
    dmm: x.dmm == null ? null : APARATO_BRYMEN.senal(x.dmm, (m) => e(m.replace('«widget.senal', '«widget.senal.dmm'))),
  };
  if (!s.ch1 && !s.ch2 && !s.dmm) e('«widget.senal»: no dice qué hay en las sondas ni entre las puntas');
  return s as unknown as Record<string, unknown>;
}

const CLAVES_INICIAL = ['modo', 'sDiv', 'ch1', 'ch2', 'flechas', 'disparo', 'prm', 'gen', 'entrada', 'borne'];
const CLAVES_CANAL = ['on', 'vDiv', 'pos', 'ac', 'x10', 'sonda'];

function inicialFn(x: unknown, e: (m: string) => void): Record<string, unknown> | null {
  if (x == null) return null;
  if (!esObjeto(x)) {
    e(`«widget.inicial»: { ${CLAVES_INICIAL.join(', ')} }`);
    return null;
  }
  for (const k of Object.keys(x)) if (!CLAVES_INICIAL.includes(k)) e(`«widget.inicial.${k}»: clave desconocida (${CLAVES_INICIAL.join(', ')})`);
  if (x.modo != null && !MODOS_FN.includes(String(x.modo))) e('«widget.inicial.modo»: osc, dmm o gen');
  if (x.sDiv != null && !(esNumero(x.sDiv) && x.sDiv > 0)) e('«widget.inicial.sDiv»: segundos por división');
  for (const c of ['ch1', 'ch2']) {
    const v = x[c];
    if (v == null) continue;
    if (!esObjeto(v)) {
      e(`«widget.inicial.${c}»: { ${CLAVES_CANAL.join(', ')} }`);
      continue;
    }
    for (const k of Object.keys(v)) if (!CLAVES_CANAL.includes(k)) e(`«widget.inicial.${c}.${k}»: clave desconocida (${CLAVES_CANAL.join(', ')})`);
    if (v.vDiv != null && !(esNumero(v.vDiv) && v.vDiv > 0)) e(`«widget.inicial.${c}.vDiv»: voltios por división de la pantalla`);
  }
  if (x.flechas != null && ![0, 1, 2].includes(Number(x.flechas))) e('«widget.inicial.flechas»: 0, 1 o 2 (el modo de SELECT)');
  if (x.disparo != null) {
    if (!esObjeto(x.disparo)) e('«widget.inicial.disparo»: { modo, subida, canal, nivel }');
    else {
      for (const k of Object.keys(x.disparo)) if (!['modo', 'subida', 'canal', 'nivel'].includes(k)) e(`«widget.inicial.disparo.${k}»: clave desconocida`);
      if (x.disparo.modo != null && !['auto', 'normal', 'single'].includes(String(x.disparo.modo))) e('«widget.inicial.disparo.modo»: auto, normal o single');
      if (x.disparo.canal != null && ![1, 2].includes(Number(x.disparo.canal))) e('«widget.inicial.disparo.canal»: 1 o 2');
    }
  }
  const gen = x.gen;
  if (gen != null) {
    if (!esObjeto(gen)) e('«widget.inicial.gen»: { forma, frecuencia, amplitud, ciclo, salida }');
    else {
      for (const k of Object.keys(gen)) if (!['forma', 'frecuencia', 'amplitud', 'ciclo', 'salida'].includes(k)) e(`«widget.inicial.gen.${k}»: clave desconocida`);
      if (gen.forma != null && !FORMAS.some((f) => f.id === gen.forma)) e(`«widget.inicial.gen.forma»: ${FORMAS.map((f) => f.id).join(', ')}`);
    }
  }
  if (x.entrada != null && !(Number.isInteger(x.entrada) && (x.entrada as number) >= 0 && (x.entrada as number) < ENTRADAS_FN.length)) e('«widget.inicial.entrada»: la entrada del multímetro, de 0 a 7');
  if (x.borne != null && !['V', 'mA', 'A'].includes(String(x.borne))) e('«widget.inicial.borne»: V, mA o A');
  return { ...x };
}

// ------------------------------------------------------------------ what the probes see (runtime, pure)

/** The generator's settings as the view reads them (motor/generador.ts Dds), structurally. */
export interface DdsLegible {
  forma: string;
  frecuencia: number;
  amplitud: number;
  ciclo: number;
  simetria: number;
  salida: boolean;
}

/**
 * The samples a probe sees over [0, fin]: a constant, or a series fine enough for the screen (`muestra` gives one
 * period of the instrument's own output, 0…1, as its generator screen draws it).
 */
export function serieFn(o: OndaFn | 'generador' | null, fin: number, dds: DdsLegible, muestra: (forma: string, fase: number, ciclo: number, sim: number) => number): Serie | number | null {
  if (o === null) return null;
  if (o !== 'generador' && !(o.pico > 0)) return o.dc;
  if (o === 'generador' && !dds.salida) return 0;
  const f = o === 'generador' ? dds.frecuencia : o.f;
  const n = Math.max(4000, Math.min(60000, Math.round(fin * f * 40)));
  const t = new Float64Array(n);
  const y = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    const tk = (k / (n - 1)) * fin;
    t[k] = tk;
    const fase = (tk * f) % 1;
    if (o === 'generador') y[k] = dds.amplitud * muestra(dds.forma, fase, dds.ciclo / 100, dds.simetria / 100);
    else y[k] = o.dc + (o.forma === 'seno' ? o.pico * Math.sin(2 * Math.PI * fase) : fase < o.ciclo ? o.pico : -o.pico);
  }
  return { t, y };
}

// ------------------------------------------------------------------ the instrument's state as variables

/** What the view reads from the simulated instrument (logica.svelte.ts `Fnirsi`), structurally. */
export interface FnirsiLegible {
  encendido: boolean;
  modo: string;
  menu: string | null;
  modoFlechas: number;
  activo: number;
  canales: { on: boolean; vDiv: number; pos: number; ac: boolean; sondaX10: boolean; menuX10: boolean }[];
  disparo: { modo: string; fuente: number; subida: boolean; nivel: number };
  run: boolean;
  esperando: boolean;
  prm: boolean;
  mates: string;
  xy: boolean;
  cursores: string;
  sDiv: number;
  hpos: number;
  medidasSel: string[][];
  acciones: Record<string, number>;
  holdDmm: boolean;
  fnDmm: number;
  entradaDmm: number;
  borne: string;
  lecturaDmm: { valor: number | null } | null;
  cajasDmm: { max: number; min: number } | null;
  nivelGen: number;
  digitoGen: number;
  dds: DdsLegible;
  medidas(k: number): { f: number | null; vpp: number } | null;
  lecturaCursores(): { delta: number } | null;
}

export function variablesFnirsi(f: FnirsiLegible): Record<string, number> {
  const osc = f.modo === 'osc';
  const marcas: string[] = [];
  const pon = (si: unknown, k: string) => si && marcas.push(k);
  const [c1, c2] = f.canales;
  pon(osc && f.run && !f.esperando, 'run');
  pon(osc && !f.run && !f.esperando, 'stop');
  pon(osc && f.esperando, 'espera');
  pon(c1?.on, 'ch1-on');
  pon(c2?.on, 'ch2-on');
  pon(c1?.menuX10, 'ch1-x10');
  pon(c2?.menuX10, 'ch2-x10');
  pon(c1?.sondaX10, 'sonda1-x10');
  pon(c2?.sondaX10, 'sonda2-x10');
  pon(c1?.ac, 'ch1-ac');
  pon(c2?.ac, 'ch2-ac');
  pon(f.mates === 'fft1', 'fft-ch1');
  pon(f.mates === 'fft2', 'fft-ch2');
  pon(f.mates === 'suma' || f.mates === 'resta' || f.mates === 'producto', 'mates');
  pon(f.prm, 'medidas');
  pon(f.holdDmm, 'hold');
  pon(f.dds.salida, 'salida');
  pon(f.xy, 'xy');
  pon(f.cursores === 'tiempo', 'cursores-tiempo');
  pon(f.cursores === 'tension', 'cursores-tension');
  pon(f.modo === 'dmm' && f.cajasDmm, 'cajas');
  const medidas = f.medidasSel.flatMap((lista, k) => lista.map((m) => `ch${k + 1}-${m}`));
  const pantalla = f.menu === null ? 'normal' : f.menu === 'principal' ? 'modos' : f.menu;
  const cur = osc ? f.lecturaCursores() : null;
  const m1 = osc && c1?.on ? f.medidas(0) : null;
  const m2 = osc && c2?.on ? f.medidas(1) : null;
  return variablesDeFoto(APARATO_FNIRSI, {
    opciones: {
      modo: f.encendido ? f.modo : null,
      pantalla,
      flechas: FLECHAS_FN[f.modoFlechas] ?? null,
      canal: f.activo === 1 ? 'CH2' : 'CH1',
      disparo: f.disparo.modo,
      flanco: f.disparo.subida ? 'subida' : 'bajada',
      canalDisparo: f.disparo.fuente === 1 ? 'CH2' : 'CH1',
      entrada: f.modo === 'dmm' ? (ENTRADAS_FN[f.entradaDmm] ?? null) : null,
      funcion: f.modo === 'dmm' ? (FUNCIONES_FN[f.fnDmm] ?? null) : null,
      borne: f.borne,
      nivelGen: NIVELES_GEN_FN[f.nivelGen] ?? null,
      forma: f.dds.forma,
    },
    marcas: { marca: marcas, medida: medidas },
    acciones: f.acciones,
    numeros: {
      sDiv: f.sDiv,
      vDiv1: c1?.vDiv ?? null,
      vDiv2: c2?.vDiv ?? null,
      pos1: c1?.pos ?? null,
      hpos: f.hpos,
      nivel: f.disparo.nivel,
      freq1: m1?.f ?? null,
      vpp1: m1?.vpp ?? null,
      freq2: m2?.f ?? null,
      vpp2: m2?.vpp ?? null,
      deltaT: f.cursores === 'tiempo' && cur ? Math.abs(cur.delta) : null,
      deltaV: f.cursores === 'tension' && cur ? Math.abs(cur.delta) : null,
      lectura: f.modo === 'dmm' ? (f.lecturaDmm?.valor ?? null) : null,
      max: f.modo === 'dmm' ? (f.cajasDmm?.max ?? null) : null,
      min: f.modo === 'dmm' ? (f.cajasDmm?.min ?? null) : null,
      mean: f.modo === 'dmm' && f.cajasDmm ? (f.cajasDmm.max + f.cajasDmm.min) / 2 : null,
      frecuenciaGen: f.dds.frecuencia,
      amplitudGen: f.dds.amplitud,
      cifraGen: 10 ** f.digitoGen,
    },
  });
}
