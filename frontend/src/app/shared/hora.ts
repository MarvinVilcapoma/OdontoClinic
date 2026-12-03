import { ChangeDetectionStrategy, Component, booleanAttribute, effect, input, model, signal, untracked } from '@angular/core';

/** "930" → "09:30"; "1745" → "17:45"; null si no es una hora válida (24 h). */
function aHora(t: string): string | null {
  const m = /^(\d{1,2}):?(\d{2})$/.exec(t.trim());
  if (!m) return null;
  const [h, mi] = [+m[1], +m[2]];
  return h < 24 && mi < 60 ? `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}` : null;
}

function enmascarar(t: string): string {
  const n = t.replace(/\D/g, '').slice(0, 4);
  return n.length <= 2 ? n : `${n.slice(0, 2)}:${n.slice(2)}`;
}

/**
 * Campo de hora (24 h, hh:mm) con atajos. Valor "hh:mm" o "".
 * Igual que la fecha: solo avisa con la hora completa, así no se borra lo que se escribe.
 */
@Component({
  selector: 'app-hora',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="relative">
      <input type="text" inputmode="numeric" autocomplete="off" placeholder="hh:mm" maxlength="5"
             class="entrada tabular-nums" [class.pr-20]="!compacto()" [class.pr-10!]="compacto()" [class.pl-3!]="compacto()"
             [class.py-2!]="compacto()" [class.text-sm!]="compacto()"
             [value]="texto()" [disabled]="disabled()" [attr.aria-label]="etiqueta() || null" [attr.aria-invalid]="invalida() || null"
             (input)="escribir($any($event.target))" (blur)="salir()" />
      @if (compacto()) {
        <!-- En tablas no cabe el texto: reloj que pone la hora actual. -->
        <button type="button" class="absolute inset-y-0 right-0 flex w-10 cursor-pointer items-center justify-center rounded-r-[10px] text-gris hover:text-marca disabled:cursor-default disabled:opacity-50"
                title="Poner la hora actual" [attr.aria-label]="'Poner la hora actual' + (etiqueta() ? ': ' + etiqueta() : '')"
                [disabled]="disabled()" (click)="ahora()">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />
          </svg>
        </button>
      } @else {
        <button type="button" class="absolute inset-y-1 right-1 cursor-pointer rounded-lg px-2.5 text-xs font-semibold text-marca hover:bg-marca-suave disabled:cursor-default disabled:opacity-50"
                [disabled]="disabled()" (click)="ahora()">Ahora</button>
      }
    </div>
    @if (invalida()) {
      <span class="mt-1 block text-xs font-normal text-error">Hora no válida. Usa hh:mm (24 h).</span>
    }
  `,
})
export class Hora {
  readonly valor = model<string>('');
  readonly disabled = input(false);
  readonly etiqueta = input('');
  /** Versión para tablas: más baja y con ícono en vez de "Ahora". */
  readonly compacto = input(false, { transform: booleanAttribute });

  protected readonly texto = signal('');
  protected readonly invalida = signal(false);
  private ultimo: string | null = null;

  constructor() {
    effect(() => {
      const v = this.valor() ?? '';
      if (v === this.ultimo) return;
      this.ultimo = v;
      untracked(() => {
        this.texto.set(aHora(v) ?? v);
        this.invalida.set(false);
      });
    });
  }

  private emitir(v: string): void {
    if (v === this.valor()) return;
    this.ultimo = v;
    this.valor.set(v);
  }

  protected escribir(el: HTMLInputElement): void {
    const t = enmascarar(el.value);
    if (t !== el.value) el.value = t;
    this.texto.set(t);
    this.invalida.set(false);
    if (t === '') this.emitir('');
    else if (t.length === 5) {
      const v = aHora(t);
      if (v) this.emitir(v);
    }
  }

  protected salir(): void {
    const t = this.texto();
    if (!t) return;
    const v = aHora(t.length <= 2 ? `${t}:00` : t);
    if (v) {
      this.texto.set(v);
      this.emitir(v);
    } else this.invalida.set(true);
  }

  protected ahora(): void {
    const h = new Date();
    const v = `${String(h.getHours()).padStart(2, '0')}:${String(h.getMinutes()).padStart(2, '0')}`;
    this.texto.set(v);
    this.invalida.set(false);
    this.emitir(v);
  }
}
