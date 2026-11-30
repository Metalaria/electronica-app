// 2.3 (brymen23): the drawn Brymen's state machine (componentes/instrumentos/brymen/logica.svelte.ts) against the
// manual, in Node (the runes compiled by tests/laboratorio11/registrar.mjs). Prints one JSON object with what each
// check saw; tests/lecciones11-instrumento-unidad.spec.ts asserts it.
//   node --no-warnings --import ./tests/laboratorio11/registrar.mjs tests/brymen23/logica-node.ts
import { APO_MS, Brymen, DBM_REFERENCIAS, LUZ_MS, MODOS_TEMP } from '../../src/componentes/instrumentos/brymen/logica.svelte.ts';
import { BM_POSICIONES } from '../../src/componentes/instrumentos/motor/dmm.ts';
import { senalParaBrymen, variablesBrymen, type SenalBm } from '../../src/lib/leccion12/instrumento/aparatos/brymen.ts';

const pos = (id: string) => BM_POSICIONES.findIndex((p) => p.id === id);
const vacia: SenalBm = { v: null, i: null, r: null, c: null, diodo: null, t1: null, t2: null };
const onda = (dc: number, extra: Partial<{ ac: number; f: number; caida: { a: number; ms: number } }> = {}) => ({ dc, ac: 0, f: 0, forma: 'seno' as const, ciclo: 0.5, caida: null, ...extra });
function nuevo(t0 = 1_000_000) {
  const m = new Brymen();
  let ahora = t0;
  m.reloj = () => ahora;
  return { m, pasar: (ms: number) => (ahora += ms) };
}
const leer = (m: Brymen, s: SenalBm) => m.leer(senalParaBrymen(s, m.modelo()));
const r: Record<string, unknown> = {};

// dBm: 20 references, 600 Ω at the start
r.dbm = { n: DBM_REFERENCIAS.length, primera: DBM_REFERENCIAS[0], ultima: DBM_REFERENCIAS.at(-1), tiene20: DBM_REFERENCIAS.includes(20), inicial: DBM_REFERENCIAS[new Brymen().dbmRef] };

// 4–20 mA: the % with the DC mA reading, on the secondary, mA jack only; no SELECT step
{
  const { m } = nuevo();
  m.ponerBorne('mA');
  m.girar(pos('amA'));
  leer(m, { ...vacia, i: onda(0.012) });
  const conMA = { sec: m.pantalla.secundaria?.valor ?? null, ids: m.ids, subs: m.posicion.subs.length };
  m.ponerBorne('A');
  leer(m, { ...vacia, i: onda(0.012) });
  r.lazo = { conMA, conA: m.pantalla.secundaria };
}

// temperature: SELECT toggles °F, RANGE cycles the four modes, T2 on the secondary in the last two
{
  const { m } = nuevo();
  m.girar(pos('temp'));
  const s = { ...vacia, t1: 60, t2: 25 };
  const modos: unknown[] = [];
  for (let k = 0; k < 4; k++) {
    leer(m, s);
    modos.push({ marca: m.pantalla.marcas.find((x) => MODOS_TEMP.includes(x)), p: m.pantalla.principal?.valor, s: m.pantalla.secundaria?.valor ?? null });
    m.range();
  }
  m.select();
  leer(m, s);
  r.temp = { modos, fahrenheit: m.fahrenheit, unidad: m.pantalla.principal?.unidad, valor: m.pantalla.principal?.valor };
}

// REC: R + MAX MIN AVG at first, then MAX → MIN → AVG → MAX; long press exits
{
  const { m } = nuevo();
  const s = { ...vacia, v: onda(4) };
  leer(m, s);
  m.pulsarRec();
  const vistas: string[][] = [];
  for (let k = 0; k < 5; k++) {
    leer(m, s);
    vistas.push(m.pantalla.marcas.filter((x) => ['R', 'MAX', 'MIN', 'AVG', 'REC'].includes(x)));
    m.pulsarRec();
  }
  m.recLargo();
  leer(m, s);
  r.rec = { vistas, fuera: m.pantalla.marcas.includes('R') };
}

// CREST: C + MAX, then MIN; only on voltage and current; catches a 12 ms dip
{
  const { m } = nuevo();
  const s = { ...vacia, v: onda(5, { caida: { a: 3.1, ms: 12 } }) };
  leer(m, s);
  m.pulsarCrest();
  leer(m, s);
  const max = { marcas: m.pantalla.marcas.filter((x) => ['C', 'MAX', 'MIN', 'CREST'].includes(x)), v: m.pantalla.principal?.valor };
  m.pulsarCrest();
  leer(m, s);
  const min = { marcas: m.pantalla.marcas.filter((x) => ['C', 'MAX', 'MIN'].includes(x)), v: m.pantalla.principal?.valor };
  const o = nuevo().m;
  o.girar(pos('ohm'));
  o.pulsarCrest();
  r.crest = { max, min, enOhm: o.crest };
}

// 2.3.1: CREST blanks the secondary display (the owner's capture of 30-11)
{
  const { m } = nuevo();
  m.girar(pos('vac'));
  const s = { ...vacia, v: onda(0, { ac: 10, f: 50 }) };
  leer(m, s);
  const antes = m.pantalla.secundaria !== null;
  m.pulsarCrest();
  leer(m, s);
  r.crestSecundaria = { antes, durante: m.pantalla.secundaria };
}

// RANGE: no «MANU»; AUTO goes off
{
  const { m } = nuevo();
  const s = { ...vacia, v: onda(4) };
  leer(m, s);
  const antes = m.pantalla.marcas.includes('AUTO');
  m.range();
  leer(m, s);
  r.range = { antes, despues: m.pantalla.marcas.includes('AUTO'), manu: m.pantalla.marcas.includes('MANU') };
}

// power-on options, APO and its wake-up, the backlight
{
  const { m, pasar } = nuevo();
  const s = { ...vacia, v: onda(0) };
  m.girar(0);
  m.encenderCon('select', pos('vdc'));
  leer(m, s);
  pasar(APO_MS + 1000);
  leer(m, s);
  const conSelect = { apoInhibido: m.apoInhibido, dormido: m.dormido };
  m.girar(0);
  m.girar(pos('vdc'));
  leer(m, s);
  pasar(APO_MS + 1000);
  leer(m, s);
  const dormido = m.dormido;
  m.select(); // a short press only wakes it
  r.apo = { conSelect, dormido, despierto: !m.dormido, sub: m.sub, acciones: m.acciones };
  const b = nuevo();
  b.m.girar(0);
  b.m.encenderCon('range', pos('ohm'));
  b.m.select();
  leer(b.m, { ...vacia, r: 1 });
  r.pitido = { inhibido: b.m.pitidoInhibido, suena: b.m.pantalla.pitido };
  const l = nuevo();
  l.m.selectLargo();
  leer(l.m, s);
  const luz = l.m.luz;
  l.pasar(LUZ_MS + 1000);
  leer(l.m, s);
  r.luz = { encendida: luz, despues: l.m.luz, ms: LUZ_MS };
}

// the dBm reference for a second at power-up; C_Er; InEr
{
  const { m, pasar } = nuevo();
  m.girar(pos('vac'));
  m.select(); // dBm + Hz
  m.girar(0);
  m.girar(pos('vac'));
  leer(m, { ...vacia, v: onda(0, { ac: 0.775, f: 1000 }) });
  const aviso = m.pantalla.mensaje;
  pasar(1100);
  leer(m, { ...vacia, v: onda(0, { ac: 0.775, f: 1000 }) });
  const c = nuevo().m;
  c.girar(0);
  c.diagnostico = 'C_Er';
  c.girar(pos('vdc'));
  leer(c, { ...vacia, v: onda(4) });
  const e = nuevo().m;
  const beep = e.beepJack;
  e.ponerBorne('mA');
  leer(e, { ...vacia, v: onda(4) });
  r.encendido = { aviso, dbm: m.pantalla.principal?.valor ?? null, funcion: m.ids?.[0], cer: c.pantalla.mensaje, iner: e.pantalla.mensaje, beepJack: e.beepJack > beep };
}

// the lesson variables of a state
{
  const { m } = nuevo();
  leer(m, { ...vacia, v: onda(4) });
  const v = variablesBrymen(m, DBM_REFERENCIAS);
  r.variables = { posicion: v['inst:posicion:vdc'], funcion: v['inst:funcion:vdc'], auto: v['inst:marca:AUTO'], lectura: v['inst:lectura'], encendido: v['inst:ajuste:encendido'] };
}

console.log(JSON.stringify(r));
