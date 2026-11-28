using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using OdontoClinic.Api.Auth;
using OdontoClinic.Api.Datos;
using OdontoClinic.Api.Formatos;
using OdontoClinic.Api.Pdf;

namespace OdontoClinic.Api.Historias;

public record HistoriaResumen(
    Guid Id, string Numero, string Paciente, string Formato, string FormatoCorto,
    DateOnly FechaRegistro, string Estado, string? SeccionActual, string? SeccionNombre,
    short Avance, DateTimeOffset ActualizadoEn);

public record FirmaDto(string Firmante, string? Nombre, DateTimeOffset FirmadoEn);

public record DocumentoDto(Guid Id, int Version, int TamanoBytes, DateTimeOffset GeneradoEn);

public record HistoriaDetalle(
    Guid Id, string Numero, string Paciente, string Formato, string Tipo,
    DateOnly FechaRegistro, TimeOnly? HoraRegistro, string? OperadorNombre,
    string Estado, string? SeccionActual, short Avance, JsonObject Datos,
    List<EstadoSeccion> Secciones, List<FirmaDto> Firmas, DateTimeOffset ActualizadoEn);

public record CrearHistoria(string Formato, string Tipo, DateOnly? FechaRegistro, TimeOnly? HoraRegistro, string? Operador, Guid? PacienteId = null);

public record GuardarDatos(JsonObject Datos, string? SeccionActual);

/// <param name="PacienteVinculado">Si el DNI ya era de otro paciente, la historia se vinculó a él (su nombre).</param>
public record GuardadoResultado(short Avance, List<EstadoSeccion> Secciones, DateTimeOffset ActualizadoEn, string? PacienteVinculado = null);

public static class HistoriasEndpoints
{
    public static RouteGroupBuilder MapHistorias(this RouteGroupBuilder api)
    {
        var g = api.MapGroup("/historias").WithTags("Historias");

        g.MapGet("/", Listar);
        g.MapGet("/{id:guid}", Obtener);
        g.MapPost("/", Crear);
        g.MapPut("/{id:guid}/datos", Guardar);
        g.MapPost("/{id:guid}/finalizar", Finalizar);
        g.MapPost("/{id:guid}/reabrir", Reabrir);
        g.MapGet("/{id:guid}/pdf", DescargarPdf);
        g.MapGet("/{id:guid}/documentos", ListarDocumentos);
        g.MapGet("/{id:guid}/documentos/{docId:guid}", DescargarDocumento);
        g.MapDelete("/{id:guid}", Eliminar);
        g.MapFirmas();
        g.MapAnotaciones();
        return g;
    }

    private static string Corto(string formato) => formato == "nino" ? "Niño" : "Adulto";

    /// <summary>Historias visibles para el operador: las propias, o todas si es docente/admin.</summary>
    internal static async Task<IQueryable<HistoriaClinica>> Visibles(OdontoDbContext db, OperadorActual actual, CancellationToken ct)
    {
        var op = await actual.ObtenerAsync(ct);
        var q = db.Historias.Include(h => h.Paciente).Include(h => h.Firmas).AsQueryable();
        return op.VeTodo ? q : q.Where(h => h.OperadorId == op.Id);
    }

    internal static List<EstadoSeccion> Evaluar(HistoriaClinica h, Formato f, JsonObject? datos = null) =>
        Progreso.Evaluar(f, datos ?? JsonNode.Parse(h.Datos) as JsonObject ?? [], h.Firmas.Select(x => x.Firmante).ToHashSet());

    private static async Task<IResult> Listar(
        string? buscar, string? estado, OdontoDbContext db, OperadorActual actual, CatalogoFormatos formatos, CancellationToken ct)
    {
        var q = (await Visibles(db, actual, ct)).AsNoTracking();

        if (!string.IsNullOrWhiteSpace(estado)) q = q.Where(h => h.Estado == estado);
        if (!string.IsNullOrWhiteSpace(buscar))
        {
            var t = buscar.Trim();
            q = long.TryParse(t, out var nro)
                ? q.Where(h => h.Numero == nro)
                : q.Where(h => EF.Functions.ILike((h.Paciente.Apellidos ?? "") + " " + (h.Paciente.Nombres ?? ""), $"%{t}%"));
        }

        var filas = await q.OrderByDescending(h => h.ActualizadoEn).Take(200).ToListAsync(ct);
        return Results.Ok(filas.Select(h => new HistoriaResumen(
            h.Id, h.NumeroMostrado, h.Paciente.NombreMostrado, h.Formato, Corto(h.Formato),
            h.FechaRegistro, h.Estado, h.SeccionActual,
            h.SeccionActual is null ? null : formatos.Obtener(h.Formato)?.Seccion(h.SeccionActual)?.Titulo,
            h.Avance, h.ActualizadoEn)));
    }

    private static async Task<IResult> Obtener(Guid id, OdontoDbContext db, OperadorActual actual, CatalogoFormatos formatos, CancellationToken ct)
    {
        var h = await (await Visibles(db, actual, ct)).AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
        return h is null ? Results.NotFound() : Results.Ok(Detalle(h, formatos.ObtenerORechazar(h.Formato)));
    }

    internal static HistoriaDetalle Detalle(HistoriaClinica h, Formato f)
    {
        var datos = JsonNode.Parse(h.Datos) as JsonObject ?? [];
        return new(h.Id, h.NumeroMostrado, h.Paciente.NombreMostrado, h.Formato, h.Tipo, h.FechaRegistro,
            h.HoraRegistro, h.OperadorNombre, h.Estado, h.SeccionActual, h.Avance, datos,
            Evaluar(h, f, datos),
            h.Firmas.Select(x => new FirmaDto(x.Firmante, x.Nombre, x.FirmadoEn)).ToList(),
            h.ActualizadoEn);
    }

    private static async Task<IResult> Crear(CrearHistoria req, OdontoDbContext db, OperadorActual actual, CatalogoFormatos formatos, CancellationToken ct)
    {
        var formato = formatos.Obtener(req.Formato);
        if (formato is null)
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["formato"] = ["Formato desconocido."] });
        if (req.Tipo is not ("integral" or "especifico"))
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["tipo"] = ["Tipo de HC inválido."] });

        var op = await actual.ObtenerAsync(ct);
        var fecha = req.FechaRegistro ?? DateOnly.FromDateTime(DateTime.Today);
        var operador = string.IsNullOrWhiteSpace(req.Operador) ? op.NombreCompleto : req.Operador.Trim();

        Paciente? existente = null;
        if (req.PacienteId is { } pid)
        {
            existente = await db.Pacientes.FirstOrDefaultAsync(p => p.Id == pid, ct);
            if (existente is null)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["pacienteId"] = ["El paciente no existe."] });
        }

        var datos = new JsonObject
        {
            ["apertura"] = new JsonObject
            {
                ["fecha_registro"] = fecha.ToString("yyyy-MM-dd"),
                ["hora_registro"] = req.HoraRegistro?.ToString("HH:mm"),
                ["operador"] = operador,
                ["tipo"] = req.Tipo,
            },
        };
        if (existente is not null) datos["filiacion"] = Sincronizador.FiliacionDe(existente);

        var h = new HistoriaClinica
        {
            Formato = formato.Id,
            Tipo = req.Tipo,
            FechaRegistro = fecha,
            HoraRegistro = req.HoraRegistro,
            OperadorId = op.Id,
            OperadorNombre = operador,
            Paciente = existente ?? new Paciente(),
            SeccionActual = formato.Secciones.Skip(1).FirstOrDefault()?.Id,
            Datos = datos.ToJsonString(),
        };
        h.Avance = Progreso.Avance(Evaluar(h, formato, datos));

        db.Historias.Add(h);
        await db.SaveChangesAsync(ct);
        await db.Entry(h).ReloadAsync(ct); // trae el número asignado por Postgres

        return Results.Created($"/api/historias/{h.Id}", Detalle(h, formato));
    }

    private static async Task<IResult> Guardar(Guid id, GuardarDatos req, OdontoDbContext db, OperadorActual actual, CatalogoFormatos formatos, CancellationToken ct)
    {
        var h = await (await Visibles(db, actual, ct)).FirstOrDefaultAsync(x => x.Id == id, ct);
        if (h is null) return Results.NotFound();
        if (h.Estado == EstadosHistoria.Completa)
            return Results.Problem("La historia ya está finalizada. Reábrela para editarla.", statusCode: 409);

        var formato = formatos.ObtenerORechazar(h.Formato);

        // Solo se guardan las secciones de campos y el odontograma; las firmas van por su propio endpoint.
        var datos = new JsonObject();
        foreach (var s in formato.Secciones.Where(s => !s.EsFirmas))
            if (req.Datos[s.Id] is JsonObject sec) datos[s.Id] = sec.DeepClone();

        // Si el DNI ya es de otro paciente, la historia pasa a su ficha (evita duplicados).
        string? vinculado = null;
        var dni = Sincronizador.Texto((datos["filiacion"] as JsonObject)?["dni"])?.Replace(" ", "").ToUpperInvariant();
        if (dni is not null && dni != h.Paciente.Dni)
        {
            var otro = await db.Pacientes.FirstOrDefaultAsync(p => p.Dni == dni && p.Id != h.PacienteId, ct);
            if (otro is not null)
            {
                var anterior = h.Paciente;
                h.Paciente = otro;
                h.PacienteId = otro.Id;
                if (!await db.Historias.AnyAsync(x => x.PacienteId == anterior.Id && x.Id != h.Id, ct))
                    db.Pacientes.Remove(anterior);
                vinculado = otro.NombreMostrado;
            }
        }

        Sincronizador.Aplicar(h, datos);
        var estados = Evaluar(h, formato, datos);
        h.Datos = datos.ToJsonString();
        h.Avance = Progreso.Avance(estados);
        if (req.SeccionActual is { } sa && formato.Seccion(sa) is not null) h.SeccionActual = sa;

        await db.SaveChangesAsync(ct);
        return Results.Ok(new GuardadoResultado(h.Avance, estados, h.ActualizadoEn, vinculado));
    }

    private static async Task<IResult> Finalizar(Guid id, OdontoDbContext db, OperadorActual actual, CatalogoFormatos formatos, ServicioPdf pdf, CancellationToken ct)
    {
        var h = await (await Visibles(db, actual, ct)).FirstOrDefaultAsync(x => x.Id == id, ct);
        if (h is null) return Results.NotFound();

        var formato = formatos.ObtenerORechazar(h.Formato);
        var pendientes = Evaluar(h, formato).Where(e => !e.Completa && e.Obligatoria).ToList();
        if (pendientes.Count > 0)
            return Results.UnprocessableEntity(new { mensaje = "Aún hay secciones pendientes.", pendientes });

        h.Estado = EstadosHistoria.Completa;
        h.Avance = 100;
        h.FinalizadaEn = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);

        // Versión final del PDF guardada como archivo en Supabase Storage.
        await pdf.Archivar(h, (await actual.ObtenerAsync(ct)).Id, ct);
        return Results.Ok(Detalle(h, formato));
    }

    private static async Task<IResult> Reabrir(Guid id, OdontoDbContext db, OperadorActual actual, CatalogoFormatos formatos, CancellationToken ct)
    {
        var op = await actual.ObtenerAsync(ct);
        if (!op.VeTodo) return Results.Problem("Solo un docente o administrador puede reabrir una historia.", statusCode: 403);

        var h = await (await Visibles(db, actual, ct)).FirstOrDefaultAsync(x => x.Id == id, ct);
        if (h is null) return Results.NotFound();

        h.Estado = EstadosHistoria.Borrador;
        h.FinalizadaEn = null;
        await db.SaveChangesAsync(ct);
        return Results.Ok(Detalle(h, formatos.ObtenerORechazar(h.Formato)));
    }

    /// <param name="odontograma">"oficial" (por defecto), "nuevo" (versión digital en lugar de la hoja oficial) o "ambos".</param>
    private static async Task<IResult> DescargarPdf(Guid id, bool? descargar, string? odontograma, OdontoDbContext db, OperadorActual actual, ServicioPdf pdf, CancellationToken ct)
    {
        var h = await (await Visibles(db, actual, ct)).AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
        if (h is null) return Results.NotFound();

        var bytes = await pdf.Obtener(h, ct, GeneradorOficial.Version(odontograma));
        // Sin nombre de archivo el navegador lo muestra en línea (útil para "Ver PDF").
        return descargar == true
            ? Results.File(bytes, "application/pdf", ServicioPdf.NombreArchivo(h))
            : Results.File(bytes, "application/pdf");
    }

    private static async Task<IResult> ListarDocumentos(Guid id, OdontoDbContext db, OperadorActual actual, CancellationToken ct)
    {
        if (!await (await Visibles(db, actual, ct)).AnyAsync(x => x.Id == id, ct)) return Results.NotFound();
        var docs = await db.Documentos.AsNoTracking().Where(d => d.HistoriaId == id).OrderByDescending(d => d.Version)
            .Select(d => new DocumentoDto(d.Id, d.Version, d.TamanoBytes, d.GeneradoEn)).ToListAsync(ct);
        return Results.Ok(docs);
    }

    private static async Task<IResult> DescargarDocumento(Guid id, Guid docId, OdontoDbContext db, OperadorActual actual, SupabaseCliente supabase, CancellationToken ct)
    {
        var h = await (await Visibles(db, actual, ct)).AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
        if (h is null) return Results.NotFound();
        var doc = await db.Documentos.AsNoTracking().FirstOrDefaultAsync(d => d.Id == docId && d.HistoriaId == id, ct);
        if (doc is null) return Results.NotFound();

        var bytes = await supabase.Descargar(doc.Ruta, ct);
        return bytes is null
            ? Results.Problem("El archivo ya no está en Storage.", statusCode: 404)
            : Results.File(bytes, "application/pdf", $"HC-{h.NumeroMostrado}-v{doc.Version}.pdf");
    }

    private static async Task<IResult> Eliminar(Guid id, OdontoDbContext db, OperadorActual actual, SupabaseCliente supabase, CancellationToken ct)
    {
        var h = await (await Visibles(db, actual, ct)).FirstOrDefaultAsync(x => x.Id == id, ct);
        if (h is null) return Results.NotFound();
        if (h.Estado == EstadosHistoria.Completa)
            return Results.Problem("No se puede eliminar una historia finalizada.", statusCode: 409);

        // Borra también sus archivos (firmas y PDF archivados).
        var rutas = h.Firmas.Select(f => f.Ruta)
            .Concat(await db.Documentos.Where(d => d.HistoriaId == id).Select(d => d.Ruta).ToListAsync(ct));
        await supabase.Eliminar(rutas, ct);

        var paciente = h.Paciente;
        db.Historias.Remove(h);
        await db.SaveChangesAsync(ct);

        // Si el paciente se creó solo para este borrador, también se elimina.
        if (!await db.Historias.AnyAsync(x => x.PacienteId == paciente.Id, ct))
        {
            db.Pacientes.Remove(paciente);
            await db.SaveChangesAsync(ct);
        }
        return Results.NoContent();
    }
}
