import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { Hallazgo, Seccion } from '../../core/modelos';
import {
  CARAS, Cara, DatosOdontograma, POLIGONOS, Pieza, Piezas, Posicion, arcadas, inicialCara, nombreCara,
  nombreDiente, normalizar, posicion,
} from '../../core/odonto';
import { Fecha } from '../../shared/fecha';
import { OpcionSelector, Selector } from '../../shared/selector';
import { Icono } from '../../shared/icono';

const SELECCIONAR = '__seleccionar';

interface VistaDiente {
  n: number;
  caras: { pos: Posicion; puntos: string; color: string; cara: Cara }[];
  marcas: Hallazgo[];
  codigos: string;
  etiqueta: string;
}

/**
 * Pantalla 4 · Odontograma.
 * - Hallazgos por cara (caries, restauraciones…) se pintan en la cara tocada.
 * - Hallazgos de pieza (corona, ausente…) se marcan en todo el diente.
 * - Una pieza puede tener varios hallazgos y una nota.
 * - «Seleccionar pieza» abre el detalle (útil en celular, donde las caras son pequeñas).
 */
@Component({
  selector: 'app-odontograma',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icono, Fecha, Selector],
  host: { class: 'flex flex-wrap items-start gap-4 sm:gap-6' },
  template: `
    <div class="flex w-full min-w-0 flex-col gap-4 lg:w-auto lg:flex-[999_1_640px]">
      <!-- Herramientas -->
      <div class="tarjeta flex flex-col gap-3 rounded-xl p-3">
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" class="chip min-h-10! gap-2 px-3! text-[13px]!" [attr.aria-pressed]="herramienta() === seleccionar"
                  (click)="herramienta.set(seleccionar)">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 3l7 17 2-7 7-2z" /></svg>
            Seleccionar pieza
          </button>
          <button type="button" class="chip min-h-10! gap-2 px-3! text-[13px]!" (click)="deshacer()" [disabled]="soloLectura() || !historial().length">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3" /></svg>
            Deshacer
          </button>
          @if (tieneTemporal()) {
            <div class="flex gap-1 rounded-[10px] bg-fondo p-1 sm:ml-auto" role="group" aria-label="Dentición a mostrar">
              @for (o of filtros; track o.id) {
                <button type="button" class="min-h-9 cursor-pointer rounded-lg px-3 text-[13px]"
                        [class]="filtro() === o.id ? 'bg-white font-semibold text-marca-texto shadow-sm' : 'text-gris'"
                        [attr.aria-pressed]="filtro() === o.id" (click)="filtro.set(o.id)">{{ o.texto }}</button>
              }
            </div>
          }
        </div>

        @for (g of grupos(); track g.titulo) {
          <div class="flex flex-col gap-1.5">
            <span class="text-xs font-semibold uppercase tracking-[.04em] text-gris">{{ g.titulo }}</span>
            <div role="toolbar" [attr.aria-label]="g.titulo" class="flex flex-wrap gap-1.5">
              @for (h of g.lista; track h.id) {
                <button type="button" class="chip min-h-10! gap-1.5 px-2.5! text-[13px]!" [attr.aria-pressed]="herramienta() === h.id"
                        [disabled]="soloLectura()" (click)="herramienta.set(h.id)" [title]="h.nombre">
                  <span class="inline-flex h-5 min-w-5 items-center justify-center rounded px-1 text-[10px] font-bold text-white" [style.background]="h.color">{{ h.codigo }}</span>
                  {{ h.nombre }}
                </button>
              }
            </div>
          </div>
        }
        <p class="flex items-start gap-2 rounded-lg bg-marca-suave px-3 py-2 text-[13px] text-marca-texto" role="status">
          <app-icono nombre="alerta" [tamano]="14" class="mt-0.5" />
          {{ ayuda() }}
        </p>
      </div>

      <!-- Odontograma -->
      <div class="tarjeta flex flex-col items-center gap-4 overflow-x-auto px-2 py-4 sm:px-4 sm:py-5">
        @for (a of arcadasVisibles(); track a.nombre) {
          <div class="flex flex-col items-center gap-1">
            <span class="text-xs font-medium text-gris">{{ a.nombre }}</span>
            <div class="flex flex-wrap justify-center gap-x-4 gap-y-3">
              @for (lado of a.lados; track $index) {
                <div class="flex gap-0.5 sm:gap-1">
                  @for (n of lado; track n) {
                    @let d = vista(n);
                    <button type="button" (click)="tocar(n, $event)"
                            [attr.aria-label]="d.etiqueta" [attr.aria-pressed]="seleccionado() === n"
                            class="flex cursor-pointer flex-col items-center gap-0.5 rounded-lg p-0.5 sm:p-1"
                            [class]="seleccionado() === n ? 'bg-marca-suave ring-2 ring-marca' : 'hover:bg-fondo'">
                      @if (a.superior) {
                        <span class="h-3 max-w-9 truncate text-[9px] font-bold text-tinta-pdf sm:max-w-11">{{ d.codigos }}</span>
                        <span class="text-[11px] font-semibold tabular-nums text-tinta-2">{{ n }}</span>
                      }
                      <svg viewBox="-5 -5 50 50" class="size-[30px] sm:size-[40px]" aria-hidden="true">
                        @for (c of d.caras; track c.pos) {
                          <polygon [attr.points]="c.puntos" [attr.fill]="c.color" [attr.data-cara]="c.cara"
                                   stroke="#6B7F86" stroke-width="1.2" class="transition-colors hover:opacity-75" />
                        }
                        @for (m of d.marcas; track m.id) {
                          @switch (m.dibujo) {
                            @case ('x') { <path d="M-3,-3 L43,43 M43,-3 L-3,43" [attr.stroke]="m.color" stroke-width="4" pointer-events="none" /> }
                            @case ('circulo') { <circle cx="20" cy="20" r="23" fill="none" [attr.stroke]="m.color" stroke-width="3" pointer-events="none" /> }
                            @case ('raiz') {
                              <path d="M20,-4 L20,44" [attr.stroke]="m.color" stroke-width="3.5" pointer-events="none" />
                            }
                          }
                        }
                      </svg>
                      @if (!a.superior) {
                        <span class="text-[11px] font-semibold tabular-nums text-tinta-2">{{ n }}</span>
                        <span class="h-3 max-w-9 truncate text-[9px] font-bold text-tinta-pdf sm:max-w-11">{{ d.codigos }}</span>
                      }
                    </button>
                  }
                </div>
              }
            </div>
          </div>
        }
        <p class="text-center text-xs text-gris">
          <span class="font-semibold text-[#C62828]">Rojo</span>: mal estado o por tratar ·
          <span class="font-semibold text-tinta-pdf">Azul</span>: buen estado o realizado
        </p>
      </div>

      @if (seccion().conFecha) {
        <label class="etiqueta max-w-[220px]">Fecha
          <app-fecha [valor]="datos().fecha ?? ''" [disabled]="soloLectura()" (valorChange)="emitir({ fecha: $event })" />
        </label>
      }
      @if (seccion().opcional && !seccion().multiple) {
        <p class="text-[13px] text-gris">Opcional: llénalo cuando haya controles o tratamientos realizados. Si queda vacío, la hoja sale en blanco en el PDF.</p>
      }
      <label class="etiqueta">Especificaciones generales
        <textarea rows="2" class="entrada resize-y" [value]="datos().especificaciones ?? ''" [disabled]="soloLectura()"
                  (input)="emitir({ especificaciones: $any($event.target).value })"></textarea>
      </label>
      <label class="etiqueta">Observaciones
        <textarea rows="2" class="entrada resize-y" [value]="datos().observaciones ?? ''" [disabled]="soloLectura()"
                  (input)="emitir({ observaciones: $any($event.target).value })"></textarea>
      </label>
    </div>

    <!-- Detalle de la pieza o resumen -->
    <aside class="tarjeta flex w-full flex-col gap-3 p-4 lg:sticky lg:top-24 lg:max-w-[340px] lg:flex-[1_1_280px]" aria-live="polite">
      @if (seleccionado(); as n) {
        @let p = pieza(n);
        <div class="flex items-start justify-between gap-2">
          <div>
            <h2 class="font-display text-xl font-semibold">Pieza {{ n }}</h2>
            <p class="text-[13px] text-gris">{{ nombre(n) }}</p>
          </div>
          <button type="button" class="flex size-10 cursor-pointer items-center justify-center rounded-lg text-gris hover:bg-fondo"
                  aria-label="Cerrar detalle" (click)="seleccionado.set(null)">
            <app-icono nombre="cerrar" />
          </button>
        </div>

        <svg viewBox="-5 -5 50 50" class="mx-auto size-28" role="img" [attr.aria-label]="'Esquema de la pieza ' + n">
          @for (c of vista(n).caras; track c.pos) {
            <polygon [attr.points]="c.puntos" [attr.fill]="c.color" stroke="#6B7F86" stroke-width="0.8" />
            <text [attr.x]="centro(c.pos)[0]" [attr.y]="centro(c.pos)[1]" font-size="5" text-anchor="middle" dominant-baseline="middle"
                  [attr.fill]="c.color === '#FFFFFF' ? '#2D434C' : '#FFFFFF'" pointer-events="none">{{ inicial(n, c.cara) }}</text>
          }
        </svg>

        <div class="flex flex-col gap-1.5">
          <span class="text-[13px] font-semibold">Hallazgos</span>
          @for (h of p.hallazgos; track h.id) {
            @let def = catalogo().get(h.id);
            <div class="flex items-center gap-2 rounded-lg border border-borde px-2.5 py-2">
              <span class="inline-flex h-5 min-w-6 items-center justify-center rounded px-1 text-[10px] font-bold text-white" [style.background]="def?.color">{{ def?.codigo }}</span>
              <div class="flex min-w-0 flex-1 flex-col">
                <span class="text-sm">{{ def?.nombre ?? h.id }}</span>
                @if (h.caras?.length) { <span class="text-xs text-gris">{{ carasTexto(n, h.caras!) }}</span> }
              </div>
              @if (!soloLectura()) {
                <button type="button" class="flex size-9 cursor-pointer items-center justify-center rounded-lg text-gris hover:text-error"
                        [attr.aria-label]="'Quitar ' + (def?.nombre ?? h.id)" (click)="quitar(n, h.id)">
                  <app-icono nombre="basura" [tamano]="16" />
                </button>
              }
            </div>
          } @empty {
            <p class="text-[13px] text-gris-2">Sin hallazgos en esta pieza.</p>
          }
        </div>

        @if (!soloLectura()) {
          <div class="flex flex-col gap-2 rounded-lg bg-fondo p-3">
            <div class="etiqueta">Agregar hallazgo
              <app-selector [opciones]="opcionesHallazgo()" [valor]="nuevo()" etiqueta="Agregar hallazgo" placeholder="Elegir hallazgo…"
                            (valorChange)="nuevo.set($event); carasNuevas.set([])" />
            </div>
            @if (catalogo().get(nuevo())?.aplica === 'cara') {
              <div class="flex flex-wrap gap-1.5" role="group" aria-label="Caras">
                @for (c of caras; track c) {
                  <button type="button" class="chip min-h-10! px-3! text-[13px]!" [attr.aria-pressed]="carasNuevas().includes(c)"
                          (click)="alternarCaraNueva(c)">{{ nombreCara(n, c) }}</button>
                }
              </div>
            }
            <button type="button" class="btn-primario min-h-11! text-sm" (click)="agregar(n)"
                    [disabled]="!nuevo() || (catalogo().get(nuevo())?.aplica === 'cara' && !carasNuevas().length)">
              <app-icono nombre="mas" [tamano]="16" /> Agregar a la pieza {{ n }}
            </button>
          </div>
        }

        <label class="etiqueta">Nota de la pieza
          <textarea rows="2" class="entrada resize-y" [value]="p.nota ?? ''" [disabled]="soloLectura()"
                    placeholder="Ej.: movilidad grado II, sensibilidad al frío…"
                    (input)="anotar(n, $any($event.target).value)"></textarea>
        </label>
      } @else {
        <h2 class="text-[15px] font-semibold">Hallazgos registrados</h2>
        @for (r of resumen(); track r.n) {
          <button type="button" class="flex cursor-pointer items-start gap-2.5 rounded-md border-t border-linea px-1 py-2 text-left hover:bg-fondo"
                  (click)="seleccionado.set(r.n)">
            <span class="w-7 shrink-0 text-sm font-bold tabular-nums">{{ r.n }}</span>
            <span class="flex min-w-0 flex-col text-[13px]">
              @for (t of r.textos; track $index) { <span>{{ t }}</span> }
              @if (r.nota) { <span class="italic text-gris">{{ r.nota }}</span> }
            </span>
          </button>
        } @empty {
          <p class="text-[13px] text-gris-2">Aún no hay hallazgos. Elige uno arriba y toca la cara o el diente.</p>
        }
      }
    </aside>
  `,
})
export class Odontograma {
  readonly seccion = input.required<Seccion>();
  readonly valor = input.required<DatosOdontograma>();
  readonly soloLectura = input(false);
  readonly cambio = output<DatosOdontograma>();

  protected readonly seleccionar = SELECCIONAR;
  protected readonly caras = CARAS;
  protected readonly nombreCara = nombreCara;
  protected readonly nombre = nombreDiente;
  protected readonly inicial = inicialCara;
  protected readonly filtros = [
    { id: 'todas', texto: 'Todas' },
    { id: 'permanente', texto: 'Permanente' },
    { id: 'temporal', texto: 'Temporal' },
  ] as const;

  protected readonly herramienta = signal<string>('caries');
  protected readonly seleccionado = signal<number | null>(null);
  protected readonly filtro = signal<'todas' | 'permanente' | 'temporal'>('todas');
  protected readonly historial = signal<Piezas[]>([]);
  protected readonly nuevo = signal('');
  protected readonly carasNuevas = signal<Cara[]>([]);

  protected readonly datos = computed(() => normalizar(this.valor()));
  private readonly piezas = computed(() => this.datos().piezas ?? {});
  protected readonly catalogo = computed(() => new Map(this.seccion().hallazgos.map((h) => [h.id, h])));
  /** Opciones del selector de hallazgos (con el código en su color). */
  protected readonly opcionesHallazgo = computed<OpcionSelector[]>(() =>
    this.grupos().flatMap((g) => g.lista.map((h) => ({ valor: h.id, texto: h.nombre, grupo: g.titulo, insignia: h.codigo, color: h.color }))),
  );

  protected readonly grupos = computed(() => [
    { titulo: 'Por cara del diente', lista: this.seccion().hallazgos.filter((h) => h.aplica === 'cara') },
    { titulo: 'Toda la pieza', lista: this.seccion().hallazgos.filter((h) => h.aplica !== 'cara') },
  ]);

  private readonly todas = computed(() => arcadas(this.seccion().denticion));
  protected readonly tieneTemporal = computed(() => this.todas().some((a) => a.tipo === 'temporal'));
  protected readonly arcadasVisibles = computed(() =>
    this.todas().filter((a) => this.filtro() === 'todas' || a.tipo === this.filtro()),
  );

  protected readonly ayuda = computed(() => {
    const h = this.catalogo().get(this.herramienta());
    if (this.soloLectura()) return 'Historia finalizada: toca un diente para ver su detalle.';
    if (!h) return 'Toca un diente para ver y editar todos sus hallazgos y su nota.';
    return h.aplica === 'cara'
      ? `${h.nombre}: toca la cara afectada (vestibular, lingual, mesial, distal u oclusal). Tócala de nuevo para quitarla.`
      : `${h.nombre}: toca el diente para marcarlo. Tócalo de nuevo para quitarlo.`;
  });

  protected readonly resumen = computed(() =>
    Object.entries(this.piezas())
      .map(([n, p]) => ({
        n: Number(n),
        nota: p.nota?.trim(),
        textos: p.hallazgos.map((h) => {
          const def = this.catalogo().get(h.id);
          return `${def?.nombre ?? h.id}${h.caras?.length ? ' (' + this.carasTexto(Number(n), h.caras) + ')' : ''}`;
        }),
      }))
      .filter((r) => r.textos.length || r.nota)
      .sort((a, b) => a.n - b.n),
  );

  protected pieza(n: number): Pieza {
    return this.piezas()[String(n)] ?? { hallazgos: [] };
  }

  protected vista(n: number): VistaDiente {
    const p = this.pieza(n);
    const color: Partial<Record<Posicion, string>> = {};
    const marcas: Hallazgo[] = [];
    for (const h of p.hallazgos) {
      const def = this.catalogo().get(h.id);
      if (!def) continue;
      if (def.aplica === 'cara') for (const c of h.caras ?? []) color[posicion(n, c)] = def.color;
      else marcas.push(def);
    }
    const nombres = p.hallazgos.map((h) => this.catalogo().get(h.id)?.nombre ?? h.id);
    return {
      n,
      caras: CARAS.map((c) => {
        const pos = posicion(n, c);
        return { pos, cara: c, puntos: POLIGONOS[pos], color: color[pos] ?? '#FFFFFF' };
      }),
      marcas,
      codigos: marcas.map((m) => m.codigo).join(' '),
      etiqueta: `Pieza ${n}, ${nombreDiente(n)}: ${nombres.length ? nombres.join(', ') : 'sin hallazgos'}`,
    };
  }

  protected carasTexto(n: number, caras: Cara[]): string {
    return caras.map((c) => nombreCara(n, c)).join(', ');
  }

  protected centro(pos: Posicion): [number, number] {
    const c: Record<Posicion, [number, number]> = { arriba: [20, 5], abajo: [20, 35], izquierda: [5, 20], derecha: [35, 20], centro: [20, 20] };
    return c[pos];
  }

  // ───────────── Edición ─────────────

  protected tocar(n: number, e: Event): void {
    const def = this.catalogo().get(this.herramienta());
    if (this.soloLectura() || !def) {
      this.seleccionado.set(this.seleccionado() === n ? null : n);
      return;
    }
    if (def.aplica === 'cara') {
      const cara = (e.target as Element | null)?.getAttribute?.('data-cara') as Cara | null;
      if (!cara) {
        // Se tocó el número o el borde: se abre el detalle para elegir la cara.
        this.seleccionado.set(n);
        this.nuevo.set(def.id);
        this.carasNuevas.set([]);
        return;
      }
      this.alternarCara(n, def.id, cara);
    } else {
      this.alternarPieza(n, def.id);
    }
  }

  private modificar(n: number, f: (p: Pieza) => Pieza): void {
    const antes = this.piezas();
    this.historial.update((h) => [...h.slice(-29), antes]);
    const clave = String(n);
    const actual = antes[clave] ?? { hallazgos: [] };
    const nueva = f({ ...actual, hallazgos: actual.hallazgos.map((h) => ({ ...h })) });
    const piezas = { ...antes };
    if (nueva.hallazgos.length || nueva.nota?.trim()) piezas[clave] = nueva;
    else delete piezas[clave];
    this.emitir({ piezas });
  }

  private alternarCara(n: number, id: string, cara: Cara): void {
    this.modificar(n, (p) => {
      const h = p.hallazgos.find((x) => x.id === id);
      if (!h) return { ...p, hallazgos: [...p.hallazgos, { id, caras: [cara] }] };
      const caras = h.caras?.includes(cara) ? h.caras.filter((c) => c !== cara) : [...(h.caras ?? []), cara];
      return {
        ...p,
        hallazgos: caras.length ? p.hallazgos.map((x) => (x.id === id ? { id, caras } : x)) : p.hallazgos.filter((x) => x.id !== id),
      };
    });
  }

  private alternarPieza(n: number, id: string): void {
    this.modificar(n, (p) => ({
      ...p,
      hallazgos: p.hallazgos.some((x) => x.id === id) ? p.hallazgos.filter((x) => x.id !== id) : [...p.hallazgos, { id }],
    }));
  }

  protected alternarCaraNueva(c: Cara): void {
    this.carasNuevas.update((l) => (l.includes(c) ? l.filter((x) => x !== c) : [...l, c]));
  }

  protected agregar(n: number): void {
    const def = this.catalogo().get(this.nuevo());
    if (!def) return;
    this.modificar(n, (p) => {
      const resto = p.hallazgos.filter((x) => x.id !== def.id);
      if (def.aplica !== 'cara') return { ...p, hallazgos: [...resto, { id: def.id }] };
      const previas = p.hallazgos.find((x) => x.id === def.id)?.caras ?? [];
      const caras = [...new Set([...previas, ...this.carasNuevas()])];
      return { ...p, hallazgos: [...resto, { id: def.id, caras }] };
    });
    this.nuevo.set('');
    this.carasNuevas.set([]);
  }

  protected quitar(n: number, id: string): void {
    this.modificar(n, (p) => ({ ...p, hallazgos: p.hallazgos.filter((x) => x.id !== id) }));
  }

  /** La nota no entra al historial de «Deshacer» letra por letra. */
  protected anotar(n: number, nota: string): void {
    const piezas = { ...this.piezas() };
    const actual = piezas[String(n)] ?? { hallazgos: [] };
    if (actual.hallazgos.length || nota.trim()) piezas[String(n)] = { ...actual, nota };
    else delete piezas[String(n)];
    this.emitir({ piezas });
  }

  protected deshacer(): void {
    const h = this.historial();
    if (!h.length) return;
    this.historial.set(h.slice(0, -1));
    this.emitir({ piezas: h[h.length - 1] });
  }

  protected emitir(cambios: Partial<DatosOdontograma>): void {
    const { hallazgos: _, ...actual } = this.datos();
    this.cambio.emit({ ...actual, ...cambios });
  }
}
