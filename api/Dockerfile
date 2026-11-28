# API de OdontoClinic (.NET 10). Construir desde la carpeta api/:
#   docker build -t odontoclinic-api .
#   docker run -p 8080:8080 -e ConnectionStrings__Supabase=... -e Supabase__Url=... -e Supabase__SecretKey=... -e Cors__Origenes__0=https://tu-app.vercel.app odontoclinic-api
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS compilar
WORKDIR /src
COPY OdontoClinic.slnx ./
COPY OdontoClinic.Api/OdontoClinic.Api.csproj OdontoClinic.Api/
RUN dotnet restore OdontoClinic.Api/OdontoClinic.Api.csproj
COPY OdontoClinic.Api/ OdontoClinic.Api/
RUN dotnet publish OdontoClinic.Api/OdontoClinic.Api.csproj -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=compilar /app ./
ENV ASPNETCORE_ENVIRONMENT=Production
EXPOSE 8080
# Render, Railway y Fly.io indican el puerto en $PORT; si no, 8080.
CMD ["sh", "-c", "ASPNETCORE_URLS=http://+:${PORT:-8080} exec dotnet OdontoClinic.Api.dll"]
