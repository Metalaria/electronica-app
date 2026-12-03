#!/usr/bin/env python3
"""2.5 (owner's point 9): the twelve practices of the book's chapter 22 (printed 21, «Práctica 1 … 12»), read from the
book instead of written again in the app.

    python3 contenido/practicas22.py            (also run by generar.py, once the parts are written)

Reads the converted chapter (web/public/libro/partes/cap22.json, written by generar.py from Fuentes/libro/cap22.typ:
the book's own text, with its references, equations and figures) and writes
web/src/componentes/instrumentos/practicas/libro22.ts, which the app's practices import (practicas.ts): for each
practice its title, what it teaches, the set-up, the procedure, the warnings and the closing «En el banco», as the
book's blocks. The app keeps in its own code only what the book does not have: the circuits for the simulator, the
instruments' settings of each step, the tolerances and the checks (practicas.ts, laboratorios.ts).

The book's practices are not all written alike, so each part is found by its heading:
  que            the first subsection (or, in a practice without subsections, its «Objetivo:» paragraph)
  montaje        «El montaje…», «Montaje», «Material» (or the «Material:» paragraph), plus the build figure
                 (label fig-new-22-montaje-<n>)
  procedimiento  «El procedimiento», «Procedimiento», «Punto a punto…», «Lo que hay que medir…» (or the list after
                 «Procedimiento:»)
  avisos         «Los errores…» and the boxes (nota, importante, precaución) of the practice
  cierre         «En el banco», «En el cuaderno» (or the «Análisis:» paragraph)
  pasos          a subsection «En el banco, paso a paso» with an ordered list, when the book has one (requested in
                 scratchpad/encargo25/PETICIONES_AL_LIBRO.md): one item per step of the app's guided practice
Never writes in the book. Exits 1 when a practice or a part the app needs (title, que, cierre) is missing.
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(HERE)
ORIGEN = os.path.join(APP, 'web', 'public', 'libro', 'partes', 'cap22.json')
DESTINO = os.path.join(APP, 'web', 'src', 'componentes', 'instrumentos', 'practicas', 'libro22.ts')

TITULO = re.compile(r'^Práctica (\d+) — (.+)$')
PARTES = {
    'montaje': re.compile(r'montaje|^material$', re.I),
    'procedimiento': re.compile(r'procedimiento|punto a punto|^lo que hay que medir', re.I),
    'avisos': re.compile(r'errores', re.I),
    'cierre': re.compile(r'^en el (banco|cuaderno)$', re.I),
    'pasos': re.compile(r'^en el banco, paso a paso$', re.I),
}
# a practice without subsections (the book's practice 8) names its parts in bold at the start of a paragraph
RUBRICA = {
    'que': re.compile(r'^<strong>Objetivo:</strong>\s*'),
    'montaje': re.compile(r'^<strong>Material:</strong>\s*'),
    'procedimiento': re.compile(r'^<strong>Procedimiento:</strong>\s*'),
    'cierre': re.compile(r'^<strong>Análisis:</strong>\s*'),
}


def texto(html):
    return re.sub(r'<[^>]+>', '', html).strip()


def practicas(bloques):
    """[(n, label, titulo, blocks of the practice)] in the book's order."""
    out = []
    actual = None
    for b in bloques:
        if b['t'] == 'h2':
            m = TITULO.match(texto(b.get('html', '')))
            actual = (int(m.group(1)), b['label'], m.group(2), []) if m else None
            if actual:
                out.append(actual)
        elif actual:
            actual[3].append(b)
    return out


def subsecciones(bloques):
    """[(heading or None, blocks)]: what comes before the first h3, then each h3 with its blocks."""
    out = [(None, [])]
    for b in bloques:
        if b['t'] == 'h3':
            out.append((texto(b['html']), []))
        else:
            out[-1][1].append(b)
    return out


def partes(n, bloques):
    subs = subsecciones(bloques)
    r = {'que': [], 'montaje': [], 'procedimiento': [], 'avisos': [], 'cierre': [], 'pasos': None}
    con_h3 = [s for s in subs if s[0] is not None]
    if con_h3:
        r['que'] = [b for b in con_h3[0][1] if b['t'] == 'p']
        for titulo, bs in con_h3:
            if PARTES['pasos'].search(titulo):
                lista = next((b for b in bs if b['t'] == 'lista' and b.get('ordenada')), None)
                r['pasos'] = list(lista['items']) if lista else None
                continue
            for k in ('montaje', 'procedimiento', 'avisos', 'cierre'):
                if PARTES[k].search(titulo):
                    r[k] += [b for b in bs if b['t'] != 'figura']
    else:
        # (no subsections: the parts are the paragraphs that start with their name in bold)
        bs = subs[0][1]
        for i, b in enumerate(bs):
            if b['t'] != 'p':
                continue
            for k, re_ in RUBRICA.items():
                if re_.match(b['html']):
                    resto = re_.sub('', b['html'])
                    if k == 'procedimiento':
                        siguiente = bs[i + 1] if i + 1 < len(bs) else None
                        if siguiente and siguiente['t'] == 'lista':
                            r[k].append(siguiente)
                    elif resto:
                        r[k].append(dict(b, html=resto))
    # the boxes of the practice are its warnings, wherever they are
    r['avisos'] += [b for b in bloques if b['t'] == 'caja']
    # the build figure goes with the set-up (every practice has one)
    fig = next((b for b in bloques if b['t'] == 'figura' and b.get('label') == f'fig-new-22-montaje-{n}'), None)
    if fig:
        r['montaje'].append(fig)
    return r


def construir(parte):
    out = {}
    for n, label, titulo, bs in practicas(parte['bloques']):
        p = partes(n, bs)
        out[n] = {'n': n, 'label': label, 'titulo': titulo, **p}
    return out


def errores(d):
    e = []
    for n in range(1, 13):
        p = d.get(n)
        if not p:
            e.append(f'falta la práctica {n}')
            continue
        for k in ('titulo', 'que', 'cierre'):
            if not p[k]:
                e.append(f'práctica {n}: sin «{k}»')
    return e


CABECERA = '''// GENERATED by contenido/practicas22.py from the book's chapter 22 (web/public/libro/partes/cap22.json): do not edit.
// The book's own text of each of the twelve practices (title, what it teaches, set-up, procedure, warnings, closing),
// as the book's blocks (lib/tipos.ts `Bloque`). practicas.ts takes the title, the aim and the closing from here; the
// practice's page shows the rest (PanelPractica.svelte). `pasos`: the book's steps for the bench, when it has them.
import type { Bloque } from '../../../lib/tipos';

export interface TextoPractica22 {
  n: number;
  label: string;
  titulo: string;
  que: Bloque[];
  montaje: Bloque[];
  procedimiento: Bloque[];
  avisos: Bloque[];
  cierre: Bloque[];
  pasos: string[] | null;
}

'''


def main():
    if not os.path.exists(ORIGEN):
        print('practicas22: falta web/public/libro/partes/cap22.json (genere antes el contenido)')
        return 1
    with open(ORIGEN, encoding='utf-8') as f:
        d = construir(json.load(f))
    e = errores(d)
    if e:
        print('practicas22: ' + '; '.join(e))
        return 1
    datos = json.dumps({str(k): v for k, v in sorted(d.items())}, ensure_ascii=False, indent=1)
    nuevo = CABECERA + 'export const LIBRO22 = ' + datos + ' as unknown as Record<number, TextoPractica22>;\n'
    viejo = open(DESTINO, encoding='utf-8').read() if os.path.exists(DESTINO) else None
    if nuevo != viejo:
        with open(DESTINO, 'w', encoding='utf-8') as f:
            f.write(nuevo)
    con_pasos = [n for n, p in d.items() if p['pasos']]
    print(f'practicas22: 12 prácticas del capítulo 22 leídas del libro'
          + (f'; con pasos del libro: {con_pasos}' if con_pasos else '; ninguna trae aún sus pasos para el banco'))
    return 0


if __name__ == '__main__':
    sys.exit(main())
