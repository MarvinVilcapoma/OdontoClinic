namespace OdontoClinic.Api.Datos;

public static class Roles
{
    public const string Operador = "operador";
    public const string Docente = "docente";
    public const string Admin = "admin";

    public static readonly string[] Todos = [Operador, Docente, Admin];
}

public static class EstadosHistoria
{
    public const string Borrador = "borrador";
    public const string Completa = "completa";
}

public class Operador
{
    public Guid Id { get; set; }
    public string NombreCompleto { get; set; } = "";
    public string? Usuario { get; set; }
    public string? Correo { get; set; }
    public string Rol { get; set; } = Roles.Operador;
    public bool Activo { get; set; } = true;
    /// <summary>Contraseña cifrada con bcrypt (las de Supabase Auth se copian tal cual: también son bcrypt).</summary>
    public string? ClaveHash { get; set; }
    public DateTimeOffset CreadoEn { get; set; }

    public bool VeTodo => Rol is Roles.Docente or Roles.Admin;
    public bool EsAdmin => Rol == Roles.Admin;
}

public class Paciente
{
    public Guid Id { get; set; }
    public string? Apellidos { get; set; }
    public string? Nombres { get; set; }
    public DateOnly? FechaNacimiento { get; set; }
    public string? Sexo { get; set; }
    public string? Celular { get; set; }
    public string? Correo { get; set; }
    public string? Domicilio { get; set; }
    public string? Dni { get; set; }
    public DateTimeOffset CreadoEn { get; set; }
    public DateTimeOffset ActualizadoEn { get; set; }

    public List<HistoriaClinica> Historias { get; set; } = [];

    public string NombreMostrado =>
        string.Join(", ", new[] { Apellidos, Nombres }.Where(s => !string.IsNullOrWhiteSpace(s))) is { Length: > 0 } n
            ? n
            : "Paciente sin nombre";
}

public class HistoriaClinica
{
    public Guid Id { get; set; }
    public long Numero { get; set; }
    public string Formato { get; set; } = "adulto";
    public string Tipo { get; set; } = "integral";
    public DateOnly FechaRegistro { get; set; }
    public TimeOnly? HoraRegistro { get; set; }
    public Guid PacienteId { get; set; }
    public Paciente Paciente { get; set; } = null!;
    public Guid OperadorId { get; set; }
    public Operador Operador { get; set; } = null!;
    public string? OperadorNombre { get; set; }
    public string Estado { get; set; } = EstadosHistoria.Borrador;
    public string? SeccionActual { get; set; }
    public short Avance { get; set; }
    /// <summary>Respuestas del formato en JSON (columna jsonb).</summary>
    public string Datos { get; set; } = "{}";
    public DateTimeOffset CreadoEn { get; set; }
    public DateTimeOffset ActualizadoEn { get; set; }
    public DateTimeOffset? FinalizadaEn { get; set; }

    public List<Firma> Firmas { get; set; } = [];
    public List<Documento> Documentos { get; set; } = [];

    public string NumeroMostrado => Numero.ToString("D6");
}

/// <summary>Firma dibujada en pantalla; la imagen PNG está en la tabla archivos.</summary>
public class Firma
{
    public Guid HistoriaId { get; set; }
    public string Firmante { get; set; } = "";
    public string Ruta { get; set; } = "";
    public string? Nombre { get; set; }
    public Guid? FirmadoPor { get; set; }
    public DateTimeOffset FirmadoEn { get; set; }
}

/// <summary>Versión archivada del PDF de una historia (tabla archivos).</summary>
public class Documento
{
    public Guid Id { get; set; }
    public Guid HistoriaId { get; set; }
    public int Version { get; set; }
    public string Ruta { get; set; } = "";
    public int TamanoBytes { get; set; }
    public Guid? GeneradoPor { get; set; }
    public DateTimeOffset GeneradoEn { get; set; }
}

/// <summary>Capa de anotaciones dibujadas sobre el PDF (JSON de Fabric.js por página).</summary>
/// <summary>Datos del centro (una sola fila): nombre y logo que se imprime en el PDF.</summary>
public class Centro
{
    public short Id { get; set; } = 1;
    public string Nombre { get; set; } = "Centro odontológico";
    /// <summary>"original" (logo del formato), "otro" (logo subido) o "ninguno".</summary>
    public string Logo { get; set; } = "original";
    public string? LogoRuta { get; set; }
    public string? LogoTipo { get; set; }
    public DateTimeOffset ActualizadoEn { get; set; }
}

/// <summary>Sesión iniciada: guarda el hash del refresh token (nunca el token en sí).</summary>
public class Sesion
{
    public Guid Id { get; set; }
    public Guid OperadorId { get; set; }
    public string TokenHash { get; set; } = "";
    public DateTimeOffset CreadaEn { get; set; }
    public DateTimeOffset ExpiraEn { get; set; }
    public DateTimeOffset? RevocadaEn { get; set; }
}

/// <summary>Archivo guardado en la base (firmas PNG, logo y PDF archivados). Reemplaza a Supabase Storage.</summary>
public class Archivo
{
    public string Ruta { get; set; } = "";
    public string Tipo { get; set; } = "application/octet-stream";
    public byte[] Contenido { get; set; } = [];
    public int Tamano { get; set; }
    public DateTimeOffset CreadoEn { get; set; }
}

public class AnotacionPdf
{
    public Guid HistoriaId { get; set; }
    public string Datos { get; set; } = "{}";
    public Guid? ActualizadoPor { get; set; }
    public DateTimeOffset ActualizadoEn { get; set; }
}
