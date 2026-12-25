namespace SankalpReader.Api.Common.Configuration;

public sealed class BrevoOptions
{
    public const string SectionName = "Brevo";

    public string ApiKey { get; set; } = string.Empty;
    public string FromEmail { get; set; } = "sankalpreader03@gmail.com";
    public string FromName { get; set; } = "Sankalp Reader";

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(ApiKey) &&
        !string.IsNullOrWhiteSpace(FromEmail);
}
