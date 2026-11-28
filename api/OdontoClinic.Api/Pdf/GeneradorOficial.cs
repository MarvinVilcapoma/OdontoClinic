using System.Globalization;
using System.Text;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using OdontoClinic.Api.Datos;
using OdontoClinic.Api.Formatos;
using OdontoClinic.Api.Historias;
using QuestPDF.Fluent;
using QuestPDF.Infrastructure;

namespace OdontoClinic.Api.Pdf;

/// <summary>Qué odontograma lleva el PDF: el oficial marcado, la versión digital nueva, o los dos.</summary>
public enum VersionOdontograma { Oficial, Nuevo, Ambos }

/// <summary>Logo del centro: "original" (el del formato), "otro" (imagen subida) o "ninguno".</summary>
public record LogoPdf(string Modo, byte[]? Imagen, string? Centro = null);

/// <summary>
/// Escribe los datos encima del PDF oficial (Formatos/Plantillas) usando el mapa de posiciones:
/// textos en azul, opciones encerradas en un círculo o marcadas con X, el odontograma marcado
/// sobre los dientes del formato y las firmas. El resultado conserva las hojas originales.
/// </summary>
public static partial class GeneradorOficial
{
    private const string Azul = "#1A3FA0";
    /// <summary>Distancia de la parte superior de la línea a la línea base, en múltiplos del tamaño (Lato).</summary>
    private const float Ascenso = 0.965f;
    private const float Minimo = 5f;

    public static VersionOdontograma Version(string? texto) => texto?.ToLowerInvariant() switch
    {
        "nuevo" or "digital" => VersionOdontograma.Nuevo,
        "ambos" => VersionOdontograma.Ambos,
        _ => VersionOdontograma.Oficial,
    };

    public static byte[] Generar(HistoriaClinica h, Formato f, MapaPdf mapa, string plantilla,
        IReadOnlyDictionary<string, FirmaPdf> firmas, VersionOdontograma version, LogoPdf? logo = null)
    {
        var datos = JsonNode.Parse(h.Datos) as JsonObject ?? [];
        var archivos = new List<string>();
        string Temporal() { var p = Path.Combine(Path.GetTempPath(), $"odc-{Guid.NewGuid():N}.pdf"); archivos.Add(p); return p; }
        try
        {
            // Odontogramas de evolución (varios): cada uno va en su propia copia de la hoja, del más antiguo al más reciente.
            var evo = mapa.Odontogramas.FirstOrDefault(o => f.Seccion(o.Seccion)?.Multiple == true);
            var evoluciones = evo is null ? [] : Odonto.Evoluciones(datos[evo.Seccion] as JsonObject ?? []);
            JsonObject Con(JsonObject valores) { var d = (JsonObject)datos.DeepClone(); d[evo!.Seccion] = valores.DeepClone(); return d; }

            // Base: todas las hojas; la de evolución queda en blanco (se reemplaza por cada evolución).
            var unido = Superponer(h, f, mapa, plantilla, firmas, evo is null ? datos : Con([]), version, logo, Temporal);
            if (version == VersionOdontograma.Oficial && evoluciones.Count == 0) return File.ReadAllBytes(unido);

            string Digital(Seccion s, JsonObject v, string? fecha)
            {
                var archivo = Temporal();
                var titulo = fecha is null ? s : s with { Titulo = $"{s.Titulo} — {fecha}" };
                File.WriteAllBytes(archivo, GeneradorPdf.PaginaOdontograma(h, f, titulo, v, logo));
                return archivo;
            }

            // Secuencia final de hojas: (archivo, página).
            var hojas = new List<(string Archivo, int Pagina)>();
            for (var p = 1; p <= mapa.Paginas.Count; p++)
            {
                var o = mapa.Odontogramas.FirstOrDefault(x => x.P == p);
                var s = o is null ? null : f.Seccion(o.Seccion);
                if (o is null || s is null) { hojas.Add((unido, p)); continue; }

                if (s.Multiple)
                {
                    if (evoluciones.Count == 0) { hojas.Add((unido, p)); continue; }
                    foreach (var e in evoluciones)
                    {
                        var fecha = Sincronizador.Fecha(e["fecha"])?.ToString("dd/MM/yyyy");
                        if (version != VersionOdontograma.Nuevo)
                            hojas.Add((Superponer(h, f, mapa, plantilla, firmas, Con(e), version, logo, Temporal), p));
                        if (version != VersionOdontograma.Oficial) hojas.Add((Digital(s, e, fecha), 1));
                    }
                    continue;
                }

                var v = datos[s.Id] as JsonObject ?? [];
                if (s.Opcional && !Progreso.ConDatos(v)) { hojas.Add((unido, p)); continue; }
                if (version != VersionOdontograma.Nuevo) hojas.Add((unido, p));
                if (version != VersionOdontograma.Oficial) hojas.Add((Digital(s, v, null), 1));
            }

            // Une las hojas agrupando las consecutivas del mismo archivo.
            DocumentOperation? op = null;
            for (var i = 0; i < hojas.Count;)
            {
                var j = i;
                while (j + 1 < hojas.Count && hojas[j + 1].Archivo == hojas[i].Archivo && hojas[j + 1].Pagina == hojas[j].Pagina + 1) j++;
                var rango = $"{hojas[i].Pagina}-{hojas[j].Pagina}";
                op = op is null ? DocumentOperation.LoadFile(hojas[i].Archivo).TakePages(rango) : op.MergeFile(hojas[i].Archivo, rango);
                i = j + 1;
            }
            var final = Temporal();
            op!.Save(final);
            return File.ReadAllBytes(final);
        }
        finally
        {
            foreach (var a in archivos) try { File.Delete(a); } catch (IOException) { }
        }
    }

    /// <summary>Escribe los datos sobre la plantilla y devuelve la ruta del PDF resultante (mismas hojas que la plantilla).</summary>
    private static string Superponer(HistoriaClinica h, Formato f, MapaPdf mapa, string plantilla, IReadOnlyDictionary<string, FirmaPdf> firmas,
        JsonObject datos, VersionOdontograma version, LogoPdf? logo, Func<string> temporal)
    {
        var capa = new Capa(mapa.Paginas.Count);

        foreach (var (clave, pos) in mapa.Campos) Campo(capa, f, datos, clave, pos);
        foreach (var t in mapa.Textos)
        {
            var valor = Token(t.Valor, h, f, datos);
            if (valor.Length > 0) capa.Linea(t.En, valor, t.T ?? 9, t.Tapar);
        }
        // Un odontograma opcional sin datos deja su hoja en blanco, sin firma.
        var odos = mapa.Odontogramas
            .Select(o => (Mapa: o, Seccion: f.Seccion(o.Seccion)!, Valores: datos[o.Seccion] as JsonObject ?? []))
            .Where(x => x.Seccion is not null)
            .ToList();
        var vacias = odos.Where(x => x.Seccion.Opcional && !Progreso.ConDatos(x.Valores)).Select(x => x.Mapa.P).ToHashSet();
        odos = odos.Where(x => !vacias.Contains(x.Mapa.P)).ToList();

        foreach (var (firmante, cajas) in mapa.Firmas)
            if (firmas.TryGetValue(firmante, out var firma))
                foreach (var c in cajas.Where(c => !vacias.Contains((int)c[0])))
                    capa.Pagina(c[0]).Imagenes.Add((c[1], c[2], c[3], c[4], firma.Imagen));

        // Otro logo o ninguno: se tapa el del formato y, si hay, se pone el del centro en el mismo lugar.
        if (logo is not null && logo.Modo != "original")
            foreach (var c in mapa.Logos)
            {
                var pag = capa.Pagina(c[0]);
                pag.Tapas.Add((c[1] - 1, c[2] - 1, c[3] + 2, c[4] + 2));
                if (logo.Modo == "otro" && logo.Imagen is not null) pag.Logos.Add((c[1], c[2], c[3], c[4], logo.Imagen));
            }

        if (version != VersionOdontograma.Nuevo)
            foreach (var o in odos) Odontograma(capa, o.Mapa, o.Seccion, o.Valores);

        var capaPdf = temporal();
        capa.Documento(mapa).GeneratePdf(capaPdf);
        var unido = temporal();
        DocumentOperation.LoadFile(plantilla)
            .OverlayFile(new DocumentOperation.LayerConfiguration { FilePath = capaPdf })
            .Save(unido);
        return unido;
    }

    // ── Campos ──────────────────────────────────────────────────────────────

    private static void Campo(Capa capa, Formato f, JsonObject datos, string clave, PosCampo pos)
    {
        var partes = clave.Split('.', 2);
        var seccion = f.Seccion(partes[0]);
        var def = seccion?.Campos.FirstOrDefault(c => c.Id == partes[1]);
        var valores = datos[partes[0]] as JsonObject ?? [];
        var valor = valores[partes[1]];
        var t = pos.T ?? 9;

        // Fecha del odontograma de evolución.
        if (seccion?.EsOdontograma == true && partes[1] == "fecha")
        {
            if (pos.En is not null && Sincronizador.Fecha(valor) is { } fecha) capa.Linea(pos.En, fecha.ToString("dd/MM/yyyy"), t, pos.Tapar);
            return;
        }

        // Odontograma: las notas por pieza se agregan a las especificaciones.
        if (seccion?.EsOdontograma == true && partes[1] == "especificaciones")
        {
            var notas = Odonto.Piezas(valores).Where(p => p.Nota is not null).Select(p => $"Pza {p.Numero}: {p.Nota}");
            var texto = string.Join(". ", new[] { Sincronizador.Texto(valor) }.Concat(notas).Where(x => !string.IsNullOrWhiteSpace(x)));
            if (pos.En is not null && texto.Length > 0) capa.Parrafo(pos.En, texto, t, pos.Lineas, pos.Dy, pos.Sangria ?? 0);
            return;
        }

        switch (def?.Tipo)
        {
            case "opcion" or "multiple":
                var elegidas = valor switch
                {
                    JsonArray a => a.Select(Sincronizador.Texto).OfType<string>().ToList(),
                    _ => Sincronizador.Texto(valor) is { } s ? [s] : [],
                };
                if (pos.En is not null)
                {
                    var textos = elegidas.Select(id => def.Opciones.FirstOrDefault(o => o.Id == id)?.TextoPdf).OfType<string>();
                    var texto = string.Join(", ", textos);
                    if (texto.Length > 0) capa.Linea(pos.En, texto, t, pos.Tapar);
                }
                foreach (var id in elegidas)
                    if (pos.Opciones?.GetValueOrDefault(id) is { } caja)
                        capa.Marca(caja, pos.Marca == "x");
                return;

            case "tabla":
                Tabla(capa, def, valor as JsonArray, pos);
                return;

            case "fecha" when pos.Partes is { Count: 3 } p:
                if (Sincronizador.Fecha(valor) is { } d)
                {
                    capa.Linea(p[0], d.ToString("dd"), t, pos.Tapar, centrar: true);
                    capa.Linea(p[1], d.ToString("MM"), t, pos.Tapar, centrar: true);
                    capa.Linea(p[2], p[2][3] < 16 ? d.ToString("yy") : d.ToString("yyyy"), t, pos.Tapar, centrar: true);
                }
                return;
        }

        var txt = Formatear(def, valor, datos);
        if (txt.Length == 0 || pos.En is null) return;
        if (pos.Lineas > 1 || def?.Tipo == "area") capa.Parrafo(pos.En, txt, t, pos.Lineas, pos.Dy, pos.Sangria ?? 0);
        else capa.Linea(pos.En, txt, t, pos.Tapar);
    }

    private static void Tabla(Capa capa, Campo def, JsonArray? valor, PosCampo pos)
    {
        if (pos.Filas is null || pos.Columnas is null || valor is null) return;
        var filas = valor.Select(n => n as JsonObject).ToList();
        // Con filas fijas cada fila va en su renglón; si no, se llenan los renglones en orden saltando las vacías.
        var lista = def.Filas.Count > 0 ? filas : filas.Where(r => r is not null && !Progreso.FilaVacia(r)).ToList();
        var t = pos.T ?? 8.5f;
        for (var i = 0; i < Math.Min(lista.Count, pos.Filas.Count); i++)
        {
            if (lista[i] is not { } fila) continue;
            var (p, y) = ((int)pos.Filas[i][0], pos.Filas[i][1]);
            foreach (var col in def.Columnas)
            {
                if (!pos.Columnas.TryGetValue(col.Id, out var c)) continue;
                var v = fila[col.Id];
                var texto = col.Tipo switch
                {
                    "fecha" => Sincronizador.Fecha(v)?.ToString("dd/MM/yyyy") ?? "",
                    _ => Escalar(v),
                };
                if (texto.Length == 0) continue;
                var en = new[] { p, c[0], y, c[1] };
                var tapar = c.Length > 2 && c[2] > 0;
                if (pos.Lineas > 1) capa.Parrafo(en, texto, t, pos.Lineas, pos.Dy, 0);
                else capa.Linea(en, texto, t, tapar);
            }
        }
    }

    private static string Formatear(Campo? def, JsonNode? valor, JsonObject datos) => def?.Tipo switch
    {
        "fecha" => Sincronizador.Fecha(valor)?.ToString("dd/MM/yyyy") ?? "",
        "hora" => Sincronizador.Hora(valor)?.ToString("HH:mm") ?? Escalar(valor),
        "edad" => GeneradorPdf.Edad(datos, def),
        "opcion" => def.Opciones.FirstOrDefault(o => o.Id == Sincronizador.Texto(valor))?.TextoPdf ?? "",
        _ => Escalar(valor).Trim(),
    };

    private static string Escalar(JsonNode? v) => v switch
    {
        JsonValue val when val.TryGetValue<string>(out var s) => s,
        JsonValue val => val.ToJsonString(),
        _ => "",
    };

    /// <summary>Reemplaza {hc}, {paciente}, {operador}, {fecha_registro}, {edad}, {edad_anios}, {edad_meses} y {seccion.campo}.</summary>
    private static string Token(string plantilla, HistoriaClinica h, Formato f, JsonObject datos) =>
        Llaves().Replace(plantilla, m =>
        {
            var ap = datos["apertura"] as JsonObject ?? [];
            var fi = datos["filiacion"] as JsonObject ?? [];
            var edad = Meses(datos);
            switch (m.Groups[1].Value)
            {
                case "hc": return h.NumeroMostrado;
                case "paciente":
                    var nombre = string.Join(' ', new[] { Sincronizador.Texto(fi["nombres"]), Sincronizador.Texto(fi["apellidos"]) }.OfType<string>());
                    return nombre.Length > 0 ? nombre : string.Join(' ', new[] { h.Paciente?.Nombres, h.Paciente?.Apellidos }.OfType<string>());
                case "operador": return Sincronizador.Texto(ap["operador"]) ?? h.OperadorNombre ?? "";
                case "fecha_registro": return Sincronizador.Fecha(ap["fecha_registro"])?.ToString("dd/MM/yyyy") ?? "";
                case "edad": return edad is { } e ? (e / 12 < 12 && e % 12 > 0 ? $"{e / 12} a {e % 12} m" : $"{e / 12} años") : "";
                case "edad_anios": return edad is { } a ? (a / 12).ToString(CultureInfo.InvariantCulture) : "";
                case "edad_meses": return edad is { } mm ? (mm % 12).ToString(CultureInfo.InvariantCulture) : "";
                default:
                    var partes = m.Groups[1].Value.Split('.', 2);
                    if (partes.Length < 2) return "";
                    var def = f.Seccion(partes[0])?.Campos.FirstOrDefault(c => c.Id == partes[1]);
                    return Formatear(def, (datos[partes[0]] as JsonObject)?[partes[1]], datos);
            }
        });

    private static int? Meses(JsonObject datos)
    {
        var nac = Sincronizador.Fecha((datos["filiacion"] as JsonObject)?["fecha_nacimiento"]);
        if (nac is null) return null;
        var hoy = Sincronizador.Fecha((datos["apertura"] as JsonObject)?["fecha_registro"]) ?? DateOnly.FromDateTime(DateTime.Today);
        var m = (hoy.Year - nac.Value.Year) * 12 + hoy.Month - nac.Value.Month - (hoy.Day < nac.Value.Day ? 1 : 0);
        return m < 0 ? null : m;
    }

    [GeneratedRegex(@"\{([a-z_]+(?:\.[a-z0-9_]+)?)\}")]
    private static partial Regex Llaves();

    // ── Odontograma oficial ─────────────────────────────────────────────────

    private static readonly Dictionary<string, string> Caras = new()
    {
        ["arriba"] = "0,0 1,0 0.7,0.3 0.3,0.3",
        ["abajo"] = "0,1 0.3,0.7 0.7,0.7 1,1",
        ["izquierda"] = "0,0 0.3,0.3 0.3,0.7 0,1",
        ["derecha"] = "1,0 1,1 0.7,0.7 0.7,0.3",
        ["centro"] = "0.3,0.3 0.7,0.3 0.7,0.7 0.3,0.7",
    };

    private static void Odontograma(Capa capa, OdontogramaOficial odo, Seccion s, JsonObject valores)
    {
        var catalogo = s.Hallazgos.ToDictionary(x => x.Id);
        var pagina = capa.Pagina(odo.P);
        var svg = pagina.Svg;
        foreach (var pieza in Odonto.Piezas(valores))
        {
            if (!odo.Dientes.TryGetValue(pieza.Numero.ToString(CultureInfo.InvariantCulture), out var d)) continue;
            var (x, y, w, h) = (d[0], d[1], d[2], d[3]);
            var sup = Odonto.Superior(pieza.Numero);
            var raiz = h * 1.15f;
            var (r1, r2) = sup ? (y - raiz, y) : (y + h, y + h + raiz);
            var codigos = new List<Hallazgo>();
            foreach (var hp in pieza.Hallazgos)
            {
                if (!catalogo.TryGetValue(hp.Id, out var def)) continue;
                codigos.Add(def);
                if (def.PorCara)
                {
                    foreach (var cara in hp.Caras)
                    {
                        var puntos = string.Join(' ', Caras[Odonto.Posicion(pieza.Numero, cara)].Split(' ').Select(pt =>
                        {
                            var xy = pt.Split(',');
                            return F(x + w * float.Parse(xy[0], CultureInfo.InvariantCulture)) + "," + F(y + h * float.Parse(xy[1], CultureInfo.InvariantCulture));
                        }));
                        svg.Append($"<polygon points=\"{puntos}\" fill=\"{def.Color}\" fill-opacity=\"0.6\" stroke=\"{def.Color}\" stroke-width=\"0.6\"/>");
                    }
                    continue;
                }
                switch (def.Dibujo)
                {
                    case "x":
                        var (a, b) = (Math.Min(r1, y), Math.Max(r2, y + h));
                        svg.Append($"<path d=\"M{F(x + 1)},{F(a + 1)} L{F(x + w - 1)},{F(b - 1)} M{F(x + w - 1)},{F(a + 1)} L{F(x + 1)},{F(b - 1)}\" stroke=\"{def.Color}\" stroke-width=\"1.8\" fill=\"none\"/>");
                        break;
                    case "circulo":
                        svg.Append($"<ellipse cx=\"{F(x + w / 2)}\" cy=\"{F(y + h / 2)}\" rx=\"{F(w / 2 + 2)}\" ry=\"{F(h / 2 + 2)}\" fill=\"none\" stroke=\"{def.Color}\" stroke-width=\"1.4\"/>");
                        break;
                    case "raiz":
                        svg.Append($"<path d=\"M{F(x + w / 2)},{F(r1 + 1)} L{F(x + w / 2)},{F(r2 - 1)}\" stroke=\"{def.Color}\" stroke-width=\"2\" fill=\"none\"/>");
                        break;
                    default:
                        svg.Append($"<rect x=\"{F(x - 0.8f)}\" y=\"{F(y - 0.8f)}\" width=\"{F(w + 1.6f)}\" height=\"{F(h + 1.6f)}\" fill=\"none\" stroke=\"{def.Color}\" stroke-width=\"1.4\"/>");
                        break;
                }
            }

            // Siglas en la casilla de la pieza, con el color del hallazgo.
            if (codigos.Count > 0 && odo.Casillas.TryGetValue(pieza.Numero.ToString(CultureInfo.InvariantCulture), out var c))
                pagina.Siglas.Add((c[0] + 1, c[1] + 1, c[2] - 2, c[3] - 2, codigos.DistinctBy(z => z.Codigo).Select(z => (z.Codigo, z.Color)).ToList()));
        }
    }

    private static string F(float v) => v.ToString("0.##", CultureInfo.InvariantCulture);

    // ── Capa que se superpone a la plantilla ────────────────────────────────

    private sealed class Pagina
    {
        public readonly List<(float X, float Top, float W, float H, string Texto, float Tam, bool Tapar, bool Centrar)> Textos = [];
        public readonly List<(float X, float Y, float W, float H, byte[] Img)> Imagenes = [];
        public readonly List<(float X, float Y, float W, float H)> Tapas = [];
        public readonly List<(float X, float Y, float W, float H, byte[] Img)> Logos = [];
        public readonly List<(float X, float Y, float W, float H, List<(string Codigo, string Color)> Codigos)> Siglas = [];
        public readonly StringBuilder Svg = new();
    }

    private sealed class Capa(int paginas)
    {
        private readonly Pagina[] _p = Enumerable.Range(0, paginas).Select(_ => new Pagina()).ToArray();

        public Pagina Pagina(float p) => _p[(int)p - 1];

        /// <summary>Texto en una línea; si no cabe, se achica la letra.</summary>
        public void Linea(float[] en, string texto, float t, bool tapar, bool centrar = false)
        {
            texto = Regex.Replace(texto, @"\s+", " ").Trim();
            var tam = Math.Max(Minimo, Math.Min(t, t * en[3] / Math.Max(Ancho(texto, t), 0.1f)));
            Pagina(en[0]).Textos.Add((en[1], en[2] - Ascenso * tam, en[3], tam * 1.3f, texto, tam, tapar, centrar));
        }

        /// <summary>Texto en varias líneas (renglones del formato). Si no cabe, achica la letra y junta los renglones.</summary>
        public void Parrafo(float[] en, string texto, float t, int lineas, float? dy, float sangria)
        {
            var paso = dy ?? t * 1.25f;
            var alto = (lineas - 1) * paso;
            var tam = t;
            List<string> renglones;
            float salto;
            while (true)
            {
                salto = Math.Max(paso, 0);
                var caben = lineas;
                if (tam < t) { salto = Math.Min(paso, tam * 1.2f); caben = (int)Math.Floor(alto / salto) + 1; }
                renglones = Partir(texto, en[3], tam, sangria);
                if (renglones.Count <= caben || tam <= Minimo) break;
                tam = Math.Max(Minimo, tam - 0.5f);
            }
            var pag = Pagina(en[0]);
            for (var i = 0; i < renglones.Count; i++)
            {
                var x = en[1] + (i == 0 ? sangria : 0);
                var w = en[3] - (i == 0 ? sangria : 0);
                pag.Textos.Add((x, en[2] + i * salto - Ascenso * tam, w, tam * 1.3f, renglones[i], tam, false, false));
            }
        }

        /// <summary>Encierra en un óvalo o marca con X el recuadro [p, x, y, ancho, alto].</summary>
        public void Marca(float[] c, bool equis)
        {
            var (x, y, w, h) = (c[1], c[2], c[3], c[4]);
            var svg = Pagina(c[0]).Svg;
            if (equis)
            {
                var m = Math.Min(w, h) * 0.12f;
                svg.Append($"<path d=\"M{F(x + m)},{F(y + m)} L{F(x + w - m)},{F(y + h - m)} M{F(x + w - m)},{F(y + m)} L{F(x + m)},{F(y + h - m)}\" stroke=\"{Azul}\" stroke-width=\"1.3\" fill=\"none\" stroke-linecap=\"round\"/>");
            }
            else
                svg.Append($"<ellipse cx=\"{F(x + w / 2)}\" cy=\"{F(y + h / 2)}\" rx=\"{F(w / 2 + 1.5f)}\" ry=\"{F(h / 2 + 1.2f)}\" fill=\"none\" stroke=\"{Azul}\" stroke-width=\"1.1\"/>");
        }

        public IDocument Documento(MapaPdf mapa) => Document.Create(doc =>
        {
            for (var i = 0; i < _p.Length; i++)
            {
                var pag = _p[i];
                var (ancho, alto) = (mapa.Paginas[i][0], mapa.Paginas[i][1]);
                doc.Page(page =>
                {
                    page.Size(ancho, alto, Unit.Point);
                    page.Margin(0);
                    page.DefaultTextStyle(x => x.FontFamily("Lato").FontColor(Azul));
                    page.Content().Layers(l =>
                    {
                        l.PrimaryLayer();
                        foreach (var t in pag.Tapas)
                            l.Layer().OffsetX(t.X).OffsetY(t.Y).Width(t.W).Height(t.H).Background("#FFFFFF");
                        foreach (var im in pag.Logos)
                            l.Layer().OffsetX(im.X).OffsetY(im.Y).Width(im.W).Height(im.H).AlignLeft().AlignMiddle().Image(im.Img).FitArea();
                        if (pag.Svg.Length > 0)
                            l.Layer().Width(ancho).Height(alto)
                                .Svg($"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"{F(ancho)}\" height=\"{F(alto)}\" viewBox=\"0 0 {F(ancho)} {F(alto)}\">{pag.Svg}</svg>")
                                .FitArea();
                        foreach (var t in pag.Textos)
                        {
                            // «Tapar»: fondo blanco en todo el ancho, para escribir sobre puntos o un texto de ejemplo impreso.
                            if (t.Tapar)
                                l.Layer().OffsetX(t.X - 1).OffsetY(t.Top - t.Tam * 0.15f).Width(t.W + 2).Height(t.Tam * 1.35f).Background("#FFFFFF");
                            var caja = l.Layer().OffsetX(t.X).OffsetY(t.Top).Width(t.W).Height(t.H).ScaleToFit();
                            caja = t.Centrar ? caja.AlignCenter() : caja.AlignLeft();
                            caja.Text(x => x.Span(t.Texto).FontSize(t.Tam));
                        }
                        foreach (var s in pag.Siglas)
                            l.Layer().OffsetX(s.X).OffsetY(s.Y).Width(s.W).Height(s.H).ScaleToFit().AlignCenter().AlignMiddle()
                                .Text(x =>
                                {
                                    x.AlignCenter();
                                    foreach (var (codigo, color) in s.Codigos) x.Span(codigo + " ").FontSize(6.5f).Bold().FontColor(color);
                                });
                        foreach (var im in pag.Imagenes)
                            l.Layer().OffsetX(im.X).OffsetY(im.Y).Width(im.W).Height(im.H).AlignCenter().AlignBottom()
                                .Image(im.Img).FitArea();
                    });
                });
            }
        });
    }

    // ── Medidas aproximadas de Lato para partir renglones ───────────────────

    private static float Ancho(string s, float t)
    {
        float u = 0;
        foreach (var ch in s)
            u += ch switch
            {
                ' ' => 0.26f,
                'i' or 'l' or 'j' or '.' or ',' or ':' or ';' or '\'' or '|' or '!' or 'I' => 0.24f,
                'f' or 't' or 'r' or '(' or ')' or '-' or '/' => 0.33f,
                'm' or 'w' => 0.80f,
                'M' or 'W' => 0.86f,
                >= 'A' and <= 'Z' or 'Á' or 'É' or 'Í' or 'Ó' or 'Ú' or 'Ñ' => 0.64f,
                >= '0' and <= '9' => 0.53f,
                _ => 0.50f,
            };
        return u * t;
    }

    private static List<string> Partir(string texto, float ancho, float t, float sangria)
    {
        var renglones = new List<string>();
        foreach (var parrafo in texto.Replace("\r", "").Split('\n'))
        {
            var actual = new StringBuilder();
            foreach (var palabra in parrafo.Split(' ', StringSplitOptions.RemoveEmptyEntries))
            {
                var disponible = ancho - (renglones.Count == 0 ? sangria : 0);
                var prueba = actual.Length == 0 ? palabra : actual + " " + palabra;
                if (Ancho(prueba, t) <= disponible || actual.Length == 0) { actual.Clear().Append(prueba); continue; }
                renglones.Add(actual.ToString());
                actual.Clear().Append(palabra);
            }
            if (actual.Length > 0) renglones.Add(actual.ToString());
        }
        return renglones;
    }
}
