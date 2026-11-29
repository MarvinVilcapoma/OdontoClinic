import { Injectable, signal } from '@angular/core';

/**
 * Pantalla de carga a pantalla completa (por ejemplo, justo después de ingresar,
 * mientras se carga el perfil y la primera página). Se muestra al menos un instante
 * para que no parpadee y se oculta sola si algo tarda demasiado.
 */
@Injectable({ providedIn: 'root' })
export class Carga {
  readonly visible = signal(false);
  readonly mensaje = signal('');
  private desde = 0;
  private limite?: ReturnType<typeof setTimeout>;

  mostrar(mensaje = 'Cargando…'): void {
    this.mensaje.set(mensaje);
    this.desde = Date.now();
    this.visible.set(true);
    clearTimeout(this.limite);
    this.limite = setTimeout(() => this.visible.set(false), 12000);
  }

  ocultar(): void {
    if (!this.visible()) return;
    clearTimeout(this.limite);
    const espera = Math.max(0, 700 - (Date.now() - this.desde));
    setTimeout(() => this.visible.set(false), espera);
  }
}
