import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, effect, inject, input, resource, signal, viewChild,
} from '@angular/core';
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { Api } from '../../core/api';

/** Tamaño de la lupa (px) y cuánto amplía respecto de la miniatura. */
const LUPA = 230;
const AUMENTO = 3;

/**
 * Hoja real del PDF oficial (con los datos escritos encima) en la que cae la sección actual.
 * Se vuelve a pedir a la API cada vez que el borrador se guarda (`version`).
 * Con el mouse encima aparece una lupa para leer el detalle.
 */
@Component({
  selector: 'app-vista-pdf',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex items-center justify-between">
      <span class="text-[13px] font-semibold text-tinta-2">Así queda en el PDF</span>
      <span class="text-xs text-gris">Hoja {{ pagina() }} de {{ paginas() }}</span>
    </div>
    <div #marco class="group relative mt-2 aspect-[595/842] cursor-zoom-in rounded-xl border border-borde bg-white shadow-[0_1px_3px_rgba(15,23,42,.06)]"
         role="img" [attr.aria-label]="'Vista previa de la hoja ' + pagina() + ' del PDF'"
         (pointermove)="mover($event)" (pointerleave)="lupa.set(null)" (pointerdown)="mover($event)">
      <div class="absolute inset-0 overflow-hidden rounded-xl"><canvas #lienzo class="block size-full"></canvas></div>
      @if (doc.error()) {
        <p class="absolute inset-0 flex items-center justify-center p-4 text-center text-xs text-gris">No se pudo cargar la vista previa. Usa «Ver PDF».</p>
      } @else if (doc.isLoading()) {
        <span class="absolute right-2 top-2 flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-[11px] text-gris shadow-sm">
          <span class="giro size-3! border-[1.5px]!" aria-hidden="true"></span> Actualizando…
        </span>
      }
      @if (!lupa()) {
        <span class="pointer-events-none absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-tinta/75 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5M11 8v6M8 11h6" /></svg>
          Lupa
        </span>
      }
      <canvas #vidrio aria-hidden="true"
              class="pointer-events-none absolute z-10 rounded-full border-2 border-white bg-white shadow-[0_10px_30px_rgba(15,23,42,.35),0_0_0_1px_rgba(15,23,42,.15)] transition-opacity duration-150"
              [style.width.px]="tamanoLupa" [style.height.px]="tamanoLupa"
              [style.left.px]="(lupa()?.x ?? 0) - tamanoLupa / 2" [style.top.px]="(lupa()?.y ?? 0) - tamanoLupa / 2"
              [class.opacity-0]="!lupa()"></canvas>
    </div>
    <p class="mt-2 text-xs text-gris">Es la hoja del formato oficial con tus datos en azul. Pasa el mouse encima para ampliarla. Se actualiza unos segundos después de guardar.</p>
  `,
})
export class VistaPdf {
  readonly historiaId = input.required<string>();
  readonly pagina = input.required<number>();
  readonly paginas = input.required<number>();
  /** Cambia cada vez que se guarda el borrador. */
  readonly version = input(0);

  protected readonly tamanoLupa = LUPA;
  protected readonly lupa = signal<{ x: number; y: number } | null>(null);

  private readonly api = inject(Api);
  private readonly lienzo = viewChild.required<ElementRef<HTMLCanvasElement>>('lienzo');
  private readonly vidrio = viewChild.required<ElementRef<HTMLCanvasElement>>('vidrio');
  private readonly marco = viewChild.required<ElementRef<HTMLElement>>('marco');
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

  /** Se dibuja en alta resolución: la miniatura la reduce el navegador y la lupa usa el detalle. */
  private async dibujar(d: PDFDocumentProxy, n: number): Promise<void> {
    if (this.anterior && this.anterior !== d) void this.cargas.get(this.anterior)?.destroy();
    this.anterior = d;
    this.tarea?.cancel();
    const lienzo = this.lienzo().nativeElement;
    const pagina = await d.getPage(Math.min(Math.max(n, 1), d.numPages));
    const base = pagina.getViewport({ scale: 1 });
    const dpr = window.devicePixelRatio || 1;
    const escala = Math.min(((lienzo.clientWidth || 300) * dpr * AUMENTO) / base.width, 5);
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

  protected mover(e: PointerEvent): void {
    if (e.pointerType === 'touch' && e.type === 'pointermove' && !e.isPrimary) return;
    const marco = this.marco().nativeElement.getBoundingClientRect();
    const x = e.clientX - marco.left;
    const y = e.clientY - marco.top;
    if (x < 0 || y < 0 || x > marco.width || y > marco.height) return this.lupa.set(null);
    this.lupa.set({ x, y });

    const fuente = this.lienzo().nativeElement;
    if (!fuente.width) return;
    const vidrio = this.vidrio().nativeElement;
    const dpr = window.devicePixelRatio || 1;
    const lado = Math.round(LUPA * dpr);
    if (vidrio.width !== lado) vidrio.width = vidrio.height = lado;
    // Píxeles del lienzo por píxel de pantalla, y el recorte que entra en la lupa.
    const k = fuente.width / marco.width;
    const recorte = (LUPA / AUMENTO) * k;
    const ctx = vidrio.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, lado, lado);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(fuente, x * k - recorte / 2, y * k - recorte / 2, recorte, recorte, 0, 0, lado, lado);
  }
}
