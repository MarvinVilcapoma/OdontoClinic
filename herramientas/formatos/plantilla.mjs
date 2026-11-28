// Utilidades para ubicar datos sobre el PDF oficial a partir de su texto.
// Coordenadas en puntos PDF con origen arriba a la izquierda; «y» es la línea base del texto.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const pdfjs = await import(
  pathToFileURL(path.join(RAIZ, 'frontend/node_modules/pdfjs-dist/legacy/build/pdf.mjs')).href
);

const r1 = (v) => Math.round(v * 10) / 10;

// Anchos aproximados de Helvetica/Arial (milésimas de em) para ubicar una palabra dentro de un texto.
const ANCHOS = {
  ' ': 278, '!': 278, '"': 355, '(': 333, ')': 333, ',': 278, '-': 333, '.': 278, '/': 278, ':': 278, ';': 278,
  '?': 556, '¿': 611, '_': 556, '…': 690, '□': 600, '“': 333, '”': 333, '%': 889, '+': 584, '=': 584, '<': 584, '>': 584,
  A: 667, B: 667, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, I: 278, J: 500, K: 667, L: 556, M: 833, N: 722,
  O: 778, P: 667, Q: 778, R: 722, S: 667, T: 611, U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611,
  a: 556, b: 556, c: 500, d: 556, e: 556, f: 278, g: 556, h: 556, i: 222, j: 222, k: 500, l: 222, m: 833, n: 556,
  o: 556, p: 556, q: 556, r: 333, s: 500, t: 278, u: 556, v: 500, w: 722, x: 500, y: 500, z: 500,
};
const ancho = (s) =>
  [...s.normalize('NFD').replace(/[̀-ͯ]/g, '')].reduce((t, ch) => t + (ANCHOS[ch] ?? (/\d/.test(ch) ? 556 : 556)), 0);

/**
 * Carga una plantilla. `columnas` = { pagina: { x, desde, hasta } } para hojas a dos columnas (solo entre esas «y»);
 * `limites` = { pagina: [derechaCol0, derechaCol1] } (borde derecho de las respuestas).
 */
export async function cargar(archivo, { columnas = {}, limites = {} } = {}) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(archivo)), verbosity: 0 }).promise;
  const paginas = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const pg = await doc.getPage(n);
    const vp = pg.getViewport({ scale: 1 });
    const tc = await pg.getTextContent();
    const corte = columnas[n];
    const col = (x, y) => (corte && x >= corte.x && y >= (corte.desde ?? 0) && y <= (corte.hasta ?? 1e9) ? 1 : 0);
    const items = tc.items
      .filter((i) => i.str.trim() && Math.abs(i.transform[1]) < 0.01)
      .map((i) => ({ p: n, t: i.str, x: i.transform[4], y: vp.height - i.transform[5], w: i.width, h: Math.abs(i.transform[3]) }));
    // Orden de lectura: columna, renglón (tolerancia 2,5 pt) y x.
    items.sort((a, b) => col(a.x, a.y) - col(b.x, b.y) || a.y - b.y);
    let renglon = 0, yAnt = -99, colAnt = -1;
    for (const it of items) {
      const c = col(it.x, it.y);
      if (c !== colAnt || it.y - yAnt > 2.5) { renglon++; yAnt = it.y; colAnt = c; }
      it.renglon = renglon; it.col = c;
    }
    items.sort((a, b) => a.renglon - b.renglon || a.x - b.x);
    items.forEach((it, i) => (it.orden = i));
    const lim = limites[n] ?? [vp.width - 48, vp.width - 48];
    paginas.push({ n, ancho: r1(vp.width), alto: r1(vp.height), items, col, lim, imagenes: await imagenes(pg, vp.height) });
  }
  return new Plantilla(paginas);
}

/** Imágenes dibujadas en la hoja: [x, y, ancho, alto] (sigue la matriz de transformación). */
async function imagenes(pg, alto) {
  const O = pdfjs.OPS;
  const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  const ops = await pg.getOperatorList();
  let ctm = [1, 0, 0, 1, 0, 0];
  const pila = [], res = [];
  ops.fnArray.forEach((f, i) => {
    if (f === O.save) pila.push(ctm);
    else if (f === O.restore) ctm = pila.pop() ?? ctm;
    else if (f === O.transform) ctm = mul(ctm, ops.argsArray[i]);
    else if (f === O.paintImageXObject || f === O.paintInlineImageXObject || f === O.paintImageMaskXObject)
      res.push([r1(ctm[4]), r1(alto - (ctm[5] + ctm[3])), r1(ctm[0]), r1(ctm[3])]);
  });
  return res;
}

class Plantilla {
  constructor(paginas) { this.paginas = paginas; }

  pag(p) { return this.paginas[p - 1]; }

  /** Busca un texto (también dentro de un renglón más largo). Opciones: n, desde, y, zona:[y1,y2], col, exacto, cerca:[x,y], x:[x1,x2]. */
  A(p, texto, o = {}) {
    const pg = this.pag(p);
    let c = [];
    for (const it of pg.items) {
      if (o.exacto && it.t.trim() !== texto) continue;
      let desde = 0, i;
      while ((i = it.t.indexOf(texto, desde)) >= 0) { c.push({ it, ini: i, fin: i + texto.length }); desde = i + 1; }
    }
    const clave = (k) => k.it.orden * 10000 + k.ini;
    if (o.desde) c = c.filter((k) => clave(k) >= clave(o.desde) + (o.desde.fin - o.desde.ini));
    if (o.y !== undefined) c = c.filter((k) => Math.abs(k.it.y - o.y) < 3);
    if (o.zona) c = c.filter((k) => k.it.y >= o.zona[0] && k.it.y <= o.zona[1]);
    if (o.x) c = c.filter((k) => k.it.x >= o.x[0] && k.it.x <= o.x[1]);
    if (o.col !== undefined) c = c.filter((k) => k.it.col === o.col);
    if (o.cerca) {
      const d = (k) => Math.hypot(this.geo(k).x - o.cerca[0], k.it.y - o.cerca[1]);
      c.sort((a, b) => d(a) - d(b));
    }
    const k = c[o.n ?? 0];
    if (!k) throw new Error(`No encontré «${texto}» en la página ${p} ${JSON.stringify(o.desde ? { ...o, desde: o.desde.it.t } : o)}`);
    return k;
  }

  /** Geometría estimada de lo encontrado. */
  geo(k) {
    const t = k.it.t;
    const f = k.it.w / ancho(t);
    return { p: k.it.p, x: k.it.x + ancho(t.slice(0, k.ini)) * f, w: ancho(t.slice(k.ini, k.fin)) * f, y: k.it.y, h: k.it.h };
  }

  /** Espacio para escribir a continuación de una etiqueta: [p, x, y, ancho]. */
  TR(p, texto, o = {}) {
    const k = this.A(p, texto, o);
    const g = this.geo(k);
    const x = g.x + g.w + (o.dx ?? 3);
    const pg = this.pag(p);
    const siguiente = pg.items
      .filter((it) => it !== k.it && it.col === k.it.col && Math.abs(it.y - g.y) < 2.5 && it.x > x)
      .sort((a, b) => a.x - b.x)[0];
    const limite = o.hasta ?? Math.min(siguiente ? siguiente.x - 3 : 1e9, pg.lim[k.it.col]);
    return [p, r1(x), r1(g.y + (o.dy ?? 0)), r1(Math.max(limite - x, 12))];
  }

  /** Recuadro alrededor de lo encontrado: [p, x, y, ancho, alto]. */
  CAJA(k, pad = 1.6) {
    const g = k.x !== undefined && k.it === undefined ? k : this.geo(k);
    return [g.p, r1(g.x - pad), r1(g.y - 0.78 * g.h - pad), r1(g.w + 2 * pad), r1(0.98 * g.h + 2 * pad)];
  }

  /** Recuadro que encierra varios textos (celdas de varios renglones). */
  UNION(...ks) {
    const cs = ks.map((k) => (Array.isArray(k) ? k : this.CAJA(k)));
    const x1 = Math.min(...cs.map((c) => c[1])), y1 = Math.min(...cs.map((c) => c[2]));
    const x2 = Math.max(...cs.map((c) => c[1] + c[3])), y2 = Math.max(...cs.map((c) => c[2] + c[4]));
    return [cs[0][0], r1(x1), r1(y1), r1(x2 - x1), r1(y2 - y1)];
  }

  /** Casilla «□» de un texto encontrado (la primera dentro de él o a continuación). */
  cuadroDe(k) { return this.CUADROS({ ...k, fin: k.ini }, 1, 0)[0]; }

  /**
   * Las siguientes `n` casillas «□» después de `k` (mismo renglón o los de abajo hasta `bajo` pt),
   * en la misma columna. Devuelve recuadros cuadrados centrados en cada casilla.
   */
  CUADROS(k, n = 2, bajo = 13) {
    const pg = this.pag(k.it.p);
    const res = [];
    const desde = k.it.orden * 10000 + k.fin;
    const candidatos = pg.items.filter(
      (it) => it.col === k.it.col && it.y >= k.it.y - 1 && it.y <= k.it.y + bajo && it.orden >= k.it.orden,
    );
    for (const it of candidatos) {
      let i = -1;
      while ((i = it.t.indexOf('□', i + 1)) >= 0) {
        if (it.orden * 10000 + i < desde) continue;
        const g = this.geo({ it, ini: i, fin: i + 1 });
        const lado = it.h * 0.72;
        res.push([it.p, r1(g.x + g.w / 2 - lado / 2), r1(it.y - it.h * 0.68), r1(lado), r1(lado)]);
        if (res.length === n) return res;
      }
    }
    if (res.length < n) throw new Error(`Faltan casillas después de «${k.it.t}» (p${k.it.p})`);
    return res;
  }

  /** Línea base de los renglones numerados de una tabla (1., 2., … o 1.-, 2.-, …). */
  FILAS(p, { x = [0, 9999], zona = [0, 9999], patron = /^\d+\.-?$/ } = {}) {
    return this.pag(p).items
      .filter((it) => patron.test(it.t.trim()) && it.x >= x[0] && it.x <= x[1] && it.y >= zona[0] && it.y <= zona[1])
      .sort((a, b) => a.y - b.y)
      .map((it) => [p, r1(it.y)]);
  }

  /** Pie de página repetido: devuelve [p, x, y, ancho] después de la etiqueta en cada hoja que la tenga. */
  PIE(etiquetas, { tras = null, hasta = 330 } = {}) {
    const res = [];
    for (const pg of this.paginas) {
      for (const et of etiquetas) {
        const it = pg.items.find((i) => i.t.startsWith(et) && i.y > pg.alto - 80);
        if (!it) continue;
        // Valor sobre los puntos: o dentro del mismo texto («Etiqueta: ……»), o en el siguiente a la derecha.
        const puntos = pg.items.find((i) => i !== it && Math.abs(i.y - it.y) < 2.5 && i.x > it.x && /^[.…]+$/.test(i.t.trim()));
        let x;
        let w = null;
        if (puntos) { x = puntos.x + 2; w = puntos.w - 4; }
        else {
          const k = { it, ini: 0, fin: (tras ? it.t.indexOf(tras) + tras.length : et.length) };
          const g = this.geo(k);
          x = g.x + g.w + 3;
        }
        res.push([pg.n, r1(x), r1(it.y), r1(w ?? Math.min(hasta, pg.ancho - 60) - x)]);
        break;
      }
    }
    return res;
  }
}

export const EN = (p, x, y, w) => [p, x, y, w];
