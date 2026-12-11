using System.Net;
using Amazon.Runtime;
using Amazon.S3;
using Amazon.S3.Model;
using Microsoft.Extensions.Options;
using SankalpReader.Api.Common.Configuration;

namespace SankalpReader.Api.Infrastructure.Storage;

public sealed class R2StorageService : IR2StorageService, IDisposable
{
    private readonly R2Options _options;
    private readonly AmazonS3Client? _client;

    public R2StorageService(IOptions<R2Options> options)
    {
        _options = options.Value;

        if (_options.IsConfigured)
        {
            var credentials = new BasicAWSCredentials(_options.AccessKeyId, _options.SecretAccessKey);
            var config = new AmazonS3Config
            {
                ServiceURL = _options.EndpointUrl,
                ForcePathStyle = true,
                RequestChecksumCalculation = RequestChecksumCalculation.WHEN_REQUIRED,
                ResponseChecksumValidation = ResponseChecksumValidation.WHEN_REQUIRED
            };

            _client = new AmazonS3Client(credentials, config);
        }
    }

    public Task<string> CreatePresignedUploadUrlAsync(string objectKey, string contentType, TimeSpan expiresIn)
    {
        var client = EnsureConfigured();
        var request = new GetPreSignedUrlRequest
        {
            BucketName = _options.BucketName,
            Key = objectKey,
            Verb = HttpVerb.PUT,
            ContentType = contentType,
            Expires = DateTime.UtcNow.Add(expiresIn)
        };

        return client.GetPreSignedURLAsync(request);
    }

    public Task<string> CreatePresignedDownloadUrlAsync(string objectKey, string downloadFileName, TimeSpan expiresIn)
    {
        var client = EnsureConfigured();
        var encodedName = Uri.EscapeDataString(downloadFileName);
        var request = new GetPreSignedUrlRequest
        {
            BucketName = _options.BucketName,
            Key = objectKey,
            Verb = HttpVerb.GET,
            Expires = DateTime.UtcNow.Add(expiresIn),
            ResponseHeaderOverrides = new ResponseHeaderOverrides
            {
                ContentDisposition = $"inline; filename*=UTF-8''{encodedName}"
            }
        };

        return client.GetPreSignedURLAsync(request);
    }

    public async Task<R2ObjectMetadata?> HeadObjectAsync(string objectKey, CancellationToken cancellationToken = default)
    {
        var client = EnsureConfigured();
        try
        {
            var response = await client.GetObjectMetadataAsync(new GetObjectMetadataRequest
            {
                BucketName = _options.BucketName,
                Key = objectKey
            }, cancellationToken);

            return new R2ObjectMetadata(
                response.ContentLength,
                response.Headers.ContentType,
                response.ETag?.Trim('"'));
        }
        catch (AmazonS3Exception ex) when (ex.StatusCode == HttpStatusCode.NotFound)
        {
            return null;
        }
    }

    public async Task DeleteObjectAsync(string objectKey, CancellationToken cancellationToken = default)
    {
        var client = EnsureConfigured();
        await client.DeleteObjectAsync(new DeleteObjectRequest
        {
            BucketName = _options.BucketName,
            Key = objectKey
        }, cancellationToken);
    }

    private AmazonS3Client EnsureConfigured() =>
        _client ?? throw new InvalidOperationException("Cloudflare R2 storage is not configured.");

    public void Dispose() => _client?.Dispose();
}
