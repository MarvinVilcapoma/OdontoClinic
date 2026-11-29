import { ChangeDetectionStrategy, Component, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, mensajeError } from '../../core/api';
import { TEMAS, Temas } from '../../core/tema';

/** Mi cuenta: nombre y contraseña del usuario que ingresó. */
@Component({
  selector: 'app-cuenta',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  template: `
    <div class="grid items-start gap-6 xl:grid-cols-2">
      <header class="xl:col-span-2">
        <h1 class="font-display text-[30px] font-semibold">Mi cuenta</h1>
        @if (yo.value(); as y) {
          <p class="mt-1 text-sm text-gris">Usuario <strong>&#64;{{ y.usuario }}</strong> · rol {{ y.rol }}</p>
        }
      </header>

      <div class="flex flex-col gap-6">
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

      <section class="tarjeta flex flex-col gap-4 p-5 sm:p-6" aria-labelledby="titulo-tema">
        <div>
          <h2 id="titulo-tema" class="font-display text-lg font-semibold">Tema de colores</h2>
          <p class="mt-1 text-sm text-gris">Cambia los colores de la aplicación en este navegador. El PDF no cambia.</p>
        </div>
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Tema de colores">
          @for (t of temas; track t.id) {
            <button type="button" role="radio" class="chip h-auto! flex-col items-stretch! gap-2 p-2.5! text-left"
                    [attr.aria-checked]="tema.actual() === t.id" [attr.aria-pressed]="tema.actual() === t.id" (click)="tema.elegir(t.id)">
              <span class="flex h-10 overflow-hidden rounded-md border border-borde" aria-hidden="true">
                <span class="w-1/4" [style.background]="t.muestra[0]"></span>
                <span class="flex flex-1 items-center gap-1.5 px-2" [style.background]="t.muestra[2]">
                  <span class="h-3 w-8 rounded-sm" [style.background]="t.muestra[1]"></span>
                  <span class="h-1.5 flex-1 rounded-sm bg-black/10"></span>
                </span>
              </span>
              <span class="text-[13px] font-medium">{{ t.nombre }}</span>
            </button>
          }
        </div>
      </section>
    </div>
  `,
})
export class Cuenta {
  private readonly api = inject(Api);
  protected readonly tema = inject(Temas);
  protected readonly temas = TEMAS;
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
