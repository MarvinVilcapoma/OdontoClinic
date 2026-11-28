import { ChangeDetectionStrategy, Component, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, mensajeError } from '../../core/api';

/** Mi cuenta: nombre y contraseña del usuario que ingresó. */
@Component({
  selector: 'app-cuenta',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  template: `
    <div class="flex max-w-[640px] flex-col gap-7">
      <header>
        <h1 class="font-display text-[30px] font-semibold">Mi cuenta</h1>
        @if (yo.value(); as y) {
          <p class="mt-1 text-sm text-gris">Usuario <strong>&#64;{{ y.usuario }}</strong> · rol {{ y.rol }}</p>
        }
      </header>

      <form class="tarjeta flex flex-col gap-4 p-5 sm:p-6" (ngSubmit)="guardarNombre()">
        <h2 class="font-display text-lg font-semibold">Datos</h2>
        <label class="etiqueta">Nombre completo (aparece en las historias y en el PDF)
          <input class="entrada" name="nombre" [(ngModel)]="nombre" required />
        </label>
        @if (avisoNombre()) { <p role="status" class="text-sm text-marca-texto">{{ avisoNombre() }}</p> }
        <button type="submit" class="btn-primario self-start" [disabled]="trabajando()">Guardar nombre</button>
      </form>

      <form class="tarjeta flex flex-col gap-4 p-5 sm:p-6" (ngSubmit)="cambiarClave()">
        <h2 class="font-display text-lg font-semibold">Contraseña</h2>
        <label class="etiqueta">Contraseña actual
          <input class="entrada" type="password" name="actual" [(ngModel)]="actual" autocomplete="current-password" />
        </label>
        <label class="etiqueta">Contraseña nueva
          <input class="entrada" type="password" name="nueva" [(ngModel)]="nueva" autocomplete="new-password" />
        </label>
        <label class="etiqueta">Repite la contraseña nueva
          <input class="entrada" type="password" name="nueva2" [(ngModel)]="nueva2" autocomplete="new-password" />
        </label>
        @if (avisoClave()) {
          <p role="status" class="text-sm" [class]="claveOk() ? 'text-marca-texto' : 'text-error'">{{ avisoClave() }}</p>
        }
        <button type="submit" class="btn-primario self-start" [disabled]="trabajando()">Cambiar contraseña</button>
      </form>
    </div>
  `,
})
export class Cuenta {
  private readonly api = inject(Api);
  protected readonly yo = resource({
    loader: async () => {
      const y = await this.api.me();
      this.nombre = y.nombreCompleto;
      return y;
    },
  });
  protected readonly trabajando = signal(false);
  protected readonly avisoNombre = signal('');
  protected readonly avisoClave = signal('');
  protected readonly claveOk = signal(false);
  protected nombre = '';
  protected actual = '';
  protected nueva = '';
  protected nueva2 = '';

  protected async guardarNombre(): Promise<void> {
    this.trabajando.set(true);
    try {
      await this.api.editarPerfil(this.nombre.trim());
      this.avisoNombre.set('Nombre actualizado.');
    } catch (e) {
      this.avisoNombre.set(mensajeError(e));
    } finally {
      this.trabajando.set(false);
    }
  }

  protected async cambiarClave(): Promise<void> {
    this.claveOk.set(false);
    if (this.nueva.length < 8) return this.avisoClave.set('La contraseña nueva debe tener al menos 8 caracteres.');
    if (this.nueva !== this.nueva2) return this.avisoClave.set('Las contraseñas nuevas no coinciden.');
    this.trabajando.set(true);
    try {
      await this.api.cambiarClave(this.actual, this.nueva);
      this.actual = this.nueva = this.nueva2 = '';
      this.claveOk.set(true);
      this.avisoClave.set('Contraseña cambiada.');
    } catch (e) {
      this.avisoClave.set(mensajeError(e));
    } finally {
      this.trabajando.set(false);
    }
  }
}
