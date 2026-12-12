// 3.0 (point 1): the recipe executor bound to the app's two real connections (one each for the whole app). It only
// uses what they already do — the FNIRSI's identification, mode, multimeter frames, traces, status stream, order 0x05
// (fijarFrecuencia) and order 0x04 with its read-back inside the table (enviarOnda); the Brymen's packets — so no new
// USB path is opened. 3.1: and the key orders of the link's patch 9 (order 0x06, the one widening of the three
// filters: lib/fnirsi-real/teclas.ts), through the connection's own request (teclas-real.ts).
import { fnirsiReal } from '../fnirsi-real/conexion.svelte.ts';
import { brymenReal } from '../brymen-real/conexion.svelte.ts';
import { estadoPerfil } from '../banco24/perfil.svelte.ts';
import { recta } from '../banco24/parametros.ts';
import type { BancoReferencia } from '../banco24/referencia.ts';
import { enlaceTeclas } from '../fnirsi-real/teclas-real.ts';
import type { BackendBanco, EstadoBrymenBanco, EstadoFnirsiBanco, IdentidadBanco } from './tipos.ts';

export function estadoFnirsiBanco(): EstadoFnirsiBanco | null {
  const c = fnirsiReal;
  if (!c.disponible) return null;
  return {
    conectado: c.estado === 'conectado',
    modo: c.modo,
    modoNumero: c.modoNumero,
    mantiene: c.mantiene,
    parche: c.info?.parche ?? null,
    protocolo: c.info?.protocolo ?? null,
    frecuenciaUsb: !!c.info?.frecuenciaUsb,
    ondasAMedida: !!c.info?.ondasAMedida,
    entradaUsb: c.info?.entradaUsb ?? 0,
    lectura: c.multimetroVigente(),
    horaLectura: c.horaMultimetro,
    trazas: c.trazasVigentes(),
    horaTraza: c.horaTraza,
    generador: c.generador,
    frecuenciaFijada: c.frecuenciaFijada,
    ordenesTecla: !!c.info?.ordenesTecla,
    // (4.1: what the image of 11-dic-2026 announces, the output from the status stream, the display mode read)
    vigilanciaTeclas: !!c.info?.vigilanciaTeclas,
    apagadoAlArrancar: !!c.info?.generadorApagadoAlArrancar,
    salidaGenerador: c.salidaGenerador,
    pantallaXY: c.pantallaXY,
  };
}

export function estadoBrymenBanco(): EstadoBrymenBanco | null {
  const c = brymenReal;
  if (!c.disponible) return null;
  return { conectado: c.estado === 'conectado', lectura: c.vigente(), hora: c.hora };
}

export function identidadReal(): IdentidadBanco {
  const f = fnirsiReal;
  const b = brymenReal;
  return {
    fnirsi: f.estado === 'conectado' ? { nombre: f.nombre || 'FNIRSI 2C53T', parche: f.info?.parche ?? null, protocolo: f.info?.protocolo ?? null } : null,
    brymen: b.estado === 'conectado' ? { nombre: b.nombre || 'Brymen BM869s' } : null,
    simulado: false,
  };
}

/** The real bench; `referencia`: the author's file (libro/banco-referencia.json) when loaded, for the generator's line. */
export function backendReal(referencia: BancoReferencia | null = null): BackendBanco {
  return {
    fnirsi: estadoFnirsiBanco,
    brymen: estadoBrymenBanco,
    identidad: identidadReal,
    fijarFrecuencia: (hz) => fnirsiReal.fijarFrecuencia(hz),
    enviarOnda: async (m) => {
      const r = await fnirsiReal.enviarOnda(m);
      return { sonando: r.sonando, amplitud: r.amplitud };
    },
    recta: () => {
      const u = recta(estadoPerfil.items, referencia);
      return u ? { pendiente: u.valor.pendiente, desplazamiento: u.valor.desplazamiento, de: `de ${u.origen}` } : null;
    },
    ahora: () => Date.now(),
    esperar: (ms) => new Promise((r) => setTimeout(r, ms)),
    // (3.1: only with an image that has them; the user's setting is the executor's option)
    teclas: () => enlaceTeclas(fnirsiReal),
  };
}
