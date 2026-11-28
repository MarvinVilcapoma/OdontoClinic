import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, effect, inject, input, resource, viewChild } from '@angular/core';
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { Api } from '../../core/api';

/**
 * Hoja real del PDF oficial (con los datos escritos encima) en la que cae la sección actual.
 * Se vuelve a pedir a la API cada vez que el borrador se guarda (`version`).
 */
@Component({
  selector: 'app-vista-pdf',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex items-center justify-between">
      <span class="text-[13px] font-semibold text-tinta-2">Así queda en el PDF</span>
      <span class="text-xs text-gris-2">Hoja {{ pagina() }} de {{ paginas() }}</span>
    </div>
    <div class="relative mt-2 aspect-[595/842] overflow-hidden rounded-md border border-[#D5E0E0] bg-white"
         role="img" [attr.aria-label]="'Vista previa de la hoja ' + pagina() + ' del PDF'">
      <canvas #lienzo class="block size-full"></canvas>
      @if (doc.error()) {
        <p class="absolute inset-0 flex items-center justify-center p-4 text-center text-xs text-gris">No se pudo cargar la vista previa. Usa «Ver PDF».</p>
      } @else if (doc.isLoading()) {
        <span class="absolute right-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[11px] text-gris shadow-sm">Actualizando…</span>
      }
    </div>
    <p class="mt-2 text-xs text-gris">Es la hoja del formato oficial con tus datos en azul. Se actualiza unos segundos después de guardar.</p>
  `,
})
export class VistaPdf {
  readonly historiaId = input.required<string>();
  readonly pagina = input.required<number>();
  readonly paginas = input.required<number>();
  /** Cambia cada vez que se guarda el borrador. */
  readonly version = input(0);

  private readonly api = inject(Api);
  private readonly lienzo = viewChild.required<ElementRef<HTMLCanvasElement>>('lienzo');
  private anterior?: PDFDocumentProxy;
  private tarea?: RenderTask;
  /** En pdf.js 6 el documento se libera desde su tarea de carga. */
  private readonly cargas = new WeakMap<PDFDocumentProxy, PDFDocumentLoadingTask>();

  protected readonly doc = resource({
    params: () => ({ id: this.historiaId(), v: this.version() }),
    loader: async ({ params }) => {
      const pdfjs = await import('pdfjs-dist');
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', document.baseURI).toString();
      const bytes = new Uint8Array(await (await this.api.pdf(params.id)).arrayBuffer());
      const carga = pdfjs.getDocument({ data: bytes });
      const doc = await carga.promise;
      this.cargas.set(doc, carga);
      return doc;
    },
  });

  constructor() {
    // Mientras carga la versión nueva se sigue viendo la anterior (el lienzo no se borra).
    effect(() => {
      const d = this.doc.value();
      const n = this.pagina();
      if (d) void this.dibujar(d, n);
    });
    inject(DestroyRef).onDestroy(() => {
      this.tarea?.cancel();
      if (this.anterior) void this.cargas.get(this.anterior)?.destroy();
    });
  }

  private async dibujar(d: PDFDocumentProxy, n: number): Promise<void> {
    if (this.anterior && this.anterior !== d) void this.cargas.get(this.anterior)?.destroy();
    this.anterior = d;
    this.tarea?.cancel();
    const lienzo = this.lienzo().nativeElement;
    const pagina = await d.getPage(Math.min(Math.max(n, 1), d.numPages));
    const base = pagina.getViewport({ scale: 1 });
    const escala = ((lienzo.clientWidth || 300) * (window.devicePixelRatio || 1)) / base.width;
    const vista = pagina.getViewport({ scale: escala });
    const temporal = document.createElement('canvas');
    temporal.width = Math.round(vista.width);
    temporal.height = Math.round(vista.height);
    this.tarea = pagina.render({ canvas: temporal, viewport: vista });
    try {
      await this.tarea.promise;
    } catch {
      return; // cancelado por una versión más nueva
    }
    lienzo.width = temporal.width;
    lienzo.height = temporal.height;
    lienzo.getContext('2d')!.drawImage(temporal, 0, 0);
  }
}
