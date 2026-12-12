// 4.0 (app40b, owner's point 4): the learner's component inventory — what he really has on his bench, which the
// design blocks («diseno») choose from. A NEW synchronised store, `clases-inventario` (lib/esquemas.ts schema 1,
// registered in lib/sincronizacion/registro.svelte.ts), additive: an older app keeps it in the file untouched.
//
// The owner's real inventory (ENCARGO_40, 10-dic-2026) is the SEED, kept in the code and never written to the store:
// the inventory in force is the seed with the stored items over it, item by item (same id: the stored one wins). So a
// seed item the learner removes is a stored item with `quitado: true`, a value he edits is a stored copy, and two
// devices merge item by item (the newer `t` wins; on equal times the same one on every device). Nothing is lost by
// seeding twice, and a learner who adds nothing synchronises nothing.
//
// What the seed says is only what the owner said, and what the book's appendix M says the author's bench has (a 1 kΩ
// resistor, a ceramic marked 104, a red LED): the resistor values (none above 1 MΩ), the diodes, the bridge
// rectifiers, the transistors and the electrolytics «from 1 µF to 1000 µF, at 25 V and 50 V» — a range whose values in
// between he did not list, so it is kept as a range (`desde`/`hasta`) that the design search only uses when the class
// asks for a series inside it, and says so. Tolerances and quantities are not known (null): the class's tolerance is
// used and the learner can write his own.
//
// The kinds also hold what the owner may add later (second review of 4.0; no value is written here until he gives
// them): potentiometers by value and law (linear or logarithmic), ceramic capacitors by value (a capacitor with
// `dielectrico: 'ceramico'`, used by the design search like any other capacitor), push-buttons and switches, and
// integrated circuits by part number. Pure: runs in Node.
//
// 4.1 (ENCARGO_41 point 8; the owner's note of 11-dic-2026, §4): the parts that note names, without quantities, those
// not already in the seed: the electrolytic of 2,2 µF (the bench's «HITANO, 50 V», sessions/2026-12-11_component). The
// BC557B, BC517, BC516, 1N4148 and the resistors of 2 kΩ, 330 Ω, 5,1 kΩ and 10 kΩ were already there. And (point 5) an
// optional field `medido`: what «¿Qué pieza es?» (lib/banco30/pieza.ts) measured of the learner's own part, kept with
// the item (a new field: an older app ignores it and keeps it in the file). The owner's answer of 11-dic-2026 (late)
// adds the NE555, the LM358 and the logic-level MOSFET IRLZ44N, without quantities.

export const CLAVE_INVENTARIO = 'clases-inventario';

export type TipoPieza = 'resistencia' | 'potenciometro' | 'condensador' | 'diodo' | 'puente' | 'transistor' | 'integrado' | 'pulsador' | 'interruptor' | 'otro';
export const TIPOS_PIEZA: readonly TipoPieza[] = ['resistencia', 'potenciometro', 'condensador', 'diodo', 'puente', 'transistor', 'integrado', 'pulsador', 'interruptor', 'otro'];
export const NOMBRE_TIPO: Record<TipoPieza, string> = {
  resistencia: 'Resistencias',
  potenciometro: 'Potenciómetros',
  condensador: 'Condensadores',
  diodo: 'Diodos',
  puente: 'Puentes rectificadores',
  transistor: 'Transistores',
  integrado: 'Circuitos integrados',
  pulsador: 'Pulsadores',
  interruptor: 'Interruptores',
  otro: 'Otras piezas',
};
/** The kinds named by a value (Ω or F); the others by their reference (a part number, «pulsador de 6 mm»…). */
export const TIPOS_CON_VALOR: readonly TipoPieza[] = ['resistencia', 'potenciometro', 'condensador'];
export const unidadDeTipo = (t: TipoPieza): 'Ω' | 'F' | null => (t === 'resistencia' || t === 'potenciometro' ? 'Ω' : t === 'condensador' ? 'F' : null);
/** A potentiometer's law: linear (B) or logarithmic (A, audio). */
export type LeyPotenciometro = 'lin' | 'log';
export const NOMBRE_LEY: Record<LeyPotenciometro, string> = { lin: 'lineal', log: 'logarítmico' };
/** A capacitor's dielectric when the learner says it (the seed's range: electrolytics). */
export type Dielectrico = 'ceramico' | 'electrolitico';
export const NOMBRE_DIELECTRICO: Record<Dielectrico, string> = { ceramico: 'cerámico', electrolitico: 'electrolítico' };

/** The E series of the book (cap02, sec-2.5, the table «Serie / Tolerancia»: E6 ±20 %, E12 ±10 %, E24 ±5 %, E96 ±1 %, E192 ±0,5 %). */
export type SerieE = 'E6' | 'E12' | 'E24' | 'E96' | 'E192';
export const TOLERANCIA_SERIE: Record<SerieE, number> = { E6: 0.2, E12: 0.1, E24: 0.05, E96: 0.01, E192: 0.005 };

/**
 * The values of a decade of the E6, E12 and E24 series (IEC 60063; the book's cap02, sec-2.5, names the series): the
 * same tables the app already uses in componentes/calculadoras/eseries.ts (E12, E24) and lib/leccion11/generar.ts
 * valoresSerie (E6: every other E12 value), kept here so the design blocks do not load the lessons' generator.
 */
export const DECADA: Partial<Record<SerieE, readonly number[]>> = {
  E6: [1.0, 1.5, 2.2, 3.3, 4.7, 6.8],
  E12: [1.0, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2],
  E24: [1.0, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2.0, 2.2, 2.4, 2.7, 3.0, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1],
};

/** The values of a series between two limits (both included), in SI units. */
export function valoresSerie(serie: SerieE, desde: number, hasta: number): number[] {
  const d = DECADA[serie];
  if (!d || !(desde > 0) || !(hasta >= desde)) return [];
  const r: number[] = [];
  for (let e = Math.floor(Math.log10(desde)) - 1; e <= Math.ceil(Math.log10(hasta)); e++)
    for (const m of d) {
      const v = Number((m * 10 ** e).toPrecision(3));
      if (v >= desde * (1 - 1e-9) && v <= hasta * (1 + 1e-9) && !r.includes(v)) r.push(v);
    }
  return r.sort((a, b) => a - b);
}

/** 4.1: a part measured on the bench by «¿Qué pieza es?». */
export interface MedidoPieza {
  /** Ω or F, as measured (absent for a part named by its reference: a diode, a transistor). */
  valor?: number;
  /** What the tool said, one line («Una resistencia de 326 Ω…», «Un transistor NPN Darlington…»). */
  texto: string;
  /** When (ms). */
  fecha: number;
}

export interface ItemInventario {
  id: string;
  tipo: TipoPieza;
  /** Ω for a resistor, F for a capacitor; null for a part named by its reference. */
  valor: number | null;
  /** A range of values the learner has without listing them (the seed's electrolytics), SI. */
  desde?: number;
  hasta?: number;
  /** «1N4148», «BC547B», «NE555»… */
  referencia?: string;
  /** A potentiometer's law. */
  ley?: LeyPotenciometro;
  /** A capacitor's dielectric. */
  dielectrico?: Dielectrico;
  /** A capacitor's rated voltages (V). */
  tensiones?: number[];
  /** Tolerance as a fraction (0,05 = ± 5 %); null: not known (the class's tolerance is used). */
  tolerancia: number | null;
  /** How many he has; null: not counted. */
  cantidad: number | null;
  nota?: string;
  /** Removed by the learner (a seed item cannot be deleted, only marked). */
  quitado?: boolean;
  /** From the owner's list (the seed), possibly edited. */
  semilla?: boolean;
  /** 4.1: what the bench measured of it («¿Qué pieza es?»): the value in SI (when it has one), what it said, and when. */
  medido?: MedidoPieza;
  /** Last change (ms); 0 for the seed as it is. */
  t: number;
}

const R = (ohm: number): ItemInventario => ({ id: `r-${ohm}`, tipo: 'resistencia', valor: ohm, tolerancia: null, cantidad: null, semilla: true, t: 0 });
const ref = (tipo: TipoPieza, referencia: string): ItemInventario => ({ id: `${tipo.slice(0, 1)}-${referencia.toLowerCase()}`, tipo, valor: null, referencia, tolerancia: null, cantidad: null, semilla: true, t: 0 });

/**
 * The owner's real inventory (ENCARGO_40, 10-dic-2026): the seed. With the three parts the book's appendix M measures
 * on the author's bench (app40e, arreglo 10; web/public/libro/partes/apM.json): «una resistencia de 1 kΩ que el Brymen
 * mide en 995,9 Ω», «un cerámico marcado 104 que el Brymen mide en 63,5 a 63,7 nF» and the red LED of its four
 * junctions. The book gives no count of them (one of each is measured), so their quantity stays null: not counted.
 */
export const SEMILLA: readonly ItemInventario[] = [
  ...[10, 100, 220, 330].map(R),
  { ...R(1000), nota: 'Del apéndice M del libro: el Brymen del autor la mide en 995,9 Ω.' },
  ...[2000, 5100, 10000, 100000, 1000000].map(R),
  ...['1N4148', '1N4007', '1N5408', '6A6'].map((x) => ref('diodo', x)),
  { id: 'd-led-rojo', tipo: 'diodo', valor: null, referencia: 'LED rojo', tolerancia: null, cantidad: null, nota: 'Del apéndice M del libro: la ley de su unión, medida por el autor.', semilla: true, t: 0 },
  { id: 'p-puentes', tipo: 'puente', valor: null, referencia: 'Puentes rectificadores', tolerancia: null, cantidad: null, semilla: true, t: 0 },
  ...['BC547B', 'BC557B', 'BC337', 'BC327', 'BC517', 'BC516', 'BD139', 'BD140'].map((x) => ref('transistor', x)),
  // (4.1: the owner's answer of 11-dic-2026, without quantities: the logic-level MOSFET and two ICs)
  { ...ref('transistor', 'IRLZ44N'), nota: 'MOSFET de nivel lógico. Del dueño, 11-dic-2026.' },
  ...['NE555', 'LM358'].map((x) => ({ ...ref('integrado', x), nota: 'Del dueño, 11-dic-2026.' })),
  {
    id: 'c-electroliticos',
    tipo: 'condensador',
    valor: null,
    desde: 1e-6,
    hasta: 1e-3,
    referencia: 'Electrolíticos',
    tensiones: [25, 50],
    tolerancia: null,
    cantidad: null,
    nota: 'De 1 µF a 1000 µF, a 25 V y a 50 V: los valores de en medio no están anotados.',
    semilla: true,
    t: 0,
  },
  {
    // (4.1: the owner's note of 11-dic-2026; marked «2.2 uF 50 V», HITANO, the bench's sessions/2026-12-11_component)
    id: 'c-electrolitico-2u2',
    tipo: 'condensador',
    valor: 2.2e-6,
    dielectrico: 'electrolitico',
    tensiones: [50],
    tolerancia: null,
    cantidad: null,
    // (review, M6: both captures of the note, the first one unexplained)
    nota: 'De la nota del dueño del 11-dic-2026: marcado 2,2 µF 50 V (HITANO); la herramienta de su enlace lo midió en su banco en 2,24 µF ese día, y en 2,09 µF en una primera captura con el generador a 1,68 V, sin explicar.',
    semilla: true,
    t: 0,
  },
  {
    id: 'c-ceramico-104',
    tipo: 'condensador',
    valor: 1e-7,
    referencia: '104',
    dielectrico: 'ceramico',
    tolerancia: null,
    cantidad: null,
    nota: 'Del apéndice M del libro: marcado 104; el Brymen del autor lo mide en 63,5 a 63,7 nF.',
    semilla: true,
    t: 0,
  },
];

/** The owner's note on his resistors (the search never offers more than the inventory has, so it holds by itself). */
export const NOTA_SEMILLA = 'Ninguna resistencia por encima de 1 MΩ.';

const finito = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const nulo = (v: unknown) => v === null || v === undefined;

export function itemValido(v: unknown): v is ItemInventario {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const x = v as Record<string, unknown>;
  return (
    typeof x.id === 'string' &&
    x.id.length > 0 &&
    x.id.length <= 80 &&
    (TIPOS_PIEZA as readonly string[]).includes(x.tipo as string) &&
    (x.valor === null || (finito(x.valor) && x.valor > 0)) &&
    (nulo(x.desde) || (finito(x.desde) && x.desde > 0)) &&
    (nulo(x.hasta) || (finito(x.hasta) && x.hasta > 0)) &&
    (nulo(x.referencia) || (typeof x.referencia === 'string' && x.referencia.length <= 80)) &&
    (nulo(x.ley) || ((x.ley === 'lin' || x.ley === 'log') && x.tipo === 'potenciometro')) &&
    (nulo(x.dielectrico) || ((x.dielectrico === 'ceramico' || x.dielectrico === 'electrolitico') && x.tipo === 'condensador')) &&
    (nulo(x.tensiones) || (Array.isArray(x.tensiones) && x.tensiones.every((t) => finito(t) && t > 0))) &&
    (x.tolerancia === null || (finito(x.tolerancia) && x.tolerancia >= 0 && x.tolerancia < 1)) &&
    (x.cantidad === null || (finito(x.cantidad) && x.cantidad >= 0 && Number.isInteger(x.cantidad))) &&
    (nulo(x.nota) || (typeof x.nota === 'string' && x.nota.length <= 400)) &&
    (nulo(x.quitado) || typeof x.quitado === 'boolean') &&
    (nulo(x.semilla) || typeof x.semilla === 'boolean') &&
    (nulo(x.medido) || medidoValido(x.medido)) &&
    finito(x.t) &&
    x.t >= 0
  );
}

/** 4.1: a measurement kept with an item. */
function medidoValido(v: unknown): v is MedidoPieza {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const m = v as Record<string, unknown>;
  return (nulo(m.valor) || (finito(m.valor) && (m.valor as number) > 0)) && typeof m.texto === 'string' && m.texto.length <= 400 && finito(m.fecha) && (m.fecha as number) >= 0;
}

/** Two copies of one item: the newer; on equal times the same one on every device (the larger JSON text). */
export function unirItem(a: ItemInventario, b: ItemInventario): ItemInventario {
  if (a.t !== b.t) return a.t > b.t ? a : b;
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b;
}

/** The inventory in force: the seed with the stored items over it (removed ones left out), in a stable order. */
export function inventarioVigente(guardados: Readonly<Record<string, ItemInventario>>): ItemInventario[] {
  const m = new Map<string, ItemInventario>();
  for (const s of SEMILLA) m.set(s.id, s);
  for (const [id, v] of Object.entries(guardados)) if (itemValido(v) && v.id === id) m.set(id, m.has(id) ? unirItem(m.get(id)!, v) : v);
  return [...m.values()].filter((x) => !x.quitado).sort(ordenItems);
}

export function ordenItems(a: ItemInventario, b: ItemInventario): number {
  const ta = TIPOS_PIEZA.indexOf(a.tipo);
  const tb = TIPOS_PIEZA.indexOf(b.tipo);
  if (ta !== tb) return ta - tb;
  const va = a.valor ?? a.desde ?? Infinity;
  const vb = b.valor ?? b.desde ?? Infinity;
  if (va !== vb) return va - vb;
  return (a.referencia ?? a.id).localeCompare(b.referencia ?? b.id);
}

/** A stored copy of an item with a change (`t`: now, and never older than the item). */
export function cambiarItem(it: ItemInventario, cambio: Partial<Omit<ItemInventario, 'id' | 't'>>, t: number): ItemInventario {
  return { ...it, ...cambio, t: Math.max(t, it.t + 1) };
}

/** An item removed: stored with `quitado` (the seed's too, so that it does not come back). */
export function quitarItem(it: ItemInventario, t: number): ItemInventario {
  return cambiarItem(it, { quitado: true }, t);
}

export interface PiezaNueva {
  tipo: TipoPieza;
  valor?: number | null;
  referencia?: string;
  ley?: LeyPotenciometro;
  dielectrico?: Dielectrico;
  tolerancia?: number | null;
  cantidad?: number | null;
  tensiones?: number[];
  nota?: string;
  /** 4.1: what the bench measured of it. */
  medido?: MedidoPieza;
}

/** A new item the learner adds (a resistor, potentiometer or capacitor by value, another part by reference). */
export function nuevoItem(o: PiezaNueva, t: number, sufijo: string): ItemInventario | null {
  const valor = o.valor ?? null;
  const conValor = TIPOS_CON_VALOR.includes(o.tipo);
  if (conValor && !(valor !== null && valor > 0)) return null;
  if (!conValor && !o.referencia?.trim()) return null;
  const base = valor !== null ? `${o.tipo.slice(0, 1)}-${Number(valor.toPrecision(6))}` : `${o.tipo.slice(0, 1)}-${o.referencia!.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  const it: ItemInventario = {
    id: `${base}-${sufijo}`.slice(0, 80),
    tipo: o.tipo,
    valor,
    ...(o.referencia?.trim() ? { referencia: o.referencia.trim() } : {}),
    ...(o.tipo === 'potenciometro' && o.ley ? { ley: o.ley } : {}),
    ...(o.tipo === 'condensador' && o.dielectrico ? { dielectrico: o.dielectrico } : {}),
    ...(o.tensiones?.length ? { tensiones: o.tensiones } : {}),
    tolerancia: o.tolerancia ?? null,
    cantidad: o.cantidad ?? null,
    ...(o.nota?.trim() ? { nota: o.nota.trim() } : {}),
    ...(o.medido ? { medido: o.medido } : {}),
    t,
  };
  return itemValido(it) ? it : null;
}

/** «± 5 %» or «tolerancia sin anotar». */
export function textoTolerancia(t: number | null): string {
  return t === null ? 'tolerancia sin anotar' : `± ${String(Number((t * 100).toPrecision(3))).replace('.', ',')} %`;
}

const PREF: [number, string][] = [
  [1e6, 'M'],
  [1e3, 'k'],
  [1, ''],
  [1e-3, 'm'],
  [1e-6, 'µ'],
  [1e-9, 'n'],
  [1e-12, 'p'],
];

/** «5,1 kΩ», «1 MΩ», «100 µF». */
export function textoValor(v: number, unidad: string): string {
  const [e, p] = PREF.find(([k]) => Math.abs(v) >= k * 0.9995) ?? PREF[PREF.length - 1]!;
  return `${String(Number((v / e).toPrecision(4))).replace('.', ',')} ${p}${unidad}`;
}

/** What an item is, in a few words: «5,1 kΩ», «10 kΩ lineal», «100 nF cerámico», «BC547B», «Electrolíticos de 1 µF a 1 mF (25 V y 50 V)». */
export function textoItem(it: ItemInventario): string {
  if (it.valor !== null) {
    const v = textoValor(it.valor, it.tipo === 'condensador' ? 'F' : 'Ω');
    if (it.tipo === 'potenciometro') return it.ley ? `${v} ${NOMBRE_LEY[it.ley]}` : v;
    if (it.tipo === 'condensador' && it.dielectrico) return `${v} ${NOMBRE_DIELECTRICO[it.dielectrico]}`;
    return v;
  }
  if (it.desde !== undefined && it.hasta !== undefined) {
    const u = it.tipo === 'condensador' ? 'F' : 'Ω';
    const v = it.tensiones?.length ? ` (${it.tensiones.map((x) => `${x} V`).join(' y ')})` : '';
    return `${it.referencia ?? NOMBRE_TIPO[it.tipo]} de ${textoValor(it.desde, u)} a ${textoValor(it.hasta, u)}${v}`;
  }
  return it.referencia ?? it.id;
}

// ------------------------------------------------------------------ what the design search takes

/** One part the search may use: a value with its tolerance (or null: the class's) and how many there are. */
export interface PiezaDisponible {
  /** The item it comes from. */
  item: string;
  valor: number;
  tolerancia: number | null;
  /** Copies (null: not counted — the search allows up to the most parts per position). */
  cantidad: number | null;
  /** True: a value of a series inside a range the learner did not list (the class asked for that series). */
  porConfirmar: boolean;
}

/**
 * The parts of a kind the search may use: the items with a value and, for a range item (the seed's electrolytics),
 * the values of the class's series inside it, marked «por confirmar» (the learner did not list them). A capacitor's
 * rated voltage below `tensionMinima` leaves it out.
 */
export function disponibles(items: readonly ItemInventario[], tipo: 'resistencia' | 'condensador', o: { serieEnRango?: SerieE | null; tensionMinima?: number | null } = {}): PiezaDisponible[] {
  const r: PiezaDisponible[] = [];
  for (const it of items) {
    if (it.tipo !== tipo || it.quitado || it.cantidad === 0) continue;
    if (tipo === 'condensador' && o.tensionMinima && it.tensiones?.length && Math.max(...it.tensiones) < o.tensionMinima) continue;
    if (it.valor !== null) r.push({ item: it.id, valor: it.valor, tolerancia: it.tolerancia, cantidad: it.cantidad, porConfirmar: false });
    else if (it.desde !== undefined && it.hasta !== undefined && o.serieEnRango)
      for (const v of valoresSerie(o.serieEnRango, it.desde, it.hasta)) r.push({ item: it.id, valor: v, tolerancia: it.tolerancia ?? TOLERANCIA_SERIE[o.serieEnRango], cantidad: null, porConfirmar: true });
  }
  // (one entry per value: two items of the same value add their counts; the smaller known tolerance is kept)
  const porValor = new Map<number, PiezaDisponible>();
  for (const p of r) {
    const k = Number(p.valor.toPrecision(9));
    const q = porValor.get(k);
    if (!q) porValor.set(k, { ...p });
    else {
      q.cantidad = q.cantidad === null || p.cantidad === null ? null : q.cantidad + p.cantidad;
      q.tolerancia = q.tolerancia === null ? p.tolerancia : p.tolerancia === null ? q.tolerancia : Math.min(q.tolerancia, p.tolerancia);
      // (4.1: a value the learner listed beats the same value of a range he did not list: its item is the one named)
      if (q.porConfirmar && !p.porConfirmar) q.item = p.item;
      q.porConfirmar = q.porConfirmar && p.porConfirmar;
    }
  }
  return [...porValor.values()].sort((a, b) => a.valor - b.valor);
}
