using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using SankalpReader.Api.Common.Configuration;
using SankalpReader.Api.Common.Security;
using SankalpReader.Api.Infrastructure.Email;
using SankalpReader.Api.Infrastructure.Persistence;
using SankalpReader.Api.Infrastructure.Persistence.Entities;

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
    private readonly BrevoOptions _brevoOptions;
    private readonly SmtpOptions _smtpOptions;
    private readonly GoogleAuthOptions _googleOptions;
    private readonly EmailUsageTracker _emailUsageTracker;

    public AdminController(
        AppDbContext db,
        IWebHostEnvironment env,
        IOptions<AdminOptions> adminOptions,
        IOptions<R2Options> r2Options,
        IOptions<ResendOptions> resendOptions,
        IOptions<BrevoOptions> brevoOptions,
        IOptions<SmtpOptions> smtpOptions,
        IOptions<GoogleAuthOptions> googleOptions,
        EmailUsageTracker emailUsageTracker)
    {
        _db = db;
        _env = env;
        _adminOptions = adminOptions.Value;
        _r2Options = r2Options.Value;
        _resendOptions = resendOptions.Value;
        _brevoOptions = brevoOptions.Value;
        _smtpOptions = smtpOptions.Value;
        _googleOptions = googleOptions.Value;
        _emailUsageTracker = emailUsageTracker;
    }

    private async Task<(Guid UserId, string Email)?> GetVerifiedAdminAsync(CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var caller = await _db.Users
            .AsNoTracking()
            .Where(u => u.Id == userId && !u.IsDeleted)
            .Select(u => new { u.Id, u.Email })
            .FirstOrDefaultAsync(cancellationToken);

        if (caller is null || !_adminOptions.IsAdminEmail(caller.Email))
        {
            return null;
        }
        return (caller.Id, caller.Email);
    }

    private async Task<string?> GetVerifiedAdminEmailAsync(CancellationToken cancellationToken) =>
        (await GetVerifiedAdminAsync(cancellationToken))?.Email;

    /// <summary>
    /// Returns live workspace and infrastructure metrics strictly for configured admin accounts.
    /// </summary>
    [HttpGet("overview")]
    [ProducesResponseType(typeof(AdminOverviewResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<AdminOverviewResponse>> GetOverview(CancellationToken cancellationToken)
    {
        var adminEmail = await GetVerifiedAdminEmailAsync(cancellationToken);
        if (adminEmail is null) return Forbid();

        var adminEmailsLower = _adminOptions.Emails
            .Where(e => !string.IsNullOrWhiteSpace(e))
            .Select(e => e.Trim().ToLowerInvariant())
            .ToHashSet();

        var totalUsers = await _db.Users.CountAsync(
            u => !u.IsDeleted && !adminEmailsLower.Contains(u.Email),
            cancellationToken);
        var verifiedUsers = await _db.Users.CountAsync(
            u => !u.IsDeleted && u.IsEmailVerified && !adminEmailsLower.Contains(u.Email),
            cancellationToken);
        var totalBooks = await _db.Books.CountAsync(b => !b.IsDeleted, cancellationToken);
        var trashedBooks = await _db.Books.CountAsync(b => b.IsDeleted, cancellationToken);
        var totalStorageBytes = await _db.Users.Where(u => !u.IsDeleted).SumAsync(u => u.UsedStorageBytes, cancellationToken);
        var paymentOrdersCount = await _db.PaymentOrders.CountAsync(cancellationToken);
        var paidOrdersCount = await _db.PaymentOrders.CountAsync(
            po => po.Status == "Paid" && (po.AmountInr > 0 || po.AmountUsdCents > 0),
            cancellationToken);
        var totalRevenueInr = await _db.PaymentOrders
            .Where(po => po.Status == "Paid" && po.Currency != "USD")
            .SumAsync(po => (long)po.AmountInr, cancellationToken);
        var estimatedGatewayFeeInr = (long)Math.Round(totalRevenueInr * 0.0236m, MidpointRounding.AwayFromZero);
        var netEarningsInr = Math.Max(0, totalRevenueInr - estimatedGatewayFeeInr);
        var suggestionsCount = await _db.SupportSuggestions.CountAsync(cancellationToken);
        var newSuggestionsCount = await _db.SupportSuggestions.CountAsync(s => s.Status == "New", cancellationToken);
        var databaseConnected = await _db.Database.CanConnectAsync(cancellationToken);
        long databaseSizeBytes = 0;
        if (databaseConnected)
        {
            try
            {
                var conn = _db.Database.GetDbConnection();
                if (conn.State != System.Data.ConnectionState.Open)
                {
                    await conn.OpenAsync(cancellationToken);
                }
                await using var cmd = conn.CreateCommand();
                cmd.CommandText = "SELECT pg_database_size(current_database())";
                var result = await cmd.ExecuteScalarAsync(cancellationToken);
                if (result is long l) databaseSizeBytes = l;
                else if (result is not null && long.TryParse(result.ToString(), out var parsed)) databaseSizeBytes = parsed;
            }
            catch
            {
                databaseSizeBytes = 0;
            }
        }

        const string databaseMode = "postgresql";
        var storageMode = _r2Options.IsConfigured ? "cloudflare-r2" : "local-disk";
        var emailProvider = _brevoOptions.IsConfigured
            ? "Brevo"
            : _smtpOptions.IsConfigured
                ? "SMTP"
                : !string.IsNullOrWhiteSpace(_resendOptions.ApiKey)
                    ? "Resend"
                    : "Dev Console";
        var emailDailyLimit = _brevoOptions.IsConfigured
            ? 300
            : _smtpOptions.IsConfigured
                ? 500
                : !string.IsNullOrWhiteSpace(_resendOptions.ApiKey)
                    ? 100
                    : 0;
        var emailsSentToday = _emailUsageTracker.GetSentToday();
        var emailConfigured = _brevoOptions.IsConfigured || _smtpOptions.IsConfigured || !string.IsNullOrWhiteSpace(_resendOptions.ApiKey);
        var googleOAuthConfigured =
            !string.IsNullOrWhiteSpace(_googleOptions.ClientId) &&
            !string.IsNullOrWhiteSpace(_googleOptions.ClientSecret);

        return Ok(new AdminOverviewResponse(
            AdminEmail: adminEmail,
            Environment: _env.EnvironmentName,
            TotalUsers: totalUsers,
            VerifiedUsers: verifiedUsers,
            TotalBooks: totalBooks,
            TrashedBooks: trashedBooks,
            TotalStorageBytes: totalStorageBytes,
            PaymentOrdersCount: paymentOrdersCount,
            PaidOrdersCount: paidOrdersCount,
            TotalRevenueInr: totalRevenueInr,
            EstimatedGatewayFeeInr: estimatedGatewayFeeInr,
            NetEarningsInr: netEarningsInr,
            SuggestionsCount: suggestionsCount,
            NewSuggestionsCount: newSuggestionsCount,
            DatabaseMode: databaseMode,
            DatabaseConnected: databaseConnected,
            DatabaseSizeBytes: databaseSizeBytes,
            DatabaseLimitBytes: 512L * 1024 * 1024,
            StorageMode: storageMode,
            StorageLimitBytes: 10L * 1024 * 1024 * 1024,
            EmailConfigured: emailConfigured,
            EmailProvider: emailProvider,
            EmailsSentToday: emailsSentToday,
            EmailDailyLimit: emailDailyLimit,
            GoogleOAuthConfigured: googleOAuthConfigured,
            CheckedAtUtc: DateTimeOffset.UtcNow
        ));
    }

    [HttpGet("users")]
    [ProducesResponseType(typeof(IReadOnlyList<AdminUserDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<IReadOnlyList<AdminUserDto>>> GetUsers(CancellationToken cancellationToken)
    {
        if (await GetVerifiedAdminEmailAsync(cancellationToken) is null) return Forbid();

        var adminEmailsLower = _adminOptions.Emails
            .Where(e => !string.IsNullOrWhiteSpace(e))
            .Select(e => e.Trim().ToLowerInvariant())
            .ToHashSet();

        var users = await _db.Users
            .AsNoTracking()
            .Where(u => !u.IsDeleted && !adminEmailsLower.Contains(u.Email))
            .OrderByDescending(u => u.CreatedAtUtc)
            .Select(u => new AdminUserDto(
                u.Id,
                u.FullName,
                u.Email,
                u.Plan,
                u.IsEmailVerified,
                u.Books.Count(b => !b.IsDeleted && b.IsUploadConfirmed),
                u.UsedStorageBytes,
                u.CreatedAtUtc,
                u.LastLoginAtUtc
            ))
            .ToListAsync(cancellationToken);

        return Ok(users);
    }

    [HttpPatch("users/{id:guid}/plan")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UpdateUserPlan(
        Guid id,
        [FromBody] UpdateUserPlanRequest request,
        CancellationToken cancellationToken)
    {
        if (await GetVerifiedAdminEmailAsync(cancellationToken) is null) return Forbid();

        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == id && !u.IsDeleted, cancellationToken);
        if (user is null) return NotFound(new { error = "User not found." });

        var nextPlan = string.Equals(request.Plan, "Premium", StringComparison.OrdinalIgnoreCase)
            ? "Premium"
            : "Free";

        var now = DateTimeOffset.UtcNow;
        var wasAlreadyPremium = string.Equals(user.Plan, "Premium", StringComparison.OrdinalIgnoreCase);

        user.Plan = nextPlan;
        user.UpdatedAtUtc = now;

        if (nextPlan == "Premium" && !wasAlreadyPremium)
        {
            var grantId = Guid.NewGuid();
            _db.PaymentOrders.Add(new PaymentOrder
            {
                Id = grantId,
                UserId = user.Id,
                SessionId = Guid.Empty,
                Plan = "admin_grant",
                Currency = "INR",
                AmountInr = 0,
                AmountUsdCents = 0,
                PayerEmail = user.Email,
                Status = "Paid",
                GatewayOrderId = $"ADMIN-{grantId.ToString("N")[..8].ToUpperInvariant()}",
                GatewayPaymentId = "Granted by Admin",
                PaidAtUtc = now,
                CreatedAtUtc = now,
                UpdatedAtUtc = now
            });
        }
        else if (nextPlan == "Free")
        {
            var adminGrants = await _db.PaymentOrders
                .Where(po => po.UserId == user.Id && po.Plan == "admin_grant")
                .ToListAsync(cancellationToken);
            if (adminGrants.Count > 0)
            {
                _db.PaymentOrders.RemoveRange(adminGrants);
            }
        }

        await _db.SaveChangesAsync(cancellationToken);

        return Ok(new { ok = true, plan = user.Plan });
    }

    [HttpPut("users/{id:guid}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> UpdateUser(
        Guid id,
        [FromBody] UpdateAdminUserRequest request,
        CancellationToken cancellationToken)
    {
        if (await GetVerifiedAdminEmailAsync(cancellationToken) is null) return Forbid();

        var fullName = request.FullName?.Trim() ?? string.Empty;
        var email = request.Email?.Trim().ToLowerInvariant() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(fullName) || fullName.Length > 150)
        {
            return BadRequest(new { error = "Full name is required (max 150 characters)." });
        }
        if (string.IsNullOrWhiteSpace(email) || !email.Contains('@') || email.Length > 320)
        {
            return BadRequest(new { error = "A valid email address is required." });
        }

        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == id && !u.IsDeleted, cancellationToken);
        if (user is null) return NotFound(new { error = "User not found." });

        if (!string.Equals(user.Email, email, StringComparison.OrdinalIgnoreCase))
        {
            var emailTaken = await _db.Users.AnyAsync(u => u.Id != id && u.Email == email, cancellationToken);
            if (emailTaken)
            {
                return Conflict(new { error = "Another account already uses that email address." });
            }
        }

        var nextPlan = string.Equals(request.Plan, "Premium", StringComparison.OrdinalIgnoreCase)
            ? "Premium"
            : "Free";
        var now = DateTimeOffset.UtcNow;
        var wasAlreadyPremium = string.Equals(user.Plan, "Premium", StringComparison.OrdinalIgnoreCase);

        user.FullName = fullName;
        user.Email = email;
        user.Plan = nextPlan;
        user.IsEmailVerified = request.IsEmailVerified;
        user.UpdatedAtUtc = now;

        if (nextPlan == "Premium" && !wasAlreadyPremium)
        {
            var grantId = Guid.NewGuid();
            _db.PaymentOrders.Add(new PaymentOrder
            {
                Id = grantId,
                UserId = user.Id,
                SessionId = Guid.Empty,
                Plan = "admin_grant",
                Currency = "INR",
                AmountInr = 0,
                AmountUsdCents = 0,
                PayerEmail = user.Email,
                Status = "Paid",
                GatewayOrderId = $"ADMIN-{grantId.ToString("N")[..8].ToUpperInvariant()}",
                GatewayPaymentId = "Granted by Admin",
                PaidAtUtc = now,
                CreatedAtUtc = now,
                UpdatedAtUtc = now
            });
        }
        else if (nextPlan == "Free")
        {
            var adminGrants = await _db.PaymentOrders
                .Where(po => po.UserId == user.Id && po.Plan == "admin_grant")
                .ToListAsync(cancellationToken);
            if (adminGrants.Count > 0)
            {
                _db.PaymentOrders.RemoveRange(adminGrants);
            }
        }

        await _db.SaveChangesAsync(cancellationToken);
        return Ok(new { ok = true });
    }

    [HttpDelete("users/{id:guid}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteUser(Guid id, CancellationToken cancellationToken)
    {
        var admin = await GetVerifiedAdminAsync(cancellationToken);
        if (admin is null) return Forbid();
        if (admin.Value.UserId == id)
        {
            return BadRequest(new { error = "You cannot delete your own administrator account." });
        }

        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == id && !u.IsDeleted, cancellationToken);
        if (user is null) return NotFound(new { error = "User not found." });

        var now = DateTimeOffset.UtcNow;
        user.IsDeleted = true;
        user.DeletedAtUtc = now;
        user.UpdatedAtUtc = now;
        user.UsedStorageBytes = 0;

        var activeTokens = await _db.RefreshTokens
            .Where(rt => rt.UserId == id && rt.RevokedAtUtc == null)
            .ToListAsync(cancellationToken);
        foreach (var token in activeTokens)
        {
            token.RevokedAtUtc = now;
        }

        var userBooks = await _db.Books
            .Where(b => b.UserId == id && !b.IsDeleted)
            .ToListAsync(cancellationToken);
        foreach (var book in userBooks)
        {
            book.IsDeleted = true;
            book.DeletedAtUtc = now;
            book.UpdatedAtUtc = now;
        }

        await _db.SaveChangesAsync(cancellationToken);
        return Ok(new { ok = true });
    }

    [HttpGet("orders")]
    [ProducesResponseType(typeof(IReadOnlyList<AdminOrderDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<IReadOnlyList<AdminOrderDto>>> GetOrders(CancellationToken cancellationToken)
    {
        if (await GetVerifiedAdminEmailAsync(cancellationToken) is null) return Forbid();

        var orders = await _db.PaymentOrders
            .AsNoTracking()
            .OrderByDescending(po => po.CreatedAtUtc)
            .Select(po => new AdminOrderDto(
                po.Id,
                po.PayerEmail,
                po.Plan,
                po.Currency,
                po.AmountInr,
                po.AmountUsdCents,
                po.Status,
                po.GatewayOrderId,
                po.GatewayPaymentId,
                po.PaidAtUtc,
                po.CreatedAtUtc
            ))
            .ToListAsync(cancellationToken);

        return Ok(orders);
    }

    [HttpGet("suggestions")]
    [ProducesResponseType(typeof(IReadOnlyList<AdminSuggestionDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<IReadOnlyList<AdminSuggestionDto>>> GetSuggestions(CancellationToken cancellationToken)
    {
        if (await GetVerifiedAdminEmailAsync(cancellationToken) is null) return Forbid();

        var suggestions = await _db.SupportSuggestions
            .AsNoTracking()
            .OrderByDescending(s => s.CreatedAtUtc)
            .Select(s => new AdminSuggestionDto(
                s.Id,
                s.SenderName,
                s.SenderEmail,
                s.Category,
                s.Message,
                s.AttachmentFileName,
                s.AttachmentDataUrl,
                s.Status,
                s.CreatedAtUtc
            ))
            .ToListAsync(cancellationToken);

        return Ok(suggestions);
    }

    [HttpPatch("suggestions/{id:guid}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UpdateSuggestionStatus(
        Guid id,
        [FromBody] UpdateSuggestionStatusRequest request,
        CancellationToken cancellationToken)
    {
        if (await GetVerifiedAdminEmailAsync(cancellationToken) is null) return Forbid();

        var suggestion = await _db.SupportSuggestions.FirstOrDefaultAsync(s => s.Id == id, cancellationToken);
        if (suggestion is null) return NotFound(new { error = "Suggestion not found." });

        var normalized = request.Status?.Trim() switch
        {
            "Reviewed" => "Reviewed",
            "Resolved" => "Resolved",
            _ => "New"
        };

        suggestion.Status = normalized;
        await _db.SaveChangesAsync(cancellationToken);

        return Ok(new { ok = true, status = suggestion.Status });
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
    int PaidOrdersCount,
    long TotalRevenueInr,
    long EstimatedGatewayFeeInr,
    long NetEarningsInr,
    int SuggestionsCount,
    int NewSuggestionsCount,
    string DatabaseMode,
    bool DatabaseConnected,
    long DatabaseSizeBytes,
    long DatabaseLimitBytes,
    string StorageMode,
    long StorageLimitBytes,
    bool EmailConfigured,
    string EmailProvider,
    int EmailsSentToday,
    int EmailDailyLimit,
    bool GoogleOAuthConfigured,
    DateTimeOffset CheckedAtUtc
);

public sealed record AdminUserDto(
    Guid Id,
    string FullName,
    string Email,
    string Plan,
    bool IsEmailVerified,
    int BooksCount,
    long UsedStorageBytes,
    DateTimeOffset CreatedAtUtc,
    DateTimeOffset? LastLoginAtUtc
);

public sealed record UpdateUserPlanRequest(string Plan);

public sealed record UpdateAdminUserRequest(
    string FullName,
    string Email,
    string Plan,
    bool IsEmailVerified
);

public sealed record AdminOrderDto(
    Guid Id,
    string PayerEmail,
    string Plan,
    string Currency,
    int AmountInr,
    int AmountUsdCents,
    string Status,
    string? GatewayOrderId,
    string? GatewayPaymentId,
    DateTimeOffset? PaidAtUtc,
    DateTimeOffset CreatedAtUtc
);

public sealed record AdminSuggestionDto(
    Guid Id,
    string? SenderName,
    string? SenderEmail,
    string Category,
    string Message,
    string? AttachmentFileName,
    string? AttachmentDataUrl,
    string Status,
    DateTimeOffset CreatedAtUtc
);

public sealed record UpdateSuggestionStatusRequest(string Status);
