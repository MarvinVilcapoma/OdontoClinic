import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Carga } from '../core/carga';
import { Icono, NombreIcono } from '../shared/icono';

interface ItemMenu {
  ruta: string;
  texto: string;
  icono: NombreIcono;
}

/**
 * Estructura del panel: barra lateral fija en laptop y menú hamburguesa (cajón lateral) en celular y tablet.
 */
@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NgTemplateOutlet, Icono],
  host: { '(document:keydown.escape)': 'cerrarMenu(true)' },
  template: `
    <ng-template #navegacion>
      <div class="flex h-full flex-col">
        <div class="flex h-16 shrink-0 items-center gap-2.5 px-5">
          <span class="grid size-9 place-items-center rounded-[10px] bg-acento/15 text-acento">
            <app-icono nombre="diente" [tamano]="22" [grosor]="1.8" />
          </span>
          <span class="font-display text-[19px] font-bold text-lateral-claro">OdontoClinic</span>
        </div>

        <nav aria-label="Menú principal" class="flex flex-1 flex-col gap-1 overflow-y-auto px-3 pt-4">
          <p class="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[.08em] text-lateral-texto/80">Menú</p>
          @for (item of menu(); track item.ruta) {
            <a [routerLink]="item.ruta" routerLinkActive="activo" [routerLinkActiveOptions]="{ exact: item.ruta === '/' }"
               class="enlace group relative flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-sm text-lateral-texto no-underline transition-colors
                      hover:bg-lateral-activo hover:text-lateral-claro">
              <app-icono [nombre]="item.icono" [tamano]="19" />
              {{ item.texto }}
            </a>
          }
        </nav>

        <div class="m-3 rounded-xl border border-lateral-borde p-2">
          <a routerLink="/cuenta" class="flex min-h-11 items-center gap-2.5 rounded-lg p-1.5 no-underline hover:bg-lateral-activo" title="Mi cuenta">
            <span class="grid size-9 shrink-0 place-items-center rounded-full bg-acento text-[13px] font-semibold text-lateral">{{ iniciales() }}</span>
            <span class="flex min-w-0 flex-col">
              <span class="truncate text-[13px] font-medium text-lateral-claro">{{ nombre() }}</span>
              <span class="text-xs capitalize text-lateral-texto">{{ rol() || '…' }}</span>
            </span>
          </a>
          <button type="button" (click)="salir()"
                  class="mt-1 flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-sm text-lateral-texto hover:bg-lateral-activo hover:text-lateral-claro">
            <app-icono nombre="salir" [tamano]="18" /> Cerrar sesión
          </button>
        </div>
      </div>
    </ng-template>

    <div class="min-h-dvh lg:pl-[260px]">
      <!-- Laptop: barra lateral fija -->
      <aside class="fixed inset-y-0 left-0 z-30 hidden w-[260px] border-r border-lateral-borde bg-lateral lg:block">
        <ng-container [ngTemplateOutlet]="navegacion" />
      </aside>

      <!-- Celular y tablet: cajón con menú hamburguesa -->
      @if (menuAbierto()) {
        <div class="fixed inset-0 z-40 bg-[#0b1220]/55 backdrop-blur-[2px] animate-[aparecer_.15s_ease-out] lg:hidden" aria-hidden="true" (click)="cerrarMenu()"></div>
      }
      <aside id="menu-movil" #cajon
             class="fixed inset-y-0 left-0 z-50 w-[min(300px,86vw)] bg-lateral shadow-2xl transition-transform duration-200 ease-out lg:hidden"
             [class.-translate-x-full]="!menuAbierto()" [attr.inert]="menuAbierto() ? null : ''"
             role="dialog" aria-modal="true" aria-label="Menú">
        <button type="button" class="absolute right-3 top-3 grid size-10 cursor-pointer place-items-center rounded-lg text-lateral-texto hover:bg-lateral-activo hover:text-lateral-claro"
                aria-label="Cerrar menú" (click)="cerrarMenu(true)">
          <app-icono nombre="cerrar" [tamano]="20" />
        </button>
        <ng-container [ngTemplateOutlet]="navegacion" />
      </aside>

      <!-- Barra superior -->
      <header class="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-borde bg-white/85 px-4 backdrop-blur supports-[backdrop-filter]:bg-white/75 sm:px-6 lg:px-10">
        <button #hamburguesa type="button" class="-ml-1 grid size-11 cursor-pointer place-items-center rounded-[10px] text-tinta-2 hover:bg-fondo lg:hidden"
                aria-label="Abrir menú" aria-controls="menu-movil" [attr.aria-expanded]="menuAbierto()" (click)="abrirMenu()">
          <app-icono nombre="menu" [tamano]="22" />
        </button>
        <a routerLink="/" class="flex items-center gap-2 no-underline lg:hidden" aria-label="OdontoClinic, inicio">
          <app-icono nombre="diente" [tamano]="22" [grosor]="1.8" class="text-marca" />
          <span class="font-display text-[17px] font-bold text-tinta">OdontoClinic</span>
        </a>
        <p class="hidden min-w-0 items-center gap-2 text-sm text-gris lg:flex">
          <span>OdontoClinic</span>
          <span aria-hidden="true" class="text-borde-2">/</span>
          <span class="truncate font-medium text-tinta">{{ seccion() }}</span>
        </p>
        <a routerLink="/cuenta" class="ml-auto flex items-center gap-2.5 rounded-full py-1 pl-1 pr-1 no-underline hover:bg-fondo sm:pr-3"
           [attr.aria-label]="'Mi cuenta: ' + nombre()">
          <span class="grid size-9 place-items-center rounded-full bg-marca text-[13px] font-semibold text-white">{{ iniciales() }}</span>
          <span class="hidden flex-col leading-tight sm:flex">
            <span class="max-w-[180px] truncate text-[13px] font-medium text-tinta">{{ nombre() }}</span>
            <span class="text-xs capitalize text-gris">{{ rol() }}</span>
          </span>
        </a>
      </header>

      <main class="px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
        <div class="mx-auto max-w-[1100px]">
          <router-outlet />
        </div>
      </main>
    </div>
  `,
  styles: `
    .enlace.activo {
      background: var(--color-lateral-activo);
      color: var(--color-lateral-claro);
      font-weight: 500;
    }
    .enlace.activo::before {
      content: '';
      position: absolute;
      left: -12px;
      top: 10px;
      bottom: 10px;
      width: 3px;
      border-radius: 0 3px 3px 0;
      background: var(--color-acento);
    }
    .enlace.activo app-icono { color: var(--color-acento); }
  `,
})
export class Shell {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly carga = inject(Carga);

  private readonly yo = resource({ loader: () => this.api.me() });
  private readonly cajon = viewChild<ElementRef<HTMLElement>>('cajon');
  private readonly hamburguesa = viewChild<ElementRef<HTMLButtonElement>>('hamburguesa');

  protected readonly menuAbierto = signal(false);
  private readonly url = signal(this.router.url);

  protected readonly menu = computed(() => {
    const m: ItemMenu[] = [
      { ruta: '/', texto: 'Historias clínicas', icono: 'historias' },
      { ruta: '/pacientes', texto: 'Pacientes', icono: 'pacientes' },
      { ruta: '/formatos', texto: 'Formatos', icono: 'formatos' },
    ];
    if (this.yo.value()?.rol === 'admin') {
      m.push({ ruta: '/usuarios', texto: 'Usuarios', icono: 'usuarios' });
      m.push({ ruta: '/centro', texto: 'Centro y logo', icono: 'centro' });
    }
    m.push({ ruta: '/cuenta', texto: 'Mi cuenta', icono: 'cuenta' });
    return m;
  });

  /** Nombre de la sección actual para la barra superior. */
  protected readonly seccion = computed(() => {
    const ruta = this.url().split(/[?#]/)[0];
    const item = this.menu().find((i) => (i.ruta === '/' ? ruta === '/' : ruta.startsWith(i.ruta)));
    if (item) return item.texto;
    if (ruta.startsWith('/historias')) return 'Historia clínica';
    return 'Historias clínicas';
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

  constructor() {
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((e) => {
        this.url.set((e as NavigationEnd).urlAfterRedirects);
        this.cerrarMenu();
      });

    // Al ingresar se muestra la pantalla de carga; se quita cuando ya está el perfil.
    effect(() => {
      if (!this.yo.isLoading()) this.carga.ocultar();
    });

    // Con el cajón abierto, la página de fondo no se desplaza.
    effect(() => {
      document.body.style.overflow = this.menuAbierto() ? 'hidden' : '';
    });
    inject(DestroyRef).onDestroy(() => (document.body.style.overflow = ''));
  }

  protected abrirMenu(): void {
    this.menuAbierto.set(true);
    setTimeout(() => this.cajon()?.nativeElement.querySelector<HTMLElement>('nav a')?.focus(), 50);
  }

  protected cerrarMenu(devolverFoco = false): void {
    if (!this.menuAbierto()) return;
    this.menuAbierto.set(false);
    if (devolverFoco) this.hamburguesa()?.nativeElement.focus();
  }

  protected async salir(): Promise<void> {
    this.cerrarMenu();
    await this.auth.salir();
    this.api.olvidarSesion();
    await this.router.navigate(['/ingresar']);
  }
}
