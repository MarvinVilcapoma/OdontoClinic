import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { environment } from '../../environments/environment';

/** Sesión que entrega la API (/auth/ingresar, /auth/refrescar). */
export interface Sesion {
  access_token: string;
  refresh_token: string;
  /** Vencimiento del token de acceso (segundos desde 1970). */
  expires_at: number;
  user: { id: string; email: string };
}

const CLAVE = 'odontoclinic.sesion';
/** Se renueva el token si le queda menos de este margen. */
const MARGEN_MS = 60_000;

function leer(): Sesion | null {
  try {
    const s = JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as Sesion | null;
    return s?.access_token && s?.refresh_token ? s : null;
  } catch {
    return null;
  }
}

/**
 * Sesión de usuario con la API de OdontoClinic.
 * - El token de acceso dura poco (1 h); se renueva solo con el refresh token antes de vencer.
 * - Se guarda en este navegador y se comparte entre pestañas.
 */
@Injectable({ providedIn: 'root' })
export class Auth {
  readonly sesion = signal<Sesion | null>(leer());
  readonly correo = computed(() => this.sesion()?.user.email ?? '');
  readonly listo: Promise<void> = Promise.resolve();
  private renovando: Promise<string | null> | null = null;

  constructor() {
    // Otra pestaña ingresó, renovó o cerró sesión.
    window.addEventListener('storage', (e) => {
      if (e.key === CLAVE) this.sesion.set(leer());
    });
  }

  /** Token de acceso vigente (lo renueva si está por vencer). */
  async token(): Promise<string | null> {
    const s = this.sesion();
    if (!s) return null;
    if (s.expires_at * 1000 - Date.now() > MARGEN_MS) return s.access_token;
    // Una sola renovación a la vez, aunque varias llamadas pidan el token juntas.
    this.renovando ??= this.renovar(s.refresh_token).finally(() => (this.renovando = null));
    return this.renovando;
  }

  private async renovar(refresh: string): Promise<string | null> {
    try {
      const nueva = await this.pedir<Sesion>('/auth/refrescar', { refreshToken: refresh });
      this.guardar(nueva);
      return nueva.access_token;
    } catch (e) {
      // Sin conexión: se sigue con el token actual (la API dirá si ya no sirve).
      if (e instanceof ErrorApi && e.estado === 401) {
        this.borrar();
        return null;
      }
      return this.sesion()?.access_token ?? null;
    }
  }

  async configuracion(): Promise<{ registroAbierto: boolean }> {
    try {
      return await this.pedir<{ registroAbierto: boolean }>('/auth/config', undefined, 'GET');
    } catch {
      return { registroAbierto: false };
    }
  }

  /** Ingresa con nombre de usuario o correo. */
  async ingresar(usuario: string, clave: string): Promise<void> {
    this.guardar(await this.pedir<Sesion>('/auth/ingresar', { usuario, clave }));
  }

  async registrar(datos: { nombre: string; usuario: string; correo: string | null; clave: string }): Promise<void> {
    this.guardar(await this.pedir<Sesion>('/auth/registro', datos));
  }

  async salir(): Promise<void> {
    const s = this.sesion();
    this.borrar();
    if (s) await this.pedir('/auth/salir', { refreshToken: s.refresh_token }).catch(() => undefined);
  }

  private guardar(s: Sesion): void {
    this.sesion.set(s);
    try {
      localStorage.setItem(CLAVE, JSON.stringify(s));
    } catch {
      // Sin almacenamiento (modo privado): la sesión dura mientras la pestaña esté abierta.
    }
  }

  private borrar(): void {
    this.sesion.set(null);
    try {
      localStorage.removeItem(CLAVE);
    } catch {
      // nada que borrar
    }
  }

  // Se usa fetch (no HttpClient) para no depender del interceptor que a su vez usa este servicio.
  private async pedir<T>(ruta: string, cuerpo: unknown, metodo = 'POST'): Promise<T> {
    let resp: Response;
    try {
      resp = await fetch(environment.apiUrl + ruta, {
        method: metodo,
        headers: cuerpo === undefined ? undefined : { 'Content-Type': 'application/json' },
        body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      });
    } catch {
      throw new ErrorApi('No se pudo conectar con la API. Revisa tu conexión.', 0);
    }
    const json = resp.status === 204 ? null : await resp.json().catch(() => null);
    if (!resp.ok) {
      if (resp.status === 429) throw new ErrorApi('Demasiados intentos. Espera un minuto e inténtalo otra vez.', 429);
      throw new ErrorApi(json?.detail ?? json?.title ?? `Error ${resp.status}`, resp.status);
    }
    return json as T;
  }
}

export class ErrorApi extends Error {
  constructor(
    mensaje: string,
    readonly estado: number,
  ) {
    super(mensaje);
  }
}

// inject() solo funciona antes del primer await, por eso el Router se toma al inicio.
export const requiereSesion: CanActivateFn = async () => {
  const auth = inject(Auth);
  const router = inject(Router);
  await auth.listo;
  return auth.sesion() ? true : router.createUrlTree(['/ingresar']);
};

export const soloSinSesion: CanActivateFn = async () => {
  const auth = inject(Auth);
  const router = inject(Router);
  await auth.listo;
  return auth.sesion() ? router.createUrlTree(['/']) : true;
};

/** Agrega el token de acceso a las llamadas a la API. */
export const tokenInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiUrl)) return next(req);
  const auth = inject(Auth);
  const router = inject(Router);
  return from(auth.token()).pipe(
    switchMap((token) => next(token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req)),
    catchError((e: unknown) => {
      // Sesión vencida o usuario desactivado: se cierra la sesión y se vuelve al ingreso.
      if (e instanceof HttpErrorResponse && e.status === 401) {
        void auth.salir().then(() => router.navigate(['/ingresar']));
      }
      return throwError(() => e);
    }),
  );
};
