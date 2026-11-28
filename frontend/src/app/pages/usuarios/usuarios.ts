import { ChangeDetectionStrategy, Component, computed, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, fechaCorta, mensajeError } from '../../core/api';
import { Rol, Usuario } from '../../core/modelos';
import { Icono } from '../../shared/icono';

const ROLES: { id: Rol; texto: string; detalle: string }[] = [
  { id: 'operador', texto: 'Operador', detalle: 'Llena sus propias historias.' },
  { id: 'docente', texto: 'Docente', detalle: 'Ve todas las historias, firma y reabre.' },
  { id: 'admin', texto: 'Administrador', detalle: 'Todo lo anterior y gestiona usuarios.' },
];

/** Gestión de usuarios (solo administradores). */
@Component({
  selector: 'app-usuarios',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, Icono],
  template: `
    <div class="flex flex-col gap-7">
      <header class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="font-display text-[30px] font-semibold">Usuarios</h1>
          <p class="mt-1 text-sm text-gris">Crea cuentas para operadores y docentes, cambia su rol o desactívalas.</p>
        </div>
        @if (!formulario()) {
          <button type="button" class="btn-primario min-h-11! px-5!" (click)="nuevo()">
            <app-icono nombre="mas" [grosor]="2.2" /> Nuevo usuario
          </button>
        }
      </header>

      @if (formulario(); as f) {
        <form class="tarjeta flex flex-col gap-4 p-5 sm:p-6" (ngSubmit)="guardar()">
          <h2 class="font-display text-xl font-semibold">{{ f.id ? 'Editar usuario' : 'Nuevo usuario' }}</h2>
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label class="etiqueta">Nombre completo
              <input class="entrada" name="nombre" [(ngModel)]="f.nombre" required />
            </label>
            <label class="etiqueta">Usuario
              <input class="entrada" name="usuario" [(ngModel)]="f.usuario" [disabled]="!!f.id" autocapitalize="none" spellcheck="false" />
            </label>
            @if (!f.id) {
              <label class="etiqueta">Correo <span class="font-normal text-gris-2">(opcional)</span>
                <input class="entrada" type="email" name="correo" [(ngModel)]="f.correo" />
              </label>
              <label class="etiqueta">Contraseña inicial
                <input class="entrada" type="text" name="clave" [(ngModel)]="f.clave" autocomplete="off" />
                <span class="text-xs font-normal text-gris-2">Mínimo 8 caracteres. Entrégala al usuario.</span>
              </label>
            }
          </div>

          <div class="flex flex-col gap-1.5" role="group" aria-label="Rol">
            <span class="text-[13px] font-medium text-tinta-3">Rol</span>
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
              @for (r of roles; track r.id) {
                <button type="button" class="chip h-auto! flex-col items-start! gap-0.5 py-2.5! text-left" [attr.aria-pressed]="f.rol === r.id"
                        (click)="f.rol = r.id">
                  <span>{{ r.texto }}</span>
                  <span class="text-xs font-normal text-gris">{{ r.detalle }}</span>
                </button>
              }
            </div>
          </div>

          @if (f.id) {
            <label class="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
              <input type="checkbox" name="activo" [(ngModel)]="f.activo" class="size-5 accent-marca" />
              Usuario activo (si lo desactivas, no podrá ingresar)
            </label>
          }

          @if (error()) { <p role="alert" class="rounded-lg bg-[#FDECEA] px-3 py-2 text-sm text-error">{{ error() }}</p> }

          <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" class="btn-secundario" (click)="formulario.set(null)">Cancelar</button>
            <button type="submit" class="btn-primario" [disabled]="guardando()">{{ guardando() ? 'Guardando…' : 'Guardar' }}</button>
          </div>
        </form>
      }

      @if (aviso()) { <p role="status" class="rounded-lg bg-marca-suave px-3 py-2 text-sm text-marca-texto">{{ aviso() }}</p> }
      @if (lista.error()) { <p role="alert" class="text-sm text-error">{{ errorLista() }}</p> }

      <ul class="flex flex-col gap-3">
        @for (u of lista.value() ?? []; track u.id) {
          <li class="tarjeta flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
            <div class="flex size-10 shrink-0 items-center justify-center rounded-full bg-marca-suave text-sm font-semibold text-marca-texto">
              {{ iniciales(u.nombreCompleto) }}
            </div>
            <div class="flex min-w-0 flex-[1_1_220px] flex-col">
              <span class="font-medium">{{ u.nombreCompleto }}</span>
              <span class="truncate text-[13px] text-gris">&#64;{{ u.usuario }}@if (correoVisible(u.correo)) { · {{ u.correo }} }</span>
            </div>
            <div class="flex flex-wrap items-center gap-2 text-xs">
              <span class="pildora bg-linea text-tinta-2">{{ textoRol(u.rol) }}</span>
              @if (!u.activo) { <span class="pildora pildora-borrador">Inactivo</span> }
              <span class="text-gris-2">{{ u.historias }} historias · desde {{ fecha(u.creadoEn) }}</span>
            </div>
            <div class="flex w-full gap-2 sm:ml-auto sm:w-auto">
              <button type="button" class="btn-secundario min-h-10! flex-1 px-3! text-sm sm:flex-none" (click)="editar(u)">Editar</button>
              <button type="button" class="btn-secundario min-h-10! flex-1 px-3! text-sm sm:flex-none" (click)="clave(u)">Nueva contraseña</button>
            </div>
            @if (claveDe() === u.id) {
              <form class="flex w-full flex-wrap items-end gap-2 border-t border-linea pt-3" (ngSubmit)="guardarClave(u)">
                <label class="etiqueta flex-[1_1_220px]">Nueva contraseña para {{ u.usuario }}
                  <input class="entrada" type="text" name="nueva" [(ngModel)]="nuevaClave" autocomplete="off" />
                </label>
                <button type="submit" class="btn-primario min-h-11!" [disabled]="guardando()">Cambiar</button>
                <button type="button" class="btn-secundario min-h-11!" (click)="claveDe.set(null)">Cancelar</button>
              </form>
            }
          </li>
        } @empty {
          @if (lista.isLoading()) { <li class="text-gris">Cargando…</li> }
        }
      </ul>
    </div>
  `,
})
export class Usuarios {
  private readonly api = inject(Api);
  protected readonly roles = ROLES;
  protected readonly lista = resource({ loader: () => this.api.usuarios() });
  protected readonly errorLista = computed(() => mensajeError(this.lista.error()));

  protected readonly formulario = signal<{
    id: string | null; nombre: string; usuario: string; correo: string; clave: string; rol: Rol; activo: boolean;
  } | null>(null);
  protected readonly guardando = signal(false);
  protected readonly error = signal('');
  protected readonly aviso = signal('');
  protected readonly claveDe = signal<string | null>(null);
  protected nuevaClave = '';

  protected fecha = fechaCorta;
  protected textoRol = (r: Rol) => ROLES.find((x) => x.id === r)?.texto ?? r;
  protected correoVisible = (c: string | null) => !!c && !c.endsWith('.odontoclinic.local');
  protected iniciales = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');

  protected nuevo(): void {
    this.error.set('');
    this.formulario.set({ id: null, nombre: '', usuario: '', correo: '', clave: '', rol: 'operador', activo: true });
  }

  protected editar(u: Usuario): void {
    this.error.set('');
    this.formulario.set({ id: u.id, nombre: u.nombreCompleto, usuario: u.usuario ?? '', correo: '', clave: '', rol: u.rol, activo: u.activo });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  protected clave(u: Usuario): void {
    this.nuevaClave = '';
    this.claveDe.set(this.claveDe() === u.id ? null : u.id);
  }

  protected async guardar(): Promise<void> {
    const f = this.formulario()!;
    this.guardando.set(true);
    this.error.set('');
    try {
      if (f.id) {
        await this.api.editarUsuario(f.id, { nombre: f.nombre, rol: f.rol, activo: f.activo });
        this.aviso.set(`Se actualizó a ${f.nombre}.`);
      } else {
        const u = await this.api.crearUsuario({
          nombre: f.nombre, usuario: f.usuario.trim().toLowerCase(), correo: f.correo.trim() || null, clave: f.clave, rol: f.rol,
        });
        this.aviso.set(`Usuario «${u.usuario}» creado. Ya puede ingresar con la contraseña que definiste.`);
      }
      this.formulario.set(null);
      this.lista.reload();
    } catch (e) {
      this.error.set(mensajeError(e));
    } finally {
      this.guardando.set(false);
    }
  }

  protected async guardarClave(u: Usuario): Promise<void> {
    this.guardando.set(true);
    this.aviso.set('');
    try {
      await this.api.restablecerClave(u.id, this.nuevaClave);
      this.claveDe.set(null);
      this.aviso.set(`Contraseña de «${u.usuario}» cambiada.`);
    } catch (e) {
      this.aviso.set(mensajeError(e));
    } finally {
      this.guardando.set(false);
    }
  }
}
