using System.Globalization;
using System.Text.Json.Nodes;
using OdontoClinic.Api.Datos;
using OdontoClinic.Api.Formatos;
using OdontoClinic.Api.Historias;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace OdontoClinic.Api.Pdf;

/// <summary>
/// Dibuja la historia con la estructura del formato oficial: recuadros por sección,
/// datos escritos en azul y las opciones marcadas encerradas en un círculo.
/// </summary>
public static class GeneradorPdf
{
    private const string Azul = "#1A3FA0";
    private const string Linea = "#777777";
    private const string Fondo = "#EEF2F2";
    private static readonly CultureInfo Es = CultureInfo.GetCultureInfo("es-PE");

    public static byte[] Generar(HistoriaClinica h, Formato f, IReadOnlyDictionary<string, FirmaPdf>? firmas = null) =>
        Crear(h, f, firmas).GeneratePdf();

    public static IDocument Crear(HistoriaClinica h, Formato f, IReadOnlyDictionary<string, FirmaPdf>? firmas = null)
    {
        var datos = JsonNode.Parse(h.Datos) as JsonObject ?? [];
        firmas ??= new Dictionary<string, FirmaPdf>();

        return Document.Create(doc => doc.Page(page =>
        {
            page.Size(PageSizes.A4);
            page.Margin(28);
            page.DefaultTextStyle(t => t.FontFamily("Lato").FontSize(8.5f).FontColor("#222222"));

            page.Header().Element(c => Encabezado(c, h, f));
            page.Content().PaddingTop(6).Column(col =>
            {
                col.Spacing(6);
                col.Item().AlignCenter().Text(f.TituloPdf).Bold().FontSize(12);

                var pagina = 1;
                string? grupo = null;
                foreach (var s in f.Secciones)
                {
                    if (s.Pagina > pagina) { col.Item().PageBreak(); pagina = s.Pagina; }
                    if (s.Grupo is { } g && g != grupo && !s.Titulo.StartsWith(g, StringComparison.Ordinal))
                        col.Item().PaddingTop(2).Text(g.ToUpper(Es)).Bold().FontSize(9.5f);
                    grupo = s.Grupo;

                    var valores = datos[s.Id] as JsonObject ?? [];
                    col.Item().Text(s.Titulo.ToUpper(Es)).Bold().FontSize(9);
                    if (s.EsOdontograma) col.Item().Element(c => Odontograma(c, s, valores));
                    else if (s.EsFirmas) col.Item().Element(c => Firmas(c, s, firmas, h));
                    else col.Item().Element(c => Campos(c, s, valores, datos));
                }

                // Formatos sin sección de firmas: espacios en blanco para firmar en físico.
                if (!f.Secciones.Any(s => s.EsFirmas))
                    col.Item().PaddingTop(36).Row(r =>
                    {
                        r.Spacing(40);
                        r.RelativeItem().Element(c => Firma(c, "Firma del operador", h.OperadorNombre));
                        r.RelativeItem().Element(c => Firma(c, "Firma y sello del docente", null));
                    });
            });

            page.Footer().Row(r =>
            {
                r.RelativeItem().Text(f.Codigo).FontSize(7).FontColor("#666666");
                r.RelativeItem().AlignRight().Text(t =>
                {
                    t.DefaultTextStyle(x => x.FontSize(7).FontColor("#666666"));
                    t.Span("Pág. ");
                    t.CurrentPageNumber();
                    t.Span(" de ");
                    t.TotalPages();
                });
            });
        }));
    }

    /// <summary>Hoja con la versión digital del odontograma (5 caras por pieza), para unir al PDF oficial.</summary>
    public static byte[] PaginaOdontograma(HistoriaClinica h, Formato f, Seccion s, JsonObject v, LogoPdf? logo = null) =>
        Document.Create(doc => doc.Page(page =>
        {
            page.Size(PageSizes.A4);
            page.Margin(28);
            page.DefaultTextStyle(t => t.FontFamily("Lato").FontSize(8.5f).FontColor("#222222"));
            page.Header().Row(r =>
            {
                if (logo is { Modo: "otro", Imagen: { } img })
                    r.ConstantItem(80).Height(36).PaddingRight(8).AlignLeft().AlignMiddle().Image(img).FitArea();
                r.RelativeItem().Column(c =>
                {
                    if (logo?.Centro is { } centro) c.Item().Text(centro).FontSize(8).FontColor("#555555");
                    c.Item().Text(f.TituloPdf).Bold().FontSize(10);
                    c.Item().Text($"{s.Titulo} — versión digital").FontSize(9).FontColor("#555555");
                });
                r.AutoItem().AlignRight().Text(t =>
                {
                    t.Span("N° HC ");
                    t.Span(h.NumeroMostrado).FontColor(Azul).Bold();
                });
            });
            page.Content().PaddingTop(10).Column(col =>
            {
                col.Spacing(6);
                var fi = JsonNode.Parse(h.Datos)?["filiacion"] as JsonObject ?? [];
                var paciente = string.Join(" ", new[] { Sincronizador.Texto(fi["nombres"]), Sincronizador.Texto(fi["apellidos"]) }.OfType<string>());
                col.Item().Text(t =>
                {
                    t.Span("Paciente: ");
                    t.Span(paciente).FontColor(Azul);
                });
                col.Item().Element(c => Odontograma(c, s, v));
                if (Sincronizador.Texto(v["observaciones"]) is { } obs)
                    col.Item().Text(t =>
                    {
                        t.Span("Observaciones: ");
                        t.Span(obs).FontColor(Azul);
                    });
            });
            page.Footer().Text(f.Codigo).FontSize(7).FontColor("#666666");
        })).GeneratePdf();

    private static void Encabezado(IContainer c, HistoriaClinica h, Formato f) => c.Row(r =>
    {
        r.ConstantItem(110).Height(34).Background("#DDE6E6").AlignCenter().AlignMiddle()
            .Text("[Logo del centro]").FontSize(7).FontColor("#556666");
        r.RelativeItem();
        r.ConstantItem(170).Border(0.8f).BorderColor(Linea).Column(col =>
        {
            col.Item().BorderBottom(0.8f).BorderColor(Linea).Padding(3).Row(x =>
            {
                x.AutoItem().PaddingRight(3).Text("Tipo de HC:");
                x.AutoItem().Element(e => Opciones(e,
                    [new("integral", "", "Integral"), new("especifico", "", "Específico")], [h.Tipo]));
            });
            col.Item().Padding(3).Text(t =>
            {
                t.Span("N° HC ");
                t.Span(h.NumeroMostrado).FontColor(Azul).Bold();
            });
        });
    });

    private static void Campos(IContainer c, Seccion s, JsonObject v, JsonObject todo) =>
        c.Border(0.8f).BorderColor(Linea).Column(col =>
        {
            // Los campos cortos se agrupan de a dos por fila, como en el formato en papel.
            var pendientes = new List<Campo>();
            void Volcar()
            {
                if (pendientes.Count == 0) return;
                var par = pendientes.ToList();
                col.Item().BorderBottom(0.5f).BorderColor(Linea).Row(r =>
                {
                    foreach (var campo in par)
                        r.RelativeItem().Padding(3).Element(e => Campo(e, campo, v, todo));
                    if (par.Count == 1) r.RelativeItem();
                });
                pendientes.Clear();
            }

            foreach (var campo in s.Campos)
            {
                var completo = campo.Ancho == "completo" || campo.Tipo is "area" or "tabla" or "titulo" or "multiple";
                if (!completo)
                {
                    pendientes.Add(campo);
                    if (pendientes.Count == 2) Volcar();
                    continue;
                }
                Volcar();
                if (campo.Tipo == "titulo")
                    col.Item().Background(Fondo).BorderBottom(0.5f).BorderColor(Linea).Padding(3)
                        .Text(campo.Label).Bold().FontSize(8);
                else
                    col.Item().BorderBottom(0.5f).BorderColor(Linea).Padding(3).Element(e => Campo(e, campo, v, todo));
            }
            Volcar();
        });

    private static void Campo(IContainer c, Campo campo, JsonObject v, JsonObject todo)
    {
        var valor = v[campo.Id];
        switch (campo.Tipo)
        {
            case "opcion":
            case "multiple":
                c.Row(r =>
                {
                    r.Spacing(4);
                    r.AutoItem().Text(campo.Label + ":");
                    r.RelativeItem().Element(e => Opciones(e, campo.Opciones, Seleccion(valor)));
                });
                break;

            case "area":
                c.Column(col =>
                {
                    col.Item().Text(campo.Label + ":");
                    col.Item().MinHeight(26).PaddingLeft(4).Text(Sincronizador.Texto(valor) ?? "").FontColor(Azul);
                });
                break;

            case "tabla":
                c.Column(col =>
                {
                    col.Item().PaddingBottom(2).Text(campo.Label + ":");
                    col.Item().Element(e => Tabla(e, campo, valor as JsonArray));
                });
                break;

            default:
                var texto = campo.Tipo switch
                {
                    "fecha" => Sincronizador.Fecha(valor)?.ToString("dd/MM/yyyy") ?? "",
                    "edad" => Edad(todo, campo),
                    _ => Escalar(valor),
                };
                c.Text(t =>
                {
                    t.Span(campo.Label + ": ");
                    t.Span(texto).FontColor(Azul);
                });
                break;
        }
    }

    private static void Opciones(IContainer c, List<Opcion> opciones, ICollection<string> elegidas) => c.Inlined(r =>
    {
        r.Spacing(4);
        foreach (var o in opciones)
        {
            var item = r.Item();
            if (elegidas.Contains(o.Id))
                item.Border(0.9f).BorderColor(Azul).CornerRadius(6).PaddingHorizontal(3)
                    .Text(o.TextoPdf).FontColor(Azul).Bold();
            else
                item.PaddingHorizontal(3).Text(o.TextoPdf);
        }
    });

    private static void Tabla(IContainer c, Campo campo, JsonArray? filas)
    {
        var lista = filas?.OfType<JsonObject>().Where(f => !Progreso.FilaVacia(f)).ToList() ?? [];
        c.Table(t =>
        {
            t.ColumnsDefinition(cd =>
            {
                cd.ConstantColumn(18);
                foreach (var col in campo.Columnas) cd.RelativeColumn(col.Ancho);
            });
            t.Header(hd =>
            {
                hd.Cell().Element(Celda).Background(Fondo).Text("N°").Bold();
                foreach (var col in campo.Columnas) hd.Cell().Element(Celda).Background(Fondo).Text(col.Label).Bold();
            });
            var total = Math.Max(lista.Count, 3);
            for (var i = 0; i < total; i++)
            {
                var fila = i < lista.Count ? lista[i] : null;
                t.Cell().Element(Celda).Text(fila is null ? "" : (i + 1).ToString());
                foreach (var col in campo.Columnas)
                {
                    var val = fila?[col.Id];
                    var texto = col.Tipo == "fecha" ? Sincronizador.Fecha(val)?.ToString("dd/MM/yyyy") ?? "" : Escalar(val);
                    t.Cell().Element(Celda).Text(texto).FontColor(Azul);
                }
            }
        });

        static IContainer Celda(IContainer x) => x.Border(0.5f).BorderColor(Linea).MinHeight(13).Padding(2);
    }

    private static void Odontograma(IContainer c, Seccion s, JsonObject v)
    {
        var catalogo = s.Hallazgos.ToDictionary(x => x.Id);
        var piezas = Odonto.Piezas(v).ToDictionary(p => p.Numero);

        c.Border(0.8f).BorderColor(Linea).Padding(8).Column(col =>
        {
            col.Spacing(6);
            foreach (var (nombre, izq, der) in Odonto.Arcadas(s.Denticion))
            {
                var superior = Odonto.Superior(izq[0]);
                col.Item().AlignCenter().Text(nombre).FontSize(7).FontColor("#555555");
                col.Item().AlignCenter().Row(r =>
                {
                    r.Spacing(1.5f);
                    foreach (var d in izq) r.ConstantItem(26).Element(e => Diente(e, d, superior));
                    r.ConstantItem(8);
                    foreach (var d in der) r.ConstantItem(26).Element(e => Diente(e, d, superior));
                });
            }

            // Leyenda: rojo = mal estado / por tratar; azul = buen estado / realizado.
            col.Item().PaddingTop(4).Inlined(r =>
            {
                r.Spacing(8);
                r.VerticalSpacing(3);
                foreach (var hz in s.Hallazgos)
                    r.Item().Text(t =>
                    {
                        t.Span(hz.Codigo).Bold().FontColor(hz.Color).FontSize(7);
                        t.Span(" " + hz.Nombre + (hz.PorCara ? " (cara)" : "")).FontSize(6.5f);
                    });
            });
            col.Item().Text("Rojo: mal estado o por tratar · Azul: buen estado o tratamiento realizado").FontSize(6.5f).FontColor("#555555");

            col.Item().PaddingTop(2).Text("Detalle por pieza:").Bold();
            if (piezas.Count == 0) col.Item().Text("Sin hallazgos").FontColor(Azul);
            foreach (var p in piezas.Values)
            {
                var partes = p.Hallazgos
                    .Where(h => catalogo.ContainsKey(h.Id))
                    .Select(h => catalogo[h.Id].Nombre + (h.Caras.Count > 0
                        ? " (" + string.Join(", ", h.Caras.Select(cara => Odonto.NombreCara(p.Numero, cara))) + ")"
                        : ""));
                col.Item().Text(t =>
                {
                    t.Span($"{p.Numero}: ").Bold();
                    t.Span(string.Join(" · ", partes)).FontColor(Azul);
                    if (p.Nota is not null) t.Span($" — {p.Nota}").FontColor(Azul).Italic();
                });
            }
            col.Item().Text(t =>
            {
                t.Span("Especificaciones: ");
                t.Span(Sincronizador.Texto(v["especificaciones"]) ?? "").FontColor(Azul);
            });
        });

        void Diente(IContainer e, int num, bool superior) => e.Column(x =>
        {
            var pieza = piezas.GetValueOrDefault(num);
            var marcas = (pieza?.Hallazgos ?? [])
                .Where(h => catalogo.TryGetValue(h.Id, out var d) && !d.PorCara)
                .Select(h => catalogo[h.Id]).ToList();
            void Codigos(IContainer k) => k.MinHeight(7).AlignCenter().Text(t =>
            {
                t.DefaultTextStyle(st => st.FontSize(5f).Bold().LineHeight(0.9f));
                foreach (var m in marcas) t.Span(m.Codigo + " ").FontColor(m.Color);
            });

            // Arriba los códigos de pieza en la arcada superior, abajo en la inferior (como en papel).
            if (superior) x.Item().Element(Codigos);
            x.Item().AlignCenter().Text(num.ToString()).FontSize(6.5f);
            x.Item().Height(24).AlignCenter().Svg(Odonto.Svg(num, pieza, catalogo)).FitArea();
            if (!superior) x.Item().Element(Codigos);
        });
    }

    private static void Firma(IContainer c, string rotulo, string? nombre, FirmaPdf? firma = null) => c.Column(col =>
    {
        var espacio = col.Item().BorderBottom(0.8f).BorderColor("#333333").Height(56);
        if (firma is not null) espacio.AlignCenter().AlignBottom().Image(firma.Imagen).FitArea();
        col.Item().PaddingTop(2).AlignCenter().Text(rotulo).FontSize(7.5f);
        var quien = firma?.Nombre ?? nombre;
        if (quien is not null) col.Item().AlignCenter().Text(quien).FontSize(7.5f).FontColor(Azul);
        if (firma is not null)
            col.Item().AlignCenter().Text(firma.Fecha.ToOffset(TimeSpan.FromHours(-5)).ToString("dd/MM/yyyy HH:mm"))
                .FontSize(6.5f).FontColor("#666666");
    });

    /// <summary>Sección «Firmas»: declaración y un espacio por firmante, con la imagen si ya firmó.</summary>
    private static void Firmas(IContainer c, Seccion s, IReadOnlyDictionary<string, FirmaPdf> firmas, HistoriaClinica h) =>
        c.Border(0.8f).BorderColor(Linea).Padding(8).Column(col =>
        {
            col.Spacing(6);
            foreach (var f in s.Firmantes.Where(f => f.Detalle is not null && !f.SoloDocente))
                col.Item().Text(f.Detalle!).Italic().FontSize(8);

            col.Item().PaddingTop(16).Row(r =>
            {
                r.Spacing(24);
                foreach (var f in s.Firmantes)
                {
                    var defecto = f.Id == "operador" ? h.OperadorNombre : null;
                    r.RelativeItem().Element(e => Firma(e, f.Label, defecto, firmas.GetValueOrDefault(f.Id)));
                }
            });
        });

    private static List<string> Seleccion(JsonNode? valor) => valor switch
    {
        JsonArray a => a.Select(Sincronizador.Texto).OfType<string>().ToList(),
        _ => Sincronizador.Texto(valor) is { } s ? [s] : [],
    };

    private static string Escalar(JsonNode? v) => v switch
    {
        JsonValue val when val.TryGetValue<string>(out var s) => s,
        JsonValue val => val.ToJsonString(),
        _ => "",
    };

    public static string Edad(JsonObject todo, Campo campo)
    {
        var nac = Sincronizador.Fecha((todo["filiacion"] as JsonObject)?[campo.Desde ?? "fecha_nacimiento"]);
        if (nac is null) return "";
        var hoy = Sincronizador.Fecha((todo["apertura"] as JsonObject)?["fecha_registro"]) ?? DateOnly.FromDateTime(DateTime.Today);
        var meses = (hoy.Year - nac.Value.Year) * 12 + hoy.Month - nac.Value.Month - (hoy.Day < nac.Value.Day ? 1 : 0);
        if (meses < 0) return "";
        var a = meses / 12; var m = meses % 12;
        return a < 12 && m > 0 ? $"{a} años {m} meses" : $"{a} años";
    }
}
