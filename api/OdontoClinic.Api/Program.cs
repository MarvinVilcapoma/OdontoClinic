using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;
using OdontoClinic.Api.Auth;
using OdontoClinic.Api.Centro;
using OdontoClinic.Api.Datos;
using OdontoClinic.Api.Formatos;
using OdontoClinic.Api.Historias;
using OdontoClinic.Api.Pdf;
using OdontoClinic.Api.Usuarios;

QuestPDF.Settings.License = QuestPDF.Infrastructure.LicenseType.Community;

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.ConfigureKestrel(o => o.AddServerHeader = false); // no anunciar el servidor

// Producción sin registros: ni consola, ni archivo, ni Visor de eventos de Windows (datos clínicos).
if (!builder.Environment.IsDevelopment()) builder.Logging.ClearProviders();

var conexion = builder.Configuration.GetConnectionString("MySql");
if (string.IsNullOrWhiteSpace(conexion))
    throw new InvalidOperationException("Falta ConnectionStrings:MySql (ver README).");

// MySQL 8.4. Cada conexión trabaja en UTC (las fechas se guardan y leen en UTC).
builder.Services.AddDbContext<OdontoDbContext>(o => o
    .UseMySQL(conexion, m => m.EnableRetryOnFailure(3))
    .AddInterceptors(new ZonaHorariaUtc()));
builder.Services.AddSingleton<CatalogoFormatos>();
builder.Services.AddScoped<ServicioPdf>();
builder.Services.AddHttpContextAccessor();
builder.Services.AddAutenticacion(builder.Configuration);
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<ManejadorErrores>();
builder.Services.AddOpenApi();

// Detrás del proxy de Render/Railway/Fly: IP y protocolo reales (para HTTPS y el límite de intentos).
builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    o.KnownIPNetworks.Clear();
    o.KnownProxies.Clear();
});
builder.Services.AddHsts(o => { o.MaxAge = TimeSpan.FromDays(365); o.IncludeSubDomains = true; });

// Frena intentos repetidos de contraseña: 10 por minuto por IP.
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    o.AddPolicy(UsuariosEndpoints.PoliticaAuth, ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "desconocida",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1) }));
});

var origenes = builder.Configuration.GetSection("Cors:Origenes").Get<string[]>() ?? ["http://localhost:4200"];
// Admite también comodines de subdominio, por ejemplo "https://*.vercel.app".
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p
    .WithOrigins(origenes)
    .SetIsOriginAllowedToAllowWildcardSubdomains()
    .AllowAnyHeader()
    .AllowAnyMethod()
    .WithExposedHeaders("Content-Disposition")));

var app = builder.Build();

// Consola: dotnet OdontoClinic.Api.dll crear-admin <usuario> <contraseña> ["Nombre completo"]
// Crea el administrador o, si ya existe, le pone esa contraseña, lo activa y lo hace admin.
if (args.Length >= 3 && args[0] == "crear-admin")
{
    using var alcance = app.Services.CreateScope();
    var db = alcance.ServiceProvider.GetRequiredService<OdontoDbContext>();
    var (usuario, clave) = (args[1].Trim().ToLowerInvariant(), args[2]);
    if (clave.Length < 8) { Console.Error.WriteLine("La contraseña debe tener al menos 8 caracteres."); return 1; }
    var op = await db.Operadores.FirstOrDefaultAsync(o => o.Usuario == usuario);
    if (op is null)
    {
        op = new Operador
        {
            Id = Guid.NewGuid(),
            Usuario = usuario,
            Correo = $"{usuario}@{builder.Configuration["Auth:DominioCorreoInterno"] ?? "usuarios.odontoclinic.local"}",
            NombreCompleto = args.Length > 3 ? args[3] : usuario,
        };
        db.Operadores.Add(op);
    }
    op.Rol = Roles.Admin;
    op.Activo = true;
    op.ClaveHash = Cuentas.CifrarClave(clave);
    await db.SaveChangesAsync();
    Console.WriteLine($"Administrador listo: {usuario}");
    return 0;
}

app.UseForwardedHeaders();
if (!app.Environment.IsDevelopment())
{
    // Todo por HTTPS: el tráfico entre el navegador y la API va cifrado (TLS).
    app.UseHsts();
    app.Use(async (ctx, next) =>
    {
        var local = ctx.Request.Host.Host is "localhost" or "127.0.0.1";
        if (!ctx.Request.IsHttps && !local && ctx.Request.Path != "/salud")
        {
            ctx.Response.StatusCode = StatusCodes.Status400BadRequest;
            await ctx.Response.WriteAsync("Usa HTTPS.");
            return;
        }
        await next();
    });
}

// Cabeceras de seguridad: datos clínicos sin caché, sin incrustar en otras páginas ni adivinar tipos.
app.Use(async (ctx, next) =>
{
    var h = ctx.Response.Headers;
    h.CacheControl = "no-store";
    h.Pragma = "no-cache";
    h.XContentTypeOptions = "nosniff";
    h.XFrameOptions = "DENY";
    h["Referrer-Policy"] = "no-referrer";
    h.ContentSecurityPolicy = "default-src 'none'; frame-ancestors 'none'";
    await next();
});

app.UseExceptionHandler();
app.UseStatusCodePages();
if (app.Environment.IsDevelopment()) app.MapOpenApi();

app.UseCors();
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/salud", () => Results.Ok(new { estado = "ok" })).AllowAnonymous();

var api = app.MapGroup("/api").RequireAuthorization();
app.MapUsuarios(api);
api.MapOtros();
api.MapHistorias();
api.MapCentro();

app.Run();
return 0;

/// <summary>Convierte errores conocidos en respuestas claras para el frontend.</summary>
internal sealed class ManejadorErrores(IProblemDetailsService problemas, ILogger<ManejadorErrores> log) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext ctx, Exception e, CancellationToken ct)
    {
        var (estado, mensaje) = e switch
        {
            UsuarioInactivoException => (StatusCodes.Status403Forbidden, e.Message),
            UnauthorizedAccessException => (StatusCodes.Status401Unauthorized, "Sesión no válida."),
            _ => (StatusCodes.Status500InternalServerError, "Ocurrió un error inesperado."),
        };
        if (estado >= 500) log.LogError(e, "Error no controlado");

        ctx.Response.StatusCode = estado;
        return await problemas.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = ctx,
            Exception = e,
            ProblemDetails = { Status = estado, Detail = mensaje, Title = mensaje },
        });
    }
}
