// 2.5 (point 3, app25b): what the full-screen bench view asks of the platform — that the screen does not switch off
// while it is open (the Screen Wake Lock API, where the platform has it) and, on request, the system's full screen
// (the Fullscreen API). Neither is assumed: the view says what this device allowed. A wake lock is released by the
// browser whenever the page is hidden, so it is asked again each time the page comes back while the view is open.
// 3.0 (app30d): in the Android app the screen is kept on natively instead — the window's FLAG_KEEP_SCREEN_ON, through
// the command `pantalla` of the app's plugin (src-tauri/plugins/fnirsi, FnirsiPlugin.kt) — set when the view opens and
// each time the page comes back, cleared when it closes and when the page is hidden. If the plugin refuses, the Wake
// Lock API is tried as before, and a refusal of both is said as a refusal.

export type EstadoVela = 'sin-pedir' | 'activa' | 'no-disponible' | 'rechazada';
/** How the screen is being kept on: the Android window's flag, or the Screen Wake Lock API. */
export type ViaVela = 'android' | 'wake-lock' | null;

/** Sets (true) or clears (false) the native keep-screen-on; rejects when the platform refuses it. */
export type PantallaNativa = (encendida: boolean) => Promise<void>;

/** The Android app's native keep-screen-on, or null anywhere else (the browser, the desktop app). */
export function pantallaNativa(): PantallaNativa | null {
  if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window) || !/Android/i.test(navigator.userAgent)) return null;
  return async (encendida) => {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('plugin:fnirsi|pantalla', { encendida });
  };
}

interface Centinela {
  released: boolean;
  release(): Promise<void>;
  addEventListener(tipo: 'release', f: () => void): void;
}
interface ConVela {
  wakeLock?: { request(tipo: 'screen'): Promise<Centinela> };
}

/** Keeps the screen on while `activa` is called and until `soltar`. One per open view. */
export class Vela {
  estado = $state<EstadoVela>('sin-pedir');
  via = $state<ViaVela>(null);
  private centinela: Centinela | null = null;
  /** The native flag is set (as far as the app knows: the last call that set it succeeded and none cleared it). */
  private nativaPuesta = false;
  private quiere = false;
  private readonly alVolver = () => {
    if (!this.quiere) return;
    if (document.visibilityState === 'hidden') {
      // (the native flag is not released by the system as a wake lock is: cleared here, set again on return)
      if (this.nativaPuesta) void this.quitarNativa();
      return;
    }
    if (document.visibilityState === 'visible' && !this.centinela && !this.nativaPuesta) void this.pedir();
  };

  /** `nativa`: the platform's own keep-screen-on (pantallaNativa(); the tests pass their own). */
  constructor(private readonly nativa: PantallaNativa | null = pantallaNativa()) {}

  /** Asks for the wake lock and keeps asking each time the page comes back. */
  async mantener(): Promise<void> {
    this.quiere = true;
    document.addEventListener('visibilitychange', this.alVolver);
    await this.pedir();
  }

  private async pedir(): Promise<void> {
    let nativaRechazada = false;
    if (this.nativa) {
      try {
        await this.nativa(true);
        if (!this.quiere) {
          // (closed while it was being set)
          await this.nativa(false).catch(() => undefined);
          return;
        }
        this.nativaPuesta = true;
        this.estado = 'activa';
        this.via = 'android';
        return;
      } catch {
        nativaRechazada = true;
      }
    }
    const wl = (navigator as Navigator & ConVela).wakeLock;
    if (!wl || typeof wl.request !== 'function') {
      this.estado = nativaRechazada ? 'rechazada' : 'no-disponible';
      this.via = null;
      return;
    }
    try {
      const c = await wl.request('screen');
      if (!this.quiere) {
        void c.release().catch(() => undefined);
        return;
      }
      this.centinela = c;
      this.estado = 'activa';
      this.via = 'wake-lock';
      c.addEventListener('release', () => {
        if (this.centinela === c) this.centinela = null;
        // (released by the page being hidden: asked again when it comes back)
      });
    } catch {
      this.estado = 'rechazada';
      this.via = null;
    }
  }

  private async quitarNativa(): Promise<void> {
    this.nativaPuesta = false;
    await this.nativa?.(false).catch(() => undefined);
  }

  async soltar(): Promise<void> {
    this.quiere = false;
    document.removeEventListener('visibilitychange', this.alVolver);
    const c = this.centinela;
    this.centinela = null;
    if (c && !c.released) await c.release().catch(() => undefined);
    if (this.nativaPuesta) await this.quitarNativa();
    this.estado = 'sin-pedir';
    this.via = null;
  }
}

/** What the view says about the wake lock. */
export function textoVela(e: EstadoVela): string {
  switch (e) {
    case 'activa':
      return 'La pantalla no se apagará mientras esta vista esté abierta.';
    case 'no-disponible':
      return 'Este dispositivo no deja a la aplicación mantener la pantalla encendida: puede que se apague según sus ajustes.';
    case 'rechazada':
      return 'El sistema no ha dejado mantener la pantalla encendida (por ejemplo, con el ahorro de batería): puede que se apague según sus ajustes.';
    default:
      return '';
  }
}

/** The platform offers the system's full screen for an element. */
export function hayPantallaCompleta(): boolean {
  return typeof document !== 'undefined' && !!document.fullscreenEnabled && typeof document.documentElement.requestFullscreen === 'function';
}
