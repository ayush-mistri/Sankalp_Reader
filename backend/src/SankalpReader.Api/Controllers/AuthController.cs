using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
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
    private readonly BrevoOptions _brevoOptions;
    private readonly SmtpOptions _smtpOptions;
    private readonly PlanLimitsOptions _planLimits;
    private readonly AdminOptions _adminOptions;
    private readonly IHostEnvironment _env;

    public AuthController(
        AppDbContext db,
        IPasswordHasher<User> passwordHasher,
        JwtTokenService jwtService,
        IEmailService emailService,
        GoogleOAuthService googleOAuth,
        ILogger<AuthController> logger,
        IOptions<JwtOptions> jwtOptions,
        IOptions<ResendOptions> resendOptions,
        IOptions<BrevoOptions> brevoOptions,
        IOptions<SmtpOptions> smtpOptions,
        IOptions<PlanLimitsOptions> planLimits,
        IOptions<AdminOptions> adminOptions,
        IHostEnvironment env)
    {
        _db = db;
        _passwordHasher = passwordHasher;
        _jwtService = jwtService;
        _emailService = emailService;
        _googleOAuth = googleOAuth;
        _logger = logger;
        _jwtOptions = jwtOptions.Value;
        _resendOptions = resendOptions.Value;
        _brevoOptions = brevoOptions.Value;
        _smtpOptions = smtpOptions.Value;
        _planLimits = planLimits.Value;
        _adminOptions = adminOptions.Value;
        _env = env;
    }

    private sealed record PendingSignupPayload(
        string Email,
        string FullName,
        string PasswordHash,
        string OtpHash,
        long ExpiresAtUnixSeconds);

    public sealed record VerifyEmailCodeRequest(string PendingToken, string Code);

    private static string ToBase64Url(byte[] bytes) =>
        Convert.ToBase64String(bytes).Replace('+', '-').Replace('/', '_').TrimEnd('=');

    private static byte[] FromBase64Url(string input)
    {
        var padded = input.Replace('-', '+').Replace('_', '/');
        switch (padded.Length % 4)
        {
            case 2: padded += "=="; break;
            case 3: padded += "="; break;
        }
        return Convert.FromBase64String(padded);
    }

    private static string CreatePendingSignupToken(
        string email,
        string fullName,
        string passwordHash,
        string otpHash,
        DateTimeOffset expiresAtUtc,
        string signingKey)
    {
        var payload = new PendingSignupPayload(email, fullName, passwordHash, otpHash, expiresAtUtc.ToUnixTimeSeconds());
        var payloadJson = JsonSerializer.SerializeToUtf8Bytes(payload);
        var payloadB64 = ToBase64Url(payloadJson);

        using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(signingKey));
        var sigBytes = hmac.ComputeHash(Encoding.UTF8.GetBytes(payloadB64));
        return $"{payloadB64}.{ToBase64Url(sigBytes)}";
    }

    private static bool TryReadPendingSignupToken(
        string token,
        string signingKey,
        out PendingSignupPayload? payload)
    {
        payload = null;
        var dotIndex = token.IndexOf('.');
        if (dotIndex <= 0 || dotIndex >= token.Length - 1) return false;

        var payloadB64 = token[..dotIndex];
        var sigB64 = token[(dotIndex + 1)..];

        try
        {
            using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(signingKey));
            var expectedSig = hmac.ComputeHash(Encoding.UTF8.GetBytes(payloadB64));
            var actualSig = FromBase64Url(sigB64);
            if (!CryptographicOperations.FixedTimeEquals(expectedSig, actualSig)) return false;

            var payloadBytes = FromBase64Url(payloadB64);
            var parsed = JsonSerializer.Deserialize<PendingSignupPayload>(payloadBytes);
            if (parsed is null || string.IsNullOrWhiteSpace(parsed.Email) || string.IsNullOrWhiteSpace(parsed.PasswordHash))
                return false;

            if (DateTimeOffset.FromUnixTimeSeconds(parsed.ExpiresAtUnixSeconds) < DateTimeOffset.UtcNow)
                return false;

            payload = parsed;
            return true;
        }
        catch
        {
            return false;
        }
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

        var now = DateTimeOffset.UtcNow;
        var fullName = request.FullName.Trim();
        var passwordHash = _passwordHasher.HashPassword(new User { Email = normalizedEmail, FullName = fullName }, request.Password);
        var otpCode = RandomNumberGenerator.GetInt32(100000, 1000000).ToString();
        var otpHash = TokenHelper.HashToken($"{normalizedEmail}:{otpCode}");

        var pendingToken = CreatePendingSignupToken(
            normalizedEmail,
            fullName,
            passwordHash,
            otpHash,
            now.AddMinutes(15),
            _jwtOptions.SigningKey);

        await _emailService.SendVerificationCodeAsync(normalizedEmail, fullName, otpCode, cancellationToken);

        var isDevFallback =
            _env.IsDevelopment() &&
            !_brevoOptions.IsConfigured &&
            !_smtpOptions.IsConfigured &&
            string.IsNullOrWhiteSpace(_resendOptions.ApiKey) &&
            _resendOptions.DevConsoleFallback;

        return Ok(new
        {
            message = "We sent a 6-digit verification code to your email.",
            pendingToken,
            devOtpCode = isDevFallback ? otpCode : null
        });
    }

    [HttpPost("verify-email-code")]
    [EnableRateLimiting("auth")]
    public async Task<ActionResult<AuthResponse>> VerifyEmailCode(
        [FromBody] VerifyEmailCodeRequest request,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.PendingToken) || string.IsNullOrWhiteSpace(request.Code))
        {
            return BadRequest(new { error = "Verification code is required." });
        }

        if (!TryReadPendingSignupToken(request.PendingToken, _jwtOptions.SigningKey, out var pending) || pending is null)
        {
            return BadRequest(new { error = "Verification code has expired. Please request a new code." });
        }

        var cleanCode = request.Code.Trim();
        var providedOtpHash = TokenHelper.HashToken($"{pending.Email}:{cleanCode}");
        if (!CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(pending.OtpHash),
                Encoding.UTF8.GetBytes(providedOtpHash)))
        {
            return BadRequest(new { error = "Incorrect 6-digit verification code. Please try again." });
        }

        var existing = await _db.Users
            .Include(u => u.ExternalLogins)
            .FirstOrDefaultAsync(u => u.Email == pending.Email, cancellationToken);

        User user;
        if (existing is not null)
        {
            if (existing.IsDeleted)
            {
                return BadRequest(new { error = "This account has been deleted." });
            }

            if (!existing.IsEmailVerified)
            {
                existing.IsEmailVerified = true;
                existing.EmailVerificationTokenHash = null;
                existing.EmailVerificationExpiresAtUtc = null;
                existing.UpdatedAtUtc = DateTimeOffset.UtcNow;
                await _db.SaveChangesAsync(cancellationToken);
            }
            user = existing;
        }
        else
        {
            var now = DateTimeOffset.UtcNow;
            user = new User
            {
                Id = Guid.NewGuid(),
                Email = pending.Email,
                FullName = pending.FullName,
                PasswordHash = pending.PasswordHash,
                Plan = "Free",
                IsEmailVerified = true,
                CreatedAtUtc = now,
                UpdatedAtUtc = now
            };

            _db.Users.Add(user);
            await _db.SaveChangesAsync(cancellationToken);
        }

        var sessionId = await IssueRefreshTokenAsync(user, DateTimeOffset.UtcNow, cancellationToken);
        var accessToken = _jwtService.CreateAccessToken(user, sessionId);
        return Ok(new AuthResponse(accessToken, ToProfileDto(user)));
    }

    [HttpGet("verify-email")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> VerifyEmail([FromQuery] string token, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(token))
        {
            return BadRequest(new { error = "Verification token is required." });
        }

        if (TryReadPendingSignupToken(token, _jwtOptions.SigningKey, out var pending) && pending is not null)
        {
            var existing = await _db.Users.FirstOrDefaultAsync(u => u.Email == pending.Email, cancellationToken);
            if (existing is not null)
            {
                if (existing.IsDeleted)
                {
                    return BadRequest(new { error = "This account has been deleted." });
                }

                if (!existing.IsEmailVerified)
                {
                    existing.IsEmailVerified = true;
                    existing.EmailVerificationTokenHash = null;
                    existing.EmailVerificationExpiresAtUtc = null;
                    existing.UpdatedAtUtc = DateTimeOffset.UtcNow;
                    await _db.SaveChangesAsync(cancellationToken);
                }

                return Ok(new { message = "Email verified successfully. You can now sign in." });
            }

            var now = DateTimeOffset.UtcNow;
            var newUser = new User
            {
                Id = Guid.NewGuid(),
                Email = pending.Email,
                FullName = pending.FullName,
                PasswordHash = pending.PasswordHash,
                Plan = "Free",
                IsEmailVerified = true,
                CreatedAtUtc = now,
                UpdatedAtUtc = now
            };

            _db.Users.Add(newUser);
            await _db.SaveChangesAsync(cancellationToken);

            return Ok(new { message = "Email verified and account created! You can now sign in." });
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

        return Ok(new { message = "Email verified successfully. You can now sign in." });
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
    [EnableRateLimiting("refresh")]
    public async Task<ActionResult<AuthResponse>> Refresh(CancellationToken cancellationToken)
    {
        if (!Request.Cookies.TryGetValue(RefreshCookieName, out var rawToken) || string.IsNullOrWhiteSpace(rawToken))
        {
            return Unauthorized(new { error = "Refresh token missing." });
        }

        var tokenHash = TokenHelper.HashToken(rawToken);
        var existing = await _db.RefreshTokens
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
            user.UsedStorageBytes,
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
