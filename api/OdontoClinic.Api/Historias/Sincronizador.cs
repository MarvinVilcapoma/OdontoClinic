using System.Globalization;
using System.Text.Json.Nodes;
using OdontoClinic.Api.Datos;

namespace OdontoClinic.Api.Historias;

/// <summary>
/// Copia a columnas los campos de las secciones «apertura» y «filiacion»,
/// para poder buscar y listar sin leer el JSON completo.
/// </summary>
public static class Sincronizador
{
    public static void Aplicar(HistoriaClinica h, JsonObject datos)
    {
        if (datos["apertura"] is JsonObject ap)
        {
            if (Fecha(ap["fecha_registro"]) is { } f) h.FechaRegistro = f;
            h.HoraRegistro = Hora(ap["hora_registro"]);
            h.OperadorNombre = Texto(ap["operador"]);
            if (Texto(ap["tipo"]) is "integral" or "especifico") h.Tipo = Texto(ap["tipo"])!;
        }

        if (datos["filiacion"] is JsonObject fi)
        {
            var p = h.Paciente;
            p.Apellidos = Texto(fi["apellidos"]);
            p.Nombres = Texto(fi["nombres"]);
            p.FechaNacimiento = Fecha(fi["fecha_nacimiento"]);
            p.Sexo = Texto(fi["sexo"]) is "M" or "F" ? Texto(fi["sexo"]) : null;
            p.Celular = Texto(fi["celular"]);
            p.Correo = Texto(fi["correo"]);
            p.Domicilio = Texto(fi["domicilio"]);
            p.Dni = Texto(fi["dni"])?.Replace(" ", "").ToUpperInvariant();
        }
    }

    /// <summary>Filiación precargada desde la ficha de un paciente que ya existe.</summary>
    public static JsonObject FiliacionDe(Paciente p) => new()
    {
        ["apellidos"] = p.Apellidos,
        ["nombres"] = p.Nombres,
        ["dni"] = p.Dni,
        ["fecha_nacimiento"] = p.FechaNacimiento?.ToString("yyyy-MM-dd"),
        ["sexo"] = p.Sexo,
        ["celular"] = p.Celular,
        ["correo"] = p.Correo,
        ["domicilio"] = p.Domicilio,
    };

    public static string? Texto(JsonNode? n) =>
        n is JsonValue v && v.TryGetValue<string>(out var s) && !string.IsNullOrWhiteSpace(s) ? s.Trim() : null;

    public static DateOnly? Fecha(JsonNode? n) =>
        DateOnly.TryParseExact(Texto(n), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d) ? d : null;

    public static TimeOnly? Hora(JsonNode? n) =>
        TimeOnly.TryParse(Texto(n), CultureInfo.InvariantCulture, out var t) ? t : null;
}
