// The requests the page may send to the FNIRSI's link (2.1). The same rule as informe_de/permitida in
// src-tauri/plugins/fnirsi/src/lib.rs (desktop), kept apart from the plugin so that it has no Android dependency.
// Layout of a request (web/src/lib/fnirsi-real/protocolo.ts): [0] order, [1] sequence, [2] argument, [4..8] a
// little-endian u32 (a wave's first position, a read's address). Let through:
//   - 0x01 identification and 0x03 subscription;
//   - 0x04 the generator's custom wave (link patch 4, the owner's decision of 2026-11-25): [2] samples from 1 to 28,
//     position + samples <= 100;
//   - 0x02 a read, only of the wave table, to check a wave that was sent: [2] bytes from 1 to 56, address >=
//     0x20000F5A and address + bytes <= 0x20000F5A + 200; and (4.1, the owner's decision of 2026-12-11) one byte,
//     [2] = 1, at 0x2000012C exactly (the oscilloscope's display mode, 0 Y-T, 1 X-Y); (4.1, review of the filters,
//     M9) with [3] 0 and every byte after [7] zero, as the protocol has it;
//   - 0x05 the generator's frequency (2.5, link patch 7, the owner's decision of 2026-12-03): [4..8] the hertz,
//     1 to 50000;
//   - 0x06 a key order (3.1, link patch 9, the owner's decision of 2026-12-04): [2] one of the codes 0, 4, 14, 15, 17,
//     18, 19 and (4.1) 23, the blue key held, with [3] 0; or (4.1, the owner's decision of 2026-12-11) [2] 0 with [3]
//     0x4C or 0x55 (the keyboard's lock, on and off); [4..8] the bytes 4B 45 59 31 («KEY1»); every byte after [7]
//     zero. When the app may use each is decided in web/src/lib/fnirsi-real/teclas.ts.
// Anything else is refused, and so is anything longer than one report of 64 bytes. Unsigned 64-bit arithmetic: an
// address near 2^32 cannot wrap into the window.
package es.gonzalomejias.fnirsi

object Peticiones {
  const val ORDEN_INFO = 0x01
  const val ORDEN_LEER = 0x02
  const val ORDEN_SUSCRIBIR = 0x03
  const val ORDEN_ONDA = 0x04
  const val ORDEN_FRECUENCIA = 0x05
  const val ORDEN_TECLA = 0x06
  val FIRMA_TECLA = intArrayOf(0x4B, 0x45, 0x59, 0x31)
  val TECLAS_PERMITIDAS = intArrayOf(0, 4, 14, 15, 17, 18, 19, 23)
  val BLOQUEO_TECLADO = intArrayOf(0x4C, 0x55)
  const val DIR_MODO_PANTALLA = 0x2000012CL
  const val FRECUENCIA_MINIMA = 1L
  const val FRECUENCIA_MAXIMA = 50000L
  const val MUESTRAS_ONDA = 28L
  const val POSICIONES_ONDA = 100L
  const val LARGO_LECTURA = 56L
  const val DIR_TABLA_ONDA = 0x20000F5AL
  const val LARGO_TABLA_ONDA = 200L
  const val RECHAZO =
    "La aplicación solo envía al FNIRSI las órdenes de identificación y de suscripción, la onda a medida y la frecuencia del generador, la lectura de su tabla y del modo de pantalla del osciloscopio, las órdenes de tecla de cambio de modo, de tensión del multímetro, de quitar HOLD y de arrancar la salida del generador, y el bloqueo de su teclado."

  /** Little-endian u32 at bytes[4..8], as a non-negative Long; null when the request is too short. */
  private fun u32En(bytes: IntArray): Long? {
    if (bytes.size < 8) return null
    var x = 0L
    for (k in 0 until 4) x = x or ((bytes[4 + k].toLong() and 0xffL) shl (8 * k))
    return x
  }

  /** Bytes of one report: nothing longer is ever sent (4.1, review of the filters, I10: as informe_de and the page). */
  const val INFORME = 64

  /** Whether a request (bytes 0..255 each) may be sent. */
  fun permitida(bytes: IntArray): Boolean {
    if (bytes.isEmpty() || bytes.size > INFORME) return false
    return when (bytes[0] and 0xff) {
      ORDEN_INFO, ORDEN_SUSCRIBIR -> true
      ORDEN_ONDA -> {
        if (bytes.size < 3) return false
        val n = (bytes[2] and 0xff).toLong()
        val posicion = u32En(bytes) ?: return false
        n in 1..MUESTRAS_ONDA && posicion + n <= POSICIONES_ONDA
      }
      ORDEN_LEER -> {
        if (bytes.size < 3) return false
        val n = (bytes[2] and 0xff).toLong()
        val dir = u32En(bytes) ?: return false
        // (4.1, M9: [3] 0 and nothing after the address)
        if ((bytes[3] and 0xff) != 0) return false
        for (k in 8 until bytes.size) if ((bytes[k] and 0xff) != 0) return false
        val enTabla = n in 1..LARGO_LECTURA && dir >= DIR_TABLA_ONDA && dir + n <= DIR_TABLA_ONDA + LARGO_TABLA_ONDA
        enTabla || (n == 1L && dir == DIR_MODO_PANTALLA)
      }
      ORDEN_FRECUENCIA -> {
        val hz = u32En(bytes) ?: return false
        hz in FRECUENCIA_MINIMA..FRECUENCIA_MAXIMA
      }
      ORDEN_TECLA -> teclaPermitida(bytes)
      else -> false
    }
  }

  /**
   * 3.1: a key order the page may send (see the header). The sequence ([1]) is free; nothing else is. 4.1: [3] other
   * than 0 only as the keyboard's lock, in a request for no key.
   */
  private fun teclaPermitida(bytes: IntArray): Boolean {
    if (bytes.size < 8) return false
    val codigo = bytes[2] and 0xff
    val tercero = bytes[3] and 0xff
    val tecla = codigo in TECLAS_PERMITIDAS && tercero == 0
    val bloqueo = codigo == 0 && tercero in BLOQUEO_TECLADO
    if (!tecla && !bloqueo) return false
    for (k in 0 until 4) if ((bytes[4 + k] and 0xff) != FIRMA_TECLA[k]) return false
    for (k in 8 until bytes.size) if ((bytes[k] and 0xff) != 0) return false
    return true
  }
}
