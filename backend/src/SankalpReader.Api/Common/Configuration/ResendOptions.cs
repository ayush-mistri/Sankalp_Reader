namespace SankalpReader.Api.Common.Configuration;

public sealed class ResendOptions
{
    public const string SectionName = "Resend";

    public string ApiKey { get; set; } = string.Empty;
    public string FromEmail { get; set; } = "Sankalp Reader <onboarding@resend.dev>";
    public string AppBaseUrl { get; set; } = "http://localhost:3000";
    public bool DevConsoleFallback { get; set; } = true;
}
