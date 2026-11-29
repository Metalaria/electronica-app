// 2.3 «Esto está mal»: the text the reader selected in the book, for the note's quotation. On a touch screen the
// selection is usually gone by the time the reader taps the section's button (the tap collapses it), so the last
// non-empty selection inside the reader is remembered for a while with the top-level block it starts in
// (Lector/Bloques: `.trozo > [data-b]`) and the part on screen.

import { ruta } from './ruta.svelte';

/** How long a remembered selection is offered (ms). */
const VIGENCIA = 3 * 60_000;

let ultima: { texto: string; parte: string; b: number; t: number } | null = null;
let iniciado = false;

function bloqueDe(n: Node | null): number | null {
  const el = n instanceof Element ? n : (n?.parentElement ?? null);
  const b = el?.closest<HTMLElement>('.trozo > [data-b]');
  const v = b ? Number(b.dataset.b) : NaN;
  return Number.isInteger(v) ? v : null;
}

function anotar(): void {
  const s = document.getSelection();
  if (!s || s.isCollapsed || !s.rangeCount) return;
  const texto = s.toString();
  if (!texto.trim() || ruta.vista !== 'parte') return;
  const b = bloqueDe(s.getRangeAt(0).startContainer);
  if (b !== null) ultima = { texto, parte: ruta.parte, b, t: Date.now() };
}

/** Starts remembering the reader's selections (once). */
export function vigilarSeleccion(): void {
  if (iniciado || typeof document === 'undefined') return;
  iniciado = true;
  document.addEventListener('selectionchange', anotar);
}

/**
 * The text selected in the section whose heading is the top-level block `indice` of `parte` (the current selection, or
 * the one remembered), or '' when there is none there: the selection must start at or after the heading and before
 * the next section heading on the page.
 */
export function citaDeSeccion(parte: string, indice: number | undefined): string {
  if (indice === undefined) return '';
  anotar();
  const u = ultima;
  if (!u || u.parte !== parte || Date.now() - u.t > VIGENCIA || u.b < indice) return '';
  for (const c of document.querySelectorAll<HTMLElement>('.seccion-cab[data-b]')) {
    const n = Number(c.dataset.b);
    if (n > indice && n <= u.b) return '';
  }
  return u.texto;
}

/** Forgets the remembered selection (once a note has taken it). */
export function olvidarSeleccion(): void {
  ultima = null;
}
