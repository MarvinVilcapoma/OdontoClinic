import { ChangeDetectionStrategy, Component, effect, inject, input, resource, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api, mensajeError } from '../../core/api';
import { PacienteResumen } from '../../core/modelos';
import { Fecha } from '../../shared/fecha';
import { Hora } from '../../shared/hora';
import { BotonMenu } from '../../shared/boton-menu';
import { Icono } from '../../shared/icono';

function hoy(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function ahora(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Pantalla 2 Â· Nueva historia â€” elegir formato y datos de apertura. */
@Component({
  selector: 'app-nueva-historia',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, Icono, BotonMenu, Fecha, Hora],
  template: `
    <div class="flex min-h-dvh flex-col">
      <header class="sticky top-0 z-20 flex h-16 flex-wrap items-center gap-4 border-b border-borde bg-white/90 px-4 backdrop-blur sm:px-6">
        <app-boton-menu />
        <a routerLink="/" class="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium no-underline">
          <app-icono nombre="atras" /> Historias
        </a>
        <span class="font-display text-lg font-semibold">Nueva historia clÃ­nica</span>
      </header>

      <main class="mx-auto flex w-full max-w-[1200px] flex-col gap-8 px-4 py-9 sm:px-6">
        <section class="flex flex-col gap-3.5">
          <div>
            <h1 class="font-display text-[26px] font-semibold">1. Paciente</h1>
            <p class="mt-1.5 text-sm text-gris">Si el paciente ya vino antes, bÃºscalo por DNI o nombre para no registrarlo dos veces.</p>
          </div>
          <div class="flex flex-wrap gap-2" role="group" aria-label="Tipo de paciente">
            <button type="button" class="chip" [attr.aria-pressed]="!modoExistente()" (click)="modoExistente.set(false); pacienteElegido.set(null)">Paciente nuevo</button>
            <button type="button" class="chip" [attr.aria-pressed]="modoExistente()" (click)="modoExistente.set(true)">Paciente que ya vino</button>
          </div>
          @if (modoExistente()) {
            @if (pacienteElegido(); as p) {
              <div class="tarjeta flex flex-wrap items-center gap-3 border-marca! p-4">
                <div class="flex min-w-0 flex-1 flex-col">
                  <span class="font-medium">{{ p.nombre }}</span>
                  <span class="text-xs text-gris">DNI {{ p.dni ?? "â€”" }} Â· {{ p.historias }} historia(s) anteriores</span>
                </div>
                <button type="button" class="btn-secundario min-h-10! px-3! text-sm" (click)="pacienteElegido.set(null)">Cambiar</button>
              </div>
            } @else {
              <div class="tarjeta flex flex-col gap-3 p-4">
                <label class="etiqueta">Buscar por DNI, nombre o celular
                  <input class="entrada" type="search" (input)="buscarPaciente($any($event.target).value)" autocomplete="off" />
                </label>
                @if (encontrados.isLoading()) { <p class="text-sm text-gris">Buscandoâ€¦</p> }
                <ul class="flex flex-col">
                  @for (p of encontrados.value() ?? []; track p.id) {
                    <li>
                      <button type="button" class="flex min-h-12 w-full cursor-pointer flex-col items-start justify-center rounded-lg border-t border-linea px-2 text-left hover:bg-fondo"
                              (click)="pacienteElegido.set(p)">
                        <span class="text-sm font-medium">{{ p.nombre }}</span>
                        <span class="text-xs text-gris">DNI {{ p.dni ?? "â€”" }}@if (p.celular) { Â· {{ p.celular }} }</span>
                      </button>
                    </li>
                  } @empty {
                    @if (terminoPaciente() && !encontrados.isLoading()) {
                      <li class="text-sm text-gris">No se encontrÃ³. Revisa el DNI o elige Â«Paciente nuevoÂ».</li>
                    }
                  }
                </ul>
              </div>
            }
          }
        </section>

        <section class="flex flex-col gap-3.5">
          <div>
            <h2 class="font-display text-[22px] font-semibold">2. Elige el formato</h2>
            <p class="mt-1.5 text-sm text-gris">
              Se usa el formato oficial del centro odontolÃ³gico; el PDF final sale con la misma estructura, con tus datos escritos encima.
            </p>
          </div>

          @if (formatos.error()) {
            <p role="alert" class="text-sm text-error">{{ mensaje(formatos.error()) }}</p>
          }

          <div class="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-4">
            @for (f of formatos.value() ?? []; track f.id) {
              <button type="button" (click)="formato.set(f.id)" [attr.aria-pressed]="formato() === f.id"
                      class="flex cursor-pointer items-start gap-4 rounded-[14px] border-2 bg-white p-5 text-left"
                      [class]="formato() === f.id ? 'border-marca shadow-[0_0_0_4px_var(--color-marca-suave)]' : 'border-borde'">
                <div class="flex h-[84px] w-16 shrink-0 flex-col gap-[5px] rounded-md border border-[#D5E0E0] bg-[#F1F5F5] px-2 py-2.5" aria-hidden="true">
                  <div class="h-[5px] w-[70%] rounded-sm bg-[#9FB4B3]"></div>
                  <div class="h-[3px] rounded-sm bg-[#C6D4D3]"></div>
                  <div class="h-[3px] rounded-sm bg-[#C6D4D3]"></div>
                  <div class="h-[3px] w-[80%] rounded-sm bg-[#C6D4D3]"></div>
                  <div class="mt-1 h-3.5 rounded-sm border border-[#C6D4D3]"></div>
                </div>
                <div class="flex flex-1 flex-col gap-1.5">
                  <span class="font-display text-[19px] font-semibold">{{ f.nombre }}</span>
                  <span class="text-[13px] text-gris">{{ f.detalle }} Â· {{ f.paginas }} pÃ¡ginas</span>
                  <span class="text-xs text-gris-2">{{ f.codigo }}</span>
                </div>
                @if (formato() === f.id) {
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"
                       class="shrink-0 text-marca" role="img" aria-label="Seleccionado">
                    <circle cx="12" cy="12" r="10" /><path d="m8 12 3 3 5-6" />
                  </svg>
                }
              </button>
            }
          </div>
        </section>

        <section class="flex flex-col gap-3.5">
          <h2 class="font-display text-[22px] font-semibold">3. Datos de apertura</h2>
          <div class="tarjeta grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-x-5 gap-y-[18px] p-6">
            <label class="etiqueta">NÂ° de historia clÃ­nica
              <input type="text" value="Se asigna automÃ¡ticamente" readonly class="entrada-lectura" />
            </label>
            <label class="etiqueta">Fecha de registro
              <app-fecha [(valor)]="fecha" />
            </label>
            <label class="etiqueta">Hora
              <app-hora [(valor)]="hora" />
            </label>
            <label class="etiqueta">Operador
              <input type="text" class="entrada" placeholder="Nombre del operador" [(ngModel)]="operador" name="operador" />
            </label>
            <div class="col-span-full flex flex-col gap-1.5">
              <span class="text-[13px] font-medium text-tinta-3" id="tipo-hc">Tipo de HC</span>
              <div class="flex flex-wrap gap-2" role="group" aria-labelledby="tipo-hc">
                <button type="button" class="chip" [attr.aria-pressed]="tipo() === 'integral'" (click)="tipo.set('integral')">Tratamiento integral</button>
                <button type="button" class="chip" [attr.aria-pressed]="tipo() === 'especifico'" (click)="tipo.set('especifico')">Tratamiento especÃ­fico</button>
              </div>
            </div>
          </div>
        </section>

        @if (error()) {
          <p role="alert" class="rounded-lg bg-[#FDECEA] px-3 py-2 text-sm text-error">{{ error() }}</p>
        }

        <div class="flex flex-wrap justify-end gap-3">
          <a routerLink="/" class="btn-secundario">Cancelar</a>
          <button type="button" class="btn-primario" (click)="empezar()" [disabled]="creando() || !formato() || (modoExistente() && !pacienteElegido())">
            {{ creando() ? 'Creandoâ€¦' : 'Empezar a llenar' }}
            <app-icono nombre="siguiente" [grosor]="2.2" />
          </button>
        </div>
      </main>
    </div>
  `,
})
export class NuevaHistoria {
  private readonly api = inject(Api);
  private readonly router = inject(Router);

  /** ?paciente=<id> desde la pantalla Pacientes. */
  readonly paciente = input<string | undefined>();

  protected readonly formatos = resource({ loader: () => this.api.listarFormatos() });
  protected readonly modoExistente = signal(false);
  protected readonly pacienteElegido = signal<PacienteResumen | null>(null);
  protected readonly terminoPaciente = signal("");
  private esperaPaciente?: ReturnType<typeof setTimeout>;
  protected readonly encontrados = resource({
    params: () => this.terminoPaciente(),
    loader: ({ params }) => (params.length >= 2 ? this.api.listarPacientes(params) : Promise.resolve([])),
  });
  protected readonly formato = signal('adulto');
  protected readonly tipo = signal<'integral' | 'especifico'>('integral');
  protected readonly creando = signal(false);
  protected readonly error = signal('');
  protected fecha = hoy();
  protected hora = ahora();
  protected operador = '';

  constructor() {
    // Viene desde Pacientes â€º Nueva historia: se preselecciona el paciente.
    effect(() => {
      const id = this.paciente();
      if (!id) return;
      untracked(() => {
        this.modoExistente.set(true);
        this.api.listarPacientes("").then((l) => this.pacienteElegido.set(l.find((p) => p.id === id) ?? null));
      });
    });
    this.api.me().then((op) => (this.operador ||= op.nombreCompleto)).catch(() => {});
    effect(() => {
      const lista = this.formatos.value();
      if (lista?.length && !lista.some((f) => f.id === this.formato())) this.formato.set(lista[0].id);
    });
  }

  protected mensaje = mensajeError;

  protected buscarPaciente(v: string): void {
    clearTimeout(this.esperaPaciente);
    this.esperaPaciente = setTimeout(() => this.terminoPaciente.set(v.trim()), 300);
  }

  protected async empezar(): Promise<void> {
    this.creando.set(true);
    this.error.set('');
    try {
      const h = await this.api.crearHistoria({
        formato: this.formato(),
        tipo: this.tipo(),
        fechaRegistro: this.fecha || null,
        horaRegistro: this.hora || null,
        operador: this.operador.trim() || null,
        pacienteId: this.modoExistente() ? (this.pacienteElegido()?.id ?? null) : null,
      });
      await this.router.navigate(['/historias', h.id, 'seccion', h.seccionActual ?? 'filiacion']);
    } catch (e) {
      this.error.set(mensajeError(e));
    } finally {
      this.creando.set(false);
    }
  }
}
