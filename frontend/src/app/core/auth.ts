import { HttpInterceptorFn } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Session, createClient } from '@supabase/supabase-js';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { environment } from '../../environments/environment';

interface SesionApi {
  access_token: string;
  refresh_token: string;
}

/**
 * Sesión de usuario. El ingreso por nombre de usuario lo resuelve la API (que conoce el correo
 * interno) y devuelve una sesión de Supabase Auth; aquí solo se guarda y se refresca.
 */
@Injectable({ providedIn: 'root' })
export class Auth {
  readonly supabase = createClient(environment.supabaseUrl, environment.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true },
  });

  readonly sesion = signal<Session | null>(null);
  readonly correo = computed(() => this.sesion()?.user.email ?? '');
  readonly listo: Promise<void>;

  constructor() {
    this.listo = this.supabase.auth.getSession().then(({ data }) => this.sesion.set(data.session));
    this.supabase.auth.onAuthStateChange((_evento, sesion) => this.sesion.set(sesion));
  }

  async token(): Promise<string | null> {
    const { data } = await this.supabase.auth.getSession();
    return data.session?.access_token ?? null;
  }

  async configuracion(): Promise<{ registroAbierto: boolean }> {
    try {
      return await this.post<{ registroAbierto: boolean }>('/auth/config', undefined, 'GET');
    } catch {
      return { registroAbierto: false };
    }
  }

  /** Ingresa con nombre de usuario o correo. */
  async ingresar(usuario: string, clave: string): Promise<void> {
    await this.guardar(await this.post<SesionApi>('/auth/ingresar', { usuario, clave }));
  }

  async registrar(datos: { nombre: string; usuario: string; correo: string | null; clave: string }): Promise<void> {
    await this.guardar(await this.post<SesionApi>('/auth/registro', datos));
  }

  async salir(): Promise<void> {
    await this.supabase.auth.signOut();
  }

  private async guardar(s: SesionApi): Promise<void> {
    const { error } = await this.supabase.auth.setSession({ access_token: s.access_token, refresh_token: s.refresh_token });
    if (error) throw new Error('No se pudo iniciar la sesión. Intenta de nuevo.');
  }

  // Se usa fetch (no HttpClient) para no depender del interceptor que a su vez usa este servicio.
  private async post<T>(ruta: string, cuerpo: unknown, metodo = 'POST'): Promise<T> {
    let resp: Response;
    try {
      resp = await fetch(environment.apiUrl + ruta, {
        method: metodo,
        headers: cuerpo === undefined ? undefined : { 'Content-Type': 'application/json' },
        body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      });
    } catch {
      throw new Error('No se pudo conectar con la API. ¿Está en ejecución?');
    }
    const json = await resp.json().catch(() => null);
    if (!resp.ok) {
      if (resp.status === 429) throw new Error('Demasiados intentos. Espera un minuto e inténtalo otra vez.');
      throw new Error(json?.detail ?? json?.title ?? `Error ${resp.status}`);
    }
    return json as T;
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

/** Agrega el access token de Supabase a las llamadas a la API. */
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
