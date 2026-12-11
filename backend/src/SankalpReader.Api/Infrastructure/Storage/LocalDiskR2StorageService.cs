using System.Security.Cryptography;

namespace SankalpReader.Api.Infrastructure.Storage;

/// <summary>
/// Temporary local-disk fallback for IR2StorageService when Cloudflare R2 credentials are not configured.
/// </summary>
public sealed class LocalDiskR2StorageService : IR2StorageService
{
    public static readonly string RootPath = Path.Combine(Path.GetTempPath(), "sankalp-reader-local-r2");

    public LocalDiskR2StorageService()
    {
        Directory.CreateDirectory(RootPath);
    }

    public Task<string> CreatePresignedUploadUrlAsync(string objectKey, string contentType, TimeSpan expiresIn)
    {
        var url = $"/api/dev-r2/object?key={Uri.EscapeDataString(objectKey)}";
        return Task.FromResult(url);
    }

    public Task<string> CreatePresignedDownloadUrlAsync(string objectKey, string downloadFileName, TimeSpan expiresIn)
    {
        var url = $"/api/dev-r2/object?key={Uri.EscapeDataString(objectKey)}&filename={Uri.EscapeDataString(downloadFileName)}";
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

    public static string ResolveSafePath(string objectKey)
    {
        var sanitized = objectKey.Replace('\\', '/').TrimStart('/');
        var fullPath = Path.GetFullPath(Path.Combine(RootPath, sanitized));
        if (!fullPath.StartsWith(Path.GetFullPath(RootPath), StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("Invalid object key path.");
        }

        return fullPath;
    }
}
