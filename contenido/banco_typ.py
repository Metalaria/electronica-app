"""2.4: the book's appendix M takes its author's reference figures from Fuentes/datos/banco-referencia.json
through the helpers of Fuentes/plantilla/banco.typ (#cv, #cf, #cfde, #ch, #cel, #num-libro, #fecha-libro, and the
tables built with cols-banco / alin-banco / celdas-banco). The app's converter reads Typst source without running
it, so this expands those calls into the literal text Typst would print, before parsing.

It mirrors banco.typ: decimal comma, typographic minus joined to its number (U+2060), a narrow no-break space
between thousands in a number standing alone, a no-break space before a unit (none before «°»), «a» between the
ends of an interval, and dates as «2 de diciembre de 2026» («… al …» for a range). Anything it does not know is
left as it is, so the converter still reports it.
"""
import json
import os
import re

MESES = ('enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre',
         'noviembre', 'diciembre')


def cargar(fuentes):
    """The reference file, or None when the book has none (editions before 4.3)."""
    ruta = os.path.join(fuentes, 'datos', 'banco-referencia.json')
    if not os.path.exists(ruta):
        return None
    with open(ruta, encoding='utf-8') as f:
        return json.load(f)


def _miles(d):
    n = len(d)
    out = ''
    for i, c in enumerate(d):
        if i > 0 and (n - i) % 3 == 0:
            out += '\u202f'
        out += c
    return out


def num_libro(s):
    t = str(s)
    t = re.sub(r'(\d)\.(\d)', r'\1,\2', t)
    t = re.sub(r'(^|[\s(])-(\d)', '\\1\u2212\u2060\\2', t)
    t = re.sub(r'(^|[\s(+\u2060])(\d{4,})\b', lambda m: m.group(1) + _miles(m.group(2)), t)
    return t


def fecha_libro(iso):
    partes = []
    for f in str(iso).split('/'):
        a, m, d = f.split('-')
        partes.append(f'{int(d)} de {MESES[int(m) - 1]} de {a}')
    return ' al '.join(partes)


def _unidad(c):
    u = c.get('unidad', '')
    if not u:
        return ''
    return '°' if u == '°' else '\u00a0' + u


def esc(t):
    """Literal text for Typst markup (the converter unescapes these)."""
    return re.sub(r'([\\\[\]#*_$<>@`~])', r'\\\1', t)


def expandir(texto, banco):
    """`texto` with every banco.typ call written out; unchanged when the file does not import banco.typ."""
    if banco is None or 'plantilla/banco.typ' not in texto:
        return texto
    cif, tab, pra = banco['cifras'], banco['tablas'], banco['practicas']

    def cf(k):
        c = cif[k]
        v = num_libro(c['valor'])
        if 'hasta' in c:
            v += ' a ' + num_libro(c['hasta'])
        return v + _unidad(c)

    # the table of the ten practices (built with range() in apM.typ)
    def practicas(m):
        celdas = ['[Nº]', '[Práctica]', '[Qué enseña]']
        for n in range(1, 11):
            p = pra[f'pracM-{n}']
            celdas += [f'[M.{n}]', '[' + esc(p['titulo']) + ']', '[' + esc(p['ensena']) + ']']
        return m.group(1) + ', '.join(celdas) + ')'
    texto = re.sub(r'(#tabla\(\[[^\]]*\], columns: \(auto, auto, auto\), align: \(center, left, left\), )'
                   r'\[Nº\], \[Práctica\], \[Qué enseña\], \.\.range\(1, 11\)\.map\(n => \{.*?\}\)\.flatten\(\)\)',
                   practicas, texto, flags=re.S)

    # tables of the file: columns, alignment and cells
    def tabla(m):
        k = m.group(1)
        t = tab[k]
        celdas = [esc(num_libro(x)) for x in t['columnas'] + [c for fila in t['filas'] for c in fila]]
        return ', '.join('[' + c + ']' for c in celdas)
    texto = re.sub(r'\.\.celdas-banco\("([^"]+)"\)', tabla, texto)
    texto = re.sub(r'cols-banco\("([^"]+)"\)',
                   lambda m: '(' + ', '.join(['auto'] * len(tab[m.group(1)]['columnas'])) + ')', texto)
    texto = re.sub(r'alin-banco\("([^"]+)"\)',
                   lambda m: '(' + ', '.join(['left'] + ['right'] * (len(tab[m.group(1)]['columnas']) - 1)) + ')',
                   texto)

    # dates
    texto = re.sub(r'#fecha-libro\(tabla-banco\("([^"]+)"\)\.fecha\)', lambda m: fecha_libro(tab[m.group(1)]['fecha']), texto)
    texto = re.sub(r'#fecha-libro\(cifra\("([^"]+)"\)\.fecha\)', lambda m: fecha_libro(cif[m.group(1)]['fecha']), texto)
    texto = re.sub(r'#fecha-libro\(BANCO\.practicas\.at\("([^"]+)"\)\.fecha\)',
                   lambda m: fecha_libro(pra[m.group(1)]['fecha']), texto)
    texto = re.sub(r'#BANCO\.practicas\.at\("([^"]+)"\)\.no_comprobado\.join\("; "\)',
                   lambda m: esc('; '.join(pra[m.group(1)]['no_comprobado'])), texto)

    texto = texto.replace('#raw(BANCO.repositorio.nombre)', '#raw("' + banco['repositorio']['nombre'] + '")')

    # figures
    texto = re.sub(r'#cel\("([^"]+)", (\d+), (\d+)\)',
                   lambda m: esc(num_libro(tab[m.group(1)]['filas'][int(m.group(2))][int(m.group(3))])), texto)
    texto = re.sub(r'#cfde\("([^"]+)"\)', lambda m: esc('de ' + cf(m.group(1))), texto)
    texto = re.sub(r'#cf\("([^"]+)"\)', lambda m: esc(cf(m.group(1))), texto)
    texto = re.sub(r'#cv\("([^"]+)"\)', lambda m: esc(num_libro(cif[m.group(1)]['valor'])), texto)
    texto = re.sub(r'#ch\("([^"]+)"\)', lambda m: esc(num_libro(cif[m.group(1)]['hasta'])), texto)
    texto = re.sub(r'#num-libro\("([^"]+)"\)', lambda m: esc(num_libro(m.group(1))), texto)
    return texto
