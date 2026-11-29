using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace OdontoClinic.Api.Datos;

/// <summary>
/// Mapea las tablas de mysql/esquema.sql (MySQL 8.4). El esquema lo gobierna ese script,
/// por eso aquí no se usan migraciones de EF.
/// Fechas: todo en UTC (la conexión fija time_zone = '+00:00', ver ZonaHorariaUtc).
/// </summary>
public class OdontoDbContext(DbContextOptions<OdontoDbContext> options) : DbContext(options)
{
    public DbSet<Operador> Operadores => Set<Operador>();
    public DbSet<Paciente> Pacientes => Set<Paciente>();
    public DbSet<HistoriaClinica> Historias => Set<HistoriaClinica>();
    public DbSet<Firma> Firmas => Set<Firma>();
    public DbSet<Documento> Documentos => Set<Documento>();
    public DbSet<AnotacionPdf> Anotaciones => Set<AnotacionPdf>();
    public DbSet<Centro> Centro => Set<Centro>();
    public DbSet<Sesion> Sesiones => Set<Sesion>();
    public DbSet<Archivo> Archivos => Set<Archivo>();

    /// <summary>DATETIME de MySQL no guarda zona: se guarda UTC y se lee como UTC.</summary>
    private sealed class UtcConverter() : ValueConverter<DateTimeOffset, DateTime>(
        v => v.UtcDateTime,
        v => new DateTimeOffset(DateTime.SpecifyKind(v, DateTimeKind.Utc)));

    private sealed class FechaConverter() : ValueConverter<DateOnly, DateTime>(
        v => v.ToDateTime(TimeOnly.MinValue),
        v => DateOnly.FromDateTime(v));

    private sealed class HoraConverter() : ValueConverter<TimeOnly, TimeSpan>(
        v => v.ToTimeSpan(),
        v => TimeOnly.FromTimeSpan(v));

    protected override void ConfigureConventions(ModelConfigurationBuilder c)
    {
        c.Properties<DateTimeOffset>().HaveConversion<UtcConverter>().HaveColumnType("datetime(6)");
        c.Properties<DateOnly>().HaveConversion<FechaConverter>().HaveColumnType("date");
        c.Properties<TimeOnly>().HaveConversion<HoraConverter>().HaveColumnType("time");
        c.Properties<Guid>().HaveColumnType("char(36)");
    }

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<Operador>(e =>
        {
            e.ToTable("operadores");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
            e.Property(x => x.NombreCompleto).HasColumnName("nombre_completo");
            e.Property(x => x.Usuario).HasColumnName("usuario");
            e.Property(x => x.Correo).HasColumnName("correo");
            e.Property(x => x.Rol).HasColumnName("rol");
            e.Property(x => x.Activo).HasColumnName("activo");
            e.Property(x => x.ClaveHash).HasColumnName("clave_hash");
            e.Property(x => x.CreadoEn).HasColumnName("creado_en").ValueGeneratedOnAdd();
            e.Ignore(x => x.VeTodo);
            e.Ignore(x => x.EsAdmin);
        });

        b.Entity<Paciente>(e =>
        {
            e.ToTable("pacientes");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).HasColumnName("id").ValueGeneratedOnAdd();
            e.Property(x => x.Apellidos).HasColumnName("apellidos");
            e.Property(x => x.Nombres).HasColumnName("nombres");
            e.Property(x => x.FechaNacimiento).HasColumnName("fecha_nacimiento");
            e.Property(x => x.Sexo).HasColumnName("sexo");
            e.Property(x => x.Celular).HasColumnName("celular");
            e.Property(x => x.Correo).HasColumnName("correo");
            e.Property(x => x.Domicilio).HasColumnName("domicilio");
            e.Property(x => x.Dni).HasColumnName("dni");
            e.Property(x => x.CreadoEn).HasColumnName("creado_en").ValueGeneratedOnAdd();
            e.Property(x => x.ActualizadoEn).HasColumnName("actualizado_en").ValueGeneratedOnAddOrUpdate();
            e.Ignore(x => x.NombreMostrado);
        });

        b.Entity<HistoriaClinica>(e =>
        {
            e.ToTable("historias_clinicas");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).HasColumnName("id").ValueGeneratedOnAdd();
            e.Property(x => x.Numero).HasColumnName("numero").ValueGeneratedOnAdd();
            e.Property(x => x.Formato).HasColumnName("formato");
            e.Property(x => x.Tipo).HasColumnName("tipo");
            e.Property(x => x.FechaRegistro).HasColumnName("fecha_registro");
            e.Property(x => x.HoraRegistro).HasColumnName("hora_registro");
            e.Property(x => x.PacienteId).HasColumnName("paciente_id");
            e.Property(x => x.OperadorId).HasColumnName("operador_id");
            e.Property(x => x.OperadorNombre).HasColumnName("operador_nombre");
            e.Property(x => x.Estado).HasColumnName("estado");
            e.Property(x => x.SeccionActual).HasColumnName("seccion_actual");
            e.Property(x => x.Avance).HasColumnName("avance");
            e.Property(x => x.Datos).HasColumnName("datos").HasColumnType("json");
            e.Property(x => x.CreadoEn).HasColumnName("creado_en").ValueGeneratedOnAdd();
            e.Property(x => x.ActualizadoEn).HasColumnName("actualizado_en").ValueGeneratedOnAddOrUpdate();
            e.Property(x => x.FinalizadaEn).HasColumnName("finalizada_en");
            e.Ignore(x => x.NumeroMostrado);

            e.HasOne(x => x.Paciente).WithMany(p => p.Historias).HasForeignKey(x => x.PacienteId);
            e.HasOne(x => x.Operador).WithMany().HasForeignKey(x => x.OperadorId);
            e.HasMany(x => x.Firmas).WithOne().HasForeignKey(x => x.HistoriaId);
            e.HasMany(x => x.Documentos).WithOne().HasForeignKey(x => x.HistoriaId);
        });

        b.Entity<Firma>(e =>
        {
            e.ToTable("firmas");
            e.HasKey(x => new { x.HistoriaId, x.Firmante });
            e.Property(x => x.HistoriaId).HasColumnName("historia_id");
            e.Property(x => x.Firmante).HasColumnName("firmante");
            e.Property(x => x.Ruta).HasColumnName("ruta");
            e.Property(x => x.Nombre).HasColumnName("nombre");
            e.Property(x => x.FirmadoPor).HasColumnName("firmado_por");
            e.Property(x => x.FirmadoEn).HasColumnName("firmado_en");
        });

        b.Entity<Documento>(e =>
        {
            e.ToTable("documentos");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).HasColumnName("id").ValueGeneratedOnAdd();
            e.Property(x => x.HistoriaId).HasColumnName("historia_id");
            e.Property(x => x.Version).HasColumnName("version");
            e.Property(x => x.Ruta).HasColumnName("ruta");
            e.Property(x => x.TamanoBytes).HasColumnName("tamano_bytes");
            e.Property(x => x.GeneradoPor).HasColumnName("generado_por");
            e.Property(x => x.GeneradoEn).HasColumnName("generado_en").ValueGeneratedOnAdd();
        });

        b.Entity<Centro>(e =>
        {
            e.ToTable("centro");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
            e.Property(x => x.Nombre).HasColumnName("nombre");
            e.Property(x => x.Logo).HasColumnName("logo");
            e.Property(x => x.LogoRuta).HasColumnName("logo_ruta");
            e.Property(x => x.LogoTipo).HasColumnName("logo_tipo");
            e.Property(x => x.ActualizadoEn).HasColumnName("actualizado_en");
        });

        b.Entity<AnotacionPdf>(e =>
        {
            e.ToTable("anotaciones_pdf");
            e.HasKey(x => x.HistoriaId);
            e.Property(x => x.HistoriaId).HasColumnName("historia_id");
            e.Property(x => x.Datos).HasColumnName("datos").HasColumnType("json");
            e.Property(x => x.ActualizadoPor).HasColumnName("actualizado_por");
            e.Property(x => x.ActualizadoEn).HasColumnName("actualizado_en");
        });

        b.Entity<Sesion>(e =>
        {
            e.ToTable("sesiones");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
            e.Property(x => x.OperadorId).HasColumnName("operador_id");
            e.Property(x => x.TokenHash).HasColumnName("token_hash");
            e.Property(x => x.CreadaEn).HasColumnName("creada_en");
            e.Property(x => x.ExpiraEn).HasColumnName("expira_en");
            e.Property(x => x.RevocadaEn).HasColumnName("revocada_en");
        });

        b.Entity<Archivo>(e =>
        {
            e.ToTable("archivos");
            e.HasKey(x => x.Ruta);
            e.Property(x => x.Ruta).HasColumnName("ruta");
            e.Property(x => x.Tipo).HasColumnName("tipo");
            e.Property(x => x.Contenido).HasColumnName("contenido").HasColumnType("longblob");
            e.Property(x => x.Tamano).HasColumnName("tamano");
            e.Property(x => x.CreadoEn).HasColumnName("creado_en");
        });
    }
}
