using Microsoft.EntityFrameworkCore;

namespace OdontoClinic.Api.Datos;

/// <summary>
/// Mapea las tablas creadas por supabase/migrations. El esquema lo gobierna Supabase,
/// por eso aquí no se usan migraciones de EF.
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

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<Operador>(e =>
        {
            e.ToTable("operadores");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).HasColumnName("id");
            e.Property(x => x.NombreCompleto).HasColumnName("nombre_completo");
            e.Property(x => x.Usuario).HasColumnName("usuario");
            e.Property(x => x.Correo).HasColumnName("correo");
            e.Property(x => x.Rol).HasColumnName("rol");
            e.Property(x => x.Activo).HasColumnName("activo");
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
            e.Property(x => x.Datos).HasColumnName("datos").HasColumnType("jsonb");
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
            e.Property(x => x.Datos).HasColumnName("datos").HasColumnType("jsonb");
            e.Property(x => x.ActualizadoPor).HasColumnName("actualizado_por");
            e.Property(x => x.ActualizadoEn).HasColumnName("actualizado_en");
        });
    }
}
