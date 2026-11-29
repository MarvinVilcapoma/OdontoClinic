using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.Extensions.Options;

namespace OdontoClinic.Api.Auth;

public class SupabaseException(string mensaje, HttpStatusCode estado) : Exception(mensaje)
{
    public HttpStatusCode Estado { get; } = estado;
}

/// <summary>
/// Llamadas de servidor a Supabase (Auth admin y Storage) con la clave secreta.
/// La clave secreta nunca se envía al navegador.
/// </summary>
public class SupabaseCliente(HttpClient http, IOptions<SupabaseOpciones> opciones)
{
    public const string Bucket = "odontoclinic";
    private readonly SupabaseOpciones _o = opciones.Value;

    private HttpRequestMessage Peticion(HttpMethod metodo, string ruta, HttpContent? contenido = null)
    {
        if (string.IsNullOrWhiteSpace(_o.SecretKey))
            throw new InvalidOperationException("Falta configurar Supabase:SecretKey (ver README).");

        var req = new HttpRequestMessage(metodo, _o.Url.TrimEnd('/') + ruta) { Content = contenido };
        req.Headers.Add("apikey", _o.SecretKey);
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _o.SecretKey);
        return req;
    }

    private static async Task<JsonObject> Leer(HttpResponseMessage resp, CancellationToken ct)
    {
        var texto = await resp.Content.ReadAsStringAsync(ct);
        var json = string.IsNullOrWhiteSpace(texto) ? null : JsonNode.Parse(texto) as JsonObject;
        if (resp.IsSuccessStatusCode) return json ?? [];

        var mensaje = json?["msg"]?.GetValue<string>()
                      ?? json?["message"]?.GetValue<string>()
                      ?? json?["error_description"]?.GetValue<string>()
                      ?? json?["error"]?.ToString()
                      ?? resp.ReasonPhrase ?? "Error de Supabase";
        throw new SupabaseException(mensaje, resp.StatusCode);
    }

    // ───────────── Auth ─────────────

    /// <summary>Inicia sesión con correo y contraseña; devuelve la sesión (access_token, refresh_token…).</summary>
    public async Task<JsonObject> IniciarSesion(string correo, string clave, CancellationToken ct)
    {
        using var req = Peticion(HttpMethod.Post, "/auth/v1/token?grant_type=password",
            JsonContent.Create(new { email = correo, password = clave }));
        using var resp = await http.SendAsync(req, ct);
        return await Leer(resp, ct);
    }

    /// <summary>Crea un usuario ya confirmado. El trigger crea su perfil en public.operadores.</summary>
    public async Task<Guid> CrearUsuario(string correo, string clave, string nombre, string usuario, string rol, CancellationToken ct)
    {
        using var req = Peticion(HttpMethod.Post, "/auth/v1/admin/users", JsonContent.Create(new
        {
            email = correo,
            password = clave,
            email_confirm = true,
            user_metadata = new { nombre, usuario },
            // El rol va en app_metadata: solo el servidor (clave secreta) puede escribirlo.
            app_metadata = new { rol },
        }));
        using var resp = await http.SendAsync(req, ct);
        var json = await Leer(resp, ct);
        return Guid.Parse(json["id"]!.GetValue<string>());
    }

    /// <summary>Cambia la contraseña o bloquea/desbloquea a un usuario.</summary>
    public async Task ActualizarUsuario(Guid id, string? clave = null, bool? bloqueado = null, CancellationToken ct = default)
    {
        var cuerpo = new JsonObject();
        if (clave is not null) cuerpo["password"] = clave;
        if (bloqueado is not null) cuerpo["ban_duration"] = bloqueado.Value ? "876000h" : "none";
        if (cuerpo.Count == 0) return;

        using var req = Peticion(HttpMethod.Put, $"/auth/v1/admin/users/{id}", JsonContent.Create(cuerpo));
        using var resp = await http.SendAsync(req, ct);
        await Leer(resp, ct);
    }

    // ───────────── Storage ─────────────

    public async Task Subir(string ruta, byte[] contenido, string tipo, CancellationToken ct)
    {
        var cuerpo = new ByteArrayContent(contenido);
        cuerpo.Headers.ContentType = new MediaTypeHeaderValue(tipo);
        using var req = Peticion(HttpMethod.Post, $"/storage/v1/object/{Bucket}/{ruta}", cuerpo);
        req.Headers.Add("x-upsert", "true");
        using var resp = await http.SendAsync(req, ct);
        await Leer(resp, ct);
    }

    public async Task<byte[]?> Descargar(string ruta, CancellationToken ct)
    {
        using var req = Peticion(HttpMethod.Get, $"/storage/v1/object/{Bucket}/{ruta}");
        using var resp = await http.SendAsync(req, ct);
        if (resp.StatusCode is HttpStatusCode.NotFound or HttpStatusCode.BadRequest) return null;
        if (!resp.IsSuccessStatusCode) await Leer(resp, ct);
        return await resp.Content.ReadAsByteArrayAsync(ct);
    }

    public async Task Eliminar(IEnumerable<string> rutas, CancellationToken ct)
    {
        var lista = rutas.ToArray();
        if (lista.Length == 0) return;
        using var req = Peticion(HttpMethod.Delete, $"/storage/v1/object/{Bucket}",
            new StringContent(JsonSerializer.Serialize(new { prefixes = lista }), System.Text.Encoding.UTF8, "application/json"));
        using var resp = await http.SendAsync(req, ct);
        await Leer(resp, ct);
    }
}
