using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace OdontoClinic.Api.Formatos;

/// <param name="Obligatoria">Si es false (sección sin campos obligatorios), no impide finalizar aunque esté vacía.</param>
public record EstadoSeccion(string Id, string Nombre, bool Completa, string Nota, bool Obligatoria = true);

/// <summary>
/// Calcula qué secciones están completas y qué falta. La misma regla está en
/// frontend/src/app/core/progreso.ts para mostrar el avance mientras se escribe.
/// </summary>
public static partial class Progreso
{
    /// <param name="firmadas">Ids de los firmantes que ya firmaron (tabla firmas).</param>
    public static List<EstadoSeccion> Evaluar(Formato formato, JsonObject datos, ICollection<string> firmadas) =>
        formato.Secciones.Select(s => s.EsFirmas
            ? EvaluarFirmas(s, firmadas)
            : EvaluarSeccion(s, datos[s.Id] as JsonObject ?? [])).ToList();

    private static EstadoSeccion EvaluarFirmas(Seccion s, ICollection<string> firmadas)
    {
        var nombre = s.TituloRevision ?? s.Titulo;
        var faltan = s.Firmantes.Where(f => f.Requerido && !firmadas.Contains(f.Id)).Select(f => Minuscula(f.Label)).ToList();
        if (faltan.Count > 0) return new(s.Id, nombre, false, "Falta: " + string.Join(", ", faltan));
        var n = s.Firmantes.Count(f => firmadas.Contains(f.Id));
        return new(s.Id, nombre, true, n == 1 ? "1 firma registrada" : $"{n} firmas registradas");
    }

    public static short Avance(IReadOnlyList<EstadoSeccion> estados) =>
        estados.Count == 0 ? (short)0 : (short)Math.Round(100.0 * estados.Count(e => e.Completa) / estados.Count);

    private static EstadoSeccion EvaluarSeccion(Seccion s, JsonObject valores)
    {
        var nombre = s.TituloRevision ?? s.Titulo;

        if (s.EsOdontograma)
        {
            if (s.Multiple)
            {
                var evs = Odonto.Evoluciones(valores);
                var total = evs.Sum(e => Odonto.Piezas(e).Sum(p => p.Hallazgos.Count));
                return new(s.Id, nombre, evs.Count > 0,
                    evs.Count == 0 ? "Opcional, sin datos"
                    : $"{evs.Count} evolución{(evs.Count == 1 ? "" : "es")}, {total} hallazgo{(total == 1 ? "" : "s")}", false);
            }
            var piezas = Odonto.Piezas(valores);
            var n = piezas.Sum(p => p.Hallazgos.Count);
            var revisado = valores["revisado"]?.GetValueKind() == System.Text.Json.JsonValueKind.True;
            if (s.Opcional)
                return new(s.Id, nombre, n > 0 || revisado,
                    n > 0 ? $"{n} hallazgo{(n == 1 ? "" : "s")}" : revisado ? "Sin hallazgos" : "Opcional, sin datos", false);
            return new(s.Id, nombre, revisado,
                !revisado ? "Falta: revisar el odontograma"
                : n == 0 ? "Sin hallazgos"
                : $"{n} hallazgo{(n == 1 ? "" : "s")} en {piezas.Count(p => p.Hallazgos.Count > 0)} pieza{(piezas.Count(p => p.Hallazgos.Count > 0) == 1 ? "" : "s")}");
        }

        // Sin campos obligatorios: cuenta como completa cuando tiene algún dato, y no bloquea el cierre.
        if (!s.Campos.Any(c => c.Requerido))
        {
            var conDatos = ConDatos(valores);
            return new(s.Id, nombre, conDatos, conDatos ? "Con datos" : "Opcional, sin datos", false);
        }

        var faltas = new List<string>();
        foreach (var c in s.Campos.Where(c => c.Requerido))
        {
            var v = valores[c.Id];
            if (c.Tipo == "tabla")
            {
                var filas = (v as JsonArray)?.OfType<JsonObject>().Where(f => !FilaVacia(f)).ToList() ?? [];
                if (filas.Count == 0) { faltas.Add(Minuscula(c.Label)); continue; }
                foreach (var col in c.Columnas.Where(col => col.Requerido))
                {
                    var sinDato = filas.Count(f => !TieneValor(f[col.Id]));
                    if (sinDato > 0)
                        faltas.Add($"{Minuscula(col.Label)} en {sinDato} {c.FilaNombre ?? "fila"}{(sinDato > 1 ? "s" : "")}");
                }
            }
            else if (!TieneValor(v))
            {
                faltas.Add(Minuscula(c.Label));
            }
        }

        return faltas.Count == 0
            ? new(s.Id, nombre, true, "Completo")
            : new(s.Id, nombre, false, "Falta: " + string.Join(", ", faltas.Take(3)) + (faltas.Count > 3 ? $" y {faltas.Count - 3} más" : ""));
    }

    public static bool TieneValor(JsonNode? v) => v switch
    {
        null => false,
        JsonArray a => a.Count > 0,
        JsonValue val when val.TryGetValue<string>(out var s) => !string.IsNullOrWhiteSpace(s),
        JsonValue => true,
        _ => false,
    };

    public static bool ConDatos(JsonObject valores) => valores.Any(kv => kv.Value switch
    {
        JsonArray a => a.Any(x => x is JsonObject o ? !FilaVacia(o) : TieneValor(x)),
        var v => TieneValor(v),
    });

    public static bool FilaVacia(JsonObject fila) => fila.All(kv => !TieneValor(kv.Value));

    private static string Minuscula(string label)
    {
        label = Numeracion().Replace(label, "");
        return label.Length > 1 && char.IsLower(label[1]) ? char.ToLowerInvariant(label[0]) + label[1..] : label;
    }

    [GeneratedRegex(@"^\d+(\.\d+)*\.?\s+")]
    private static partial Regex Numeracion();
}
