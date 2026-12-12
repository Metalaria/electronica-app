// 3.0 (owner, 3-dic-2026, point 1): the programmable bench — a measurement recipe of the book
// (CONTRATO_RECETAS.md) run with the instruments the user chose. The FNIRSI's generator is the programmable source
// (order 0x05 for its frequency, whose REAL value comes from the divider the link answers; order 0x04 for its table,
// read back inside the table), the Brymen the reference voltmeter, the FNIRSI's multimeter and oscilloscope the
// other meters. Nothing else is written in the instrument and nothing else is read from it: the executor only uses
// what the connections already do (lib/banco30/backend-real.ts), so no new USB path exists and no filter is widened.
//
// What it guarantees:
//   - the plan first (plan.ts): a recipe the bench cannot do is not started; a step of an instrument the bench does
//     not use is a manual step (a value the user types is marked as typed), never a made-up reading;
//   - the safety guard of the meters (lib/guarda-medidor.ts) before every reading: a meter in current for a voltage, or
//     the other way round, gives nothing and the progress says «Alto: …» until it is fixed;
//   - N stable readings per step «medir» (2.4's rule, lib/banco24/barrido.ts seMueve: the N last fresh readings within
//     3 counts or 0,1 % of their mean); the median and the spread (max − min) are kept, and a point whose readings do
//     not settle in time is kept marked as not stable rather than dropped silently;
//   - cancellation at any moment (a manual step being answered included) and the progress of every step;
//   - the identity of the instruments (link and cable names, the link's patch and protocol) in the result.
//
// 3.1 (owner, 4-dic-2026): with a FNIRSI whose image has the key orders (bit 7) and the user's leave («Dejar que la
// aplicación pulse teclas del FNIRSI», option `permitirTeclas`), a step «modo» and a step «medir» of the FNIRSI's
// multimeter first try to get there with keys (lib/fnirsi-real/ordenes-tecla.ts: a change of mode, HOLD off, Auto →
// voltage and DC/AC — exactly the three uses the owner chose, one order at a time, each confirmed) and say what was
// done in one line; when a key cannot be pressed or fails, the step waits for the user as in 3.0, saying why in plain
// words. A key is tried once per step: a failure is never retried in a loop. The user's leave is a function, asked
// when a step would use keys and again before every key (turning the setting off in the middle of a run stops the
// keys at once); without it, no key at all.
//
// 4.1 (owner's decisions of 11-dic-2026, ENCARGO_41 points 1 to 4; the image of that day):
//   1. the generator's output: when the answer to a frequency says it is stopped (its last byte), the app turns it on
//      with the blue key held (lib/fnirsi-real/ordenes-tecla.ts arrancarSalida: to the generator, the key only with the
//      output seen off there, and back to the mode it was in), then sets the frequency again; and when a step takes
//      the FNIRSI to the generator and the image says its output starts off (INFO [52] bit 1), the output is turned on
//      there if a fresh status block says it is off. Both only with the user's leave for the keys, as every key;
//   2. the keyboard's lock while a step «medir» reads (only with an image that has it and the user's own checkbox,
//      option `bloquearTeclado`, off by default): taken at the first good reading, right before the counters are
//      read, renewed every second, ended after the counters are read again (and on any stop); while the step waits
//      for something that may need the user's hands on the FNIRSI (X-Y, its mode, HOLD, STOP…) it is ended, and taken
//      again, with the counters read again, when good readings come back (review, I1);
//   3. a step of the oscilloscope that gets no trace says when the display is in X-Y, and how to go back by hand;
//   4. the counters of the FNIRSI's keyboard read right before and right after every step «medir» (state query, code
//      0, nothing pressed): when keys were pressed in between (and not all dropped by the lock), the point keeps its
//      readings but is marked `tocado`, not stable, and the run says which keys (lib/fnirsi-real/vigilancia.ts); so
//      is a point whose counters could not be read, or went down (review, M1 and M2: not known).
//
// It runs against a BackendBanco (tipos.ts): backend-real.ts binds it to fnirsiReal and brymenReal, and
// backend-simulado.ts gives the tests a bench whose answers are known. Pure TypeScript: runs in Node.

import { seMueve } from '../banco24/barrido.ts';
import { muestrasDeOnda, nombreTabla, ondaConVariable } from './tablas.ts';
import { TEXTO_XY, textoModo } from '../fnirsi-real/protocolo.ts';
import { BloqueoTeclado, veredictoTeclas } from '../fnirsi-real/vigilancia.ts';
import type { VigilanciaTeclas } from '../fnirsi-real/teclas.ts';
import { brymenEnFuncion, DEL_OSCILOSCOPIO, mediana, valorBrymen, valorFnirsiMultimetro, valorFnirsiTraza, type Valor } from './lecturas.ts';
import { NOMBRE_INSTRUMENTO, planificar, tablaDeOnda, unidadDe, valoresBarrido } from './plan.ts';
import { arrancarSalida, llevarConTeclas, textoSinTeclas, type EnlaceTeclas, type LimitesTeclas, type ResultadoTeclas } from '../fnirsi-real/ordenes-tecla.ts';
import { NOMBRE_TECLA, type Objetivo } from '../fnirsi-real/teclas.ts';
import type {
  BackendBanco,
  EleccionInstrumentos,
  FiguraMedida,
  Instrumento,
  InterfazUsuario,
  OrigenX,
  Paso,
  PasoMedir,
  PasoOnda,
  PasoPlan,
  PlanReceta,
  ProgresoReceta,
  PuntoSerie,
  ResultadoReceta,
  SerieResultado,
} from './tipos.ts';

export interface OpcionesEjecutor {
  backend: BackendBanco;
  interfaz: InterfazUsuario;
  eleccion: EleccionInstrumentos;
  /** The instrument the user chose for a measurement (plan.ts medidasElegibles' keys). */
  porMedida?: Record<string, Instrumento>;
  alProgreso?: (p: ProgresoReceta) => void;
  /** Pause between looks at the instruments (ms; default 100). */
  periodo?: number;
  /** Most seconds a step «medir» waits, from its first usable reading, for its readings to settle (default 20 + 2 per reading). */
  limiteMedida?: number;
  /** Most seconds a step waits for the instrument to be there and right before giving up (default: none, the user cancels). */
  limiteEspera?: number;
  /**
   * 3.1: whether the user lets the app press the FNIRSI's keys NOW (eleccion.svelte.ts teclasPermitidas): asked before
   * a step uses them and before every key. Absent, or an error: no keys (they are only pressed with an image that has them).
   */
  permitirTeclas?: () => boolean;
  /** 3.1: the key procedure's bounds (the tests shorten them). */
  limitesTeclas?: Partial<LimitesTeclas>;
  /**
   * 4.1: whether the user lets the app lock the FNIRSI's keyboard while it measures (eleccion.svelte.ts
   * bloqueoPermitido; off by default). Absent, or an error: no lock.
   */
  bloquearTeclado?: () => boolean;
}

/** 4.1: the counters read before a step «medir», and the lock taken for it. */
interface Vigilancia {
  enlace: EnlaceTeclas;
  antes: VigilanciaTeclas | null;
  /** The lock the user wants (created, put only while readings arrive); null without it. */
  bloqueo: BloqueoTeclado | null;
  /**
   * The watch is to be taken (again) at the next good reading: the lock put and «antes» read then (review, I1). True
   * at the start with the lock (it is not put before the first good reading) and after any wait that may need the
   * user's hands on the FNIRSI (X-Y, its mode, HOLD, STOP…), during which the lock is off.
   */
  pendiente: boolean;
}

class Cancelado extends Error {
  constructor() {
    super('Cancelado.');
  }
}

/** The run's place: one per sweep value (and one for the steps outside any sweep). */
interface Contexto {
  i: number;
  frecuencia: { pedida: number; real: number | null } | null;
  xMedida: number | null;
  /** The sweep's variable and its value in this context (null outside a sweep, or a frequency sweep). */
  variable: string | null;
  valor: number | string | null;
  puntos: PuntoSerie[];
}

/** The answer to FREQ said the generator's output is off (byte 13 = 0). */
export const SALIDA_DETENIDA =
  'La salida del generador del FNIRSI está detenida: el enlace solo ha guardado la frecuencia y no suena nada (lo dice su respuesta).';

const NOMBRE_MODO = { generador: 'el generador de señales', multimetro: 'el multímetro', osciloscopio: 'el osciloscopio' } as const;
const MODO_TECLA = { multimetro: 1, osciloscopio: 2, generador: 3 } as const;
const UNIDAD_CALCULO = { cociente: '', cociente_pct: '%', diferencia_pct: '%', db: 'dB' } as const;

export class EjecutorReceta {
  readonly plan: PlanReceta;
  progreso: ProgresoReceta;
  private cancelado = false;
  private alCancelar: (() => void) | null = null;
  private series = new Map<string, SerieResultado>();
  private frecuencias: ResultadoReceta['frecuencias'] = [];
  private avisos: string[] = [];
  /** The generator's frequency as last set (it stays across the steps). */
  private generador: Contexto['frecuencia'] = null;
  /** 4.1: the keyboard's lock of the step «medir» running, if any (ended on any stop). */
  private bloqueoActivo: BloqueoTeclado | null = null;
  private readonly periodo: number;

  constructor(
    figura: Pick<FiguraMedida, 'receta' | 'requiere' | 'sin_receta'>,
    private readonly o: OpcionesEjecutor,
  ) {
    this.plan = planificar(figura, o.eleccion, o.porMedida ?? {});
    this.periodo = o.periodo ?? 100;
    this.progreso = {
      fase: this.plan.realizable ? 'preparada' : 'no-realizable',
      hecho: 0,
      total: this.plan.total,
      texto: this.plan.realizable ? '' : this.plan.motivo,
      aviso: '',
      punto: null,
    };
  }

  /** Stops the run as soon as it can (a manual step being answered too). */
  cancelar(): void {
    if (this.cancelado) return;
    this.cancelado = true;
    this.alCancelar?.();
  }

  private avisar(p: Partial<ProgresoReceta>): void {
    this.progreso = { ...this.progreso, ...p };
    this.o.alProgreso?.(this.progreso);
  }

  private comprobar(): void {
    if (this.cancelado) throw new Cancelado();
  }

  private async esperar(ms: number): Promise<void> {
    this.comprobar();
    await this.o.backend.esperar(ms);
    this.comprobar();
  }

  /** Waits until `cumple` gives '' (met); meanwhile the progress shows what it gives. */
  private async hasta(texto: string, cumple: () => string): Promise<void> {
    const t0 = this.o.backend.ahora();
    for (;;) {
      this.comprobar();
      const falta = cumple();
      if (!falta) {
        if (this.progreso.aviso) this.avisar({ aviso: '' });
        return;
      }
      if (this.progreso.texto !== texto || this.progreso.aviso !== falta) this.avisar({ texto, aviso: falta });
      if (this.o.limiteEspera !== undefined && this.o.backend.ahora() - t0 > this.o.limiteEspera * 1000) throw new Error(falta);
      await this.esperar(this.periodo);
    }
  }

  private async preguntar(p: Parameters<InterfazUsuario['manual']>[0]): Promise<{ valor?: number }> {
    this.comprobar();
    const antes = this.progreso.fase;
    this.avisar({ fase: 'esperando-usuario', texto: p.texto, aviso: '' });
    try {
      return await new Promise<{ valor?: number }>((resolver, rechazar) => {
        this.alCancelar = () => rechazar(new Cancelado());
        this.o.interfaz.manual(p).then(resolver, rechazar);
      });
    } finally {
      this.alCancelar = null;
      this.comprobar();
      this.avisar({ fase: antes });
    }
  }

  private serie(id: string, magnitud: string, unidad: string, origen: SerieResultado['origen']): SerieResultado {
    let s = this.series.get(id);
    if (!s) {
      s = { id, magnitud, unidad, origen, puntos: [] };
      this.series.set(id, s);
    }
    return s;
  }

  private paso(): void {
    this.avisar({ hecho: this.progreso.hecho + 1 });
  }

  // ---------------------------------------------------------------- the run

  async ejecutar(): Promise<ResultadoReceta> {
    const inicio = Date.now();
    const identidad = this.o.backend.identidad();
    const fin = (fase: ResultadoReceta['fase'], error = ''): ResultadoReceta => ({
      fase,
      error,
      series: Object.fromEntries(this.series),
      identidad,
      eleccion: { ...this.o.eleccion },
      inicio,
      fin: Date.now(),
      frecuencias: this.frecuencias,
      avisos: [...this.plan.cambios, ...this.avisos],
    });
    if (!this.plan.realizable) return fin('no-realizable', this.plan.motivo);
    this.avisar({ fase: 'ejecutando', hecho: 0 });
    const principal: Contexto = { i: 0, frecuencia: null, xMedida: null, variable: null, valor: null, puntos: [] };
    try {
      for (const p of this.plan.pasos) await this.uno(p, principal);
      this.cerrar(principal);
      this.avisar({ fase: 'terminada', texto: 'Terminado.', aviso: '', punto: null });
      return fin('terminada');
    } catch (e) {
      this.cerrar(principal);
      // (4.1: a lock taken for a step that stopped is ended at once, not left to expire)
      await this.bloqueoActivo?.quitar();
      this.bloqueoActivo = null;
      if (e instanceof Cancelado || this.cancelado) {
        this.avisar({ fase: 'cancelada', texto: 'Cancelado: lo medido hasta aquí se conserva.', aviso: '', punto: null });
        return fin('cancelada');
      }
      const m = e instanceof Error && e.message ? e.message : 'Error desconocido.';
      this.avisar({ fase: 'error', texto: m, aviso: '', punto: null });
      return fin('error', m);
    }
  }

  /** The x of each point of a closed context: measured, else the generator's real frequency, else the asked one, else the index. */
  private cerrar(c: Contexto): void {
    const f = c.frecuencia ?? this.generador;
    let x: number;
    let origenX: OrigenX;
    if (c.xMedida !== null) [x, origenX] = [c.xMedida, 'medida'];
    else if (c.variable === 'tabla') [x, origenX] = [c.i, 'indice'];
    else if (c.variable !== null && typeof c.valor === 'number') [x, origenX] = [c.valor, 'variable'];
    else if (f && f.real !== null) [x, origenX] = [f.real, 'real'];
    else if (f) [x, origenX] = [f.pedida, 'pedida'];
    else [x, origenX] = [c.i, 'indice'];
    for (const p of c.puntos) {
      p.x = x;
      p.origenX = origenX;
    }
    c.puntos = [];
  }

  private async uno(pp: PasoPlan, c: Contexto): Promise<void> {
    this.comprobar();
    if (pp.omitido) return;
    const p = pp.paso;
    if (pp.manual) {
      const a = pp.manual.anotar;
      // (a table the sweep fills: said with its value of this point)
      const texto = p.accion === 'onda' ? `Ponga en su generador de señales la onda ${nombreTabla(ondaConVariable(p, c.variable, c.valor))} y pulse «Hecho».` : pp.manual.texto;
      const r = await this.preguntar({ texto, ...(a ? { anotar: { ...a, unidad: unidadDe(a.magnitud) } } : {}) });
      if (p.accion === 'generador') this.ponerGenerador(c, p.frecuencia_hz, null);
      if (a) this.anotarManual(c, a.a, a.magnitud, r.valor);
      this.paso();
      return;
    }
    switch (p.accion) {
      case 'manual': {
        const r = await this.preguntar({ texto: p.texto, ...(p.anotar ? { anotar: { ...p.anotar, unidad: unidadDe(p.anotar.magnitud) } } : {}) });
        if (p.anotar) this.anotarManual(c, p.anotar.a, p.anotar.magnitud, r.valor);
        break;
      }
      case 'modo':
        await this.modo(p.modo);
        break;
      case 'brymen':
        await this.funcionBrymen(p.funcion);
        break;
      case 'generador':
        await this.generadorA(p.frecuencia_hz, c);
        break;
      case 'onda':
        await this.onda(ondaConVariable(p, c.variable, c.valor));
        break;
      case 'esperar':
        this.avisar({ texto: `Esperando ${String(p.s).replace('.', ',')} s a que se asiente…`, aviso: '' });
        await this.dormir(p.s * 1000);
        break;
      case 'medir':
        await this.medir(p, c);
        break;
      case 'barrer':
        await this.barrer(p, pp.interiores ?? [], c);
        return;
      case 'calcular':
        this.cerrar(c);
        this.calcular(p.que, p.de, p.a);
        break;
    }
    this.paso();
  }

  private async dormir(ms: number): Promise<void> {
    const hasta = this.o.backend.ahora() + ms;
    while (this.o.backend.ahora() < hasta) await this.esperar(Math.min(this.periodo, hasta - this.o.backend.ahora()));
  }

  // ---------------------------------------------------------------- the FNIRSI's keys (3.1)

  /** The user's leave, now (no function, or one that fails: no). */
  private teclasPermitidas(): boolean {
    try {
      return this.o.permitirTeclas?.() === true;
    } catch {
      return false;
    }
  }

  /** The FNIRSI's key orders, when its image has them and the user lets the app use them; null otherwise. */
  private enlaceTeclas(): EnlaceTeclas | null {
    if (!this.teclasPermitidas()) return null;
    const f = this.o.backend.fnirsi();
    if (!f || !f.conectado || !f.ordenesTecla) return null;
    return this.o.backend.teclas?.() ?? null;
  }

  /**
   * Tries to reach `objetivos` with keys: null when no key could be tried (no image with them, not allowed), else the
   * procedure's result. What was done goes to the progress (one line) and to the run's notes. 4.1: `salida` turns the
   * generator's output on instead (arrancarSalida: to the generator and back).
   */
  private async conTeclas(objetivos: Objetivo[] | 'salida', haciendo: string): Promise<ResultadoTeclas | null> {
    const e = this.enlaceTeclas();
    if (!e) return null;
    this.avisar({ texto: haciendo, aviso: '' });
    const opciones = {
      cancelado: () => this.cancelado,
      permitido: () => this.teclasPermitidas(),
      ...(this.o.limitesTeclas ? { limites: this.o.limitesTeclas } : {}),
    };
    const r = objetivos === 'salida' ? await arrancarSalida(e, opciones) : await llevarConTeclas(e, objetivos, opciones);
    this.comprobar();
    if (r.pulsadas.length) {
      const nota = `Órdenes de tecla enviadas al FNIRSI: ${r.pulsadas.map((c) => NOMBRE_TECLA[c]).join(', ')}.`;
      if (!this.avisos.includes(nota)) this.avisos.push(nota);
    }
    if (r.ok && r.hecho) this.avisar({ texto: r.hecho, aviso: '' });
    if (!r.ok && r.enlacePerdido) {
      const nota = 'Se perdió la conexión con el FNIRSI tras una orden de tecla y no volvió a tiempo: la aplicación dejó de pulsar teclas y se lo pidió a mano.';
      if (!this.avisos.includes(nota)) this.avisos.push(nota);
    }
    return r;
  }

  // ---------------------------------------------------------------- the FNIRSI

  private async modo(modo: 'generador' | 'multimetro' | 'osciloscopio'): Promise<void> {
    const b = this.o.backend;
    // (3.1: with the key orders the app changes the mode itself; the user is asked only when it cannot)
    const f0 = b.fnirsi();
    const r = f0?.conectado && f0.modo !== modo ? await this.conTeclas([{ tipo: 'modo', modo: MODO_TECLA[modo] }], `Poniendo el FNIRSI en ${NOMBRE_MODO[modo]} con una orden de tecla…`) : null;
    if (r?.ok) {
      if (b.fnirsi()?.modo === modo) {
        if (r.hecho) this.avisar({ texto: r.hecho, aviso: '' });
        await this.salidaAlLlegar(modo);
        return;
      }
    }
    const porque = r && !r.ok ? `${textoSinTeclas(r.motivo)} ` : '';
    b.pedir?.({ instrumento: 'fnirsi', modo });
    const texto = `${porque}Ponga el FNIRSI en ${NOMBRE_MODO[modo]}.`;
    await this.hasta(texto, () => {
      const f = b.fnirsi();
      if (!f || !f.conectado) return 'Conecte el FNIRSI (en «Banco» o en la tarjeta de sus aparatos).';
      if (f.modo === modo) return '';
      const ahora = `Ahora está ${textoModo(f.modoNumero)}.`;
      return f.mantiene
        ? `${ahora} El enlace sigue conectado: la aplicación ve el cambio en cuanto lo haga.`
        : `${ahora} Sin el enlace mantenido el FNIRSI deja el USB un momento al cambiar de modo y la aplicación se vuelve a conectar sola.`;
    });
    await this.salidaAlLlegar(modo);
  }

  /**
   * 4.1: the FNIRSI has just reached `modo`; in the generator, with an image whose output starts off (INFO [52] bit 1),
   * the output is turned on with the blue key held when a fresh status block says it is off (nothing when it is on or
   * not known; the frequency's answer checks it again later). Only with the user's leave for the keys.
   */
  private async salidaAlLlegar(modo: 'generador' | 'multimetro' | 'osciloscopio'): Promise<void> {
    const f = this.o.backend.fnirsi();
    if (modo !== 'generador' || !f?.conectado || !f.apagadoAlArrancar || f.salidaGenerador !== false) return;
    const r = await this.conTeclas([{ tipo: 'salida' }], 'Arrancando la salida del generador del FNIRSI con la tecla azul mantenida…');
    if (r?.ok && r.hecho) this.avisar({ texto: r.hecho, aviso: '' });
  }

  private ponerGenerador(c: Contexto, pedida: number, real: number | null): void {
    this.generador = { pedida, real };
    c.frecuencia = this.generador;
    this.frecuencias.push({ pedida, real });
  }

  private async generadorA(hz: number, c: Contexto): Promise<void> {
    const b = this.o.backend;
    await this.hasta(`Poner el generador en ${hz} Hz.`, () => (b.fnirsi()?.conectado ? '' : 'Conecte el FNIRSI para poner la frecuencia del generador.'));
    const f = b.fnirsi()!;
    if (!f.frecuenciaUsb) {
      const aviso = `El enlace de su FNIRSI (parche ${f.parche ?? '?'}) no puede poner la frecuencia desde la aplicación (hace falta el parche 7): la pone usted y la gráfica usa la frecuencia pedida, no la real del divisor.`;
      if (!this.avisos.includes(aviso)) this.avisos.push(aviso);
      await this.preguntar({ texto: `Ponga el generador del FNIRSI en ${hz} Hz con sus teclas y pulse «Hecho».` });
      this.ponerGenerador(c, hz, null);
      return;
    }
    // (owner, 3-dic: FREQ works with the FNIRSI in its multimeter, but only plays when the generator's output was
    // left on; with it off the link only stores the number, and its answer says so: byte 13 of the reply = 0)
    const aMano = `${SALIDA_DETENIDA} Ponga el FNIRSI en el generador, arranque la salida (tecla azul mantenida), vuelva al modo en que estaba y pulse «Hecho»: la aplicación vuelve a poner los ${hz} Hz.`;
    let probadas = false;
    for (let intento = 0; ; intento++) {
      this.avisar({ texto: `Poniendo el generador en ${hz} Hz…`, aviso: '' });
      const r = await b.fijarFrecuencia(hz);
      this.comprobar();
      if (r.salida) {
        this.ponerGenerador(c, hz, r.real);
        return;
      }
      if (intento >= 2) throw new Error(SALIDA_DETENIDA);
      // (4.1: the app turns it on itself, once, with the blue key held, and goes back to the mode it was in)
      const t = probadas ? null : await this.conTeclas('salida', `${SALIDA_DETENIDA} La aplicación la arranca con la tecla azul mantenida…`);
      probadas = true;
      if (t?.ok) {
        if (t.hecho) this.avisar({ texto: t.hecho, aviso: '' });
        continue;
      }
      await this.preguntar({ texto: t ? `${textoSinTeclas(t.motivo)} ${aMano}` : aMano });
    }
  }

  private async onda(p: PasoOnda): Promise<void> {
    const b = this.o.backend;
    const nombre = nombreTabla(p);
    await this.hasta(`Poner la onda ${nombre} en el generador.`, () => (b.fnirsi()?.conectado ? '' : 'Conecte el FNIRSI para enviar la onda.'));
    const f = b.fnirsi()!;
    if (!f.ondasAMedida) {
      const aviso = `El enlace de su FNIRSI (parche ${f.parche ?? '?'}) no puede escribir la tabla del generador (hace falta el parche 4): la onda la elige usted.`;
      if (!this.avisos.includes(aviso)) this.avisos.push(aviso);
      if (tablaDeOnda(p.tabla)?.id === 'plana' || p.parte !== undefined || p.periodos !== undefined || p.ancho !== undefined)
        throw new Error(`La tabla ${nombre} solo se puede escribir con el enlace (parche 4): el generador no la tiene entre sus ondas.`);
      await this.preguntar({ texto: `Elija en el generador del FNIRSI la onda ${nombre} con sus teclas y pulse «Hecho».` });
      return;
    }
    const recta = tablaDeOnda(p.tabla)?.id === 'plana' && p.cuenta === undefined ? b.recta() : null;
    if (recta) {
      const aviso = `Las tablas planas se hacen con la recta del generador ${recta.de}.`;
      if (!this.avisos.includes(aviso)) this.avisos.push(aviso);
    }
    // (a flat table depends on the amplitude: the status stream's when known; else the link's answer to the first write)
    let amplitud = f.generador ? Math.round(f.generador.amplitud * 10) : null;
    for (let intento = 0; ; intento++) {
      this.avisar({ texto: `Enviando la onda ${nombre} a la tabla del generador…`, aviso: '' });
      const muestras = muestrasDeOnda(p, amplitud ?? 30, recta);
      const r = await b.enviarOnda(muestras);
      this.comprobar();
      const dada = Math.round(r.amplitud * 10);
      if (tablaDeOnda(p.tabla)?.id === 'plana' && dada !== (amplitud ?? 30) && intento < 3) {
        amplitud = dada;
        continue;
      }
      if (r.sonando) return;
      if (intento >= 3) throw new Error('El generador del FNIRSI sigue sin reproducir la onda enviada: seleccione su entrada «USB Wave» y vuelva a empezar.');
      const entrada = f.entradaUsb ? ` (la n.º ${f.entradaUsb + 1} de su menú)` : '';
      await this.preguntar({ texto: `El generador del FNIRSI reproduce otra onda: seleccione en él la entrada «USB Wave»${entrada} y pulse «Hecho»; la aplicación vuelve a enviarla.` });
    }
  }

  // ---------------------------------------------------------------- the Brymen

  private async funcionBrymen(f: PasoMedir['magnitud']): Promise<void> {
    const b = this.o.backend;
    b.pedir?.({ instrumento: 'brymen', funcion: f as never });
    await this.hasta(`Ponga el Brymen en ${f}.`, () => {
      const e = b.brymen();
      if (!e || !e.conectado) return 'Conecte el Brymen (en «Banco» o en la tarjeta de sus aparatos).';
      if (!e.lectura) return 'El Brymen todavía no ha enviado ninguna lectura.';
      // (the safety guard is said first, even while only the function is awaited)
      const v = valorBrymen(e.lectura, f);
      if (v.aviso.startsWith('Alto')) return v.aviso;
      return brymenEnFuncion(e.lectura, f as never) ? '' : `Gire el selector del Brymen a ${f}${e.lectura.principal.unidad ? ` (ahora mide en ${e.lectura.principal.prefijo}${e.lectura.principal.unidad})` : ''}.`;
    });
  }

  // ---------------------------------------------------------------- measuring

  /** The reading of the instrument a step «medir» takes now: its value or why not, and when it arrived. */
  private leer(p: PasoMedir): { hora: number; v: Valor } {
    const b = this.o.backend;
    if (p.instrumento === 'brymen') {
      const e = b.brymen();
      if (!e || !e.conectado) return { hora: 0, v: { valor: null, cuenta: 0, aviso: 'Conecte el Brymen.' } };
      return { hora: e.hora, v: valorBrymen(e.lectura, p.magnitud) };
    }
    const f = b.fnirsi();
    if (!f || !f.conectado) return { hora: 0, v: { valor: null, cuenta: 0, aviso: 'Conecte el FNIRSI.' } };
    const traza = DEL_OSCILOSCOPIO.includes(p.magnitud) || (p.magnitud === 'Hz' && f.modo === 'osciloscopio');
    if (traza) {
      if (f.modo !== 'osciloscopio') return { hora: 0, v: { valor: null, cuenta: 0, aviso: `Ponga el FNIRSI en el osciloscopio: «${p.magnitud}» se toma de su traza.` } };
      const canal = p.canal ?? 1;
      // (4.1: no trace, and the display read as X-Y: said with the way back by hand)
      if (!f.trazas[canal - 1] && f.pantallaXY === true) return { hora: 0, v: { valor: null, cuenta: 0, aviso: TEXTO_XY } };
      // (4.0, app40f: «Vfund» fits the generator's frequency, the divider's real one when the link gave it)
      const f0 = this.generador ? (this.generador.real ?? this.generador.pedida) : null;
      const t = f.trazas[canal - 1] ?? null;
      // (4.0, app40g, I4: a step that asks for a coupling refuses a trace taken with the other one — a ripple read
      // in DC would be its supply's level plus the ripple; the record's own settings say which it was)
      if (t && p.acoplamiento) {
        const tiene = t.ajustes.canales[t.canal]?.acoplamiento ?? null;
        if (tiene !== (p.acoplamiento === 'AC' ? 'CA' : 'CC')) {
          const ahora = tiene ? ` (ahora está en ${tiene === 'CA' ? 'AC' : 'DC'})` : ' (la traza no dice en cuál está)';
          return { hora: f.horaTraza, v: { valor: null, cuenta: 0, aviso: `Ponga CH${canal} en acoplamiento ${p.acoplamiento}${ahora}: la aplicación no puede cambiarlo por USB.` } };
        }
      }
      return { hora: f.horaTraza, v: valorFnirsiTraza(t, p.magnitud, canal, f0) };
    }
    if (f.modo !== 'multimetro') return { hora: 0, v: { valor: null, cuenta: 0, aviso: `Ponga el FNIRSI en el multímetro: «${p.magnitud}» se toma de él. Ahora está ${textoModo(f.modoNumero)}.` } };
    return { hora: f.horaLectura, v: valorFnirsiMultimetro(f.lectura, p.magnitud) };
  }

  /**
   * 3.1: what the keys may do for a step «medir» of the FNIRSI's multimeter: the multimeter itself, HOLD off and, for
   * a voltage, the voltage entry with DC or AC (never another entry: the owner's choice). Null: no keys for this step.
   */
  private objetivosMedir(p: PasoMedir): Objetivo[] | null {
    if (p.instrumento === 'brymen') return null;
    const f = this.o.backend.fnirsi();
    if (DEL_OSCILOSCOPIO.includes(p.magnitud) || (p.magnitud === 'Hz' && f?.modo === 'osciloscopio')) return null;
    const o: Objetivo[] = [{ tipo: 'modo', modo: 1 }, { tipo: 'sin-hold' }];
    if (p.magnitud === 'V DC') o.push({ tipo: 'tension', funcion: 1 });
    else if (p.magnitud === 'V AC' || p.magnitud === 'Hz') o.push({ tipo: 'tension', funcion: 2 });
    return o;
  }

  private async medir(p: PasoMedir, c: Contexto): Promise<void> {
    const b = this.o.backend;
    const unidad = unidadDe(p.magnitud);
    const quien = p.instrumento === 'brymen' ? 'el Brymen' : 'el FNIRSI';
    const texto = `Midiendo «${p.magnitud}» con ${quien}: ${p.lecturas} ${p.lecturas === 1 ? 'lectura estable' : 'lecturas estables'}…`;
    // (3.1: once per step, before the first reading; a failure leaves the manual instruction, with why)
    const objetivos = this.objetivosMedir(p);
    const r = objetivos && this.leer(p).v.aviso ? await this.conTeclas(objetivos, `Preparando el multímetro del FNIRSI para «${p.magnitud}» con órdenes de tecla…`) : null;
    // (with the PRM reference on, the reading's own words say it: «Quite la referencia de PRM…»)
    const sinTeclas = r && !r.ok && !b.fnirsi()?.lectura?.prm ? textoSinTeclas(r.motivo) : '';
    this.avisar({ texto: r?.ok && r.hecho ? `${r.hecho} ${texto}` : texto, aviso: '' });
    const limite = (this.o.limiteMedida ?? 20 + 2 * p.lecturas) * 1000;
    // (4.1: the counters before the readings; the lock, when the user wants it, from the first good reading on)
    const vig = await this.vigilar();
    // (only readings that arrive after the step began: what the meters showed before belongs to another state)
    let ultima = this.leer(p).hora;
    const valores: number[] = [];
    // (the display's scale of each reading in `valores`, '' when not known)
    const escalas: string[] = [];
    let cuenta = 0;
    let primera: number | null = null;
    let estable = false;
    for (;;) {
      this.comprobar();
      await vig?.bloqueo?.renovar();
      const { hora, v } = this.leer(p);
      if (v.aviso) {
        // (review, I1: a wait may ask for the user's hands on the FNIRSI — X-Y and its five keys, its mode, HOLD,
        // STOP —: the lock goes while it lasts, and the watch is taken again when good readings come back)
        if (vig && !vig.pendiente) await this.soltarVigilancia(vig);
        // (a stop or a change of state empties the window: the readings must settle again)
        if (valores.length) valores.length = escalas.length = 0;
        // (3.1: the safety guard's «Alto» is said alone; any other wait says first why the keys did not do it)
        const aviso = sinTeclas && !v.aviso.startsWith('Alto') ? `${sinTeclas} ${v.aviso}` : v.aviso;
        if (this.progreso.aviso !== aviso) this.avisar({ aviso });
      } else if (hora > ultima && vig?.pendiente) {
        // (the first good reading, or the first after a wait: the lock put and «antes» read now; this reading came
        // before them, so it is not kept)
        ultima = hora;
        if (this.progreso.aviso) this.avisar({ aviso: '' });
        await this.rearmarVigilancia(vig);
      } else if (hora > ultima) {
        ultima = hora;
        if (this.progreso.aviso) this.avisar({ aviso: '' });
        valores.push(v.valor!);
        escalas.push('escala' in v ? (v.escala ?? '') : '');
        cuenta = Math.max(cuenta, v.cuenta);
        primera ??= b.ahora();
        if (valores.length >= p.lecturas && !seMueve(valores.slice(-p.lecturas), cuenta)) {
          estable = true;
          break;
        }
      }
      if (primera !== null && b.ahora() - primera > limite && valores.length) break;
      await this.esperar(this.periodo);
    }
    // (4.1: the counters after the readings, then the lock ended)
    const tocado = await this.cerrarVigilancia(vig, c.i);
    const kept = valores.slice(-p.lecturas);
    if (!estable) this.avisos.push(`En el punto ${c.i + 1}, ${quien} no se quedó quieto en «${p.magnitud}»: se guarda con sus ${kept.length} últimas lecturas, marcado como inestable.`);
    if (tocado) estable = false;
    const med = mediana(kept);
    const escala = escalaComun(escalas.slice(-p.lecturas));
    const punto: PuntoSerie = {
      i: c.i,
      x: c.i,
      origenX: 'indice',
      mediana: med,
      dispersion: kept.length ? Math.max(...kept) - Math.min(...kept) : null,
      n: kept.length,
      lecturas: kept,
      estable,
      ...(escala ? { escala } : {}),
      ...(tocado ? { tocado } : {}),
    };
    if (p.a === 'x') c.xMedida = med;
    this.serie(p.a, p.magnitud, unidad, p.instrumento === 'cualquiera' ? 'brymen' : p.instrumento).puntos.push(punto);
    c.puntos.push(punto);
  }

  // ---------------------------------------------------------------- 4.1: the FNIRSI's keyboard watched

  /** The user's word on the lock, now (no function, or one that fails: no). */
  private bloqueoPermitido(): boolean {
    try {
      return this.o.bloquearTeclado?.() === true;
    } catch {
      return false;
    }
  }

  private avisoUnico(t: string): void {
    if (t && !this.avisos.includes(t)) this.avisos.push(t);
  }

  /**
   * Before a step «medir»: with an image that counts the keys (INFO [52] bit 0), the counters (state query, code 0;
   * nothing pressed). With the lock the user wants, nothing yet: the lock is put at the first good reading and the
   * counters read right after it (review, I1: never while the app may still ask the user to press keys). Null when
   * the bench's FNIRSI does not count them.
   */
  private async vigilar(): Promise<Vigilancia | null> {
    const b = this.o.backend;
    const f = b.fnirsi();
    if (!f?.conectado || !f.vigilanciaTeclas) return null;
    const enlace = b.teclas?.() ?? null;
    if (!enlace?.consultar) return null;
    if (this.bloqueoPermitido() && enlace.bloquear) {
      const bloquear = enlace.bloquear;
      const bloqueo = (this.bloqueoActivo = new BloqueoTeclado((poner, dueno) => bloquear(poner, dueno), () => b.ahora()));
      return { enlace, antes: null, bloqueo, pendiente: true };
    }
    const antes = await this.contadores(enlace);
    this.comprobar();
    return { enlace, antes, bloqueo: null, pendiente: false };
  }

  /** The counters now (null when they cannot be read). */
  private async contadores(enlace: EnlaceTeclas): Promise<VigilanciaTeclas | null> {
    try {
      return (await enlace.consultar!()).vigilancia ?? null;
    } catch {
      return null;
    }
  }

  /** Review, I1: the watch taken again at a good reading — the lock put (when wanted), then «antes» read. */
  private async rearmarVigilancia(v: Vigilancia): Promise<void> {
    if (v.bloqueo && !(await v.bloqueo.poner()))
      this.avisoUnico(`No se ha podido bloquear el teclado del FNIRSI${v.bloqueo.error ? `: ${v.bloqueo.error.replace(/\.$/, '')}` : ''}. La medida se vigila igual con sus contadores de teclas.`);
    v.antes = await this.contadores(v.enlace);
    v.pendiente = false;
    this.comprobar();
  }

  /** Review, I1: a wait that may need the user's hands: the lock ended (0x55) and «antes» to be read again later. */
  private async soltarVigilancia(v: Vigilancia): Promise<void> {
    v.pendiente = true;
    await v.bloqueo?.quitar();
  }

  /**
   * After a step «medir»: the counters again, the lock ended, and the verdict (vigilancia.ts veredictoTeclas): the
   * sentence that marks the point as touched, or '' when it holds. What was dropped by the lock, or a counter at its
   * top, goes to the run's notes.
   */
  private async cerrarVigilancia(v: Vigilancia | null, i: number): Promise<string> {
    if (!v) return '';
    let despues: VigilanciaTeclas | null = null;
    try {
      despues = (await v.enlace.consultar!()).vigilancia ?? null;
    } catch {
      despues = null;
    }
    const enPie = !!v.bloqueo?.enPie;
    await v.bloqueo?.quitar();
    this.bloqueoActivo = null;
    if (!v.antes || !despues) {
      // (review, M2: a measurement not watched is marked, with its point, and not taken as good)
      const texto = `En el punto ${i + 1}: no se han podido leer los contadores de teclas del FNIRSI ${!v.antes ? 'antes' : 'después'} de la medida: no se sabe si se tocó el aparato y la medida no se da por buena.`;
      this.avisoUnico(texto);
      return texto;
    }
    const r = veredictoTeclas(v.antes, despues, enPie);
    if (!r.texto) return '';
    const texto = `En el punto ${i + 1}: ${r.texto}`;
    this.avisoUnico(texto);
    return r.buena ? '' : texto;
  }

  private anotarManual(c: Contexto, a: string, magnitud: string, valor: number | undefined): void {
    const ok = typeof valor === 'number' && Number.isFinite(valor);
    const punto: PuntoSerie = { i: c.i, x: c.i, origenX: 'indice', mediana: ok ? valor : null, dispersion: null, n: ok ? 1 : 0, lecturas: ok ? [valor] : [], estable: ok, manual: true };
    if (a === 'x' && ok) c.xMedida = valor;
    this.serie(a, magnitud, unidadDe(magnitud), 'manual').puntos.push(punto);
    c.puntos.push(punto);
  }

  // ---------------------------------------------------------------- sweep and calculation

  private async barrer(p: Paso & { accion: 'barrer' }, interiores: PasoPlan[], fuera: Contexto): Promise<void> {
    this.cerrar(fuera);
    const valores = valoresBarrido(p);
    const frecuencia = p.variable === 'frecuencia_hz';
    const sinFnirsi = !this.o.eleccion.fnirsi;
    for (let i = 0; i < valores.length; i++) {
      const v = valores[i]!;
      const c: Contexto = { i, frecuencia: null, xMedida: null, variable: frecuencia ? null : p.variable, valor: frecuencia ? null : v, puntos: [] };
      this.avisar({ punto: { i, de: valores.length, x: typeof v === 'number' ? v : i } });
      if (frecuencia) {
        const hz = v as number;
        // (the sweep sets the generator itself at each value; without the FNIRSI the user does)
        if (sinFnirsi) {
          await this.preguntar({ texto: `Punto ${i + 1} de ${valores.length}: ponga su generador de señales en ${hz} Hz y pulse «Hecho».` });
          this.ponerGenerador(c, hz, null);
        } else await this.generadorA(hz, c);
        this.paso();
        this.avisar({ punto: { i, de: valores.length, x: c.frecuencia?.real ?? hz } });
      }
      for (const q of interiores) await this.uno(q, c);
      this.cerrar(c);
    }
    this.avisar({ punto: null });
  }

  private calcular(que: 'cociente' | 'cociente_pct' | 'diferencia_pct' | 'db', de: [string, string], a: string): void {
    const A = this.series.get(de[0]);
    const B = this.series.get(de[1]);
    if (!A || !B) throw new Error(`La receta calcula con la serie «${!A ? de[0] : de[1]}», que no se ha medido.`);
    const f = (x: number, y: number): number | null => {
      if (que === 'cociente') return y !== 0 ? x / y : null;
      if (que === 'cociente_pct') return y !== 0 ? (100 * x) / y : null;
      if (que === 'diferencia_pct') return y !== 0 ? ((x - y) / y) * 100 : null;
      return x > 0 && y > 0 ? 20 * Math.log10(x / y) : null;
    };
    const s = this.serie(a, que, UNIDAD_CALCULO[que], 'calculo');
    s.puntos = [];
    const n = Math.min(A.puntos.length, B.puntos.length);
    for (let k = 0; k < n; k++) {
      const pa = A.puntos[k]!;
      const pb = B.puntos[k]!;
      const y = pa.mediana !== null && pb.mediana !== null ? f(pa.mediana, pb.mediana) : null;
      // (the spread over the corners of both readings' ranges: what the result can be with what was read)
      let dispersion: number | null = null;
      if (y !== null && pa.lecturas.length && pb.lecturas.length) {
        const esquinas = [Math.min(...pa.lecturas), Math.max(...pa.lecturas)].flatMap((x) => [Math.min(...pb.lecturas), Math.max(...pb.lecturas)].map((z) => f(x, z)));
        const v = esquinas.filter((x): x is number => x !== null);
        dispersion = v.length === 4 ? Math.max(...v) - Math.min(...v) : null;
      }
      s.puntos.push({
        i: pa.i,
        x: pa.x,
        origenX: pa.origenX,
        mediana: y,
        dispersion,
        n: Math.min(pa.n, pb.n),
        lecturas: [],
        estable: pa.estable && pb.estable,
        ...(pa.manual || pb.manual ? { manual: true } : {}),
      });
    }
    if (A.puntos.length !== B.puntos.length) this.avisos.push(`Las series «${de[0]}» y «${de[1]}» no tienen los mismos puntos: el cálculo toma los ${n} primeros.`);
  }
}

/** The scale every reading kept was read on; '' when one is not known or they were read on two scales. */
export function escalaComun(escalas: readonly string[]): string {
  const a = escalas[0];
  return a && escalas.every((e) => e === a) ? a : '';
}

/** Runs a recipe to the end (a convenience for the tests and the page). */
export function ejecutarReceta(figura: Pick<FiguraMedida, 'receta' | 'requiere' | 'sin_receta'>, o: OpcionesEjecutor): { ejecutor: EjecutorReceta; resultado: Promise<ResultadoReceta> } {
  const ejecutor = new EjecutorReceta(figura, o);
  return { ejecutor, resultado: ejecutor.ejecutar() };
}

export { NOMBRE_INSTRUMENTO, textoSinTeclas };
