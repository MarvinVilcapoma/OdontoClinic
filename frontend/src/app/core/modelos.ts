// Tipos que comparte el frontend con la API (.NET serializa en camelCase).

export type TipoCampo =
  | 'texto' | 'area' | 'fecha' | 'hora' | 'numero' | 'tel' | 'correo'
  | 'opcion' | 'multiple' | 'tabla' | 'edad' | 'titulo';

export interface Opcion {
  id: string;
  texto: string;
  pdf?: string | null;
}

export interface Columna {
  id: string;
  label: string;
  tipo: TipoCampo;
  requerido: boolean;
  ancho: number;
}

export interface Campo {
  id: string;
  label: string;
  tipo: TipoCampo;
  requerido: boolean;
  ancho?: string | null;
  placeholder?: string | null;
  desde?: string | null;
  filaNombre?: string | null;
  /** Tabla con filas fijas: el rótulo de cada fila (como en el papel). */
  filas?: string[];
  /** Tabla libre: cuántas filas caben en el PDF oficial. */
  maxFilas?: number | null;
  opciones: Opcion[];
  columnas: Columna[];
}

export interface Hallazgo {
  id: string;
  nombre: string;
  codigo: string;
  /** Rojo: mal estado o por tratar. Azul: buen estado o realizado. */
  color: string;
  /** "cara": se marca en caras del diente; "pieza": todo el diente. */
  aplica: 'cara' | 'pieza';
  dibujo?: 'x' | 'circulo' | 'raiz' | null;
}

export interface Firmante {
  id: string;
  label: string;
  detalle?: string | null;
  requerido: boolean;
  /** "cualquiera" o "docente" (solo docente/admin). */
  quien: "cualquiera" | "docente";
}

export interface FirmaInfo {
  firmante: string;
  nombre: string | null;
  firmadoEn: string;
}

export interface DocumentoInfo {
  id: string;
  version: number;
  tamanoBytes: number;
  generadoEn: string;
}

export interface Seccion {
  id: string;
  titulo: string;
  tituloRevision?: string | null;
  grupo?: string | null;
  tipo: 'campos' | 'odontograma' | 'firmas';
  pagina: number;
  /** Odontograma opcional (de evolución): no hace falta revisarlo para finalizar. */
  opcional?: boolean;
  /** El odontograma pide su propia fecha. */
  conFecha?: boolean;
  /** Se pueden registrar varios (odontogramas de evolución). */
  multiple?: boolean;
  denticion: ('permanente' | 'temporal')[];
  hallazgos: Hallazgo[];
  firmantes: Firmante[];
  campos: Campo[];
}

export interface Formato {
  id: string;
  nombre: string;
  tituloPdf: string;
  detalle: string;
  codigo: string;
  paginas: number;
  secciones: Seccion[];
}

export interface FormatoResumen {
  id: string;
  nombre: string;
  detalle: string;
  codigo: string;
  paginas: number;
  secciones: number;
}

/** Valores de una sección: { campoId: valor }. */
export type ValoresSeccion = Record<string, unknown>;
/** Respuestas de toda la historia: { seccionId: { campoId: valor } }. */
export type Datos = Record<string, ValoresSeccion>;

export type { DatosOdontograma } from './odonto';

export interface EstadoSeccion {
  id: string;
  nombre: string;
  completa: boolean;
  nota: string;
  /** false: sección sin campos obligatorios; no impide finalizar aunque esté vacía. */
  obligatoria?: boolean;
}

export type EstadoHistoria = 'borrador' | 'completa';

export interface HistoriaResumen {
  id: string;
  numero: string;
  paciente: string;
  formato: string;
  formatoCorto: string;
  fechaRegistro: string;
  estado: EstadoHistoria;
  seccionActual: string | null;
  seccionNombre: string | null;
  avance: number;
  actualizadoEn: string;
}

export interface HistoriaDetalle {
  id: string;
  numero: string;
  paciente: string;
  formato: string;
  tipo: string;
  fechaRegistro: string;
  horaRegistro: string | null;
  operadorNombre: string | null;
  estado: EstadoHistoria;
  seccionActual: string | null;
  avance: number;
  datos: Datos;
  secciones: EstadoSeccion[];
  firmas: FirmaInfo[];
  actualizadoEn: string;
}

export interface CrearHistoria {
  formato: string;
  tipo: string;
  fechaRegistro: string | null;
  horaRegistro: string | null;
  operador: string | null;
  pacienteId?: string | null;
}

export interface GuardadoResultado {
  avance: number;
  secciones: EstadoSeccion[];
  actualizadoEn: string;
  /** Si el DNI ya era de otro paciente, la historia se vinculó a él. */
  pacienteVinculado: string | null;
}

export interface PacienteResumen {
  id: string;
  nombre: string;
  fechaNacimiento: string | null;
  dni: string | null;
  sexo: string | null;
  celular: string | null;
  historias: number;
  ultimaActividad: string;
  ultimaHistoriaId: string | null;
}

export type Rol = 'operador' | 'docente' | 'admin';

export interface Operador {
  id: string;
  nombreCompleto: string;
  usuario: string | null;
  correo: string | null;
  rol: Rol;
}

export interface Usuario extends Operador {
  activo: boolean;
  creadoEn: string;
  historias: number;
}
