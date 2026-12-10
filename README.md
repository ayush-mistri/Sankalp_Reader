# Sankalp Reader

> "Turn everything you read into notes you actually remember."

## Tech Stack
- **Frontend:** Next.js (App Router) + TypeScript + Tailwind CSS (PWA)
- **Backend:** ASP.NET Core Web API (.NET 10 LTS), modular monolith
- **Database:** PostgreSQL (Neon) + Entity Framework Core
- **Storage:** Cloudflare R2 (private bucket, presigned URLs)
- **Hosting:** Google Cloud Run (separate frontend & backend containers)

---

## Local Setup

### 1. Apply Neon Database Migration
Set your Neon **direct** connection string (without `-pooler`) when running EF Core migrations:

```powershell
$env:ConnectionStrings__DefaultConnection="Host=your-neon-direct-host.aws.neon.tech;Database=neondb;Username=neondb_owner;Password=your_password;SSL Mode=Require"
dotnet ef database update --project backend/src/SankalpReader.Api
```

For app runtime, use Neon's **pooled** (`-pooler`) connection string in `backend/src/SankalpReader.Api/appsettings.Development.json` (git-ignored if you use `appsettings.Local.json` or env vars).

### 2. Configure Cloudflare R2 CORS (Private Bucket)
In Cloudflare R2 -> Bucket Settings -> CORS Policy, allow `PUT` and `GET` from localhost and your Cloud Run frontend URL:

```json
[
  {
    "AllowedOrigins": [
      "http://localhost:3000",
      "https://YOUR-FRONTEND-SERVICE.run.app"
    ],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedHeaders": ["Content-Type"],
    "MaxAgeSeconds": 3600
  }
]
```

### 3. Run Locally
**Backend (Terminal 1):**
```powershell
dotnet run --project backend/src/SankalpReader.Api --urls http://localhost:5000
```
- Health check: `http://localhost:5000/api/health`
- DB check: `http://localhost:5000/api/health/db`
- Swagger UI: `http://localhost:5000/swagger`

**Frontend (Terminal 2):**
```powershell
npm --prefix frontend run dev
```
- App: `http://localhost:3000`
- Requests to `/api/*` are proxied to `BACKEND_URL` (default `http://localhost:5000`) via `next.config.ts` so `HttpOnly` refresh cookies stay first-party without a custom domain.

---

## Cloud Run Deployment (No Custom Domain Required)

### 1. Deploy Backend Container
```bash
gcloud run deploy sankalp-api \
  --source ./backend \
  --region asia-south1 \
  --allow-unauthenticated \
  --port 8080 \
  --min-instances 0 \
  --set-env-vars "ASPNETCORE_ENVIRONMENT=Production,Swagger__Enabled=false,Resend__DevConsoleFallback=false"
```
Set your secrets (`ConnectionStrings__DefaultConnection`, `Jwt__SigningKey`, `R2__AccountId`, `R2__AccessKeyId`, `R2__SecretAccessKey`, `R2__BucketName`, `Resend__ApiKey`, `Resend__AppBaseUrl`) in Cloud Run Variables & Secrets.

### 2. Deploy Frontend Container
Pass the backend Cloud Run URL as `BACKEND_URL` (both at build time for `next.config.ts` rewrites and runtime):

```bash
gcloud run deploy sankalp-web \
  --source ./frontend \
  --region asia-south1 \
  --allow-unauthenticated \
  --port 8080 \
  --min-instances 0 \
  --set-build-env-vars "BACKEND_URL=https://sankalp-api-XXXX.a.run.app" \
  --set-env-vars "BACKEND_URL=https://sankalp-api-XXXX.a.run.app"
```

After deploying `sankalp-web`, update:
1. Backend `Resend__AppBaseUrl` and `Cors__AllowedOrigins__0` to `https://sankalp-web-XXXX.a.run.app`.
2. Cloudflare R2 CORS `AllowedOrigins` to include `https://sankalp-web-XXXX.a.run.app`.
