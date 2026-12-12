//! The real FNIRSI 2C53T through «stock-link» (see Cargo.toml). Five commands, the same on every platform, called
//! by web/src/lib/fnirsi-real/transporte.ts as `plugin:fnirsi|<command>`:
//!   - `listar`: the instruments connected (USB 1209:0001 whose product string is «2C53T stock-link»; nothing else
//!     is ever listed or opened: 1209:0001 is the shared pid.codes test id, so the name is checked too);
//!   - `abrir`: opens the first one (Android: asks the user's permission first, the system dialog) and starts
//!     reading its reports in the background;
//!   - `enviar { bytes }`: one request, padded to a 64-byte report. Only the link's identification (0x01) and
//!     subscription (0x03) requests are let through, and, since 2.1 (the owner's decision of 2026-11-25, link patch 4),
//!     the generator's custom wave (0x04: at most 28 samples inside its 100-position table) and a memory read (0x02)
//!     only inside that table (200 bytes from 0x20000F5A), to check a wave that was sent; since 2.5 (the owner's
//!     decision of 2026-12-03, link patch 7) the generator's frequency (0x05: 1 to 50000 Hz); since 3.1 (the owner's
//!     decision of 2026-12-04, link patch 9) the key order 0x06 with one of seven codes only (0 ask, 4 MOVE, 14 right,
//!     15 blue key, 17/18/19 to multimeter/oscilloscope/generator), [3] 0, [4..8] «KEY1» and every later byte 0; when
//!     the app may use each code is decided in web/src/lib/fnirsi-real/teclas.ts. Since 4.1 (the owner's decisions of
//!     2026-12-11, the image with `--key-watch` and `--generator-off-at-start`): code 23 too (the blue key held, the
//!     generator's output), a KEY request for no key ([2] 0) with 0x4C or 0x55 in [3] (the keyboard's lock, on and
//!     off), and a read of exactly one byte at 0x2000012C (the oscilloscope's display mode, Y-T or X-Y). Anything else
//!     is refused;
//!   - `leer { espera, maximo }`: the reports received since the last call, one after another (64 bytes each, at
//!     most `maximo` of them), waiting at most `espera` ms for the first one; `perdidos` counts the reports dropped
//!     because the page did not ask in time;
//!   - `cerrar`;
//!   - `pantalla { encendida }` (3.0, nothing to do with the instrument): on Android, sets or clears
//!     FLAG_KEEP_SCREEN_ON on the app's window, so the screen stays on while the bench view
//!     (web/src/lib/banco25b/pantalla.svelte.ts) is open; it lives here because this is the app's plugin that already
//!     has an Android class. Elsewhere it is refused, and the page keeps the Screen Wake Lock API.
//! The link streams by itself once subscribed (about 6 multimeter frames or 700 oscilloscope reports a second), so
//! unlike the Brymen's cable the reports are read continuously here and queued for the page. The protocol is
//! explained in web/src/lib/fnirsi-real/protocolo.ts. Errors are Spanish sentences for the reader.

use serde::{Deserialize, Serialize};
use tauri::{
    plugin::{Builder, TauriPlugin},
    Manager, Runtime,
};

#[cfg(desktop)]
mod hid;
#[cfg(mobile)]
mod movil;

/// USB ids of the link (pid.codes test id) and the product string that tells it from any other test device.
pub const VID: u16 = 0x1209;
pub const PID: u16 = 0x0001;
pub const PRODUCTO: &str = "2C53T stock-link";
/// Bytes of one report, in either direction (no report id).
pub const INFORME: usize = 64;
/// Longest wait the page may ask for (ms) and most reports returned by one `leer`.
pub const ESPERA_MAXIMA: u32 = 2000;
pub const MAXIMO_INFORMES: u32 = 512;
/// Requests the page may send: identification and subscription; the custom wave and the read of its table (2.1); the
/// generator's frequency (2.5); the key order (3.1, widened in 4.1).
pub const ORDEN_INFO: u8 = 0x01;
pub const ORDEN_LEER: u8 = 0x02;
pub const ORDEN_SUSCRIBIR: u8 = 0x03;
pub const ORDEN_ONDA: u8 = 0x04;
pub const ORDEN_FRECUENCIA: u8 = 0x05;
/// 3.1: the key order (link patch 9 with `--key-orders`), its [4..8] («KEY1», 0x3159454B little-endian) and the only
/// key codes that may go in its [2] (with [3] 0). 4.1: 23, the blue key held (the generator's output, owner's note of
/// 2026-12-11).
pub const ORDEN_TECLA: u8 = 0x06;
pub const FIRMA_TECLA: [u8; 4] = [0x4B, 0x45, 0x59, 0x31];
pub const TECLAS_PERMITIDAS: [u8; 8] = [0, 4, 14, 15, 17, 18, 19, 23];
/// 4.1: the only values [3] may take besides 0, and only in a request for no key ([2] 0): the keyboard's lock taken
/// or renewed (0x4C) and ended (0x55) (`--key-watch`, owner's note of 2026-12-11).
pub const BLOQUEO_TECLADO: [u8; 2] = [0x4C, 0x55];
/// 4.1: the one byte outside the wave table the page may read: the oscilloscope's display mode (0 Y-T, 1 X-Y).
pub const DIR_MODO_PANTALLA: u32 = 0x2000_012C;
/// The frequencies the generator takes, in whole hertz (the link refuses any other with status 2).
pub const FRECUENCIA_MINIMA: u32 = 1;
pub const FRECUENCIA_MAXIMA: u32 = 50_000;
/// The generator's custom wave: samples per request and positions in its table.
pub const MUESTRAS_ONDA: u32 = 28;
pub const POSICIONES_ONDA: u32 = 100;
/// Bytes one read may take, and the only memory it may read: the wave table (100 samples of 2 bytes).
pub const LARGO_LECTURA: u32 = 56;
pub const DIR_TABLA_ONDA: u32 = 0x2000_0F5A;
pub const LARGO_TABLA_ONDA: u32 = 200;
/// 3.0: `pantalla` outside Android (the page uses the Screen Wake Lock API there).
pub const PANTALLA_SOLO_ANDROID: &str = "Solo la aplicación de Android mantiene la pantalla encendida con su propia orden.";
/// What the page is told when a request is refused.
pub const RECHAZO: &str = "La aplicación solo envía al FNIRSI las órdenes de identificación y de suscripción, la onda a medida y la frecuencia del generador, la lectura de su tabla y del modo de pantalla del osciloscopio, las órdenes de tecla de cambio de modo, de tensión del multímetro, de quitar HOLD y de arrancar la salida del generador, y el bloqueo de su teclado.";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Dispositivo {
    /// The USB product string («2C53T stock-link»).
    pub nombre: String,
    /// Where the system has it (diagnostics only; the page never chooses a device by it).
    pub id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Lectura {
    /// Whole reports, 64 bytes each, oldest first.
    pub bytes: Vec<u8>,
    /// Reports dropped since the last call because the queue was full.
    pub perdidos: u32,
}

/// The 64-byte report of a request, or why it may not be sent.
pub fn informe_de(bytes: &[u8]) -> Result<[u8; INFORME], String> {
    if bytes.is_empty() || bytes.len() > INFORME {
        return Err("Petición al FNIRSI de tamaño incorrecto.".into());
    }
    if !permitida(bytes) {
        return Err(RECHAZO.into());
    }
    let mut r = [0u8; INFORME];
    r[..bytes.len()].copy_from_slice(bytes);
    Ok(r)
}

/// Little-endian u32 at bytes[4..8] (the position of a wave request, the address of a read); None when short.
fn u32_en(bytes: &[u8]) -> Option<u32> {
    let b = bytes.get(4..8)?;
    Some(u32::from_le_bytes([b[0], b[1], b[2], b[3]]))
}

/// The requests the page may send (web/src/lib/fnirsi-real/protocolo.ts: [0] order, [1] sequence, [2] argument,
/// [4..8] little-endian position or address):
///   - 0x01 identification and 0x03 subscription;
///   - 0x04 custom wave: [2] samples from 1 to 28, position + samples ≤ 100;
///   - 0x02 read, only of the wave table: [2] bytes from 1 to 56, address ≥ 0x20000F5A, address + bytes ≤ 0x20000F5A
///     + 200; and (4.1) one byte, [2] = 1, at 0x2000012C exactly; (4.1, review of the filters, M9) with [3] 0 and
///     every byte after [7] zero, as the protocol has it;
///   - 0x05 the generator's frequency (2.5): [4..8] the hertz, 1 to 50000;
///   - 0x06 a key order (3.1): [2] one of TECLAS_PERMITIDAS with [3] 0, or (4.1) [2] 0 with [3] 0x4C or 0x55;
///     [4..8] «KEY1», every byte after [7] zero.
/// Checked arithmetic: an address near 2³² cannot wrap into the window.
pub fn permitida(bytes: &[u8]) -> bool {
    let Some(&orden) = bytes.first() else { return false };
    match orden {
        ORDEN_INFO | ORDEN_SUSCRIBIR => true,
        ORDEN_ONDA => {
            let n = match bytes.get(2) {
                Some(&n) => n as u32,
                None => return false,
            };
            let Some(posicion) = u32_en(bytes) else { return false };
            (1..=MUESTRAS_ONDA).contains(&n) && posicion.checked_add(n).is_some_and(|fin| fin <= POSICIONES_ONDA)
        }
        ORDEN_LEER => {
            let n = match bytes.get(2) {
                Some(&n) => n as u32,
                None => return false,
            };
            let Some(dir) = u32_en(bytes) else { return false };
            // (4.1, M9: [3] 0 and nothing after the address)
            if bytes[3] != 0 || bytes[8..].iter().any(|&b| b != 0) {
                return false;
            }
            let en_tabla = (1..=LARGO_LECTURA).contains(&n)
                && dir >= DIR_TABLA_ONDA
                && dir.checked_add(n).is_some_and(|fin| fin <= DIR_TABLA_ONDA + LARGO_TABLA_ONDA);
            en_tabla || (n == 1 && dir == DIR_MODO_PANTALLA)
        }
        ORDEN_FRECUENCIA => {
            let Some(hz) = u32_en(bytes) else { return false };
            (FRECUENCIA_MINIMA..=FRECUENCIA_MAXIMA).contains(&hz)
        }
        ORDEN_TECLA => tecla_permitida(bytes),
        _ => false,
    }
}

/// 3.1: a key order the page may send (see `permitida`). The sequence ([1]) is free; nothing else is. 4.1: [3] other
/// than 0 only as the keyboard's lock, in a request for no key.
fn tecla_permitida(bytes: &[u8]) -> bool {
    if bytes.len() < 8 {
        return false;
    }
    let tecla = TECLAS_PERMITIDAS.contains(&bytes[2]) && bytes[3] == 0;
    let bloqueo = bytes[2] == 0 && BLOQUEO_TECLADO.contains(&bytes[3]);
    (tecla || bloqueo) && bytes[4..8] == FIRMA_TECLA && bytes[8..].iter().all(|&b| b == 0)
}

/// «2C53T stock-link» and nothing else (the ids alone are the shared test ids).
pub fn es_el_enlace(producto: Option<&str>) -> bool {
    producto.map(|p| p.trim() == PRODUCTO).unwrap_or(false)
}

#[cfg(desktop)]
type Estado = hid::Hid;
#[cfg(mobile)]
type Estado<R> = movil::Movil<R>;

#[cfg(desktop)]
mod comandos {
    use super::*;

    #[tauri::command]
    pub async fn listar<R: Runtime>(app: tauri::AppHandle<R>) -> Result<Vec<Dispositivo>, String> {
        let h = app.state::<Estado>().inner().clone();
        en_hilo(move || h.listar()).await
    }

    #[tauri::command]
    pub async fn abrir<R: Runtime>(app: tauri::AppHandle<R>) -> Result<Dispositivo, String> {
        let h = app.state::<Estado>().inner().clone();
        en_hilo(move || h.abrir()).await
    }

    #[tauri::command]
    pub async fn enviar<R: Runtime>(app: tauri::AppHandle<R>, bytes: Vec<u8>) -> Result<(), String> {
        let h = app.state::<Estado>().inner().clone();
        let informe = informe_de(&bytes)?;
        en_hilo(move || h.enviar(informe)).await
    }

    #[tauri::command]
    pub async fn leer<R: Runtime>(app: tauri::AppHandle<R>, espera: u32, maximo: u32) -> Result<Lectura, String> {
        let h = app.state::<Estado>().inner().clone();
        let espera = espera.min(ESPERA_MAXIMA);
        let maximo = maximo.clamp(1, MAXIMO_INFORMES) as usize;
        en_hilo(move || h.leer(espera, maximo)).await
    }

    #[tauri::command]
    pub async fn cerrar<R: Runtime>(app: tauri::AppHandle<R>) -> Result<(), String> {
        let h = app.state::<Estado>().inner().clone();
        en_hilo(move || {
            h.cerrar();
            Ok(())
        })
        .await
    }

    /// 3.0: the screen is kept on by the page itself on desktop (Screen Wake Lock API).
    #[tauri::command]
    pub async fn pantalla<R: Runtime>(_app: tauri::AppHandle<R>, encendida: bool) -> Result<(), String> {
        let _ = encendida;
        Err(PANTALLA_SOLO_ANDROID.into())
    }

    /// These calls block (a read waits for its timeout, closing waits for the reader thread): never on the async
    /// runtime's threads.
    async fn en_hilo<T: Send + 'static>(f: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
        tauri::async_runtime::spawn_blocking(f)
            .await
            .map_err(|e| format!("Error interno al hablar con el FNIRSI: {e}"))?
    }
}

#[cfg(mobile)]
mod comandos {
    use super::*;

    #[tauri::command]
    pub async fn listar<R: Runtime>(app: tauri::AppHandle<R>) -> Result<Vec<Dispositivo>, String> {
        app.state::<Estado<R>>().listar().await
    }

    #[tauri::command]
    pub async fn abrir<R: Runtime>(app: tauri::AppHandle<R>) -> Result<Dispositivo, String> {
        app.state::<Estado<R>>().abrir().await
    }

    #[tauri::command]
    pub async fn enviar<R: Runtime>(app: tauri::AppHandle<R>, bytes: Vec<u8>) -> Result<(), String> {
        let informe = informe_de(&bytes)?;
        app.state::<Estado<R>>().enviar(informe.to_vec()).await
    }

    #[tauri::command]
    pub async fn leer<R: Runtime>(app: tauri::AppHandle<R>, espera: u32, maximo: u32) -> Result<Lectura, String> {
        app.state::<Estado<R>>().leer(espera.min(ESPERA_MAXIMA), maximo.clamp(1, MAXIMO_INFORMES)).await
    }

    #[tauri::command]
    pub async fn cerrar<R: Runtime>(app: tauri::AppHandle<R>) -> Result<(), String> {
        app.state::<Estado<R>>().cerrar().await
    }

    /// 3.0: FLAG_KEEP_SCREEN_ON on the app's window (FnirsiPlugin.pantalla, on the UI thread).
    #[tauri::command]
    pub async fn pantalla<R: Runtime>(app: tauri::AppHandle<R>, encendida: bool) -> Result<(), String> {
        app.state::<Estado<R>>().pantalla(encendida).await
    }
}

/// The plugin (`fnirsi`): register it with `.plugin(tauri_plugin_fnirsi::init())`.
pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("fnirsi")
        .invoke_handler(tauri::generate_handler![
            comandos::listar,
            comandos::abrir,
            comandos::enviar,
            comandos::leer,
            comandos::cerrar,
            comandos::pantalla
        ])
        .setup(|app, _api| {
            #[cfg(desktop)]
            app.manage(hid::Hid::default());
            #[cfg(mobile)]
            app.manage(movil::iniciar(app, _api)?);
            Ok(())
        })
        .build()
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn pasan_identificacion_y_suscripcion() {
        let r = informe_de(&[ORDEN_INFO, 7]).unwrap();
        assert_eq!(r.len(), INFORME);
        assert_eq!(&r[..3], &[0x01, 7, 0]);
        assert!(informe_de(&[ORDEN_SUSCRIBIR, 1, 3]).is_ok());
        assert!(informe_de(&[0x7f]).is_err());
        assert!(informe_de(&[]).is_err());
        assert!(informe_de(&[ORDEN_INFO; INFORME + 1]).is_err());
    }

    /// A request with its argument at [2] and a little-endian u32 at [4..8].
    fn peticion(orden: u8, argumento: u8, x: u32) -> Vec<u8> {
        let mut v = vec![orden, 1, argumento, 0];
        v.extend_from_slice(&x.to_le_bytes());
        v
    }

    #[test]
    fn la_onda_pasa_dentro_de_su_tabla_y_nada_mas() {
        // samples per request: 0 and 29 out, 1 and 28 in
        assert!(informe_de(&peticion(ORDEN_ONDA, 0, 0)).is_err());
        assert!(informe_de(&peticion(ORDEN_ONDA, 1, 0)).is_ok());
        assert!(informe_de(&peticion(ORDEN_ONDA, 28, 0)).is_ok());
        assert!(informe_de(&peticion(ORDEN_ONDA, 29, 0)).is_err());
        // the last position: 72 + 28 = 100 in, 73 + 28 out; 99 + 1 in, 100 + 1 out
        assert!(informe_de(&peticion(ORDEN_ONDA, 28, 72)).is_ok());
        assert!(informe_de(&peticion(ORDEN_ONDA, 28, 73)).is_err());
        assert!(informe_de(&peticion(ORDEN_ONDA, 1, 99)).is_ok());
        assert!(informe_de(&peticion(ORDEN_ONDA, 1, 100)).is_err());
        // a position that would wrap around 2^32 does not
        assert!(informe_de(&peticion(ORDEN_ONDA, 28, u32::MAX)).is_err());
        assert!(informe_de(&peticion(ORDEN_ONDA, 1, u32::MAX - 27)).is_err());
        // a request too short to carry its position
        assert!(informe_de(&[ORDEN_ONDA, 1, 1, 0, 0]).is_err());
        assert!(informe_de(&[ORDEN_ONDA]).is_err());
        // a whole wave request, samples and all, keeps its bytes
        let mut v = peticion(ORDEN_ONDA, 28, 72);
        v.extend((0..56).map(|k| k as u8));
        let r = informe_de(&v).unwrap();
        assert_eq!(&r[..], &v[..]);
    }

    #[test]
    fn la_lectura_pasa_solo_dentro_de_la_tabla_de_la_onda() {
        let fin = DIR_TABLA_ONDA + LARGO_TABLA_ONDA;
        // bytes per read: 0 and 57 out, 1 and 56 in
        assert!(informe_de(&peticion(ORDEN_LEER, 0, DIR_TABLA_ONDA)).is_err());
        assert!(informe_de(&peticion(ORDEN_LEER, 1, DIR_TABLA_ONDA)).is_ok());
        assert!(informe_de(&peticion(ORDEN_LEER, 56, DIR_TABLA_ONDA)).is_ok());
        assert!(informe_de(&peticion(ORDEN_LEER, 57, DIR_TABLA_ONDA)).is_err());
        // one byte below the table, and its last bytes
        assert!(informe_de(&peticion(ORDEN_LEER, 1, DIR_TABLA_ONDA - 1)).is_err());
        assert!(informe_de(&peticion(ORDEN_LEER, 56, fin - 56)).is_ok());
        assert!(informe_de(&peticion(ORDEN_LEER, 56, fin - 55)).is_err());
        assert!(informe_de(&peticion(ORDEN_LEER, 1, fin - 1)).is_ok());
        assert!(informe_de(&peticion(ORDEN_LEER, 1, fin)).is_err());
        // what the link reads elsewhere (the oscilloscope's state, the generator's settings) stays out
        assert!(informe_de(&peticion(ORDEN_LEER, 16, 0x2000_0208)).is_err());
        assert!(informe_de(&peticion(ORDEN_LEER, 56, 0x2000_00F8)).is_err());
        assert!(informe_de(&peticion(ORDEN_LEER, 10, 0x2000_0F50)).is_err());
        assert!(informe_de(&[0x02, 1, 16, 0, 0, 0x60, 0, 0x08]).is_err());
        // an address that would wrap around 2^32 does not
        assert!(informe_de(&peticion(ORDEN_LEER, 56, u32::MAX)).is_err());
        assert!(informe_de(&peticion(ORDEN_LEER, 1, u32::MAX)).is_err());
        assert!(informe_de(&[ORDEN_LEER, 1, 1, 0, 0x5a, 0x0f]).is_err());
    }

    #[test]
    fn la_frecuencia_pasa_solo_de_1_a_50000_hz() {
        // the edges: 0 and 50001 out, 1 and 50000 in
        assert!(informe_de(&peticion(ORDEN_FRECUENCIA, 0, 0)).is_err());
        assert!(informe_de(&peticion(ORDEN_FRECUENCIA, 0, 1)).is_ok());
        assert!(informe_de(&peticion(ORDEN_FRECUENCIA, 0, 50_000)).is_ok());
        assert!(informe_de(&peticion(ORDEN_FRECUENCIA, 0, 50_001)).is_err());
        assert!(informe_de(&peticion(ORDEN_FRECUENCIA, 0, u32::MAX)).is_err());
        // the frequencies measured on the unit (2-dic-2026) pass, with their bytes as sent
        for hz in [20u32, 400, 447, 697, 1000, 1087, 1694, 2640, 4116, 6415, 10_000] {
            let v = peticion(ORDEN_FRECUENCIA, 0, hz);
            let r = informe_de(&v).unwrap();
            assert_eq!(&r[..8], &v[..]);
            assert!(r[8..].iter().all(|&b| b == 0));
        }
        // 50000 + 65536 does not pass by its low half; a high byte alone does not either
        assert!(informe_de(&peticion(ORDEN_FRECUENCIA, 0, 50_000 + 65_536)).is_err());
        assert!(informe_de(&[ORDEN_FRECUENCIA, 1, 0, 0, 0, 0, 0, 1]).is_err());
        // a request too short to carry its hertz
        assert!(informe_de(&[ORDEN_FRECUENCIA, 1, 0, 0, 0x90, 0x01]).is_err());
        assert!(informe_de(&[ORDEN_FRECUENCIA]).is_err());
        assert_eq!(informe_de(&[ORDEN_FRECUENCIA]).unwrap_err(), RECHAZO);
    }

    /// A key order as the page builds it (web/src/lib/fnirsi-real/teclas.ts peticionTecla), 64 bytes.
    fn tecla(secuencia: u8, codigo: u8) -> Vec<u8> {
        let mut v = vec![0u8; INFORME];
        v[0] = ORDEN_TECLA;
        v[1] = secuencia;
        v[2] = codigo;
        v[4..8].copy_from_slice(&FIRMA_TECLA);
        v
    }

    #[test]
    fn la_lectura_del_modo_de_pantalla_pasa_solo_con_un_byte_en_su_direccion() {
        // 4.1: one byte at 0x2000012C, and nothing else outside the wave table
        let v = peticion(ORDEN_LEER, 1, DIR_MODO_PANTALLA);
        assert_eq!(&informe_de(&v).unwrap()[..8], &v[..]);
        for n in [0u8, 2, 4, 56, 57, 255] {
            assert!(informe_de(&peticion(ORDEN_LEER, n, DIR_MODO_PANTALLA)).is_err(), "{n} bytes");
        }
        for dir in [DIR_MODO_PANTALLA - 1, DIR_MODO_PANTALLA + 1, DIR_MODO_PANTALLA - 0x34, 0x2000_1060, 0x0800_0000, 0x1FFF_F7E0] {
            assert!(informe_de(&peticion(ORDEN_LEER, 1, dir)).is_err(), "{dir:#010x}");
        }
        // a read that would start before it and end on it does not pass either
        assert!(informe_de(&peticion(ORDEN_LEER, 2, DIR_MODO_PANTALLA - 1)).is_err());
        // too short to carry the address
        assert!(informe_de(&[ORDEN_LEER, 1, 1, 0, 0x2C, 0x01, 0x00]).is_err());
    }

    #[test]
    fn la_lectura_pasa_solo_con_el_byte_3_a_cero_y_nada_despues_de_la_direccion() {
        // 4.1 (review of the filters, M9): [3] 0 and every byte after [7] zero, for both reads the page may send
        for (n, dir) in [(1u8, DIR_MODO_PANTALLA), (56, DIR_TABLA_ONDA)] {
            let mut v = peticion(ORDEN_LEER, n, dir);
            v.resize(INFORME, 0);
            assert!(informe_de(&v).is_ok());
            for x in 1u8..=255 {
                let mut w = v.clone();
                w[3] = x;
                assert!(informe_de(&w).is_err(), "[3] = {x:#04x}");
            }
            for k in 8..INFORME {
                let mut w = v.clone();
                w[k] = 0x80;
                assert!(informe_de(&w).is_err(), "byte {k}");
            }
        }
    }

    #[test]
    fn el_bloqueo_pasa_solo_sin_tecla_con_4c_o_55() {
        // 4.1: [2] 0 with [3] 0x4C (take or renew the lock) or 0x55 (end it), the signature and nothing after [7]
        for x in BLOQUEO_TECLADO {
            let mut v = tecla(9, 0);
            v[3] = x;
            assert_eq!(&informe_de(&v).unwrap()[..], &v[..], "[3] = {x:#04x}");
            // with a key it does not pass
            for codigo in 1u8..=255 {
                let mut w = v.clone();
                w[2] = codigo;
                assert!(informe_de(&w).is_err(), "código {codigo} con [3] = {x:#04x}");
            }
            // with a byte after [7], or another signature, neither
            for k in 8..INFORME {
                let mut w = v.clone();
                w[k] = 1;
                assert!(informe_de(&w).is_err());
            }
            let mut w = v.clone();
            w[5] ^= 1;
            assert!(informe_de(&w).is_err());
        }
        // any other [3] with no key: 0x42 (the boxes emptied) included
        for x in 1u8..=255 {
            if BLOQUEO_TECLADO.contains(&x) {
                continue;
            }
            let mut v = tecla(1, 0);
            v[3] = x;
            assert!(informe_de(&v).is_err(), "[3] = {x:#04x}");
        }
    }

    #[test]
    fn la_tecla_pasa_solo_con_los_ocho_codigos() {
        // the eight codes, with any sequence, keep their bytes as sent
        for codigo in TECLAS_PERMITIDAS {
            for secuencia in [0u8, 1, 0x7f, 0xff] {
                let v = tecla(secuencia, codigo);
                assert_eq!(&informe_de(&v).unwrap()[..], &v[..], "código {codigo}");
                // the head alone (8 bytes) is padded with zeros and passes too
                assert!(informe_de(&v[..8]).is_ok(), "código {codigo} en 8 bytes");
            }
        }
        // every other code is refused (13 left, 2 AUTO, 7 and 20 PRM, 9 and 21 SAVE, 10 MENU, 16 AUTO held, 22 MENU held…)
        for codigo in 0u8..=255 {
            if TECLAS_PERMITIDAS.contains(&codigo) {
                continue;
            }
            assert_eq!(informe_de(&tecla(1, codigo)).unwrap_err(), RECHAZO, "código {codigo}");
        }
    }

    #[test]
    fn la_tecla_no_pasa_con_otra_firma_ni_con_bytes_de_mas() {
        // [3] must be 0
        for x in 1u8..=255 {
            let mut v = tecla(1, 14);
            v[3] = x;
            assert!(informe_de(&v).is_err());
        }
        // each byte of the signature, changed, and the signature's bytes in the other order
        for k in 4..8 {
            let mut v = tecla(1, 4);
            v[k] ^= 0x01;
            assert!(informe_de(&v).is_err(), "firma, byte {k}");
        }
        let mut v = tecla(1, 4);
        v[4..8].copy_from_slice(&[0x31, 0x59, 0x45, 0x4B]);
        assert!(informe_de(&v).is_err());
        // any byte after [7] that is not zero
        for k in 8..INFORME {
            let mut v = tecla(1, 15);
            v[k] = 1;
            assert!(informe_de(&v).is_err(), "byte {k}");
        }
        // too short to carry its signature
        for largo in 1..8 {
            assert!(informe_de(&tecla(1, 0)[..largo]).is_err(), "{largo} bytes");
        }
        // the frequency's or the read's arguments do not make a key order pass
        assert!(informe_de(&peticion(ORDEN_TECLA, 0, 400)).is_err());
        assert!(informe_de(&peticion(ORDEN_TECLA, 14, DIR_TABLA_ONDA)).is_err());
    }

    #[test]
    fn ninguna_otra_orden_pasa() {
        for orden in 0u8..=255 {
            if matches!(orden, ORDEN_INFO | ORDEN_SUSCRIBIR | ORDEN_ONDA | ORDEN_LEER | ORDEN_FRECUENCIA | ORDEN_TECLA) {
                continue;
            }
            // even with arguments that a wave or a read would accept
            assert!(informe_de(&peticion(orden, 1, 0)).is_err(), "orden {orden:#04x}");
            assert!(informe_de(&peticion(orden, 1, DIR_TABLA_ONDA)).is_err(), "orden {orden:#04x}");
            assert_eq!(informe_de(&[orden]).unwrap_err(), RECHAZO);
            // nor with a key order's signature and code
            let mut v = tecla(1, 14);
            v[0] = orden;
            assert!(informe_de(&v).is_err(), "orden {orden:#04x} con firma de tecla");
        }
    }

    #[test]
    fn el_nombre_distingue_el_enlace_de_otros_dispositivos_de_prueba() {
        assert!(es_el_enlace(Some("2C53T stock-link")));
        assert!(es_el_enlace(Some(" 2C53T stock-link ")));
        assert!(!es_el_enlace(Some("Some other pid.codes test device")));
        assert!(!es_el_enlace(Some("")));
        assert!(!es_el_enlace(None));
    }
}
