import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Auth } from '../../core/auth';
import { Carga } from '../../core/carga';
import { Icono } from '../../shared/icono';

@Component({
  selector: 'app-ingresar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, Icono],
  template: `
    <div class="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <!-- Panel de marca (solo en pantallas grandes) -->
      <aside class="relative hidden overflow-hidden bg-lateral p-10 text-lateral-claro lg:flex lg:flex-col">
        <div aria-hidden="true" class="pointer-events-none absolute inset-0
             bg-[radial-gradient(45%_40%_at_25%_20%,color-mix(in_srgb,var(--color-acento)_18%,transparent),transparent_70%),radial-gradient(40%_35%_at_80%_90%,color-mix(in_srgb,var(--color-acento)_10%,transparent),transparent_70%)]"></div>
        <div class="relative flex items-center gap-2.5">
          <app-icono nombre="diente" [tamano]="30" [grosor]="1.8" class="text-acento" />
          <span class="font-display text-[22px] font-bold">OdontoClinic</span>
        </div>

        <div class="relative m-auto flex max-w-md flex-col items-center text-center">
          <div class="mb-8 grid size-40 place-items-center rounded-[40px] bg-acento/10 ring-1 ring-acento/20">
            <div class="grid size-24 place-items-center rounded-[28px] bg-acento/15 text-acento">
              <app-icono nombre="diente" [tamano]="56" [grosor]="1.4" />
            </div>
          </div>
          <h2 class="font-display text-2xl font-semibold">Historias clínicas, sin papeleo</h2>
          <p class="mt-2 text-sm leading-relaxed text-lateral-texto">
            Filiación, odontogramas, firmas y el PDF oficial del centro, desde la computadora o el celular.
          </p>
        </div>

        <p class="relative text-xs text-lateral-texto">© {{ anio }} OdontoClinic</p>
      </aside>

      <!-- Formulario -->
      <main class="flex items-center justify-center bg-fondo px-4 py-10 sm:px-8">
        <div class="w-full max-w-[400px]">
          <div class="mb-8 flex items-center justify-center gap-2.5 lg:hidden">
            <app-icono nombre="diente" [tamano]="30" [grosor]="1.8" class="text-marca" />
            <span class="font-display text-[22px] font-bold">OdontoClinic</span>
          </div>

          <p class="text-xs font-semibold uppercase tracking-[.08em] text-marca">
            {{ modo() === 'ingresar' ? 'Sistema de historias clínicas' : 'Nuevo operador' }}
          </p>
          <h1 class="mt-1.5 font-display text-[28px] font-semibold leading-tight">
            {{ modo() === 'ingresar' ? 'Bienvenido de nuevo' : 'Crear cuenta' }}
          </h1>
          <p class="mt-1.5 text-sm text-gris">
            {{ modo() === 'ingresar' ? 'Ingresa con tu usuario del centro odontológico.' : 'Regístrate como operador.' }}
          </p>

          <form class="mt-8 flex flex-col gap-5" (ngSubmit)="enviar()">
            @if (modo() === 'registro') {
              <label class="etiqueta">Nombre completo
                <input class="entrada" name="nombre" [(ngModel)]="nombre" required autocomplete="name" />
              </label>
            }

            <label class="etiqueta">{{ modo() === 'ingresar' ? 'Usuario o correo' : 'Usuario' }}
              <div class="relative">
                <app-icono nombre="usuario" [tamano]="17" class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gris" />
                <input class="entrada pl-10" name="usuario" [(ngModel)]="usuario" required autocomplete="username"
                       autocapitalize="none" spellcheck="false" [placeholder]="modo() === 'ingresar' ? 'ej. ana.perez' : 'ej. ana.perez'" />
              </div>
              @if (modo() === 'registro') {
                <span class="text-xs font-normal text-gris">3 a 30 caracteres: letras minúsculas, números, punto o guion.</span>
              }
            </label>

            @if (modo() === 'registro') {
              <label class="etiqueta">Correo electrónico <span class="font-normal text-gris">(opcional)</span>
                <input class="entrada" type="email" name="correo" [(ngModel)]="correo" autocomplete="email" />
              </label>
            }

            <label class="etiqueta">Contraseña
              <div class="relative">
                <app-icono nombre="candado" [tamano]="17" class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gris" />
                <input class="entrada pl-10 pr-12" [type]="verClave() ? 'text' : 'password'" name="clave" [(ngModel)]="clave" required
                       placeholder="••••••••" [attr.autocomplete]="modo() === 'ingresar' ? 'current-password' : 'new-password'" />
                <button type="button" class="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center rounded-r-[10px] text-gris hover:text-tinta"
                        [attr.aria-label]="verClave() ? 'Ocultar contraseña' : 'Mostrar contraseña'" (click)="verClave.set(!verClave())">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />
                    @if (verClave()) { <path d="M3 3l18 18" /> }
                  </svg>
                </button>
              </div>
            </label>
            @if (modo() === 'registro') {
              <label class="etiqueta">Repite la contraseña
                <input class="entrada" [type]="verClave() ? 'text' : 'password'" name="clave2" [(ngModel)]="clave2" required autocomplete="new-password" />
              </label>
            }

            @if (error()) {
              <p role="alert" class="flex items-start gap-2 rounded-[10px] border border-error/20 bg-[#FDECEA] px-3 py-2.5 text-sm text-error">
                <app-icono nombre="alerta" [tamano]="16" class="mt-0.5" /> {{ error() }}
              </p>
            }

            <button type="submit" class="btn-primario mt-1 w-full" [disabled]="cargando()">
              @if (cargando()) {
                <span class="giro size-4!" aria-hidden="true"></span> Verificando…
              } @else {
                <app-icono nombre="entrar" [tamano]="18" /> {{ modo() === 'ingresar' ? 'Iniciar sesión' : 'Crear cuenta' }}
              }
            </button>
          </form>

          @if (registroAbierto()) {
            <p class="mt-6 text-center text-sm text-gris">
              @if (modo() === 'ingresar') {
                ¿No tienes cuenta?
                <button type="button" class="min-h-11 cursor-pointer font-medium text-marca underline" (click)="cambiar('registro')">Regístrate</button>
              } @else {
                ¿Ya tienes cuenta?
                <button type="button" class="min-h-11 cursor-pointer font-medium text-marca underline" (click)="cambiar('ingresar')">Ingresa</button>
              }
            </p>
          } @else {
            <p class="mt-6 text-center text-[13px] text-gris">¿No tienes usuario? Pídelo al administrador del centro.</p>
          }
          <p class="mt-10 text-center text-xs text-gris lg:hidden">© {{ anio }} OdontoClinic</p>
        </div>
      </main>
    </div>
  `,
})
export class Ingresar {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly carga = inject(Carga);

  protected readonly anio = new Date().getFullYear();
  protected readonly modo = signal<'ingresar' | 'registro'>('ingresar');
  protected readonly cargando = signal(false);
  protected readonly error = signal('');
  protected readonly verClave = signal(false);
  protected readonly registroAbierto = signal(false);
  protected nombre = '';
  protected usuario = '';
  protected correo = '';
  protected clave = '';
  protected clave2 = '';

  constructor() {
    this.auth.configuracion().then((c) => this.registroAbierto.set(c.registroAbierto));
  }

  protected cambiar(m: 'ingresar' | 'registro'): void {
    this.modo.set(m);
    this.error.set('');
  }

  protected async enviar(): Promise<void> {
    this.error.set('');
    const usuario = this.usuario.trim().toLowerCase();
    if (!usuario || !this.clave) {
      this.error.set('Escribe tu usuario y contraseña.');
      return;
    }
    if (this.modo() === 'registro') {
      if (!this.nombre.trim()) return this.error.set('Escribe tu nombre completo.');
      if (!/^[a-z0-9._-]{3,30}$/.test(usuario))
        return this.error.set('El usuario debe tener de 3 a 30 caracteres: letras minúsculas, números, punto, guion o guion bajo.');
      if (this.clave.length < 8) return this.error.set('La contraseña debe tener al menos 8 caracteres.');
      if (this.clave !== this.clave2) return this.error.set('Las contraseñas no coinciden.');
    }

    this.cargando.set(true);
    try {
      if (this.modo() === 'ingresar') await this.auth.ingresar(usuario, this.clave);
      else
        await this.auth.registrar({ nombre: this.nombre.trim(), usuario, correo: this.correo.trim() || null, clave: this.clave });
      // Pantalla de carga hasta que el panel tenga el perfil (la oculta el Shell).
      this.carga.mostrar('Preparando tu espacio de trabajo…');
      if (!(await this.router.navigate(['/']))) this.carga.ocultar();
    } catch (e) {
      this.carga.ocultar();
      this.error.set(e instanceof Error ? e.message : 'No se pudo completar la operación.');
    } finally {
      this.cargando.set(false);
    }
  }
}
