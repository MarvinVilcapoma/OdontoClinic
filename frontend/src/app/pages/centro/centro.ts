import { ChangeDetectionStrategy, Component, DestroyRef, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, Centro, ModoLogo, mensajeError } from '../../core/api';

/** Nombre del centro y logo que se imprime en todas las hojas del PDF (solo administradores). */
@Component({
  selector: 'app-centro',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  template: `
    <div class="flex max-w-[720px] flex-col gap-7">
      <header>
        <h1 class="font-display text-[30px] font-semibold">Centro y logo</h1>
        <p class="mt-1 text-sm text-gris">
          Los PDF se generan sobre los formatos oficiales. Aquí eliges qué logo sale arriba a la izquierda de cada hoja,
          para usar el sistema en cualquier centro.
        </p>
      </header>

      @if (carga.value(); as c) {
        <form class="tarjeta flex flex-col gap-5 p-5 sm:p-6" (ngSubmit)="guardar()">
          <label class="etiqueta">Nombre del centro
            <input class="entrada" name="nombre" [(ngModel)]="nombre" maxlength="120" required />
          </label>

          <fieldset class="flex flex-col gap-2">
            <legend class="mb-2 text-[13px] font-medium text-tinta-3">Logo en el PDF</legend>
            <div class="grid gap-2 sm:grid-cols-3">
              @for (o of modos; track o.id) {
                <button type="button" class="chip h-auto! flex-col items-start! gap-0.5 px-3! py-2.5! text-left"
                        [attr.aria-pressed]="modo() === o.id" (click)="elegir(o.id)">
                  <span class="font-semibold">{{ o.texto }}</span>
                  <span class="text-xs font-normal text-gris">{{ o.detalle }}</span>
                </button>
              }
            </div>
          </fieldset>

          @if (modo() === 'otro') {
            <div class="flex flex-col gap-3 rounded-lg border border-borde p-4">
              <div class="flex flex-wrap items-center gap-4">
                <div class="flex h-[72px] w-[152px] items-center justify-center overflow-hidden rounded-md border border-dashed border-borde bg-white">
                  @if (vistaLogo()) {
                    <img [src]="vistaLogo()" alt="Logo del centro" class="max-h-full max-w-full object-contain" />
                  } @else {
                    <span class="text-xs text-gris-2">Sin logo</span>
                  }
                </div>
                <label class="btn-secundario min-h-11! cursor-pointer text-sm">
                  {{ c.tieneLogo || vistaLogo() ? 'Cambiar logo' : 'Subir logo' }}
                  <input type="file" accept="image/png,image/jpeg" class="sr-only" (change)="subir($event)" [disabled]="trabajando()" />
                </label>
              </div>
              <p class="text-xs text-gris">PNG o JPG de hasta 1 MB. Va en el mismo recuadro que el logo original (unos 7 × 3,5 cm), alineado a la izquierda; mejor si es horizontal y con fondo blanco o transparente.</p>
            </div>
          }

          <!-- Así se verá la cabecera de la hoja -->
          <div class="flex items-start gap-4 rounded-lg border border-[#D5E0E0] bg-white p-4" aria-hidden="true">
            <div class="flex h-[42px] w-[90px] shrink-0 items-center">
              @switch (modo()) {
                @case ('original') { <span class="text-[11px] font-bold leading-tight text-[#1AA9A0]">Universidad<br />Norbert Wiener</span> }
                @case ('otro') { @if (vistaLogo()) { <img [src]="vistaLogo()" alt="" class="max-h-full max-w-full object-contain" /> } }
              }
            </div>
            <div class="flex-1 pt-3 text-center text-[11px] font-bold leading-tight">HISTORIA CLÍNICA DEL ADULTO<br /><span class="font-semibold">CENTRO ODONTOLÓGICO</span></div>
          </div>

          @if (aviso()) { <p role="status" class="text-sm text-marca-texto">{{ aviso() }}</p> }
          @if (error()) { <p role="alert" class="rounded-lg bg-[#FDECEA] px-3 py-2 text-[13px] text-error">{{ error() }}</p> }
          <button type="submit" class="btn-primario self-start" [disabled]="trabajando()">Guardar</button>
        </form>
      } @else if (carga.error()) {
        <p role="alert" class="text-sm text-error">{{ mensaje(carga.error()) }}</p>
      } @else {
        <p class="text-sm text-gris">Cargando…</p>
      }
    </div>
  `,
})
export class CentroPagina {
  private readonly api = inject(Api);
  protected readonly mensaje = mensajeError;
  protected readonly modos: { id: ModoLogo; texto: string; detalle: string }[] = [
    { id: 'original', texto: 'Original', detalle: 'El logo impreso en el formato' },
    { id: 'otro', texto: 'Logo del centro', detalle: 'Una imagen que subes aquí' },
    { id: 'ninguno', texto: 'Sin logo', detalle: 'Esa esquina queda en blanco' },
  ];

  protected nombre = '';
  protected readonly modo = signal<ModoLogo>('original');
  protected readonly vistaLogo = signal<string | null>(null);
  protected readonly trabajando = signal(false);
  protected readonly aviso = signal('');
  protected readonly error = signal('');
  private url?: string;

  protected readonly carga = resource({
    loader: async () => {
      const c = await this.api.centro();
      this.aplicar(c);
      if (c.tieneLogo) {
        try {
          this.mostrar(URL.createObjectURL(await this.api.logo()));
        } catch {
          // Sin vista previa del logo; se puede volver a subir.
        }
      }
      return c;
    },
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.url && URL.revokeObjectURL(this.url));
  }

  private aplicar(c: Centro): void {
    this.nombre = c.nombre;
    this.modo.set(c.logo);
  }

  private mostrar(url: string | null): void {
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = url?.startsWith('blob:') ? url : undefined;
    this.vistaLogo.set(url);
  }

  protected elegir(m: ModoLogo): void {
    this.modo.set(m);
    this.aviso.set('');
  }

  protected async subir(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const archivo = input.files?.[0];
    input.value = '';
    if (!archivo) return;
    this.error.set('');
    if (!['image/png', 'image/jpeg'].includes(archivo.type) || archivo.size > 1024 * 1024) {
      this.error.set('El logo debe ser una imagen PNG o JPG de hasta 1 MB.');
      return;
    }
    const dataUrl = await new Promise<string>((ok, mal) => {
      const r = new FileReader();
      r.onload = () => ok(r.result as string);
      r.onerror = () => mal(r.error);
      r.readAsDataURL(archivo);
    });
    this.trabajando.set(true);
    try {
      const c = await this.api.subirLogo(dataUrl);
      this.mostrar(dataUrl);
      this.carga.set(c);
      this.modo.set('otro');
      this.aviso.set('Logo guardado. Los PDF nuevos ya lo usan.');
    } catch (err) {
      this.error.set(mensajeError(err));
    } finally {
      this.trabajando.set(false);
    }
  }

  protected async guardar(): Promise<void> {
    this.error.set('');
    this.aviso.set('');
    if (this.modo() === 'otro' && !this.vistaLogo()) {
      this.error.set('Primero sube el logo del centro.');
      return;
    }
    this.trabajando.set(true);
    try {
      const c = await this.api.guardarCentro({ nombre: this.nombre.trim(), logo: this.modo() });
      this.carga.set(c);
      this.aviso.set('Guardado. Los PDF que se generen desde ahora usan esta configuración.');
    } catch (err) {
      this.error.set(mensajeError(err));
    } finally {
      this.trabajando.set(false);
    }
  }
}
