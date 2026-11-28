import { ChangeDetectionStrategy, Component, computed, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, mensajeError } from '../../core/api';

@Component({
  selector: 'app-formatos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <div class="flex flex-col gap-7">
      <header>
        <h1 class="font-display text-[30px] font-semibold">Formatos</h1>
        <p class="mt-1 text-sm text-gris">
          Formatos oficiales disponibles. Sus campos se definen en <code class="text-[13px]">api/OdontoClinic.Api/Formatos/*.json</code>.
        </p>
      </header>

      @if (formatos.error()) {
        <p role="alert" class="text-sm text-error">{{ error() }}</p>
      }

      <div class="grid grid-cols-[repeat(auto-fit,minmax(320px,1fr))] gap-4">
        @for (f of formatos.value() ?? []; track f.id) {
          <article class="tarjeta flex flex-col gap-4 p-5">
            <div class="flex items-start justify-between gap-3">
              <div>
                <h2 class="font-display text-[19px] font-semibold">{{ f.nombre }}</h2>
                <p class="mt-1 text-xs text-gris-2">{{ f.codigo }} · {{ f.paginas }} páginas</p>
              </div>
              <a routerLink="/historias/nueva" class="btn-secundario min-h-10! shrink-0 px-3! text-sm">Usar</a>
            </div>
            <ol class="flex flex-col gap-1 text-[13px] text-tinta-2">
              @for (s of f.secciones; track s.id) {
                <li class="flex justify-between gap-3 border-t border-linea pt-1.5">
                  <span>{{ s.titulo }}</span>
                  <span class="shrink-0 text-gris-2">
                    {{ s.tipo === 'odontograma' ? 'Odontograma' : s.tipo === 'firmas' ? s.firmantes.length + ' firmas' : contar(s.campos) + ' campos' }} · pág. {{ s.pagina }}
                  </span>
                </li>
              }
            </ol>
          </article>
        } @empty {
          @if (formatos.isLoading()) { <p class="text-gris">Cargando…</p> }
        }
      </div>
    </div>
  `,
})
export class Formatos {
  private readonly api = inject(Api);

  protected readonly formatos = resource({
    loader: async () => {
      const lista = await this.api.listarFormatos();
      return Promise.all(lista.map((f) => this.api.formato(f.id)));
    },
  });
  protected readonly error = computed(() => mensajeError(this.formatos.error()));

  protected contar(campos: { tipo: string }[]): number {
    return campos.filter((c) => c.tipo !== 'titulo').length;
  }
}
