# OdontoClinic

Sistema para llenar las historias clínicas odontológicas (formato del adulto F01-PROD-01 y del niño F-PROD-01.02.V1)
punto por punto y descargar el PDF listo. Basado en el diseño «OdontoClinic — Diseño del sistema».

| Capa | Tecnología | Carpeta |
|---|---|---|
| Base de datos y autenticación | Supabase (Postgres + Auth) | `supabase/` |
| API | .NET 10 (Minimal APIs, EF Core + Npgsql, QuestPDF) | `api/` |
| Frontend | Angular 22 + Tailwind CSS 4 | `frontend/` |

```
Angular ──(login)──► Supabase Auth
   │  access token (JWT)
   ▼
API .NET 10 ──(valida JWT con las claves del proyecto)──► Postgres de Supabase
```

El frontend usa Supabase **solo para mantener la sesión**; el ingreso con nombre de usuario lo resuelve la API. Los datos clínicos pasan siempre por la API,
y RLS está activado para que la clave pública no pueda leer pacientes ni historias.

## Pantallas

1. **Inicio — Historias clínicas**: borradores para continuar y listado con búsqueda.
2. **Nueva historia**: elegir formato (adulto o niño) y datos de apertura.
3. **Llenado punto por punto**: secciones a la izquierda, formulario y vista previa del PDF en vivo. Se guarda solo.
4. **Odontograma**: 5 caras por diente (vestibular, lingual/palatino, mesial, distal, oclusal/incisal) y varios hallazgos por pieza. Los hallazgos "por cara" (caries, restauración, sellante, fractura…) se pintan en la cara tocada; los de "toda la pieza" (corona, endodoncia, ausente, extracción, implante, prótesis…) marcan el diente. Rojo indica mal estado o por tratar y azul, buen estado o realizado. Hay detalle con nota por pieza, «Deshacer», y filtro permanente/temporal en el niño. El catálogo de hallazgos está en el JSON de cada formato.
5. **Revisión y PDF final**: lo que falta por sección, generar, descargar o imprimir el PDF.

### El PDF es el formato oficial

El PDF final **es el formato oficial**, con los datos escritos encima en azul:

- `api/OdontoClinic.Api/Formatos/Plantillas/adulto.pdf`: 10 hojas.
- `nino.pdf`: 20 hojas.

Cómo queda cada dato:

- **Textos**: en su renglón o celda. Si no caben, la letra se achica o el texto se reparte en los renglones del papel.
- **Opciones**: encerradas en un óvalo. Las casillas «□» y las celdas de «Marcar con X» llevan una X.
- **Odontogramas**: el *inicial* (hoja 4 en ambos formatos) y el *de evolución* (hoja 9 del adulto, 19 del niño) se dibujan sobre los dientes del formato, con caras pintadas, X, círculos y líneas de raíz. Las siglas van en la casilla de cada pieza.
  - Los de evolución son **opcionales** y se pueden agregar los que hagan falta («Agregar evolución»), cada uno con su fecha.
  - Se ordenan del más antiguo al más reciente, y cada uno sale en su propia copia de la hoja de evolución, en ese orden. Por ejemplo, con 3 evoluciones el adulto tiene 12 hojas.
  - Si no hay ninguno, la hoja sale en blanco, sin la firma del docente, y no impide finalizar.
  - Las copias de la hoja conservan el número impreso en el papel (por ejemplo, «9»).
  - Las anotaciones dibujadas en **Anotar PDF** van por número de hoja. Si después se agrega una evolución, las hojas siguientes se corren: conviene anotar al final.
- **Firmas**: la del operador y la del docente, sobre sus líneas.
- **Pie de cada hoja**: N° de HC, paciente y operador.

El formulario tiene las mismas secciones y preguntas que el papel; en el niño son las 91 preguntas de la anamnesis. La vista previa muestra la hoja real.

**Dos versiones del odontograma.** En la revisión se elige una:

- *Oficial*: la hoja del formato, marcada.
- *Digital*: el odontograma de 5 caras con el detalle por pieza, en lugar de esa hoja.
- *Ambos*: las dos, una después de la otra.

La elección vale para los dos odontogramas. Con *Ambos* el PDF suma una hoja por cada odontograma con datos.

En la API: `GET /api/historias/{id}/pdf?odontograma=oficial|nuevo|ambos`. El PDF que se archiva al finalizar usa la versión oficial.

**Otro centro u otro logo.** En **Centro y logo** (solo administradores) se escribe el nombre del centro y se elige el logo de todas las hojas:

- *Original*: el del formato.
- *Logo del centro*: un PNG o JPG que se sube ahí, en el mismo recuadro del logo original.
- *Sin logo*.

El logo se guarda en Storage (`centro/logo-….png`). Su ubicación en cada hoja la detecta `construir.mjs` en el PDF oficial.

Además:

- **8. Firmas**: el paciente (o el apoderado), el operador y el docente firman en la pantalla con el dedo, un lápiz o el mouse. Las firmas se guardan como PNG en Supabase Storage y aparecen en la última página del PDF. El docente puede firmar incluso después de finalizar; en ese caso se archiva una nueva versión del PDF.
- **Ingreso con usuario**: nombre de usuario (o correo) y contraseña, registro de operadores, **Mi cuenta** (nombre y contraseña) y **Usuarios** para administradores (crear, cambiar rol, desactivar y restablecer contraseña).
- **Archivos**: al finalizar, el PDF se guarda en Storage (`pdfs/<historia>/HC-000123-v1.pdf`) y la revisión muestra la lista de versiones.
- **Anotar PDF** (desde la revisión): rectángulos, elipses, líneas, flechas, lápiz, resaltador, textos y cuadros de texto sobre cualquier página. Se mueven, agrandan y giran; tienen color, grosor, relleno, deshacer y zoom. Se guardan solas como capa aparte (`anotaciones_pdf`, en puntos PDF), y **Exportar PDF anotado** las deja dentro del archivo. En celular, la herramienta «Desplazar» mueve la hoja sin dibujar.
- **Pacientes** (se crean solos con la filiación) y **Formatos**.
- **Temas de color** (en Mi cuenta): Turquesa, Rosa claro, Rosa oscuro, Azul, Lavanda y Grafito. Se guardan en cada navegador; el PDF no cambia.

### Celular, tablet y laptop

- **Laptop y tablet horizontal (1024 px o más)**: lista de secciones a la izquierda y vista previa del PDF a la derecha, que se actualiza mientras escribes.
- **Celular y tablet vertical**: la lista de secciones se pliega en un selector («Sección 3 de 10»), las tablas pasan a tarjetas, el odontograma pone los cuadrantes uno debajo del otro y el botón **Ver PDF** abre el PDF real en el visor del teléfono.
- El botón **Ver PDF** está en todas las pantallas del formulario y guarda lo pendiente antes de abrir el PDF.

## Puesta en marcha

### 1. Supabase

1. Crea un proyecto en <https://supabase.com>.
2. En **SQL Editor**, ejecuta en este orden (o `supabase db push` si usas la CLI):
   1. `supabase/migrations/20261128000000_esquema_inicial.sql`
   2. `supabase/migrations/20261128010000_usuarios_firmas_archivos.sql`: usuarios, firmas, PDF archivados y el bucket privado `odontoclinic`.
   3. `supabase/migrations/20261128020000_paciente_dni.sql`: DNI único por paciente. Si se escribe un DNI que ya existe, la historia se vincula a esa ficha en vez de duplicar al paciente.
   4. `supabase/migrations/20261128030000_anotaciones_pdf.sql`: anotaciones dibujadas sobre el PDF.
   5. `supabase/migrations/20261128040000_centro.sql`: nombre del centro y logo del PDF.
   6. `supabase/migrations/20261128050000_rol_seguro.sql`: el rol se toma de `app_metadata`, que solo escribe el servidor (corrige que alguien pudiera darse rol de administrador al registrarse).
3. Toma estos datos de **Project Settings**:
   - **API Keys**: la clave pública (*publishable* o *anon*) para el frontend, y la **clave secreta** (*secret* o *service_role*) solo para la API.
   - **Database › Connect**: la cadena de conexión (*Session pooler*, puerto 5432).
4. Opcional: en **Authentication › Sign In / Providers** desactiva *Confirm email* para pruebas locales.

### 2. API (.NET 10)

```bash
cd api/OdontoClinic.Api
dotnet user-secrets set "ConnectionStrings:Supabase" "Host=aws-0-XX.pooler.supabase.com;Port=5432;Database=postgres;Username=postgres.TU_REF;Password=TU_CLAVE;SSL Mode=Require"
dotnet user-secrets set "Supabase:Url" "https://TU_REF.supabase.co"
dotnet user-secrets set "Supabase:SecretKey" "sb_secret_..."   # nunca en el frontend ni en git
dotnet run --launch-profile http          # http://localhost:5098
```

- Los tokens se validan con las claves públicas del proyecto (`/auth/v1/.well-known/jwks.json`).
  Si tu proyecto aún usa el secreto JWT antiguo (HS256), configura también `Supabase:JwtSecret`.
- En producción usa variables de entorno: `ConnectionStrings__Supabase`, `Supabase__Url`, `Supabase__SecretKey`, `Cors__Origenes__0`.
- `Supabase:RegistroAbierto` (por defecto `true`) deja que cualquiera cree su cuenta de operador. Ponlo en `false` para que solo el administrador cree usuarios.
- Los usuarios creados sin correo reciben uno interno (`usuario@usuarios.odontoclinic.local`) e ingresan con su nombre de usuario.
- El ingreso admite 10 intentos por minuto por IP.
- En desarrollo, la especificación OpenAPI está en `/openapi/v1.json`.

### 3. Frontend (Angular 22)

Requiere Node 22.22+ o 24.15+.

```bash
cd frontend
# Edita src/environments/environment.development.ts con la URL y la clave pública de Supabase
npm install
npm start                                 # http://localhost:4200
```

## Publicar

Todo va en un solo repositorio, pero cada parte se publica en un servicio distinto:

| Parte | Dónde | Cómo |
|---|---|---|
| Base de datos, usuarios y archivos | Supabase | Ejecuta las migraciones de `supabase/migrations/` en orden. |
| API (.NET 10) | Render, Railway, Fly.io o Azure (con Docker) | `api/Dockerfile`. Vercel no ejecuta .NET. |
| Frontend (Angular) | Vercel | `frontend/vercel.json`. |

### API (por ejemplo, en Render)

1. *New › Web Service*, conecta el repositorio, *Root Directory* `api`, *Runtime* Docker.
2. Variables de entorno:
   - `ConnectionStrings__Supabase`: cadena del *Session pooler*.
   - `Supabase__Url`: `https://TU_REF.supabase.co`.
   - `Supabase__SecretKey`: la clave secreta (solo aquí).
   - `Cors__Origenes__0`: la URL del frontend en Vercel, por ejemplo `https://odontoclinic.vercel.app`.
3. Comprueba que `https://tu-api…/salud` responda.

### Frontend (Vercel)

1. *Add New › Project*, importa el repositorio y pon *Root Directory* en `frontend`. El resto lo toma de `vercel.json`.
2. Variables de entorno (se usan al compilar, en `scripts/entorno.mjs`):
   - `SUPABASE_URL`.
   - `SUPABASE_KEY`: la clave **pública** (publishable/anon). El script rechaza la secreta.
   - `API_URL`: `https://tu-api…/api`.
3. Cada push a `main` vuelve a publicar.

Al final, agrega la URL de Vercel en Supabase: *Authentication › URL Configuration › Site URL*.

## Usuarios y roles

| Rol | Puede |
|---|---|
| operador | Llenar y ver sus propias historias; firmar como paciente u operador |
| docente | Ver todas las historias, firmar como docente (incluso si están finalizadas) y reabrirlas |
| admin | Todo lo anterior y gestionar usuarios en **Usuarios** |

**Superadministradora:** el usuario `mariela.llaque` ya está creado con rol admin (su contraseña no se guarda en el repositorio).

**Otro administrador**: regístrate desde la pantalla de ingreso y luego ejecuta en el SQL Editor:

```sql
update public.operadores set rol = 'admin' where usuario = 'tu.usuario';
```

A partir de ahí, crea los demás usuarios en **Usuarios**. Al desactivar a alguien, también queda bloqueado en Supabase Auth.

## Cambiar los campos de un formato o su ubicación en el PDF

Los formatos y los mapas del PDF se generan con los archivos de `herramientas/formatos/`:

- `adulto.mjs` y `nino.mjs`: cada campo y su lugar en la hoja oficial. El lugar se busca por la etiqueta impresa, por ejemplo «a continuación de `Apellidos:`» o «las casillas □ después de `¿Tomó vitaminas?`».
- `datos/dientes-*.json`: la corona y la casilla de cada pieza en la hoja del odontograma.

Para regenerarlos, ejecuta `node herramientas/formatos/construir.mjs` (antes, `npm install` en `frontend/`). Escribe `Formatos/<id>.json` y `Formatos/Plantillas/<id>.mapa.json`.

Si cambia el formato en papel:

1. Reemplaza el PDF en `Plantillas/`.
2. Ajusta las etiquetas en el `.mjs`.
3. Vuelve a generar.

### Formato del JSON

Los campos viven en `api/OdontoClinic.Api/Formatos/adulto.json` y `nino.json`. Esos archivos se usan
para dibujar el formulario, calcular lo pendiente y generar el PDF. Para agregar un campo, edita el JSON
y reinicia la API; no hace falta tocar la base de datos, porque las respuestas se guardan en
`historias_clinicas.datos` (jsonb).

Tipos de campo: `texto`, `area`, `fecha`, `hora`, `numero`, `tel`, `correo`, `opcion` (una),
`multiple` (varias), `tabla` (filas con columnas), `edad` (se calcula), `titulo` (subtítulo).
Con `"requerido": true`, el campo aparece como pendiente en la revisión. Con `"pagina"` en la sección,
esta empieza en una nueva hoja del PDF.

## Endpoints

| Método | Ruta | Uso |
|---|---|---|
| POST | `/api/auth/ingresar` | Ingreso con usuario o correo (sin sesión) |
| POST | `/api/auth/registro` | Crear cuenta de operador (si el registro está abierto) |
| GET/PUT | `/api/me` | Mi cuenta |
| POST | `/api/me/clave` | Cambiar mi contraseña |
| GET/POST | `/api/usuarios` | Listar y crear usuarios (admin) |
| PUT | `/api/usuarios/{id}` | Nombre, rol y activo (admin) |
| POST | `/api/usuarios/{id}/clave` | Restablecer contraseña (admin) |
| GET/PUT/DELETE | `/api/historias/{id}/firmas/{firmante}` | Ver, guardar (PNG) o quitar una firma |
| GET | `/api/historias/{id}/documentos` | Versiones archivadas del PDF |
| GET | `/api/historias/{id}/documentos/{docId}` | Descargar una versión |
| GET | `/api/formatos`, `/api/formatos/{id}` | Formatos y sus campos |
| GET | `/api/historias?buscar=&estado=` | Listado |
| POST | `/api/historias` | Crear (formato, tipo, fecha, hora, operador) |
| GET | `/api/historias/{id}` | Detalle con respuestas |
| PUT | `/api/historias/{id}/datos` | Guardar borrador |
| POST | `/api/historias/{id}/finalizar` | Cerrar (422 si falta algo) |
| POST | `/api/historias/{id}/reabrir` | Reabrir (docente/admin) |
| GET | `/api/historias/{id}/pdf` | PDF |
| DELETE | `/api/historias/{id}` | Eliminar borrador |
| GET | `/api/pacientes?buscar=` | Pacientes |
| GET/PUT | `/api/centro` | Nombre del centro y logo del PDF (`original`, `otro`, `ninguno`; cambiar: admin) |
| GET/PUT | `/api/centro/logo` | Ver o subir el logo (PNG o JPG, hasta 1 MB; subir: admin) |

## Pendiente

- El papel no tiene espacio para la firma del paciente ni del apoderado. El DNI y la fecha de nacimiento se piden en el formulario (sirven para vincular pacientes y calcular la edad), pero en el niño solo se imprime la edad.
- Las secciones sin campos obligatorios no impiden finalizar; cuentan en el avance cuando tienen algún dato.
- QuestPDF usa la licencia Community, gratuita para organizaciones con ingresos anuales menores a 1 M USD.
