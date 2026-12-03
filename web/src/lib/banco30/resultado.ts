// 3.0 (point 1, «cualquier medida del libro como una orden»): a recipe's plan in words, its result as a table and as
// series for the chart, and the bench notebook's entry for it. Pure: runs in Node.

import type { EntradaCuaderno, AparatoCuaderno } from '../cuaderno/cuaderno.ts';
import type { FiguraMedida, PasoPlan, PuntoSerie, ResultadoReceta, SerieResultado } from './tipos.ts';
import { nombreTabla } from './tablas.ts';
import { valoresBarrido } from './plan.ts';
import { formatoSI } from '../../componentes/grafica/formato.ts';
// (app30b: the paired measurements the bench profile learns from; none from the simulated bench)
import { medidasDeResultado } from '../libro-vivo/figura-viva.ts';

const NOMBRE_MODO = { generador: 'el generador', multimetro: 'el multímetro', osciloscopio: 'el osciloscopio' } as const;

/** One step of the plan in words (a sweep's inner steps go in `interiores`). */
export function textoPaso(pp: PasoPlan): string {
  if (pp.omitido) return `Se omite: ${pp.omitido}`;
  if (pp.manual) return `A mano: ${pp.manual.texto}`;
  const p = pp.paso;
  switch (p.accion) {
    case 'manual':
      return `A mano: ${p.texto}`;
    case 'modo':
      return `Poner el FNIRSI en ${NOMBRE_MODO[p.modo]}${pp.sustituye ? ` (${pp.sustituye})` : ''}.`;
    case 'brymen':
      return `Poner el Brymen en ${p.funcion}.`;
    case 'generador':
      return `Poner el generador en ${p.frecuencia_hz} Hz (orden FREQ; la gráfica usa la frecuencia real del divisor).`;
    case 'onda':
      return `Escribir la onda ${nombreTabla(p)} en la tabla del generador.`;
    case 'esperar':
      return `Esperar ${String(p.s).replace('.', ',')} s.`;
    case 'medir':
      return `Medir «${p.magnitud}» con ${p.instrumento === 'brymen' ? 'el Brymen' : 'el FNIRSI'}: ${p.lecturas} ${p.lecturas === 1 ? 'lectura estable' : 'lecturas estables'} (serie «${p.a}»).${pp.sustituye ? ` ${pp.sustituye}` : ''}`;
    case 'barrer': {
      const v = valoresBarrido(p);
      const que = p.variable === 'frecuencia_hz' ? 'la frecuencia' : p.variable === 'tabla' ? 'la tabla' : `«${p.variable}»`;
      const lista = v.length <= 8 ? v.map((x) => String(x).replace('.', ',')).join(', ') : `${String(v[0]).replace('.', ',')} … ${String(v[v.length - 1]).replace('.', ',')}`;
      return `Barrer ${que} por ${v.length} valores (${lista}${p.variable === 'frecuencia_hz' ? ' Hz' : ''}):`;
    }
    case 'calcular':
      return `Calcular ${p.que === 'cociente' ? 'el cociente' : p.que === 'cociente_pct' ? 'el cociente en %' : p.que === 'diferencia_pct' ? 'la diferencia en %' : 'la relación en dB'} de «${p.de[0]}» entre «${p.de[1]}» (serie «${p.a}»).`;
  }
}

const NOMBRE_ORIGEN: Record<SerieResultado['origen'], string> = { brymen: 'Brymen', fnirsi: 'FNIRSI', calculo: 'cálculo', manual: 'escrita a mano' };

function valor(v: number | null, unidad: string): string {
  if (v === null) return '—';
  return unidad ? formatoSI(v, unidad, 5) : String(Number(v.toPrecision(5))).replace('.', ',').replace('-', '−');
}

function textoX(p: PuntoSerie, unidad: string): string {
  const v = unidad ? formatoSI(p.x, unidad, 6) : String(Number(p.x.toPrecision(6))).replace('.', ',');
  const de = p.origenX === 'real' ? ' (real)' : p.origenX === 'pedida' ? ' (pedida)' : p.origenX === 'medida' ? ' (medida)' : '';
  return `${v}${de}`;
}

/** The result as a table: one row per point and series (x, series, median, spread, readings, marks). */
export function tablaResultado(r: ResultadoReceta, unidadX: string): { columnas: string[]; filas: { celdas: string[]; aparte?: boolean }[] } {
  const filas: { celdas: string[]; aparte?: boolean }[] = [];
  for (const s of Object.values(r.series)) {
    for (const p of s.puntos) {
      const marcas = [p.manual ? 'escrita a mano' : '', !p.estable && !p.manual ? 'no se quedó quieta' : '', p.mediana === null ? 'sin lectura' : ''].filter(Boolean).join('; ');
      filas.push({
        celdas: [textoX(p, unidadX), `${s.id} (${NOMBRE_ORIGEN[s.origen]})`, valor(p.mediana, s.unidad), p.dispersion === null ? '—' : valor(p.dispersion, s.unidad), String(p.n), marcas],
        aparte: !p.estable || p.mediana === null,
      });
    }
  }
  return { columnas: ['x', 'Serie', 'Mediana', 'Dispersión (máx − mín)', 'Lecturas', 'Notas'], filas };
}

/** The series to draw: the user's (their medians) and the author's, matched by id (CONTRATO, change 4). */
export function seriesGrafica(r: ResultadoReceta | null, f: FiguraMedida): { nombre: string; puntos: [number, number][]; color: number; linea: boolean; huecos?: boolean }[] {
  const v: { nombre: string; puntos: [number, number][]; color: number; linea: boolean; huecos?: boolean }[] = [];
  f.series.forEach((s, k) => v.push({ nombre: `Autor: ${s.nombre}`, puntos: s.puntos.map(([x, y]) => [x, y]), color: 1 + (k % 3), linea: true, huecos: true }));
  if (r) {
    const propias = Object.values(r.series).filter((s) => s.id === 'y' || f.series.some((a) => a.id === s.id));
    for (const s of propias.length ? propias : Object.values(r.series))
      v.push({ nombre: `Usted: ${s.id}`, puntos: s.puntos.filter((p) => p.mediana !== null).map((p) => [p.x, p.mediana!] as [number, number]), color: 0, linea: true });
  }
  return v;
}

/** Who measured, in words («FNIRSI 2C53T (2C53T stock-link, parche 8, protocolo 1) y Brymen BM869s (BU-86X)»). */
export function textoIdentidad(r: ResultadoReceta): string {
  const i = r.identidad;
  const partes: string[] = [];
  if (i.fnirsi) partes.push(`FNIRSI 2C53T (${i.fnirsi.nombre}, parche ${i.fnirsi.parche ?? '?'}, protocolo ${i.fnirsi.protocolo ?? '?'})`);
  if (i.brymen) partes.push(`Brymen BM869s (${i.brymen.nombre})`);
  const t = partes.length ? partes.join(' y ') : 'ningún aparato conectado (todo a mano)';
  return i.simulado ? `${t}. Banco simulado: no es una medida.` : t;
}

/** The notebook's entry for a recipe's result (the instruments as the result says, not as connected later). */
export function entradaOrden(id: string, f: FiguraMedida, r: ResultadoReceta): Partial<EntradaCuaderno> & Pick<EntradaCuaderno, 'origen' | 'titulo'> {
  const t = tablaResultado(r, f.ejes.x.unidad);
  const aparatos: AparatoCuaderno[] = [];
  if (r.identidad.fnirsi) aparatos.push({ tipo: 'fnirsi', nombre: 'FNIRSI 2C53T', enlace: r.identidad.fnirsi.nombre, parche: r.identidad.fnirsi.parche, protocolo: r.identidad.fnirsi.protocolo });
  if (r.identidad.brymen) aparatos.push({ tipo: 'brymen', nombre: 'Brymen BM869s', enlace: r.identidad.brymen.nombre });
  const barrido = f.receta?.some((p) => p.accion === 'barrer') ?? false;
  return {
    // (existing origins only: an older app would drop an entry whose origin it does not know)
    origen: barrido ? 'barrido' : 'registro',
    titulo: `Orden del banco: ${f.titulo}`,
    fecha: r.inicio,
    practica: { etiqueta: f.etiqueta.replace(/^<|>$/g, ''), nombre: f.titulo, ruta: `#/banco/ordenes/${encodeURIComponent(id)}` },
    aparatos,
    tabla: { columnas: t.columnas, filas: t.filas.map((x) => x.celdas) },
    datos: { figura: id, resultado: r },
    medidas: medidasDeResultado(f, r),
    nota: r.avisos.join(' '),
  };
}
