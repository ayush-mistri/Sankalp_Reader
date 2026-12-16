namespace SankalpReader.Api.Common.Configuration;

public sealed class AdminOptions
{
    public const string SectionName = "Admin";

    public string[] Emails { get; set; } = ["sankalpreader03@gmail.com"];

    public bool IsAdminEmail(string? email) =>
        !string.IsNullOrWhiteSpace(email) &&
        Emails.Any(allowed => string.Equals(allowed?.Trim(), email.Trim(), StringComparison.OrdinalIgnoreCase));
}
