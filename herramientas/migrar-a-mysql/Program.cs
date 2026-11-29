// Copia OdontoClinic de Supabase (Postgres + Auth + Storage) a MySQL 8.4.
//
// - No modifica Supabase: solo lee. Supabase sigue funcionando igual hasta que cambies la API.
// - Se puede ejecutar varias veces: inserta lo nuevo y actualiza lo que cambió (mismos id).
//   Así puedes migrar una vez para probar y otra vez justo antes del cambio definitivo.
// - Las contraseñas se copian cifradas (bcrypt): cada usuario sigue entrando con la suya.
// - Los archivos (firmas, logo, PDF) se descargan de Storage y se guardan en la tabla "archivos".
//
// Uso (en el servidor o en cualquier PC con .NET 10):
//   migrar-a-mysql            → pide los datos que falten
//   migrar-a-mysql --verificar → solo compara cuántos registros hay en cada lado
//
// Variables de entorno opcionales (para no escribirlas cada vez):
//   ORIGEN_POSTGRES   cadena de Supabase (Session pooler, formato .NET)
//   SUPABASE_URL      https://<ref>.supabase.co
//   SUPABASE_SECRET   clave secreta (sb_secret_…)
//   DESTINO_MYSQL     Server=…;Port=3306;Database=odontoclinic;User=…;Password=…
using System.Data.Common;
using System.Diagnostics;
using System.Net;
using System.Net.Http.Headers;
using MySql.Data.MySqlClient;
using Npgsql;

Console.OutputEncoding = System.Text.Encoding.UTF8;
var soloVerificar = args.Contains("--verificar");

string Pedir(string variable, string texto, bool secreto = false)
{
    var v = Environment.GetEnvironmentVariable(variable);
    if (!string.IsNullOrWhiteSpace(v)) return v.Trim();
    Console.Write($"{texto}: ");
    if (!secreto) return (Console.ReadLine() ?? "").Trim();
    var s = new System.Text.StringBuilder();
    while (true)
    {
        var k = Console.ReadKey(intercept: true);
        if (k.Key == ConsoleKey.Enter) break;
        if (k.Key == ConsoleKey.Backspace) { if (s.Length > 0) s.Length--; continue; }
        s.Append(k.KeyChar);
    }
    Console.WriteLine();
    return s.ToString().Trim();
}

Console.WriteLine("OdontoClinic · migración de Supabase a MySQL\n");
var origen = Pedir("ORIGEN_POSTGRES", "Cadena de Supabase (Session pooler, formato .NET: Host=…;Password=…)", secreto: true);
var destino = Pedir("DESTINO_MYSQL", "Cadena de MySQL (Server=…;Database=odontoclinic;User=…;Password=…)", secreto: true);
string url = "", secreta = "";
if (!soloVerificar)
{
    url = Pedir("SUPABASE_URL", "URL de Supabase (https://xxxx.supabase.co)").TrimEnd('/');
    secreta = Pedir("SUPABASE_SECRET", "Clave secreta de Supabase (sb_secret_…)", secreto: true);
}

await using var pg = new NpgsqlConnection(origen);
await using var my = new MySqlConnection(destino.Contains("AllowUserVariables", StringComparison.OrdinalIgnoreCase) ? destino : destino.TrimEnd(';') + ";AllowUserVariables=true");
try
{
    await pg.OpenAsync();
    Console.WriteLine("✓ Conectado a Supabase");
    await my.OpenAsync();
    Console.WriteLine("✓ Conectado a MySQL");
}
catch (Exception e)
{
    Console.Error.WriteLine($"✗ No se pudo conectar: {e.Message}");
    return 1;
}
await Ejecutar(my, "SET time_zone = '+00:00'");

// Tablas en orden de dependencias. Consulta de origen y columnas de destino (mismo orden).
var tablas = new (string Tabla, string Sql, string[] Columnas, string[] Clave)[]
{
    ("operadores",
     """
     select o.id, o.nombre_completo, o.usuario, o.correo, o.rol,
            (o.activo and (u.banned_until is null or u.banned_until < now())) as activo,
            u.encrypted_password, o.creado_en
     from public.operadores o left join auth.users u on u.id = o.id
     """,
     ["id", "nombre_completo", "usuario", "correo", "rol", "activo", "clave_hash", "creado_en"], ["id"]),
    ("pacientes",
     "select id, apellidos, nombres, fecha_nacimiento, sexo, celular, correo, domicilio, dni, creado_en, actualizado_en from public.pacientes",
     ["id", "apellidos", "nombres", "fecha_nacimiento", "sexo", "celular", "correo", "domicilio", "dni", "creado_en", "actualizado_en"], ["id"]),
    ("historias_clinicas",
     """
     select id, numero, formato, tipo, fecha_registro, hora_registro, paciente_id, operador_id, operador_nombre, estado,
            seccion_actual, avance, datos::text, creado_en, actualizado_en, finalizada_en
     from public.historias_clinicas order by numero
     """,
     ["id", "numero", "formato", "tipo", "fecha_registro", "hora_registro", "paciente_id", "operador_id", "operador_nombre", "estado",
      "seccion_actual", "avance", "datos", "creado_en", "actualizado_en", "finalizada_en"], ["id"]),
    ("firmas",
     "select historia_id, firmante, ruta, nombre, firmado_por, firmado_en from public.firmas",
     ["historia_id", "firmante", "ruta", "nombre", "firmado_por", "firmado_en"], ["historia_id", "firmante"]),
    ("documentos",
     "select id, historia_id, version, ruta, tamano_bytes, generado_por, generado_en from public.documentos",
     ["id", "historia_id", "version", "ruta", "tamano_bytes", "generado_por", "generado_en"], ["id"]),
    ("anotaciones_pdf",
     "select historia_id, datos::text, actualizado_por, actualizado_en from public.anotaciones_pdf",
     ["historia_id", "datos", "actualizado_por", "actualizado_en"], ["historia_id"]),
    ("centro",
     "select id, nombre, logo, logo_ruta, logo_tipo, actualizado_en from public.centro",
     ["id", "nombre", "logo", "logo_ruta", "logo_tipo", "actualizado_en"], ["id"]),
};

if (!soloVerificar)
{
    var reloj = Stopwatch.StartNew();
    foreach (var t in tablas)
    {
        var filas = await Leer(pg, t.Sql);
        await Escribir(my, t.Tabla, t.Columnas, t.Clave, filas);
        Console.WriteLine($"✓ {t.Tabla,-20} {filas.Count,6} registros");
    }

    // ───── Archivos de Storage ─────
    var rutas = (await Leer(pg, """
        select ruta, 'image/png' from public.firmas
        union select ruta, 'application/pdf' from public.documentos
        union select logo_ruta, coalesce(logo_tipo, 'image/png') from public.centro where logo_ruta is not null
        """)).Select(f => (Ruta: (string)f[0]!, Tipo: (string)f[1]!)).ToList();
    var yaEstan = (await Leer(my, "select ruta, tamano from archivos")).ToDictionary(f => (string)f[0]!, f => Convert.ToInt32(f[1]));

    using var http = new HttpClient { Timeout = TimeSpan.FromMinutes(2) };
    http.DefaultRequestHeaders.Add("apikey", secreta);
    http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", secreta);
    int nuevos = 0, faltan = 0;
    foreach (var (ruta, tipo) in rutas)
    {
        if (yaEstan.ContainsKey(ruta)) continue; // las rutas llevan marca de tiempo: un archivo nunca cambia
        var resp = await http.GetAsync($"{url}/storage/v1/object/odontoclinic/{ruta}");
        if (resp.StatusCode is HttpStatusCode.NotFound or HttpStatusCode.BadRequest)
        {
            faltan++;
            Console.WriteLine($"  ! No está en Storage: {ruta}");
            continue;
        }
        if (!resp.IsSuccessStatusCode)
        {
            Console.Error.WriteLine($"✗ Storage respondió {(int)resp.StatusCode} para {ruta}. Revisa la URL y la clave secreta.");
            return 1;
        }
        var bytes = await resp.Content.ReadAsByteArrayAsync();
        await using var cmd = new MySqlCommand(
            "insert into archivos (ruta, tipo, contenido, tamano, creado_en) values (@r, @t, @c, @n, utc_timestamp(6)) " +
            "on duplicate key update tipo = values(tipo), contenido = values(contenido), tamano = values(tamano)", my);
        cmd.Parameters.AddWithValue("@r", ruta);
        cmd.Parameters.AddWithValue("@t", resp.Content.Headers.ContentType?.MediaType ?? tipo);
        cmd.Parameters.AddWithValue("@c", bytes);
        cmd.Parameters.AddWithValue("@n", bytes.Length);
        await cmd.ExecuteNonQueryAsync();
        nuevos++;
    }
    Console.WriteLine($"✓ {"archivos",-20} {nuevos,6} copiados ({rutas.Count - nuevos - faltan} ya estaban{(faltan > 0 ? $", {faltan} no existían en Storage" : "")})");

    var sinClave = await Leer(my, "select usuario from operadores where clave_hash is null or clave_hash = ''");
    if (sinClave.Count > 0)
        Console.WriteLine($"  ! Sin contraseña (no podrán ingresar hasta que un admin se la ponga): {string.Join(", ", sinClave.Select(f => f[0]))}");
    Console.WriteLine($"\nCopia terminada en {reloj.Elapsed.TotalSeconds:N0} s.\n");
}

// ───── Verificación: cuántos registros hay en cada lado ─────
Console.WriteLine("Verificación (Supabase → MySQL):");
var todoBien = true;
foreach (var t in tablas)
{
    var a = Convert.ToInt64(await Escalar(pg, $"select count(*) from public.{t.Tabla}"));
    var b = Convert.ToInt64(await Escalar(my, $"select count(*) from {t.Tabla}"));
    var bien = b >= a;
    todoBien &= bien;
    Console.WriteLine($"  {(bien ? "✓" : "✗")} {t.Tabla,-20} {a,6} → {b,6}");
}
var numeroPg = Convert.ToInt64(await Escalar(pg, "select coalesce(max(numero), 0) from public.historias_clinicas"));
var numeroMy = Convert.ToInt64(await Escalar(my, "select coalesce(max(numero), 0) from historias_clinicas"));
Console.WriteLine($"  {(numeroMy >= numeroPg ? "✓" : "✗")} último N° de historia  {numeroPg,6} → {numeroMy,6} (la próxima será {numeroMy + 1})");
todoBien &= numeroMy >= numeroPg;
Console.WriteLine(todoBien ? "\nTodo coincide." : "\nHay diferencias: vuelve a ejecutar la migración.");
return todoBien ? 0 : 2;

// ───────────────────────── Utilidades ─────────────────────────

static async Task Ejecutar(DbConnection c, string sql)
{
    await using var cmd = c.CreateCommand();
    cmd.CommandText = sql;
    await cmd.ExecuteNonQueryAsync();
}

static async Task<object?> Escalar(DbConnection c, string sql)
{
    await using var cmd = c.CreateCommand();
    cmd.CommandText = sql;
    return await cmd.ExecuteScalarAsync();
}

static async Task<List<object?[]>> Leer(DbConnection c, string sql)
{
    await using var cmd = c.CreateCommand();
    cmd.CommandText = sql;
    await using var r = await cmd.ExecuteReaderAsync();
    var filas = new List<object?[]>();
    while (await r.ReadAsync())
    {
        var fila = new object?[r.FieldCount];
        for (var i = 0; i < r.FieldCount; i++) fila[i] = r.IsDBNull(i) ? null : r.GetValue(i);
        filas.Add(fila);
    }
    return filas;
}

/// <summary>Convierte tipos de Postgres a lo que espera MySQL.</summary>
static object? Valor(object? v) => v switch
{
    null => DBNull.Value,
    Guid g => g.ToString(),
    DateTime d => d.Kind == DateTimeKind.Local ? d.ToUniversalTime() : d, // timestamptz llega en UTC
    DateTimeOffset o => o.UtcDateTime,
    DateOnly d => d.ToDateTime(TimeOnly.MinValue),
    TimeOnly t => t.ToTimeSpan(),
    bool b => b ? 1 : 0,
    _ => v,
};

/// <summary>Inserta o actualiza (mismo id) en lotes, dentro de una transacción.</summary>
static async Task Escribir(MySqlConnection my, string tabla, string[] columnas, string[] clave, List<object?[]> filas)
{
    if (filas.Count == 0) return;
    var actualizar = string.Join(", ", columnas.Where(c => !clave.Contains(c)).Select(c => $"`{c}` = values(`{c}`)"));
    await using var tx = await my.BeginTransactionAsync();
    foreach (var lote in filas.Chunk(200))
    {
        await using var cmd = my.CreateCommand();
        cmd.Transaction = tx;
        var valores = new List<string>();
        for (var i = 0; i < lote.Length; i++)
        {
            var p = new List<string>();
            for (var j = 0; j < columnas.Length; j++)
            {
                var nombre = $"@p{i}_{j}";
                p.Add(nombre);
                cmd.Parameters.AddWithValue(nombre, Valor(lote[i][j]));
            }
            valores.Add($"({string.Join(", ", p)})");
        }
        cmd.CommandText = $"insert into `{tabla}` ({string.Join(", ", columnas.Select(c => $"`{c}`"))}) values {string.Join(", ", valores)}" +
                          (actualizar.Length > 0 ? $" on duplicate key update {actualizar}" : "");
        await cmd.ExecuteNonQueryAsync();
    }
    await tx.CommitAsync();
}
