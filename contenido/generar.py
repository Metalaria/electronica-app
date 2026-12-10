#!/usr/bin/env python3
"""Generate the app's content from the book's Typst sources.

    cd /home/claude/app && python3 contenido/generar.py [--comprobar-figuras]

Reads the book's sources (contenido/fuentes.py: env EPA_FUENTES, the book's Fuentes/ folder; never writes there) and
writes web/public/libro/: indice.json, refs.json,
glosario.json, busqueda.json, partes/<stem>.json, ec/*.svg, fig/*.svg, img/*. Equations and figures are
cached (contenido/.cache), so a rerun only renders what changed. The contract is ESQUEMA.md.
"""
import json
import os
import re
import shutil
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import fuentes                       # noqa: E402

V3 = fuentes.FUENTES
LIB = fuentes.LIB
OUT = os.path.join(APP, 'web/public/libro')
CACHE = os.path.join(HERE, '.cache')

# reuse the book's own numbering and aliases; never leave bytecode in the book's tree
sys.dont_write_bytecode = True
sys.path.insert(0, fuentes.HERRAMIENTAS)
import construir                     # noqa: E402
sys.dont_write_bytecode = False

import typst_parser                  # noqa: E402
import banco_typ                     # noqa: E402
import convertir                     # noqa: E402
import ecuaciones                    # noqa: E402
import figuras                       # noqa: E402
import validar                       # noqa: E402
import datos_figuras                 # noqa: E402
import datos_figuras_recolocar       # noqa: E402
import spice                         # noqa: E402
import consolas                      # noqa: E402
import fm7303                        # noqa: E402
import repaso                        # noqa: E402
import formulas                      # noqa: E402
import ejercicios                    # noqa: E402
import pasos                         # noqa: E402
import proyectos_kicad               # noqa: E402
import glosario_imagenes             # noqa: E402
import ampliaciones                  # noqa: E402
import banco_referencia              # noqa: E402
import figuras_medidas               # noqa: E402
import practicas22                   # noqa: E402
import clases40                      # noqa: E402  (4.0: the master classes)

# The volumes come from the book's tomos.json, in its order (4.0: edition 4.6 adds volume IX with appendix N; the
# preliminaries open the first volume and the novedades and credits close the last one, as in the book's construir.py)
try:
    ROMAN = list(json.load(open(os.path.join(V3, 'tomos.json'), encoding='utf-8')).keys())
except OSError:  # no book sources (EPA_FUENTES unset or missing): nothing is generated, the module must still import
    ROMAN = []


def load_json(path):
    return json.load(open(path, encoding='utf-8'))


def write_json(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, separators=(',', ':'))


def reading_order():
    """[(file, volume)] in reading order: preliminaries first, novedades and credits closing the last volume."""
    tomos = load_json(os.path.join(V3, 'tomos.json'))
    order = []
    for r in ROMAN:
        files = list(tomos[r])
        if r == 'I':
            files = ['00_preliminares.typ'] + files
        if r == ROMAN[-1]:
            if os.path.exists(os.path.join(LIB, 'novedades.typ')):
                files.append('novedades.typ')
            files.append('creditos.typ')
        order += [(f, r) for f in files]
    return order


def part_kind(stem):
    if stem.startswith('cap'):
        return 'capitulo'
    if stem.startswith('ap'):
        return 'apendice'
    if stem == 'glosario':
        return 'glosario'
    return 'anexo'


# ------------------------------------------------------------------ plain text for search
def block_text(b, out):
    t = b['t']
    if 'html' in b:
        out.append(convertir.strip_tags(b['html']))
    if t == 'lista':
        out.extend(convertir.strip_tags(x) for x in b['items'])
    elif t == 'deduccion':
        out.append(convertir.strip_tags(b['titulo']))
    elif t == 'figura':
        out.append(convertir.strip_tags(b['pie']))
    elif t == 'tabla':
        if b['pie']:
            out.append(convertir.strip_tags(b['pie']))
        for fila in b['filas']:
            out.append(' · '.join(convertir.strip_tags(c) for c in fila))
    elif t == 'ec':
        if b.get('etiqueta'):
            out.append(convertir.strip_tags(b['etiqueta']))
    elif t == 'codigo':
        out.append(b['texto'])
    elif t == 'ejercicios':
        for it in b['items']:
            for x in it['bloques']:
                block_text(x, out)
            for x in it['solucion'] or []:
                block_text(x, out)
    elif t == 'glosario':
        return
    for x in b.get('bloques', []):
        block_text(x, out)


def search_docs(stem, part, bloques):
    docs = []
    head = {'id': part.get('label') or stem, 'parte': stem,
            'titulo': ((part['num'] + ' ') if part.get('num') else '') + part['titulo'], 'texto': []}
    cur = head
    docs.append(head)
    for b in bloques:
        if b['t'] == 'h2':
            title = convertir.strip_tags(b['html'])
            cur = {'id': b['label'], 'parte': stem, 'titulo': (b['num'] + ' ' if b['num'] else '') + title,
                   'texto': []}
            docs.append(cur)
            continue
        block_text(b, cur['texto'])
    out = []
    for d in docs:
        d['texto'] = re.sub(r'\s+', ' ', ' '.join(d['texto'])).strip()
        if d['texto'] or d is not head:
            out.append(d)
    return out


# ------------------------------------------------------------------ main
def main():
    t0 = time.time()
    check_figs = '--comprobar-figuras' in sys.argv
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(CACHE, exist_ok=True)
    alias = construir.load_alias()
    order = reading_order()

    style = ecuaciones.template_style(os.path.join(fuentes.PLANTILLA, 'libro.typ'))
    nums, _ = construir.numbering()
    ecs = ecuaciones.Registro(os.path.join(OUT, 'ec'), CACHE, style, fuentes.FONTS, nums)
    figs = figuras.Registro(V3, OUT, CACHE)
    libro = convertir.Libro(ecs, figs)
    BANCO = banco_typ.cargar(V3)

    # chapter numbers follow libro/orden.json (chapters from 0, appendices from A)
    caps = [f for f in load_json(os.path.join(LIB, 'orden.json')) if f.startswith('cap')]
    aps = [f for f in load_json(os.path.join(LIB, 'orden.json')) if f.startswith('ap')]

    parts = {}                 # stem -> (Parte, bloques, tomo)
    for f, tomo in order:
        stem = f[:-4]
        kind = part_kind(stem)
        num = str(caps.index(f)) if kind == 'capitulo' else (chr(ord('A') + aps.index(f)) if kind == 'apendice' else None)
        text = open(os.path.join(LIB, f), encoding='utf-8').read()
        # 2.4: appendix M writes its reference figures through plantilla/banco.typ; written out here (banco_typ.py)
        text = banco_typ.expandir(text, BANCO)
        if f == 'glosario.typ':
            # 4.1: 29 entries follow the previous one without a blank line (the sorting of the integration dropped
            # it), so Typst — and the converter — run them into the previous entry's paragraph; each entry is its
            # own paragraph here (reported to the author: the printed glossary has them run together too). The book
            # fixed them in fix-4.1.1 (F1, its construir.py now checks it): this finds none, and stays as a guard
            text, juntas = re.subn(r'(?m)^(?!\s*$)(.*)\n(?=#strong\[[^\n]*?:\])', r'\1\n\n', text)
            if juntas:
                print(f'glosario.typ: {juntas} entradas sin línea en blanco delante, separadas')
        nodes, probs = typst_parser.parse(text, f)
        for line, msg, sample in probs:
            libro.problems.append((stem, line, msg, sample))
        ctx = convertir.Parte(libro, stem, kind, num)
        bloques = ctx.blocks(nodes)
        ctx.match_solutions(alias)
        if kind == 'glosario':
            bloques, entradas = convertir.glossary(ctx, bloques)
            ctx.entradas = entradas
        if ctx.titulo is None:
            libro.problem(ctx, 0, 'parte sin título')
            ctx.titulo = stem
        parts[stem] = (ctx, bloques, tomo)

    # references of the whole work, old labels resolved to the object that now holds them
    refs = dict(libro.refs)
    for old, new in alias.items():
        if new in libro.refs and old not in refs:
            refs[old] = dict(libro.refs[new])

    # equations and figures
    ec_stats = ecs.render()
    for h, err in ecs.failed.items():
        kind, src = ecs.wanted[h]
        libro.problems.append(('', 0, f'fórmula que Typst no compila ({err[:200]})', src[:120]))
    fig_stats = figs.process()
    for rel, err in figs.failed.items():
        libro.problems.append(('', 0, f'figura no convertida {rel}: {err}', ''))

    def fill_ec(o):
        if isinstance(o, dict):
            if o.get('t') == 'ec':
                meta = ecs.meta.get(o.pop('_h'), {'w': 0, 'h': 0})
                o['w'], o['h'] = meta['w'], meta['h']
            for v in o.values():
                fill_ec(v)
        elif isinstance(o, list):
            for v in o:
                fill_ec(v)

    # figure data for the interactive layer (ESQUEMA.md, «Datos de figuras»): 1.2, the book has no figuras/datos any
    # more; the published files are moved onto the redrawn figures first (datos_figuras_recolocar.py)
    if not os.path.isdir(os.path.join(fuentes.FIGURAS, 'datos')):
        datos_figuras_recolocar.main(OUT)
    datos_figuras.aplicar(V3, OUT, [b for _, b, _ in parts.values()], libro.problems)

    # write the parts
    if os.path.isdir(os.path.join(OUT, 'partes')):
        shutil.rmtree(os.path.join(OUT, 'partes'))
    indice_partes = {}
    busqueda = []
    glosario = []
    for stem, (ctx, bloques, tomo) in parts.items():
        fill_ec(bloques)
        convertir.resolve(bloques, libro, alias, ecs.meta, stem)
        part = {'id': stem, 'tipo': ctx.tipo, 'titulo': ctx.titulo, 'num': ctx.c, 'label': ctx.label,
                'color': ctx.color, 'tomo': tomo, 'bloques': bloques}
        write_json(os.path.join(OUT, 'partes', stem + '.json'), part)
        secciones = [{'num': b['num'], 'label': b['label'], 'titulo': convertir.strip_tags(b['html'])}
                     for b in bloques if b['t'] == 'h2']
        entry = {'tipo': ctx.tipo, 'titulo': ctx.titulo, 'color': ctx.color, 'tomo': tomo, 'secciones': secciones}
        if ctx.c is not None:
            entry.update(num=ctx.c, label=ctx.label)
        indice_partes[stem] = entry
        busqueda += search_docs(stem, part, bloques)
        if ctx.tipo == 'glosario':
            glosario = [dict(e) for e in ctx.entradas]
            for e in glosario:
                busqueda.append({'id': e['id'], 'parte': stem, 'titulo': e['termino'],
                                 'texto': convertir.strip_tags(e['html'])})

    # volumes and colour blocks
    titulos = load_json(os.path.join(V3, 'tomos_titulos.json'))
    tomos = [{'id': r, 'titulo': titulos[r], 'partes': [f[:-4] for f, t in order if t == r]} for r in ROMAN]
    prelim = open(os.path.join(LIB, '00_preliminares.typ'), encoding='utf-8').read()
    bloques_color = []
    for m in re.finditer(r'^- Bloque (\w+) — (.+?), capítulos #nr\("(cap-\d+)"\)', prelim, re.M):
        stem = refs[m.group(3)]['parte']
        bloques_color.append({'color': indice_partes[stem]['color'], 'nombre': m.group(2).strip()})
    creditos = open(os.path.join(LIB, 'creditos.typ'), encoding='utf-8').read()
    versions = re.findall(r'Versión (\d+\.\d+(?:\.\d+)?)', creditos)
    edicion = max(versions, key=lambda v: [int(x) for x in v.split('.')]) if versions else None
    indice = {'edicion': edicion, 'tomos': tomos, 'partes': indice_partes, 'bloques': bloques_color}

    write_json(os.path.join(OUT, 'indice.json'), indice)
    write_json(os.path.join(OUT, 'refs.json'), refs)
    write_json(os.path.join(OUT, 'glosario.json'), glosario)
    write_json(os.path.join(OUT, 'busqueda.json'), busqueda)

    # validation and summary
    ok = validar.run(OUT, LIB, [f for f, _ in order], indice, refs, libro, nums, ec_stats, fig_stats,
                     busqueda, glosario, time.time() - t0)
    ok = datos_figuras.validar(OUT) and ok
    # 1.2: the 1.1 expansions (contenido/ampliaciones11/) are all in book 4.0/4.1, so they are no longer merged (their
    # registry goes; README «Ampliaciones del libro»). What the app's own sources quote by printed number (curated
    # answers, review questions, lessons: «sección 31.10») follows the book's numbering, label by label
    # (ampliaciones11/numeracion.json, ampliaciones.renumerar_fuentes)
    if os.path.exists(os.path.join(OUT, 'ampliaciones.json')):
        os.remove(os.path.join(OUT, 'ampliaciones.json'))
    cambiadas = ampliaciones.renumerar_fuentes(refs)
    if cambiadas:
        print('números impresos al día en ' + ', '.join(cambiadas))
    ok = spice.main() == 0 and ok    # netlists for the simulator: spice/, spice.json (cached validation)
    ok = consolas.main() == 0 and ok  # NES and Neo Geo mainboards: web/public/consolas/
    ok = proyectos_kicad.main() == 0 and ok  # KiCad boards of chapters 48-51: web/public/proyectos/ (needs spice.json)
    ok = fm7303.main() == 0 and ok    # the FM7303 kit, live: web/public/fm7303/ (needs refs.json)
    ok = repaso.main() == 0 and ok    # chapter quizzes: web/public/libro/repaso/ (needs indice.json, refs.json)
    ok = formulas.main() == 0 and ok  # live calculators: formulas.json, formulas-ec.json (needs partes/, refs.json)
    ok = ejercicios.main([]) == 0 and ok  # self-checking exercises and problems: ejercicios.json (needs partes/)
    ok = pasos.main([]) == 0 and ok   # 1.0 guided steps reviewed by hand: pasos.json (needs ejercicios.json)
    ok = glosario_imagenes.main([]) == 0 and ok  # glossary symbols and 3D models: glosario-imagenes.json
    ok = banco_referencia.main() == 0 and ok  # 2.4: appendix M's reference figures: banco-referencia.json
    ok = figuras_medidas.main() == 0 and ok  # 3.0: the book's measured figures and their recipes: figuras-medidas.json
    ok = practicas22.main() == 0 and ok  # 2.5: chapter 22's practices from the book: practicas/libro22.ts (needs partes/)
    ok = practica() and ok            # 0.10 «Aprender haciendo»: libro/practica/ (needs all of the above)
    ok = clases40.main([]) == 0 and ok  # 4.0: the master classes, libro/clases40/ (needs partes/, lecciones11/)
    ok = miniaturas() and ok           # 0.10 list thumbnails: web/public/miniaturas/ (needs spice.json, ejercicios.json)
    ok = proporciones() and ok         # 0.12: size of each netlist's drawing (needs spice.json and the figures' data)
    if check_figs:
        validar.check_figures(figs, OUT)
    sys.exit(0 if ok else 1)


def practica():
    """The lessons' interactive items (web/scripts/practica10.mjs, Node + the app's ngspice; ESQUEMA.md «Práctica»)."""
    import subprocess
    web = os.path.join(os.path.dirname(HERE), 'web')
    if not shutil.which('node'):
        print('practica: falta node; no se generan las preguntas interactivas')
        return True
    if subprocess.run(['node', os.path.join('scripts', 'practica10.mjs')], cwd=web).returncode != 0:
        return False
    # 1.0: challenges with the live figures and building challenges (added to the practice files)
    if subprocess.run(['node', os.path.join('scripts', 'retos10.mjs')], cwd=web).returncode != 0:
        return False
    # 1.0: fault-finding cases on the live schematics (only those approved in contenido/averias_curado.json)
    if subprocess.run(['node', os.path.join('scripts', 'averias10.mjs')], cwd=web).returncode != 0:
        return False
    # 1.0: the explanation of each wrong option of the choice questions (libro/porque/)
    if subprocess.run(['node', os.path.join('scripts', 'porque10.mjs')], cwd=web).returncode != 0:
        return False
    # 1.0: the book's formulas whose values the reader moves in the text (only those approved in
    # contenido/teoria_viva_curado.json; libro/teoria-viva.json, rewritten only when it changes)
    if subprocess.run(['node', os.path.join('scripts', 'teoria10.mjs')], cwd=web).returncode != 0:
        return False
    # 0.11: the sections with something to answer (libro/conceptos.json), the denominator of the mastery bars
    if subprocess.run(['node', os.path.join('scripts', 'conceptos11.mjs')], cwd=web).returncode != 0:
        return False
    # 1.1: the hand-authored lessons (contenido/lecciones11/ → libro/lecciones11/), validated and checked with ngspice;
    # independent of the steps above (it only reads the book's parts), so it can also run on its own
    return subprocess.run(['node', os.path.join('scripts', 'lecciones11.mjs')], cwd=web).returncode == 0


def miniaturas():
    """Thumbnails of the lists: netlist schematics and the figures that sections and exercises refer to
    (web/scripts/miniaturas.mjs, Node + Playwright's Chromium for the figures; ESQUEMA.md «List thumbnails»).
    Only new or changed figures are drawn again; the 3D models are done apart (--modelos), they do not depend
    on the book."""
    import subprocess
    web = os.path.join(os.path.dirname(HERE), 'web')
    if not shutil.which('node'):
        print('miniaturas: falta node; no se generan las miniaturas de las listas')
        return True
    r = subprocess.run(['node', os.path.join('scripts', 'miniaturas.mjs'), '--esquemas', '--figuras'], cwd=web).returncode
    if r:
        print('miniaturas: falló (¿falta el Chromium de Playwright? npx playwright install chromium en web/)')
    return r == 0



def proporciones():
    """Size of the drawing each book netlist shows (web/scripts/circuitos-proporciones.mjs, Node only, seconds), so the
    simulator page and the instruments bench keep exactly its place while it is drawn (0.12 QA)."""
    import subprocess
    web = os.path.join(os.path.dirname(HERE), 'web')
    if not shutil.which('node'):
        print('proporciones: falta node; no se recalcula el tamaño de los dibujos de las netlists')
        return True
    r = subprocess.run(['node', os.path.join('scripts', 'circuitos-proporciones.mjs')], cwd=web).returncode
    if r:
        print('proporciones: falló')
    return r == 0

if __name__ == '__main__':
    main()
