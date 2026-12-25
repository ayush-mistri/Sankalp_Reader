using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using SankalpReader.Api.Common.Configuration;
using SankalpReader.Api.Infrastructure.Persistence.Entities;

namespace SankalpReader.Api.Modules.Auth;

public sealed class JwtTokenService
{
    public const string DevFallbackSigningKey = "dev-only-insecure-key-replace-in-production-32chars";

    private readonly JwtOptions _options;
    private readonly IHostEnvironment _env;

    public JwtTokenService(IOptions<JwtOptions> options, IHostEnvironment env)
    {
        _options = options.Value;
        _env = env;
    }

    public string ResolveSigningKey() => ResolveSigningKey(_options, _env);

    public static string ResolveSigningKey(JwtOptions options, IHostEnvironment env)
    {
        if (!string.IsNullOrWhiteSpace(options.SigningKey) && options.SigningKey.Length >= 32)
        {
            return options.SigningKey;
        }

        if (env.IsDevelopment())
        {
            return DevFallbackSigningKey;
        }

        throw new InvalidOperationException("Jwt:SigningKey must be configured and at least 32 characters in non-development environments.");
    }

    public string CreateAccessToken(User user, Guid sessionId)
    {
        var signingKey = ResolveSigningKey();
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(signingKey));
        var credentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var claims = new[]
        {
            new Claim(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new Claim(JwtRegisteredClaimNames.Email, user.Email),
            new Claim("plan", user.Plan),
            new Claim("sid", sessionId.ToString()),
            new Claim("auth_time", DateTimeOffset.UtcNow.ToUnixTimeSeconds().ToString())
        };

        var token = new JwtSecurityToken(
            issuer: _options.Issuer,
            audience: _options.Audience,
            claims: claims,
            expires: DateTime.UtcNow.AddMinutes(_options.AccessTokenMinutes),
            signingCredentials: credentials);

        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
