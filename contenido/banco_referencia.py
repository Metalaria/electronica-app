#!/usr/bin/env python3
"""2.4: the author's reference figures of appendix M's bench, copied from the book into the app.

    EPA_FUENTES=~/electronica-libro/Fuentes python3 contenido/banco_referencia.py     (also run by generar.py)

Reads Fuentes/datos/banco-referencia.json (written in the book; schema «epa-banco-referencia-1», owner 2-dic-2026:
figures as text with a decimal point, tables, sections and the ten practices pracM-1 … pracM-10) and writes it,
checked, to web/public/libro/banco-referencia.json. The app does not carry those figures written by hand: its
practices read them from there (web/src/lib/banco24/referencia.ts). Never writes in the book.
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import fuentes                       # noqa: E402

ORIGEN = os.path.join(fuentes.FUENTES, 'datos', 'banco-referencia.json')
DESTINO = os.path.join(APP, 'web', 'public', 'libro', 'banco-referencia.json')
FORMATO = 'epa-banco-referencia-1'
NUMERO = re.compile(r'^[-+]?\d+(\.\d+)?$')
FECHA = re.compile(r'^\d{4}-\d{2}-\d{2}$')


def errores(d):
    """What is wrong with the file (empty: nothing)."""
    e = []
    if not isinstance(d, dict) or d.get('formato') != FORMATO:
        return ['formato distinto de %s' % FORMATO]
    for clave in ('cifras', 'tablas', 'practicas'):
        if not isinstance(d.get(clave), dict):
            e.append('falta «%s»' % clave)
    if e:
        return e
    for k, c in d['cifras'].items():
        # («valor» is a number as text, or a short list in words: «20, 50 y 745»; «fecha» is null for a figure of a
        # manual, or AAAA-MM-DD, or two of them joined by «/» for several days)
        if not isinstance(c, dict) or not isinstance(c.get('valor'), str) or not re.search(r'\d', c['valor']):
            e.append('cifra %s: «valor» no es un número en texto' % k)
        elif c.get('hasta') is not None and not (isinstance(c['hasta'], str) and NUMERO.match(c['hasta'])):
            e.append('cifra %s: «hasta» no es un número en texto' % k)
        elif c.get('fecha') is not None and not (isinstance(c['fecha'], str) and all(FECHA.match(x) for x in c['fecha'].split('/'))):
            e.append('cifra %s: fecha que no es AAAA-MM-DD' % k)
    for k, t in d['tablas'].items():
        if not isinstance(t, dict) or not isinstance(t.get('columnas'), list) or not isinstance(t.get('filas'), list):
            e.append('tabla %s: sin columnas o filas' % k)
        elif any(len(f) != len(t['columnas']) for f in t['filas']):
            e.append('tabla %s: una fila no tiene tantas celdas como columnas' % k)
    for k, p in d['practicas'].items():
        if not re.match(r'^pracM-(10|[1-9])$', k):
            e.append('práctica %s: etiqueta no válida' % k)
            continue
        for c in p.get('cifras', []):
            if c not in d['cifras']:
                e.append('%s cita la cifra %s, que no existe' % (k, c))
        for t in p.get('tablas', []):
            if t not in d['tablas']:
                e.append('%s cita la tabla %s, que no existe' % (k, t))
    return e


def main():
    if not os.path.exists(ORIGEN):
        print('banco-referencia: no existe %s; la app sigue con la copia que tenga' % ORIGEN)
        return 0
    d = json.load(open(ORIGEN, encoding='utf-8'))
    e = errores(d)
    if e:
        print('banco-referencia: ' + '; '.join(e[:20]))
        return 1
    texto = json.dumps(d, ensure_ascii=False, indent=1, sort_keys=True) + '\n'
    antes = open(DESTINO, encoding='utf-8').read() if os.path.exists(DESTINO) else None
    if texto != antes:
        os.makedirs(os.path.dirname(DESTINO), exist_ok=True)
        open(DESTINO, 'w', encoding='utf-8').write(texto)
    print('banco-referencia: %s (%d cifras, %d tablas, %d prácticas)' % ('escrito' if texto != antes else 'sin cambios',
                                                                     len(d['cifras']), len(d['tablas']), len(d['practicas'])))
    return 0


if __name__ == '__main__':
    sys.exit(main())
