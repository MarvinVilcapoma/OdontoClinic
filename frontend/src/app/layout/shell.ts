import { NgTemplateOutlet } from '@angular/common';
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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, NavigationEnd, ResolveEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Carga } from '../core/carga';
import { MenuLateral } from '../core/menu';
import { BotonMenu } from '../shared/boton-menu';
import { Icono, NombreIcono } from '../shared/icono';

interface ItemMenu {
  ruta: string;
  texto: string;
  icono: NombreIcono;
}

/** Datos de ruta: `propiaBarra` = la página dibuja su propia barra superior (llenado, revisión…). */
function datosRuta(r: ActivatedRouteSnapshot): Record<string, unknown> {
  let d: Record<string, unknown> = {};
  for (let x: ActivatedRouteSnapshot | null = r; x; x = x.firstChild) d = { ...d, ...x.data };
  return d;
}

/**
 * Estructura del panel. Barra lateral en todas las páginas:
 * - Laptop: fija; el botón hamburguesa la pliega a solo iconos (más espacio para el formulario).
 * - Celular y tablet: cajón que abre el botón hamburguesa.
 */
@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NgTemplateOutlet, Icono, BotonMenu],
  host: { '(document:keydown.escape)': 'cerrarMenu(true)' },
  template: `
    <ng-template #navegacion let-compacto="compacto">
      <div class="flex h-full flex-col">
        <div class="flex h-16 shrink-0 items-center gap-2.5" [class]="compacto ? 'justify-center px-0' : 'px-5'">
          <span class="grid size-9 shrink-0 place-items-center rounded-[10px] bg-acento/15 text-acento">
            <app-icono nombre="diente" [tamano]="22" [grosor]="1.8" />
          </span>
          @if (!compacto) { <span class="truncate font-display text-[19px] font-bold text-lateral-claro">OdontoClinic</span> }
        </div>

        <nav aria-label="Menú principal" class="flex flex-1 flex-col gap-1 overflow-y-auto overflow-x-hidden pt-4" [class]="compacto ? 'px-2.5' : 'px-3'">
          @if (!compacto) {
            <p class="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[.08em] text-lateral-texto/80">Menú</p>
          }
          @for (item of menuItems(); track item.ruta) {
            <a [routerLink]="item.ruta" routerLinkActive="activo" [routerLinkActiveOptions]="{ exact: item.ruta === '/' }"
               [attr.title]="compacto ? item.texto : null" [attr.aria-label]="compacto ? item.texto : null"
               class="enlace relative flex min-h-11 items-center gap-3 rounded-[10px] text-sm text-lateral-texto no-underline transition-colors duration-150
                      hover:bg-lateral-activo hover:text-lateral-claro"
               [class]="compacto ? 'justify-center px-0' : 'px-3'">
              <app-icono [nombre]="item.icono" [tamano]="19" class="transition-transform duration-150 group-hover:scale-110" />
              @if (!compacto) { <span class="truncate">{{ item.texto }}</span> }
            </a>
          }
        </nav>

        <div class="m-3 rounded-xl border border-lateral-borde" [class]="compacto ? 'p-1.5' : 'p-2'">
          <a routerLink="/cuenta" class="flex min-h-11 items-center gap-2.5 rounded-lg p-1.5 no-underline hover:bg-lateral-activo"
             [class.justify-center]="compacto" title="Mi cuenta">
            <span class="grid size-9 shrink-0 place-items-center rounded-full bg-acento text-[13px] font-semibold text-lateral">{{ iniciales() }}</span>
            @if (!compacto) {
              <span class="flex min-w-0 flex-col">
                <span class="truncate text-[13px] font-medium text-lateral-claro">{{ nombre() }}</span>
                <span class="text-xs capitalize text-lateral-texto">{{ rol() || '…' }}</span>
              </span>
            }
          </a>
          <button type="button" (click)="salir()" title="Cerrar sesión" [attr.aria-label]="compacto ? 'Cerrar sesión' : null"
                  class="mt-1 flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-lg text-sm text-lateral-texto hover:bg-lateral-activo hover:text-lateral-claro"
                  [class]="compacto ? 'justify-center' : 'px-2.5'">
            <app-icono nombre="salir" [tamano]="18" /> @if (!compacto) { Cerrar sesión }
          </button>
        </div>
      </div>
    </ng-template>

    <div class="min-h-dvh transition-[padding] duration-200 ease-out" [class]="menu.plegado() ? 'lg:pl-[76px]' : 'lg:pl-[260px]'">
      <!-- Laptop: barra lateral fija (plegable) -->
      <aside class="fixed inset-y-0 left-0 z-30 hidden overflow-hidden border-r border-lateral-borde bg-lateral transition-[width] duration-200 ease-out lg:block"
             [class]="menu.plegado() ? 'w-[76px]' : 'w-[260px]'">
        <ng-container [ngTemplateOutlet]="navegacion" [ngTemplateOutletContext]="{ compacto: menu.plegado() }" />
      </aside>

      <!-- Celular y tablet: cajón -->
      @if (menu.abierto()) {
        <div class="fixed inset-0 z-40 bg-[#0b1220]/55 backdrop-blur-[2px] animate-[aparecer_.15s_ease-out] lg:hidden" aria-hidden="true" (click)="cerrarMenu()"></div>
      }
      <aside id="menu-movil" #cajon
             class="fixed inset-y-0 left-0 z-50 w-[min(300px,86vw)] bg-lateral shadow-2xl transition-transform duration-200 ease-out lg:hidden"
             [class.-translate-x-full]="!menu.abierto()" [attr.inert]="menu.abierto() ? null : ''"
             role="dialog" aria-modal="true" aria-label="Menú">
        <button type="button" class="absolute right-3 top-3 grid size-10 cursor-pointer place-items-center rounded-lg text-lateral-texto hover:bg-lateral-activo hover:text-lateral-claro"
                aria-label="Cerrar menú" (click)="cerrarMenu(true)">
          <app-icono nombre="cerrar" [tamano]="20" />
        </button>
        <ng-container [ngTemplateOutlet]="navegacion" [ngTemplateOutletContext]="{ compacto: false }" />
      </aside>

      <!-- Llenado, revisión, nueva historia…: la página trae su propia barra (con el botón de menú). -->
      @if (!propiaBarra()) {
        <header class="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-borde bg-white/85 px-4 backdrop-blur supports-[backdrop-filter]:bg-white/75 sm:px-6 lg:px-8">
          <app-boton-menu />
          <a routerLink="/" class="flex items-center gap-2 no-underline lg:hidden" aria-label="OdontoClinic, inicio">
            <app-icono nombre="diente" [tamano]="22" [grosor]="1.8" class="text-marca" />
            <span class="font-display text-[17px] font-bold text-tinta">OdontoClinic</span>
          </a>
          <p class="hidden min-w-0 items-center gap-2 text-sm text-gris lg:flex">
            <span>OdontoClinic</span>
            <span aria-hidden="true" class="text-borde-2">/</span>
            <span class="truncate font-medium text-tinta">{{ seccion() }}</span>
          </p>
          <a routerLink="/cuenta" class="ml-auto flex items-center gap-2.5 rounded-full p-1 no-underline transition-colors hover:bg-fondo sm:pr-3"
             [attr.aria-label]="'Mi cuenta: ' + nombre()">
            <span class="grid size-9 place-items-center rounded-full bg-marca text-[13px] font-semibold text-white">{{ iniciales() }}</span>
            <span class="hidden flex-col leading-tight sm:flex">
              <span class="max-w-[180px] truncate text-[13px] font-medium text-tinta">{{ nombre() }}</span>
              <span class="text-xs capitalize text-gris">{{ rol() }}</span>
            </span>
          </a>
        </header>
      }

      <main [class]="propiaBarra() ? '' : 'px-4 py-6 sm:px-6 sm:py-8 lg:px-8'">
        <div [class]="propiaBarra() ? '' : 'mx-auto max-w-[1440px]'">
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
      left: -10px;
      top: 10px;
      bottom: 10px;
      width: 3px;
      border-radius: 0 3px 3px 0;
      background: var(--color-acento);
    }
    .enlace.activo app-icono { color: var(--color-acento); }
    .enlace:hover app-icono { transform: scale(1.1); }
  `,
})
export class Shell {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly carga = inject(Carga);
  protected readonly menu = inject(MenuLateral);

  private readonly yo = resource({ loader: () => this.api.me() });
  private readonly cajon = viewChild<ElementRef<HTMLElement>>('cajon');

  private readonly url = signal(this.router.url);
  protected readonly propiaBarra = signal(!!datosRuta(this.router.routerState.snapshot.root)['propiaBarra']);

  protected readonly menuItems = computed(() => this.menuLista());

  protected readonly seccion = computed(() => {
    const ruta = this.url().split(/[?#]/)[0];
    const item = this.menuLista().find((i) => (i.ruta === '/' ? ruta === '/' : ruta.startsWith(i.ruta)));
    return item?.texto ?? 'Historias clínicas';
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
      .pipe(filter((e) => e instanceof ResolveEnd || e instanceof NavigationEnd), takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((e) => {
        if (e instanceof ResolveEnd) {
          // Antes de dibujar la página nueva, para que la barra no parpadee.
          this.propiaBarra.set(!!datosRuta(e.state.root)['propiaBarra']);
          return;
        }
        this.url.set((e as NavigationEnd).urlAfterRedirects);
        this.cerrarMenu();
      });

    // Al ingresar se muestra la pantalla de carga; se quita cuando ya está el perfil.
    effect(() => {
      if (!this.yo.isLoading()) this.carga.ocultar();
    });

    // Cajón abierto: foco en el primer enlace y la página de fondo no se desplaza.
    effect(() => {
      const abierto = this.menu.abierto();
      document.body.style.overflow = abierto ? 'hidden' : '';
      if (abierto) setTimeout(() => this.cajon()?.nativeElement.querySelector<HTMLElement>('nav a')?.focus(), 60);
    });
    inject(DestroyRef).onDestroy(() => {
      document.body.style.overflow = '';
      this.menu.abierto.set(false);
    });
  }

  private menuLista(): ItemMenu[] {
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
  }

  protected cerrarMenu(devolverFoco = false): void {
    if (!this.menu.abierto()) return;
    this.menu.abierto.set(false);
    if (devolverFoco) document.getElementById('boton-menu')?.focus();
  }

  protected async salir(): Promise<void> {
    this.cerrarMenu();
    await this.auth.salir();
    this.api.olvidarSesion();
    await this.router.navigate(['/ingresar']);
  }
}
