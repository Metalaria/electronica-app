// Types of the 3D board scene and the faces' device policy (split out of escena3d.ts in 2.3, no change): the
// stats and the parts' review, the load callbacks, how and at what size the faces are painted on this device,
// the layers and the view presets; MarcoPlaca, what the helpers of nucleo3d.ts and piezas3d.ts read of a scene.

import type { EstadoResolucion } from '../tres/motor/resolucion';
import type { DatosPlaca } from './datos';
import type { Geometria } from './geometria';
import { registrar } from '../../lib/registro';

export interface Estadisticas {
  ms: number[];
  llamadas: number;
  triangulos: number;
  textura: number;
  piezas: { biblioteca: number; propias: number };
  /** Whether the core's top and bottom are drawn (only with the layers apart: under the faces they fought
   *  with them on GPUs with less depth precision). */
  tapasNucleo?: boolean;
  /** Face shown by the inclined view (the one with most parts). */
  ladoComponentes?: 'F' | 'B';
  /** Where the load time goes (ms): building the models, merging them, the first frame with them (shader
   *  compilation and uploads), and the whole load of the parts; `modelosUnicos`: models built (equal parts
   *  share one). */
  fases?: { modelos: number; fusion: number; compilar: number; primerCuadro: number; piezas: number; modelosUnicos: number; inicio?: number; maxTramo?: number; cuadroEn?: number; esperaEntorno?: number };
  /** Frames drawn since the view opened. */
  cuadros: number;
  /** Shader programs in use after the first frame with the parts (each one is compiled by the GPU driver). */
  programas?: number;
  /** ms from the scene's creation to the full-resolution faces (the first pass is a quick low-resolution one). */
  carasFinas?: number;
  /** 0.9.2: long side (px) of the full-resolution face maps on this device (ladoCarasDispositivo). */
  ladoCaras?: number;
  /** Where the faces' time goes (0.8): see FasesCaras. */
  fasesCaras?: FasesCaras;
  /** Adaptive resolution while the view moves (0.8): base and current pixel ratio, lowest used, changes. */
  resolucion?: EstadoResolucion;
  /** 0.8: ms compiling the board's own programs (core, faces, barrels, studio) before its first frame, and
   *  from the scene's creation to that frame. */
  compilarPlaca?: number;
  primerCuadroPlaca?: number;
  /** 0.9: the check of the parts' geometry made while they load (see RevisionPiezas). */
  revision?: RevisionPiezas;
  /** 0.9: programs compiled one per task (no KHR_parallel_shader_compile) and the longest of them (ms). */
  compilacion?: { programas: number; paralela: boolean; maxPrograma: number };
  /** 0.12: the studio's environment: filtered now ('pmrem') or this device's saved copy ('memoria'). */
  entorno?: 'pmrem' | 'memoria' | null;
}

/**
 * What cargarPiezas() found while building the parts (0.9). Templates with a NaN or an infinite coordinate, or an
 * absurd vertex count, are refused (the part gets a simple body); so are library models whose pin count is not
 * the footprint's (a 3-lead TO-220 on a 5-pad footprint) or whose leads land off the footprint's pads. Kept in
 * the stats so the tests (and the diagnostic) can assert a board is clean.
 */
export interface RevisionPiezas {
  /** Distinct templates built and the vertices / triangles of the merged meshes. */
  plantillas: number;
  vertices: number;
  triangulos: number;
  /** References whose template had non-finite positions or normals (refused). */
  noFinitas: string[];
  /** References whose template had an absurd size (refused). */
  enormes: string[];
  /** «REF (modelo n patillas, huella m pads)»: library models refused for their pin count. */
  pinesDistintos: string[];
  /** «REF (x,x mm)»: library models refused because a lead landed that far beyond its pad. */
  patasFuera: string[];
  /** Largest distance (mm) a library model's lead lands beyond its footprint pad, over the accepted parts. */
  maxDesvio: number;
  /** Non-finite values found in the merged buffers (always 0 once the templates are checked). */
  fusionNoFinitos: number;
  /** 0.10: parts and triangles by descriptor type (`m.tipo`), and how many of them are library models. */
  porTipo?: Record<string, { piezas: number; triangulos: number; biblioteca: number }>;
  /** 0.10: references drawn as a plain box (a footprint nothing recognised: `caja` or `generico`). */
  genericos?: string[];
  /** 0.10: ICs (DIP, SOIC/SOP and QFP with 8 pins or more, SIP with more than four) without a printed marking. */
  sinRotulo?: string[];
}

/** Callbacks of cargarPiezas(): progress (parts placed / total) and the phase about to start (diagnostic). */
export interface AvisosCarga {
  alProgreso?: (hechas: number, total: number) => void;
  /** «pieza 237: R1», «uniendo», «compilando 2/9», called before each step starts. */
  alFase?: (fase: string) => void;
}

/**
 * How the full-resolution faces are painted (0.8). 'directo': as in 0.7 — a canvas of the page per map, uploaded
 * with texImage2D(canvas), one face per task: right where the canvas is rasterised by the GPU and uploaded GPU to
 * GPU (Chromium on the desktop: WebView2), where it costs the page a few ms; Android left it in 0.9.1 (see
 * modoCarasPorDefecto). 'trabajador': painted by a worker
 * (OffscreenCanvas) and uploaded as plain pixels in strips (WebKit: WKWebView, WebKitGTK, where the page's
 * thread rasterised and converted the 4096 px faces for over a second). 'franjas': the same, painted in bands on
 * the page's thread (WebKit without OffscreenCanvas in workers).
 */
export type ModoCaras = 'directo' | 'trabajador' | 'franjas';

/** The mode for this WebView (the key «epa-caras» of localStorage forces one, for tests and comparisons). */
export function modoCarasPorDefecto(): ModoCaras {
  try {
    const m = globalThis.localStorage?.getItem('epa-caras');
    if (m === 'directo' || m === 'trabajador' || m === 'franjas') return m;
  } catch {
    /* no storage */
  }
  // WebKit: the page's thread rasterises and converts a large canvas itself (0.8). Android stays direct: in
  // 0.9.1 the worker's software canvas closed the app on the Xiaomi Pad 6 already in the quick pass of the Neo
  // Geo board («caras tras 0,5 s»), while the direct quick pass had always worked there; what closed it in 0.9.0
  // was the direct pass at 4096 px, so Android paints the full faces at 2048 px instead (ladoCarasDispositivo).
  return esWebKit() ? 'trabajador' : 'directo';
}

/** localStorage keys of the faces' size guard (0.9.2): the device's lowered maximum and the pass in flight. */
const CLAVE_MAX = 'epa-caras-max';
const CLAVE_INTENTO = 'epa-caras-intento';

/**
 * Long side (px) of the full-resolution face maps on this device: 4096, 2048 on Android (4096 closed the app on
 * the Xiaomi Pad 6 with the Neo Geo and Super Nintendo boards), never above the GPU's maximum. A full pass
 * leaves its size in localStorage while it runs; if the app died in it (the key is still there next time), the
 * device's maximum is halved and remembered, down to 1024 px (the quick pass's size that always worked there).
 */
export function ladoCarasDispositivo(maxGpu: number): number {
  let lado = esAndroid() ? 2048 : 4096;
  try {
    const ls = globalThis.localStorage;
    const guardado = Number(ls?.getItem(CLAVE_MAX) ?? 0);
    if (guardado >= 1024) lado = Math.min(lado, guardado);
    const intento = Number(ls?.getItem(CLAVE_INTENTO) ?? 0);
    if (intento >= 1024) {
      lado = Math.min(lado, Math.max(1024, intento / 2));
      ls?.setItem(CLAVE_MAX, String(lado));
      ls?.removeItem(CLAVE_INTENTO);
      registrar('aviso', 'placa 3D', `la última pasada de caras de ${intento} px no terminó (la aplicación se cerró): desde ahora, caras de ${lado} px en este dispositivo`);
    }
  } catch {
    /* no storage: the default size */
  }
  return Math.min(lado, maxGpu);
}

export function marcarIntento(lado: number | null): void {
  try {
    if (lado == null) globalThis.localStorage?.removeItem(CLAVE_INTENTO);
    else globalThis.localStorage?.setItem(CLAVE_INTENTO, String(lado));
  } catch {
    /* no storage */
  }
}

/** WKWebView, WebKitGTK, Safari (not Chromium-based browsers that say AppleWebKit too). */
export function esWebKit(): boolean {
  const ua = globalThis.navigator?.userAgent ?? '';
  return /AppleWebKit/i.test(ua) && !/Chrome|Chromium|CriOS|Edg|Android/i.test(ua);
}

/** Android's WebView (and Chrome for Android). */
export function esAndroid(): boolean {
  return /Android/i.test(globalThis.navigator?.userAgent ?? '');
}

/**
 * Phases of the faces (ms). `cuarto`: the quick quarter-resolution pass on the page's thread (both faces: drawing
 * calls, read back, upload). `completa`: the full resolution — `modo` 'trabajador' (painted by a worker) or
 * 'franjas' (bands painted on the page's thread, when the WebView has no OffscreenCanvas in workers; `motivo`
 * says why); `geometria`, `pintar`, `leer` (raster flush and copy of the pixels), `voltear`: painting work (in
 * the worker or on the page); `espera`: from asking the worker to having the first face's pixels; `subir`:
 * page-thread time uploading strips (`franjas` of them), `maxTarea`: longest page-thread slice of all this;
 * `total`: from the start of the pass to both faces on screen.
 */
export interface FasesCaras {
  /** The mode used for the full resolution. */
  modo: ModoCaras;
  cuarto: { pintar: number; leer: number; subir: number };
  completa?: {
    modo: ModoCaras;
    motivo?: string;
    geometria: number;
    pintar: number;
    leer: number;
    voltear: number;
    espera: number;
    subir: number;
    /** Waiting, between tasks, for the GPU to take the previous strips (the page is free meanwhile). */
    gpu: number;
    franjas: number;
    maxTarea: number;
    total: number;
  };
}

export interface CapasEscena {
  F: boolean;
  B: boolean;
  mascara: boolean;
  serigrafia: boolean;
  componentes: boolean;
}

export type Vista = 'iso' | 'arriba' | 'abajo' | 'lado';

/** What the core and parts helpers read of a scene: the board, its size (mm) and thickness, the stats. */
export interface MarcoPlaca {
  d: DatosPlaca;
  g: Geometria;
  W: number;
  H: number;
  t: number;
  stats: Estadisticas;
  /** Board point (u) → model coordinates (mm, y up, origin at the board centre). */
  p(x: number, y: number): [number, number];
}
