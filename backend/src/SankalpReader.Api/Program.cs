using System.Text;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.IdentityModel.Tokens;
using SankalpReader.Api.Common.Configuration;
using SankalpReader.Api.Common.Middleware;
using SankalpReader.Api.Infrastructure.Email;
using SankalpReader.Api.Infrastructure.Persistence;
using SankalpReader.Api.Infrastructure.Persistence.Entities;
using SankalpReader.Api.Infrastructure.Storage;
using SankalpReader.Api.Interfaces;
using SankalpReader.Api.Modules.Auth;
using SankalpReader.Api.Modules.Billing;
using SankalpReader.Api.Repositories;
using Serilog;

Log.Logger = new LoggerConfiguration()
    .WriteTo.Console()
    .CreateBootstrapLogger();

try
{
    var builder = WebApplication.CreateBuilder(args);

    var port = Environment.GetEnvironmentVariable("PORT");
    if (!string.IsNullOrWhiteSpace(port))
    {
        builder.WebHost.UseUrls($"http://0.0.0.0:{port}");
    }

    builder.Host.UseSerilog((context, services, configuration) =>
        configuration
            .ReadFrom.Configuration(context.Configuration)
            .ReadFrom.Services(services)
            .Enrich.FromLogContext()
            .WriteTo.Console());

    var sentryDsn = builder.Configuration["Sentry:Dsn"];
    if (!string.IsNullOrWhiteSpace(sentryDsn))
    {
        builder.WebHost.UseSentry(options =>
        {
            options.Dsn = sentryDsn;
            options.TracesSampleRate = 0.1;
            options.Environment = builder.Environment.EnvironmentName;
        });
    }

    // Strongly-typed configuration options
    builder.Services.Configure<PlanLimitsOptions>(builder.Configuration.GetSection(PlanLimitsOptions.SectionName));
    builder.Services.Configure<AdminOptions>(builder.Configuration.GetSection(AdminOptions.SectionName));
    builder.Services.Configure<JwtOptions>(builder.Configuration.GetSection(JwtOptions.SectionName));
    builder.Services.Configure<R2Options>(builder.Configuration.GetSection(R2Options.SectionName));
    builder.Services.Configure<ResendOptions>(builder.Configuration.GetSection(ResendOptions.SectionName));
    builder.Services.Configure<BrevoOptions>(builder.Configuration.GetSection(BrevoOptions.SectionName));
    builder.Services.Configure<SmtpOptions>(builder.Configuration.GetSection(SmtpOptions.SectionName));
    builder.Services.Configure<GoogleAuthOptions>(builder.Configuration.GetSection(GoogleAuthOptions.SectionName));
    builder.Services.Configure<RazorpayOptions>(builder.Configuration.GetSection(RazorpayOptions.SectionName));

    // PostgreSQL (Neon / Local) via EF Core
    var connectionString = builder.Configuration.GetConnectionString("DefaultConnection");
    if (string.IsNullOrWhiteSpace(connectionString))
    {
        throw new InvalidOperationException("ConnectionStrings:DefaultConnection must be configured for PostgreSQL.");
    }

    builder.Services.AddDbContext<AppDbContext>(options =>
    {
        options.UseNpgsql(connectionString, npgsql =>
        {
            npgsql.EnableRetryOnFailure(maxRetryCount: 3);
        });
    });

    // Auth & JWT
    var jwtOptions = builder.Configuration.GetSection(JwtOptions.SectionName).Get<JwtOptions>() ?? new JwtOptions();
    var signingKey = JwtTokenService.ResolveSigningKey(jwtOptions, builder.Environment);

    builder.Services
        .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
        .AddJwtBearer(options =>
        {
            options.TokenValidationParameters = new TokenValidationParameters
            {
                ValidateIssuer = true,
                ValidateAudience = true,
                ValidateLifetime = true,
                ValidateIssuerSigningKey = true,
                ValidIssuer = jwtOptions.Issuer,
                ValidAudience = jwtOptions.Audience,
                IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(signingKey)),
                ClockSkew = TimeSpan.FromSeconds(30)
            };
            options.Events = new JwtBearerEvents
            {
                OnTokenValidated = async context =>
                {
                    var sub = context.Principal?.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value
                        ?? context.Principal?.FindFirst("sub")?.Value;
                    var sidRaw = context.Principal?.FindFirst("sid")?.Value;

                    if (!Guid.TryParse(sub, out var userId) || !Guid.TryParse(sidRaw, out var tokenSid))
                    {
                        context.Fail("Session identifier missing.");
                        return;
                    }

                    var db = context.HttpContext.RequestServices.GetRequiredService<AppDbContext>();
                    var userSession = await db.Users
                        .AsNoTracking()
                        .Where(u => u.Id == userId && !u.IsDeleted)
                        .Select(u => new { u.ActiveSessionId })
                        .FirstOrDefaultAsync(context.HttpContext.RequestAborted);

                    if (userSession is null || userSession.ActiveSessionId is null)
                    {
                        context.Fail("Session is no longer active.");
                        return;
                    }

                    if (userSession.ActiveSessionId.Value != tokenSid)
                    {
                        context.HttpContext.Items["AuthFailureCode"] = "SESSION_CONFLICT";
                        context.Fail("Signed in from another device.");
                    }
                },
                OnChallenge = async context =>
                {
                    if (context.HttpContext.Items.TryGetValue("AuthFailureCode", out var codeObj)
                        && codeObj is string code
                        && code == "SESSION_CONFLICT")
                    {
                        context.HandleResponse();
                        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                        context.Response.ContentType = "application/json";
                        await context.Response.WriteAsync(
                            "{\"code\":\"SESSION_CONFLICT\",\"error\":\"This account was opened on another device or browser. Only one active session is allowed per account.\"}");
                    }
                }
            };
        });

    builder.Services.AddAuthorization();

    // Rate limiting (in-memory per instance, no Redis required)
    builder.Services.AddRateLimiter(options =>
    {
        options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
        options.AddPolicy("auth", httpContext =>
            RateLimitPartition.GetFixedWindowLimiter(
                partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                factory: _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = 10,
                    Window = TimeSpan.FromMinutes(1),
                    QueueLimit = 0
                }));
        options.AddPolicy("refresh", httpContext =>
            RateLimitPartition.GetFixedWindowLimiter(
                partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                factory: _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = 60,
                    Window = TimeSpan.FromMinutes(1),
                    QueueLimit = 0
                }));
    });

    // Application services & repositories
    builder.Services.AddScoped(typeof(IRepository<>), typeof(Repository<>));
    builder.Services.AddScoped<IWorkspaceRepository, WorkspaceRepository>();
    builder.Services.AddScoped<IPasswordHasher<User>, PasswordHasher<User>>();
    builder.Services.AddScoped<JwtTokenService>();
    builder.Services.AddSingleton<EmailUsageTracker>();
    var brevoOptions = builder.Configuration.GetSection(BrevoOptions.SectionName).Get<BrevoOptions>() ?? new BrevoOptions();
    var smtpOptions = builder.Configuration.GetSection(SmtpOptions.SectionName).Get<SmtpOptions>() ?? new SmtpOptions();
    if (brevoOptions.IsConfigured)
    {
        builder.Services.AddHttpClient<IEmailService, BrevoEmailService>();
    }
    else if (smtpOptions.IsConfigured)
    {
        builder.Services.AddScoped<IEmailService, SmtpEmailService>();
    }
    else
    {
        builder.Services.AddHttpClient<IEmailService, ResendEmailService>();
    }
    builder.Services.AddHttpClient<GoogleOAuthService>();
    builder.Services.AddHttpClient<RazorpayService>();
    var r2Options = builder.Configuration.GetSection(R2Options.SectionName).Get<R2Options>() ?? new R2Options();
    if (r2Options.IsConfigured)
    {
        builder.Services.AddSingleton<IR2StorageService, R2StorageService>();
    }
    else
    {
        builder.Services.AddSingleton<IR2StorageService, LocalDiskR2StorageService>();
    }

    builder.Services.AddControllers();
    builder.Services.AddEndpointsApiExplorer();
    builder.Services.AddSwaggerGen(options =>
    {
        options.SwaggerDoc("v1", new()
        {
            Title = "Sankalp Reader API",
            Version = "v1",
            Description = "Modular monolith API for Sankalp Reader"
        });
    });

    var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
        ?? ["http://localhost:3000"];

    builder.Services.AddHttpContextAccessor();

    builder.Services.AddCors(options =>
    {
        options.AddPolicy("FrontendPolicy", policy =>
        {
            policy.WithOrigins(allowedOrigins)
                  .AllowAnyHeader()
                  .AllowAnyMethod()
                  .AllowCredentials();
        });
    });

    builder.Services.Configure<ForwardedHeadersOptions>(options =>
    {
        options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
        options.KnownIPNetworks.Clear();
        options.KnownProxies.Clear();
    });

    var app = builder.Build();

    using (var scope = app.Services.CreateScope())
    {
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await db.Database.MigrateAsync();
        await db.Database.ExecuteSqlRawAsync("""
            CREATE TABLE IF NOT EXISTS "SupportSuggestions" (
                "Id" uuid NOT NULL PRIMARY KEY,
                "UserId" uuid NULL,
                "SenderEmail" character varying(320) NULL,
                "SenderName" character varying(150) NULL,
                "Category" character varying(48) NOT NULL,
                "Message" character varying(2000) NOT NULL,
                "AttachmentFileName" character varying(256) NULL,
                "AttachmentDataUrl" text NULL,
                "Status" character varying(32) NOT NULL,
                "CreatedAtUtc" timestamp with time zone NOT NULL
            );
            CREATE INDEX IF NOT EXISTS "IX_SupportSuggestions_CreatedAtUtc" ON "SupportSuggestions" ("CreatedAtUtc");
            """);
    }

    app.UseForwardedHeaders();
    app.UseMiddleware<GlobalExceptionMiddleware>();
    app.UseSerilogRequestLogging();

    if (app.Environment.IsDevelopment() || builder.Configuration.GetValue<bool>("Swagger:Enabled"))
    {
        app.UseSwagger();
        app.UseSwaggerUI();
    }

    app.UseCors("FrontendPolicy");
    app.UseRateLimiter();
    app.UseAuthentication();
    app.UseAuthorization();
    app.MapControllers();

    app.Run();
}
catch (Exception ex)
{
    Log.Fatal(ex, "SankalpReader.Api terminated unexpectedly");
    throw;
}
finally
{
    Log.CloseAndFlush();
}
