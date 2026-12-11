"""4.0 master classes: the expression language of the guided derivations, for the compiler (contenido/clases40.py).

The same grammar, the same comparison keys of names, the same dimensions and the same random points (FNV-1a seed,
mulberry32) as web/src/lib/clases40/expresion.ts and simbolico.ts, so that what the compiler accepts is exactly what
the app accepts (tests/clases40-unidad.spec.ts runs shared cases through both). Own code, nothing passed to eval().

    sum   := par (('+' | '-') par)*
    par   := prod ('||' prod)*
    prod  := unary (('*' | '/' | implicit) unary)*
    unary := ('-' | '+') unary | power
    power := atom ('^' unary)?
    atom  := number | name | function '(' sum ')' | '(' sum ')'

AST nodes are tuples: ('num', v) ('var', key) ('pi',) ('neg', a) (op, a, b) with op in + - * / ^ par, ('fn', f, a).
"""
import math
import re

FUNCIONES = ('sqrt', 'exp', 'ln', 'log10', 'abs')
PUNTOS = 48
MINIMO_PUNTOS = 16
TOLERANCIA = 1e-7
GRANDE = 1e9
# the longest expression read and the deepest nesting (expresion.ts MAX_LONGITUD, MAX_PROFUNDIDAD)
MAX_LONGITUD = 300
MAX_PROFUNDIDAD = 40


class ErrorExpresion(Exception):
    def __init__(self, mensaje, pos=-1):
        super().__init__(mensaje)
        self.pos = pos


class ErrorDimension(Exception):
    pass


_SUB = {c: str(i) for i, c in enumerate('₀₁₂₃₄₅₆₇₈₉')}
_SUP = {'²': '2', '³': '3'}


def normalizar(s):
    return normalizar_con_mapa(s)[0]


def normalizar_con_mapa(s):
    """normalizar, and for each character of the result the index of the character of `s` it comes from."""
    partes = []
    origen = []

    def poner(x, i):
        partes.append(x)
        origen.extend([i] * len(x))
    for i, c in enumerate(s):
        if c in '\u2212\u2013':
            poner('-', i)
        elif c in '\u00b7\u00d7\u22c5\u2219':
            poner('*', i)
        elif c in '\u2016\u2225':
            poner('||', i)
        elif c == '[':
            poner('(', i)
        elif c == ']':
            poner(')', i)
        elif c in _SUB:
            prev = s[i - 1] if i > 0 else ''
            if not ((partes and partes[-1].endswith('_')) or prev in _SUB):
                poner('_', i)
            poner(_SUB[c], i)
        elif c in _SUP:
            poner('^' + _SUP[c], i)
        elif c in '\u00a0\u2009\u202f':
            poner(' ', i)
        else:
            poner(c, i)
    return ''.join(partes), origen


def clave_nombre(n):
    return re.sub(r'[_{}]', '', normalizar(n))


def _es_letra(c):
    return bool(c) and bool(re.match(r'[A-Za-zÀ-ÖØ-öø-ÿα-ωΑ-Ω]', c))


def _es_cifra(c):
    return bool(c) and '0' <= c <= '9'


def _tokens(s):
    out = []
    i = 0
    n = len(s)
    at = lambda k: s[k] if 0 <= k < n else ''
    while i < n:
        c = s[i]
        if c in ' \t\n':
            i += 1
            continue
        if _es_cifra(c) or (c == '.' and _es_cifra(at(i + 1))):
            ini = i
            while _es_cifra(at(i)):
                i += 1
            if at(i) in ('.', ',') and at(i) and _es_cifra(at(i + 1)) and (at(i) == '.' or i > ini):
                i += 1
                while _es_cifra(at(i)):
                    i += 1
            if at(i) in ('e', 'E') and at(i) and (_es_cifra(at(i + 1)) or (at(i + 1) in ('-', '+') and at(i + 1) and _es_cifra(at(i + 2)))):
                i += 2
                while _es_cifra(at(i)):
                    i += 1
            txt = s[ini:i]
            v = float(txt.replace(',', '.'))
            if not math.isfinite(v):
                raise ErrorExpresion('El número «%s» no se entiende.' % txt, ini)
            out.append(('num', v, ini))
            continue
        if _es_letra(c):
            ini = i
            nombre = ''
            while i < n:
                d = s[i]
                if _es_letra(d) or _es_cifra(d):
                    nombre += d
                    i += 1
                elif d == '_':
                    nombre += d
                    i += 1
                    if at(i) == '{':
                        f = s.find('}', i)
                        if f < 0:
                            raise ErrorExpresion('Falta cerrar la llave «}» del subíndice.', i)
                        nombre += s[i:f + 1]
                        i = f + 1
                else:
                    break
            out.append(('nom', nombre, ini))
            continue
        if c == '|':
            if at(i + 1) != '|':
                raise ErrorExpresion('Para «en paralelo» escriba dos barras: ||.', i)
            out.append(('op', '||', i))
            i += 2
            continue
        if c in '+-*/^()':
            out.append(('op', c, i))
            i += 1
            continue
        if c == '=':
            raise ErrorExpresion('Escriba solo el lado derecho (sin «=»).', i)
        raise ErrorExpresion('No se entiende el signo «%s».' % c, i)
    return out


def analizar(entrada):
    """Parses an expression (expresion.ts analizar): the same limits, the same messages, positions in the text as written."""
    if len(entrada) > MAX_LONGITUD:
        raise ErrorExpresion('La expresión es demasiado larga: escriba como mucho %d signos.' % MAX_LONGITUD, MAX_LONGITUD)
    texto, origen = normalizar_con_mapa(entrada)
    try:
        return _analizar_texto(texto)
    except RecursionError:
        raise ErrorExpresion('La expresión es demasiado complicada para leerla: simplifíquela.', -1) from None
    except ErrorExpresion as e:
        if e.pos >= 0:
            e.pos = origen[e.pos] if e.pos < len(origen) else len(entrada)
        raise


def _analizar_texto(s):
    tk = _tokens(s)
    if not tk:
        raise ErrorExpresion('Escriba una expresión.', 0)
    pos = [0]
    prof = [0]

    def entrar(p):
        prof[0] += 1
        if prof[0] > MAX_PROFUNDIDAD:
            raise ErrorExpresion('Hay demasiados paréntesis, signos o potencias unos dentro de otros (más de %d).' % MAX_PROFUNDIDAD, p)

    def salir():
        prof[0] -= 1

    def ver():
        return tk[pos[0]] if pos[0] < len(tk) else None

    def es_op(t, o):
        return t is not None and t[0] == 'op' and t[1] == o

    def fin():
        return tk[-1][2] + 1

    def suma():
        a = par()
        while True:
            t = ver()
            if es_op(t, '+') or es_op(t, '-'):
                pos[0] += 1
                a = (t[1], a, par())
            else:
                return a

    def par():
        a = prod()
        while es_op(ver(), '||'):
            pos[0] += 1
            a = ('par', a, prod())
        return a

    def empieza(t):
        return t is not None and (t[0] in ('num', 'nom') or es_op(t, '('))

    def prod():
        a = unario()
        while True:
            t = ver()
            if es_op(t, '*') or es_op(t, '/'):
                pos[0] += 1
                a = (t[1], a, unario())
            elif empieza(t):
                previo = tk[pos[0] - 1] if pos[0] > 0 else None
                if t[0] == 'num' and previo is not None and previo[0] in ('num', 'nom'):
                    raise ErrorExpresion('Falta un signo entre dos números (o entre un nombre y un número).', t[2])
                a = ('*', a, potencia())
            else:
                return a

    def unario():
        t = ver()
        if es_op(t, '-') or es_op(t, '+'):
            pos[0] += 1
            entrar(t[2])
            a = unario()
            salir()
            return ('neg', a) if t[1] == '-' else a
        return potencia()

    def potencia():
        a = atomo()
        t = ver()
        if es_op(t, '^'):
            pos[0] += 1
            entrar(t[2])
            b = unario()
            salir()
            return ('^', a, b)
        return a

    def cerrar():
        if not es_op(ver(), ')'):
            t = ver()
            raise ErrorExpresion('Falta cerrar un paréntesis.', t[2] if t else fin())
        pos[0] += 1

    def atomo():
        t = ver()
        if t is None:
            raise ErrorExpresion('La expresión acaba antes de tiempo: falta algo detrás del último signo.', fin())
        if t[0] == 'num':
            pos[0] += 1
            return ('num', t[1])
        if t[0] == 'nom':
            pos[0] += 1
            n = t[1]
            if n == 'log':
                raise ErrorExpresion('«log» es ambiguo: escriba ln (neperiano) o log10 (decimal).', t[2])
            if n in FUNCIONES:
                if not es_op(ver(), '('):
                    raise ErrorExpresion('Detrás de %s va su argumento entre paréntesis: %s(…).' % (n, n), t[2] + len(n))
                pos[0] += 1
                entrar(t[2])
                a = suma()
                cerrar()
                salir()
                return ('fn', n, a)
            if n in ('pi', 'π'):
                return ('pi',)
            return ('var', clave_nombre(n))
        if es_op(t, '('):
            pos[0] += 1
            if es_op(ver(), ')'):
                raise ErrorExpresion('Hay un paréntesis vacío.', ver()[2])
            entrar(t[2])
            a = suma()
            cerrar()
            salir()
            return a
        if es_op(t, ')'):
            raise ErrorExpresion('Sobra un paréntesis de cierre.', t[2])
        raise ErrorExpresion('Falta algo antes de «%s».' % t[1], t[2])

    n = suma()
    if pos[0] < len(tk):
        t = tk[pos[0]]
        raise ErrorExpresion('Sobra un paréntesis de cierre.' if es_op(t, ')') else 'Sobra algo al final de la expresión.', t[2])
    return n


def quitar_izquierda(entrada, pide):
    k = entrada.find('=')
    if k < 0:
        return entrada
    izq = entrada[:k].strip()
    if not izq or (pide and clave_nombre(izq) == clave_nombre(pide)):
        return entrada[k + 1:]
    return entrada


def variables_de(n, out=None):
    out = set() if out is None else out
    t = n[0]
    if t == 'var':
        out.add(n[1])
    elif t in ('neg',):
        variables_de(n[1], out)
    elif t == 'fn':
        variables_de(n[2], out)
    elif t in ('num', 'pi'):
        pass
    else:
        variables_de(n[1], out)
        variables_de(n[2], out)
    return out


def paralelo(a, b):
    if a == 0 or b == 0:
        return 0.0
    try:
        return a * b / (a + b)
    except ZeroDivisionError:
        return math.copysign(math.inf, a * b) if a * b else math.nan


def _div(a, b):
    if b == 0:
        if a == 0 or math.isnan(a):
            return math.nan
        return math.copysign(math.inf, a) * (math.copysign(1, b))
    return a / b


def _pow(a, b):
    try:
        r = math.pow(a, b)
    except (ValueError, OverflowError):
        if isinstance(a, float) and a < 0 and not float(b).is_integer():
            return math.nan
        return math.inf
    return r


def _f(f, x):
    try:
        if f == 'sqrt':
            return math.sqrt(x) if x >= 0 else math.nan
        if f == 'exp':
            try:
                return math.exp(x)
            except OverflowError:
                return math.inf
        if f == 'ln':
            return math.log(x) if x > 0 else (-math.inf if x == 0 else math.nan)
        if f == 'log10':
            return math.log10(x) if x > 0 else (-math.inf if x == 0 else math.nan)
        if f == 'abs':
            return abs(x)
    except (ValueError, OverflowError):
        return math.nan
    return math.nan


def evaluar(n, e):
    t = n[0]
    if t == 'num':
        return n[1]
    if t == 'pi':
        return math.pi
    if t == 'var':
        return e.get(n[1], math.nan)
    if t == 'neg':
        return -evaluar(n[1], e)
    if t == 'fn':
        return _f(n[1], evaluar(n[2], e))
    a = evaluar(n[1], e)
    b = evaluar(n[2], e)
    if t == '+':
        return a + b
    if t == '-':
        return a - b
    if t == '*':
        return a * b
    if t == '/':
        return _div(a, b)
    if t == '^':
        return _pow(a, b)
    if t == 'par':
        return paralelo(a, b)
    raise ValueError(t)


# ------------------------------------------------------------------ dimensions (kg, m, s, A, K)

Z = (0, 0, 0, 0, 0)
UNIDADES = {
    '': Z, '1': Z, '%': Z, 'rad': Z, '°': Z, 'dB': Z,
    'V': (1, 2, -3, -1, 0), 'A': (0, 0, 0, 1, 0), 'Ω': (1, 2, -3, -2, 0), 'S': (-1, -2, 3, 2, 0),
    'F': (-1, -2, 4, 2, 0), 'H': (1, 2, -2, -2, 0), 's': (0, 0, 1, 0, 0), 'Hz': (0, 0, -1, 0, 0),
    'W': (1, 2, -3, 0, 0), 'C': (0, 0, 1, 1, 0), 'J': (1, 2, -2, 0, 0), 'K': (0, 0, 0, 0, 1),
    'm': (0, 1, 0, 0, 0), 'kg': (1, 0, 0, 0, 0),
}


def _sumar(a, b, k=1):
    return tuple(x + k * y for x, y in zip(a, b))


def _escalar(a, k):
    return tuple(x * k for x in a)


def misma(a, b):
    return all(abs(x - y) < 1e-9 for x, y in zip(a, b))


def dimension_de_unidad(u):
    s = re.sub(r'\s+', '', u or '').replace('*', '·').replace('×', '·').replace('Ohm', 'Ω').replace('ohm', 'Ω')
    if s in UNIDADES:
        return UNIDADES[s]
    d = Z
    signo = 1
    i = 0
    while i < len(s):
        if s[i] == '/':
            signo = -1
            i += 1
            continue
        if s[i] == '·':
            i += 1
            continue
        m = re.match(r'([A-Za-zΩ°%]+|1)(\^(-?\d+(?:\.\d+)?))?', s[i:])
        if not m:
            return None
        base = UNIDADES.get(m.group(1))
        if base is None:
            return None
        d = _sumar(d, base, signo * (float(m.group(3)) if m.group(3) else 1))
        i += len(m.group(0))
    return d


def texto_dimension(d):
    if misma(d, Z):
        return 'adimensional'
    for u in ('V', 'A', 'Ω', 'S', 'F', 'H', 's', 'Hz', 'W', 'C', 'J', 'K', 'm'):
        if misma(d, UNIDADES[u]):
            return u
    return '·'.join('%s^%g' % (b, x) for b, x in zip(('kg', 'm', 's', 'A', 'K'), d) if abs(x) > 1e-9)


def dimension_de(n, dims):
    t = n[0]
    if t in ('num', 'pi'):
        return Z
    if t == 'var':
        if n[1] not in dims:
            raise ErrorDimension('No se sabe la unidad de %s.' % n[1])
        return dims[n[1]]
    if t == 'neg':
        return dimension_de(n[1], dims)
    if t == 'fn':
        a = dimension_de(n[2], dims)
        if n[1] == 'sqrt':
            return _escalar(a, 0.5)
        if n[1] == 'abs':
            return a
        if not misma(a, Z):
            raise ErrorDimension('Lo que va dentro de %s no puede tener unidades (tiene %s).' % (n[1], texto_dimension(a)))
        return Z
    a = dimension_de(n[1], dims)
    b = dimension_de(n[2], dims)
    if t in ('+', '-', 'par'):
        if not misma(a, b):
            que = {'par': 'pone en paralelo', '+': 'suma', '-': 'resta'}[t]
            raise ErrorDimension('No cuadran las unidades: %s %s con %s.' % (que, texto_dimension(a), texto_dimension(b)))
        return a
    if t == '*':
        return _sumar(a, b)
    if t == '/':
        return _sumar(a, b, -1)
    if t == '^':
        if not misma(b, Z):
            raise ErrorDimension('Un exponente no puede tener unidades.')
        if misma(a, Z):
            return a
        if variables_de(n[2]):
            raise ErrorDimension('Algo con unidades solo se eleva a un número fijo.')
        return _escalar(a, evaluar(n[2], {}))
    raise ValueError(t)


# ------------------------------------------------------------------ points and comparison

def _imul(a, b):
    return ((a & 0xFFFFFFFF) * (b & 0xFFFFFFFF)) & 0xFFFFFFFF


def azar(semilla):
    """The same generator as simbolico.ts azar: FNV-1a over UTF-16 code units, then mulberry32."""
    h = 2166136261
    datos = semilla.encode('utf-16-le')
    for k in range(0, len(datos), 2):
        h ^= datos[k] | (datos[k + 1] << 8)
        h = _imul(h, 16777619)
    estado = [h & 0xFFFFFFFF]

    def sig():
        estado[0] = (estado[0] + 0x6D2B79F5) & 0xFFFFFFFF
        t = estado[0]
        t = _imul(t ^ (t >> 15), t | 1)
        t ^= (t + _imul(t ^ (t >> 7), t | 61)) & 0xFFFFFFFF
        t &= 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296
    return sig


def tabla_nombres(variables):
    m = {}
    for n, d in variables.items():
        m[clave_nombre(n)] = n
        for a in d.get('alias') or []:
            m[clave_nombre(a)] = n
    return m


def _resolver(n, tabla, desconocidos):
    t = n[0]
    if t == 'var':
        if n[1] not in tabla:
            desconocidos.append(n[1])
            return n
        return ('var', tabla[n[1]])
    if t in ('num', 'pi'):
        return n
    if t == 'neg':
        return ('neg', _resolver(n[1], tabla, desconocidos))
    if t == 'fn':
        return ('fn', n[1], _resolver(n[2], tabla, desconocidos))
    return (t, _resolver(n[1], tabla, desconocidos), _resolver(n[2], tabla, desconocidos))


def leer(entrada, variables, pide=None):
    crudo = analizar(quitar_izquierda(entrada, pide))
    desconocidos = []
    nodo = _resolver(crudo, tabla_nombres(variables), desconocidos)
    if desconocidos:
        raise ErrorExpresion('No conozco «%s»: use %s.' % (desconocidos[0], ', '.join(variables)))
    return nodo


def dimensiones(variables):
    r = {}
    for n, d in variables.items():
        x = dimension_de_unidad(d.get('unidad', ''))
        if x is None:
            raise ValueError('unidad desconocida «%s» de %s' % (d.get('unidad'), n))
        r[n] = x
    return r


def orden_relaciones(rel, variables):
    """The relations in an order where each uses only variables drawn or computed before it (simbolico.ts
    ordenRelaciones): a list of (variable, node). Raises ValueError (in Spanish) on an unknown variable, an expression
    that cannot be read or a cycle."""
    nodos = {}
    for v, e in (rel or {}).items():
        if v not in variables:
            raise ValueError('relaciones: «%s» no está en variables' % v)
        try:
            nodos[v] = leer(str(e), variables)
        except ErrorExpresion as x:
            raise ValueError('relaciones: «%s = %s»: %s' % (v, e, x)) from None
    out = []
    hechos = set()
    pendientes = sorted(nodos)
    while pendientes:
        listos = [v for v in pendientes if all(u not in nodos or u in hechos for u in variables_de(nodos[v]))]
        if not listos:
            raise ValueError('relaciones: hay un ciclo entre %s' % ', '.join(pendientes))
        for v in listos:
            out.append((v, nodos[v]))
            hechos.add(v)
        pendientes = [v for v in pendientes if v not in hechos]
    return out


def dominio_estrecho(d):
    """simbolico.ts dominioEstrecho: narrower than a factor 2 (log scale) or a tenth of its size (linear)."""
    lo, hi = float(d['min']), float(d['max'])
    if d.get('escala') == 'log':
        return not (lo > 0 and hi / lo >= 2 - 1e-12)
    return not (hi - lo >= 0.1 * max(abs(lo), abs(hi)) - 1e-15)


def puntos(variables, semilla, limite=None, n=PUNTOS, relaciones=()):
    limite = limite or {}
    u = azar(semilla)
    out = []
    nombres = sorted(variables)
    for _ in range(n):
        e = {}
        for v in nombres:
            d = variables[v]
            x = u()
            lo, hi = float(d['min']), float(d['max'])
            if limite.get(v) == 'infinito':
                e[v] = max(abs(hi), abs(lo), 1) * GRANDE * (1 + x)
            elif limite.get(v) == 'cero':
                e[v] = min(abs(lo) or 1, abs(hi) or 1) / GRANDE * (1 + x)
            elif d.get('escala') == 'log':
                e[v] = math.exp(math.log(lo) + x * (math.log(hi) - math.log(lo)))
            else:
                e[v] = lo + x * (hi - lo)
        # (a bound variable: computed, after every drawn one, in the relations' order)
        for v, nodo in relaciones:
            e[v] = evaluar(nodo, e)
        out.append(e)
    return out


def _finito(x):
    return isinstance(x, float) and math.isfinite(x) or isinstance(x, int)


def comparar(a, ref, pts, tol=TOLERANCIA):
    """(equivalent, valid points)."""
    vr = [evaluar(ref, p) for p in pts]
    fin = sorted(abs(x) for x in vr if _finito(x))
    escala = fin[len(fin) // 2] if fin else 1.0
    validos = 0
    for p, r in zip(pts, vr):
        if not _finito(r):
            continue
        validos += 1
        x = evaluar(a, p)
        lim = tol * max(abs(r), abs(x) if _finito(x) else 0, escala * 1e-6, 1e-300)
        if not _finito(x) or abs(x - r) > lim:
            return False, validos
    return validos >= MINIMO_PUNTOS, validos


def _num_js(x):
    """A number as JavaScript's String() writes it (the messages are the same in both checkers)."""
    return str(int(x)) if float(x).is_integer() and abs(x) < 1e21 else repr(float(x))


def variable_pedida(paso, variables):
    """The declared name of the variable a step asks for (its `pide`, aliases resolved), or None (simbolico.ts
    variablePedida)."""
    if not paso.get('pide'):
        return None
    return tabla_nombres(variables).get(clave_nombre(str(paso['pide'])))


def variables_efectivas(usa, orden):
    """The variables an expression depends on once each bound variable is replaced by its relation."""
    rel = dict(orden)
    out, pila, vistos = set(), list(usa), set()
    while pila:
        v = pila.pop()
        if v in vistos:
            continue
        vistos.add(v)
        if v in rel:
            pila.extend(variables_de(rel[v]))
        else:
            out.add(v)
    return out


def dentro_dominio(x, d):
    lo, hi = float(d['min']), float(d['max'])
    h = 1e-9 * max(abs(lo), abs(hi))
    return lo - h <= x <= hi + h


def _num4(x):
    """Number(x.toPrecision(4)) as JavaScript writes it."""
    return _num_js(float('%.4g' % x))


def revisar_paso(paso, variables):
    """The compiler's checks of one step of a derivation (simbolico.ts revisarPaso): a list of error messages."""
    out = []
    try:
        dims = dimensiones(variables)
    except ValueError as e:
        return [str(e)]
    for n, d in variables.items():
        # (numbers only: a text such as «1e-16» is not converted here, as simbolico.ts does not; the compiler converts
        # the class file's own before publishing it — app40e, arreglo 1)
        if not all(isinstance(d.get(k), (int, float)) and not isinstance(d.get(k), bool) and math.isfinite(d[k]) for k in ('min', 'max')):
            out.append('%s: faltan min y max numéricos' % n)
            continue
        lo, hi = float(d['min']), float(d['max'])
        if not hi > lo:
            out.append('%s: max debe ser mayor que min' % n)
        elif d.get('escala') == 'log' and not lo > 0:
            out.append('%s: escala log pide min > 0' % n)
        elif dominio_estrecho(d):
            out.append('%s: el dominio de %s a %s es demasiado estrecho para distinguir expresiones (pida al menos un factor 2 '
                       'entre max y min con escala log, o una anchura del 10 %%)' % (n, _num_js(lo), _num_js(hi)))
    # (app40g, point 5: every domain is said, then the check stops — points drawn from a wrong domain would only add
    # errors that are not the file's; simbolico.ts revisarPaso stops at the same place, so both give the same list)
    if out:
        return out
    orden = []
    try:
        orden = orden_relaciones(paso.get('relaciones'), variables)
    except ValueError as e:
        out.append(str(e))
    for v, nodo in orden:
        try:
            de = dimension_de(nodo, dims)
            if not misma(dims[v], de):
                out.append('relaciones: «%s = %s» da %s y %s es %s' % (v, paso['relaciones'][v], texto_dimension(de), v, texto_dimension(dims[v])))
        except ErrorDimension as e:
            out.append('relaciones: «%s = %s»: %s' % (v, paso['relaciones'][v], e))
        if (paso.get('limite') or {}).get(v):
            out.append('relaciones: %s está ligada y no puede llevar limite' % v)
    # (second review of 4.0) a relation must not give the step's answer away
    pedida = variable_pedida(paso, variables)
    if pedida and pedida in (paso.get('relaciones') or {}):
        out.append('relaciones: «%s = %s» liga lo que este paso pide (%s): escribir solo %s se daría por bueno. Quite esa '
                   'relación de este paso (póngala en los pasos que la usan)' % (pedida, paso['relaciones'][pedida], pedida, pedida))

    def lee(s, que):
        try:
            return leer(s, variables)
        except ErrorExpresion as e:
            out.append('%s «%s»: %s' % (que, s, e))
            return None
    esperada = lee(paso['esperada'], 'esperada')
    if esperada is None:
        return out
    dim_e = None
    try:
        dim_e = dimension_de(esperada, dims)
    except ErrorDimension as e:
        out.append('esperada: %s' % e)
    if dim_e is not None and paso.get('unidad') is not None:
        du = dimension_de_unidad(paso['unidad'])
        if du is None:
            out.append('unidad desconocida «%s»' % paso['unidad'])
        elif not misma(du, dim_e):
            out.append('la esperada da %s, no %s' % (texto_dimension(dim_e), paso['unidad']))
    pts = puntos(variables, paso['id'], paso.get('limite') or {}, PUNTOS, orden)
    limitadas = set(paso.get('limite') or {})
    for v, nodo in orden:
        finitos = sum(1 for p in pts if _finito(p[v]))
        if finitos < MINIMO_PUNTOS:
            out.append('relaciones: %s solo es finita en %d de %d puntos: revise la relación y los dominios' % (v, finitos, PUNTOS))
        # a bound variable takes values inside its own declared domain, unless it depends on a variable at a limit
        if variables_efectivas(variables_de(nodo), orden) & limitadas:
            continue
        d = variables[v]
        fuera = next((p for p in pts if _finito(p[v]) and not dentro_dominio(p[v], d)), None)
        if fuera is not None:
            out.append('relaciones: «%s = %s» da %s = %s, fuera de su dominio (%s a %s): ajuste la relación o el dominio de %s' % (
                v, paso['relaciones'][v], v, _num4(fuera[v]), _num_js(d['min']), _num_js(d['max']), v))
    _, validos = comparar(esperada, esperada, pts)
    if validos < MINIMO_PUNTOS:
        out.append('la esperada solo es finita en %d de %d puntos: revise los dominios' % (validos, PUNTOS))
    for v, _ in orden:
        if comparar(('var', v), esperada, pts)[0]:
            out.append('la esperada equivale a %s, que una relación liga: escribir solo %s se daría por bueno (quite la relación de %s de este paso)' % (v, v, v))
    for q in paso.get('equivalentes') or []:
        n = lee(q, 'equivalente')
        if n is None:
            continue
        if not comparar(n, esperada, pts)[0]:
            out.append('la equivalente «%s» no es equivalente a la esperada' % q)
        try:
            if dim_e is not None and not misma(dimension_de(n, dims), dim_e):
                out.append('la equivalente «%s» tiene otra dimensión' % q)
        except ErrorDimension as e:
            out.append('equivalente «%s»: %s' % (q, e))
    tipicos = []
    for t in paso.get('errores') or []:
        n = lee(t.get('expr', ''), 'error típico')
        if n is None:
            continue
        if comparar(n, esperada, pts)[0]:
            out.append('el error típico «%s» es equivalente a la esperada: se daría por bueno' % t['expr'])
        for k, o in enumerate(tipicos):
            if comparar(n, o, pts)[0]:
                out.append('el error típico «%s» es el mismo que el %d.º' % (t['expr'], k + 1))
        tipicos.append(n)
        # (app40e, arreglo 4) the app checks the units BEFORE the typical forms (§3.4: point 2, then point 4): a typical
        # form of another dimension, or whose units do not add up, would always be answered «dimension» and its
        # explanation never shown — the file is refused, as simbolico.ts revisarPaso refuses it
        try:
            dt = dimension_de(n, dims)
            if dim_e is not None and not misma(dt, dim_e):
                out.append('el error típico «%s» da %s y la esperada %s: la app lo contesta antes por las unidades y nunca enseñaría '
                           'su explicación (quítelo: la comprobación de unidades ya lo explica)' % (t['expr'], texto_dimension(dt), texto_dimension(dim_e)))
        except ErrorDimension as e:
            out.append('el error típico «%s» no cuadra en unidades (%s): la app lo contesta antes por las unidades y nunca enseñaría '
                       'su explicación (quítelo: la comprobación de unidades ya lo explica)' % (t['expr'], e))
        if not (t.get('explicacion') or '').strip():
            out.append('el error típico «%s» no tiene explicación' % t['expr'])
    for v in (paso.get('limite') or {}):
        if v not in variables:
            out.append('limite: %s no está en variables' % v)
    return out


def equivalentes_txt(a, b, variables, semilla):
    """Whether two expressions (text) are equivalent for these variables (used by the shared-case tests)."""
    pts = puntos(variables, semilla)
    return comparar(leer(a, variables), leer(b, variables), pts)[0]
