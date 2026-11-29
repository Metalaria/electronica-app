// 2.3 (montajes23): «Montar en su protoboard», the steps of a real assembly from the SAME plan as the virtual guide
// (montajes.ts): one step per screen, in this order — what is needed; each rail the layout uses checked end to end with
// the meter (the first thing: the manufacturer's drawing shows each rail as one strip, but it is the user's own board);
// the parts and wires in the virtual guide's order, with each check before power where the plan puts it (a chip goes
// in after the checks that it would spoil); the power leads; the readings after power, with a change of the assembly
// where the practice makes one; and the bench for what only the oscilloscope shows.
// Plain TypeScript (the page and the Node tests share it).

import { comprobacionesRiel, esperado, type Esperado } from './comprobar-montaje.ts';
import {
  CABLE_PLACA,
  clavesEquipos,
  hueco,
  huecosPaso,
  materialDe,
  MONTAJE,
  NOMBRE_PLACA,
  rielDe,
  rielesUsados,
  textoHueco,
  textoRiel,
  textoRealPieza,
  type ComprobacionDef,
  type MedidaDef,
  type MontajePractica,
} from './montajes.ts';
import type { Pt } from './tipos.ts';

export type PasoReal =
  | { tipo: 'inicio'; clave: 'inicio'; titulo: string; texto: string; material: string[] }
  | { tipo: 'comprobacion'; clave: string; titulo: string; texto: string; def: ComprobacionDef; esp: Esperado; agujeros: Pt[]; riel: boolean }
  | { tipo: 'montar'; clave: string; titulo: string; texto: string; porQue: string; agujeros: Pt[] }
  | { tipo: 'alimentar'; clave: string; titulo: string; texto: string; porQue: string; agujeros: Pt[]; aviso: string | null }
  | { tipo: 'cambio'; clave: string; titulo: string; texto: string; agujeros: Pt[]; de: Pt; a: Pt }
  | { tipo: 'medida'; clave: string; titulo: string; texto: string; def: MedidaDef; agujeros: Pt[]; nominal: number | null }
  | { tipo: 'banco'; clave: 'banco'; titulo: string; texto: string; agujeros: Pt[] }
  | { tipo: 'fin'; clave: 'fin'; titulo: string; texto: string };

const FUNCION: Record<Esperado['funcion'], string> = {
  continuidad: 'Brymen en continuidad (o en Ω)',
  ohmios: 'Brymen en Ω',
  diodo: 'Brymen en prueba de diodos',
  capacidad: 'Brymen en capacidad',
};

function textoComprobacion(c: ComprobacionDef, e: Esperado): string {
  const punta = (h: string) => textoHueco(hueco(h));
  const deb =
    e.olVale
      ? 'Debe marcar OL o un valor que sube hasta OL: no hay unión.'
      : e.funcion === 'continuidad'
        ? 'Debe marcar casi 0 Ω (unos pocos ohmios a lo sumo, con el pitido).'
        : e.funcion === 'diodo'
          ? 'Debe marcar la tensión directa de un diodo de silicio, entre 0,3 y 0,9 V.'
          : '';
  return `${FUNCION[e.funcion]}: punta roja en ${punta(c.roja)}${rielDe(hueco(c.roja)) ? ',' : ''} y negra en ${punta(c.negra)}. ${deb}`.trim();
}

function pasoComprobacion(c: ComprobacionDef, e: Esperado, riel: boolean): PasoReal {
  const r = riel ? rielDe(hueco(c.roja)) : null;
  const texto = r
    ? `${FUNCION.continuidad}: punta roja en el primer agujero ${textoRiel(r).replace(/^el /, 'del ')}, a la altura de la fila ${hueco(c.roja)[0]}, y negra en el último, a la altura de la fila ${hueco(c.negra)[0]}. Debe marcar casi 0 Ω (unos pocos ohmios a lo sumo, con el pitido). El dibujo del fabricante muestra cada carril de una pieza, pero esto comprueba el de su placa.`
    : textoComprobacion(c, e);
  return { tipo: 'comprobacion', clave: `k:${c.id}`, titulo: `Compruebe ${c.que}`, texto, def: c, esp: e, agujeros: [hueco(c.roja), hueco(c.negra)], riel };
}

/** Nominal supply of a layout (its bench supply's DC value), or null. */
export function nominalFuente(m: MontajePractica): number | null {
  const f = m.equipos.find((e) => e.equipo === 'fuente');
  const v = f ? Number((f.campos['dc'] ?? '').replace(',', '.')) : NaN;
  return Number.isFinite(v) ? v : null;
}

/** The steps of the real guide of practice `n`. */
export function pasosReales(n: number): PasoReal[] {
  const m = MONTAJE.get(n);
  if (!m) return [];
  const pasos: PasoReal[] = [];
  pasos.push({
    tipo: 'inicio',
    clave: 'inicio',
    titulo: `Práctica ${m.n}: ${m.titulo}`,
    texto: `Montaje en su ${NOMBRE_PLACA}, en vertical como en su foto: la fila 1 arriba, las columnas a–e a la izquierda y f–j a la derecha. Cada carril se nombra por su lado y su signo, como está impreso. Use ${CABLE_PLACA}, el que indica la caja de la placa. Conecte el Brymen real (o anote a mano lo que lea) para las comprobaciones.`,
    material: materialDe(m),
  });
  for (const c of comprobacionesRiel(rielesUsados(m))) pasos.push(pasoComprobacion(c, esperado(m, c), true));
  const pendientes = [...m.comprobaciones];
  const sacarAntes = (clave: string | null) => {
    for (let i = 0; i < pendientes.length; ) {
      const c = pendientes[i]!;
      if ((clave !== null && c.antesDe === clave) || (clave === null && true)) {
        pasos.push(pasoComprobacion(c, esperado(m, c), false));
        pendientes.splice(i, 1);
      } else i++;
    }
  };
  for (const k of m.orden) {
    sacarAntes(k);
    const p = m.piezas.find((x) => x.nombre === k);
    const w = m.cables.find((x) => x.clave === k);
    const titulo = p ? `Coloque ${p.nombre}` : m.chip && m.chip.nombre === k ? `Coloque ${m.chip.nombre}` : w ? 'Tienda un cable' : k;
    const porQue = p?.porQue ?? (m.chip && m.chip.nombre === k ? m.chip.porQue : (w?.porQue ?? ''));
    pasos.push({ tipo: 'montar', clave: k, titulo, texto: textoRealPieza(m, k), porQue, agujeros: huecosPaso(m, k) });
  }
  sacarAntes(null);
  for (const k of clavesEquipos(m)) {
    const e = m.equipos.find((x) => x.cables.some((w) => w.clave === k))!;
    const i = e.cables.findIndex((w) => w.clave === k);
    pasos.push({
      tipo: 'alimentar',
      clave: k,
      titulo: e.equipo === 'fuente' ? 'Alimente el circuito' : e.equipo === 'transformador' ? 'Conecte el secundario' : e.equipo === 'arduino' ? 'Conecte el Arduino' : 'Conecte el generador',
      texto: textoRealPieza(m, k),
      porQue: e.porQue[i] ?? '',
      agujeros: huecosPaso(m, k),
      aviso: i === 0 ? (e.equipo === 'fuente' ? 'Encienda la fuente solo cuando sus dos cables estén puestos.' : (m.avisoReal ?? null)) : null,
    });
  }
  const nominal = nominalFuente(m);
  for (const x of m.medidas) {
    if (x.cambio) {
      const w = m.cables.find((c) => c.clave === x.cambio!.clave)!;
      const de = hueco(x.cambio.de);
      const a = hueco(x.cambio.a);
      pasos.push({ tipo: 'cambio', clave: `c:${x.id}`, titulo: 'Cambie un cable', texto: x.cambio.texto, agujeros: [hueco(w.de), a], de, a });
    }
    pasos.push({
      tipo: 'medida',
      clave: `m:${x.id}`,
      titulo: `Mida ${x.que.replace(/<[^>]+>/g, '')}`,
      texto: `Brymen (o el multímetro del FNIRSI) en V⎓: punta roja en ${textoHueco(hueco(x.roja))}${rielDe(hueco(x.roja)) ? ',' : ''} y negra en ${textoHueco(hueco(x.negra))}.`,
      def: x,
      agujeros: [hueco(x.roja), hueco(x.negra)],
      nominal,
    });
  }
  pasos.push({ tipo: 'banco', clave: 'banco', titulo: 'En el banco de la práctica', texto: m.banco, agujeros: m.sondas.map((s) => hueco(s.hueco)) });
  pasos.push({
    tipo: 'fin',
    clave: 'fin',
    titulo: 'Montaje terminado',
    texto: `Su práctica ${m.n} está montada y comprobada en su protoboard.`,
  });
  return pasos;
}
