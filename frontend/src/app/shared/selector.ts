import {
  ChangeDetectionStrategy, Component, ElementRef, booleanAttribute, computed, input, model, signal, viewChild,
} from '@angular/core';

export interface OpcionSelector {
  valor: string;
  texto: string;
  /** Título del grupo (se muestra como encabezado cuando cambia). */
  grupo?: string;
  /** Etiqueta corta a la izquierda (p. ej. el código del hallazgo) y su color de fondo. */
  insignia?: string;
  color?: string;
}

let contador = 0;

/**
 * Lista desplegable con el diseño de la app (la nativa del sistema no se puede estilizar).
 * Teclado: ↑/↓, Inicio/Fin, Enter, Esc y escribir para buscar. Con muchas opciones muestra un buscador.
 */
@Component({
  selector: 'app-selector',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'relative block',
    '(document:pointerdown)': 'fuera($event)',
    '(window:resize)': 'cerrar()',
    '(window:scroll)': 'ubicar()',
  },
  template: `
    <button #boton type="button" role="combobox" aria-haspopup="listbox"
            class="entrada flex items-center gap-2 text-left" [class]="compacto() ? 'min-h-9! py-1.5! pl-2.5! pr-7! text-sm!' : 'pr-10'"
            [disabled]="disabled()" [attr.aria-expanded]="abierto()" [attr.aria-controls]="id + '-lista'"
            [attr.aria-label]="etiqueta() || null" (click)="abierto() ? cerrar() : abrir()" (keydown)="teclaBoton($event)">
      @if (elegida(); as o) {
        @if (o.insignia) {
          <span class="inline-flex h-5 min-w-6 shrink-0 items-center justify-center rounded px-1 text-[10px] font-bold text-white" [style.background]="o.color || 'var(--color-marca)'">{{ o.insignia }}</span>
        }
        <span class="truncate">{{ o.texto }}</span>
      } @else {
        <span class="truncate text-gris">{{ placeholder() }}</span>
      }
      <svg class="pointer-events-none absolute text-gris transition-transform duration-150" [class]="compacto() ? 'right-2' : 'right-3.5'" [class.rotate-180]="abierto()"
           width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
        <path d="m6 9 6 6 6-6" />
      </svg>
    </button>

    @if (abierto()) {
      <div #pop class="emerge fixed z-50 flex flex-col overflow-hidden rounded-xl border border-borde bg-white shadow-[0_12px_32px_rgba(15,23,42,.16)]"
           [style.top.px]="pos().top" [style.left.px]="pos().left" [style.width.px]="pos().ancho" [style.max-height.px]="pos().alto">
        @if (opciones().length > 8) {
          <div class="border-b border-linea p-2">
            <input #buscador type="search" class="entrada min-h-9! py-1.5! text-sm" placeholder="Buscar…" autocomplete="off"
                   aria-label="Buscar opción" [value]="filtro()" (input)="filtrar($any($event.target).value)" (keydown)="teclaLista($event)" />
          </div>
        }
        <ul #lista [id]="id + '-lista'" role="listbox" class="flex-1 overflow-y-auto overscroll-contain p-1.5" tabindex="-1"
            [attr.aria-activedescendant]="activa() >= 0 ? id + '-' + activa() : null" (keydown)="teclaLista($event)">
          @for (o of visibles(); track o.valor; let i = $index) {
            @if (o.grupo && (i === 0 || visibles()[i - 1].grupo !== o.grupo)) {
              <li role="presentation" class="px-2.5 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[.06em] text-gris">{{ o.grupo }}</li>
            }
            <li [id]="id + '-' + i" role="option" [attr.aria-selected]="o.valor === valor()"
                class="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-sm"
                [class.bg-marca-suave]="i === activa()" [class.font-semibold]="o.valor === valor()" [class.text-marca-texto]="o.valor === valor()"
                (pointerenter)="activa.set(i)" (click)="elegir(o)">
              @if (o.insignia) {
                <span class="inline-flex h-5 min-w-7 shrink-0 items-center justify-center rounded px-1 text-[10px] font-bold text-white" [style.background]="o.color || 'var(--color-marca)'">{{ o.insignia }}</span>
              }
              <span class="flex-1">{{ o.texto }}</span>
              @if (o.valor === valor()) {
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="m5 12 5 5 9-10" /></svg>
              }
            </li>
          } @empty {
            <li class="px-3 py-4 text-center text-sm text-gris">Sin resultados.</li>
          }
        </ul>
      </div>
    }
  `,
})
export class Selector {
  readonly opciones = input.required<OpcionSelector[]>();
  readonly valor = model<string>('');
  readonly placeholder = input('Elegir…');
  readonly etiqueta = input('');
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly compacto = input(false, { transform: booleanAttribute });

  protected readonly id = `selector-${++contador}`;
  protected readonly abierto = signal(false);
  protected readonly filtro = signal('');
  protected readonly activa = signal(-1);
  protected readonly pos = signal({ top: 0, left: 0, ancho: 240, alto: 320 });

  private readonly boton = viewChild.required<ElementRef<HTMLButtonElement>>('boton');
  private readonly pop = viewChild<ElementRef<HTMLElement>>('pop');
  private readonly lista = viewChild<ElementRef<HTMLElement>>('lista');
  private readonly buscador = viewChild<ElementRef<HTMLInputElement>>('buscador');
  private busquedaRapida = '';
  private reloj?: ReturnType<typeof setTimeout>;

  protected readonly elegida = computed(() => this.opciones().find((o) => o.valor === this.valor()));
  protected readonly visibles = computed(() => {
    const f = this.normal(this.filtro());
    return f ? this.opciones().filter((o) => this.normal(`${o.insignia ?? ''} ${o.texto} ${o.grupo ?? ''}`).includes(f)) : this.opciones();
  });

  private normal(t: string): string {
    return t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  }

  protected abrir(): void {
    if (this.disabled()) return;
    this.filtro.set('');
    this.activa.set(Math.max(0, this.visibles().findIndex((o) => o.valor === this.valor())));
    this.abierto.set(true);
    this.ubicar();
    setTimeout(() => {
      (this.buscador()?.nativeElement ?? this.lista()?.nativeElement)?.focus();
      this.verActiva();
    });
  }

  protected cerrar(enfocar = false): void {
    if (!this.abierto()) return;
    this.abierto.set(false);
    if (enfocar) this.boton().nativeElement.focus();
  }

  /** "fixed" para que no lo recorten contenedores con scroll; se abre hacia arriba si no cabe. */
  protected ubicar(): void {
    if (!this.abierto()) return;
    const r = this.boton().nativeElement.getBoundingClientRect();
    const ancho = Math.max(r.width, 240);
    const left = Math.max(8, Math.min(r.left, window.innerWidth - ancho - 8));
    const abajo = window.innerHeight - r.bottom - 12;
    const arriba = r.top - 12;
    const hacia = abajo >= 260 || abajo >= arriba ? 'abajo' : 'arriba';
    const alto = Math.min(360, hacia === 'abajo' ? abajo : arriba);
    const top = hacia === 'abajo' ? r.bottom + 6 : r.top - 6 - alto;
    this.pos.set({ top, left, ancho, alto });
  }

  protected fuera(e: PointerEvent): void {
    if (!this.abierto()) return;
    const t = e.target as Node;
    if (this.boton().nativeElement.contains(t) || this.pop()?.nativeElement.contains(t)) return;
    this.cerrar();
  }

  protected filtrar(t: string): void {
    this.filtro.set(t);
    this.activa.set(this.visibles().length ? 0 : -1);
  }

  protected elegir(o: OpcionSelector): void {
    this.valor.set(o.valor);
    this.cerrar(true);
  }

  protected teclaBoton(e: KeyboardEvent): void {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key) && !this.abierto()) {
      e.preventDefault();
      this.abrir();
    }
  }

  protected teclaLista(e: KeyboardEvent): void {
    const n = this.visibles().length;
    const mover = (i: number) => {
      e.preventDefault();
      this.activa.set(Math.max(0, Math.min(n - 1, i)));
      this.verActiva();
    };
    switch (e.key) {
      case 'ArrowDown': return mover(this.activa() + 1);
      case 'ArrowUp': return mover(this.activa() - 1);
      case 'Home': return mover(0);
      case 'End': return mover(n - 1);
      case 'Enter': {
        e.preventDefault();
        const o = this.visibles()[this.activa()];
        if (o) this.elegir(o);
        return;
      }
      case 'Escape':
        e.preventDefault();
        return this.cerrar(true);
      case 'Tab':
        return this.cerrar();
    }
    // Sin buscador: escribir salta a la opción que empieza así.
    if (!this.buscador() && e.key.length === 1) {
      clearTimeout(this.reloj);
      this.busquedaRapida += this.normal(e.key);
      this.reloj = setTimeout(() => (this.busquedaRapida = ''), 600);
      const i = this.visibles().findIndex((o) => this.normal(`${o.insignia ?? ''} ${o.texto}`).startsWith(this.busquedaRapida)
        || this.normal(o.texto).startsWith(this.busquedaRapida));
      if (i >= 0) mover(i);
    }
  }

  private verActiva(): void {
    setTimeout(() => document.getElementById(`${this.id}-${this.activa()}`)?.scrollIntoView({ block: 'nearest' }));
  }
}
