using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using SankalpReader.Api.Common.Configuration;
using SankalpReader.Api.Common.Security;
using SankalpReader.Api.Infrastructure.Persistence;

namespace SankalpReader.Api.Modules.Admin;

[ApiController]
[Authorize]
[Route("api/admin")]
public sealed class AdminController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly IWebHostEnvironment _env;
    private readonly AdminOptions _adminOptions;
    private readonly R2Options _r2Options;
    private readonly ResendOptions _resendOptions;
    private readonly GoogleAuthOptions _googleOptions;

    public AdminController(
        AppDbContext db,
        IWebHostEnvironment env,
        IOptions<AdminOptions> adminOptions,
        IOptions<R2Options> r2Options,
        IOptions<ResendOptions> resendOptions,
        IOptions<GoogleAuthOptions> googleOptions)
    {
        _db = db;
        _env = env;
        _adminOptions = adminOptions.Value;
        _r2Options = r2Options.Value;
        _resendOptions = resendOptions.Value;
        _googleOptions = googleOptions.Value;
    }

    /// <summary>
    /// Returns live workspace and infrastructure metrics strictly for configured admin accounts.
    /// </summary>
    [HttpGet("overview")]
    [ProducesResponseType(typeof(AdminOverviewResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<AdminOverviewResponse>> GetOverview(CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var caller = await _db.Users
            .AsNoTracking()
            .Where(u => u.Id == userId && !u.IsDeleted)
            .Select(u => new { u.Email })
            .FirstOrDefaultAsync(cancellationToken);

        if (caller is null || !_adminOptions.IsAdminEmail(caller.Email))
        {
            return Forbid();
        }

        var totalUsers = await _db.Users.CountAsync(u => !u.IsDeleted, cancellationToken);
        var verifiedUsers = await _db.Users.CountAsync(u => !u.IsDeleted && u.IsEmailVerified, cancellationToken);
        var totalBooks = await _db.Books.CountAsync(b => !b.IsDeleted, cancellationToken);
        var trashedBooks = await _db.Books.CountAsync(b => b.IsDeleted, cancellationToken);
        var totalStorageBytes = await _db.UserStorages.SumAsync(s => s.UsedBytes, cancellationToken);
        var paymentOrdersCount = await _db.PaymentOrders.CountAsync(cancellationToken);
        var databaseConnected = await _db.Database.CanConnectAsync(cancellationToken);

        var databaseMode = _db.Database.IsInMemory() ? "in-memory" : "postgresql";
        var storageMode = _r2Options.IsConfigured ? "cloudflare-r2" : "local-disk";
        var emailConfigured = !string.IsNullOrWhiteSpace(_resendOptions.ApiKey);
        var googleOAuthConfigured =
            !string.IsNullOrWhiteSpace(_googleOptions.ClientId) &&
            !string.IsNullOrWhiteSpace(_googleOptions.ClientSecret);

        return Ok(new AdminOverviewResponse(
            AdminEmail: caller.Email,
            Environment: _env.EnvironmentName,
            TotalUsers: totalUsers,
            VerifiedUsers: verifiedUsers,
            TotalBooks: totalBooks,
            TrashedBooks: trashedBooks,
            TotalStorageBytes: totalStorageBytes,
            PaymentOrdersCount: paymentOrdersCount,
            DatabaseMode: databaseMode,
            DatabaseConnected: databaseConnected,
            StorageMode: storageMode,
            EmailConfigured: emailConfigured,
            GoogleOAuthConfigured: googleOAuthConfigured,
            CheckedAtUtc: DateTimeOffset.UtcNow
        ));
    }
}

public sealed record AdminOverviewResponse(
    string AdminEmail,
    string Environment,
    int TotalUsers,
    int VerifiedUsers,
    int TotalBooks,
    int TrashedBooks,
    long TotalStorageBytes,
    int PaymentOrdersCount,
    string DatabaseMode,
    bool DatabaseConnected,
    string StorageMode,
    bool EmailConfigured,
    bool GoogleOAuthConfigured,
    DateTimeOffset CheckedAtUtc
);
