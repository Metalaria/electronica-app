// 2.3 (fnirsi23): a lesson card's starting state («widget.inicial», checked by lib/leccion12/instrumento/aparatos/
// fnirsi.ts) put on the simulated FNIRSI (instrumentos/fnirsi/logica.svelte.ts). Shared by the card's view
// (FnirsiLeccion.svelte) and the Node test of the lessons (tests/fnirsi23/logica-node.ts), so both start the same way.
import type { Fnirsi } from '../../instrumentos/fnirsi/logica.svelte.ts';
import { limitarDds, type FormaDds } from '../../instrumentos/motor/generador.ts';
import type { Borne } from '../../instrumentos/motor/dmm.ts';
import type { SenalFn } from '../../../lib/leccion12/instrumento/aparatos/fnirsi';

export function aplicarInicial(f: Fnirsi, inicial: Record<string, unknown> | null | undefined, senal: SenalFn): void {
  // (the card's YAML was checked by the generator: the shapes below are the ones it allows)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ini = (inicial ?? {}) as Record<string, any>;
  if (ini.sDiv) f.sDiv = ini.sDiv;
  for (const [k, clave] of [[0, 'ch1'], [1, 'ch2']] as const) {
    const c = ini[clave];
    const ch = f.canales[k]!;
    // (a signal at CH2 turns CH2 on, unless the card says otherwise)
    if (k === 1 && senal.ch2) ch.on = true;
    if (!c) continue;
    if (c.on !== undefined) ch.on = !!c.on;
    if (c.x10 !== undefined) ch.menuX10 = !!c.x10;
    if (c.sonda !== undefined) ch.sondaX10 = !!c.sonda;
    else if (c.x10 !== undefined) ch.sondaX10 = !!c.x10;
    if (c.vDiv) ch.vDiv = c.vDiv;
    if (c.pos !== undefined) ch.pos = c.pos;
    if (c.ac !== undefined) ch.ac = !!c.ac;
  }
  if (ini.flechas !== undefined) f.modoFlechas = ini.flechas;
  if (ini.disparo) {
    const d = ini.disparo;
    f.disparo = { ...f.disparo, ...(d.modo ? { modo: d.modo } : {}), ...(d.subida !== undefined ? { subida: !!d.subida } : {}), ...(d.canal ? { fuente: d.canal === 2 ? 1 : 0 } : {}), ...(d.nivel !== undefined ? { nivel: d.nivel } : {}) };
  }
  if (ini.prm !== undefined) f.prm = !!ini.prm;
  if (ini.gen) f.dds = limitarDds({ ...f.dds, ...(ini.gen.forma ? { forma: ini.gen.forma as FormaDds } : {}), ...(ini.gen.frecuencia ? { frecuencia: ini.gen.frecuencia } : {}), ...(ini.gen.amplitud ? { amplitud: ini.gen.amplitud } : {}), ...(ini.gen.ciclo ? { ciclo: ini.gen.ciclo } : {}), ...(ini.gen.salida !== undefined ? { salida: !!ini.gen.salida } : {}) });
  if (ini.borne) f.borne = ini.borne as Borne;
  if (ini.modo) f.elegirModo(ini.modo);
  if (ini.modo === 'dmm' && typeof ini.entrada === 'number') for (let i = 0; i < ini.entrada; i++) f.pasoEntradaDmm(1);
  // (the starting state is not something the reader did)
  f.acciones = {};
}
