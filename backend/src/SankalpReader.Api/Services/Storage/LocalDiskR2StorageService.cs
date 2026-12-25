using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Options;
using SankalpReader.Api.Common.Configuration;
using SankalpReader.Api.Modules.Auth;

namespace SankalpReader.Api.Infrastructure.Storage;

/// <summary>
/// Local-only storage fallback for IR2StorageService when Cloudflare R2 credentials are not configured.
/// Signs dev object URLs with HMAC-SHA256 so arbitrary local reads/writes are blocked.
/// </summary>
public sealed class LocalDiskR2StorageService : IR2StorageService
{
    public static readonly string RootPath = Path.Combine(Path.GetTempPath(), "sankalp-reader-local-r2");

    private readonly string _signingKey;
    private readonly IHttpContextAccessor _httpContextAccessor;

    public LocalDiskR2StorageService(
        IOptions<JwtOptions> jwtOptions,
        IHostEnvironment env,
        IHttpContextAccessor httpContextAccessor)
    {
        Directory.CreateDirectory(RootPath);
        _signingKey = JwtTokenService.ResolveSigningKey(jwtOptions.Value, env);
        _httpContextAccessor = httpContextAccessor;
    }

    private string BuildDevUrl(string relativePath)
    {
        var req = _httpContextAccessor.HttpContext?.Request;
        if (req is not null && req.Host.HasValue)
        {
            if (req.Host.Host.Equals("localhost", StringComparison.OrdinalIgnoreCase) && req.Host.Port == 3000)
            {
                return $"http://localhost:5000{relativePath}";
            }
            return $"{req.Scheme}://{req.Host}{relativePath}";
        }
        return $"http://localhost:5000{relativePath}";
    }

    public Task<string> CreatePresignedUploadUrlAsync(string objectKey, string contentType, TimeSpan expiresIn)
    {
        var exp = DateTimeOffset.UtcNow.Add(expiresIn).ToUnixTimeSeconds();
        var sig = ComputeSignature("PUT", objectKey, exp, _signingKey);
        var url = BuildDevUrl($"/api/dev-r2/object?key={Uri.EscapeDataString(objectKey)}&exp={exp}&sig={Uri.EscapeDataString(sig)}");
        return Task.FromResult(url);
    }

    public Task<string> CreatePresignedDownloadUrlAsync(string objectKey, string downloadFileName, TimeSpan expiresIn)
    {
        var exp = DateTimeOffset.UtcNow.Add(expiresIn).ToUnixTimeSeconds();
        var sig = ComputeSignature("GET", objectKey, exp, _signingKey);
        var url = BuildDevUrl($"/api/dev-r2/object?key={Uri.EscapeDataString(objectKey)}&filename={Uri.EscapeDataString(downloadFileName)}&exp={exp}&sig={Uri.EscapeDataString(sig)}");
        return Task.FromResult(url);
    }

    public async Task<R2ObjectMetadata?> HeadObjectAsync(string objectKey, CancellationToken cancellationToken = default)
    {
        var filePath = ResolveSafePath(objectKey);
        if (!File.Exists(filePath))
        {
            return null;
        }

        var info = new FileInfo(filePath);
        await using var stream = File.OpenRead(filePath);
        var hash = await SHA256.HashDataAsync(stream, cancellationToken);
        var etag = Convert.ToHexString(hash).ToLowerInvariant();

        return new R2ObjectMetadata(info.Length, null, etag);
    }

    public Task DeleteObjectAsync(string objectKey, CancellationToken cancellationToken = default)
    {
        var filePath = ResolveSafePath(objectKey);
        if (File.Exists(filePath))
        {
            File.Delete(filePath);
        }

        return Task.CompletedTask;
    }

    public static string ComputeSignature(string verb, string objectKey, long expiresUnixSeconds, string signingKey)
    {
        var payload = Encoding.UTF8.GetBytes($"{verb.ToUpperInvariant()}:{objectKey}:{expiresUnixSeconds}");
        var keyBytes = Encoding.UTF8.GetBytes(signingKey);
        using var hmac = new HMACSHA256(keyBytes);
        return Convert.ToHexString(hmac.ComputeHash(payload)).ToLowerInvariant();
    }

    public static bool ValidateSignature(string verb, string objectKey, long expiresUnixSeconds, string? providedSig, string signingKey)
    {
        if (string.IsNullOrWhiteSpace(providedSig) || expiresUnixSeconds < DateTimeOffset.UtcNow.ToUnixTimeSeconds())
        {
            return false;
        }

        var expected = ComputeSignature(verb, objectKey, expiresUnixSeconds, signingKey);
        var a = Encoding.UTF8.GetBytes(expected);
        var b = Encoding.UTF8.GetBytes(providedSig.Trim().ToLowerInvariant());
        return a.Length == b.Length && CryptographicOperations.FixedTimeEquals(a, b);
    }

    public static string ResolveSafePath(string objectKey)
    {
        var sanitized = objectKey.Replace('\\', '/').TrimStart('/');
        var normalizedRoot = Path.TrimEndingDirectorySeparator(Path.GetFullPath(RootPath)) + Path.DirectorySeparatorChar;
        var fullPath = Path.GetFullPath(Path.Combine(normalizedRoot, sanitized));
        if (!fullPath.StartsWith(normalizedRoot, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("Invalid object key path.");
        }

        return fullPath;
    }
}
