#!/usr/bin/env python3
"""4.0 master classes: the compiler of contenido/clases40/ (CONTRATO_CLASES.md, README «Clases magistrales (4.0)»).

    python3 contenido/clases40.py --comprobar        check every course; write nothing
    python3 contenido/clases40.py --solo analogica   check every course; write only that one (and the index)
    python3 contenido/clases40.py                    every course (contenido/generar.py calls it at the end)
    python3 contenido/clases40.py --solo cap01       (4.1) check everything; write only that chapter class (and its index)

4.1 (complete syllabus): besides the course class of 4.0, one class per chapter of each course (contenido/clases41/
<parte>.yaml and its .errores/.diagnostico/.examen/.proyecto, the same five files and the same checks, with `parte:`
where a course file says `curso:`) → web/public/libro/clases41/<parte>.json and clases41/indice.json. The parts and
their courses are contenido/clases41_temario.py (the twin of web/src/lib/aprendizaje/cursos.ts): a part in two
courses is one class. GUIA.md §11.

Per course, five YAML files (the class, its misconception catalogue, the diagnostic test, the exam simulation and the
course project) → web/public/libro/clases40/<curso>.json, plus web/public/libro/clases40/indice.json. It reads only
the generated book (web/public/libro/partes/*.json, indice.json, lecciones11/indice.json): no Typst, no book sources.
With a single error nothing is written and it exits with 1. Idempotent.

What it checks: known keys only; stable, unique ids; every book citation exists and its block contains the quoted
words; every number of a text comes from a cited block or from the model (§2.4 of the contract); the model evaluates;
every guided derivation's expected form, equivalents and typical wrong forms with the symbolic checker
(clases40_expr.py, the twin of web/src/lib/clases40/simbolico.ts); misconception ids and where they reappear; the
class's mandatory parts and its `no_aplica`. The card types of app40b (escalera, diseno, incertidumbre, hoja,
seguridad) are checked by contenido/clases40_widgets.py `validar` when it exists.
"""
import argparse
import functools
import html
import json
import math
import os
import re
import sys

import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import formulas_expr as fx  # noqa: E402
import clases40_expr as sx  # noqa: E402
import clases40_inventario as inv  # noqa: E402
import clases41_temario as tem  # noqa: E402

RAIZ = os.path.dirname(HERE)
FUENTES = os.path.join(HERE, 'clases40')
LIBRO = os.path.join(RAIZ, 'web', 'public', 'libro')
SALIDA = os.path.join(LIBRO, 'clases40')
# 4.1: the chapter classes of the complete syllabus
FUENTES41 = os.path.join(HERE, 'clases41')
SALIDA41 = os.path.join(LIBRO, 'clases41')

CURSOS = {
    'fundamentos': 'Fundamentos', 'analisis': 'Análisis de circuitos', 'analogica': 'Electrónica analógica',
    'digital': 'Digital y programable', 'potencia': 'Potencia y energía', 'senales': 'Señales, RF y comunicaciones',
    'sensores': 'Sensores y microcontroladores', 'taller': 'Taller e instrumentos', 'placas': 'Diseño de placas',
    'proyectos': 'Proyectos completos', 'consolas': 'Consolas por dentro',
}
FICHEROS = ('clase', 'errores', 'diagnostico', 'examen', 'proyecto')
SUFIJO = {'clase': '', 'errores': '.errores', 'diagnostico': '.diagnostico', 'examen': '.examen', 'proyecto': '.proyecto'}
ID = re.compile(r'^[a-z0-9]+(-[a-z0-9]+)*$')
NOMBRE_MODELO = re.compile(r'^[A-Za-z][A-Za-z0-9_]*$')
# (4.1: «temario» is the course page of the classes, #/clases/<curso>/temario)
RESERVADOS = {'pregunta', 'diagnostico', 'examen', 'proyecto', 'errores', 'proyeccion', 'aula', 'temario'}
TIPOS_PROPIOS = ('explicacion', 'deduccion', 'ejemplo', 'estimar', 'concepto')
# (4.1, app41 point 5: 'pieza', «¿Qué pieza es?» on the learner's bench; optional, so not in FUNCIONES_DONDE_TEMA: a
# class without one says nothing about it)
TIPOS_APP40B = ('escalera', 'diseno', 'incertidumbre', 'hoja', 'seguridad', 'pieza')
FUNCIONES_DONDE_TEMA = ('escalera', 'diseno', 'incertidumbre', 'hoja', 'seguridad', 'proyeccion')
COMUNES = {'id', 'tipo', 'titulo', 'texto', 'libro', 'fijar', 'comprobar', 'proyeccion', 'fase'}
FUENTES_LECTURA = {'fnirsi-ch1': ('pp', 'frecuencia'), 'fnirsi-ch2': ('pp', 'frecuencia'), 'fnirsi-multimetro': ('pantalla',), 'brymen': ('pantalla',)}
PALABRAS = {'titulo': 14, 'texto': 60, 'opcion': 20, 'explicacion': 45}
# numbers after these words are references (chapter 26, section 26.3, block 2…), not quantities
REFERENCIAS = r'(?:cap[ií]tulos?|secci[oó]n|secciones|figuras?|tablas?|ejercicios?|apartados?|ap[eé]ndices?|pr[aá]cticas?|bloques?|pasos?|clases?|etapas?|ecuaci[oó]n|fases?|lecci[oó]n|problemas?|consolas?)'


class CargadorYAML(yaml.SafeLoader):
    """PyYAML follows YAML 1.1, where `1e-16` and `3.3e9` (no dot, or an exponent without a sign) are text; YAML 1.2
    and every class writer read them as numbers. This loader reads them as floats (arreglo 1 de app40e): a numeric
    field written so is a number, never a string that slips through."""


CargadorYAML.add_implicit_resolver(
    'tag:yaml.org,2002:float',
    re.compile(r'^[-+]?(?:[0-9][0-9_]*(?:\.[0-9_]*)?|\.[0-9_]+)[eE][-+]?[0-9]+$'),
    list('-+0123456789.'))

# a text that holds a number (what a numeric field written in quotes may hold)
NUMERO_TEXTO = re.compile(r'^\s*[-+−]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:[eE][-+]?\d+)?\s*$')


def numero_de(v):
    """A numeric field of a YAML file: the number itself, a text that is a valid number converted (`"1e-16"`, `"0,5"`),
    or None when it is not a number (the caller says so, with its path)."""
    if isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return v if math.isfinite(v) else None
    if isinstance(v, str) and NUMERO_TEXTO.match(v):
        try:
            x = float(v.strip().replace('−', '-').replace(',', '.'))
        except ValueError:
            return None
        return x if math.isfinite(x) else None
    return None


# ------------------------------------------------------------------ errors

class Informe:
    def __init__(self):
        self.errores = []
        self.avisos = []

    def error(self, fichero, ruta, msg):
        x = '%s: %s: %s' % (fichero, ruta or '(raíz)', msg)
        if x not in self.errores:
            self.errores.append(x)

    def aviso(self, fichero, ruta, msg):
        x = '%s: %s: %s' % (fichero, ruta or '(raíz)', msg)
        if x not in self.avisos:
            self.avisos.append(x)


# ------------------------------------------------------------------ the book

_partes = {}


def parte(p):
    if p not in _partes:
        ruta = os.path.join(LIBRO, 'partes', p + '.json')
        try:
            with open(ruta, encoding='utf-8') as f:
                _partes[p] = json.load(f)
        except OSError:
            _partes[p] = None
    return _partes[p]


SUPERINDICES = dict(zip('0123456789+-−=()nierTN', '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁻⁼⁽⁾ⁿⁱᵉʳᵀᴺ'))


def superindice(s):
    """A superscript of the book as the reader sees it in a plain text (4.1, app41-motor3): «10<sup>5</sup>» is
    «10⁵» with the Unicode characters when every character has one (digits, signs, brackets, n, i, e, r, T, N), and the lessons'
    markup «^{…}» otherwise («e^{−t/τ}»), never the bare digits («105») that read as another number."""
    s = s.strip()
    if s and all(c in SUPERINDICES for c in s):
        return ''.join(SUPERINDICES[c] for c in s)
    return '^{' + s + '}'


def plano(h):
    h = re.sub(r'<sup>(.*?)</sup>', lambda m: superindice(html.unescape(re.sub(r'<[^>]+>', '', m.group(1)))), h or '',
               flags=re.S)
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', h))).strip()


# (4.1, app41-motor5) what joins the cells of a table in a block's plain text: not a space, which is also the
# thousands separator («2» and «127» in two cells were read as 2127), and not «·», «×» or a dash, which the number
# reader takes as a product or a range; a cell's own «2 127» still reads 2127
CELDA = ' | '


def texto_bloque(b, sep=' ', celda=CELDA):
    """The plain text of a block and everything inside it (lists, tables cell by cell, boxes, exercises). The cells of
    a table are joined by CELDA, and the table is closed by it on both sides, so that two numbers of different cells
    never read as one and a cell's number never takes the unit of the next cell («2» | «127», «5» | «V»). With
    `celda=' '`, the text as it was before 4.1 (a citation may still run across cells: contiene_cita)."""
    if b is None:
        return ''
    out = []

    def rec(x):
        if isinstance(x, str):
            out.append(plano(x))
        elif isinstance(x, list):
            for y in x:
                rec(y)
        elif isinstance(x, dict):
            for k in ('html', 'pie', 'titulo', 'items', 'filas', 'bloques', 'solucion', 'enunciado', 'texto', 'fuente'):
                if k not in x:
                    continue
                if k == 'filas' and isinstance(x[k], list):
                    celdas = [texto_bloque(c, sep, celda) if isinstance(c, dict) else plano(c) if isinstance(c, str) else ''
                              for f in x[k] for c in (f if isinstance(f, list) else [f])]
                    celdas = [c for c in celdas if c]
                    if celdas:
                        out.append(celda.join(celdas) if not celda.strip() else celda.lstrip() + celda.join(celdas) + celda.rstrip())
                else:
                    rec(x[k])
    rec(b)
    return sep.join(s for s in out if s)


def bloque(clave):
    m = re.match(r'^([A-Za-z0-9-]+)#(\d+)$', clave or '')
    if not m:
        return None
    d = parte(m.group(1))
    if not d:
        return None
    n = int(m.group(2))
    bl = d.get('bloques') or []
    return bl[n] if 0 <= n < len(bl) else None


def ancla_de(clave):
    """The reader's anchor nearest the block: its own label, or the label of the closest heading before it."""
    m = re.match(r'^([A-Za-z0-9-]+)#(\d+)$', clave)
    d = parte(m.group(1))
    bl = d.get('bloques') or []
    n = int(m.group(2))
    for k in range(n, -1, -1):
        if bl[k].get('label'):
            return bl[k]['label']
    return ''


def donde_impreso(clave):
    """4.1 (app41-motor4): where a cited block is in the printed book, as the reader numbers it — what the printed
    notes say in «En el libro» (lib/clases41/impresos.ts dondeEnLibro), as the safety card's quotes say it
    (clases40_widgets.py donde_lector): «figura 48.6» or «tabla 48.1» for a numbered figure or table itself; «los
    ejercicios del capítulo 48» for the exercises; else «sección 48.13», the numbered section (h2) it is under; else
    «apéndice O» or «capítulo 48» (a block before the part's first section, as apO#1). Never a label («new-47-cat»):
    the numbers are the generated book's, so the output is regenerated with it. '' for a part without a number."""
    m = re.match(r'^([A-Za-z0-9-]+)#(\d+)$', clave or '')
    d = parte(m.group(1)) if m else None
    if not d:
        return ''
    bl = d.get('bloques') or []
    n = int(m.group(2))
    if not 0 <= n < len(bl):
        return ''
    b = bl[n]
    nombre = ('apéndice %s' if d.get('tipo') == 'apendice' else 'capítulo %s') % d['num'] if d.get('num') else ''
    if b.get('t') in ('figura', 'tabla') and b.get('num'):
        return '%s %s' % ('figura' if b['t'] == 'figura' else 'tabla', b['num'])
    if b.get('t') == 'ejercicios':
        return ('los ejercicios del ' + nombre) if nombre else ''
    for k in range(n, -1, -1):
        if bl[k].get('t') == 'h2' and bl[k].get('num'):
            return 'sección %s' % bl[k]['num']
    return nombre


def normal_cita(s):
    return re.sub(r'\s+', ' ', s.replace(' ', ' ').replace(' ', ' ').replace(' ', ' ')).strip()


def contiene_cita(b, cita):
    """Whether a block holds a literal citation: as the plain text reads it, or (4.1, app41-motor5) with the cells of
    a table joined by a space, as the reader sees a row («β IB IC VE VCE 50 23,7 µA»), so a citation may run across
    cells as before the cells were joined by CELDA."""
    c = normal_cita(cita)
    return c in normal_cita(texto_bloque(b)) or c in normal_cita(texto_bloque(b, celda=' '))


# ------------------------------------------------------------------ numbers (lib/leccion11/texto.ts numerosDe)

ESPACIOS = '[\\s   ]*'
PREFIJOS_SI = {'p': 1e-12, 'n': 1e-9, 'µ': 1e-6, 'μ': 1e-6, 'u': 1e-6, 'm': 1e-3, 'k': 1e3, 'M': 1e6, 'G': 1e9}
# a unit written after a number (what makes a small integer a quantity: «7 V», «2 mA», «5 %»): the simple ones of
# 4.0, kept as the first check (UNIDAD_TRAS); unidad_en_texto reads the compound ones too («V/ns», «ppm/°C»)
UNIDAD_TRAS = re.compile('^' + ESPACIOS + r'(?:[pnµμumkMG]?(?:Hz|Ω|Ω|V|A|F|H|s|W|S|K)|%|°C)(?![A-Za-zÀ-ÿ])')

# (4.1, app41-motor3) the units the book writes after a number, alone or in a compound unit («V/ns», «ppm/°C»,
# «µs/div», «nV/√Hz», «mA·h», «mm²»): symbol → (the unit it is counted in, factor, takes an SI prefix, stands alone).
# «ppm», «ppb» and «%» are fractions of a dimensionless value; a division and a decade are counts («1 ms/div» is a
# time); an hour, a minute and a day are seconds; «g» is a thousandth of «kg». A symbol that does not stand alone
# (one letter that the book also uses as a name, «C», «T», «h»…, or a word, «min», «año») is a unit only inside a
# compound unit or with an exponent («m/s», «N·m», «8 760 h» is not a unit, «mm²» is): as in 4.0, «8 760 h» or
# «−169 C·(1 + |A|)» leave the number bare.
ATOMOS_UNIDAD = {
    'Hz': ('Hz', 1, True, True), 'Ω': ('Ω', 1, True, True), 'Ω': ('Ω', 1, True, True), 'V': ('V', 1, True, True),
    'A': ('A', 1, True, True), 'F': ('F', 1, True, True), 'H': ('H', 1, True, True), 's': ('s', 1, True, True),
    'W': ('W', 1, True, True), 'S': ('S', 1, True, True), 'K': ('K', 1, False, True), '°C': ('°C', 1, False, True),
    '%': ('', 0.01, False, True), 'ppm': ('', 1e-6, False, True), 'ppb': ('', 1e-9, False, True),
    'C': ('C', 1, True, False), 'J': ('J', 1, True, False), 'N': ('N', 1, True, False), 'Pa': ('Pa', 1, True, False),
    'Wb': ('Wb', 1, True, False), 'T': ('T', 1, False, False), 'm': ('m', 1, True, False),
    'g': ('kg', 1e-3, True, False), 'rad': ('rad', 1, True, False), 'bit': ('bit', 1, True, False),
    'Wh': ('J', 3600, True, False), 'Ah': ('C', 3600, True, False), 'h': ('s', 3600, False, False),
    'min': ('s', 60, False, False), 'día': ('s', 86400, False, False), 'dB': ('dB', 1, False, False),
    'dBm': ('dBm', 1, False, False), 'dBc': ('dBc', 1, False, False), 'dBµV': ('dBµV', 1, False, False),
    'div': ('', 1, False, False), 'década': ('', 1, False, False), 'dec': ('', 1, False, False),
    '√Hz': ('√Hz', 1, False, False), '°': ('°', 1, False, False), 'mes': ('mes', 1, False, False),
    'año': ('año', 1, False, False), 'lm': ('lm', 1, False, False), 'cd': ('cd', 1, False, False),
    'sr': ('sr', 1, False, False), 'B': ('B', 1, True, False), 'bytes': ('B', 1, False, False),
}
PREFIJOS_UNIDAD = dict(PREFIJOS_SI, c=1e-2)
_ATOMO = re.compile(r'(?:([pnµμukMGc]|m(?!(?:in|es)(?![A-Za-zÀ-ÿ])))?(%s)|(%s))(?![A-Za-zÀ-ÿ])' % (
    '|'.join(re.escape(a) for a in sorted((a for a, x in ATOMOS_UNIDAD.items() if x[2]), key=len, reverse=True)),
    '|'.join(re.escape(a) for a in sorted((a for a, x in ATOMOS_UNIDAD.items() if not x[2]), key=len, reverse=True))))
_EXPONENTE = re.compile('([⁻]?[¹²³])')
_SUP = str.maketrans('⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺', '0123456789-+')


def _termino(s, i):
    """One symbol of a unit at s[i] with its prefix and its exponent: (end, {unit: power}, factor, stands alone) or
    None. A prefix goes only with a symbol that takes one, and «c» only with «m» («cm»)."""
    m = _ATOMO.match(s, i)
    if not m:
        return None
    if m.group(2):
        if m.group(1) == 'c' and m.group(2) != 'm':
            return None
        base, f, _, solo = ATOMOS_UNIDAD[m.group(2)]
        f *= PREFIJOS_UNIDAD[m.group(1)] if m.group(1) else 1
    else:
        base, f, _, solo = ATOMOS_UNIDAD[m.group(3)]
    j = m.end()
    e = 1
    x = _EXPONENTE.match(s, j)
    if x:
        e = int(x.group(1).translate(_SUP))
        j = x.end()
        solo = True
    return j, ({base: e} if base else {}), f ** e, solo


def _canonica(potencias):
    """«V/s», «°C/W», «kg·m2»: a unit as a text that two ways of writing it share (prefixes and order apart)."""
    arriba = sorted((u, e) for u, e in potencias.items() if e > 0)
    abajo = sorted((u, -e) for u, e in potencias.items() if e < 0)

    def lado(xs):
        return '·'.join(u + ('' if e == 1 else str(e)) for u, e in xs)
    return lado(arriba) + ('/' + lado(abajo) if abajo else '')


def unidad_en_texto(resto, entera=False):
    """The unit written at the start of `resto` (after a number): (as written, its unit without prefixes, factor to
    that unit), or None. «V/ns» is ('V/ns', 'V/s', 1e9); «ppm/°C» is ('ppm/°C', '/°C', 1e-6); «mA·h» is ('mA·h', 'A·s',
    3.6); «ms/div» is ('ms/div', 's', 1e-3); «%» is ('%', '', 0.01). It stops where the next character is not a unit
    («4,5 V/2» is «V»). With `entera`, the whole text must be the unit (a model's `unidad`), and any symbol of the
    table stands alone."""
    m = re.match(ESPACIOS, resto)
    i0 = i = m.end()
    signo = 1
    # (a model's unit may start with its denominator: «/°C», «1/K»)
    d = re.match(r'1?/', resto[i:]) if entera else None
    if d:
        i += d.end()
        signo = -1
    t = _termino(resto, i)
    if t is None:
        return None
    potencias = {}
    factor = 1.0
    fin = None
    n = 0
    solo = False
    while t is not None:
        i, pot, f, solo1 = t
        n += 1
        solo = solo1
        for u, e in pot.items():
            potencias[u] = potencias.get(u, 0) + signo * e
        factor *= f ** signo
        fin = i
        # (a second «/» divides again: «°/s/√Hz»)
        if i < len(resto) and resto[i] in '·/':
            if resto[i] == '/':
                signo = -1
            t = _termino(resto, i + 1)
            continue
        break
    if re.match(r'[A-Za-zÀ-ÿ]', resto[fin:fin + 1]):
        return None
    if entera:
        if resto[fin:].strip():
            return None
    elif n == 1 and not solo:
        return None
    potencias = {u: e for u, e in potencias.items() if e}
    return resto[i0:fin], _canonica(potencias), factor, _dimension(potencias)


def _dimension(potencias):
    """The dimension of a unit, so that «C» and «A·s», «J» and «W·s» are one: the SI units in kg, m, s, A and K
    (clases40_expr.UNIDADES), any other symbol (°C, rad, bit, dB, √Hz…) as a dimension of its own."""
    d = {}
    for u, e in potencias.items():
        si = sx.UNIDADES.get(u) if u not in ('', '%', '°', 'rad', 'dB', '1') else None
        if u == 'kg':
            si = sx.UNIDADES['kg']
        if si is None:
            d[u] = d.get(u, 0) + e
            continue
        for b, x in zip(('kg', 'm', 's', 'A', 'K'), si):
            d[b] = d.get(b, 0) + x * e
    return tuple(sorted((u, round(e, 9)) for u, e in d.items() if abs(e) > 1e-9))


def con_unidad(resto):
    """Whether the text right after a number is a unit (with its SI prefix, simple or compound: «V/ns», «ppm»)."""
    return bool(UNIDAD_TRAS.match(resto)) or unidad_en_texto(resto) is not None


# (second review of 4.0) what else makes a small integer a quantity: a unit written in words («7 voltios», «3
# miliamperios», «2 kiloohmios»), a ratio («unas 7 veces») or «por ciento»
_PREFIJO_PALABRA = r'(?:pico|nano|micro|mili|centi|kilo|mega|giga)?'
_UNIDAD_PALABRA = (r'(?:voltios?|amperios?|amperes?|ohmios?|ohms?|faradios?|hercios?|hertz|vatios?|segundos?|henrios?|siemens|'
                   r'kelvin|julios?|culombios?|grados?|decibelios?)')
CANTIDAD_TRAS = re.compile('^' + ESPACIOS + r'(?:' + _PREFIJO_PALABRA + _UNIDAD_PALABRA + r'|veces|por' + ESPACIOS + r'ciento|dB)(?![A-Za-zÀ-ÿ])', re.I)

# (4.1, app41-motor3) a number standing alone at the start of a range or a list of values whose last one carries the
# unit: «63,5 a 63,7 nF», «2 o 3 mA», «0,55–0,70 V» — the unit of the range is its unit
_NUMERO = r'[-−]?\d+(?:[.,]\d+)?'
RANGO_TRAS = re.compile('^((?:' + ESPACIOS + r'(?:a|y|o|hasta|–|‐|-)' + ESPACIOS + _NUMERO + ')+)(?=' + ESPACIOS + r'\S)')


def unidad_del_rango(resto):
    """The unit of the range a bare number starts (`resto` is the text right after it), as unidad_en_texto gives it,
    or None when the number does not start a range that ends in a unit."""
    m = RANGO_TRAS.match(resto)
    if not m:
        return None
    return unidad_en_texto(resto[m.end():])


def es_cantidad(resto):
    """Whether a number followed by this text is a quantity (a unit, in symbols or in words, a ratio «veces», a
    percentage, or the unit at the end of the range it starts: «2 a 3 mA»): a small integer written so is checked
    like any other number."""
    return con_unidad(resto) or bool(CANTIDAD_TRAS.match(resto)) or unidad_del_rango(resto) is not None


def _unidad_re(unidad):
    u = re.escape(unidad).replace('Ω', '(?:Ω|Ω)')
    return re.compile('^' + ESPACIOS + r'([pnµμumkMG]?)' + u + r'(?![A-Za-zÀ-ÿ])')


# (4.1, app41-motor3) powers of ten: «10⁵», «2 × 10⁵», «1,602 × 10⁻¹⁹» (the book's superscripts, clases40.plano) and the
# classes' markup «10^{5}», «2·10^{5}»; read as one number, 1e5, 2e5, 1.602e-19
_POTENCIA = r'10(?:([⁻⁺]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+)|\^\{([-−+]?\d+)\})(?![⁰¹²³⁴⁵⁶⁷⁸⁹\d])'
POTENCIA = re.compile(_POTENCIA)
POR_POTENCIA = re.compile(ESPACIOS + r'[×·x]' + ESPACIOS + _POTENCIA)
NUMERO = re.compile(r'(?<![\w.,])([-−]?)(\d+(?:[.,]\d+)?)(?!\d)')


def _exponente(m):
    return int((m.group(1) or '').translate(_SUP)) if m.group(1) else int(m.group(2).replace('−', '-'))


def escanear_numeros(t):
    """The numbers of a text in order: (start, end, sign, digits as written, value, decimals, mantissa). A power of
    ten is one number: «2 × 10⁵» is 2e5 with −5 decimals (its last digit is worth 10⁵) and the mantissa (2, 0); a
    plain number has no mantissa (None)."""
    i = 0
    while True:
        m = NUMERO.search(t, i)
        if not m:
            return
        num = m.group(2)
        dec = len(re.split(r'[.,]', num)[1]) if re.search(r'[.,]', num) else 0
        v = float(num.replace(',', '.'))
        fin = m.end()
        escrito = num
        mantisa = None
        p = POTENCIA.match(t, m.start(2)) if num == '10' else None
        if p:
            n = _exponente(p)
            v, dec, fin, escrito = 10.0 ** n, -n, p.end(), t[m.start(2):p.end()]
        else:
            p = POR_POTENCIA.match(t, m.end())
            if p:
                n = _exponente(p)
                mantisa = (v, dec)
                v, dec, fin, escrito = v * 10.0 ** n, dec - n, p.end(), t[m.start(2):p.end()]
        if m.group(1):
            v = -v
        yield m.start(), fin, m.group(1), escrito, v, dec, mantisa
        i = fin


def escrito_en_texto(valor, unidad, texto):
    """How a book text writes this value with its digits and its unit, or None: «25,85 mV» for 0.02585 V, «5,1 kΩ»
    for 5100 Ω, «150» for a dimensionless 150 (no prefix for a dimensionless value; «5 %» for 0.05). A number the book
    writes bare («V_B = V_E + 0,7») matches only digit for digit, with no prefix, and is given back with the unit
    unprefixed; one followed by another unit never matches. «± 2 %» writes −2 % and 2 %.
    4.1 (app41-motor3): compound units with their prefixes («1,65 V/ns» is 1.65e9 V/s, and not 1.65 V; «1 ms/div» is
    1e-3 s; «10 ppm/°C» is 10 for a value in ppm/°C and 1e-5 for one in /°C; «20 ppm» is 2e-5 for a dimensionless
    value, as «%» is — and also 20, and «10 ppm/°C» 10, as the classes written before 4.1 count them); powers of ten
    («2 × 10⁵» is 2e5; its mantissa, 2, still matches bare); and a bare number at the start of a range takes the
    range's unit when it does not match bare («63,5 a 63,7 nF» writes 6.35e-8 F)."""
    t = re.sub(r'(\d)[    ](?=\d{3}(?!\d))', r'\1', texto)
    ure = _unidad_re(unidad) if unidad else None
    um = unidad_en_texto(unidad, entera=True) if unidad else None

    def igual(x):
        return abs(x - valor) <= 1e-9 * max(abs(x), abs(valor))

    def limpia(u):
        u = u.strip().replace('μ', 'µ').replace('Ω', 'Ω')
        return re.sub(r'^u(?=[A-Za-zΩ])', 'µ', u)

    for ini, fin, signo, escrito0, x, _, mantisa in escanear_numeros(t):
        # («± 2 %» writes both ends, −2 % and +2 %)
        if not signo and re.search('±' + ESPACIOS + '$', t[:ini]) and valor < 0:
            x = -x
        escrito = ('−' if x < 0 else '') + escrito0
        resto = t[fin:]
        if mantisa is not None:
            # (the mantissa of «1,38 × 10⁻²³», bare, as it was read before 4.1)
            xm = -mantisa[0] if signo else mantisa[0]
            if igual(xm):
                e = ('−' if signo else '') + re.split(ESPACIOS + '[×·x]', escrito0)[0]
                return e + (' ' + unidad if unidad else '')
        ut = unidad_en_texto(resto)
        rango = None if ut is not None or UNIDAD_TRAS.match(resto) else unidad_del_rango(resto)
        if ure is None:
            if ut is not None:
                u = limpia(ut[0])
                # a fraction: «5 %», «20 ppm» (and the count of ppm, as before 4.1: «20 ppm», «10 ppm/°C»)
                if ut[1] == '' and igual(x * ut[2]):
                    return escrito + ' ' + u
                if re.match('pp[mb](?![A-Za-z])', u) and igual(x):
                    return escrito + ' ' + u
                continue
            if con_unidad(resto):
                continue
            if igual(x):
                return escrito
            if rango is not None and rango[1] == '' and igual(x * rango[2]):
                return escrito + ' ' + limpia(rango[0])
            continue
        if ut is not None and um is not None:
            # the unit of the text and the model's, read alike: compared in the model's unit
            if ut[3] == um[3] and igual(x * ut[2] / um[2]):
                return '%s %s' % (escrito, limpia(ut[0]))
            continue
        u = ure.match(resto)
        if not u and con_unidad(resto):
            continue
        # (the first number of a range of the model's unit, «63,5 a 63,7 nF»: the range's unit, and only it — 63.5 F
        # is not written there)
        if not u and rango is not None and um is not None and rango[3] == um[3]:
            if igual(x * rango[2] / um[2]):
                return '%s %s' % (escrito, limpia(rango[0]))
            continue
        # (written with its unit and prefix, or bare — «V_B = V_E + 0,7» — with no prefix at all)
        p = u.group(1) if u else ''
        if igual(x * (PREFIJOS_SI.get(p, 1) if p else 1)):
            # (a narrow no-break space, as the app writes a quantity: calculadoras/unidades.ts ESPACIO)
            return '%s %s%s' % (escrito, 'µ' if p in ('μ', 'u') else p, unidad)
    return None


def valor_en_texto(valor, unidad, texto):
    """Whether a book text writes this model value with its digits and its unit (escrito_en_texto)."""
    return escrito_en_texto(valor, unidad, texto) is not None


@functools.lru_cache(maxsize=4096)
def _numeros_de(s, libro=False):
    return tuple(_numeros_de_sin_cache(s, libro))


def numeros_con_fraccion(s, libro=False):
    """numeros_de with a fourth item (4.1, app41-motor5): the factor of the fraction the number is written in, 0.01
    for «1,5 %», 1e-6 for «20 ppm», 1e-9 for «ppb», else None. The number rule (§2.4) lets «1,5 %» be 1.5 and also the
    fraction 0.015, as a model value's `libro` reads it (escrito_en_texto: «5 %» is 0.05)."""
    return list(_numeros_de(s, libro))


def numeros_de(s, libro=False):
    """The numbers of a text that the number rule checks (§2.4), as (written, value, decimals). Cached: the cited
    blocks of the book are read again for every text of every element (app40e: a check of the 11 courses took 30 s).
    A power of ten is one number («2 × 10⁵», 2e5); with `libro` (a book text) its mantissa is one more («2»), as it
    was before 4.1, when «10<sup>5</sup>» was read as «105»."""
    return [x[:3] for x in _numeros_de(s, libro)]


def _numeros_de_sin_cache(s, libro=False):
    s = re.sub(r'\{\{[^}]*\}\}', ' ', s)
    s = re.sub(r'_\{[^}]*\}', ' ', s)
    s = re.sub(r'(\d)[    ](?=\d{3}(?!\d))', r'\1', s)
    out = []
    for ini, fin, signo, num, v, dec, mantisa in escanear_numeros(s):
        resto = s[fin:]
        # (a part's reference is a name, not a quantity: «1N4148», «74HC595», «74HCT04» — the digits glued to capitals
        # and more digits — and, 4.1 (app41-motor4), a package or a standard joined by a hyphen to letters, «TO-220»,
        # «SOT-23», «RS-485»; «BC547B», «LM317», «ATmega328P» are already names, their digits glued to letters before)
        if re.match(r'^[A-Z]{1,4}\d', resto):
            continue
        if not signo and re.search(r'[A-Za-zÀ-ÿ][-‑]$', s[:ini]):
            continue
        # (only the text right before the number matters: the word that makes it a reference, «sección 26.3 y»)
        antes = s[max(0, ini - 120):ini]
        if re.search(REFERENCIAS + r'\s*$', antes, re.I) or re.search(REFERENCIAS + r'\s+\d+(?:[.,]\d+)?\s*(?:y|a|,|–|-)\s*$', antes, re.I):
            continue
        if libro and mantisa is not None:
            out.append((('−' if signo else '') + re.split(ESPACIOS + '[×·x]', num)[0], -mantisa[0] if signo else mantisa[0], mantisa[1], None))
        if dec == 0 and 0 <= abs(v) <= 10 and not es_cantidad(resto):
            continue
        # (a fraction of a dimensionless value: «%», «ppm», «ppb», alone — «ppm/°C» is not one)
        ut = unidad_en_texto(resto)
        fr = ut[2] if ut is not None and ut[1] == '' and ut[2] != 1 else None
        out.append((('−' if signo else '') + num, v, dec, fr))
    return out


def numeros_de_todos(s):
    """Every number of a book text (small integers too), as (value, decimals); a power of ten is one number."""
    s = re.sub(r'(\d)[    ](?=\d{3}(?!\d))', r'\1', s)
    return [(v, dec) for _, _, _, _, v, dec, _ in escanear_numeros(s)]


def coincide(v_escrito, dec, valor, prefijos=True):
    """Whether a number written with `dec` decimals is the value, rounded so; with `prefijos`, also with an SI prefix
    («5,1 kΩ» is 5100); without, only as it is (a fraction, «1,5 %» is 0.015 and never 15)."""
    for k in (range(-5, 6) if prefijos else (0,)):
        x = valor * 10 ** (3 * k)
        media = 0.5 * 10 ** -dec
        if abs(abs(v_escrito) - abs(x)) <= media * (1 + 1e-9) + 1e-12 * abs(x):
            return True
    return False


# ------------------------------------------------------------------ the model

class Modelo:
    def __init__(self, fuente, inf, fichero):
        self.valores = {}
        self.calculos = {}
        self.orden = []
        self.ok = True
        self.procedencia = {}
        # (origen: inventario with pieza / referencia / ley: which kind of the owner's parts)
        self.pieza = {}
        fv = (fuente or {}).get('valores') or {}
        fc = (fuente or {}).get('calculos') or {}
        if fuente is not None and not isinstance(fuente, dict):
            inf.error(fichero, 'modelo', 'debe ser { valores, calculos }')
            self.ok = False
            return
        for k in (fuente or {}):
            if k not in ('valores', 'calculos'):
                inf.error(fichero, 'modelo', 'clave desconocida «%s»' % k)
        for k, v in fv.items():
            ruta = 'modelo.valores.' + k
            if not NOMBRE_MODELO.match(k) or k in fx.CONSTANTES:
                inf.error(fichero, ruta, 'nombre no válido')
            # (a value written as text: converted when it is a valid number, else said; app40e, arreglo 1)
            if isinstance(v, dict) and isinstance(v.get('valor'), str):
                x = numero_de(v['valor'])
                if x is None:
                    inf.error(fichero, ruta, 'valor «%s» no es un número (escriba el número SI: 0.0001, 1e-4, 1e+9)' % v['valor'])
                    self.ok = False
                    continue
                v = dict(v, valor=x)
            if not isinstance(v, dict) or isinstance(v.get('valor'), bool) or not isinstance(v.get('valor'), (int, float)):
                inf.error(fichero, ruta, 'debe ser { valor (número SI), unidad, … }')
                self.ok = False
                continue
            desconocidas = set(v) - {'valor', 'sim', 'nombre', 'unidad', 'cifras', 'recortar', 'tipo', 'libro', 'origen', 'pieza', 'referencia', 'ley'}
            if desconocidas:
                inf.error(fichero, ruta, 'claves desconocidas: %s' % ', '.join(sorted(desconocidas)))
            tipo = v.get('tipo', 'numero')
            if tipo not in ('numero', 'interruptor'):
                inf.error(fichero, ruta, 'tipo «%s» desconocido' % tipo)
            unidad = v.get('unidad', '')
            # where the value comes from: cited blocks of the book that contain it, or the owner's inventory
            if v.get('origen') not in (None, 'inventario'):
                inf.error(fichero, ruta, 'origen es «inventario» (o cite el libro con libro: [...])')
            if any(x in v for x in ('pieza', 'referencia', 'ley')) and v.get('origen') != 'inventario':
                inf.error(fichero, ruta, 'pieza, referencia y ley dicen qué pieza del inventario es: van con origen: inventario')
            self.procedencia[k] = (v.get('libro'), v.get('origen'))
            self.pieza[k] = {x: v[x] for x in ('pieza', 'referencia', 'ley') if x in v}
            self.valores[k] = {
                'sim': v.get('sim', k), 'nombre': v.get('nombre', k), 'unidad': unidad,
                'cifras': v.get('cifras', 3), 'recortar': v.get('recortar', True), 'valor': v['valor'], 'tipo': tipo,
            }
        deps = {}
        for k, v in fc.items():
            ruta = 'modelo.calculos.' + k
            if not NOMBRE_MODELO.match(k) or k in fx.CONSTANTES or k in self.valores:
                inf.error(fichero, ruta, 'nombre no válido o repetido')
            if not isinstance(v, dict):
                inf.error(fichero, ruta, 'debe ser { expr, unidad… } o { si, entonces, sino… }')
                self.ok = False
                continue
            desconocidas = set(v) - {'expr', 'si', 'entonces', 'sino', 'sim', 'nombre', 'unidad', 'cifras', 'recortar'}
            if desconocidas:
                inf.error(fichero, ruta, 'claves desconocidas: %s' % ', '.join(sorted(desconocidas)))
            exprs = [v['expr']] if 'expr' in v else [v.get('entonces'), v.get('sino')]
            usados = set()
            if 'si' in v:
                usados.add(v['si'])
            for e in exprs:
                if not isinstance(e, str):
                    inf.error(fichero, ruta, 'falta la expresión')
                    self.ok = False
                    continue
                try:
                    usados |= fx.variables(fx.parse(e))
                except fx.ErrorExpresion as e2:
                    inf.error(fichero, ruta, 'expresión no válida: %s' % e2)
                    self.ok = False
            for u in usados:
                if u not in self.valores and u not in fc:
                    inf.error(fichero, ruta, '«%s» no está en el modelo' % u)
                    self.ok = False
            deps[k] = usados & set(fc)
            unidad = v.get('unidad', '')
            c = {'sim': v.get('sim', k), 'nombre': v.get('nombre', k), 'unidad': unidad, 'cifras': v.get('cifras', 3),
                 'recortar': v.get('recortar', unidad in ('Ω', 'F', 'H'))}
            if 'expr' in v:
                c['expr'] = v['expr']
            else:
                c.update({'si': v.get('si'), 'entonces': v.get('entonces'), 'sino': v.get('sino')})
            self.calculos[k] = c
        # an order where each calculation only uses the ones before it
        hechos = set()
        pendientes = list(fc)
        while pendientes:
            avance = [k for k in pendientes if deps.get(k, set()) <= hechos]
            if not avance:
                inf.error(fichero, 'modelo.calculos', 'hay un ciclo entre: %s' % ', '.join(pendientes))
                self.ok = False
                break
            for k in avance:
                self.orden.append(k)
                hechos.add(k)
                pendientes.remove(k)
        self._arboles = {}
        if self.ok:
            for k in self.orden:
                c = self.calculos[k]
                self._arboles[k] = [fx.parse(c['expr'])] if 'expr' in c else [fx.parse(c['entonces']), fx.parse(c['sino'])]

    def evaluar(self, fijar=None):
        e = {k: float(v['valor']) for k, v in self.valores.items()}
        for k, v in (fijar or {}).items():
            e[k] = float(v)
        if not self.ok:
            return e
        for k in self.orden:
            c = self.calculos[k]
            arb = self._arboles[k]
            try:
                if 'si' in c:
                    e[k] = fx.evaluar(arb[0] if e.get(c['si'], 0) != 0 else arb[1], e)
                else:
                    e[k] = fx.evaluar(arb[0], e)
            except Exception:  # noqa: BLE001 — a domain error is a NaN for the checks below
                e[k] = math.nan
        return e

    def expresion(self, expr, fijar=None):
        return fx.evaluar(fx.parse(expr), self.evaluar(fijar))

    def json(self):
        return {'valores': self.valores, 'calculos': self.calculos, 'orden': self.orden}


# ------------------------------------------------------------------ the context of one file

class Fichero:
    """One source file being compiled: its citations, its model, the errors with their paths."""

    def __init__(self, compilador, curso, cual, datos):
        self.c = compilador
        self.curso = curso
        self.cual = cual
        self.nombre = '%s%s.yaml' % (curso, SUFIJO[cual])
        self.d = datos if isinstance(datos, dict) else {}
        self.inf = compilador.inf
        self.citas = {}
        self.citas_usadas = set()
        self._leer_citas()
        self.modelo = Modelo(self.d.get('modelo'), self.inf, self.nombre)
        self._procedencia()

    def _procedencia(self):
        """Every value of the model says where it comes from (§2.3): blocks of the book that contain it, or the inventory."""
        for k, (libro, origen) in self.modelo.procedencia.items():
            v = self.modelo.valores[k]
            pz = self.modelo.pieza.get(k, {})
            # (a switch of the model is checked only when it names a part of the inventory: a push-button, a switch)
            if v['tipo'] == 'interruptor' and not (origen == 'inventario' and pz):
                continue
            if origen == 'inventario':
                if libro:
                    self.error('modelo.valores.' + k, 'o libro o origen: inventario, no los dos')
                por_que = inv.en_inventario(v['valor'], v['unidad'], pz.get('pieza'), pz.get('referencia'), pz.get('ley'))
                if por_que:
                    self.error('modelo.valores.' + k, 'origen: inventario, pero %s' % por_que)
                continue
            if not libro:
                self.error('modelo.valores.' + k, 'diga de dónde sale el valor: libro: [«capNN#n»] o origen: inventario')
                continue
            claves = self.citar('modelo.valores.' + k, libro)
            if not any(valor_en_texto(v['valor'], v['unidad'], self.citas[c]['texto']) for c in claves):
                self.error('modelo.valores.' + k, 'ningún bloque citado escribe %g %s con esas cifras y esa unidad (%s)' % (
                    v['valor'], v['unidad'] or '(sin unidad)', 'con su prefijo SI: 0.02585 V es «25,85 mV»' if v['unidad'] else 'un valor sin unidad no lleva prefijo'))

    def fijado(self, ruta, k, x, libro_ctx):
        """A value changed by a `fijar` (or a `comprobar.con`): from the inventory when the value is, else written in a
        block cited by the value or by the element."""
        if k not in self.modelo.valores or not isinstance(x, (int, float)) or isinstance(x, bool):
            return
        v = self.modelo.valores[k]
        if v['tipo'] == 'interruptor':
            return
        libro, origen = self.modelo.procedencia.get(k, (None, None))
        if origen == 'inventario':
            pz = self.modelo.pieza.get(k, {})
            por_que = inv.en_inventario(x, v['unidad'], pz.get('pieza'), pz.get('referencia'), pz.get('ley'))
            if por_que:
                self.error(ruta, '%s = %g: %s' % (k, x, por_que))
            return
        claves = [c for c in list(libro or []) + list(libro_ctx or []) if c in self.citas]
        if not any(valor_en_texto(x, v['unidad'], self.citas[c]['texto']) for c in claves):
            self.error(ruta, '%s = %g %s no está escrito en los bloques del libro citados (ni en los del valor)' % (k, x, v['unidad']))

    def error(self, ruta, msg):
        self.inf.error(self.nombre, ruta, msg)

    def aviso(self, ruta, msg):
        self.inf.aviso(self.nombre, ruta, msg)

    def _leer_citas(self):
        libro = self.d.get('libro') or {}
        if not isinstance(libro, dict):
            self.error('libro', 'debe ser un mapa «capNN#n»: «cita literal»')
            return
        for clave, cita in libro.items():
            clave = str(clave)
            b = bloque(clave)
            if b is None:
                self.error('libro.' + clave, 'el bloque no existe (clave «capNN#n» con una parte del libro)')
                continue
            if not isinstance(cita, str) or len(cita.strip()) < 3:
                self.error('libro.' + clave, 'la cita literal debe ser un texto')
                continue
            if not contiene_cita(b, cita):
                self.error('libro.' + clave, 'el bloque no contiene «%s»' % cita)
                continue
            self.citas[clave] = {'cita': cita, 'parte': clave.split('#')[0], 'bloque': int(clave.split('#')[1]),
                                 'tipo': b.get('t'), 'ancla': ancla_de(clave), 'donde': donde_impreso(clave), 'texto': texto_bloque(b)}

    def citar(self, ruta, lista):
        if lista is None:
            return []
        if not isinstance(lista, list):
            self.error(ruta + '.libro', 'debe ser una lista de claves del mapa libro')
            return []
        out = []
        for k in lista:
            k = str(k)
            if k not in self.citas:
                self.error(ruta + '.libro', '«%s» no está en el mapa libro del fichero' % k)
            else:
                self.citas_usadas.add(k)
                out.append(k)
        return out

    def claves(self, ruta, obj, permitidas, obligatorias=()):
        if not isinstance(obj, dict):
            self.error(ruta, 'debe ser un objeto')
            return False
        for k in obj:
            if k not in permitidas:
                self.error(ruta, 'clave desconocida «%s»' % k)
        for k in obligatorias:
            if k not in obj or obj[k] in (None, '', []):
                self.error(ruta, 'falta «%s»' % k)
        return True

    def texto(self, ruta, s, ctx, limite=None, obligatorio=False):
        """A text field: its words, its live values and its numbers (§2.2, §2.4)."""
        if s is None:
            if obligatorio:
                self.error(ruta, 'falta el texto')
            return None
        if not isinstance(s, str):
            self.error(ruta, 'debe ser un texto')
            return None
        if '<' in s and re.search(r'<[a-z/]', s):
            self.error(ruta, 'sin HTML')
        for vid in re.findall(r'\{\{\s*([^}]*?)\s*\}\}', s):
            if vid not in self.modelo.valores and vid not in self.modelo.calculos and vid not in ctx.get('extra', ()):
                self.error(ruta, '{{%s}} no está en el modelo' % vid)
        if limite:
            palabras = len(re.findall(r'\S+', re.sub(r'\{\{[^}]*\}\}', 'x', s)))
            if palabras > limite:
                self.error(ruta, '%d palabras (máximo %d)' % (palabras, limite))
        self.numeros(ruta, s, ctx)
        return s

    def texto_citado(self, ruta, v, ctx, limite=None, obligatorio=False):
        """4.1 (app41-motor4): a file-level text that may cite the book as any element does — the class's `material`,
        the exam's `enunciado`, the project's `texto` —: a string (only the model's numbers, as before) or
        `{ texto: "…", libro: ["capNN#n", …] }`, whose cited blocks also give it numbers (§2.4). Published as the
        string."""
        if isinstance(v, dict):
            if not self.claves(ruta, v, {'texto', 'libro'}, ('texto',)):
                return None
            c = self.contexto(ruta, v, ctx)
            return self.texto(ruta + '.texto', v.get('texto'), c, limite, obligatorio=True)
        return self.texto(ruta, v, ctx, limite, obligatorio)

    def numeros(self, ruta, s, ctx):
        libro = []
        for k in ctx.get('libro', ()):
            if k in self.citas:
                libro.extend(v for _, v, _ in numeros_de(self.citas[k]['texto'], libro=True))
        permitidos = list(ctx.get('valores', ()))
        permitidos = [c for c in permitidos if isinstance(c, (int, float)) and not isinstance(c, bool) and math.isfinite(c)]
        for s_, v, dec, fr in numeros_con_fraccion(s):
            if any(abs(b - v) <= 1e-9 * max(1, abs(v)) or abs(b + v) <= 1e-12 for b in libro):
                continue
            if any(abs(abs(b) - abs(v)) <= 1e-9 * max(1, abs(v)) for b in libro):
                continue
            if any(coincide(v, dec, c) for c in permitidos):
                continue
            # (4.1, app41-motor5: «1,5 %» is 1.5 — a value in %, above — and also the fraction 0.015 of the model or of
            # the book, as a model value's `libro` reads it, escrito_en_texto; the fraction takes no SI prefix. The
            # number as written still matches with a prefix, as before 4.1: «5 %» passes by a 5000 of the model)
            if fr is not None:
                d = dec + round(-math.log10(fr))
                if any(abs(abs(b) - abs(v * fr)) <= 1e-9 * max(1e-12, abs(v * fr)) for b in libro):
                    continue
                if any(coincide(v * fr, d, c, prefijos=False) for c in permitidos):
                    continue
            self.error(ruta, 'el número %s no está en los bloques del libro citados ni lo da el modelo (añada un «comprobar» o cite el bloque)' % s_)

    def contexto(self, ruta, obj, padre):
        """The context an element passes to its texts and children: cited blocks, allowed model numbers, fijar."""
        libro = list(padre.get('libro', ()))
        fijar = dict(padre.get('fijar', {}))
        valores = list(padre.get('valores', ()))
        if isinstance(obj, dict):
            libro += self.citar(ruta, obj.get('libro'))
            if 'fijar' in obj:
                f = obj['fijar']
                if not isinstance(f, dict):
                    self.error(ruta + '.fijar', 'debe ser un mapa valor: número')
                else:
                    for k, v in list(f.items()):
                        v = numero_de(v) if isinstance(v, str) else v
                        if k not in self.modelo.valores:
                            self.error(ruta + '.fijar', '«%s» no es un valor del modelo' % k)
                        elif isinstance(v, bool) or not isinstance(v, (int, float)):
                            self.error(ruta + '.fijar', '«%s» debe ser un número' % k)
                        else:
                            f[k] = v
                            fijar[k] = v
                            self.fijado(ruta + '.fijar', k, v, libro)
                    valores += [v for v in f.values() if isinstance(v, (int, float))]
            valores += self.comprobar(ruta, obj.get('comprobar'), fijar, libro)
        ev = self.modelo.evaluar(fijar)
        valores += [ev[k] for k in self.modelo.valores]
        # (checked where the values change: the file's root and every element with its own fijar)
        if self.modelo.ok and (not padre or (isinstance(obj, dict) and 'fijar' in obj)):
            for k in self.modelo.calculos:
                if not (isinstance(ev.get(k), float) and math.isfinite(ev[k])):
                    self.error(ruta, 'el cálculo %s no da un número finito con estos valores' % k)
        return {'libro': libro, 'fijar': fijar, 'valores': valores, 'extra': padre.get('extra', ())}

    def comprobar(self, ruta, lista, fijar, libro=()):
        if lista is None:
            return []
        if not isinstance(lista, list):
            self.error(ruta + '.comprobar', 'debe ser una lista')
            return []
        out = []
        for i, c in enumerate(lista):
            r = '%s.comprobar[%d]' % (ruta, i)
            if not isinstance(c, dict):
                self.error(r, 'debe ser { calculo: valor, con?, tol? }')
                continue
            con0 = c.get('con') or {}
            if not isinstance(con0, dict):
                self.error(r + '.con', 'debe ser un mapa valor: número')
                con0 = {}
            # (every number of a check is a number: a text that is one is converted, any other is said)
            con0 = {k: (numero_de(x) if isinstance(x, str) else x) for k, x in con0.items()}
            for k, x in con0.items():
                if x is None or isinstance(x, bool) or not isinstance(x, (int, float)):
                    self.error(r + '.con', '«%s» debe ser un número' % k)
            con0 = {k: x for k, x in con0.items() if isinstance(x, (int, float)) and not isinstance(x, bool)}
            con = dict(fijar)
            con.update(con0)
            for k, x in con0.items():
                self.fijado(r + '.con', k, x, libro)
            tol = numero_de(c.get('tol', 0.005))
            if tol is None or tol <= 0:
                self.error(r + '.tol', 'la tolerancia es un número positivo')
                tol = 0.005
            ev = self.modelo.evaluar(con)
            out += list(con0.values())
            for k, v in c.items():
                if k in ('con', 'tol'):
                    continue
                if k not in ev:
                    self.error(r, '«%s» no está en el modelo' % k)
                    continue
                v = numero_de(v) if isinstance(v, str) else v
                if v is None or isinstance(v, bool) or not isinstance(v, (int, float)):
                    self.error(r, '«%s» debe ser un número' % k)
                    continue
                real = ev[k]
                if not (isinstance(real, float) and math.isfinite(real)) or abs(real - v) > tol * max(abs(v), 1e-300):
                    self.error(r, 'el modelo da %s = %.6g, no %s (tol %g)' % (k, real, v, tol))
                out += [v, real]
        return out

    def ref_figura(self, ruta, clave, ctx):
        if clave is None:
            return None
        clave = str(clave)
        if clave not in self.citas:
            self.error(ruta, 'la figura «%s» no está en el mapa libro' % clave)
            return None
        self.citas_usadas.add(clave)
        if self.citas[clave]['tipo'] != 'figura':
            self.error(ruta, '«%s» no es una figura del libro' % clave)
            return None
        return clave

    def proyeccion(self, ruta, p, ctx):
        if p is None:
            return None
        if not self.claves(ruta, p, {'titulo', 'guion', 'si_algo_sale_raro', 'revelar', 'lecturas', 'trazas', 'minutos'}):
            return None
        out = {}
        if 'titulo' in p:
            out['titulo'] = self.texto(ruta + '.titulo', p['titulo'], ctx, PALABRAS['titulo'])
        for k in ('guion', 'si_algo_sale_raro'):
            if k in p:
                if not isinstance(p[k], list) or not p[k]:
                    self.error(ruta + '.' + k, 'debe ser una lista de textos')
                    continue
                out[k] = [self.texto('%s.%s[%d]' % (ruta, k, i), s, ctx, PALABRAS['explicacion']) for i, s in enumerate(p[k])]
        if 'revelar' in p:
            rv = []
            for i, x in enumerate(p['revelar'] or []):
                r = '%s.revelar[%d]' % (ruta, i)
                if not self.claves(r, x, {'texto', 'figura'}):
                    continue
                if ('texto' in x) == ('figura' in x):
                    self.error(r, 'un paso de revelar es { texto } o { figura }')
                    continue
                rv.append({'texto': self.texto(r + '.texto', x['texto'], ctx, PALABRAS['texto'])} if 'texto' in x else {'figura': self.ref_figura(r + '.figura', x['figura'], ctx)})
            out['revelar'] = rv
        if 'lecturas' in p:
            ls = []
            for i, x in enumerate(p['lecturas'] or []):
                r = '%s.lecturas[%d]' % (ruta, i)
                if not self.claves(r, x, {'fuente', 'magnitud', 'rotulo', 'cociente', 'signo'}, ('rotulo',)):
                    continue
                if 'cociente' in x:
                    q = x['cociente']
                    if not (isinstance(q, list) and len(q) == 2 and all(a in ('fnirsi-ch1', 'fnirsi-ch2') for a in q)):
                        self.error(r + '.cociente', 'debe ser [fnirsi-chN, fnirsi-chM]')
                    if x.get('signo', 1) not in (1, -1):
                        self.error(r + '.signo', 'signo es 1 o -1')
                    ls.append({'cociente': q, 'signo': x.get('signo', 1), 'rotulo': x['rotulo']})
                else:
                    f = x.get('fuente')
                    if f not in FUENTES_LECTURA:
                        self.error(r + '.fuente', 'fuente «%s» desconocida (%s)' % (f, ', '.join(FUENTES_LECTURA)))
                        continue
                    m = x.get('magnitud', FUENTES_LECTURA[f][0])
                    if m not in FUENTES_LECTURA[f]:
                        self.error(r + '.magnitud', '%s mide %s' % (f, ' o '.join(FUENTES_LECTURA[f])))
                    ls.append({'fuente': f, 'magnitud': m, 'rotulo': self.texto(r + '.rotulo', x['rotulo'], ctx, PALABRAS['titulo'])})
            out['lecturas'] = ls
        if 'trazas' in p:
            out['trazas'] = bool(p['trazas'])
        if 'minutos' in p:
            if not isinstance(p['minutos'], (int, float)) or not 0 < p['minutos'] <= 60:
                self.error(ruta + '.minutos', 'entre 0 y 60')
            out['minutos'] = p['minutos']
        return out


# ------------------------------------------------------------------ the compiler

class Compilador:
    def __init__(self):
        self.inf = Informe()
        self.ids = {}            # course → set of ids (the five files)
        self.cursos = {}         # course → compiled
        self.destinos = []       # (fichero, ruta, donde) checked once every course is read
        self.lecciones = self._lecciones()
        self.widgets = self._widgets()

    def _lecciones(self):
        try:
            with open(os.path.join(LIBRO, 'lecciones11', 'indice.json'), encoding='utf-8') as f:
                return set(json.load(f).get('lecciones', {}))
        except OSError:
            return set()

    def _widgets(self):
        try:
            import clases40_widgets  # noqa: PLC0415 — app40b's validators, optional
            return getattr(clases40_widgets, 'validar', None)
        except ImportError:
            return None

    # ---- ids

    def registrar_id(self, f, ruta, i):
        if not isinstance(i, str) or not ID.match(i):
            f.error(ruta, 'id «%s» no válido (minúsculas, cifras y guiones)' % i)
            return
        s = self.ids.setdefault(f.curso, {})
        if i in s:
            f.error(ruta, 'id «%s» repetido (ya está en %s)' % (i, s[i]))
        s[i] = '%s %s' % (f.nombre, ruta)

    # ---- shared pieces

    def opciones(self, f, ruta, lista, ctx, con_error):
        if not isinstance(lista, list) or not 2 <= len(lista) <= 5:
            f.error(ruta, 'entre 2 y 5 opciones')
            return []
        out = []
        bien = 0
        for i, o in enumerate(lista):
            r = '%s[%d]' % (ruta, i)
            if not f.claves(r, o, {'texto', 'bien', 'error', 'porque', 'libro'}, ('texto',)):
                continue
            c = f.contexto(r, o, ctx)
            x = {'texto': f.texto(r + '.texto', o['texto'], c, PALABRAS['opcion'])}
            if o.get('bien'):
                bien += 1
                x['bien'] = True
                if con_error and not o.get('porque'):
                    f.error(r, 'la opción correcta explica por qué (porque)')
            elif con_error:
                if not o.get('error'):
                    f.error(r, 'una opción incorrecta lleva «error» (id del catálogo del curso)')
                else:
                    x['error'] = o['error']
                    self.destinos.append((f, r + '.error', 'error:' + o['error']))
            if 'porque' in o:
                x['porque'] = f.texto(r + '.porque', o['porque'], c, PALABRAS['explicacion'])
            out.append(x)
        if bien != 1:
            f.error(ruta, 'exactamente una opción con bien: true (hay %d)' % bien)
        textos = [o.get('texto') for o in out]
        if len(set(textos)) != len(textos):
            f.error(ruta, 'opciones repetidas')
        return out

    def respuesta(self, f, ruta, r, ctx, semilla):
        """The auto-graded answer of an exam part: a model number or a derivation-style expression. `semilla` is the
        part's id: the seed of the points here and in the app (Problema.svelte), so both check at the same points."""
        if r is None:
            return None
        if not f.claves(ruta, r, {'tipo', 'calculo', 'unidad', 'tol', 'pide', 'esperada', 'equivalentes', 'errores', 'variables', 'limite', 'relaciones'}, ('tipo',)):
            return None
        if r['tipo'] == 'numero':
            if r.get('calculo') not in f.modelo.calculos and r.get('calculo') not in f.modelo.valores:
                f.error(ruta + '.calculo', '«%s» no está en el modelo' % r.get('calculo'))
                return None
            v = f.modelo.evaluar(ctx['fijar']).get(r['calculo'])
            if not (isinstance(v, float) and math.isfinite(v)):
                f.error(ruta, 'el cálculo no da un número finito')
            unidad = r.get('unidad', (f.modelo.calculos.get(r['calculo']) or f.modelo.valores.get(r['calculo']))['unidad'])
            tol = numero_de(r.get('tol', 0.02))
            if tol is None or tol <= 0:
                f.error(ruta + '.tol', 'la tolerancia es un número positivo')
                tol = 0.02
            return {'tipo': 'numero', 'calculo': r['calculo'], 'unidad': unidad, 'tol': tol}
        if r['tipo'] == 'expresion':
            variables = self.variables(f, ruta + '.variables', r.get('variables'), ctx)
            rel = self.relaciones(f, ruta + '.relaciones', r.get('relaciones'))
            paso = {'id': str(semilla), 'pide': r.get('pide'), 'esperada': r.get('esperada'), 'equivalentes': r.get('equivalentes') or [],
                    'errores': r.get('errores') or [], 'limite': r.get('limite'), 'relaciones': rel}
            if not isinstance(paso['esperada'], str):
                f.error(ruta, 'falta esperada')
                return None
            for m in sx.revisar_paso(paso, variables):
                f.error(ruta, m)
            out = {'tipo': 'expresion', 'variables': variables, 'esperada': paso['esperada'], 'equivalentes': paso['equivalentes']}
            if r.get('pide'):
                out['pide'] = r['pide']
            if r.get('limite'):
                out['limite'] = r['limite']
            if rel:
                out['relaciones'] = rel
            out['errores'] = [{'expr': e.get('expr'), 'explicacion': f.texto(ruta + '.errores', e.get('explicacion'), ctx, PALABRAS['explicacion'])} for e in paso['errores']]
            return out
        f.error(ruta + '.tipo', 'tipo es numero o expresion')
        return None

    def relaciones(self, f, ruta, rel):
        """Given relations (variable: expression); the symbolic checker binds them (clases40_expr.revisar_paso)."""
        if rel is None:
            return {}
        if not isinstance(rel, dict) or not all(isinstance(k, str) and isinstance(v, str) for k, v in rel.items()):
            f.error(ruta, 'un mapa variable: "expresión" (p. ej. g_m: "I_C/V_T")')
            return {}
        return dict(rel)

    def variables(self, f, ruta, vs, ctx):
        if not isinstance(vs, dict) or not vs:
            f.error(ruta, 'faltan las variables (nombre: {sim, unidad, min, max, escala?})')
            return {}
        out = {}
        for n, d in vs.items():
            r = ruta + '.' + str(n)
            if not f.claves(r, d, {'sim', 'nombre', 'unidad', 'min', 'max', 'escala', 'alias'}, ('min', 'max')):
                continue
            if d.get('escala', 'lin') not in ('lin', 'log'):
                f.error(r, 'escala es lin o log')
            if sx.dimension_de_unidad(d.get('unidad', '')) is None:
                f.error(r, 'unidad desconocida «%s»' % d.get('unidad'))
            # (min and max are numbers in the published file: a text that is a number is converted, any other is an
            # error here, never a string the app would compare as text; app40e, arreglo 1)
            lim = {}
            for k in ('min', 'max'):
                lim[k] = numero_de(d[k])
                if lim[k] is None:
                    f.error('%s.%s' % (r, k), '«%s» no es un número' % (d[k],))
            if lim['min'] is None or lim['max'] is None:
                continue
            x = {'unidad': d.get('unidad', ''), 'min': lim['min'], 'max': lim['max']}
            for k in ('sim', 'nombre', 'escala', 'alias'):
                if k in d:
                    x[k] = d[k]
            out[str(n)] = x
        return out

    def partes_examen(self, f, ruta, lista, ctx):
        if not isinstance(lista, list) or not lista:
            f.error(ruta, 'faltan las partes')
            return []
        out = []
        for i, p in enumerate(lista):
            r = '%s[%d]' % (ruta, i)
            if not f.claves(r, p, {'id', 'enunciado', 'libro', 'puntos', 'respuesta', 'rubrica', 'solucion', 'fijar', 'comprobar'}, ('id', 'enunciado', 'puntos', 'rubrica', 'solucion')):
                continue
            self.registrar_id(f, r + '.id', p['id'])
            c = f.contexto(r, p, ctx)
            if not c['libro']:
                f.error(r, 'cite el ejercicio del libro (libro)')
            x = {'id': p['id'], 'enunciado': f.texto(r + '.enunciado', p['enunciado'], c, 80), 'libro': f.citar(r, p.get('libro')),
                 'puntos': p['puntos'], 'solucion': f.texto(r + '.solucion', p['solucion'], c, 120)}
            if c['fijar']:
                x['fijar'] = c['fijar']
            if not isinstance(p['puntos'], (int, float)) or p['puntos'] <= 0:
                f.error(r + '.puntos', 'un número positivo')
            resp = self.respuesta(f, r + '.respuesta', p.get('respuesta'), c, p['id'])
            if resp:
                x['respuesta'] = resp
                if resp.get('tipo') == 'numero':
                    # (the criterion may say the tolerance as a percentage: «dentro del 5 %»)
                    c = dict(c)
                    c['valores'] = list(c['valores']) + [resp['tol'] * 100]
            rub = []
            total = 0
            for k, cr in enumerate(p.get('rubrica') or []):
                rr = '%s.rubrica[%d]' % (r, k)
                if not f.claves(rr, cr, {'id', 'criterio', 'puntos', 'auto'}, ('id', 'criterio', 'puntos')):
                    continue
                if not ID.match(str(cr['id'])):
                    f.error(rr, 'id no válido')
                if cr.get('auto') and not resp:
                    f.error(rr, 'un criterio auto necesita la «respuesta» de la parte')
                total += cr['puntos'] if isinstance(cr['puntos'], (int, float)) else 0
                y = {'id': cr['id'], 'criterio': f.texto(rr + '.criterio', cr['criterio'], c, 30), 'puntos': cr['puntos']}
                if cr.get('auto'):
                    y['auto'] = True
                rub.append(y)
            if len({y['id'] for y in rub}) != len(rub):
                f.error(r + '.rubrica', 'ids repetidos')
            if isinstance(p['puntos'], (int, float)) and abs(total - p['puntos']) > 1e-9:
                f.error(r + '.rubrica', 'los criterios suman %g y la parte vale %g' % (total, p['puntos']))
            if not any(not y.get('auto') for y in rub):
                f.aviso(r + '.rubrica', 'la rúbrica solo mira el número: añada criterios del planteamiento')
            x['rubrica'] = rub
            out.append(x)
        return out

    # ---- cards

    def tarjeta(self, f, ruta, t, ctx, clase):
        if not isinstance(t, dict) or 'tipo' not in t:
            f.error(ruta, 'una tarjeta lleva tipo')
            return None
        tipo = t['tipo']
        propias = {
            'explicacion': {'figura', 'esquema'},
            'deduccion': {'figura', 'supuestos', 'supuestos_enlace', 'variables', 'relaciones', 'pasos'},
            'ejemplo': {'enunciado', 'pasos', 'fases'},
            'estimar': {'objetivo', 'unidad', 'decadas', 'tolerancia', 'antes_de', 'comentarios'},
            'concepto': {'aviso', 'opciones', 'accion'},
        }
        if tipo in TIPOS_APP40B:
            permitidas = COMUNES | {'datos'}
        elif tipo in propias:
            permitidas = COMUNES | propias[tipo]
        else:
            f.error(ruta + '.tipo', 'tipo «%s» desconocido (%s)' % (tipo, ', '.join(TIPOS_PROPIOS + TIPOS_APP40B)))
            return None
        if not f.claves(ruta, t, permitidas, ('id', 'titulo')):
            return None
        self.registrar_id(f, ruta + '.id', t['id'])
        c = f.contexto(ruta, t, ctx)
        out = {'id': t['id'], 'tipo': tipo, 'titulo': f.texto(ruta + '.titulo', t['titulo'], c, PALABRAS['titulo'] + 6),
               'libro': f.citar(ruta, t.get('libro'))}
        if not c['libro']:
            f.error(ruta, 'cite algún bloque del libro (libro), aquí o en su bloque')
        if 'texto' in t:
            out['texto'] = f.texto(ruta + '.texto', t['texto'], c, PALABRAS['texto'])
        if 'fase' in t:
            out['fase'] = f.texto(ruta + '.fase', t['fase'], c, 3)
        if c['fijar'] != ctx.get('fijar', {}):
            out['fijar'] = c['fijar']
        if 'proyeccion' in t:
            out['proyeccion'] = f.proyeccion(ruta + '.proyeccion', t['proyeccion'], c)
        getattr(self, 't_' + tipo, self.t_widget)(f, ruta, t, c, out, clase)
        return out

    def t_explicacion(self, f, ruta, t, c, out, clase):
        if 'figura' in t:
            out['figura'] = f.ref_figura(ruta + '.figura', t['figura'], c)
        if 'esquema' in t:
            f.aviso(ruta + '.esquema', 'el esquema vivo de las lecciones 1.1 dentro de una clase llega en otra versión: use figura')
        if 'texto' not in t:
            f.error(ruta, 'una explicación lleva texto')

    def t_deduccion(self, f, ruta, t, c, out, clase):
        variables = self.variables(f, ruta + '.variables', t.get('variables'), c)
        out['variables'] = variables
        rel_ded = self.relaciones(f, ruta + '.relaciones', t.get('relaciones'))
        if 'figura' in t:
            out['figura'] = f.ref_figura(ruta + '.figura', t['figura'], c)
        if 'supuestos' in t:
            if not isinstance(t['supuestos'], list) or len(t['supuestos']) > 4:
                f.error(ruta + '.supuestos', 'una lista de hasta 4 textos')
            else:
                out['supuestos'] = [f.texto('%s.supuestos[%d]' % (ruta, i), s, c, 20) for i, s in enumerate(t['supuestos'])]
        if 'supuestos_enlace' in t:
            out['supuestos_enlace'] = t['supuestos_enlace']
            self.destinos.append((f, ruta + '.supuestos_enlace', 'bloque:' + str(t['supuestos_enlace'])))
        pasos = t.get('pasos')
        if not isinstance(pasos, list) or len(pasos) < 2:
            f.error(ruta + '.pasos', 'al menos 2 pasos')
            return
        ps = []
        pedidos = 0
        for i, p in enumerate(pasos):
            r = '%s.pasos[%d]' % (ruta, i)
            if not f.claves(r, p, {'id', 'titulo', 'texto', 'libro', 'expresion', 'pide', 'unidad', 'esperada', 'equivalentes', 'muestra', 'errores', 'pistas', 'solucion', 'limite', 'relaciones', 'fijar', 'comprobar'}, ('id', 'titulo')):
                continue
            self.registrar_id(f, r + '.id', p['id'])
            cp = f.contexto(r, p, c)
            x = {'id': p['id'], 'titulo': f.texto(r + '.titulo', p['titulo'], cp, PALABRAS['titulo'] + 6)}
            if 'texto' in p:
                x['texto'] = f.texto(r + '.texto', p['texto'], cp, PALABRAS['texto'])
            if p.get('libro'):
                x['libro'] = f.citar(r, p['libro'])
            if 'expresion' in p:
                # a given step: «lhs = rhs» or just an expression, shown written
                e = str(p['expresion'])
                lados = e.split('=')
                for lado in lados:
                    try:
                        sx.leer(lado, variables)
                    except sx.ErrorExpresion as err:
                        f.error(r + '.expresion', '«%s»: %s' % (lado.strip(), err))
                x['expresion'] = e
            if 'esperada' in p:
                pedidos += 1
                # (the derivation's relations, and the step's own over them: what the checker binds in this step)
                rel = dict(rel_ded)
                rel.update(self.relaciones(f, r + '.relaciones', p.get('relaciones')))
                paso = {'id': p['id'], 'pide': p.get('pide'), 'unidad': p.get('unidad'), 'esperada': p['esperada'],
                        'equivalentes': p.get('equivalentes') or [], 'errores': p.get('errores') or [], 'limite': p.get('limite'),
                        'relaciones': rel}
                for m in sx.revisar_paso(paso, variables):
                    f.error(r, m)
                if rel:
                    x['relaciones'] = rel
                if p.get('limite'):
                    for v, lim in p['limite'].items():
                        if lim not in ('infinito', 'cero'):
                            f.error(r + '.limite', '%s: infinito o cero' % v)
                for k in ('pide', 'unidad', 'esperada', 'limite'):
                    if p.get(k) is not None:
                        x[k] = p[k]
                x['equivalentes'] = paso['equivalentes']
                if 'muestra' in p:
                    if p['muestra'] not in [p['esperada']] + paso['equivalentes']:
                        f.error(r + '.muestra', 'debe ser la esperada o una de las equivalentes')
                    x['muestra'] = p['muestra']
                errs = []
                for k, e in enumerate(paso['errores']):
                    re_ = '%s.errores[%d]' % (r, k)
                    if not f.claves(re_, e, {'expr', 'titulo', 'explicacion', 'error'}, ('expr', 'explicacion')):
                        continue
                    y = {'expr': e['expr'], 'explicacion': f.texto(re_ + '.explicacion', e['explicacion'], cp, PALABRAS['explicacion'])}
                    if 'titulo' in e:
                        y['titulo'] = f.texto(re_ + '.titulo', e['titulo'], cp, PALABRAS['titulo'])
                    if 'error' in e:
                        y['error'] = e['error']
                        self.destinos.append((f, re_ + '.error', 'error:' + e['error']))
                    errs.append(y)
                x['errores'] = errs
                pistas = p.get('pistas') or []
                if not isinstance(pistas, list) or not pistas:
                    f.error(r + '.pistas', 'al menos una pista')
                    pistas = []
                x['pistas'] = [f.texto('%s.pistas[%d]' % (r, k), s, cp, PALABRAS['explicacion']) for k, s in enumerate(pistas)]
                x['solucion'] = f.texto(r + '.solucion', p.get('solucion'), cp, PALABRAS['explicacion'], obligatorio=True)
            elif any(k in p for k in ('pide', 'errores', 'pistas', 'equivalentes', 'solucion', 'relaciones')):
                f.error(r, 'un paso que se pide lleva esperada')
            ps.append(x)
        if not pedidos:
            f.error(ruta + '.pasos', 'una deducción pide al menos un paso (esperada)')
        out['pasos'] = ps

    def t_ejemplo(self, f, ruta, t, c, out, clase):
        out['enunciado'] = f.texto(ruta + '.enunciado', t.get('enunciado'), c, PALABRAS['texto'], obligatorio=True)
        pasos = t.get('pasos')
        if not isinstance(pasos, list) or len(pasos) < 2:
            f.error(ruta + '.pasos', 'al menos 2 pasos')
            return
        ps = []
        for i, p in enumerate(pasos):
            r = '%s.pasos[%d]' % (ruta, i)
            if not f.claves(r, p, {'texto', 'resultado', 'tol', 'libro'}, ('texto', 'resultado')):
                continue
            if p['resultado'] not in f.modelo.calculos and p['resultado'] not in f.modelo.valores:
                f.error(r + '.resultado', '«%s» no está en el modelo' % p['resultado'])
            cp = f.contexto(r, p, c)
            tol = numero_de(p.get('tol', 0.02))
            if tol is None or tol <= 0:
                f.error(r + '.tol', 'la tolerancia es un número positivo')
                tol = 0.02
            ps.append({'texto': f.texto(r + '.texto', p['texto'], cp, PALABRAS['texto']), 'resultado': p['resultado'], 'tol': tol})
        out['pasos'] = ps
        fases = t.get('fases')
        modos = [x.get('modo') for x in fases] if isinstance(fases, list) else []
        if modos != ['resuelto', 'huecos', 'solo']:
            f.error(ruta + '.fases', 'exactamente tres fases: resuelto, huecos, solo (en ese orden)')
            return
        fs = []
        for i, x in enumerate(fases):
            r = '%s.fases[%d]' % (ruta, i)
            f.claves(r, x, {'modo', 'huecos', 'fijar'})
            y = {'modo': x['modo']}
            fijar = dict(c['fijar'])
            for k, v in (x.get('fijar') or {}).items():
                v = numero_de(v)
                if k not in f.modelo.valores:
                    f.error(r + '.fijar', '«%s» no es un valor del modelo' % k)
                elif v is None:
                    f.error(r + '.fijar', '«%s» debe ser un número' % k)
                else:
                    fijar[k] = v
                    f.fijado(r + '.fijar', k, v, c['libro'])
            if x.get('fijar'):
                y['fijar'] = fijar
            ev = f.modelo.evaluar(fijar)
            for k, p in enumerate(ps):
                v = ev.get(p['resultado'])
                if not (isinstance(v, float) and math.isfinite(v)):
                    f.error(r, 'el paso %d no da un número finito con estos valores' % (k + 1))
            if x['modo'] == 'huecos':
                h = x.get('huecos')
                if not isinstance(h, list) or not h or any(not isinstance(k, int) or not 0 <= k < len(ps) for k in h):
                    f.error(r + '.huecos', 'índices (desde 0) de los pasos que se piden')
                else:
                    y['huecos'] = sorted(set(h))
                    if len(y['huecos']) == len(ps):
                        f.error(r + '.huecos', 'con todos los pasos como hueco es la fase «solo»')
            fs.append(y)
        out['fases'] = fs

    def t_estimar(self, f, ruta, t, c, out, clase):
        obj = t.get('objetivo')
        if obj not in f.modelo.calculos and obj not in f.modelo.valores:
            f.error(ruta + '.objetivo', '«%s» no está en el modelo' % obj)
            return
        v = f.modelo.evaluar(c['fijar']).get(obj)
        dec = t.get('decadas')
        if not (isinstance(dec, list) and len(dec) == 2 and all(isinstance(x, int) for x in dec) and dec[0] < dec[1]):
            f.error(ruta + '.decadas', '[mínima, máxima] en potencias de diez (enteros)')
            return
        tol = numero_de(t.get('tolerancia', 0.5))
        if tol is None or not 0 < tol <= 1.5:
            f.error(ruta + '.tolerancia', 'en décadas, entre 0 y 1,5')
        if isinstance(v, float) and math.isfinite(v) and v != 0:
            lv = math.log10(abs(v))
            if not dec[0] <= lv <= dec[1]:
                f.error(ruta + '.decadas', 'el objetivo (%.3g) queda fuera del deslizador' % v)
        else:
            f.error(ruta + '.objetivo', 'el objetivo no da un número finito distinto de cero')
        com = t.get('comentarios') or {}
        if not f.claves(ruta + '.comentarios', com, {'bien', 'alto', 'bajo'}, ('bien', 'alto', 'bajo')):
            return
        c2 = dict(c)
        c2['extra'] = ('estimacion', 'decadas')
        out.update({'objetivo': obj, 'unidad': t.get('unidad', ''), 'decadas': dec, 'tolerancia': tol,
                    'comentarios': {k: f.texto(ruta + '.comentarios.' + k, com[k], c2, PALABRAS['explicacion']) for k in ('bien', 'alto', 'bajo')}})
        if 'antes_de' in t:
            out['antes_de'] = t['antes_de']
            self.destinos.append((f, ruta + '.antes_de', 'tarjeta:' + str(t['antes_de'])))

    def t_concepto(self, f, ruta, t, c, out, clase):
        if 'aviso' in t:
            out['aviso'] = f.texto(ruta + '.aviso', t['aviso'], c, PALABRAS['titulo'])
        out['opciones'] = self.opciones(f, ruta + '.opciones', t.get('opciones'), c, True)
        if 'accion' in t:
            a = t['accion']
            if f.claves(ruta + '.accion', a, {'texto', 'ref'}, ('texto', 'ref')):
                if not str(a['ref']).startswith('#/'):
                    f.error(ruta + '.accion.ref', 'una ruta de la app (#/…)')
                out['accion'] = {'texto': f.texto(ruta + '.accion.texto', a['texto'], c, PALABRAS['titulo']), 'ref': a['ref']}

    def t_widget(self, f, ruta, t, c, out, clase):
        datos = t.get('datos')
        if datos is None:
            f.error(ruta, 'una tarjeta de %s lleva datos' % t['tipo'])
            return
        if datos == {} and f.d.get('estado') == 'final':
            f.error(ruta + '.datos', '«datos» vacío en un fichero con estado: final (una clase publicada no enseña tarjetas sin contenido)')
            out['datos'] = {}
            return
        if self.widgets is None:
            f.aviso(ruta, 'sin contenido/clases40_widgets.py: «datos» se copia sin comprobar')
            out['datos'] = datos
            return
        ctx = ContextoWidget(f, ruta, t, c)
        try:
            out['datos'] = self.widgets(t['tipo'], datos, ctx)
        except Exception as e:  # noqa: BLE001 — a fault of the validator is reported, not a crash
            f.error(ruta, 'el validador de %s falló: %s' % (t['tipo'], e))

    # ---- the class

    def clase(self, f):
        d = f.d
        f.claves('', d, {'curso', 'id', 'estado', 'titulo', 'minutos', 'libro', 'modelo', 'montaje', 'material', 'en_el_libro', 'pregunta_inicial', 'bloques', 'no_aplica'},
                 ('curso', 'id', 'estado', 'titulo', 'minutos', 'pregunta_inicial', 'bloques'))
        self.registrar_id(f, 'id', d.get('id'))
        ctx0 = f.contexto('', {}, {})
        out = {'id': d.get('id'), 'titulo': f.texto('titulo', d.get('titulo'), ctx0, PALABRAS['titulo']), 'minutos': d.get('minutos')}
        if not isinstance(d.get('minutos'), (int, float)) or not 50 <= d['minutos'] <= 60:
            f.error('minutos', 'una clase dura de 50 a 60 minutos')
        if 'montaje' in d:
            m = d['montaje']
            if f.claves('montaje', m, {'texto', 'figura', 'esquema', 'libro'}, ('texto',)):
                cm = f.contexto('montaje', m, ctx0)
                out['montaje'] = {'texto': f.texto('montaje.texto', m['texto'], cm, PALABRAS['texto']), 'libro': f.citar('montaje', m.get('libro'))}
                if 'figura' in m:
                    out['montaje']['figura'] = f.ref_figura('montaje.figura', m['figura'], cm)
                if 'esquema' in m:
                    f.aviso('montaje.esquema', 'el esquema vivo en el mapa llega en otra versión: use figura')
        if 'material' in d:
            out['material'] = f.texto_citado('material', d['material'], ctx0, PALABRAS['texto'])
        out['en_el_libro'] = self.enlaces_libro(f, 'en_el_libro', d.get('en_el_libro'), ctx0)
        # the question
        p = d.get('pregunta_inicial') or {}
        if f.claves('pregunta_inicial', p, {'texto', 'libro', 'respuesta', 'comparar_en', 'comparar'}, ('texto', 'respuesta')):
            cp = f.contexto('pregunta_inicial', p, ctx0)
            q = {'texto': f.texto('pregunta_inicial.texto', p['texto'], cp, PALABRAS['texto']), 'libro': f.citar('pregunta_inicial', p.get('libro'))}
            r = p['respuesta']
            if f.claves('pregunta_inicial.respuesta', r, {'tipo', 'unidad', 'opciones'}, ('tipo',)):
                if r['tipo'] == 'numero':
                    q['respuesta'] = {'tipo': 'numero', 'unidad': r.get('unidad', '')}
                elif r['tipo'] == 'opciones':
                    ops = []
                    for i, o in enumerate(r.get('opciones') or []):
                        if f.claves('pregunta_inicial.respuesta.opciones[%d]' % i, o, {'texto', 'bien'}, ('texto',)):
                            ops.append({'texto': f.texto('pregunta_inicial.respuesta.opciones[%d]' % i, o['texto'], cp, PALABRAS['opcion']), **({'bien': True} if o.get('bien') else {})})
                    if len(ops) < 2:
                        f.error('pregunta_inicial.respuesta.opciones', 'al menos 2 opciones')
                    q['respuesta'] = {'tipo': 'opciones', 'opciones': ops}
                elif r['tipo'] == 'texto':
                    q['respuesta'] = {'tipo': 'texto'}
                else:
                    f.error('pregunta_inicial.respuesta.tipo', 'numero, opciones o texto')
            if 'comparar_en' in p:
                q['comparar_en'] = p['comparar_en']
                self.destinos.append((f, 'pregunta_inicial.comparar_en', 'bloque:' + str(p['comparar_en'])))
            cmp = []
            for i, x in enumerate(p.get('comparar') or []):
                rr = 'pregunta_inicial.comparar[%d]' % i
                if not f.claves(rr, x, {'calculo', 'tarjeta', 'rotulo'}, ('rotulo',)):
                    continue
                if ('calculo' in x) == ('tarjeta' in x):
                    f.error(rr, '{calculo} o {tarjeta}')
                    continue
                if 'calculo' in x and x['calculo'] not in f.modelo.calculos and x['calculo'] not in f.modelo.valores:
                    f.error(rr + '.calculo', '«%s» no está en el modelo' % x['calculo'])
                if 'tarjeta' in x:
                    self.destinos.append((f, rr + '.tarjeta', 'tarjeta:' + str(x['tarjeta'])))
                cmp.append({k: x[k] for k in ('calculo', 'tarjeta') if k in x} | {'rotulo': f.texto(rr + '.rotulo', x['rotulo'], cp, PALABRAS['titulo'])})
            q['comparar'] = cmp
            out['pregunta_inicial'] = q
        # blocks
        bloques = d.get('bloques')
        if not isinstance(bloques, list) or not 4 <= len(bloques) <= 5:
            f.error('bloques', '3 o 4 bloques y el cierre al final')
            bloques = bloques if isinstance(bloques, list) else []
        bs = []
        tipos_vistos = set()
        suma = 0
        for i, b in enumerate(bloques):
            r = 'bloques[%d]' % i
            ultimo = i == len(bloques) - 1
            if not isinstance(b, dict):
                f.error(r, 'un bloque es un objeto')
                continue
            if ultimo:
                if b.get('id') != 'cierre':
                    f.error(r + '.id', 'el último bloque es el cierre (id: cierre)')
                x = self.cierre(f, r, b, ctx0)
            else:
                if b.get('id') == 'cierre':
                    f.error(r + '.id', 'el cierre va al final')
                if b.get('id') in RESERVADOS:
                    f.error(r + '.id', 'id reservado')
                x = self.bloque(f, r, b, ctx0, tipos_vistos)
            if x:
                suma += x.get('minutos') or 0
                bs.append(x)
        if isinstance(d.get('minutos'), (int, float)) and abs(suma - d['minutos']) > 5:
            f.error('minutos', 'los bloques suman %g min y la clase dice %g' % (suma, d['minutos']))
        out['bloques'] = bs
        # what every class has
        for tipo, minimo in (('deduccion', 1), ('ejemplo', 1), ('estimar', 1), ('concepto', 2)):
            n = sum(1 for b in bs for t in b.get('tarjetas', []) if t['tipo'] == tipo)
            if n < minimo:
                f.error('bloques', 'una clase tiene al menos %d tarjeta(s) %s (tiene %d)' % (minimo, tipo, n))
        na = d.get('no_aplica') or {}
        if not isinstance(na, dict):
            f.error('no_aplica', 'un mapa función: por qué')
            na = {}
        for k in na:
            if k not in FUNCIONES_DONDE_TEMA:
                f.error('no_aplica.' + k, 'función desconocida (%s)' % ', '.join(FUNCIONES_DONDE_TEMA))
        hay_proy = any(b.get('proyeccion') for b in bs) or any(t.get('proyeccion') for b in bs for t in b.get('tarjetas', []))
        for k in FUNCIONES_DONDE_TEMA:
            tiene = hay_proy if k == 'proyeccion' else k in tipos_vistos
            if tiene and k in na:
                f.error('no_aplica.' + k, 'la clase sí tiene %s' % k)
            if not tiene and k not in na:
                f.error('no_aplica', 'la clase no tiene %s: diga por qué en no_aplica.%s' % (k, k))
            if not tiene and k in na:
                if not isinstance(na[k], str) or len(na[k].split()) < 4:
                    f.error('no_aplica.' + k, 'explique por qué (una frase)')
        out['no_aplica'] = {k: f.texto('no_aplica.' + k, v, ctx0, PALABRAS['explicacion']) for k, v in na.items() if k in FUNCIONES_DONDE_TEMA}
        return out

    def bloque(self, f, r, b, ctx0, tipos_vistos):
        if not f.claves(r, b, {'id', 'titulo', 'minutos', 'resumen', 'libro', 'tarjetas', 'comprobacion', 'proyeccion', 'fijar', 'comprobar'}, ('id', 'titulo', 'minutos', 'resumen', 'tarjetas', 'comprobacion')):
            return None
        self.registrar_id(f, r + '.id', b['id'])
        c = f.contexto(r, b, ctx0)
        x = {'id': b['id'], 'titulo': f.texto(r + '.titulo', b['titulo'], c, PALABRAS['titulo']), 'minutos': b['minutos'],
             'resumen': f.texto(r + '.resumen', b['resumen'], c, PALABRAS['titulo']), 'libro': f.citar(r, b.get('libro'))}
        if not isinstance(b['minutos'], (int, float)) or not 10 <= b['minutos'] <= 15:
            f.error(r + '.minutos', 'un bloque dura de 10 a 15 minutos')
        ts = []
        for k, t in enumerate(b.get('tarjetas') or []):
            y = self.tarjeta(f, '%s.tarjetas[%d]' % (r, k), t, c, None)
            if y:
                ts.append(y)
                tipos_vistos.add(y['tipo'])
        if not ts:
            f.error(r + '.tarjetas', 'un bloque tiene tarjetas')
        x['tarjetas'] = ts
        comp = b.get('comprobacion')
        t = next((t for t in ts if t['id'] == comp), None)
        if t is None:
            f.error(r + '.comprobacion', '«%s» no es una tarjeta del bloque' % comp)
        elif t['tipo'] == 'explicacion':
            f.error(r + '.comprobacion', 'la comprobación del bloque es una tarjeta que se responde (no una explicación)')
        x['comprobacion'] = comp
        if 'proyeccion' in b:
            x['proyeccion'] = f.proyeccion(r + '.proyeccion', b['proyeccion'], c)
        return x

    def cierre(self, f, r, b, ctx0):
        if not f.claves(r, b, {'id', 'titulo', 'minutos', 'resumen', 'libro', 'problema', 'resumen_final', 'proyeccion', 'fijar', 'comprobar'}, ('id', 'titulo', 'minutos', 'resumen', 'problema', 'resumen_final')):
            return None
        self.registrar_id(f, r + '.id', b['id'])
        c = f.contexto(r, b, ctx0)
        x = {'id': 'cierre', 'titulo': f.texto(r + '.titulo', b['titulo'], c, PALABRAS['titulo']), 'minutos': b['minutos'],
             'resumen': f.texto(r + '.resumen', b['resumen'], c, PALABRAS['titulo']), 'libro': f.citar(r, b.get('libro'))}
        if not isinstance(b['minutos'], (int, float)) or not 5 <= b['minutos'] <= 10:
            f.error(r + '.minutos', 'el cierre dura de 5 a 10 minutos')
        p = b['problema']
        if f.claves(r + '.problema', p, {'enunciado', 'libro', 'partes', 'figura', 'fijar', 'comprobar'}, ('enunciado', 'partes')):
            cp = f.contexto(r + '.problema', p, c)
            x['problema'] = {'enunciado': f.texto(r + '.problema.enunciado', p['enunciado'], cp, 120), 'libro': f.citar(r + '.problema', p.get('libro')),
                             'partes': self.partes_examen(f, r + '.problema.partes', p['partes'], cp)}
            if 'figura' in p:
                x['problema']['figura'] = f.ref_figura(r + '.problema.figura', p['figura'], cp)
        rf = b['resumen_final']
        if f.claves(r + '.resumen_final', rf, {'respuesta', 'ideas', 'libro'}, ('respuesta', 'ideas')):
            cr = f.contexto(r + '.resumen_final', rf, c)
            ideas = rf['ideas'] if isinstance(rf['ideas'], list) else []
            if not 1 <= len(ideas) <= 4:
                f.error(r + '.resumen_final.ideas', 'de 1 a 4 ideas')
            x['resumen_final'] = {'respuesta': f.texto(r + '.resumen_final.respuesta', rf['respuesta'], cr, PALABRAS['texto']),
                                  'ideas': [{'titulo': f.texto('%s.resumen_final.ideas[%d].titulo' % (r, k), i.get('titulo'), cr, PALABRAS['titulo'], True),
                                             'texto': f.texto('%s.resumen_final.ideas[%d].texto' % (r, k), i.get('texto'), cr, PALABRAS['explicacion'], True)}
                                            for k, i in enumerate(ideas) if isinstance(i, dict)]}
        if 'proyeccion' in b:
            x['proyeccion'] = f.proyeccion(r + '.proyeccion', b['proyeccion'], c)
        return x

    # ---- the other four files

    def errores(self, f):
        d = f.d
        f.claves('', d, {'curso', 'estado', 'libro', 'errores'}, ('curso', 'estado', 'errores'))
        ctx0 = f.contexto('', {}, {})
        out = []
        for i, e in enumerate(d.get('errores') or []):
            r = 'errores[%d]' % i
            if not f.claves(r, e, {'id', 'nombre', 'explicacion', 'libro', 'reaparece'}, ('id', 'nombre', 'explicacion', 'libro', 'reaparece')):
                continue
            self.registrar_id(f, r + '.id', e['id'])
            c = f.contexto(r, e, ctx0)
            ra = []
            for k, x in enumerate(e['reaparece'] or []):
                rr = '%s.reaparece[%d]' % (r, k)
                if not f.claves(rr, x, {'donde', 'texto'}, ('donde', 'texto')):
                    continue
                self.destinos.append((f, rr + '.donde', 'donde:' + str(x['donde'])))
                ra.append({'donde': x['donde'], 'texto': f.texto(rr + '.texto', x['texto'], c, PALABRAS['titulo'])})
            if not ra:
                f.error(r + '.reaparece', 'al menos un sitio donde vuelve a salir')
            out.append({'id': e['id'], 'nombre': f.texto(r + '.nombre', e['nombre'], c, 8), 'explicacion': f.texto(r + '.explicacion', e['explicacion'], c, PALABRAS['explicacion']),
                        'libro': f.citar(r, e['libro']), 'reaparece': ra})
        if not out:
            f.error('errores', 'el catálogo está vacío')
        return {'errores': out}

    def diagnostico(self, f):
        d = f.d
        f.claves('', d, {'curso', 'estado', 'titulo', 'minutos', 'libro', 'modelo', 'preguntas'}, ('curso', 'estado', 'titulo', 'minutos', 'preguntas'))
        ctx0 = f.contexto('', {}, {})
        qs = []
        for i, q in enumerate(d.get('preguntas') or []):
            r = 'preguntas[%d]' % i
            if isinstance(q, dict) and q.get('tipo') not in ('concepto', 'estimar'):
                f.error(r + '.tipo', 'concepto o estimar')
                continue
            y = self.tarjeta(f, r, q, ctx0, None)
            if y:
                qs.append(y)
        if not 5 <= len(qs) <= 10:
            f.error('preguntas', 'de 5 a 10 preguntas (hay %d)' % len(qs))
        return {'titulo': f.texto('titulo', d.get('titulo'), ctx0, PALABRAS['titulo']), 'minutos': d.get('minutos'), 'preguntas': qs}

    def examen(self, f):
        d = f.d
        f.claves('', d, {'curso', 'estado', 'titulo', 'minutos', 'libro', 'modelo', 'enunciado', 'figura', 'partes'}, ('curso', 'estado', 'titulo', 'minutos', 'enunciado', 'partes'))
        ctx0 = f.contexto('', {}, {})
        if not isinstance(d.get('minutos'), (int, float)) or not 15 <= d['minutos'] <= 180:
            f.error('minutos', 'de 15 a 180 minutos')
        out = {'titulo': f.texto('titulo', d.get('titulo'), ctx0, PALABRAS['titulo']), 'minutos': d.get('minutos'),
               'enunciado': f.texto_citado('enunciado', d.get('enunciado'), ctx0, 150), 'partes': self.partes_examen(f, 'partes', d.get('partes'), ctx0)}
        if not 3 <= len(out['partes']) <= 8:
            f.error('partes', 'de 3 a 8 partes')
        if 'figura' in d:
            out['figura'] = f.ref_figura('figura', d['figura'], ctx0)
        return out

    def enlaces_libro(self, f, ruta, lista, ctx):
        """Links to the reader («En el libro»): [{ texto, ref: "capNN#n" | "capNN#ejercicios" }], each block cited in the
        file's map. Used by the class's map and (app40f) by a project's stage."""
        enl = []
        if lista is not None and not isinstance(lista, list):
            f.error(ruta, 'una lista de { texto, ref }')
            return enl
        # (app40g: each link's text is unique in its list — two links that read the same cannot be told apart)
        vistos = {}
        for i, e in enumerate(lista or []):
            r = '%s[%d]' % (ruta, i)
            if not f.claves(r, e, {'texto', 'ref'}, ('texto', 'ref')):
                continue
            tx = re.sub(r'\s+', ' ', str(e['texto'])).strip()
            if tx in vistos:
                f.error(r + '.texto', 'el mismo texto que %s[%d]: cada enlace dice algo distinto' % (ruta, vistos[tx]))
            vistos.setdefault(tx, i)
            ref = str(e['ref'])
            m = re.match(r'^([A-Za-z0-9-]+)#(ejercicios|\d+)$', ref)
            if not m or not parte(m.group(1)):
                f.error(r + '.ref', '«capNN#n» o «capNN#ejercicios»')
                continue
            if m.group(2) == 'ejercicios':
                bl = parte(m.group(1))['bloques']
                k = next((k for k, b in enumerate(bl) if b.get('t') == 'ejercicios'), None)
                if k is None:
                    f.error(r + '.ref', 'el capítulo no tiene ejercicios')
                    continue
                destino = {'parte': m.group(1), 'ancla': (bl[k]['items'][0].get('label') if bl[k].get('items') else '') or ancla_de('%s#%d' % (m.group(1), k))}
            else:
                if ref not in f.citas:
                    f.error(r + '.ref', '«%s» no está en el mapa libro' % ref)
                    continue
                f.citas_usadas.add(ref)
                destino = {'parte': m.group(1), 'ancla': f.citas[ref]['ancla']}
            enl.append({'texto': f.texto(r + '.texto', e['texto'], ctx, PALABRAS['titulo']), **destino})
        return enl

    def proyecto(self, f):
        d = f.d
        f.claves('', d, {'curso', 'estado', 'titulo', 'libro', 'modelo', 'texto', 'etapas'}, ('curso', 'estado', 'titulo', 'texto', 'etapas'))
        ctx0 = f.contexto('', {}, {})
        es = []
        etapas = d.get('etapas') or []
        for i, e in enumerate(etapas):
            r = 'etapas[%d]' % i
            if not f.claves(r, e, {'id', 'titulo', 'texto', 'libro', 'lecciones', 'clase', 'practicas', 'recetas', 'etapa11', 'en_el_libro', 'comprobar', 'medida', 'final', 'fijar'}, ('id', 'titulo', 'texto', 'comprobar')):
                continue
            self.registrar_id(f, r + '.id', e['id'])
            # (the stage's `comprobar` is its checklist, not the model's checks)
            c = f.contexto(r, {k: v for k, v in e.items() if k != 'comprobar'}, ctx0)
            if not c['libro']:
                f.error(r, 'cite el libro (libro)')
            y = {'id': e['id'], 'titulo': f.texto(r + '.titulo', e['titulo'], c, PALABRAS['titulo']), 'texto': f.texto(r + '.texto', e['texto'], c, PALABRAS['texto']),
                 'libro': f.citar(r, e.get('libro'))}
            for k, lec in enumerate(e.get('lecciones') or []):
                if self.lecciones and lec not in self.lecciones:
                    f.error('%s.lecciones[%d]' % (r, k), 'la lección «%s» no está en el índice de lecciones' % lec)
            y['lecciones'] = list(e.get('lecciones') or [])
            if 'clase' in e:
                y['clase'] = e['clase']
                self.destinos.append((f, r + '.clase', 'bloque:' + str(e['clase'])))
            prs = e.get('practicas') or []
            if any(not isinstance(n, int) or not 1 <= n <= 12 for n in prs):
                f.error(r + '.practicas', 'números de práctica del capítulo 21 (1–12)')
            y['practicas'] = prs
            y['recetas'] = list(e.get('recetas') or [])
            if 'etapa11' in e:
                y['etapa11'] = e['etapa11']
            # (app40f: the stage's own links to the reader, for sections that have no lesson: 48.13, D.4)
            if 'en_el_libro' in e:
                y['en_el_libro'] = self.enlaces_libro(f, r + '.en_el_libro', e['en_el_libro'], c)
            chk = []
            for k, x in enumerate(e['comprobar'] or []):
                rr = '%s.comprobar[%d]' % (r, k)
                if f.claves(rr, x, {'id', 'texto'}, ('id', 'texto')):
                    if not ID.match(str(x['id'])):
                        f.error(rr, 'id no válido')
                    chk.append({'id': x['id'], 'texto': f.texto(rr + '.texto', x['texto'], c, PALABRAS['titulo'])})
            if not chk:
                f.error(r + '.comprobar', 'al menos una cosa que marcar')
            y['comprobar'] = chk
            if 'medida' in e:
                m = e['medida']
                # (app40g: no «tol» — the app sets the measurement beside the model and gives no verdict, so a
                # tolerance would be written and never used; the stage's text says what the difference means)
                if isinstance(m, dict) and 'tol' in m:
                    f.error(r + '.medida.tol', '«tol» no vale aquí: la app pone la medida junto al modelo y no da veredicto; diga en el texto de la etapa qué significa la diferencia')
                    m = {k: v for k, v in m.items() if k != 'tol'}
                if f.claves(r + '.medida', m, {'texto', 'unidad', 'calculo'}, ('texto', 'unidad')):
                    z = {'texto': f.texto(r + '.medida.texto', m['texto'], c, PALABRAS['titulo']), 'unidad': m['unidad']}
                    if 'calculo' in m:
                        if m['calculo'] not in f.modelo.calculos and m['calculo'] not in f.modelo.valores:
                            f.error(r + '.medida.calculo', '«%s» no está en el modelo' % m['calculo'])
                        z['calculo'] = m['calculo']
                    y['medida'] = z
            if e.get('final'):
                y['final'] = True
                if i != len(etapas) - 1:
                    f.error(r + '.final', 'la etapa final es la última')
            es.append(y)
        if not es or not es[-1].get('final'):
            f.error('etapas', 'la última etapa lleva final: true (todo funcionando)')
        return {'titulo': f.texto('titulo', d.get('titulo'), ctx0, PALABRAS['titulo']), 'texto': f.texto_citado('texto', d.get('texto'), ctx0, PALABRAS['texto']), 'etapas': es}

    # ---- a course

    def curso(self, curso, carpeta=None, temario=False):
        """A course's class (4.0), or (4.1, `temario`) a chapter's class: `curso` is then the book part («cap01»,
        «apK», «consola-nes», «brymen»), the files are contenido/clases41/<parte>*.yaml and say `parte:` instead of
        `curso:`. Everything else — the five files, their checks, the ids, the stores — is the same: the part is the
        class's key, as the course id is a course class's."""
        datos = {}
        for cual in FICHEROS:
            ruta = os.path.join(carpeta or FUENTES, '%s%s.yaml' % (curso, SUFIJO[cual]))
            if not os.path.exists(ruta):
                continue
            try:
                with open(ruta, encoding='utf-8') as fh:
                    datos[cual] = yaml.load(fh, Loader=CargadorYAML)  # noqa: S506 — a SafeLoader subclass
            except yaml.YAMLError as e:
                self.inf.error(os.path.basename(ruta), '', 'YAML no válido: %s' % e)
        if not datos:
            return None
        if 'clase' not in datos:
            self.inf.error('%s.yaml' % curso, '', 'falta la clase %s' % ('del capítulo' if temario else 'del curso'))
            return None
        faltan = [c for c in FICHEROS if c not in datos]
        if faltan:
            self.inf.aviso('%s.yaml' % curso, '', 'faltan ficheros %s: %s' % ('de la clase' if temario else 'del curso', ', '.join(faltan)))
        if temario:
            # (4.1: a chapter file names its part; inside, it is read as a course file whose «curso» is the part)
            for cual, d in list(datos.items()):
                nombre = '%s%s.yaml' % (curso, SUFIJO[cual])
                if not isinstance(d, dict):
                    continue
                if 'curso' in d:
                    self.inf.error(nombre, 'curso', 'un fichero del temario dice «parte: %s», no «curso» (sus cursos salen de cursos.ts)' % curso)
                if d.get('parte') != curso:
                    self.inf.error(nombre, 'parte', 'debe ser «%s» (el nombre del fichero)' % curso)
                datos[cual] = {('curso' if k == 'parte' else k): v for k, v in d.items() if k != 'curso'}
                datos[cual]['curso'] = curso
            out = {'version': 1, 'curso': curso, 'nombreCurso': nombre_parte(curso), 'tipo': 'capitulo', 'parte': curso, 'cursos': tem.cursos_de_parte(curso)}
        else:
            out = {'version': 1, 'curso': curso, 'nombreCurso': CURSOS[curso]}
        ficheros = {}
        estados = []
        for cual, d in datos.items():
            f = Fichero(self, curso, cual, d)
            ficheros[cual] = f
            if not isinstance(d, dict):
                f.error('', 'el fichero debe ser un objeto')
                continue
            if d.get('curso') != curso and not temario:
                f.error('curso', 'debe ser «%s» (el nombre del fichero)' % curso)
            if d.get('estado') not in ('borrador', 'final'):
                f.error('estado', 'borrador o final')
            estados.append(d.get('estado'))
            out[cual] = getattr(self, cual)(f)
            if cual != 'errores':
                out[cual]['modelo'] = f.modelo.json()
            out[cual]['estado'] = d.get('estado')
        out['estado'] = 'final' if estados and all(e == 'final' for e in estados) else 'borrador'
        # the citations, together (the app looks them up by key)
        libro = {}
        for cual, f in ficheros.items():
            for k, v in f.citas.items():
                libro[k] = {x: v[x] for x in ('cita', 'parte', 'bloque', 'tipo', 'ancla', 'donde')}
                if k not in f.citas_usadas:
                    f.aviso('libro.' + k, 'ningún elemento cita este bloque')
                b = bloque(k)
                if b and b.get('t') == 'figura':
                    libro[k]['figura'] = {'src': b.get('src'), 'num': b.get('num'), 'pie': plano(b.get('pie')), 'label': b.get('label')}
        out['libro'] = libro
        self.cursos[curso] = (out, ficheros)
        return out

    def destinos_ok(self):
        """Cross references, once every course is read: misconception ids, blocks, cards, places of «reaparece»."""
        for f, ruta, d in self.destinos:
            curso = f.curso
            out, _ = self.cursos.get(curso, (None, None))
            if out is None:
                continue
            tipo, _, valor = d.partition(':')
            if tipo == 'error':
                ids = {e['id'] for e in (out.get('errores') or {}).get('errores', [])}
                if valor not in ids:
                    f.error(ruta, 'el error «%s» no está en el catálogo del curso (%s.errores.yaml)' % (valor, curso))
            elif tipo == 'bloque':
                ids = {b['id'] for b in (out.get('clase') or {}).get('bloques', [])}
                if valor not in ids:
                    f.error(ruta, '«%s» no es un bloque de la clase' % valor)
            elif tipo == 'tarjeta':
                ids = {t['id'] for b in (out.get('clase') or {}).get('bloques', []) for t in b.get('tarjetas', [])}
                if valor not in ids:
                    f.error(ruta, '«%s» no es una tarjeta de la clase' % valor)
            elif tipo == 'donde':
                self.donde_ok(f, ruta, valor)
        # misconceptions no option uses
        for curso, (out, fs) in self.cursos.items():
            usados = {d.partition(':')[2] for f, _, d in self.destinos if f.curso == curso and d.startswith('error:')}
            for e in (out.get('errores') or {}).get('errores', []):
                if e['id'] not in usados:
                    fs['errores'].aviso('errores.' + e['id'], 'ninguna opción ni error típico usa este error')

    def donde_ok(self, f, ruta, donde):
        tipo, _, resto = donde.partition(':')
        if tipo == 'clase':
            curso, _, dentro = resto.partition('/')
            # (4.1: a chapter class of the syllabus, «clase:cap01/…», is a destination too)
            if curso not in CURSOS and curso not in TODAS_LAS_PARTES:
                f.error(ruta, 'curso o parte del temario «%s» desconocido' % curso)
                return
            if curso not in self.cursos:
                # (4.1, app41-motor4: said apart — a class of the syllabus still to be written, or a course without its
                # class —, so the test that asks for 0 warnings can tell the user which classes are pending)
                f.aviso(ruta, '«%s» aún no tiene clase (%s)' % (curso, 'clase del temario por escribir' if curso in TODAS_LAS_PARTES else 'curso sin clase'))
                return
            if dentro:
                ids = self.ids.get(curso, {})
                if dentro not in ids:
                    f.error(ruta, '«%s» no está en la clase de %s' % (dentro, curso))
        elif tipo == 'leccion':
            if self.lecciones and resto not in self.lecciones:
                f.error(ruta, 'la lección «%s» no está en el índice de lecciones' % resto)
        elif tipo == 'libro':
            if bloque(resto) is None:
                f.error(ruta, 'el bloque «%s» no existe' % resto)
        elif tipo in ('examen', 'diagnostico', 'proyecto'):
            curso, _, dentro = resto.partition('/')
            if curso not in CURSOS and curso not in TODAS_LAS_PARTES:
                f.error(ruta, 'curso o parte del temario «%s» desconocido' % curso)
            elif curso in self.cursos and dentro and dentro not in self.ids.get(curso, {}):
                f.error(ruta, '«%s» no está en %s de %s' % (dentro, tipo, curso))
        else:
            f.error(ruta, 'donde: clase:, leccion:, libro:, examen:, diagnostico: o proyecto:')


TODAS_LAS_PARTES = set(tem.partes())


@functools.lru_cache(maxsize=None)
def _partes_extra():
    try:
        with open(os.path.join(LIBRO, 'lecciones11', 'partes.json'), encoding='utf-8') as fh:
            return json.load(fh).get('partes') or {}
    except OSError:
        return {}


@functools.lru_cache(maxsize=None)
def _indice_libro():
    try:
        with open(os.path.join(LIBRO, 'indice.json'), encoding='utf-8') as fh:
            return json.load(fh).get('partes') or {}
    except OSError:
        return {}


def nombre_parte(p):
    """«Capítulo 1 · Fundamentos de Electricidad y Teoría de Circuitos», «Apéndice K · …», «Consola · NES»,
    «Instrumento · Aprenda a usar el Brymen BM869s» (the names the app gives the parts: lib/datos.ts rotuloParte)."""
    i = _indice_libro().get(p) or _partes_extra().get(p) or {}
    titulo = (i.get('titulo') or p).split(' — ')[0]
    tipo = i.get('tipo')
    if tipo == 'capitulo' and i.get('num') is not None:
        return 'Capítulo %s · %s' % (i['num'], titulo)
    if tipo == 'apendice' and i.get('num') is not None:
        return 'Apéndice %s · %s' % (i['num'], titulo)
    if tipo == 'consola':
        return 'Consola · %s' % titulo
    if tipo == 'instrumento':
        return 'Instrumento · %s' % titulo
    return titulo


class ContextoWidget:
    """What app40b's validators get (CONTRATO_CLASES.md §5.1)."""

    def __init__(self, f, ruta, tarjeta, ctx):
        self._f = f
        self._ctx = ctx
        self.curso = f.curso
        self.ruta = ruta
        self.tarjeta = tarjeta
        ruta_ref = os.path.join(LIBRO, 'banco-referencia.json')
        self.banco_referencia = None
        if os.path.exists(ruta_ref):
            with open(ruta_ref, encoding='utf-8') as fh:
                self.banco_referencia = json.load(fh)

    def error(self, msg):
        self._f.error(self.ruta + '.datos', msg)

    def aviso(self, msg):
        self._f.aviso(self.ruta + '.datos', msg)

    def cita(self, clave):
        ok = clave in self._f.citas
        if ok:
            self._f.citas_usadas.add(clave)
        return ok

    def bloque(self, clave):
        return bloque(clave)

    def texto_bloque(self, clave):
        return texto_bloque(bloque(clave))

    def evaluar(self, expr, fijar=None):
        f2 = dict(self._ctx['fijar'])
        f2.update(fijar or {})
        return self._f.modelo.expresion(expr, f2)

    def valores(self, fijar=None):
        f2 = dict(self._ctx['fijar'])
        f2.update(fijar or {})
        return self._f.modelo.evaluar(f2)

    def escrito_en_libro(self, valor, unidad, libro=()):
        """How a cited block (the element's, its parents' or these) writes this value with its unit, or None: the same
        rule as a model value's `libro` (§2.3; app40e, arreglo 2): «0,55 a 0,70 V» gives 0.55 V and 0.7 V as written,
        «1,7 pF» gives 1.7e-12 F; a dimensionless value never takes a prefix, «5 %» is 0.05."""
        claves = list(self._ctx['libro']) + [k for k in libro if k in self._f.citas]
        for k in claves:
            if k in self._f.citas:
                e = escrito_en_texto(valor, unidad, self._f.citas[k]['texto'])
                if e is not None:
                    self._f.citas_usadas.add(k)
                    return e
        return None

    def numero_trazable(self, texto, libro=()):
        ctx = dict(self._ctx)
        ctx['libro'] = list(ctx['libro']) + [k for k in libro if k in self._f.citas]
        antes = len(self._f.inf.errores)
        self._f.numeros(self.ruta + '.datos', texto, ctx)
        nuevos = self._f.inf.errores[antes:]
        del self._f.inf.errores[antes:]
        return nuevos


def escribir(ruta, datos):
    txt = json.dumps(datos, ensure_ascii=False, indent=1, sort_keys=False) + '\n'
    if os.path.exists(ruta):
        with open(ruta, encoding='utf-8') as fh:
            if fh.read() == txt:
                return False
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    with open(ruta, 'w', encoding='utf-8') as fh:
        fh.write(txt)
    return True


def main(argv=None):
    ap = argparse.ArgumentParser(description='Compila las clases magistrales 4.0 (contenido/clases40/).')
    ap.add_argument('--comprobar', action='store_true', help='solo comprobar; no escribir')
    ap.add_argument('--solo', help='escribir solo este curso (y el índice)')
    ap.add_argument('--fuentes', help='carpeta de los YAML (por defecto contenido/clases40)')
    ap.add_argument('--salida', help='carpeta de salida (por defecto web/public/libro/clases40)')
    ap.add_argument('--fuentes41', help='(4.1) carpeta de los YAML del temario (por defecto contenido/clases41)')
    ap.add_argument('--salida41', help='(4.1) carpeta de salida del temario (por defecto web/public/libro/clases41; con --salida y sin esta, el temario no se escribe)')
    a = ap.parse_args(argv)
    global FUENTES, SALIDA, FUENTES41, SALIDA41
    if a.fuentes:
        FUENTES = os.path.abspath(a.fuentes)
    if a.salida:
        SALIDA = os.path.abspath(a.salida)
    if a.fuentes41:
        FUENTES41 = os.path.abspath(a.fuentes41)
    if a.salida41:
        SALIDA41 = os.path.abspath(a.salida41)
    # (4.1: with another output for the courses and none for the syllabus, the syllabus is checked, not written)
    escribir41 = not (a.salida and not a.salida41)
    if a.solo and a.solo not in CURSOS and a.solo not in TODAS_LAS_PARTES:
        print('clases40: «%s» no es un curso (%s) ni una parte del temario' % (a.solo, ', '.join(CURSOS)))
        return 1
    c = Compilador()
    if not os.path.isdir(FUENTES):
        print('clases40: no hay %s' % FUENTES)
        return 0
    for curso in CURSOS:
        c.curso(curso)
    # 4.1: the chapter classes (a file whose name is not a part of the syllabus is an error, not a silent skip)
    temario = []
    if os.path.isdir(FUENTES41):
        for n in sorted(os.listdir(FUENTES41)):
            if not n.endswith('.yaml'):
                continue
            base = n[:-5].split('.')[0]
            if base not in TODAS_LAS_PARTES:
                c.inf.error(n, '', '«%s» no es una parte del temario (web/src/lib/aprendizaje/cursos.ts; contenido/clases41_temario.py)' % base)
        for p in tem.partes():
            if c.curso(p, FUENTES41, temario=True):
                temario.append(p)
    c.destinos_ok()
    for x in c.inf.avisos:
        print('aviso: ' + x)
    if c.inf.errores:
        for x in c.inf.errores:
            print('error: ' + x)
        print('clases40: %d error(es); no se escribe nada' % len(c.inf.errores))
        return 1
    if a.comprobar:
        print('clases40: %d curso(s) correctos y %d clase(s) del temario (sin escribir)' % (len(c.cursos) - len(temario), len(temario)))
        return 0
    cambios = 0
    indice = {'version': 1, 'cursos': {}}
    for curso, (out, _) in c.cursos.items():
        if curso not in CURSOS:
            continue
        cl = out.get('clase') or {}
        indice['cursos'][curso] = {
            'id': cl.get('id'), 'titulo': cl.get('titulo'), 'minutos': cl.get('minutos'), 'estado': out['estado'],
            'bloques': len(cl.get('bloques', [])), 'tiene': [k for k in FICHEROS if k in out],
        }
        if not a.solo or a.solo == curso:
            cambios += escribir(os.path.join(SALIDA, curso + '.json'), out)
    cambios += escribir(os.path.join(SALIDA, 'indice.json'), indice)
    # 4.1: the syllabus — each chapter class, and an index with the classes and, per course, its classes in order
    if escribir41:
        ind41 = {'version': 1, 'clases': {}, 'cursos': {}}
        for p in temario:
            out = c.cursos[p][0]
            cl = out.get('clase') or {}
            ind41['clases'][p] = {
                'id': cl.get('id'), 'titulo': cl.get('titulo'), 'minutos': cl.get('minutos'), 'estado': out['estado'],
                'bloques': len(cl.get('bloques', [])), 'tiene': [k for k in FICHEROS if k in out], 'nombre': out['nombreCurso'],
                'cursos': out['cursos'],
            }
            if not a.solo or a.solo == p:
                cambios += escribir(os.path.join(SALIDA41, p + '.json'), out)
        for curso, ps in tem.TEMARIO.items():
            ind41['cursos'][curso] = [p for p in ps if p in ind41['clases']]
        cambios += escribir(os.path.join(SALIDA41, 'indice.json'), ind41)
        # (a part whose YAML was removed leaves no JSON behind: it would still open by its route. Only the files named
        # after a part of the syllabus are removed — never anything else in the folder)
        for p in sorted(TODAS_LAS_PARTES):
            viejo = os.path.join(SALIDA41, p + '.json')
            if p not in temario and os.path.isfile(viejo):
                os.remove(viejo)
                print('clases40: borrado %s (la parte ya no tiene clase en %s)' % (os.path.basename(viejo), FUENTES41))
                cambios += 1
    elif temario:
        print('clases40: el temario se ha comprobado pero no se escribe (--salida sin --salida41)')
    print('clases40: %d curso(s) y %d clase(s) del temario, %s' % (len(c.cursos) - len(temario), len(temario), '%d fichero(s) escritos' % cambios if cambios else 'sin cambios'))
    return 0


if __name__ == '__main__':
    sys.exit(main())
