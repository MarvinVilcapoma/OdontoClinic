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
public record RefrescarReq(string RefreshToken);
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
        auth.MapGet("/config", (IOptions<AuthOpciones> o) => new { registroAbierto = o.Value.RegistroAbierto });
        auth.MapPost("/ingresar", Ingresar);
        auth.MapPost("/registro", Registrar);
        // Renovar el token de acceso y cerrar sesión (el refresh token se envía en el cuerpo).
        var sesion = app.MapGroup("/api/auth").WithTags("Acceso").AllowAnonymous();
        sesion.MapPost("/refrescar", async (RefrescarReq req, Cuentas cuentas, CancellationToken ct) =>
            await cuentas.Refrescar(req.RefreshToken, ct) is { } s ? Results.Ok(s) : Results.Problem("La sesión venció. Ingresa de nuevo.", statusCode: 401));
        sesion.MapPost("/salir", async (RefrescarReq req, Cuentas cuentas, CancellationToken ct) =>
        {
            await cuentas.Revocar(req.RefreshToken, ct);
            return Results.NoContent();
        });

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

    private static string CorreoDe(string usuario, string? correo, AuthOpciones o) =>
        string.IsNullOrWhiteSpace(correo) ? $"{usuario}@{o.DominioCorreoInterno}" : correo.Trim().ToLowerInvariant();

    private static async Task<IResult> Ingresar(IngresarReq req, OdontoDbContext db, Cuentas cuentas, CancellationToken ct)
    {
        var usuario = Normalizar(req.Usuario);
        var incorrecto = Results.Problem("Usuario o contraseña incorrectos.", statusCode: 401);
        if (usuario.Length == 0 || string.IsNullOrEmpty(req.Clave)) return incorrecto;

        // Se acepta el nombre de usuario o el correo.
        var op = usuario.Contains('@')
            ? await db.Operadores.FirstOrDefaultAsync(o => o.Correo == usuario, ct)
            : await db.Operadores.FirstOrDefaultAsync(o => o.Usuario == usuario, ct);
        // Se compara siempre (aunque no exista) para no revelar qué usuarios existen por el tiempo de respuesta.
        if (!Cuentas.ClaveCorrecta(req.Clave, op?.ClaveHash) || op is null) return incorrecto;
        if (!op.Activo) return Results.Problem("Tu usuario está desactivado. Consulta con el administrador.", statusCode: 403);
        return Results.Ok(await cuentas.Emitir(op, ct));
    }

    private static async Task<IResult> Registrar(RegistroReq req, OdontoDbContext db, Cuentas cuentas, IOptions<AuthOpciones> opciones, CancellationToken ct)
    {
        var o = opciones.Value;
        if (!o.RegistroAbierto) return Results.Problem("El registro está cerrado. Pide una cuenta al administrador.", statusCode: 403);

        var usuario = Normalizar(req.Usuario);
        if (await ValidarNuevo(db, req.Nombre, usuario, req.Correo, req.Clave, ct) is { } error) return error;

        var op = Nuevo(req.Nombre, usuario, CorreoDe(usuario, req.Correo, o), req.Clave, Roles.Operador);
        db.Operadores.Add(op);
        await db.SaveChangesAsync(ct);
        return Results.Ok(await cuentas.Emitir(op, ct));
    }

    private static Operador Nuevo(string nombre, string usuario, string correo, string clave, string rol) => new()
    {
        Id = Guid.NewGuid(),
        NombreCompleto = nombre.Trim(),
        Usuario = usuario,
        Correo = correo,
        Rol = rol,
        Activo = true,
        ClaveHash = Cuentas.CifrarClave(clave),
    };

    private static async Task<IResult> EditarPerfil(EditarPerfilReq req, OperadorActual actual, OdontoDbContext db, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.Nombre)) return Invalido("nombre", "Escribe el nombre completo.");
        var op = await actual.ObtenerAsync(ct);
        op.NombreCompleto = req.Nombre.Trim();
        await db.SaveChangesAsync(ct);
        return Results.Ok(Dto(op));
    }

    private static async Task<IResult> CambiarClave(CambiarClaveReq req, OperadorActual actual, OdontoDbContext db, Cuentas cuentas, CancellationToken ct)
    {
        if ((req.Nueva ?? "").Length < ClaveMinima) return Invalido("nueva", $"La contraseña nueva debe tener al menos {ClaveMinima} caracteres.");
        var op = await actual.ObtenerAsync(ct);
        if (!Cuentas.ClaveCorrecta(req.Actual ?? "", op.ClaveHash)) return Invalido("actual", "La contraseña actual no es correcta.");
        op.ClaveHash = Cuentas.CifrarClave(req.Nueva!);
        await db.SaveChangesAsync(ct);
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

    private static async Task<IResult> Crear(CrearUsuarioReq req, OperadorActual actual, OdontoDbContext db,
        IOptions<AuthOpciones> opciones, CancellationToken ct)
    {
        if (await Admin(actual, ct) is null) return SoloAdmin;
        var usuario = Normalizar(req.Usuario);
        if (!Roles.Todos.Contains(req.Rol)) return Invalido("rol", "Rol inválido.");
        if (await ValidarNuevo(db, req.Nombre, usuario, req.Correo, req.Clave, ct) is { } error) return error;

        var op = Nuevo(req.Nombre, usuario, CorreoDe(usuario, req.Correo, opciones.Value), req.Clave, req.Rol);
        db.Operadores.Add(op);
        await db.SaveChangesAsync(ct);
        return Results.Created($"/api/usuarios/{op.Id}", new UsuarioDto(op.Id, op.NombreCompleto, op.Usuario, op.Correo, op.Rol, op.Activo, op.CreadoEn, 0));
    }

    private static async Task<IResult> Editar(Guid id, EditarUsuarioReq req, OperadorActual actual, OdontoDbContext db, Cuentas cuentas, CancellationToken ct)
    {
        var admin = await Admin(actual, ct);
        if (admin is null) return SoloAdmin;
        if (!Roles.Todos.Contains(req.Rol)) return Invalido("rol", "Rol inválido.");
        if (string.IsNullOrWhiteSpace(req.Nombre)) return Invalido("nombre", "Escribe el nombre completo.");
        if (id == admin.Id && (!req.Activo || req.Rol != Roles.Admin))
            return Invalido("rol", "No puedes quitarte el rol de administrador ni desactivarte a ti mismo.");

        var op = await db.Operadores.FirstOrDefaultAsync(o => o.Id == id, ct);
        if (op is null) return Results.NotFound();

        // Al desactivar, se cierran sus sesiones abiertas.
        if (op.Activo && !req.Activo) await cuentas.RevocarTodas(id, ct);
        op.NombreCompleto = req.Nombre.Trim();
        op.Rol = req.Rol;
        op.Activo = req.Activo;
        await db.SaveChangesAsync(ct);
        return Results.Ok(new UsuarioDto(op.Id, op.NombreCompleto, op.Usuario, op.Correo, op.Rol, op.Activo, op.CreadoEn,
            await db.Historias.CountAsync(h => h.OperadorId == id, ct)));
    }

    private static async Task<IResult> RestablecerClave(Guid id, ClaveReq req, OperadorActual actual, OdontoDbContext db, Cuentas cuentas, CancellationToken ct)
    {
        if (await Admin(actual, ct) is null) return SoloAdmin;
        if ((req.Clave ?? "").Length < ClaveMinima) return Invalido("clave", $"La contraseña debe tener al menos {ClaveMinima} caracteres.");
        var op = await db.Operadores.FirstOrDefaultAsync(o => o.Id == id, ct);
        if (op is null) return Results.NotFound();
        op.ClaveHash = Cuentas.CifrarClave(req.Clave!);
        await db.SaveChangesAsync(ct);
        // Con la contraseña restablecida, las sesiones anteriores de ese usuario dejan de valer.
        await cuentas.RevocarTodas(id, ct);
        return Results.NoContent();
    }
}
