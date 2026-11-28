using System.Text.Json;
using System.Text.Json.Serialization;

namespace OdontoClinic.Api.Formatos;

/// <summary>Definición de un formato oficial de historia clínica (Formatos/*.json).</summary>
public record Formato
{
    public required string Id { get; init; }
    public required string Nombre { get; init; }
    public required string TituloPdf { get; init; }
    public string Detalle { get; init; } = "";
    public required string Codigo { get; init; }
    public int Paginas { get; init; }
    public List<Seccion> Secciones { get; init; } = [];

    public Seccion? Seccion(string id) => Secciones.FirstOrDefault(s => s.Id == id);
}

public record Seccion
{
    public required string Id { get; init; }
    public required string Titulo { get; init; }
    public string? TituloRevision { get; init; }
    public string? Grupo { get; init; }
    /// <summary>"campos" (por defecto), "odontograma" o "firmas".</summary>
    public string Tipo { get; init; } = "campos";
    public int Pagina { get; init; } = 1;
    /// <summary>Odontograma opcional (de evolución): no hace falta revisarlo para finalizar.</summary>
    public bool Opcional { get; init; }
    /// <summary>El odontograma pide su propia fecha (el de evolución).</summary>
    public bool ConFecha { get; init; }
    /// <summary>Se pueden registrar varios (odontogramas de evolución); cada uno va en su propia copia de la hoja.</summary>
    public bool Multiple { get; init; }
    public List<string> Denticion { get; init; } = [];
    public List<Hallazgo> Hallazgos { get; init; } = [];
    public List<Firmante> Firmantes { get; init; } = [];
    public List<Campo> Campos { get; init; } = [];

    [JsonIgnore] public bool EsOdontograma => Tipo == "odontograma";
    [JsonIgnore] public bool EsFirmas => Tipo == "firmas";
}

/// <summary>Quién firma. <c>Quien</c>: "cualquiera" o "docente" (solo docente/admin).</summary>
public record Firmante(string Id, string Label, string? Detalle = null, bool Requerido = false, string Quien = "cualquiera")
{
    [JsonIgnore] public bool SoloDocente => Quien == "docente";
}

public record Campo
{
    public required string Id { get; init; }
    public required string Label { get; init; }
    /// <summary>texto | area | fecha | hora | numero | tel | correo | opcion | multiple | tabla | edad | titulo</summary>
    public required string Tipo { get; init; }
    public bool Requerido { get; init; }
    public string? Ancho { get; init; }
    public string? Placeholder { get; init; }
    public string? Desde { get; init; }
    public string? FilaNombre { get; init; }
    /// <summary>Tablas con filas fijas (rótulo de cada fila, como en el papel).</summary>
    public List<string> Filas { get; init; } = [];
    /// <summary>Tablas libres: cuántas filas caben en el PDF oficial.</summary>
    public int? MaxFilas { get; init; }
    public List<Opcion> Opciones { get; init; } = [];
    public List<Columna> Columnas { get; init; } = [];
}

public record Opcion(string Id, string Texto, string? Pdf = null)
{
    public string TextoPdf => Pdf ?? Texto;
}

public record Columna(string Id, string Label, string Tipo, bool Requerido = false, int Ancho = 1);

/// <summary>
/// Hallazgo del odontograma. <c>Aplica</c>: "cara" (se pinta en una o más caras) o "pieza" (todo el diente).
/// <c>Dibujo</c> opcional para hallazgos de pieza: "x", "circulo" o "raiz".
/// </summary>
public record Hallazgo(string Id, string Nombre, string Codigo, string Color, string Aplica = "pieza", string? Dibujo = null)
{
    [JsonIgnore] public bool PorCara => Aplica == "cara";
}

/// <summary>Carga los formatos al iniciar la API.</summary>
public class CatalogoFormatos
{
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private readonly Dictionary<string, Formato> _formatos;
    private readonly Dictionary<string, (MapaPdf Mapa, string Plantilla)> _plantillas = [];

    public CatalogoFormatos(IWebHostEnvironment env)
    {
        var carpeta = Path.Combine(AppContext.BaseDirectory, "Formatos");
        if (!Directory.Exists(carpeta)) carpeta = Path.Combine(env.ContentRootPath, "Formatos");

        _formatos = Directory.GetFiles(carpeta, "*.json")
            .Select(f => JsonSerializer.Deserialize<Formato>(File.ReadAllText(f), Json)
                         ?? throw new InvalidOperationException($"Formato inválido: {f}"))
            .ToDictionary(f => f.Id);

        // PDF oficial y mapa de posiciones (Plantillas/<id>.pdf y <id>.mapa.json), si existen.
        foreach (var id in _formatos.Keys)
        {
            var pdf = Path.Combine(carpeta, "Plantillas", id + ".pdf");
            var mapa = Path.Combine(carpeta, "Plantillas", id + ".mapa.json");
            if (File.Exists(pdf) && File.Exists(mapa))
                _plantillas[id] = (JsonSerializer.Deserialize<MapaPdf>(File.ReadAllText(mapa), Json)
                                   ?? throw new InvalidOperationException($"Mapa inválido: {mapa}"), pdf);
        }
    }

    /// <summary>Mapa y ruta del PDF oficial del formato, o null si no tiene plantilla.</summary>
    public (MapaPdf Mapa, string Plantilla)? Plantilla(string id) =>
        _plantillas.TryGetValue(id, out var p) ? p : null;

    public IReadOnlyCollection<Formato> Todos => _formatos.Values;

    public Formato? Obtener(string id) => _formatos.GetValueOrDefault(id);

    public Formato ObtenerORechazar(string id) =>
        Obtener(id) ?? throw new KeyNotFoundException($"No existe el formato «{id}».");
}
