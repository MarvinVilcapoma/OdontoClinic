import {
  ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, resource, signal, untracked,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { Api, abrirPdf, compartirArchivo, descargarArchivo, mensajeError } from '../../core/api';
import { Datos, DatosOdontograma, FirmaInfo, HistoriaDetalle, Seccion } from '../../core/modelos';
import { calcularEdad, evaluar } from '../../core/progreso';
import { BotonMenu } from '../../shared/boton-menu';
import { Icono } from '../../shared/icono';
import { Campo } from './campo';
import { Evoluciones } from './evoluciones';
import { Odontograma } from './odontograma';
import { SeccionFirmas } from './seccion-firmas';
import { VistaPdf } from './vista-pdf';

type EstadoGuardado = 'guardado' | 'pendiente' | 'guardando' | 'error';

/**
 * Pantallas 3 y 4 · Llenado punto por punto, odontograma y firmas.
 * En laptop se ve la vista previa del PDF al costado; en celular y tablet vertical,
 * el botón «Ver PDF» abre el PDF real.
 */
@Component({
  selector: 'app-formulario',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, RouterLink, Icono, BotonMenu, Campo, VistaPdf, Odontograma, Evoluciones, SeccionFirmas],
  host: { '(window:beforeunload)': 'alSalir($event)' },
  template: `
    @if (carga.error()) {
      <div class="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <p role="alert" class="text-error">{{ mensaje(carga.error()) }}</p>
        <a routerLink="/" class="btn-secundario">Volver a historias</a>
      </div>
    } @else if (formato() && seccionActual(); as s) {
      @let f = formato()!;
      <div class="flex min-h-dvh flex-col">
        <header class="z-20 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-borde bg-white/90 px-4 py-2 backdrop-blur sticky top-0 sm:py-2.5 sm:px-6">
          <app-boton-menu />
          @if (esOdontograma() && anterior()) {
            <a [routerLink]="['/historias', id(), 'seccion', anterior()!.id]" class="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium no-underline">
              <app-icono nombre="atras" /> <span class="hidden sm:inline">Volver al formulario</span><span class="sm:hidden">Atrás</span>
            </a>
          } @else {
            <a routerLink="/" class="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium no-underline">
              <app-icono nombre="atras" /> Historias
            </a>
          }
          <div class="flex min-w-0 flex-1 flex-col sm:flex-none">
            <span class="truncate font-display text-[17px] font-semibold">{{ f.nombre }}</span>
            <span class="truncate text-xs text-gris-2">N° HC {{ carga.value()?.historia?.numero }} · {{ paciente() }}</span>
          </div>
          <div class="flex w-full items-center gap-x-2.5 sm:w-auto sm:flex-[1_1_200px] sm:justify-end">
            <span class="shrink-0 text-xs text-gris">{{ completas() }}/{{ estados().length }}<span class="hidden sm:inline"> secciones</span></span>
            <div class="barra min-w-12 flex-1 sm:w-40 sm:flex-none" role="progressbar" [attr.aria-valuenow]="avance()" aria-valuemin="0" aria-valuemax="100" aria-label="Avance de la historia">
              <span [style.width.%]="avance()"></span>
            </div>
            <span class="inline-flex items-center gap-1.5 text-xs sm:min-w-[140px]" role="status"
                  [class]="guardado() === 'error' ? 'text-error' : 'text-marca-texto'">
              @switch (guardado()) {
                @case ('guardado') { <app-icono nombre="check" [tamano]="14" [grosor]="2.2" /> <span class="sr-only sm:not-sr-only">Guardado</span> }
                @case ('error') {
                  <app-icono nombre="alerta" [tamano]="14" [grosor]="2.2" /> No se pudo guardar
                  <button type="button" class="min-h-8 cursor-pointer underline" (click)="guardar()">Reintentar</button>
                }
                @default { Guardando… }
              }
            </span>
            <div class="flex shrink-0 overflow-hidden rounded-[10px] border border-borde-2 bg-white shadow-[0_1px_2px_rgba(15,23,42,.04)]" role="group" aria-label="PDF">
              <button type="button" class="grid size-10 cursor-pointer place-items-center text-tinta-2 hover:bg-fondo hover:text-marca disabled:opacity-50"
                      title="Descargar PDF" aria-label="Descargar PDF" (click)="descargarPdf()" [disabled]="abriendoPdf()">
                <app-icono nombre="descargar" [tamano]="17" />
              </button>
              <button type="button" class="grid size-10 cursor-pointer place-items-center border-l border-borde-2 text-tinta-2 hover:bg-fondo hover:text-marca disabled:opacity-50"
                      [title]="pdfListo() ? 'Compartir ahora' : 'Compartir PDF'" [attr.aria-label]="pdfListo() ? 'Compartir ahora' : 'Compartir PDF'"
                      [class.bg-marca-suave]="pdfListo()" [class.text-marca]="pdfListo()" (click)="compartirPdf()" [disabled]="abriendoPdf()">
                <app-icono nombre="compartir" [tamano]="17" />
              </button>
            </div>
            <button type="button" class="btn-secundario min-h-10! shrink-0 px-3! text-sm" (click)="verPdf()" [disabled]="abriendoPdf()">
              <app-icono nombre="ver" [tamano]="16" /> {{ abriendoPdf() ? 'Abriendo…' : 'Ver PDF' }}
            </button>
          </div>
        </header>

        @if (vinculado()) {
          <p role="status" class="flex flex-wrap items-center gap-2 border-b border-borde bg-marca-suave px-4 py-2 text-sm text-marca-texto sm:px-7">
            Ese DNI ya estaba registrado: la historia se vinculó a la ficha de <strong>{{ vinculado() }}</strong>.
            <button type="button" class="min-h-8 cursor-pointer underline" (click)="vinculado.set(null)">Entendido</button>
          </p>
        }
        @if (avisoPdf()) {
          <p role="status" class="flex items-center gap-2 border-b border-borde bg-marca-suave px-4 py-2 text-sm text-marca-texto sm:px-6">
            {{ avisoPdf() }}
            <button type="button" class="min-h-8 cursor-pointer underline" (click)="avisoPdf.set('')">Cerrar</button>
          </p>
        }
        @if (errorPdf()) {
          <p role="alert" class="border-b border-borde bg-[#FDECEA] px-4 py-2 text-sm text-error sm:px-7">{{ errorPdf() }}</p>
        }
        @if (soloLectura()) {
          <div class="flex flex-wrap items-center gap-2 border-b border-borde bg-marca-suave px-4 py-2.5 text-sm text-marca-texto sm:px-7">
            <app-icono nombre="candado" [tamano]="16" />
            Esta historia está finalizada y se muestra en modo lectura.
            <a [routerLink]="['/historias', id(), 'revision']" class="font-medium">Ir a la revisión</a>
          </div>
        }

        <div class="flex flex-1 flex-wrap items-start gap-4 px-4 py-4 sm:gap-6 sm:px-6 sm:py-6 lg:flex-nowrap">
          <!-- Celular y tablet: selector de sección plegable -->
          <details class="tarjeta group w-full lg:hidden" #selector>
            <summary class="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 text-sm">
              <app-icono nombre="lista" [tamano]="16" class="text-marca" />
              <span class="text-gris">Sección {{ indice() + 1 }} de {{ estados().length }}:</span>
              <span class="min-w-0 flex-1 truncate font-semibold">{{ s.titulo }}</span>
              <app-icono nombre="atras" [tamano]="16" class="-rotate-90 transition-transform group-open:rotate-90" />
            </summary>
            <ng-container *ngTemplateOutlet="listaSecciones; context: { cerrar: selector }" />
          </details>

          <!-- Laptop: lista lateral (también en odontograma y firmas). Fija al hacer scroll. -->
          <nav aria-label="Secciones del formato" class="tarjeta sticky top-20 hidden max-h-[calc(100dvh-6rem)] w-[230px] shrink-0 overflow-y-auto overscroll-contain lg:flex lg:flex-col 2xl:w-[250px]">
            <ng-container *ngTemplateOutlet="listaSecciones; context: { cerrar: null }" />
          </nav>

          <ng-template #listaSecciones let-cerrar="cerrar">
            <div class="flex flex-col gap-0.5 p-2.5">
              @for (e of estados(); track e.id; let i = $index) {
                <a [routerLink]="['/historias', id(), 'seccion', e.id]" [attr.aria-current]="e.id === s.id ? 'step' : null"
                   (click)="cerrarSelector(cerrar)"
                   class="flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 text-[13px] no-underline"
                   [class]="e.id === s.id ? 'bg-marca-suave font-semibold text-marca-texto' : 'text-tinta-2 hover:bg-fondo hover:text-tinta'">
                  <span class="flex size-[22px] shrink-0 items-center justify-center rounded-full text-[11px] font-semibold"
                        [class]="e.completa ? 'bg-marca text-white' : e.id === s.id ? 'border-[1.5px] border-marca bg-white text-marca-texto' : 'bg-linea text-gris'">
                    @if (e.completa) { <app-icono nombre="check" [tamano]="12" [grosor]="3" /> } @else { {{ i + 1 }} }
                  </span>
                  {{ f.secciones[i].titulo }}
                  @if (e.completa) { <span class="sr-only">(completa)</span> }
                </a>
              }
            </div>
          </ng-template>

          <main class="flex min-w-0 flex-col gap-[18px]" [class]="anchoCompleto() ? 'w-full lg:w-auto lg:flex-[1_1_0%]' : 'w-full lg:w-auto lg:flex-[999_1_440px]'">
            <div>
              @if (s.grupo && s.grupo !== s.titulo) {
                <span class="text-xs font-semibold uppercase tracking-[.06em] text-marca">{{ s.grupo }}</span>
              }
              <h1 class="mt-1 font-display text-[22px] font-semibold sm:text-[26px]">{{ s.titulo }}</h1>
              @if (esOdontograma()) {
                <p class="mt-1.5 text-sm text-gris">Elige un hallazgo y toca los dientes. Se dibuja en la página {{ s.pagina }} del PDF.</p>
              } @else if (s.tipo === 'firmas') {
                <p class="mt-1.5 text-sm text-gris">Firma directamente en la pantalla. Las firmas se guardan como imagen y aparecen en la última página del PDF.</p>
              }
            </div>

            @switch (s.tipo) {
              @case ('odontograma') {
                @if (s.multiple) {
                  <app-evoluciones [seccion]="s" [valor]="valores()" [soloLectura]="soloLectura()" (cambio)="actualizarSeccion($event)" />
                } @else {
                  <app-odontograma [seccion]="s" [valor]="odontograma()" [soloLectura]="soloLectura()"
                                   (cambio)="actualizarSeccion($event)" />
                }
              }
              @case ('firmas') {
                <app-seccion-firmas [historiaId]="id()" [seccion]="s" [firmas]="firmas()" [completa]="soloLectura()"
                                    [esDocente]="esDocente()" [sugeridos]="nombresSugeridos()" (cambio)="alFirmar($event)" />
              }
              @default {
                <div class="tarjeta grid grid-cols-1 gap-x-[18px] gap-y-4 p-4 sm:grid-cols-[repeat(auto-fit,minmax(190px,1fr))] sm:p-[22px]">
                  @for (c of s.campos; track c.id) {
                    <app-campo [campo]="c" [valor]="valores()[c.id]" [soloLectura]="soloLectura()"
                               [edad]="c.tipo === 'edad' ? edad(c.desde) : ''"
                               (cambio)="actualizar(c.id, $event)" />
                  }
                </div>
              }
            }

            <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between sm:gap-3">
              @if (anterior(); as a) {
                <a [routerLink]="['/historias', id(), 'seccion', a.id]" class="btn-secundario">Anterior</a>
              } @else {
                <a routerLink="/" class="btn-secundario">Volver a historias</a>
              }
              <button type="button" class="btn-primario" (click)="avanzar()">
                <span class="truncate">{{ siguiente() ? 'Siguiente: ' + siguiente()!.titulo : 'Ir a la revisión final' }}</span>
                <app-icono nombre="siguiente" [grosor]="2.2" />
              </button>
            </div>
          </main>

          @if (!anchoCompleto()) {
            <aside aria-label="Vista previa del PDF" class="sticky top-20 hidden max-w-[340px] flex-[1_1_280px] lg:block 2xl:max-w-[400px]">
              <app-vista-pdf [historiaId]="id()" [pagina]="s.pagina" [paginas]="f.paginas" [version]="guardados()" />
            </aside>
          }
        </div>
      </div>
    } @else {
      <div class="flex min-h-dvh items-center justify-center text-gris">Cargando historia…</div>
    }
  `,
})
export class Formulario {
  private readonly api = inject(Api);
  private readonly router = inject(Router);

  /** Parámetros de la ruta /historias/:id/seccion/:seccion */
  readonly id = input.required<string>();
  readonly seccion = input.required<string>();

  protected readonly carga = resource({
    params: () => this.id(),
    loader: async ({ params }) => {
      const [historia, yo] = await Promise.all([this.api.historia(params), this.api.me()]);
      const formato = await this.api.formato(historia.formato);
      return { historia, formato, yo };
    },
  });

  protected readonly datos = signal<Datos>({});
  protected readonly firmas = signal<FirmaInfo[]>([]);
  protected readonly guardado = signal<EstadoGuardado>('guardado');
  /** Cuenta los guardados para refrescar la vista previa del PDF. */
  protected readonly guardados = signal(0);
  protected readonly abriendoPdf = signal(false);
  protected readonly errorPdf = signal('');
  protected readonly vinculado = signal<string | null>(null);
  private temporizador?: ReturnType<typeof setTimeout>;
  private enCurso?: Promise<void>;
  private repetir = false;

  protected readonly formato = computed(() => this.carga.value()?.formato);
  protected readonly soloLectura = computed(() => this.carga.value()?.historia.estado === 'completa');
  protected readonly esDocente = computed(() => this.carga.value()?.yo.rol !== 'operador');
  protected readonly estados = computed(() =>
    this.formato() ? evaluar(this.formato()!, this.datos(), this.firmas().map((f) => f.firmante)) : [],
  );
  protected readonly completas = computed(() => this.estados().filter((e) => e.completa).length);
  protected readonly avance = computed(() =>
    this.estados().length ? Math.round((100 * this.completas()) / this.estados().length) : 0,
  );

  protected readonly indice = computed(() => this.formato()?.secciones.findIndex((s) => s.id === this.seccion()) ?? -1);
  protected readonly seccionActual = computed<Seccion | undefined>(() => this.formato()?.secciones[this.indice()]);
  protected readonly anterior = computed(() => this.formato()?.secciones[this.indice() - 1]);
  protected readonly siguiente = computed(() => this.formato()?.secciones[this.indice() + 1]);
  protected readonly esOdontograma = computed(() => this.seccionActual()?.tipo === 'odontograma');
  /** Odontograma y firmas ocupan todo el ancho, sin vista previa al costado. */
  protected readonly anchoCompleto = computed(() => this.seccionActual()?.tipo !== 'campos');
  protected readonly valores = computed(() => this.datos()[this.seccion()] ?? {});
  protected readonly odontograma = computed(() => this.valores() as DatosOdontograma);

  protected readonly paciente = computed(() => {
    const f = this.datos()['filiacion'] ?? {};
    const nombre = [f['apellidos'], f['nombres']].filter((x) => typeof x === 'string' && x.trim()).join(', ');
    return nombre || '[Nombre del paciente]';
  });

  protected readonly nombresSugeridos = computed<Record<string, string>>(() => {
    const d = this.datos();
    const fi = d['filiacion'] ?? {};
    const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
    return {
      paciente: [texto(fi['nombres']), texto(fi['apellidos'])].filter(Boolean).join(' '),
      apoderado: texto(fi['apoderado']),
      operador: texto(d['apertura']?.['operador']),
      docente: this.carga.value()?.yo.nombreCompleto ?? '',
    };
  });

  constructor() {
    // La sección actual siempre visible en la lista lateral (sin mover la página).
    effect(() => {
      this.seccion();
      if (!this.formato()) return;
      setTimeout(() => {
        const nav = document.querySelector<HTMLElement>('nav[aria-label="Secciones del formato"]');
        const item = nav?.querySelector<HTMLElement>('[aria-current="step"]');
        if (!nav || !item) return;
        const arriba = item.offsetTop - nav.clientHeight / 2 + item.clientHeight / 2;
        nav.scrollTo({ top: Math.max(0, arriba), behavior: 'smooth' });
      }, 80);
    });

    // Al cargar la historia, copia sus respuestas y firmas al estado editable.
    effect(() => {
      const v = this.carga.value();
      if (v)
        untracked(() => {
          this.datos.set(structuredClone(v.historia.datos ?? {}));
          this.firmas.set(v.historia.firmas ?? []);
        });
    });

    // Sección inexistente → primera sección; al cambiar de sección se guarda en cuál va.
    effect(() => {
      const f = this.formato();
      const s = this.seccion();
      if (!f) return;
      untracked(() => {
        if (this.indice() < 0) {
          this.router.navigate(['/historias', this.id(), 'seccion', f.secciones[0].id], { replaceUrl: true });
          return;
        }
        window.scrollTo({ top: 0 });
        if (!this.soloLectura() && this.carga.value()?.historia.seccionActual !== s) this.programar(0);
      });
    });

    inject(DestroyRef).onDestroy(() => {
      if (this.guardado() === 'pendiente') void this.guardar();
      clearTimeout(this.temporizador);
    });
  }

  protected mensaje = mensajeError;

  protected edad(desde: string | null | undefined): string {
    const d = this.datos();
    return calcularEdad(d['filiacion']?.[desde ?? 'fecha_nacimiento'], d['apertura']?.['fecha_registro']);
  }

  protected actualizar(campo: string, valor: unknown): void {
    const s = this.seccion();
    this.datos.update((d) => ({ ...d, [s]: { ...(d[s] ?? {}), [campo]: valor } }));
    this.programar();
  }

  protected actualizarSeccion(valores: object): void {
    const s = this.seccion();
    this.datos.update((d) => ({ ...d, [s]: { ...valores } as Record<string, unknown> }));
    this.programar();
  }

  protected cerrarSelector(d: HTMLDetailsElement | null): void {
    if (d) d.open = false;
  }

  protected alFirmar(h: HistoriaDetalle): void {
    this.firmas.set(h.firmas);
  }

  private programar(ms = 800): void {
    if (this.soloLectura()) return;
    clearTimeout(this.temporizador);
    this.guardado.set('pendiente');
    this.temporizador = setTimeout(() => void this.guardar(), ms);
  }

  /** Guarda el borrador. Si llega otro cambio mientras guarda, vuelve a guardar al terminar. */
  async guardar(): Promise<void> {
    clearTimeout(this.temporizador);
    if (this.enCurso) {
      this.repetir = true;
      return this.enCurso;
    }
    this.guardado.set('guardando');
    this.enCurso = (async () => {
      try {
        const r = await this.api.guardarDatos(this.id(), this.datos(), this.seccion());
        if (r.pacienteVinculado) this.vinculado.set(r.pacienteVinculado);
        this.guardado.set('guardado');
        this.guardados.update((n) => n + 1);
      } catch {
        this.guardado.set('error');
      }
    })();
    await this.enCurso;
    this.enCurso = undefined;
    if (this.repetir) {
      this.repetir = false;
      await this.guardar();
    }
  }

  /** PDF generado que espera un segundo toque para compartirse (si la generación tardó). */
  protected readonly pdfListo = signal<Blob | null>(null);
  protected readonly avisoPdf = signal('');

  private async pdfActual(): Promise<Blob> {
    if (!this.soloLectura() && this.guardado() !== 'guardado') await this.guardar();
    return this.api.pdf(this.id());
  }

  private nombrePdf(): string {
    const h = this.carga.value()?.historia;
    return `HC-${h?.numero ?? 'borrador'}-${(this.paciente() || 'paciente').split(',')[0].trim().replace(/\s+/g, '_')}.pdf`;
  }

  protected async descargarPdf(): Promise<void> {
    this.abriendoPdf.set(true);
    this.errorPdf.set('');
    try {
      descargarArchivo(await this.pdfActual(), this.nombrePdf());
    } catch (e) {
      this.errorPdf.set(mensajeError(e));
    } finally {
      this.abriendoPdf.set(false);
    }
  }

  /** Comparte el PDF del borrador (WhatsApp, correo, Drive… desde el menú del sistema). */
  protected async compartirPdf(): Promise<void> {
    this.errorPdf.set('');
    this.avisoPdf.set('');
    const titulo = `Historia clínica N° ${this.carga.value()?.historia?.numero ?? ''} · ${this.paciente()}`;
    let blob = this.pdfListo();
    this.abriendoPdf.set(!blob);
    try {
      blob ??= await this.pdfActual();
      const r = await compartirArchivo(blob, this.nombrePdf(), titulo);
      this.pdfListo.set(r === 'reintentar' ? blob : null);
      if (r === 'reintentar') this.avisoPdf.set('El PDF está listo: toca el botón de compartir otra vez para elegir la app.');
      if (r === 'descargado') this.avisoPdf.set('Este navegador no permite compartir archivos: se descargó el PDF para que lo adjuntes.');
    } catch (e) {
      this.errorPdf.set(mensajeError(e));
    } finally {
      this.abriendoPdf.set(false);
    }
  }

  /** Guarda lo pendiente y abre el PDF real en otra pestaña (funciona igual en celular). */
  protected async verPdf(): Promise<void> {
    this.abriendoPdf.set(true);
    this.errorPdf.set('');
    try {
      await abrirPdf(async () => {
        if (!this.soloLectura() && this.guardado() !== 'guardado') await this.guardar();
        return this.api.pdf(this.id());
      });
    } catch (e) {
      this.errorPdf.set(mensajeError(e));
    } finally {
      this.abriendoPdf.set(false);
    }
  }

  protected async avanzar(): Promise<void> {
    // El inicial se da por revisado al avanzar; los opcionales (evolución) solo cuentan si tienen datos.
    if (this.esOdontograma() && !this.seccionActual()?.opcional && !this.soloLectura() && !this.odontograma().revisado) {
      this.actualizarSeccion({ ...this.odontograma(), revisado: true });
    }
    if (!this.soloLectura() && this.guardado() !== 'guardado') await this.guardar();
    const sig = this.siguiente();
    await this.router.navigate(sig ? ['/historias', this.id(), 'seccion', sig.id] : ['/historias', this.id(), 'revision']);
  }

  protected alSalir(e: BeforeUnloadEvent): void {
    if (this.guardado() === 'pendiente' || this.guardado() === 'guardando') e.preventDefault();
  }
}
