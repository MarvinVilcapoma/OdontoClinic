import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  CrearHistoria, Datos, DocumentoInfo, Formato, FormatoResumen, GuardadoResultado, HistoriaDetalle,
  HistoriaResumen, Operador, PacienteResumen, Rol, Usuario,
} from './modelos';

@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);
  private readonly url = environment.apiUrl;
  private readonly formatos = new Map<string, Promise<Formato>>();
  private yo?: Promise<Operador>;

  me(): Promise<Operador> {
    return (this.yo ??= firstValueFrom(this.http.get<Operador>(`${this.url}/me`)).catch((e) => {
      this.yo = undefined;
      throw e;
    }));
  }

  olvidarSesion(): void {
    this.yo = undefined;
  }

  listarFormatos(): Promise<FormatoResumen[]> {
    return firstValueFrom(this.http.get<FormatoResumen[]>(`${this.url}/formatos`));
  }

  formato(id: string): Promise<Formato> {
    let f = this.formatos.get(id);
    if (!f) {
      f = firstValueFrom(this.http.get<Formato>(`${this.url}/formatos/${id}`));
      this.formatos.set(id, f);
      f.catch(() => this.formatos.delete(id));
    }
    return f;
  }

  listarHistorias(buscar = '', estado = ''): Promise<HistoriaResumen[]> {
    let params = new HttpParams();
    if (buscar) params = params.set('buscar', buscar);
    if (estado) params = params.set('estado', estado);
    return firstValueFrom(this.http.get<HistoriaResumen[]>(`${this.url}/historias`, { params }));
  }

  historia(id: string): Promise<HistoriaDetalle> {
    return firstValueFrom(this.http.get<HistoriaDetalle>(`${this.url}/historias/${id}`));
  }

  crearHistoria(req: CrearHistoria): Promise<HistoriaDetalle> {
    return firstValueFrom(this.http.post<HistoriaDetalle>(`${this.url}/historias`, req));
  }

  guardarDatos(id: string, datos: Datos, seccionActual: string | null): Promise<GuardadoResultado> {
    return firstValueFrom(
      this.http.put<GuardadoResultado>(`${this.url}/historias/${id}/datos`, { datos, seccionActual }),
    );
  }

  finalizar(id: string): Promise<HistoriaDetalle> {
    return firstValueFrom(this.http.post<HistoriaDetalle>(`${this.url}/historias/${id}/finalizar`, {}));
  }

  reabrir(id: string): Promise<HistoriaDetalle> {
    return firstValueFrom(this.http.post<HistoriaDetalle>(`${this.url}/historias/${id}/reabrir`, {}));
  }

  eliminar(id: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.url}/historias/${id}`));
  }

  /** odontograma: "oficial" (hoja del formato marcada), "nuevo" (versión digital) o "ambos". */
  pdf(id: string, odontograma: VersionOdontograma = 'oficial'): Promise<Blob> {
    return firstValueFrom(
      this.http.get(`${this.url}/historias/${id}/pdf`, { responseType: 'blob', params: { odontograma } }),
    );
  }

  // ───────────── Firmas y archivos ─────────────

  firma(id: string, firmante: string): Promise<Blob> {
    return firstValueFrom(this.http.get(`${this.url}/historias/${id}/firmas/${firmante}`, { responseType: 'blob' }));
  }

  guardarFirma(id: string, firmante: string, imagen: string, nombre: string | null): Promise<HistoriaDetalle> {
    return firstValueFrom(
      this.http.put<HistoriaDetalle>(`${this.url}/historias/${id}/firmas/${firmante}`, { imagen, nombre }),
    );
  }

  borrarFirma(id: string, firmante: string): Promise<HistoriaDetalle> {
    return firstValueFrom(this.http.delete<HistoriaDetalle>(`${this.url}/historias/${id}/firmas/${firmante}`));
  }

  documentos(id: string): Promise<DocumentoInfo[]> {
    return firstValueFrom(this.http.get<DocumentoInfo[]>(`${this.url}/historias/${id}/documentos`));
  }

  documento(id: string, docId: string): Promise<Blob> {
    return firstValueFrom(this.http.get(`${this.url}/historias/${id}/documentos/${docId}`, { responseType: 'blob' }));
  }

  anotaciones(id: string): Promise<{ datos: Record<string, unknown>; actualizadoEn: string | null; actualizadoPor: string | null }> {
    return firstValueFrom(this.http.get<{ datos: Record<string, unknown>; actualizadoEn: string | null; actualizadoPor: string | null }>(`${this.url}/historias/${id}/anotaciones`));
  }

  guardarAnotaciones(id: string, datos: { version: number; paginas: Record<string, object> }): Promise<unknown> {
    return firstValueFrom(this.http.put(`${this.url}/historias/${id}/anotaciones`, { datos }));
  }

  // ───────────── Mi cuenta y usuarios ─────────────

  async editarPerfil(nombre: string): Promise<Operador> {
    const op = await firstValueFrom(this.http.put<Operador>(`${this.url}/me`, { nombre }));
    this.yo = Promise.resolve(op);
    return op;
  }

  cambiarClave(actual: string, nueva: string): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${this.url}/me/clave`, { actual, nueva }));
  }

  /** Datos del centro y logo que se imprime en el PDF. */
  centro(): Promise<Centro> {
    return firstValueFrom(this.http.get<Centro>(`${this.url}/centro`));
  }

  guardarCentro(c: { nombre: string; logo: ModoLogo }): Promise<Centro> {
    return firstValueFrom(this.http.put<Centro>(`${this.url}/centro`, c));
  }

  /** imagen: data URL de un PNG o JPG (hasta 1 MB). */
  subirLogo(imagen: string): Promise<Centro> {
    return firstValueFrom(this.http.put<Centro>(`${this.url}/centro/logo`, { imagen }));
  }

  logo(): Promise<Blob> {
    return firstValueFrom(this.http.get(`${this.url}/centro/logo`, { responseType: 'blob' }));
  }

  usuarios(): Promise<Usuario[]> {
    return firstValueFrom(this.http.get<Usuario[]>(`${this.url}/usuarios`));
  }

  crearUsuario(u: { nombre: string; usuario: string; correo: string | null; clave: string; rol: Rol }): Promise<Usuario> {
    return firstValueFrom(this.http.post<Usuario>(`${this.url}/usuarios`, u));
  }

  editarUsuario(id: string, u: { nombre: string; rol: Rol; activo: boolean }): Promise<Usuario> {
    return firstValueFrom(this.http.put<Usuario>(`${this.url}/usuarios/${id}`, u));
  }

  restablecerClave(id: string, clave: string): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${this.url}/usuarios/${id}/clave`, { clave }));
  }

  listarPacientes(buscar = ''): Promise<PacienteResumen[]> {
    const params = buscar ? new HttpParams().set('buscar', buscar) : undefined;
    return firstValueFrom(this.http.get<PacienteResumen[]>(`${this.url}/pacientes`, { params }));
  }
}

/** Mensaje legible para mostrar al usuario a partir de un error HTTP. */
export function mensajeError(e: unknown): string {
  if (e instanceof HttpErrorResponse) {
    if (e.status === 0) return 'No se pudo conectar con la API. ¿Está en ejecución?';
    if (e.status === 401) return 'Tu sesión expiró. Vuelve a ingresar.';
    if (e.status === 403) return 'No tienes permiso para esta acción.';
    if (e.status === 404) return 'No se encontró el registro.';
    if (e.status === 429) return 'Demasiados intentos. Espera un minuto e inténtalo otra vez.';
    const cuerpo = e.error as { detail?: string; title?: string; mensaje?: string; errors?: Record<string, string[]> } | null;
    const validacion = cuerpo?.errors ? Object.values(cuerpo.errors).flat()[0] : undefined;
    return cuerpo?.mensaje ?? validacion ?? cuerpo?.detail ?? cuerpo?.title ?? `Error ${e.status}`;
  }
  return e instanceof Error ? e.message : 'Ocurrió un error inesperado.';
}

export type ModoLogo = 'original' | 'otro' | 'ninguno';
export interface Centro {
  nombre: string;
  logo: ModoLogo;
  tieneLogo: boolean;
  actualizadoEn: string;
}

export type VersionOdontograma = 'oficial' | 'nuevo' | 'ambos';

export function descargarArchivo(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export type ResultadoCompartir = 'compartido' | 'cancelado' | 'descargado' | 'reintentar';

/** ¿Este navegador puede compartir archivos (WhatsApp, correo, Drive… desde el menú del sistema)? */
export function puedeCompartirArchivos(): boolean {
  try {
    const prueba = new File([new Uint8Array(1)], 'prueba.pdf', { type: 'application/pdf' });
    return typeof navigator.share === 'function' && !!navigator.canShare?.({ files: [prueba] });
  } catch {
    return false;
  }
}

/**
 * Comparte un PDF con el menú del sistema (celular, Windows, macOS).
 * - Si el navegador no lo permite (p. ej. Firefox en PC), lo descarga para adjuntarlo a mano.
 * - Si pasó mucho tiempo desde el toque (el PDF tardó), el navegador exige otro toque: 'reintentar'.
 */
export async function compartirArchivo(blob: Blob, nombre: string, titulo: string): Promise<ResultadoCompartir> {
  const archivo = new File([blob], nombre, { type: 'application/pdf' });
  if (typeof navigator.share !== 'function' || !navigator.canShare?.({ files: [archivo] })) {
    descargarArchivo(blob, nombre);
    return 'descargado';
  }
  try {
    await navigator.share({ files: [archivo], title: titulo, text: titulo });
    return 'compartido';
  } catch (e) {
    const n = (e as DOMException)?.name;
    if (n === 'AbortError') return 'cancelado';
    if (n === 'NotAllowedError') return 'reintentar';
    descargarArchivo(blob, nombre);
    return 'descargado';
  }
}

/**
 * Abre un PDF en una pestaña nueva (en celular lo muestra el visor del sistema).
 * La pestaña se abre antes de la descarga para que el navegador no la bloquee.
 */
export async function abrirPdf(obtener: () => Promise<Blob>): Promise<void> {
  const ventana = window.open('', '_blank');
  ventana?.document.write('<p style="font-family:sans-serif;padding:24px">Generando PDF…</p>');
  try {
    const url = URL.createObjectURL(await obtener());
    if (ventana) ventana.location.href = url;
    else window.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (e) {
    ventana?.close();
    throw e;
  }
}

export function fechaCorta(iso: string | null | undefined): string {
  if (!iso) return '';
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}

export function haceCuanto(iso: string): string {
  const dias = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (dias <= 0) return 'Hoy';
  if (dias === 1) return 'Ayer';
  if (dias < 30) return `Hace ${dias} días`;
  return fechaCorta(iso);
}
