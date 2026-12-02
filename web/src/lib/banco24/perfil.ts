// 2.4: the reader's bench profile — what the characterisation practices measured of HIS instruments, kept once he
// accepts a result, so that the band of tolerances and the practices use it instead of the manufacturer's figures
// (and say so). Pure: shapes, checks and the uses; perfil.svelte.ts keeps it and synchronises it.
//
// The app knows each instrument by its kind only (the FNIRSI 2C53T's link and the Brymen's BU-86X cable give a product
// name, no serial number): there is one profile per kind of instrument. Each item is one result, with the practice it
// came from and when it was accepted:
//
//   «fnirsi/recta-generador»   the generator's line: V per stored count and offset (practices 6 and 8)
//   «fnirsi/r-salida»          the generator's output resistance, Ω (practice 6)
//   «fnirsi/escala-vdc-<d>»    the FNIRSI's DC display with d decimals against the Brymen, % (practices 7 and 8)
//   «fnirsi/respuesta-vac»     the FNIRSI's AC volts against the Brymen by frequency (practice 8, tones)
//   «fnirsi/r-entrada-vac»     the FNIRSI's input in AC volts, Ω (practice 9 a)
//   «fnirsi/r-entrada-vdc»     the FNIRSI's DC input over the Brymen's (practice 9 b): a ratio, and the Ω it gives with
//                              the Brymen's 10 MΩ of its manual

export type AparatoPerfil = 'fnirsi' | 'brymen';

export type TipoPerfil = 'recta-generador' | 'r-salida' | 'escala-vdc' | 'respuesta-vac' | 'r-entrada-vac' | 'r-entrada-vdc';

export interface ItemPerfil {
  aparato: AparatoPerfil;
  tipo: TipoPerfil;
  /** The instrument's product name as the app saw it when the result was accepted. */
  nombre: string;
  /** pracM-N */
  practica: string;
  /** When the result was accepted (ms); also the item's modification time for the synchronisation. */
  t: number;
  /** recta-generador: [V per count, offset V]; r-salida, r-entrada-*: [Ω]; escala-vdc: [mean %, min %, max %, decimals];
   * r-entrada-vdc: [ratio FNIRSI/Brymen, Ω]; respuesta-vac: pairs flattened [Hz, ratio, Hz, ratio…]. */
  valores: number[];
  /** How many steps or readings it rests on. */
  n: number;
  /** One line in Spanish, as the page lists it. */
  texto: string;
}

export const CLAVE_PERFIL = 'banco-perfil';

export function idPerfil(aparato: AparatoPerfil, tipo: TipoPerfil, decimales?: number): string {
  return tipo === 'escala-vdc' ? `${aparato}/${tipo}-${decimales}` : `${aparato}/${tipo}`;
}

const TIPOS: TipoPerfil[] = ['recta-generador', 'r-salida', 'escala-vdc', 'respuesta-vac', 'r-entrada-vac', 'r-entrada-vdc'];

export function itemPerfilValido(v: unknown): v is ItemPerfil {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const x = v as Record<string, unknown>;
  return (
    (x.aparato === 'fnirsi' || x.aparato === 'brymen') &&
    TIPOS.includes(x.tipo as TipoPerfil) &&
    typeof x.nombre === 'string' &&
    typeof x.practica === 'string' &&
    /^pracM-(10|[1-9])$/.test(x.practica) &&
    typeof x.t === 'number' &&
    Number.isFinite(x.t) &&
    Array.isArray(x.valores) &&
    x.valores.length > 0 &&
    x.valores.every((n) => typeof n === 'number' && Number.isFinite(n)) &&
    typeof x.n === 'number' &&
    typeof x.texto === 'string'
  );
}

export type Perfil = Record<string, ItemPerfil>;

/** «2 de diciembre de 2026» */
export function fechaPerfil(t: number): string {
  return new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
}

const coma = (v: number, d: number) => v.toFixed(d).replace('.', ',').replace('-', '−');
const signo = (v: number, d: number) => `${v >= 0 ? '+' : ''}${coma(v, d)}`;

// ------------------------------------------------------------------ building the items

export function itemRecta(nombre: string, practica: string, voltiosPorCuenta: number, desplazamiento: number, n: number, t = Date.now()): ItemPerfil {
  return {
    aparato: 'fnirsi',
    tipo: 'recta-generador',
    nombre,
    practica,
    t,
    valores: [voltiosPorCuenta, desplazamiento],
    n,
    texto: `Recta del generador: ${coma(voltiosPorCuenta * 1000, 4)} mV por cuenta y ${signo(desplazamiento * 1000, 2)} mV de desplazamiento (${n} niveles).`,
  };
}

export function itemRSalida(nombre: string, practica: string, ohmios: number, n: number, t = Date.now()): ItemPerfil {
  return { aparato: 'fnirsi', tipo: 'r-salida', nombre, practica, t, valores: [ohmios], n, texto: `Resistencia de salida del generador: ${coma(ohmios, 1)} Ω.` };
}

export function itemEscala(nombre: string, practica: string, decimales: number, media: number, minimo: number, maximo: number, n: number, t = Date.now()): ItemPerfil {
  return {
    aparato: 'fnirsi',
    tipo: 'escala-vdc',
    nombre,
    practica,
    t,
    valores: [media, minimo, maximo, decimales],
    n,
    texto: `Tensión continua con ${decimales === 4 ? 'cuatro' : decimales === 3 ? 'tres' : decimales} decimales: ${signo(media, 3)} % respecto al Brymen (de ${signo(minimo, 3)} a ${signo(maximo, 3)} %, ${n} pasos).`,
  };
}

export function itemRespuesta(nombre: string, practica: string, puntos: [number, number][], t = Date.now()): ItemPerfil {
  const txt = puntos.map(([f, h]) => `${f >= 1000 ? `${coma(f / 1000, f % 1000 ? 1 : 0)} kHz` : `${Math.round(f)} Hz`} ${signo(100 * (h - 1), 2)} %`).join(', ');
  return { aparato: 'fnirsi', tipo: 'respuesta-vac', nombre, practica, t, valores: puntos.flat(), n: puntos.length, texto: `Tensión alterna respecto al Brymen: ${txt}.` };
}

export function itemREntradaVac(nombre: string, practica: string, ohmios: number, n: number, t = Date.now()): ItemPerfil {
  return { aparato: 'fnirsi', tipo: 'r-entrada-vac', nombre, practica, t, valores: [ohmios], n, texto: `Entrada en tensión alterna: ${coma(ohmios / 1e6, 2)} MΩ (mediana de ${n} lecturas del Brymen en ohmios).` };
}

/** `rBrymen`: the Brymen's DC input by its manual (parametros.ts), to give the ratio in ohms too. */
export function itemREntradaVdc(nombre: string, practica: string, cociente: number, n: number, rBrymen: number, t = Date.now()): ItemPerfil {
  return {
    aparato: 'fnirsi',
    tipo: 'r-entrada-vdc',
    nombre,
    practica,
    t,
    valores: [cociente, cociente * rBrymen],
    n,
    texto: `Entrada en tensión continua: ${coma(cociente, 3)} veces la del Brymen (${coma((cociente * rBrymen) / 1e6, 2)} MΩ con los ${coma(rBrymen / 1e6, 0)} MΩ de su manual; ${n} niveles).`,
  };
}

// ------------------------------------------------------------------ using it

export interface Uso<T> {
  valor: T;
  /** «el perfil de su banco (práctica M.8, 2 de diciembre de 2026)» or «la especificación» / «las medidas del autor». */
  origen: string;
  dePerfil: boolean;
}

function origen(i: ItemPerfil): string {
  return `el perfil de su banco (práctica ${i.practica.replace('pracM-', 'M.')}, ${fechaPerfil(i.t)})`;
}

/** The generator's line: the profile's, or the author's (one unit, 2-dic-2026). */
export function rectaGenerador(p: Perfil, autor: { pendiente: number; desplazamiento: number }): Uso<{ pendiente: number; desplazamiento: number }> {
  const i = p[idPerfil('fnirsi', 'recta-generador')];
  return i ? { valor: { pendiente: i.valores[0]!, desplazamiento: i.valores[1]! }, origen: origen(i), dePerfil: true } : { valor: autor, origen: 'las medidas del autor (un ejemplar, 2-dic-2026)', dePerfil: false };
}

export function rSalidaGenerador(p: Perfil, autor: number): Uso<number> {
  const i = p[idPerfil('fnirsi', 'r-salida')];
  return i ? { valor: i.valores[0]!, origen: origen(i), dePerfil: true } : { valor: autor, origen: 'las medidas del autor (un ejemplar)', dePerfil: false };
}

/** The FNIRSI's AC response (Hz, ratio) from the profile, or null. */
export function respuestaPerfil(p: Perfil): Uso<[number, number][]> | null {
  const i = p[idPerfil('fnirsi', 'respuesta-vac')];
  if (!i) return null;
  const v: [number, number][] = [];
  for (let k = 0; k + 1 < i.valores.length; k += 2) v.push([i.valores[k]!, i.valores[k + 1]!]);
  return { valor: v, origen: origen(i), dePerfil: true };
}

/**
 * A FNIRSI reading corrected with the profile, for the band of tolerances: in DC volts by the deviation of the scale it
 * was shown on (its decimals), in AC volts by the response at the frequency its frame carries (only when it carries
 * one: 0 Hz says nothing). Null when the profile has nothing for it.
 */
export function corregirFnirsi(p: Perfil, x: number, l: { ac: boolean; decimales: number; frecuencia: number | null }): { valor: number; texto: string } | null {
  if (!l.ac) {
    const i = p[idPerfil('fnirsi', 'escala-vdc', l.decimales)];
    if (!i) return null;
    const d = i.valores[0]!;
    return { valor: x / (1 + d / 100), texto: `corregida con ${origen(i)}: con ${l.decimales} decimales su FNIRSI lee ${signo(d, 3)} % respecto a su Brymen` };
  }
  const r = respuestaPerfil(p);
  if (!r || !l.frecuencia) return null;
  const pts = r.valor;
  if (!pts.length || l.frecuencia < pts[0]![0] || l.frecuencia > pts[pts.length - 1]![0]) return null;
  // (linear between the measured tones on log axes, as the practice does)
  let h = pts[0]![1];
  for (let k = 1; k < pts.length; k++) {
    const [f0, h0] = pts[k - 1]!;
    const [f1, h1] = pts[k]!;
    if (l.frecuencia >= f0 && l.frecuencia <= f1) {
      const u = f1 === f0 ? 0 : (Math.log(l.frecuencia) - Math.log(f0)) / (Math.log(f1) - Math.log(f0));
      h = Math.exp(Math.log(h0) + u * (Math.log(h1) - Math.log(h0)));
      break;
    }
  }
  return { valor: x / h, texto: `corregida con ${r.origen}: a ${l.frecuencia} Hz su FNIRSI lee ${signo(100 * (h - 1), 2)} % respecto a su Brymen` };
}
