// 2.3 (fnirsi23): the seven lessons «Aprenda a usar el FNIRSI 2C53T» done in Node on the simulated FNIRSI
// (componentes/instrumentos/fnirsi/logica.svelte.ts, the runes compiled by tests/laboratorio11/registrar.mjs): each
// exploration card starts as its view does (fnirsiInicial.ts), its goal must not be met at the start, and the keys of
// its «solucion» must meet it. Also: the lists that lib/leccion12/instrumento/aparatos/fnirsi.ts repeats are the
// simulated instrument's. Prints one JSON object; tests/lecciones11-fnirsi-unidad.spec.ts asserts it.
//   node --no-warnings --import ./tests/laboratorio11/registrar.mjs tests/fnirsi23/logica-node.ts
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { ENTRADAS_DMM, FN_DMM_LISTA, Fnirsi, MEDIDAS_FNIRSI, MODOS_PANTALLA } from '../../src/componentes/instrumentos/fnirsi/logica.svelte.ts';
import { muestraForma } from '../../src/componentes/instrumentos/fnirsi/dibujo.ts';
import { DIV_H } from '../../src/componentes/instrumentos/motor/osciloscopio.ts';
import { aplicarInicial } from '../../src/componentes/leccion12/instrumento/fnirsiInicial.ts';
import { senalParaBrymen, type SenalBm } from '../../src/lib/leccion12/instrumento/aparatos/brymen.ts';
import {
  ENTRADAS_FN,
  FUNCIONES_FN,
  MEDIDAS_IDS_FN,
  MODOS_FN,
  serieFn,
  variablesFnirsi,
  type FnirsiLegible,
  type SenalFn,
} from '../../src/lib/leccion12/instrumento/aparatos/fnirsi.ts';
import { condicionInstrumento, widgetInstrumentoDe } from '../../src/lib/leccion12/instrumento/widget.ts';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const FUENTES = path.join(AQUI, '..', '..', '..', 'contenido', 'lecciones11', 'fnirsi');

const r: Record<string, unknown> = {};

// ---------------------------------------------------------------- the repeated lists
r.listas = {
  funciones: { aparato: FUNCIONES_FN, logica: FN_DMM_LISTA.map((x) => x.id) },
  medidas: { aparato: MEDIDAS_IDS_FN, logica: MEDIDAS_FNIRSI.map((x) => x.id) },
  entradas: { aparato: ENTRADAS_FN.length, logica: ENTRADAS_DMM.length },
  // (each multimeter entry's first function, which is what it is named after)
  primeras: ENTRADAS_DMM.map((e) => e[0]),
  modos: { aparato: MODOS_FN, logica: MODOS_PANTALLA.map((m) => m.id).filter((m) => m !== 'config') },
};

// ---------------------------------------------------------------- one card on the simulated instrument
type Paso = string | { cursores: [number, number] };

function montar(widget: { senal: unknown; inicial?: unknown }) {
  const f = new Fnirsi();
  const senal = widget.senal as unknown as SenalFn;
  aplicarInicial(f, widget.inicial as Record<string, unknown> | undefined, senal);
  const entradas = () => {
    const fin = 2.4 * DIV_H * f.sDiv;
    return { e: [senal.ch1 ?? null, senal.ch2 ?? null].map((o) => serieFn(o, fin, f.dds, muestraForma)), fin };
  };
  const paso = () => {
    if (f.modo === 'osc') {
      const { e, fin } = entradas();
      f.adquirir(e, 0, fin);
    } else if (f.modo === 'dmm') f.leerDmm(senal.dmm ? senalParaBrymen(senal.dmm as unknown as SenalBm, f.modeloDmm()) : { v: 0, i: 0 });
  };
  // The drawn keys (Fnirsi.svelte `accion`), as the reader presses them.
  const tecla = (id: string) => {
    const larga = id.endsWith('-larga');
    const k = larga ? id.slice(0, -6) : id;
    f.anotar(id);
    switch (k) {
      case 'move': return larga ? f.moveLargo() : f.pulsarMove();
      case 'select': return larga ? f.accesoRapido('osc') : f.pulsarSelect();
      case 'trigger': return larga ? f.accesoRapido('gen') : f.pulsarTrigger();
      case 'prm': return larga ? f.prmLargo() : f.pulsarPrm();
      case 'ch1': return f.pulsarCanal(0);
      case 'ch2': return f.pulsarCanal(1);
      case 'auto': {
        if (f.modo === 'dmm') return f.autoDmm();
        if (f.modo !== 'osc') return;
        const fr = [senal.ch1, senal.ch2].map((o) => (o === 'generador' ? (f.dds.salida ? f.dds.frecuencia : 0) : (o?.f ?? 0))).filter((x) => x > 0);
        return f.pulsarAuto(entradas().e, fr.length ? Math.min(...fr) : null);
      }
      case 'menu': return larga ? f.menuLargo() : f.pulsarMenu();
      case 'run':
        if (larga) f.azulLarga();
        else f.pulsarRun();
        return;
      case 'arriba': return f.vertical(1);
      case 'abajo': return f.vertical(-1);
      case 'izq': return f.horizontal(-1);
      case 'der': return f.horizontal(1);
      default: throw new Error(`tecla desconocida: ${id}`);
    }
  };
  const hacer = (p: Paso) => {
    if (typeof p === 'string') tecla(p);
    // (the cursors are dragged on the drawn screen)
    else f.cur = { a: p.cursores[0], b: p.cursores[1] };
    paso();
  };
  paso();
  return { f, hacer, vars: () => variablesFnirsi(f as unknown as FnirsiLegible) };
}

const n = (k: number, t: string) => Array<string>(k).fill(t);
/** The keys of each exploration card's «solucion», as a reader presses them. */
const SOLUCIONES: Record<string, Paso[]> = {
  'fnirsi-primer-contacto/explore-modos': ['menu-larga'],
  'fnirsi-primer-contacto/explore-multimetro': ['menu-larga', 'izq', 'run'],
  'fnirsi-primer-contacto/explore-generador': ['menu-larga', 'der', 'der', 'run'],
  'fnirsi-primer-contacto/explore-acceso': ['trigger-larga'],
  'fnirsi-flechas/explore-select': ['select'],
  'fnirsi-flechas/explore-agrandar': ['abajo', 'abajo'],
  'fnirsi-flechas/explore-base': ['der', 'der', 'der'],
  'fnirsi-flechas/explore-posicion': ['select', ...n(13, 'arriba')],
  'fnirsi-flechas/explore-nivel': ['select', 'select', 'arriba'],
  'fnirsi-flechas/explore-move': ['move', 'abajo'],
  'fnirsi-flechas/explore-auto': ['auto'],
  // (the drawing turns a channel on when its panel opens; the card's goal holds either way)
  'fnirsi-paneles/explore-ch2': ['ch2'],
  'fnirsi-paneles/explore-ac': ['ch1', 'abajo', 'abajo', 'der', 'menu'],
  'fnirsi-paneles/explore-sonda': ['ch1', 'abajo', 'der'],
  'fnirsi-paneles/explore-disparo': ['trigger', 'abajo', 'der', 'abajo', 'der'],
  'fnirsi-paneles/explore-medidas': ['prm', ...n(10, 'abajo'), 'der'],
  'fnirsi-paneles/explore-ocultar': ['prm-larga'],
  'fnirsi-pantalla/explore-stop': ['run'],
  'fnirsi-pantalla/explore-canal-disparo': ['trigger', 'abajo', 'abajo', 'der'],
  'fnirsi-pantalla/explore-escala': ['ch1', 'abajo', 'der', 'abajo', 'abajo', 'abajo', 'der'],
  'fnirsi-multimetro/explore-entrada': ['der'],
  'fnirsi-multimetro/explore-alterna': ['move'],
  'fnirsi-multimetro/explore-diodo': ['der', 'move'],
  'fnirsi-multimetro/explore-auto': ['auto'],
  'fnirsi-multimetro/explore-pequena': ['der'],
  'fnirsi-multimetro/explore-hold': ['run'],
  'fnirsi-generador/explore-onda': ['arriba'],
  'fnirsi-generador/explore-cifra': ['run', 'run', 'izq', 'izq', 'arriba'],
  'fnirsi-generador/explore-salida': ['run-larga'],
  'fnirsi-avanzado/explore-single': ['trigger', 'der', 'der', 'menu', 'run'],
  'fnirsi-avanzado/explore-cursores': ['menu', 'abajo', 'der', { cursores: [-2.5, 2.5] }],
  'fnirsi-avanzado/explore-xy': ['menu', 'abajo', 'abajo', 'der'],
  'fnirsi-avanzado/explore-fft': ['ch1', 'abajo', 'abajo', 'abajo', 'der', 'menu'],
};

interface Tarjeta {
  id: string;
  tipo: string;
  widget?: Record<string, unknown>;
  objetivo?: { condiciones: Record<string, unknown>[] };
}

function cumple(conds: Record<string, unknown>[], w: NonNullable<ReturnType<typeof widgetInstrumentoDe>>, v: Record<string, number>): string[] {
  const fallan: string[] = [];
  for (const c of conds) {
    const q = condicionInstrumento(c, w, false);
    if (typeof q === 'string') {
      fallan.push(`error: ${q}`);
      continue;
    }
    const x = v[q.valor];
    if (x === undefined || Number.isNaN(x) || (q.min != null && x < q.min) || (q.max != null && x > q.max)) fallan.push(`${q.valor} = ${x}`);
  }
  return fallan;
}

const lecciones: Record<string, unknown> = {};
const sinSolucion: string[] = [];
for (const fichero of fs.readdirSync(FUENTES).filter((x) => x.endsWith('.yaml')).sort()) {
  const l = YAML.parse(fs.readFileSync(path.join(FUENTES, fichero), 'utf8')) as { leccion: string; tarjetas: Tarjeta[] };
  const nombre = l.leccion.replace(/^fnirsi\//, '');
  for (const t of l.tarjetas) {
    if (t.tipo !== 'explorar' || t.widget?.tipo !== 'instrumento') continue;
    const clave = `${nombre}/${t.id}`;
    const pasos = SOLUCIONES[clave];
    if (!pasos) {
      sinSolucion.push(clave);
      continue;
    }
    const errores: string[] = [];
    const w = widgetInstrumentoDe(t.widget, { e: (m) => errores.push(m) });
    if (!w) {
      lecciones[clave] = { errores };
      continue;
    }
    // (the parsed widget, as the view gets it)
    const m = montar(w as unknown as { senal: unknown; inicial?: unknown });
    const conds = t.objetivo?.condiciones ?? [];
    const alEmpezar = cumple(conds, w, m.vars()).length === 0;
    for (const p of pasos) m.hacer(p);
    lecciones[clave] = { errores, alEmpezar, fallan: cumple(conds, w, m.vars()) };
  }
}
r.lecciones = lecciones;
r.sinSolucion = sinSolucion;
r.soluciones = Object.keys(SOLUCIONES).length;

console.log(JSON.stringify(r));
