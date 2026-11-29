using Microsoft.EntityFrameworkCore;
using OdontoClinic.Api.Datos;

namespace OdontoClinic.Api.Auth;

/// <summary>
/// Archivos (firmas PNG, logo del centro y PDF archivados) guardados en la tabla "archivos" de MySQL.
/// Reemplaza a Supabase Storage con las mismas operaciones. Usa SQL directo para no mezclarse
/// con los cambios pendientes del DbContext de la petición.
/// </summary>
public class Almacen(OdontoDbContext db)
{
    public async Task Subir(string ruta, byte[] contenido, string tipo, CancellationToken ct) =>
        await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO archivos (ruta, tipo, contenido, tamano, creado_en)
            VALUES ({ruta}, {tipo}, {contenido}, {contenido.Length}, UTC_TIMESTAMP(6))
            ON DUPLICATE KEY UPDATE tipo = VALUES(tipo), contenido = VALUES(contenido),
                                    tamano = VALUES(tamano), creado_en = VALUES(creado_en)
            """, ct);

    public async Task<byte[]?> Descargar(string ruta, CancellationToken ct) =>
        await db.Archivos.AsNoTracking().Where(a => a.Ruta == ruta).Select(a => a.Contenido).FirstOrDefaultAsync(ct);

    public async Task Eliminar(IEnumerable<string> rutas, CancellationToken ct)
    {
        var lista = rutas.Distinct().ToList();
        if (lista.Count == 0) return;
        await db.Archivos.Where(a => lista.Contains(a.Ruta)).ExecuteDeleteAsync(ct);
    }
}
