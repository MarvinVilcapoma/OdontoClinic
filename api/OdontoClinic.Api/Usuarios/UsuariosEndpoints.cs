using System.Net;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using OdontoClinic.Api.Auth;
using OdontoClinic.Api.Datos;

namespace OdontoClinic.Api.Usuarios;

public record OperadorDto(Guid Id, string NombreCompleto, string? Usuario, string? Correo, string Rol);
public record UsuarioDto(Guid Id, string NombreCompleto, string? Usuario, string? Correo, string Rol, bool Activo, DateTimeOffset CreadoEn, int Historias);

public record IngresarReq(string Usuario, string Clave);
public record RegistroReq(string Nombre, string Usuario, string? Correo, string Clave);
public record CrearUsuarioReq(string Nombre, string Usuario, string? Correo, string Clave, string Rol);
public record EditarUsuarioReq(string Nombre, string Rol, bool Activo);
public record ClaveReq(string Clave);
public record CambiarClaveReq(string Actual, string Nueva);
public record EditarPerfilReq(string Nombre);

public static partial class UsuariosEndpoints
{
    public const string PoliticaAuth = "auth";
    private const int ClaveMinima = 8;

    [GeneratedRegex("^[a-z0-9._-]{3,30}$")]
    private static partial Regex FormatoUsuario();

    public static void MapUsuarios(this IEndpointRouteBuilder app, RouteGroupBuilder api)
    {
        // ───────────── Acceso (sin sesión) ─────────────
        var auth = app.MapGroup("/api/auth").WithTags("Acceso").AllowAnonymous().RequireRateLimiting(PoliticaAuth);
        auth.MapGet("/config", (IOptions<SupabaseOpciones> o) => new { registroAbierto = o.Value.RegistroAbierto });
        auth.MapPost("/ingresar", Ingresar);
        auth.MapPost("/registro", Registrar);

        // ───────────── Mi cuenta ─────────────
        api.MapGet("/me", async (OperadorActual actual, CancellationToken ct) => Dto(await actual.ObtenerAsync(ct))).WithTags("Mi cuenta");
        api.MapPut("/me", EditarPerfil).WithTags("Mi cuenta");
        api.MapPost("/me/clave", CambiarClave).WithTags("Mi cuenta").RequireRateLimiting(PoliticaAuth);

        // ───────────── Administración ─────────────
        var u = api.MapGroup("/usuarios").WithTags("Usuarios");
        u.MapGet("/", Listar);
        u.MapPost("/", Crear);
        u.MapPut("/{id:guid}", Editar);
        u.MapPost("/{id:guid}/clave", RestablecerClave);
    }

    private static OperadorDto Dto(Operador o) => new(o.Id, o.NombreCompleto, o.Usuario, o.Correo, o.Rol);

    private static IResult Invalido(string campo, string mensaje) =>
        Results.ValidationProblem(new Dictionary<string, string[]> { [campo] = [mensaje] }, detail: mensaje);

    private static string Normalizar(string? usuario) => (usuario ?? "").Trim().ToLowerInvariant();

    /// <summary>Valida los datos de una cuenta nueva. Devuelve el error o null.</summary>
    private static async Task<IResult?> ValidarNuevo(OdontoDbContext db, string nombre, string usuario, string? correo, string clave, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(nombre)) return Invalido("nombre", "Escribe el nombre completo.");
        if (!FormatoUsuario().IsMatch(usuario))
            return Invalido("usuario", "El usuario debe tener de 3 a 30 caracteres: letras minúsculas, números, punto, guion o guion bajo.");
        if (!string.IsNullOrWhiteSpace(correo) && !correo.Contains('@')) return Invalido("correo", "El correo no es válido.");
        if ((clave ?? "").Length < ClaveMinima) return Invalido("clave", $"La contraseña debe tener al menos {ClaveMinima} caracteres.");
        if (await db.Operadores.AnyAsync(o => o.Usuario == usuario, ct)) return Invalido("usuario", "Ese usuario ya existe.");
        if (!string.IsNullOrWhiteSpace(correo) && await db.Operadores.AnyAsync(o => o.Correo == correo.Trim().ToLower(), ct))
            return Invalido("correo", "Ese correo ya tiene una cuenta.");
        return null;
    }

    private static string CorreoDe(string usuario, string? correo, SupabaseOpciones o) =>
        string.IsNullOrWhiteSpace(correo) ? $"{usuario}@{o.DominioCorreoInterno}" : correo.Trim().ToLowerInvariant();

    private static async Task<IResult> Ingresar(IngresarReq req, OdontoDbContext db, SupabaseCliente supabase, CancellationToken ct)
    {
        var usuario = Normalizar(req.Usuario);
        var incorrecto = Results.Problem("Usuario o contraseña incorrectos.", statusCode: 401);
        if (usuario.Length == 0 || string.IsNullOrEmpty(req.Clave)) return incorrecto;

        // Se acepta el nombre de usuario o el correo.
        var op = usuario.Contains('@')
            ? await db.Operadores.AsNoTracking().FirstOrDefaultAsync(o => o.Correo == usuario, ct)
            : await db.Operadores.AsNoTracking().FirstOrDefaultAsync(o => o.Usuario == usuario, ct);
        var correo = op?.Correo ?? (usuario.Contains('@') ? usuario : null);
        if (correo is null) return incorrecto;
        if (op is { Activo: false }) return Results.Problem("Tu usuario está desactivado. Consulta con el administrador.", statusCode: 403);

        try
        {
            return Results.Ok(await supabase.IniciarSesion(correo, req.Clave, ct));
        }
        catch (SupabaseException e) when (e.Estado is HttpStatusCode.BadRequest or HttpStatusCode.Unauthorized)
        {
            return e.Message.Contains("not confirmed", StringComparison.OrdinalIgnoreCase)
                ? Results.Problem("Confirma tu correo antes de ingresar.", statusCode: 401)
                : incorrecto;
        }
    }

    private static async Task<IResult> Registrar(RegistroReq req, OdontoDbContext db, SupabaseCliente supabase, IOptions<SupabaseOpciones> opciones, CancellationToken ct)
    {
        var o = opciones.Value;
        if (!o.RegistroAbierto) return Results.Problem("El registro está cerrado. Pide una cuenta al administrador.", statusCode: 403);

        var usuario = Normalizar(req.Usuario);
        if (await ValidarNuevo(db, req.Nombre, usuario, req.Correo, req.Clave, ct) is { } error) return error;

        var correo = CorreoDe(usuario, req.Correo, o);
        try
        {
            await supabase.CrearUsuario(correo, req.Clave, req.Nombre.Trim(), usuario, Roles.Operador, ct);
            return Results.Ok(await supabase.IniciarSesion(correo, req.Clave, ct));
        }
        catch (SupabaseException e) when (e.Estado is HttpStatusCode.UnprocessableEntity or HttpStatusCode.BadRequest)
        {
            return Invalido("correo", e.Message.Contains("already", StringComparison.OrdinalIgnoreCase)
                ? "Ese correo ya tiene una cuenta." : e.Message);
        }
    }

    private static async Task<IResult> EditarPerfil(EditarPerfilReq req, OperadorActual actual, OdontoDbContext db, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.Nombre)) return Invalido("nombre", "Escribe el nombre completo.");
        var op = await actual.ObtenerAsync(ct);
        op.NombreCompleto = req.Nombre.Trim();
        await db.SaveChangesAsync(ct);
        return Results.Ok(Dto(op));
    }

    private static async Task<IResult> CambiarClave(CambiarClaveReq req, OperadorActual actual, SupabaseCliente supabase, CancellationToken ct)
    {
        if ((req.Nueva ?? "").Length < ClaveMinima) return Invalido("nueva", $"La contraseña nueva debe tener al menos {ClaveMinima} caracteres.");
        var op = await actual.ObtenerAsync(ct);
        try
        {
            await supabase.IniciarSesion(op.Correo ?? "", req.Actual ?? "", ct);
        }
        catch (SupabaseException)
        {
            return Invalido("actual", "La contraseña actual no es correcta.");
        }
        await supabase.ActualizarUsuario(op.Id, clave: req.Nueva, ct: ct);
        return Results.NoContent();
    }

    private static async Task<Operador?> Admin(OperadorActual actual, CancellationToken ct)
    {
        var op = await actual.ObtenerAsync(ct);
        return op.EsAdmin ? op : null;
    }

    private static readonly IResult SoloAdmin = Results.Problem("Solo un administrador puede gestionar usuarios.", statusCode: 403);

    private static async Task<IResult> Listar(OperadorActual actual, OdontoDbContext db, CancellationToken ct)
    {
        if (await Admin(actual, ct) is null) return SoloAdmin;
        var lista = await db.Operadores.AsNoTracking()
            .OrderBy(o => o.NombreCompleto)
            .Select(o => new UsuarioDto(o.Id, o.NombreCompleto, o.Usuario, o.Correo, o.Rol, o.Activo, o.CreadoEn,
                db.Historias.Count(h => h.OperadorId == o.Id)))
            .ToListAsync(ct);
        return Results.Ok(lista);
    }

    private static async Task<IResult> Crear(CrearUsuarioReq req, OperadorActual actual, OdontoDbContext db, SupabaseCliente supabase,
        IOptions<SupabaseOpciones> opciones, CancellationToken ct)
    {
        if (await Admin(actual, ct) is null) return SoloAdmin;
        var usuario = Normalizar(req.Usuario);
        if (!Roles.Todos.Contains(req.Rol)) return Invalido("rol", "Rol inválido.");
        if (await ValidarNuevo(db, req.Nombre, usuario, req.Correo, req.Clave, ct) is { } error) return error;

        try
        {
            var id = await supabase.CrearUsuario(CorreoDe(usuario, req.Correo, opciones.Value), req.Clave, req.Nombre.Trim(), usuario, req.Rol, ct);
            var op = await db.Operadores.AsNoTracking().FirstOrDefaultAsync(o => o.Id == id, ct);
            return op is null
                ? Results.Problem("El usuario se creó en Supabase pero no su perfil. ¿Se ejecutaron las migraciones?", statusCode: 500)
                : Results.Created($"/api/usuarios/{id}", new UsuarioDto(op.Id, op.NombreCompleto, op.Usuario, op.Correo, op.Rol, op.Activo, op.CreadoEn, 0));
        }
        catch (SupabaseException e) when (e.Estado is HttpStatusCode.UnprocessableEntity or HttpStatusCode.BadRequest)
        {
            return Invalido("correo", e.Message);
        }
    }

    private static async Task<IResult> Editar(Guid id, EditarUsuarioReq req, OperadorActual actual, OdontoDbContext db, SupabaseCliente supabase, CancellationToken ct)
    {
        var admin = await Admin(actual, ct);
        if (admin is null) return SoloAdmin;
        if (!Roles.Todos.Contains(req.Rol)) return Invalido("rol", "Rol inválido.");
        if (string.IsNullOrWhiteSpace(req.Nombre)) return Invalido("nombre", "Escribe el nombre completo.");
        if (id == admin.Id && (!req.Activo || req.Rol != Roles.Admin))
            return Invalido("rol", "No puedes quitarte el rol de administrador ni desactivarte a ti mismo.");

        var op = await db.Operadores.FirstOrDefaultAsync(o => o.Id == id, ct);
        if (op is null) return Results.NotFound();

        if (op.Activo != req.Activo) await supabase.ActualizarUsuario(id, bloqueado: !req.Activo, ct: ct);
        op.NombreCompleto = req.Nombre.Trim();
        op.Rol = req.Rol;
        op.Activo = req.Activo;
        await db.SaveChangesAsync(ct);
        return Results.Ok(new UsuarioDto(op.Id, op.NombreCompleto, op.Usuario, op.Correo, op.Rol, op.Activo, op.CreadoEn,
            await db.Historias.CountAsync(h => h.OperadorId == id, ct)));
    }

    private static async Task<IResult> RestablecerClave(Guid id, ClaveReq req, OperadorActual actual, OdontoDbContext db, SupabaseCliente supabase, CancellationToken ct)
    {
        if (await Admin(actual, ct) is null) return SoloAdmin;
        if ((req.Clave ?? "").Length < ClaveMinima) return Invalido("clave", $"La contraseña debe tener al menos {ClaveMinima} caracteres.");
        if (!await db.Operadores.AnyAsync(o => o.Id == id, ct)) return Results.NotFound();
        await supabase.ActualizarUsuario(id, clave: req.Clave, ct: ct);
        return Results.NoContent();
    }
}
