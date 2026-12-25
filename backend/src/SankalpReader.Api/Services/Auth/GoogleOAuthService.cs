using System.IdentityModel.Tokens.Jwt;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Options;
using SankalpReader.Api.Common.Configuration;
using SankalpReader.Api.Common.Security;

namespace SankalpReader.Api.Modules.Auth;

public sealed record GoogleOAuthStatePayload(
    string State,
    string Nonce,
    string CodeVerifier,
    string ReturnUrl,
    string ErrorPath,
    long ExpiresAtUnixSeconds
);

public sealed record GoogleUserClaims(
    string Subject,
    string Email,
    bool EmailVerified,
    string FullName,
    string? AvatarUrl
);

public sealed class GoogleOAuthService
{
    private const string GoogleAuthEndpoint = "https://accounts.google.com/o/oauth2/v2/auth";
    private const string GoogleTokenEndpoint = "https://oauth2.googleapis.com/token";
    private const string GoogleUserInfoEndpoint = "https://openidconnect.googleapis.com/v1/userinfo";

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    private readonly HttpClient _http;
    private readonly GoogleAuthOptions _googleOptions;
    private readonly ResendOptions _resendOptions;
    private readonly JwtTokenService _jwtService;

    public GoogleOAuthService(
        HttpClient http,
        IOptions<GoogleAuthOptions> googleOptions,
        IOptions<ResendOptions> resendOptions,
        JwtTokenService jwtService)
    {
        _http = http;
        _googleOptions = googleOptions.Value;
        _resendOptions = resendOptions.Value;
        _jwtService = jwtService;
    }

    public bool IsConfigured => _googleOptions.IsConfigured;

    public string ResolvePublicBaseUrl()
    {
        var candidate = !string.IsNullOrWhiteSpace(_googleOptions.PublicBaseUrl)
            ? _googleOptions.PublicBaseUrl
            : _resendOptions.AppBaseUrl;

        return string.IsNullOrWhiteSpace(candidate)
            ? "http://localhost:3000"
            : candidate.TrimEnd('/');
    }

    public string ResolveCallbackUri()
    {
        if (!string.IsNullOrWhiteSpace(_googleOptions.RedirectUri))
        {
            return _googleOptions.RedirectUri.Trim();
        }

        return $"{ResolvePublicBaseUrl()}/api/auth/oauth/google/callback";
    }

    public static string NormalizeLocalPath(string? path, string fallback = "/dashboard")
    {
        if (string.IsNullOrWhiteSpace(path))
        {
            return fallback;
        }

        var trimmed = path.Trim();
        if (!trimmed.StartsWith('/') || trimmed.StartsWith("//", StringComparison.Ordinal) || trimmed.StartsWith("/\\", StringComparison.Ordinal))
        {
            return fallback;
        }

        if (trimmed.Contains('\r') || trimmed.Contains('\n'))
        {
            return fallback;
        }

        return trimmed;
    }

    public (string AuthorizationUrl, string SignedCookieValue) CreateAuthorizationRequest(string? returnUrl, string? errorPath)
    {
        var safeReturn = NormalizeLocalPath(returnUrl, "/dashboard");
        var safeError = NormalizeLocalPath(errorPath, "/login");

        var state = TokenHelper.GenerateSecureToken(32);
        var nonce = TokenHelper.GenerateSecureToken(32);
        var codeVerifier = TokenHelper.GenerateSecureToken(48);
        var codeChallenge = Base64UrlEncode(SHA256.HashData(Encoding.ASCII.GetBytes(codeVerifier)));

        var payload = new GoogleOAuthStatePayload(
            state,
            nonce,
            codeVerifier,
            safeReturn,
            safeError,
            DateTimeOffset.UtcNow.AddMinutes(10).ToUnixTimeSeconds());

        var signedCookie = ProtectStatePayload(payload);

        var query = new Dictionary<string, string?>
        {
            ["client_id"] = _googleOptions.ClientId.Trim(),
            ["redirect_uri"] = ResolveCallbackUri(),
            ["response_type"] = "code",
            ["scope"] = "openid email profile",
            ["state"] = state,
            ["nonce"] = nonce,
            ["code_challenge"] = codeChallenge,
            ["code_challenge_method"] = "S256",
            ["prompt"] = "select_account"
        };

        var queryString = string.Join(
            "&",
            query.Select(kv => $"{Uri.EscapeDataString(kv.Key)}={Uri.EscapeDataString(kv.Value ?? string.Empty)}"));

        return ($"{GoogleAuthEndpoint}?{queryString}", signedCookie);
    }

    public GoogleOAuthStatePayload? TryReadAndValidateState(string? signedCookieValue, string? callbackState)
    {
        if (string.IsNullOrWhiteSpace(signedCookieValue) || string.IsNullOrWhiteSpace(callbackState))
        {
            return null;
        }

        var parts = signedCookieValue.Split('.', 2);
        if (parts.Length != 2)
        {
            return null;
        }

        byte[] payloadBytes;
        byte[] providedSig;
        try
        {
            payloadBytes = Base64UrlDecode(parts[0]);
            providedSig = Base64UrlDecode(parts[1]);
        }
        catch (FormatException)
        {
            return null;
        }

        var expectedSig = ComputeHmac(payloadBytes);
        if (!CryptographicOperations.FixedTimeEquals(providedSig, expectedSig))
        {
            return null;
        }

        GoogleOAuthStatePayload? payload;
        try
        {
            payload = JsonSerializer.Deserialize<GoogleOAuthStatePayload>(payloadBytes, JsonOptions);
        }
        catch (JsonException)
        {
            return null;
        }

        if (payload is null || payload.ExpiresAtUnixSeconds < DateTimeOffset.UtcNow.ToUnixTimeSeconds())
        {
            return null;
        }

        var a = Encoding.UTF8.GetBytes(payload.State);
        var b = Encoding.UTF8.GetBytes(callbackState);
        if (!CryptographicOperations.FixedTimeEquals(a, b))
        {
            return null;
        }

        return payload;
    }

    public async Task<GoogleUserClaims> ExchangeCodeAsync(
        string code,
        string codeVerifier,
        string expectedNonce,
        CancellationToken cancellationToken)
    {
        using var form = new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["client_id"] = _googleOptions.ClientId.Trim(),
            ["client_secret"] = _googleOptions.ClientSecret.Trim(),
            ["code"] = code,
            ["redirect_uri"] = ResolveCallbackUri(),
            ["grant_type"] = "authorization_code",
            ["code_verifier"] = codeVerifier
        });

        using var tokenResponse = await _http.PostAsync(GoogleTokenEndpoint, form, cancellationToken);
        var tokenJson = await tokenResponse.Content.ReadAsStringAsync(cancellationToken);
        if (!tokenResponse.IsSuccessStatusCode)
        {
            throw new InvalidOperationException("Google token exchange failed. Please try signing in again.");
        }

        var tokenPayload = JsonSerializer.Deserialize<GoogleTokenResponse>(tokenJson);
        if (tokenPayload is null || string.IsNullOrWhiteSpace(tokenPayload.IdToken) || string.IsNullOrWhiteSpace(tokenPayload.AccessToken))
        {
            throw new InvalidOperationException("Google returned an incomplete authentication response.");
        }

        var idToken = new JwtSecurityTokenHandler().ReadJwtToken(tokenPayload.IdToken);
        var issuerValid = string.Equals(idToken.Issuer, "https://accounts.google.com", StringComparison.Ordinal)
            || string.Equals(idToken.Issuer, "accounts.google.com", StringComparison.Ordinal);
        if (!issuerValid)
        {
            throw new InvalidOperationException("Unexpected Google token issuer.");
        }

        if (!idToken.Audiences.Contains(_googleOptions.ClientId.Trim(), StringComparer.Ordinal))
        {
            throw new InvalidOperationException("Google token audience mismatch.");
        }

        if (idToken.ValidTo <= DateTime.UtcNow.AddMinutes(-2))
        {
            throw new InvalidOperationException("Google ID token has expired.");
        }

        var tokenNonce = idToken.Claims.FirstOrDefault(c => c.Type == "nonce")?.Value;
        if (string.IsNullOrWhiteSpace(tokenNonce)
            || !CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(tokenNonce), Encoding.UTF8.GetBytes(expectedNonce)))
        {
            throw new InvalidOperationException("Google sign-in nonce mismatch.");
        }

        using var userInfoReq = new HttpRequestMessage(HttpMethod.Get, GoogleUserInfoEndpoint);
        userInfoReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", tokenPayload.AccessToken);
        using var userInfoRes = await _http.SendAsync(userInfoReq, cancellationToken);
        if (!userInfoRes.IsSuccessStatusCode)
        {
            throw new InvalidOperationException("Could not retrieve verified profile details from Google.");
        }

        var userInfoJson = await userInfoRes.Content.ReadAsStringAsync(cancellationToken);
        var userInfo = JsonSerializer.Deserialize<GoogleUserInfoResponse>(userInfoJson);
        if (userInfo is null || string.IsNullOrWhiteSpace(userInfo.Sub) || string.IsNullOrWhiteSpace(userInfo.Email))
        {
            throw new InvalidOperationException("Google account did not return an email address.");
        }

        var idTokenSub = idToken.Claims.FirstOrDefault(c => c.Type == "sub")?.Value;
        if (!string.Equals(idTokenSub, userInfo.Sub, StringComparison.Ordinal))
        {
            throw new InvalidOperationException("Google user identity mismatch.");
        }

        if (!userInfo.EmailVerified)
        {
            throw new InvalidOperationException("Your Google account email must be verified to sign in.");
        }

        var normalizedEmail = userInfo.Email.Trim().ToLowerInvariant();
        var fallbackName = normalizedEmail.Split('@')[0];
        var fullName = string.IsNullOrWhiteSpace(userInfo.Name) ? fallbackName : userInfo.Name.Trim();
        if (fullName.Length > 150)
        {
            fullName = fullName[..150];
        }

        var avatarUrl = !string.IsNullOrWhiteSpace(userInfo.Picture) && userInfo.Picture.Trim().Length <= 512
            ? userInfo.Picture.Trim()
            : null;

        return new GoogleUserClaims(userInfo.Sub, normalizedEmail, userInfo.EmailVerified, fullName, avatarUrl);
    }

    private string ProtectStatePayload(GoogleOAuthStatePayload payload)
    {
        var jsonBytes = Encoding.UTF8.GetBytes(JsonSerializer.Serialize(payload, JsonOptions));
        var sigBytes = ComputeHmac(jsonBytes);
        return $"{Base64UrlEncode(jsonBytes)}.{Base64UrlEncode(sigBytes)}";
    }

    private byte[] ComputeHmac(byte[] data)
    {
        var keyBytes = Encoding.UTF8.GetBytes(_jwtService.ResolveSigningKey());
        using var hmac = new HMACSHA256(keyBytes);
        return hmac.ComputeHash(data);
    }

    private static string Base64UrlEncode(byte[] bytes) =>
        Convert.ToBase64String(bytes).Replace('+', '-').Replace('/', '_').TrimEnd('=');

    private static byte[] Base64UrlDecode(string value)
    {
        var padded = value.Replace('-', '+').Replace('_', '/');
        switch (padded.Length % 4)
        {
            case 2: padded += "=="; break;
            case 3: padded += "="; break;
        }
        return Convert.FromBase64String(padded);
    }

    private sealed class GoogleTokenResponse
    {
        [JsonPropertyName("access_token")]
        public string? AccessToken { get; set; }

        [JsonPropertyName("id_token")]
        public string? IdToken { get; set; }
    }

    private sealed class GoogleUserInfoResponse
    {
        [JsonPropertyName("sub")]
        public string? Sub { get; set; }

        [JsonPropertyName("email")]
        public string? Email { get; set; }

        [JsonPropertyName("email_verified")]
        public bool EmailVerified { get; set; }

        [JsonPropertyName("name")]
        public string? Name { get; set; }

        [JsonPropertyName("picture")]
        public string? Picture { get; set; }
    }
}
