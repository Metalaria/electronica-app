// 3.0 (point 1): a recipe checked and planned for the instruments the user chose (CONTRATO_RECETAS.md, «Elección de
// instrumentos»): when the bench lacks an instrument the recipe requires («requiere»), the recipe is declared «no se
// puede con este banco»; otherwise each step of the missing instrument becomes a manual step whose text the app
// writes (a reading the user then types is marked as typed), or is left out when nothing is left to do. Nothing is
// ever made up: a manual step only asks the user. Pure: runs in Node.

import type { EleccionInstrumentos, FiguraMedida, Instrumento, MedidaElegible, Paso, PasoBarrer, PasoMedir, PasoPlan, PlanReceta } from './tipos.ts';
import { FORMAS_ONDA, type FormaOnda } from '../fnirsi-real/ondas.ts';
import { FRECUENCIA_MAXIMA, FRECUENCIA_MINIMA } from '../fnirsi-real/protocolo.ts';

export const NOMBRE_INSTRUMENTO = { fnirsi: 'el FNIRSI 2C53T', brymen: 'el Brymen BM869s' } as const;
const NOMBRE_MODO = { generador: 'el generador de señales', multimetro: 'el multímetro', osciloscopio: 'el osciloscopio' } as const;

/**
 * The table of a step «onda»: the app's shape and its duty cycle, or one of the tables with a parameter (change 5:
 * «plana», «pulso»; «seno» with `parte` or `periodos`); null when the name is not one the app has.
 */
export function tablaDeOnda(nombre: string): { id: FormaOnda | 'plana'; ciclo: number; nombre: string } | null {
  const n = nombre.trim().toLowerCase();
  if (n === 'plana') return { id: 'plana', ciclo: 50, nombre: 'plana (continua)' };
  if (n === 'pulso') return { id: 'pulso', ciclo: 50, nombre: 'de pulso' };
  if (n === 'seno' || n === 'senoidal') return { id: 'senoidal', ciclo: 50, nombre: 'senoidal' };
  if (n === 'cuadrada') return { id: 'pulso', ciclo: 50, nombre: 'cuadrada' };
  if (n === 'triangular') return { id: 'triangular', ciclo: 50, nombre: 'triangular' };
  const f = FORMAS_ONDA.find((x) => x.id === n && !x.conArmonicos);
  return f ? { id: f.id, ciclo: 50, nombre: f.nombre.toLowerCase() } : null;
}

/** The unit of what a step «medir» takes. */
export function unidadDe(magnitud: string): string {
  const m = magnitud.trim();
  if (/^(V AC|V DC|Vpp|Vrms|Vmax|Vmin|Vfund)$/.test(m)) return 'V';
  if (m === 'A AC' || m === 'A DC') return 'A';
  if (m === 'Hz' || m === 'Ω' || m === 'F' || m === '°C') return m;
  return '';
}

export const MAGNITUDES_BRYMEN = ['V AC', 'V DC', 'Hz', 'Ω', 'F', 'A AC', 'A DC', '°C'];
/** What the FNIRSI's multimeter takes (lib/banco30/lecturas.ts; «Hz» is the frequency its AC V screen shows). */
export const MULTIMETRO_FNIRSI = ['V DC', 'V AC', 'Hz', 'Ω', 'A DC', 'A AC'];
// (4.0, app40f: «Vfund», the rms of the fundamental at the generator's frequency, by the sine fit of practice M.1)
export const MAGNITUDES_FNIRSI = [...MULTIMETRO_FNIRSI, 'Vpp', 'Vmax', 'Vmin', 'Vrms', 'Vfund'];
/**
 * What the FNIRSI's multimeter takes in the Brymen's place. Not «Hz»: its AC frames carry 0 Hz under about 1 V (owner,
 * 2-dic and 3-dic-2026), so a frequency comes from the Brymen or from the generator's divider (CONTRATO, change 8).
 */
export const SUSTITUYE_BRYMEN = MULTIMETRO_FNIRSI.filter((m) => m !== 'Hz');

/** The instruments that can take `magnitud`. */
export function posiblesPara(magnitud: string): Instrumento[] {
  const r: Instrumento[] = [];
  if (MAGNITUDES_BRYMEN.includes(magnitud)) r.push('brymen');
  if (MAGNITUDES_FNIRSI.includes(magnitud)) r.push('fnirsi');
  return r;
}

/**
 * 3.0 (owner, 3-dic 18:35 and 18:48): the generator and the multimeter are the same instrument, and the owner saw on
 * his unit that measurements can be taken in the multimeter with the generator's clips on the FNIRSI's own probes.
 * The frequency (order 0x05) and the table (order 0x04) are set without leaving the multimeter: the link's sweep of
 * 2-dic-2026 set fifteen frequencies with FREQ while reading the 2C53T's multimeter in AC volts, and the Brymen showed
 * each one (Metalaria/fnirsi-2c53t-link, docs/hardware_results_2026-12-02.md, «The generator's frequency by USB»);
 * 2.4's sweeps (M.6, M.8) write the table with the instrument in its multimeter.
 */
export const GENERADOR_EN_MULTIMETRO =
  'El generador y el multímetro son el mismo aparato. El dueño vio en su aparato (3-dic-2026) que se pueden tomar medidas en el multímetro con las pinzas del generador conectadas a las puntas del FNIRSI: el generador sigue dando su señal con el FNIRSI en el multímetro.';

/** The set-up of a bench without the Brymen whose measurements go to the FNIRSI's multimeter. */
export const MONTAJE_SIN_BRYMEN =
  'Su banco no usa el Brymen: donde el montaje dice las puntas del Brymen, ponga las puntas del multímetro del FNIRSI. Para medir la salida del generador sin nada en medio: pinza roja del generador a la punta roja del FNIRSI; pinza negra del generador a la punta negra (COM) del FNIRSI. Pulse «Hecho» cuando esté montado.';

/** The values a sweep goes through, in the recipe's order: for the frequency whole hertz from 1 to 50 000, each once. */
export function valoresBarrido(p: PasoBarrer): (number | string)[] {
  if (p.variable === 'tabla') return Array.isArray(p.valores) ? p.valores.filter((x): x is string => typeof x === 'string' && !!tablaDeOnda(x)) : [];
  let v: number[];
  if (Array.isArray(p.valores)) v = p.valores.filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
  else {
    const a = p.desde ?? NaN;
    const b = p.hasta ?? NaN;
    const n = p.puntos ?? NaN;
    if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isInteger(n) || n < 1) return [];
    if (n === 1) v = [a];
    else if (p.escala === 'log') v = Array.from({ length: n }, (_, k) => a * (b / a) ** (k / (n - 1)));
    else v = Array.from({ length: n }, (_, k) => a + ((b - a) * k) / (n - 1));
  }
  if (p.variable !== 'frecuencia_hz') {
    if (p.variable === 'cuenta') return v.filter((x) => Number.isInteger(x) && x >= 20 && x <= 4094);
    if (p.variable === 'ancho' || p.variable === 'periodos') return v.filter((x) => Number.isInteger(x) && x >= 1 && x <= (p.variable === 'ancho' ? 99 : 25));
    if (p.variable === 'parte') return v.filter((x) => x > 0 && x <= 1);
    return v;
  }
  const r: number[] = [];
  for (const x of v) {
    const hz = Math.round(x);
    if (Number.isFinite(hz) && hz >= FRECUENCIA_MINIMA && hz <= FRECUENCIA_MAXIMA && !r.includes(hz)) r.push(hz);
  }
  return r;
}

/** What is wrong with the parameters of a step «onda» (`dentro`: the variable a sweep around it fills). */
function erroresOnda(p: Record<string, unknown>, d: string, variable: string | null): string[] {
  const e: string[] = [];
  const t = typeof p.tabla === 'string' ? tablaDeOnda(p.tabla) : null;
  if (variable === 'tabla') return e;
  if (!t) return [`${d}: la aplicación no tiene la tabla «${String(p.tabla)}».`];
  const num = (k: string) => (p[k] === undefined ? undefined : typeof p[k] === 'number' && Number.isFinite(p[k]) ? (p[k] as number) : NaN);
  const v = num('voltios');
  const cuenta = num('cuenta');
  const parte = num('parte');
  const ancho = num('ancho');
  const periodos = num('periodos');
  if (t.id === 'plana' && v === undefined && cuenta === undefined && variable !== 'voltios' && variable !== 'cuenta')
    e.push(`${d}: una tabla plana lleva sus voltios («voltios») o sus cuentas («cuenta»).`);
  if (v !== undefined && (t.id !== 'plana' || Number.isNaN(v))) e.push(`${d}: «voltios» solo va con la tabla plana, y es un número.`);
  if (cuenta !== undefined && (t.id !== 'plana' || !Number.isInteger(cuenta) || cuenta < 20 || cuenta > 4094)) e.push(`${d}: «cuenta» solo va con la tabla plana, de 20 a 4094.`);
  if (v !== undefined && cuenta !== undefined) e.push(`${d}: la tabla plana lleva «voltios» o «cuenta», no los dos.`);
  if (parte !== undefined && (t.id !== 'senoidal' || !(parte > 0 && parte <= 1))) e.push(`${d}: «parte» solo va con el seno, de 0 a 1.`);
  if (periodos !== undefined && (t.id !== 'senoidal' || !Number.isInteger(periodos) || periodos < 1 || periodos > 25)) e.push(`${d}: «periodos» solo va con el seno, de 1 a 25.`);
  if (parte !== undefined && periodos !== undefined) e.push(`${d}: el seno lleva «parte» o «periodos», no los dos.`);
  if (ancho !== undefined && (t.id !== 'pulso' || !Number.isInteger(ancho) || ancho < 1 || ancho > 99)) e.push(`${d}: «ancho» solo va con el pulso, de 1 a 99 muestras.`);
  return e;
}

/** The magnitudes the FNIRSI takes from a trace of its oscilloscope (lecturas.ts DEL_OSCILOSCOPIO is this list). */
export const DEL_OSCILOSCOPIO_PLAN = ['Vpp', 'Vmax', 'Vmin', 'Vrms', 'Vfund'];

/**
 * What is wrong with a recipe (Spanish sentences; empty when it is well formed). `generadorAntes` (app40g): the
 * generator's frequency was set before these steps (a step «generador» earlier, or a frequency sweep around them).
 */
export function erroresReceta(receta: unknown, dentro: string | false = false, generadorAntes = false): string[] {
  const e: string[] = [];
  if (!Array.isArray(receta)) return ['La receta no es una lista de pasos.'];
  let generador = generadorAntes || dentro === 'frecuencia_hz';
  receta.forEach((x, k) => {
    const p = x as Record<string, unknown>;
    const d = `Paso ${k + 1}`;
    if (!p || typeof p !== 'object') return void e.push(`${d}: no es un paso.`);
    if (p.accion === 'generador') generador = true;
    switch (p.accion) {
      case 'manual':
        if (typeof p.texto !== 'string' || !p.texto.trim()) e.push(`${d}: un paso manual lleva su texto.`);
        break;
      case 'modo':
        if (p.instrumento !== 'fnirsi' || !['generador', 'multimetro', 'osciloscopio'].includes(p.modo as string)) e.push(`${d}: modo del FNIRSI desconocido.`);
        break;
      case 'brymen':
        if (!MAGNITUDES_BRYMEN.includes(p.funcion as string)) e.push(`${d}: función del Brymen desconocida («${String(p.funcion)}»).`);
        break;
      case 'generador':
        if (dentro === 'frecuencia_hz') e.push(`${d}: dentro de un barrido no va un paso «generador» (el barrido pone él mismo cada frecuencia).`);
        if (!Number.isInteger(p.frecuencia_hz) || (p.frecuencia_hz as number) < FRECUENCIA_MINIMA || (p.frecuencia_hz as number) > FRECUENCIA_MAXIMA)
          e.push(`${d}: la frecuencia del generador va de 1 a 50 000 Hz, en hercios enteros.`);
        break;
      case 'onda':
        e.push(...erroresOnda(p, d, dentro || null));
        break;
      case 'esperar':
        if (typeof p.s !== 'number' || !(p.s >= 0) || p.s > 600) e.push(`${d}: una espera va de 0 a 600 s.`);
        break;
      case 'medir': {
        const lista =
          p.instrumento === 'brymen' ? MAGNITUDES_BRYMEN : p.instrumento === 'fnirsi' ? MAGNITUDES_FNIRSI : p.instrumento === 'cualquiera' ? [...MAGNITUDES_BRYMEN, ...MAGNITUDES_FNIRSI] : null;
        if (!lista) e.push(`${d}: instrumento desconocido.`);
        else if (!lista.includes(p.magnitud as string))
          e.push(`${d}: ${p.instrumento === 'brymen' ? 'el Brymen' : p.instrumento === 'fnirsi' ? 'el FNIRSI' : 'ninguno de los dos'} no mide «${String(p.magnitud)}» en esta aplicación.`);
        if (typeof p.a !== 'string' || !p.a) e.push(`${d}: falta la serie («a»).`);
        if (!Number.isInteger(p.lecturas) || (p.lecturas as number) < 1 || (p.lecturas as number) > 100) e.push(`${d}: de 1 a 100 lecturas.`);
        if (p.canal !== undefined && p.canal !== 1 && p.canal !== 2) e.push(`${d}: el canal es 1 o 2.`);
        // (app40g, I4: the coupling a trace must have, only for what the FNIRSI's oscilloscope takes)
        if (p.acoplamiento !== undefined && (!['AC', 'DC'].includes(p.acoplamiento as string) || p.instrumento !== 'fnirsi' || !DEL_OSCILOSCOPIO_PLAN.includes(p.magnitud as string)))
          e.push(`${d}: «acoplamiento» (AC o DC) solo va en una medida del osciloscopio del FNIRSI.`);
        // (app40g, point 6: «Vfund» fits the generator's frequency, so the recipe sets it first — a step «generador»
        // before it, or a frequency sweep around it)
        if (p.magnitud === 'Vfund' && !generador)
          e.push(`${d}: «Vfund» se ajusta a la frecuencia del generador: ponga antes un paso «generador» (o mídalo dentro de un barrido de frecuencia).`);
        break;
      }
      case 'barrer':
        if (dentro) e.push(`${d}: no se anida un barrido dentro de otro.`);
        if (!['frecuencia_hz', 'voltios', 'cuenta', 'parte', 'ancho', 'periodos', 'tabla'].includes(p.variable as string)) e.push(`${d}: variable de barrido desconocida («${String(p.variable)}»).`);
        else if (!valoresBarrido(p as unknown as PasoBarrer).length) e.push(`${d}: el barrido no tiene ningún valor válido para «${String(p.variable)}».`);
        else if (p.variable !== 'frecuencia_hz' && !(Array.isArray(p.pasos) && p.pasos.some((q) => (q as Paso)?.accion === 'onda')))
          e.push(`${d}: un barrido de «${String(p.variable)}» necesita un paso «onda» dentro que la use.`);
        e.push(...erroresReceta(p.pasos, String(p.variable), generador).map((x) => `${d}, ${x.charAt(0).toLowerCase()}${x.slice(1)}`));
        break;
      case 'calcular':
        if (!['cociente', 'cociente_pct', 'diferencia_pct', 'db'].includes(p.que as string)) e.push(`${d}: cálculo desconocido.`);
        if (!Array.isArray(p.de) || p.de.length !== 2 || !p.de.every((s) => typeof s === 'string')) e.push(`${d}: un cálculo toma dos series.`);
        if (typeof p.a !== 'string' || !p.a) e.push(`${d}: falta la serie del resultado.`);
        break;
      default:
        e.push(`${d}: acción desconocida («${String(p.accion)}»).`);
    }
  });
  return e;
}

/** Steps the executor goes through: a sweep counts its implicit setting of the generator and its inner steps per value. */
export function contarPasos(pasos: readonly PasoPlan[]): number {
  let n = 0;
  for (const p of pasos) {
    if (p.omitido) continue;
    if (p.paso.accion === 'barrer') n += valoresBarrido(p.paso).length * ((p.paso.variable === 'frecuencia_hz' ? 1 : 0) + contarPasos(p.interiores ?? []));
    else n++;
  }
  return n;
}

/**
 * What the user is asked to measure by hand for a step of an instrument the bench does not use. Not «Vfund»: the rms
 * of the fundamental comes from a sine fit on the FNIRSI's trace that no meter shows, so a recipe that needs it is not
 * realisable without the FNIRSI (planificar; app40g, point 6).
 */
function textoMedirManual(p: PasoMedir, instrumento: Instrumento): string {
  const que =
    p.magnitud === 'Hz'
      ? 'la frecuencia'
      : p.magnitud === 'Vpp'
        ? 'la tensión de pico a pico'
        : p.magnitud === 'Vrms' || p.magnitud === 'V AC'
          ? 'la tensión alterna (valor eficaz)'
          : p.magnitud === 'V DC'
            ? 'la tensión continua'
            : `«${p.magnitud}»`;
  return `Su banco no usa ${NOMBRE_INSTRUMENTO[instrumento]}: mida ${que} con el aparato que tenga y escriba la lectura. Quedará anotada como escrita a mano.`;
}

/** The magnitudes only the FNIRSI connected to the app can give: none is shown on a meter's display (app40g, point 6). */
const SOLO_FNIRSI_CONECTADO: Record<string, string> = {
  Vfund: 'el valor eficaz de la fundamental, que la aplicación ajusta en la traza del osciloscopio del FNIRSI (práctica M.1)',
};

/** A step anywhere in the recipe that only the FNIRSI connected to the app can take, or null. */
function soloFnirsi(pasos: readonly Paso[]): PasoMedir | null {
  for (const p of pasos) {
    if (p.accion === 'medir' && SOLO_FNIRSI_CONECTADO[p.magnitud]) return p;
    if (p.accion === 'barrer') {
      const q = soloFnirsi(p.pasos);
      if (q) return q;
    }
  }
  return null;
}

/** The instrument a step «medir» uses by default with this bench (the recipe's; «cualquiera»: the Brymen when it can). */
function recomendado(p: PasoMedir, e: EleccionInstrumentos): Instrumento {
  if (p.instrumento !== 'cualquiera') return p.instrumento;
  const posibles = posiblesPara(p.magnitud).filter((k) => e[k]);
  return posibles.includes('brymen') ? 'brymen' : (posibles[0] ?? (MAGNITUDES_BRYMEN.includes(p.magnitud) ? 'brymen' : 'fnirsi'));
}

/**
 * The measurements of a recipe whose instrument the user may choose: with both instruments in the bench, every
 * «medir» of a quantity both meters take (the FNIRSI through its multimeter). Keys: the step's place, 1-based.
 */
export function medidasElegibles(receta: readonly Paso[] | null, e: EleccionInstrumentos, prefijo = ''): MedidaElegible[] {
  if (!receta || !e.fnirsi || !e.brymen) return [];
  const r: MedidaElegible[] = [];
  receta.forEach((p, k) => {
    const clave = `${prefijo}${k + 1}`;
    if (p.accion === 'barrer') r.push(...medidasElegibles(p.pasos, e, `${clave}.`));
    else if (p.accion === 'medir') {
      const posibles = posiblesPara(p.magnitud).filter((x) => x === 'brymen' || SUSTITUYE_BRYMEN.includes(p.magnitud));
      if (posibles.length === 2) r.push({ clave, magnitud: p.magnitud, a: p.a, recomendado: recomendado(p, e), posibles });
    }
  });
  return r;
}

interface Contexto {
  e: EleccionInstrumentos;
  porMedida: Record<string, Instrumento>;
  cambios: string[];
  /** The recipe uses the FNIRSI's generator (a step «generador», «onda» or a sweep). */
  conGenerador: boolean;
  /** A measurement was moved to the FNIRSI's multimeter. */
  alMultimetro: boolean;
  /** The set-up without the Brymen was already asked for (once per recipe). */
  montajeDicho: boolean;
}

function usaGenerador(pasos: readonly Paso[]): boolean {
  return pasos.some((p) => p.accion === 'generador' || p.accion === 'onda' || p.accion === 'barrer' || (p.accion === 'modo' && p.modo === 'generador'));
}

function planificarPasos(pasos: readonly Paso[], c: Contexto, prefijo = ''): PasoPlan[] {
  const { e, cambios } = c;
  const r: PasoPlan[] = [];
  // (only the FNIRSI with its generator in the recipe: how its own probes take the Brymen's place, said once)
  const montaje = () => {
    if (c.montajeDicho || e.brymen || !c.conGenerador) return;
    c.montajeDicho = true;
    r.push({ paso: { accion: 'manual', texto: MONTAJE_SIN_BRYMEN }, sustituye: 'El montaje con las puntas del FNIRSI en lugar de las del Brymen.' });
  };
  pasos.forEach((paso, k) => {
    const clave = `${prefijo}${k + 1}`;
    switch (paso.accion) {
      case 'modo':
        if (e.fnirsi) r.push({ paso });
        else {
          cambios.push(`Se omite poner el FNIRSI en ${NOMBRE_MODO[paso.modo]}: su banco no lo usa.`);
          r.push({ paso, omitido: 'Su banco no usa el FNIRSI.' });
        }
        return;
      case 'brymen':
        if (e.brymen) r.push({ paso });
        else if (e.fnirsi && SUSTITUYE_BRYMEN.includes(paso.funcion)) {
          // (owner, 3-dic 18:35: the FNIRSI's multimeter stands in for the Brymen)
          cambios.push(`Su banco no usa el Brymen: «${paso.funcion}» lo mide el multímetro del FNIRSI, y se le pide que lo ponga en el multímetro.`);
          montaje();
          r.push({ paso: { accion: 'modo', instrumento: 'fnirsi', modo: 'multimetro' }, sustituye: `En lugar de poner el Brymen en ${paso.funcion}: el multímetro del FNIRSI, en ${paso.funcion}.` });
          c.alMultimetro = true;
        } else {
          cambios.push(`Se omite poner el Brymen en ${paso.funcion}: su banco no lo usa.`);
          r.push({ paso, omitido: 'Su banco no usa el Brymen.' });
        }
        return;
      case 'generador':
        if (e.fnirsi) r.push({ paso });
        else {
          cambios.push(`El generador a ${paso.frecuencia_hz} Hz lo pone usted con el suyo: la frecuencia de la gráfica será la pedida, no la medida.`);
          r.push({ paso, manual: { texto: `Ponga su generador de señales en ${paso.frecuencia_hz} Hz y pulse «Hecho».` } });
        }
        return;
      case 'onda': {
        if (e.fnirsi) r.push({ paso });
        else {
          const t = tablaDeOnda(paso.tabla);
          cambios.push(`La onda ${t?.nombre ?? paso.tabla} la pone usted en su generador.`);
          r.push({ paso, manual: { texto: `Ponga en su generador de señales una onda ${t?.nombre ?? paso.tabla} y pulse «Hecho».` } });
        }
        return;
      }
      case 'medir': {
        const pedido = c.porMedida[clave];
        let quien = recomendado(paso, e);
        if (pedido && e[pedido] && posiblesPara(paso.magnitud).includes(pedido) && (pedido === 'brymen' || SUSTITUYE_BRYMEN.includes(paso.magnitud) || quien === 'fnirsi')) quien = pedido;
        // (only the FNIRSI in the bench: its multimeter takes what it can of the Brymen's)
        if (!e[quien] && quien === 'brymen' && e.fnirsi && SUSTITUYE_BRYMEN.includes(paso.magnitud)) quien = 'fnirsi';
        const resuelto: PasoMedir = { ...paso, instrumento: quien };
        if (!e[quien]) {
          cambios.push(`La medida de ${NOMBRE_INSTRUMENTO[quien]} («${paso.magnitud}», serie «${paso.a}») la escribe usted.`);
          r.push({ paso: resuelto, manual: { texto: textoMedirManual(paso, quien), anotar: { a: paso.a, magnitud: paso.magnitud } } });
          return;
        }
        if (quien === 'fnirsi' && paso.instrumento !== 'fnirsi' && SUSTITUYE_BRYMEN.includes(paso.magnitud)) {
          const porque = paso.instrumento === 'brymen' ? (e.brymen ? 'usted lo eligió para esta medida' : 'su banco no usa el Brymen') : 'la receta deja elegir';
          cambios.push(`«${paso.magnitud}» (serie «${paso.a}») lo mide el multímetro del FNIRSI: ${porque}.`);
          montaje();
          r.push({ paso: { accion: 'modo', instrumento: 'fnirsi', modo: 'multimetro' }, sustituye: `Antes de medir «${paso.magnitud}» con el multímetro del FNIRSI.` });
          r.push({ paso: resuelto, sustituye: `El multímetro del FNIRSI en lugar ${paso.instrumento === 'brymen' ? 'del Brymen' : 'de cualquiera de los dos'}.` });
          c.alMultimetro = true;
          return;
        }
        r.push({ paso: resuelto });
        return;
      }
      case 'barrer':
        // (the set-up before the sweep, not at each of its points)
        if (e.fnirsi && paso.pasos.some((q) => (q.accion === 'brymen' && SUSTITUYE_BRYMEN.includes(q.funcion)) || (q.accion === 'medir' && q.instrumento !== 'fnirsi' && SUSTITUYE_BRYMEN.includes(q.magnitud))))
          montaje();
        if (!e.fnirsi && paso.variable === 'frecuencia_hz') cambios.push('En cada punto del barrido le pedirá que ponga usted la frecuencia en su generador.');
        r.push({ paso, interiores: planificarPasos(paso.pasos, c, `${clave}.`) });
        return;
      default:
        r.push({ paso });
    }
  });
  return r;
}

/**
 * The recipe of a figure planned for the chosen instruments: not realisable when it has none, when it is malformed,
 * when the bench uses no instrument, or when it lacks one the figure requires. A Brymen the figure does not require is
 * replaced by the FNIRSI's multimeter where it takes the quantity (owner, 3-dic 18:35). `porMedida`: the instrument the user
 * chose for a measurement (medidasElegibles' keys).
 */
export function planificar(f: Pick<FiguraMedida, 'receta' | 'requiere' | 'sin_receta'>, e: EleccionInstrumentos, porMedida: Record<string, Instrumento> = {}): PlanReceta {
  const no = (motivo: string): PlanReceta => ({ realizable: false, motivo, pasos: [], cambios: [], total: 0 });
  if (!f.receta) return no(f.sin_receta?.trim() || 'Esta figura no tiene receta: no se puede volver a medir con la aplicación.');
  const errores = erroresReceta(f.receta);
  if (errores.length) return no(`La receta tiene errores: ${errores.join(' ')}`);
  if (!e.fnirsi && !e.brymen) return no('Su banco no tiene ningún instrumento elegido: elija el FNIRSI, el Brymen o los dos en «Banco».');
  // («requiere» names an instrument nothing replaces, e.g. the Brymen as the reference the FNIRSI is compared with: then
  // its multimeter does not stand in for it)
  const faltan = (['fnirsi', 'brymen'] as const).filter((k) => f.requiere[k] && !e[k]);
  if (faltan.length) {
    const usa = e.fnirsi ? 'solo el FNIRSI' : 'solo el Brymen';
    const porque = faltan.includes('brymen') && e.fnirsi ? ' (aquí el Brymen es la referencia: el multímetro del FNIRSI no lo sustituye)' : '';
    return no(`No se puede con este banco: esta medida necesita ${faltan.map((k) => NOMBRE_INSTRUMENTO[k]).join(' y ')} y su banco usa ${usa}${porque}.`);
  }
  // (app40g, point 6: what no meter shows is not asked by hand: without the FNIRSI the recipe is not realisable)
  const solo = e.fnirsi ? null : soloFnirsi(f.receta);
  if (solo) return no(`No se puede con este banco: «${solo.magnitud}» es ${SOLO_FNIRSI_CONECTADO[solo.magnitud]}, y su banco no usa el FNIRSI.`);
  const c: Contexto = { e, porMedida, cambios: [], conGenerador: usaGenerador(f.receta), alMultimetro: false, montajeDicho: false };
  const pasos = planificarPasos(f.receta, c);
  if (c.alMultimetro && c.conGenerador) c.cambios.push(GENERADOR_EN_MULTIMETRO);
  return { realizable: true, motivo: '', pasos, cambios: c.cambios, total: contarPasos(pasos) };
}
