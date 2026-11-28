using System.Globalization;
using System.Text;
using System.Text.Json.Nodes;

namespace OdontoClinic.Api.Formatos;

/// <summary>Un hallazgo registrado en una pieza; <c>Caras</c> solo para hallazgos por cara.</summary>
public record HallazgoPieza(string Id, List<string> Caras);

public record Pieza(int Numero, List<HallazgoPieza> Hallazgos, string? Nota);

/// <summary>
/// Utilidades del odontograma (numeración FDI). La misma lógica está en
/// frontend/src/app/core/odonto.ts.
/// Datos: { "piezas": { "16": { "hallazgos": [{ "id": "caries", "caras": ["O","M"] }], "nota": "" } } }
/// </summary>
public static class Odonto
{
    /// <summary>Caras: Vestibular, Lingual/Palatino, Mesial, Distal, Oclusal/Incisal.</summary>
    public static readonly string[] Caras = ["V", "L", "M", "D", "O"];

    public static IEnumerable<int> Rango(int a, int b) =>
        a <= b ? Enumerable.Range(a, b - a + 1) : Enumerable.Range(b, a - b + 1).Reverse();

    /// <summary>Filas a dibujar según la dentición del formato.</summary>
    public static List<(string Nombre, int[] Izquierda, int[] Derecha)> Arcadas(IReadOnlyCollection<string> denticion)
    {
        var permanente = denticion.Count == 0 || denticion.Contains("permanente");
        var filas = new List<(string, int[], int[])>();
        if (permanente) filas.Add(("Arcada superior", Rango(18, 11).ToArray(), Rango(21, 28).ToArray()));
        if (denticion.Contains("temporal"))
        {
            filas.Add(("Temporal superior", Rango(55, 51).ToArray(), Rango(61, 65).ToArray()));
            filas.Add(("Temporal inferior", Rango(85, 81).ToArray(), Rango(71, 75).ToArray()));
        }
        if (permanente) filas.Add(("Arcada inferior", Rango(48, 41).ToArray(), Rango(31, 38).ToArray()));
        return filas;
    }

    private static int Cuadrante(int n) => (n / 10) switch { 5 => 1, 6 => 2, 7 => 3, 8 => 4, var q => q };
    public static bool Superior(int n) => Cuadrante(n) is 1 or 2;
    public static bool Anterior(int n) => n % 10 <= 3;

    public static string NombreCara(int n, string cara) => cara switch
    {
        "V" => "Vestibular",
        "L" => Superior(n) ? "Palatino" : "Lingual",
        "M" => "Mesial",
        "D" => "Distal",
        "O" => Anterior(n) ? "Incisal" : "Oclusal",
        _ => cara,
    };

    /// <summary>Lee las piezas; acepta también el formato anterior { "hallazgos": { "16": "caries" } }.</summary>
    public static List<Pieza> Piezas(JsonObject odontograma)
    {
        var lista = new List<Pieza>();
        if (odontograma["piezas"] is JsonObject piezas)
        {
            foreach (var (clave, valor) in piezas)
            {
                if (!int.TryParse(clave, out var num) || valor is not JsonObject p) continue;
                var hs = (p["hallazgos"] as JsonArray ?? [])
                    .OfType<JsonObject>()
                    .Select(h => new HallazgoPieza(
                        h["id"]?.GetValue<string>() ?? "",
                        (h["caras"] as JsonArray ?? []).Select(c => c?.GetValue<string>() ?? "").Where(c => c != "").ToList()))
                    .Where(h => h.Id != "")
                    .ToList();
                var nota = p["nota"] is JsonValue nv && nv.TryGetValue<string>(out var s) && !string.IsNullOrWhiteSpace(s) ? s.Trim() : null;
                if (hs.Count > 0 || nota is not null) lista.Add(new Pieza(num, hs, nota));
            }
        }
        else if (odontograma["hallazgos"] is JsonObject antiguo)
        {
            foreach (var (clave, valor) in antiguo)
                if (int.TryParse(clave, out var num) && valor is JsonValue v && v.TryGetValue<string>(out var id))
                    lista.Add(new Pieza(num, [new HallazgoPieza(id, [])], null));
        }
        return lista.OrderBy(p => p.Numero).ToList();
    }

    /// <summary>
    /// Odontogramas de evolución (sección con <c>multiple</c>): { "evoluciones": [ { "id", "fecha", "piezas", … } ] },
    /// del más antiguo al más reciente (sin fecha, al final). Acepta también un solo odontograma sin lista.
    /// </summary>
    public static List<JsonObject> Evoluciones(JsonObject valores)
    {
        IEnumerable<JsonObject> lista = valores["evoluciones"] is JsonArray a
            ? a.OfType<JsonObject>()
            : Progreso.ConDatos(valores) ? [valores] : [];
        return lista.Where(e => Progreso.ConDatos(new JsonObject(e.Where(kv => kv.Key != "id").Select(kv => KeyValuePair.Create(kv.Key, kv.Value?.DeepClone())))))
            .OrderBy(e => Historias.Sincronizador.Fecha(e["fecha"]) ?? DateOnly.MaxValue)
            .ToList();
    }

    /// <summary>Lado donde se dibuja cada cara en el esquema (vista del operador).</summary>
    public static string Posicion(int n, string cara)
    {
        var sup = Superior(n);
        var derechaPaciente = Cuadrante(n) is 1 or 4; // se dibuja a la izquierda de la hoja
        return cara switch
        {
            "V" => sup ? "arriba" : "abajo",
            "L" => sup ? "abajo" : "arriba",
            "M" => derechaPaciente ? "derecha" : "izquierda",
            "D" => derechaPaciente ? "izquierda" : "derecha",
            _ => "centro",
        };
    }

    private static readonly Dictionary<string, string> Poligonos = new()
    {
        ["arriba"] = "0,0 40,0 28,12 12,12",
        ["abajo"] = "0,40 12,28 28,28 40,40",
        ["izquierda"] = "0,0 12,12 12,28 0,40",
        ["derecha"] = "40,0 40,40 28,28 28,12",
        ["centro"] = "12,12 28,12 28,28 12,28",
    };

    /// <summary>SVG de 40×40 de una pieza con sus caras pintadas y marcas de pieza (para el PDF).</summary>
    public static string Svg(int n, Pieza? pieza, IReadOnlyDictionary<string, Hallazgo> catalogo)
    {
        var colorCara = new Dictionary<string, string>();
        var marcas = new List<Hallazgo>();
        foreach (var h in pieza?.Hallazgos ?? [])
        {
            if (!catalogo.TryGetValue(h.Id, out var def)) continue;
            if (def.PorCara) foreach (var c in h.Caras) colorCara[Posicion(n, c)] = def.Color;
            else marcas.Add(def);
        }

        var sb = new StringBuilder("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-4 -4 48 48\" width=\"48\" height=\"48\">");
        foreach (var (pos, puntos) in Poligonos)
        {
            var relleno = colorCara.GetValueOrDefault(pos, "#FFFFFF");
            sb.Append(CultureInfo.InvariantCulture, $"<polygon points=\"{puntos}\" fill=\"{relleno}\" stroke=\"#555555\" stroke-width=\"1\"/>");
        }
        foreach (var m in marcas)
        {
            switch (m.Dibujo)
            {
                case "x":
                    sb.Append($"<path d=\"M-2,-2 L42,42 M42,-2 L-2,42\" stroke=\"{m.Color}\" stroke-width=\"3.5\"/>");
                    break;
                case "circulo":
                    sb.Append($"<circle cx=\"20\" cy=\"20\" r=\"22\" fill=\"none\" stroke=\"{m.Color}\" stroke-width=\"2.5\"/>");
                    break;
                case "raiz": // tratamiento de conductos: línea vertical sobre la pieza
                    sb.Append($"<path d=\"M20,-3 L20,43\" stroke=\"{m.Color}\" stroke-width=\"3.5\"/>");
                    break;
            }
        }
        sb.Append("</svg>");
        return sb.ToString();
    }
}
