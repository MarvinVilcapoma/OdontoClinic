namespace OdontoClinic.Api.Formatos;

/// <summary>
/// Dónde va cada dato sobre el PDF oficial (Formatos/Plantillas/&lt;id&gt;.mapa.json).
/// Lo genera herramientas/formatos/construir.mjs a partir del texto de la plantilla.
/// Coordenadas en puntos PDF, origen arriba a la izquierda; «y» de un texto es su línea base.
/// </summary>
public record MapaPdf
{
    public required string Plantilla { get; init; }
    /// <summary>Tamaño de cada hoja: [ancho, alto].</summary>
    public List<float[]> Paginas { get; init; } = [];
    /// <summary>Clave «seccion.campo».</summary>
    public Dictionary<string, PosCampo> Campos { get; init; } = [];
    /// <summary>Textos calculados: {hc}, {paciente}, {operador}, {edad}, {seccion.campo}…</summary>
    public List<TextoFijo> Textos { get; init; } = [];
    /// <summary>Firmante → recuadros [p, x, y, ancho, alto] donde va la imagen.</summary>
    public Dictionary<string, List<float[]>> Firmas { get; init; } = [];
    /// <summary>Odontograma inicial y de evolución: hoja, coronas y casillas de cada pieza.</summary>
    public List<OdontogramaOficial> Odontogramas { get; init; } = [];
    /// <summary>Recuadro del logo impreso en cada hoja [p, x, y, ancho, alto] (para cambiarlo u ocultarlo).</summary>
    public List<float[]> Logos { get; init; } = [];
}

public record PosCampo
{
    /// <summary>[p, x, y, ancho]: texto en una línea (o primera línea si hay varias).</summary>
    public float[]? En { get; init; }
    public float? T { get; init; }
    public int Lineas { get; init; } = 1;
    public float? Dy { get; init; }
    /// <summary>Sangría de la primera línea (la respuesta empieza junto a la etiqueta).</summary>
    public float? Sangria { get; init; }
    /// <summary>Fondo blanco detrás del texto (para escribir sobre puntos o un texto de ejemplo).</summary>
    public bool Tapar { get; init; }
    /// <summary>Fecha por partes: día, mes y año, cada una [p, x, y, ancho].</summary>
    public List<float[]>? Partes { get; init; }
    /// <summary>Opciones: id → recuadro [p, x, y, ancho, alto] que se encierra o marca con X.</summary>
    public Dictionary<string, float[]>? Opciones { get; init; }
    /// <summary>"circulo" (por defecto) o "x".</summary>
    public string? Marca { get; init; }
    /// <summary>Tablas: línea base de cada fila del PDF, [p, y].</summary>
    public List<float[]>? Filas { get; init; }
    /// <summary>Tablas: columna → [x, ancho, tapar(0/1)].</summary>
    public Dictionary<string, float[]>? Columnas { get; init; }
}

public record TextoFijo
{
    public required string Valor { get; init; }
    public required float[] En { get; init; }
    public float? T { get; init; }
    public bool Tapar { get; init; }
}

/// <summary>Coronas y casillas de cada pieza en la hoja del odontograma: [x, y, ancho, alto].</summary>
public record OdontogramaOficial
{
    public string Seccion { get; init; } = "odontograma";
    public int P { get; init; }
    public Dictionary<string, float[]> Dientes { get; init; } = [];
    public Dictionary<string, float[]> Casillas { get; init; } = [];
}
