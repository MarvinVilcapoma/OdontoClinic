import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { DatosOdontograma, Seccion } from '../../core/modelos';
import { Evolucion, evoluciones, fechaEvolucion } from '../../core/odonto';
import { Icono } from '../../shared/icono';
import { Odontograma } from './odontograma';

/**
 * Varios odontogramas de evolución (opcionales). Se muestran y se imprimen del más antiguo al más reciente;
 * cada uno va en su propia copia de la hoja de evolución del PDF.
 * Datos: { evoluciones: [{ id, fecha, piezas, especificaciones, observaciones, revisado }] }
 */
@Component({
  selector: 'app-evoluciones',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Odontograma, Icono],
  template: `
    <div class="flex flex-col gap-4">
      <section class="tarjeta flex flex-col gap-3 p-4" aria-label="Evoluciones registradas">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-sm font-semibold">Evoluciones <span class="font-normal text-gris">(de la más antigua a la más reciente)</span></h2>
          @if (!soloLectura()) {
            <button type="button" class="btn-secundario min-h-10! px-3! text-sm" (click)="agregar()">
              <app-icono nombre="mas" [tamano]="16" /> Agregar evolución
            </button>
          }
        </div>

        @if (lista().length) {
          <ol class="flex flex-col gap-1.5">
            @for (e of lista(); track e.id; let i = $index) {
              <li class="flex items-center gap-2">
                <button type="button" class="chip min-h-11! flex-1 justify-start! gap-3 px-3! text-left"
                        [attr.aria-pressed]="e.id === actual()?.id" (click)="elegida.set(e.id)">
                  <span class="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-linea text-xs font-semibold text-gris">{{ i + 1 }}</span>
                  <span class="font-medium">{{ fecha(e) }}</span>
                  <span class="text-xs font-normal text-gris">{{ resumen(e) }}</span>
                </button>
                @if (!soloLectura()) {
                  @if (confirmar() === e.id) {
                    <button type="button" class="btn-secundario min-h-11! px-3! text-sm text-error!" (click)="quitar(e.id)">Quitar</button>
                    <button type="button" class="btn-secundario min-h-11! px-3! text-sm" (click)="confirmar.set(null)">No</button>
                  } @else {
                    <button type="button" class="inline-flex size-11 cursor-pointer items-center justify-center rounded-lg text-gris hover:bg-fondo hover:text-error"
                            [attr.aria-label]="'Quitar la evolución del ' + fecha(e)" (click)="confirmar.set(e.id)">
                      <app-icono nombre="basura" [tamano]="16" />
                    </button>
                  }
                }
              </li>
            }
          </ol>
          <p class="text-xs text-gris">Cada evolución sale en su propia hoja de «Odontograma de evolución» del PDF, en este orden.</p>
        } @else {
          <p class="rounded-lg border border-borde px-3 py-4 text-center text-[13px] text-gris-2">
            Opcional. Aún no hay evoluciones; si no agregas ninguna, la hoja sale en blanco en el PDF.
          </p>
        }
      </section>

      @if (actual(); as e) {
        @for (x of [e.id]; track x) {
          <app-odontograma [seccion]="seccion()" [valor]="e" [soloLectura]="soloLectura()" (cambio)="editar(e.id, $event)" />
        }
      }
    </div>
  `,
})
export class Evoluciones {
  readonly seccion = input.required<Seccion>();
  readonly valor = input.required<Record<string, unknown>>();
  readonly soloLectura = input(false);
  readonly cambio = output<Record<string, unknown>>();

  protected readonly elegida = signal<string | null>(null);
  protected readonly confirmar = signal<string | null>(null);
  protected readonly lista = computed(() => evoluciones(this.valor()));
  protected readonly actual = computed(() => {
    const l = this.lista();
    return l.find((e) => e.id === this.elegida()) ?? l.at(-1) ?? null;
  });

  protected fecha(e: Evolucion): string {
    return fechaEvolucion(e);
  }

  protected resumen(e: Evolucion): string {
    const n = Object.values(e.piezas ?? {}).reduce((t, p) => t + p.hallazgos.length, 0);
    return n === 0 ? 'Sin hallazgos' : `${n} hallazgo${n === 1 ? '' : 's'}`;
  }

  private guardar(lista: Evolucion[]): void {
    this.cambio.emit({ evoluciones: lista });
  }

  protected agregar(): void {
    const hoy = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    const nueva: Evolucion = {
      id: crypto.randomUUID?.() ?? String(Date.now()),
      fecha: `${hoy.getFullYear()}-${p(hoy.getMonth() + 1)}-${p(hoy.getDate())}`,
      piezas: {},
    };
    this.guardar([...this.lista(), nueva]);
    this.elegida.set(nueva.id);
  }

  protected editar(id: string, d: DatosOdontograma): void {
    this.guardar(this.lista().map((e) => (e.id === id ? { ...e, ...d, id } : e)));
  }

  protected quitar(id: string): void {
    this.confirmar.set(null);
    if (this.elegida() === id) this.elegida.set(null);
    this.guardar(this.lista().filter((e) => e.id !== id));
  }
}
