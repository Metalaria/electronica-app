"""4.1 (complete syllabus): the courses and their parts, the twin of web/src/lib/aprendizaje/cursos.ts `CURSOS`
(tests/clases41-unidad.spec.ts checks that both say the same). The compiler of the classes (clases40.py) uses it to
know which book parts may have a chapter class (contenido/clases41/<parte>.yaml) and in which courses each one is
shown. A part in two courses (the four detailed projects, cap49–cap52) is ONE class, listed by both.

Pure data: no imports from the app; edit both files together.
"""


def _cap(*ns):
    out = []
    for n in ns:
        if isinstance(n, tuple):
            out += list(range(n[0], n[1] + 1))
        else:
            out.append(n)
    return ['cap%02d' % n for n in out]


# (lib/partes-extra.ts PARTES_INSTRUMENTO: the instruments' hands-on parts of «Taller e instrumentos»)
PARTES_INSTRUMENTO = ['brymen', 'fnirsi']

# course id → its parts, in the course's order (cursos.ts)
TEMARIO = {
    'fundamentos': _cap((0, 6)),
    'analisis': _cap(23, 24, 25, 42),
    'analogica': _cap(7, 8, 26, 27, 28, 32, 43, 51),
    'digital': _cap(9, 29, 55, 34, 37, 38, 44) + ['apK'],
    'potencia': _cap(10, 33, 56, 39, 50),
    'senales': _cap(30, 31, 36, 45, 52),
    'sensores': _cap((17, 20), 35, 49),
    'taller': _cap((11, 13), 15, 21, 22, 47, 53) + PARTES_INSTRUMENTO + ['apL'],
    'placas': _cap(40, 41, 46),
    'proyectos': _cap(16, (48, 52), 57, 54),
    'consolas': ['consola-' + m for m in ('nes', 'neogeo', 'sms', 'megadrive', 'gb', 'gbc', 'snes', 'n64', 'ps1', 'gamecube', 'saturn')],
}


def cursos_de_parte(parte):
    """The courses that list this part, in the order of the table."""
    return [c for c, ps in TEMARIO.items() if parte in ps]


def partes():
    """Every part of the syllabus once (a part in two courses, once), in the order of first appearance."""
    vistas = []
    for ps in TEMARIO.values():
        for p in ps:
            if p not in vistas:
                vistas.append(p)
    return vistas
