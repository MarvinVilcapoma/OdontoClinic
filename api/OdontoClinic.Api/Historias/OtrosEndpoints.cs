using Microsoft.EntityFrameworkCore;
using OdontoClinic.Api.Auth;
using OdontoClinic.Api.Datos;
using OdontoClinic.Api.Formatos;

namespace OdontoClinic.Api.Historias;

public record FormatoResumen(string Id, string Nombre, string Detalle, string Codigo, int Paginas, int Secciones);

public record PacienteResumen(
    Guid Id, string Nombre, string? Dni, DateOnly? FechaNacimiento, string? Sexo, string? Celular,
    int Historias, DateTimeOffset UltimaActividad, Guid? UltimaHistoriaId);

public static class OtrosEndpoints
{
    public static RouteGroupBuilder MapOtros(this RouteGroupBuilder api)
    {
        api.MapGet("/formatos", (CatalogoFormatos c) =>
            c.Todos.OrderBy(f => f.Id).Select(f =>
                new FormatoResumen(f.Id, f.Nombre, f.Detalle, f.Codigo, f.Paginas, f.Secciones.Count)))
            .WithTags("Formatos");

        api.MapGet("/formatos/{id}", (string id, CatalogoFormatos c) =>
            c.Obtener(id) is { } f ? Results.Ok(f) : Results.NotFound())
            .WithTags("Formatos");

        api.MapGet("/pacientes", async (string? buscar, OdontoDbContext db, OperadorActual actual, CancellationToken ct) =>
        {
            var op = await actual.ObtenerAsync(ct);
            var dni = buscar?.Replace(" ", "").ToUpperInvariant() ?? "";

            // Se ven los pacientes de mis historias; por DNI exacto, cualquier paciente del centro
            // (así un paciente que vuelve no se registra dos veces).
            var q = db.Pacientes.AsNoTracking()
                .Where(p => p.Historias.Any(h => op.VeTodo || h.OperadorId == op.Id) || (dni.Length >= 6 && p.Dni == dni));

            if (!string.IsNullOrWhiteSpace(buscar))
            {
                var t = $"%{buscar.Trim()}%";
                q = q.Where(p => EF.Functions.ILike((p.Apellidos ?? "") + " " + (p.Nombres ?? ""), t)
                              || EF.Functions.ILike(p.Celular ?? "", t)
                              || p.Dni == dni);
            }

            var filas = await q
                .OrderByDescending(p => p.ActualizadoEn)
                .Take(200)
                .Select(p => new
                {
                    p.Id, p.Apellidos, p.Nombres, p.Dni, p.FechaNacimiento, p.Sexo, p.Celular, p.ActualizadoEn,
                    Historias = p.Historias.Count(h => op.VeTodo || h.OperadorId == op.Id),
                    Ultima = p.Historias.Where(h => op.VeTodo || h.OperadorId == op.Id)
                                        .OrderByDescending(h => h.ActualizadoEn)
                                        .Select(h => (Guid?)h.Id).FirstOrDefault(),
                })
                .ToListAsync(ct);

            return filas.Select(p => new PacienteResumen(
                p.Id,
                new Paciente { Apellidos = p.Apellidos, Nombres = p.Nombres }.NombreMostrado,
                p.Dni, p.FechaNacimiento, p.Sexo, p.Celular, p.Historias, p.ActualizadoEn, p.Ultima));
        }).WithTags("Pacientes");

        return api;
    }
}
