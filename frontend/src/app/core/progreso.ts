import { Datos, EstadoSeccion, Formato, Seccion, ValoresSeccion } from './modelos';
import { DatosOdontograma, evoluciones, normalizar } from './odonto';

// Misma regla que api/OdontoClinic.Api/Formatos/Progreso.cs: se calcula aquí para
// mostrar el avance al instante, y la API la vuelve a aplicar al guardar y finalizar.

export function tieneValor(v: unknown): boolean {
  if (v === null || v === undefined) return false;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === 'string') return v.trim().length > 0;
  return true;
}

export function filaVacia(fila: Record<string, unknown>): boolean {
  return Object.values(fila).every((v) => !tieneValor(v));
}

function minuscula(label: string): string {
  label = label.replace(/^\d+(\.\d+)*\.?\s+/, '');
  return label.length > 1 && label[1] === label[1].toLowerCase() && label[1] !== label[1].toUpperCase()
    ? label[0].toLowerCase() + label.slice(1)
    : label;
}

export function evaluarSeccion(s: Seccion, valores: ValoresSeccion, firmadas: string[] = []): EstadoSeccion {
  const nombre = s.tituloRevision ?? s.titulo;

  if (s.tipo === 'firmas') {
    const faltan = s.firmantes.filter((f) => f.requerido && !firmadas.includes(f.id)).map((f) => minuscula(f.label));
    if (faltan.length) return { id: s.id, nombre, completa: false, nota: 'Falta: ' + faltan.join(', ') };
    const n = s.firmantes.filter((f) => firmadas.includes(f.id)).length;
    return { id: s.id, nombre, completa: true, nota: n === 1 ? '1 firma registrada' : `${n} firmas registradas` };
  }

  if (s.tipo === 'odontograma') {
    const o = normalizar(valores as DatosOdontograma);
    const piezas = Object.values(o.piezas ?? {}).filter((p) => p.hallazgos.length > 0);
    const n = piezas.reduce((t, p) => t + p.hallazgos.length, 0);
    if (s.multiple) {
      const evs = evoluciones(valores as Record<string, unknown>);
      const total = evs.reduce((t, e) => t + Object.values(e.piezas ?? {}).reduce((u, p) => u + p.hallazgos.length, 0), 0);
      return {
        id: s.id, nombre, completa: evs.length > 0, obligatoria: false,
        nota: evs.length === 0 ? 'Opcional, sin datos'
          : `${evs.length} evolución${evs.length === 1 ? '' : 'es'}, ${total} hallazgo${total === 1 ? '' : 's'}`,
      };
    }
    if (s.opcional) {
      const conDatos = n > 0 || !!o.revisado;
      return {
        id: s.id, nombre, completa: conDatos, obligatoria: false,
        nota: n > 0 ? `${n} hallazgo${n === 1 ? '' : 's'}` : o.revisado ? 'Sin hallazgos' : 'Opcional, sin datos',
      };
    }
    if (!o.revisado) return { id: s.id, nombre, completa: false, nota: 'Falta: revisar el odontograma' };
    return {
      id: s.id, nombre, completa: true,
      nota: n === 0 ? 'Sin hallazgos' : `${n} hallazgo${n === 1 ? '' : 's'} en ${piezas.length} pieza${piezas.length === 1 ? '' : 's'}`,
    };
  }

  // Sin campos obligatorios: cuenta como completa cuando tiene algún dato, y no bloquea el cierre.
  if (!s.campos.some((c) => c.requerido)) {
    const conDatos = Object.values(valores).some((v) =>
      Array.isArray(v) ? v.some((x) => (x && typeof x === 'object' ? !filaVacia(x as Record<string, unknown>) : tieneValor(x))) : tieneValor(v),
    );
    return { id: s.id, nombre, completa: conDatos, nota: conDatos ? 'Con datos' : 'Opcional, sin datos', obligatoria: false };
  }

  const faltas: string[] = [];
  for (const c of s.campos.filter((c) => c.requerido)) {
    const v = valores[c.id];
    if (c.tipo === 'tabla') {
      const filas = (Array.isArray(v) ? (v as Record<string, unknown>[]) : []).filter((f) => !filaVacia(f));
      if (filas.length === 0) {
        faltas.push(minuscula(c.label));
        continue;
      }
      for (const col of c.columnas.filter((col) => col.requerido)) {
        const sinDato = filas.filter((f) => !tieneValor(f[col.id])).length;
        if (sinDato > 0) faltas.push(`${minuscula(col.label)} en ${sinDato} ${c.filaNombre ?? 'fila'}${sinDato > 1 ? 's' : ''}`);
      }
    } else if (!tieneValor(v)) {
      faltas.push(minuscula(c.label));
    }
  }

  return faltas.length === 0
    ? { id: s.id, nombre, completa: true, nota: 'Completo' }
    : {
        id: s.id,
        nombre,
        completa: false,
        nota: 'Falta: ' + faltas.slice(0, 3).join(', ') + (faltas.length > 3 ? ` y ${faltas.length - 3} más` : ''),
      };
}

/** @param firmadas ids de los firmantes que ya firmaron. */
export function evaluar(f: Formato, datos: Datos, firmadas: string[] = []): EstadoSeccion[] {
  return f.secciones.map((s) => evaluarSeccion(s, datos[s.id] ?? {}, firmadas));
}

/** Edad a partir de la fecha de nacimiento (yyyy-mm-dd) y la fecha de registro. */
export function calcularEdad(nacimiento: unknown, referencia: unknown): string {
  if (typeof nacimiento !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(nacimiento)) return '';
  const [an, mn, dn] = nacimiento.split('-').map(Number);
  const ref = typeof referencia === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(referencia)
    ? referencia.split('-').map(Number)
    : [new Date().getFullYear(), new Date().getMonth() + 1, new Date().getDate()];
  const meses = (ref[0] - an) * 12 + (ref[1] - mn) - (ref[2] < dn ? 1 : 0);
  if (meses < 0) return '';
  const a = Math.floor(meses / 12);
  const m = meses % 12;
  return a < 12 && m > 0 ? `${a} años ${m} meses` : `${a} años`;
}
