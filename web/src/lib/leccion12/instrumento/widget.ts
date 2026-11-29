// 2.3 (brymen23): the widget «instrumento» in the generator and in the shell (GUIA §14). The generator checks the
// instrument exists (aparatos.ts), the card's signal and starting state (through the instrument), and turns each goal
// condition `{ instrumento: <clave>, valor | min/max, rotulo }` into an ordinary condition on the variables the view
// publishes («inst:posicion:vdc», «inst:lectura»…); the shell adds those variables to the card's values from the
// widget's state (EstadoWidget12.instrumento), like a figure's zones. Pure.

import type { Valores } from '../../leccion11/modelo';
import type { EstadoWidget12 } from '../digital/tipos';
import { APARATOS } from './aparatos';
import { PREFIJO_INSTRUMENTO, variableInstrumento, type WidgetInstrumento } from './tipos';

const esObjeto = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const esNumero = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

export function widgetInstrumentoDe(x: Record<string, unknown>, c: { e(m: string): void }): WidgetInstrumento | null {
  const { e } = c;
  for (const k of Object.keys(x)) if (!['tipo', 'aparato', 'senal', 'inicial', 'mandos'].includes(k)) e(`«widget.${k}»: clave desconocida (aparato, senal, inicial)`);
  if (Array.isArray(x.mandos) && x.mandos.length) e('«widget.mandos»: el instrumento no lleva mandos (se maneja con los suyos)');
  const a = APARATOS[String(x.aparato ?? '')];
  if (!a) {
    e(`«widget.aparato»: «${String(x.aparato ?? '')}» no es un instrumento (${Object.keys(APARATOS).join(', ')})`);
    return null;
  }
  const senal = a.senal(x.senal, e);
  const inicial = a.inicial(x.inicial, e);
  if (!senal) return null;
  return { tipo: 'instrumento', aparato: a.id, senal, inicial, mandos: [], ocultar: false };
}

/**
 * A goal condition on the instrument → an ordinary condition. `{ instrumento: posicion, valor: vdc }` (an «opcion»,
 * «marca» or «accion» key: that value, now or once), `{ instrumento: lectura, min, max }` (a «numero» key), and in a
 * hint `no: true` (not yet).
 */
export function condicionInstrumento(y: unknown, w: WidgetInstrumento, enPista: boolean): { valor: string; min?: number; max?: number } | string {
  const a = APARATOS[w.aparato];
  if (!a) return `el instrumento «${w.aparato}» no existe`;
  if (!esObjeto(y) || typeof y.instrumento !== 'string') return `una condición del instrumento es { instrumento: <clave>, valor | min/max, rotulo } (claves: ${Object.keys(a.claves).join(', ')})`;
  for (const k of Object.keys(y)) if (!['instrumento', 'valor', 'min', 'max', 'no', 'rotulo'].includes(k)) return `clave desconocida «${k}» (instrumento, valor, min, max, no, rotulo)`;
  const clave = a.claves[y.instrumento];
  if (!clave) return `«${y.instrumento}» no es una clave del ${a.nombre} (${Object.keys(a.claves).join(', ')})`;
  if (y.no != null && (y.no !== true || !enPista)) return '«no: true» (todavía no) solo va en el «cuando» de una pista';
  if (clave.tipo === 'numero') {
    if (y.valor != null) return `«${y.instrumento}» es un número: { min, max }`;
    if (y.min != null && !esNumero(y.min)) return '«min»: un número';
    if (y.max != null && !esNumero(y.max)) return '«max»: un número';
    if (y.min == null && y.max == null) return `«${y.instrumento}»: con min, max o los dos`;
    if (y.no) return `«no» va con una clave de valores, no con «${y.instrumento}»`;
    return { valor: variableInstrumento(y.instrumento), ...(esNumero(y.min) ? { min: y.min } : {}), ...(esNumero(y.max) ? { max: y.max } : {}) };
  }
  if (y.min != null || y.max != null) return `«${y.instrumento}» no es un número: { valor }`;
  const valor = String(y.valor ?? '');
  if (!clave.valores?.includes(valor)) return `«${valor}» no es un valor de «${y.instrumento}» (${(clave.valores ?? []).join(', ')})`;
  return y.no ? { valor: variableInstrumento(y.instrumento, valor), max: 0 } : { valor: variableInstrumento(y.instrumento, valor), min: 1 };
}

/** The goal must not hold at the start (as far as the instrument can tell without running). */
export function cumpleAlEmpezar(w: WidgetInstrumento, condiciones: { valor: string; min?: number; max?: number }[]): boolean {
  const a = APARATOS[w.aparato];
  const v = a?.variablesIniciales?.(w.inicial);
  if (!v) return false;
  return condiciones.every((c) => {
    const x = v[c.valor];
    if (x === undefined || Number.isNaN(x)) return false;
    return (c.min == null || x >= c.min) && (c.max == null || x <= c.max);
  });
}

/** The variables of the card's instrument now (published by its view). */
export function variablesInstrumento(w12: EstadoWidget12 | undefined): Valores {
  const v: Valores = {};
  for (const [k, x] of Object.entries(w12?.instrumento ?? {})) if (k.startsWith(PREFIJO_INSTRUMENTO)) v[k] = x;
  return v;
}
