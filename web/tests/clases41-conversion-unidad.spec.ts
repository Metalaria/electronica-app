// 4.1 (app41-motor3) in Node: four faults the class writers found in the book → app conversion and in the class
// compiler, each as an assertion of the fixed behaviour:
//   1  `#raw("…" + expr)` (contenido/banco_typ.py expandir_raw): the computed parts of a raw text built by
//      concatenation with the bench file (apP#95: «RS=» + tabla-banco(…), «V1 g 0 » + cifra(…).valor) are written out;
//   2  the book's superscripts in a block's plain text (contenido/clases40.py plano): «10<sup>5</sup>» is «10⁵», never
//      «105», and the compiler reads «10⁵», «2 × 10⁵», «10^{5}» as 1e5 and 2e5 when it checks numbers against the text;
//   3  compound units after a number (unidad_en_texto): «V/ns», «ppm», «ppm/°C», «ms/div», with their prefixes;
//   4  a bare number at the start of a range takes the range's unit («63,5 a 63,7 nF» writes 6.35e-8 F).
//   EPA_SIN_SERVIDOR=1 PLAYWRIGHT_BROWSERS_PATH=… npx playwright test tests/clases41-conversion-unidad.spec.ts --project=escritorio
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.join(AQUI, '..', '..');
const CONTENIDO = path.join(RAIZ, 'contenido');
const PARTES = path.join(RAIZ, 'web', 'public', 'libro', 'partes');

const py = (codigo: string, entrada: unknown = null): unknown =>
  JSON.parse(execFileSync('python3', ['-c', `import json,sys; sys.path.insert(0, ${JSON.stringify(CONTENIDO)})\n${codigo}`], { input: JSON.stringify(entrada), encoding: 'utf8' }));

test.beforeEach(({}, info) => test.skip(info.project.name !== 'escritorio', 'en Node: una vez'));

// a bench file with the shapes of Fuentes/datos/banco-referencia.json (its values are the file's text: «2.499»)
const BANCO = {
  cifras: {
    generador_vacio: { valor: '2.499', unidad: 'V' },
    generador_r_salida: { valor: '52', unidad: 'Ω' },
    intervalo: { valor: '0.55', hasta: '0.70', unidad: 'V' },
  },
  tablas: { uniones: { columnas: ['Pieza', 'r (Ω)'], filas: [['1N4148', '3.1'], ['BC547B', '12345.6']] } },
  practicas: {},
  repositorio: { nombre: 'repo' },
};

test('1: #raw con concatenación escribe las partes calculadas del banco (apP#95)', () => {
  const fuente = [
    '#import "../plantilla/banco.typ": *',
    '(b) #raw(".model D1N4148A D(IS=2.40n N=1.833 RS=" + tabla-banco("uniones").filas.at(0).at(1) + " TNOM=25)"), y',
    '(e) #raw("V1 g 0 " + cifra("generador_vacio").valor), #raw("R0 g s " + cifra("generador_r_salida").valor), #raw(".op").',
    'Con banco.typ: #raw("v = " + cv("generador_vacio")), #raw("w = " + cf("intervalo")), #raw("x = " + cel("uniones", 1, 1)).',
    'Sin concatenar no cambia: #raw("D1 a 0 D1N4148A"), #raw("x", lang: "c"); lo desconocido se deja: #raw("a" + otra(1)).',
    'Y la cifra suelta: #cf("generador_vacio").',
  ].join('\n');
  const r = py(`import banco_typ as b
d = json.load(sys.stdin)
print(json.dumps(b.expandir(d['t'], d['b'])))`, { t: fuente, b: BANCO }) as string;
  expect(r).toContain('#raw(".model D1N4148A D(IS=2.40n N=1.833 RS=3.1 TNOM=25)")');
  // (Typst prints the file's text as it is inside raw: «2.499», not «2,499»)
  expect(r).toContain('#raw("V1 g 0 2.499"), #raw("R0 g s 52"), #raw(".op")');
  // (cv, cf and cel write as banco.typ does: decimal comma, «a» between the ends, the unit after a no-break space)
  expect(r).toContain('#raw("v = 2,499"), #raw("w = 0,55 a 0,70 V"), #raw("x = 12 345,6")');
  expect(r).toContain('#raw("D1 a 0 D1N4148A"), #raw("x", lang: "c")');
  expect(r).toContain('#raw("a" + otra(1))');
  expect(r).toContain('Y la cifra suelta: 2,499 V.');
  // a string with quotes and backslashes survives as a Typst string the parser reads back
  const r2 = py(`import banco_typ as b, typst_parser as tp
d = json.load(sys.stdin)
t = b.expandir(d['t'], d['b'])
nodos, probs = tp.parse(t, 'x.typ')
def raws(ns):
    out = []
    for n in ns:
        if type(n).__name__ == 'Call' and n.name == 'raw':
            out.append(n.pos[0].value)
        for k in ('children',):
            if hasattr(n, k) and isinstance(getattr(n, k), list):
                out += raws(getattr(n, k))
    return out
print(json.dumps({'raws': raws(nodos), 'probs': [p[1] for p in probs]}))`, { t: '#import "../plantilla/banco.typ": *\n\nUn #raw("say \\"" + cifra("generador_r_salida").valor + "\\\\n\\"") aquí.\n', b: BANCO }) as { raws: string[]; probs: string[] };
  expect(r2.probs).toEqual([]);
  expect(r2.raws).toContain('say "52\\n"');
});

test('1: el apéndice P publicado trae el netlist entero (sin «RS=» ni «V1 g 0 » vacíos)', () => {
  const f = path.join(PARTES, 'apP.json');
  test.skip(!existsSync(f), 'sin el apéndice P generado');
  const texto = readFileSync(f, 'utf8');
  const codigos = [...texto.matchAll(/<code>([^<]*)<\/code>/g)].map((m) => m[1]!);
  expect(codigos).toContain('.model D1N4148A D(IS=2.40n N=1.833 RS=3.1 TNOM=25)');
  expect(codigos).toContain('V1 g 0 2.499');
  expect(codigos).toContain('R0 g s 52');
  expect(codigos).toContain('R1 s a 995.9');
  // no raw text of the book ends in the «=» or the space where a computed part was lost
  for (const p of ['apM', 'apN', 'apO', 'apP', 'apQ', 'apR', 'apS', 'apT', 'apU']) {
    const g = path.join(PARTES, `${p}.json`);
    if (!existsSync(g)) continue;
    for (const [, c] of readFileSync(g, 'utf8').matchAll(/<code>([^<]*)<\/code>/g)) expect(c, `${p}: «${c}»`).not.toMatch(/(=|[a-z0-9] )$/);
  }
  expect(texto).not.toContain('</code>«)');
});

test('2: los superíndices del libro salen como superíndice en el texto del bloque, nunca como cifras normales', () => {
  const r = py(`import clases40 as c
print(json.dumps([c.plano(h) for h in json.load(sys.stdin)]))`, [
    '2 × 10<sup>5</sup> en continua',
    '1,602 × 10<sup>−19</sup> C',
    'x<sup>n−1</sup> y 1<sup>er</sup>',
    'e<sup>−t/τ</sup> y 10<sup>0,1</sup>',
    'V<sub>T</sub> = 25,85 mV',
  ]) as string[];
  expect(r).toEqual(['2 × 10⁵ en continua', '1,602 × 10⁻¹⁹ C', 'xⁿ⁻¹ y 1ᵉʳ', 'e^{−t/τ} y 10^{0,1}', 'VT = 25,85 mV']);
  // in the generated book: a block with «10<sup>6</sup>» reads «10⁶» in the compiler's plain text
  const b = py(`import clases40 as c, glob, os, re
for f in sorted(glob.glob(os.path.join(c.LIBRO, 'partes', '*.json'))):
    d = json.load(open(f, encoding='utf-8'))
    for i, b in enumerate(d.get('bloques') or []):
        if '10<sup>6</sup>' in json.dumps(b, ensure_ascii=False):
            print(json.dumps({'clave': '%s#%d' % (d['id'], i), 'texto': c.texto_bloque(b)}))
            sys.exit(0)
print('null')`) as { clave: string; texto: string } | null;
  expect(b, 'algún bloque del libro con 10<sup>6</sup>').not.toBeNull();
  expect(b!.texto).toContain('10⁶');
  expect(b!.texto).not.toMatch(/(?<![\d,.])106(?!\d)/);
});

test('2: el compilador lee 10⁵ como 1e5 y 2 × 10⁵ como 2e5 al comprobar números contra el texto', () => {
  const r = py(`import clases40 as c
d = json.load(sys.stdin)
print(json.dumps({
  'clase': [[n, v, dec] for n, v, dec in c.numeros_de(d['clase'])],
  'libro': [[n, v, dec] for n, v, dec in c.numeros_de(d['libro'], libro=True)],
  'escrito': [c.escrito_en_texto(2e5, '', 'A = 2 × 10⁵ en continua'), c.escrito_en_texto(1.602e-19, 'C', 'e = 1,602 × 10⁻¹⁹ C'),
              c.escrito_en_texto(1.38, '', 'k = 1,38×10⁻²³ J/K'), c.escrito_en_texto(1e5, '', 'una ganancia de 10⁵')],
  'coincide': [c.coincide(2e5, -5, 2.04e5), c.coincide(2e5, -5, 3e5)],
}))`, { clase: 'A = 2 × 10⁵, 10⁵, 10^{-3} y 2·10^{6}', libro: 'unos 3,6 × 10⁶' }) as {
    clase: [string, number, number][];
    libro: [string, number, number][];
    escrito: (string | null)[];
    coincide: boolean[];
  };
  expect(r.clase).toEqual([
    ['2 × 10⁵', 2e5, -5],
    ['10⁵', 1e5, -5],
    ['10^{-3}', 0.001, 3],
    ['2·10^{6}', 2e6, -6],
  ]);
  // (a book text keeps its mantissa as a number too, as it did when «10<sup>6</sup>» was read «106»)
  expect(r.libro).toEqual([
    ['3,6', 3.6, 1],
    ['3,6 × 10⁶', 3.6e6, -5],
  ]);
  expect(r.escrito).toEqual(['2 × 10⁵', '1,602 × 10⁻¹⁹ C', '1,38', '10⁵']);
  // («2 × 10⁵» has one significant figure: 2.04e5 rounds to it, 3e5 does not)
  expect(r.coincide).toEqual([true, false]);
});

test('2: una clase que escribe 2 × 10⁵ pasa si el bloque citado lo escribe, y no si escribe otro número', () => {
  const r = py(`import clases40 as c
inf = c.Informe()
class F(c.Fichero):
    def __init__(self):
        self.inf = inf; self.nombre = 'x.yaml'; self.citas = {'x#1': {'texto': c.plano(json.load(sys.stdin))}}
f = F()
f.numeros('t1', 'La ganancia en continua, 2 × 10⁵, es enorme', {'libro': ['x#1'], 'valores': []})
f.numeros('t2', 'La ganancia en continua, 3 × 10⁵, es enorme', {'libro': ['x#1'], 'valores': []})
print(json.dumps(inf.errores))`, 'con A = 2 × 10<sup>5</sup> en continua') as string[];
  expect(r).toHaveLength(1);
  expect(r[0]).toMatch(/^x\.yaml: t2: el número 3 × 10⁵ no está/);
});

test('3: el emparejador de unidades entiende ppm, V/ns y las compuestas del libro', () => {
  const r = py(`import clases40 as c
d = json.load(sys.stdin)
print(json.dumps({'u': {k: c.unidad_en_texto(' ' + k) for k in d['u']}, 'no': {k: c.unidad_en_texto(' ' + k) for k in d['no']}}))`, {
    u: ['V/ns', 'ppm', 'ppm/°C', 'ppm/K', 'ms/div', 'nV/√Hz', 'mA·h', 'mm²', 'rad/s', 'kbit/s', 'cm/ns', 'Wh/kg', 'dB/década', 'N·m', 'm/s', 'kB/s', '°/s/√Hz', 'J/g·K'],
    no: ['h = 0,14', 'C·(1 + |A|)', 'min', 'metros', 'mes'],
  }) as { u: Record<string, [string, string, number] | null>; no: Record<string, unknown> };
  const u = (k: string) => {
    const x = r.u[k];
    expect(x, k).not.toBeNull();
    return [x![1], Number(x![2].toPrecision(12))];
  };
  expect(u('V/ns')).toEqual(['V/s', 1e9]);
  expect(u('ppm')).toEqual(['', 1e-6]);
  expect(u('ppm/°C')).toEqual(['/°C', 1e-6]);
  expect(u('ppm/K')).toEqual(['/K', 1e-6]);
  expect(u('ms/div')).toEqual(['s', 1e-3]);
  expect(u('nV/√Hz')).toEqual(['V/√Hz', 1e-9]);
  expect(u('mA·h')).toEqual(['A·s', 3.6]);
  expect(u('mm²')).toEqual(['m2', 1e-6]);
  expect(u('rad/s')).toEqual(['rad/s', 1]);
  expect(u('kbit/s')).toEqual(['bit/s', 1e3]);
  expect(u('cm/ns')).toEqual(['m/s', 1e7]);
  expect(u('Wh/kg')).toEqual(['J/kg', 3600]);
  expect(u('dB/década')).toEqual(['dB', 1]);
  expect(u('N·m')).toEqual(['N·m', 1]);
  expect(u('m/s')).toEqual(['m/s', 1]);
  expect(u('kB/s')).toEqual(['B/s', 1e3]);
  expect(u('°/s/√Hz')).toEqual(['°/s·√Hz', 1]);
  expect(u('J/g·K')).toEqual(['J/K·kg', 1e3]);
  // (a one-letter symbol the book also uses as a name, or a word, is not a unit by itself)
  expect(Object.values(r.no)).toEqual([null, null, null, null, null]);

  const e = py(`import clases40 as c
print(json.dumps([c.escrito_en_texto(*x) for x in json.load(sys.stdin)]))`, [
    [1.65e9, 'V/s', 'Un flanco de 1,65 V/ns sobre 1 pF'],
    [1.65, 'V', 'Un flanco de 1,65 V/ns sobre 1 pF'],
    [10, 'ppm/°C', 'Con 10 ppm/°C sobre 5 V'],
    [1e-5, '/°C', 'Con 10 ppm/°C sobre 5 V'],
    [20, 'ppm', 'un reloj de 20 ppm'],
    [2e-5, '', 'un reloj de 20 ppm'],
    // (as the classes written before 4.1 count ppm: a dimensionless 20 and 10)
    [20, '', 'un reloj de 20 ppm'],
    [10, '', 'Con 10 ppm/°C sobre 5 V'],
    [0.001, 's', 'Con el osciloscopio a 1 ms/div'],
    [8760, '', '1 250 mA·h/8 760 h = 0,1427 mA'],
    [-169, '', 'ganancia −169 C·(1 + |A|)'],
    [3.6, 'C', 'una carga de 1 mA·h'],
  ]) as (string | null)[];
  expect(e).toEqual([
    '1,65 V/ns',
    null,
    '10 ppm/°C',
    '10 ppm/°C',
    '20 ppm',
    '20 ppm',
    '20 ppm',
    '10 ppm/°C',
    '1 ms/div',
    '8760',
    '−169',
    '1 mA·h',
  ]);

  // a small integer followed by ppm is a quantity, checked like «7 V»
  const n = py(`import clases40 as c
print(json.dumps([[x for x, _, _ in c.numeros_de(t)] for t in json.load(sys.stdin)]))`, ['un error de 10 ppm', 'unos 2 V/ns', 'en 3 pasos']) as string[][];
  expect(n).toEqual([['10'], ['2'], []]);
});

test('3: las unidades que el libro escribe tras un número y el emparejador no reconoce', () => {
  // the list of the report (app41-motor3): every token with a «/» or a «·» after a number in the generated book that
  // unidad_en_texto does not read is a formula or a name, not a unit (its symbols are listed here when they are)
  const r = py(`import clases40 as c, glob, os, re, collections
cnt = collections.Counter()
for f in sorted(glob.glob(os.path.join(c.LIBRO, 'partes', '*.json'))):
    t = c.texto_bloque({'bloques': json.load(open(f, encoding='utf-8')).get('bloques')})
    t = re.sub(r'(\\d)[\\u00a0\\u202f\\u2009 ](?=\\d{3}(?!\\d))', r'\\1', t)
    for m in re.finditer(r'(?<![\\w.,])\\d+(?:[.,]\\d+)?(?!\\d)[\\s\\u00a0\\u202f\\u2009]*([A-Za-zµμΩΩ°%√][^\\s,;:)\\]»?!"]*)', t):
        tok = m.group(1).rstrip('.')
        if re.fullmatch(r'[A-Za-zµμΩΩ°%√]+(?:[/·][A-Za-zµμΩΩ°%√]+)+[²³]?', tok) and c.unidad_en_texto(' ' + tok) is None:
            cnt[tok] += 1
print(json.dumps(sorted(cnt)))`) as string[];
  // what the matcher reads now (it did not before 4.1, or read it as its first unit): none of these is left
  for (const u of ['V/ns', 'ppm/°C', 'ppm/K', 'rad/s', 'Mbit/s', 'kbit/s', 'm/s', 'cm/ns', 'dB/década', 'Wh/kg', 'N·m', 'kg·m', 'kB/s', 'bytes/s', '°/s/√Hz']) expect(r, u).not.toContain(u);
});

test('4: un número suelto al principio de un rango toma la unidad del rango', () => {
  const r = py(`import clases40 as c
print(json.dumps([c.escrito_en_texto(*x) for x in json.load(sys.stdin)]))`, [
    [6.35e-8, 'F', 'la capacidad medida, 63,5 a 63,7 nF, con el Brymen'],
    [6.37e-8, 'F', 'la capacidad medida, 63,5 a 63,7 nF, con el Brymen'],
    [0.002, 'A', 'entre 2 y 3 mA'],
    [0.002, 'A', 'de 2–3 mA'],
    [0.55, 'V', 'de 0,55 a 0,70 V'],
    // (bare first: as in 4.0, «×1,5 a 100 °C» is 1.5 and «25 a 500 mA» is 25 for a dimensionless value)
    [1.5, '', 'es decir, ×1,5 a 100 °C de unión'],
    [25, '', 'unos 25 a 500 mA'],
    // (a range's unit never matches a value of another unit, nor the bare digits a prefixed range gives)
    [63.5, 'F', 'la capacidad medida, 63,5 a 63,7 nF'],
    [6.35e-8, 'V', 'la capacidad medida, 63,5 a 63,7 nF'],
  ]) as (string | null)[];
  expect(r).toEqual(['63,5 nF', '63,7 nF', '2 mA', '2 mA', '0,55 V', '1,5', '25', null, null]);
  // and the number rule: «2 a 3 mA» makes the 2 a quantity, checked
  const n = py(`import clases40 as c
print(json.dumps([[x for x, _, _ in c.numeros_de(t)] for t in json.load(sys.stdin)]))`, ['entre 2 y 3 mA', 'del paso 2 al 3', '2 o 3 veces']) as string[][];
  expect(n).toEqual([['2', '3'], [], ['3']]);
});
