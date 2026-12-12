# Contrato de las clases magistrales (app 4.0)

Autor: app40a (motor, formato, compilador, rutas, almacenes). Lectores: app40b (escalera, diseño, incertidumbre,
hojas de características, seguridad), quien escriba las 11 clases desde el libro 4.6, y el jefe.
Versión del contrato: **1** (10-dic-2026). Cambios posteriores: al final, «Registro de cambios», con fecha.

Este documento basta para escribir una clase. La guía de las lecciones 1.1 (`contenido/lecciones11/GUIA.md`) sigue
valiendo para lo que aquí se reutiliza tal cual: el **texto** (§3.3 de la guía), el **modelo** (§3.2) y la regla de
los **números** (§6). Lo que no se dice aquí no existe: una clave desconocida es un error del compilador.

---

## 1. Ficheros

```
contenido/clases40/<curso>.yaml               la clase (una por curso)
contenido/clases40/<curso>.errores.yaml       el catálogo de errores conceptuales del curso
contenido/clases40/<curso>.diagnostico.yaml   la prueba de diagnóstico del principio del curso
contenido/clases40/<curso>.examen.yaml        el simulacro de examen del curso
contenido/clases40/<curso>.proyecto.yaml      el proyecto que recorre el curso
```

`<curso>` es el `id` de `web/src/lib/aprendizaje/cursos.ts`: `fundamentos`, `analisis`, `analogica`, `digital`,
`potencia`, `senales`, `sensores`, `taller`, `placas`, `proyectos`, `consolas`. Los cinco ficheros de un curso son
obligatorios para publicarlo; un curso con solo algunos se compila con aviso y la app enseña lo que haya.

### Compilar

```sh
python3 contenido/clases40.py --comprobar            # comprueba todas; no escribe nada
python3 contenido/clases40.py --solo analogica       # comprueba todas, escribe solo ese curso (y el índice)
python3 contenido/clases40.py                        # todas (lo llama también contenido/generar.py al final)
python3 contenido/clases40.py --comprobar --fuentes <carpeta>   # comprobar otra carpeta de YAML (--salida: otra salida)
```

Escribe `web/public/libro/clases40/<curso>.json` (los cinco ficheros del curso juntos) y
`web/public/libro/clases40/indice.json`. Con **un solo error** no escribe nada y sale con código 1; cada error dice
fichero, ruta del elemento (`bloques[1].tarjetas[2].pasos[0]`) y qué falla. Es idempotente («sin cambios» la segunda
vez). Solo lee `web/public/libro/partes/*.json`, `indice.json` y `lecciones11/indice.json`: no necesita Typst ni las
fuentes del libro.

## 2. Reglas comunes

- **Solo el libro (edición 4.6).** Todo número es (a) del texto de un bloque citado, (b) un valor o cálculo del
  modelo (con `{{…}}` o comprobado en `comprobar`), o (c) un valor medido que viene del banco del lector en el
  momento (nunca escrito en el fichero). Nada de valores de maqueta. Ver §2.4.
- UI en español de España, de **usted**; el libro va de tú, la app no.
- `id`: minúsculas, cifras y guiones (`[a-z0-9-]+`), único **en todo el curso** (los cinco ficheros), estable: el
  progreso, los errores mostrados y los exámenes cuelgan de él. **No se cambia una vez publicado.** Reservados (no
  valen como `id` de bloque): `pregunta`, `cierre` (solo para el bloque de cierre), `diagnostico`, `examen`,
  `proyecto`, `errores`, `proyeccion`, `aula`.
- `estado: borrador | final` en cada fichero. Un borrador se publica (para probar) con la franja «Borrador:
  contenido provisional» en toda la clase.

### 2.1 Citas: `libro`

Cada fichero tiene un mapa `libro` de citas; la clave es siempre `"capNN#n"` (parte e índice del bloque de primer
nivel en `web/public/libro/partes/capNN.json`, el `data-b` del lector) y el valor una **cita literal** de su texto
(unas palabras seguidas; el compilador comprueba que el bloque la contiene, comparando sin etiquetas HTML y con
espacios normalizados; 4.1: un superíndice del libro se cita como lo ve el lector, «10⁵», «10⁻¹⁹», «xⁿ⁻¹» con los
caracteres Unicode cuando todos los tienen —cifras, signos, paréntesis, n, i, e, r, T, N— y con la marca de las clases
en otro caso, «e^{−t/τ}», «10^{0,1}»; nunca «105»). 4.1 (app41-motor5): en el texto que lee el compilador las celdas de
una tabla van unidas por « | » (y la tabla, cerrada por él a los dos lados), para que dos cifras de celdas distintas
—«2» y «127» en apR#51— no se lean como un número (2127: el espacio es también el separador de millares) ni una cifra
tome la unidad de la celda siguiente; «2 127» dentro de una misma celda sigue siendo 2127. La cita literal de una fila
se puede seguir escribiendo con espacios, como la ve el lector («β IB IC VE VCE 50 23,7 µA»), o con « | »: el bloque la
contiene de las dos maneras (`clases40.py` `contiene_cita`). Sirven las partes `capNN`, `apX` y `consola-<maquina>`. Cada elemento que enseña algo
(bloque, tarjeta, paso, opción con número, parte de examen, etapa) lleva `libro: ["capNN#n", …]` con claves del mapa.
Un bloque citado que nadie usa da aviso.

Para ver los bloques:

```sh
python3 -c "
import json,re; d=json.load(open('web/public/libro/partes/cap26.json'))
for i,b in enumerate(d['bloques'][116:140],116): print(i,b['t'],re.sub('<[^>]+>','',json.dumps(b,ensure_ascii=False))[:200])"
```

### 2.2 Texto

El de la guía 1.1 §3.3: `{{calculo}}` (valor vivo con su unidad), `R₁`, `V_{BE}`, `x^{2}`, `**negrita**`. Sin HTML.
Entre comillas dobles todo texto con `: ` o que empiece por `{`, `[`, `*`, `-`. Límites de palabras: título ≤ 14,
texto de tarjeta ≤ 60 (una clase explica más que una lección), opción ≤ 20, explicación/pista ≤ 45.

### 2.3 Modelo

`modelo: { valores: {…}, calculos: {…} }` exactamente como la guía 1.1 §3.2 (lenguaje de las calculadoras,
`par(a, b)` es el paralelo, unidades SI sin prefijo, `cifras`, `si/entonces/sino`). Hay un modelo por fichero (el
montaje de la clase); una tarjeta puede cambiar valores con `fijar: {R_C: 2000}` (solo para ella). El compilador
evalúa el modelo y rechaza un cálculo que no dé un número finito con los valores del fichero ni con los de cada
`fijar`.

Cada **valor** dice de dónde sale: `libro: ["capNN#n"]` u `origen: inventario` (uno de los dos, no los dos). Un valor
sin ninguno es un error. Lo que comprueba el compilador (revisión 4.0, app40c):

- `libro`: un bloque citado escribe **esas cifras con esa unidad**: 0.02585 V casa con «25,85 mV» (el prefijo SI tiene
  que ser el escrito), 5100 Ω con «5,1 kΩ». Un número que el libro escribe suelto («V_B = V_E + 0,7») casa solo cifra
  a cifra, sin prefijo; uno seguido de **otra** unidad, nunca (0.0003 V no sale de «300 seg»). Un valor **sin
  unidad** no lleva prefijo (β = 0.15 no sale de «β = 150»); «5 %» vale 0.05. El redondeo no vale: 0.66 V no sale de
  «0,7 V».
  4.1 (app41-motor3): las unidades compuestas con sus prefijos se leen enteras: 1.65e9 con `unidad: V/s` casa con
  «1,65 V/ns» (y 1.65 V ya no: «V/ns» no es «V»), 0.001 s con «1 ms/div» (la división y la década son cuentas), 10 con
  `unidad: ppm/°C` con «10 ppm/°C». «ppm» y «ppb» son fracciones como «%»: un valor sin unidad casa con «20 ppm» como
  2e-5 y también como 20 (como lo contaban las clases anteriores a la 4.1). Las potencias de diez son un número:
  «2 × 10⁵» y `2·10^{5}` valen 2e5 (y la mantisa, 2, sigue casando suelta). El primer número de un rango toma la unidad
  del rango si suelto no casa: «63,5 a 63,7 nF» escribe 6.35e-8 F (separadores «a», «y», «o», «hasta», «–», «-»). Un
  símbolo de una letra que el libro usa también como nombre (C, N, T, h, m, g…) o una palabra (min, día) solo es unidad
  dentro de una compuesta o con exponente («m/s», «N·m», «mm²»): «8 760 h» y «−169 C·(1 + |A|)» siguen sueltos.
- `origen: inventario`: la pieza está en la semilla del dueño (`web/src/lib/clases40/widgets/inventario.ts` `SEMILLA`,
  copiada para el compilador en `contenido/clases40_inventario.py`; una prueba comprueba que coinciden): una resistencia
  de 10 Ω, 100 Ω, 220 Ω, 330 Ω, 1 kΩ, 2 kΩ, 5,1 kΩ, 10 kΩ, 100 kΩ o 1 MΩ; un condensador E6 de 1 µF a 1000 µF o el
  cerámico 104 (100 nF). La resistencia de 1 kΩ, el cerámico 104 y el LED rojo son los que mide el apéndice M del libro
  en el banco del autor (el libro no dice cuántos hay: cantidad sin anotar). Otra unidad, error («cite el libro»). Con `pieza` (opcional) se dice de qué tipo: `resistencia` (por defecto en Ω),
  `potenciometro` (Ω, con `ley: lin | log` si importa), `condensador` (por defecto en F: electrolíticos E6 y
  cerámicos), `electrolitico`, `ceramico`; o una pieza que se nombra por su **referencia** (`pieza: transistor |
  diodo | integrado | pulsador | interruptor` y `referencia: "BC547B"`), cuyo número no es el de la pieza (un
  interruptor del modelo, un dato del libro) y no se comprueba contra ella. Potenciómetros, cerámicos, integrados,
  pulsadores e interruptores tienen ya su tipo en la app y su tabla en el compilador, **vacía** hasta que el dueño
  dé los suyos (los cerámicos tienen el 104 del apéndice M; los diodos, también el LED rojo): hasta entonces una clase
  que los nombre se rechaza («ninguno anotado todavía»).
- Lo mismo para cada número de un `fijar` (de una tarjeta, de un paso, de una fase de un ejemplo), de un
  `comprobar[].con` y del `inicio` de un diseño: del inventario si el valor es del inventario; si no, escrito en un
  bloque citado por el valor o por el elemento.
- Números en notación científica: el compilador lee `1e-16`, `3.3e9` y `1.5e+3` como números (regla de YAML 1.2; el
  PyYAML de serie los leería como texto). Un campo numérico escrito entre comillas (`"1e-4"`, `"0,5"`) se convierte si
  es un número válido y, si no, es un error que dice el campo («"abc" no es un número»): valores del modelo, `min` y
  `max` de las variables, `fijar`, `comprobar` (`con` y `tol`), `tol` de pasos y respuestas, `tolerancia` de `estimar`.
  Un JSON publicado nunca lleva un número como texto; los dos gemelos (`clases40_expr.py` `revisar_paso` y
  `simbolico.ts` `revisarPaso`) rechazan un dominio que no sea de números («faltan min y max numéricos») y la app,
  ante uno así, dice que el paso no se puede comprobar (`interno`).

```yaml
V_T: { sim: "V_{T}", unidad: V, valor: 0.02585, libro: ["cap26#119"] }
R_C: { sim: "R_{C}", unidad: Ω, valor: 5100, origen: inventario }
R_P: { sim: "R_{P}", unidad: Ω, valor: 10000, origen: inventario, pieza: potenciometro, ley: lin }   # cuando el dueño lo dé
S1: { tipo: interruptor, valor: 1, origen: inventario, pieza: pulsador, referencia: "…" }            # ídem
```

### 2.4 Números

Cada número escrito en un texto (títulos, textos, opciones, explicaciones, pistas, ideas, rúbricas, guion) debe:

1. estar en el texto de un bloque citado por ese elemento **o por uno que lo contiene** (la tarjeta, su bloque, la
   clase); se compara como la guía 1.1 §6: «5,1 kΩ» casa con 5100 y con «5,1 kΩ» del libro, «3,33» con 3,333; o
2. ser un valor del modelo (`valores`, con sus `fijar`), o lo que da un `comprobar` de ese elemento o de uno que lo
   contiene:

```yaml
comprobar:
  - { A_v: -122 }                       # con los valores del elemento (tol relativa 0,5 % por defecto)
  - { con: { R_L: 10000 }, A_v_L: -80, tol: 0.01 }
```

Exentos: los enteros del 0 al 10 sueltos **sin unidad** («3 pasos», «paso 2 de 4»; «7 V» o «2 mA» no están exentos:
se comprueban; tampoco la unidad en palabras —«7 voltios», «3 miliamperios», «2 kiloohmios», «3 dB»—, una razón
—«unas 7 veces»— ni «8 por ciento»; 4.1: ni «10 ppm» ni el primero de un rango con unidad, «2 a 3 mA»), la tolerancia de la respuesta de una parte de examen dicha en su rúbrica («dentro del 5 %»), los
números dentro de nombres
(`R₁`, `cap26`, «sección 26.3» citada) y los campos numéricos (`minutos`, `puntos`, `tol`…). Los `{{…}}` no se
comprueban (los calcula la app). 4.1 (app41-motor4): las referencias de piezas, encapsulados y normas son nombres, no
cifras: un número pegado a letras («BC547B», «LM317», «ATmega328P»), seguido de mayúsculas y más cifras («1N4148»,
«74HC595», «74HCT04») o unido por un guion a letras («TO-220», «SOT-23», «RS-485», «R-2R»). Un guion entre cifras
(«3-5 V») y el signo menos («−12 V») siguen siendo números.

4.1 (app41-motor5), porcentajes: un número seguido de «%» (o de «ppm», «ppb», solos) casa con el modelo como está
escrito y **también como fracción**, la regla de los valores del modelo (§2.3, «5 %» vale 0,05): «9,1 %» casa con un
valor sin unidad 0.091 y con uno de `unidad: "%"` 9.1, y con un «0,091» del libro citado. La fracción no lleva prefijo SI
(«9,1 %» es 0,091, no 91 ni 0,000091); el número tal como está escrito sí lo sigue llevando, como antes de la 4.1 (`coincide`).

## 3. La clase: `contenido/clases40/<curso>.yaml`

```yaml
curso: analogica
id: emisor-comun                      # id de la clase (estable)
estado: borrador
titulo: "El amplificador en emisor común"
minutos: 55                           # 50–60; la suma de los bloques debe quedar a ±5 min
libro: { "cap26#127": "Consecuencia de diseño", … }
modelo: { valores: {…}, calculos: {…} }

montaje:                              # tarjeta lateral «El montaje» del mapa
  texto: "BC547B · R1 100 kΩ · …"     # números: del modelo o del libro
  figura: "cap26#137"                 # opcional: una figura del libro (bloque t: figura), o
  esquema: { nombre: emisor-comun, piezas: {…} }   # (4.0: aún no se dibuja en una clase: aviso; use figura)
  libro: ["cap26#137"]
material: "El generador del FNIRSI para la entrada, …"   # tarjeta «Lo que necesita»; 4.1: o { texto, libro } (abajo)
en_el_libro:                          # tarjeta «En el libro»: enlaces al lector (cada texto, distinto: app40g)
  - { texto: "Capítulo 26 · la ganancia solo depende de la caída en R_{C}", ref: "cap26#127" }
  - { texto: "Ejercicios del capítulo 26", ref: "cap26#ejercicios" }   # «#ejercicios»: el primer bloque de ejercicios

pregunta_inicial: {…}                 # §3.1
bloques: [ … ]                        # §3.2: 3 o 4 bloques y, el último, el cierre (§3.10)
no_aplica:                            # obligatorio para cada función de §3.11 que la clase no tenga
  diseno: "Por qué no hay diseño con especificaciones en esta clase."
```

**Textos del fichero que citan el libro** (4.1, app41-motor4): `material` de la clase, `enunciado` del simulacro (§7) y
`texto` del proyecto (§8) no son de ningún elemento con `libro`, así que con un texto a secas solo admiten números del
modelo. Cada uno admite también la forma `{ texto: "…", libro: ["capNN#n", …] }` (claves del mapa `libro` del fichero,
como el `montaje`): sus bloques citados dan números al texto como a cualquier elemento (§2.4). Se publica el texto.

```yaml
material: { texto: "Un regulador en TO-220 y una pila que marque 0,9 V.", libro: ["cap01#197"] }
```

El mapa de la clase (maqueta «Mapa de la clase») enseña: curso, «Clase de {curso}», minutos; el título; la pregunta
con su predicción; la lista de bloques (número, título, `minutos`, `resumen`, y Hecho / «Paso n de m» / pendiente);
«Seguir con el bloque n», «Proyectar la clase»; y a la derecha `montaje`, `material` y `en_el_libro`.

### 3.1 `pregunta_inicial`

```yaml
pregunta_inicial:
  texto: "Con los valores del montaje, la fórmula del libro da una ganancia de {{A_v}}. Si le pone una carga de 10 kΩ, ¿cuánto cree que medirá en su banco, y por qué?"
  libro: ["cap26#127"]
  respuesta:
    tipo: numero                      # numero | opciones | texto
    unidad: ""                        # numero: su unidad (SI sin prefijo; '' sin unidad)
    # opciones: [ {texto, bien?: true} ]   para tipo opciones (sin explicación: se ve al final)
  comparar_en: escalera               # id del bloque donde se compara (el mapa dice «la compara con su medida en el
                                      # bloque n» solo si `comparar` tiene una tarjeta que mide en el banco —incertidumbre,
                                      # o escalera o diseno con su `banco`—; si no, «la compara en el bloque n»)
  comparar:                           # con qué se compara, en el bloque comparar_en y en el resumen del cierre
    - { calculo: A_v, rotulo: "La fórmula del libro" }
    - { tarjeta: escalera-ganancia, rotulo: "Su banco" }   # el resultado que publicó esa tarjeta (§6.3)
```

La predicción se guarda al escribirla (sincronizada) y no se cambia después de abrir el bloque 1 (se puede ver).
`texto` no se puntúa: se le enseña al final junto a la respuesta de la clase.

### 3.2 `bloques`

```yaml
bloques:
  - id: polarizacion
    titulo: "Polarización: dónde está el punto de trabajo"
    minutos: 12                       # 10–15 (el cierre 5–10)
    resumen: "cálculo a mano, simulación y medida de V_{C} en su banco"   # subtítulo del mapa (≤ 14 palabras)
    libro: ["cap06#…"]
    tarjetas: [ … ]                   # en orden; tipos de §3.3–§3.9 y §5
    comprobacion: estimar-vc          # id de la tarjeta que cierra el bloque (puntuable: deduccion, ejemplo,
                                      # estimar, concepto, o una de app40b que llame a completar con bien)
    proyeccion: {…}                   # opcional (§3.12), también en cada tarjeta
```

Un bloque está **hecho** cuando su tarjeta `comprobacion` está hecha (acertada o cerrada tras pedir la solución).
El avance del bloque es «Paso n de m» por tarjetas. Se reanuda en la tarjeta donde se dejó.

Campos comunes de toda tarjeta: `id`, `tipo`, `titulo`, `texto` (opcional), `libro`, `fijar`, `comprobar`,
`proyeccion`, `fase` (opcional: la etiqueta pequeña; por defecto la del tipo). Tipos:

| tipo | qué es | §|
|---|---|---|
| `explicacion` | texto (y opcionalmente una figura del libro o un esquema vivo) para leer | 3.3 |
| `deduccion` | deducción guiada con comprobación simbólica | 3.4 |
| `ejemplo` | ejemplo resuelto que se desvanece | 3.5 |
| `estimar` | orden de magnitud antes de calcular | 3.6 |
| `concepto` | pregunta de concepto contra errores conceptuales | 3.7 |
| `escalera`, `diseno`, `incertidumbre`, `hoja`, `seguridad` | de app40b | 5 |
| `pieza` | «¿Qué pieza es?» en el banco del lector (4.1, opcional) | 5.3 |

### 3.3 `explicacion`

```yaml
- id: punto-trabajo
  tipo: explicacion
  titulo: "…"
  texto: "…"
  figura: "cap06#210"                 # opcional: figura del libro
  esquema: { … }                      # (4.0: aún no se dibuja en una clase: aviso; use figura)
  libro: ["cap06#209"]
```

### 3.4 `deduccion`

```yaml
- id: deduccion-ganancia
  tipo: deduccion
  titulo: "¿De dónde sale −I_{C}·R_{C}/V_{T}?"
  libro: ["cap26#121", "cap26#127", "cap26#137"]
  figura: "cap26#137"                 # «El circuito equivalente» (opcional)
  supuestos:                          # «Lo que este modelo supone» (opcional; ≤ 4)
    - "Señal pequeña: |v_{be}| ≪ V_{T}"
  supuestos_enlace: escalera          # opcional: id de bloque («En el bloque n verá qué pasa cuando…»)
  variables:                          # TODOS los nombres que pueden salir en las expresiones de los pasos
    g_m:  { sim: "g_{m}",  nombre: "transconductancia", unidad: S, min: 1e-4, max: 1, escala: log }
    v_be: { sim: "v_{be}", nombre: "tensión base-emisor de señal", unidad: V, min: -0.005, max: 0.005 }
    v_i:  { sim: "v_{i}",  unidad: V, min: -0.005, max: 0.005 }
    R_C:  { sim: "R_{C}",  unidad: Ω, min: 100, max: 100000, escala: log, alias: [Rc] }
    r_o:  { sim: "r_{o}",  unidad: Ω, min: 10000, max: 10000000, escala: log }
    I_C:  { sim: "I_{C}",  unidad: A, min: 1e-5, max: 0.1, escala: log }
    V_T:  { sim: "V_{T}",  unidad: V, min: 0.02, max: 0.03 }
  pasos:
    - id: modelo-pequena-senal
      titulo: "El transistor se cambia por su modelo de pequeña señal"
      texto: "r_{π} entre base y emisor, una fuente g_{m}·v_{be} … ¿Por qué la pila es masa?"
      libro: ["cap26#137"]
    - id: vbe
      titulo: "Con el emisor a masa, la entrada cae entera entre base y emisor"
      expresion: "v_be = v_i"         # paso dado: se enseña escrito (no se pide)
    - id: vo
      titulo: "Escriba usted la tensión de salida v_{o}"
      texto: "La corriente g_{m}·v_{be} pasa por lo que hay entre colector y masa. Use || para «en paralelo»."
      pide: v_o                       # lo que se escribe a la izquierda: «v_o =» (si el lector lo escribe, se quita)
      unidad: V                       # opcional: la unidad del resultado (si no, la de `esperada`)
      esperada: "-g_m*v_be*(R_C||r_o)"
      equivalentes:                   # otras formas correctas (todas equivalentes a esperada: se comprueba)
        - "-g_m*v_be*R_C*r_o/(R_C+r_o)"
      muestra: "-g_m*v_be*R_C*r_o/(R_C+r_o)"   # opcional: la forma del «equivale a …» al acertar (por defecto
                                               # la primera de equivalentes, o esperada)
      errores:                        # formas equivocadas típicas: se reconocen y se explican
        - expr: "g_m*v_be*R_C"
          titulo: "Falta el signo y falta r_{o}"
          explicacion: "Falta el signo: la corriente g_{m}·v_{be} entra en el colector y hace bajar su tensión. Y falta r_{o}: quitarla vale solo si r_{o} ≫ R_{C}, y eso hay que decirlo."
          error: signo-inversion      # opcional: id del catálogo (§4); se anota como mostrado
        - expr: "g_m*v_be*(R_C||r_o)"
          explicacion: "Falta el signo: …"
      pistas:                         # capas: cada «Pista» enseña la siguiente; la última casi la da
        - "¿Qué hay entre colector y masa a la frecuencia de la señal?"
        - "R_{C} va a la pila, que es masa en señal; r_{o} va al emisor, que también es masa."
        - "Las dos en paralelo: v_{o} = −(corriente)·(R_{C} || r_{o})."
      solucion: "v_{o} = −g_{m}·v_{be}·(R_{C} || r_{o})"   # «Ver la solución» (tras la última pista): el paso queda
                                                            # hecho, sin XP
    - id: ganancia
      titulo: "Después: A_{v} = v_{o}/v_{i}, con g_{m} = I_{C}/V_{T} y r_{o} ≫ R_{C}"
      pide: A_v
      esperada: "-I_C*R_C/V_T"
      limite: { r_o: infinito }       # opcional: el paso trabaja en ese límite (variables a ∞ o a 0 ya no cuentan)
      …
```

**Relaciones dadas** (`relaciones`, en la deducción y, si hace falta, en un paso, que se suma a las de la deducción y
las cambia): las igualdades que el lector ya tiene — de un paso anterior (`v_be = v_i`) o del título (`g_m = I_C/V_T`).
En cada punto, una variable ligada no se sortea: se calcula con su relación (después de las sorteadas, en el orden en
que unas usan otras). Así `−g_m·v_i·(R_C ∥ r_o)` y `−g_m·R_C` (con `g_m = I_C/V_T`) se dan por buenas, y una variable
ligada (la de la izquierda o una de su expresión) nunca sale como «sobra». El compilador comprueba que cada relación
se lee, usa variables declaradas, no forma un ciclo, da la unidad de su variable, es finita en ≥ 16 puntos, que su
variable no lleva `limite`, y (segunda revisión, app40d):

- que **sus valores caen dentro del dominio declarado de su variable** en todos los puntos (salvo si depende de una
  variable llevada a un `limite`): `v_be = 1000·v_i` o `r_o = R_C·10⁹` no valen —la segunda haría pasar por buena la
  forma equivocada −g_m·v_be·R_C—; con `g_m = I_C/V_T`, el dominio de `g_m` debe cubrir I_C/V_T (el piloto: hasta 10 S);
- que **ninguna relación liga lo que pide el paso** (`pide`): con `g_m = I_C/V_T` en la deducción, un paso
  «escriba g_m» daría por buena la respuesta «g_m». Ponga esa relación solo en los pasos que la usan (`relaciones`
  del paso), no en la deducción;
- que **la esperada no equivale a una variable ligada sola** (esperada `I_C/V_T` con `g_m` ligada: «g_m» se daría por
  buena).

Y el comprobador nunca acepta como respuesta el nombre suelto de lo que pide el paso ni el de una variable ligada que
equivale a la esperada: veredicto `circular` («Ha escrito solo g_m: eso es lo que hay que hallar»), que no cuesta
nada; además, en un fichero antiguo, quita la relación de la variable que pide el paso. Publica en cada paso pedido
las relaciones que le tocan (`relaciones`, ya juntas).

```yaml
- id: deduccion-ganancia
  tipo: deduccion
  variables: { … }
  relaciones: { v_be: "v_i", g_m: "I_C/V_T" }   # variable: "expresión de las otras"
  pasos:
    - id: paso-ganancia
      relaciones: { … }                         # opcional: las de este paso (sobre las de la deducción)
```

**El lenguaje de las expresiones** (lo que escribe el lector, `esperada`, `equivalentes`, `errores`, `expresion`):

| se escribe | es |
|---|---|
| `+`, `-` o `−` | suma, resta, signo |
| `*`, `·`, `×`, o nada entre un número y un nombre/paréntesis, entre `)` y `(`, o entre dos nombres separados por espacio | producto (`2R_C`, `(a+b)(c+d)`, `g_m v_be`) |
| `/` | cociente |
| `^` | potencia (derecha a izquierda; `-x^2` = −(x²)) |
| `\|\|`, `‖` o `∥` | paralelo, `a\|\|b` = a·b/(a+b), de varios: `a\|\|b\|\|c` |
| `( )` | paréntesis (también `[ ]`) |
| `sqrt` `exp` `ln` `log10` `abs` | funciones de un argumento, con paréntesis (`log` no vale: es ambiguo; se pide `ln` o `log10`) |
| `pi` o `π` | π |
| `1.5`, `1,5`, `2e-3`, `2·10^-3` | números (la coma decimal solo entre cifras) |

Precedencia, de menos a más: `+ −` < `||` < `* / ·` y el producto implícito < signo < `^`. Así `R_1 + R_2||R_3` es
R₁ + (R₂ ∥ R₃) y `a*b||c` es (a·b) ∥ c. Aconseje paréntesis en el texto del paso.

Límites (los mismos en la app y en el compilador): como mucho **300 signos** (el campo no deja escribir más) y **40
niveles** de paréntesis, funciones, signos o potencias unos dentro de otros; más es un error de lectura, nunca un
cuelgue. Un número que no cabe en un doble (`1e999`) es un error en los dos. La posición de un error es la del texto
tal como lo escribió el lector (con su «v_o =» y sus signos tipográficos): la app marca ese signo en el intento y pone
allí el cursor.

**Nombres**: una letra (latina o griega) y luego letras, cifras, `_`, `{ }`; `R_C`, `R_{C}`, `RC` y `R_c`… no son lo
mismo para todo: se comparan **sin `_`, `{`, `}`** y **distinguiendo mayúsculas** (`R_C` = `R_{C}` = `RC`; `v_be` =
`vbe`, pero `V_BE` ≠ `v_be`). Los subíndices Unicode valen (`R₁` = `R_1`). `alias` añade otros nombres a una
variable. Un nombre que no está en `variables` es un error del lector («No conozco "x": use g_m, v_be, …»).

**Cómo se comprueba** (`web/src/lib/clases40/simbolico.ts`, y lo mismo en el compilador,
`contenido/clases40_expr.py`; código propio, sin bibliotecas):

1. Se lee la expresión (error con su posición). Cada veredicto, menos el de sintaxis, dice cómo se ha leído («Leída
   como −g_{m}·v_{be}·(R_{C} ∥ r_{o})/2»).
2. **Dimensiones**: cada variable tiene `unidad` (SI: `V A Ω S F H s Hz W C J K m` y sus combinaciones `V/A`,
   `A·s`, `1/s`; `''` adimensional). Sumar o poner en paralelo cosas de distinta dimensión, o meter algo con
   dimensión en `exp/ln/log10`, es un error que se explica («suma V con A»); y si el resultado no tiene la
   dimensión del esperado («su expresión da A y v_o es V»).
3. **Equivalencia**: se evalúan las dos en 48 puntos al azar (semilla fija por paso) dentro de los dominios
   `min/max` (`escala: log` muestrea en logaritmo; por defecto lineal), con el `limite` del paso aplicado y las
   `relaciones` calculadas. Son
   equivalentes si coinciden (error relativo < 10⁻⁷ sobre la escala del esperado) en todos los puntos donde el
   esperado es finito (al menos 16). Un punto donde el esperado es finito y la del lector no (√ de negativo, /0),
   es diferencia.
4. Si no es equivalente, en este orden: ¿es una de `errores`? (la misma prueba) → su explicación; ¿es el esperado
   cambiado de signo? → «el signo»; ¿le falta una variable del esperado (contando lo que dan sus relaciones) y equivale
   a su límite (→ ∞ o → 0)? → «equivale a suponer r_o → ∞: dígalo, o déjela»; ¿usa una variable de la que el esperado
   no depende y que ninguna relación liga? → «sobra X»; ¿difiere en un factor constante? → «es 2 veces la correcta»; si
   no, «no es equivalente», con un punto de ejemplo que nombra **solo** las variables de la esperada y de la suya («con
   g_m = …, R_C = …, la suya da … y debería dar …»).
5. Al acertar, «equivale a …» enseña **otra** forma aceptada: `muestra`, si no la primera de `equivalentes`, si no la
   esperada; nunca la misma que escribió el lector.
6. Lo que cuenta como fallo (primera respuesta, XP, dominio) es solo un veredicto que prueba que la forma está mal:
   `tipico`, `signo`, `falta`, `factor`, `distinta`, `dimension`. Un error de lectura, «sobra» (una heurística sobre qué
   variables salen: podría ser una relación que el fichero no declara) y un fallo del propio fichero de la clase
   (`interno`: el paso no se puede comprobar, se sigue con las pistas) no cuestan nada (`simbolico.ts` `penaliza`), ni
   `circular` (el nombre suelto de lo que se pide: no es una respuesta).

El compilador comprueba: que todo se lee; que todas las variables están declaradas; que cada dominio es lo bastante
ancho para distinguir expresiones (con `escala: log`, max/min ≥ 2; lineal, max − min ≥ 10 % del mayor en valor
absoluto); las relaciones (arriba); que esperada y cada equivalente son equivalentes y de la misma dimensión; que
**ningún** error típico es equivalente a la esperada; que cada error típico se distingue (no es equivalente a otro);
que cada error típico tiene **la dimensión de la esperada** y sus unidades cuadran (la app comprueba las unidades
antes que los errores típicos, punto 2 antes que el 4: uno de otra dimensión saldría siempre como `dimension` y su
explicación no se vería nunca; el compilador lo rechaza y `revisarPaso` también, con el mismo mensaje);
que hay al menos una pista; que los dominios dejan al esperado finito en ≥ 16 de los 48 puntos. Con un dominio mal
(sin números, max ≤ min, `escala: log` con min ≤ 0, demasiado estrecho) los dos gemelos dicen **todos** los dominios
malos y se paran ahí: los puntos de un dominio mal solo darían errores que no son del fichero (app40g; misma lista en
`revisar_paso` y `revisarPaso`, con prueba).

### 3.5 `ejemplo` (ejemplo que se desvanece)

```yaml
- id: ejemplo-ganancia
  tipo: ejemplo
  titulo: "Ganancia del montaje"
  libro: ["cap26#127"]
  enunciado: "Con el montaje del bloque 1, calcule la ganancia."   # se repite en cada fase con sus valores
  pasos:                              # la solución, paso a paso
    - texto: "Corriente de colector del punto de trabajo"
      resultado: I_C                  # cálculo del modelo: el lector lo calcula cuando el paso es hueco
      tol: 0.03                       # relativa (0,02 por defecto)
    - texto: "Transconductancia: g_{m} = I_{C}/V_{T}"
      resultado: g_m
    - texto: "Ganancia: A_{v} = −g_{m}·R_{C}"
      resultado: A_v
  fases:                              # exactamente 3, en este orden
    - { modo: resuelto }                                   # todo escrito
    - { modo: huecos, huecos: [1, 2], fijar: { R_C: 2000 } }  # índices (desde 0) que se piden; otros valores
    - { modo: solo, fijar: { R_C: 10000, R_E: 330 } }      # solo el enunciado: se piden todos
```

`fijar` de una fase cambia los valores del modelo para esa fase (componentes de su inventario o del libro; el
compilador comprueba que cada `resultado` da un número finito en cada fase). La fase 2 se abre al leer la 1; la 3 al
acertar la 2. La tarjeta está hecha al acertar la fase 3 (o al ver su solución: sin XP).

### 3.6 `estimar` (antes de calcular)

```yaml
- id: estimar-ganancia
  tipo: estimar
  titulo: "Antes de calcular"
  texto: "¿De qué orden es la ganancia de este montaje?"
  objetivo: A_v                       # cálculo del modelo; se compara su valor absoluto
  unidad: ""
  decadas: [0, 4]                     # el deslizador va de 10⁰ a 10⁴ (logarítmico, 1/10 de década por paso)
  tolerancia: 0.5                     # en décadas: |log10(estimación/objetivo)| ≤ 0.5 es «bien»
  antes_de: ejemplo-ganancia          # opcional: la tarjeta del cálculo largo que viene después
  comentarios:                        # tras comparar; {{estimacion}} es lo que eligió
    bien: "Del orden de cien: …"
    alto: "Se ha pasado en {{decadas}} décadas: …"
    bajo: "Se ha quedado corto: …"
```

La app guarda la estimación, enseña el resultado del modelo al lado y, si `antes_de`, lo recuerda al terminar esa
tarjeta («usted estimó 100; salió 122»). Solo la primera comprobación puntúa; una estimación fuera de la tolerancia
enseña el resultado y sus décadas, así que cuenta como solución vista (la tarjeta queda hecha, sin XP), y otra
comprobación después (otro dispositivo) ya no puntúa (`progreso.ts` `efectoEstimar`).

### 3.7 `concepto` (pregunta de concepto, al estilo de Mazur)

```yaml
- id: quitar-ce
  tipo: concepto
  titulo: "Quite el condensador C_{E} del emisor. ¿Qué le pasa a la ganancia?"
  aviso: "Conteste antes de mirar el circuito."   # opcional
  libro: ["cap43#…"]
  opciones:                           # 2–5; exactamente una bien
    - { texto: "Sube: hay más resistencia en el circuito", error: mas-resistencia-mas-ganancia }
    - { texto: "Baja a unos −R_{C}/R_{E}, cerca de {{A_sin_CE}}", bien: true, porque: "…" }
    - { texto: "No cambia: C_{E} no toca la polarización", error: polarizacion-vs-senal }
    - { texto: "Cambia de signo", error: signo-inversion, porque: "…" }   # porque opcional: si no, la explicación del catálogo
  accion: { texto: "Quitar C_{E} en el simulador", ref: "#/simulador/…" }   # opcional: botón tras contestar
```

Cada opción **incorrecta** lleva `error` (un id del catálogo del curso, §4). Al fallar se enseña el nombre del error
(«Confunde polarización y señal») y su explicación (o `porque`), y «Este error vuelve a salir en…» con sus
`reaparece`. La primera respuesta es la que cuenta (dominio, XP, catálogo); se puede volver a intentar. En
proyección (§3.12) la pregunta se enseña sin la respuesta hasta «Revelar». Cada opción contesta al pulsarla: son
botones (`aria-pressed` la elegida), no un grupo de radio (no se eligen con flechas ni hay un «Contestar» aparte); lo
mismo la predicción de opciones del mapa y la autoevaluación de la rúbrica.

### 3.8 (reservado)

### 3.9 Tarjetas de app40b

Ver §5.

### 3.10 El cierre: el último bloque, `id: cierre`

```yaml
  - id: cierre
    titulo: "Cierre: problema de examen y resumen"
    minutos: 8
    resumen: "un problema largo del libro y la respuesta a la pregunta de la clase"
    libro: ["cap26#…"]
    problema:                         # un problema de examen del libro (cite el ejercicio)
      enunciado: "…"
      libro: ["cap26#2xx"]
      partes: [ … ]                   # como las del examen (§7.1): enunciado, puntos, respuesta, rubrica, solucion
    resumen_final:
      respuesta: "La respuesta a la pregunta de la clase: …"   # se enseña con la predicción y lo de `comparar`
      ideas:                          # 1–4
        - { titulo: "La ganancia es la caída en R_{C}.", texto: "…" }
```

No lleva `tarjetas` ni `comprobacion`: está hecho al entregar el problema. Al terminar el cierre la clase queda
completada.

### 3.11 Lo que la clase tiene «donde el tema lo permite»

Cada clase tiene siempre: mapa, pregunta y predicción, al menos una `deduccion`, un `ejemplo`, un `estimar`, al
menos dos `concepto`, el cierre con rúbrica y resumen. Además, **donde el tema lo permita**: `escalera`, `diseno`,
`incertidumbre` (la medida en su banco), `hoja`, `seguridad` y `proyeccion`. Si falta una, `no_aplica.<nombre>:
"por qué"` es obligatorio (el compilador lo exige; la app lo enseña en el mapa, «En esta clase no hay …: …»). La
clase de consolas no tiene banco: `no_aplica.incertidumbre`.

### 3.12 `proyeccion` (en un bloque o en una tarjeta)

```yaml
proyeccion:
  titulo: "Con la carga de 10 kΩ, en directo"   # lo que ve el aula (por defecto, el título de la tarjeta)
  guion:                              # «Guion de este paso» (solo lo ve el profesor)
    - "Antes de mostrar la ganancia, pida que voten: ¿más o menos de −100?"
  si_algo_sale_raro:                  # «Si algo sale raro»
    - "Salida recortada: baje el generador."
  revelar:                            # lo que el aula ve, paso a paso con «Revelar» (texto o figura del libro)
    - { texto: "La salida sale invertida: es el signo menos de la fórmula." }
    - { figura: "cap26#137" }
  lecturas:                           # lecturas en directo del banco en la pantalla del aula
    - { fuente: fnirsi-ch1, magnitud: pp, rotulo: "Entrada · CH1" }
    - { fuente: fnirsi-ch2, magnitud: pp, rotulo: "Salida · CH2" }
    - { cociente: [fnirsi-ch2, fnirsi-ch1], signo: -1, rotulo: "Ganancia" }   # opcional: el cociente de dos
  trazas: true                        # las trazas del osciloscopio en el aula
  minutos: 5                          # opcional: lo que se le da a este paso en el reloj
```

Fuentes: `fnirsi-ch1`, `fnirsi-ch2` (magnitud `pp` pico a pico o `frecuencia`), `fnirsi-multimetro` y `brymen`
(magnitud `pantalla`: lo que dice su pantalla). Todo sale del estado vivo del banco 3.0
(`lib/banco30/estado-vivo.svelte.ts`, `fnirsiReal`, `brymenReal`): nada se escribe en el fichero. Sin aparato
conectado, el aula dice «Sin lectura» (nunca un número). Un `cociente` es el de los picos a pico; su **signo** se
enseña solo si se mide (la correlación de las dos trazas de una misma captura: en fase o invertida); si no, «107 en
módulo». Con una traza que toca los topes del convertidor dice «(recortada)». `signo` queda en el fichero como el
signo que la clase espera, pero el aula no lo pinta como medido.

Los mensajes entre la ventana del profesor y la del aula se comprueban campo a campo (`proyeccion.ts`
`mensajeValido`): curso `[a-z]`, tipos, como mucho 12 lecturas de texto corto y trazas de ≤ 300 puntos entre 0 y 1;
lo que no cumple se ignora. En la aplicación de escritorio el aula es la ventana «aula» (capacidad
`src-tauri/capabilities/proyeccion-aula.json`: solo los eventos de la app; ni las órdenes propias de la app ni los
aparatos, que son de la ventana principal: `proyeccion-principal.json`, `build.rs`); con una segunda pantalla se abre
allí a pantalla completa, y si no, como ventana, con «Poner el aula a pantalla completa» en la vista del profesor;
Esc en el aula la saca; al salir de la proyección se cierra. La segunda pantalla es otra que la del profesor (la de
`currentMonitor()` o, si falla, la que contiene la ventana principal; si no se sabe cuál es, o hay una sola, el aula
se abre como ventana, nunca a pantalla completa encima del profesor); la ventana se crea oculta y se coloca en
píxeles **físicos** (con pantallas de escalas distintas ningún factor da la posición lógica), luego se enseña
(`proyeccion-principal.json`: `allow-set-position`, `allow-show`). En el navegador, la Presentation API cuando el
navegador dice que hay pantalla (se le pregunta al abrir la vista del profesor; `start()` no se corta por tiempo), y
si no, otra ventana abierta dentro del mismo clic. Mientras una presentación espera a que se elija la pantalla o está
conectada, «Abrir la pantalla del aula» está desactivado (ni un segundo `start()` ni una conexión huérfana; una que
llega con la proyección ya cerrada se cierra), y si la presentación se cierra sola se puede volver a abrir.

## 4. Catálogo de errores: `<curso>.errores.yaml`

```yaml
curso: analogica
estado: borrador
libro: { "cap43#…": "…" }
errores:
  - id: polarizacion-vs-senal
    nombre: "Confunde polarización y señal"          # ≤ 8 palabras
    explicacion: "Es verdad que en continua C_{E} no hace nada. Pero …"   # ≤ 45 palabras
    libro: ["cap43#…"]
    reaparece:                        # dónde vuelve a salir (≥ 1)
      - { donde: "clase:analogica/escalera", texto: "La escalera de modelos · bloque 3" }
      - { donde: "leccion:cap43/sec-43.4", texto: "El seguidor de emisor" }
      - { donde: "libro:cap27#40", texto: "Capítulo 26, el seguidor" }
      - { donde: "examen:analogica/b", texto: "Simulacro, apartado b" }
      - { donde: "clase:digital", texto: "Clase de Digital" }   # de otro curso
```

`donde`: `clase:<curso>[/<bloque o tarjeta>]`, `leccion:<parte>/<label>` (lección del índice de lecciones 1.1),
`libro:capNN#n` (bloque del lector), `examen:<curso>[/<parte>]`, `diagnostico:<curso>`, `proyecto:<curso>[/<etapa>]`.
El compilador comprueba que cada destino existe (los de otro curso, cuando ese curso tiene clase; si no, aviso). Un
error del catálogo que ninguna opción usa da aviso.

## 5. Tarjetas de app40b (interfaz que rellena app40b)

Tipos: `escalera`, `diseno`, `incertidumbre`, `hoja`, `seguridad` y (4.1) `pieza`. Sobre: los campos comunes (§3.2: `id`, `tipo`,
`titulo`, `texto`, `libro`, `fijar`, `comprobar`, `proyeccion`, `fase`) los comprueba app40a; **todo lo propio va
dentro de `datos:`** y lo comprueba app40b:

```yaml
- id: escalera-ganancia
  tipo: escalera
  titulo: "La misma ganancia, cinco veces"
  libro: ["cap26#…"]
  datos: { … }                        # forma de app40b (§5.3)
```

### 5.1 Compilador (Python)

app40b escribe `contenido/clases40_widgets.py` con

```python
def validar(tipo: str, datos: dict, ctx) -> dict:
    """Validate (ctx.error(msg)) and return the compiled `datos` (it may add computed fields)."""
```

y `ctx` (lo da app40a, `contenido/clases40.py` `Contexto`):

| `ctx.…` | qué |
|---|---|
| `error(msg)`, `aviso(msg)` | un error / aviso con la ruta del elemento |
| `curso`, `ruta`, `tarjeta` | el curso, la ruta del elemento, la tarjeta entera (con `id`, `titulo`…) |
| `cita(clave) -> bool` | la cita está en el mapa `libro` del fichero (y el bloque existe) |
| `bloque(clave) -> dict \| None` | el bloque del libro (`"cap26#127"`) |
| `texto_bloque(clave) -> str` | su texto plano |
| `evaluar(expr, fijar=None) -> float` | una expresión del modelo del fichero (lenguaje de las calculadoras) |
| `valores(fijar=None) -> dict` | todos los valores y cálculos del modelo |
| `numero_trazable(texto, libro=[...]) -> list[str]` | los números de `texto` que no salen ni del libro citado ni del modelo (§2.4) |
| `banco_referencia` | `web/public/libro/banco-referencia.json` ya leído (o `None`) |

Si `contenido/clases40_widgets.py` no existe o no tiene `validar`, el compilador da **aviso** y copia `datos` tal
cual (para que app40a pueda probar sin app40b).

### 5.2 App (Svelte)

app40b escribe un componente por tipo en **`web/src/componentes/clases40/widgets/`**: `Escalera.svelte`,
`Diseno.svelte`, `Incertidumbre.svelte`, `Hoja.svelte`, `Seguridad.svelte`. El motor los carga por nombre
(`import.meta.glob('./widgets/*.svelte')`): no hay registro que tocar; si falta uno, la tarjeta dice «Esta parte
de la clase llega en otra versión». Lo puro de app40b (Monte Carlo, propagación, inventario…) va en
**`web/src/lib/clases40/widgets/`**. app40a no toca esas dos carpetas ni `contenido/clases40_widgets.py`; app40b no
toca el resto de `lib/clases40/`, `componentes/clases40/` ni `contenido/clases40*.py`.

Props (tipos en `web/src/lib/clases40/tipos.ts`: `PropsWidget40`, `TarjetaWidget40`, `Clase40`):

```ts
export interface PropsWidget40 {
  tarjeta: TarjetaWidget40;          // { id, tipo, titulo, texto?, libro: string[], fijar?, datos: unknown, proyeccion? }
  clase: Clase40;                    // la clase compilada (curso, modelo, citas `libro`, bloques…)
  /** Valores y cálculos del modelo con el `fijar` de la tarjeta (lib/leccion11/modelo.ts compilarModelo). */
  valores: Record<string, number>;
  /** Su estado guardado (JSON, < 16 KB; null la primera vez). Opaco para el motor; se sincroniza. */
  estado: unknown | null;
  guardar: (estado: unknown) => void;
  /**
   * Lo que dice la tarjeta (progreso.ts `efectoCompletar`): `bien: true` acierta (hecha; XP una vez, nada tras ver la
   * solución); `bien: false` falla (cuenta, y la tarjeta queda abierta: el acierto de después puntúa); sin `bien`, una
   * tarjeta que solo se lee o publica un resultado (hecha, nunca XP); `solucion: true` sola es una solución vista (sin
   * XP desde entonces; no la deja hecha). `valor`/`incertidumbre`/`unidad` es el resultado que la pregunta de la clase
   * compara (§3.1 `comparar: {tarjeta}`, el más reciente por su propia hora); `resumen` una línea para el mapa y el aula.
   */
  completar: (r: { bien?: boolean; solucion?: boolean; valor?: number; incertidumbre?: number; k?: number; unidad?: string; resumen?: string }) => void;
  /** La predicción de la clase (null si no la escribió). */
  prediccion: { valor?: number; opcion?: number; texto?: string } | null;
  /** Dibujado en la pantalla del aula (sin controles que solo use el profesor). */
  proyectando: boolean;
  /** Paso de «Revelar» de la proyección (0: nada revelado). */
  revelado: number;
  /** Anotar un error conceptual mostrado (id del catálogo del curso), p. ej. al romper un supuesto. */
  anotarError: (id: string) => void;
  /**
   * (4.1) Anotar en el cuaderno de laboratorio una medida de banco con sus referencias y sus veredictos (una entrada
   * nueva cada vez; §11.4). Solo lo que la tarjeta ha medido: `completar` no anota nada en el cuaderno.
   */
  anotarMedida?: (m: { valor: number; incertidumbre?: number; k?: number; unidad?: string; resumen?: string; simulado?: boolean; referencias?: { rotulo: string; valor: number | null; incertidumbre?: number; unidad?: string; veredicto?: 'cabe' | 'real' | 'sin-incertidumbre'; texto?: string }[] }) => void;
}
```

Almacenes: el estado de cada tarjeta ya viaja con el progreso de la clase (`guardar`). Si app40b necesita un almacén
propio que no es de una tarjeta (el **inventario** de componentes, editable y común a todas las clases), lo deja
en `web/src/lib/clases40/widgets/inventario.svelte.ts` exportando `CLAVE_INVENTARIO = 'clases-inventario'`,
`guardadoInventario` (un `guardadoDeRegistro` de `lib/sincronizacion/guardado.ts`), `cargarInventario`,
`itemInventarioValido` y, si fusiona, `unirItemInventario`; **app40a** lo registra en `lib/esquemas.ts` y
`lib/sincronizacion/registro.svelte.ts` (ficheros compartidos: solo los edita app40a). Avise en §9 cuando exista.

### 5.3 La forma de `datos` de cada tipo

(La escribe app40b: campos, ejemplo, qué comprueba su `validar`, `contenido/clases40_widgets.py`.)

#### Común: `medida` (la medida en el banco del lector)

La usan `escalera.banco.medida`, `diseno.banco` e `incertidumbre.medida`. La app la convierte en una receta del
contrato de la 3.0 (`lib/banco30/tipos.ts`) y la ejecuta con el ejecutor de la 3.0 y los aparatos elegidos en
«Banco»: lo único que escribe en el FNIRSI es la tabla del generador (un seno) y su frecuencia; la amplitud y la
alimentación son pasos a mano; todo se mide **respecto a masa** (medido por el autor el 10-dic-2026 con el FNIRSI
apagado: el COM de su multímetro está unido en continua a la masa del USB y a la del generador, cifras
`fnirsi_com_usb` y `fnirsi_com_generador` de `banco-referencia.json`, que el libro 4.6 cita en `sec-new-47-cat`; con
el USB conectado a un ordenador el COM queda a la masa del ordenador; el libro 4.7 añade que el FNIRSI no publica
categoría de medida y que su COM y sus pinzas van siempre a la masa del circuito: lo que va entre dos puntos que no son
masa, con la resta de dos canales o con el Brymen, y nunca la red). Mide el Brymen si el banco lo tiene; si no, el
multímetro del FNIRSI;
una ganancia por osciloscopio, CH1 y CH2 del FNIRSI, cada canal como el **valor eficaz de su fundamental** a la
frecuencia del generador (magnitud `Vfund` de `lib/banco30/lecturas.ts`: el ajuste de senos de la práctica M.1 —una
media y un seno por mínimos cuadrados en las 1 023 muestras de la traza, con la frecuencia libre en ±0,5 %—, como
mide el libro la ganancia del piloto, apN#110; un valor eficaz a secas se infla con el ruido: con unos 9,7 mV de pico a
pico en CH1, un 4 a 9 %). `Vfund` (app40g) pide en el registro entero (1 023 muestras, unas 41 divisiones, más que las 12
de la pantalla) **al menos 5 periodos**: con unos 2, la búsqueda de ±0,5 % tocaba su borde en una captura de cada cinco y
culpaba al generador; con menos de 5 dice «ponga una base de tiempos más lenta», y el paso a mano de la receta dice la
base que basta (a 1 kHz, 200 µs por división o más lenta). Una traza casi plana (menos de 8 cuentas de pico a pico) o un
ajuste que deja sin explicar más del 90 % del registro no culpan al generador: «En CH1 no hay una señal a la frecuencia
del generador: compruebe la sonda y el circuito». Si la búsqueda toca su borde con una base de tiempos que la app no ha
comprobado, el aviso habla de la base de tiempos. El ajuste se guarda por traza y frecuencia (el ejecutor mira la misma
traza cada 100 ms). La receta que mide `Vfund` lleva antes un paso `generador` (o lo mide dentro de un barrido de
frecuencia), y sin el FNIRSI no se puede: ningún aparato enseña esa cifra, así que no se pide a mano. Una tensión por
osciloscopio (`metodo: osciloscopio` en una `tension`), el pico a pico de CH1 con el acoplamiento que diga la clase
(`acoplamiento: AC | DC`, un paso a mano), con el generador sonando (un rizado: apN#186); la receta **requiere el
FNIRSI** y su paso `medir` lleva el `acoplamiento`: el ejecutor rechaza cada traza tomada con el otro («Ponga CH1 en
acoplamiento AC», leído de los ajustes del registro). Su balance avisa de lo que su U no cuenta: la exactitud de la
ganancia vertical del FNIRSI no está tabulada en el libro, y el pico a pico con ruido sale sesgado hacia arriba (sin
cifra: el libro no la da). El resultado va con su incertidumbre (GUM del libro,
`sec-new-47-gum`): especificación del fabricante (tablas de `dmm.ts`), corrección y dispersión del perfil del banco del
lector (`lib/perfil30`), dispersión de las lecturas, y las cifras del apéndice M (`banco-referencia.json`: la
ganancia entre canales `p1_misma_senal_ganancia`, la respuesta en alterna del FNIRSI, tabla `tonos`).

**Una corriente** (4.1, app41-motor4): `tipo: corriente`, con `funcion: "A DC"` o `"A AC"` y dos `puntos`, los dos
extremos donde el lector abre el circuito (por el primero entra la corriente: la punta roja; por el segundo sale: la
negra). Se mide **solo con el Brymen en serie** (la receta lo requiere: `requiere.brymen`), que flota; el multímetro del
FNIRSI nunca se pone en serie, porque su COM está unido a la masa del USB y a la del generador (sin el Brymen en el banco
no hay receta y la tarjeta lo dice). Lo que la app escribe en los aparatos no cambia: al Brymen no le escribe nada (lo
lee por su enlace, como las tensiones), y al FNIRSI, en alterna, solo la tabla y la frecuencia del generador. La receta:
el Brymen en `A DC`/`A AC` (el ejecutor espera a que su selector esté ahí, con la guarda de seguridad de siempre), un
paso a mano con la alimentación apagada (abrir el circuito, punta roja en el borne µA·mA, punta negra al otro extremo,
selector en µA o en A mA), la `alimentacion` (obligatoria en continua) y, en alterna, el `generador`; luego la lectura,
de la pantalla en mA o µA del Brymen (el valor llega en amperios). La incertidumbre sale de la tabla de exactitud de
corriente de su manual (`dmm.ts` `rangosCorriente`, la escala por el último dígito de la pantalla) y de la dispersión de
las lecturas, en A; el balance avisa de lo que su U no cuenta: la caída del propio Brymen en serie (unos 3,3 mV por mA
en A mA y 0,15 mV por µA en µA, `BM_BORNES`), que baja algo la corriente de un circuito de pocos voltios. En el aula, la
pantalla del Brymen. `magnitud.unidad` de la tarjeta: `A`.

```yaml
medida: { tipo: corriente, funcion: "A DC", puntos: [ { rotulo: "la patilla libre de R_{C}" }, { rotulo: "el colector" } ],
          alimentacion: "Pila de {{V_CC}}: rojo a V_{CC}, negro a masa." }
```

```yaml
medida:
  tipo: ganancia                  # tension (un punto) | diferencia (a − b) | ganancia (salida/entrada, en alterna)
                                  # | corriente (4.1: el Brymen en serie, arriba)
  metodo: osciloscopio            # solo ganancia: osciloscopio (CH1 entrada, CH2 salida) | multimetro (uno tras otro)
  funcion: "V DC"                 # tension y diferencia: "V DC" | "V AC" (una ganancia no lo lleva)
  puntos:                         # tension: 1; diferencia: 2 (a, b); ganancia: 2 (entrada, salida)
    - { rotulo: "la base del transistor" }
    - { rotulo: "la salida, tras C_{out}" }
  alimentacion: "Pila de {{V_CC}}: rojo a V_{CC}, negro a masa."   # obligatoria en continua (paso a mano)
  generador:                      # obligatorio en alterna
    frecuencia: f                 # un valor del modelo: hercios enteros de 1 a 50 000
    amplitud: "Ponga el generador en {{V_s}} de pico."             # el paso a mano de la amplitud
    entrada: "la entrada del circuito, antes de C_{in}"            # dónde va la pinza roja del generador
  voltios_div: [0.01, 1]          # opcional, osciloscopio: V/div que se piden en CH1 y CH2 (resolución); una tension
                                  # por osciloscopio usa el de CH1. Solo si el libro da la escala (el piloto: no la da)
  acoplamiento: AC                # solo tension por osciloscopio (pico a pico de CH1): AC o DC, un paso a mano
  lecturas: 5                     # lecturas estables por punto (2–20)
  signo: -1                       # el banco da módulos: −1 para una etapa inversora
```

Comprueba: las claves; el número de puntos (dos en una corriente); `frecuencia` es un valor del modelo con hercios
enteros de 1 a 50 000; continua con `alimentacion` (también una corriente en `A DC`); una corriente con `funcion` `A DC`
o `A AC` y sin `metodo`; `metodo` (osciloscopio o multimetro en una ganancia; osciloscopio en una tension, sin
`funcion`) y `acoplamiento` solo con él; los números de los textos, del libro o del modelo.

#### escalera

```yaml
- id: escalera-ganancia
  tipo: escalera
  titulo: "La misma ganancia, cinco veces"
  libro: ["cap43#118", "cap06#276"]
  datos:
    magnitud: { rotulo: "Ganancia", unidad: "", cifras: 3 }
    escalones:                    # ≥ 2, con el modelo de la clase: «calculo» (un cálculo) o «expr» (una expresión)
      - { id: ideal, titulo: "1 · Ideal", detalle: "−g_{m}·R_{C}, del bloque 2", calculo: A_v }
      - { id: ro, titulo: "2 · Con r_{o}", detalle: "efecto Early, r_{o} ≈ {{r_o}}", calculo: A_v_ro, libro: ["cap43#118"] }
      - { id: carga, titulo: "3 · Con la carga", detalle: "R_{C} ∥ R_{L} ∥ r_{o}", calculo: A_v_L }
    simulacion:                   # la fila del simulador de la app (ngspice), con un esquema 1.1
      titulo: "4 · Simulación"
      detalle: "el esquema de la clase en el simulador"
      esquema:
        nombre: emisor-comun      # lib/leccion11/esquemas/<nombre>, con TODAS sus piezas obligatorias
        piezas: { vcc: V_CC, r1: R_1, r2: R_2, rc: R_C, re: R_E, ce: C_E, beta: beta, vbe: V_BE, fuente: V_s, f: f, cin: C_in, cout: C_out, carga: R_L }
        modelo_transistor: { VAF: V_A }   # opcional: parámetros más del .model del transistor
      entrada: entrada            # opcional: las curvas (tran) del esquema; por defecto entrada y salida
      salida: salida
      # transitorio: { curva: vc, hasta: t_fin, nivel: V_63 }   # 4.1: un circuito no periódico (abajo), en vez de
                                  # entrada y salida
    banco:                        # la fila de su banco (§ Común)
      titulo: "5 · Su banco"
      detalle: "CH2/CH1 del FNIRSI"
      medida: { tipo: ganancia, metodo: osciloscopio, puntos: [ … ], generador: { … }, signo: -1 }
    salto: 2                      # opcional: la fila (desde 0) del salto; si no, la de mayor cambio relativo
    comentarios:                  # opcional: lo que dice la clase si la predicción cae entre dos filas
      - { entre: [1, 2], texto: "Contaba con algo de pérdida, pero no con toda la de la carga." }
    romper:                       # opcional: «Rompa el último supuesto» (vuelve a simular)
      titulo: "Rompa el último supuesto"
      texto: "El modelo pide señal pequeña. Suba la entrada y mire la salida."
      valor: V_s                  # un VALOR del modelo que sea pieza del esquema de la simulación
      min: 0.005
      max: 0.1
      paso: 0.005
      rotulo: "Amplitud del generador"
      umbral: 0.1                 # opcional: desde qué asimetría de los semiciclos se dice «distintos» (con los dos textos)
      iguales: "Los dos semiciclos son iguales: el modelo de señal pequeña vale."
      distintos: "Los semiciclos ya no son iguales: la ganancia depende de la amplitud."
      error: senal-pequena        # opcional: error del catálogo; se anota solo si, roto el modelo, el lector dice que no contaba con ello
```

La app enseña las filas con barras (la del salto resaltada), la predicción de la clase situada entre dos filas (y su
`comentario`), «¿La diferencia es real?» entre la simulación y su banco (valor ± U, veredicto) y, si hay `romper`, el
deslizador que vuelve a simular (ganancia de la fundamental, THD, semiciclos y la curva de salida). Publica con
`completar({ valor, incertidumbre, unidad, resumen })` la medida de su banco (para `pregunta_inicial.comparar`); sin
banco, `completar({ resumen })` al ver la escalera entera (hecha, sin XP: no se ha contestado nada). Mover el mando de
`romper` no anota ningún error: cuando el modelo se rompe (asimetría sobre `umbral`) pregunta «¿Contaba usted con que
la ganancia cambiara con la amplitud?», y solo «No» anota `error`.

**Un transitorio desde t = 0** (4.1, app41-motor4). La fila de la simulación, de serie, es la ganancia de las
fundamentales de un circuito periódico (con la pieza `f`). Para un circuito que se conmuta en t = 0 —un RC o un RL que se
cargan o descargan, un escalón en un RLC— la fila es **un valor de una curva** del transitorio del simulador de la app
(el ngspice WebAssembly de siempre, `sim.ts` `simularMedidaTransitoria`): `.tran` desde las condiciones iniciales del
esquema («IC=», `uic`, como las curvas de las lecciones) hasta `hasta`, con 2 000 pasos, y de la curva `curva` se lee una
de tres cosas:

```yaml
simulacion:
  titulo: "3 · Simulación"
  esquema: { nombre: carga-rc, piezas: { fuente: V_F, r: R, c: C } }
  transitorio:
    curva: vc                     # una curva (observable de tran) del esquema
    hasta: t_fin                  # un valor o cálculo del modelo, en s: lo que se simula
    nivel: V_63                   # el primer instante en que la curva llega a ese valor (la fila, en s), o
    # tiempo: tau                 # el valor de la curva en ese instante (en la unidad de la curva), o
    # pico: maximo                # su máximo (o `minimo`) en todo lo simulado
```

Con un RC de τ = 1 s cargado desde 9 V, `nivel` 9·(1 − e⁻¹) da 1,00 s y `tiempo` τ da 5,69 V; con un RLC subamortiguado,
`pico` da el sobreimpulso de la sección 24.3 (las pruebas lo comparan con la fórmula). Si la curva no llega al nivel o el
instante cae fuera, la fila dice por qué (sin número). La tarjeta dibuja la curva simulada. Sin `romper` (mira los
semiciclos de un circuito periódico) ni `entrada`/`salida`. `magnitud.unidad` es `s` con `nivel` y la de la curva con
`tiempo` y `pico`. El banco, si lo hay, se compara con la fila como siempre («¿La diferencia es real?»).

Comprueba: dos escalones o más con `calculo` del modelo o `expr` evaluable; el esquema existe, con sus piezas
obligatorias, cada pieza es un nombre del modelo y las curvas son de `tran`; con `transitorio`, una sola de `nivel`,
`tiempo` o `pico`, la curva es de `tran`, `hasta` es un tiempo positivo del modelo, `nivel` tiene la unidad de la curva,
`tiempo` es un tiempo entre 0 y `hasta`, `magnitud.unidad` es la de la fila, y no hay `entrada`, `salida` ni `romper`; `romper.valor` es un valor del modelo y
una pieza de la simulación; `salto` y `comentarios.entre` son filas; los textos, con números del libro o del modelo.

#### diseno

```yaml
- id: diseno-ganancia
  tipo: diseno
  titulo: "Una ganancia de −50, con lo que tiene"
  libro: ["cap43#125"]
  datos:
    especificaciones:             # ≥ 1: un valor o cálculo del modelo con min y/o max (números del libro citado)
      - { valor: A_v_L, min: -55, max: -45, rotulo: "A_{v} con la carga", centrar: true }
      # (en otra clase, una frecuencia: { valor: f_c, min: 196, max: 503, unidad: Hz, rotulo: "Corte", centrar: true, escala: log })
      # (y «lo más baja posible», N.4: { valor: V_IH, optimo: minimo, unidad: V, rotulo: "V_{IH} con β = 200" })
      - { valor: I_C, max: 0.001, unidad: A, rotulo: "I_{C}" }   # «unidad» para escribir 1 mA al comprobar el número
      - { valor: Z_in, min: 5000, unidad: Ω, rotulo: "Impedancia de entrada" }
    posiciones:                   # los VALORES del modelo que el lector elige de su inventario
      - { valor: R_1, tipo: resistencia, rotulo: "R₁", donde: "entre V_{CC} y la base" }
      - { valor: R_C, tipo: resistencia, rotulo: "R_{C}", donde: "entre V_{CC} y el colector" }
      - { valor: C_E, tipo: condensador, rotulo: "C_{E}", serie: E6, tension_minima: 25 }   # E6 dentro de un rango del inventario
    max_partes: 3                 # hasta cuántas piezas por posición, en serie y en paralelo (1–3; 4 solo si la
                                  # semilla ofrece menos de 30 piezas a cada posición: no con E12 en los electrolíticos)
    inicio: { R_1: 100000, R_C: [2000, 330], R_E: { paralelo: [100, 100] } }   # opcional: el diseño de partida
                                  # (un valor; una lista: en serie; { paralelo: [...] }: en paralelo, el 100 Ω ∥ 100 Ω
                                  # del libro en N.2)
    variaciones:                  # lo que varía en el Monte Carlo (números del libro citado)
      resistencias: 0.05          # tolerancia de una resistencia sin la suya en el inventario (rectangular)
      condensadores: 0.2
      valores:
        beta: { min: 200, max: 450 }       # intervalo (uniforme)
        V_BE: { mas_menos: 0.02 }          # ± absoluto (rectangular); también { sigma } o { sigma_rel } (normal)
    montecarlo: { muestras: 1000, semilla: 7 }   # opcional (50–5000; semilla por defecto: la del id de la tarjeta);
                                  # `montecarlo: false` cuando no hace falta (en N.4 lo dice el libro): veredicto
                                  # nominal, sin histograma ni `exigir`
    exigir: 0.95                  # opcional: fracción de copias que deben cumplir para «cumple con las tolerancias»
    histograma: { valor: A_v_L, barras: 12 }     # opcional
    banco: { tipo: ganancia, … }  # opcional: «Montarlo y medirlo» (§ Común)
    # sobre_el_papel: true        # 4.1: el diseño no se monta ni se mide (abajo); nunca con `banco`
```

**Sobre el papel** (4.1, app41-motor4): `sobre_el_papel: true` dice que el diseño se queda en el papel (el inventario no
tiene esas piezas, o la clase no lo lleva al banco: la bobina del relé, la red de 20 V). La tarjeta no ofrece «Montarlo y
medirlo» y dice «Este diseño se queda sobre el papel: en esta clase no se monta ni se mide»; se comprueba igual (nominal,
Monte Carlo, «Céntrelo»). Sin `banco` ni `sobre_el_papel`, la tarjeta sigue ofreciendo la lista de piezas y dice que la
copia la mide usted. Lo llevan `cap04` (`diseno-proteccion`), `cap39` (`diseno-reserva`) y `cap50` (`diseno-descarga`).


El inventario es el del lector (almacén `clases-inventario`, sembrado con el del dueño): cada posición elige una
combinación de hasta `max_partes` piezas en serie y en paralelo. La app comprueba el nominal, hace el Monte Carlo con
semilla (cada pieza real varía por su cuenta), enseña el histograma con la banda de la especificación y cuántas copias
cumplen, «Céntrelo» (busca en las combinaciones del inventario el diseño cuyo nominal queda más cerca del centro de
la especificación `centrar`, cambiando una posición o, si no basta, dos) y «Montarlo y medirlo»: la lista de piezas y
dónde va cada una, y la medida de `banco` con su incertidumbre, situada en el histograma. El **centro** de la
especificación `centrar` es la media de sus extremos; con `escala: log` (una magnitud que el libro centra en escala
logarítmica, como una frecuencia: «centrado en escala logarítmica, √(196 × 503) = 314 Hz», sección N.2) es su media
geométrica (app40f: una especificación con `optimo: minimo | maximo` —«VIH lo más baja posible», N.4— no se centra: el
diseño tiene que llegar al mejor valor que da el inventario del lector entre los diseños que cumplen las demás
especificaciones y caben en sus cantidades, `diseno.ts` `optimoDiseno`, con min/max o sin ellos; solo en un diseño de una
posición; la tarjeta dice «✗ su inventario permite una más baja» sin decir cuál, y si el catálogo no tiene todas las
redes, que se ha buscado entre las listadas) y la distancia al centro se mide en el logaritmo (`diseno.ts` `centroEspecificacion`,
`distanciaAlCentro`). `escala` solo cambia «Céntrelo» y el centro que se enseña: el Monte Carlo y el veredicto usan los
extremos tal cual. `escala: log` pide los dos extremos, del mismo signo y sin cero. Con `montecarlo: false` no hay
copias: el veredicto es el nominal (y `optimo`); la nota de la tarjeta lo dice sin atribuirlo al libro («Esta tarjeta no
hace Monte Carlo: el veredicto es el del diseño nominal», `diseno.ts` `notaVeredicto`, 4.1, app41-motor5): si el libro
explica por qué no hace falta (apN#152), lo dice el `texto` de la tarjeta, citándolo. La línea de las piezas por
posición dice «Una pieza de su inventario por posición» con `max_partes: 1` y «Hasta N piezas de su inventario por
posición, en serie y en paralelo» con más (`textoMaxPartes`). Publica
`completar({ bien, valor, unidad, resumen })`: `bien` si el nominal cumple, el diseño entero no usa más piezas de las
que tiene el lector (contadas en **todas** las posiciones: dos posiciones con la única 10 kΩ son dos piezas) y, con
`exigir`, también esa fracción. Un «Comprobar» que no cumple cuenta como fallo y deja la tarjeta abierta (el siguiente
que cumple todavía puntúa). Probar el diseño de «Céntrelo» es ver la solución: `completar({ solucion: true })`, la
tarjeta ya no da XP.

La búsqueda en el inventario (`combinaciones.ts`, `Buscador`; segunda revisión, app40d: la poda centrada en el valor
nominal de la posición perdía el óptimo —3,9 % donde había 0,31 %—):

- un nivel (redes de exactamente n piezas) se construye **completo** mientras las uniones que pide caben en un
  presupuesto (200 000 en total; dos piezas, siempre que sean unos cientos de valores): con las nueve resistencias
  de la semilla y cuatro piezas, todas las redes (unas 17 700), así que cualquier valor tiene su óptimo verdadero;
- un nivel que no cabe no se guarda: se **busca** para cada valor que se pide (`cerca`). Una unión es monótona en
  cada lado, así que para cada red de un nivel completo la mejor pareja está junto al valor que necesita la unión
  (búsqueda binaria en un nivel completo, o la misma búsqueda un nivel más abajo). Contra una búsqueda exhaustiva en
  inventarios al azar da el mismo óptimo (`tests/clases40-revision.spec.ts`);
- el catálogo de cada posición se lista cerca de **varios valores**: su nominal y los que centran la especificación
  `centrar` con las demás posiciones en su nominal (barrido del modelo en la posición y bisección en cada cambio de
  signo; `diseno.ts` `valoresQueCentran`, `catalogosDiseno`). «Céntrelo» busca además, con el diseño del lector, las
  redes más cercanas a lo que centra cada posición (y, si cambian dos, lo que centra la segunda tras cambiar la
  primera). «Valor que busca» busca el valor escrito (`cercanas`), no solo entre las redes listadas;
- una red por valor (la de menos piezas), salvo con **cantidades contadas**: entonces se guardan hasta tres redes del
  mismo valor con piezas distintas (10 kΩ sola y 5 kΩ + 5 kΩ), para que una equivalente que cabe no se pierda por una
  que se agota.

Con 241 valores (E24 de 0,1 Ω a 1 GΩ) y cuatro piezas, el catálogo con dos valores y una búsqueda tardan unos 200 ms;
la semilla, milisegundos. La tarjeta la hace después de dibujarse, con «Calculando las combinaciones de su
inventario…».

Comprueba: claves; cada `valor` es del modelo (las posiciones y `variaciones.valores`, valores y no cálculos); los
extremos de las especificaciones y las variaciones están **escritos** en un bloque citado, con la regla de los valores
del modelo (§2.3): con su unidad y el prefijo que use el libro, o sueltos y sin prefijo («0,55 a 0,70 V» da 0,55 V y
0,7 V; «± 2 %» da −2 % y 2 %; un porcentaje sin unidad, como fracción: «5 %» es 0,05), y un entero de 0 a 10 sin unidad
está exento como en §2.4 (el error dice el número como lo escribe la clase, en la unidad base: «0,75 V no está escrito»,
no «750 mV»); `escala` es `lin` o `log`; una sola `centrar`, con los dos
extremos; una sola `optimo` (`minimo` o `maximo`), no con `centrar`, en un diseño de una posición; `montecarlo: false` sin
`histograma` ni `exigir`; `max_partes` 1–3 (4 con menos de 30 piezas de la semilla por posición); `sobre_el_papel` solo `true` y no con `banco`; `inicio` son piezas del inventario
del dueño, no usa más de las que tiene contadas en **todas** sus posiciones juntas (series, listas y `{ paralelo }`, como
cuenta la app; app40g: `clases40_inventario.py` `CANTIDADES`, vacío mientras la semilla no anote cantidades) y da números
con el modelo; `histograma.valor` es una especificación.

#### incertidumbre

```yaml
- id: banco-ganancia
  tipo: incertidumbre
  titulo: "Su medida, con su incertidumbre"
  libro: ["cap06#214", "cap43#139"]
  datos:
    magnitud: { rotulo: "Ganancia", unidad: "" }
    medida: { tipo: ganancia, metodo: osciloscopio, … }   # § Común
    referencias:                  # con qué se compara (opcional; la primera es la del veredicto)
      - { calculo: A_v_L, rotulo: "El modelo con la carga",
          variaciones: { R_C: 0.05, beta: { min: 200, max: 450 } } }   # opcional: cómo varían sus datos (como en diseno)
      - { simulacion: { esquema: { nombre: bjt-polarizacion, piezas: { … } }, lectura: vc }, rotulo: "La simulación" }
      # (app40f) una referencia que sale de la medida del lector en OTRA tarjeta de la clase: el piloto, «la predicción
      # hecha con tu VC» (apN#110)
      - { calculo: A_vm, rotulo: "La predicción con su V_{C}", medidas: { V_Cm: banco-vc }, variaciones: { V_T: 0.017 } }
```

`medidas` (app40f): cada VALOR del modelo de la lista se cambia, en el aparato del lector, por lo que publicó esa
tarjeta (`completar`: valor, U y k) y entra en la incertidumbre de la referencia como una entrada normal de σ = U/k (k:
el que publicó la tarjeta; si no, el `k` de la medida que guarda en su estado; si tampoco, 2, y se dice); los cálculos se
rehacen con él. Sin esa medida, la referencia dice «mida antes en «…»» y no hay veredicto. Con U = 0 no dice «que entra en
su incertidumbre» sino que la toma como exacta; si la medida es del banco simulado de las pruebas, lo dice; y da sus
grados de libertad si los hay (`completar` publica `simulado` y `nuEf`, finito). El compilador comprueba que es un valor
(no un cálculo), que no está también en `variaciones`, que la tarjeta es una `incertidumbre` de la clase (no la propia) y
que mide en la unidad del valor; publica `medidas: [{ valor, tarjeta, titulo, unidad, rotulo[, min, max, mensaje] }]`.
`completar` publica además `k` (el factor de cobertura de su U).

Forma larga (app40g), con el **dominio** donde vale el modelo con esa medida; la corta sigue valiendo:

```yaml
medidas:
  V_Cm:
    tarjeta: banco-vc
    min: "V_E + V_CEsat"          # un número escrito en un bloque citado, o un valor o expresión del modelo
    max: V_CC                     # (evaluados con los valores de la tarjeta; el compilador publica los números)
    mensaje: "Su V_{C} dice que el transistor no está en activa: la predicción con su V_{C} no vale; revise el montaje."
```

El compilador comprueba las claves, que cada extremo es un número del libro (con su unidad) o una expresión que da un
número, que min < max y que el valor del fichero cae dentro. La app no usa la medida —ni da veredicto— si su unidad no es
la del valor, si cae fuera del dominio, o si la referencia con ella no es finita o cambia de signo respecto a la nominal:
dice `mensaje` (o, sin él, «Su {rótulo} está fuera de lo que admite el modelo de esta referencia (de … a …)…»). En el
piloto: V_C entre V_E + V_CE(sat) (V_CE(sat) = 0,2 V, cap06#479) y V_CC, la región activa con las cifras del modelo (el
libro no da otras para ese dominio).

Cada referencia `calculo` se enseña con las cifras que pide su valor: su `cifras` del modelo si el fichero lo da; si
no, para un valor del libro, las cifras que escribe el bloque citado («0,6649 V»: 4, no «665 mV»); si no,
`magnitud.cifras` o 3 (el compilador lo publica en la referencia como `cifras`).

La app ejecuta la medida, enseña valor ± U (k y nivel de confianza, como el libro), el balance (cada término: qué es,
cómo se evalúa —A o B, rectangular…—, de qué dato sale, cᵢ·u(xᵢ) y su parte), lo que no se ha podido cuantificar y
«¿La diferencia es real?» frente a cada referencia. Publica `completar({ valor, incertidumbre: U, unidad, resumen })`.
Una referencia `calculo` con `variaciones` lleva su propia incertidumbre: la GUM de esas entradas del modelo, cada una
en su nominal (tolerancia y ± rectangulares, a/√3; σ tal cual; k = 2 al ser todas de tipo B), y el veredicto usa
√(U² + U_ref²). Con un **intervalo** (β de 50 a 300) el modelo no es lineal en él y la pendiente en el nominal dice poco
(segunda revisión): la U es entonces la de un Monte Carlo con semilla del modelo (4000 copias, cada entrada sorteada
como en `diseno`): la mitad del 95 % central de las copias; la tarjeta lo dice («Monte Carlo; un intervalo tan ancho
no se linealiza en el valor nominal»). Sin `variaciones`, y siempre la simulación (valores nominales), la referencia se toma como exacta
y la tarjeta lo dice.

Comprueba: claves, la `medida`, cada referencia con `calculo` del modelo (y sus `variaciones` como las de `diseno`,
números de un bloque citado) o `simulacion` con un esquema y una lectura de `op` o `ac` (sin `variaciones`).

#### hoja

```yaml
- id: hoja-bc547b
  tipo: hoja
  titulo: "Lo que dice la hoja del BC547B"
  libro: ["cap06#44"]
  datos:
    componente: BC547B
    fuente:                       # el documento: se enlaza el PDF oficial, nunca se copia ni se incrusta
      fabricante: "…"
      documento: "…"
      revision: "…"
      url: "https://…/….pdf"      # https y la web del fabricante (no una web de hojas copiadas)
      fecha: "…"                  # opcional
    parametros:
      - id: hfe
        nombre: "h_{FE} del grupo B"
        unidad: ""
        min: 200                  # min, tip, max: al menos uno; números de un bloque citado del libro
        max: 450
        pagina: 2
        condiciones: "…"          # opcional
        libro: ["cap06#44"]
        banco: { tarjeta: banco-ganancia }   # opcional: { cifra: <id de banco-referencia.json> } o { tarjeta: <id> }
```

La app enseña cada parámetro con su fuente («Fabricante, documento, revisión, página n») y el enlace al PDF; si hay
`banco`, el valor del banco al lado (el del autor, del apéndice M, o la medida del lector en otra tarjeta de la clase)
y si cae dentro del margen del fabricante. `completar({ resumen })` al abrir el PDF o leerla entera (hecha, sin XP).

Comprueba: claves; `url` https y no de un agregador; cada número **escrito** en un bloque citado, como en `diseno`
(con `unidad: V`, «0,55 a 0,70 V» vale tal cual: no hace falta `unidad: ""` ni un valor del modelo para esquivarlo);
`banco.cifra` existe en `banco-referencia.json`. Publica en cada parámetro `escritos` (cómo lo escribe el libro:
«0,55 V», «1,7 pF»), y la tarjeta enseña así las cifras.

#### seguridad

```yaml
- id: seguridad-banco
  tipo: seguridad
  titulo: "Antes de medir: baja tensión y masas"
  libro: ["cap47#425", "apD#7", "cap53#290"]
  datos:
    referencias: ["cap47#425", "apD#7", "cap53#290"]   # bloques del libro (citados): su texto ES la tarjeta
    por_instrumento: { fnirsi: ["apD#7"], brymen: ["cap53#290"] }   # opcional: los de cada aparato
    etiquetas: ["sec-…"]          # opcional: secciones del libro, también las de los apéndices (sec-D.4, sec-N.8): si
                                  # el libro aún no la tiene, se enseña como referencia
    instrumentos: [fnirsi, brymen]   # opcional: de qué aparatos habla (por defecto, los que usa su banco)
```

La app enseña el texto de los bloques citados (lo copia el compilador: `textos`, con la ruta del lector y, app40f,
`donde`: «sección 48.13», «apéndice N»), cada uno como lo que es, una **cita literal del libro**: entre «», con estilo de
cita y el pie «Cita literal del libro, sección 48.13.» (`seguridad.ts` `pieCita`), con «; el libro trata de tú al lector»
solo si el bloque usa el tú (app40g: el compilador lo marca en `textos[].tu` con una lista explícita de formas —«tú»,
«tu», «te», «ti», «tienes», «mides»…, `FORMAS_TU`, la misma en `clases40_widgets.py` y en `seguridad.ts`, con prueba—;
los imperativos no cuentan, que se leen igual en tercera persona); los de
cada aparato solo si su banco lo usa, las etiquetas como enlaces (o «la edición 4.6 del libro la añade», sin texto
propio) y, si el FNIRSI está, la nota del dueño (`AISLAMIENTO_FNIRSI`): lo medido con el FNIRSI apagado (el COM de
su multímetro unido a la masa del USB y a la del generador; con el USB conectado, a la masa del ordenador: el COM
y las pinzas siempre a la masa del circuito, lo que va entre dos puntos que no son masa con la resta de dos canales o
con el Brymen, nunca la red), citando la sección del libro por su
número impreso (la nota lleva `{{num:sec-new-47-cat}}`, que `lib/datos.ts` `conNumerosImpresos` cambia por «48.13» al
enseñarla), no las cifras. `completar({ resumen })` al marcarla leída (hecha, sin XP). La misma nota sale también en el mapa de
toda clase cuyo material usa el FNIRSI y en cada medida del banco que lo usa.

Comprueba: las citas existen; `por_instrumento` dentro de `referencias`; las etiquetas, con `refs.json` (aviso si
aún no están). Devuelve `datos` con `textos` y `etiquetas` compilados.

Un `datos: {}` vacío da aviso en un fichero `estado: borrador` (la tarjeta dice que todavía no tiene su contenido) y es
**error** con `estado: final`.

#### pieza (4.1)

«¿Qué pieza es?» en el banco del lector: la herramienta de «Medir › Banco» (`web/src/componentes/banco30/QuePieza.svelte`,
`web/src/lib/banco30/pieza.ts`) dentro de la clase. El lector monta su pieza detrás de una resistencia en el circuito
de `curve` (seno de 100 Hz y 3,0 V del generador del FNIRSI; CH1 antes de la resistencia, CH2 sobre la pieza; 2 ms y
1 V por división) y la aplicación dice qué es; con tres patas, seis capturas y el transistor. Opcional: **no** está en
§3.11 (una clase sin ella no dice nada en `no_aplica`).

```yaml
- id: pieza-diodo
  tipo: pieza
  titulo: ¿Qué pieza es la suya?
  libro: [capNN#n]   # los bloques del libro que tratan la pieza
  datos:
    patas: 2          # 2: una pieza de dos patas (y girada); 3: un transistor (seis capturas)
    ohmios: 2000      # opcional: la resistencia en serie que propone la clase; del inventario y de 1 kΩ o más
```

Comprueba (`clases40_widgets.py` `pieza`): `patas` 2 o 3; `ohmios`, si está, un número que sea una resistencia del
inventario del dueño (`clases40_inventario.py`) **de 1 kΩ o más** (con menos, una pieza en corto dejaría el generador
casi en cortocircuito; las capturas del autor se hicieron con 1 kΩ y 2 kΩ: los 10 Ω y 330 Ω del inventario no valen);
ninguna otra clave (lo que dice la herramienta es del banco, no de la clase). La tarjeta
(`web/src/componentes/clases40/widgets/Pieza.svelte`) llama a `completar` con el valor medido, su unidad y lo que dice
la herramienta (`resumen`), lo guarda en su estado y **anota cada medida en el cuaderno con su prop `anotarMedida`**
(§5.2, §11.4), con sus referencias (lo que el lector diga que marca la pieza y el valor E24 más cercano), como las demás
tarjetas de banco; una cota («abierto», «corto», «retiene»: «más de», «menos de») no es una medida y no se anota. En la
proyección, el aula ve en directo las dos trazas y el pico a pico de CH1 y CH2
(`web/src/lib/clases40/widgets/banco-aula.ts`).

## 6. Prueba de diagnóstico: `<curso>.diagnostico.yaml`

```yaml
curso: analogica
estado: borrador
titulo: "Antes de empezar: ¿qué sabe ya?"
minutos: 8
libro: { … }
modelo: { valores: {}, calculos: {} }  # opcional
preguntas:                            # 5–10; tipos concepto (§3.7) o estimar (§3.6), con sus campos
  - { id: diag-1, tipo: concepto, titulo: "…", libro: [...], opciones: [ … ] }
```

Se ofrece al abrir el curso o la clase por primera vez (se puede saltar y repetir). No da XP. Cada opción con
`error` elegida se anota en el catálogo (origen `diagnostico:<curso>`). Al final: los errores detectados con su
explicación y, por cada uno, el bloque de la clase donde se trata (de su `reaparece`, el primer `clase:<curso>/…`).

## 7. Simulacro de examen: `<curso>.examen.yaml`

```yaml
curso: analogica
estado: borrador
titulo: "Simulacro: etapa en emisor común completa"
minutos: 60                           # el reloj
libro: { … }
modelo: { … }
enunciado: "…"                        # el problema largo del libro; 4.1: { texto, libro } para citarlo (§3)
figura: "cap26#…"                     # opcional
partes: [ … ]                         # §7.1, 3–8
```

### 7.1 Una parte (también las del problema del cierre)

```yaml
- id: a
  enunciado: "Calcule el punto de trabajo (I_{C}, V_{CE})."
  libro: ["cap26#…"]
  puntos: 3
  respuesta:                          # opcional: lo que se puede puntuar solo
    tipo: numero                      # numero | expresion
    calculo: I_C                      # numero: cálculo del modelo; tol relativa
    unidad: A
    tol: 0.03
    # expresion: esperada / equivalentes / variables como en §3.4
  rubrica:                            # mira el planteamiento, no solo el número; puntos ≤ puntos de la parte
    - { id: thevenin, criterio: "Sustituye el divisor de base por su Thévenin", puntos: 1 }
    - { id: malla, criterio: "Plantea la malla base-emisor con V_{BE}", puntos: 1 }
    - { id: numero, criterio: "I_{C} dentro del 3 %", puntos: 1, auto: true }   # auto: lo decide `respuesta`
  solucion: "…"                       # abrirla antes de entregar: esa parte no da XP (regla de siempre)
```

El lector escribe su planteamiento (texto libre, se guarda), su número o su expresión; al entregar, los criterios
`auto` se puntúan solos y los demás los **autoevalúa** contra la rúbrica (cumplido · a medias · no), viendo la
solución. Reloj: corre desde «Empezar»; al acabarse el tiempo avisa y se puede terminar («fuera de tiempo»). La
nota es la suma de la rúbrica. XP: solo las partes entregadas sin haber abierto antes su solución, una vez por
parte y curso. Los intentos se guardan (sincronizados).

Una `respuesta` de tipo `expresion` admite también `relaciones` (§3.4); sus puntos se sortean con el `id` de la parte
como semilla, en el compilador y en la app (`Problema.svelte`), así que comprueban lo mismo.

Tras entregar, cada parte se queda con la versión de la entrega (la que lleva `auto`, que la entrega escribe en todas
las partes): una edición posterior de la respuesta desde un aparato que no había visto la entrega no tiene `auto` y
no borra los puntos automáticos; la autoevaluación, que se escribe después en un aparato con la entrega, va con ella
(segunda revisión).

Datos de un intento (`clases-examenes`, «<curso>/<intento>»): cada parte lleva su hora `t` y se fusiona por ella (con
la misma hora, campo a campo); la «solución vista» de cada parte es la primera y nunca se pierde; del intento, el
primer inicio, entrega y fin de la autoevaluación. El **problema de cierre** de la clase se guarda ahí también, con
id «<curso>/cierre» (los intentos del simulacro tienen por id una hora en base 36), y se fusiona igual.

## 8. Proyecto del curso: `<curso>.proyecto.yaml`

```yaml
curso: analogica
estado: borrador
titulo: "El amplificador de audio, etapa a etapa"
libro: { … }
texto: "…"                            # 4.1: también { texto, libro } (§3), para números de un bloque citado
etapas:                               # en orden; la última `final: true` (todo funcionando)
  - id: etapa-polarizacion
    titulo: "…"
    texto: "…"
    libro: ["cap51#…"]
    lecciones: ["cap26/sec-26.3"]     # lecciones del curso (parte/label)
    clase: polarizacion               # opcional: bloque de la clase
    practicas: [3]                    # prácticas del capítulo 21 impreso (n → #/instrumentos/practica/n)
    recetas: ["fig-26.7"]             # opcional: órdenes de «Del esquema a la medida» (#/banco/ordenes/…)
    etapa11: "cap51/etapa-1"          # opcional: etapa de los proyectos por etapas 1.1 (#/etapas/…)
    comprobar:                        # lo que el lector marca
      - { id: montado, texto: "Montado en la protoboard" }
      - { id: medido, texto: "V_{C} medida con el Brymen" }
    medida: { texto: "V_{C} medida", unidad: V, calculo: V_C }   # opcional: la anota y la pone junto al modelo.
                                      # Sin veredicto: no lleva `tol` (app40g: el compilador la rechaza; ninguna
                                      # clase la usaba y la app no la miraba). La diferencia es lo que se mide (la
                                      # desviación de un oscilador, un alias que puede no aparecer, una unión que
                                      # cambia de un ejemplar a otro): dígalo en el texto de la etapa
    en_el_libro:                      # opcional (app40f): enlaces al lector para lo que no tiene lección (48.13, D.4),
      - { texto: "Sección 48.13 · …", ref: "cap47#439" }   # como el «En el libro» del mapa (citas del mapa libro)
  - id: etapa-final
    final: true
    …
```

El proyecto puede tener `modelo` (§2.3): las piezas que usan sus etapas, del inventario del dueño (`origen:
inventario`; una pieza que se nombra por su referencia, como el LED rojo del apéndice M, con `tipo: interruptor`,
`valor: 1`, `pieza: diodo` y `referencia: "LED rojo"`), y sus textos las nombran con `{{…}}`. Lo que se mide entre dos
puntos que no son masa se mide con el Brymen, que flota (una corriente, con el Brymen en serie, en mA); el COM del
FNIRSI va siempre a masa (apN#1): dígalo en la etapa.

## 9. Para app40b (y de app40b): puntos de montaje y avisos

- Rutas (de app40a): `#/clases`, `#/clases/<curso>`, `#/clases/<curso>/<bloque>[/<n>]`,
  `#/clases/<curso>/diagnostico`, `…/examen`, `…/proyecto`, `…/errores`, `…/proyeccion` (profesor) y
  `…/proyeccion/aula` (la pantalla del aula). Todas en «Aprender › Cursos».
- Tipos TS: `web/src/lib/clases40/tipos.ts` (app40a).
- Si app40b necesita algo del motor (un prop más, un campo común), lo escribe aquí:

(app40b, 10-dic-2026:)

- **Inventario**: existe `web/src/lib/clases40/widgets/inventario.svelte.ts` con `CLAVE_INVENTARIO =
  'clases-inventario'`, `guardadoInventario`, `cargarInventario`, `itemInventarioValido`, `unirItemInventario` (la
  más nueva por pieza; un ítem es `{ id, tipo, valor, …, t }` y uno quitado lleva `quitado: true`, así que no hace
  falta marca de borrado). La semilla (el inventario del dueño) no se guarda: está en el código. **app40a: regístrelo
  en `lib/esquemas.ts` (esquema 1) y en `registro.svelte.ts`** con `tiempo: (v) => v.t`, `valido:
  itemInventarioValido`, `unir: unirItemInventario`, `cargar: cargarInventario`, nombre «Inventario de componentes».
  El editor del inventario es `web/src/componentes/clases40/widgets/partes/Inventario.svelte` (sin props); app40b lo
  monta en «Medir › Banco» (`componentes/banco25b/PaginaBanco.svelte`).
- **Prop opcional pedida** (para `hoja.parametros[].banco.tarjeta`): `resultados?: Record<string, { valor?: number;
  incertidumbre?: number; unidad?: string }>`, lo publicado con `completar` por las tarjetas de la clase. Sin él, la
  hoja no enseña la medida del lector (sí la del autor).
- Los componentes de app40b están en `componentes/clases40/widgets/*.svelte` (uno por tipo) y sus piezas en
  `componentes/clases40/widgets/partes/` (fuera del `import.meta.glob('./widgets/*.svelte')` del motor). El
  simulador (ngspice) y el ejecutor de recetas se cargan al usarlos.

(app40a, 10-dic-2026:)

- Inventario **registrado**: `clases-inventario` en `lib/esquemas.ts` (esquema 1) y en `registro.svelte.ts` con lo
  pedido.
- Prop **`resultados`** añadido a `PropsWidget40` (`lib/clases40/tipos.ts`); el motor lo pasa a todas las tarjetas.
- Los modelos de las clases admiten en cada valor `libro: ["capNN#n"]` (el bloque citado debe contener el número,
  con su prefijo) u `origen: inventario` (del inventario del dueño); uno sin ninguno de los dos es error. Las
  piezas que añada un `datos` (C_E, V_s, f…) son valores del modelo de la clase y siguen esta regla.
- El compilador ya importa `contenido/clases40_widgets.py` `validar(tipo, datos, ctx)` si existe.

(app40a, 10-dic-2026, más tarde:)

- **El piloto** (`contenido/clases40/analogica.yaml`) tiene las cinco tarjetas de app40b con `datos: {}`
  (`seguridad-banco`, `hoja-bc547b`, `escalera-ganancia`, `banco-ganancia`, `diseno-ganancia`). **app40b puede
  rellenar esos cinco `datos`** y añadir al `modelo` de ese fichero los valores que necesiten (C_E, V_s, f, C_in,
  C_out…, cada uno con `libro: [...]` u `origen: inventario`) y sus citas al mapa `libro`; nada más del fichero.
  Después: `python3 contenido/clases40.py` (escribe `web/public/libro/clases40/analogica.json`) y
  `tests/clases40-unidad.spec.ts` (comprueba que lo publicado está al día). Los ids de esas tarjetas no cambian
  (las pruebas de app40a los usan).
- La pantalla del aula de la proyección es `web/aula.html` (entrada `src/aula.ts`), no la app: allí no se montan
  los widgets; una tarjeta de app40b se proyecta con su `proyeccion` (título, `revelar`, `lecturas`, `trazas`).

(app40c, 10-dic-2026, revisión:)

- La predicción queda **fijada** al abrir el primer bloque (`prediccion.fijada`, la hora): al fusionar gana una fijada
  sobre una abierta, la primera fijada entre dos, la más nueva entre dos abiertas (y el texto mayor en empate). Cada
  campo de cada almacén se fusiona por su propia hora, no por la del ítem: el resultado de un widget lleva
  `resultadoT`. Las fusiones son conmutativas, asociativas e idempotentes (`tests/clases40-revision.spec.ts`, órdenes al
  azar).
- La sincronización pasa el id del ítem a `valido` y a `unir` (`lib/sincronizacion/fusion.ts`): el almacén `clases`
  valida con `itemClasesValido(id, v)` y fusiona con `unirItemClases(id, a, b)`.

## 10. Registro de cambios

- 1 (10-dic-2026): primera versión.
- 1 (10-dic-2026, app40a): §2.3: cada valor del modelo dice de dónde sale (`libro` u `origen: inventario`); §9: inventario registrado y prop `resultados`.
- 1 (10-dic-2026, app40b): §5.3 rellenado (forma de `datos` de los cinco tipos y la `medida` común); §9: inventario y prop `resultados`.
- 1 (10-dic-2026, app40d, segunda revisión independiente): §2.3 `pieza`, `referencia` y `ley` con `origen:
  inventario` (potenciómetros, cerámicos, integrados, pulsadores e interruptores, con tablas vacías hasta que el
  dueño las dé); §2.4 enteros 0–10 con la unidad en palabras, «veces» o «por ciento» se comprueban; §3.4 una relación
  no liga lo que pide el paso, la esperada no es una ligada sola, los valores de una ligada caen en su dominio
  (el piloto: `g_m` hasta 10 S), veredicto `circular`; §5.3 la búsqueda de redes (niveles completos con presupuesto,
  niveles buscados, varios valores por posición, «Céntrelo» por bisección, «Valor que busca» buscado, alternativas con
  cantidades), la referencia con un intervalo por Monte Carlo, la nota del FNIRSI con lo medido (el COM unido a la
  masa del USB y a la del generador); §7.1 el examen tras entregar; §3.12 un solo `start()` y la segunda pantalla en
  píxeles físicos.
- 1 (10-dic-2026, app40c, revisión independiente): §2.3 la procedencia de los valores (cifras y unidad del bloque,
  sin prefijo sin unidad, inventario = semilla del dueño, también `fijar`, `comprobar.con` e `inicio`); §2.4 los
  enteros 0–10 con unidad se comprueban; §3.4 `relaciones` (en la deducción y en un paso), límites de 300 signos y 40
  niveles, dominios de anchura mínima, «leída como», «equivale a» con otra forma, lo que cuenta como fallo, la pista
  numérica con las variables de las dos expresiones; §3.6 la estimación tras ver el resultado; §3.7 opciones como
  botones; §3.12 el signo medido, «(recortada)», los mensajes comprobados, las dos capacidades de Tauri y la
  Presentation API; §5.2 lo que hace `completar`; §5.3 escalera (romper pregunta antes de anotar), diseño
  (`max_partes`, búsqueda acotada, cantidades en todo el diseño, «Céntrelo» como solución vista), incertidumbre
  (`variaciones` de una referencia), hoja y seguridad sin XP, `datos: {}` error con `estado: final`; §7.1 semilla y
  datos de un intento, el cierre en `clases-examenes`; §9 la predicción fijada y `resultadoT`.
- 1 (10-dic-2026, app40e, arreglos del motor tras las 11 clases): §2.3 números en notación científica leídos como
  números (YAML 1.2) y los campos numéricos entre comillas convertidos o rechazados; el inventario con la resistencia
  de 1 kΩ, el cerámico 104 y el LED rojo del apéndice M; §3.1 «la compara con su medida» solo con una tarjeta de banco;
  §3.4 un error típico de otra dimensión es un error del fichero (en los dos gemelos) y un dominio que no es de números
  también; §5.3 los números de `diseno` y `hoja` se buscan como los escribe el libro (sin el prefijo SI que añadía
  `numero_es`; `escritos` en la hoja), `escala: log` en una especificación (centro en la media geométrica), las cifras
  de una referencia de `incertidumbre`, etiquetas de seguridad con mayúscula (`sec-D.4`) y la nota del FNIRSI con el
  número de sección.
- 1 (10-dic-2026, app40f, arreglos de la revisión de contenido): §5.3 la ganancia por osciloscopio con la fundamental
  de cada canal (`Vfund`, ajuste de senos de la práctica M.1) y la tensión por osciloscopio (pico a pico de CH1,
  `acoplamiento`); `incertidumbre.referencias[].medidas` (una referencia que sale de la medida de otra tarjeta, con su
  U/k) y `k` en `completar`; `diseno`: `inicio` con `{ paralelo: [...] }`, `montecarlo: false` y `optimo` («lo más baja
  posible»); el error de un número que el libro no escribe lo dice como la clase; la seguridad como cita del libro
  (`donde`); §8 `medida.tol` sin valor por defecto, `en_el_libro` en una etapa, el `modelo` del proyecto con sus piezas
  del inventario y las medidas flotantes con el Brymen.
- 1 (10-dic-2026, app40g, arreglos de la segunda revisión del motor): §5.3 `Vfund` con al menos 5 periodos en el registro
  (y la base que basta en el paso a mano), sin culpar al generador con una traza plana o solo ruido, la base de tiempos
  sin comprobar dicha, el ajuste guardado por traza, un paso `generador` antes y sin el FNIRSI no realizable; la tensión
  por osciloscopio requiere el FNIRSI, su `acoplamiento` comprobado en cada traza y lo que su U no cuenta;
  `incertidumbre.referencias[].medidas` en forma larga con el dominio (`min`, `max`, `mensaje`; el piloto, V_C en
  activa), la unidad comprobada y la referencia no finita o de otro signo rechazada; U = 0, banco simulado, `k` del
  estado y grados de libertad; la coletilla del tú solo con un bloque que lo usa; las cantidades del inventario en
  `inicio`; §3 textos de `en_el_libro` únicos; §3.4 los dos gemelos se paran tras los dominios malos; §8 `tol` de una
  etapa rechazado.
- 1 (11-dic-2026, app41-fnirsi): §3.2 y §5.3, el tipo `pieza` («¿Qué pieza es?», opcional, fuera de §3.11).
- 1 (11-dic-2026, app41-fnirsi2, arreglos de la revisión): §5.3 `pieza`: `ohmios` de 1 kΩ o más; la tarjeta anota con
  `anotarMedida` (ya no por `completar`: `ResultadoTarjeta` ya no lleva `referencias`) y las cotas no van al cuaderno.
- 1 (11-dic-2026, app41-temario): §11, el temario completo de la 4.1 (una clase por capítulo: ficheros, clave, rutas,
  página del curso, progreso, proyección, impresos, repaso y cuaderno); `temario` es un `id` de bloque reservado.
- 1 (11-dic-2026, app41-temario, arreglos de la revisión): §11.1 las 72 partes (sin `cap14`) y la clase de ejemplo
  cap01 como borrador que sustituye el redactor de Fundamentos; §11.2 las consolas y los instrumentos no se citan de
  la app; §11.4 el cuaderno solo con medidas de banco (`anotarMedida`); §11.5 el alcance de una clase de capítulo
  (el capítulo entero, qué sale del apéndice de clases y qué del capítulo, sin repetir la clase de curso); §11.6 las
  letras O–Y, la sección de cada parte y las fuentes de las consolas, los instrumentos y los apéndices K y L
  (decisiones del dueño); §5.2 la prop `anotarMedida`.

- 1 (11-dic-2026, app41-motor4, arreglos que pidieron los redactores): §5.3 `diseno.sobre_el_papel` (sin «Montarlo y
  medirlo»; en `cap04`, `cap39` y `cap50`); §5.3 `escalera.simulacion.transitorio` (un valor de un transitorio desde
  t = 0: el tiempo a un nivel, el valor en un instante o el pico); §5.3 la medida `tipo: corriente` (el Brymen en serie,
  `A DC`/`A AC`); §2.4 los nombres de piezas («TO-220», «1N4148», «74HCT04») no son cifras; §3, §7 y §8 `material`,
  `enunciado` del simulacro y `texto` del proyecto como `{ texto, libro }`; §11.4 «En el libro» de los impresos con el
  número impreso (`donde` en cada cita); §11.2 el aviso de una clase del temario por escribir, dicho aparte en la prueba.

- 1 (11-dic-2026, app41-motor5, lo que pidió el redactor de Digital): §2.1 las celdas de una tabla unidas por « | » en
  el texto que lee el compilador (no por un espacio, que juntaba «2» y «127» en 2127) y la cita de una fila con espacios
  o con « | »; §2.4 un «9,1 %» de un texto casa también con la fracción 0.091 del modelo; §5.3 `diseno`: sin Monte Carlo
  la nota no dice «como dice el libro», y con `max_partes: 1`, «Una pieza de su inventario por posición».

## 11. El temario completo (4.1): una clase por capítulo

Decisión del dueño (11-dic-2026, punto 11 del encargo 4.1): además de la clase de curso de la 4.0 —que se queda igual,
con sus rutas, sus `id` y el progreso guardado, como clase de apertura del curso—, **una clase por capítulo** de cada
curso, con las mismas cinco partes (la clase, sus errores, su diagnóstico, su simulacro y su proyecto). Esta sección
basta, con §2–§8, para escribir una: todo lo de esas secciones vale igual; aquí solo lo que cambia. Antes de escribir,
**§11.5** (qué cubre una clase de capítulo y qué sale de dónde) y **§11.6** (el apéndice del libro 4.7 de cada parte,
y de dónde salen los números de las partes que no son capítulos: las consolas, los instrumentos y los apéndices K y L).

### 11.1 Ficheros

```
contenido/clases41/<parte>.yaml               la clase del capítulo
contenido/clases41/<parte>.errores.yaml       su catálogo de errores de concepto (§4)
contenido/clases41/<parte>.diagnostico.yaml   su prueba de diagnóstico (§6)
contenido/clases41/<parte>.examen.yaml        su simulacro (§7)
contenido/clases41/<parte>.proyecto.yaml      su proyecto (§8)
```

`<parte>` es el id de la parte **tal como lo escribe** `web/src/lib/aprendizaje/cursos.ts` (numeración de los ficheros,
no la impresa: `cap15` es el capítulo 14 impreso; `cap55`, `cap56` y `cap57` son los capítulos 31, 34 y 54 impresos).
Son **72 partes**, una clase cada una:

- 57 capítulos: de `cap00` a `cap57` todos **menos `cap14`**, que no está en ningún curso (un `cap14.yaml` es un error
  del compilador);
- `apK` y `apL` (los apéndices K y L de los cursos digital y taller);
- `brymen` y `fnirsi` (las partes de instrumento del curso taller);
- las 11 consolas: `consola-nes`, `consola-neogeo`, `consola-sms`, `consola-megadrive`, `consola-gb`, `consola-gbc`,
  `consola-snes`, `consola-n64`, `consola-ps1`, `consola-gamecube`, `consola-saturn`.

Los once cursos suman 76 entradas porque `cap49`–`cap52` están en dos (abajo); la lista de cada curso y la sección del
libro de cada parte, en §11.6.

La lista de cada curso, en su orden, está en `contenido/clases41_temario.py` (gemela de `cursos.ts`; una prueba
comprueba que coinciden: si cambia una, se cambian las dos). Un fichero cuyo nombre no es una parte del temario es un
error del compilador.

**Una parte en dos cursos** (los cuatro proyectos detallados: `cap49` en sensores y proyectos, `cap50` en potencia y
proyectos, `cap51` en analógica y proyectos, `cap52` en señales y proyectos) es **una sola clase**, un solo juego de
ficheros: sale en la página de los dos cursos, con «también en …», y su progreso es uno.

Los cinco ficheros dicen **`parte: <parte>`** donde los de la 4.0 dicen `curso:` (`curso:` en un fichero del temario es
un error: sus cursos salen de `cursos.ts`). Todo lo demás, igual: `estado`, el mapa `libro` de citas literales, el
`modelo` con la procedencia de cada valor (§2.3), la regla de los números (§2.4), los límites de palabras, las
deducciones con sus dominios, relaciones y errores típicos comprobados por los dos gemelos (`clases40_expr.py` y
`simbolico.ts`), los tipos de tarjeta de §3 y §5, el cierre, `no_aplica` (§3.11), la proyección (§3.12), el catálogo
(§4), el diagnóstico (§6), el simulacro (§7) y el proyecto (§8). Lo obligatorio de una clase (§3.11) también.

Ejemplo mínimo, en borrador, que prueba el formato: `contenido/clases41/cap01.yaml` (sección 1.10, «Fuentes reales»),
con `cap01.errores.yaml`, `cap01.diagnostico.yaml`, `cap01.examen.yaml` y `cap01.proyecto.yaml`. **No es modelo de
alcance**: cubre una sola sección y no sale del apéndice O (§11.5). Se queda como borrador hasta que el redactor de
Fundamentos lo sustituya entero por la clase del capítulo 1 (sus cinco ficheros, con `estado: final` cuando esté); los
errores de concepto que el lector tenga anotados con los `id` del ejemplo dejan de contar en el repaso (solo cuentan
los de una clase que carga y siguen en su catálogo) y no hay que migrarlos.

### 11.2 Ids, destinos y lo que se cita

- La **clave** de una clase del temario es su parte (`cap26`), como la de una clase de curso es su curso (`analogica`):
  los `id` son únicos dentro de los cinco ficheros de la clase (no en todo el curso), y el progreso se guarda como
  `cap26`, `cap26/<tarjeta>`, `cap26/<error>`… en los mismos almacenes de la 4.0 (claves nuevas: solo se añade).
- `reaparece` (§4) acepta las clases del temario: `clase:cap26[/<bloque o tarjeta>]`, `examen:cap26[/<parte>]`,
  `diagnostico:cap26`, `proyecto:cap26[/<etapa>]`. Una clase de curso puede mandar a una del temario y al revés; a una
  que aún no está escrita, aviso (««cap44» aún no tiene clase (clase del temario por escribir)»). La regla de 0 avisos de
  lo publicado no cambia: la prueba «lo publicado está al día» (`tests/clases41-unidad.spec.ts`) separa estos avisos de
  los demás y, si los hay, dice qué clases faltan y qué hacer (escribirlas, o quitar esos `reaparece` mientras tanto).
- `temario` es un `id` reservado (no vale para un bloque): es la página del curso, `#/clases/<curso>/temario`.
- Lo que se cita (§2.1) son los bloques de `web/public/libro/partes/*.json` (`capNN`, `apX`): el libro generado. Los
  apéndices nuevos de la edición 4.7 (O, P, Q…, con la pregunta inicial, los errores, el diagnóstico, el examen y el
  proyecto de cada clase) se citan igual, como `apO#n`, en cuanto el libro 4.7 se genere en la app. **Las consolas y los
  dos instrumentos**: el compilador no lee como bloques citables ni las lecciones de las consolas
  (`lecciones11/consola-*`, que citan el explorador «Consolas») ni las de los instrumentos, y **no se amplía** para
  citarlas (decisión del dueño del 11-dic-2026). Su clase saca números y textos del apéndice del libro 4.7 que le toca
  y de lo que ese apéndice cita (§11.6) y manda a las lecciones de la app con `reaparece:
  leccion:consola-nes/nes-placa`.

### 11.3 Compilar

Los mismos órdenes de §1; el compilador hace las dos cosas a la vez (cursos y temario) y comprueba las referencias
cruzadas entre ellas:

```sh
python3 contenido/clases40.py --comprobar              # todo; no escribe nada
python3 contenido/clases40.py --solo cap26             # comprueba todo; escribe solo esa clase (y el índice del temario)
python3 contenido/clases40.py                          # todo (lo llama también contenido/generar.py)
python3 contenido/clases40.py --comprobar --fuentes41 <carpeta>   # comprobar otra carpeta del temario (--salida41: otra salida)
```

Escribe `web/public/libro/clases41/<parte>.json` (los cinco ficheros juntos, con `tipo: capitulo`, `parte`, `cursos` y
`nombreCurso`, el nombre de la parte: «Capítulo 26 · …») y `web/public/libro/clases41/indice.json` (cada clase con su
título, minutos, estado, partes y cursos; y, por curso, sus clases en el orden de `cursos.ts`). Con `--salida` y sin
`--salida41`, el temario se comprueba pero no se escribe (así las pruebas de la 4.0 no tocan la salida real).

### 11.4 En la app

- **Rutas**: las de la 4.0 con la parte donde va el curso — `#/clases/cap26`, `#/clases/cap26/<bloque>[/<n>]`,
  `…/diagnostico`, `…/examen`, `…/proyecto`, `…/errores`, `…/proyeccion`, `…/proyeccion/aula` —; ningún enlace de la 4.0
  cambia (los ids de los cursos y las partes no coinciden nunca; una prueba lo comprueba). Nuevas:
  `#/clases/<curso>/temario` (la página del curso), `#/clases/repaso` y `#/clases/cuaderno`.
- **La página del curso** (`#/clases/<curso>/temario`; desde `#/clases`, desde el mapa de la clase de curso y desde
  «Cursos › <curso>» con «Clases del curso»): la clase del curso arriba, y luego una por capítulo en el orden de
  `cursos.ts`, cada una con «Hecha» / «Empezada · n tarjetas» y «borrador»; un capítulo sin clase dice «Su clase aún no
  está escrita». El mapa de una clase del temario dice «Capítulo n · … · Clase del temario» y enlaza las páginas de
  sus cursos.
- **Proyección**: la clave de la clase viaja en los mensajes entre ventanas (`proyeccion.ts`: letras, cifras y
  guiones, hasta 40) y `aula.html#cap26` carga `libro/clases41/cap26.json`.
- **Para imprimir** (punto 9): cada mapa de clase (de curso o del temario) ofrece en PDF los apuntes de la clase y, si
  los tiene, el simulacro, el diagnóstico y el proyecto como hojas, cada uno con sus soluciones en otro PDF
  (`lib/clases41/impresos.ts`). Salen solo del contenido de los ficheros (textos, valores del modelo, figuras del libro
  citadas, dónde está cada cosa en el libro): lo que se escribe en la clase es lo que se imprime. «En el libro» dice
  cada bloque citado como la app, con el número impreso (4.1, app41-motor4): el compilador publica en cada cita su
  `donde` (`clases40.py` `donde_impreso`): «figura 48.6» o «tabla 48.1» si el bloque es esa figura o tabla; «los
  ejercicios del capítulo 48»; si no, «sección 48.13», la sección numerada (h2) en la que está; y antes de la primera
  sección de la parte, «apéndice O» o «capítulo 48». Nunca una etiqueta («new-47-cat») ni «junto a la tabla» para un
  párrafo de una sección. Los números son los del libro generado: al regenerarlo, se regeneran las clases.
- **Repaso espaciado** (punto 10) y **cuaderno de laboratorio** (punto 7): README, «El temario completo, impresos,
  repaso y cuaderno (4.1)». Para el repaso, cada error del catálogo debería tener al menos una pregunta de `concepto`
  (en la clase o en el diagnóstico) que lo tenga como opción equivocada: sin ella, el repaso solo lo recuerda (su
  nombre y su explicación) y el lector dice si lo tiene claro.
- **El cuaderno** solo recoge **medidas de banco**: una tarjeta las anota con su prop `anotarMedida(m)` (§5.2;
  `MedidaAnotada` de `lib/clases40/tipos.ts`: valor, U, k, unidad, resumen, `simulado` y sus `referencias`, cada una
  con su valor y el veredicto de «¿La diferencia es real?»), nunca con `completar`, y nunca un valor que la tarjeta
  calcula con el modelo (el nominal de «Comprobar el diseño» no es una medida). Lo hacen «Su medida, con su
  incertidumbre» (sus referencias), la fila del banco de una escalera (cada modelo y la simulación) y la copia medida de
  un diseño (su nominal, la banda de la especificación y, con Monte Carlo, dónde cae entre las copias).

### 11.5 Alcance de una clase de capítulo

Decisión del dueño (11-dic-2026), para todas las clases del temario:

- Una clase de capítulo cubre **el hilo central del capítulo entero** en 50–60 minutos (el `minutos` de la clase, que
  el compilador ya exige entre 50 y 60), **no una sola sección**: sus bloques recorren el capítulo en su orden y se
  quedan con lo que necesita la idea central.
- **Qué sale de dónde.** Lo que el capítulo no tiene escrito sale de la sección `<L>.k` del apéndice de clases del libro
  4.7 para esa parte (§11.6); el resto, del propio capítulo:

| En la clase | Sale de |
|---|---|
| `pregunta_inicial` (con su predicción y `comparar_en`) | «La pregunta inicial» de la sección `<L>.k` |
| las tarjetas `estimar` | «Estimar antes de calcular» (la tabla `tab-<L>.(3k−2)`) |
| `<parte>.errores.yaml` y las opciones equivocadas de las `concepto` | «Errores de concepto» (E1–E6 de la sección) |
| `<parte>.diagnostico.yaml` | «Prueba diagnóstica» |
| `<parte>.examen.yaml` y el problema del cierre | «Problema `<L>.k`» y su rúbrica (`tab-<L>.(3k−1)`) |
| `<parte>.proyecto.yaml` | «El proyecto del capítulo» (`tab-<L>.(3k)`) |
| las deducciones, la escalera, los ejemplos, el diseño, la incertidumbre, las hojas, la seguridad | el capítulo (sus secciones, figuras, tablas y ejercicios) |

- Se cita como todo (§2.1): `apO#n` para el apéndice, `capNN#n` para el capítulo. Mientras el libro 4.7 no esté
  generado en la app (`web/public/libro/partes/apO.json` y siguientes), esas citas no se pueden comprobar y la clase no
  compila con ellas: no se copian a mano ni se citan de otro sitio.
- **No repite la clase de curso de la 4.0** (la sección N.k del apéndice N, que se queda como clase de apertura) **ni su
  proyecto**. Si toca el mismo montaje, remite a ella con `reaparece` (`clase:<curso>/<bloque o tarjeta>`,
  `proyecto:<curso>/<etapa>`, `examen:<curso>`) en vez de rehacerlo. El apéndice del libro ya lo hace así: cuando la
  idea central del capítulo es la de la clase de curso, elige otra (O.2 no repite el divisor con carga de la N.1; O.7
  no repite el emisor común de la N.3), y la clase sigue al apéndice.

### 11.6 Las fuentes de cada parte: el apéndice de clases del libro 4.7

Decisión del dueño (11-dic-2026). Cada curso tiene en el libro 4.7 un apéndice de clases (O a Y) con **una sección por
parte** del curso, `sec-<L>.k`, con k la posición de la parte en `partes` del curso en `cursos.ts`. Letras y ficheros
(del formato de esos apéndices, `Informes/libro47_formato.md` del libro, §2):

| Letra | Curso (`id` de `cursos.ts`) | Fichero | Título del apéndice |
|---|---|---|---|
| O | fundamentos | `apO.typ` | Clases de Fundamentos, Capítulo a Capítulo (escrito) |
| P | analisis | `apP.typ` | Clases de Análisis de Circuitos, Capítulo a Capítulo |
| Q | analogica | `apQ.typ` | Clases de Electrónica Analógica, Capítulo a Capítulo |
| R | digital | `apR.typ` | Clases de Digital y Programable, Capítulo a Capítulo |
| S | potencia | `apS.typ` | Clases de Potencia y Energía, Capítulo a Capítulo |
| T | senales | `apT.typ` | Clases de Señales, RF y Comunicaciones, Capítulo a Capítulo |
| U | sensores | `apU.typ` | Clases de Sensores y Microcontroladores, Capítulo a Capítulo |
| V | taller | `apV.typ` | Clases de Taller e Instrumentos, Capítulo a Capítulo |
| W | placas | `apW.typ` | Clases de Diseño de Placas, Capítulo a Capítulo |
| X | proyectos | `apX.typ` | Clases de Proyectos Completos, Capítulo a Capítulo |
| Y | consolas | `apY.typ` | Clases de Consolas por Dentro, Consola a Consola |

Los títulos de P a Y son la propuesta del formato; el de O ya está en el libro. Un capítulo que está en dos cursos tiene
una sola sección, en el apéndice del primer curso del orden de `cursos.ts` que lo tiene. Parte → sección (número
impreso del capítulo entre paréntesis):

- **O**: O.1 cap00 (0), O.2 cap01 (1), O.3 cap02 (2), O.4 cap03 (3), O.5 cap04 (4), O.6 cap05 (5), O.7 cap06 (6).
- **P**: P.1 cap23 (22), P.2 cap24 (23), P.3 cap25 (24), P.4 cap42 (43).
- **Q**: Q.1 cap07 (7), Q.2 cap08 (8), Q.3 cap26 (25), Q.4 cap27 (26), Q.5 cap28 (27), Q.6 cap32 (32), Q.7 cap43 (44),
  Q.8 cap51 (52, el amplificador hi-fi).
- **R**: R.1 cap09 (9), R.2 cap29 (28), R.3 cap55 (31), R.4 cap34 (35), R.5 cap37 (38), R.6 cap38 (39), R.7 cap44 (45),
  R.8 apéndice K (`apK`).
- **S**: S.1 cap10 (10), S.2 cap33 (33), S.3 cap56 (34), S.4 cap39 (40), S.5 cap50 (51, la fuente de laboratorio).
- **T**: T.1 cap30 (29), T.2 cap31 (30), T.3 cap36 (37), T.4 cap45 (46), T.5 cap52 (53, la SDR).
- **U**: U.1 cap17 (16), U.2 cap18 (17), U.3 cap19 (18), U.4 cap20 (19), U.5 cap35 (36), U.6 cap49 (50, la estación IoT).
- **V**: V.1 cap11 (11), V.2 cap12 (12), V.3 cap13 (13), V.4 cap15 (14), V.5 cap21 (20), V.6 cap22 (21), V.7 cap47 (48),
  V.8 cap53 (55), V.9 `brymen`, V.10 `fnirsi`, V.11 apéndice L (`apL`).
- **W**: W.1 cap40 (41), W.2 cap41 (42), W.3 cap46 (47).
- **X**: X.1 cap16 (15), X.2 cap48 (49), X.3 cap57 (54), X.4 cap54 (56). Los cuatro proyectos detallados (cap49–cap52)
  están en U.6, S.5, Q.8 y T.5.
- **Y**: Y.1 `consola-nes`, Y.2 `consola-neogeo`, Y.3 `consola-sms`, Y.4 `consola-megadrive`, Y.5 `consola-gb`, Y.6
  `consola-gbc`, Y.7 `consola-snes`, Y.8 `consola-n64`, Y.9 `consola-ps1`, Y.10 `consola-gamecube`, Y.11
  `consola-saturn`.

**Las partes que no son capítulos** sacan sus números y sus textos de su sección del apéndice y de los capítulos y
apéndices del libro que esa sección cite; nada de otra fuente:

| Parte | Su sección | Lo que esa sección cita (y la clase puede citar) |
|---|---|---|
| `consola-*` (11) | Y.1–Y.11 | el caso de estudio de las secciones 37.10 y 37.11 (`cap37`, impreso 38) y la clase de la sección N.11 (`apN`); sin banco, como la N.11 |
| `brymen` | V.9 | la sección 53.7 (`cap53`, impreso 55), la especificación del apéndice L (`apL`, L.5) y sus medidas del apéndice M (`apM`) |
| `fnirsi` | V.10 | los capítulos 20 y 21 impresos (`cap21`, `cap22`) y el apéndice M (`apM`) |
| `apK` | R.8 | el apéndice K (`apK`) y lo que la sección cite |
| `apL` | V.11 | el apéndice L (`apL`) y lo que la sección cite |

Lo que la app tiene de una consola o de un instrumento y el libro no (las lecciones `lecciones11/consola-*`, las de los
instrumentos) no es fuente de números de la clase: se enlaza con `reaparece: leccion:…`, y el compilador no se amplía
para citarlo. El GameCube, la Saturn, la Game Boy Color y la Master System no salen hoy en el libro generado: hasta que
el apéndice Y esté escrito y generado en la app, sus clases no tienen de dónde sacar números.
