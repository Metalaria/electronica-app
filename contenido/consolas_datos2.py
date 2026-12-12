"""Hand-made data of the four newer machines of «Consolas»: Master System II, Mega Drive, Game Boy and Game Boy
Color (photo hotspots, bus group names, sources and licences, revision table, comparison tables).

Photo boxes are pixels of the photo as the app ships it (consolas/<maquina>/foto-<id>.jpg, resized by
consolas_fotos.foto to the width given in consolas.MAQUINAS). They were placed on coordinate grids drawn over the
photos; 'marca' = marking or silkscreen legible in the photo, 'posicion' = identified by position (board map,
PCB footprint position, schematic).
"""

GRUPOS2 = {
    'sms': {
        'z80_address': 'Direcciones del Z80 (A0–A15)',
        'z80_data': 'Datos del Z80 (D0–D7)',
        'z80_control': 'Control del Z80 (MREQ, IOREQ, RD, WR, INT, NMI…)',
        'vram_bus': 'Bus de VRAM (AD0–AD15 multiplexado, CE, OE, WE0/WE1)',
        'chip_selects': 'Selecciones (CE0–CE4, CSRAM, EXM1/EXM2, KBSEL, KILLGA)',
        'clocks': 'Relojes (53 MHz, 10,7 MHz, 3,58 MHz, subportadora)',
        'controllers': 'Mandos',
        'video_audio': 'Vídeo y audio (RGB, sincronismo, CXA1145, RF)',
        'power': 'Alimentación',
    },
    'megadrive': {
        'm68k_address': 'Direcciones del 68000 (VA1–VA23)',
        'm68k_data': 'Datos del 68000 (VD0–VD15)',
        'm68k_control': 'Control del 68000 (AS, UDS/LDS, R/W, DTACK, IPL)',
        'bus_arbitration': 'Arbitraje de bus (BR, BG, BGACK, ZBR, ZBAK)',
        'z80_address': 'Direcciones del Z80 (ZA0–ZA15)',
        'z80_data': 'Datos del Z80 (ZD0–ZD7)',
        'z80_control': 'Control del Z80',
        'vram': 'VRAM de doble puerto (A0–A7, SD0–SD7, RAS, CAS, SC, SE)',
        'chip_selects_memory': 'Selecciones y memoria (CE0, ROM, CAS0, RAS0…)',
        'clocks': 'Relojes (MCLK, VCLK, ZCLK, EDCLK)',
        'video_sync': 'Sincronismo de vídeo',
        'controller_ports': 'Puertos de mando (PA, PB, PC)',
        'audio': 'Audio',
        'reset': 'Reset',
        'power': 'Alimentación',
    },
    'gb': {
        'cpu_address': 'Direcciones (A0–A15)',
        'cpu_data': 'Datos (D0–D7)',
        'cpu_control': 'Control (RD, WR, CS, RES)',
        'vram_bus': 'Bus de VRAM (MA0–MA12, MD0–MD7, MCS, MRD, MWR)',
        'clocks': 'Relojes (CK1/CK2, PHI)',
        'lcd': 'Pantalla (LD0/LD1, CP, CPL, ST, S, FR)',
        'joypad': 'Botones (P10–P15)',
        'serial_link': 'Puerto serie (SCK, SIN, SOUT)',
        'audio': 'Audio (SO1, SO2, VIN, amplificador)',
        'power': 'Alimentación',
    },
    'gbc': {
        'cpu_address': 'Direcciones del cartucho (A0–A15)',
        'cpu_data': 'Datos del cartucho (D0–D7)',
        'cpu_control': 'Control del cartucho (RD, WR, CS, RESET)',
        'wram_bus': 'Bus de la WRAM (MA0–MA12, RA0/RA1, MD0–MD7, CS1, MRD, MWR)',
        'clocks': 'Relojes (cristal de 8,388608 MHz, PHI)',
        'lcd': 'Pantalla en color (LD R/G/B 0–5, DCK, SPS, SPL, CLS…)',
        'joypad': 'Botones (P00–P13)',
        'serial_link': 'Puerto serie',
        'infrared': 'Puerto de infrarrojos (R0–R3)',
        'audio': 'Audio (SO1, SO2, amplificador)',
        'power': 'Alimentación',
    },
}

# ------------------------------------------------------------------ Master System II

# IC BD M4Jr. PAL (171-5922A family, «16 APR 1992»), ConsoleMods photo M4JrPALTop.jpg resized to 1600 × 1427.
SMS_M4JR = [
    {'id': 'z80', 'nombre': 'CPU Z80', 'pieza': 'Zilog Z0840004PSC · Z80 CPU · 9206', 'esquema': ['IC1'], 'bloque': 'z80',
     'cajas': [[1035, 160, 1165, 592]], 'confianza': 'marca', 'buses': ['z80_address', 'z80_data', 'z80_control', 'clocks'],
     'funcion': 'Z80A a 3,546895 MHz en PAL (el reloj CLOCK del VDP, que divide entre 3 los 10,64 MHz que le da el '
                '315-5237). Ejecuta la ROM de arranque o el cartucho; ve el VDP, el PSG y los mandos como puertos de E/S.'},
    {'id': 'bios', 'nombre': 'ROM de arranque', 'pieza': 'MPR-12808 (sin marca visible en la foto)', 'esquema': ['IC2'], 'bloque': 'bios',
     'cajas': [[1195, 205, 1335, 500]], 'confianza': 'posicion', 'buses': ['z80_address', 'z80_data', 'chip_selects'],
     'funcion': 'ROM de máscara de 1 Mbit (128 KB) con el juego integrado y su propio paginador: recibe /WR y lee los '
                'registros $FFFC–$FFFF como un cartucho. La habilita /CE0 del 315-5237 mientras el puerto $3E no la apague.'},
    {'id': 'ram', 'nombre': 'RAM de trabajo 8 KB', 'pieza': 'Sanyo LC3664RL-12 · 1C588', 'esquema': ['IC3'], 'bloque': 'ram',
     'cajas': [[1355, 205, 1480, 525]], 'confianza': 'marca', 'buses': ['z80_address', 'z80_data', 'chip_selects'],
     'funcion': '8 KB en $C000–$DFFF, espejados en $E000–$FFFF (no se decodifica A13). La selecciona /CE1 del 315-5237. En el '
                'manual es una 4168 con patilla de refresco unida a /REFSH del Z80; esta unidad lleva una SRAM equivalente.'},
    {'id': 'vdp', 'nombre': 'VDP 315-5246', 'pieza': 'SEGA 315-5246 · 9202K7', 'esquema': ['IC5'], 'bloque': 'vdp',
     'cajas': [[610, 805, 958, 955]], 'confianza': 'marca',
     'buses': ['vram_bus', 'z80_data', 'z80_control', 'chip_selects', 'clocks', 'video_audio'],
     'funcion': 'Procesador de vídeo (modo 4, 64 colores, 64 sprites) con el generador de sonido SN76489 dentro. '
                'Decodifica sus propios puertos ($7E/$7F, $BE/$BF) con A0, A6, A7 e /IOREQ, saca RGB y sincronismo, el reloj '
                'del Z80 (CLOCK) y las interrupciones /INT y /NMI. Su VRAM va por un bus AD0–AD15 multiplexado.'},
    {'id': 'io', 'nombre': 'E/S 315-5237', 'pieza': 'SEGA 315-5237 · 9209K5', 'esquema': ['IC4'], 'bloque': 'io',
     'cajas': [[980, 805, 1500, 950]], 'confianza': 'marca',
     'buses': ['chip_selects', 'z80_control', 'z80_data', 'controllers', 'clocks'],
     'funcion': 'Matriz de puertas: divide el oscilador de 53,2 MHz (10,64 MHz para el VDP y la subportadora SC), genera '
                'las selecciones /CE0–/CE4 según el puerto $3E, lee los dos mandos ($DC/$DD), lleva el reset y el registro '
                '$3F (TH/TR).'},
    {'id': 'vram1', 'nombre': 'VRAM (byte bajo)', 'pieza': 'NEC D4168C-15 · JAPAN', 'esquema': ['IC6'], 'bloque': 'vram',
     'cajas': [[250, 805, 560, 925]], 'confianza': 'marca', 'buses': ['vram_bus'],
     'funcion': 'PSRAM de 8K × 8: retiene la dirección al bajar /CE, así que puede compartir las líneas AD0–AD12 con el dato. '
                'Guarda los bytes pares de los 16 KB de VRAM (escribe con /WE0).'},
    {'id': 'vram2', 'nombre': 'VRAM (byte alto)', 'pieza': 'NEC D4168C-15 · JAPAN', 'esquema': ['IC7'], 'bloque': 'vram',
     'cajas': [[270, 1020, 578, 1142]], 'confianza': 'marca', 'buses': ['vram_bus'],
     'funcion': 'La otra mitad de la VRAM: misma dirección, datos en AD8–AD15 y escritura con /WE1.'},
    {'id': 'enc', 'nombre': 'Codificador CXA1145', 'pieza': 'SONY CXA1145P · JAPAN', 'esquema': ['IC9'], 'bloque': 'av',
     'cajas': [[628, 400, 885, 480]], 'confianza': 'marca', 'buses': ['video_audio'],
     'funcion': 'Convierte el RGB y el sincronismo del VDP en vídeo compuesto PAL con la subportadora SC del 315-5237, y '
                'pasa el audio. Sus salidas van al modulador de RF.'},
    {'id': 'osc', 'nombre': 'Oscilador 53,2 MHz', 'pieza': '53.2034 · 7020D JPN · SCC 9212', 'esquema': ['OSC1', 'FB7'],
     'bloque': 'osc', 'cajas': [[1272, 1112, 1452, 1212]], 'confianza': 'marca', 'buses': ['clocks'],
     'funcion': 'Oscilador PAL de 53,203425 MHz (12 × la subportadora de 4,43361875 MHz). El 315-5237 lo divide entre 5 (10,64 MHz '
                'al VDP) y entre 12 (subportadora).'},
    {'id': 'cart', 'nombre': 'Ranura de cartucho', 'pieza': 'CN1 (50 contactos)', 'esquema': ['CN1'], 'bloque': 'cart',
     'cajas': [[690, 615, 1392, 702]], 'confianza': 'marca', 'buses': ['z80_address', 'z80_data', 'z80_control', 'chip_selects'],
     'funcion': 'Lleva el bus completo del Z80 (A0–A15, D0–D7 y todo el control), /CE3, /KILLGA, /CSRAM, /EXM1/2 y el reloj. '
                'El SMS II no tiene ranura de tarjeta ni puerto de expansión.'},
    {'id': 'pad1', 'nombre': 'Puerto de mando 1', 'pieza': 'CN2 (DB9)', 'esquema': ['CN2'], 'bloque': 'mandos',
     'cajas': [[668, 1150, 915, 1427]], 'confianza': 'marca', 'buses': ['controllers'],
     'funcion': 'Arriba, abajo, izquierda, derecha, TL, TR y TH, con filtros EMI (EM11–EM18) y 330 Ω en TR y TH, que también '
                'pueden ser salidas.'},
    {'id': 'pad2', 'nombre': 'Puerto de mando 2', 'pieza': 'CN3 (DB9)', 'esquema': ['CN3'], 'bloque': 'mandos',
     'cajas': [[930, 1150, 1200, 1427]], 'confianza': 'marca', 'buses': ['controllers'],
     'funcion': 'Igual que el 1, con EM21–EM28.'},
    {'id': 'emi', 'nombre': 'Filtros de los mandos', 'pieza': 'EM11–EM18, EM21–EM28', 'esquema': ['EM11', 'EM21'], 'bloque': 'mandos',
     'cajas': [[618, 1060, 842, 1142], [868, 1060, 1112, 1152]], 'confianza': 'marca', 'buses': ['controllers'],
     'funcion': 'Filtros de tres terminales (condensador a masa) en cada línea de los puertos de mando.'},
    {'id': 'rf', 'nombre': 'Modulador de RF', 'pieza': 'RF MOD', 'esquema': ['RF1'], 'bloque': 'av',
     'cajas': [[305, 40, 605, 395]], 'confianza': 'marca', 'buses': ['video_audio'],
     'funcion': 'Caja abierta en la foto: modula vídeo compuesto y audio en un canal de UHF. El SMS II solo tiene salida de antena.'},
    {'id': 'reg', 'nombre': 'Regulador 7805', 'pieza': 'LM340T5 · 7805', 'esquema': ['IC8'], 'bloque': 'alim',
     'cajas': [[20, 300, 132, 520]], 'confianza': 'marca', 'buses': ['power'],
     'funcion': 'Regulador lineal de +5 V atornillado al blindaje, que hace de disipador.'},
    {'id': 'dc', 'nombre': 'Entrada de alimentación', 'pieza': 'CN4', 'esquema': ['CN4'], 'bloque': 'alim',
     'cajas': [[170, 20, 290, 125]], 'confianza': 'marca', 'buses': ['power'],
     'funcion': 'Toma de 9 V de continua. Pasa por la ferrita JV, el interruptor y el diodo D2 antes del regulador.'},
    {'id': 'pausa', 'nombre': 'Botón de pausa', 'pieza': 'PAUSE SW (SKEVAA)', 'esquema': ['SW2'], 'bloque': 'pausa',
     'cajas': [[135, 700, 235, 795]], 'confianza': 'marca', 'buses': ['z80_control'],
     'funcion': 'Lleva /NMI-IN del VDP a masa (R9 de 4,7 kΩ a +5 V). El VDP genera /NMI al Z80: la pausa salta a $0066.'},
    {'id': 'power', 'nombre': 'Interruptor de encendido', 'pieza': 'POWER SW (SPG-01N)', 'esquema': ['SW1'], 'bloque': 'alim',
     'cajas': [[100, 1130, 245, 1228]], 'confianza': 'marca', 'buses': ['power'],
     'funcion': 'Corta la entrada de continua antes del diodo y el regulador.'},
    {'id': 'ra1', 'nombre': 'Red de resistencias RA1', 'pieza': 'RA1', 'esquema': ['RA1'], 'bloque': 'io',
     'cajas': [[1290, 792, 1482, 818]], 'confianza': 'marca', 'buses': ['z80_address', 'chip_selects'],
     'funcion': 'Pull-ups de A0, A6, A7 y /CSRAM hacia +5 V junto al 315-5237.'},
]

# bare 171-5922A board (ConsoleMods scan 171-5922ATop.jpg, 1600 × 1286): the silkscreen equals the manual
SMS_5922A = [
    {'id': 'b-ic1', 'nombre': 'IC1 · Z80', 'pieza': 'serigrafía IC1', 'esquema': ['IC1'], 'bloque': 'z80',
     'cajas': [[995, 100, 1165, 570]], 'confianza': 'marca', 'buses': ['z80_address', 'z80_data'],
     'funcion': 'Huella de 40 patas del Z80.'},
    {'id': 'b-ic2', 'nombre': 'IC2 · ROM de arranque', 'pieza': 'serigrafía IC2', 'esquema': ['IC2'], 'bloque': 'bios',
     'cajas': [[1165, 100, 1300, 560]], 'confianza': 'marca', 'buses': ['z80_address', 'z80_data'], 'funcion': 'Huella de 28 patas de la ROM.'},
    {'id': 'b-ic3', 'nombre': 'IC3 · RAM', 'pieza': 'serigrafía IC3', 'esquema': ['IC3'], 'bloque': 'ram',
     'cajas': [[1330, 150, 1495, 560]], 'confianza': 'marca', 'buses': ['z80_address', 'z80_data'], 'funcion': 'Huella de 28 patas de la RAM.'},
    {'id': 'b-ic4', 'nombre': 'IC4 · 315-5237', 'pieza': 'serigrafía IC4', 'esquema': ['IC4'], 'bloque': 'io',
     'cajas': [[985, 765, 1495, 910]], 'confianza': 'marca', 'buses': ['chip_selects', 'controllers'], 'funcion': 'Huella de 48 patas.'},
    {'id': 'b-ic5', 'nombre': 'IC5 · VDP', 'pieza': 'serigrafía IC5', 'esquema': ['IC5'], 'bloque': 'vdp',
     'cajas': [[600, 765, 960, 940]], 'confianza': 'marca', 'buses': ['vram_bus', 'video_audio'], 'funcion': 'Huella de 64 patas del VDP.'},
    {'id': 'b-ic6', 'nombre': 'IC6 · VRAM', 'pieza': 'serigrafía IC6', 'esquema': ['IC6'], 'bloque': 'vram',
     'cajas': [[245, 740, 560, 885]], 'confianza': 'marca', 'buses': ['vram_bus'], 'funcion': 'Huella de 28 patas.'},
    {'id': 'b-ic7', 'nombre': 'IC7 · VRAM', 'pieza': 'serigrafía IC7', 'esquema': ['IC7'], 'bloque': 'vram',
     'cajas': [[270, 1000, 585, 1125]], 'confianza': 'marca', 'buses': ['vram_bus'], 'funcion': 'Huella de 28 patas.'},
    {'id': 'b-ic9', 'nombre': 'IC9 · CXA1145', 'pieza': 'serigrafía IC9', 'esquema': ['IC9'], 'bloque': 'av',
     'cajas': [[620, 300, 885, 405]], 'confianza': 'marca', 'buses': ['video_audio'], 'funcion': 'Huella de 24 patas del codificador.'},
    {'id': 'b-cn1', 'nombre': 'CN1 · cartucho', 'pieza': 'serigrafía CN1', 'esquema': ['CN1'], 'bloque': 'cart',
     'cajas': [[680, 560, 1392, 645]], 'confianza': 'marca', 'buses': ['z80_address', 'z80_data', 'z80_control'], 'funcion': 'Las 50 vías de la ranura.'},
    {'id': 'b-osc', 'nombre': 'OSC · oscilador', 'pieza': 'serigrafía OSC', 'esquema': ['OSC1'], 'bloque': 'osc',
     'cajas': [[1285, 1060, 1465, 1175]], 'confianza': 'marca', 'buses': ['clocks'], 'funcion': 'Huella del oscilador de 14 patas.'},
    {'id': 'b-cn2', 'nombre': 'CN2 · mando 1', 'pieza': 'serigrafía CN2', 'esquema': ['CN2'], 'bloque': 'mandos',
     'cajas': [[728, 1112, 862, 1172]], 'confianza': 'marca', 'buses': ['controllers'], 'funcion': 'DB9 del mando 1.'},
    {'id': 'b-cn3', 'nombre': 'CN3 · mando 2', 'pieza': 'serigrafía CN3', 'esquema': ['CN3'], 'bloque': 'mandos',
     'cajas': [[995, 1112, 1125, 1172]], 'confianza': 'marca', 'buses': ['controllers'], 'funcion': 'DB9 del mando 2.'},
    {'id': 'b-rf', 'nombre': 'RF MOD', 'pieza': 'serigrafía RF. MOD', 'esquema': ['RF1'], 'bloque': 'av',
     'cajas': [[315, 100, 612, 365]], 'confianza': 'marca', 'buses': ['video_audio'], 'funcion': 'Hueco del modulador.'},
    {'id': 'b-pausa', 'nombre': 'PAUSE · pulsador', 'pieza': 'serigrafía PAUSE', 'esquema': ['SW2'], 'bloque': 'pausa',
     'cajas': [[105, 665, 245, 775]], 'confianza': 'marca', 'buses': ['z80_control'], 'funcion': 'Pulsador de pausa.'},
    {'id': 'b-power', 'nombre': 'POWER SW', 'pieza': 'serigrafía POWER.SW', 'esquema': ['SW1'], 'bloque': 'alim',
     'cajas': [[100, 1098, 240, 1195]], 'confianza': 'marca', 'buses': ['power'], 'funcion': 'Interruptor de encendido.'},
]

# ------------------------------------------------------------------ Mega Drive (PAL VA6.8, 1600 × 1208; US VA6, 1600 × 1206)

MD_PAL = [
    # Main photo: ConsoleMods «Model1VA6.8.jpg» resized to 1600 × 1208. Boxes measured on the photo; the PCB footprints
    # (VA6.8_ajuste.json) were used to check which chip is which.
    {'id': 'm68k', 'nombre': 'CPU 68000', 'pieza': 'Motorola MC68000P8 (IC1)', 'esquema': ['U1'], 'bloque': 'm68k',
     'cajas': [[805, 160, 1240, 290]], 'confianza': 'marca', 'buses': ['m68k_address', 'm68k_data', 'm68k_control', 'bus_arbitration'],
     'funcion': '68000 a MCLK ÷ 7 = 7,60 MHz en esta placa PAL (7,67 MHz en NTSC). Bus de 23 bits de dirección (VA1–VA23 con '
                '/UDS y /LDS) y 16 de datos. Recibe VINT (nivel 6) y HINT (nivel 4) del VDP por /IPL1 y /IPL2.'},
    {'id': 'vdp', 'nombre': 'VDP 315-5313A', 'pieza': 'SEGA 315-5313A-01 · FC1001 · 9306 EBAC (IC8)', 'esquema': ['U8'], 'bloque': 'vdp',
     'cajas': [[598, 428, 776, 602]], 'confianza': 'marca',
     'buses': ['vram', 'm68k_address', 'm68k_data', 'bus_arbitration', 'clocks', 'video_sync'],
     'funcion': 'Procesador de vídeo con el PSG (SN76489) dentro; la «A» es la revisión de las placas de 1993. Recibe MCLK, saca '
                'el reloj del Z80 (÷ 15), gobierna la VRAM de doble puerto y hace DMA desde el bus del 68000 pidiéndolo con /BR. '
                'Su patilla /PAL, unida al puente JP3, elige 313 líneas a 50 Hz.'},
    {'id': 'io', 'nombre': 'E/S y árbitro 315-5433', 'pieza': 'SEGA 315-5433 · 9308 K721 (IC4; serigrafía «315-5402:VA5 / 315-5433:VA6»)',
     'esquema': ['U4'], 'bloque': 'io', 'cajas': [[984, 430, 1173, 608]], 'confianza': 'marca',
     'buses': ['bus_arbitration', 'chip_selects_memory', 'controller_ports', 'clocks', 'z80_address'],
     'funcion': 'Decodifica el mapa del 68000, arbitra el bus entre 68000, Z80 y VDP, guarda el registro de banco del Z80, '
                'lee los mandos y divide MCLK entre 7 para el 68000 (VCLK). Lee los puentes de región (/JAP, /NTSC) para el '
                'registro de versión. El 315-5433 añade TMSS; en el esquema de stonedDiscord es el 315-5402 de la VA5 (U4).'},
    {'id': 'z80', 'nombre': 'CPU de sonido Z80', 'pieza': 'Zilog Z0840004PSC · Z80 CPU · 9247 (IC6)', 'esquema': ['U6'], 'bloque': 'z80',
     'cajas': [[574, 754, 882, 872]], 'confianza': 'marca', 'buses': ['z80_address', 'z80_data', 'z80_control'],
     'funcion': 'Z80 a MCLK ÷ 15 = 3,55 MHz en PAL (3,58 MHz en NTSC). Programa el YM2612 y el PSG; también puede leer el '
                'espacio del 68000 por la ventana $8000–$FFFF. En modo Master System es la CPU principal.'},
    {'id': 'zram', 'nombre': 'RAM del Z80 (8 KB)', 'pieza': 'Sony CXK5864 (IC7)', 'esquema': ['U7'], 'bloque': 'zram',
     'cajas': [[440, 880, 672, 996]], 'confianza': 'marca', 'buses': ['z80_address', 'z80_data'],
     'funcion': '8 KB en $0000–$1FFF del Z80 ($A00000 para el 68000 cuando tiene el bus del Z80).'},
    {'id': 'ym', 'nombre': 'Sintetizador YM2612', 'pieza': 'YAMAHA JAPAN · YM2612 (IC11)', 'esquema': ['U11'], 'bloque': 'ym',
     'cajas': [[238, 548, 436, 640]], 'confianza': 'marca', 'buses': ['z80_address', 'z80_data', 'audio'],
     'funcion': 'OPN2: seis canales FM (el sexto puede reproducir PCM). Reloj VCLK (MCLK ÷ 7) dividido dentro. '
                'Está en $4000–$4003 del Z80.'},
    {'id': 'wram-h', 'nombre': 'RAM del 68000 (byte alto)', 'pieza': 'Toshiba TC51832ASPL-10', 'esquema': ['U2'],
     'bloque': 'wram', 'cajas': [[1048, 688, 1292, 764]], 'confianza': 'marca', 'buses': ['m68k_address', 'm68k_data'],
     'funcion': 'PSRAM de 32K × 8: los bytes pares de los 64 KB de RAM de trabajo ($FF0000). El VDP genera /RAS0, /CAS0 y el '
                'refresco. No es VRAM: la VRAM son los dos chips verticales junto al cartucho.'},
    {'id': 'wram-l', 'nombre': 'RAM del 68000 (byte bajo)', 'pieza': 'Toshiba TC51832ASPL-10', 'esquema': ['U3'],
     'bloque': 'wram', 'cajas': [[1058, 812, 1284, 886]], 'confianza': 'marca', 'buses': ['m68k_address', 'm68k_data'],
     'funcion': 'Los bytes impares de la RAM de trabajo.'},
    {'id': 'vram', 'nombre': 'VRAM de doble puerto', 'pieza': '2 × DRAM ZIP de 64K × 4 (marca no legible)', 'esquema': ['U9', 'U10'],
     'bloque': 'vram', 'cajas': [[536, 246, 608, 430]], 'confianza': 'posicion', 'buses': ['vram'],
     'funcion': '64 KB de VRAM. El VDP escribe por el puerto aleatorio (A0–A7 multiplexado, RAS/CAS) y lee líneas enteras '
                'de tiles por el puerto serie (SD0–SD7, SC). Posición confirmada con las huellas de la PCB de stonedDiscord.'},
    {'id': 'osc', 'nombre': 'Oscilador maestro', 'pieza': 'OSC1 · 53.2034 MHz', 'esquema': ['OSC1'], 'bloque': 'osc',
     'cajas': [[742, 642, 864, 726]], 'confianza': 'marca', 'buses': ['clocks'],
     'funcion': 'MCLK de 53,203424 MHz: 12 × la subportadora PAL (4,43361875 MHz). Las placas NTSC llevan 53,693175 MHz.'},
    {'id': 'enc', 'nombre': 'Codificador de vídeo MB3514', 'pieza': 'Fujitsu MB3514, de montaje superficial (IC13)', 'esquema': ['U13'],
     'bloque': 'av', 'cajas': [[370, 326, 440, 430]], 'confianza': 'posicion', 'buses': ['video_sync'],
     'funcion': 'RGB analógico del VDP a vídeo compuesto PAL. La VA6.8 cambia el Sony CXA1145P (DIP) del esquema por este '
                'MB3514 (ConsoleMods, «Motherboard Differences»); la marca no se lee en la foto.'},
    {'id': 'audio', 'nombre': 'Mezclador de audio', 'pieza': 'CXA1034P (IC12) y LM358 (IC14)', 'esquema': ['U12', 'U14'], 'bloque': 'av',
     'cajas': [[236, 842, 358, 894], [300, 448, 370, 504]], 'confianza': 'posicion', 'buses': ['audio'],
     'funcion': 'Suman el FM del YM2612, el PSG del VDP y el audio del cartucho y la expansión; amplifican la salida de auriculares.'},
    {'id': 'cart', 'nombre': 'Ranura de cartucho', 'pieza': 'serigrafía A32/B32', 'esquema': ['J3'], 'bloque': 'cart',
     'cajas': [[636, 290, 1180, 386]], 'confianza': 'marca', 'buses': ['m68k_address', 'm68k_data', 'm68k_control', 'chip_selects_memory'],
     'funcion': '2 × 32 contactos: bus del 68000 (VA1–VA23, VD0–VD15), /CE0, /AS, /DTACK, /CAS0, /M3 (modo Master System) y /CART.'},
    {'id': 'exp', 'nombre': 'Puerto de expansión', 'pieza': 'conector del Mega CD (borde rojo)', 'esquema': ['J2'], 'bloque': 'exp',
     'cajas': [[1365, 258, 1492, 676]], 'confianza': 'posicion', 'buses': ['m68k_address', 'm68k_data', 'bus_arbitration'],
     'funcion': 'Bus del 68000 completo para el Mega CD ($400000–$7FFFFF), con audio de vuelta.'},
    {'id': 'ext', 'nombre': 'Puerto EXT (sin montar)', 'pieza': 'CN4: solo los taladros', 'esquema': ['J4'], 'bloque': 'mandos',
     'cajas': [[560, 95, 700, 150]], 'confianza': 'marca', 'buses': ['controller_ports'],
     'funcion': 'Tercer puerto de E/S (puerto C). Las placas posteriores ya no montan el conector.'},
    {'id': 'pad1', 'nombre': 'Mando 1', 'pieza': 'DE-9', 'esquema': ['J5'], 'bloque': 'mandos',
     'cajas': [[968, 1000, 1158, 1205]], 'confianza': 'posicion', 'buses': ['controller_ports'], 'funcion': 'Puerto A.'},
    {'id': 'pad2', 'nombre': 'Mando 2', 'pieza': 'DE-9', 'esquema': ['J6'], 'bloque': 'mandos',
     'cajas': [[1208, 1000, 1390, 1205]], 'confianza': 'posicion', 'buses': ['controller_ports'], 'funcion': 'Puerto B.'},
    {'id': 'emi', 'nombre': 'Filtros de los mandos', 'pieza': 'EM… (fila sobre los DE-9)', 'esquema': ['EM21', 'EM22', 'EM23'], 'bloque': 'mandos',
     'cajas': [[965, 930, 1425, 1000]], 'confianza': 'marca', 'buses': ['controller_ports'],
     'funcion': 'Filtros de cada línea de los puertos.'},
    {'id': 'av', 'nombre': 'Conector A/V', 'pieza': 'DIN de 8 vías', 'esquema': ['J1'], 'bloque': 'av',
     'cajas': [[222, 14, 342, 146]], 'confianza': 'posicion', 'buses': ['video_sync', 'audio'],
     'funcion': 'Vídeo compuesto, RGB con sincronismo y audio mono.'},
    {'id': 'rf', 'nombre': 'Modulador de RF', 'pieza': 'MDMT4003IR · 200-5086-01', 'esquema': ['RF1'], 'bloque': 'av',
     'cajas': [[336, 50, 508, 248]], 'confianza': 'marca', 'buses': ['video_sync'],
     'funcion': 'Modula el vídeo compuesto PAL y el audio en una señal de antena. En el esquema es RF1.'},
    {'id': 'reg', 'nombre': 'Reguladores 7805', 'pieza': 'U15, U17 con disipador', 'esquema': ['U15', 'U17'], 'bloque': 'alim',
     'cajas': [[218, 170, 274, 270], [192, 325, 252, 430]], 'confianza': 'posicion', 'buses': ['power'],
     'funcion': 'Dos reguladores lineales de +5 V sobre el blindaje.'},
    {'id': 'sw1', 'nombre': 'Interruptor de encendido', 'pieza': 'SW1', 'esquema': ['SW1'], 'bloque': 'alim',
     'cajas': [[280, 786, 364, 840]], 'confianza': 'marca', 'buses': ['power'], 'funcion': 'Interruptor deslizante.'},
    {'id': 'sw2', 'nombre': 'Botón de reset', 'pieza': 'SW2', 'esquema': ['SW2'], 'bloque': 'm68k',
     'cajas': [[266, 982, 342, 1050]], 'confianza': 'marca', 'buses': ['reset'], 'funcion': 'Reset del sistema.'},
    {'id': 'mod', 'nombre': 'Cables añadidos (modificación)', 'pieza': 'cables rojo, azul, blanco y marrón: no son de fábrica',
     'esquema': ['JP1', 'JP2', 'JP3', 'JP4'], 'bloque': 'io',
     'cajas': [[1310, 680, 1410, 770], [1180, 455, 1250, 505], [890, 860, 945, 905]], 'confianza': 'posicion', 'buses': [],
     'funcion': 'Una modificación posterior, no una característica de la placa: hay cables soldados a los puentes de región '
                'JP1–JP4 (JAP/ENG/PAL/NTSC, que llegan a /JAP y /NTSC del 315-5433 y a /PAL del VDP), a los puntos JP5–JP7 '
                '(/RAS0, /NOE y /EOE de la RAM) y al conector CN9. Lo habitual es un conmutador de región y 50/60 Hz.'},
]

MD_VA6 = [
    {'id': 'u-m68k', 'nombre': 'CPU 68000', 'pieza': 'Motorola MC68000P8 · 2G91E · QE25942', 'esquema': ['U1'], 'bloque': 'm68k',
     'cajas': [[882, 178, 1318, 302]], 'confianza': 'marca', 'buses': ['m68k_address', 'm68k_data', 'm68k_control', 'bus_arbitration'],
     'funcion': '68000 a MCLK ÷ 7 = 7,67 MHz (NTSC). Bus de 23 bits de dirección (VA1–VA23 con /UDS y /LDS) y 16 de datos. '
                'Recibe VINT (nivel 6) y HINT (nivel 4) del VDP por /IPL1 y /IPL2.'},
    {'id': 'u-vdp', 'nombre': 'VDP 315-5313', 'pieza': 'SEGA 315-5313 · 7101 · 9141', 'esquema': ['U8'], 'bloque': 'vdp',
     'cajas': [[683, 483, 858, 668]], 'confianza': 'marca',
     'buses': ['vram', 'm68k_address', 'm68k_data', 'bus_arbitration', 'clocks', 'video_sync'],
     'funcion': 'Procesador de vídeo con el PSG (SN76489) dentro. Recibe MCLK, saca el reloj del Z80 (÷ 15), gobierna la VRAM '
                'de doble puerto y hace DMA desde el bus del 68000 pidiéndolo con /BR.'},
    {'id': 'u-io', 'nombre': 'E/S y árbitro 315-5433', 'pieza': 'serigrafía «315-5402:VA5 / 315-5433:VA6» (la marca del chip no se lee)', 'esquema': ['U4'],
     'bloque': 'io', 'cajas': [[1048, 483, 1238, 668]], 'confianza': 'marca',
     'buses': ['bus_arbitration', 'chip_selects_memory', 'controller_ports', 'clocks', 'z80_address'],
     'funcion': 'Decodifica el mapa del 68000, arbitra el bus entre 68000, Z80 y VDP, guarda el registro de banco del Z80, '
                'lee los mandos y divide MCLK entre 7 para el 68000 (VCLK). El 315-5433 de la VA6 añade TMSS. En el esquema '
                'de stonedDiscord es el 315-5402 de la VA5 (U4).'},
    {'id': 'u-z80', 'nombre': 'CPU de sonido Z80', 'pieza': 'Zilog Z0840004PSC · Z80 CPU · 9143', 'esquema': ['U6'], 'bloque': 'z80',
     'cajas': [[677, 805, 958, 897]], 'confianza': 'marca', 'buses': ['z80_address', 'z80_data', 'z80_control'],
     'funcion': 'Z80 a MCLK ÷ 15 = 3,58 MHz. Programa el YM2612 y el PSG; también puede leer el espacio del 68000 por la '
                'ventana $8000–$FFFF. En modo Master System es la CPU principal.'},
    {'id': 'u-zram', 'nombre': 'RAM del Z80 (8 KB)', 'pieza': 'Samsung KM6264BL-10 · 146Y KOREA', 'esquema': ['U7'], 'bloque': 'zram',
     'cajas': [[568, 918, 768, 1002]], 'confianza': 'marca', 'buses': ['z80_address', 'z80_data'],
     'funcion': '8 KB en $0000–$1FFF del Z80 ($A00000 para el 68000 cuando tiene el bus del Z80).'},
    {'id': 'u-ym', 'nombre': 'Sintetizador YM2612', 'pieza': 'YAMAHA JAPAN · YM2612 · 9141 IAJ8', 'esquema': ['U11'], 'bloque': 'ym',
     'cajas': [[362, 612, 536, 698]], 'confianza': 'marca', 'buses': ['z80_address', 'z80_data', 'audio'],
     'funcion': 'OPN2: seis canales FM (el sexto puede reproducir PCM). Reloj VCLK (MCLK ÷ 7) dividido dentro: '
                'muestras a ≈ 53 kHz. Está en $4000–$4003 del Z80.'},
    {'id': 'u-wram-h', 'nombre': 'RAM del 68000 (byte alto)', 'pieza': 'Hitachi HM65256BLSP-10 · JAPAN 9142', 'esquema': ['U2'],
     'bloque': 'wram', 'cajas': [[1132, 760, 1328, 802]], 'confianza': 'marca', 'buses': ['m68k_address', 'm68k_data'],
     'funcion': 'PSRAM de 32K × 8: los bytes pares de los 64 KB de RAM de trabajo ($FF0000). El VDP genera el refresco.'},
    {'id': 'u-wram-l', 'nombre': 'RAM del 68000 (byte bajo)', 'pieza': 'Hitachi HM65256BLSP-10', 'esquema': ['U3'],
     'bloque': 'wram', 'cajas': [[1103, 872, 1302, 920]], 'confianza': 'marca', 'buses': ['m68k_address', 'm68k_data'],
     'funcion': 'Los bytes impares de la RAM de trabajo.'},
    {'id': 'u-vram', 'nombre': 'VRAM de doble puerto', 'pieza': '2 × DRAM de 64K × 4 (marca no legible)', 'esquema': ['U9', 'U10'],
     'bloque': 'vram', 'cajas': [[596, 296, 672, 474]], 'confianza': 'posicion', 'buses': ['vram'],
     'funcion': '64 KB de VRAM. El VDP escribe por el puerto aleatorio (A0–A7 multiplexado, RAS/CAS) y lee líneas enteras '
                'de tiles por el puerto serie (SD0–SD7, SC). Posición confirmada con las huellas de la PCB de stonedDiscord.'},
    {'id': 'u-osc', 'nombre': 'Oscilador maestro', 'pieza': 'TXC-2A0SC · 53.693MHz', 'esquema': ['OSC1'], 'bloque': 'osc',
     'cajas': [[828, 700, 935, 768]], 'confianza': 'marca', 'buses': ['clocks'],
     'funcion': 'MCLK de 53,693175 MHz (15 × la subportadora NTSC). La PAL usa 53,203424 MHz.'},
    {'id': 'u-enc', 'nombre': 'Codificador CXA1145', 'pieza': 'SONY CXA1145P', 'esquema': ['U13'], 'bloque': 'av',
     'cajas': [[452, 360, 524, 528]], 'confianza': 'marca', 'buses': ['video_sync'],
     'funcion': 'RGB analógico del VDP a vídeo compuesto y RGB con sincronismo para el conector A/V.'},
    {'id': 'u-audio', 'nombre': 'Mezclador de audio', 'pieza': 'CXA1034P (U12) y LM358 (U14)', 'esquema': ['U12', 'U14'], 'bloque': 'av',
     'cajas': [[392, 885, 502, 940], [410, 538, 470, 588]], 'confianza': 'posicion', 'buses': ['audio'],
     'funcion': 'Suman el FM del YM2612, el PSG del VDP y el audio del cartucho y la expansión; amplifican la salida de auriculares.'},
    {'id': 'u-cart', 'nombre': 'Ranura de cartucho', 'pieza': 'serigrafía A32/B32', 'esquema': ['J3'], 'bloque': 'cart',
     'cajas': [[710, 362, 1258, 420]], 'confianza': 'marca', 'buses': ['m68k_address', 'm68k_data', 'm68k_control', 'chip_selects_memory'],
     'funcion': '2 × 32 contactos: bus del 68000 (VA1–VA23, VD0–VD15), /CE0, /AS, /DTACK, /CAS0, /M3 (modo Master System) y /CART.'},
    {'id': 'u-exp', 'nombre': 'Puerto de expansión', 'pieza': 'conector del Mega CD (borde rojo)', 'esquema': ['J2'], 'bloque': 'exp',
     'cajas': [[1450, 268, 1542, 700]], 'confianza': 'posicion', 'buses': ['m68k_address', 'm68k_data', 'bus_arbitration'],
     'funcion': 'Bus del 68000 completo para el Mega CD ($400000–$7FFFFF), con audio de vuelta.'},
    {'id': 'u-ext', 'nombre': 'Puerto EXT', 'pieza': 'CN4 (DE-9)', 'esquema': ['J4'], 'bloque': 'mandos',
     'cajas': [[580, 75, 748, 162]], 'confianza': 'marca', 'buses': ['controller_ports'],
     'funcion': 'Tercer puerto de E/S (puerto C), pensado para módem.'},
    {'id': 'u-pad1', 'nombre': 'Mando 1', 'pieza': 'DE-9', 'esquema': ['J5'], 'bloque': 'mandos',
     'cajas': [[1030, 1003, 1202, 1150]], 'confianza': 'posicion', 'buses': ['controller_ports'], 'funcion': 'Puerto A.'},
    {'id': 'u-pad2', 'nombre': 'Mando 2', 'pieza': 'DE-9', 'esquema': ['J6'], 'bloque': 'mandos',
     'cajas': [[1202, 1003, 1382, 1150]], 'confianza': 'posicion', 'buses': ['controller_ports'], 'funcion': 'Puerto B.'},
    {'id': 'u-emi', 'nombre': 'Filtros de los mandos', 'pieza': 'EM21–EM28 …', 'esquema': ['EM21', 'EM22', 'EM23'], 'bloque': 'mandos',
     'cajas': [[1020, 945, 1432, 998]], 'confianza': 'marca', 'buses': ['controller_ports'],
     'funcion': 'Condensadores de 100 pF de cada línea de los puertos.'},
    {'id': 'u-av', 'nombre': 'Conector A/V', 'pieza': 'DIN de 8 vías', 'esquema': ['J1'], 'bloque': 'av',
     'cajas': [[268, 38, 402, 168]], 'confianza': 'posicion', 'buses': ['video_sync', 'audio'],
     'funcion': 'Vídeo compuesto, RGB con sincronismo y audio mono.'},
    {'id': 'u-rf', 'nombre': 'Modulador de RF', 'pieza': 'MDMT2A013A · 200-5155-01', 'esquema': ['RF1'], 'bloque': 'av',
     'cajas': [[395, 82, 578, 288]], 'confianza': 'marca', 'buses': ['video_sync'],
     'funcion': 'Modula el vídeo compuesto y el audio en una señal de antena (canal 3 o 4 en NTSC). En el esquema es RF1.'},
    {'id': 'u-reg', 'nombre': 'Reguladores 7805', 'pieza': 'U15, U17', 'esquema': ['U15', 'U17'], 'bloque': 'alim',
     'cajas': [[300, 262, 348, 332], [300, 422, 348, 492]], 'confianza': 'posicion', 'buses': ['power'],
     'funcion': 'Dos reguladores lineales de +5 V sobre el blindaje.'},
    {'id': 'u-sw1', 'nombre': 'Interruptor de encendido', 'pieza': 'SW1', 'esquema': ['SW1'], 'bloque': 'alim',
     'cajas': [[412, 838, 490, 882]], 'confianza': 'posicion', 'buses': ['power'], 'funcion': 'Interruptor deslizante.'},
    {'id': 'u-sw2', 'nombre': 'Botón de reset', 'pieza': 'SW2', 'esquema': ['SW2'], 'bloque': 'm68k',
     'cajas': [[425, 998, 482, 1048]], 'confianza': 'posicion', 'buses': ['reset'], 'funcion': 'Reset del sistema.'},
]

# ------------------------------------------------------------------ Game Boy

# gbhwdb «gekkio-3»: DMG-CPU-05 mainboard, front (984 × 1030)
GB_05 = [
    {'id': 'soc', 'nombre': 'SoC DMG-CPU B', 'pieza': 'DMG-CPU B · ©1989 Nintendo · JAPAN 9042 W', 'esquema': ['U1'], 'bloque': 'soc',
     'cajas': [[345, 212, 560, 398]], 'confianza': 'marca',
     'buses': ['cpu_address', 'cpu_data', 'cpu_control', 'vram_bus', 'lcd', 'joypad', 'serial_link', 'audio', 'clocks'],
     'funcion': 'Todo en un chip: núcleo SM83 (parecido al Z80), PPU, APU de 4 canales, temporizador, puerto serie, 127 bytes '
                'de HRAM, la OAM y la ROM de arranque de 256 bytes. Tiene dos buses externos: el del cartucho y la WRAM, y '
                'el de la VRAM.'},
    {'id': 'vram', 'nombre': 'VRAM 8 KB', 'pieza': 'LH5264TN-TL · LSI LOGIC JAPAN · D043 34 C', 'esquema': ['U2'], 'bloque': 'vram',
     'cajas': [[602, 168, 748, 362]], 'confianza': 'marca', 'buses': ['vram_bus'],
     'funcion': 'RAM de vídeo en el bus MA0–MA12/MD0–MD7, propio de la PPU: tiles y mapas de fondo ($8000–$9FFF).'},
    {'id': 'wram', 'nombre': 'WRAM 8 KB', 'pieza': 'LH5264TN-TL · LSI LOGIC JAPAN · D043 34 C', 'esquema': ['U3'], 'bloque': 'wram',
     'cajas': [[588, 428, 782, 562]], 'confianza': 'marca', 'buses': ['cpu_address', 'cpu_data', 'cpu_control'],
     'funcion': 'RAM de trabajo en el bus del cartucho ($C000–$DFFF): /CS del SoC y CE2 = A14 la separan de la RAM del cartucho.'},
    {'id': 'xtal', 'nombre': 'Cristal 4,194304 MHz', 'pieza': 'D419K0 · serigrafía 4.194304MHz', 'esquema': ['X1'], 'bloque': 'osc',
     'cajas': [[252, 350, 302, 452]], 'confianza': 'marca', 'buses': ['clocks'],
     'funcion': '2²² Hz entre CK1 y CK2. Un ciclo de máquina son 4 periodos: 1,048576 MHz, la señal PHI del cartucho.'},
    {'id': 'amp', 'nombre': 'Amplificador de audio', 'pieza': 'serigrafía DMG-AMP · IR3R40', 'esquema': ['U4'], 'bloque': 'audio',
     'cajas': [[795, 372, 882, 492]], 'confianza': 'marca', 'buses': ['audio'],
     'funcion': 'Amplifica SO1/SO2 para el altavoz y los auriculares, tras el potenciómetro de volumen.'},
    {'id': 'link', 'nombre': 'Puerto de enlace', 'pieza': 'P2', 'esquema': ['P2'], 'bloque': 'link',
     'cajas': [[28, 198, 182, 356]], 'confianza': 'posicion', 'buses': ['serial_link'],
     'funcion': 'SCK, SIN, SOUT y P14 con 220 Ω en serie (R1–R4) y diodos de protección DA1–DA4.'},
    {'id': 'vol', 'nombre': 'Volumen', 'pieza': 'RV1 (10 k × 2)', 'esquema': ['RV1'], 'bloque': 'audio',
     'cajas': [[28, 415, 205, 585]], 'confianza': 'marca', 'buses': ['audio'], 'funcion': 'Potenciómetro doble de volumen.'},
    {'id': 'da', 'nombre': 'Diodos de protección', 'pieza': 'DA1–DA4 · 4-DA216', 'esquema': ['DA1', 'DA2', 'DA3', 'DA4'], 'bloque': 'link',
     'cajas': [[180, 92, 308, 182]], 'confianza': 'marca', 'buses': ['serial_link'],
     'funcion': 'Parejas de diodos que recortan las descargas en las líneas del puerto de enlace.'},
    {'id': 'rlink', 'nombre': 'Resistencias del enlace', 'pieza': '220 Ω (R1–R3)', 'esquema': ['R1', 'R2', 'R3'], 'bloque': 'link',
     'cajas': [[198, 232, 302, 322]], 'confianza': 'marca', 'buses': ['serial_link'], 'funcion': 'Limitan la corriente del puerto serie.'},
    {'id': 'sw', 'nombre': 'Interruptor de encendido', 'pieza': 'serigrafía MAIN SW', 'esquema': ['SW1'], 'bloque': 'alim',
     'cajas': [[715, 40, 895, 145]], 'confianza': 'marca', 'buses': ['power'], 'funcion': 'Conmutador doble de la alimentación.'},
    {'id': 'dc', 'nombre': 'Toma de alimentación', 'pieza': 'DC', 'esquema': ['DC1'], 'bloque': 'alim',
     'cajas': [[805, 198, 952, 315]], 'confianza': 'posicion', 'buses': ['power'], 'funcion': 'Entrada de 6 V externa: desconecta las pilas.'},
    {'id': 'cart', 'nombre': 'Ranura de cartucho', 'pieza': 'P1 (32 contactos, bajo la carcasa negra)', 'esquema': ['P1'], 'bloque': 'cart',
     'cajas': [[95, 560, 912, 812]], 'confianza': 'posicion', 'buses': ['cpu_address', 'cpu_data', 'cpu_control', 'clocks', 'audio'],
     'funcion': 'A0–A15, D0–D7, /RD, /WR, /CS, /RES, PHI y VIN (audio del cartucho).'},
    {'id': 'c1', 'nombre': 'Condensador de alimentación', 'pieza': 'C1 · 100 µ / 10 V', 'esquema': ['C1'], 'bloque': 'alim',
     'cajas': [[85, 52, 162, 135]], 'confianza': 'marca', 'buses': ['power'], 'funcion': 'Desacoplo general de la alimentación.'},
    {'id': 'cso', 'nombre': 'Acoplo de audio', 'pieza': 'C3, C4 · 1 µ / 50 V', 'esquema': ['C3', 'C4'], 'bloque': 'audio',
     'cajas': [[328, 422, 412, 472], [328, 518, 412, 566]], 'confianza': 'marca', 'buses': ['audio'],
     'funcion': 'Desacoplan la continua de SO1 y SO2 antes del volumen.'},
]

# ArcadeTV scan of a bare DMG-CPU-06 (both faces side by side), resized to 2000 × 1000; Gekkio's traces on top
GB_SCAN = [
    {'id': 's-u1', 'nombre': 'U1 · DMG CPU (huella)', 'pieza': 'serigrafía U1 DMG CPU', 'esquema': ['U1'], 'bloque': 'soc',
     'cajas': [[288, 202, 602, 448]], 'confianza': 'marca', 'buses': ['cpu_address', 'vram_bus', 'lcd'],
     'funcion': 'Huella QFP-80 del SoC. Elige una red o un bus abajo para ver sus pistas.'},
    {'id': 's-u2', 'nombre': 'U2 · VRAM (huella)', 'pieza': 'serigrafía U2 64K S-RAM', 'esquema': ['U2'], 'bloque': 'vram',
     'cajas': [[602, 118, 812, 392]], 'confianza': 'marca', 'buses': ['vram_bus'], 'funcion': 'Huella SOP-28 de la VRAM.'},
    {'id': 's-u3', 'nombre': 'U3 · WRAM (huella)', 'pieza': 'serigrafía U3 64K S-RAM', 'esquema': ['U3'], 'bloque': 'wram',
     'cajas': [[598, 458, 848, 642]], 'confianza': 'marca', 'buses': ['cpu_address', 'cpu_data'], 'funcion': 'Huella SOP-28 de la WRAM.'},
    {'id': 's-x1', 'nombre': 'X1 · cristal', 'pieza': 'serigrafía X1 4.194304MHz', 'esquema': ['X1'], 'bloque': 'osc',
     'cajas': [[202, 362, 268, 502]], 'confianza': 'marca', 'buses': ['clocks'], 'funcion': 'Cristal de 4,194304 MHz.'},
    {'id': 's-p1', 'nombre': 'P1 · contactos del cartucho', 'pieza': 'serigrafía P1', 'esquema': ['P1'], 'bloque': 'cart',
     'cajas': [[200, 818, 862, 908]], 'confianza': 'marca', 'buses': ['cpu_address', 'cpu_data'], 'funcion': 'Las 32 vías de la ranura.'},
    {'id': 's-u4', 'nombre': 'U4 · DMG AMP', 'pieza': 'serigrafía DMG AMP', 'esquema': ['U4'], 'bloque': 'audio',
     'cajas': [[852, 398, 998, 562]], 'confianza': 'marca', 'buses': ['audio'], 'funcion': 'Huella del amplificador.'},
    {'id': 's-p2', 'nombre': 'P2 · puerto de enlace', 'pieza': 'serigrafía P2', 'esquema': ['P2'], 'bloque': 'link',
     'cajas': [[20, 198, 142, 372]], 'confianza': 'marca', 'buses': ['serial_link'], 'funcion': 'Huella del puerto de enlace.'},
]

# gbhwdb «gekkio-3»: DMG-LCD-06 board, back (1008 × 1766) and front (968 × 1496)
GB_LCD_B = [
    {'id': 'l-reg', 'nombre': 'Regulador de la pantalla', 'pieza': 'IR3E02 («009»)', 'esquema': ['LCD-U1'], 'bloque': 'lcd',
     'cajas': [[378, 518, 502, 642]], 'confianza': 'posicion', 'buses': ['lcd', 'power'],
     'funcion': 'Genera las tensiones de polarización V1–V5 de la pantalla de cristal líquido a partir de VEE.'},
    {'id': 'l-da', 'nombre': 'Diodos de los botones', 'pieza': 'DAN215 ×4 (DA1–DA4)', 'esquema': ['LCD-DA1', 'LCD-DA2', 'LCD-DA3', 'LCD-DA4'],
     'bloque': 'mandos', 'cajas': [[622, 462, 718, 708]], 'confianza': 'marca', 'buses': ['joypad'],
     'funcion': 'Aíslan las dos filas de la matriz de botones (P14 dirección, P15 acción).'},
    {'id': 'l-vr', 'nombre': 'Contraste', 'pieza': 'VR1 · 30 k', 'esquema': ['LCD-VR1'], 'bloque': 'lcd',
     'cajas': [[788, 532, 952, 702]], 'confianza': 'marca', 'buses': ['lcd'], 'funcion': 'Potenciómetro de contraste.'},
    {'id': 'l-q1', 'nombre': 'Transistor Q1', 'pieza': '2SA933', 'esquema': ['LCD-Q1'], 'bloque': 'lcd',
     'cajas': [[608, 778, 692, 846]], 'confianza': 'marca', 'buses': ['lcd'], 'funcion': 'Parte de la fuente de polarización de la pantalla.'},
    {'id': 'l-c', 'nombre': 'Condensadores de la polarización', 'pieza': 'C6–C10 · 1,0 µ × 5', 'esquema': ['LCD-C6', 'LCD-C7', 'LCD-C8', 'LCD-C9', 'LCD-C10'],
     'bloque': 'lcd', 'cajas': [[485, 848, 718, 1052]], 'confianza': 'marca', 'buses': ['lcd'], 'funcion': 'Filtran V1–V5.'},
    {'id': 'l-cable', 'nombre': 'Cable plano a la placa base', 'pieza': '21 vías (J2 de la placa base)', 'esquema': ['LCD-A1'], 'bloque': 'lcd',
     'cajas': [[288, 38, 642, 282]], 'confianza': 'posicion', 'buses': ['lcd', 'joypad', 'audio', 'power'],
     'funcion': 'LD0, LD1, CP, CPL, ST, S, FR, CPG, las seis líneas de botones, el altavoz y la alimentación.'},
    {'id': 'l-ls', 'nombre': 'Altavoz', 'pieza': '8 Ω', 'esquema': ['LCD-LS1'], 'bloque': 'audio',
     'cajas': [[45, 1375, 335, 1766]], 'confianza': 'marca', 'buses': ['audio'], 'funcion': 'Altavoz de 8 Ω.'},
    {'id': 'l-led', 'nombre': 'LED y su resistencia', 'pieza': 'R1 1 kΩ · D1 3,6 V', 'esquema': ['LCD-R1', 'LCD-D1'], 'bloque': 'alim',
     'cajas': [[718, 292, 885, 400]], 'confianza': 'marca', 'buses': ['power'],
     'funcion': 'R1 alimenta el LED de encendido; el Zener D1 de 3,6 V hace que el LED se apague con las pilas gastadas.'},
    {'id': 'l-j', 'nombre': 'Puentes de hilo', 'pieza': 'J1–J5', 'esquema': ['LCD-J1', 'LCD-J2', 'LCD-J3', 'LCD-J4', 'LCD-J5'], 'bloque': 'mandos',
     'cajas': [[578, 438, 618, 645], [728, 948, 918, 970], [422, 1335, 602, 1368]], 'confianza': 'marca', 'buses': ['joypad'],
     'funcion': 'Puentes de una sola cara que cruzan líneas de la matriz de botones.'},
]
GB_LCD_F = [
    {'id': 'f-lcd', 'nombre': 'Pantalla 160 × 144', 'pieza': 'panel SY901011', 'esquema': ['LCD-U2', 'LCD-U3'], 'bloque': 'lcd',
     'cajas': [[128, 108, 702, 618]], 'confianza': 'posicion', 'buses': ['lcd'],
     'funcion': 'Cristal líquido monocromo de 4 tonos. Sus drivers de columnas (LH5076) y de filas (LH5077) van sobre el '
                'propio panel; en el esquema de Gekkio son los conectores U2 y U3.'},
    {'id': 'f-dpad', 'nombre': 'Cruceta', 'pieza': 'contactos de la cruceta', 'esquema': ['LCD-SW1', 'LCD-SW2', 'LCD-SW3', 'LCD-SW4'],
     'bloque': 'mandos', 'cajas': [[38, 818, 302, 1088]], 'confianza': 'posicion', 'buses': ['joypad'],
     'funcion': 'Cuatro contactos de membrana: con P14 a nivel bajo se leen en P10–P13.'},
    {'id': 'f-ab', 'nombre': 'Botones A y B', 'pieza': 'contactos A/B', 'esquema': ['LCD-SW7', 'LCD-SW8'], 'bloque': 'mandos',
     'cajas': [[598, 828, 802, 1012]], 'confianza': 'posicion', 'buses': ['joypad'], 'funcion': 'Se leen con P15 a nivel bajo.'},
    {'id': 'f-ss', 'nombre': 'Select y Start', 'pieza': 'contactos Select/Start', 'esquema': ['LCD-SW5', 'LCD-SW6'], 'bloque': 'mandos',
     'cajas': [[268, 1078, 522, 1202]], 'confianza': 'posicion', 'buses': ['joypad'], 'funcion': 'También en la fila de P15.'},
    {'id': 'f-ls', 'nombre': 'Altavoz (frente)', 'pieza': '8 Ω', 'esquema': ['LCD-LS1'], 'bloque': 'audio',
     'cajas': [[648, 1148, 968, 1496]], 'confianza': 'marca', 'buses': ['audio'], 'funcion': 'Altavoz.'},
]

# ------------------------------------------------------------------ Game Boy Color (gbhwdb C16416396, CGB-CPU-04)

GBC_F = [
    {'id': 'soc', 'nombre': 'SoC CPU CGB C', 'pieza': 'CPU CGB C · ©1998 Nintendo · JAPAN 9939 IA', 'esquema': ['U1'], 'bloque': 'soc',
     'cajas': [[322, 212, 558, 412]], 'confianza': 'marca',
     'buses': ['cpu_address', 'cpu_data', 'cpu_control', 'wram_bus', 'lcd', 'joypad', 'infrared', 'serial_link', 'audio', 'clocks'],
     'funcion': 'SM83 que puede ir al doble de velocidad, PPU con paletas de 15 bits, 16 KB de VRAM dentro del chip, HDMA, '
                'APU, puerto de infrarrojos y ROM de arranque. La WRAM de 32 KB está fuera, en su propio bus.'},
    {'id': 'wram', 'nombre': 'WRAM 32 KB', 'pieza': 'Sharp LH52256CVT · JAPAN 9933', 'esquema': ['U2'], 'bloque': 'wram',
     'cajas': [[212, 252, 306, 398]], 'confianza': 'marca', 'buses': ['wram_bus'],
     'funcion': '32 KB en ocho bancos de 4 KB: MA0–MA12 más RA0/RA1 desde el SoC, que pone el banco de SVBK ($FF70).'},
    {'id': 'xtal', 'nombre': 'Cristal 8,388608 MHz', 'pieza': '8.38 · KSS9J', 'esquema': ['X1'], 'bloque': 'osc',
     'cajas': [[588, 238, 642, 358]], 'confianza': 'marca', 'buses': ['clocks'],
     'funcion': '2²³ Hz, el doble que la Game Boy: en velocidad normal el ciclo de máquina sigue siendo de 1,048576 MHz y en doble velocidad de 2,097152 MHz.'},
    {'id': 'amp', 'nombre': 'Amplificador de audio', 'pieza': 'AMP MGB', 'esquema': ['U3'], 'bloque': 'audio',
     'cajas': [[518, 442, 588, 522]], 'confianza': 'marca', 'buses': ['audio'], 'funcion': 'Altavoz y auriculares.'},
    {'id': 'reg', 'nombre': 'Regulador de la pantalla', 'pieza': 'CGB-REG · IR3E09N', 'esquema': ['U4'], 'bloque': 'alim',
     'cajas': [[195, 140, 292, 238]], 'confianza': 'marca', 'buses': ['power', 'lcd'],
     'funcion': 'Genera las tensiones de la pantalla TFT a partir de la alimentación.'},
    {'id': 'ffc', 'nombre': 'Conector de la pantalla', 'pieza': 'P2 (FFC de 50 vías)', 'esquema': ['P2'], 'bloque': 'lcd',
     'cajas': [[292, 72, 608, 162]], 'confianza': 'marca', 'buses': ['lcd'],
     'funcion': '18 bits de color (LDR/LDG/LDB 0–5, con el bit bajo repetido), DCK, SPS, SPL, CLS, MOD, REVC y las tensiones del panel.'},
    {'id': 'ir', 'nombre': 'Infrarrojos', 'pieza': 'LED emisor y fototransistor', 'esquema': ['D3', 'Q5'], 'bloque': 'ir',
     'cajas': [[618, 0, 722, 132]], 'confianza': 'marca', 'buses': ['infrared'], 'funcion': 'Comunicación por infrarrojos ($FF56).'},
    {'id': 'link', 'nombre': 'Puerto de enlace', 'pieza': 'P3', 'esquema': ['P3'], 'bloque': 'link',
     'cajas': [[738, 258, 805, 352]], 'confianza': 'posicion', 'buses': ['serial_link'], 'funcion': 'Puerto serie.'},
    {'id': 'vol', 'nombre': 'Volumen', 'pieza': 'VR1', 'esquema': ['VR1'], 'bloque': 'audio',
     'cajas': [[678, 398, 832, 532]], 'confianza': 'marca', 'buses': ['audio'], 'funcion': 'Potenciómetro de volumen.'},
    {'id': 'sw', 'nombre': 'Interruptor de encendido', 'pieza': 'SW1', 'esquema': ['SW1'], 'bloque': 'alim',
     'cajas': [[138, 268, 192, 412]], 'confianza': 'marca', 'buses': ['power'], 'funcion': 'Interruptor deslizante.'},
    {'id': 'cart', 'nombre': 'Ranura de cartucho', 'pieza': 'P1 (32 contactos)', 'esquema': ['P1'], 'bloque': 'cart',
     'cajas': [[98, 545, 792, 708]], 'confianza': 'marca', 'buses': ['cpu_address', 'cpu_data', 'cpu_control'],
     'funcion': 'Igual que en la Game Boy: A0–A15, D0–D7, /RD, /WR, /CS, /RESET, PHI y VIN.'},
    {'id': 'ls', 'nombre': 'Altavoz', 'pieza': 'SP1', 'esquema': ['SP1'], 'bloque': 'audio',
     'cajas': [[28, 1098, 332, 1392]], 'confianza': 'marca', 'buses': ['audio'], 'funcion': 'Altavoz.'},
    {'id': 'hp', 'nombre': 'Auriculares', 'pieza': 'P5', 'esquema': ['P5'], 'bloque': 'audio',
     'cajas': [[328, 1168, 472, 1385]], 'confianza': 'posicion', 'buses': ['audio'], 'funcion': 'Toma de auriculares.'},
    {'id': 'dcj', 'nombre': 'Toma de alimentación', 'pieza': 'P4', 'esquema': ['P4'], 'bloque': 'alim',
     'cajas': [[468, 1218, 562, 1392]], 'confianza': 'posicion', 'buses': ['power'], 'funcion': 'Entrada externa de 3 V.'},
]
GBC_B = [
    {'id': 'b-dpad', 'nombre': 'Cruceta', 'pieza': 'serigrafía UP/DOWN/LEFT/RIGHT', 'esquema': ['SW2', 'SW3', 'SW4', 'SW5'], 'bloque': 'mandos',
     'cajas': [[58, 795, 372, 1135]], 'confianza': 'marca', 'buses': ['joypad'], 'funcion': 'Contactos de la cruceta (P00–P03).'},
    {'id': 'b-ab', 'nombre': 'Botones A y B', 'pieza': 'serigrafía A, B', 'esquema': ['SW6', 'SW7'], 'bloque': 'mandos',
     'cajas': [[558, 858, 862, 1085]], 'confianza': 'marca', 'buses': ['joypad'], 'funcion': 'Contactos de A y B.'},
    {'id': 'b-ss', 'nombre': 'Select y Start', 'pieza': 'serigrafía SELECT, START', 'esquema': ['SW8', 'SW9'], 'bloque': 'mandos',
     'cajas': [[328, 1168, 622, 1285]], 'confianza': 'marca', 'buses': ['joypad'], 'funcion': 'Contactos de Select y Start.'},
    {'id': 'b-led', 'nombre': 'LED de encendido', 'pieza': 'D4', 'esquema': ['D4'], 'bloque': 'alim',
     'cajas': [[62, 232, 145, 305]], 'confianza': 'marca', 'buses': ['power'], 'funcion': 'LED rojo.'},
    {'id': 'b-dcdc', 'nombre': 'Convertidor CC-CC', 'pieza': 'placa U5', 'esquema': ['U5'], 'bloque': 'alim',
     'cajas': [[78, 1178, 322, 1452]], 'confianza': 'marca', 'buses': ['power'],
     # 1.2 (regen412): the +3V3 net comes from U7 (RN5RT33A, VIN on +5V) in the schematic, not from U5
     'funcion': 'Placa conmutada que saca +5 V y las tensiones de la pantalla de las dos pilas AA. Los +3,3 V no salen '
                'de ella: los da U7, un regulador lineal RN5RT33A de Ricoh alimentado desde +5 V.'},
    {'id': 'b-cart', 'nombre': 'Contactos del cartucho', 'pieza': 'serigrafía 1–32', 'esquema': ['P1'], 'bloque': 'cart',
     'cajas': [[198, 712, 762, 802]], 'confianza': 'marca', 'buses': ['cpu_address', 'cpu_data'], 'funcion': 'Patillas del conector, numeradas.'},
    {'id': 'b-link', 'nombre': 'Puerto de enlace (patillas)', 'pieza': 'serigrafía P3-SOUT, P3-SIN, P3-SCK', 'esquema': ['P3'], 'bloque': 'link',
     'cajas': [[38, 305, 182, 425]], 'confianza': 'marca', 'buses': ['serial_link'], 'funcion': 'Patillas del puerto serie.'},
    {'id': 'b-ir', 'nombre': 'Infrarrojos (patillas)', 'pieza': 'D3, Q5', 'esquema': ['D3', 'Q5'], 'bloque': 'ir',
     'cajas': [[168, 25, 272, 95]], 'confianza': 'marca', 'buses': ['infrared'], 'funcion': 'LED y fototransistor.'},
]

# ------------------------------------------------------------------ sources and licences

FUENTES2 = {
    'sms': [
        {'titulo': 'Sega, manual de servicio del Master System II (abril de 1991), esquema 171-5922A en 3 hojas',
         'autor': 'Sega Enterprises (escaneo de SMS Power)', 'url': 'https://www.smspower.org/Development/SegaMasterSystemIIServiceManual',
         'licencia': 'Copyright de Sega; solo consulta privada, no se incluye',
         'uso': 'Fuente del esquema: transcrito a mano hoja por hoja (pines, valores y conexiones) y redibujado aquí; '
                'cada componente está en la hoja del manual donde aparece («hoja N»).'},
        {'titulo': 'slowcoder/SMSSchematic — KiCad del SMS1 «Power Base VA1» (171-5534)', 'autor': 'slowcoder (2016)',
         'url': 'https://github.com/slowcoder/SMSSchematic', 'licencia': 'Sin licencia: solo consulta privada, no se incluye',
         'uso': 'Solo para comprobar la transcripción (Z80, VRAM 4168, ranura de cartucho y VDP; resultado en «Comprobación»).'},
        {'titulo': 'Foto de la placa IC BD M4Jr. PAL (M4JrPALTop.jpg)', 'autor': 'ConsoleMods Wiki (colaboradores)',
         'url': 'https://consolemods.org/wiki/Master_System:171-5922A_Board_Info', 'licencia': 'Creative Commons Attribution (pie del wiki)',
         'uso': 'Foto principal: placa montada de la misma familia que la 171-5922A del manual (fechada el 16-04-1992).'},
        {'titulo': 'Escaneo de la placa 171-5922A sin componentes (171-5922ATop.jpg)', 'autor': 'ConsoleMods Wiki (colaboradores)',
         'url': 'https://consolemods.org/wiki/Master_System:171-5922A_Board_Info', 'licencia': 'Creative Commons Attribution (pie del wiki)',
         'uso': 'Segunda foto: la serigrafía (IC1–IC9, CN1–CN4…) coincide con las referencias del manual.'},
        # 0.11: the solder side of the same scan series, one of the two faces of «Placa en 3D / 2D»
        {'titulo': 'Escaneo de la cara de soldaduras de la placa 171-5922A (171-5922ABottom.jpg)', 'autor': 'ConsoleMods Wiki (colaboradores)',
         'url': 'https://consolemods.org/wiki/Master_System:171-5922A_Board_Info', 'licencia': 'Creative Commons Attribution (pie del wiki)',
         'uso': 'Cara inferior de la placa reconstruida en 3D y en 2D (enderezada y registrada sobre la de componentes por sus '
                'taladros); la de componentes, 171-5922ATop.jpg, es la cara superior y la foto en la que se midió la placa.'},
        {'titulo': 'SMS Power: documentación técnica (reloj, mapa de memoria, puertos, VDP)', 'autor': 'Comunidad SMS Power',
         'url': 'https://www.smspower.org/Development/Index', 'licencia': 'Solo consulta',
         'uso': 'Cifras de la animación: 53,203425 MHz, 228 ciclos por línea, 313 líneas PAL, puertos $3E/$3F/$7E/$7F/$BE/$BF/$DC/$DD, paginador $FFFC–$FFFF.'},
    ],
    'megadrive': [
        {'titulo': 'stonedDiscord/MegaDrive — recreación KiCad de la placa «IC BD M5 PAL» (VA5/VA6)', 'autor': 'stonedDiscord, a partir de los escaneos de ArcadeTV',
         'url': 'https://github.com/stonedDiscord/MegaDrive', 'licencia': 'Sin fichero de licencia (el README dice OSHW): uso privado',
         'uso': 'Esquema (una hoja A2, convertida de KiCad 9 a 7 sin cambiar el contenido) y posiciones de las huellas de su PCB, '
                'con las que se han situado los puntos de la foto.'},
        {'titulo': 'Foto de la placa Mega Drive modelo 1 VA6.8 PAL (Model1VA6.8.jpg, «IC BD M5 PAL», V6.8, 10 APR 1993)',
         'autor': 'ConsoleMods Wiki (colaboradores)',
         'url': 'https://consolemods.org/wiki/Genesis:Motherboard_Differences',
         'licencia': 'Creative Commons Attribution (pie del wiki; la página «File:» de la imagen no se ha podido consultar): uso privado',
         'uso': 'Foto principal: la misma disposición PAL que el esquema. La página dice que la VA6.8 solo se hizo para PAL y que '
                'cambia el CXA1145P por un MB3514 de montaje superficial. Los cables que se ven son una modificación posterior.'},
        {'titulo': 'Foto de la placa Genesis modelo 1 VA6 (USVA6.jpg, «IC BD M5 USA»)', 'autor': 'ConsoleMods Wiki (colaboradores)',
         'url': 'https://consolemods.org/wiki/Genesis:Motherboard_Differences', 'licencia': 'Creative Commons Attribution (pie del wiki)',
         'uso': 'Segunda foto: la versión NTSC de EE. UU., con la misma generación de chips (VDP 315-5313 y E/S 315-5433).'},
        {'titulo': 'Sega, manual de servicio «Genesis II / Mega Drive II» n.º 001-1 (agosto de 1993), versiones 0 y 1', 'autor': 'Sega (ConsoleMods)',
         'url': 'https://consolemods.org/wiki/images/9/9e/Sega_Genesis_Model_2_VA1_Service_Manual.pdf',
         'licencia': 'Copyright de Sega; solo consulta privada, no se incluye', 'uso': 'Tabla de comparación con el modelo 2.'},
        {'titulo': 'C. MacDonald, «Sega Genesis VDP documentation» (genvdp.txt)', 'autor': 'Charles MacDonald',
         'url': 'https://www.romhacking.net/documents/231/', 'licencia': 'Solo consulta',
         'uso': 'Patillaje del 315-5313, DMA y anchos de banda por línea, interrupciones, relojes de la animación '
                '(MCLK de 53,203424 MHz en PAL y 53,693175 MHz en NTSC, ÷ 7, ÷ 8/÷ 10 y ÷ 15) y líneas por cuadro (313 y 262).'},
    ],
    'gb': [
        {'titulo': 'Gekkio/gb-schematics — DMG-CPU-06 y DMG-LCD-06', 'autor': 'Joonas Javanainen (Gekkio)',
         'url': 'https://github.com/Gekkio/gb-schematics', 'licencia': 'CC BY 4.0',
         'uso': 'Esquemas de la placa base (4 hojas) y de la placa de la pantalla (1 hoja), medidos desoldando cada componente; '
                'y el dibujo de pistas por red alineado con el escaneo.'},
        {'titulo': 'Escaneo de la placa DMG-CPU-06 por las dos caras', 'autor': 'Alex «ArcadeTV»',
         'url': 'https://github.com/Gekkio/gb-schematics', 'licencia': 'Dominio público (presunción del README de Gekkio)',
         'uso': 'Segunda foto: con las pistas de cada red resaltadas.'},
        {'titulo': 'gbhwdb — consola «gekkio-3» (DMG-CPU-05, DMG-LCD-06)', 'autor': 'Gekkio y colaboradores de gbhwdb',
         'url': 'https://gbhwdb.gekkio.fi/consoles/dmg/gekkio-3.html', 'licencia': 'CC BY-SA 4.0',
         'uso': 'Fotos de la placa base montada y de las dos caras de la placa de la pantalla.'},
        {'titulo': 'msinger/dmg-schematics — interior del chip DMG-CPU B', 'autor': 'Michael Singer (a partir de Furrtek)',
         'url': 'https://github.com/msinger/dmg-schematics', 'licencia': 'CC BY-SA 4.0',
         'uso': 'Los bloques de la capa «Dentro del SoC» de la arquitectura son los de su hoja raíz.'},
        {'titulo': 'Gekkio, «Game Boy: Complete Technical Reference» (gbctr.pdf)', 'autor': 'Joonas Javanainen',
         'url': 'https://gekkio.fi/files/gb-docs/gbctr.pdf', 'licencia': 'Solo consulta, no se incluye',
         'uso': 'Ciclos de máquina del SM83, temporización de los buses y de la DMA de OAM (se cita «GBCTR p. N»).'},
        {'titulo': 'Pan Docs', 'autor': 'gbdev', 'url': 'https://gbdev.io/pandocs/', 'licencia': 'CC0',
         'uso': 'Mapa de memoria, modos de la PPU y sus duraciones, interrupciones, MBC, DMA (se cita «Pan Docs, página»).'},
    ],
    'gbc': [
        {'titulo': 'Natalie the Nerd, CGB_ReverseEngineer — CGB-CPU-04 redibujada (PDF de KiCad 9, 7 hojas)',
         'autor': 'Natalie Cursio («Natalie the Nerd»)', 'url': 'https://github.com/nataliethenerd/CGB_ReverseEngineer',
         'licencia': 'CC BY-NC-SA 4.0 (uso privado no comercial)',
         'uso': 'Esquema de la placa ORIGINAL: el repositorio no publica los .kicad_sch, así que el dibujo, los pines y las redes '
                'se han reconstruido del propio PDF (trazos, puntos de unión, ventanas emergentes de KiCad con la referencia de '
                'cada símbolo y el nombre de la red de cada cable). Ver «Comprobación».'},
        {'titulo': 'whatwareweb/opengbc', 'autor': 'whatware', 'url': 'https://github.com/whatwareweb/opengbc', 'licencia': 'CC BY-SA 4.0',
         'uso': 'Recreación con piezas nuevas y el CPU CGB original. No se dibuja: solo sirve para comprobar el esquema de Natalie.'},
        {'titulo': 'gbhwdb — consola C16416396 (CGB-CPU-04)', 'autor': 'Gekkio y colaboradores de gbhwdb',
         'url': 'https://gbhwdb.gekkio.fi/consoles/cgb/C16416396.html', 'licencia': 'CC BY-SA 4.0',
         'uso': 'Fotos de las dos caras de una placa de la misma revisión que el esquema.'},
        {'titulo': 'Pan Docs (CGB: doble velocidad, HDMA, VBK, SVBK, paletas)', 'autor': 'gbdev', 'url': 'https://gbdev.io/pandocs/',
         'licencia': 'CC0', 'uso': 'Cifras de la animación.'},
    ],
}

# ------------------------------------------------------------------ tables shown in «Fuentes»

EXTRA = {
    'sms': {
        'revisiones': [
            {'vista': 'Foto', 'revision': 'IC BD M4Jr. PAL (familia 171-5922A, 1992) y la 171-5922A sin componentes', 'fuente': 'ConsoleMods'},
            {'vista': 'Esquema', 'revision': 'Master System II PAL, 171-5922A: transcripción del manual de Sega (hojas 1–3)', 'fuente': 'Sega, abril de 1991'},
            {'vista': 'Arquitectura', 'revision': 'SMS II PAL (315-5246 + 315-5237, 53,203425 MHz); los tiempos NTSC se indican aparte', 'fuente': 'SMS Power; manual de Sega'},
        ],
        'equivalencias_cabecera': ['Chip del SMS II (esquema)', 'SMS1 VA1 (KiCad de slowcoder)', 'Comprobación de pines', 'Qué cambia', 'Fuente'],
        'citas': 'Manual h.N: hoja N del esquema 171-5922A del manual de servicio del SMS II (abril de 1991). KiCad SMS1: el esquema de slowcoder, solo consultado.',
    },
    'megadrive': {
        'revisiones': [
            {'vista': 'Foto', 'revision': 'Mega Drive modelo 1 VA6.8 PAL, «IC BD M5 PAL» V6.8 de abril de 1993 (315-5313A-01 + 315-5433, '
                                          'MB3514, OSC1 de 53,2034 MHz), con una modificación de región añadida; segunda foto: Genesis VA6 '
                                          '«IC BD M5 USA» (NTSC)', 'fuente': 'ConsoleMods'},
            {'vista': 'Esquema', 'revision': 'Recreación de la «IC BD M5 PAL» VA5/VA6 (315-5313A + 315-5402)', 'fuente': 'stonedDiscord'},
            {'vista': 'Arquitectura', 'revision': 'Modelo 1 de tres chips a medida (VDP, E/S-árbitro, YM2612 aparte); tiempos PAL como la placa '
                                                  '(53,203424 MHz, 313 líneas) y NTSC a elegir', 'fuente': 'genvdp.txt; esquema'},
        ],
        'equivalencias_cabecera': ['Modelo 1 VA6/VA6.8 (fotos y esquema)', 'Modelo 2 VA1 (manual de Sega)', 'Señales', 'Qué cambia', 'Fuente'],
        'citas': 'MD2 p. N: página N del manual de servicio «Genesis II / Mega Drive II» de Sega (n.º 001-1, agosto de 1993). El documento no se incluye.',
    },
    'gb': {
        'revisiones': [
            {'vista': 'Foto', 'revision': 'DMG-CPU-05 montada (SoC DMG-CPU B) y DMG-LCD-06; escaneo de una DMG-CPU-06 sin componentes', 'fuente': 'gbhwdb; ArcadeTV'},
            {'vista': 'Esquema', 'revision': 'DMG-CPU-06 y DMG-LCD-06 exactas (Gekkio solo garantiza la -06)', 'fuente': 'Gekkio'},
            {'vista': 'Arquitectura', 'revision': 'DMG con SoC DMG-CPU B; capa interior de la hoja raíz de msinger', 'fuente': 'Pan Docs; GBCTR; msinger'},
        ],
        'equivalencias_cabecera': ['DMG-CPU-05 (foto)', 'DMG-CPU-06 (esquema)', 'Señales', 'Qué cambia', 'Fuente'],
        'citas': 'GBCTR p. N: página N de «Game Boy: Complete Technical Reference» de Gekkio. Pan Docs: la página citada de gbdev.io/pandocs.',
    },
    'gbc': {
        'revisiones': [
            {'vista': 'Foto', 'revision': 'CGB-CPU-04 (SoC CPU CGB C), las dos caras', 'fuente': 'gbhwdb'},
            {'vista': 'Esquema', 'revision': 'CGB-CPU-04 original redibujada por Natalie the Nerd (reconstruida del PDF)', 'fuente': 'Natalie the Nerd'},
            {'vista': 'Arquitectura', 'revision': 'CGB en modo CGB: velocidad normal y doble, HDMA, bancos de VRAM y WRAM', 'fuente': 'Pan Docs'},
        ],
        'equivalencias_cabecera': ['CGB-CPU-04 original (Natalie)', 'opengbc (recreación)', 'Coincidencia', 'Qué cambia', 'Fuente'],
        'citas': 'Comparación automática de las dos listas de redes al generar los datos (contenido/consolas.py, comparar_cgb).',
        'notas': [
            {'ref': 'R, C, L, FB, X', 'texto': 'Sus números de pin están ocultos en el PDF: se numeran 1 (extremo de arriba o de la izquierda) y 2.'},
            {'ref': 'EM3', 'pin': '?', 'texto': 'Hoja CGB_Sound: solo se ha encontrado conectado uno de sus dos pines.'},
            {'ref': 'U1', 'texto': '118 de los 128 pines tienen conexión; los 10 restantes (MD8–MD15, M1 y el 39) llevan la marca de sin conexión en el dibujo.'},
            {'ref': 'Redes', 'texto': 'Los nombres son los que escribe KiCad en las ventanas emergentes del PDF; «Net-(…)» son redes sin etiqueta. La etiqueta de bus V[0..9] de la hoja de la pantalla no es una red.'},
        ],
    },
}

EQUIVALENCIAS_DE = {
    'sms': [
        {'foto': 'Z80A (IC1)', 'esquema': 'Z80 (U2)', 'senales': 'Los 40 pines con la misma función.', 'cambios': 'Ninguno.',
         'fuente': 'Manual h.2; KiCad SMS1'},
        {'foto': 'VRAM 4168 (IC6, IC7)', 'esquema': '4168 (IC4, IC5)', 'senales': 'Los 28 pines iguales: A0–A12 y D0–D7 sobre AD0–AD15 y RFSH a +5 V.',
         'cambios': 'Confirma el bus multiplejado de la VRAM que el informe dejaba en duda: la 4168 es una PSRAM que retiene la dirección al bajar /CE.',
         'fuente': 'Manual h.1; KiCad SMS1'},
        {'foto': 'Ranura CN1 (50 vías)', 'esquema': 'Ranura CN3', 'senales': 'Las 50 vías con la misma señal (solo cambia cómo se escriben: REFSH/Refresh, BUSRQ/BusReq…).',
         'cambios': 'Ninguno.', 'fuente': 'Manual h.2; KiCad SMS1'},
        {'foto': 'VDP 315-5246 (IC5)', 'esquema': '315-5124 (IC3)',
         'senales': 'Coinciden 43 de 64 pines: D0–D7, AD0–AD15, CE/OE/WE0/WE1 (36–39), MREQ, NMI, NMI-IN, RESET (20–23), A15, '
                    'alimentación 32/40 y 57–64.',
         'cambios': 'Difieren los pines 9–18 y 24–35. Puede ser un cambio real de patillaje entre los dos VDP o un error del '
                    'símbolo de slowcoder, que ya tenía pines repetidos en esa zona; sin el manual del SMS1 no se puede decidir.',
         'fuente': 'Manual h.1; KiCad SMS1'},
        {'foto': 'E/S 315-5237 (IC4)', 'esquema': '315-5216 (U3) + divisores 74LS',
         'senales': 'Mismas funciones: /CE0–/CE4 según el puerto $3E, mandos, /KILLGA, /CSRAM, ~{HL}.',
         'cambios': 'El 315-5237 divide además el oscilador de 53,2 MHz (10,7M, SC, PALALT): en el SMS1 PAL VA1 eso lo hacen un '
                    '74LS174, un 74LS175 y un 74LS74.', 'fuente': 'Manual h.2; KiCad SMS1 (hoja ClockGen)'},
        {'foto': 'ROM MPR-12808 (IC2)', 'esquema': 'BIOS (IC1, símbolo de SRAM)',
         'senales': 'A0–A14, D0–D7; en el SMS II además /WR y /EXM2.',
         'cambios': 'La ROM del SMS II lleva el juego integrado (1 Mbit) y su propio paginador.', 'fuente': 'Manual h.2'},
    ],
    'megadrive': [
        {'foto': 'VDP 315-5313 (YM7101) + E/S y árbitro 315-5433', 'esquema': 'VDP YM7101 + FC1004 (IC6: 315-5660 o 315-5708)',
         'senales': 'Mismas señales hacia el cartucho, la expansión y los mandos.',
         'cambios': 'El árbitro de bus pasa a un solo chip a medida, el FC1004 («Integrated into one chip»).',
         'fuente': 'MD2 p. 2 y p. 3'},
        {'foto': 'Z80A (DIP) + KM6264 (DIP)', 'esquema': 'Z84C0006 (QFP) + KM6264BLG-10 / MB8464A (SOP)',
         'senales': 'Igual.', 'cambios': 'Solo cambia el encapsulado.', 'fuente': 'MD2 p. 2'},
        {'foto': '2 × PSRAM 32K × 8 (RAM del 68000, U2 y U3)', 'esquema': 'Ver. 1: una PSRAM de 16 bits (LH5P1632N, LC331632M, HM651632DFP o TC511632FL; IC3 sin montar)',
         'senales': 'Bus de datos de 16 bits con /UWR y /LWR.', 'cambios': 'La Ver. 0 aún llevaba dos chips de 8 bits (HM65256, TC51832).',
         'fuente': 'MD2 p. 3'},
        {'foto': '2 × VRAM de doble puerto 64K × 4 (U9, U10)', 'esquema': 'Ver. 1: una VRAM MSM54C864 (IC7; IC8 sin montar)',
         'senales': 'Puerto aleatorio y puerto serie del VDP.', 'cambios': 'Un solo chip de 64K × 8.', 'fuente': 'MD2 p. 3'},
        {'foto': 'CXA1145 (esquema, VA6 de EE. UU.) o MB3514 (VA6.8 PAL) + CXA1034 (auriculares) + LM358', 'esquema': 'CXA1145M (Genesis) o MB3514 (Mega Drive) + LM324',
         'senales': 'RGB, sincronismo, audio.', 'cambios': 'Sin toma ni volumen de auriculares; interruptor de pulsador; la toma de corriente pasa a la placa base.',
         'fuente': 'MD2 p. 2'},
        {'foto': 'Oscilador 53,203424 MHz (VA6.8 PAL) o 53,693175 MHz (VA6 NTSC)', 'esquema': '53,693175 MHz (Genesis II) o 53,203424 MHz (Mega Drive II PAL)',
         'senales': 'MCLK.', 'cambios': 'Igual que el modelo 1.', 'fuente': 'MD2 p. 5 (tabla de diferencias del diagrama 1)'},
    ],
    'gb': [
        {'foto': 'DMG-CPU-05', 'esquema': 'DMG-CPU-06', 'senales': 'Mismo SoC, memorias, amplificador y conectores; mismas redes.',
         'cambios': 'Según Gekkio, las revisiones cambian componentes pasivos y trazado: el esquema solo es exacto para la -06.',
         'fuente': 'README de gb-schematics'},
    ],
    'gbc': [],     # filled by consolas.py from the comparison of both netlists
}
