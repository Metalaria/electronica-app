// 2.5 (point 3 of the nine, app25b): «Vista de banco», the bench at full screen — the real Brymen's and the real
// FNIRSI multimeter's readings large, side by side, the band of the practice on screen under them when there is one,
// and the FNIRSI's mode. Pure (no DOM, no Svelte; runs in Node): what each card says and how a reading falls on the
// band. The view is componentes/banco25b/PantallaBanco.svelte; wake lock and full screen are in pantalla.svelte.ts.
//
// The band comparison follows the practice's own panel (componentes/instrumentos/practicas/BandaReal.svelte): the real
// Brymen over the simulated Brymen's band (or the only band there is), the real FNIRSI's multimeter over the
// simulated FNIRSI multimeter's band (or the only one); the FNIRSI reading corrected with the bench profile when it
// has something for it (lib/banco24/perfil.ts corregirFnirsi), and said so; and before anything, the general safety
// guard of the real meters (lib/guarda-medidor.ts, point 4: a meter in current for a voltage band, or the other way).

import type { LecturaReal, PantallaReal } from '../brymen-real/protocolo.ts';
import type { LecturaFnirsi } from '../fnirsi-real/multimetro.ts';
import { noEnVivo, textoPantalla } from '../brymen-real/lectura.ts';
import { incertidumbre } from '../brymen-real/comparar.ts';
import { exactitudFnirsi } from '../registro-real/comparar.ts';
import { pantallaFnirsiPara } from '../fnirsi-real/comparar.ts';
import { situar, textoBanda, type BandaValor, type Posicion } from '../banda-real/banda.ts';
import type { Perfil } from '../banco24/perfil.ts';
// 3.0: the learnt profile first (lib/perfil30), then the 2.4 results, as the band of the practices does
import { corregirLecturaBrymen, corregirLecturaFnirsi } from '../perfil30/corregir.ts';
import type { PerfilAprendido } from '../perfil30/aprendizaje.ts';
import { altoBrymen, altoFnirsi } from '../guarda-medidor.ts';
import { CERO_HZ_CORTO } from '../banco30/lecturas.ts';
import { formatoSI } from '../../componentes/grafica/formato.ts';

// ------------------------------------------------------------------ the two cards

/** One instrument's card: its big text, the small line under it, and whether the big text is a live reading. */
export interface Tarjeta {
  /** What the card shows large: the display («4,8712 V ⎓»), «Auto», «—», or nothing. */
  valor: string;
  /** Under it: the function, the secondary display, a frequency… (may be empty). */
  detalle: string;
  /** The connection's state when there is no reading to show (not connected, connecting…), said plainly. */
  estado: string;
  /** A warning that changes what the value means (not live, HOLD, not reliable) or why there is none. */
  aviso: string;
  /** The value is a fresh, live reading (the card dims it otherwise). */
  vivo: boolean;
}

export const FUNCIONES_FNIRSI: Record<string, string> = {
  auto: 'Auto',
  vdc: 'Tensión continua',
  vac: 'Tensión alterna',
  ohm: 'Resistencia',
  diodo: 'Diodo',
  continuidad: 'Continuidad',
  temperatura: 'Temperatura',
  madc: 'Corriente continua (mA)',
  maac: 'Corriente alterna (mA)',
  adc: 'Corriente continua (A)',
  aac: 'Corriente alterna (A)',
  capacidad: 'Capacidad',
  desconocida: 'Función desconocida',
};

/** The Brymen's connection as the card needs it. */
export interface VistaBrymen {
  disponible: boolean;
  estado: 'desconectado' | 'conectando' | 'conectado' | 'sin-respuesta' | 'error';
  mensaje: string;
  lectura: LecturaReal | null;
  /** The reading is fresh (conexion.svelte.ts `vigente`). */
  vigente: boolean;
}

export function tarjetaBrymen(c: VistaBrymen): Tarjeta {
  if (!c.disponible) return { valor: '', detalle: '', estado: 'Esta plataforma no puede leer el cable del Brymen.', aviso: '', vivo: false };
  if (c.estado === 'desconectado') return { valor: '', detalle: '', estado: 'Sin conectar.', aviso: '', vivo: false };
  if (c.estado === 'conectando') return { valor: '', detalle: '', estado: c.mensaje || 'Conectando…', aviso: '', vivo: false };
  if (c.estado === 'error') return { valor: '', detalle: '', estado: '', aviso: c.mensaje || 'No se pudo abrir el cable del Brymen.', vivo: false };
  const l = c.lectura;
  if (!l) return { valor: '—', detalle: '', estado: c.mensaje || 'Esperando la primera lectura…', aviso: '', vivo: false };
  const flags = [l.auto ? 'AUTO' : '', l.rel ? 'REL' : '', l.hold ? 'HOLD' : ''].filter(Boolean).join(' · ');
  const sec = l.secundaria ? textoPantalla(l.secundaria) : '';
  const detalle = [sec, flags].filter(Boolean).join(' · ');
  let aviso = noEnVivo(l) ?? '';
  if (!aviso && l.hold) aviso = 'HOLD: la pantalla está congelada.';
  if (!aviso && !c.vigente) aviso = c.mensaje || 'La lectura no es reciente: el Brymen no responde.';
  return { valor: textoPantalla(l.principal), detalle, estado: '', aviso, vivo: c.vigente && !noEnVivo(l) };
}

/** The FNIRSI's connection as the card needs it. */
export interface VistaFnirsi {
  disponible: boolean;
  estado: 'desconectado' | 'conectando' | 'conectado' | 'reconectando' | 'error';
  mensaje: string;
  /** In its multimeter (the mode the app follows). */
  enMultimetro: boolean;
  lectura: LecturaFnirsi | null;
  vigente: boolean;
  /** The mode in words (modoFnirsi below), shown when it is not the multimeter. */
  modo: string;
}

export function tarjetaFnirsi(c: VistaFnirsi): Tarjeta {
  if (!c.disponible) return { valor: '', detalle: '', estado: 'Esta plataforma no puede leer el enlace USB del FNIRSI.', aviso: '', vivo: false };
  if (c.estado === 'desconectado') return { valor: '', detalle: '', estado: 'Sin conectar.', aviso: '', vivo: false };
  if (c.estado === 'conectando' || c.estado === 'reconectando') return { valor: '', detalle: '', estado: c.mensaje || 'Conectando…', aviso: '', vivo: false };
  if (c.estado === 'error') return { valor: '', detalle: '', estado: '', aviso: c.mensaje || 'No se pudo abrir el FNIRSI.', vivo: false };
  if (!c.enMultimetro)
    return { valor: '', detalle: '', estado: `El FNIRSI está ${c.modo || 'fuera del multímetro'}: la lectura del multímetro llega cuando lo pase a multímetro.`, aviso: '', vivo: false };
  const l = c.lectura;
  if (!l) return { valor: '—', detalle: '', estado: c.mensaje || 'Esperando la primera lectura…', aviso: '', vivo: false };
  const fn = FUNCIONES_FNIRSI[l.funcion] ?? '';
  // (3.0, owner 2-dic and 3-dic: 0 Hz in the AC frame under about 1 V is not a measured 0 Hz: lib/banco30/lecturas.ts)
  const hz = l.frecuencia !== null ? (l.frecuencia === 0 ? CERO_HZ_CORTO : `${l.frecuencia} Hz`) : '';
  const detalle = [fn, hz, l.hold ? 'HOLD' : '', l.prm ? 'PRM' : ''].filter(Boolean).join(' · ');
  if (l.esperando) return { valor: 'Auto', detalle, estado: 'En Auto no detecta nada en las puntas: elija la función.', aviso: '', vivo: false };
  let aviso = '';
  // (3.1: the PRM reference first: the value is not the voltage at the probes)
  if (l.prm) aviso = l.motivo;
  else if (l.hold) aviso = 'HOLD: la pantalla está congelada.';
  else if (!l.fiable) aviso = l.motivo || 'Lectura no fiable (cambio de función o de escala).';
  else if (!c.vigente) aviso = c.mensaje || 'La lectura no es reciente.';
  return { valor: textoPantalla(l.pantalla), detalle, estado: '', aviso, vivo: c.vigente && l.fiable && !l.hold };
}

// ------------------------------------------------------------------ the FNIRSI's mode

/**
 * The FNIRSI's mode in words, from the mode byte when the connection knows it (2.5: INFO [18], every 0x90 event [21])
 * through `texto` (protocolo.ts textoModo), or from the mode the app followed before 2.5. Null when not connected.
 */
export function modoFnirsi(o: { conectado: boolean; numero: number | null; modo: string; texto: (n: number | null) => string }): string | null {
  if (!o.conectado) return null;
  if (o.numero !== null) return o.texto(o.numero);
  const porModo: Record<string, number> = { multimetro: 1, osciloscopio: 2, generador: 3, eleccion: 0, panel: 9 };
  return o.texto(porModo[o.modo] ?? null);
}

// ------------------------------------------------------------------ the band under the readings

/** One meter's band of the practice (the part of lib/banda-real/calculo.svelte.ts BandaMedidor this view uses). */
export interface MedidorBanda {
  id: 'bm' | 'fn';
  nombre: string;
  unidad: string;
  acdc: 'cc' | 'ca' | 'cacc' | null;
  banda: BandaValor;
}

export interface LineaBanda {
  /** «Brymen» / «FNIRSI»: whose reading. */
  de: 'Brymen' | 'FNIRSI';
  /** The simulated meter whose band it is. */
  medidor: string;
  /** «[2,741 V; 3,026 V]» */
  banda: string;
  nominal: string;
  /** Where the reading falls, or null with `aviso` when it cannot be placed. */
  posicion: Posicion | null;
  lectura: string;
  aviso: string;
  /** The reading was corrected with the bench profile: how (else ''). */
  corregida: string;
  /** For the bar: the band, the nominal value and the reading (SI). */
  x: number | null;
  min: number;
  max: number;
  n: number;
}

const NOMBRE_ACDC: Record<string, string> = { cc: 'en continua', ca: 'en alterna', cacc: 'en alterna + continua' };

function encaja(m: MedidorBanda, p: PantallaReal, de: string): string {
  if (p.valor === null || p.ol) return `${de} no muestra un número que se pueda comparar.`;
  if (p.unidad !== m.unidad) return `${de} mide en ${p.prefijo}${p.unidad || '—'} y la banda es en ${m.unidad}: elija la misma función.`;
  if (m.acdc) {
    const acdc = p.ac && p.dc ? 'cacc' : p.ac ? 'ca' : 'cc';
    if (acdc !== m.acdc) return `${de} mide ${NOMBRE_ACDC[acdc]} y la banda es ${NOMBRE_ACDC[m.acdc]}: elija la misma función.`;
  }
  return '';
}

const f4 = (v: number, u: string) => formatoSI(v, u, 4);

/**
 * The real readings over the practice's bands: one line per real instrument that has a fresh reading and a band to
 * fall on. `brymen` and `fnirsi` are the live readings (null: not connected, not in the multimeter or not fresh).
 */
export function lineasBanda(medidores: readonly MedidorBanda[], brymen: LecturaReal | null, fnirsi: LecturaFnirsi | null, perfil: Perfil, aprendido: PerfilAprendido | null = null): LineaBanda[] {
  if (!medidores.length) return [];
  const paraBrymen = medidores.find((x) => x.id === 'bm') ?? medidores[0]!;
  const paraFnirsi = medidores.find((x) => x.id === 'fn') ?? medidores[0]!;
  const base = (m: MedidorBanda, de: LineaBanda['de']): LineaBanda => ({
    de,
    medidor: m.nombre,
    banda: textoBanda(m.banda, m.unidad),
    nominal: f4(m.banda.nominal, m.unidad),
    posicion: null,
    lectura: '',
    aviso: '',
    corregida: '',
    x: null,
    min: m.banda.min,
    max: m.banda.max,
    n: m.banda.n,
  });
  const r: LineaBanda[] = [];
  if (brymen) {
    const l = base(paraBrymen, 'Brymen');
    // (2.5, point 4: the safety guard first, as in the practice's panel — lib/guarda-medidor.ts)
    const aviso = altoBrymen(brymen, paraBrymen.unidad) ?? noEnVivo(brymen) ?? encaja(paraBrymen, brymen.principal, 'Su Brymen');
    if (aviso) l.aviso = aviso;
    else {
      const b = brymen.principal;
      // (3.0: corrected only with what the profile learnt against values known beforehand)
      const corr = corregirLecturaBrymen(aprendido, b.valor!, { unidad: b.unidad, prefijo: b.prefijo, decimales: b.decimales, ac: b.ac, frecuencia: null });
      const x = corr ? corr.valor : b.valor!;
      l.x = x;
      l.corregida = corr ? `Lectura ${corr.texto}.` : '';
      l.lectura = f4(x, paraBrymen.unidad);
      l.posicion = situar(x, paraBrymen.banda, incertidumbre(brymen.principal, brymen));
    }
    r.push(l);
  }
  if (fnirsi) {
    const l = base(paraFnirsi, 'FNIRSI');
    const alto = altoFnirsi(fnirsi, paraFnirsi.unidad);
    if (alto) l.aviso = alto;
    else if (fnirsi.esperando) l.aviso = 'Su FNIRSI está en Auto y no detecta nada en las puntas: elija la función.';
    else if (!fnirsi.fiable) l.aviso = fnirsi.motivo || 'Su FNIRSI no da ahora una lectura fiable.';
    else {
      const p = pantallaFnirsiPara(fnirsi, paraFnirsi.unidad) ?? fnirsi.pantalla;
      const aviso = encaja(paraFnirsi, p, 'Su FNIRSI');
      if (aviso) l.aviso = aviso;
      else {
        const u = exactitudFnirsi({ ...fnirsi, pantalla: p }).incertidumbre;
        const corr = corregirLecturaFnirsi(perfil, aprendido, p.valor!, { unidad: p.unidad, prefijo: p.prefijo, ac: p.ac, decimales: p.decimales, frecuencia: fnirsi.frecuencia });
        const x = corr ? corr.valor : p.valor!;
        l.x = x;
        l.lectura = f4(x, paraFnirsi.unidad);
        l.corregida = corr ? `Lectura ${corr.texto}.` : '';
        l.posicion = situar(x, paraFnirsi.banda, u);
      }
    }
    r.push(l);
  }
  return r;
}

/** The line's verdict in words (no judgement beyond where the reading falls). */
export function textoPosicion(p: Posicion | null): string {
  switch (p) {
    case 'dentro':
      return 'Dentro de la banda';
    case 'exactitud':
      return 'Dentro, contando la exactitud del aparato';
    case 'encima':
      return 'Por encima de la banda';
    case 'debajo':
      return 'Por debajo de la banda';
    default:
      return '';
  }
}

/** The positions (0–100 %) of the band's ends and the reading on a bar a little wider than both. */
export function barraBanda(min: number, max: number, x: number | null): { a: number; z: number; x: number | null } {
  const lo0 = Math.min(min, x ?? min);
  const hi0 = Math.max(max, x ?? max);
  const ancho = hi0 - lo0 || Math.abs(min) * 0.02 || 1;
  const lo = lo0 - ancho * 0.15;
  const hi = hi0 + ancho * 0.15;
  const pc = (v: number) => ((v - lo) / (hi - lo)) * 100;
  return { a: pc(min), z: pc(max), x: x === null ? null : pc(x) };
}
