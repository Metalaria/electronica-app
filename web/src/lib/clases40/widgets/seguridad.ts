// 4.0 (app40b, owner's point 13): safety and standards when measuring — CAT categories, isolation and grounds, IEC
// 61010 — tied to the instruments of the learner's bench. The texts are the BOOK's: the class cites its blocks and the
// compiler copies their text into the card (contenido/clases40_widgets.py, `textos`); a label the book does not have
// yet (a section edition 4.6 adds) is shown as a reference to that label, never with a text written here. The one
// sentence of the app's own is the owner's note on the FNIRSI's grounds, said wherever the FNIRSI measures. It used to
// say the isolation was not verified; the owner measured it on 10-dic-2026 (FNIRSI off, USB unplugged, Brymen in Ω):
// the multimeter's COM is joined in DC to the USB ground and to the generator's ground (banco-referencia.json, cifras
// fnirsi_com_usb and fnirsi_com_generador, section sec-new-47-cat of edition 4.6). The note says what was measured and
// cites the book's label, not the readings (the book gives them). Pure: runs in Node.

export type InstrumentoSeguridad = 'fnirsi' | 'brymen';

export interface DatosSeguridad {
  /** The book's blocks that say it («capNN#n»), shown in this order. */
  referencias: string[];
  /** The blocks that belong to one instrument (shown with it, and only when the bench uses it). */
  por_instrumento?: Partial<Record<InstrumentoSeguridad, string[]>>;
  /**
   * Labels of the book (a section of edition 4.6), shown as references. In the class file a list of labels; compiled,
   * what the book has of each (its printed number and its part, or `existe: false`).
   */
  etiquetas?: (string | { etiqueta: string; existe: boolean; num?: string; parte?: string })[];
  /** The instruments it is about (default: the ones the bench uses). */
  instrumentos?: InstrumentoSeguridad[];
  /**
   * Added by the compiler: the text of each cited block, the reader's route of its section and (app40f) where it is in
   * the printed book («sección 48.13», «apéndice N»), so the card can show it as a quotation of the book.
   */
  textos?: { clave: string; texto: string; ruta?: string; donde?: string; tu?: boolean }[];
}

/**
 * The forms of «tú» the book uses when it speaks to the reader (app40g, point 4): the pronouns and possessives, and the
 * second-person verbs that appear in the book's measuring texts. A simple, explicit list, the same as the compiler's
 * (contenido/clases40_widgets.py FORMAS_TU; a test checks they agree): imperatives are left out, since «mide» or
 * «conecta» read the same in the third person.
 */
export const FORMAS_TU = [
  'tú', 'tu', 'tus', 'te', 'ti', 'contigo', 'tuyo', 'tuya', 'tuyos', 'tuyas',
  'tienes', 'mides', 'puedes', 'debes', 'haces', 'quieres', 'ves', 'sabes', 'necesitas', 'usas', 'pones', 'conectas', 'montas', 'estás', 'eres', 'vas',
] as const;
const RE_TU = new RegExp(`(?<![\\p{L}\\p{N}])(${FORMAS_TU.join('|')})(?![\\p{L}\\p{N}])`, 'iu');

/** Whether a block of the book speaks to the reader as «tú» (one of FORMAS_TU as a whole word). */
export function usaTu(texto: string): boolean {
  return RE_TU.test(texto);
}

/**
 * The owner's note (ENCARGO_40, point 13; measured 10-dic-2026): the only text of the card that is not the book's. The
 * book's section is cited by its label as `{{num:sec-new-47-cat}}`, which lib/datos.ts conNumerosImpresos turns into its
 * printed number when shown (48.13 in edition 4.6; app40e, arreglo 7): it used to show the raw label.
 */
export const AISLAMIENTO_FNIRSI =
  'Medido por el autor con el FNIRSI apagado (el libro lo recoge en la sección {{num:sec-new-47-cat}}): el COM de su multímetro está unido en continua a la masa del USB y a la masa de su generador. Con el USB conectado a un ordenador, ese COM queda a la masa del ordenador. El FNIRSI no publica categoría de medida: su COM y sus pinzas van siempre a la masa del circuito, lo que va entre dos puntos que no son masa se mide con la resta de dos canales o con el Brymen, y nunca la red. Por eso la aplicación solo le pide medidas respecto a masa y a baja tensión.';

export const NOMBRE_INSTRUMENTO: Record<InstrumentoSeguridad, string> = { fnirsi: 'FNIRSI 2C53T', brymen: 'Brymen BM869s' };

/** The instruments the card speaks of: the class's, else the bench's; the FNIRSI's note goes with the FNIRSI. */
export function instrumentosDe(d: DatosSeguridad, banco: { fnirsi: boolean; brymen: boolean }): InstrumentoSeguridad[] {
  const todos: InstrumentoSeguridad[] = ['fnirsi', 'brymen'];
  const pedidos = d.instrumentos?.length ? d.instrumentos : todos;
  return pedidos.filter((i) => banco[i]);
}

/** The blocks to show: the general ones, then each instrument's (of the instruments shown), without repeats. */
export interface BloqueSeguridad {
  clave: string;
  texto: string;
  /** The reader's route of its section (the compiler's: «#/cap47/sec-47.10»). */
  ruta: string;
  /** Where it is in the printed book («sección 48.13»; '' when the compiled card does not say: app40f). */
  donde: string;
  /** The block speaks to the reader as «tú» (the compiler's `tu`; else found here with usaTu). */
  tu: boolean;
  instrumento: InstrumentoSeguridad | null;
}

/**
 * The caption of a quoted block (app40f, point 8): the card shows the book's own words, marked as a literal quotation
 * of the book with its section, as the formula cards do («Del libro, sección …; las frases entre comillas son
 * literales», componentes/calculadoras/Significa.svelte). The remark that the book speaks to the reader as «tú» goes
 * only with a block that does (app40g, point 4): a block in the impersonal needs no excuse.
 */
export function pieCita(b: Pick<BloqueSeguridad, 'donde'> & { tu?: boolean; texto?: string }): string {
  const tu = b.tu ?? (b.texto !== undefined ? usaTu(b.texto) : false);
  return `Cita literal del libro${b.donde ? `, ${b.donde}` : ''}${tu ? '; el libro trata de tú al lector' : ''}.`;
}

export function bloquesAMostrar(d: DatosSeguridad, instrumentos: readonly InstrumentoSeguridad[]): BloqueSeguridad[] {
  const textos = new Map((d.textos ?? []).map((t) => [t.clave, t]));
  const propias = new Set(Object.values(d.por_instrumento ?? {}).flat());
  const r: BloqueSeguridad[] = [];
  const vistos = new Set<string>();
  const poner = (k: string, instrumento: InstrumentoSeguridad | null) => {
    if (vistos.has(k)) return;
    vistos.add(k);
    const t = textos.get(k);
    const texto = t?.texto ?? '';
    r.push({ clave: k, texto, ruta: t?.ruta ?? `#/${k.split('#')[0]}`, donde: t?.donde ?? '', tu: typeof t?.tu === 'boolean' ? t.tu : usaTu(texto), instrumento });
  };
  for (const k of d.referencias) if (!propias.has(k)) poner(k, null);
  for (const i of instrumentos) for (const k of d.por_instrumento?.[i] ?? []) poner(k, i);
  return r;
}

/** The labels as the compiler left them (a label written as text: not checked yet, shown as a reference). */
export function etiquetasDe(d: DatosSeguridad): { etiqueta: string; existe: boolean; num?: string; parte?: string }[] {
  return (d.etiquetas ?? []).map((e) => (typeof e === 'string' ? { etiqueta: e, existe: false } : e));
}
