// 3.0 (owner, 3-dic-2026, point 1: «que la app muestre el estado real de cada instrumento»): what the strip of the
// bench says about each instrument, from what the app really knows — the Brymen's packet (function and range by its
// display, its flags, its reading), the FNIRSI's identification, mode byte, multimeter frames, traces, status stream
// and the last answer to FREQ. Anything the app does not know is said to be unknown, with why; nothing is guessed.
// Pure (no DOM, no Svelte): runs in Node. The strip is componentes/banco30/EstadoAparatos.svelte.

import type { LecturaReal, PantallaReal } from '../brymen-real/protocolo.ts';
import type { LecturaFnirsi } from '../fnirsi-real/multimetro.ts';
import type { AjustesGenerador } from '../fnirsi-real/estado.ts';
import { nombreForma } from '../fnirsi-real/estado.ts';
import { medirTraza, type Traza } from '../fnirsi-real/osciloscopio.ts';
import { textoHercios, textoModo, type FrecuenciaFijada, type InfoEnlace, type ModoFnirsi } from '../fnirsi-real/protocolo.ts';
import { noEnVivo, textoPantalla } from '../brymen-real/lectura.ts';
import { FUNCIONES_FNIRSI } from '../banco25b/pantalla.ts';
import { textoCeroHz } from './lecturas.ts';
import { formatoSI } from '../../componentes/grafica/formato.ts';

export interface LineaEstado {
  /** Stable id (for the tests and data-*). */
  id: string;
  etiqueta: string;
  valor: string;
  /** The app does not know it: `valor` says why. */
  desconocido?: boolean;
}

export interface TarjetaEstado {
  instrumento: 'fnirsi' | 'brymen';
  titulo: string;
  /** The bench uses it (the user's choice). */
  enBanco: boolean;
  situacion: 'conectado' | 'sin-conectar' | 'conectando' | 'error' | 'no-disponible' | 'no-usado';
  /** One sentence: connected or not, and why not. */
  estado: string;
  /** The reading shown large ('' when there is none). */
  lectura: string;
  /** The reading is live (fresh, not frozen, reliable). */
  vivo: boolean;
  lineas: LineaEstado[];
  aviso: string;
}

const coma = (v: number, d = 4) => String(Number(v.toPrecision(d))).replace('.', ',').replace('-', '−');
const desconocido = (id: string, etiqueta: string, porque: string): LineaEstado => ({ id, etiqueta, valor: porque, desconocido: true });

// ------------------------------------------------------------------ the Brymen

/** The Brymen's function as its display says it (the app reads no selector position other than this). */
export function funcionBrymen(l: LecturaReal): string {
  const p = l.principal;
  if (l.diodo) return 'Diodo';
  if (l.continuidad) return 'Continuidad';
  if (l.modoTemp !== null) return `Temperatura (${['T1', 'T2', 'T1 T2', 'T1−T2'][l.modoTemp] ?? '?'})`;
  const ad = p.ac && p.dc ? ' AC+DC' : p.ac ? ' AC' : p.dc ? ' DC' : '';
  const u = `${p.prefijo}${p.unidad}`;
  if (p.unidad === 'V') return `${l.vfd ? 'VFD ' : ''}${u}${ad}`;
  if (p.unidad === 'A') return `${u}${ad}`;
  if (!p.unidad) return 'Sin unidad en la pantalla';
  return u;
}

/** The weight of the display's last digit, as text («0,1 mV»). */
function resolucion(p: PantallaReal): string {
  const esc: Record<PantallaReal['prefijo'], number> = { '': 1, n: 1e-9, µ: 1e-6, m: 1e-3, k: 1e3, M: 1e6 };
  return formatoSI(10 ** -p.decimales * esc[p.prefijo], p.unidad, 1);
}

export interface VistaBrymenEstado {
  disponible: boolean;
  estado: 'desconectado' | 'conectando' | 'conectado' | 'sin-respuesta' | 'error';
  mensaje: string;
  nombre: string;
  lectura: LecturaReal | null;
  vigente: boolean;
}

export function estadoBrymen(c: VistaBrymenEstado, enBanco: boolean): TarjetaEstado {
  const base: TarjetaEstado = { instrumento: 'brymen', titulo: 'Brymen BM869s', enBanco, situacion: 'sin-conectar', estado: '', lectura: '', vivo: false, lineas: [], aviso: '' };
  if (!enBanco) return { ...base, situacion: 'no-usado', estado: 'Su banco no lo usa (lo eligió en «Banco»).' };
  if (!c.disponible) return { ...base, situacion: 'no-disponible', estado: 'Esta plataforma no puede leer su cable BU-86X.' };
  if (c.estado === 'desconectado') return { ...base, estado: 'Sin conectar.' };
  if (c.estado === 'conectando') return { ...base, situacion: 'conectando', estado: c.mensaje || 'Conectando…' };
  if (c.estado === 'error') return { ...base, situacion: 'error', estado: c.mensaje || 'No se pudo abrir el cable.' };
  const l = c.lectura;
  const r: TarjetaEstado = { ...base, situacion: 'conectado', estado: `Conectado${c.nombre ? ` (${c.nombre})` : ''}.` };
  if (!l) return { ...r, estado: `${r.estado} ${c.mensaje || 'Esperando la primera lectura…'}`, lineas: [desconocido('funcion', 'Función', 'todavía no ha llegado ninguna lectura')] };
  const p = l.principal;
  const marcas = [l.auto ? 'AUTO' : '', l.hold ? 'HOLD' : '', l.rel ? 'REL' : '', l.max ? 'MAX' : '', l.min ? 'MIN' : '', l.media ? 'AVG' : '', l.rec ? 'REC' : '', l.crest ? 'CREST' : '', l.vfd ? 'VFD' : '', l.bateriaBaja ? 'batería baja' : '']
    .filter(Boolean)
    .join(' · ');
  r.lineas = [
    { id: 'funcion', etiqueta: 'Función (por su pantalla)', valor: funcionBrymen(l) },
    {
      id: 'rango',
      etiqueta: 'Rango',
      valor: `${l.auto ? 'automático (AUTO)' : 'manual'}${p.ol || !p.unidad ? '' : `; resolución de la pantalla ${resolucion(p)}`}`,
    },
    { id: 'indicadores', etiqueta: 'Indicadores', valor: marcas || 'ninguno' },
  ];
  if (l.secundaria) r.lineas.push({ id: 'secundaria', etiqueta: 'Pantalla secundaria', valor: textoPantalla(l.secundaria) });
  r.lectura = textoPantalla(p);
  const vivo = noEnVivo(l);
  r.vivo = c.vigente && !vivo && !l.hold;
  r.aviso = vivo ?? (l.hold ? 'HOLD: la pantalla está congelada.' : !c.vigente ? c.mensaje || 'La lectura no es reciente: el Brymen no responde.' : '');
  return r;
}

// ------------------------------------------------------------------ the FNIRSI

export interface VistaFnirsiEstado {
  disponible: boolean;
  estado: 'desconectado' | 'conectando' | 'conectado' | 'reconectando' | 'error';
  mensaje: string;
  nombre: string;
  info:
    | (Pick<InfoEnlace, 'parche' | 'protocolo' | 'entradaUsb' | 'entradasMenu' | 'estadoEnFlujo' | 'frecuenciaUsb' | 'ondasAMedida' | 'mantenerEnlace'> &
        Partial<Pick<InfoEnlace, 'ordenesTecla' | 'pantallasImagen'>>)
    | null;
  /** 3.1: the user lets the app press the FNIRSI's keys (default yes). */
  teclasPermitidas?: boolean;
  mantiene: boolean;
  modo: ModoFnirsi;
  modoNumero: number | null;
  /** The multimeter's fresh reading (null: none fresh). */
  multimetro: LecturaFnirsi | null;
  /** The fresh traces. */
  trazas: [Traza | null, Traza | null];
  generador: AjustesGenerador | null;
  frecuenciaFijada: FrecuenciaFijada | null;
  enMarcha: boolean | null;
}

/** The FNIRSI multimeter's frequency in words: a 0 Hz under about 1 V is explained, not given as measured. */
export function frecuenciaFnirsi(l: LecturaFnirsi): string | null {
  if (l.frecuencia === null) return null;
  if (l.frecuencia === 0) return textoCeroHz(l.pantalla.valor);
  return textoHercios(l.frecuencia);
}

export function estadoFnirsi(c: VistaFnirsiEstado, enBanco: boolean): TarjetaEstado {
  const base: TarjetaEstado = { instrumento: 'fnirsi', titulo: 'FNIRSI 2C53T', enBanco, situacion: 'sin-conectar', estado: '', lectura: '', vivo: false, lineas: [], aviso: '' };
  if (!enBanco) return { ...base, situacion: 'no-usado', estado: 'Su banco no lo usa (lo eligió en «Banco»).' };
  if (!c.disponible) return { ...base, situacion: 'no-disponible', estado: 'Esta plataforma no puede leer su enlace USB.' };
  if (c.estado === 'desconectado') return { ...base, estado: 'Sin conectar.' };
  if (c.estado === 'conectando' || c.estado === 'reconectando') return { ...base, situacion: 'conectando', estado: c.mensaje || 'Conectando…' };
  if (c.estado === 'error') return { ...base, situacion: 'error', estado: c.mensaje || 'No se pudo abrir el FNIRSI.' };
  const r: TarjetaEstado = { ...base, situacion: 'conectado', estado: `Conectado${c.nombre ? ` (${c.nombre})` : ''}.` };
  const i = c.info;
  const L = r.lineas;
  // the link
  L.push(
    i
      ? {
          id: 'enlace',
          etiqueta: 'Enlace',
          valor: `parche ${i.parche}, protocolo ${i.protocolo}; ${c.mantiene ? 'mantenido al cambiar de modo (el modo se sigue sin reconectar)' : 'no mantenido: deja el USB un momento al cambiar de modo'}`,
        }
      : desconocido('enlace', 'Enlace', 'todavía no se ha identificado'),
  );
  // 3.1: the key orders (capabilities bit 7) and the image's two screens (bits 5 and 6, shown only)
  if (i) {
    const permitidas = c.teclasPermitidas ?? true;
    L.push({
      id: 'teclas',
      etiqueta: 'Órdenes de tecla',
      valor: i.ordenesTecla
        ? permitidas
          ? 'sí: la aplicación puede cambiar el modo, poner el multímetro en tensión desde Automático y quitar el HOLD'
          : 'sí, pero usted no deja que la aplicación pulse teclas (lo cambia en el panel del banco)'
        : 'no: la imagen de su enlace no las tiene (hace falta el parche 9 con órdenes de tecla)',
    });
    const [p5, p6] = i.pantallasImagen ?? [false, false];
    if (p5 || p6) L.push({ id: 'pantallas', etiqueta: 'Pantallas de la imagen', valor: `la imagen cambia ${p5 && p6 ? 'dos pantallas' : 'una pantalla'} (bits ${[p5 ? 5 : 0, p6 ? 6 : 0].filter(Boolean).join(' y ')}): la frecuencia que suena en el generador y el aviso de frecuencia en V~` });
  }
  // the mode
  const porModo: Record<string, number> = { multimetro: 1, osciloscopio: 2, generador: 3, eleccion: 0, panel: 9 };
  const n = c.modoNumero ?? porModo[c.modo] ?? null;
  L.push({ id: 'modo', etiqueta: 'Modo', valor: `Está ${textoModo(n)}${c.modoNumero !== null ? ` (octeto de modo ${c.modoNumero})` : ''}.` });
  // what the current mode measures
  if (c.modo === 'multimetro') {
    const l = c.multimetro;
    if (!l) L.push(desconocido('multimetro', 'Multímetro', c.mensaje || 'no llega ninguna lectura reciente'));
    else {
      L.push({ id: 'multimetro', etiqueta: 'Función del multímetro', valor: `${FUNCIONES_FNIRSI[l.funcion] ?? l.funcion}${l.menu.entrada === 0 ? ' (en Automático)' : ''}` });
      const f = frecuenciaFnirsi(l);
      if (f !== null) L.push({ id: 'frecuencia-multimetro', etiqueta: 'Frecuencia en su pantalla', valor: f, desconocido: l.frecuencia === 0 });
      r.lectura = l.esperando ? 'Auto' : textoPantalla(l.pantalla);
      r.vivo = l.fiable && !l.hold && !l.esperando;
      r.aviso = l.prm ? l.motivo : l.hold ? 'HOLD: la pantalla está congelada.' : l.esperando ? 'En Auto no detecta nada en las puntas.' : !l.fiable ? l.motivo || 'Lectura no fiable (cambio de función o de escala).' : '';
    }
  } else if (c.modo === 'osciloscopio') {
    const marcha = c.enMarcha === null ? (i?.estadoEnFlujo ? 'RUN/STOP todavía no se sabe' : 'RUN/STOP no se sabe sin el flujo de estado (parche 3)') : c.enMarcha ? 'RUN' : 'STOP';
    L.push({ id: 'marcha', etiqueta: 'Osciloscopio', valor: marcha, desconocido: c.enMarcha === null });
    c.trazas.forEach((t, k) => {
      if (!t) return;
      const m = medirTraza(t);
      L.push({
        id: `ch${k + 1}`,
        etiqueta: `CH${k + 1}`,
        valor: `${coma(m.picoPico)} V de pico a pico${m.frecuencia !== null ? `, ${textoHercios(Math.round(m.frecuencia * 100) / 100)}` : ''}${t.saturada ? ' (toca los topes: es mayor)' : ''}`,
      });
    });
    if (!c.trazas[0] && !c.trazas[1]) L.push(desconocido('ch1', 'Trazas', c.mensaje || 'no llega ninguna traza reciente'));
  }
  // the generator: only what the status stream and the answer to FREQ say
  const g = c.generador;
  if (g) {
    const usb = !!i?.entradaUsb && g.forma === i.entradaUsb;
    L.push({ id: 'forma', etiqueta: 'Onda del generador', valor: `${nombreForma(g.forma, i?.entradaUsb ?? 0, i?.entradasMenu)}${usb ? ': la tabla a medida (la que envía la aplicación)' : ': una onda propia del FNIRSI'}` });
    L.push({ id: 'frecuencia-puesta', etiqueta: 'Frecuencia puesta', valor: textoHercios(g.frecuencia) });
    L.push({ id: 'amplitud', etiqueta: 'Amplitud', valor: `${coma(g.amplitud, 2)} V (solo se cambia en el aparato)` });
  } else {
    const porque = i?.estadoEnFlujo ? 'el flujo de estado todavía no lo ha dicho' : 'hace falta el flujo de estado del enlace (parche 3)';
    L.push(desconocido('forma', 'Onda del generador', `no se sabe: ${porque}`));
    if (c.frecuenciaFijada) L.push({ id: 'frecuencia-puesta', etiqueta: 'Frecuencia puesta', valor: `${textoHercios(c.frecuenciaFijada.pedida)} (la última que puso la aplicación)` });
    else L.push(desconocido('frecuencia-puesta', 'Frecuencia puesta', `no se sabe: ${porque}`));
  }
  const ff = c.frecuenciaFijada;
  // (the real frequency only from the divider the link answered, and only while the setting is still that one)
  if (ff && (!g || g.frecuencia === ff.pedida))
    L.push({ id: 'frecuencia-real', etiqueta: 'Frecuencia real', valor: `${textoHercios(ff.real)}, por el divisor del temporizador (${ff.divisor}, periodo ${ff.periodo})` });
  else
    L.push(
      desconocido(
        'frecuencia-real',
        'Frecuencia real',
        i?.frecuenciaUsb ? 'no se sabe: la aplicación solo la conoce cuando pone ella la frecuencia (orden FREQ)' : 'no se sabe: hace falta el parche 7 del enlace para que la aplicación ponga la frecuencia',
      ),
    );
  L.push(
    ff
      ? ff.salida
        ? { id: 'salida', etiqueta: 'Salida del generador', valor: 'encendida (según la respuesta a la última frecuencia que puso la aplicación)' }
        : { id: 'salida', etiqueta: 'Salida del generador', valor: 'detenida al poner la última frecuencia: solo se guardó el número y no suena nada (según la respuesta del enlace)' }
      : desconocido('salida', 'Salida del generador', 'no se sabe: la aplicación solo lo sabe por la respuesta cuando pone la frecuencia'),
  );
  if (!r.aviso && c.mensaje && c.modo !== 'multimetro') r.aviso = c.mensaje;
  return r;
}
