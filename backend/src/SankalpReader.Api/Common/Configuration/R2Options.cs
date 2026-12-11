namespace SankalpReader.Api.Common.Configuration;

public sealed class R2Options
{
    public const string SectionName = "R2";

    public string AccountId { get; set; } = string.Empty;
    public string AccessKeyId { get; set; } = string.Empty;
    public string SecretAccessKey { get; set; } = string.Empty;
    public string BucketName { get; set; } = string.Empty;
    public int PresignedUploadMinutes { get; set; } = 15;
    public int PresignedDownloadMinutes { get; set; } = 10;

    public string EndpointUrl => $"https://{AccountId}.r2.cloudflarestorage.com";
    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(AccountId) &&
        !string.IsNullOrWhiteSpace(AccessKeyId) &&
        !string.IsNullOrWhiteSpace(SecretAccessKey) &&
        !string.IsNullOrWhiteSpace(BucketName);
}
