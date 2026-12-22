using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using SankalpReader.Api.Common.Configuration;
using SankalpReader.Api.Common.Security;
using SankalpReader.Api.Infrastructure.Email;
using SankalpReader.Api.Infrastructure.Persistence;
using SankalpReader.Api.Infrastructure.Persistence.Entities;

namespace SankalpReader.Api.Modules.Auth;

[ApiController]
[Route("api/auth")]
public sealed class AuthController : ControllerBase
{
    private const string RefreshCookieName = "sr_refresh_token";
    private const string GoogleOAuthStateCookieName = "sr_google_oauth";

    private readonly AppDbContext _db;
    private readonly IPasswordHasher<User> _passwordHasher;
    private readonly JwtTokenService _jwtService;
    private readonly IEmailService _emailService;
    private readonly GoogleOAuthService _googleOAuth;
    private readonly ILogger<AuthController> _logger;
    private readonly JwtOptions _jwtOptions;
    private readonly ResendOptions _resendOptions;
    private readonly PlanLimitsOptions _planLimits;
    private readonly AdminOptions _adminOptions;

    public AuthController(
        AppDbContext db,
        IPasswordHasher<User> passwordHasher,
        JwtTokenService jwtService,
        IEmailService emailService,
        GoogleOAuthService googleOAuth,
        ILogger<AuthController> logger,
        IOptions<JwtOptions> jwtOptions,
        IOptions<ResendOptions> resendOptions,
        IOptions<PlanLimitsOptions> planLimits,
        IOptions<AdminOptions> adminOptions)
    {
        _db = db;
        _passwordHasher = passwordHasher;
        _jwtService = jwtService;
        _emailService = emailService;
        _googleOAuth = googleOAuth;
        _logger = logger;
        _jwtOptions = jwtOptions.Value;
        _resendOptions = resendOptions.Value;
        _planLimits = planLimits.Value;
        _adminOptions = adminOptions.Value;
    }

    [HttpPost("register")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> Register([FromBody] RegisterRequest request, CancellationToken cancellationToken)
    {
        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        var exists = await _db.Users.AnyAsync(u => u.Email == normalizedEmail, cancellationToken);
        if (exists)
        {
            return Conflict(new { error = "An account with this email already exists." });
        }

        var rawVerificationToken = TokenHelper.GenerateSecureToken();
        var now = DateTimeOffset.UtcNow;

        var user = new User
        {
            Id = Guid.NewGuid(),
            Email = normalizedEmail,
            FullName = request.FullName.Trim(),
            Plan = "Free",
            IsEmailVerified = false,
            EmailVerificationTokenHash = TokenHelper.HashToken(rawVerificationToken),
            EmailVerificationExpiresAtUtc = now.AddHours(24),
            CreatedAtUtc = now,
            UpdatedAtUtc = now
        };
        user.PasswordHash = _passwordHasher.HashPassword(user, request.Password);

        var storage = new UserStorage
        {
            UserId = user.Id,
            UsedBytes = 0,
            UpdatedAtUtc = now
        };

        _db.Users.Add(user);
        _db.UserStorages.Add(storage);
        await _db.SaveChangesAsync(cancellationToken);

        var relativePath = $"/verify-email?token={Uri.EscapeDataString(rawVerificationToken)}";
        var baseUrl = _resendOptions.AppBaseUrl.TrimEnd('/');
        var verificationUrl = $"{baseUrl}{relativePath}";
        await _emailService.SendVerificationEmailAsync(user.Email, user.FullName, verificationUrl, cancellationToken);

        var isDevFallback = string.IsNullOrWhiteSpace(_resendOptions.ApiKey) && _resendOptions.DevConsoleFallback;

        return Created(string.Empty, new
        {
            message = "Registration successful. Please verify your email before logging in.",
            devVerificationPath = isDevFallback ? relativePath : null
        });
    }

    [HttpGet("verify-email")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> VerifyEmail([FromQuery] string token, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(token))
        {
            return BadRequest(new { error = "Verification token is required." });
        }

        var tokenHash = TokenHelper.HashToken(token);
        var user = await _db.Users.FirstOrDefaultAsync(
            u => u.EmailVerificationTokenHash == tokenHash && !u.IsDeleted,
            cancellationToken);

        if (user is null || user.EmailVerificationExpiresAtUtc is null || user.EmailVerificationExpiresAtUtc < DateTimeOffset.UtcNow)
        {
            return BadRequest(new { error = "Verification link is invalid or expired." });
        }

        user.IsEmailVerified = true;
        user.EmailVerificationTokenHash = null;
        user.EmailVerificationExpiresAtUtc = null;
        user.UpdatedAtUtc = DateTimeOffset.UtcNow;

        await _db.SaveChangesAsync(cancellationToken);

        return Ok(new { message = "Email verified successfully. You can now log in." });
    }

    [HttpGet("providers")]
    public IActionResult Providers()
    {
        return Ok(new
        {
            google = new { enabled = _googleOAuth.IsConfigured }
        });
    }

    [HttpGet("oauth/google")]
    [EnableRateLimiting("auth")]
    public IActionResult StartGoogleOAuth([FromQuery] string? returnUrl, [FromQuery] string? errorPath)
    {
        var safeError = GoogleOAuthService.NormalizeLocalPath(errorPath, "/login");
        if (!_googleOAuth.IsConfigured)
        {
            return Redirect(BuildFrontendErrorUrl(
                safeError,
                "Google sign-in is not configured on this server yet. Add GoogleAuth ClientId and ClientSecret."));
        }

        var (authUrl, signedCookieValue) = _googleOAuth.CreateAuthorizationRequest(returnUrl, safeError);

        Response.Cookies.Append(GoogleOAuthStateCookieName, signedCookieValue, new CookieOptions
        {
            HttpOnly = true,
            Secure = Request.IsHttps,
            SameSite = SameSiteMode.Lax,
            Path = "/api/auth/oauth/google",
            MaxAge = TimeSpan.FromMinutes(10)
        });

        return Redirect(authUrl);
    }

    [HttpGet("oauth/google/callback")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> GoogleOAuthCallback(
        [FromQuery] string? code,
        [FromQuery] string? state,
        [FromQuery] string? error,
        CancellationToken cancellationToken)
    {
        Request.Cookies.TryGetValue(GoogleOAuthStateCookieName, out var stateCookie);
        ClearGoogleOAuthStateCookie();

        if (!_googleOAuth.IsConfigured)
        {
            return Redirect(BuildFrontendErrorUrl(
                "/login",
                "Google sign-in is not configured on this server."));
        }

        var statePayload = _googleOAuth.TryReadAndValidateState(stateCookie, state);
        var errorTarget = statePayload?.ErrorPath ?? "/login";

        if (!string.IsNullOrWhiteSpace(error))
        {
            var reason = string.Equals(error, "access_denied", StringComparison.OrdinalIgnoreCase)
                ? "Google sign-in was cancelled."
                : "Google sign-in could not be completed.";
            return Redirect(BuildFrontendErrorUrl(errorTarget, reason));
        }

        if (statePayload is null || string.IsNullOrWhiteSpace(code))
        {
            return Redirect(BuildFrontendErrorUrl(
                errorTarget,
                "Your Google sign-in session expired or became invalid. Please try again."));
        }

        GoogleUserClaims googleUser;
        try
        {
            googleUser = await _googleOAuth.ExchangeCodeAsync(
                code,
                statePayload.CodeVerifier,
                statePayload.Nonce,
                cancellationToken);
        }
        catch (InvalidOperationException ex)
        {
            _logger.LogWarning(ex, "Google OAuth validation failed");
            return Redirect(BuildFrontendErrorUrl(errorTarget, ex.Message));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected failure during Google OAuth callback");
            return Redirect(BuildFrontendErrorUrl(
                errorTarget,
                "Could not verify your Google account right now. Please try again."));
        }

        var now = DateTimeOffset.UtcNow;
        var existingExternal = await _db.UserExternalLogins
            .Include(el => el.User)
                .ThenInclude(u => u.Storage)
            .Include(el => el.User)
                .ThenInclude(u => u.ExternalLogins)
            .FirstOrDefaultAsync(
                el => el.Provider == "google" && el.ProviderUserId == googleUser.Subject,
                cancellationToken);

        User user;
        if (existingExternal is not null)
        {
            if (existingExternal.User.IsDeleted)
            {
                return Redirect(BuildFrontendErrorUrl(errorTarget, "This account has been deleted."));
            }

            user = existingExternal.User;
            existingExternal.ProviderEmail = googleUser.Email;
            existingExternal.UpdatedAtUtc = now;

            user.IsEmailVerified = true;
            if (!string.IsNullOrWhiteSpace(googleUser.AvatarUrl))
            {
                user.AvatarUrl = googleUser.AvatarUrl;
            }
            user.UpdatedAtUtc = now;
        }
        else
        {
            var existingByEmail = await _db.Users
                .Include(u => u.Storage)
                .Include(u => u.ExternalLogins)
                .FirstOrDefaultAsync(u => u.Email == googleUser.Email, cancellationToken);

            if (existingByEmail is not null)
            {
                if (existingByEmail.IsDeleted)
                {
                    return Redirect(BuildFrontendErrorUrl(errorTarget, "This account has been deleted."));
                }

                user = existingByEmail;
                user.IsEmailVerified = true;
                user.EmailVerificationTokenHash = null;
                user.EmailVerificationExpiresAtUtc = null;
                if (string.IsNullOrWhiteSpace(user.FullName))
                {
                    user.FullName = googleUser.FullName;
                }
                if (string.IsNullOrWhiteSpace(user.AvatarUrl) && !string.IsNullOrWhiteSpace(googleUser.AvatarUrl))
                {
                    user.AvatarUrl = googleUser.AvatarUrl;
                }
                user.UpdatedAtUtc = now;

                if (user.Storage is null)
                {
                    _db.UserStorages.Add(new UserStorage
                    {
                        UserId = user.Id,
                        UsedBytes = 0,
                        UpdatedAtUtc = now
                    });
                }

                _db.UserExternalLogins.Add(new UserExternalLogin
                {
                    Id = Guid.NewGuid(),
                    UserId = user.Id,
                    Provider = "google",
                    ProviderUserId = googleUser.Subject,
                    ProviderEmail = googleUser.Email,
                    CreatedAtUtc = now,
                    UpdatedAtUtc = now
                });
            }
            else
            {
                user = new User
                {
                    Id = Guid.NewGuid(),
                    Email = googleUser.Email,
                    PasswordHash = null,
                    FullName = googleUser.FullName,
                    AvatarUrl = googleUser.AvatarUrl,
                    Plan = "Free",
                    IsEmailVerified = true,
                    CreatedAtUtc = now,
                    UpdatedAtUtc = now
                };

                _db.Users.Add(user);
                _db.UserStorages.Add(new UserStorage
                {
                    UserId = user.Id,
                    UsedBytes = 0,
                    UpdatedAtUtc = now
                });
                _db.UserExternalLogins.Add(new UserExternalLogin
                {
                    Id = Guid.NewGuid(),
                    UserId = user.Id,
                    Provider = "google",
                    ProviderUserId = googleUser.Subject,
                    ProviderEmail = googleUser.Email,
                    CreatedAtUtc = now,
                    UpdatedAtUtc = now
                });
            }
        }

        await IssueRefreshTokenAsync(user, now, cancellationToken);

        var successUrl = $"{_googleOAuth.ResolvePublicBaseUrl()}{statePayload.ReturnUrl}";
        return Redirect(successUrl);
    }

    [HttpPost("login")]
    [EnableRateLimiting("auth")]
    public async Task<ActionResult<AuthResponse>> Login([FromBody] LoginRequest request, CancellationToken cancellationToken)
    {
        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        var user = await _db.Users
            .Include(u => u.Storage)
            .Include(u => u.ExternalLogins)
            .FirstOrDefaultAsync(u => u.Email == normalizedEmail && !u.IsDeleted, cancellationToken);

        if (user is null)
        {
            return Unauthorized(new { error = "Invalid email or password." });
        }

        if (string.IsNullOrEmpty(user.PasswordHash))
        {
            return Unauthorized(new
            {
                error = "This account uses Google sign-in. Click \"Continue with Google\" to log in."
            });
        }

        var verifyResult = _passwordHasher.VerifyHashedPassword(user, user.PasswordHash, request.Password);
        if (verifyResult == PasswordVerificationResult.Failed)
        {
            return Unauthorized(new { error = "Invalid email or password." });
        }

        if (!user.IsEmailVerified)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { error = "Please verify your email before logging in." });
        }

        var sessionId = await IssueRefreshTokenAsync(user, DateTimeOffset.UtcNow, cancellationToken);

        var accessToken = _jwtService.CreateAccessToken(user, sessionId);
        return Ok(new AuthResponse(accessToken, ToProfileDto(user)));
    }

    [HttpPost("refresh")]
    [EnableRateLimiting("auth")]
    public async Task<ActionResult<AuthResponse>> Refresh(CancellationToken cancellationToken)
    {
        if (!Request.Cookies.TryGetValue(RefreshCookieName, out var rawToken) || string.IsNullOrWhiteSpace(rawToken))
        {
            return Unauthorized(new { error = "Refresh token missing." });
        }

        var tokenHash = TokenHelper.HashToken(rawToken);
        var existing = await _db.RefreshTokens
            .Include(rt => rt.User)
                .ThenInclude(u => u.Storage)
            .Include(rt => rt.User)
                .ThenInclude(u => u.ExternalLogins)
            .FirstOrDefaultAsync(rt => rt.TokenHash == tokenHash, cancellationToken);

        if (existing is null || existing.User.IsDeleted)
        {
            ClearRefreshCookie();
            return Unauthorized(new { error = "Refresh token is invalid or expired." });
        }

        if (!string.IsNullOrEmpty(existing.ReplacedByTokenHash))
        {
            var nowRevoke = DateTimeOffset.UtcNow;
            var familyTokens = await _db.RefreshTokens
                .Where(rt => rt.UserId == existing.UserId && rt.RevokedAtUtc == null)
                .ToListAsync(cancellationToken);

            foreach (var tok in familyTokens)
            {
                tok.RevokedAtUtc = nowRevoke;
            }

            existing.User.ActiveSessionId = null;
            existing.User.UpdatedAtUtc = nowRevoke;
            await _db.SaveChangesAsync(cancellationToken);

            _logger.LogWarning("Refresh token reuse detected for user {UserId}. Session invalidated.", existing.UserId);
            ClearRefreshCookie();
            return Unauthorized(new
            {
                code = "TOKEN_REUSE_DETECTED",
                error = "Security alert: refresh token reuse detected. Please sign in again."
            });
        }

        if (!existing.IsActive)
        {
            ClearRefreshCookie();
            return Unauthorized(new { error = "Refresh token is invalid or expired." });
        }

        if (existing.User.ActiveSessionId is null || existing.SessionId == Guid.Empty || existing.User.ActiveSessionId != existing.SessionId)
        {
            ClearRefreshCookie();
            return Unauthorized(new
            {
                code = "SESSION_CONFLICT",
                error = "This account was signed in on another browser or device. Only one active session is allowed per account."
            });
        }

        // Rotate refresh token within the same single active session
        var newRawToken = TokenHelper.GenerateSecureToken(48);
        var newHash = TokenHelper.HashToken(newRawToken);
        var now = DateTimeOffset.UtcNow;

        existing.RevokedAtUtc = now;
        existing.ReplacedByTokenHash = newHash;

        var (ip, deviceLabel) = ResolveClientMetadata();
        var replacement = new RefreshToken
        {
            Id = Guid.NewGuid(),
            UserId = existing.UserId,
            SessionId = existing.SessionId,
            TokenHash = newHash,
            DeviceLabel = deviceLabel,
            IpAddress = ip,
            CreatedAtUtc = now,
            ExpiresAtUtc = now.AddDays(_jwtOptions.RefreshTokenDays)
        };

        _db.RefreshTokens.Add(replacement);
        await _db.SaveChangesAsync(cancellationToken);

        SetRefreshCookie(newRawToken, replacement.ExpiresAtUtc);

        var accessToken = _jwtService.CreateAccessToken(existing.User, existing.SessionId);
        return Ok(new AuthResponse(accessToken, ToProfileDto(existing.User)));
    }

    [HttpPost("logout")]
    public async Task<IActionResult> Logout(CancellationToken cancellationToken)
    {
        if (Request.Cookies.TryGetValue(RefreshCookieName, out var rawToken) && !string.IsNullOrWhiteSpace(rawToken))
        {
            var tokenHash = TokenHelper.HashToken(rawToken);
            var existing = await _db.RefreshTokens
                .Include(rt => rt.User)
                .FirstOrDefaultAsync(rt => rt.TokenHash == tokenHash, cancellationToken);

            if (existing is not null)
            {
                var now = DateTimeOffset.UtcNow;
                if (existing.RevokedAtUtc is null)
                {
                    existing.RevokedAtUtc = now;
                }
                if (existing.User.ActiveSessionId == existing.SessionId)
                {
                    existing.User.ActiveSessionId = null;
                    existing.User.UpdatedAtUtc = now;
                }
                await _db.SaveChangesAsync(cancellationToken);
            }
        }

        ClearRefreshCookie();
        return NoContent();
    }

    [Authorize]
    [HttpGet("me")]
    public async Task<ActionResult<UserProfileDto>> Me(CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var user = await _db.Users
            .AsNoTracking()
            .Include(u => u.Storage)
            .Include(u => u.ExternalLogins)
            .FirstOrDefaultAsync(u => u.Id == userId && !u.IsDeleted, cancellationToken);

        if (user is null)
        {
            return NotFound();
        }

        return Ok(ToProfileDto(user));
    }

    private async Task<Guid> IssueRefreshTokenAsync(User user, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var sessionId = Guid.NewGuid();
        var (ip, deviceLabel) = ResolveClientMetadata();

        // Single-account / single-owner enforcement: revoke prior active device tokens
        var priorActive = await _db.RefreshTokens
            .Where(rt => rt.UserId == user.Id && rt.RevokedAtUtc == null)
            .ToListAsync(cancellationToken);

        foreach (var prior in priorActive)
        {
            prior.RevokedAtUtc = now;
        }

        user.ActiveSessionId = sessionId;
        user.LastLoginAtUtc = now;
        user.LastLoginIp = ip;
        user.LastLoginUserAgent = deviceLabel;
        user.UpdatedAtUtc = now;

        var rawRefreshToken = TokenHelper.GenerateSecureToken(48);
        var refreshEntity = new RefreshToken
        {
            Id = Guid.NewGuid(),
            UserId = user.Id,
            SessionId = sessionId,
            TokenHash = TokenHelper.HashToken(rawRefreshToken),
            DeviceLabel = deviceLabel,
            IpAddress = ip,
            CreatedAtUtc = now,
            ExpiresAtUtc = now.AddDays(_jwtOptions.RefreshTokenDays)
        };

        _db.RefreshTokens.Add(refreshEntity);
        await _db.SaveChangesAsync(cancellationToken);

        SetRefreshCookie(rawRefreshToken, refreshEntity.ExpiresAtUtc);
        return sessionId;
    }

    private (string? IpAddress, string DeviceLabel) ResolveClientMetadata()
    {
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString();
        if (!string.IsNullOrWhiteSpace(ip) && ip.Length > 64)
        {
            ip = ip[..64];
        }

        var ua = Request.Headers.UserAgent.ToString();
        var browser = ua.Contains("Edg/", StringComparison.OrdinalIgnoreCase)
            ? "Edge"
            : ua.Contains("Chrome/", StringComparison.OrdinalIgnoreCase)
                ? "Chrome"
                : ua.Contains("Firefox/", StringComparison.OrdinalIgnoreCase)
                    ? "Firefox"
                    : ua.Contains("Safari/", StringComparison.OrdinalIgnoreCase)
                        ? "Safari"
                        : "Browser";

        var os = ua.Contains("Windows", StringComparison.OrdinalIgnoreCase)
            ? "Windows"
            : ua.Contains("Android", StringComparison.OrdinalIgnoreCase)
                ? "Android"
                : ua.Contains("iPhone", StringComparison.OrdinalIgnoreCase) || ua.Contains("iPad", StringComparison.OrdinalIgnoreCase)
                    ? "iOS"
                    : ua.Contains("Mac OS", StringComparison.OrdinalIgnoreCase)
                        ? "macOS"
                        : ua.Contains("Linux", StringComparison.OrdinalIgnoreCase)
                            ? "Linux"
                            : "Device";

        return (ip, $"{browser} on {os}");
    }

    private string BuildFrontendErrorUrl(string localPath, string message)
    {
        var baseUrl = _googleOAuth.ResolvePublicBaseUrl();
        var safePath = GoogleOAuthService.NormalizeLocalPath(localPath, "/login");
        var separator = safePath.Contains('?') ? '&' : '?';
        return $"{baseUrl}{safePath}{separator}oauthError={Uri.EscapeDataString(message)}";
    }

    private UserProfileDto ToProfileDto(User user)
    {
        var isAdmin = _adminOptions.IsAdminEmail(user.Email);
        var isPremium = string.Equals(user.Plan, "Premium", StringComparison.OrdinalIgnoreCase);
        var trialEndsAt = user.CreatedAtUtc.AddDays(_planLimits.FreeTrialDays);
        var isTrialActive = !isPremium && !isAdmin && DateTimeOffset.UtcNow <= trialEndsAt;
        var trialExpired = !isPremium && !isAdmin && DateTimeOffset.UtcNow > trialEndsAt;
        var limits = _planLimits.GetEffectiveLimits(user.Plan, user.CreatedAtUtc, isAdmin);
        var providers = user.ExternalLogins
            .Select(el => el.Provider)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .OrderBy(p => p, StringComparer.OrdinalIgnoreCase)
            .ToArray();

        return new UserProfileDto(
            user.Id,
            user.Email,
            user.FullName,
            user.Plan,
            user.IsEmailVerified,
            user.Storage?.UsedBytes ?? 0,
            limits.MaxStorageBytes,
            limits.MaxFileSizeBytes,
            !string.IsNullOrEmpty(user.PasswordHash),
            providers,
            user.AvatarUrl,
            user.LastLoginAtUtc,
            user.LastLoginUserAgent,
            isAdmin,
            trialEndsAt,
            isTrialActive,
            trialExpired);
    }

    private void SetRefreshCookie(string rawToken, DateTimeOffset expiresAtUtc)
    {
        Response.Cookies.Append(RefreshCookieName, rawToken, new CookieOptions
        {
            HttpOnly = true,
            Secure = Request.IsHttps,
            SameSite = SameSiteMode.Lax,
            Path = "/api/auth",
            Expires = expiresAtUtc
        });
    }

    private void ClearRefreshCookie()
    {
        Response.Cookies.Delete(RefreshCookieName, new CookieOptions
        {
            HttpOnly = true,
            Secure = Request.IsHttps,
            SameSite = SameSiteMode.Lax,
            Path = "/api/auth"
        });
    }

    private void ClearGoogleOAuthStateCookie()
    {
        Response.Cookies.Delete(GoogleOAuthStateCookieName, new CookieOptions
        {
            HttpOnly = true,
            Secure = Request.IsHttps,
            SameSite = SameSiteMode.Lax,
            Path = "/api/auth/oauth/google"
        });
    }
}
