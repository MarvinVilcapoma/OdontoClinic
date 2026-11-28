using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using OdontoClinic.Api.Auth;
using OdontoClinic.Api.Datos;

namespace OdontoClinic.Api.Historias;

public record AnotacionesDto(JsonObject Datos, DateTimeOffset? ActualizadoEn, string? ActualizadoPor);

/// <summary>
/// Anotaciones libres sobre el PDF (figuras, textos, cuadros de texto). Son una capa aparte:
/// no cambian las respuestas de la historia y se pueden editar aunque la historia esté finalizada.
/// </summary>
public static class AnotacionesEndpoints
{
    private const int TamanoMaximo = 5 * 1024 * 1024;

    public static void MapAnotaciones(this RouteGroupBuilder g)
    {
        g.MapGet("/{id:guid}/anotaciones", Obtener);
        g.MapPut("/{id:guid}/anotaciones", Guardar);
    }

    private static async Task<IResult> Obtener(Guid id, OdontoDbContext db, OperadorActual actual, CancellationToken ct)
    {
        if (!await (await HistoriasEndpoints.Visibles(db, actual, ct)).AnyAsync(h => h.Id == id, ct)) return Results.NotFound();
        var a = await db.Anotaciones.AsNoTracking().FirstOrDefaultAsync(x => x.HistoriaId == id, ct);
        if (a is null) return Results.Ok(new AnotacionesDto([], null, null));

        var autor = a.ActualizadoPor is { } p
            ? await db.Operadores.Where(o => o.Id == p).Select(o => o.NombreCompleto).FirstOrDefaultAsync(ct)
            : null;
        return Results.Ok(new AnotacionesDto(JsonNode.Parse(a.Datos) as JsonObject ?? [], a.ActualizadoEn, autor));
    }

    private static async Task<IResult> Guardar(Guid id, HttpRequest req, OdontoDbContext db, OperadorActual actual, CancellationToken ct)
    {
        var op = await actual.ObtenerAsync(ct);
        if (!await (await HistoriasEndpoints.Visibles(db, actual, ct)).AnyAsync(h => h.Id == id, ct)) return Results.NotFound();
        if (req.ContentLength > TamanoMaximo)
            return Results.Problem("Las anotaciones pesan demasiado (más de 5 MB). Borra algunos trazos libres.", statusCode: 413);

        JsonObject? cuerpo;
        try { cuerpo = await JsonNode.ParseAsync(req.Body, cancellationToken: ct) as JsonObject; }
        catch (System.Text.Json.JsonException) { cuerpo = null; }
        if (cuerpo?["datos"] is not JsonObject datos || datos["paginas"] is not JsonObject)
            return Results.Problem("Formato de anotaciones no válido.", statusCode: 400);

        var a = await db.Anotaciones.FirstOrDefaultAsync(x => x.HistoriaId == id, ct);
        if (a is null) db.Anotaciones.Add(a = new AnotacionPdf { HistoriaId = id });
        a.Datos = datos.ToJsonString();
        a.ActualizadoPor = op.Id;
        a.ActualizadoEn = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return Results.Ok(new AnotacionesDto(datos, a.ActualizadoEn, op.NombreCompleto));
    }
}
