// 4.1 (owner's points 9 and 7): making and saving the printed pieces of the classes — the notes, the sheets with their
// solutions apart, and the lab notebook's report — with the «modo docente» machinery as it is (lib/docente/exportar.ts):
// the PDF generated in JavaScript (Android's WebView cannot print, and the system's «print to PDF» would not give the
// same file on every device), with the app's fonts and the book's figures, then saved with the system's dialog (Tauri:
// Windows, macOS and Android) or downloaded (browser). pdf-lib and the fonts load only when a PDF is made.

import { CANCELADO, anotarParaPruebas, guardarPdf } from '../docente/exportar';
import { recursos } from '../docente/fuentes';
import { numeroImpreso } from '../datos';
import type { Documento } from '../docente/pdf/maquetar';
import type { CursoClases40 } from '../clases40/tipos';
import { documentoImpreso, nombreImpreso, type TipoImpreso } from './impresos';

export { CANCELADO };

export interface Hecho {
  como: 'guardado' | 'descargado' | typeof CANCELADO;
  paginas: number;
  nombre: string;
  /** Characters no font of the app has (drawn as «?»): said to the reader, never silently. */
  faltan: string[];
  /** The book's figures that could not be loaded or drawn (a gap in the PDF): said too (review, finding 10). */
  fallidos: string[];
}

/** Makes a document's PDF and saves it. */
export async function exportarDocumento(doc: Documento, nombre: string): Promise<Hecho> {
  const { generarPdf } = await import('../docente/pdf/maquetar');
  const r = await generarPdf(doc, recursos);
  anotarParaPruebas(r);
  const como = await guardarPdf(nombre, r.bytes);
  return { como, paginas: r.paginas, nombre, faltan: r.faltan, fallidos: r.graficos.fallidos };
}

/** A class's notes or one of its sheets (or their solutions), as a PDF saved on the device. */
export function exportarImpreso(d: CursoClases40, tipo: TipoImpreso): Promise<Hecho> {
  const doc = documentoImpreso(d, tipo, { fecha: Date.now(), numero: (l) => numeroImpreso(l, l.replace(/^[a-z]+-/, '')) });
  return exportarDocumento(doc, nombreImpreso(d, tipo));
}

/** What to tell the reader after a PDF (the same sentences as «modo docente»). */
export function mensajeHecho(h: Hecho): string {
  const pags = `${h.paginas} ${h.paginas === 1 ? 'página' : 'páginas'}`;
  return h.como === CANCELADO ? 'No se ha guardado: canceló el diálogo.' : h.como === 'guardado' ? `PDF guardado (${pags}).` : `PDF descargado (${pags}): «${h.nombre}».`;
}

/** The warning for figures of the book missing from a PDF. */
export function avisoFiguras(n: number): string {
  return n === 1
    ? 'Atención: una figura del libro no se ha podido cargar y en el PDF falta su dibujo (¿sin conexión?). Vuelva a hacerlo con conexión.'
    : `Atención: ${n} figuras del libro no se han podido cargar y en el PDF falta su dibujo (¿sin conexión?). Vuelva a hacerlo con conexión.`;
}

export function mensajeFallo(e: unknown): string {
  return `No se pudo hacer el PDF: ${e instanceof TypeError ? 'no se ha podido cargar el contenido del libro (¿sin conexión?)' : e instanceof Error ? e.message : String(e)}. Vuelva a intentarlo.`;
}
