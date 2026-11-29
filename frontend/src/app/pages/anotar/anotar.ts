import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, untracked, viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Canvas, Ellipse, FabricObject, IText, Line, Path, PencilBrush, Rect, Textbox } from 'fabric';
import { PDFDocument } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist';
import { Api, descargarArchivo, mensajeError } from '../../core/api';
import { BotonMenu } from '../../shared/boton-menu';
import { Icono } from '../../shared/icono';
import { OpcionSelector, Selector } from '../../shared/selector';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', document.baseURI).toString();

type Herramienta = 'desplazar' | 'seleccionar' | 'lapiz' | 'resaltador' | 'rect' | 'elipse' | 'linea' | 'flecha' | 'texto' | 'cuadro';

interface Hoja {
  numero: number;
  ancho: number; // puntos PDF
  alto: number;
  fondo: HTMLCanvasElement;
  capa: Canvas;
}

const COLORES = ['#C62828', '#1A3FA0', '#0E6B66', '#12232B', '#E08A00', '#7A4DB8'];
const GROSORES = [1.5, 3, 6];
const ESTADO_INICIAL = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches ? 'desplazar' : 'seleccionar';

/**
 * Anotaciones libres sobre el PDF de la historia: figuras, flechas, trazos, textos y cuadros de texto.
 * Se guardan solas (como capa aparte, en puntos PDF) y se pueden exportar «aplanadas» dentro del PDF.
 */
@Component({
  selector: 'app-anotar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icono, BotonMenu, Selector],
  host: { '(window:keydown)': 'tecla($event)', '(window:resize)': 'alRedimensionar()' },
  template: `
    <div class="flex min-h-dvh flex-col bg-[#E9EEEE]">
      <header class="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-borde bg-white px-4 py-2 sm:px-6">
        <app-boton-menu />
        <a [routerLink]="['/historias', id(), 'revision']" class="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium no-underline">
          <app-icono nombre="atras" /> Revisión
        </a>
        <div class="flex min-w-0 flex-1 flex-col">
          <span class="font-display text-[17px] font-semibold">Anotar PDF</span>
          <span class="truncate text-xs text-gris-2">{{ titulo() }}</span>
        </div>
        <span class="text-xs" [class]="estadoGuardado() === 'error' ? 'text-error' : 'text-marca-texto'" role="status">
          @switch (estadoGuardado()) {
            @case ('guardado') { Anotaciones guardadas }
            @case ('guardando') { Guardando… }
            @case ('pendiente') { Cambios sin guardar }
            @case ('error') { No se pudo guardar <button type="button" class="underline" (click)="guardar()">Reintentar</button> }
          }
        </span>
        <button type="button" class="btn-primario min-h-10! px-3! text-sm" (click)="exportar()" [disabled]="exportando() || !hojas().length">
          <app-icono nombre="descargar" [tamano]="16" /> {{ exportando() ? 'Exportando…' : 'Exportar PDF anotado' }}
        </button>
      </header>

      <!-- Barra de herramientas -->
      <div class="sticky top-0 z-20 flex flex-col gap-2 border-b border-borde bg-white/95 px-3 py-2 backdrop-blur sm:px-6">
        <div class="flex gap-1 overflow-x-auto pb-1" role="toolbar" aria-label="Herramientas">
          @for (h of herramientas; track h.id) {
            <button type="button" class="chip min-h-10! shrink-0 gap-1.5 px-2.5! text-[13px]!" [attr.aria-pressed]="herramienta() === h.id"
                    (click)="usar(h.id)" [title]="h.texto">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path [attr.d]="h.icono" /></svg>
              <span class="hidden sm:inline">{{ h.texto }}</span><span class="sr-only sm:hidden">{{ h.texto }}</span>
            </button>
          }
        </div>
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div class="flex items-center gap-1" role="group" aria-label="Color">
            @for (c of colores; track c) {
              <button type="button" class="size-8 cursor-pointer rounded-full border-2" [style.background]="c"
                      [class]="color() === c ? 'border-tinta ring-2 ring-marca ring-offset-1' : 'border-white'"
                      [attr.aria-label]="'Color ' + c" [attr.aria-pressed]="color() === c" (click)="cambiarColor(c)"></button>
            }
          </div>
          <div class="flex items-center gap-1" role="group" aria-label="Grosor">
            @for (g of grosores; track g) {
              <button type="button" class="flex size-9 cursor-pointer items-center justify-center rounded-lg border"
                      [class]="grosor() === g ? 'border-marca bg-marca-suave' : 'border-borde bg-white'"
                      [attr.aria-label]="'Grosor ' + g" (click)="cambiarGrosor(g)">
                <span class="block w-5 rounded-full bg-tinta" [style.height.px]="g + 0.5"></span>
              </button>
            }
          </div>
          <div class="flex items-center gap-2 text-[13px] text-tinta-3">Letra
            <app-selector compacto class="w-24" etiqueta="Tamaño de letra" [opciones]="opcionesLetra" [valor]="'' + tamanoLetra()"
                          (valorChange)="cambiarLetra(+$event)" />
          </div>
          <label class="flex min-h-9 cursor-pointer items-center gap-2 text-[13px] text-tinta-3">
            <input type="checkbox" class="size-4 accent-marca" [checked]="relleno()" (change)="cambiarRelleno($any($event.target).checked)" />
            Relleno
          </label>
          <div class="flex items-center gap-1 sm:ml-auto">
            <button type="button" class="chip min-h-9! px-2.5! text-[13px]!" (click)="deshacer()" [disabled]="!historial().length">Deshacer</button>
            <button type="button" class="chip min-h-9! px-2.5! text-[13px]!" (click)="borrarSeleccion()" [disabled]="!haySeleccion()">Borrar</button>
            <button type="button" class="chip min-h-9! w-9 justify-center px-0! text-base" aria-label="Alejar" (click)="zoomar(-0.25)">−</button>
            <span class="w-12 text-center text-xs tabular-nums text-gris">{{ (zoom() * 100).toFixed(0) }}%</span>
            <button type="button" class="chip min-h-9! w-9 justify-center px-0! text-base" aria-label="Acercar" (click)="zoomar(0.25)">+</button>
          </div>
        </div>
        <p class="text-xs text-gris">{{ ayuda() }}</p>
      </div>

      @if (error()) {
        <p role="alert" class="mx-4 mt-3 rounded-lg bg-[#FDECEA] px-3 py-2 text-sm text-error sm:mx-6">{{ error() }}</p>
      }
      @if (cargando()) {
        <p class="p-10 text-center text-gris">Cargando el PDF…</p>
      }

      <div #paginas class="flex flex-col items-center gap-5 overflow-x-auto px-2 py-5 sm:px-6" [class.modo-desplazar]="herramienta() === 'desplazar'"></div>
    </div>
  `,
  styles: `
    :host ::ng-deep .hoja { position: relative; background: #fff; box-shadow: 0 1px 3px rgb(0 0 0 / .12), 0 6px 18px rgb(0 0 0 / .08); }
    :host ::ng-deep .hoja > canvas.fondo { position: absolute; inset: 0; width: 100%; height: 100%; }
    :host ::ng-deep .hoja .canvas-container { position: absolute !important; inset: 0; }
    :host ::ng-deep .hoja .numero { position: absolute; right: 8px; bottom: -20px; font-size: 11px; color: #5B717A; }
    :host ::ng-deep .modo-desplazar .canvas-container { pointer-events: none; }
  `,
})
export class Anotar {
  private readonly api = inject(Api);
  readonly id = input.required<string>();

  private readonly contenedor = viewChild.required<ElementRef<HTMLDivElement>>('paginas');

  protected readonly herramientas: { id: Herramienta; texto: string; icono: string }[] = [
    { id: 'desplazar', texto: 'Desplazar', icono: 'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3' },
    { id: 'seleccionar', texto: 'Seleccionar', icono: 'M4 3l7 17 2-7 7-2z' },
    { id: 'lapiz', texto: 'Lápiz', icono: 'M4 20l4-1 11-11-3-3L5 16zM14 6l3 3' },
    { id: 'resaltador', texto: 'Resaltador', icono: 'M9 15l-4 4h6l2-2M9 15l7-11 4 3-7 11z' },
    { id: 'rect', texto: 'Rectángulo', icono: 'M4 6h16v12H4z' },
    { id: 'elipse', texto: 'Elipse', icono: 'M12 6c4.4 0 8 2.7 8 6s-3.6 6-8 6-8-2.7-8-6 3.6-6 8-6z' },
    { id: 'linea', texto: 'Línea', icono: 'M5 19L19 5' },
    { id: 'flecha', texto: 'Flecha', icono: 'M5 19L19 5M10 5h9v9' },
    { id: 'texto', texto: 'Texto', icono: 'M5 6V4h14v2M12 4v16M9 20h6' },
    { id: 'cuadro', texto: 'Cuadro de texto', icono: 'M3 5h18v14H3zM7 9h10M7 13h7' },
  ];
  protected readonly colores = COLORES;
  protected readonly grosores = GROSORES;
  protected readonly letras = [8, 10, 12, 14, 18, 24, 32];
  protected readonly opcionesLetra: OpcionSelector[] = this.letras.map((t) => ({ valor: String(t), texto: t + ' pt' }));

  protected readonly herramienta = signal<Herramienta>(ESTADO_INICIAL);
  protected readonly color = signal(COLORES[0]);
  protected readonly grosor = signal(GROSORES[1]);
  protected readonly tamanoLetra = signal(12);
  protected readonly relleno = signal(false);
  protected readonly zoom = signal(1);
  protected readonly hojas = signal<Hoja[]>([]);
  protected readonly cargando = signal(true);
  protected readonly error = signal('');
  protected readonly exportando = signal(false);
  protected readonly estadoGuardado = signal<'guardado' | 'pendiente' | 'guardando' | 'error'>('guardado');
  protected readonly historial = signal<{ hoja: number; json: object }[]>([]);
  protected readonly haySeleccion = signal(false);
  protected readonly titulo = signal('');

  private pdfBytes?: Uint8Array;
  private documento?: pdfjs.PDFDocumentProxy;
  private tarea?: pdfjs.PDFDocumentLoadingTask;
  private instantaneas = new Map<number, object>();
  private restaurando = false;
  private temporizador?: ReturnType<typeof setTimeout>;
  private trazo?: { hoja: Hoja; objeto: FabricObject; x: number; y: number };

  protected readonly ayuda = computed(() => ({
    desplazar: 'Mueve la hoja con el dedo. Elige otra herramienta para dibujar o escribir.',
    seleccionar: 'Toca un objeto para moverlo, agrandarlo o girarlo con sus esquinas. Doble toque en un texto para editarlo.',
    lapiz: 'Dibuja a mano alzada.',
    resaltador: 'Resalta con un trazo ancho y transparente.',
    rect: 'Arrastra para dibujar un rectángulo.',
    elipse: 'Arrastra para dibujar una elipse o un círculo.',
    linea: 'Arrastra para trazar una línea.',
    flecha: 'Arrastra desde el inicio hasta la punta de la flecha.',
    texto: 'Toca donde quieras escribir.',
    cuadro: 'Toca para crear un cuadro de texto; luego ajusta su ancho con las esquinas.',
  })[this.herramienta()]);

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => void this.cargar(id));
    });
    inject(DestroyRef).onDestroy(() => {
      if (this.estadoGuardado() === 'pendiente') void this.guardar();
      for (const h of this.hojas()) void h.capa.dispose();
      void this.tarea?.destroy();
    });
  }

  // ───────────── Carga ─────────────

  private async cargar(id: string): Promise<void> {
    this.cargando.set(true);
    this.error.set('');
    try {
      const [blob, anotaciones, historia] = await Promise.all([this.api.pdf(id), this.api.anotaciones(id), this.api.historia(id)]);
      this.titulo.set(`N° HC ${historia.numero} · ${historia.paciente}`);
      this.pdfBytes = new Uint8Array(await blob.arrayBuffer());
      // pdf.js se queda con el buffer que recibe: se le pasa una copia.
      this.tarea = pdfjs.getDocument({ data: this.pdfBytes.slice() });
      this.documento = await this.tarea.promise;
      const paginas = (anotaciones.datos?.['paginas'] ?? {}) as Record<string, object>;
      const hojas: Hoja[] = [];
      for (let n = 1; n <= this.documento.numPages; n++) hojas.push(await this.crearHoja(n, paginas[String(n)]));
      this.hojas.set(hojas);
      this.ajustarAncho();
      this.usar(this.herramienta());
    } catch (e) {
      this.error.set(mensajeError(e));
    } finally {
      this.cargando.set(false);
    }
  }

  private async crearHoja(numero: number, guardado: object | undefined): Promise<Hoja> {
    const pagina = await this.documento!.getPage(numero);
    const vista = pagina.getViewport({ scale: 1 });

    const div = document.createElement('div');
    div.className = 'hoja';
    const fondo = document.createElement('canvas');
    fondo.className = 'fondo';
    const capaEl = document.createElement('canvas');
    const num = document.createElement('span');
    num.className = 'numero';
    num.textContent = `Página ${numero}`;
    div.append(fondo, capaEl, num);
    this.contenedor().nativeElement.append(div);

    const capa = new Canvas(capaEl, { preserveObjectStacking: true, selection: true, enableRetinaScaling: true });
    const hoja: Hoja = { numero, ancho: vista.width, alto: vista.height, fondo, capa };

    if (guardado) {
      this.restaurando = true;
      await capa.loadFromJSON(guardado);
      this.restaurando = false;
    }
    this.instantaneas.set(numero, capa.toObject());
    this.conectarEventos(hoja);
    return hoja;
  }

  /** Dibuja cada página al zoom actual (el fondo a resolución de pantalla, la capa en puntos PDF). */
  private async dibujar(): Promise<void> {
    const ancho = this.contenedor().nativeElement.clientWidth - 16;
    const dpr = window.devicePixelRatio || 1;
    for (const h of this.hojas()) {
      const escala = Math.max(0.3, (Math.min(ancho, 900) / h.ancho) * this.zoom());
      const w = Math.round(h.ancho * escala);
      const alto = Math.round(h.alto * escala);
      const div = h.fondo.parentElement!;
      div.style.width = `${w}px`;
      div.style.height = `${alto}px`;

      const pagina = await this.documento!.getPage(h.numero);
      const vista = pagina.getViewport({ scale: escala * dpr });
      h.fondo.width = Math.round(vista.width);
      h.fondo.height = Math.round(vista.height);
      await pagina.render({ canvas: h.fondo, viewport: vista }).promise;

      h.capa.setDimensions({ width: w, height: alto });
      h.capa.setZoom(escala);
      h.capa.requestRenderAll();
    }
  }

  private ajustarAncho(): void {
    void this.dibujar();
  }

  private redimensionTimer?: ReturnType<typeof setTimeout>;
  protected alRedimensionar(): void {
    clearTimeout(this.redimensionTimer);
    this.redimensionTimer = setTimeout(() => void this.dibujar(), 250);
  }

  protected zoomar(delta: number): void {
    this.zoom.set(Math.min(3, Math.max(0.5, +(this.zoom() + delta).toFixed(2))));
    void this.dibujar();
  }

  // ───────────── Herramientas ─────────────

  protected usar(h: Herramienta): void {
    this.herramienta.set(h);
    for (const hoja of this.hojas()) {
      const c = hoja.capa;
      c.isDrawingMode = h === 'lapiz' || h === 'resaltador';
      c.selection = h === 'seleccionar';
      c.skipTargetFind = h !== 'seleccionar';
      c.defaultCursor = h === 'seleccionar' ? 'default' : 'crosshair';
      if (c.isDrawingMode) {
        const brocha = new PencilBrush(c);
        brocha.color = h === 'resaltador' ? this.color() + '55' : this.color();
        brocha.width = h === 'resaltador' ? 14 : this.grosor();
        c.freeDrawingBrush = brocha;
      }
      if (h !== 'seleccionar') c.discardActiveObject();
      c.requestRenderAll();
    }
  }

  private objetoActivo(): FabricObject | undefined {
    for (const h of this.hojas()) {
      const o = h.capa.getActiveObject();
      if (o) return o;
    }
    return undefined;
  }

  private aplicarAlActivo(cambios: Record<string, unknown>): void {
    const o = this.objetoActivo();
    if (!o) return;
    o.set(cambios);
    o.canvas?.requestRenderAll();
    o.canvas?.fire('object:modified', { target: o });
  }

  protected cambiarColor(c: string): void {
    this.color.set(c);
    const o = this.objetoActivo();
    if (o instanceof IText) this.aplicarAlActivo({ fill: c });
    else if (o) this.aplicarAlActivo({ stroke: c, ...(this.relleno() ? { fill: c + '33' } : {}) });
    if (this.hojas()[0]?.capa.isDrawingMode) this.usar(this.herramienta());
  }

  protected cambiarGrosor(g: number): void {
    this.grosor.set(g);
    const o = this.objetoActivo();
    if (o && !(o instanceof IText)) this.aplicarAlActivo({ strokeWidth: g });
    if (this.hojas()[0]?.capa.isDrawingMode) this.usar(this.herramienta());
  }

  protected cambiarLetra(t: number): void {
    this.tamanoLetra.set(t);
    if (this.objetoActivo() instanceof IText) this.aplicarAlActivo({ fontSize: t });
  }

  protected cambiarRelleno(r: boolean): void {
    this.relleno.set(r);
    const o = this.objetoActivo();
    if (o && !(o instanceof IText) && !(o instanceof Line)) this.aplicarAlActivo({ fill: r ? this.color() + '33' : 'transparent' });
  }

  // ───────────── Dibujo de figuras ─────────────

  private conectarEventos(hoja: Hoja): void {
    const c = hoja.capa;
    const cambio = () => this.registrarCambio(hoja);
    c.on('object:added', cambio);
    c.on('object:modified', cambio);
    c.on('object:removed', cambio);
    c.on('text:changed', cambio);
    c.on('selection:created', () => this.haySeleccion.set(true));
    c.on('selection:updated', () => this.haySeleccion.set(true));
    c.on('selection:cleared', () => this.haySeleccion.set(!!this.objetoActivo()));

    c.on('mouse:down', (e) => {
      const h = this.herramienta();
      if (['desplazar', 'seleccionar', 'lapiz', 'resaltador'].includes(h)) return;
      const p = c.getScenePoint(e.e);
      const comun = { originX: 'left' as const, originY: 'top' as const, stroke: this.color(), strokeWidth: this.grosor(), strokeUniform: true, fill: this.relleno() ? this.color() + '33' : 'transparent' };

      if (h === 'texto' || h === 'cuadro') {
        const opciones = { originX: 'left' as const, originY: 'top' as const, left: p.x, top: p.y, fontSize: this.tamanoLetra(), fill: this.color(), fontFamily: 'Inter, Arial, sans-serif' };
        const t = h === 'texto'
          ? new IText('Escribe aquí', opciones)
          : new Textbox('Escribe aquí', { ...opciones, width: 180, backgroundColor: '#FFF8D6', padding: 6 });
        c.add(t);
        c.setActiveObject(t);
        t.enterEditing();
        t.selectAll();
        this.usar('seleccionar');
        c.setActiveObject(t);
        return;
      }

      let objeto: FabricObject;
      if (h === 'rect') objeto = new Rect({ ...comun, left: p.x, top: p.y, width: 1, height: 1 });
      else if (h === 'elipse') objeto = new Ellipse({ ...comun, left: p.x, top: p.y, rx: 1, ry: 1 });
      else objeto = new Line([p.x, p.y, p.x, p.y], { ...comun, fill: undefined });
      objeto.set({ selectable: false, evented: false });
      this.restaurando = true; // no guardar mientras se arrastra
      c.add(objeto);
      this.restaurando = false;
      this.trazo = { hoja, objeto, x: p.x, y: p.y };
    });

    c.on('mouse:move', (e) => {
      if (!this.trazo || this.trazo.hoja !== hoja) return;
      const p = c.getScenePoint(e.e);
      const { objeto, x, y } = this.trazo;
      if (objeto instanceof Rect) objeto.set({ left: Math.min(x, p.x), top: Math.min(y, p.y), width: Math.abs(p.x - x), height: Math.abs(p.y - y) });
      else if (objeto instanceof Ellipse) objeto.set({ left: Math.min(x, p.x), top: Math.min(y, p.y), rx: Math.abs(p.x - x) / 2, ry: Math.abs(p.y - y) / 2 });
      else if (objeto instanceof Line) objeto.set({ x2: p.x, y2: p.y });
      objeto.setCoords();
      c.requestRenderAll();
    });

    c.on('mouse:up', (e) => {
      if (!this.trazo || this.trazo.hoja !== hoja) return;
      const { objeto, x, y } = this.trazo;
      this.trazo = undefined;
      const p = c.getScenePoint(e.e);
      this.restaurando = true;
      c.remove(objeto);
      this.restaurando = false;
      if (Math.hypot(p.x - x, p.y - y) < 4) return; // fue un toque, no un arrastre

      let final = objeto;
      if (this.herramienta() === 'flecha') final = this.flecha(x, y, p.x, p.y);
      final.set({ selectable: true, evented: true });
      c.add(final);
      this.usar('seleccionar');
      c.setActiveObject(final);
      c.requestRenderAll();
    });
  }

  private flecha(x1: number, y1: number, x2: number, y2: number): Path {
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const largo = 8 + this.grosor() * 2;
    const a1 = ang + Math.PI * 0.85;
    const a2 = ang - Math.PI * 0.85;
    const d = `M ${x1} ${y1} L ${x2} ${y2} M ${x2 + largo * Math.cos(a1)} ${y2 + largo * Math.sin(a1)} L ${x2} ${y2} L ${x2 + largo * Math.cos(a2)} ${y2 + largo * Math.sin(a2)}`;
    return new Path(d, { originX: 'left', originY: 'top', stroke: this.color(), strokeWidth: this.grosor(), strokeUniform: true, fill: '', strokeLineCap: 'round', strokeLineJoin: 'round' });
  }

  // ───────────── Historial y guardado ─────────────

  private registrarCambio(hoja: Hoja): void {
    if (this.restaurando) return;
    const previa = this.instantaneas.get(hoja.numero);
    if (previa) this.historial.update((h) => [...h.slice(-49), { hoja: hoja.numero, json: previa }]);
    this.instantaneas.set(hoja.numero, hoja.capa.toObject());
    this.programarGuardado();
  }

  protected async deshacer(): Promise<void> {
    const h = this.historial();
    const ultimo = h[h.length - 1];
    if (!ultimo) return;
    this.historial.set(h.slice(0, -1));
    const hoja = this.hojas().find((x) => x.numero === ultimo.hoja);
    if (!hoja) return;
    this.restaurando = true;
    await hoja.capa.loadFromJSON(ultimo.json);
    this.restaurando = false;
    hoja.capa.requestRenderAll();
    this.instantaneas.set(hoja.numero, ultimo.json);
    this.programarGuardado();
  }

  protected borrarSeleccion(): void {
    for (const h of this.hojas()) {
      const activos = h.capa.getActiveObjects();
      if (!activos.length) continue;
      h.capa.discardActiveObject();
      for (const o of activos) h.capa.remove(o);
      h.capa.requestRenderAll();
    }
    this.haySeleccion.set(false);
  }

  protected tecla(e: KeyboardEvent): void {
    const editando = this.objetoActivo() instanceof IText && (this.objetoActivo() as IText).isEditing;
    const enCampo = (e.target as HTMLElement)?.closest?.('input, textarea, select');
    if (editando || enCampo) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (this.objetoActivo()) {
        e.preventDefault();
        this.borrarSeleccion();
      }
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      void this.deshacer();
    }
  }

  private programarGuardado(): void {
    this.estadoGuardado.set('pendiente');
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => void this.guardar(), 1200);
  }

  async guardar(): Promise<void> {
    clearTimeout(this.temporizador);
    this.estadoGuardado.set('guardando');
    const paginas: Record<string, object> = {};
    for (const h of this.hojas()) if (h.capa.getObjects().length) paginas[String(h.numero)] = h.capa.toObject();
    try {
      await this.api.guardarAnotaciones(this.id(), { version: 1, paginas });
      this.estadoGuardado.set(this.estadoGuardado() === 'pendiente' ? 'pendiente' : 'guardado');
    } catch {
      this.estadoGuardado.set('error');
    }
  }

  // ───────────── Exportar ─────────────

  /** Copia el PDF y pega encima, en cada página, la capa de anotaciones como imagen nítida. */
  protected async exportar(): Promise<void> {
    if (!this.pdfBytes) return;
    this.exportando.set(true);
    this.error.set('');
    try {
      const pdf = await PDFDocument.load(this.pdfBytes);
      for (const h of this.hojas()) {
        if (!h.capa.getObjects().length) continue;
        h.capa.discardActiveObject();
        h.capa.renderAll();
        const pxPorPunto = 3;
        const url = h.capa.toDataURL({ format: 'png', multiplier: pxPorPunto / h.capa.getZoom() });
        const img = await pdf.embedPng(url);
        const pagina = pdf.getPage(h.numero - 1);
        pagina.drawImage(img, { x: 0, y: 0, width: pagina.getWidth(), height: pagina.getHeight() });
      }
      const bytes = await pdf.save();
      const nombre = (this.titulo().split('·')[0].trim().replace(/[^\w-]+/g, '-') || 'historia') + '-anotado.pdf';
      descargarArchivo(new Blob([bytes as BlobPart], { type: 'application/pdf' }), nombre);
    } catch (e) {
      this.error.set(mensajeError(e));
    } finally {
      this.exportando.set(false);
    }
  }
}
