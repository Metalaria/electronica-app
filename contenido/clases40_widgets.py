# 4.0 (app40b): the validators of the measurement-and-design cards of the master classes — `escalera`, `diseno`,
# `incertidumbre`, `hoja` and `seguridad` (CONTRATO_CLASES.md §5). contenido/clases40.py (app40a) calls
# `validar(tipo, datos, ctx)` for each such card with its `datos:` and a context (§5.1): ctx.error/aviso, the
# citations of the file, the book's blocks, the class's model (ctx.valores, ctx.evaluar) and the number rule
# (ctx.numero_trazable: every number of a text is from a cited block of the book or from the model). The app's side is
# web/src/lib/clases40/widgets/ and web/src/componentes/clases40/widgets/.
#
# What is checked, beyond the shapes: every name is the model's; every text's numbers are the book's or the model's;
# every number of a specification or a datasheet fact is in a cited block of the book (a class teaches nothing the book
# does not say); the schematic of a simulation exists with its pieces and curves; a bench measurement asks only for what
# the bench can do (the generator's frequency in whole hertz from 1 to 50 000, points against ground); a datasheet's
# link is https and not an aggregator's copy; a safety card's book blocks exist (their text is copied into the compiled
# card: the book's own words, nothing written here). Pure Python 3, no dependencies.

import json
import math
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import clases40_inventario as inv  # noqa: E402

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ESQUEMAS = os.path.join(RAIZ, 'web', 'src', 'lib', 'leccion11', 'esquemas')
LIBRO = os.path.join(RAIZ, 'web', 'public', 'libro')

TIPOS = ('escalera', 'diseno', 'incertidumbre', 'hoja', 'seguridad', 'pieza')
SERIES = ('E6', 'E12', 'E24', 'E96', 'E192')
# (sites that republish datasheets: the card must link the manufacturer's own PDF)
# (app40g, point 4) The forms of «tú» the book uses when it speaks to the reader, the same list as the app's
# (web/src/lib/clases40/widgets/seguridad.ts FORMAS_TU; a test checks they agree). A quoted block that has one of them,
# as a whole word, carries `tu: true`, and only then does its caption say that the book speaks to the reader as «tú».
FORMAS_TU = ('tú', 'tu', 'tus', 'te', 'ti', 'contigo', 'tuyo', 'tuya', 'tuyos', 'tuyas',
             'tienes', 'mides', 'puedes', 'debes', 'haces', 'quieres', 'ves', 'sabes', 'necesitas', 'usas', 'pones', 'conectas', 'montas', 'estás', 'eres', 'vas')
RE_TU = re.compile(r'(?<![^\W_])(%s)(?![^\W_])' % '|'.join(FORMAS_TU), re.IGNORECASE)


def usa_tu(texto):
    """Whether a block of the book speaks to the reader as «tú» (one of FORMAS_TU as a whole word)."""
    return bool(RE_TU.search(texto or ''))


AGREGADORES = ('alldatasheet', 'datasheetcatalog', 'datasheet4u', 'datasheetspdf', 'datasheetarchive', 'octopart', 'datasheets360', 'pdf1.alldatasheet', 'componentsearchengine', 'farnell', 'mouser', 'digikey', 'lcsc', 'aliexpress')
PREFIJOS = ((1e9, 'G'), (1e6, 'M'), (1e3, 'k'), (1, ''), (1e-3, 'm'), (1e-6, 'µ'), (1e-9, 'n'), (1e-12, 'p'))


def numero_es(v, unidad=''):
    """«−45», «1 mA», «5,1 kΩ»: as the book writes it, so the number rule can find it."""
    if not isinstance(v, (int, float)) or not math.isfinite(v):
        return str(v)
    a = abs(v)
    k, p = 1, ''
    if unidad and a > 0:
        for e, q in PREFIJOS:
            if a >= e * 0.9995:
                k, p = e, q
                break
    x = float('%.4g' % (v / k))
    s = ('%d' % x) if x == int(x) else ('%s' % x)
    s = s.replace('.', ',').replace('-', '−')
    return s + ((' ' + p + unidad) if unidad else '')


def numero_clase(v, unidad=''):
    """A number as the class file writes it, in the base unit and without an SI prefix («0,75 V», «1,7e-12 F», «−60»):
    the error messages say the value the class gave, not a prefixed form the book may not write (app40f, point 17)."""
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v):
        return str(v)
    if isinstance(v, float) and v.is_integer() and abs(v) < 1e15:
        t = '%d' % v
    else:
        t = repr(v)
    # (Python writes 1.7e-09: the class writes 1.7e-9)
    t = re.sub(r'e([+-]?)0*(\d)', lambda m: 'e' + (m.group(1) if m.group(1) == '-' else '') + m.group(2), t)
    if t.startswith('-'):
        t = '−' + t[1:]
    t = t.replace('.', ',')
    return t + ((' ' + unidad) if unidad else '')


def ruta_lector(clave):
    """The reader's route of a block: «#/<parte>/<label>» of the section (h2/h3) it is in, «#/<parte>» if none."""
    m = re.match(r'^([^#]+)#(\d+)$', clave)
    if not m:
        return '#/'
    parte, n = m.group(1), int(m.group(2))
    try:
        with open(os.path.join(LIBRO, 'partes', parte + '.json'), encoding='utf-8') as fh:
            bloques = json.load(fh).get('bloques') or []
    except (OSError, ValueError):
        return '#/' + parte
    for b in reversed(bloques[: n + 1]):
        if isinstance(b, dict) and b.get('t') in ('h2', 'h3') and b.get('label'):
            return '#/%s/%s' % (parte, b['label'])
    return '#/' + parte


def donde_lector(clave):
    """Where a block is in the printed book, as the book numbers it: «sección 48.13» (the h2 it is under), else
    «apéndice N» or «capítulo 48» (a block before the part's first section). For the safety card's quotes (app40f)."""
    m = re.match(r'^([^#]+)#(\d+)$', clave)
    if not m:
        return ''
    parte, n = m.group(1), int(m.group(2))
    try:
        with open(os.path.join(LIBRO, 'partes', parte + '.json'), encoding='utf-8') as fh:
            d = json.load(fh)
    except (OSError, ValueError):
        return ''
    for b in reversed((d.get('bloques') or [])[: n + 1]):
        if isinstance(b, dict) and b.get('t') == 'h2' and b.get('num'):
            return 'sección %s' % b['num']
    num = d.get('num')
    if not num:
        return ''
    return ('apéndice %s' if d.get('tipo') == 'apendice' else 'capítulo %s') % num


class _V:
    def __init__(self, ctx):
        self.c = ctx
        self.libro = list((ctx.tarjeta or {}).get('libro') or [])
        try:
            self.modelo = ctx.valores() or {}
        except Exception:  # noqa: BLE001 — a broken model is app40a's error
            self.modelo = {}

    # -------------------------------------------------------------- helpers

    def err(self, ruta, msg):
        self.c.error(('%s: ' % ruta if ruta else '') + msg)

    def aviso(self, ruta, msg):
        self.c.aviso(('%s: ' % ruta if ruta else '') + msg)

    def claves(self, d, ruta, obligatorias=(), opcionales=()):
        if not isinstance(d, dict):
            self.err(ruta, 'debe ser un mapa')
            return False
        for k in obligatorias:
            if k not in d:
                self.err(ruta, 'falta «%s»' % k)
        for k in d:
            if k not in obligatorias and k not in opcionales:
                self.err(ruta, 'clave desconocida «%s»' % k)
        return True

    def citas(self, v, ruta):
        """The block keys of a `libro` list (each in the file's map of citations)."""
        if v is None:
            return []
        if not isinstance(v, list) or not all(isinstance(x, str) for x in v):
            self.err(ruta, 'debe ser una lista de claves «capNN#n»')
            return []
        for k in v:
            if not self.c.cita(k):
                self.err(ruta, 'la cita «%s» no está en el mapa «libro» del fichero' % k)
        return v

    def texto(self, d, k, ruta, obligatorio=True, libro=(), palabras=None):
        v = d.get(k)
        if v is None:
            if obligatorio:
                self.err(ruta, 'falta «%s»' % k)
            return None
        if not isinstance(v, str) or not v.strip():
            self.err('%s.%s' % (ruta, k), 'debe ser un texto')
            return None
        if palabras and len(v.split()) > palabras:
            self.err('%s.%s' % (ruta, k), 'tiene %d palabras (como mucho %d)' % (len(v.split()), palabras))
        self.trazable(v, '%s.%s' % (ruta, k), libro)
        return v

    def trazable(self, texto, ruta, libro=()):
        malos = self.c.numero_trazable(texto, libro=list(libro) + self.libro)
        for e in malos or []:
            msg = e[-1] if isinstance(e, (tuple, list)) and e else e
            self.err(ruta, str(msg))

    def numero_libro(self, v, unidad, ruta, libro=()):
        """A number of a field (a specification's end, a datasheet's figure, a variation) must be written in a cited
        block, as the book writes it: with the SI prefix the book uses for that unit, or bare and without a prefix
        («0,55 a 0,70 V» gives 0.55 V and 0.7 V), never with another unit; a dimensionless value takes no prefix and a
        percentage is a fraction («5 %» is 0.05). The same rule as a model value's `libro` (app40e, arreglo 2: the
        number used to be turned into «550 mV» and looked up so, which the book does not write). Returns how the book
        writes it («0,55 V»), or None after the error."""
        escrito = self.c.escrito_en_libro(v, unidad, list(libro) + self.libro)
        # (the number rule's exemption, §2.4: a whole number from 0 to 10 without a unit — «una sobreexcitación de 1
        # a 4», where 1 is what «saturar» means)
        if escrito is None and not unidad and isinstance(v, (int, float)) and v == int(v) and 0 <= v <= 10:
            return numero_es(v)
        if escrito is None:
            self.err(ruta, '%s no está escrito en los bloques del libro citados (%s)' % (
                numero_clase(v, unidad), 'con su unidad: con el prefijo que use el libro, o suelto y sin prefijo' if unidad else 'sin unidad: sin prefijo; un porcentaje va como fracción, 0.05 por «5 %»'))
        return escrito

    def num(self, d, k, ruta, obligatorio=True, minimo=None, maximo=None, entero=False):
        v = d.get(k)
        if v is None:
            if obligatorio:
                self.err(ruta, 'falta «%s»' % k)
            return None
        if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v):
            self.err('%s.%s' % (ruta, k), 'debe ser un número')
            return None
        if entero and v != int(v):
            self.err('%s.%s' % (ruta, k), 'debe ser un entero')
        if minimo is not None and v < minimo:
            self.err('%s.%s' % (ruta, k), 'debe ser ≥ %s' % minimo)
        if maximo is not None and v > maximo:
            self.err('%s.%s' % (ruta, k), 'debe ser ≤ %s' % maximo)
        return v

    def nombre_modelo(self, n, ruta, solo_valor=False):
        if not isinstance(n, str) or n not in self.modelo:
            self.err(ruta, '«%s» no es un valor ni un cálculo del modelo' % n)
            return False
        if solo_valor and n not in (self._valores_modelo()):
            self.err(ruta, '«%s» es un cálculo: aquí hace falta un valor del modelo (lo que se cambia)' % n)
            return False
        v = self.modelo.get(n)
        if not isinstance(v, (int, float)) or not math.isfinite(v):
            self.err(ruta, '«%s» no da un número finito con los valores del fichero' % n)
            return False
        return True

    def _valores_modelo(self):
        m = getattr(getattr(self.c, '_f', None), 'modelo', None)
        vals = getattr(m, 'valores', None)
        return set(vals.keys()) if isinstance(vals, dict) else set(self.modelo.keys())

    def cifras_de(self, nombre, por_defecto=None):
        """The significant figures a model value or calculation is shown with (app40e, arreglo 9): its own `cifras` when
        the file gives it; else, for a value from the book, the figures the cited block writes («0,6649 V»: 4); else the
        card's (`magnitud.cifras`) or 3."""
        try:
            fuente = self.c._f.d.get('modelo') or {}  # noqa: SLF001 — the file's own model, to tell an explicit `cifras`
            crudo = (fuente.get('valores') or {}).get(nombre) or (fuente.get('calculos') or {}).get(nombre) or {}
        except Exception:  # noqa: BLE001
            crudo = {}
        c = crudo.get('cifras') if isinstance(crudo, dict) else None
        if isinstance(c, int) and not isinstance(c, bool) and 1 <= c <= 8:
            return c
        if isinstance(crudo, dict) and isinstance(crudo.get('valor'), (int, float)) and crudo.get('libro'):
            e = self.c.escrito_en_libro(crudo['valor'], crudo.get('unidad', ''), [k for k in crudo['libro'] if isinstance(k, str)])
            if e:
                digitos = re.sub(r'[^0-9]', '', e.split('\u202f')[0]).lstrip('0')
                if digitos:
                    return max(1, min(8, len(digitos)))
        return por_defecto if isinstance(por_defecto, int) and not isinstance(por_defecto, bool) else 3

    def expresion(self, e, ruta):
        try:
            v = self.c.evaluar(e)
        except Exception as x:  # noqa: BLE001
            self.err(ruta, 'la expresión «%s» no se puede evaluar (%s)' % (e, x))
            return None
        if not isinstance(v, (int, float)) or not math.isfinite(v):
            self.err(ruta, 'la expresión «%s» no da un número finito' % e)
            return None
        return v

    # -------------------------------------------------------------- shared parts

    def esquema(self, e, ruta):
        if not self.claves(e, ruta, ('nombre', 'piezas'), ('modelo_transistor',)):
            return
        nombre = e.get('nombre')
        fichero = os.path.join(ESQUEMAS, str(nombre), 'esquema.ts')
        if not isinstance(nombre, str) or not os.path.isfile(fichero):
            self.err(ruta + '.nombre', 'no hay ningún esquema «%s» en lib/leccion11/esquemas' % nombre)
            return
        with open(fichero, encoding='utf-8') as fh:
            fuente = fh.read()
        piezas = e.get('piezas')
        if not isinstance(piezas, dict) or not piezas:
            self.err(ruta + '.piezas', 'debe ser un mapa pieza: valor del modelo')
            return
        for p, v in piezas.items():
            if not re.search(r'\b%s:\s*\{' % re.escape(str(p)), fuente):
                self.err('%s.piezas.%s' % (ruta, p), 'el esquema «%s» no tiene la pieza «%s»' % (nombre, p))
            self.nombre_modelo(v, '%s.piezas.%s' % (ruta, p))
        for p in re.findall(r'(\w+):\s*\{\s*obligatoria:\s*true', fuente):
            if p not in piezas:
                self.err(ruta + '.piezas', 'falta la pieza obligatoria «%s» del esquema «%s»' % (p, nombre))
        mt = e.get('modelo_transistor')
        if mt is not None:
            if not isinstance(mt, dict):
                self.err(ruta + '.modelo_transistor', 'debe ser un mapa PARAMETRO: valor del modelo')
            else:
                for k, v in mt.items():
                    if not re.match(r'^[A-Za-z][A-Za-z0-9]*$', str(k)):
                        self.err('%s.modelo_transistor.%s' % (ruta, k), 'no es un nombre de parámetro de SPICE')
                    self.nombre_modelo(v, '%s.modelo_transistor.%s' % (ruta, k))
        return fuente

    def observable(self, fuente, nombre, ruta, analisis=None):
        if fuente is None:
            return
        m = re.search(r'\b%s:\s*\{\s*medida:\s*\'[^\']*\',\s*analisis:\s*\'(\w+)\'' % re.escape(nombre), fuente)
        if not m:
            self.err(ruta, 'el esquema no tiene la lectura «%s»' % nombre)
        elif analisis and m.group(1) not in analisis:
            self.err(ruta, 'la lectura «%s» es de %s y aquí hace falta %s' % (nombre, m.group(1), ' o '.join(analisis)))

    def unidad_modelo(self, nombre):
        """The unit the file's model gives a value or calculation ('' without one), or None when not known."""
        try:
            fuente = self.c._f.d.get('modelo') or {}  # noqa: SLF001 — the file's own model
            crudo = (fuente.get('valores') or {}).get(nombre) or (fuente.get('calculos') or {}).get(nombre)
        except Exception:  # noqa: BLE001
            return None
        return crudo.get('unidad', '') if isinstance(crudo, dict) else None

    def transitorio(self, tr, fuente, ruta, unidad):
        """4.1 (app41-motor4): the ladder's simulation row of a transient from t = 0 (lib/clases40/widgets/sim.ts
        simularMedidaTransitoria): `curva`, an observable `tran` of the schematic; `hasta`, the simulated span (s), a
        value or calculation of the model; and ONE of `nivel` (the time the curve first reaches it: the row is in s),
        `tiempo` (the curve's value then) or `pico: maximo | minimo` (its peak over the span), in the curve's unit."""
        if not self.claves(tr, ruta, ('curva', 'hasta'), ('nivel', 'tiempo', 'pico')):
            return
        cuales = [k for k in ('nivel', 'tiempo', 'pico') if k in tr]
        if len(cuales) != 1:
            self.err(ruta, 'dé uno de «nivel» (el tiempo hasta ese nivel), «tiempo» (el valor de la curva entonces) o «pico» (maximo o minimo)')
            return
        cual = cuales[0]
        uc = None
        curva = tr.get('curva')
        if fuente is not None:
            m = re.search(r'\b%s:\s*\{\s*medida:\s*\'[^\']*\',\s*analisis:\s*\'(\w+)\'(?:,\s*unidad:\s*\'([^\']*)\')?' % re.escape(str(curva)), fuente)
            if not m:
                self.err(ruta + '.curva', 'el esquema no tiene la curva «%s»' % curva)
            elif m.group(1) != 'tran':
                self.err(ruta + '.curva', 'la lectura «%s» es de %s y aquí hace falta una curva de tran' % (curva, m.group(1)))
            else:
                uc = m.group(2)
        if self.nombre_modelo(tr.get('hasta'), ruta + '.hasta'):
            h = self.modelo[tr['hasta']]
            if h <= 0:
                self.err(ruta + '.hasta', 'el tiempo simulado debe ser positivo')
            if self.unidad_modelo(tr['hasta']) not in (None, 's'):
                self.err(ruta + '.hasta', '«%s» debe ser un tiempo (s)' % tr['hasta'])
        if cual == 'pico':
            if tr['pico'] not in ('maximo', 'minimo'):
                self.err(ruta + '.pico', 'debe ser maximo o minimo')
        elif self.nombre_modelo(tr.get(cual), '%s.%s' % (ruta, cual)):
            u = self.unidad_modelo(tr[cual])
            quiere = 's' if cual == 'tiempo' else uc
            if u is not None and quiere is not None and u != quiere:
                self.err('%s.%s' % (ruta, cual), '«%s» está en %s y aquí hace falta %s' % (tr[cual], u or 'sin unidad', quiere or 'sin unidad'))
            if cual == 'tiempo' and isinstance(tr.get('hasta'), str) and tr['hasta'] in self.modelo:
                x = self.modelo[tr['tiempo']]
                if not 0 <= x <= self.modelo[tr['hasta']]:
                    self.err(ruta + '.tiempo', 'el instante debe estar entre 0 y «hasta»')
        # (the row is the ladder's quantity: a time for `nivel`, the curve's unit otherwise)
        fila = 's' if cual == 'nivel' else uc
        if unidad is not None and fila is not None and unidad != fila:
            self.err(ruta, 'la fila da %s y la escalera es de «%s»: ponga magnitud.unidad: %s' % (fila or 'un número sin unidad', unidad, fila))

    def medida(self, m, ruta):
        if not self.claves(m, ruta, ('tipo', 'puntos'), ('funcion', 'metodo', 'acoplamiento', 'alimentacion', 'generador', 'voltios_div', 'lecturas', 'signo')):
            return
        tipo = m.get('tipo')
        if tipo not in ('tension', 'diferencia', 'ganancia', 'corriente'):
            self.err(ruta + '.tipo', 'debe ser tension, diferencia, ganancia o corriente')
            return
        puntos = m.get('puntos')
        n = 1 if tipo == 'tension' else 2
        if not isinstance(puntos, list) or len(puntos) != n:
            # (4.1, app41-motor4: a current is read with the Brymen in series, its two ends where the circuit is opened)
            self.err(ruta + '.puntos', 'debe tener %d punto%s ({ rotulo })%s' % (n, '' if n == 1 else 's', ': los dos extremos donde se abre el circuito, por donde entra la corriente y por donde sale' if tipo == 'corriente' else ''))
        else:
            for i, p in enumerate(puntos):
                if self.claves(p, '%s.puntos[%d]' % (ruta, i), ('rotulo',)):
                    self.texto(p, 'rotulo', '%s.puntos[%d]' % (ruta, i), palabras=12)
        funcion = m.get('funcion')
        metodo = m.get('metodo')
        # (app40f: a voltage by oscilloscope is the peak to peak of one point on CH1 — a ripple, apN#186 — with the
        # generator playing; it takes no «funcion», and says the coupling of CH1)
        pp = tipo == 'tension' and metodo == 'osciloscopio'
        if tipo == 'corriente':
            # (4.1, app41-motor4: the Brymen in series, «A DC» or «A AC» on its µA·mA jack; the FNIRSI's COM is tied to
            # the USB's ground and the generator's, so its multimeter is never put in series)
            if funcion not in ('A DC', 'A AC'):
                self.err(ruta + '.funcion', 'una corriente es «A DC» o «A AC» (el Brymen en serie)')
            if metodo is not None:
                self.err(ruta + '.metodo', 'una corriente se mide siempre con el Brymen en serie: quite «metodo»')
        elif tipo != 'ganancia' and not pp and funcion not in ('V DC', 'V AC'):
            self.err(ruta + '.funcion', 'debe ser «V DC» o «V AC»')
        if tipo == 'ganancia' and funcion is not None:
            self.err(ruta + '.funcion', 'una ganancia es siempre en alterna: quite «funcion»')
        if pp and funcion is not None:
            self.err(ruta + '.funcion', 'una tensión por osciloscopio es su pico a pico en CH1: quite «funcion»')
        if tipo != 'corriente' and metodo is not None and not ((tipo == 'ganancia' and metodo in ('osciloscopio', 'multimetro')) or pp):
            self.err(ruta + '.metodo', 'osciloscopio o multimetro para una ganancia; osciloscopio para el pico a pico de una tensión')
        ac_ = m.get('acoplamiento')
        if ac_ is not None and (not pp or ac_ not in ('AC', 'DC')):
            self.err(ruta + '.acoplamiento', 'solo para una tensión por osciloscopio: AC o DC (un paso a mano)')
        ac = tipo == 'ganancia' or funcion in ('V AC', 'A AC') or pp
        if ac:
            g = m.get('generador')
            if not self.claves(g, ruta + '.generador', ('frecuencia', 'amplitud', 'entrada')):
                pass
            else:
                if self.nombre_modelo(g.get('frecuencia'), ruta + '.generador.frecuencia', solo_valor=False):
                    f = self.modelo[g['frecuencia']]
                    if abs(f - round(f)) > 1e-9 or not 1 <= f <= 50000:
                        self.err(ruta + '.generador.frecuencia', 'el generador del FNIRSI admite por USB hercios enteros de 1 a 50 000 (da %s)' % numero_es(f))
                self.texto(g, 'amplitud', ruta + '.generador', palabras=30)
                self.texto(g, 'entrada', ruta + '.generador', palabras=12)
        elif m.get('generador') is not None:
            self.err(ruta + '.generador', 'solo en alterna')
        if tipo != 'ganancia' and funcion in ('V DC', 'A DC') and not m.get('alimentacion'):
            self.err(ruta + '.alimentacion', 'una medida en continua necesita su alimentación (un paso a mano: la aplicación no la pone)')
        if m.get('alimentacion') is not None:
            self.texto(m, 'alimentacion', ruta, palabras=40)
        vd = m.get('voltios_div')
        if vd is not None:
            if metodo != 'osciloscopio' or not isinstance(vd, list) or len(vd) != 2 or not all(isinstance(x, (int, float)) and x > 0 for x in vd):
                self.err(ruta + '.voltios_div', 'solo con osciloscopio: [V/div de CH1, V/div de CH2], positivos (una tensión usa el de CH1)')
        self.num(m, 'lecturas', ruta, obligatorio=False, minimo=2, maximo=20, entero=True)
        s = m.get('signo')
        if s is not None and s not in (1, -1):
            self.err(ruta + '.signo', 'debe ser 1 o −1')

    # -------------------------------------------------------------- the five cards

    def escalera(self, d):
        self.claves(d, '', ('magnitud', 'escalones'), ('simulacion', 'banco', 'salto', 'comentarios', 'romper'))
        mg = d.get('magnitud')
        if self.claves(mg, 'magnitud', ('rotulo', 'unidad'), ('cifras',)):
            self.texto(mg, 'rotulo', 'magnitud', palabras=6)
            if not isinstance(mg.get('unidad'), str):
                self.err('magnitud.unidad', 'debe ser la unidad SI sin prefijo («» sin unidad)')
            self.num(mg, 'cifras', 'magnitud', obligatorio=False, minimo=1, maximo=6, entero=True)
        esc = d.get('escalones')
        filas = 0
        if not isinstance(esc, list):
            self.err('escalones', 'debe ser una lista de escalones del modelo')
            esc = []
        elif len(esc) < 2:
            self.err('escalones', 'hacen falta al menos dos escalones del modelo')
        ids = set()
        for i, e in enumerate(esc):
            r = 'escalones[%d]' % i
            if not self.claves(e, r, ('id', 'titulo'), ('detalle', 'calculo', 'expr', 'libro')):
                continue
            if not isinstance(e.get('id'), str) or not re.match(r'^[a-z0-9-]+$', e['id']) or e['id'] in ids:
                self.err(r + '.id', 'id de minúsculas, cifras y guiones, único en la escalera')
            ids.add(e.get('id'))
            lib = self.citas(e.get('libro'), r + '.libro')
            self.texto(e, 'titulo', r, libro=lib, palabras=6)
            self.texto(e, 'detalle', r, obligatorio=False, libro=lib, palabras=14)
            if ('calculo' in e) == ('expr' in e):
                self.err(r, 'dé «calculo» (un cálculo del modelo) o «expr» (una expresión), uno de los dos')
            elif 'calculo' in e:
                self.nombre_modelo(e['calculo'], r + '.calculo')
            else:
                self.expresion(e['expr'], r + '.expr')
            filas += 1
        s = d.get('simulacion')
        if s is not None:
            if self.claves(s, 'simulacion', ('titulo', 'esquema'), ('detalle', 'entrada', 'salida', 'transitorio')):
                self.texto(s, 'titulo', 'simulacion', palabras=6)
                self.texto(s, 'detalle', 'simulacion', obligatorio=False, palabras=14)
                fuente = self.esquema(s.get('esquema'), 'simulacion.esquema')
                if s.get('transitorio') is not None:
                    if 'entrada' in s or 'salida' in s:
                        self.err('simulacion', 'con «transitorio» la fila es un valor de una curva: quite «entrada» y «salida» (son de la ganancia de un circuito periódico)')
                    self.transitorio(s['transitorio'], fuente, 'simulacion.transitorio', (mg or {}).get('unidad') if isinstance(mg, dict) else None)
                else:
                    self.observable(fuente, s.get('entrada', 'entrada'), 'simulacion.entrada', ('tran',))
                    self.observable(fuente, s.get('salida', 'salida'), 'simulacion.salida', ('tran',))
            filas += 1
        b = d.get('banco')
        if b is not None:
            if self.claves(b, 'banco', ('titulo', 'medida'), ('detalle',)):
                self.texto(b, 'titulo', 'banco', palabras=6)
                self.texto(b, 'detalle', 'banco', obligatorio=False, palabras=14)
                self.medida(b.get('medida'), 'banco.medida')
            filas += 1
        sal = d.get('salto')
        if sal is not None and (not isinstance(sal, int) or isinstance(sal, bool) or not 0 <= sal < filas):
            self.err('salto', 'debe ser el índice (desde 0) de una fila de la escalera')
        for i, c in enumerate(d.get('comentarios') or []):
            r = 'comentarios[%d]' % i
            if self.claves(c, r, ('entre', 'texto')):
                en = c.get('entre')
                if not isinstance(en, list) or len(en) != 2 or not all(isinstance(x, int) and 0 <= x < filas for x in en) or en[0] >= en[1]:
                    self.err(r + '.entre', 'dos índices de fila (desde 0), el primero menor')
                self.texto(c, 'texto', r, palabras=45)
        rp = d.get('romper')
        if rp is not None:
            if self.claves(rp, 'romper', ('titulo', 'texto', 'valor', 'min', 'max', 'paso', 'rotulo'), ('umbral', 'iguales', 'distintos', 'error')):
                self.texto(rp, 'titulo', 'romper', palabras=8)
                self.texto(rp, 'texto', 'romper', palabras=45)
                self.texto(rp, 'rotulo', 'romper', palabras=8)
                if self.nombre_modelo(rp.get('valor'), 'romper.valor', solo_valor=True) and s and isinstance(s.get('esquema'), dict):
                    if rp['valor'] not in (s['esquema'].get('piezas') or {}).values():
                        self.err('romper.valor', '«%s» no es una pieza del esquema de la simulación: moverlo no cambiaría nada' % rp['valor'])
                if s is None:
                    self.err('romper', 'romper un supuesto vuelve a simular: hace falta «simulacion»')
                elif isinstance(s, dict) and s.get('transitorio') is not None:
                    self.err('romper', 'romper un supuesto mira los semiciclos de un circuito periódico: no va con «simulacion.transitorio»')
                lo = self.num(rp, 'min', 'romper')
                hi = self.num(rp, 'max', 'romper')
                self.num(rp, 'paso', 'romper', minimo=0)
                if lo is not None and hi is not None and lo >= hi:
                    self.err('romper', '«min» debe ser menor que «max»')
                u = self.num(rp, 'umbral', 'romper', obligatorio=False, minimo=0, maximo=1)
                if u is not None and not (rp.get('iguales') and rp.get('distintos')):
                    self.err('romper', 'con «umbral» hacen falta los dos textos, «iguales» y «distintos»')
                self.texto(rp, 'iguales', 'romper', obligatorio=False, palabras=30)
                self.texto(rp, 'distintos', 'romper', obligatorio=False, palabras=30)
                if rp.get('error') is not None and not isinstance(rp.get('error'), str):
                    self.err('romper.error', 'debe ser el id de un error del catálogo del curso')
        return d

    def diseno(self, d):
        # (4.1: without Monte Carlo the variations only describe nothing: they may be left out, and the card gets an
        # empty map, which is what the app reads)
        if isinstance(d, dict) and d.get('montecarlo') is False and 'variaciones' not in d:
            d['variaciones'] = {}
        self.claves(d, '', ('especificaciones', 'posiciones', 'max_partes', 'variaciones'), ('inicio', 'montecarlo', 'exigir', 'histograma', 'banco', 'sobre_el_papel'))
        # (4.1, app41-motor4: a design that stays on paper — the inventory has no such parts, or it is not built on this
        # bench — says so explicitly; the card then offers neither building nor measuring it)
        papel = d.get('sobre_el_papel')
        if papel is not None and papel is not True:
            self.err('sobre_el_papel', 'solo vale «true» (el diseño se queda sobre el papel); si se monta, quítelo')
        if papel is True and d.get('banco') is not None:
            self.err('sobre_el_papel', 'un diseño sobre el papel no se monta ni se mide: quite «banco» o «sobre_el_papel»')
        esp = d.get('especificaciones')
        if not isinstance(esp, list) or not esp:
            self.err('especificaciones', 'hace falta al menos una especificación')
            esp = []
        centradas = 0
        optimos = 0
        for i, e in enumerate(esp):
            r = 'especificaciones[%d]' % i
            if not self.claves(e, r, ('valor', 'rotulo'), ('min', 'max', 'centrar', 'unidad', 'escala', 'optimo')):
                continue
            self.nombre_modelo(e.get('valor'), r + '.valor')
            self.texto(e, 'rotulo', r, palabras=10)
            lo = self.num(e, 'min', r, obligatorio=False)
            hi = self.num(e, 'max', r, obligatorio=False)
            # (app40f: «lo más baja posible», apN#151 — the best the inventory gives with the other specifications met)
            op = e.get('optimo')
            if op is not None:
                optimos += 1
                if op not in ('minimo', 'maximo'):
                    self.err(r + '.optimo', 'optimo es minimo («lo más baja posible») o maximo')
                if e.get('centrar'):
                    self.err(r + '.optimo', 'una especificación que se lleva a lo mejor posible no se centra')
            if lo is None and hi is None and op is None:
                self.err(r, 'dé «min», «max», los dos u «optimo»')
            if lo is not None and hi is not None and lo >= hi:
                self.err(r, '«min» debe ser menor que «max»')
            un = e.get('unidad', '')
            for v in (lo, hi):
                if v is not None:
                    self.numero_libro(v, un, r, self.libro)
            if e.get('centrar'):
                centradas += 1
                if lo is None or hi is None:
                    self.err(r + '.centrar', 'solo se centra una especificación con los dos extremos')
            # (app40e, arreglo 6) a quantity the book centres on a log scale (a frequency: √(196 × 503) = 314 Hz)
            esc = e.get('escala')
            if esc is not None:
                if esc not in ('lin', 'log'):
                    self.err(r + '.escala', 'escala es lin o log')
                elif esc == 'log' and not (lo is not None and hi is not None and lo * hi > 0):
                    self.err(r + '.escala', 'escala: log pide los dos extremos, del mismo signo y sin cero (el centro es su media geométrica)')
        if centradas > 1:
            self.err('especificaciones', 'solo una con «centrar: true»')
        if optimos > 1:
            self.err('especificaciones', 'solo una con «optimo»')
        pos = d.get('posiciones')
        if not isinstance(pos, list) or not pos:
            self.err('posiciones', 'hace falta al menos una posición')
            pos = []
        if optimos and len(pos) != 1:
            self.err('especificaciones', '«optimo» se busca en el inventario para un diseño de una sola posición')
        vistas = set()
        for i, p in enumerate(pos):
            r = 'posiciones[%d]' % i
            if not self.claves(p, r, ('valor', 'tipo', 'rotulo'), ('donde', 'serie', 'tension_minima')):
                continue
            if self.nombre_modelo(p.get('valor'), r + '.valor', solo_valor=True) and p['valor'] in vistas:
                self.err(r + '.valor', '«%s» ya es otra posición' % p['valor'])
            vistas.add(p.get('valor'))
            if p.get('tipo') not in ('resistencia', 'condensador'):
                self.err(r + '.tipo', 'resistencia o condensador')
            self.texto(p, 'rotulo', r, palabras=4)
            self.texto(p, 'donde', r, obligatorio=False, palabras=16)
            if p.get('serie') is not None and p['serie'] not in SERIES:
                self.err(r + '.serie', 'una serie E del libro: %s' % ', '.join(SERIES))
            self.num(p, 'tension_minima', r, obligatorio=False, minimo=0)
        mp = self.num(d, 'max_partes', '', minimo=1, maximo=4, entero=True)
        # (four parts per position grow as the cube of the parts on offer: only with fewer than 30 of them in the seed)
        if mp == 4:
            for i, p in enumerate(pos):
                if isinstance(p, dict) and p.get('tipo') in ('resistencia', 'condensador'):
                    n = inv.piezas_semilla(p['tipo'], p.get('serie'))
                    if n >= 30:
                        self.err('max_partes', 'con 4 piezas por posición, %s ofrece %d piezas del inventario (como mucho 29): use max_partes: 3 o una serie más corta' % (p.get('valor'), n))
        tipos_pos = {p.get('valor'): p.get('tipo') for p in pos if isinstance(p, dict)}
        ini = d.get('inicio')
        fijar = {}
        # (app40g, point 7: every part the starting design takes, in all its positions together — series, lists and
        # { paralelo } alike — checked at the end against the owner's counts, as the app counts a design)
        usadas = []
        if ini is not None:
            if not isinstance(ini, dict):
                self.err('inicio', 'debe ser un mapa posición: valor o lista de valores en serie')
            else:
                for k, v in ini.items():
                    if k not in vistas:
                        self.err('inicio.%s' % k, '«%s» no es una posición' % k)
                        continue
                    # (app40f: { paralelo: [a, b] } for parts in parallel — the book's 100 Ω ∥ 100 Ω —; a list is in series)
                    paralelo = isinstance(v, dict)
                    if paralelo and (set(v) != {'paralelo'} or not isinstance(v.get('paralelo'), list)):
                        self.err('inicio.%s' % k, 'un valor, una lista (en serie) o { paralelo: [valores] }')
                        continue
                    vs = v['paralelo'] if paralelo else (v if isinstance(v, list) else [v])
                    if not vs or not all(isinstance(x, (int, float)) and not isinstance(x, bool) and x > 0 for x in vs) or len(vs) > (d.get('max_partes') or 1):
                        self.err('inicio.%s' % k, 'valores positivos (una lista: en serie; { paralelo: [...] }: en paralelo), como mucho «max_partes»')
                        continue
                    # (the starting design is built from the owner's real parts, nothing else)
                    es_r = tipos_pos.get(k) == 'resistencia'
                    malas = [inv.en_inventario(x, 'Ω' if es_r else 'F') for x in vs]
                    malas = [m for m in malas if m]
                    if malas:
                        self.err('inicio.%s' % k, malas[0])
                        continue
                    usadas.extend((x, 'Ω' if es_r else 'F') for x in vs)
                    # (resistors add in series, capacitors in parallel)
                    suma = paralelo != es_r
                    fijar[k] = sum(vs) if suma else 1 / sum(1 / x for x in vs)
                for m in inv.cantidades_excedidas(usadas):
                    self.err('inicio', 'el diseño de partida %s' % m)
        var = d.get('variaciones')
        if self.claves(var, 'variaciones', (), ('resistencias', 'condensadores', 'valores')):
            for k in ('resistencias', 'condensadores'):
                t = self.num(var, k, 'variaciones', obligatorio=False, minimo=0, maximo=0.5)
                if t is not None:
                    self.numero_libro(t, '', 'variaciones.%s' % k, self.libro)
            if d.get('montecarlo') is not False and any(p.get('tipo') == 'resistencia' for p in pos if isinstance(p, dict)) and var.get('resistencias') is None:
                self.aviso('variaciones.resistencias', 'sin ella, una resistencia sin tolerancia en el inventario no varía en el Monte Carlo')
            vals = var.get('valores') or {}
            if not isinstance(vals, dict):
                self.err('variaciones.valores', 'debe ser un mapa valor del modelo: variación')
                vals = {}
            for k, v in vals.items():
                r = 'variaciones.valores.%s' % k
                if k in vistas:
                    self.err(r, '«%s» es una posición: varía con sus piezas' % k)
                self.variacion(k, v, r)
        mc = d.get('montecarlo')
        # (app40f: `montecarlo: false` when the book says none is needed, apN#152: the verdict is nominal)
        if mc is False:
            for k in ('histograma', 'exigir'):
                if d.get(k) is not None:
                    self.err(k, 'sin Monte Carlo (montecarlo: false) no hay «%s»' % k)
        elif mc is not None and self.claves(mc, 'montecarlo', (), ('muestras', 'semilla')):
            self.num(mc, 'muestras', 'montecarlo', obligatorio=False, minimo=50, maximo=5000, entero=True)
            self.num(mc, 'semilla', 'montecarlo', obligatorio=False, minimo=0, maximo=2 ** 32 - 1, entero=True)
        self.num(d, 'exigir', '', obligatorio=False, minimo=0, maximo=1)
        h = d.get('histograma')
        if h is not None and self.claves(h, 'histograma', (), ('valor', 'barras')):
            if h.get('valor') is not None and h['valor'] not in [e.get('valor') for e in esp if isinstance(e, dict)]:
                self.err('histograma.valor', 'debe ser una de las especificaciones')
            self.num(h, 'barras', 'histograma', obligatorio=False, minimo=4, maximo=40, entero=True)
        # (the starting design, nominally: every specification gives a number)
        if fijar:
            try:
                vals = self.c.valores(fijar)
                for i, e in enumerate(esp):
                    x = vals.get(e.get('valor')) if isinstance(e, dict) else None
                    if not isinstance(x, (int, float)) or not math.isfinite(x):
                        self.err('especificaciones[%d]' % i, 'con el diseño de «inicio» no da un número')
            except Exception as x:  # noqa: BLE001
                self.err('inicio', 'el modelo no se evalúa con ese diseño (%s)' % x)
        b = d.get('banco')
        if b is not None:
            self.medida(b, 'banco')
        return d

    def variacion(self, k, v, r):
        """How one value of the model varies (a relative tolerance, { min, max }, { mas_menos }, { sigma } or { sigma_rel }),
        its numbers in a cited block of the book."""
        self.nombre_modelo(k, r, solo_valor=True)
        try:
            un = self.c._f.modelo.valores[k].get('unidad', '')  # noqa: SLF001 — the unit of the model's value
        except Exception:  # noqa: BLE001
            un = ''
        if isinstance(v, (int, float)) and not isinstance(v, bool):
            if not 0 <= v < 1:
                self.err(r, 'una tolerancia relativa entre 0 y 1')
            else:
                self.numero_libro(v, '', r, self.libro)
        elif isinstance(v, dict) and set(v) == {'min', 'max'}:
            if not all(isinstance(v[x], (int, float)) for x in v) or v['min'] >= v['max']:
                self.err(r, '{ min, max } con min < max')
            else:
                self.numero_libro(v['min'], un, r, self.libro)
                self.numero_libro(v['max'], un, r, self.libro)
        elif isinstance(v, dict) and len(v) == 1 and next(iter(v)) in ('mas_menos', 'sigma', 'sigma_rel'):
            x = next(iter(v.values()))
            if not isinstance(x, (int, float)) or x <= 0:
                self.err(r, 'un número positivo')
            else:
                clave = next(iter(v))
                self.numero_libro(x, '' if clave == 'sigma_rel' else un, r, self.libro)
        else:
            self.err(r, 'una tolerancia (número), { min, max }, { mas_menos }, { sigma } o { sigma_rel }')

    def incertidumbre(self, d):
        self.claves(d, '', ('magnitud', 'medida'), ('referencias',))
        mg = d.get('magnitud')
        if self.claves(mg, 'magnitud', ('rotulo', 'unidad'), ('cifras',)):
            self.texto(mg, 'rotulo', 'magnitud', palabras=6)
            if not isinstance(mg.get('unidad'), str):
                self.err('magnitud.unidad', 'debe ser la unidad SI sin prefijo')
        self.medida(d.get('medida'), 'medida')
        refs = d.get('referencias') or []
        if not isinstance(refs, list):
            self.err('referencias', 'debe ser una lista')
            refs = []
        for i, r in enumerate(refs):
            ru = 'referencias[%d]' % i
            if not self.claves(r, ru, ('rotulo',), ('calculo', 'simulacion', 'variaciones', 'medidas')):
                continue
            self.texto(r, 'rotulo', ru, palabras=8)
            if ('calculo' in r) == ('simulacion' in r):
                self.err(ru, 'dé «calculo» (del modelo) o «simulacion» ({ esquema, lectura }), uno de los dos')
            elif 'calculo' in r:
                if self.nombre_modelo(r['calculo'], ru + '.calculo'):
                    r['cifras'] = self.cifras_de(r['calculo'], (mg or {}).get('cifras') if isinstance(mg, dict) else None)
                # (the reference's own uncertainty: a GUM of the model's inputs as the class says they vary)
                va = r.get('variaciones')
                if va is not None:
                    if not isinstance(va, dict) or not va:
                        self.err(ru + '.variaciones', 'un mapa valor del modelo: variación (como en diseno)')
                    else:
                        for k, v in va.items():
                            self.variacion(k, v, '%s.variaciones.%s' % (ru, k))
                # (app40f: values of the model that are the learner's measurements on other cards of the class — the
                # pilot's gain predicted «con tu VC», apN#110 — published as [{ valor, tarjeta, titulo }])
                me = r.get('medidas')
                if me is not None:
                    r['medidas'] = self.medidas_de_tarjetas(me, ru + '.medidas', va if isinstance(va, dict) else {})
            else:
                if 'medidas' in r:
                    self.err(ru + '.medidas', 'solo una referencia «calculo» toma valores medidos en otras tarjetas')
                if 'variaciones' in r:
                    self.err(ru + '.variaciones', 'solo una referencia «calculo» lleva variaciones (la simulación se toma como exacta)')
                s = r['simulacion']
                if self.claves(s, ru + '.simulacion', ('esquema', 'lectura')):
                    fuente = self.esquema(s.get('esquema'), ru + '.simulacion.esquema')
                    self.observable(fuente, str(s.get('lectura')), ru + '.simulacion.lectura', ('op', 'ac'))
        return d

    def tarjeta_de_la_clase(self, id_):
        """A card of this class file by its id (with the index of its block), or None."""
        try:
            bloques = self.c._f.d.get('bloques') or []  # noqa: SLF001 — the class's own cards
        except Exception:  # noqa: BLE001
            return None
        for b in bloques:
            for t in (b.get('tarjetas') or []) if isinstance(b, dict) else []:
                if isinstance(t, dict) and t.get('id') == id_:
                    return t
        return None

    def medidas_de_tarjetas(self, me, ruta, variaciones):
        """`medidas: { V_Cm: banco-vc }`: each a VALUE of the model replaced, on the learner's device, by what that card
        of the class measured (an «incertidumbre» card whose quantity has the value's unit), with its U. Compiled as a
        list { valor, tarjeta, titulo, unidad, rotulo[, min, max, mensaje] }.

        app40g (I3): the long form `V_Cm: { tarjeta: banco-vc, min, max, mensaje }` gives the domain where the model
        holds for that measurement (each end a number written in a cited block, or a value or expression of the model,
        evaluated with the card's values); outside it, or when the reference with the measurement is not finite or
        changes sign from its nominal, the app says `mensaje` (or a generic sentence) and gives no verdict."""
        out = []
        if not isinstance(me, dict) or not me:
            self.err(ruta, 'un mapa valor del modelo: id de la tarjeta de la clase que lo mide (o { tarjeta, min, max, mensaje })')
            return out
        propia = (self.c.tarjeta or {}).get('id')
        for k, t in me.items():
            r = '%s.%s' % (ruta, k)
            if not self.nombre_modelo(k, r, solo_valor=True):
                continue
            if k in variaciones:
                self.err(r, '«%s» es una medida: su incertidumbre es la de la tarjeta que la mide, no una variación' % k)
            dominio = {}
            if isinstance(t, dict):
                if not self.claves(t, r, ('tarjeta',), ('min', 'max', 'mensaje')):
                    continue
                dominio = t
                t = t.get('tarjeta')
            x = self.tarjeta_de_la_clase(t) if isinstance(t, str) else None
            if x is None:
                self.err(r, '«%s» no es una tarjeta de esta clase' % t)
                continue
            if t == propia:
                self.err(r, 'la referencia no puede salir de la medida de su propia tarjeta')
                continue
            if x.get('tipo') != 'incertidumbre':
                self.err(r, '«%s» no es una tarjeta «incertidumbre» (la que publica una medida con su incertidumbre)' % t)
                continue
            try:
                vm = self.c._f.modelo.valores[k]  # noqa: SLF001 — the model's value (its unit and symbol)
            except Exception:  # noqa: BLE001
                vm = {}
            un = vm.get('unidad', '')
            unm = ((x.get('datos') or {}).get('magnitud') or {}).get('unidad')
            if unm != un:
                self.err(r, '«%s» mide en «%s» y «%s» va en «%s»' % (t, unm, k, un))
                continue
            y = {'valor': k, 'tarjeta': t, 'titulo': x.get('titulo') or t, 'unidad': un, 'rotulo': vm.get('sim') or k}
            ext = {}
            for e in ('min', 'max'):
                if e not in dominio:
                    continue
                v = dominio[e]
                if isinstance(v, bool) or v is None:
                    self.err('%s.%s' % (r, e), 'un número del libro o un valor o expresión del modelo')
                elif isinstance(v, (int, float)):
                    if self.numero_libro(v, un, '%s.%s' % (r, e)) is not None:
                        ext[e] = float(v)
                else:
                    z = self.expresion(str(v), '%s.%s' % (r, e))
                    if z is not None:
                        ext[e] = z
            if 'min' in ext and 'max' in ext and not ext['min'] < ext['max']:
                self.err(r, 'el dominio de %s va de min a max: min (%.6g) debe ser menor que max (%.6g)' % (k, ext['min'], ext['max']))
                ext = {}
            nominal = self.modelo.get(k)
            if isinstance(nominal, (int, float)) and (('min' in ext and nominal < ext['min']) or ('max' in ext and nominal > ext['max'])):
                self.err(r, 'el valor del fichero, %s = %.6g, queda fuera de su propio dominio' % (k, nominal))
            y.update(ext)
            if 'mensaje' in dominio:
                m = self.texto(dominio, 'mensaje', r, palabras=30)
                if m:
                    y['mensaje'] = m
            out.append(y)
        return out

    def hoja(self, d):
        self.claves(d, '', ('componente', 'fuente', 'parametros'), ())
        if not isinstance(d.get('componente'), str) or not d['componente'].strip():
            self.err('componente', 'el nombre del componente («BC547B»)')
        f = d.get('fuente')
        if self.claves(f, 'fuente', ('fabricante', 'documento', 'revision', 'url'), ('fecha',)):
            for k in ('fabricante', 'documento', 'revision'):
                if not isinstance(f.get(k), str) or not f[k].strip():
                    self.err('fuente.' + k, 'debe ser un texto')
            u = f.get('url')
            if not isinstance(u, str) or not re.match(r'^https://[^\s/]+\.[^\s/]+/\S*$', u):
                self.err('fuente.url', 'el enlace https al PDF oficial del fabricante')
            elif any(a in u.lower().split('/')[2] for a in AGREGADORES):
                self.err('fuente.url', 'no es la web del fabricante: enlace su PDF oficial, no una copia')
        ps = d.get('parametros')
        if not isinstance(ps, list) or not ps:
            self.err('parametros', 'hace falta al menos un parámetro')
            ps = []
        ids = set()
        ref = self.c.banco_referencia or {}
        for i, p in enumerate(ps):
            r = 'parametros[%d]' % i
            if not self.claves(p, r, ('id', 'nombre', 'unidad', 'pagina'), ('min', 'tip', 'max', 'condiciones', 'banco', 'libro')):
                continue
            if not isinstance(p.get('id'), str) or not re.match(r'^[a-z0-9-]+$', p['id']) or p['id'] in ids:
                self.err(r + '.id', 'id de minúsculas, cifras y guiones, único en la hoja')
            ids.add(p.get('id'))
            lib = self.citas(p.get('libro'), r + '.libro')
            self.texto(p, 'nombre', r, libro=lib, palabras=10)
            self.texto(p, 'condiciones', r, obligatorio=False, libro=lib, palabras=20)
            if not isinstance(p.get('unidad'), str):
                self.err(r + '.unidad', 'la unidad SI sin prefijo («» sin unidad)')
            self.num(p, 'pagina', r, minimo=1, entero=True)
            hay = False
            escritos = {}
            for k in ('min', 'tip', 'max'):
                v = self.num(p, k, r, obligatorio=False)
                if v is not None:
                    hay = True
                    e = self.numero_libro(v, p.get('unidad', ''), '%s.%s' % (r, k), lib)
                    if e:
                        escritos[k] = e
            # (the card shows each figure as the book writes it, «0,55 V», not «550 mV»)
            if escritos:
                p['escritos'] = escritos
            if not hay:
                self.err(r, 'dé al menos uno de «min», «tip», «max»')
            b = p.get('banco')
            if b is not None and self.claves(b, r + '.banco', (), ('cifra', 'tarjeta')):
                if ('cifra' in b) == ('tarjeta' in b):
                    self.err(r + '.banco', 'dé «cifra» (de banco-referencia.json) o «tarjeta» (una medida de esta clase), uno de los dos')
                elif 'cifra' in b and b['cifra'] not in (ref.get('cifras') or {}):
                    self.err(r + '.banco.cifra', 'banco-referencia.json no tiene la cifra «%s»' % b['cifra'])
                elif 'tarjeta' in b and not isinstance(b['tarjeta'], str):
                    self.err(r + '.banco.tarjeta', 'el id de una tarjeta de esta clase')
        return d

    def pieza(self, d):
        """4.1 (app41): «¿Qué pieza es?» (web/src/lib/clases40/widgets/pieza.ts DatosPieza): `patas` 2 (a part of two
        legs, and turned round) or 3 (a transistor, six captures); `ohmios`, the series resistor the class proposes, a
        resistor of the owner's inventory of 1 kΩ or more (absent: the app's 2 kΩ). What the tool says is the bench's, not the class's:
        nothing else is given."""
        self.claves(d, '', ('patas',), ('ohmios',))
        if d.get('patas') not in (2, 3) or isinstance(d.get('patas'), bool):
            self.err('patas', '2 (una pieza de dos patas) o 3 (un transistor)')
        o = self.num(d, 'ohmios', '', obligatorio=False, minimo=1)
        if o is not None:
            no = inv.en_inventario(o, 'Ω', 'resistencia')
            if no:
                self.err('ohmios', no)
            elif o < 1000:
                # (review of app41, M8: the app's MINIMO_SERIE; the link's captures used 1 kΩ and 2 kΩ)
                self.err('ohmios', 'la resistencia en serie tiene que ser de 1 kΩ o más: con menos, una pieza en corto dejaría el generador del FNIRSI casi en cortocircuito')
        return dict(d)

    def seguridad(self, d):
        self.claves(d, '', ('referencias',), ('etiquetas', 'instrumentos', 'por_instrumento'))
        refs = d.get('referencias')
        textos = []
        if not isinstance(refs, list) or not refs:
            self.err('referencias', 'hacen falta los bloques del libro que lo dicen («capNN#n»)')
            refs = []
        pi = d.get('por_instrumento') or {}
        if not isinstance(pi, dict) or not all(k in ('fnirsi', 'brymen') and isinstance(v, list) for k, v in pi.items()):
            self.err('por_instrumento', 'un mapa fnirsi/brymen: lista de bloques citados')
            pi = {}
        for k, v in pi.items():
            for x in v:
                if x not in refs:
                    self.err('por_instrumento.%s' % k, '«%s» debe estar también en «referencias»' % x)
        for i, k in enumerate(refs):
            r = 'referencias[%d]' % i
            if not isinstance(k, str) or not self.c.cita(k):
                self.err(r, 'la cita «%s» no está en el mapa «libro» del fichero' % k)
                continue
            b = self.c.bloque(k)
            if b is None:
                self.err(r, 'el libro no tiene el bloque «%s»' % k)
                continue
            tx = self.c.texto_bloque(k)
            textos.append({'clave': k, 'texto': tx, 'ruta': ruta_lector(k), 'donde': donde_lector(k), 'tu': usa_tu(tx)})
        etiquetas = []
        refs_json = {}
        try:
            with open(os.path.join(LIBRO, 'refs.json'), encoding='utf-8') as fh:
                refs_json = json.load(fh)
        except (OSError, ValueError):
            self.aviso('etiquetas', 'sin web/public/libro/refs.json no se comprueban las etiquetas')
        for i, e in enumerate(d.get('etiquetas') or []):
            r = 'etiquetas[%d]' % i
            # (the book's labels of its appendices are upper case: sec-D.4, sec-L.9, sec-N.8; app40e, arreglo 3)
            if not isinstance(e, str) or not re.match(r'^(sec|fig|tab|cap|ap)-[A-Za-z0-9][A-Za-z0-9.-]*$', e):
                self.err(r, 'una etiqueta del libro («sec-…»)')
                continue
            x = refs_json.get(e) if isinstance(refs_json, dict) else None
            if x is None:
                self.aviso(r, 'el libro todavía no tiene «%s» (la edición 4.6 la añadirá): la tarjeta lo dice así' % e)
            etiquetas.append({'etiqueta': e, 'existe': x is not None, **({'num': x.get('num'), 'parte': x.get('parte')} if isinstance(x, dict) else {})})
        ins = d.get('instrumentos')
        if ins is not None and (not isinstance(ins, list) or not all(x in ('fnirsi', 'brymen') for x in ins)):
            self.err('instrumentos', 'una lista con fnirsi y/o brymen')
        out = dict(d)
        out['textos'] = textos
        out['etiquetas'] = etiquetas
        return out


def validar(tipo, datos, ctx):
    """Validate (ctx.error(msg)) and return the compiled `datos` (CONTRATO_CLASES.md §5.1)."""
    if tipo not in TIPOS:
        ctx.error('tipo «%s» desconocido para app40b' % tipo)
        return datos
    if not isinstance(datos, dict):
        ctx.error('«datos» debe ser un mapa')
        return {}
    if not datos:
        # (a draft card without its data yet: the app says so on the card; not an error while the class is written)
        ctx.aviso('«datos» vacío: la tarjeta dirá que todavía no tiene su contenido')
        return {}
    return getattr(_V(ctx), tipo)(datos)
