import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, resource, signal } from '@angular/core';
import { Api, mensajeError } from '../../core/api';
import { FirmaInfo, Firmante, HistoriaDetalle, Seccion } from '../../core/modelos';
import { Icono } from '../../shared/icono';
import { PanelFirma } from './panel-firma';

/** Muestra una firma ya guardada (la imagen se pide a la API con la sesión). */
@Component({
  selector: 'app-imagen-firma',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (imagen.value(); as url) {
      <img [src]="url" [alt]="'Firma de ' + (nombre() || 'quien firmó')" class="mx-auto h-24 w-auto max-w-full object-contain" />
    } @else if (imagen.isLoading()) {
      <span class="text-xs text-gris-2">Cargando firma…</span>
    } @else {
      <span class="text-xs text-error">No se pudo cargar la imagen.</span>
    }
  `,
})
export class ImagenFirma {
  private readonly api = inject(Api);
  readonly historiaId = input.required<string>();
  readonly firmante = input.required<string>();
  readonly version = input.required<string>();
  readonly nombre = input<string | null>(null);
  private url?: string;

  protected readonly imagen = resource({
    params: () => ({ id: this.historiaId(), f: this.firmante(), v: this.version() }),
    loader: async ({ params }) => {
      const blob = await this.api.firma(params.id, params.f);
      if (this.url) URL.revokeObjectURL(this.url);
      return (this.url = URL.createObjectURL(blob));
    },
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.url && URL.revokeObjectURL(this.url));
  }
}

/** Sección «Firmas»: un recuadro por firmante con su panel para firmar. */
@Component({
  selector: 'app-seccion-firmas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icono, PanelFirma, ImagenFirma],
  host: { class: 'flex flex-col gap-4' },
  template: `
    @for (f of seccion().firmantes; track f.id) {
      @let firma = firmaDe(f.id);
      @let editable = puede(f);
      <section class="tarjeta flex flex-col gap-3 p-4 sm:p-5" [attr.aria-label]="f.label">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="flex items-center gap-2 text-base font-semibold">
            <app-icono nombre="firma" class="text-marca" />
            {{ f.label }}
            @if (f.requerido) { <span class="text-xs font-normal text-gris-2">(obligatoria)</span> }
          </h2>
          @if (firma) {
            <span class="pildora pildora-completa">Firmado</span>
          }
        </div>
        @if (f.detalle) { <p class="text-[13px] text-gris">{{ f.detalle }}</p> }

        @if (firma && redibujando() !== f.id) {
          <div class="flex flex-col items-center gap-1 rounded-xl border border-borde bg-fondo p-4">
            <app-imagen-firma [historiaId]="historiaId()" [firmante]="f.id" [version]="firma.firmadoEn" [nombre]="firma.nombre" />
            <span class="mt-1 w-full max-w-xs border-t border-tinta-2 pt-1 text-center text-sm">{{ firma.nombre ?? '—' }}</span>
            <span class="text-xs text-gris-2">{{ fechaHora(firma.firmadoEn) }}</span>
          </div>
          @if (editable) {
            <div class="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button type="button" class="btn-secundario min-h-11! text-sm" (click)="quitar(f)" [disabled]="ocupado() === f.id">
                <app-icono nombre="basura" [tamano]="16" /> Quitar firma
              </button>
              <button type="button" class="btn-secundario min-h-11! text-sm" (click)="iniciar(f)">
                <app-icono nombre="firma" [tamano]="16" /> Volver a firmar
              </button>
            </div>
          }
        } @else if (editable) {
          <label class="etiqueta">Nombre de quien firma
            <input class="entrada" [value]="nombres()[f.id] ?? ''" (input)="nombrar(f.id, $any($event.target).value)" />
          </label>
          <app-panel-firma [etiqueta]="'Área para ' + f.label.toLowerCase()" [ocupado]="ocupado() === f.id"
                           (firmada)="guardar(f, $event)" />
          @if (redibujando() === f.id) {
            <button type="button" class="self-start text-sm text-marca underline" (click)="redibujando.set(null)">Cancelar y mantener la firma anterior</button>
          }
        } @else {
          <p class="rounded-lg bg-fondo px-3 py-3 text-[13px] text-gris">
            {{ f.quien === 'docente' ? 'La firma un docente o administrador al revisar la historia.' : 'La historia está finalizada; reábrela para firmar aquí.' }}
          </p>
        }

        @if (errorDe() === f.id) { <p role="alert" class="text-sm text-error">{{ error() }}</p> }
      </section>
    }
  `,
})
export class SeccionFirmas {
  private readonly api = inject(Api);

  readonly historiaId = input.required<string>();
  readonly seccion = input.required<Seccion>();
  readonly firmas = input.required<FirmaInfo[]>();
  readonly completa = input(false);
  readonly esDocente = input(false);
  /** Nombre sugerido por firmante (paciente, apoderado, operador…). */
  readonly sugeridos = input<Record<string, string>>({});
  readonly cambio = output<HistoriaDetalle>();

  protected readonly redibujando = signal<string | null>(null);
  protected readonly ocupado = signal<string | null>(null);
  protected readonly errorDe = signal<string | null>(null);
  protected readonly error = signal('');
  private readonly escritos = signal<Record<string, string>>({});
  protected readonly nombres = computed(() => ({ ...this.sugeridos(), ...this.escritos() }));

  protected firmaDe(id: string): FirmaInfo | undefined {
    return this.firmas().find((f) => f.firmante === id);
  }

  /** Docente: solo docente/admin. Historia finalizada: solo la firma del docente. */
  protected puede(f: Firmante): boolean {
    if (f.quien === 'docente' && !this.esDocente()) return false;
    return !this.completa() || f.quien === 'docente';
  }

  protected nombrar(id: string, valor: string): void {
    this.escritos.update((e) => ({ ...e, [id]: valor }));
  }

  protected iniciar(f: Firmante): void {
    this.errorDe.set(null);
    this.redibujando.set(f.id);
  }

  protected fechaHora(iso: string): string {
    const d = new Date(iso);
    const p = (n: number) => String(n).padStart(2, '0');
    return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  protected async guardar(f: Firmante, imagen: string): Promise<void> {
    this.ocupado.set(f.id);
    this.errorDe.set(null);
    try {
      const h = await this.api.guardarFirma(this.historiaId(), f.id, imagen, this.nombres()[f.id]?.trim() || null);
      this.redibujando.set(null);
      this.cambio.emit(h);
    } catch (e) {
      this.errorDe.set(f.id);
      this.error.set(mensajeError(e));
    } finally {
      this.ocupado.set(null);
    }
  }

  protected async quitar(f: Firmante): Promise<void> {
    this.ocupado.set(f.id);
    this.errorDe.set(null);
    try {
      this.cambio.emit(await this.api.borrarFirma(this.historiaId(), f.id));
    } catch (e) {
      this.errorDe.set(f.id);
      this.error.set(mensajeError(e));
    } finally {
      this.ocupado.set(null);
    }
  }
}
