import { Injectable, signal } from '@angular/core';

export type IdTema = 'turquesa' | 'rosa-claro' | 'rosa-oscuro' | 'azul' | 'lavanda' | 'grafito';

export interface Tema {
  id: IdTema;
  nombre: string;
  /** Colores de muestra: lateral, marca y fondo. */
  muestra: [string, string, string];
}

export const TEMAS: Tema[] = [
  { id: 'turquesa', nombre: 'Turquesa', muestra: ['#0F2A30', '#0E6B66', '#F4F7F7'] },
  { id: 'rosa-claro', nombre: 'Rosa claro', muestra: ['#FFFFFF', '#C2185B', '#FFF6F9'] },
  { id: 'rosa-oscuro', nombre: 'Rosa oscuro', muestra: ['#4A0E2B', '#AD1457', '#FBF2F5'] },
  { id: 'azul', nombre: 'Azul', muestra: ['#0F1E3D', '#1D4ED8', '#F4F7FC'] },
  { id: 'lavanda', nombre: 'Lavanda', muestra: ['#24124A', '#6D28D9', '#F8F5FD'] },
  { id: 'grafito', nombre: 'Grafito', muestra: ['#111827', '#334155', '#F5F6F8'] },
];

const CLAVE = 'odontoclinic.tema';

function leer(): IdTema {
  try {
    const t = localStorage.getItem(CLAVE) as IdTema | null;
    return t && TEMAS.some((x) => x.id === t) ? t : 'turquesa';
  } catch {
    return 'turquesa';
  }
}

function aplicar(t: IdTema): void {
  const raiz = document.documentElement;
  if (t === 'turquesa') delete raiz.dataset['tema'];
  else raiz.dataset['tema'] = t;
}

/** Aplica el tema guardado antes de que Angular dibuje (se llama en main.ts). */
export function aplicarTemaGuardado(): void {
  aplicar(leer());
}

/** Tema de colores de la interfaz. Se guarda en este navegador (no cambia el PDF). */
@Injectable({ providedIn: 'root' })
export class Temas {
  readonly actual = signal<IdTema>(leer());

  elegir(t: IdTema): void {
    this.actual.set(t);
    aplicar(t);
    try {
      localStorage.setItem(CLAVE, t);
    } catch {
      // Sin almacenamiento (modo privado): el tema vale solo para esta visita.
    }
  }
}
