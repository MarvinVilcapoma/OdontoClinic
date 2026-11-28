using Microsoft.EntityFrameworkCore;
using OdontoClinic.Api.Auth;
using OdontoClinic.Api.Datos;
using OdontoClinic.Api.Formatos;
using OdontoClinic.Api.Pdf;

namespace OdontoClinic.Api.Historias;

public record GuardarFirma(string Imagen, string? Nombre);

/// <summary>Firmas dibujadas en pantalla (PNG en Supabase Storage).</summary>
public static class FirmasEndpoints
{
    private const int TamanoMaximo = 600 * 1024;
    private static readonly byte[] CabeceraPng = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];

    public static void MapFirmas(this RouteGroupBuilder g)
    {
        g.MapGet("/{id:guid}/firmas/{firmante}", Ver);
        g.MapPut("/{id:guid}/firmas/{firmante}", Guardar);
        g.MapDelete("/{id:guid}/firmas/{firmante}", Borrar);
    }

    /// <summary>Comprueba que el firmante existe y que el usuario puede firmar en ese momento.</summary>
    private static IResult? Validar(HistoriaClinica h, Firmante? firmante, Operador op)
    {
        if (firmante is null) return Results.NotFound();
        if (firmante.SoloDocente && !op.VeTodo)
            return Results.Problem("Solo un docente o administrador puede firmar en este espacio.", statusCode: 403);
        // Finalizada: solo se admite la firma del docente (revisión posterior).
        if (h.Estado == EstadosHistoria.Completa && !firmante.SoloDocente)
            return Results.Problem("La historia ya está finalizada. Reábrela para cambiar esta firma.", statusCode: 409);
        return null;
    }

    private static Firmante? Buscar(CatalogoFormatos formatos, HistoriaClinica h, string firmante) =>
        formatos.ObtenerORechazar(h.Formato).Secciones.Where(s => s.EsFirmas)
            .SelectMany(s => s.Firmantes).FirstOrDefault(f => f.Id == firmante);

    private static async Task<IResult> Ver(Guid id, string firmante, OdontoDbContext db, OperadorActual actual, SupabaseCliente supabase, CancellationToken ct)
    {
        var h = await (await HistoriasEndpoints.Visibles(db, actual, ct)).AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
        var firma = h?.Firmas.FirstOrDefault(f => f.Firmante == firmante);
        if (firma is null) return Results.NotFound();
        var img = await supabase.Descargar(firma.Ruta, ct);
        return img is null ? Results.NotFound() : Results.File(img, "image/png");
    }

    private static async Task<IResult> Guardar(Guid id, string firmante, GuardarFirma req, OdontoDbContext db, OperadorActual actual,
        CatalogoFormatos formatos, SupabaseCliente supabase, ServicioPdf pdf, CancellationToken ct)
    {
        var op = await actual.ObtenerAsync(ct);
        var h = await (await HistoriasEndpoints.Visibles(db, actual, ct)).FirstOrDefaultAsync(x => x.Id == id, ct);
        if (h is null) return Results.NotFound();
        if (Validar(h, Buscar(formatos, h, firmante), op) is { } error) return error;

        // Acepta "data:image/png;base64,…" o solo el base64.
        byte[] png;
        try
        {
            var b64 = req.Imagen?.Contains(',') == true ? req.Imagen[(req.Imagen.IndexOf(',') + 1)..] : req.Imagen ?? "";
            png = Convert.FromBase64String(b64);
        }
        catch (FormatException)
        {
            return Results.Problem("La imagen de la firma no es válida.", statusCode: 400);
        }
        if (png.Length is 0 or > TamanoMaximo || !png.AsSpan().StartsWith(CabeceraPng))
            return Results.Problem("La firma debe ser una imagen PNG de menos de 600 KB.", statusCode: 400);

        var ruta = $"firmas/{h.Id}/{firmante}-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}.png";
        await supabase.Subir(ruta, png, "image/png", ct);

        var anterior = h.Firmas.FirstOrDefault(f => f.Firmante == firmante);
        var rutaAnterior = anterior?.Ruta;
        if (anterior is null)
        {
            anterior = new Firma { HistoriaId = h.Id, Firmante = firmante };
            h.Firmas.Add(anterior);
        }
        anterior.Ruta = ruta;
        anterior.Nombre = string.IsNullOrWhiteSpace(req.Nombre) ? null : req.Nombre.Trim();
        anterior.FirmadoPor = op.Id;
        anterior.FirmadoEn = DateTimeOffset.UtcNow;
        h.Avance = Progreso.Avance(HistoriasEndpoints.Evaluar(h, formatos.ObtenerORechazar(h.Formato)));
        await db.SaveChangesAsync(ct);

        if (rutaAnterior is not null) await supabase.Eliminar([rutaAnterior], ct);
        // Si el docente firma una historia ya finalizada, se archiva una nueva versión del PDF.
        if (h.Estado == EstadosHistoria.Completa) await pdf.Archivar(h, op.Id, ct);

        return Results.Ok(HistoriasEndpoints.Detalle(h, formatos.ObtenerORechazar(h.Formato)));
    }

    private static async Task<IResult> Borrar(Guid id, string firmante, OdontoDbContext db, OperadorActual actual,
        CatalogoFormatos formatos, SupabaseCliente supabase, ServicioPdf pdf, CancellationToken ct)
    {
        var op = await actual.ObtenerAsync(ct);
        var h = await (await HistoriasEndpoints.Visibles(db, actual, ct)).FirstOrDefaultAsync(x => x.Id == id, ct);
        if (h is null) return Results.NotFound();
        if (Validar(h, Buscar(formatos, h, firmante), op) is { } error) return error;

        var firma = h.Firmas.FirstOrDefault(f => f.Firmante == firmante);
        if (firma is not null)
        {
            h.Firmas.Remove(firma);
            db.Firmas.Remove(firma);
            h.Avance = Progreso.Avance(HistoriasEndpoints.Evaluar(h, formatos.ObtenerORechazar(h.Formato)));
            await db.SaveChangesAsync(ct);
            await supabase.Eliminar([firma.Ruta], ct);
            if (h.Estado == EstadosHistoria.Completa) await pdf.Archivar(h, op.Id, ct);
        }
        return Results.Ok(HistoriasEndpoints.Detalle(h, formatos.ObtenerORechazar(h.Formato)));
    }
}
