import { ChangeDetectionStrategy, Component, computed, inject, resource, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, fechaCorta, haceCuanto, mensajeError } from '../../core/api';
import { HistoriaResumen } from '../../core/modelos';
import { Icono } from '../../shared/icono';

/** Pantalla 1 · Inicio — Historias clínicas. */
@Component({
  selector: 'app-historias',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icono],
  template: `
    <div class="flex flex-col gap-7">
      <header class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="font-display text-[30px] font-semibold">Historias clínicas</h1>
          <p class="mt-1 text-sm text-gris">Llena el formato punto por punto y descarga el PDF listo.</p>
        </div>
        <a routerLink="/historias/nueva" class="btn-primario min-h-11! px-5! text-[15px]">
          <app-icono nombre="mas" [grosor]="2.2" />
          Nueva historia
        </a>
      </header>

      @if (borradores().length) {
        <section class="flex flex-col gap-3">
          <h2 class="text-[15px] font-semibold text-tinta-2">Continuar donde lo dejaste</h2>
          <div class="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3.5">
            @for (b of borradores(); track b.id) {
              <a [routerLink]="destino(b)" class="tarjeta flex flex-col gap-2.5 rounded-xl p-4 text-tinta no-underline hover:border-marca hover:text-tinta">
                <div class="flex items-center justify-between">
                  <span class="rounded-full bg-marca-suave px-2 py-0.5 text-xs font-semibold text-marca">{{ b.formatoCorto }}</span>
                  <span class="text-xs text-gris-2">{{ cuando(b.actualizadoEn) }}</span>
                </div>
                <span class="text-[15px] font-semibold">{{ b.paciente }}</span>
                <span class="text-[13px] text-gris">Va en: {{ b.seccionNombre ?? '—' }}</span>
                <div class="barra" role="progressbar" [attr.aria-valuenow]="b.avance" aria-valuemin="0" aria-valuemax="100"
                     [attr.aria-label]="'Avance de ' + b.paciente">
                  <span [style.width.%]="b.avance"></span>
                </div>
              </a>
            }
          </div>
        </section>
      }

      <section class="flex flex-col gap-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-[15px] font-semibold text-tinta-2">Todas las historias</h2>
          <label class="flex min-h-[42px] flex-[0_1_320px] items-center gap-2 rounded-[10px] border border-borde bg-white px-3">
            <app-icono nombre="buscar" [tamano]="16" class="text-gris-2" />
            <input type="search" placeholder="Buscar por paciente o N° HC" aria-label="Buscar historia"
                   class="w-full border-0 bg-transparent text-sm outline-0"
                   (input)="buscar($any($event.target).value)" />
          </label>
        </div>

        <!-- Celular: tarjetas -->
        <ul class="flex flex-col gap-2.5 md:hidden">
          @if (historias.error()) {
            <li class="text-sm text-error">{{ error() }}</li>
          }
          @for (h of historias.value() ?? []; track h.id) {
            <li>
              <a [routerLink]="destino(h)" class="tarjeta flex flex-col gap-1.5 rounded-xl p-4 text-tinta no-underline hover:text-tinta">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-medium">{{ h.paciente }}</span>
                  <span class="pildora" [class]="h.estado === 'completa' ? 'pildora-completa' : 'pildora-borrador'">
                    {{ h.estado === 'completa' ? 'Completa' : 'Borrador' }}
                  </span>
                </div>
                <span class="text-xs text-gris">N° {{ h.numero }} · {{ h.formatoCorto }} · {{ fecha(h.fechaRegistro) }}</span>
                <span class="text-[13px] font-medium text-marca">{{ h.estado === 'completa' ? 'Ver y descargar PDF' : 'Continuar' }} →</span>
              </a>
            </li>
          } @empty {
            <li class="py-6 text-center text-sm text-gris">
              {{ historias.isLoading() ? 'Cargando…' : termino() ? 'No hay historias que coincidan.' : 'Aún no hay historias.' }}
            </li>
          }
        </ul>

        <!-- Tablet y laptop: tabla -->
        <div class="tarjeta hidden overflow-x-auto rounded-xl md:block">
          <table class="w-full min-w-[680px] border-collapse text-sm">
            <thead>
              <tr class="text-left text-xs uppercase tracking-[.04em] text-gris">
                <th class="px-4 py-3 font-semibold">N° HC</th>
                <th class="px-4 py-3 font-semibold">Paciente</th>
                <th class="px-4 py-3 font-semibold">Formato</th>
                <th class="px-4 py-3 font-semibold">Registro</th>
                <th class="px-4 py-3 font-semibold">Estado</th>
                <th class="px-4 py-3"><span class="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              @if (historias.isLoading() && !historias.hasValue()) {
                <tr><td colspan="6" class="border-t border-linea px-4 py-8 text-center text-gris">Cargando…</td></tr>
              } @else if (historias.error()) {
                <tr><td colspan="6" class="border-t border-linea px-4 py-8 text-center text-error">{{ error() }}</td></tr>
              } @else {
                @for (h of historias.value() ?? []; track h.id) {
                  <tr class="border-t border-linea">
                    <td class="px-4 py-3.5 tabular-nums text-tinta-2">{{ h.numero }}</td>
                    <td class="px-4 py-3.5 font-medium">{{ h.paciente }}</td>
                    <td class="px-4 py-3.5">{{ h.formatoCorto }}</td>
                    <td class="px-4 py-3.5 text-gris">{{ fecha(h.fechaRegistro) }}</td>
                    <td class="px-4 py-3.5">
                      <span class="pildora" [class]="h.estado === 'completa' ? 'pildora-completa' : 'pildora-borrador'">
                        {{ h.estado === 'completa' ? 'Completa' : 'Borrador' }}
                      </span>
                    </td>
                    <td class="px-4 py-2 text-right">
                      <a [routerLink]="destino(h)"
                         class="inline-flex min-h-10 items-center rounded-lg border border-borde-2 px-3.5 text-[13px] font-medium no-underline hover:bg-fondo">
                        {{ h.estado === 'completa' ? 'Descargar PDF' : 'Continuar' }}
                      </a>
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="6" class="border-t border-linea px-4 py-8 text-center text-gris">
                      {{ termino() ? 'No hay historias que coincidan con la búsqueda.' : 'Aún no hay historias. Crea la primera con «Nueva historia».' }}
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `,
})
export class Historias {
  private readonly api = inject(Api);
  protected readonly termino = signal('');
  private espera?: ReturnType<typeof setTimeout>;

  protected readonly historias = resource({
    params: () => ({ buscar: this.termino() }),
    loader: ({ params }) => this.api.listarHistorias(params.buscar),
  });

  private readonly todosBorradores = resource({
    loader: () => this.api.listarHistorias('', 'borrador'),
  });

  protected readonly borradores = computed(() => (this.todosBorradores.value() ?? []).slice(0, 3));
  protected readonly error = computed(() => mensajeError(this.historias.error()));

  protected buscar(valor: string): void {
    clearTimeout(this.espera);
    this.espera = setTimeout(() => this.termino.set(valor.trim()), 300);
  }

  protected destino(h: HistoriaResumen): string[] {
    return h.estado === 'completa' || !h.seccionActual
      ? ['/historias', h.id, 'revision']
      : ['/historias', h.id, 'seccion', h.seccionActual];
  }

  protected fecha = fechaCorta;
  protected cuando = haceCuanto;
}
