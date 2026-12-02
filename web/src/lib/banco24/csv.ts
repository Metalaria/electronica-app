// CSV files of the bench's records, in the layouts the owner's tool writes with `--csv` (Metalaria/fnirsi-2c53t-link,
// fnlink.py: `pairs`, `steps`, `sweep-read`, `junction`), so a file from the app and one from that tool open the same
// way in a spreadsheet or a script: «,» between fields, «.» as the decimal point, LF line ends, the same column names in
// the same order. Those files are what the tool WRITES; it reads its own text logs (raw frames and packets), not CSV, so
// no CSV of the app can be fed back to it. Where the app has a column the tool does not, it goes AFTER the tool's ones
// (README, «2.4: los ficheros CSV»).
//
//   pairs       seconds,meter,kind,value,unit,si            one row per live reading; meter «2C53T» or «second»
//   sweep-read  step,table,low,high,mean,rms,stock_volts,stock_frames,second_volts,second_packets,moving
//   steps       from_s,to_s,unit,stock,stock_frames,second,second_packets
//   junction    table,volts,amperes,way
//
// «kind»: for the 2C53T what its multimeter measures («DC Voltage», «AC Voltage»…), for the second meter its unit and
// nature («V DC», «V AC»). «moving»: «2C53T», «second», «both» or empty.

import type { Lectura, Medidor, ResumenPaso } from './barrido.ts';
import type { Escalon, PuntoUnion } from './analisis.ts';
import type { Muestra, InstrumentoReal } from '../registro-real/registro.ts';

/** A number as the tool writes it: shortest form that reads back the same (Python's repr), «.» decimal point. */
export function numeroFnlink(v: number): string {
  if (!Number.isFinite(v)) return '';
  const s = String(v);
  // (Python writes 1e-05 where JavaScript writes 1e-5; both read back the same in any CSV reader)
  return s;
}

const fija = (v: number, d: number) => v.toFixed(d);

function fichero(cabecera: string, filas: string[][]): string {
  return [cabecera, ...filas.map((f) => f.join(','))].join('\n') + '\n';
}

const NOMBRE: Record<Medidor, string> = { fnirsi: '2C53T', brymen: 'second' };

/** The tool's name for a meter that moved in a step. */
function movido(m: Medidor[]): string {
  if (m.includes('fnirsi') && m.includes('brymen')) return 'both';
  return m.includes('fnirsi') ? '2C53T' : m.includes('brymen') ? 'second' : '';
}

/** `pairs`: one row per live reading of each meter, by time. `tipo`: the kind column of each meter. */
export function csvPairs(series: Partial<Record<Medidor, { lecturas: Lectura[]; tipo: string; unidad: string }>>): string {
  const filas: { t: number; f: string[] }[] = [];
  for (const m of ['fnirsi', 'brymen'] as Medidor[]) {
    const s = series[m];
    if (!s) continue;
    for (const l of s.lecturas) {
      if (l.valor === null) continue;
      const escala = l.prefijo === 'm' ? 1e-3 : l.prefijo === 'µ' ? 1e-6 : l.prefijo === 'k' ? 1e3 : l.prefijo === 'M' ? 1e6 : l.prefijo === 'n' ? 1e-9 : 1;
      filas.push({ t: l.t, f: [fija(l.t, 3), NOMBRE[m], s.tipo, fija(l.valor / escala, l.decimales), `${l.prefijo}${s.unidad}`, numeroFnlink(l.valor)] });
    }
  }
  filas.sort((a, b) => a.t - b.t);
  return fichero('seconds,meter,kind,value,unit,si', filas.map((x) => x.f));
}

/** `sweep-read`: one row per step (the means of what is kept of each step). `nombreTabla`: the table's label. */
export function csvSweep(r: ResumenPaso[], guardadas: number[][]): string {
  return fichero(
    'step,table,low,high,mean,rms,stock_volts,stock_frames,second_volts,second_packets,moving',
    r.map((p, i) => {
      const g = guardadas[i] ?? [];
      return [
        String(p.n),
        /[",\n]/.test(p.nombre) ? `"${p.nombre.replace(/"/g, '""')}"` : p.nombre,
        String(g.length ? Math.min(...g) : ''),
        String(g.length ? Math.max(...g) : ''),
        fija(p.cuenta, 2),
        fija(p.eficazCuentas, 2),
        p.fnirsi.media === null ? '' : numeroFnlink(p.fnirsi.media),
        String(p.fnirsi.n),
        p.brymen.media === null ? '' : numeroFnlink(p.brymen.media),
        String(p.brymen.n),
        movido(p.mueve),
      ];
    }),
  );
}

/** `steps`: one row per level found (practice 7). After the tool's columns: decimals the FNIRSI showed, and «moving». */
export function csvSteps(e: Escalon[]): string {
  return fichero(
    'from_s,to_s,unit,stock,stock_frames,second,second_packets,stock_decimals,moving',
    e.map((x) => [fija(x.desde, 3), fija(x.hasta, 3), 'V DC', numeroFnlink(x.fnirsi), String(x.nF), x.brymen === null ? '' : numeroFnlink(x.brymen), String(x.nB), String(x.decimales), x.mueve ? 'yes' : '']),
  );
}

/** `junction`: one row per point, the way up and (if any) the way down. */
export function csvJunction(subida: PuntoUnion[], bajada: PuntoUnion[] = []): string {
  const f = (p: PuntoUnion, way: string) => [fija(p.cuenta, 2), numeroFnlink(p.v), numeroFnlink(p.i), way];
  return fichero('table,volts,amperes,way', [...subida.map((p) => f(p, 'up')), ...bajada.map((p) => f(p, 'down'))]);
}

// ------------------------------------------------------------------ the record of the real instruments (Instrumentos)

const KIND_FNIRSI: Record<string, string> = { 'V ⎓': 'DC Voltage', 'V ∿': 'AC Voltage', 'A ⎓': 'DC Current', 'A ∿': 'AC Current', Ω: 'Resistance', F: 'Capacitance', '°C': 'Temperature' };

function kindBrymen(m: Muestra): string {
  const nat = m.ac && m.dc ? 'AC+DC' : m.ac ? 'AC' : m.dc ? 'DC' : '';
  return `${m.prefijo}${m.unidad}${nat ? ` ${nat}` : ''}`.trim();
}

/**
 * The existing record of the real instruments (lib/registro-real) in the `pairs` layout: seconds from the start, «2C53T»
 * for the FNIRSI and «second» for the Brymen, only readings with a number.
 */
export function csvRegistroPairs(series: Partial<Record<InstrumentoReal, readonly Muestra[]>>, inicio: number): string {
  const filas: { t: number; f: string[] }[] = [];
  for (const i of ['fnirsi', 'brymen'] as const)
    for (const m of series[i] ?? []) {
      if (m.valor === null) continue;
      const escala = { '': 1, n: 1e-9, µ: 1e-6, m: 1e-3, k: 1e3, M: 1e6 }[m.prefijo];
      const kind = i === 'fnirsi' ? (KIND_FNIRSI[m.magnitud] ?? m.magnitud) : kindBrymen(m);
      filas.push({ t: m.t, f: [fija((m.t - inicio) / 1000, 3), i === 'fnirsi' ? '2C53T' : 'second', kind, fija(m.valor / escala, m.decimales), `${m.prefijo}${m.unidad}`, numeroFnlink(m.valor)] });
    }
  filas.sort((a, b) => a.t - b.t);
  return fichero('seconds,meter,kind,value,unit,si', filas.map((x) => x.f));
}

/** «fnlink-pairs-2026-12-02-183012.csv» (local time). */
export function nombreCsv(base: string, t = Date.now()): string {
  const d = new Date(t);
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${base}-${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}-${dos(d.getHours())}${dos(d.getMinutes())}${dos(d.getSeconds())}.csv`;
}
