namespace SankalpReader.Api.Infrastructure.Storage;

public interface IR2StorageService
{
    Task<string> CreatePresignedUploadUrlAsync(string objectKey, string contentType, TimeSpan expiresIn);
    Task<string> CreatePresignedDownloadUrlAsync(string objectKey, string downloadFileName, TimeSpan expiresIn);
    Task<R2ObjectMetadata?> HeadObjectAsync(string objectKey, CancellationToken cancellationToken = default);
    Task DeleteObjectAsync(string objectKey, CancellationToken cancellationToken = default);
}

public sealed record R2ObjectMetadata(long ContentLength, string? ContentType, string? ETag);
