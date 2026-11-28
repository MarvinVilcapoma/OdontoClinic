using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Microsoft.IdentityModel.Tokens;
using OdontoClinic.Api.Datos;

namespace OdontoClinic.Api.Auth;

public class SupabaseOpciones
{
    public const string Seccion = "Supabase";

    /// <summary>https://&lt;ref&gt;.supabase.co</summary>
    public string Url { get; set; } = "";

    /// <summary>
    /// Clave secreta del proyecto (sb_secret_… o la service_role antigua). Solo en el servidor:
    /// se usa para crear usuarios, iniciar sesión por nombre de usuario y guardar archivos.
    /// </summary>
    public string SecretKey { get; set; } = "";

    /// <summary>
    /// Solo para proyectos con el secreto JWT antiguo (HS256). Si se deja vacío,
    /// los tokens se validan con las claves públicas del proyecto (JWKS).
    /// </summary>
    public string? JwtSecret { get; set; }

    /// <summary>Permite que cualquiera cree su cuenta de operador desde la pantalla de ingreso.</summary>
    public bool RegistroAbierto { get; set; } = true;

    /// <summary>Dominio para los correos internos de usuarios creados sin correo.</summary>
    public string DominioCorreoInterno { get; set; } = "usuarios.odontoclinic.local";
}

public static class SupabaseAuthExtensiones
{
    /// <summary>Valida los access tokens que emite Supabase Auth.</summary>
    public static IServiceCollection AddSupabaseAuth(this IServiceCollection services, IConfiguration config)
    {
        var seccion = config.GetSection(SupabaseOpciones.Seccion);
        services.Configure<SupabaseOpciones>(seccion);
        var opciones = seccion.Get<SupabaseOpciones>() ?? new();
        if (string.IsNullOrWhiteSpace(opciones.Url))
            throw new InvalidOperationException("Falta configurar Supabase:Url (ver README).");

        var emisor = opciones.Url.TrimEnd('/') + "/auth/v1";

        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
            .AddJwtBearer(o =>
            {
                o.MapInboundClaims = false;
                o.TokenValidationParameters = new TokenValidationParameters
                {
                    ValidIssuer = emisor,
                    ValidAudience = "authenticated",
                    NameClaimType = "email",
                    ClockSkew = TimeSpan.FromSeconds(30),
                };

                if (!string.IsNullOrWhiteSpace(opciones.JwtSecret))
                {
                    o.TokenValidationParameters.IssuerSigningKey =
                        new SymmetricSecurityKey(Encoding.UTF8.GetBytes(opciones.JwtSecret));
                }
                else
                {
                    // Claves asimétricas: se descargan y se refrescan solas al rotarlas.
                    o.ConfigurationManager = new ConfigurationManager<OpenIdConnectConfiguration>(
                        emisor + "/.well-known/jwks.json",
                        new RecuperadorJwks(emisor),
                        new HttpDocumentRetriever { RequireHttps = true });
                }
            });

        services.AddAuthorization();
        services.AddScoped<OperadorActual>();
        services.AddHttpClient<SupabaseCliente>(c => c.Timeout = TimeSpan.FromSeconds(30));
        return services;
    }

    /// <summary>Supabase publica un JWKS, no un documento OpenID completo: lo adaptamos.</summary>
    private sealed class RecuperadorJwks(string emisor) : IConfigurationRetriever<OpenIdConnectConfiguration>
    {
        public async Task<OpenIdConnectConfiguration> GetConfigurationAsync(
            string address, IDocumentRetriever retriever, CancellationToken cancel)
        {
            var json = await retriever.GetDocumentAsync(address, cancel);
            var jwks = new JsonWebKeySet(json);
            var cfg = new OpenIdConnectConfiguration { Issuer = emisor, JsonWebKeySet = jwks };
            foreach (var clave in jwks.GetSigningKeys()) cfg.SigningKeys.Add(clave);
            return cfg;
        }
    }
}

/// <summary>El usuario está desactivado: la API responde 403.</summary>
public class UsuarioInactivoException() : Exception("Tu usuario está desactivado. Consulta con el administrador.");

/// <summary>El operador autenticado de la petición; crea su perfil si aún no existe.</summary>
public class OperadorActual(IHttpContextAccessor http, OdontoDbContext db)
{
    private Operador? _cache;

    public async Task<Operador> ObtenerAsync(CancellationToken ct = default)
    {
        if (_cache is not null) return _cache;

        var usuario = http.HttpContext?.User ?? throw new UnauthorizedAccessException();
        if (!Guid.TryParse(usuario.FindFirstValue("sub"), out var id))
            throw new UnauthorizedAccessException();

        var op = await db.Operadores.FirstOrDefaultAsync(o => o.Id == id, ct);
        if (op is null)
        {
            // Respaldo por si el trigger de auth.users no está instalado.
            var correo = usuario.FindFirstValue("email") ?? "";
            op = new Operador { Id = id, NombreCompleto = correo.Split('@')[0], Correo = correo };
            db.Operadores.Add(op);
            await db.SaveChangesAsync(ct);
        }
        if (!op.Activo) throw new UsuarioInactivoException();
        return _cache = op;
    }
}
