import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Auth } from '../../core/auth';
import { Icono } from '../../shared/icono';

@Component({
  selector: 'app-ingresar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, Icono],
  template: `
    <div class="flex min-h-dvh items-center justify-center bg-lateral px-4 py-10">
      <div class="tarjeta w-full max-w-[420px] p-6 sm:p-8">
        <div class="mb-6 flex items-center gap-2.5">
          <app-icono nombre="diente" [tamano]="30" [grosor]="1.8" class="text-marca" />
          <span class="font-display text-[22px] font-bold">OdontoClinic</span>
        </div>

        <h1 class="font-display text-2xl font-semibold">{{ modo() === 'ingresar' ? 'Ingresar' : 'Crear cuenta' }}</h1>
        <p class="mt-1 text-sm text-gris">
          {{ modo() === 'ingresar' ? 'Usa tu usuario del centro odontológico.' : 'Regístrate como operador.' }}
        </p>

        <form class="mt-6 flex flex-col gap-4" (ngSubmit)="enviar()">
          @if (modo() === 'registro') {
            <label class="etiqueta">Nombre completo
              <input class="entrada" name="nombre" [(ngModel)]="nombre" required autocomplete="name" />
            </label>
            <label class="etiqueta">Usuario
              <input class="entrada" name="usuario" [(ngModel)]="usuario" required autocomplete="username"
                     autocapitalize="none" spellcheck="false" placeholder="ej. ana.perez" />
              <span class="text-xs font-normal text-gris-2">3 a 30 caracteres: letras minúsculas, números, punto o guion.</span>
            </label>
            <label class="etiqueta">Correo electrónico <span class="font-normal text-gris-2">(opcional)</span>
              <input class="entrada" type="email" name="correo" [(ngModel)]="correo" autocomplete="email" />
            </label>
          } @else {
            <label class="etiqueta">Usuario o correo
              <input class="entrada" name="usuario" [(ngModel)]="usuario" required autocomplete="username"
                     autocapitalize="none" spellcheck="false" />
            </label>
          }

          <label class="etiqueta">Contraseña
            <div class="relative">
              <input class="entrada pr-12" [type]="verClave() ? 'text' : 'password'" name="clave" [(ngModel)]="clave" required
                     [attr.autocomplete]="modo() === 'ingresar' ? 'current-password' : 'new-password'" />
              <button type="button" class="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center text-gris"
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
            <p role="alert" class="rounded-lg bg-[#FDECEA] px-3 py-2 text-sm text-error">{{ error() }}</p>
          }

          <button type="submit" class="btn-primario mt-2" [disabled]="cargando()">
            {{ cargando() ? 'Un momento…' : modo() === 'ingresar' ? 'Ingresar' : 'Crear cuenta' }}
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
      </div>
    </div>
  `,
})
export class Ingresar {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);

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
      await this.router.navigate(['/']);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'No se pudo completar la operación.');
    } finally {
      this.cargando.set(false);
    }
  }
}
