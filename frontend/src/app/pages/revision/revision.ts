import { ChangeDetectionStrategy, Component, computed, inject, input, resource, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { Api, ResultadoCompartir, VersionOdontograma, abrirPdf, compartirArchivo, descargarArchivo, mensajeError } from '../../core/api';
import { DocumentoInfo, EstadoSeccion } from '../../core/modelos';
import { evaluar } from '../../core/progreso';
import { BotonMenu } from '../../shared/boton-menu';
import { Icono } from '../../shared/icono';

/** Pantalla 5 · Revisión y PDF final. */
@Component({
  selector: 'app-revision',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icono, BotonMenu],
  template: `
    @if (carga.error()) {
      <div class="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <p role="alert" class="text-error">{{ mensaje(carga.error()) }}</p>
        <a routerLink="/" class="btn-secundario">Volver a historias</a>
      </div>
    } @else if (carga.value(); as v) {
      <div class="flex min-h-dvh flex-col">
        <header class="sticky top-0 z-20 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-borde bg-white/90 px-4 py-2.5 backdrop-blur sm:px-6">
          <app-boton-menu />
          <a routerLink="/" class="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium no-underline">
            <app-icono nombre="atras" /> Historias
          </a>
          <div class="flex min-w-0 flex-1 flex-col sm:flex-none">
            <span class="truncate font-display text-[17px] font-semibold">{{ v.formato.nombre }}</span>
            <span class="truncate text-xs text-gris-2">N° HC {{ v.historia.numero }} · {{ v.historia.paciente }}</span>
          </div>
          @if (completa()) {
            <span class="pildora pildora-completa sm:ml-auto">Completa</span>
          }
        </header>

        <div class="mx-auto flex w-full max-w-[1240px] flex-wrap items-start gap-6 px-4 py-6 sm:px-7 sm:py-7">
          <main class="flex w-full min-w-0 flex-col gap-[18px] lg:w-auto lg:flex-[999_1_460px]">
            <div>
              <h1 class="font-display text-[24px] font-semibold sm:text-[28px]">Revisión final</h1>
              <p class="mt-1.5 text-sm text-gris">
                @if (completa()) {
                  La historia está finalizada. Puedes ver, descargar o imprimir el PDF.
                } @else {
                  Revisa lo pendiente antes de generar el PDF. Puedes volver a cualquier sección.
                }
              </p>
            </div>

            <ul class="tarjeta overflow-hidden" aria-label="Secciones del formato">
              @for (s of estados(); track s.id; let primero = $first) {
                <li class="flex items-center gap-3 px-4 py-3 sm:px-[18px]" [class.border-t]="!primero" [class.border-linea]="!primero">
                  <span class="flex size-[26px] shrink-0 items-center justify-center rounded-full"
                        [class]="s.completa ? 'bg-marca-suave text-marca-texto' : s.obligatoria === false ? 'bg-linea text-gris' : 'bg-aviso-suave text-aviso'">
                    @if (s.completa) { <app-icono nombre="check" [tamano]="14" [grosor]="2.6" /> }
                    @else if (s.obligatoria === false) { <span class="size-1.5 rounded-full bg-current" aria-hidden="true"></span> }
                    @else { <app-icono nombre="alerta" [tamano]="14" [grosor]="2.6" /> }
                  </span>
                  <div class="flex min-w-0 flex-1 flex-col">
                    <span class="text-sm font-medium">{{ s.nombre }}</span>
                    <span class="text-xs" [class]="s.completa || s.obligatoria === false ? 'text-gris-2' : 'text-aviso'">{{ s.nota }}</span>
                  </div>
                  <a [routerLink]="['/historias', id(), 'seccion', s.id]"
                     class="inline-flex min-h-11 items-center rounded-lg px-3 text-[13px] font-medium no-underline hover:bg-fondo">
                    {{ completa() && s.id !== 'firmas' ? 'Ver' : s.id === 'firmas' ? 'Firmar' : 'Editar' }}<span class="sr-only"> {{ s.nombre }}</span>
                  </a>
                </li>
              }
            </ul>
          </main>

          <aside class="flex w-full flex-col gap-3.5 lg:max-w-[420px] lg:flex-[1_1_340px]">
            <div class="tarjeta flex flex-col gap-4 p-5">
              <div class="flex items-center justify-between">
                <span class="text-[15px] font-semibold">PDF de la historia</span>
                <span class="text-xs text-gris-2">{{ v.formato.paginas }} páginas · {{ v.formato.codigo }}</span>
              </div>

              <div class="hidden grid-cols-5 gap-2 sm:grid" aria-hidden="true">
                @for (p of paginas(); track p) {
                  <div class="flex flex-col items-center gap-1">
                    <div class="flex aspect-[595/842] w-full flex-col gap-[3px] rounded-[3px] border border-borde-2 bg-white px-1 py-[5px]">
                      <div class="h-[3px] w-[70%] bg-[#C6D4D3]"></div>
                      <div class="h-[2px] bg-[#2E55B8]" [style.width.%]="40 + ((p * 37) % 45)"></div>
                      <div class="h-[2px] bg-[#DDE6E6]"></div>
                      <div class="h-[2px] bg-[#2E55B8]" [style.width.%]="30 + ((p * 53) % 50)"></div>
                      <div class="h-[2px] bg-[#DDE6E6]"></div>
                    </div>
                    <span class="text-[11px] text-gris">{{ p }}</span>
                  </div>
                }
              </div>

              @if (pendientes() > 0 && !completa()) {
                <p class="rounded-lg bg-aviso-suave px-3 py-2 text-[13px] text-aviso">
                  {{ pendientes() === 1 ? 'Falta 1 sección' : 'Faltan ' + pendientes() + ' secciones' }} por completar para generar el PDF final.
                </p>
              }
              @if (error()) {
                <p role="alert" class="rounded-lg bg-[#FDECEA] px-3 py-2 text-[13px] text-error">{{ error() }}</p>
              }
              @if (aviso()) {
                <p role="status" class="rounded-lg bg-marca-suave px-3 py-2 text-[13px] text-marca-texto">{{ aviso() }}</p>
              }

              <fieldset class="flex flex-col gap-1.5">
                <legend class="mb-1.5 text-[13px] font-medium text-tinta-3">Odontograma en el PDF</legend>
                <div class="grid grid-cols-3 gap-1.5">
                  @for (o of versiones; track o.id) {
                    <button type="button" class="chip justify-center" [attr.aria-pressed]="versionOdo() === o.id" (click)="versionOdo.set(o.id)">
                      {{ o.texto }}
                    </button>
                  }
                </div>
                <p class="text-xs text-gris">{{ ayudaVersion() }}</p>
              </fieldset>

              <button type="button" class="btn-primario min-h-[50px]! text-base" (click)="generar()"
                      [disabled]="trabajando() || (pendientes() > 0 && !completa())">
                <app-icono nombre="descargar" [tamano]="20" [grosor]="2.2" />
                {{ trabajando() ? 'Generando…' : completa() ? 'Descargar PDF' : 'Finalizar y descargar PDF' }}
              </button>
              <div class="grid grid-cols-2 gap-2">
                <button type="button" class="btn-secundario min-h-11! px-2! text-sm" (click)="compartir()" [disabled]="trabajando()"
                        [class.border-marca!]="listo()" [class.text-marca!]="listo()">
                  <app-icono nombre="compartir" /> {{ listo() ? 'Compartir ahora' : 'Compartir' }}
                </button>
                <button type="button" class="btn-secundario min-h-11! px-2! text-sm" (click)="ver()" [disabled]="trabajando()">
                  <app-icono nombre="ver" /> Ver / imprimir
                </button>
              </div>
              <a [routerLink]="['/historias', id(), 'pdf']" class="btn-secundario min-h-11! text-sm">
                <app-icono nombre="firma" /> Anotar sobre el PDF (figuras y textos)
              </a>
              <div class="grid grid-cols-2 gap-2">
                @if (completa()) {
                  @if (puedeReabrir()) {
                    <button type="button" class="btn-secundario min-h-11! px-2! text-sm" (click)="reabrir()" [disabled]="trabajando()">
                      <app-icono nombre="candado" /> Reabrir
                    </button>
                  } @else {
                    <a routerLink="/" class="btn-secundario min-h-11! px-2! text-sm">Volver</a>
                  }
                } @else {
                  <a routerLink="/" class="btn-secundario min-h-11! px-2! text-sm">
                    <app-icono nombre="guardar" /> Guardar borrador
                  </a>
                }
              </div>
            </div>

            @if (documentos.value()?.length) {
              <div class="tarjeta flex flex-col gap-2 p-5">
                <span class="text-[15px] font-semibold">Archivo de PDF</span>
                <p class="text-xs text-gris">Versiones guardadas al finalizar o cuando el docente firmó después.</p>
                <ul class="flex flex-col">
                  @for (d of documentos.value(); track d.id) {
                    <li class="flex items-center gap-3 border-t border-linea py-2 text-sm">
                      <span class="font-medium">v{{ d.version }}</span>
                      <span class="flex-1 text-xs text-gris">{{ fechaHora(d.generadoEn) }} · {{ kb(d.tamanoBytes) }}</span>
                      <button type="button" class="inline-flex size-10 cursor-pointer items-center justify-center rounded-lg text-marca hover:bg-fondo"
                              (click)="compartirVersion(d)" [attr.aria-label]="'Compartir versión ' + d.version" title="Compartir">
                        <app-icono nombre="compartir" [tamano]="16" />
                      </button>
                      <button type="button" class="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-lg px-2 text-[13px] font-medium text-marca hover:bg-fondo"
                              (click)="bajarVersion(d)" [attr.aria-label]="'Descargar versión ' + d.version">
                        <app-icono nombre="descargar" [tamano]="16" /> Descargar
                      </button>
                    </li>
                  }
                </ul>
              </div>
            }

            @if (!completa()) {
              <div class="flex flex-col gap-2 rounded-xl border border-[#F3C9C5] p-4">
                @if (!confirmarEliminar()) {
                  <button type="button" class="self-start text-sm font-medium text-error underline" (click)="confirmarEliminar.set(true)">Eliminar este borrador</button>
                } @else {
                  <p class="text-sm">Se borrarán la historia, sus firmas y sus archivos. No se puede deshacer.</p>
                  <div class="flex gap-2">
                    <button type="button" class="btn-primario min-h-10! bg-error! text-sm hover:bg-[#8E1B15]!" (click)="eliminar()" [disabled]="trabajando()">Sí, eliminar</button>
                    <button type="button" class="btn-secundario min-h-10! text-sm" (click)="confirmarEliminar.set(false)">Cancelar</button>
                  </div>
                }
              </div>
            }

            <p class="px-1 text-xs text-gris">
              Las firmas se capturan en la sección «Firmas». En celular, «Ver / imprimir» abre el PDF en el visor del teléfono.
            </p>
          </aside>
        </div>
      </div>
    } @else {
      <div class="flex min-h-dvh items-center justify-center text-gris">Cargando…</div>
    }
  `,
})
export class Revision {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  readonly id = input.required<string>();

  protected readonly carga = resource({
    params: () => this.id(),
    loader: async ({ params }) => {
      const [historia, yo] = await Promise.all([this.api.historia(params), this.api.me()]);
      const formato = await this.api.formato(historia.formato);
      return { historia, formato, yo };
    },
  });

  protected readonly documentos = resource({
    params: () => ({ id: this.id(), estado: this.carga.value()?.historia.estado }),
    loader: ({ params }) => (params.estado ? this.api.documentos(params.id) : Promise.resolve([])),
  });

  protected readonly trabajando = signal(false);
  protected readonly versiones: { id: VersionOdontograma; texto: string; ayuda: string }[] = [
    { id: 'oficial', texto: 'Oficial', ayuda: 'La hoja del formato oficial con los hallazgos marcados sobre cada diente.' },
    { id: 'nuevo', texto: 'Digital', ayuda: 'Reemplaza esa hoja por el odontograma de 5 caras con el detalle por pieza.' },
    { id: 'ambos', texto: 'Ambos', ayuda: 'La hoja oficial marcada y, justo después, la versión digital (una hoja más).' },
  ];
  protected readonly versionOdo = signal<VersionOdontograma>('oficial');
  protected readonly ayudaVersion = computed(() => this.versiones.find((v) => v.id === this.versionOdo())!.ayuda);
  protected readonly error = signal('');
  protected readonly aviso = signal('');
  /** PDF ya generado, esperando un segundo toque (el navegador lo exige si la generación tardó). */
  protected readonly listo = signal<{ blob: Blob; nombre: string; clave: string } | null>(null);
  protected readonly confirmarEliminar = signal(false);

  protected readonly estados = computed<EstadoSeccion[]>(() => {
    const v = this.carga.value();
    return v ? evaluar(v.formato, v.historia.datos, v.historia.firmas.map((f) => f.firmante)) : [];
  });
  protected readonly pendientes = computed(() => this.estados().filter((s) => !s.completa && s.obligatoria !== false).length);
  protected readonly completa = computed(() => this.carga.value()?.historia.estado === 'completa');
  protected readonly puedeReabrir = computed(() => this.carga.value()?.yo.rol !== 'operador');
  protected readonly paginas = computed(() =>
    Array.from({ length: Math.min(this.carga.value()?.formato.paginas ?? 0, 10) }, (_, i) => i + 1),
  );

  protected mensaje = mensajeError;
  protected kb = (b: number) => `${Math.max(1, Math.round(b / 1024))} KB`;
  protected fechaHora(iso: string): string {
    const d = new Date(iso);
    const p = (n: number) => String(n).padStart(2, '0');
    return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  private nombreArchivo(): string {
    const h = this.carga.value()!.historia;
    return `HC-${h.numero}-${h.paciente.split(',')[0].trim().replace(/\s+/g, '_')}.pdf`;
  }

  protected async generar(): Promise<void> {
    this.trabajando.set(true);
    this.error.set('');
    try {
      if (!this.completa()) {
        const h = await this.api.finalizar(this.id());
        this.carga.update((v) => (v ? { ...v, historia: h } : v));
      }
      descargarArchivo(await this.api.pdf(this.id(), this.versionOdo()), this.nombreArchivo());
    } catch (e) {
      if (e instanceof HttpErrorResponse && e.status === 422) this.carga.reload();
      this.error.set(mensajeError(e));
    } finally {
      this.trabajando.set(false);
    }
  }

  private avisar(r: ResultadoCompartir): void {
    this.aviso.set(
      r === 'descargado'
        ? 'Este navegador no permite compartir archivos: se descargó el PDF para que lo adjuntes en WhatsApp o en un correo.'
        : r === 'reintentar'
          ? 'El PDF está listo. Toca «Compartir» otra vez para elegir con qué app enviarlo.'
          : '',
    );
  }

  /** Comparte el PDF (menú del sistema: WhatsApp, correo, Drive…). */
  protected async compartir(): Promise<void> {
    this.error.set('');
    const clave = 'actual-' + this.versionOdo();
    const previo = this.listo();
    if (previo && previo.clave === clave) {
      const r = await compartirArchivo(previo.blob, previo.nombre, this.tituloCompartir());
      if (r !== 'reintentar') this.listo.set(null);
      return this.avisar(r);
    }
    this.trabajando.set(true);
    try {
      const blob = await this.api.pdf(this.id(), this.versionOdo());
      const nombre = this.nombreArchivo();
      const r = await compartirArchivo(blob, nombre, this.tituloCompartir());
      this.listo.set(r === 'reintentar' ? { blob, nombre, clave } : null);
      this.avisar(r);
    } catch (e) {
      this.error.set(mensajeError(e));
    } finally {
      this.trabajando.set(false);
    }
  }

  protected async compartirVersion(d: DocumentoInfo): Promise<void> {
    this.error.set('');
    const h = this.carga.value()!.historia;
    const clave = 'doc-' + d.id;
    const previo = this.listo();
    try {
      const blob = previo?.clave === clave ? previo.blob : await this.api.documento(this.id(), d.id);
      const nombre = `HC-${h.numero}-v${d.version}.pdf`;
      const r = await compartirArchivo(blob, nombre, this.tituloCompartir());
      this.listo.set(r === 'reintentar' ? { blob, nombre, clave } : null);
      this.avisar(r);
    } catch (e) {
      this.error.set(mensajeError(e));
    }
  }

  private tituloCompartir(): string {
    const h = this.carga.value()!.historia;
    return `Historia clínica N° ${h.numero} · ${h.paciente}`;
  }

  protected async ver(): Promise<void> {
    this.trabajando.set(true);
    this.error.set('');
    try {
      await abrirPdf(() => this.api.pdf(this.id(), this.versionOdo()));
    } catch (e) {
      this.error.set(mensajeError(e));
    } finally {
      this.trabajando.set(false);
    }
  }

  protected async bajarVersion(d: DocumentoInfo): Promise<void> {
    try {
      const h = this.carga.value()!.historia;
      descargarArchivo(await this.api.documento(this.id(), d.id), `HC-${h.numero}-v${d.version}.pdf`);
    } catch (e) {
      this.error.set(mensajeError(e));
    }
  }

  protected async eliminar(): Promise<void> {
    this.trabajando.set(true);
    try {
      await this.api.eliminar(this.id());
      await this.router.navigate(['/']);
    } catch (e) {
      this.error.set(mensajeError(e));
      this.trabajando.set(false);
    }
  }

  protected async reabrir(): Promise<void> {
    this.trabajando.set(true);
    this.error.set('');
    try {
      await this.api.reabrir(this.id());
      await this.router.navigate(['/historias', this.id(), 'seccion', this.estados()[0]?.id ?? 'apertura']);
    } catch (e) {
      this.error.set(mensajeError(e));
    } finally {
      this.trabajando.set(false);
    }
  }
}
