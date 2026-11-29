# OdontoClinic

Sistema para llenar las historias clínicas odontológicas (formato del adulto F01-PROD-01 y del niño F-PROD-01.02.V1)
punto por punto y descargar el PDF listo. Basado en el diseño «OdontoClinic — Diseño del sistema».

| Capa | Tecnología | Carpeta |
|---|---|---|
| Base de datos | MySQL 8.4 | `mysql/` |
| API (datos, usuarios, sesiones y archivos) | .NET 10 (Minimal APIs, EF Core + MySql.EntityFrameworkCore, QuestPDF) | `api/` |
| Frontend | Angular 22 + Tailwind CSS 4 | `frontend/` |

```
Angular ──(usuario y contraseña)──► API .NET 10 ──► MySQL 8.4 (solo accesible desde el servidor)
   ◄── token de acceso (JWT, 1 h) + refresh token (se renueva solo)
```

Todo pasa por la API: el frontend nunca habla con la base de datos.
- Contraseñas con bcrypt (`operadores.clave_hash`); de los refresh tokens solo se guarda su hash SHA-256.
- Firmas, logo y PDF archivados en la tabla `archivos`: un solo respaldo de la base lo guarda todo.
- `supabase/migrations/` queda como historial de la versión anterior; para pasar los datos usa `herramientas/migrar-a-mysql`.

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

- **8. Firmas**: el paciente (o el apoderado), el operador y el docente firman en la pantalla con el dedo, un lápiz o el mouse. Las firmas se guardan como PNG en la base de datos y aparecen en la última página del PDF. El docente puede firmar incluso después de finalizar; en ese caso se archiva una nueva versión del PDF.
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

### 1. MySQL

Instala MySQL 8.4 y crea la base con `mysql/esquema.sql` (se puede ejecutar varias veces):

```bash
mysql -u root -p < mysql/esquema.sql
```

En el servidor Windows, `herramientas/servidor/instalar-mysql.ps1` lo hace todo: instala MySQL como servicio,
con poca memoria y solo en 127.0.0.1, crea la base y un usuario propio, y programa un respaldo diario.

### 2. API (.NET 10)

```bash
cd api/OdontoClinic.Api
dotnet user-secrets set "ConnectionStrings:MySql" "Server=127.0.0.1;Port=3306;Database=odontoclinic;User=odontoclinic;Password=TU_CLAVE;SslMode=Disabled"
dotnet user-secrets set "Auth:ClaveJwt" "una-clave-aleatoria-de-al-menos-32-caracteres"
dotnet run --launch-profile http          # http://localhost:5098
dotnet run -- crear-admin tu.usuario "TuClave123" "Tu Nombre"   # primer administrador
```

- `Auth:ClaveJwt` firma los tokens: aleatoria, de 32 caracteres o más, y nunca en git ni en el frontend.
- `Auth:RegistroAbierto` (por defecto `true`) deja que cualquiera cree su cuenta de operador. Ponlo en `false` para que solo el administrador cree usuarios.
- `crear-admin` también sirve para restablecer la contraseña de un administrador desde la consola del servidor.
- Los usuarios creados sin correo reciben uno interno (`usuario@usuarios.odontoclinic.local`) e ingresan con su nombre de usuario.
- El ingreso admite 10 intentos por minuto por IP. Al desactivar a un usuario o restablecer su contraseña, se cierran sus sesiones.
- En desarrollo, la especificación OpenAPI está en `/openapi/v1.json`.

### Pasar los datos desde Supabase

`herramientas/migrar-a-mysql` copia usuarios (con sus contraseñas, que siguen sirviendo), pacientes, historias,
firmas, PDF archivados, anotaciones, el centro y su logo. Solo lee Supabase y se puede ejecutar varias veces
(agrega o actualiza lo nuevo); al final compara cuántos registros hay en cada lado.

```bash
cd herramientas/migrar-a-mysql
dotnet run                     # pide las cadenas de Supabase y MySQL, la URL y la clave secreta de Supabase
dotnet run -- --verificar      # solo compara
```

### 3. Frontend (Angular 22)

Requiere Node 22.22+ o 24.15+.

```bash
cd frontend
# src/environments/environment.development.ts apunta a la API local (http://localhost:5098/api)
npm install
npm start                                 # http://localhost:4200
```

## Publicar

Todo va en un solo repositorio, pero cada parte se publica en un servicio distinto:

| Parte | Dónde | Cómo |
|---|---|---|
| Base de datos | MySQL 8.4 en el mismo servidor de la API | `herramientas/servidor/instalar-mysql.ps1` |
| API (.NET 10) | Servidor Windows con IIS (o Docker) | Hosting Bundle de .NET 10; `api/Dockerfile` si usas contenedores. Vercel no ejecuta .NET. |
| Frontend (Angular) | Vercel | `frontend/vercel.json`. |

### API

Configura en `appsettings.Production.json` (o variables de entorno `ConnectionStrings__MySql`, `Auth__ClaveJwt`, `Cors__Origenes__0`):
la cadena de MySQL, la clave de los tokens y la URL del frontend. Comprueba que `https://tu-api…/salud` responda.

### Frontend (Vercel)

1. *Add New › Project*, importa el repositorio y pon *Root Directory* en `frontend`. El resto lo toma de `vercel.json`.
2. Variables de entorno (se usan al compilar, en `scripts/entorno.mjs`):
   - `API_URL` (opcional): `https://tu-api…/api`. Sin ella se usa la de `src/environments/environment.ts`.
3. Cada push a `main` vuelve a publicar.

## Usuarios y roles

| Rol | Puede |
|---|---|
| operador | Llenar y ver sus propias historias; firmar como paciente u operador |
| docente | Ver todas las historias, firmar como docente (incluso si están finalizadas) y reabrirlas |
| admin | Todo lo anterior y gestionar usuarios en **Usuarios** |

**Superadministradora:** el usuario `mariela.llaque` ya está creado con rol admin (su contraseña no se guarda en el repositorio).

**Otro administrador**: créalo desde **Usuarios** con rol admin, o en el servidor con
`dotnet OdontoClinic.Api.dll crear-admin tu.usuario "TuClave123"`.

Al desactivar a alguien, sus sesiones abiertas se cierran y ya no puede ingresar.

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
| POST | `/api/auth/refrescar` | Renueva el token de acceso con el refresh token |
| POST | `/api/auth/salir` | Cierra la sesión (revoca el refresh token) |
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
