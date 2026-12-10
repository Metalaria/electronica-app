// 4.0 (app40b): the class's model as the measurement-and-design blocks evaluate it again and again (a Monte Carlo of a
// thousand boards, the search over the inventory's combinations): the lesson model of the guide 1.1 §3.2 — values
// and calculations in the calculators' language (componentes/calculadoras/expresion.ts), `si/entonces/sino` with a
// switch — compiled once. It takes the compiled form (with `orden`, as lib/leccion11/modelo.ts) or the YAML's (without
// it: the calculations are sorted by what each one uses). Pure: runs in Node.

import { analizar, compilar, compilarNodo, variablesDe, type Funcion } from '../../../componentes/calculadoras/expresion.ts';

export type Valores = Record<string, number>;

export interface ModeloLigero {
  valores: Record<string, { valor: number; unidad?: string } | number>;
  calculos: Record<string, { expr?: string; si?: string; entonces?: string; sino?: string; unidad?: string }>;
  orden?: string[];
}

export interface ModeloEvaluable {
  /** Values + every calculation, for these values (missing values take the model's). */
  evaluar(v: Valores): Valores;
  /** Any expression of the model's names (compiled once). */
  expresion(texto: string): Funcion;
  /** The SI unit of a value or a calculation ('' when the model does not say). */
  unidad(id: string): string;
  ids: string[];
}

function usa(c: ModeloLigero['calculos'][string]): string[] {
  const s = new Set<string>();
  for (const t of [c.expr, c.entonces, c.sino]) if (t) variablesDe(analizar(t), s);
  if (c.si) s.add(c.si);
  return [...s];
}

/** The calculations in an order where each one only uses values and calculations before it; throws on a cycle. */
export function ordenar(m: ModeloLigero): string[] {
  if (m.orden?.length === Object.keys(m.calculos).length) return m.orden;
  const pendientes = new Map(Object.entries(m.calculos).map(([id, c]) => [id, usa(c).filter((x) => x in m.calculos && x !== id)]));
  const orden: string[] = [];
  const hechos = new Set<string>();
  while (pendientes.size) {
    const listos = [...pendientes].filter(([, deps]) => deps.every((d) => hechos.has(d))).map(([id]) => id);
    if (!listos.length) throw new Error(`el modelo tiene un ciclo entre ${[...pendientes.keys()].join(', ')}`);
    for (const id of listos.sort()) {
      orden.push(id);
      hechos.add(id);
      pendientes.delete(id);
    }
  }
  return orden;
}

const cache = new WeakMap<object, ModeloEvaluable>();

export function compilarLigero(m: ModeloLigero): ModeloEvaluable {
  const hecho = cache.get(m);
  if (hecho) return hecho;
  const orden = ordenar(m);
  const pasos = orden.map((id) => {
    const c = m.calculos[id]!;
    if (c.si) {
      const a = compilar(c.entonces!);
      const b = compilar(c.sino!);
      const si = c.si;
      return [id, (e: Valores) => ((e[si] ?? 0) !== 0 ? a(e) : b(e))] as const;
    }
    return [id, compilar(c.expr!)] as const;
  });
  const base: Valores = {};
  for (const [id, v] of Object.entries(m.valores)) base[id] = typeof v === 'number' ? v : v.valor;
  const r: ModeloEvaluable = {
    evaluar(v) {
      const e: Valores = { ...base, ...v };
      for (const [id, f] of pasos) e[id] = f(e);
      return e;
    },
    expresion: (t) => compilarNodo(analizar(t)),
    unidad(id) {
      const v = m.valores[id];
      if (v !== undefined) return typeof v === 'number' ? '' : (v.unidad ?? '');
      return m.calculos[id]?.unidad ?? '';
    },
    ids: [...Object.keys(m.valores), ...orden],
  };
  cache.set(m, r);
  return r;
}
