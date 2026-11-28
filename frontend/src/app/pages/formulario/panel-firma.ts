import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, inject, input, output, signal, viewChild,
} from '@angular/core';
import { Icono } from '../../shared/icono';

const ALTO = 190;

/** Lienzo para firmar con el dedo, un lápiz o el mouse. Entrega un PNG recortado. */
@Component({
  selector: 'app-panel-firma',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icono],
  host: { class: 'flex flex-col gap-2' },
  template: `
    <div class="relative overflow-hidden rounded-xl border-2 border-dashed border-borde-2 bg-white" #marco>
      <canvas #lienzo class="block w-full cursor-crosshair touch-none select-none" [style.height.px]="alto"
              role="img" [attr.aria-label]="etiqueta()"
              (pointerdown)="empezar($event)" (pointermove)="mover($event)"
              (pointerup)="terminar($event)" (pointercancel)="terminar($event)" (pointerleave)="terminar($event)"></canvas>
      <div class="pointer-events-none absolute inset-x-6 bottom-10 border-b border-borde-2"></div>
      @if (vacio()) {
        <span class="pointer-events-none absolute inset-x-0 bottom-3 text-center text-xs text-gris-2">Firma aquí con el dedo, un lápiz o el mouse</span>
      }
    </div>
    <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <button type="button" class="btn-secundario min-h-11! text-sm" (click)="limpiar()" [disabled]="vacio() || ocupado()">
        <app-icono nombre="basura" [tamano]="16" /> Borrar trazo
      </button>
      <button type="button" class="btn-primario min-h-11! text-sm" (click)="confirmar()" [disabled]="vacio() || ocupado()">
        <app-icono nombre="check" [tamano]="16" [grosor]="2.4" /> {{ ocupado() ? 'Guardando…' : 'Guardar firma' }}
      </button>
    </div>
  `,
})
export class PanelFirma {
  readonly etiqueta = input('Área para firmar');
  readonly ocupado = input(false);
  readonly firmada = output<string>();

  protected readonly alto = ALTO;
  protected readonly vacio = signal(true);
  private readonly lienzo = viewChild.required<ElementRef<HTMLCanvasElement>>('lienzo');
  private ctx!: CanvasRenderingContext2D;
  private dibujando = false;
  private ultimo: { x: number; y: number } | null = null;
  private caja = { x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity };

  constructor() {
    const destruir = inject(DestroyRef);
    afterNextRender(() => {
      this.ajustar();
      // Si cambia el ancho (rotar el celular), se reajusta el lienzo mientras siga vacío.
      const obs = new ResizeObserver(() => this.vacio() && this.ajustar());
      obs.observe(this.lienzo().nativeElement);
      destruir.onDestroy(() => obs.disconnect());
    });
  }

  private ajustar(): void {
    const c = this.lienzo().nativeElement;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(c.clientWidth * dpr);
    c.height = Math.round(ALTO * dpr);
    this.ctx = c.getContext('2d')!;
    this.ctx.scale(dpr, dpr);
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    this.ctx.strokeStyle = '#12232B';
    this.ctx.lineWidth = 2.4;
  }

  private punto(e: PointerEvent): { x: number; y: number } {
    const r = this.lienzo().nativeElement.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  protected empezar(e: PointerEvent): void {
    e.preventDefault();
    this.lienzo().nativeElement.setPointerCapture(e.pointerId);
    this.dibujando = true;
    this.ultimo = this.punto(e);
    this.trazar(this.ultimo, this.ultimo, e.pressure);
  }

  protected mover(e: PointerEvent): void {
    if (!this.dibujando || !this.ultimo) return;
    e.preventDefault();
    // Los eventos agrupados dan trazos más suaves en pantallas táctiles.
    const eventos = e.getCoalescedEvents?.() ?? [e];
    for (const ev of eventos.length ? eventos : [e]) {
      const p = this.punto(ev);
      this.trazar(this.ultimo, p, ev.pressure);
      this.ultimo = p;
    }
  }

  protected terminar(_e: PointerEvent): void {
    this.dibujando = false;
    this.ultimo = null;
  }

  private trazar(a: { x: number; y: number }, b: { x: number; y: number }, presion: number): void {
    const ctx = this.ctx;
    ctx.lineWidth = presion > 0 && presion !== 0.5 ? 1.4 + presion * 2.4 : 2.4;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x + 0.01, b.y + 0.01);
    ctx.stroke();
    this.caja = {
      x1: Math.min(this.caja.x1, a.x, b.x), y1: Math.min(this.caja.y1, a.y, b.y),
      x2: Math.max(this.caja.x2, a.x, b.x), y2: Math.max(this.caja.y2, a.y, b.y),
    };
    if (this.vacio()) this.vacio.set(false);
  }

  limpiar(): void {
    const c = this.lienzo().nativeElement;
    this.ctx.clearRect(0, 0, c.width, c.height);
    this.caja = { x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity };
    this.vacio.set(true);
  }

  /** Recorta al área firmada (con margen) para que el PNG pese poco. */
  protected confirmar(): void {
    const c = this.lienzo().nativeElement;
    const dpr = window.devicePixelRatio || 1;
    const m = 8;
    const x = Math.max(0, (this.caja.x1 - m) * dpr);
    const y = Math.max(0, (this.caja.y1 - m) * dpr);
    const w = Math.min(c.width - x, (this.caja.x2 - this.caja.x1 + 2 * m) * dpr);
    const h = Math.min(c.height - y, (this.caja.y2 - this.caja.y1 + 2 * m) * dpr);

    const escala = Math.min(1, 900 / w);
    const salida = document.createElement('canvas');
    salida.width = Math.max(1, Math.round(w * escala));
    salida.height = Math.max(1, Math.round(h * escala));
    salida.getContext('2d')!.drawImage(c, x, y, w, h, 0, 0, salida.width, salida.height);
    this.firmada.emit(salida.toDataURL('image/png'));
  }
}
