// 3.0 (owner's point 2): the guided assembly of a circuit of the schematic editor on the reader's REAL breadboard. The
// practices of chapter 21 have their hand-made plans on his ELEGOO board (componentes/protoboard/montajes.ts, the 2.3
// guides «Montar en su protoboard» and «Monta este circuito», which the flow links to); a circuit of the editor has
// none, so its plan is the virtual guide's own (componentes/protoboard: the automatic placement colocacion.ts, then
// guia.ts planDeMontaje), told one step per screen: the leads and rail bridges the virtual board starts with, then
// each part and wire in the guide's order. The hole names are the virtual board's (rows and letters, as printed on a
// breadboard); the page says that what matters is that each leg goes to the strip of its node. Pure: runs in Node.

import { circuitoDeDocumento } from '../../componentes/protoboard/fuentes.ts';
import { colocarCircuito } from '../../componentes/protoboard/colocacion.ts';
import { verificarMontaje } from '../../componentes/protoboard/verificar.ts';
import { nombreHueco, planDeMontaje } from '../../componentes/protoboard/guia.ts';
import type { DocumentoEsquema } from '../../componentes/editor/tipos.ts';

export interface PasoMontaje {
  clave: string;
  titulo: string;
  texto: string;
  porQue: string;
}

export interface MontajeEditor {
  pasos: PasoMontaje[];
  /** What the automatic placement says (a part it could not place…). */
  notas: string[];
}

/** The real assembly of an editor drawing: the virtual guide's plan, one step per screen. */
export function montajeDeEsquema(doc: DocumentoEsquema): MontajeEditor {
  const r = colocarCircuito(circuitoDeDocumento(doc, { tipo: 'editor' }));
  const problemas = verificarMontaje(r.doc);
  const notas = problemas.length ? [...r.notas, `La colocación automática no ha podido reproducir todo el esquema (${problemas.slice(0, 2).join('; ')}).`] : [...r.notas];
  const plan = planDeMontaje(r.doc, doc.titulo || 'Circuito del editor');
  const pasos: PasoMontaje[] = [];
  const previos = plan.inicio.cables;
  if (previos.length)
    pasos.push({
      clave: 'inicio',
      titulo: 'Los puentes de los carriles y los cables de la fuente o del generador',
      texto: previos.map((w) => `Un cable desde ${nombreHueco(plan.objetivo, w.a)} hasta ${nombreHueco(plan.objetivo, w.b)}.`).join('\n'),
      porQue: 'Es lo que la protoboard virtual ya trae puesto al empezar: la alimentación (o la señal) llega a los carriles y a las tiras del circuito.',
    });
  for (const p of plan.pasos) {
    if (p.tipo === 'simular') continue;
    pasos.push({ clave: p.clave, titulo: p.tipo === 'pieza' ? `Coloque ${p.pieza.comp.nombre}` : 'Tienda un cable', texto: p.texto.replace(/: toque un agujero y luego el otro\.$/, '.'), porQue: p.porQue });
  }
  return { pasos, notas };
}
