// 2.5 (point 3, app25b): what the full-screen bench view asks of the platform — that the screen does not switch off
// while it is open (the Screen Wake Lock API, where the platform has it) and, on request, the system's full screen
// (the Fullscreen API). Neither is assumed: the view says what this device allowed. A wake lock is released by the
// browser whenever the page is hidden, so it is asked again each time the page comes back while the view is open.

export type EstadoVela = 'sin-pedir' | 'activa' | 'no-disponible' | 'rechazada';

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
  private centinela: Centinela | null = null;
  private quiere = false;
  private readonly alVolver = () => {
    if (this.quiere && document.visibilityState === 'visible' && !this.centinela) void this.pedir();
  };

  /** Asks for the wake lock and keeps asking each time the page comes back. */
  async mantener(): Promise<void> {
    this.quiere = true;
    document.addEventListener('visibilitychange', this.alVolver);
    await this.pedir();
  }

  private async pedir(): Promise<void> {
    const wl = (navigator as Navigator & ConVela).wakeLock;
    if (!wl || typeof wl.request !== 'function') {
      this.estado = 'no-disponible';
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
      c.addEventListener('release', () => {
        if (this.centinela === c) this.centinela = null;
        // (released by the page being hidden: asked again when it comes back)
      });
    } catch {
      this.estado = 'rechazada';
    }
  }

  async soltar(): Promise<void> {
    this.quiere = false;
    document.removeEventListener('visibilitychange', this.alVolver);
    const c = this.centinela;
    this.centinela = null;
    if (c && !c.released) await c.release().catch(() => undefined);
    this.estado = 'sin-pedir';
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
