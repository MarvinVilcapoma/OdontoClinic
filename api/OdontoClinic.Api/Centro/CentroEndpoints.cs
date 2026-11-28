using Microsoft.EntityFrameworkCore;
using OdontoClinic.Api.Auth;
using OdontoClinic.Api.Datos;

namespace OdontoClinic.Api.Centro;

public record CentroDto(string Nombre, string Logo, bool TieneLogo, DateTimeOffset ActualizadoEn);
public record EditarCentroReq(string Nombre, string Logo);
public record LogoReq(string Imagen);

/// <summary>Nombre del centro y logo que se imprime en el PDF (en lugar del logo del formato oficial).</summary>
public static class CentroEndpoints
{
    private const int TamanoMaximo = 1024 * 1024;
    private static readonly string[] Modos = ["original", "otro", "ninguno"];

    public static void MapCentro(this RouteGroupBuilder api)
    {
        var g = api.MapGroup("/centro").WithTags("Centro");
        g.MapGet("/", async (OdontoDbContext db, CancellationToken ct) => Dto(await Obtener(db, ct)));
        g.MapPut("/", Editar);
        g.MapGet("/logo", async (OdontoDbContext db, SupabaseCliente supabase, CancellationToken ct) =>
        {
            var c = await Obtener(db, ct);
            var img = c.LogoRuta is null ? null : await supabase.Descargar(c.LogoRuta, ct);
            return img is null ? Results.NotFound() : Results.File(img, c.LogoTipo ?? "image/png");
        });
        g.MapPut("/logo", SubirLogo);
    }

    /// <summary>La fila del centro (si la migración aún no la creó, valores por defecto).</summary>
    public static async Task<Datos.Centro> Obtener(OdontoDbContext db, CancellationToken ct) =>
        await db.Centro.AsNoTracking().FirstOrDefaultAsync(ct) ?? new Datos.Centro();

    private static CentroDto Dto(Datos.Centro c) => new(c.Nombre, c.Logo, c.LogoRuta is not null, c.ActualizadoEn);

    private static IResult SoloAdmin => Results.Problem("Solo un administrador puede cambiar los datos del centro.", statusCode: 403);

    private static async Task<IResult> Editar(EditarCentroReq req, OperadorActual actual, OdontoDbContext db, CancellationToken ct)
    {
        if (!(await actual.ObtenerAsync(ct)).EsAdmin) return SoloAdmin;
        var nombre = (req.Nombre ?? "").Trim();
        if (nombre.Length is 0 or > 120) return Results.Problem("Escribe el nombre del centro (hasta 120 caracteres).", statusCode: 400);
        if (!Modos.Contains(req.Logo)) return Results.Problem("Logo no válido.", statusCode: 400);

        var c = await Fila(db, ct);
        if (req.Logo == "otro" && c.LogoRuta is null) return Results.Problem("Primero sube el logo.", statusCode: 400);
        c.Nombre = nombre;
        c.Logo = req.Logo;
        c.ActualizadoEn = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return Results.Ok(Dto(c));
    }

    /// <summary>Recibe el logo como data URL o base64 (PNG o JPG de hasta 1 MB) y lo deja en uso.</summary>
    private static async Task<IResult> SubirLogo(LogoReq req, OperadorActual actual, OdontoDbContext db, SupabaseCliente supabase, CancellationToken ct)
    {
        if (!(await actual.ObtenerAsync(ct)).EsAdmin) return SoloAdmin;
        byte[] img;
        try
        {
            var b64 = req.Imagen?.Contains(',') == true ? req.Imagen[(req.Imagen.IndexOf(',') + 1)..] : req.Imagen ?? "";
            img = Convert.FromBase64String(b64);
        }
        catch (FormatException)
        {
            return Results.Problem("La imagen no es válida.", statusCode: 400);
        }

        var (tipo, ext) = img switch
        {
            [0x89, 0x50, 0x4E, 0x47, ..] => ("image/png", "png"),
            [0xFF, 0xD8, 0xFF, ..] => ("image/jpeg", "jpg"),
            _ => (null, null),
        };
        if (tipo is null || img.Length > TamanoMaximo)
            return Results.Problem("El logo debe ser una imagen PNG o JPG de hasta 1 MB.", statusCode: 400);

        var c = await Fila(db, ct);
        var ruta = $"centro/logo-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}.{ext}";
        await supabase.Subir(ruta, img, tipo, ct);
        var anterior = c.LogoRuta;
        c.LogoRuta = ruta;
        c.LogoTipo = tipo;
        c.Logo = "otro";
        c.ActualizadoEn = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        if (anterior is not null) await supabase.Eliminar([anterior], ct);
        return Results.Ok(Dto(c));
    }

    private static async Task<Datos.Centro> Fila(OdontoDbContext db, CancellationToken ct)
    {
        var c = await db.Centro.FirstOrDefaultAsync(ct);
        if (c is null) db.Centro.Add(c = new Datos.Centro());
        return c;
    }
}
