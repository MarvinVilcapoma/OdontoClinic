import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  booleanAttribute,
  computed,
  effect,
  input,
  model,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { OpcionSelector, Selector } from './selector';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const DIAS = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];

const dos = (n: number) => String(n).padStart(2, '0');
const iso = (a: number, m: number, d: number) => `${a}-${dos(m + 1)}-${dos(d)}`;

/** "2026-03-14" → "14/03/2026". */
function aTexto(v: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v ?? '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/** "14/03/2026" (o "14-3-2026") → "2026-03-14"; null si no es una fecha real. */
function aIso(t: string): string | null {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t.trim());
  if (!m) return null;
  const [d, mes, a] = [+m[1], +m[2] - 1, +m[3]];
  const f = new Date(a, mes, d);
  return f.getFullYear() === a && f.getMonth() === mes && f.getDate() === d ? iso(a, mes, d) : null;
}

/** Pone las barras mientras se escribe: "1403" → "14/03", "14032026" → "14/03/2026". */
function enmascarar(t: string): string {
  const n = t.replace(/\D/g, '').slice(0, 8);
  if (n.length <= 2) return n;
  if (n.length <= 4) return `${n.slice(0, 2)}/${n.slice(2)}`;
  return `${n.slice(0, 2)}/${n.slice(2, 4)}/${n.slice(4)}`;
}

/**
 * Campo de fecha (dd/mm/aaaa) con calendario. El valor es ISO "aaaa-mm-dd" o "".
 * Solo avisa el cambio cuando la fecha está completa y es válida (o cuando se borra),
 * así lo que se está escribiendo nunca se pierde.
 */
@Component({
  selector: 'app-fecha',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Selector],
  host: {
    class: 'relative block',
    '(document:pointerdown)': 'fuera($event)',
    '(document:keydown.escape)': 'escape($event)',
    '(window:resize)': 'cerrar()',
    '(window:scroll)': 'ubicar()',
  },
  template: `
    <div class="relative">
      <input #campo type="text" inputmode="numeric" autocomplete="off" placeholder="dd/mm/aaaa" maxlength="10"
             class="entrada pr-11 tabular-nums" [class.py-2!]="compacto()" [class.text-sm!]="compacto()"
             [value]="texto()" [disabled]="disabled()" [attr.aria-label]="etiqueta() || null"
             [attr.aria-invalid]="aviso() ? true : null"
             (input)="escribir($any($event.target))" (blur)="salir()" (keydown.alt.arrowdown)="abrir()" />
      <button type="button" class="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center rounded-r-[10px] text-gris hover:text-marca disabled:cursor-default disabled:opacity-50"
              [disabled]="disabled()" [attr.aria-label]="'Abrir calendario' + (etiqueta() ? ': ' + etiqueta() : '')"
              [attr.aria-expanded]="abierto()" (click)="abierto() ? cerrar() : abrir()">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" />
        </svg>
      </button>
    </div>
    @if (aviso()) {
      <span class="mt-1 block text-xs font-normal text-error" role="alert">{{ aviso() }}</span>
    }

    @if (abierto()) {
      <div #pop role="dialog" aria-label="Elegir fecha"
           class="emerge fixed z-50 w-[312px] rounded-2xl border border-borde bg-white p-3 text-tinta shadow-[0_12px_32px_rgba(15,23,42,.16)]"
           [style.top.px]="pos().top" [style.left.px]="pos().left">
        <div class="mb-2 flex items-center gap-1">
          <button type="button" class="flex size-9 cursor-pointer items-center justify-center rounded-lg text-gris hover:bg-fondo hover:text-tinta"
                  aria-label="Mes anterior" (click)="mover(-1)">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
          </button>
          <app-selector compacto class="min-w-0 flex-1" etiqueta="Mes" [opciones]="opcionesMes" [valor]="'' + vista().m"
                        (valorChange)="irA(vista().a, +$event)" />
          <app-selector compacto class="w-[88px] shrink-0" etiqueta="Año" [opciones]="opcionesAnio()" [valor]="'' + vista().a"
                        (valorChange)="irA(+$event, vista().m)" />
          <button type="button" class="flex size-9 cursor-pointer items-center justify-center rounded-lg text-gris hover:bg-fondo hover:text-tinta"
                  aria-label="Mes siguiente" (click)="mover(1)">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
          </button>
        </div>

        <div class="grid grid-cols-7 text-center text-[11px] font-semibold uppercase text-gris">
          @for (d of dias; track d) { <span class="py-1">{{ d }}</span> }
        </div>
        <div class="grid grid-cols-7 gap-0.5">
          @for (c of celdas(); track c.iso) {
            <button type="button"
                    class="flex h-9 cursor-pointer items-center justify-center rounded-lg text-sm tabular-nums"
                    [class.text-borde-2]="!c.mes" [class.hover:bg-marca-suave]="c.iso !== valor()"
                    [class.bg-marca]="c.iso === valor()" [class.text-white]="c.iso === valor()" [class.font-semibold]="c.iso === valor() || c.hoy"
                    [class.ring-1]="c.hoy && c.iso !== valor()" [class.ring-marca]="c.hoy && c.iso !== valor()"
                    [attr.aria-label]="c.etiqueta" [attr.aria-pressed]="c.iso === valor()"
                    [disabled]="!c.permitida" [class.opacity-30]="!c.permitida" [class.cursor-not-allowed!]="!c.permitida"
                    (click)="elegir(c.iso)">{{ c.d }}</button>
          }
        </div>

        <div class="mt-2 flex items-center justify-between border-t border-linea pt-2">
          <button type="button" class="min-h-9 cursor-pointer rounded-lg px-2.5 text-sm font-medium text-gris hover:bg-fondo hover:text-tinta" (click)="elegir('')">Borrar</button>
          <button type="button" class="min-h-9 cursor-pointer rounded-lg px-2.5 text-sm font-semibold text-marca hover:bg-marca-suave" [disabled]="!enRango(hoyIso)" (click)="elegir(hoyIso)">Hoy</button>
        </div>
      </div>
    }
  `,
})
export class Fecha {
  /** Valor ISO "aaaa-mm-dd" o "". Admite [(valor)]. */
  readonly valor = model<string>('');
  readonly disabled = input(false);
  readonly etiqueta = input('');
  /** Versión más baja, para tablas. */
  readonly compacto = input(false, { transform: booleanAttribute });
  /**
   * Rango permitido (ISO). Nunca antes de 1901: así no se cuela el "01/01/1900"
   * que algunos sistemas usan como fecha vacía. "max" vacío = hasta 5 años adelante.
   */
  readonly min = input('1901-01-01');
  readonly max = input('');
  private readonly maximo = computed(() => this.max() || `${new Date().getFullYear() + 5}-12-31`);

  protected readonly opcionesMes: OpcionSelector[] = MESES.map((n, i) => ({ valor: String(i), texto: n }));
  protected readonly opcionesAnio = computed<OpcionSelector[]>(() => this.anios().map((a) => ({ valor: String(a), texto: String(a) })));
  protected readonly dias = DIAS;
  protected readonly hoyIso = (() => {
    const h = new Date();
    return iso(h.getFullYear(), h.getMonth(), h.getDate());
  })();

  private readonly campo = viewChild.required<ElementRef<HTMLInputElement>>('campo');
  private readonly pop = viewChild<ElementRef<HTMLElement>>('pop');

  /** Lo que se ve en el campo (puede estar a medias). */
  protected readonly texto = signal('');
  /** Mensaje de error bajo el campo. */
  protected readonly aviso = signal('');
  protected readonly abierto = signal(false);
  protected readonly vista = signal({ a: new Date().getFullYear(), m: new Date().getMonth() });
  protected readonly pos = signal({ top: 0, left: 0 });

  protected readonly anios = computed(() => {
    const r: number[] = [];
    const a = this.vista().a;
    const [ini, fin] = [Math.min(+this.min().slice(0, 4), a), Math.max(+this.maximo().slice(0, 4), a)];
    for (let x = fin; x >= ini; x--) r.push(x);
    return r;
  });

  protected readonly celdas = computed(() => {
    const { a, m } = this.vista();
    const primero = (new Date(a, m, 1).getDay() + 6) % 7; // lunes = 0
    const r: { iso: string; d: number; mes: boolean; hoy: boolean; permitida: boolean; etiqueta: string }[] = [];
    for (let i = 0; i < 42; i++) {
      const f = new Date(a, m, 1 - primero + i);
      const v = iso(f.getFullYear(), f.getMonth(), f.getDate());
      r.push({
        iso: v,
        d: f.getDate(),
        mes: f.getMonth() === m,
        hoy: v === this.hoyIso,
        permitida: this.enRango(v),
        etiqueta: `${f.getDate()} de ${MESES[f.getMonth()].toLowerCase()} de ${f.getFullYear()}`,
      });
    }
    return r;
  });

  constructor() {
    // Si el valor cambia desde fuera, se refleja; si la persona está escribiendo, no se le pisa.
    // Solo depende de "valor": escribir a medias no lo cambia, así que nunca se borra lo tecleado.
    effect(() => {
      const v = this.valor() ?? '';
      if (v === this.ultimo) return;
      this.ultimo = v;
      untracked(() => {
        this.texto.set(aTexto(v));
        this.aviso.set('');
      });
    });
  }

  /** Último valor que se emitió o recibió. */
  private ultimo: string | null = null;

  private emitir(v: string): void {
    if (v === this.valor()) return;
    this.ultimo = v;
    this.valor.set(v);
  }

  protected escribir(el: HTMLInputElement): void {
    const t = enmascarar(el.value);
    if (t !== el.value) el.value = t;
    this.texto.set(t);
    this.aviso.set('');
    if (t === '') this.emitir('');
    else {
      const v = aIso(t);
      if (v && this.enRango(v)) this.emitir(v);
    }
  }

  protected enRango(v: string): boolean {
    return v >= this.min() && v <= this.maximo();
  }

  protected salir(): void {
    const t = this.texto();
    if (t === '') return;
    const v = aIso(t);
    if (!v) this.aviso.set('Fecha no válida. Usa dd/mm/aaaa.');
    else if (!this.enRango(v))
      this.aviso.set(v < this.min() ? `La fecha no puede ser anterior al ${aTexto(this.min())}.` : `La fecha no puede ser posterior al ${aTexto(this.maximo())}.`);
    else this.texto.set(aTexto(v));
  }

  protected abrir(): void {
    if (this.disabled()) return;
    const v = aIso(this.texto()) ?? this.valor();
    const f = v ? new Date(+v.slice(0, 4), +v.slice(5, 7) - 1, 1) : new Date();
    this.vista.set({ a: f.getFullYear(), m: f.getMonth() });
    this.abierto.set(true);
    this.ubicar();
  }

  /** Esc cierra el calendario, salvo que lo haya usado una lista de mes/año abierta. */
  protected escape(e: Event): void {
    if (!e.defaultPrevented) this.cerrar(true);
  }

  protected cerrar(enfocar = false): void {
    if (!this.abierto()) return;
    this.abierto.set(false);
    if (enfocar) this.campo().nativeElement.focus();
  }

  /** El calendario es "fixed" para que no lo recorten las tablas con scroll. */
  protected ubicar(): void {
    if (!this.abierto()) return;
    const r = this.campo().nativeElement.getBoundingClientRect();
    const [ancho, alto] = [312, 372];
    const left = Math.max(8, Math.min(r.left, window.innerWidth - ancho - 8));
    const abajo = r.bottom + 6;
    const top = abajo + alto > window.innerHeight && r.top - alto - 6 > 8 ? r.top - alto - 6 : abajo;
    this.pos.set({ top, left });
  }

  protected fuera(e: PointerEvent): void {
    if (!this.abierto()) return;
    const t = e.target as Node;
    const host = this.campo().nativeElement.parentElement;
    if (host?.contains(t) || this.pop()?.nativeElement.contains(t)) return;
    this.cerrar();
  }

  protected mover(d: number): void {
    const { a, m } = this.vista();
    const f = new Date(a, m + d, 1);
    this.vista.set({ a: f.getFullYear(), m: f.getMonth() });
  }

  protected irA(a: number, m: number): void {
    this.vista.set({ a, m });
  }

  protected elegir(v: string): void {
    this.texto.set(aTexto(v));
    this.aviso.set('');
    this.emitir(v);
    this.cerrar(true);
  }
}
