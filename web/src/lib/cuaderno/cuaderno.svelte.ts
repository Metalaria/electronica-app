// 2.5: the bench notebook in memory, saved through its Guardado and synchronised as store `cuaderno-banco`
// (sincronizacion/registro.svelte.ts): one item per entry, last write wins per entry; a deletion is a tombstone like
// any other store's. The photos stay on this device (fotos.ts). Shapes, CSV and ZIP: cuaderno.ts.
import { guardadoDeRegistro } from '../sincronizacion/guardado';
import { fnirsiReal } from '../fnirsi-real/conexion.svelte';
import { brymenReal } from '../brymen-real/conexion.svelte';
import { CLAVE_CUADERNO, MAXIMO_FOTOS, entradaValida, idCuaderno, nuevaEntrada, type AparatoCuaderno, type EntradaCuaderno } from './cuaderno';
import { borrarFoto, guardarFoto, reducirImagen } from './fotos';

export const cuaderno = $state({ listo: false, entradas: {} as Record<string, EntradaCuaderno> });

export const guardadoCuaderno = guardadoDeRegistro<EntradaCuaderno>({
  claveAlmacen: CLAVE_CUADERNO,
  claveSinc: CLAVE_CUADERNO,
  campo: 'entradas',
  obtener: () => cuaderno.entradas,
  tiempo: (v) => v.t,
});

let carga: Promise<void> | null = null;

export function cargarCuaderno(): Promise<void> {
  carga ??= (async () => {
    try {
      await guardadoCuaderno.cargar((m) => {
        const r: Record<string, EntradaCuaderno> = { ...cuaderno.entradas };
        for (const [k, v] of Object.entries(m)) if (entradaValida(v) && (!r[k] || r[k]!.t <= v.t)) r[k] = v;
        cuaderno.entradas = r;
      });
    } catch {
      carga = null;
    }
    cuaderno.listo = true;
  })();
  return carga;
}

/** The instruments connected now, as an entry records them. */
export function aparatosConectados(): AparatoCuaderno[] {
  const a: AparatoCuaderno[] = [];
  if (fnirsiReal.estado === 'conectado')
    a.push({ tipo: 'fnirsi', nombre: 'FNIRSI 2C53T', ...(fnirsiReal.nombre ? { enlace: fnirsiReal.nombre } : {}), parche: fnirsiReal.info?.parche ?? null, protocolo: fnirsiReal.info?.protocolo ?? null });
  if (brymenReal.estado === 'conectado') a.push({ tipo: 'brymen', nombre: 'Brymen BM869s', ...(brymenReal.nombre ? { enlace: brymenReal.nombre } : {}) });
  return a;
}

/** Adds an entry (the instruments connected now, unless given); returns its id. */
export async function anotar(e: Partial<EntradaCuaderno> & Pick<EntradaCuaderno, 'origen' | 'titulo'>): Promise<string> {
  await cargarCuaderno();
  const nueva = nuevaEntrada({ aparatos: aparatosConectados(), ...e });
  cuaderno.entradas[nueva.id] = nueva;
  await guardadoCuaderno.escribir();
  return nueva.id;
}

async function cambiar(id: string, f: (e: EntradaCuaderno) => EntradaCuaderno): Promise<void> {
  await cargarCuaderno();
  const e = cuaderno.entradas[id];
  if (!e) return;
  cuaderno.entradas[id] = { ...f($state.snapshot(e) as EntradaCuaderno), t: Math.max(Date.now(), e.t + 1) };
  await guardadoCuaderno.escribir();
}

export const cambiarNota = (id: string, nota: string) => cambiar(id, (e) => ({ ...e, nota }));

/** Keeps a photo of the set-up for an entry (on this device only). */
export async function adjuntarFoto(id: string, f: Blob): Promise<void> {
  const e = cuaderno.entradas[id];
  if (!e) return;
  if (e.fotos.length >= MAXIMO_FOTOS) throw new Error(`Una entrada admite ${MAXIMO_FOTOS} fotos como mucho.`);
  const dataUrl = await reducirImagen(f);
  const idFoto = `${id}-${idCuaderno()}`;
  await guardarFoto(idFoto, dataUrl);
  await cambiar(id, (x) => ({ ...x, fotos: [...x.fotos, idFoto] }));
}

export async function quitarFoto(id: string, idFoto: string): Promise<void> {
  await cambiar(id, (x) => ({ ...x, fotos: x.fotos.filter((f) => f !== idFoto) }));
  await borrarFoto(idFoto).catch(() => undefined);
}

export async function borrarEntrada(id: string): Promise<void> {
  await cargarCuaderno();
  const e = cuaderno.entradas[id];
  if (!e) return;
  delete cuaderno.entradas[id];
  await guardadoCuaderno.escribir();
  for (const f of e.fotos) await borrarFoto(f).catch(() => undefined);
}

/** A plain copy of every entry. */
export function entradasActuales(): EntradaCuaderno[] {
  return Object.values($state.snapshot(cuaderno.entradas) as Record<string, EntradaCuaderno>);
}
