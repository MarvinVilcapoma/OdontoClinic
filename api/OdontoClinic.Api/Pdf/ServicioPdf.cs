using Microsoft.EntityFrameworkCore;
using OdontoClinic.Api.Auth;
using OdontoClinic.Api.Datos;
using OdontoClinic.Api.Formatos;

namespace OdontoClinic.Api.Pdf;

public record FirmaPdf(byte[] Imagen, string? Nombre, DateTimeOffset Fecha);

/// <summary>Genera el PDF con las firmas de Storage y archiva versiones finales.</summary>
public class ServicioPdf(SupabaseCliente supabase, OdontoDbContext db, CatalogoFormatos formatos, ILogger<ServicioPdf> log)
{
    public static string NombreArchivo(HistoriaClinica h) =>
        $"HC-{h.NumeroMostrado}-{(h.Paciente.Apellidos ?? "paciente").Trim().Replace(' ', '_')}.pdf";

    /// <summary>
    /// PDF con los datos actuales. <paramref name="h"/> debe traer Paciente y Firmas.
    /// Si el formato tiene su PDF oficial en Formatos/Plantillas, los datos se escriben encima de él.
    /// </summary>
    public async Task<byte[]> Generar(HistoriaClinica h, CancellationToken ct, VersionOdontograma version = VersionOdontograma.Oficial)
    {
        var firmas = new Dictionary<string, FirmaPdf>();
        foreach (var f in h.Firmas)
        {
            var img = await supabase.Descargar(f.Ruta, ct);
            if (img is null) log.LogWarning("No se encontró la imagen de la firma {Ruta}", f.Ruta);
            else firmas[f.Firmante] = new FirmaPdf(img, f.Nombre, f.FirmadoEn);
        }
        var formato = formatos.ObtenerORechazar(h.Formato);
        var centro = await Centro.CentroEndpoints.Obtener(db, ct);
        var logo = new LogoPdf(centro.Logo,
            centro.Logo == "otro" && centro.LogoRuta is not null ? await supabase.Descargar(centro.LogoRuta, ct) : null, centro.Nombre);
        return formatos.Plantilla(h.Formato) is { } p
            ? GeneradorOficial.Generar(h, formato, p.Mapa, p.Plantilla, firmas, version, logo)
            : GeneradorPdf.Generar(h, formato, firmas);
    }

    /// <summary>Genera el PDF y guarda una nueva versión en Storage (pdfs/&lt;historia&gt;/…).</summary>
    public async Task<Documento> Archivar(HistoriaClinica h, Guid operadorId, CancellationToken ct)
    {
        var pdf = await Generar(h, ct);
        var version = (await db.Documentos.Where(d => d.HistoriaId == h.Id).MaxAsync(d => (int?)d.Version, ct) ?? 0) + 1;
        var ruta = $"pdfs/{h.Id}/HC-{h.NumeroMostrado}-v{version}.pdf";
        await supabase.Subir(ruta, pdf, "application/pdf", ct);

        var doc = new Documento { HistoriaId = h.Id, Version = version, Ruta = ruta, TamanoBytes = pdf.Length, GeneradoPor = operadorId };
        db.Documentos.Add(doc);
        await db.SaveChangesAsync(ct);
        return doc;
    }

    /// <summary>
    /// Última versión archivada (odontograma oficial); si no hay, no se puede leer o se pide
    /// otra versión del odontograma, se genera al momento.
    /// </summary>
    public async Task<byte[]> Obtener(HistoriaClinica h, CancellationToken ct, VersionOdontograma version = VersionOdontograma.Oficial)
    {
        if (h.Estado == EstadosHistoria.Completa && version == VersionOdontograma.Oficial)
        {
            var ultimo = await db.Documentos.AsNoTracking().Where(d => d.HistoriaId == h.Id)
                .OrderByDescending(d => d.Version).FirstOrDefaultAsync(ct);
            if (ultimo is not null && await supabase.Descargar(ultimo.Ruta, ct) is { } guardado) return guardado;
        }
        return await Generar(h, ct, version);
    }
}
