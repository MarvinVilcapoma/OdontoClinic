import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Carga } from './core/carga';
import { Icono } from './shared/icono';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, Icono],
  template: `
    <router-outlet />
    @if (carga.visible()) {
      <div class="arranque animate-[aparecer_.2s_ease-out]" [class.saliendo]="carga.saliendo()" role="status" aria-live="polite">
        <div class="arranque-logo"><app-icono nombre="diente" [tamano]="34" [grosor]="1.8" /></div>
        <div class="arranque-nombre">OdontoClinic</div>
        <div class="arranque-barra"></div>
        <p class="font-sans text-sm text-lateral-texto">{{ carga.mensaje() }}</p>
      </div>
    }
  `,
})
export class App {
  protected readonly carga = inject(Carga);
}
