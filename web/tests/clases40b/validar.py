# 4.0 (app40b): contenido/clases40_widgets.py `validar` with a stand-in for app40a's context (CONTRATO_CLASES.md
# §5.1), on SYNTHETIC fixtures of the test: one valid card of each type and one broken one. Prints one JSON line,
# read by tests/clases40b-unidad.spec.ts.  python3 -I tests/clases40b/validar.py <repo root>
import json
import math
import re
import sys

sys.path.insert(0, sys.argv[1] + '/contenido')
import clases40_widgets as w  # noqa: E402
import clases40 as c40  # noqa: E402 — app40a's rule of how the book writes a number (app40e)

LIBRO = {
    'cap43#118': 'Con una carga de 10 kΩ la ganancia baja; con una tolerancia del 5 % y h_FE de 200 a 450 y ±20 mV, entre −45 y −55, con I_C de 1 mA como mucho',
    'cap47#425': 'La categoría CAT II',
    'apD#7': 'El FNIRSI',
}
MODELO = {'R_C': 5100.0, 'R_E': 220.0, 'R_L': 10000.0, 'beta': 150.0, 'V_BE': 0.7, 'f': 1000.0, 'V_s': 0.01, 'I_C': 4.19e-4, 'A_v': -82.6, 'A_v_L': -54.7}
VALORES = {'R_C', 'R_E', 'R_L', 'beta', 'V_BE', 'f', 'V_s'}


class Modelo:
    valores = {k: {'valor': v, 'unidad': {'V_BE': 'V'}.get(k, '')} for k, v in MODELO.items() if k in VALORES}


class F:
    modelo = Modelo()


class Ctx:
    curso = 'analogica'
    ruta = 'bloques[0].tarjetas[0]'

    def __init__(self, libro):
        self.tarjeta = {'id': 't', 'libro': libro}
        self.errores = []
        self.avisos = []
        self.banco_referencia = {'cifras': {'p1_misma_senal_ganancia': {}}}
        self._f = F()

    def error(self, m):
        self.errores.append(m)

    def aviso(self, m):
        self.avisos.append(m)

    def cita(self, k):
        return k in LIBRO

    def bloque(self, k):
        return {'t': 'p'} if k in LIBRO else None

    def texto_bloque(self, k):
        return LIBRO[k]

    def valores(self, fijar=None):
        v = dict(MODELO)
        v.update(fijar or {})
        return v

    def evaluar(self, expr, fijar=None):
        return eval(expr, {'__builtins__': {}}, self.valores(fijar))  # noqa: S307 — the test's own expressions

    def escrito_en_libro(self, valor, unidad, libro=()):
        # (app40a's rule, the real one: the number as a cited block writes it, with its unit and prefix or bare)
        for k in list(self.tarjeta['libro']) + list(libro):
            if k in LIBRO:
                e = c40.escrito_en_texto(valor, unidad, LIBRO[k])
                if e:
                    return e
        return None

    def numero_trazable(self, texto, libro=()):
        # (a stand-in of app40a's rule: a number > 10 must be in a cited block or be a model value)
        nums = [float(x.replace(',', '.').replace('−', '-')) for x in re.findall(r'[−-]?\d+(?:,\d+)?', texto)]
        citado = ' '.join(LIBRO[k] for k in libro if k in LIBRO)
        enlibro = [float(x.replace(',', '.').replace('−', '-')) for x in re.findall(r'[−-]?\d+(?:,\d+)?', citado)]
        malos = [n for n in nums if abs(n) > 10 and not any(abs(n - b) < 1e-9 for b in enlibro) and not any(math.isclose(abs(n), abs(v), rel_tol=5e-3) for v in MODELO.values())]
        return ['el número %s no está en el libro' % n for n in malos]


def correr(tipo, datos, libro):
    c = Ctx(libro)
    out = w.validar(tipo, datos, c)
    return {'errores': c.errores, 'avisos': c.avisos, 'salida': out}


MEDIDA = {'tipo': 'ganancia', 'metodo': 'osciloscopio', 'puntos': [{'rotulo': 'la base'}, {'rotulo': 'la salida'}], 'generador': {'frecuencia': 'f', 'amplitud': 'Ponga {{V_s}} de pico.', 'entrada': 'la entrada'}, 'signo': -1}
r = {
    'escalera_bien': correr('escalera', {
        'magnitud': {'rotulo': 'Ganancia', 'unidad': ''},
        'escalones': [{'id': 'ideal', 'titulo': '1 · Ideal', 'calculo': 'A_v'}, {'id': 'carga', 'titulo': '2 · Con la carga', 'detalle': 'carga de 10 kΩ', 'calculo': 'A_v_L', 'libro': ['cap43#118']}],
        'simulacion': {'titulo': '3 · Simulación', 'esquema': {'nombre': 'emisor-comun', 'piezas': {'vcc': 'R_C', 'r1': 'R_C', 'r2': 'R_E', 'rc': 'R_C', 're': 'R_E', 'beta': 'beta', 'vbe': 'V_BE', 'fuente': 'V_s', 'f': 'f', 'carga': 'R_L'}}},
        'banco': {'titulo': '4 · Su banco', 'medida': MEDIDA},
        'romper': {'titulo': 'Rompa', 'texto': 'Suba la entrada.', 'valor': 'V_s', 'min': 0.005, 'max': 0.1, 'paso': 0.005, 'rotulo': 'Amplitud'},
    }, ['cap43#118']),
    'escalera_mal': correr('escalera', {
        'magnitud': {'rotulo': 'Ganancia', 'unidad': ''},
        'escalones': [{'id': 'ideal', 'titulo': 'Ideal con 123', 'calculo': 'no_existe'}],
        'simulacion': {'titulo': 'Sim', 'esquema': {'nombre': 'no-hay', 'piezas': {}}},
        'romper': {'titulo': 'R', 'texto': 'T', 'valor': 'A_v', 'min': 1, 'max': 0, 'paso': 1, 'rotulo': 'r'},
    }, []),
    'medida_fuera': correr('incertidumbre', {'magnitud': {'rotulo': 'Ganancia', 'unidad': ''}, 'medida': {**MEDIDA, 'generador': {**MEDIDA['generador'], 'frecuencia': 'V_s'}}}, []),
    'diseno_bien': correr('diseno', {
        'especificaciones': [{'valor': 'A_v_L', 'min': -55, 'max': -45, 'rotulo': 'Ganancia', 'centrar': True}, {'valor': 'I_C', 'max': 0.001, 'unidad': 'A', 'rotulo': 'I_{C}'}],
        'posiciones': [{'valor': 'R_C', 'tipo': 'resistencia', 'rotulo': 'R_{C}'}],
        'max_partes': 3,
        'inicio': {'R_C': [2000, 330]},
        'variaciones': {'resistencias': 0.05, 'valores': {'beta': {'min': 200, 'max': 450}, 'V_BE': {'mas_menos': 0.02}}},
    }, ['cap43#118']),
    'diseno_mal': correr('diseno', {
        'especificaciones': [{'valor': 'A_v_L', 'min': -60, 'max': -40, 'rotulo': 'G', 'centrar': True}],
        'posiciones': [{'valor': 'A_v', 'tipo': 'resistencia', 'rotulo': 'x'}],
        'max_partes': 9,
        'variaciones': {'valores': {'beta': {'min': 100, 'max': 300}}},
    }, ['cap43#118']),
    'hoja_mal': correr('hoja', {'componente': 'BC547B', 'fuente': {'fabricante': 'X', 'documento': 'D', 'revision': 'R', 'url': 'https://www.alldatasheet.com/x.pdf'}, 'parametros': [{'id': 'hfe', 'nombre': 'h_{FE}', 'unidad': '', 'pagina': 2, 'min': 200, 'max': 777}]}, ['cap43#118']),
    'seguridad': correr('seguridad', {'referencias': ['cap47#425', 'apD#7'], 'por_instrumento': {'fnirsi': ['apD#7']}, 'etiquetas': ['sec-47.10', 'sec-no-existe-46']}, ['cap47#425', 'apD#7']),
    'vacio': correr('hoja', {}, []),
}
print(json.dumps(r, ensure_ascii=False, default=str))
