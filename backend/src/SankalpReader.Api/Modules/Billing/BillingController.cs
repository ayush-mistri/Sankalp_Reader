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
    private readonly RazorpayService _razorpay;

    public BillingController(
        AppDbContext db,
        IPasswordHasher<User> passwordHasher,
        RazorpayService razorpay)
    {
        _db = db;
        _passwordHasher = passwordHasher;
        _razorpay = razorpay;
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
                o.GatewayOrderId,
                o.GatewayPaymentId,
                o.PaidAtUtc,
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
            gatewayConfigured = _razorpay.IsConfigured,
            razorpayKeyId = _razorpay.IsConfigured ? _razorpay.KeyId : null,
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

        const bool discountApplied = false;

        var baseInr = normalizedPlan == "monthly" ? 99 : 499;
        var baseUsdCents = normalizedPlan == "monthly" ? 129 : 599;
        var finalInr = baseInr;
        var finalUsdCents = baseUsdCents;

        var order = new PaymentOrder
        {
            Id = Guid.NewGuid(),
            UserId = user.Id,
            SessionId = tokenSid.Value,
            Plan = normalizedPlan,
            Currency = "INR",
            AmountInr = finalInr,
            AmountUsdCents = finalUsdCents,
            CouponCode = null,
            PayerEmail = user.Email,
            Status = "OrderVerifiedAwaitingGateway",
            CreatedAtUtc = now,
            UpdatedAtUtc = now
        };

        int? amountPaise = null;
        if (_razorpay.IsConfigured)
        {
            var rzpOrder = await _razorpay.CreateOrderAsync(
                finalInr,
                order.Id,
                normalizedPlan,
                user.Email,
                cancellationToken);
            order.GatewayOrderId = rzpOrder.Id;
            order.Status = "AwaitingPayment";
            amountPaise = rzpOrder.AmountPaise;
        }

        _db.PaymentOrders.Add(order);
        await _db.SaveChangesAsync(cancellationToken);

        return Ok(new
        {
            orderId = order.Id,
            plan = order.Plan,
            currency = order.Currency,
            amountInr = order.AmountInr,
            amountUsd = (order.AmountUsdCents / 100.0).ToString("0.00"),
            amountPaise,
            discountApplied,
            boundEmail = order.PayerEmail,
            boundName = user.FullName,
            singleSessionLocked = true,
            deviceLabel = user.LastLoginUserAgent,
            gatewayConfigured = _razorpay.IsConfigured,
            razorpayKeyId = _razorpay.IsConfigured ? _razorpay.KeyId : null,
            razorpayOrderId = order.GatewayOrderId,
            status = order.Status,
            message = _razorpay.IsConfigured
                ? $"Razorpay order created and locked to {user.Email}."
                : $"Identity verified and order locked to {user.Email}. Add Razorpay:KeyId and Razorpay:KeySecret in backend configuration to complete payment."
        });
    }

    [HttpPost("razorpay/verify")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> VerifyRazorpayPayment(
        [FromBody] VerifyRazorpayPaymentRequest request,
        CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var tokenSid = User.GetSessionId();
        if (!tokenSid.HasValue)
        {
            return Unauthorized(new { code = "SESSION_CONFLICT", error = "Active session could not be verified. Please sign in again." });
        }

        var user = await _db.Users
            .FirstOrDefaultAsync(u => u.Id == userId && !u.IsDeleted, cancellationToken);
        if (user is null) return NotFound();

        if (user.ActiveSessionId != tokenSid.Value)
        {
            return Unauthorized(new
            {
                code = "SESSION_CONFLICT",
                error = "Your account was signed in on another device. Only one active device session can verify payment."
            });
        }

        var order = await _db.PaymentOrders
            .FirstOrDefaultAsync(o => o.Id == request.OrderId && o.UserId == userId, cancellationToken);
        if (order is null)
        {
            return NotFound(new { error = "Payment order not found." });
        }

        if (string.Equals(order.Status, "Paid", StringComparison.OrdinalIgnoreCase))
        {
            return Ok(new
            {
                ok = true,
                plan = user.Plan,
                orderId = order.Id,
                paymentId = order.GatewayPaymentId,
                message = "Payment already verified. Your Premium membership is active."
            });
        }

        if (!string.Equals(order.GatewayOrderId, request.RazorpayOrderId, StringComparison.Ordinal))
        {
            return BadRequest(new { error = "Razorpay order ID mismatch." });
        }

        if (!_razorpay.VerifyPaymentSignature(
                request.RazorpayOrderId,
                request.RazorpayPaymentId,
                request.RazorpaySignature))
        {
            order.Status = "VerificationFailed";
            order.UpdatedAtUtc = DateTimeOffset.UtcNow;
            await _db.SaveChangesAsync(cancellationToken);
            return BadRequest(new { error = "Payment signature verification failed." });
        }

        var now = DateTimeOffset.UtcNow;
        order.Status = "Paid";
        order.GatewayPaymentId = request.RazorpayPaymentId.Trim();
        order.GatewaySignature = request.RazorpaySignature.Trim();
        order.PaidAtUtc = now;
        order.UpdatedAtUtc = now;

        user.Plan = "Premium";
        user.UpdatedAtUtc = now;

        await _db.SaveChangesAsync(cancellationToken);

        return Ok(new
        {
            ok = true,
            plan = user.Plan,
            orderId = order.Id,
            paymentId = order.GatewayPaymentId,
            message = "Payment verified! Your Premium membership (5 GB vault) is now active."
        });
    }
}

public sealed record CreateCheckoutIntentRequest(
    [Required] string Plan,
    string? CouponCode,
    bool ConfirmPersonalUse,
    string? VerificationPassword
);

public sealed record VerifyRazorpayPaymentRequest(
    [Required] Guid OrderId,
    [Required] string RazorpayOrderId,
    [Required] string RazorpayPaymentId,
    [Required] string RazorpaySignature
);
