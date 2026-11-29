import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MenuLateral } from '../core/menu';

/** Botón hamburguesa: en laptop pliega/despliega la barra lateral; en celular abre el menú. */
@Component({
  selector: 'app-boton-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <button type="button" id="boton-menu"
            class="-ml-1 grid size-11 shrink-0 cursor-pointer place-items-center rounded-[10px] text-tinta-2 transition-colors hover:bg-fondo hover:text-tinta"
            [attr.aria-label]="etiqueta()" aria-controls="menu-movil" [attr.aria-expanded]="menu.abierto()" [title]="etiqueta()"
            (click)="menu.alternar()">
      <span class="relative block h-4 w-5" aria-hidden="true">
        <span class="absolute left-0 top-0 h-0.5 w-5 rounded bg-current transition-transform duration-200"></span>
        <span class="absolute left-0 top-[7px] h-0.5 rounded bg-current transition-[width] duration-200"
              [class]="menu.plegado() ? 'w-3.5' : 'w-5'"></span>
        <span class="absolute left-0 top-[14px] h-0.5 w-5 rounded bg-current transition-transform duration-200"></span>
      </span>
    </button>
  `,
})
export class BotonMenu {
  protected readonly menu = inject(MenuLateral);
  protected etiqueta(): string {
    return this.menu.plegado() ? 'Mostrar menú' : 'Menú';
  }
}
