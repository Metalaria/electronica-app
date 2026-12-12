"""4.0 master classes: the owner's real component inventory (ENCARGO_40, 10-dic-2026) for the compiler.

The same seed as web/src/lib/clases40/widgets/inventario.ts SEMILLA (tests/clases40-revision.spec.ts checks that the
two agree): a model value with `origen: inventario`, a `fijar` of such a value and a design's `inicio` must be a part
the owner has. Resistors are listed by value (none above 1 MOhm); the electrolytics are a range, 1 uF to 1000 uF at
25 V and 50 V, whose values in between were not listed, so only the E6 values inside it are taken (the series the
design cards offer as «compruébelo»).

The other kinds of inventario.ts are here too, so that `origen: inventario` can name them with `pieza` (and, for the
parts named by a part number, `referencia`): potentiometers by value and law, ceramic capacitors by value, diodes,
transistors, integrated circuits, push-buttons and switches. The owner has given the diodes and transistors; the
potentiometers, push-buttons, switches and ICs he may give later: their tables stay EMPTY until he does (nothing is
invented here), and a class that names one is refused until then. The book's appendix M adds the parts it measures on
the author's bench (app40e): the 1 kΩ resistor, the ceramic marked 104 and the red LED.

4.1 (ENCARGO_41 point 8; the owner's note of 11-dic-2026): the electrolytic of 2,2 µF (marked 2.2 uF 50 V) by its value,
as inventario.ts SEMILLA `c-electrolitico-2u2`; the other parts that note names were already here. And the owner's
answer of 11-dic-2026 (late): the NE555, the LM358 and the logic-level MOSFET IRLZ44N, without quantities.
"""
import math

RESISTENCIAS = (10, 100, 220, 330, 1000, 2000, 5100, 10000, 100000, 1000000)
ELECTROLITICOS = {'desde': 1e-6, 'hasta': 1e-3, 'tensiones': (25, 50)}
# (4.1) electrolytics the owner listed by their value (farads), besides the range: the 2,2 µF of 11-dic-2026
ELECTROLITICOS_SUELTOS = (2.2e-6,)
# (value in ohms, law 'lin' or 'log'): none given yet
POTENCIOMETROS = ()
# values in farads: the one the book's appendix M measures, «un cerámico marcado 104» (100 nF)
CERAMICOS = (1e-7,)
# parts named by their reference (inventario.ts SEMILLA)
DIODOS = ('1N4148', '1N4007', '1N5408', '6A6', 'LED rojo')
# (4.1: the owner's answer of 11-dic-2026: the logic-level MOSFET IRLZ44N, kept with the transistors as inventario.ts does)
TRANSISTORES = ('BC547B', 'BC557B', 'BC337', 'BC327', 'BC517', 'BC516', 'BD139', 'BD140', 'IRLZ44N')
# (4.1: the owner's answer of 11-dic-2026)
INTEGRADOS = ('NE555', 'LM358')
PULSADORES = ()
INTERRUPTORES = ()
POR_REFERENCIA = {'diodo': DIODOS, 'transistor': TRANSISTORES, 'integrado': INTEGRADOS, 'pulsador': PULSADORES, 'interruptor': INTERRUPTORES}
# what `pieza` may say for a value with a unit, and the unit it goes with
PIEZAS_CON_VALOR = {'resistencia': 'Ω', 'potenciometro': 'Ω', 'condensador': 'F', 'ceramico': 'F', 'electrolitico': 'F'}
PIEZAS = tuple(PIEZAS_CON_VALOR) + tuple(POR_REFERENCIA)
# (app40g, point 7) How many of each part the owner has, keyed by (unit, value in SI), as inventario.ts SEMILLA
# `cantidad`: none is noted (the owner listed values, not counts, and the book does not say how many there are), so the
# map is empty and every count is «sin anotar». A design's `inicio` is checked against it as the app checks a design
# (diseno.ts: the parts of ALL the positions counted together); a test checks that it agrees with the seed.
CANTIDADES = {}
E6 = (1.0, 1.5, 2.2, 3.3, 4.7, 6.8)
# (the decades of inventario.ts DECADA: what a design card offers inside the electrolytics' range)
DECADAS = {
    'E6': E6,
    'E12': (1.0, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2),
    'E24': (1.0, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2.0, 2.2, 2.4, 2.7, 3.0, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1),
}


def _igual(a, b):
    return abs(a - b) <= 1e-9 * max(abs(a), abs(b))


def condensadores(serie='E6'):
    """The values of a series (E6 by default) inside the electrolytics' range (SI); [] for a series without a table."""
    out = []
    for e in range(-7, -2):
        for m in DECADAS.get(serie, ()):
            v = float('%.3g' % (m * 10 ** e))
            if ELECTROLITICOS['desde'] * (1 - 1e-9) <= v <= ELECTROLITICOS['hasta'] * (1 + 1e-9):
                out.append(v)
    return sorted(set(out))


def texto_valor(v, unidad):
    """«5,1 kΩ», «100 µF» (as inventario.ts textoValor writes them)."""
    for k, p in ((1e6, 'M'), (1e3, 'k'), (1, ''), (1e-3, 'm'), (1e-6, 'µ'), (1e-9, 'n'), (1e-12, 'p')):
        if abs(v) >= k * 0.9995:
            break
    x = float('%.4g' % (v / k))
    s = ('%d' % x) if x == int(x) else ('%s' % x)
    return '%s %s%s' % (s.replace('.', ','), p, unidad)


def _lista_valores(vs, unidad):
    return ', '.join(texto_valor(v, unidad) for v in vs) or 'ninguno anotado todavía'


def en_inventario(valor, unidad, pieza=None, referencia=None, ley=None):
    """None when `valor` (SI) is a part of the owner's inventory; otherwise why not (in Spanish).

    `pieza` narrows the kind: resistencia (the default for Ω), potenciometro (Ω, with `ley` lin/log if given),
    condensador (the default for F: electrolytics E6 and ceramics), electrolitico, ceramico; or a part named by its
    `referencia` (diodo, transistor, integrado, pulsador, interruptor), whose value is not a part's value (a switch's
    state, a parameter the book gives) and is not checked here."""
    if pieza is not None and pieza not in PIEZAS:
        return 'pieza es una de: %s' % ', '.join(PIEZAS)
    if pieza in POR_REFERENCIA:
        refs = POR_REFERENCIA[pieza]
        if not referencia:
            return 'una pieza «%s» se nombra por su referencia (referencia: «%s»)' % (pieza, refs[0] if refs else 'NE555')
        if not any(str(referencia).strip().lower() == r.lower() for r in refs):
            return 'el inventario del dueño no tiene «%s» (%s: %s)' % (referencia, pieza, ', '.join(refs) or 'ninguno anotado todavía')
        return None
    if not isinstance(valor, (int, float)) or isinstance(valor, bool) or not math.isfinite(valor):
        return 'no es un número'
    if pieza is not None and PIEZAS_CON_VALOR[pieza] != unidad:
        return 'una pieza «%s» va en %s, no en %s' % (pieza, PIEZAS_CON_VALOR[pieza], unidad or '(sin unidad)')
    if unidad == 'Ω':
        if pieza == 'potenciometro':
            pots = [(v, l) for v, l in POTENCIOMETROS if _igual(valor, v) and (ley is None or l == ley)]
            if pots:
                return None
            return 'el inventario del dueño no tiene un potenciómetro de %s%s (tiene: %s)' % (
                texto_valor(valor, 'Ω'), ' ' + {'lin': 'lineal', 'log': 'logarítmico'}.get(ley, ley) if ley else '',
                ', '.join('%s %s' % (texto_valor(v, 'Ω'), l) for v, l in POTENCIOMETROS) or 'ninguno anotado todavía')
        if any(_igual(valor, r) for r in RESISTENCIAS):
            return None
        return 'el inventario del dueño no tiene una resistencia de %s (tiene %s)' % (
            texto_valor(valor, 'Ω'), ', '.join(texto_valor(r, 'Ω') for r in RESISTENCIAS))
    if unidad == 'F':
        electro = pieza in (None, 'condensador', 'electrolitico') and any(_igual(valor, c) for c in condensadores() + list(ELECTROLITICOS_SUELTOS))
        ceram = pieza in (None, 'condensador', 'ceramico') and any(_igual(valor, c) for c in CERAMICOS)
        if electro or ceram:
            return None
        if pieza == 'ceramico':
            return 'el inventario del dueño no tiene un cerámico de %s (tiene: %s)' % (texto_valor(valor, 'F'), _lista_valores(CERAMICOS, 'F'))
        return 'el inventario del dueño no tiene un condensador de %s (electrolíticos de 1 µF a 1000 µF, los valores E6; cerámicos: %s)' % (
            texto_valor(valor, 'F'), _lista_valores(CERAMICOS, 'F'))
    return ('origen: inventario vale para resistencias y potenciómetros (Ω), condensadores (F) y, con pieza y referencia, '
            'para diodos, transistores, integrados, pulsadores e interruptores; si no, cite el libro (libro: [...])')


def piezas_semilla(tipo, serie=None):
    """How many parts of the seed a design position of this kind may take (resistors by value; capacitors: the values
    of the position's series inside the electrolytics' range, none without a series)."""
    if tipo == 'resistencia':
        return len(RESISTENCIAS)
    # (the ceramics and the electrolytics listed by value have a value: the search offers them to any capacitor position,
    # as inventario.ts disponibles, one entry per value)
    con_valor = list(CERAMICOS) + list(ELECTROLITICOS_SUELTOS)
    serie_v = condensadores(serie) if serie else []
    return len(serie_v) + len([c for c in con_valor if not any(_igual(c, x) for x in serie_v)])


def cantidad_de(valor, unidad):
    """How many parts of `valor` (SI, in `unidad`: Ω or F) the owner has; None when the count is not noted."""
    for (u, v), n in CANTIDADES.items():
        if u == unidad and _igual(valor, v):
            return n
    return None


def cantidades_excedidas(usadas):
    """`usadas`: [(valor, unidad), …], every part a design takes (a part used twice is listed twice). The ones whose
    noted count is smaller than what is used, as Spanish sentences."""
    cuenta = []
    for v, u in usadas:
        for x in cuenta:
            if x[1] == u and _igual(x[0], v):
                x[2] += 1
                break
        else:
            cuenta.append([v, u, 1])
    out = []
    for v, u, n in cuenta:
        tiene = cantidad_de(v, u)
        if tiene is not None and n > tiene:
            out.append('usa %d %s de %s y el inventario del dueño tiene %d' % (n, 'piezas' if n != 1 else 'pieza', texto_valor(v, u), tiene))
    return out
