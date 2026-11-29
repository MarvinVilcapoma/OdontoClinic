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
        <section class="flex min-w-0 flex-col gap-3">
          <div class="flex items-center justify-between gap-3">
            <h2 class="text-[15px] font-semibold text-tinta-2">
              Continuar donde lo dejaste <span class="ml-1 rounded-full bg-aviso-suave px-2 py-0.5 text-xs font-semibold text-aviso">{{ borradores().length }}</span>
            </h2>
            @if (borradores().length > 3) {
              <div class="hidden gap-1.5 sm:flex">
                <button type="button" class="grid size-9 cursor-pointer place-items-center rounded-full border border-borde-2 bg-white text-tinta-2 hover:bg-fondo"
                        aria-label="Ver borradores anteriores" (click)="desplazar(fila, -1)"><app-icono nombre="atras" [tamano]="16" /></button>
                <button type="button" class="grid size-9 cursor-pointer place-items-center rounded-full border border-borde-2 bg-white text-tinta-2 hover:bg-fondo"
                        aria-label="Ver más borradores" (click)="desplazar(fila, 1)"><app-icono nombre="atras" [tamano]="16" class="rotate-180" /></button>
              </div>
            }
          </div>
          <!-- Fila con scroll horizontal: crece sin empujar la página hacia abajo. -->
          <div #fila class="-mx-1 flex snap-x snap-mandatory gap-3.5 overflow-x-auto scroll-smooth px-1 pb-2 pt-0.5 [scrollbar-width:thin]">
            @for (b of borradores(); track b.id) {
              <a [routerLink]="destino(b)" class="tarjeta flex w-[280px] shrink-0 snap-start flex-col gap-2.5 rounded-xl p-4 text-tinta no-underline hover:text-tinta">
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
          <div class="flex flex-wrap items-center gap-3">
            <h2 class="text-[15px] font-semibold text-tinta-2">Todas las historias</h2>
            <div class="flex gap-1 rounded-[10px] bg-linea p-1" role="group" aria-label="Filtrar por estado">
              @for (o of filtros; track o.id) {
                <button type="button" class="min-h-8 cursor-pointer rounded-lg px-3 text-[13px] font-medium transition-colors"
                        [class]="estado() === o.id ? 'bg-white text-tinta shadow-sm' : 'text-gris hover:text-tinta'"
                        [attr.aria-pressed]="estado() === o.id" (click)="filtrar(o.id)">{{ o.texto }}</button>
              }
            </div>
          </div>
          <label class="flex min-h-[42px] w-full items-center sm:w-auto sm:flex-[0_1_320px] gap-2 rounded-[10px] border border-borde bg-white px-3">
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
          @for (h of pagina(); track h.id) {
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
              {{ historias.isLoading() ? 'Cargando…' : termino() || estado() ? 'No hay historias que coincidan.' : 'Aún no hay historias.' }}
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
                @for (h of pagina(); track h.id) {
                  <tr class="border-t border-linea transition-colors hover:bg-fondo/60">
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
                      {{ termino() || estado() ? 'No hay historias que coincidan con el filtro.' : 'Aún no hay historias. Crea la primera con «Nueva historia».' }}
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>

        @if (paginas() > 1) {
          <nav class="flex flex-wrap items-center justify-between gap-3 text-sm text-gris" aria-label="Páginas">
            <span>{{ desde() + 1 }}–{{ hasta() }} de {{ filtradas().length }}</span>
            <div class="flex items-center gap-1.5">
              <button type="button" class="btn-secundario min-h-9! px-3! text-[13px]" [disabled]="pag() === 0" (click)="pag.set(pag() - 1)">
                <app-icono nombre="atras" [tamano]="15" /> Anterior
              </button>
              <span class="px-2 tabular-nums">{{ pag() + 1 }} / {{ paginas() }}</span>
              <button type="button" class="btn-secundario min-h-9! px-3! text-[13px]" [disabled]="pag() >= paginas() - 1" (click)="pag.set(pag() + 1)">
                Siguiente <app-icono nombre="atras" [tamano]="15" class="rotate-180" />
              </button>
            </div>
          </nav>
        }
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

  /** Todos los borradores, del más reciente al más antiguo (la fila tiene scroll horizontal). */
  protected readonly borradores = computed(() =>
    [...(this.todosBorradores.value() ?? [])].sort((a, b) => (b.actualizadoEn ?? '').localeCompare(a.actualizadoEn ?? '')),
  );

  protected readonly filtros = [
    { id: '', texto: 'Todas' },
    { id: 'borrador', texto: 'Borradores' },
    { id: 'completa', texto: 'Completas' },
  ];
  protected readonly estado = signal('');
  protected readonly pag = signal(0);
  private readonly porPagina = 15;
  protected readonly filtradas = computed(() => (this.historias.value() ?? []).filter((h) => !this.estado() || h.estado === this.estado()));
  protected readonly paginas = computed(() => Math.max(1, Math.ceil(this.filtradas().length / this.porPagina)));
  protected readonly desde = computed(() => Math.min(this.pag(), this.paginas() - 1) * this.porPagina);
  protected readonly hasta = computed(() => Math.min(this.desde() + this.porPagina, this.filtradas().length));
  protected readonly pagina = computed(() => this.filtradas().slice(this.desde(), this.hasta()));

  protected filtrar(e: string): void {
    this.estado.set(e);
    this.pag.set(0);
  }

  protected desplazar(fila: HTMLElement, dir: number): void {
    fila.scrollBy({ left: dir * (fila.clientWidth * 0.8), behavior: 'smooth' });
  }
  protected readonly error = computed(() => mensajeError(this.historias.error()));

  protected buscar(valor: string): void {
    clearTimeout(this.espera);
    this.espera = setTimeout(() => {
      this.termino.set(valor.trim());
      this.pag.set(0);
    }, 300);
  }

  protected destino(h: HistoriaResumen): string[] {
    return h.estado === 'completa' || !h.seccionActual
      ? ['/historias', h.id, 'revision']
      : ['/historias', h.id, 'seccion', h.seccionActual];
  }

  protected fecha = fechaCorta;
  protected cuando = haceCuanto;
}
