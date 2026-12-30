FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY SankalpReader.slnx ./
COPY src/SankalpReader.Api/SankalpReader.Api.csproj src/SankalpReader.Api/
RUN dotnet restore src/SankalpReader.Api/SankalpReader.Api.csproj

COPY src/SankalpReader.Api/ src/SankalpReader.Api/
RUN dotnet publish src/SankalpReader.Api/SankalpReader.Api.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app

COPY --from=build --chown=$APP_UID:$APP_UID /app/publish .
USER $APP_UID

ENV ASPNETCORE_ENVIRONMENT=Production
ENV PORT=8080
EXPOSE 8080

ENTRYPOINT ["dotnet", "SankalpReader.Api.dll"]
