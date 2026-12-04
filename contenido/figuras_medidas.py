#!/usr/bin/env python3
"""3.0: the data of the book's figures and tables made of real measurements, and the recipe to measure each one again
on the reader's bench, copied from the book into the app.

    EPA_FUENTES=~/electronica-libro/Fuentes python3 contenido/figuras_medidas.py     (also run by generar.py)

Reads Fuentes/datos/figuras-medidas.json (written in the book from edition 4.4; format «epa-figuras-medidas-1», the
recipe contract of version 3.0: one entry per figure or table, with its label in the book, its axes, the author's
series of points and a recipe of steps, or null and the reason in «sin_receta») and writes it, checked, to
web/public/libro/figuras-medidas.json, the same way as banco_referencia.py writes banco-referencia.json. The app
does not carry those points written by hand. Never writes in the book.

The check is the contract's (with its changes of 2026-12-03): only its steps; FREQ (order 0x05) only from 1 to 50000
Hz and only in «generador» and in a «barrer» over frequency_hz; the generator's table (order 0x04) only in «onda»,
with the contract's parameters within their ranges; nothing else writes in the instrument. A file that breaks it is
not copied.
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import fuentes                       # noqa: E402

ORIGEN = os.path.join(fuentes.FUENTES, 'datos', 'figuras-medidas.json')
DESTINO = os.path.join(APP, 'web', 'public', 'libro', 'figuras-medidas.json')
FORMATO = 'epa-figuras-medidas-1'
FECHA = re.compile(r'^\d{4}-\d{2}-\d{2}$')
ACCIONES = {'manual', 'modo', 'brymen', 'generador', 'onda', 'esperar', 'medir', 'barrer', 'calcular'}
MODOS = {'generador', 'multimetro', 'osciloscopio'}
FUNCIONES_BRYMEN = {'V AC', 'V DC', 'Hz', 'Ω', 'F', 'A AC', 'A DC', '°C'}
CALCULOS = {'cociente', 'cociente_pct', 'diferencia_pct', 'db'}
FREQ_MIN, FREQ_MAX = 1, 50000
# parameters of a table (contract changes of 2026-12-03): what each may be
PARAMETROS = {'voltios': None, 'parte': (0.0, 1.0), 'periodos': (1, 25), 'ancho': (1, 99), 'cuenta': (20, 4094)}
VARIABLES = {'frecuencia_hz', 'tabla'} | set(PARAMETROS)


def _numero(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def _param_ok(nombre, v):
    if not _numero(v):
        return False
    r = PARAMETROS[nombre]
    if nombre == 'parte':
        return 0 < v <= 1
    return r is None or (r[0] <= v <= r[1] and float(v).is_integer())


def _pasos(pasos, series, donde, e, dentro=None):
    if not isinstance(pasos, list) or not pasos:
        e.append(f'{donde}: la receta no es una lista de pasos')
        return
    for i, p in enumerate(pasos):
        d = f'{donde} paso {i + 1}'
        a = p.get('accion') if isinstance(p, dict) else None
        if a not in ACCIONES:
            e.append(f'{d}: acción «{a}» fuera del contrato')
        elif a == 'manual' and not (isinstance(p.get('texto'), str) and p['texto'].strip()):
            e.append(f'{d}: «manual» sin texto')
        elif a == 'modo' and (p.get('instrumento') != 'fnirsi' or p.get('modo') not in MODOS):
            e.append(f'{d}: «modo» no válido')
        elif a == 'brymen' and p.get('funcion') not in FUNCIONES_BRYMEN:
            e.append(f'{d}: función del Brymen no válida')
        elif a == 'generador' and (not (_numero(p.get('frecuencia_hz')) and FREQ_MIN <= p['frecuencia_hz'] <= FREQ_MAX)
                                   or dentro == 'frecuencia_hz'):
            e.append(f'{d}: FREQ fuera de {FREQ_MIN}..{FREQ_MAX} Hz o dentro de un barrido de frecuencia')
        elif a == 'onda' and (not (isinstance(p.get('tabla'), str) and p['tabla']) and dentro != 'tabla'
                              or any(k in p and not _param_ok(k, p[k]) for k in PARAMETROS)):
            e.append(f'{d}: «onda» sin tabla o con un parámetro fuera de lo que admite el contrato')
        elif a == 'esperar' and not (_numero(p.get('s')) and p['s'] > 0):
            e.append(f'{d}: «esperar» sin segundos')
        elif a == 'medir':
            if p.get('instrumento') not in ('brymen', 'fnirsi', 'cualquiera') or not p.get('magnitud') or not p.get('a'):
                e.append(f'{d}: «medir» incompleto')
            elif not (isinstance(p.get('lecturas'), int) and p['lecturas'] >= 1):
                e.append(f'{d}: «medir» sin número de lecturas')
        elif a == 'barrer':
            var = p.get('variable')
            vals = p.get('valores')
            if var == 'frecuencia_hz' and vals is None:
                vals = [p.get('desde'), p.get('hasta')] if _numero(p.get('puntos')) else [None]
            if var not in VARIABLES or dentro is not None or not (isinstance(vals, list) and vals):
                e.append(f'{d}: «barrer» sobre algo que el contrato no tiene, sin valores o dentro de otro')
            elif var == 'frecuencia_hz' and not all(_numero(v) and FREQ_MIN <= v <= FREQ_MAX for v in vals):
                e.append(f'{d}: «barrer» con frecuencias fuera de {FREQ_MIN}..{FREQ_MAX} Hz')
            elif var == 'tabla' and not all(isinstance(v, str) and v for v in vals):
                e.append(f'{d}: «barrer» de tablas con un nombre que no es texto')
            elif var in PARAMETROS and not all(_param_ok(var, v) for v in vals):
                e.append(f'{d}: «barrer» con valores de «{var}» fuera de lo que admite el contrato')
            _pasos(p.get('pasos'), series, d, e, dentro=var)
        elif a == 'calcular':
            de = p.get('de')
            if p.get('que') not in CALCULOS or not (isinstance(de, list) and len(de) == 2) or not p.get('a'):
                e.append(f'{d}: «calcular» no válido')


def errores(d):
    """What is wrong with the file (empty: nothing)."""
    if not isinstance(d, dict) or d.get('formato') != FORMATO or not isinstance(d.get('figuras'), dict):
        return ['formato distinto de %s' % FORMATO]
    e = []
    for k, f in d['figuras'].items():
        if not isinstance(f, dict):
            e.append(f'{k}: no es un objeto')
            continue
        if not (isinstance(f.get('etiqueta'), str) and re.fullmatch(r'<[\w.-]+>', f['etiqueta'])):
            e.append(f'{k}: etiqueta no válida')
        if not all(isinstance(f.get(c), str) and f[c] for c in ('titulo', 'seccion', 'fuente')):
            e.append(f'{k}: falta el título, la sección o la fuente')
        if not (isinstance(f.get('fecha'), str) and all(FECHA.match(x) for x in f['fecha'].split('/'))):
            e.append(f'{k}: fecha que no es AAAA-MM-DD')
        ej = f.get('ejes')
        if not (isinstance(ej, dict) and isinstance(ej.get('x'), dict) and isinstance(ej.get('y'), dict)
                and ej['x'].get('escala') in ('lineal', 'log', 'categorias') and ej['y'].get('escala') in ('lineal', 'log')
                and (ej['x']['escala'] != 'categorias' or ej['x'].get('categorias'))):
            e.append(f'{k}: ejes no válidos (x lineal, log o categorías con su lista; y lineal o log)')
        series = f.get('series')
        if not (isinstance(series, list) and series):
            e.append(f'{k}: sin series')
            continue
        ids = [s.get('id') for s in series if isinstance(s, dict)]
        if len(ids) != len(series) or len(set(ids)) != len(ids):
            e.append(f'{k}: series sin identificador o repetidas')
        for s in series:
            pts = s.get('puntos') if isinstance(s, dict) else None
            if not (isinstance(pts, list) and pts and all(isinstance(p, list) and len(p) == 2 and all(_numero(v) for v in p)
                                                         for p in pts)):
                e.append(f'{k}/{s.get("id") if isinstance(s, dict) else "?"}: «puntos» no es una lista de pares de números')
        req = f.get('requiere')
        if not (isinstance(req, dict) and set(req) == {'fnirsi', 'brymen'} and all(isinstance(v, bool) for v in req.values())):
            e.append(f'{k}: «requiere» no válido')
        if f.get('receta') is None:
            if not (isinstance(f.get('sin_receta'), str) and f['sin_receta'].strip()):
                e.append(f'{k}: sin receta y sin «sin_receta»')
        else:
            _pasos(f['receta'], set(ids), k, e)
    return e


def main():
    if not os.path.exists(ORIGEN):
        print('figuras-medidas: no existe %s; la app sigue con la copia que tenga' % ORIGEN)
        return 0
    d = json.load(open(ORIGEN, encoding='utf-8'))
    e = errores(d)
    if e:
        print('figuras-medidas: ' + '; '.join(e[:20]))
        return 1
    # «pdf» names the figure's file in the book (fig/M.4.pdf); the app publishes that figure as fig/M.4.svg, so the
    # copy names the published file instead (or nothing, if the app does not publish it)
    for f in d['figuras'].values():
        pdf = f.pop('pdf', None)
        if isinstance(pdf, str) and pdf.endswith('.pdf'):
            svg = 'fig/' + os.path.basename(pdf)[:-4] + '.svg'
            if os.path.exists(os.path.join(os.path.dirname(DESTINO), svg)):
                f['svg'] = svg
    texto = json.dumps(d, ensure_ascii=False, indent=1, sort_keys=True) + '\n'
    antes = open(DESTINO, encoding='utf-8').read() if os.path.exists(DESTINO) else None
    if texto != antes:
        os.makedirs(os.path.dirname(DESTINO), exist_ok=True)
        open(DESTINO, 'w', encoding='utf-8').write(texto)
    fig = d['figuras']
    print('figuras-medidas: %s (%d figuras y tablas, %d con receta, %d puntos)' % (
        'escrito' if texto != antes else 'sin cambios', len(fig), sum(1 for f in fig.values() if f.get('receta')),
        sum(len(s['puntos']) for f in fig.values() for s in f['series'])))
    return 0


if __name__ == '__main__':
    sys.exit(main())
