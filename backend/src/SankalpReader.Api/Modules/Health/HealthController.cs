using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using SankalpReader.Api.Common.Configuration;
using SankalpReader.Api.Infrastructure.Persistence;

namespace SankalpReader.Api.Modules.Health;

[ApiController]
[Route("api/health")]
public sealed class HealthController : ControllerBase
{
    private readonly IWebHostEnvironment _env;
    private readonly AppDbContext _db;
    private readonly R2Options _r2Options;

    public HealthController(IWebHostEnvironment env, AppDbContext db, IOptions<R2Options> r2Options)
    {
        _env = env;
        _db = db;
        _r2Options = r2Options.Value;
    }

    /// <summary>
    /// Basic liveness check for Cloud Run and frontend connectivity.
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(HealthResponse), StatusCodes.Status200OK)]
    public ActionResult<HealthResponse> Get()
    {
        var dbMode = _db.Database.IsInMemory() ? "in-memory" : "postgresql";
        var storageMode = _r2Options.IsConfigured ? "cloudflare-r2" : "local-disk";

        return Ok(new HealthResponse(
            Status: "ok",
            Service: "SankalpReader.Api",
            Environment: _env.EnvironmentName,
            DatabaseMode: dbMode,
            StorageMode: storageMode,
            TimestampUtc: DateTimeOffset.UtcNow
        ));
    }

    /// <summary>
    /// Verifies database connectivity (Neon PostgreSQL or temporary InMemory store).
    /// </summary>
    [HttpGet("db")]
    public async Task<IActionResult> CheckDatabase(CancellationToken cancellationToken)
    {
        var canConnect = await _db.Database.CanConnectAsync(cancellationToken);
        if (!canConnect)
        {
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new
            {
                status = "unhealthy",
                database = "unreachable"
            });
        }

        return Ok(new
        {
            status = "ok",
            database = _db.Database.IsInMemory() ? "in-memory" : "connected",
            timestampUtc = DateTimeOffset.UtcNow
        });
    }
}

public sealed record HealthResponse(
    string Status,
    string Service,
    string Environment,
    string DatabaseMode,
    string StorageMode,
    DateTimeOffset TimestampUtc
);
