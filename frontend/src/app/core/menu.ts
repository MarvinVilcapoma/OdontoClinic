import { Injectable, signal } from '@angular/core';

const CLAVE = 'odontoclinic.menu-plegado';

function leer(): boolean {
  try {
    return localStorage.getItem(CLAVE) === '1';
  } catch {
    return false;
  }
}

/**
 * Menú lateral. El botón hamburguesa hace dos cosas según la pantalla:
 * - Laptop: pliega la barra (solo iconos) o la despliega. Se recuerda en este navegador.
 * - Celular y tablet: abre o cierra el cajón lateral.
 */
@Injectable({ providedIn: 'root' })
export class MenuLateral {
  readonly plegado = signal(leer());
  readonly abierto = signal(false);

  esLaptop(): boolean {
    return window.matchMedia('(min-width: 1024px)').matches;
  }

  alternar(): void {
    if (this.esLaptop()) {
      const v = !this.plegado();
      this.plegado.set(v);
      try {
        localStorage.setItem(CLAVE, v ? '1' : '0');
      } catch {
        // sin almacenamiento: vale solo para esta visita
      }
    } else this.abierto.set(!this.abierto());
  }
}
