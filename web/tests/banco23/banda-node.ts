// 2.3 «banco23» in Node: the tolerance band of every step of every practice on a REAL bench (Banco, the Brymen and
// FNIRSI state machines, the instruments' loads in the netlist, the app's WebAssembly ngspice: the loader of
// tests/laboratorio11 swaps only the simulator's worker for the same engine in this process). For each step that
// prepares the bench: the bench simulated and read as the bench view does, then lib/banda-real/calculo.svelte.ts
// `calcularBanda` (see below for determinism), and what the bench's own instruments read, to set against run 0 (the
// nominal one). Prints one JSON line per step.
// (calcularBanda twice only on each practice's first step: «igual» is trivially true on the others)
//   node --no-warnings --import ./tests/laboratorio11/registrar.mjs tests/banco23/banda-node.ts [n …]
import { Banco } from '../../src/componentes/instrumentos/banco.svelte.ts';
import { PRACTICAS } from '../../src/componentes/instrumentos/practicas/practicas.ts';
import { aplicar, iniciarPractica, varianteDe } from '../../src/componentes/instrumentos/practicas/aplicar.ts';
import { valorExacto } from '../../src/componentes/instrumentos/motor/dmm.ts';
import { calcularBanda } from '../../src/lib/banda-real/calculo.svelte.ts';
import { aplicarJuego, juegosDeValores } from '../../src/lib/banda-real/variantes.ts';

// (the meters' last digit flickers like a real one's: seeded, as tests/laboratorio11/banco-node.ts)
{
  let s = 0x2023;
  Math.random = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function simular(b: Banco): Promise<void> {
  let ultimo = '';
  for (let vuelta = 0; vuelta < 6; vuelta++) {
    const n = b.plan.netlist;
    if (n === ultimo && b.datos) break;
    const v = b.version;
    b.pedir(n, true);
    for (let k = 0; k < 1200 && b.version === v && !b.error; k++) await new Promise((r) => setTimeout(r, 25));
    ultimo = n;
    for (let k = 0; k < 3; k++) {
      b.brymen.leer(b.senalDmm('bm'));
      b.fnirsi.leerDmm(b.senalDmm('fn'));
      const { entradas, inicio, fin } = b.entradasOsc();
      b.fnirsi.adquirir(entradas, inicio, fin);
    }
  }
  b.leido = b.version;
}

const elegidas = process.argv.slice(2).map(Number).filter(Boolean);
for (const p of PRACTICAS) {
  if (elegidas.length && !elegidas.includes(p.n)) continue;
  const b = new Banco();
  iniciarPractica(b, p);
  for (let i = 0; i < p.pasos.length; i++) {
    const a = p.pasos[i]!.aplicar;
    if (a) aplicar(b, p, a);
    await simular(b);
    const circuito = varianteDe(p, b.variante).circuito;
    const t0 = performance.now();
    const r = await calcularBanda(b, circuito);
    const ms = performance.now() - t0;
    // (determinism: the first step of each practice computed twice; the rest once, to keep the run short)
    const r2 = i === 0 ? await calcularBanda(b, circuito) : r;
    // what the bench's own instruments give (run 0 must be the bench itself)
    const exacto = (id: 'bm' | 'fn') => {
      const s = b.senalDmm(id);
      const fn = id === 'bm' ? b.brymen.primaria : b.fnirsi.funcionDmm;
      const rango = id === 'bm' ? b.brymen.rango : b.fnirsi.rangoDmm;
      return s && fn ? valorExacto(fn, s, { rangoPrimario: rango, dbmRef: 600, modoTemp: 0 }).x : null;
    };
    const faltan = juegosDeValores(r.piezas).flatMap((j) => aplicarJuego(b.plan.netlist, j).faltan);
    console.log(
      JSON.stringify({
        n: p.n,
        paso: i,
        variante: b.variante,
        circuito,
        alimentado: b.alimentado,
        piezas: r.piezas,
        corridas: r.corridas,
        ms: Math.round(ms),
        faltan,
        igual: JSON.stringify({ ...r, ms: 0, canales: r.canales.map((c) => ({ ...c, corridas: c.corridas.map((x) => Array.from(x)) })) }) ===
          JSON.stringify({ ...r2, ms: 0, canales: r2.canales.map((c) => ({ ...c, corridas: c.corridas.map((x) => Array.from(x)) })) }),
        medidores: r.medidores.map((m) => ({ ...m, banco: exacto(m.id), conexion: b.conexionDe(m.id === 'bm' ? b.bm : b.fn) })),
        canales: r.canales.map((c) => ({ canal: c.canal, vpp: c.vpp, media: c.media, f: c.f, rs: c.rs, x10: c.x10, ac: c.ac, n: c.corridas.length, largo: c.corridas[0]!.length, sDiv: c.sDiv, punta: b.sondas[c.canal === 0 ? 'ch1' : 'ch2'] })),
        generador: r.generador,
      }),
    );
  }
}
