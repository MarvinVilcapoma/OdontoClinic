import { ChangeDetectionStrategy, Component, computed, inject, resource } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Icono, NombreIcono } from '../shared/icono';

/** Barra lateral del diseño (pantalla 1). En celular pasa a ser una barra superior. */
@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icono],
  template: `
    <div class="flex min-h-dvh flex-col md:flex-row">
      <aside class="flex flex-col gap-3 border-lateral-borde bg-lateral px-3 md:border-r pt-3 pb-2 text-lateral-claro md:sticky md:top-0 md:h-dvh md:w-[248px] md:shrink-0 md:gap-7 md:px-4 md:py-6">
        <div class="flex items-center gap-2.5 px-2">
          <app-icono nombre="diente" [tamano]="28" [grosor]="1.8" class="text-acento" />
          <span class="font-display text-[19px] font-bold text-lateral-claro">OdontoClinic</span>
          <!-- En celular, el acceso a la cuenta va arriba a la derecha -->
          <a routerLink="/cuenta" class="ml-auto flex size-10 items-center justify-center rounded-full bg-acento text-[13px] font-semibold text-lateral no-underline md:hidden"
             [attr.aria-label]="'Mi cuenta: ' + nombre()">{{ iniciales() }}</a>
        </div>

        <nav aria-label="Menú principal" class="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 md:mx-0 md:flex-col md:overflow-visible md:px-0">
          @for (item of menu(); track item.ruta) {
            <a [routerLink]="item.ruta" routerLinkActive="!bg-lateral-activo !text-lateral-claro font-medium"
               [routerLinkActiveOptions]="{ exact: item.ruta === '/' }"
               class="flex min-h-11 shrink-0 items-center gap-2.5 rounded-lg px-3 text-sm text-lateral-texto no-underline hover:bg-lateral-activo hover:text-lateral-claro">
              <app-icono [nombre]="item.icono" />
              {{ item.texto }}
            </a>
          }
        </nav>

        <div class="hidden items-center gap-2.5 border-t border-lateral-borde p-3 md:mt-auto md:flex">
          <a routerLink="/cuenta" class="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg no-underline hover:opacity-90" title="Mi cuenta">
            <div class="flex size-[34px] shrink-0 items-center justify-center rounded-full bg-acento text-[13px] font-semibold text-lateral">
              {{ iniciales() }}
            </div>
            <div class="flex min-w-0 flex-col">
              <span class="truncate text-[13px] font-medium text-lateral-claro">{{ nombre() }}</span>
              <span class="text-xs capitalize text-lateral-texto">{{ rol() }}</span>
            </div>
          </a>
          <button type="button" (click)="salir()" aria-label="Cerrar sesión" title="Cerrar sesión"
                  class="flex size-10 cursor-pointer items-center justify-center rounded-lg text-lateral-texto hover:bg-lateral-activo hover:text-lateral-claro">
            <app-icono nombre="salir" />
          </button>
        </div>
      </aside>

      <main class="min-w-0 flex-1 px-4 py-6 sm:px-10 sm:py-8">
        <div class="mx-auto max-w-[1100px]">
          <router-outlet />
        </div>
        <button type="button" (click)="salir()" class="btn-secundario mx-auto mt-10 flex w-full max-w-xs md:hidden">
          <app-icono nombre="salir" /> Cerrar sesión
        </button>
      </main>
    </div>
  `,
})
export class Shell {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);

  private readonly yo = resource({ loader: () => this.api.me() });

  protected readonly menu = computed(() => {
    const m: { ruta: string; texto: string; icono: NombreIcono }[] = [
      { ruta: '/', texto: 'Historias clínicas', icono: 'historias' },
      { ruta: '/pacientes', texto: 'Pacientes', icono: 'pacientes' },
      { ruta: '/formatos', texto: 'Formatos', icono: 'formatos' },
    ];
    if (this.yo.value()?.rol === 'admin') {
      m.push({ ruta: '/usuarios', texto: 'Usuarios', icono: 'usuarios' });
      m.push({ ruta: '/centro', texto: 'Centro y logo', icono: 'centro' });
    }
    return m;
  });

  protected readonly nombre = computed(() => this.yo.value()?.nombreCompleto || this.auth.correo());
  protected readonly rol = computed(() => this.yo.value()?.rol ?? '');
  protected readonly iniciales = computed(() =>
    this.nombre()
      .split(/[\s@.]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join(''),
  );

  protected async salir(): Promise<void> {
    await this.auth.salir();
    this.api.olvidarSesion();
    await this.router.navigate(['/ingresar']);
  }
}
