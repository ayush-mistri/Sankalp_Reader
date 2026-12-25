namespace SankalpReader.Api.Infrastructure.Email;

public sealed record EmailAttachment(
    string FileName,
    string ContentType,
    byte[] Content
);

public interface IEmailService
{
    Task SendVerificationEmailAsync(
        string toEmail,
        string fullName,
        string verificationUrl,
        CancellationToken cancellationToken = default);

    Task SendVerificationCodeAsync(
        string toEmail,
        string fullName,
        string code,
        CancellationToken cancellationToken = default);

    Task SendSuggestionEmailAsync(
        string? senderEmail,
        string? senderName,
        string category,
        string message,
        EmailAttachment? attachment = null,
        CancellationToken cancellationToken = default);
}
