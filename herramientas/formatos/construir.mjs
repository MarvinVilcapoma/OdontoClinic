#!/usr/bin/env node
// Genera los formatos y los mapas del PDF oficial:
//   api/OdontoClinic.Api/Formatos/<id>.json                 campos del formulario (punto por punto)
//   api/OdontoClinic.Api/Formatos/Plantillas/<id>.mapa.json dónde va cada dato sobre Plantillas/<id>.pdf
//
// Uso (desde la raíz del repositorio, con las dependencias del frontend instaladas):
//   node herramientas/formatos/construir.mjs
import fs from 'node:fs';
import path from 'node:path';
import { adulto } from './adulto.mjs';
import { nino } from './nino.mjs';
import { RAIZ, cargar } from './plantilla.mjs';

const FORMATOS = path.join(RAIZ, 'api/OdontoClinic.Api/Formatos');
const PLANTILLAS = path.join(FORMATOS, 'Plantillas');
const DATOS = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), 'datos');

// Orden de las piezas en cada fila del odontograma oficial (de izquierda a derecha en la hoja).
const FILAS = {
  sup_perm: [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28],
  sup_temp: [55, 54, 53, 52, 51, 61, 62, 63, 64, 65],
  inf_temp: [85, 84, 83, 82, 81, 71, 72, 73, 74, 75],
  inf_perm: [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38],
};

/** Coronas y casillas detectadas en la hoja del odontograma (datos/dientes-<id>.json). */
function odontograma(archivo, seccion, pagina) {
  const id = archivo;
  const filas = JSON.parse(fs.readFileSync(path.join(DATOS, `dientes-${archivo}.json`), 'utf8'));
  const dientes = {}, casillas = {};
  for (const f of filas) {
    const casilla = f.fila.startsWith('cas_');
    const orden = FILAS[f.fila.replace('cas_', '')];
    if (f.cajas.length !== orden.length) throw new Error(`${id}: ${f.fila} tiene ${f.cajas.length} cajas y se esperaban ${orden.length}`);
    orden.forEach((n, i) => ((casilla ? casillas : dientes)[n] = f.cajas[i]));
  }
  return { seccion, p: pagina, dientes, casillas };
}

const configuracion = {
  adulto: { constructor: adulto, pagina: 4, evolucion: 9, opciones: {} },
  nino: {
    constructor: nino,
    pagina: 4,
    evolucion: 19,
    opciones: {
      columnas: { 1: { x: 320, desde: 445, hasta: 760 }, 2: { x: 318, desde: 70, hasta: 520 } },
      limites: { 1: [318, 540], 2: [318, 540], 3: [520, 520] },
    },
  },
};

for (const [id, cfg] of Object.entries(configuracion)) {
  const plantilla = await cargar(path.join(PLANTILLAS, `${id}.pdf`), cfg.opciones);
  const anterior = JSON.parse(fs.readFileSync(path.join(FORMATOS, `${id}.json`), 'utf8'));
  const f = cfg.constructor(plantilla, anterior);
  f.mapa.paginas = plantilla.paginas.map((p) => [p.ancho, p.alto]);
  // Odontograma inicial y de evolución (cada uno con su hoja y sus coronas detectadas).
  delete f.mapa.odontograma;
  f.mapa.odontogramas = [odontograma(id, 'odontograma', cfg.pagina), odontograma(`${id}-evolucion`, 'odontograma_evolucion', cfg.evolucion)];
  // Logo del formato (imagen arriba a la izquierda de cada hoja), para cambiarlo por el del centro.
  f.mapa.logos = plantilla.paginas.flatMap((p) => {
    const l = p.imagenes.find(([x, yy, w, h]) => yy < 80 && x < 200 && w < 150 && h < 60);
    return l ? [[p.n, ...l]] : [];
  });

  fs.writeFileSync(path.join(FORMATOS, `${id}.json`), JSON.stringify(f.json(), null, 2) + '\n');
  fs.writeFileSync(path.join(PLANTILLAS, `${id}.mapa.json`), JSON.stringify(f.mapa) + '\n');
  const campos = f.secciones.reduce((t, s) => t + (s.campos?.length ?? 0), 0);
  console.log(`${id}: ${f.secciones.length} secciones, ${campos} campos, ${Object.keys(f.mapa.campos).length} ubicados en el PDF, ${f.mapa.textos.length} textos fijos, logo en ${f.mapa.logos.length} hojas`);
}
