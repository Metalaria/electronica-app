// The 2C53T's screen (320 × 240 logical pixels, like the real 2.8" TFT): oscilloscope with its 12 × 8 grid,
// trigger and ground markers, automatic measurements, cursors, math, FFT and X-Y; the multimeter and the
// generator screens; the menus. Drawn on demand (no animation loop): the component calls `dibujar` when a
// capture or a setting changes. Returns the tap zones of what is drawn (menu items, generator fields).

import type { Fnirsi } from './logica.svelte.ts';
import { DIV_H, DIV_V, type Espectro } from '../motor/osciloscopio.ts';
import { FORMAS } from '../motor/generador.ts';
import { FN_DMM_LISTA, MATES, MEDIDAS_FNIRSI, MODOS_PANTALLA, type IdMedida } from './logica.svelte.ts';
import { aEspanol, prefijo } from '../../grafica/formato';

export const ANCHO = 320;
export const ALTO = 240;
const X0 = 10;
const Y0 = 18;
const DIV = 25;
const GW = DIV * DIV_H;
const GH = DIV * DIV_V;

export const COLOR = { ch1: '#f6e23c', ch2: '#3cd2f4', mates: '#f45fd8', fft: '#7cf47c', menu: '#2a8f4a', rejilla: '#5a5f66' };

export interface Zona {
  x: number;
  y: number;
  w: number;
  h: number;
  accion: string;
}

/** «1,00 V», «200 mV», «13,9 Hz»: three significant figures with the SI prefix (instrument style). */
export function si(v: number | null | undefined, u: string, cifras = 3): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '----';
  const [m, p] = prefijo(v);
  const x = v / m;
  const dec = Math.max(0, cifras - 1 - Math.floor(Math.log10(Math.abs(x) || 1)));
  return `${aEspanol(x.toFixed(Math.min(dec, 4)))}${p}${u}`;
}

/**
 * 2.3: a measurement as the real unit prints it, «Freq:1.00KHz», «Vp-p:312.0mV», «Wid+:504.0uS»: the value in the
 * unit of its kind that leaves it under 1000 (firmware V1.2.0: Hz, KHz, MHz; nS, uS, mS, S; %; mV, V), with a point,
 * two decimals under 100 and one from 100 up (every photograph of the owner's unit fits that rule).
 */
export function medidaPantalla(v: number | null | undefined, tipo: 'f' | 't' | '%' | 'v'): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '----';
  const escalas: Record<string, [number, string][]> = {
    f: [[1, 'Hz'], [1e3, 'KHz'], [1e6, 'MHz']],
    t: [[1e-9, 'nS'], [1e-6, 'uS'], [1e-3, 'mS'], [1, 'S']],
    '%': [[1, '%']],
    v: [[1e-3, 'mV'], [1, 'V']],
  };
  const lista = escalas[tipo]!;
  let [m, u] = lista[lista.length - 1]!;
  for (const [mm, uu] of lista) {
    if (Math.abs(v) / mm < 1000) {
      [m, u] = [mm, uu];
      break;
    }
  }
  const x = v / m;
  return `${x.toFixed(Math.abs(x) >= 100 ? 1 : 2)}${u}`;
}

/** The value of measurement `id` from the simulated channel's measurements, and its kind (2.3). */
function valorMedida(m: NonNullable<ReturnType<Fnirsi['medidas']>>, id: IdMedida): [number | null, 'f' | 't' | '%' | 'v'] {
  const ciclo = m.ciclo;
  switch (id) {
    case 'freq': return [m.f, 'f'];
    case 'peri': return [m.periodo, 't'];
    case 'duty+': return [ciclo, '%'];
    case 'duty-': return [ciclo === null ? null : 100 - ciclo, '%'];
    case 'wid+': return [ciclo === null || m.periodo === null ? null : (ciclo / 100) * m.periodo, 't'];
    case 'wid-': return [ciclo === null || m.periodo === null ? null : (1 - ciclo / 100) * m.periodo, 't'];
    case 'vmax': return [m.vmax, 'v'];
    case 'vmin': return [m.vmin, 'v'];
    // (the real unit's «Amp:» read equal to «Vp-p:» or a few mV under it in the owner's readings)
    case 'vpp': case 'amp': return [m.vpp, 'v'];
    case 'vrms': return [m.vrms, 'v'];
    case 'avg': return [m.vmedia, 'v'];
  }
}

function texto(ctx: CanvasRenderingContext2D, t: string, x: number, y: number, color: string, tam = 9, alinear: CanvasTextAlign = 'left', negrita = false) {
  ctx.fillStyle = color;
  ctx.font = `${negrita ? '700 ' : ''}${tam}px "Source Sans 3", system-ui, sans-serif`;
  ctx.textAlign = alinear;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(t, x, y);
}

function pastilla(ctx: CanvasRenderingContext2D, t: string, x: number, y: number, fondo: string, color = '#fff', w?: number): number {
  ctx.font = '700 8.5px "Source Sans 3", system-ui, sans-serif';
  const ancho = w ?? ctx.measureText(t).width + 8;
  ctx.fillStyle = fondo;
  ctx.beginPath();
  ctx.roundRect(x, y, ancho, 12, 3);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.fillText(t, x + ancho / 2, y + 9);
  return ancho;
}

function rejilla(ctx: CanvasRenderingContext2D) {
  ctx.strokeStyle = COLOR.rejilla;
  ctx.lineWidth = 0.6;
  ctx.setLineDash([1, 2.5]);
  ctx.beginPath();
  for (let i = 1; i < DIV_H; i++) {
    ctx.moveTo(X0 + i * DIV + 0.5, Y0);
    ctx.lineTo(X0 + i * DIV + 0.5, Y0 + GH);
  }
  for (let j = 1; j < DIV_V; j++) {
    ctx.moveTo(X0, Y0 + j * DIV + 0.5);
    ctx.lineTo(X0 + GW, Y0 + j * DIV + 0.5);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#8a9099';
  ctx.strokeRect(X0 + 0.5, Y0 + 0.5, GW, GH);
  // Centre axes with minor ticks.
  ctx.beginPath();
  const cx = X0 + GW / 2;
  const cy = Y0 + GH / 2;
  for (let i = 0; i <= DIV_H * 5; i++) {
    const x = X0 + (i * DIV) / 5;
    ctx.moveTo(x, cy - 2);
    ctx.lineTo(x, cy + 2);
  }
  for (let j = 0; j <= DIV_V * 5; j++) {
    const y = Y0 + (j * DIV) / 5;
    ctx.moveTo(cx - 2, y);
    ctx.lineTo(cx + 2, y);
  }
  ctx.stroke();
}

function traza(ctx: CanvasRenderingContext2D, y: Float64Array, vDiv: number, pos: number, color: string) {
  const n = y.length;
  ctx.save();
  ctx.beginPath();
  ctx.rect(X0, Y0, GW, GH);
  ctx.clip();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.1;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  const cy = Y0 + GH / 2;
  for (let i = 0; i < n; i++) {
    const px = X0 + (i / (n - 1)) * GW;
    const py = cy - (y[i]! / vDiv + pos) * DIV;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.restore();
}

function marcadorCero(ctx: CanvasRenderingContext2D, pos: number, color: string, etiqueta: string) {
  const y = Math.max(Y0 + 4, Math.min(Y0 + GH - 4, Y0 + GH / 2 - pos * DIV));
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(X0 - 9, y - 5);
  ctx.lineTo(X0 - 2, y - 5);
  ctx.lineTo(X0 + 3, y);
  ctx.lineTo(X0 - 2, y + 5);
  ctx.lineTo(X0 - 9, y + 5);
  ctx.closePath();
  ctx.fill();
  texto(ctx, etiqueta, X0 - 6, y + 3, '#000', 7.5, 'center', true);
}

export function dibujar(ctx: CanvasRenderingContext2D, f: Fnirsi): Zona[] {
  const zonas: Zona[] = [];
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, ANCHO, ALTO);
  if (!f.encendido) return zonas;
  if (f.modo === 'osc') dibujarOsc(ctx, f, zonas);
  else if (f.modo === 'dmm') dibujarDmm(ctx, f);
  else dibujarGen(ctx, f, zonas);
  if (f.menu === 'principal') {
    // The menu covers the screen: only its tiles can be touched.
    zonas.length = 0;
    dibujarPrincipal(ctx, f, zonas);
  }
  return zonas;
}

// ------------------------------------------------------------------ oscilloscope

function dibujarOsc(ctx: CanvasRenderingContext2D, f: Fnirsi, zonas: Zona[]) {
  const c = f.captura;
  const fft = f.mates === 'fft1' || f.mates === 'fft2';
  // Top bar.
  let x = 4;
  x += pastilla(ctx, f.xy ? 'X-Y' : fft ? 'FFT' : 'Y-T', x, 3, '#3d6b49') + 4;
  x += pastilla(ctx, `H=${si(f.sDiv, 's')}`, x, 3, '#1f3f2a', '#d8ffd8') + 4;
  const estado = f.esperando ? 'ESPERA' : f.run ? (c && !c.disparada && f.disparo.modo === 'auto' && !c.estatica ? 'AUTO' : 'RUN') : 'STOP';
  x += pastilla(ctx, estado, x, 3, estado === 'STOP' ? '#c0392b' : estado === 'ESPERA' ? '#c27c0e' : '#2a8f4a', '#fff', 46) + 4;
  const src = f.disparo.fuente === 0 ? COLOR.ch1 : COLOR.ch2;
  texto(ctx, `${f.disparo.subida ? '↑' : '↓'} ${si(f.disparo.nivel, 'V')}`, x + 2, 12, src, 9, 'left', true);
  // 2.3: what the arrows do (photographs of the owner's unit: «V» and «H» with the scales, two small arrows with the
  // positions), in the colour of the channel ▲ ▼ act on (FNIRSI's manual: yellow CH1, blue CH2)
  const colFlechas = f.activo === 0 ? COLOR.ch1 : COLOR.ch2;
  const flechas = f.modoFlechas === 0 ? 'V H' : f.modoFlechas === 1 ? '↕ ↔' : '↕T ↔';
  pastilla(ctx, flechas, 236, 3, '#1b1d20', colFlechas, 30);
  // 2.3: the generator's icon (FNIRSI's manual: the waveform it gives; grey, its output is stopped)
  pastilla(ctx, '∿', 270, 3, '#1b1d20', f.dds.salida ? '#7cf47c' : '#777', 20);
  // Battery.
  ctx.strokeStyle = '#cfcfcf';
  ctx.strokeRect(296, 4, 18, 9);
  ctx.fillStyle = '#7cf47c';
  ctx.fillRect(298, 6, 12, 5);
  ctx.fillRect(314, 6.5, 2, 4);

  rejilla(ctx);

  if (fft) dibujarFft(ctx, f, f.espectro());
  else if (f.xy) {
    const a = c?.y[0];
    const b = c?.y[1];
    if (a && b) {
      const c1 = f.canales[0]!;
      const c2 = f.canales[1]!;
      ctx.save();
      ctx.beginPath();
      ctx.rect(X0, Y0, GW, GH);
      ctx.clip();
      ctx.strokeStyle = COLOR.ch1;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < a.length; i++) {
        const px = X0 + GW / 2 + (a[i]! / c1.vDiv + c1.pos) * DIV;
        const py = Y0 + GH / 2 - (b[i]! / c2.vDiv + c2.pos) * DIV;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    } else texto(ctx, 'X-Y: active los dos canales', X0 + GW / 2, Y0 + GH / 2, '#aaa', 10, 'center');
  } else {
    for (let k = 1; k >= 0; k--) {
      const y = c?.y[k];
      const ch = f.canales[k]!;
      if (y && ch.on) traza(ctx, y, ch.vDiv, ch.pos, k === 0 ? COLOR.ch1 : COLOR.ch2);
    }
    if (f.mates === 'suma' || f.mates === 'resta' || f.mates === 'producto') {
      const m = f.trazaMates();
      const ch = f.canales[0]!;
      if (m) traza(ctx, m, f.mates === 'producto' ? ch.vDiv * ch.vDiv * 2 : ch.vDiv, 0, COLOR.mates);
    }
  }

  if (!fft && !f.xy) {
    for (let k = 1; k >= 0; k--) {
      const ch = f.canales[k]!;
      if (ch.on) marcadorCero(ctx, ch.pos, k === 0 ? COLOR.ch1 : COLOR.ch2, String(k + 1));
    }
    // Trigger level (right edge) and trigger instant (top).
    const fc = f.canales[f.disparo.fuente]!;
    const ty = Y0 + GH / 2 - (f.disparo.nivel / fc.vDiv + fc.pos) * DIV;
    if (ty > Y0 && ty < Y0 + GH) {
      ctx.fillStyle = src;
      ctx.beginPath();
      ctx.moveTo(X0 + GW + 8, ty - 5);
      ctx.lineTo(X0 + GW + 2, ty);
      ctx.lineTo(X0 + GW + 8, ty + 5);
      ctx.fill();
    }
    const tx = X0 + GW / 2 - (f.hpos / f.sDiv) * DIV;
    if (tx >= X0 && tx <= X0 + GW) {
      ctx.fillStyle = '#ff8a3d';
      ctx.beginPath();
      ctx.moveTo(tx - 4, Y0);
      ctx.lineTo(tx + 4, Y0);
      ctx.lineTo(tx, Y0 + 6);
      ctx.fill();
    }
  }

  // Cursors.
  const lc = f.lecturaCursores();
  if (lc && !f.xy) {
    ctx.strokeStyle = '#ff8a3d';
    ctx.setLineDash([3, 2]);
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    for (const p of [f.cur.a, f.cur.b]) {
      if (f.cursores === 'tiempo' || fft) {
        const px = X0 + GW / 2 + p * DIV;
        ctx.moveTo(px, Y0);
        ctx.lineTo(px, Y0 + GH);
      } else {
        const py = Y0 + GH / 2 - p * DIV;
        ctx.moveTo(X0, py);
        ctx.lineTo(X0 + GW, py);
      }
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(0,0,0,0.72)';
    ctx.fillRect(X0 + 2, Y0 + 2, 104, 36);
    if (fft) {
      const e = f.espectro();
      const fa = cursorFrecuencia(f, f.cur.a);
      const fb = cursorFrecuencia(f, f.cur.b);
      texto(ctx, `A: ${si(fa, 'Hz')} ${nivelTexto(e, fa)}`, X0 + 5, Y0 + 12, '#ffb07a', 8.5);
      texto(ctx, `B: ${si(fb, 'Hz')} ${nivelTexto(e, fb)}`, X0 + 5, Y0 + 23, '#ffb07a', 8.5);
      texto(ctx, `ΔF: ${si(fb - fa, 'Hz')}`, X0 + 5, Y0 + 34, '#ffb07a', 8.5);
    } else if (f.cursores === 'tiempo') {
      texto(ctx, `Δt: ${si(lc.delta, 's')}`, X0 + 5, Y0 + 12, '#ffb07a', 8.5);
      texto(ctx, `1/Δt: ${si(lc.inversa, 'Hz')}`, X0 + 5, Y0 + 23, '#ffb07a', 8.5);
      texto(ctx, `A ${si(lc.a, 's')}  B ${si(lc.b, 's')}`, X0 + 5, Y0 + 34, '#ffb07a', 8);
    } else {
      texto(ctx, `ΔV: ${si(lc.delta, 'V')}`, X0 + 5, Y0 + 12, '#ffb07a', 8.5);
      texto(ctx, `A: ${si(lc.a, 'V')}`, X0 + 5, Y0 + 23, '#ffb07a', 8.5);
      texto(ctx, `B: ${si(lc.b, 'V')}`, X0 + 5, Y0 + 34, '#ffb07a', 8.5);
    }
  }

  // Automatic measurements (PRM).
  if (f.prm && !fft) {
    const filas: { k: number; m: ReturnType<Fnirsi['medidas']> }[] = [];
    for (let k = 0; k < 2; k++) if (f.canales[k]!.on && c?.y[k] && f.medidasSel[k]!.length) filas.push({ k, m: f.medidas(k) });
    if (filas.length) {
      const h = filas.length * 22 + 4;
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      ctx.fillRect(X0 + 1, Y0 + GH - h - 1, GW - 2, h);
      // 2.3: the measurements chosen with PRM, each as the real unit prints it («Freq:1.00KHz»), four to a line
      filas.forEach(({ k, m }, i) => {
        if (!m) return;
        const col = k === 0 ? COLOR.ch1 : COLOR.ch2;
        const y = Y0 + GH - h + 11 + i * 22;
        const sel = MEDIDAS_FNIRSI.filter((x) => f.medidasSel[k]!.includes(x.id)).slice(0, 8);
        sel.forEach((md, j) => {
          const [v, tipo] = valorMedida(m, md.id);
          texto(ctx, `${md.etiqueta}${medidaPantalla(v, tipo)}`, X0 + 5 + (j % 4) * 73, y + Math.floor(j / 4) * 10, col, 8.5);
        });
      });
    }
  }

  // Bottom bar.
  const info = (k: number) => {
    const ch = f.canales[k]!;
    return ch.on ? `${si(ch.vDiv, 'V')} ${ch.menuX10 ? 'X10' : 'X1'} ${ch.ac ? 'AC' : 'DC'}` : 'OFF';
  };
  texto(ctx, info(0), 4, 233, COLOR.ch1, 9, 'left', true);
  texto(ctx, `T ${{ auto: 'Auto', normal: 'Normal', single: 'Single' }[f.disparo.modo]} ${f.disparo.subida ? '↑' : '↓'} CH${f.disparo.fuente + 1}`, 160, 233, '#e8e8e8', 9, 'center', true);
  texto(ctx, info(1), 316, 233, COLOR.ch2, 9, 'right', true);
  if (f.mover) texto(ctx, `▲▼ mueve CH${f.activo + 1}`, 160, 224, '#ffb84d', 8, 'center');
  else {
    texto(ctx, `CH${f.activo + 1} activo`, f.activo === 0 ? 4 : 316, 224, f.activo === 0 ? COLOR.ch1 : COLOR.ch2, 7.5, f.activo === 0 ? 'left' : 'right');
    // (2.2: the arrow mode SELECT chose, when it is not the scales)
    if (f.modoFlechas === 1) texto(ctx, '◄► posición · ▲▼ CH1 y disparo', 160, 224, '#ffb84d', 8, 'center');
    else if (f.modoFlechas === 2) texto(ctx, '◄► posición · ▲▼ nivel de disparo', 160, 224, '#ffb84d', 8, 'center');
  }

  if (!c && f.run && f.disparo.modo !== 'auto') texto(ctx, 'Esperando el disparo…', X0 + GW / 2, Y0 + 40, '#ffb84d', 10, 'center', true);

  if (f.menu && f.menu !== 'principal') dibujarMenu(ctx, f, zonas);
}

export function cursorFrecuencia(f: Fnirsi, div: number): number {
  const fs = f.captura ? 1 / f.captura.dt : 0;
  return ((div + DIV_H / 2) / DIV_H) * (fs / 2);
}

function nivelTexto(e: Espectro | null, fr: number): string {
  if (!e) return '';
  const k = Math.round(fr / (e.f[1]! - e.f[0]!));
  const v = e.db[Math.max(0, Math.min(e.db.length - 1, k))];
  return v === undefined ? '' : `${aEspanol(v.toFixed(1))} dBV`;
}

/** Spectrum: 10 dB/div, top of the screen at +10 dBV; 0 … fs/2 across the 12 divisions. */
function dibujarFft(ctx: CanvasRenderingContext2D, f: Fnirsi, e: Espectro | null) {
  if (!e) {
    texto(ctx, 'FFT: conecte y active el canal', X0 + GW / 2, Y0 + GH / 2, '#aaa', 10, 'center');
    return;
  }
  const n = e.f.length;
  ctx.save();
  ctx.beginPath();
  ctx.rect(X0, Y0, GW, GH);
  ctx.clip();
  ctx.strokeStyle = COLOR.fft;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let k = 0; k < n; k++) {
    const px = X0 + (k / n) * GW;
    const py = Y0 + ((10 - e.db[k]!) / 10) * DIV;
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.restore();
  const span = e.f[n - 1]! + (e.f[1]! - e.f[0]!);
  texto(ctx, `${si(span / DIV_H, 'Hz')}/div  10 dB/div  ref +10 dBV  Δf ${si(e.df, 'Hz')}`, X0 + 4, Y0 + GH - 4, COLOR.fft, 8);
  void f;
}

function dibujarMenu(ctx: CanvasRenderingContext2D, f: Fnirsi, zonas: Zona[]) {
  const items = f.itemsMenu();
  // (2.3: the titles of the real unit's panels: «Ajustes de CH1», «Ajustes de disparo»; PRM's grid of measurements)
  const titulo = f.menu === 'ch1' ? 'Ajustes de CH1' : f.menu === 'ch2' ? 'Ajustes de CH2' : f.menu === 'disparo' ? 'Ajustes de disparo' : f.menu === 'medidas' ? 'Medidas (PRM)' : 'Funciones';
  const w = 118;
  const x = ANCHO - w - 4;
  const VISIBLES = 7;
  const desde = items.length <= VISIBLES ? 0 : Math.max(0, Math.min(items.length - VISIBLES, f.item - 3));
  const h = 18 + Math.min(VISIBLES, items.length) * 26;
  ctx.fillStyle = 'rgba(20,28,24,0.94)';
  ctx.strokeStyle = COLOR.menu;
  ctx.beginPath();
  ctx.roundRect(x, Y0 + 2, w, h, 4);
  ctx.fill();
  ctx.stroke();
  texto(ctx, titulo, x + 6, Y0 + 14, '#9fe8b0', 9, 'left', true);
  items.forEach((it, i) => {
    if (i < desde || i >= desde + VISIBLES) return;
    const y = Y0 + 18 + (i - desde) * 26;
    const sel = i === f.item;
    ctx.fillStyle = sel ? COLOR.menu : 'rgba(255,255,255,0.06)';
    ctx.fillRect(x + 3, y, w - 6, 24);
    texto(ctx, it.nombre, x + 7, y + 9.5, sel ? '#fff' : '#bcd', 8);
    texto(ctx, `◄ ${it.valor} ►`, x + w - 7, y + 20, '#fff', 9, 'right', true);
    zonas.push({ x: x + 3, y, w: w - 6, h: 24, accion: `item:${i}` });
  });
}

function dibujarPrincipal(ctx: CanvasRenderingContext2D, f: Fnirsi, zonas: Zona[]) {
  ctx.fillStyle = 'rgba(0,0,0,0.85)';
  ctx.fillRect(0, 0, ANCHO, ALTO);
  texto(ctx, 'MENU', ANCHO / 2, 30, '#fff', 12, 'center', true);
  // (2.2: the real unit's four modes in its order, MODOS_PANTALLA)
  MODOS_PANTALLA.forEach((m, i) => {
    const t = m.nombre;
    const x = 8 + i * 77;
    const y = 60;
    ctx.fillStyle = i === f.item ? COLOR.menu : '#1e2622';
    ctx.strokeStyle = '#4a7a5a';
    ctx.beginPath();
    ctx.roundRect(x, y, 72, 110, 8);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    if (m.id === 'osc') {
      for (let k = 0; k <= 40; k++) {
        const px = x + 6 + k * 1.5;
        const py = y + 45 - 18 * Math.sin((k / 40) * 2 * Math.PI * 1.5);
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
    } else if (m.id === 'dmm') {
      ctx.rect(x + 14, y + 22, 44, 46);
      ctx.moveTo(x + 22, y + 34);
      ctx.lineTo(x + 50, y + 34);
    } else if (m.id === 'gen') {
      ctx.moveTo(x + 6, y + 60);
      for (let k = 0; k < 3; k++) {
        ctx.lineTo(x + 6 + k * 20, y + 30);
        ctx.lineTo(x + 16 + k * 20, y + 30);
        ctx.lineTo(x + 16 + k * 20, y + 60);
        ctx.lineTo(x + 26 + k * 20, y + 60);
      }
    } else {
      // a plain gear-like ring: the settings (not simulated)
      ctx.arc(x + 36, y + 45, 16, 0, 2 * Math.PI);
      ctx.moveTo(x + 42, y + 45);
      ctx.arc(x + 36, y + 45, 6, 0, 2 * Math.PI);
    }
    ctx.stroke();
    ctx.lineWidth = 1;
    // (a long name with a space goes on two lines: «Generador / de señal»)
    const corte = t.length > 12 ? t.indexOf(' ') : -1;
    const partes = corte > 0 ? [t.slice(0, corte), t.slice(corte + 1)] : [t];
    partes.forEach((p, k) => texto(ctx, p, x + 36, y + 90 + k * 12 - (partes.length - 1) * 6, '#fff', 9, 'center', true));
    zonas.push({ x, y, w: 72, h: 110, accion: `modo:${m.id}` });
  });
  texto(ctx, f.avisoModos || '◄ ► o toque para elegir · tecla azul: entrar · MENU: volver', ANCHO / 2, 200, f.avisoModos ? '#ffd27a' : '#aaa', 9, 'center');
}

// ------------------------------------------------------------------ multimeter

function dibujarDmm(ctx: CanvasRenderingContext2D, f: Fnirsi) {
  pastilla(ctx, 'Multímetro', 4, 3, '#3d6b49');
  if (f.holdDmm) pastilla(ctx, 'HOLD', 280, 3, '#c27c0e', '#fff', 36);
  texto(ctx, f.textoDmm || FN_DMM_LISTA[f.fnDmm]!.nombre, 160, 40, '#9fe8b0', 13, 'center', true);
  const l = f.lecturaDmm;
  const t = l ? l.texto.replace('.', ',') : '-----';
  texto(ctx, t, 160, 122, '#ffffff', 52, 'center', true);
  texto(ctx, l?.unidad ?? '', 160, 152, '#ffffff', 18, 'center', true);
  if (l && l.incertidumbre !== null) texto(ctx, `± ${si(l.incertidumbre, '').replace(/[a-zµ]?$/, '')} ${l.unidad.replace(/^[kMmµn]/, '')}`, 160, 172, '#888', 9, 'center');
  const borne = f.borne === 'V' ? 'VΩ' : f.borne === 'mA' ? 'mA' : '10A';
  if (f.entradaDmm === 1) texto(ctx, 'MOVE: continua o alterna', 160, 186, '#888', 9, 'center');
  texto(ctx, `Punta roja: ${borne}   ·   ◄ ► función   ·   19 999 cuentas`, 160, 200, '#aaa', 9, 'center');
  if (!f.fusibleMA && f.borne === 'mA') texto(ctx, 'Fusible mA fundido', 160, 216, '#ff6b6b', 10, 'center', true);
  // 2.3: the three boxes (FNIRSI's manual: maximum, minimum and «average» = (max + min) / 2 of the range's readings;
  // their labels as the firmware V1.2.0 has them, MAX, MEAN and MIN)
  const cj = f.cajasDmm;
  if (cj) {
    const u = cj.unidad.replace(/^[kMmµn]/, '');
    const cajas: [string, number][] = [['MAX', cj.max], ['MEAN', (cj.max + cj.min) / 2], ['MIN', cj.min]];
    cajas.forEach(([t, v], i) => {
      const x = 8 + i * 104;
      ctx.fillStyle = '#1b1d20';
      ctx.fillRect(x, 222, 100, 16);
      texto(ctx, `${t} ${si(v, u, 4)}`, x + 50, 234, '#d8e8ff', 9, 'center', true);
    });
  }
}

// ------------------------------------------------------------------ generator

function dibujarGen(ctx: CanvasRenderingContext2D, f: Fnirsi, zonas: Zona[]) {
  pastilla(ctx, 'Generador DDS', 4, 3, '#3d6b49');
  const d = f.dds;
  pastilla(ctx, d.salida ? 'SALIDA ON' : 'SALIDA OFF', 250, 3, d.salida ? '#2a8f4a' : '#7a2a2a', '#fff', 66);
  // Preview of the waveform (two periods).
  const x0 = 14;
  const y0 = 26;
  const w = 292;
  const h = 70;
  ctx.strokeStyle = '#333';
  ctx.strokeRect(x0, y0, w, h);
  // (2.3, FNIRSI's manual: the waveform is drawn in grey while the output is stopped)
  ctx.strokeStyle = d.salida ? COLOR.ch1 : '#777';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (let i = 0; i <= 300; i++) {
    const fr = ((i / 300) * 2) % 1;
    const v = muestraForma(d.forma, fr, d.ciclo / 100, d.simetria / 100);
    const px = x0 + (i / 300) * w;
    const py = y0 + h - 6 - v * (h - 12);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.lineWidth = 1;
  const items = f.itemsGen();
  // (2.2: level 0 marks the wave's row; level 1 the row under the cursor; level 2 also outlines it: its value is being edited)
  const marcada = f.nivelGen === 0 ? 0 : f.itemGen;
  items.forEach((it, i) => {
    const y = 104 + i * 22;
    const sel = i === marcada;
    // (2.3, owner: on a wave without a duty cycle its row is drawn in grey, and the cursor skips it)
    const gris = it.inactivo === true;
    ctx.fillStyle = sel ? COLOR.menu : 'rgba(255,255,255,0.05)';
    ctx.fillRect(14, y, 292, 20);
    if (sel && f.nivelGen === 2) {
      ctx.strokeStyle = '#ffb84d';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(14.75, y + 0.75, 290.5, 18.5);
      ctx.lineWidth = 1;
    }
    texto(ctx, it.nombre, 22, y + 14, gris ? '#666' : sel ? '#fff' : '#bcd', 10);
    let v = it.valor;
    if (it.nombre === 'Frecuencia') v = si(d.frecuencia, 'Hz', 5);
    if (it.nombre === 'Amplitud') v = `${aEspanol(d.amplitud.toFixed(2))} V (0 … ${aEspanol(d.amplitud.toFixed(2))} V)`;
    texto(ctx, gris ? v : `◄ ${v} ►`, 298, y + 14, gris ? '#666' : '#fff', 10, 'right', true);
    if (!gris) zonas.push({ x: 14, y, w: 292, h: 20, accion: `gen:${i}` });
  });
  const ayuda =
    f.nivelGen === 0
      ? '▲ ▼ forma de onda · tecla azul: ajustes · mantenida: salida'
      : f.nivelGen === 1
        ? '▲ ▼ elegir línea · tecla azul: editar · MENU: formas'
        : marcada === 1
          ? `▲ ▼ ±${['1', '10', '100'][f.digitoGen] ?? '1'} Hz · ◄ ► otra cifra · MENU: volver`
          : '▲ ▼ ◄ ► cambian el valor · MENU: volver';
  texto(ctx, ayuda, 160, 234, '#aaa', 8.5, 'center');
  void FORMAS;
}

/** One period of each DDS waveform, 0 … 1 (for the preview). */
export function muestraForma(forma: string, x: number, ciclo: number, sim: number): number {
  switch (forma) {
    case 'seno':
      return 0.5 - 0.5 * Math.cos(2 * Math.PI * x);
    case 'cuadrada':
      return x < ciclo ? 1 : 0;
    case 'continua':
      return 1;
    case 'sierra':
      return x < sim ? x / Math.max(sim, 1e-6) : (1 - x) / Math.max(1 - sim, 1e-6);
    case 'media-onda':
      return Math.max(0, Math.sin(2 * Math.PI * x));
    case 'onda-completa':
      return Math.abs(Math.sin(Math.PI * x));
    case 'escalon-subida':
      return Math.floor(5 * x) / 4;
    case 'escalon-bajada':
      return 1 - Math.floor(5 * x) / 4;
    case 'exp-subida':
      return (1 - Math.exp(-5 * x)) / (1 - Math.exp(-5));
    case 'exp-bajada':
      return (Math.exp(-5 * x) - Math.exp(-5)) / (1 - Math.exp(-5));
    case 'multitono':
      return 0.5 * (1 + (Math.sin(2 * Math.PI * x) + Math.sin(4 * Math.PI * x) + Math.sin(6 * Math.PI * x)) / 2.6);
    case 'sinc': {
      const u = 16 * Math.PI * (x - 0.5) + 1e-9;
      return (Math.sin(u) / u + 0.2172) / 1.2172;
    }
    case 'lorentz': {
      const u = 20 * (x - 0.5);
      return 1 / (1 + u * u);
    }
  }
  return 0;
}

export function nombreMates(id: string): string {
  return MATES.find((m) => m.id === id)?.nombre ?? id;
}
