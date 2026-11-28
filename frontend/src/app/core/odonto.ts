// Odontograma con numeración FDI. Misma lógica que api/OdontoClinic.Api/Formatos/Odonto.cs.

export type Cara = 'V' | 'L' | 'M' | 'D' | 'O';
export const CARAS: Cara[] = ['V', 'L', 'M', 'D', 'O'];

export interface HallazgoPieza {
  id: string;
  caras?: Cara[];
}

export interface Pieza {
  hallazgos: HallazgoPieza[];
  nota?: string;
}

export type Piezas = Record<string, Pieza>;

export interface DatosOdontograma {
  piezas?: Piezas;
  especificaciones?: string;
  observaciones?: string;
  fecha?: string;
  revisado?: boolean;
  /** Formato anterior: { "16": "caries" }. Se convierte al leer. */
  hallazgos?: Record<string, string>;
}

/** Un odontograma de evolución dentro de la lista. */
export interface Evolucion extends DatosOdontograma {
  id: string;
}

/**
 * Odontogramas de evolución, del más antiguo al más reciente (sin fecha, al final).
 * Acepta también un solo odontograma sin lista (lo convierte en la primera evolución).
 * Misma regla que Odonto.Evoluciones en la API.
 */
export function evoluciones(valor: Record<string, unknown> | null | undefined): Evolucion[] {
  const v = valor ?? {};
  let lista: Evolucion[];
  if (Array.isArray(v['evoluciones'])) lista = (v['evoluciones'] as Evolucion[]).map((e, i) => ({ ...normalizar(e), id: e.id ?? `e${i}` }));
  else {
    const uno = normalizar(v as DatosOdontograma);
    const tiene = Object.keys(uno.piezas ?? {}).length > 0 || !!uno.fecha || !!uno.especificaciones || !!uno.observaciones;
    lista = tiene ? [{ ...uno, id: 'e0' }] : [];
  }
  return lista
    .map((e, i) => ({ e, i }))
    .sort((a, b) => (a.e.fecha || '9999').localeCompare(b.e.fecha || '9999') || a.i - b.i)
    .map((x) => x.e);
}

export function fechaEvolucion(e: Evolucion): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(e.fecha ?? '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : 'Sin fecha';
}

/** Devuelve siempre el formato nuevo ({ piezas }), aunque los datos vengan del anterior. */
export function normalizar(d: DatosOdontograma): DatosOdontograma {
  if (d.piezas || !d.hallazgos) return { ...d, piezas: d.piezas ?? {} };
  const piezas: Piezas = {};
  for (const [n, id] of Object.entries(d.hallazgos)) piezas[n] = { hallazgos: [{ id }] };
  const { hallazgos: _, ...resto } = d;
  return { ...resto, piezas };
}

export function rango(a: number, b: number): number[] {
  const paso = a < b ? 1 : -1;
  const r: number[] = [];
  for (let i = a; i !== b + paso; i += paso) r.push(i);
  return r;
}

export interface Arcada {
  nombre: string;
  tipo: 'permanente' | 'temporal';
  superior: boolean;
  lados: [number[], number[]];
}

export function arcadas(denticion: string[]): Arcada[] {
  const permanente = denticion.length === 0 || denticion.includes('permanente');
  const a: Arcada[] = [];
  if (permanente) a.push({ nombre: 'Arcada superior', tipo: 'permanente', superior: true, lados: [rango(18, 11), rango(21, 28)] });
  if (denticion.includes('temporal')) {
    a.push({ nombre: 'Temporal superior', tipo: 'temporal', superior: true, lados: [rango(55, 51), rango(61, 65)] });
    a.push({ nombre: 'Temporal inferior', tipo: 'temporal', superior: false, lados: [rango(85, 81), rango(71, 75)] });
  }
  if (permanente) a.push({ nombre: 'Arcada inferior', tipo: 'permanente', superior: false, lados: [rango(48, 41), rango(31, 38)] });
  return a;
}

function cuadrante(n: number): number {
  const q = Math.floor(n / 10);
  return q > 4 ? q - 4 : q;
}

export const esSuperior = (n: number) => cuadrante(n) <= 2;
const esAnterior = (n: number) => n % 10 <= 3;

export function nombreCara(n: number, c: Cara): string {
  switch (c) {
    case 'V': return 'Vestibular';
    case 'L': return esSuperior(n) ? 'Palatino' : 'Lingual';
    case 'M': return 'Mesial';
    case 'D': return 'Distal';
    case 'O': return esAnterior(n) ? 'Incisal' : 'Oclusal';
  }
}

export function inicialCara(n: number, c: Cara): string {
  return nombreCara(n, c)[0];
}

const PERMANENTES = ['', 'Incisivo central', 'Incisivo lateral', 'Canino', 'Primer premolar', 'Segundo premolar', 'Primer molar', 'Segundo molar', 'Tercer molar'];
const TEMPORALES = ['', 'Incisivo central', 'Incisivo lateral', 'Canino', 'Primer molar', 'Segundo molar'];

export function nombreDiente(n: number): string {
  const temporal = Math.floor(n / 10) > 4;
  const tipo = (temporal ? TEMPORALES : PERMANENTES)[n % 10] ?? '';
  const q = cuadrante(n);
  const lado = q === 1 || q === 4 ? 'derecho' : 'izquierdo';
  return `${tipo} ${esSuperior(n) ? 'superior' : 'inferior'} ${lado}${temporal ? ' (temporal)' : ''}`;
}

export type Posicion = 'arriba' | 'abajo' | 'izquierda' | 'derecha' | 'centro';

/** Lado del esquema donde se dibuja cada cara (vista del operador, de frente al paciente). */
export function posicion(n: number, c: Cara): Posicion {
  const sup = esSuperior(n);
  const derechaPaciente = cuadrante(n) === 1 || cuadrante(n) === 4;
  switch (c) {
    case 'V': return sup ? 'arriba' : 'abajo';
    case 'L': return sup ? 'abajo' : 'arriba';
    case 'M': return derechaPaciente ? 'derecha' : 'izquierda';
    case 'D': return derechaPaciente ? 'izquierda' : 'derecha';
    case 'O': return 'centro';
  }
}

export const POLIGONOS: Record<Posicion, string> = {
  arriba: '0,0 40,0 28,12 12,12',
  abajo: '0,40 12,28 28,28 40,40',
  izquierda: '0,0 12,12 12,28 0,40',
  derecha: '40,0 40,40 28,28 28,12',
  centro: '12,12 28,12 28,28 12,28',
};
