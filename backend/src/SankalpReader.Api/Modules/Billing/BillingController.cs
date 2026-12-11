using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using SankalpReader.Api.Common.Security;
using SankalpReader.Api.Infrastructure.Persistence;
using SankalpReader.Api.Infrastructure.Persistence.Entities;

namespace SankalpReader.Api.Modules.Billing;

[ApiController]
[Authorize]
[Route("api/billing")]
public sealed class BillingController : ControllerBase
{
    private static readonly TimeSpan PaymentReauthWindow = TimeSpan.FromMinutes(15);

    private readonly AppDbContext _db;
    private readonly IPasswordHasher<User> _passwordHasher;

    public BillingController(AppDbContext db, IPasswordHasher<User> passwordHasher)
    {
        _db = db;
        _passwordHasher = passwordHasher;
    }

    [HttpGet("status")]
    public async Task<IActionResult> Status(CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var user = await _db.Users
            .AsNoTracking()
            .Include(u => u.ExternalLogins)
            .FirstOrDefaultAsync(u => u.Id == userId && !u.IsDeleted, cancellationToken);

        if (user is null) return NotFound();

        var now = DateTimeOffset.UtcNow;
        var reauthRequired = !user.LastLoginAtUtc.HasValue || (now - user.LastLoginAtUtc.Value) > PaymentReauthWindow;

        var recentOrders = await _db.PaymentOrders
            .AsNoTracking()
            .Where(o => o.UserId == userId)
            .OrderByDescending(o => o.CreatedAtUtc)
            .Take(5)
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
                o.CreatedAtUtc
            })
            .ToListAsync(cancellationToken);

        return Ok(new
        {
            plan = user.Plan,
            email = user.Email,
            fullName = user.FullName,
            isEmailVerified = user.IsEmailVerified,
            hasPassword = !string.IsNullOrEmpty(user.PasswordHash),
            hasGoogle = user.ExternalLogins.Any(el => el.Provider == "google"),
            singleSessionLocked = true,
            currentDevice = user.LastLoginUserAgent,
            lastLoginAtUtc = user.LastLoginAtUtc,
            reauthRequired,
            gatewayConfigured = false,
            recentOrders
        });
    }

    [HttpPost("checkout-intent")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> CreateCheckoutIntent(
        [FromBody] CreateCheckoutIntentRequest request,
        CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var tokenSid = User.GetSessionId();
        if (!tokenSid.HasValue)
        {
            return Unauthorized(new { code = "SESSION_CONFLICT", error = "Active session could not be verified. Please sign in again." });
        }

        if (!request.ConfirmPersonalUse)
        {
            return BadRequest(new { error = "Please confirm that this subscription is for your personal account only." });
        }

        var normalizedPlan = request.Plan.Trim().ToLowerInvariant();
        if (normalizedPlan is not ("monthly" or "six_month"))
        {
            return BadRequest(new { error = "Plan must be 'monthly' or 'six_month'." });
        }

        var user = await _db.Users
            .Include(u => u.ExternalLogins)
            .FirstOrDefaultAsync(u => u.Id == userId && !u.IsDeleted, cancellationToken);

        if (user is null) return NotFound();

        if (user.ActiveSessionId != tokenSid.Value)
        {
            return Unauthorized(new
            {
                code = "SESSION_CONFLICT",
                error = "Your account was signed in on another device. Only one active device session can pay or use this account."
            });
        }

        if (!user.IsEmailVerified)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new
            {
                error = "Verify your email address or sign in with Google before purchasing a plan."
            });
        }

        var now = DateTimeOffset.UtcNow;
        var hasRecentAuth = user.LastLoginAtUtc.HasValue && (now - user.LastLoginAtUtc.Value) <= PaymentReauthWindow;
        var hasPassword = !string.IsNullOrEmpty(user.PasswordHash);
        var hasGoogle = user.ExternalLogins.Any(el => el.Provider == "google");

        if (!hasRecentAuth)
        {
            if (hasPassword && !string.IsNullOrEmpty(request.VerificationPassword))
            {
                var verify = _passwordHasher.VerifyHashedPassword(user, user.PasswordHash!, request.VerificationPassword);
                if (verify == PasswordVerificationResult.Failed)
                {
                    return Unauthorized(new
                    {
                        code = "REAUTH_REQUIRED",
                        hasPassword,
                        hasGoogle,
                        error = "Incorrect password. Confirm your own account password to continue."
                    });
                }

                user.LastLoginAtUtc = now;
                user.UpdatedAtUtc = now;
            }
            else
            {
                return StatusCode(StatusCodes.Status403Forbidden, new
                {
                    code = "REAUTH_REQUIRED",
                    hasPassword,
                    hasGoogle,
                    error = "For your security, please re-verify your identity before making a payment."
                });
            }
        }

        var normalizedCoupon = string.IsNullOrWhiteSpace(request.CouponCode)
            ? null
            : request.CouponCode.Trim().ToUpperInvariant();
        var discountApplied = normalizedCoupon == "STUDENT20";

        var baseInr = normalizedPlan == "monthly" ? 199 : 999;
        var baseUsdCents = normalizedPlan == "monthly" ? 249 : 1199;
        var finalInr = discountApplied ? (int)Math.Round(baseInr * 0.8) : baseInr;
        var finalUsdCents = discountApplied ? (int)Math.Round(baseUsdCents * 0.8) : baseUsdCents;

        var order = new PaymentOrder
        {
            Id = Guid.NewGuid(),
            UserId = user.Id,
            SessionId = tokenSid.Value,
            Plan = normalizedPlan,
            Currency = "INR",
            AmountInr = finalInr,
            AmountUsdCents = finalUsdCents,
            CouponCode = discountApplied ? normalizedCoupon : null,
            PayerEmail = user.Email,
            Status = "OrderVerifiedAwaitingGateway",
            CreatedAtUtc = now,
            UpdatedAtUtc = now
        };

        _db.PaymentOrders.Add(order);
        await _db.SaveChangesAsync(cancellationToken);

        return Ok(new
        {
            orderId = order.Id,
            plan = order.Plan,
            currency = order.Currency,
            amountInr = order.AmountInr,
            amountUsd = (order.AmountUsdCents / 100.0).ToString("0.00"),
            discountApplied,
            boundEmail = order.PayerEmail,
            boundName = user.FullName,
            singleSessionLocked = true,
            deviceLabel = user.LastLoginUserAgent,
            gatewayConfigured = false,
            status = order.Status,
            message = $"Identity verified and order locked to {user.Email} on your active session. Connect live Razorpay / Stripe keys to complete payment."
        });
    }
}

public sealed record CreateCheckoutIntentRequest(
    [Required] string Plan,
    string? CouponCode,
    bool ConfirmPersonalUse,
    string? VerificationPassword
);
