// Definición compacta de campos: cada función devuelve { campo, pos }.
// «campo» va al formato (lo que ve el formulario) y «pos» al mapa del PDF oficial.

const limpiar = (o) =>
  Object.fromEntries(
    Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== false && !(Array.isArray(v) && v.length === 0)),
  );
const posSiHay = (o) => (Object.keys(limpiar(o)).length ? limpiar(o) : null);

/** Texto de una línea. x: { req, ancho, ph, t, tapar, tipo } */
export const tx = (id, label, en, x = {}) => ({
  campo: limpiar({ id, label, tipo: x.tipo ?? 'texto', requerido: x.req, ancho: x.ancho, placeholder: x.ph }),
  pos: en ? posSiHay({ en, t: x.t, tapar: x.tapar }) : null,
});
export const nu = (id, label, en, x = {}) => tx(id, label, en, { ...x, tipo: 'numero' });
export const te = (id, label, en, x = {}) => tx(id, label, en, { ...x, tipo: 'tel' });
export const ho = (id, label, en, x = {}) => tx(id, label, en, { ...x, tipo: 'hora' });

/** Fecha: en una posición (dd/mm/aaaa) o por partes [día, mes, año]. */
export const fe = (id, label, en, x = {}) => ({
  campo: limpiar({ id, label, tipo: 'fecha', requerido: x.req }),
  pos: posSiHay({ en: en ?? undefined, partes: x.partes, t: x.t, tapar: x.tapar }),
});

/** Texto largo. x: { lineas, dy, sangria, t } */
export const ar = (id, label, en, x = {}) => ({
  campo: limpiar({ id, label, tipo: 'area', requerido: x.req, placeholder: x.ph }),
  pos: en ? posSiHay({ en, lineas: x.lineas ?? 1, dy: x.dy, sangria: x.sangria, t: x.t }) : null,
});

/**
 * Una opción. opciones: [id, texto, recuadro?, textoPdf?].
 * x.marca: "circulo" (por defecto) o "x"; x.en: escribir el texto de la opción en vez de marcar.
 */
export const op = (id, label, opciones, x = {}) => ({
  campo: limpiar({
    id, label, tipo: x.tipo ?? 'opcion', requerido: x.req, ancho: x.ancho ?? 'completo',
    opciones: opciones.map(([oid, texto, , pdf]) => limpiar({ id: oid, texto, pdf })),
  }),
  pos: posSiHay({
    opciones: Object.fromEntries(opciones.filter((o) => o[2]).map((o) => [o[0], o[2]])),
    marca: x.marca, en: x.en, t: x.t,
  }),
});
export const mu = (id, label, opciones, x = {}) => op(id, label, opciones, { ...x, tipo: 'multiple' });

/** Sí / No con dos recuadros (casillas □ o palabras). */
export const sn = (id, label, cajas, x = {}) =>
  op(id, label, [['si', 'Sí', cajas?.[0]], ['no', 'No', cajas?.[1]]], { marca: 'x', ancho: 'normal', ...x });

/**
 * Tabla. columnas: [id, label, tipo?, [x, ancho, tapar?]?, anchoRelativo?]; filas: [[p, y], …] (un renglón por fila del PDF).
 * x: { fijas: [rótulos de filas fijas], filaNombre, t, lineas, dy }
 */
export const tb = (id, label, columnas, filas, x = {}) => ({
  campo: limpiar({
    id, label, tipo: 'tabla', filaNombre: x.filaNombre, filas: x.fijas, maxFilas: x.fijas ? undefined : filas.length,
    columnas: columnas.map(([cid, cl, tipo, , an]) => limpiar({ id: cid, label: cl, tipo: tipo ?? 'texto', ancho: an })),
  }),
  pos: posSiHay({
    filas,
    columnas: Object.fromEntries(columnas.filter((c) => c[3]).map((c) => [c[0], c[3]])),
    t: x.t, lineas: x.lineas, dy: x.dy,
  }),
});

let titulos = 0;
export const ti = (label) => ({ campo: { id: `t${++titulos}`, label, tipo: 'titulo' }, pos: null });
export const edad = (id = 'edad', desde = 'fecha_nacimiento') => ({ campo: { id, label: 'Edad', tipo: 'edad', desde }, pos: null });

/** Acumula secciones (formato) y posiciones (mapa). */
export class Formato {
  constructor(base) {
    this.base = base;
    this.secciones = [];
    this.mapa = { plantilla: `${base.id}.pdf`, paginas: [], campos: {}, textos: [], firmas: {}, odontogramas: [] };
  }

  seccion(id, titulo, props, campos = []) {
    titulos = 0;
    const s = limpiar({ id, titulo, ...props });
    const lista = [];
    for (const c of campos.flat()) {
      if (!c) continue;
      if (lista.some((x) => x.id === c.campo.id)) throw new Error(`Campo repetido ${id}.${c.campo.id}`);
      lista.push(c.campo);
      if (c.pos) this.mapa.campos[`${id}.${c.campo.id}`] = c.pos;
    }
    if (lista.length) s.campos = lista;
    this.secciones.push(s);
    return this;
  }

  /** Texto calculado ({hc}, {paciente}, {operador}, {edad_anios}, {seccion.campo}, …) en una o varias posiciones. */
  texto(valor, posiciones, x = {}) {
    for (const en of posiciones.length && Array.isArray(posiciones[0]) ? posiciones : [posiciones])
      this.mapa.textos.push(limpiar({ valor, en, t: x.t, tapar: x.tapar }));
    return this;
  }

  firma(firmante, cajas) { this.mapa.firmas[firmante] = cajas; return this; }

  json() { return { ...this.base, secciones: this.secciones }; }
}
