// 2.5: the photos of the bench notebook, kept ONLY on the device that took them (never synchronised: cuaderno.ts).
// As the automatic backups (sincronizacion/copia-guardada.ts), apart from the reader's data: in a browser in
// IndexedDB `epa-cuaderno` (localStorage has room for a few megabytes in all); in Tauri in the store file
// `cuaderno-fotos.json` (not inside lector.json, which every autosave rewrites), written to disk before it counts.
// Each photo is a JPEG data URL, made smaller first (reducirImagen) so that a dozen of them stay a few megabytes.

const conTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

/** Longest side of a photo kept (px) and its JPEG quality. */
export const LADO_FOTO = 1600;
const CALIDAD = 0.82;

async function almacenTauri() {
  const { load } = await import('@tauri-apps/plugin-store');
  return load('cuaderno-fotos.json', { autoSave: false, defaults: {} });
}

function idb<T>(modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return new Promise((ok, mal) => {
    const abrir = indexedDB.open('epa-cuaderno', 1);
    abrir.onupgradeneeded = () => abrir.result.createObjectStore('fotos');
    abrir.onerror = () => mal(abrir.error ?? new Error('IndexedDB'));
    abrir.onsuccess = () => {
      const db = abrir.result;
      const tx = db.transaction('fotos', modo);
      const r = f(tx.objectStore('fotos'));
      tx.oncomplete = () => {
        db.close();
        ok(r.result as T);
      };
      tx.onerror = tx.onabort = () => {
        db.close();
        mal(tx.error ?? new Error('IndexedDB'));
      };
    };
  });
}

// (neither IndexedDB nor Tauri: the photos live while the page does)
const memoria = new Map<string, string>();
const hayIdb = () => typeof indexedDB !== 'undefined';

export async function guardarFoto(id: string, dataUrl: string): Promise<void> {
  if (conTauri()) {
    const s = await almacenTauri();
    await s.set(id, dataUrl);
    await s.save();
  } else if (hayIdb()) await idb('readwrite', (s) => s.put(dataUrl, id));
  else memoria.set(id, dataUrl);
}

export async function leerFoto(id: string): Promise<string | null> {
  try {
    let v: unknown;
    if (conTauri()) v = await (await almacenTauri()).get(id);
    else if (hayIdb()) v = await idb('readonly', (s) => s.get(id));
    else v = memoria.get(id);
    return typeof v === 'string' ? v : null;
  } catch {
    return null;
  }
}

export async function borrarFoto(id: string): Promise<void> {
  if (conTauri()) {
    const s = await almacenTauri();
    await s.delete(id);
    await s.save();
  } else if (hayIdb()) await idb('readwrite', (s) => s.delete(id));
  else memoria.delete(id);
}

/** The photos of these ids that are on this device. */
export async function leerFotos(ids: string[]): Promise<Map<string, string>> {
  const m = new Map<string, string>();
  for (const id of ids) {
    const d = await leerFoto(id);
    if (d) m.set(id, d);
  }
  return m;
}

/** An image file chosen by the reader as a smaller JPEG data URL (longest side LADO_FOTO px). */
export async function reducirImagen(f: Blob): Promise<string> {
  const url = URL.createObjectURL(f);
  try {
    const img = await new Promise<HTMLImageElement>((ok, mal) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => mal(new Error('No se ha podido leer la imagen.'));
      i.src = url;
    });
    const k = Math.min(1, LADO_FOTO / Math.max(img.naturalWidth, img.naturalHeight, 1));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext('2d');
    if (!g) throw new Error('No se ha podido preparar la imagen.');
    g.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', CALIDAD);
  } finally {
    URL.revokeObjectURL(url);
  }
}
