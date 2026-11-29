using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using OdontoClinic.Api.Datos;

namespace OdontoClinic.Api.Auth;

public class AuthOpciones
{
    public const string Seccion = "Auth";
    public const string Emisor = "odontoclinic";

    /// <summary>Clave para firmar los tokens (mínimo 32 caracteres, aleatoria). Solo en el servidor.</summary>
    public string ClaveJwt { get; set; } = "";

    /// <summary>Duración del token de acceso. El frontend lo renueva solo con el refresh token.</summary>
    public int MinutosAcceso { get; set; } = 60;

    /// <summary>Días sin uso tras los que la sesión vence y hay que volver a ingresar.</summary>
    public int DiasSesion { get; set; } = 30;

    /// <summary>Permite que cualquiera cree su cuenta de operador desde la pantalla de ingreso.</summary>
    public bool RegistroAbierto { get; set; } = true;

    /// <summary>Dominio para los correos internos de usuarios creados sin correo.</summary>
    public string DominioCorreoInterno { get; set; } = "usuarios.odontoclinic.local";
}

/// <summary>Sesión devuelta al frontend (mismos nombres que usaba Supabase Auth).</summary>
public record SesionDto(
    [property: System.Text.Json.Serialization.JsonPropertyName("access_token")] string AccessToken,
    [property: System.Text.Json.Serialization.JsonPropertyName("token_type")] string TokenType,
    [property: System.Text.Json.Serialization.JsonPropertyName("expires_in")] int ExpiresIn,
    [property: System.Text.Json.Serialization.JsonPropertyName("expires_at")] long ExpiresAt,
    [property: System.Text.Json.Serialization.JsonPropertyName("refresh_token")] string RefreshToken,
    [property: System.Text.Json.Serialization.JsonPropertyName("user")] UsuarioSesion User);

public record UsuarioSesion(
    [property: System.Text.Json.Serialization.JsonPropertyName("id")] Guid Id,
    [property: System.Text.Json.Serialization.JsonPropertyName("email")] string Email);

public static class AutenticacionExtensiones
{
    /// <summary>Valida los tokens que emite la propia API (HS256).</summary>
    public static IServiceCollection AddAutenticacion(this IServiceCollection services, IConfiguration config)
    {
        var seccion = config.GetSection(AuthOpciones.Seccion);
        services.Configure<AuthOpciones>(seccion);
        var o = seccion.Get<AuthOpciones>() ?? new();
        if (Encoding.UTF8.GetByteCount(o.ClaveJwt) < 32)
            throw new InvalidOperationException("Falta Auth:ClaveJwt (mínimo 32 caracteres aleatorios, ver README).");

        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
            .AddJwtBearer(j =>
            {
                j.MapInboundClaims = false;
                j.TokenValidationParameters = new TokenValidationParameters
                {
                    ValidIssuer = AuthOpciones.Emisor,
                    ValidAudience = AuthOpciones.Emisor,
                    IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(o.ClaveJwt)),
                    ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
                    NameClaimType = "email",
                    ClockSkew = TimeSpan.FromSeconds(30),
                };
            });

        services.AddAuthorization();
        services.AddScoped<OperadorActual>();
        services.AddScoped<Cuentas>();
        services.AddScoped<Almacen>();
        return services;
    }
}

/// <summary>El usuario está desactivado: la API responde 403.</summary>
public class UsuarioInactivoException() : Exception("Tu usuario está desactivado. Consulta con el administrador.");

/// <summary>El operador autenticado de la petición.</summary>
public class OperadorActual(IHttpContextAccessor http, OdontoDbContext db)
{
    private Operador? _cache;

    public async Task<Operador> ObtenerAsync(CancellationToken ct = default)
    {
        if (_cache is not null) return _cache;

        var usuario = http.HttpContext?.User ?? throw new UnauthorizedAccessException();
        if (!Guid.TryParse(usuario.FindFirstValue("sub"), out var id))
            throw new UnauthorizedAccessException();

        var op = await db.Operadores.FirstOrDefaultAsync(o => o.Id == id, ct) ?? throw new UnauthorizedAccessException();
        if (!op.Activo) throw new UsuarioInactivoException();
        return _cache = op;
    }
}

/// <summary>
/// Cuentas y sesiones: contraseñas con bcrypt, token de acceso JWT corto y refresh token largo
/// (en la base solo se guarda su hash SHA-256, así que una copia de la base no sirve para entrar).
/// </summary>
public class Cuentas(OdontoDbContext db, IOptions<AuthOpciones> opciones)
{
    private const int CostoBcrypt = 11;
    private readonly AuthOpciones _o = opciones.Value;

    /// <summary>Hash bcrypt "de relleno" para comparar aunque el usuario no exista (mismo tiempo de respuesta).</summary>
    private static readonly string HashFicticio = BCrypt.Net.BCrypt.HashPassword("no-existe", CostoBcrypt);

    public static string CifrarClave(string clave) => BCrypt.Net.BCrypt.HashPassword(clave, CostoBcrypt);

    /// <summary>Compara la contraseña con el hash (admite los $2a$ que exporta Supabase Auth).</summary>
    public static bool ClaveCorrecta(string clave, string? hash)
    {
        try
        {
            return BCrypt.Net.BCrypt.Verify(clave, string.IsNullOrEmpty(hash) ? HashFicticio : hash) && !string.IsNullOrEmpty(hash);
        }
        catch (BCrypt.Net.SaltParseException)
        {
            return false;
        }
    }

    private static string Sha256(string texto) => Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(texto)));

    /// <summary>Crea una sesión nueva para el operador.</summary>
    public async Task<SesionDto> Emitir(Operador op, CancellationToken ct)
    {
        var refresh = Base64UrlEncoder.Encode(RandomNumberGenerator.GetBytes(48));
        var ahora = DateTimeOffset.UtcNow;
        db.Sesiones.Add(new Sesion
        {
            Id = Guid.NewGuid(),
            OperadorId = op.Id,
            TokenHash = Sha256(refresh),
            CreadaEn = ahora,
            ExpiraEn = ahora.AddDays(_o.DiasSesion),
        });
        await db.SaveChangesAsync(ct);
        return Acceso(op, refresh);
    }

    /// <summary>Renueva el token de acceso. La sesión se extiende mientras se use (vence tras DiasSesion sin uso).</summary>
    public async Task<SesionDto?> Refrescar(string refresh, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(refresh)) return null;
        var hash = Sha256(refresh);
        var ahora = DateTimeOffset.UtcNow;
        var s = await db.Sesiones.FirstOrDefaultAsync(x => x.TokenHash == hash, ct);
        if (s is null || s.RevocadaEn is not null || s.ExpiraEn <= ahora) return null;
        var op = await db.Operadores.FirstOrDefaultAsync(o => o.Id == s.OperadorId, ct);
        if (op is null || !op.Activo) return null;

        s.ExpiraEn = ahora.AddDays(_o.DiasSesion);
        await db.SaveChangesAsync(ct);
        return Acceso(op, refresh);
    }

    public async Task Revocar(string refresh, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(refresh)) return;
        var hash = Sha256(refresh);
        await db.Sesiones.Where(x => x.TokenHash == hash && x.RevocadaEn == null)
            .ExecuteUpdateAsync(u => u.SetProperty(x => x.RevocadaEn, DateTimeOffset.UtcNow), ct);
    }

    /// <summary>Cierra todas las sesiones de un usuario (al cambiar su contraseña o desactivarlo).</summary>
    public async Task RevocarTodas(Guid operadorId, CancellationToken ct) =>
        await db.Sesiones.Where(x => x.OperadorId == operadorId && x.RevocadaEn == null)
            .ExecuteUpdateAsync(u => u.SetProperty(x => x.RevocadaEn, DateTimeOffset.UtcNow), ct);

    private SesionDto Acceso(Operador op, string refresh)
    {
        var expira = DateTimeOffset.UtcNow.AddMinutes(_o.MinutosAcceso);
        var token = new JsonWebTokenHandler().CreateToken(new SecurityTokenDescriptor
        {
            Issuer = AuthOpciones.Emisor,
            Audience = AuthOpciones.Emisor,
            Claims = new Dictionary<string, object>
            {
                ["sub"] = op.Id.ToString(),
                ["email"] = op.Correo ?? "",
                ["rol"] = op.Rol,
            },
            NotBefore = DateTime.UtcNow.AddSeconds(-5),
            Expires = expira.UtcDateTime,
            SigningCredentials = new SigningCredentials(
                new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_o.ClaveJwt)), SecurityAlgorithms.HmacSha256),
        });
        return new SesionDto(
            token, "bearer", _o.MinutosAcceso * 60, expira.ToUnixTimeSeconds(),
            refresh, new UsuarioSesion(op.Id, op.Correo ?? ""));
    }
}
