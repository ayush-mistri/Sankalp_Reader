using System.ComponentModel.DataAnnotations;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SankalpReader.Api.Common.Security;
using SankalpReader.Api.Infrastructure.Persistence;

namespace SankalpReader.Api.Modules.Auth;

[ApiController]
[Authorize]
[Route("api/account")]
public sealed class AccountController : ControllerBase
{
    private readonly AppDbContext _db;

    public AccountController(AppDbContext db)
    {
        _db = db;
    }

    [HttpPatch("profile")]
    public async Task<IActionResult> UpdateProfile(
        [FromBody] UpdateProfileRequest request,
        CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == userId && !u.IsDeleted, cancellationToken);
        if (user is null) return NotFound();

        user.FullName = request.FullName.Trim();
        user.UpdatedAtUtc = DateTimeOffset.UtcNow;
        await _db.SaveChangesAsync(cancellationToken);

        return Ok(new { user.Id, user.Email, user.FullName, user.Plan });
    }

    [HttpGet("export")]
    public async Task<IActionResult> ExportData(CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var user = await _db.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == userId && !u.IsDeleted, cancellationToken);

        if (user is null) return NotFound();

        var books = await _db.Books
            .AsNoTracking()
            .Where(b => b.UserId == userId && !b.IsDeleted)
            .Select(b => new
            {
                b.Id,
                b.Title,
                b.Author,
                b.Format,
                b.OriginalFileName,
                b.SizeBytes,
                b.CreatedAtUtc
            })
            .ToListAsync(cancellationToken);

        var payload = new
        {
            exportedAtUtc = DateTimeOffset.UtcNow,
            profile = new
            {
                user.Id,
                user.Email,
                user.FullName,
                user.Plan,
                user.IsEmailVerified,
                user.CreatedAtUtc,
                usedStorageBytes = user.UsedStorageBytes
            },
            books
        };

        var json = JsonSerializer.Serialize(payload, new JsonSerializerOptions { WriteIndented = true });
        return File(Encoding.UTF8.GetBytes(json), "application/json", "sankalp-reader-export.json");
    }

    [HttpGet("invoice")]
    public async Task<IActionResult> GetInvoiceDetails(CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var user = await _db.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == userId && !u.IsDeleted, cancellationToken);

        if (user is null) return NotFound();

        var invoices = await _db.PaymentOrders
            .AsNoTracking()
            .Where(o => o.UserId == userId)
            .OrderByDescending(o => o.PaidAtUtc ?? o.CreatedAtUtc)
            .Select(o => new
            {
                o.Id,
                o.Plan,
                o.Currency,
                o.AmountInr,
                o.AmountUsdCents,
                o.CouponCode,
                o.PayerEmail,
                o.Status,
                o.GatewayOrderId,
                o.GatewayPaymentId,
                o.PaidAtUtc,
                o.CreatedAtUtc
            })
            .ToListAsync(cancellationToken);

        return Ok(new
        {
            generatedAtUtc = DateTimeOffset.UtcNow,
            account = new
            {
                user.Id,
                user.Email,
                user.FullName,
                user.Plan,
                user.CreatedAtUtc
            },
            invoices
        });
    }

    [HttpDelete]
    public async Task<IActionResult> DeleteAccount(CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == userId && !u.IsDeleted, cancellationToken);
        if (user is null) return NotFound();

        var now = DateTimeOffset.UtcNow;
        user.IsDeleted = true;
        user.DeletedAtUtc = now;
        user.UpdatedAtUtc = now;

        var activeTokens = await _db.RefreshTokens
            .Where(rt => rt.UserId == userId && rt.RevokedAtUtc == null)
            .ToListAsync(cancellationToken);

        foreach (var token in activeTokens)
        {
            token.RevokedAtUtc = now;
        }

        await _db.SaveChangesAsync(cancellationToken);
        Response.Cookies.Delete("sr_refresh_token", new CookieOptions
        {
            HttpOnly = true,
            Secure = Request.IsHttps,
            SameSite = SameSiteMode.Lax,
            Path = "/api/auth"
        });
        return NoContent();
    }
}

public sealed record UpdateProfileRequest([Required, MinLength(1), MaxLength(150)] string FullName);
