import { ChangeDetectionStrategy, Component, computed, inject, resource, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, fechaCorta, haceCuanto, mensajeError } from '../../core/api';
import { calcularEdad } from '../../core/progreso';
import { Icono } from '../../shared/icono';

@Component({
  selector: 'app-pacientes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icono],
  template: `
    <div class="flex flex-col gap-7">
      <header class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="font-display text-[30px] font-semibold">Pacientes</h1>
          <p class="mt-1 text-sm text-gris">Se registran solos al llenar la filiación de una historia.</p>
        </div>
        <label class="flex min-h-[42px] flex-[0_1_320px] items-center gap-2 rounded-[10px] border border-borde bg-white px-3">
          <app-icono nombre="buscar" [tamano]="16" class="text-gris-2" />
          <input type="search" placeholder="Buscar por DNI, nombre o celular" aria-label="Buscar paciente"
                 class="w-full border-0 bg-transparent text-sm outline-0" (input)="buscar($any($event.target).value)" />
        </label>
      </header>

      <!-- Celular: tarjetas -->
      <ul class="flex flex-col gap-2.5 md:hidden">
        @for (p of pacientes.value() ?? []; track p.id) {
          <li class="tarjeta flex flex-col gap-1 rounded-xl p-4">
            <span class="font-medium">{{ p.nombre }}</span>
            <span class="text-xs text-gris">
              @if (p.dni) { DNI {{ p.dni }} · }
              @if (p.fechaNacimiento) { {{ edad(p.fechaNacimiento) }} · }
              @if (p.celular) { {{ p.celular }} · }
              {{ p.historias }} {{ p.historias === 1 ? 'historia' : 'historias' }}
            </span>
            <div class="mt-1 flex gap-4">
              @if (p.ultimaHistoriaId) {
                <a [routerLink]="['/historias', p.ultimaHistoriaId, 'revision']" class="inline-flex min-h-10 items-center text-[13px] font-medium">Ver historia →</a>
              }
              <a [routerLink]="['/historias/nueva']" [queryParams]="{ paciente: p.id }" class="inline-flex min-h-10 items-center text-[13px] font-medium">Nueva historia +</a>
            </div>
          </li>
        } @empty {
          <li class="py-6 text-center text-sm text-gris">{{ pacientes.isLoading() ? 'Cargando…' : 'No hay pacientes registrados todavía.' }}</li>
        }
      </ul>

      <div class="tarjeta hidden overflow-x-auto rounded-xl md:block">
        <table class="w-full min-w-[680px] border-collapse text-sm">
          <thead>
            <tr class="text-left text-xs uppercase tracking-[.04em] text-gris">
              <th class="px-4 py-3 font-semibold">Paciente</th>
              <th class="px-4 py-3 font-semibold">DNI</th>
              <th class="px-4 py-3 font-semibold">Nacimiento</th>
              <th class="px-4 py-3 font-semibold">Sexo</th>
              <th class="px-4 py-3 font-semibold">Celular</th>
              <th class="px-4 py-3 font-semibold">Historias</th>
              <th class="px-4 py-3 font-semibold">Última actividad</th>
              <th class="px-4 py-3"><span class="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            @if (pacientes.error()) {
              <tr><td colspan="8" class="border-t border-linea px-4 py-8 text-center text-error">{{ error() }}</td></tr>
            } @else {
              @for (p of pacientes.value() ?? []; track p.id) {
                <tr class="border-t border-linea">
                  <td class="px-4 py-3.5 font-medium">{{ p.nombre }}</td>
                  <td class="px-4 py-3.5 tabular-nums">{{ p.dni ?? "" }}</td>
                  <td class="px-4 py-3.5 text-gris">
                    {{ fecha(p.fechaNacimiento) }}
                    @if (p.fechaNacimiento) { <span class="text-gris-2">· {{ edad(p.fechaNacimiento) }}</span> }
                  </td>
                  <td class="px-4 py-3.5">{{ p.sexo ?? '' }}</td>
                  <td class="px-4 py-3.5 tabular-nums">{{ p.celular ?? '' }}</td>
                  <td class="px-4 py-3.5 tabular-nums">{{ p.historias }}</td>
                  <td class="px-4 py-3.5 text-gris">{{ cuando(p.ultimaActividad) }}</td>
                  <td class="flex justify-end gap-2 px-4 py-2">
                    <a [routerLink]="['/historias/nueva']" [queryParams]="{ paciente: p.id }"
                       class="inline-flex min-h-10 items-center rounded-lg border border-borde-2 px-3.5 text-[13px] font-medium no-underline hover:bg-fondo">
                      Nueva historia
                    </a>
                    @if (p.ultimaHistoriaId) {
                      <a [routerLink]="['/historias', p.ultimaHistoriaId, 'revision']"
                         class="inline-flex min-h-10 items-center rounded-lg border border-borde-2 px-3.5 text-[13px] font-medium no-underline hover:bg-fondo">
                        Ver historia
                      </a>
                    }
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="8" class="border-t border-linea px-4 py-8 text-center text-gris">
                  {{ pacientes.isLoading() ? 'Cargando…' : 'No hay pacientes registrados todavía.' }}
                </td></tr>
              }
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class Pacientes {
  private readonly api = inject(Api);
  private readonly termino = signal('');
  private espera?: ReturnType<typeof setTimeout>;

  protected readonly pacientes = resource({
    params: () => this.termino(),
    loader: ({ params }) => this.api.listarPacientes(params),
  });
  protected readonly error = computed(() => mensajeError(this.pacientes.error()));

  protected buscar(v: string): void {
    clearTimeout(this.espera);
    this.espera = setTimeout(() => this.termino.set(v.trim()), 300);
  }

  protected fecha = fechaCorta;
  protected cuando = haceCuanto;
  protected edad = (f: string) => calcularEdad(f, null);
}
