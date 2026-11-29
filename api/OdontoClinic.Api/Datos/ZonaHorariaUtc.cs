using System.Data.Common;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace OdontoClinic.Api.Datos;

/// <summary>
/// Al abrir cada conexión fija la zona horaria de la sesión en UTC, así los DEFAULT CURRENT_TIMESTAMP
/// de MySQL y las fechas que envía la API están en la misma zona, sin importar la del servidor.
/// </summary>
public sealed class ZonaHorariaUtc : DbConnectionInterceptor
{
    private const string Sql = "SET time_zone = '+00:00'";

    public override void ConnectionOpened(DbConnection connection, ConnectionEndEventData eventData)
    {
        using var cmd = connection.CreateCommand();
        cmd.CommandText = Sql;
        cmd.ExecuteNonQuery();
    }

    public override async Task ConnectionOpenedAsync(DbConnection connection, ConnectionEndEventData eventData, CancellationToken cancellationToken = default)
    {
        await using var cmd = connection.CreateCommand();
        cmd.CommandText = Sql;
        await cmd.ExecuteNonQueryAsync(cancellationToken);
    }
}
