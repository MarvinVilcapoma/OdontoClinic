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

var conexion = builder.Configuration.GetConnectionString("Supabase");
if (string.IsNullOrWhiteSpace(conexion))
    throw new InvalidOperationException("Falta ConnectionStrings:Supabase (ver README).");

builder.Services.AddDbContext<OdontoDbContext>(o => o.UseNpgsql(conexion));
builder.Services.AddSingleton<CatalogoFormatos>();
builder.Services.AddScoped<ServicioPdf>();
builder.Services.AddHttpContextAccessor();
builder.Services.AddSupabaseAuth(builder.Configuration);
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

/// <summary>Convierte errores conocidos en respuestas claras para el frontend.</summary>
internal sealed class ManejadorErrores(IProblemDetailsService problemas, ILogger<ManejadorErrores> log) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext ctx, Exception e, CancellationToken ct)
    {
        var (estado, mensaje) = e switch
        {
            UsuarioInactivoException => (StatusCodes.Status403Forbidden, e.Message),
            UnauthorizedAccessException => (StatusCodes.Status401Unauthorized, "Sesión no válida."),
            SupabaseException s => (StatusCodes.Status502BadGateway, $"Supabase respondió: {s.Message}"),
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
