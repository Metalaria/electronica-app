// 4.1 (owner's point 9): a class as printed notes, and its exam simulation, diagnostic test and project as sheets to
// print, each with its solutions apart. The documents are models for the «modo docente» page-layout engine
// (lib/docente/pdf/maquetar.ts): the same PDF on Windows, macOS, Android and the browser, made in the app, offline,
// and saved with the system's dialog or downloaded (lib/clases41/impresos-app.ts, as lib/docente/exportar.ts does).
// Only the class's own content goes in: its texts (the lessons' markup, with the model's values), the book's figures
// it cites and where each thing is in the book; the app adds the headings and fixed phrases. Deterministic (the date
// is given, never «now»). Pure: runs in Node.

import { compilarModelo, formatear, type Valores } from '../leccion11/modelo.ts';
import { analizarTexto, htmlDeTexto, textoPlano } from '../leccion11/texto.ts';
import type { Modelo } from '../leccion11/tipos.ts';
import { TEXTO, deHtml, texto, type BloquePdf, type Documento, type EstiloTexto, type Trozo } from '../docente/pdf/maquetar.ts';
import type { Bloque40, CursoClases40, ModeloClase, ParteExamen, Tarjeta40, TarjetaConcepto, TarjetaEstimar } from '../clases40/tipos.ts';

export type TipoImpreso = 'apuntes' | 'examen' | 'examen-soluciones' | 'diagnostico' | 'diagnostico-soluciones' | 'proyecto' | 'proyecto-soluciones';

export const NOMBRE_IMPRESO: Record<TipoImpreso, string> = {
  apuntes: 'Apuntes de la clase',
  examen: 'Simulacro de examen',
  'examen-soluciones': 'Soluciones del simulacro',
  diagnostico: 'Prueba de diagnóstico',
  'diagnostico-soluciones': 'Soluciones de la prueba de diagnóstico',
  proyecto: 'Proyecto',
  'proyecto-soluciones': 'Valores de referencia del proyecto',
};

/** The documents a class can give (only those whose part it has). */
export function impresosDe(d: CursoClases40): TipoImpreso[] {
  const r: TipoImpreso[] = ['apuntes'];
  if (d.examen) r.push('examen', 'examen-soluciones');
  if (d.diagnostico) r.push('diagnostico', 'diagnostico-soluciones');
  if (d.proyecto) r.push('proyecto', 'proyecto-soluciones');
  return r;
}

export interface OpcionesImpreso {
  /** The document's fixed date (ms): the same class gives the same bytes. */
  fecha: number;
  /** The printed number of a book label («sec-1.10» → «1.10»): lib/datos.ts numeroImpreso in the app. */
  numero?: (label: string) => string;
}

// ------------------------------------------------------------------ text helpers (shared with the notebook)

export const SANS: Partial<EstiloTexto> = { familia: 'sans' };
const GRIS: [number, number, number] = [0.3, 0.3, 0.3];

export const titulo = (s: string): BloquePdf => ({ k: 'parrafo', trozos: texto(s, { ...SANS, negrita: true, tam: 17 }), antes: 0, conSiguiente: true, interlinea: 1.2 });
export const subtitulo = (s: string): BloquePdf => ({ k: 'parrafo', trozos: texto(s, { ...SANS, tam: 10, color: [0.25, 0.25, 0.25] }), antes: 2 });
export const encabezado = (s: Trozo[] | string, antes = 16): BloquePdf => ({ k: 'parrafo', trozos: typeof s === 'string' ? texto(s, { ...SANS, negrita: true, tam: 12.5 }) : s, antes, conSiguiente: true });
export const etiqueta = (s: string): BloquePdf => ({ k: 'parrafo', trozos: texto(s, { ...SANS, negrita: true, tam: 9.5, color: [0.2, 0.2, 0.2] }), antes: 8, conSiguiente: true });
export const nota = (s: string, sangria = 0): BloquePdf => ({ k: 'parrafo', trozos: texto(s, { ...SANS, tam: 9, color: GRIS }), sangria, antes: 3 });

/** The formatter of a class file's model (as lib/clases40/datos.ts modeloDe, without the app's loaders). */
export function formateadorDe(m: ModeloClase): { valores: (fijar?: Record<string, number>) => Valores; valor: (v: Valores) => (id: string) => string; magnitud: (id: string, v: Valores) => string } {
  const modelo = {
    valores: Object.fromEntries(Object.entries(m.valores).map(([k, v]) => [k, { ...v, sim: analizarTexto(v.sim) }])),
    calculos: Object.fromEntries(Object.entries(m.calculos).map(([k, v]) => [k, { ...v, sim: analizarTexto(v.sim) }])),
    orden: m.orden,
  } as unknown as Modelo;
  const mc = compilarModelo(modelo);
  const magnitud = (id: string, v: Valores) => formatear(mc.magnitud(id), v[id]);
  return { valores: (fijar) => mc.evaluar(fijar ?? {}), valor: (v) => (id) => magnitud(id, v), magnitud };
}

/** A text of a class file as plain text (headers, file names, metadata): its marks gone, its values written. */
export const plano = (s: string | undefined | null, valor?: (id: string) => string): string => (s ? textoPlano(analizarTexto(s), valor ?? ((id) => id)) : '');

/** A heading in the class file's markup (R_{C} as a subscript). */
const tituloT = (s: string, valor: (id: string) => string): BloquePdf => ({ k: 'parrafo', trozos: trozos(s, valor, { ...SANS, negrita: true, tam: 17 }), antes: 0, conSiguiente: true, interlinea: 1.2 });

/** A text of a class file (its markup: {{valor}}, _{sub}, ^{sup}, **negrita**) as runs of the PDF. */
export function trozos(s: string | undefined | null, valor: (id: string) => string, e: Partial<EstiloTexto> = {}): Trozo[] {
  if (!s) return [];
  return deHtml(htmlDeTexto(analizarTexto(s), valor), { ...TEXTO, ...e });
}

export const parrafo = (s: string | undefined | null, valor: (id: string) => string, o: { sangria?: number; antes?: number; e?: Partial<EstiloTexto>; etiqueta?: Trozo[] } = {}): BloquePdf => ({
  k: 'parrafo',
  trozos: trozos(s, valor, o.e),
  sangria: o.sangria,
  antes: o.antes ?? 4,
  etiqueta: o.etiqueta,
});

/**
 * «sección 1.10», «figura 1.11», «tabla 48.1», «los ejercicios del capítulo 48» or «apéndice O», for a cited block of the
 * book. 4.1 (app41-motor4): as the app says it, with the printed numbers the compiler publishes (`donde`: the
 * numbered section the block is under, the figure or table itself, the part's number before its first section), never
 * a label («new-47-cat») nor «junto a la tabla» for a paragraph of a section. The anchor's label is only the fallback of
 * a file compiled before 4.1.
 */
export function dondeEnLibro(d: CursoClases40, clave: string, numero: (label: string) => string = (l) => l.replace(/^[a-z]+-/, '')): string {
  const c = d.libro[clave];
  if (!c) return clave;
  if (c.donde) return c.donde;
  // (the exercises are at the end of their chapter; another block's anchor is the nearest label before it, which for
  // a paragraph after a figure is the figure's: said as «junto a»)
  if (c.tipo === 'ejercicios') return 'los ejercicios del capítulo';
  const a = c.ancla ?? '';
  const m = /^(sec|fig|ej|tab|prob|ap)-(.+)$/.exec(a);
  const nombre: Record<string, string> = { sec: 'sección', fig: 'figura', ej: 'ejercicio', tab: 'tabla', prob: 'problema', ap: 'apéndice' };
  if (m) return `${(m[1] === 'fig' && c.tipo !== 'figura') || (m[1] === 'tab' && c.tipo !== 'tabla') ? 'junto a la ' : ''}${nombre[m[1]!]} ${numero(a)}`;
  return a || c.parte;
}

/** «En el libro: sección 1.10; figura 1.11» for a list of cited blocks (each place once). */
export function enElLibro(d: CursoClases40, claves: readonly string[] | undefined, o: OpcionesImpreso, sangria = 0): BloquePdf[] {
  const lugares = [...new Set((claves ?? []).map((k) => dondeEnLibro(d, k, o.numero)))];
  return lugares.length ? [nota(`En el libro: ${lugares.join('; ')}.`, sangria)] : [];
}

/** A figure of the book that the class cites («cap01#210»), with its number and caption. */
export function figuraDe(d: CursoClases40, clave: string | undefined): BloquePdf[] {
  const f = clave ? d.libro[clave]?.figura : undefined;
  if (!f?.src) return [];
  return [{ k: 'figura', src: f.src, ancho: 0.8, pie: [...texto(f.num ? `Figura ${f.num}${f.pie ? ' — ' : ''}` : '', { ...SANS, negrita: true, tam: 8.8 }), ...texto(f.pie ?? '', { ...SANS, tam: 8.8 })] }];
}

const LETRAS = 'abcdefghij';
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
const tipoClase = (d: CursoClases40) => (d.tipo === 'capitulo' ? 'Clase del temario' : 'Clase magistral');

/** «Simulacro de examen: la pila…», not «Simulacro de examen: Simulacro: la pila…» when the file's title says it. */
function tituloHoja(cual: string, t: string): string {
  const m = /^([^:\s]+):\s*(.+)$/.exec(t);
  return m && cual.toLowerCase().includes(m[1]!.toLowerCase()) ? `${cual}: ${m[2]}` : `${cual}: ${t}`;
}

function cabecera(d: CursoClases40, cual: string, conNombre: boolean): BloquePdf[] {
  const r: BloquePdf[] = [titulo(cual), subtitulo(`${d.nombreCurso} · ${tipoClase(d)}: ${plano(d.clase.titulo)}`)];
  if (d.estado !== 'final') r.push(nota('Borrador: contenido provisional.'));
  if (conNombre) r.push({ k: 'campos', campos: [{ rotulo: 'Nombre', ancho: 260 }, { rotulo: 'Fecha', ancho: 120 }] });
  return r;
}

// ------------------------------------------------------------------ the notes of the class

function apuntesTarjeta(d: CursoClases40, t: Tarjeta40, v: Valores, valor: (id: string) => string, f: ReturnType<typeof formateadorDe>, o: OpcionesImpreso): BloquePdf[] {
  const r: BloquePdf[] = [{ k: 'parrafo', trozos: trozos(t.titulo, valor, { ...SANS, negrita: true, tam: 11 }), antes: 10, conSiguiente: true }];
  if (t.texto) r.push(parrafo(t.texto, valor));
  switch (t.tipo) {
    case 'explicacion':
      r.push(...figuraDe(d, t.figura));
      break;
    case 'deduccion':
      r.push(...figuraDe(d, t.figura));
      if (t.supuestos?.length) {
        r.push(etiqueta('Lo que este modelo supone'));
        for (const s of t.supuestos) r.push(parrafo(s, valor, { sangria: 16, etiqueta: texto('•'), antes: 2 }));
      }
      t.pasos.forEach((p, k) => {
        r.push(parrafo(p.titulo, valor, { etiqueta: texto(`${k + 1}.`, { negrita: true }), sangria: 18, antes: 5 }));
        if (p.texto) r.push(parrafo(p.texto, valor, { sangria: 18, antes: 2 }));
        if (p.expresion) r.push({ k: 'codigo', lineas: [p.expresion] });
        if (p.solucion) r.push({ k: 'parrafo', trozos: [...texto('Resultado: ', { negrita: true }), ...trozos(p.solucion, valor)], sangria: 18, antes: 3 });
      });
      break;
    case 'ejemplo': {
      r.push(parrafo(t.enunciado, valor, { e: { cursiva: true } }));
      t.pasos.forEach((p, k) => r.push({ k: 'parrafo', trozos: [...trozos(p.texto, valor), ...texto(` = ${f.magnitud(p.resultado, v)}`, { negrita: true })], sangria: 18, etiqueta: texto(`${k + 1}.`), antes: 3 }));
      // (the other phases of the fading example: the same steps with other values, to work out on paper)
      for (const fase of t.fases.slice(1)) {
        if (!fase.fijar) continue;
        const vf = f.valores({ ...(t.fijar ?? {}), ...fase.fijar });
        const datos = Object.keys(fase.fijar).map((k) => `${f.magnitud(k, vf)}`);
        r.push(nota(`Para practicar, con ${datos.join(', ')}: ${t.pasos.map((p) => f.magnitud(p.resultado, vf)).join('; ')}.`, 18));
      }
      break;
    }
    case 'estimar':
      r.push({ k: 'parrafo', trozos: [...texto('El modelo da: ', { negrita: true }), ...texto(f.magnitud(t.objetivo, v))], antes: 3 });
      r.push(parrafo(t.comentarios.bien, valor, { antes: 2 }));
      break;
    case 'concepto':
      r.push(...opcionesImpresas(t, valor, true, d));
      break;
    default:
      r.push(nota('Esta parte se hace en la aplicación (con su banco, su inventario o el simulador): aquí solo su título.'));
  }
  r.push(...enElLibro(d, t.libro, o));
  return r;
}

function opcionesImpresas(t: TarjetaConcepto, valor: (id: string) => string, solucion: boolean, d: CursoClases40): BloquePdf[] {
  const r: BloquePdf[] = [];
  t.opciones.forEach((op, k) => r.push({ k: 'parrafo', trozos: trozos(op.texto, valor), sangria: 22, etiqueta: texto(solucion ? `${LETRAS[k]})` : `( ) ${LETRAS[k]})`), antes: 2 }));
  if (!solucion) return r;
  const k = t.opciones.findIndex((x) => x.bien);
  const bien = t.opciones[k];
  if (bien) r.push({ k: 'parrafo', trozos: [...texto(`Respuesta: ${LETRAS[k]}) `, { negrita: true }), ...trozos(bien.porque ?? '', valor)], antes: 4 });
  t.opciones.forEach((op, i) => {
    if (op.bien || !op.error) return;
    const e = d.errores?.errores.find((x) => x.id === op.error);
    const porque = op.porque ?? e?.explicacion;
    if (e || porque) r.push({ k: 'parrafo', trozos: [...texto(`Por qué no ${LETRAS[i]}): `, { ...SANS, negrita: true, tam: 9.5 }), ...(e ? texto(`${plano(e.nombre)}. `, { cursiva: true }) : []), ...trozos(porque, valor)], sangria: 16, antes: 2 });
  });
  return r;
}

function documentoApuntes(d: CursoClases40, o: OpcionesImpreso): Documento {
  const c = d.clase;
  const f = formateadorDe(c.modelo);
  const v = f.valores();
  const valor = f.valor(v);
  const b: BloquePdf[] = [tituloT(c.titulo, valor), subtitulo(`${d.nombreCurso} · ${tipoClase(d)} · unos ${c.minutos} minutos`)];
  if (d.estado !== 'final') b.push(nota('Borrador: contenido provisional.'));
  b.push(encabezado('La pregunta de la clase', 12), parrafo(c.pregunta_inicial.texto, valor));
  if (c.montaje) {
    b.push(encabezado('El montaje', 10), parrafo(c.montaje.texto, valor), ...figuraDe(d, c.montaje.figura));
  }
  if (c.material) b.push(encabezado('Lo que necesita', 10), parrafo(c.material, valor));
  let n = 0;
  for (const bl of c.bloques) {
    if (bl.id === 'cierre') continue;
    n++;
    const x = bl as Bloque40;
    const est = { ...SANS, negrita: true, tam: 12.5 };
    b.push({ k: 'regla', antes: 12 }, encabezado([...texto(`Bloque ${n} · `, est), ...trozos(x.titulo, valor, est), ...texto(` (${x.minutos} min)`, est)], 6), parrafo(x.resumen, valor, { e: { cursiva: true, color: GRIS } }));
    for (const t of x.tarjetas) {
      const vt = t.fijar ? f.valores(t.fijar) : v;
      b.push(...apuntesTarjeta(d, t, vt, f.valor(vt), f, o));
    }
  }
  const ci = c.bloques.find((x) => x.id === 'cierre');
  if (ci && 'problema' in ci) {
    b.push({ k: 'regla', antes: 12 }, encabezado(trozos(ci.titulo, valor, { ...SANS, negrita: true, tam: 12.5 }), 6), parrafo(ci.problema.enunciado, valor, { e: { cursiva: true } }), ...figuraDe(d, ci.problema.figura));
    ci.problema.partes.forEach((p, k) => b.push(...parteImpresa(d, p, k, f, true, o)));
    b.push(encabezado('La respuesta a la pregunta de la clase', 12), parrafo(ci.resumen_final.respuesta, valor));
    b.push(etiqueta('Ideas para llevarse'));
    for (const i of ci.resumen_final.ideas) b.push({ k: 'parrafo', trozos: [...trozos(i.titulo, valor, { negrita: true }), ...texto(' '), ...trozos(i.texto, valor)], sangria: 16, etiqueta: texto('•'), antes: 3 });
  }
  if (d.errores?.errores.length) {
    b.push({ k: 'regla', antes: 12 }, encabezado('Errores de concepto que vigilar', 6));
    for (const e of d.errores.errores) b.push({ k: 'parrafo', trozos: [...trozos(e.nombre, valor, { negrita: true }), ...texto('. '), ...trozos(e.explicacion, valor)], sangria: 16, etiqueta: texto('•'), antes: 3 });
  }
  if (c.en_el_libro.length) {
    b.push(encabezado('En el libro', 12));
    for (const e of c.en_el_libro) b.push(parrafo(e.texto, valor, { sangria: 16, etiqueta: texto('•'), antes: 2 }));
  }
  const nombre = plano(c.titulo, valor);
  return { titulo: `${nombre} — apuntes`, cabecera: `${d.nombreCurso} · ${nombre} · Apuntes`, bloques: b, fecha: o.fecha, asunto: 'Apuntes de la clase' };
}

// ------------------------------------------------------------------ the exam simulation

function parteImpresa(d: CursoClases40, p: ParteExamen, k: number, f: ReturnType<typeof formateadorDe>, solucion: boolean, o: OpcionesImpreso): BloquePdf[] {
  const v = f.valores(p.fijar);
  const valor = f.valor(v);
  const r: BloquePdf[] = [{ k: 'parrafo', trozos: [...texto(`${LETRAS[k]}) `, { negrita: true }), ...trozos(p.enunciado, valor), ...texto(`  (${plural(p.puntos, 'punto', 'puntos').replace('.', ',')})`, { ...SANS, tam: 9, color: GRIS })], antes: 10, conSiguiente: !solucion }];
  if (!solucion) {
    r.push({ k: 'espacio', lineas: 7, reglado: true, sangria: 16 });
    return r;
  }
  if (p.respuesta?.tipo === 'numero') r.push({ k: 'parrafo', trozos: [...texto('Resultado: ', { negrita: true }), ...texto(`${f.magnitud(p.respuesta.calculo, v)} (vale dentro del ${String(Math.round(p.respuesta.tol * 1000) / 10).replace('.', ',')} %)`)], sangria: 16, antes: 3 });
  else if (p.respuesta?.tipo === 'expresion') r.push({ k: 'parrafo', trozos: [...texto('Resultado: ', { negrita: true }), ...texto(`${p.respuesta.pide ? `${p.respuesta.pide} = ` : ''}${p.respuesta.esperada}`, { familia: 'mono', tam: 9.5 })], sangria: 16, antes: 3 });
  r.push({ k: 'parrafo', trozos: [...texto('Solución: ', { negrita: true }), ...trozos(p.solucion, valor)], sangria: 16, antes: 3 });
  r.push(etiqueta('Rúbrica'));
  for (const c of p.rubrica) r.push({ k: 'parrafo', trozos: [...trozos(c.criterio, valor), ...texto(`  ${plural(c.puntos, 'punto', 'puntos').replace('.', ',')}${c.auto ? ' · lo comprueba el número' : ''}`, { ...SANS, tam: 9, color: GRIS })], sangria: 28, etiqueta: texto('•'), antes: 2 });
  r.push(...enElLibro(d, p.libro, o, 16));
  return r;
}

function documentoExamen(d: CursoClases40, solucion: boolean, o: OpcionesImpreso): Documento {
  const ex = d.examen!;
  const f = formateadorDe(ex.modelo);
  const valor = f.valor(f.valores());
  const total = ex.partes.reduce((s, p) => s + p.puntos, 0);
  const cual = solucion ? 'Soluciones del simulacro' : 'Simulacro de examen';
  const b: BloquePdf[] = [...cabecera(d, tituloHoja(cual, plano(ex.titulo, valor)), !solucion)];
  b.push(nota(`Tiempo: ${ex.minutos} minutos · ${plural(total, 'punto', 'puntos').replace('.', ',')} · ${plural(ex.partes.length, 'apartado', 'apartados')}.${solucion ? ' Las soluciones van aparte del enunciado: no las mire antes de terminar.' : ' Escriba el planteamiento, no solo el número: la rúbrica lo puntúa.'}`));
  b.push({ k: 'regla', antes: 8 }, parrafo(ex.enunciado, valor, { antes: 8 }), ...figuraDe(d, ex.figura));
  ex.partes.forEach((p, k) => b.push(...parteImpresa(d, p, k, f, solucion, o)));
  const t = plano(ex.titulo, valor);
  return { titulo: `${t} — ${solucion ? 'soluciones' : 'enunciado'}`, cabecera: `${d.nombreCurso} · ${cual}`, bloques: b, fecha: o.fecha, asunto: cual };
}

// ------------------------------------------------------------------ the diagnostic test

function documentoDiagnostico(d: CursoClases40, solucion: boolean, o: OpcionesImpreso): Documento {
  const dg = d.diagnostico!;
  const f = formateadorDe(dg.modelo);
  const v = f.valores();
  const valor = f.valor(v);
  const cual = solucion ? 'Soluciones de la prueba de diagnóstico' : 'Prueba de diagnóstico';
  const b: BloquePdf[] = [...cabecera(d, tituloHoja(cual, plano(dg.titulo, valor)), !solucion)];
  b.push(nota(solucion ? 'Cada respuesta equivocada señala un error de concepto: aquí, cuál y por qué.' : `Unos ${dg.minutos} minutos. No cuenta para nada: dice qué conviene vigilar en la clase. Marque una opción en cada pregunta.`));
  b.push({ k: 'regla', antes: 8 });
  dg.preguntas.forEach((q, k) => {
    // (each question with its own `fijar`, as the app shows it: Diagnostico.svelte, valoresCon(m, q.fijar); finding 3)
    const vq = q.fijar ? f.valores(q.fijar) : v;
    const valorQ = q.fijar ? f.valor(vq) : valor;
    b.push({ k: 'parrafo', trozos: [...texto(`${k + 1}. `, { negrita: true }), ...trozos(q.titulo, valorQ, { negrita: true })], antes: 10, conSiguiente: true });
    if (q.texto) b.push(parrafo(q.texto, valorQ, { sangria: 16 }));
    if (q.tipo === 'concepto') b.push(...opcionesImpresas(q, valorQ, solucion, d));
    else b.push(...estimarImpreso(q, f, vq, valorQ, solucion));
    if (solucion) b.push(...enElLibro(d, q.libro, o, 16));
  });
  const t = plano(dg.titulo, valor);
  return { titulo: `${t} — ${solucion ? 'soluciones' : 'hoja'}`, cabecera: `${d.nombreCurso} · ${cual}`, bloques: b, fecha: o.fecha, asunto: cual };
}

function estimarImpreso(q: TarjetaEstimar, f: ReturnType<typeof formateadorDe>, v: Valores, valor: (id: string) => string, solucion: boolean): BloquePdf[] {
  const un = q.unidad ? ` ${q.unidad}` : '';
  if (!solucion) return [{ k: 'parrafo', trozos: texto(`Su estimación (entre 10^${q.decadas[0]} y 10^${q.decadas[1]}${un}): ____________`), sangria: 16, antes: 6 }];
  return [
    { k: 'parrafo', trozos: [...texto('El modelo da: ', { negrita: true }), ...texto(f.magnitud(q.objetivo, v)), ...texto(`. Vale si su estimación está a menos de ${String(q.tolerancia).replace('.', ',')} décadas.`)], sangria: 16, antes: 4 },
    parrafo(q.comentarios.bien, valor, { sangria: 16, antes: 2 }),
  ];
}

// ------------------------------------------------------------------ the project

/** A lesson of a project's stage as the app names it («Lección 1.10» for «cap01/sec-1.10»; Proyecto.svelte). */
export const nombreLeccion = (l: string) => `Lección ${l.split('/sec-')[1] ?? l}`;

function documentoProyecto(d: CursoClases40, solucion: boolean, o: OpcionesImpreso): Documento {
  const pr = d.proyecto!;
  const f = formateadorDe(pr.modelo);
  const v = f.valores();
  const valor = f.valor(v);
  const cual = solucion ? 'Valores de referencia del proyecto' : 'Proyecto';
  const b: BloquePdf[] = [...cabecera(d, tituloHoja(cual, plano(pr.titulo, valor)), !solucion)];
  b.push(parrafo(pr.texto, valor, { antes: 6 }));
  if (solucion) b.push(nota('Un proyecto no tiene una solución única: aquí, lo que da el modelo de cada medida y dónde está cada etapa en el libro.'));
  b.push({ k: 'regla', antes: 8 });
  pr.etapas.forEach((e, k) => {
    b.push(encabezado([...texto(`Etapa ${k + 1} · `, { ...SANS, negrita: true, tam: 12 }), ...trozos(e.titulo, valor, { ...SANS, negrita: true, tam: 12 })], 12));
    b.push(parrafo(e.texto, valor));
    if (!solucion) {
      for (const c of e.comprobar) b.push({ k: 'parrafo', trozos: trozos(c.texto, valor), sangria: 22, etiqueta: texto('( )'), antes: 2 });
      if (e.medida) b.push({ k: 'parrafo', trozos: [...trozos(e.medida.texto, valor, { negrita: true }), ...texto(`: ____________ ${e.medida.unidad}`)], sangria: 16, antes: 6 });
      b.push({ k: 'espacio', lineas: 3, reglado: true, sangria: 16 });
    } else {
      if (e.medida?.calculo) b.push({ k: 'parrafo', trozos: [...trozos(e.medida.texto, valor, { negrita: true }), ...texto(`: el modelo da ${f.magnitud(e.medida.calculo, v)}. La diferencia con su medida es lo que se mide: la etapa dice qué significa.`)], sangria: 16, antes: 4 });
      else if (e.medida) b.push(nota(`${plano(e.medida.texto, valor)}: sin valor del modelo; se comprueba montándolo.`, 16));
      else b.push(nota('Sin medida que comparar: se comprueba marcando cada punto de la etapa.', 16));
      if (e.lecciones.length) b.push(nota(`En la aplicación: ${e.lecciones.map(nombreLeccion).join(', ')}.`, 16));
      if (e.practicas.length) b.push(nota(`Prácticas del capítulo 21 impreso: ${e.practicas.join(', ')}.`, 16));
      b.push(...enElLibro(d, e.libro, o, 16));
    }
  });
  const t = plano(pr.titulo, valor);
  return { titulo: `${t} — ${solucion ? 'valores de referencia' : 'hoja'}`, cabecera: `${d.nombreCurso} · ${cual}`, bloques: b, fecha: o.fecha, asunto: cual };
}

// ------------------------------------------------------------------ entry

/** The document model of a printed piece of a class (throws if the class has no such part). */
export function documentoImpreso(d: CursoClases40, tipo: TipoImpreso, o: OpcionesImpreso): Documento {
  switch (tipo) {
    case 'apuntes':
      return documentoApuntes(d, o);
    case 'examen':
    case 'examen-soluciones':
      if (!d.examen) throw new Error('esta clase no tiene simulacro');
      return documentoExamen(d, tipo === 'examen-soluciones', o);
    case 'diagnostico':
    case 'diagnostico-soluciones':
      if (!d.diagnostico) throw new Error('esta clase no tiene prueba de diagnóstico');
      return documentoDiagnostico(d, tipo === 'diagnostico-soluciones', o);
    case 'proyecto':
    case 'proyecto-soluciones':
      if (!d.proyecto) throw new Error('esta clase no tiene proyecto');
      return documentoProyecto(d, tipo === 'proyecto-soluciones', o);
  }
}

/** «Fuentes reales — apuntes.pdf», without the characters file systems refuse. */
export function nombreImpreso(d: CursoClases40, tipo: TipoImpreso): string {
  const base = `${plano(d.clase.titulo)} — ${NOMBRE_IMPRESO[tipo].toLowerCase()}`
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
  return `${base}.pdf`;
}
