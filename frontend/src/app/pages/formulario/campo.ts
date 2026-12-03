import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, inject, input, output, signal } from '@angular/core';
import { Campo as DefCampo } from '../../core/modelos';
import { Fecha } from '../../shared/fecha';
import { Hora } from '../../shared/hora';
import { Icono } from '../../shared/icono';

type Fila = Record<string, string>;

/** Dibuja un campo del formato según su tipo. */
@Component({
  selector: 'app-campo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icono, Fecha, Hora],
  host: { class: 'block min-w-0', '[class.col-span-full]': 'anchoCompleto()' },
  template: `
    @let c = campo();
    @switch (c.tipo) {
      @case ('titulo') {
        <h3 class="mt-2 border-t border-linea pt-4 text-sm font-semibold uppercase tracking-[.04em] text-marca">{{ c.label }}</h3>
      }

      @case ('area') {
        <label class="etiqueta">{{ c.label }}@if (c.requerido) {<span class="sr-only"> (obligatorio)</span>}
          <textarea rows="3" class="entrada resize-y" [value]="texto()" [placeholder]="c.placeholder ?? ''"
                    [disabled]="soloLectura()" (input)="cambio.emit($any($event.target).value)"></textarea>
        </label>
      }

      @case ('edad') {
        <label class="etiqueta">{{ c.label }}
          <input type="text" readonly class="entrada-lectura" [value]="edad() || 'Se calcula sola'" />
        </label>
      }

      @case ('opcion') {
        <div class="flex flex-col gap-1.5" role="group" [attr.aria-label]="c.label">
          <span class="text-[13px] font-medium text-tinta-3">{{ c.label }}</span>
          <div class="flex flex-wrap gap-2">
            @for (o of c.opciones; track o.id) {
              <button type="button" class="chip" [attr.aria-pressed]="valor() === o.id" [disabled]="soloLectura()"
                      (click)="cambio.emit(valor() === o.id ? null : o.id)">{{ o.texto }}</button>
            }
          </div>
        </div>
      }

      @case ('multiple') {
        <div class="flex flex-col gap-1.5" role="group" [attr.aria-label]="c.label">
          <span class="text-[13px] font-medium text-tinta-3">{{ c.label }} <span class="font-normal text-gris-2">(puedes marcar varias)</span></span>
          <div class="flex flex-wrap gap-2">
            @for (o of c.opciones; track o.id) {
              <button type="button" class="chip" [attr.aria-pressed]="lista().includes(o.id)" [disabled]="soloLectura()"
                      (click)="alternar(o.id)">{{ o.texto }}</button>
            }
          </div>
        </div>
      }

      @case ('tabla') {
        <div class="flex flex-col gap-2">
          <span class="text-[13px] font-medium text-tinta-3">{{ c.label }}</span>
          @if (enTarjetas()) {
          <!-- Poco espacio (celular o laptop con paneles abiertos): una tarjeta por fila -->
          <div class="flex flex-col gap-2">
            @for (fila of filas(); track $index; let i = $index) {
              <div class="grid gap-2 rounded-lg border border-borde p-3" [class.grid-cols-2]="dosColumnas()">
                <div class="col-span-full flex items-center justify-between">
                  <span class="text-xs font-semibold text-gris">{{ rotulo(i) }}</span>
                  @if (!soloLectura() && !fijas()) {
                    <button type="button" class="inline-flex size-10 cursor-pointer items-center justify-center rounded-lg text-gris hover:text-error"
                            [attr.aria-label]="'Quitar ' + (c.filaNombre ?? 'fila') + ' ' + (i + 1)" (click)="quitarFila(i)">
                      <app-icono nombre="basura" [tamano]="16" />
                    </button>
                  }
                </div>
                @for (col of c.columnas; track col.id) {
                  <label class="etiqueta" [class.col-span-full]="col.ancho >= 2">{{ col.label }}
                    @switch (col.tipo) {
                      @case ('fecha') { <app-fecha [valor]="fila[col.id] ?? ''" [disabled]="soloLectura()" (valorChange)="editarFila(i, col.id, $event)" /> }
                      @case ('hora') { <app-hora [valor]="fila[col.id] ?? ''" [disabled]="soloLectura()" (valorChange)="editarFila(i, col.id, $event)" /> }
                      @default {
                        <input class="entrada" [type]="tipoInput(col.tipo)" [value]="fila[col.id] ?? ''" [disabled]="soloLectura()"
                               (input)="editarFila(i, col.id, $any($event.target).value)" />
                      }
                    }
                  </label>
                }
              </div>
            } @empty {
              <p class="rounded-lg border border-borde px-3 py-4 text-center text-[13px] text-gris-2">Sin registros todavía.</p>
            }
          </div>
          } @else {
          <div class="relative overflow-x-auto rounded-lg border border-borde">
            <table class="w-full border-collapse text-sm">
              <thead class="bg-fondo text-left text-xs text-gris">
                <tr>
                  <th class="px-2 py-2 font-semibold" [class.w-10]="!fijas()">{{ fijas() ? '' : 'N°' }}</th>
                  @for (col of c.columnas; track col.id) {
                    <th class="px-2 py-2 font-semibold" [style.width.%]="anchoColumna(col.ancho)">{{ col.label }}</th>
                  }
                  <th class="w-11"><span class="sr-only">Quitar</span></th>
                </tr>
              </thead>
              <tbody>
                @for (fila of filas(); track $index; let i = $index) {
                  <tr class="border-t border-linea">
                    <td class="px-2 py-1.5 tabular-nums text-gris" [class.whitespace-nowrap]="fijas()">{{ fijas() ? c.filas![i] : i + 1 }}</td>
                    @for (col of c.columnas; track col.id) {
                      <td class="px-1 py-1.5">
                        <div [style.min-width.px]="anchoMinimo(col.tipo, col.ancho)">
                        @switch (col.tipo) {
                          @case ('fecha') {
                            <app-fecha compacto [valor]="fila[col.id] ?? ''" [etiqueta]="col.label + ' ' + (i + 1)" [disabled]="soloLectura()"
                                       (valorChange)="editarFila(i, col.id, $event)" />
                          }
                          @case ('hora') {
                            <app-hora compacto [valor]="fila[col.id] ?? ''" [etiqueta]="col.label + ' ' + (i + 1)" [disabled]="soloLectura()"
                                      (valorChange)="editarFila(i, col.id, $event)" />
                          }
                          @default {
                            <input class="entrada py-2! text-sm!" [type]="tipoInput(col.tipo)" [value]="fila[col.id] ?? ''"
                                   [attr.aria-label]="col.label + ' ' + (i + 1)" [disabled]="soloLectura()"
                                   (input)="editarFila(i, col.id, $any($event.target).value)" />
                          }
                        }
                        </div>
                      </td>
                    }
                    <td class="px-1 text-center">
                      @if (!soloLectura() && !fijas()) {
                        <button type="button" class="inline-flex size-10 cursor-pointer items-center justify-center rounded-lg text-gris hover:bg-fondo hover:text-error"
                                [attr.aria-label]="'Quitar ' + (c.filaNombre ?? 'fila') + ' ' + (i + 1)" (click)="quitarFila(i)">
                          <app-icono nombre="basura" [tamano]="16" />
                        </button>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr class="border-t border-linea">
                    <td [attr.colspan]="c.columnas.length + 2" class="px-3 py-4 text-center text-[13px] text-gris-2">Sin registros todavía.</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          }
          @if (!soloLectura() && !fijas()) {
            @if (lleno()) {
              <p class="text-[13px] text-gris">El formato en papel tiene {{ c.maxFilas }} renglones para esta tabla; ya están todos.</p>
            } @else {
              <button type="button" class="btn-secundario min-h-11! w-full px-3! text-sm sm:w-auto sm:self-start" (click)="agregarFila()">
                <app-icono nombre="mas" [tamano]="16" /> Agregar {{ c.filaNombre ?? 'fila' }}
              </button>
            }
          }
        </div>
      }

      @case ('fecha') {
        <label class="etiqueta">{{ c.label }}@if (c.requerido) {<span class="sr-only"> (obligatorio)</span>}
          <app-fecha [valor]="texto()" [disabled]="soloLectura()" [max]="c.id.includes('nacimiento') ? hoy : ''" (valorChange)="cambio.emit($event)" />
        </label>
      }

      @case ('hora') {
        <label class="etiqueta">{{ c.label }}@if (c.requerido) {<span class="sr-only"> (obligatorio)</span>}
          <app-hora [valor]="texto()" [disabled]="soloLectura()" (valorChange)="cambio.emit($event)" />
        </label>
      }

      @default {
        <label class="etiqueta">{{ c.label }}@if (c.requerido) {<span class="sr-only"> (obligatorio)</span>}
          <input class="entrada" [type]="tipoInput(c.tipo)" [value]="texto()" [placeholder]="c.placeholder ?? ''"
                 [attr.inputmode]="c.tipo === 'numero' ? 'decimal' : null" [disabled]="soloLectura()"
                 (input)="cambio.emit($any($event.target).value)" />
        </label>
      }
    }
  `,
})
export class Campo {
  readonly campo = input.required<DefCampo>();
  readonly valor = input<unknown>();
  readonly edad = input('');
  readonly soloLectura = input(false);
  readonly cambio = output<unknown>();

  /** Ancho real del campo: depende del menú y de la vista del PDF, no solo de la pantalla. */
  private readonly anchoDisponible = signal(0);
  private readonly anchoTabla = computed(() =>
    this.campo().columnas.reduce((s, c) => s + this.anchoMinimo(c.tipo, c.ancho) + 8, this.fijas() ? 150 : 90));
  protected readonly enTarjetas = computed(() => this.anchoDisponible() < this.anchoTabla());
  protected readonly dosColumnas = computed(() => this.anchoDisponible() >= 360);

  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destruir = inject(DestroyRef);
    afterNextRender(() => {
      if (this.campo().tipo !== 'tabla') return;
      this.anchoDisponible.set(el.clientWidth);
      const obs = new ResizeObserver(() => this.anchoDisponible.set(el.clientWidth));
      obs.observe(el);
      destruir.onDestroy(() => obs.disconnect());
    });
  }

  /** Hoy en ISO: una fecha de nacimiento no puede ser futura. */
  protected readonly hoy = new Date().toLocaleDateString('en-CA');

  protected readonly anchoCompleto = computed(() => {
    const c = this.campo();
    return c.ancho === 'completo' || ['titulo', 'area', 'tabla', 'multiple'].includes(c.tipo);
  });

  protected readonly texto = computed(() => {
    const v = this.valor();
    return v === null || v === undefined ? '' : String(v);
  });

  protected readonly lista = computed(() => (Array.isArray(this.valor()) ? (this.valor() as string[]) : []));
  /** Tabla con filas fijas (rótulos del papel): siempre muestra todas. */
  protected readonly fijas = computed(() => (this.campo().filas?.length ?? 0) > 0);
  protected readonly filas = computed(() => {
    const v = Array.isArray(this.valor()) ? (this.valor() as Fila[]) : [];
    const n = this.campo().filas?.length ?? 0;
    return n > 0 ? Array.from({ length: n }, (_, i) => v[i] ?? {}) : v;
  });
  protected readonly lleno = computed(() => {
    const max = this.campo().maxFilas;
    return !!max && this.filas().length >= max;
  });

  protected rotulo(i: number): string {
    const c = this.campo();
    return this.fijas() ? c.filas![i] : `${c.filaNombre ?? 'Fila'} ${i + 1}`;
  }

  private readonly anchoTotal = computed(() => this.campo().columnas.reduce((s, c) => s + (c.ancho || 1), 0));

  protected anchoColumna(ancho: number): number {
    return Math.round((90 * (ancho || 1)) / this.anchoTotal());
  }

  /** Para que la fecha y la hora siempre se lean completas. */
  protected anchoMinimo(tipo: string, ancho: number): number {
    if (tipo === 'fecha') return 144;
    if (tipo === 'hora') return 108;
    return (ancho || 1) >= 2 ? 150 : 64;
  }

  protected tipoInput(tipo: string): string {
    return ({ numero: 'text', tel: 'tel', correo: 'email' } as Record<string, string>)[tipo] ?? 'text';
  }

  protected alternar(id: string): void {
    const l = this.lista();
    this.cambio.emit(l.includes(id) ? l.filter((x) => x !== id) : [...l, id]);
  }

  protected agregarFila(): void {
    this.cambio.emit([...this.filas(), {}]);
  }

  protected quitarFila(i: number): void {
    this.cambio.emit(this.filas().filter((_, j) => j !== i));
  }

  protected editarFila(i: number, col: string, valor: string): void {
    this.cambio.emit(this.filas().map((f, j) => (j === i ? { ...f, [col]: valor } : f)));
  }
}
