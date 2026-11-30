// 2.3 «Esto está mal»: the reader's errata notes, kept on this device only (lib/erratas-locales.svelte.ts) and exported
// for the author as shared format 3 (the book's herramientas/erratas_app.py reads it):
//   epa-erratas-<fecha>.json = { "formato": "epa-erratas-1", "edicion": "<book edition of the app's content>",
//     "notas": [ { "label": "sec-5.8", "numero": "5.8", "cita": "selected text or ''", "nota": "user text",
//                  "fecha": ISO, "dispositivo": "name" } ] }
// Pure (the tests run it in Node).

export const FORMATO_ERRATAS = 'epa-erratas-1';
/** Longest note and quotation kept (characters). */
export const LARGO_NOTA_ERRATA = 2000;
export const LARGO_CITA = 1000;
/** At most this many notes on a device (the oldest beyond it are not kept). */
export const MAX_ERRATAS = 500;

export interface NotaErrata {
  /** Local id (time-based), for deleting one; not exported. */
  id: string;
  /** The book's label of the section (sec-5.8). */
  label: string;
  /** Its printed number when the note was written («5.8»). */
  numero: string;
  /** The text the reader had selected in that section, or ''. */
  cita: string;
  nota: string;
  /** ISO 8601. */
  fecha: string;
  /** The device's name («Android (tableta)»). */
  dispositivo: string;
}

export interface ExportErratas {
  formato: typeof FORMATO_ERRATAS;
  edicion: string;
  notas: Omit<NotaErrata, 'id'>[];
}

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

/** The stored notes that are well formed (anything else dropped), newest last, at most MAX_ERRATAS. */
export function erratasValidas(v: unknown): NotaErrata[] {
  if (!Array.isArray(v)) return [];
  const r: NotaErrata[] = [];
  for (const x of v) {
    if (!x || typeof x !== 'object') continue;
    const o = x as Record<string, unknown>;
    if (typeof o.id !== 'string' || typeof o.label !== 'string' || !o.label || typeof o.nota !== 'string' || typeof o.fecha !== 'string') continue;
    if (Number.isNaN(Date.parse(o.fecha))) continue;
    r.push({
      id: o.id,
      label: texto(o.label, 80),
      numero: texto(o.numero, 20),
      cita: texto(o.cita, LARGO_CITA),
      nota: texto(o.nota, LARGO_NOTA_ERRATA),
      fecha: o.fecha,
      dispositivo: texto(o.dispositivo, 60),
    });
  }
  return r.slice(-MAX_ERRATAS);
}

/** The quotation as stored: white space collapsed, trimmed, cut to LARGO_CITA. */
export function limpiarCita(s: string): string {
  return s.replace(/\s+/g, ' ').trim().slice(0, LARGO_CITA);
}

/** The export (format 3), notes in the order they were written. */
export function exportarErratas(notas: readonly NotaErrata[], edicion: string): ExportErratas {
  return {
    formato: FORMATO_ERRATAS,
    edicion,
    notas: notas.map(({ label, numero, cita, nota, fecha, dispositivo }) => ({ label, numero, cita, nota, fecha, dispositivo })),
  };
}

/** epa-erratas-<fecha>.json, the local date as YYYY-MM-DD. */
export function nombreFicheroErratas(d: Date): string {
  const dos = (n: number) => String(n).padStart(2, '0');
  return `epa-erratas-${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}.json`;
}
