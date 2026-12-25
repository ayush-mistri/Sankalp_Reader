using System.Net;
using System.Net.Mail;
using Microsoft.Extensions.Options;
using SankalpReader.Api.Common.Configuration;

namespace SankalpReader.Api.Infrastructure.Email;

public sealed class SmtpEmailService : IEmailService
{
    private readonly SmtpOptions _options;
    private readonly EmailUsageTracker _usageTracker;
    private readonly ILogger<SmtpEmailService> _logger;

    public SmtpEmailService(IOptions<SmtpOptions> options, EmailUsageTracker usageTracker, ILogger<SmtpEmailService> logger)
    {
        _options = options.Value;
        _usageTracker = usageTracker;
        _logger = logger;
    }

    public async Task SendVerificationEmailAsync(
        string toEmail,
        string fullName,
        string verificationUrl,
        CancellationToken cancellationToken = default)
    {
        if (!_options.IsConfigured)
        {
            throw new InvalidOperationException("SMTP is not configured.");
        }

        var fromAddress = string.IsNullOrWhiteSpace(_options.FromEmail)
            ? _options.Username.Trim()
            : _options.FromEmail.Trim();

        using var message = new MailMessage
        {
            From = new MailAddress(fromAddress, _options.FromName),
            Subject = "Verify your Sankalp Reader account",
            IsBodyHtml = true,
            Body = $"""
                <div style="font-family: Georgia, serif; color: #1f1a17; line-height: 1.6;">
                  <p>Hi {WebUtility.HtmlEncode(fullName)},</p>
                  <p>Welcome to <strong>Sankalp Reader</strong>. Click the button below to verify your email address:</p>
                  <p style="margin: 20px 0;">
                    <a href="{WebUtility.HtmlEncode(verificationUrl)}"
                       style="display: inline-block; background: #14804A; color: #ffffff; text-decoration: none; padding: 10px 20px; border-radius: 8px; font-family: sans-serif; font-weight: 600;">
                      Verify my email
                    </a>
                  </p>
                  <p style="font-size: 13px; color: #5c534a;">Or copy this link: {WebUtility.HtmlEncode(verificationUrl)}</p>
                  <p style="font-size: 12px; color: #5c534a;">This link expires in 24 hours.</p>
                </div>
                """
        };
        message.To.Add(toEmail);

        using var client = new SmtpClient(_options.Host, _options.Port)
        {
            EnableSsl = _options.EnableSsl,
            UseDefaultCredentials = false,
            Credentials = new NetworkCredential(_options.Username.Trim(), _options.Password.Trim()),
            Timeout = 15000,
        };

        try
        {
            await client.SendMailAsync(message, cancellationToken);
            _usageTracker.RecordSent();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed to send verification email via SMTP to {Email}", toEmail);
            throw new InvalidOperationException("Failed to send verification email.");
        }
    }

    public async Task SendVerificationCodeAsync(
        string toEmail,
        string fullName,
        string code,
        CancellationToken cancellationToken = default)
    {
        if (!_options.IsConfigured)
        {
            throw new InvalidOperationException("SMTP is not configured.");
        }

        var fromAddress = string.IsNullOrWhiteSpace(_options.FromEmail)
            ? _options.Username.Trim()
            : _options.FromEmail.Trim();

        using var message = new MailMessage
        {
            From = new MailAddress(fromAddress, _options.FromName),
            Subject = $"Your Sankalp Reader verification code: {code}",
            IsBodyHtml = true,
            Body = $"""
                <div style="font-family: Georgia, serif; color: #1f1a17; line-height: 1.6; max-width: 480px;">
                  <p>Hi {WebUtility.HtmlEncode(fullName)},</p>
                  <p>Enter this 6-digit verification code in <strong>Sankalp Reader</strong> to verify your email and create your account:</p>
                  <div style="margin: 20px 0; padding: 16px 24px; background: #faf7f0; border: 1px solid #dfd8c8; border-radius: 10px; text-align: center; font-family: monospace; font-size: 30px; font-weight: 700; letter-spacing: 8px; color: #173c2a;">
                    {WebUtility.HtmlEncode(code)}
                  </div>
                  <p style="font-size: 12px; color: #5c534a;">This code expires in 15 minutes. Your account will not be created until you verify.</p>
                </div>
                """
        };
        message.To.Add(toEmail);

        using var client = new SmtpClient(_options.Host, _options.Port)
        {
            EnableSsl = _options.EnableSsl,
            UseDefaultCredentials = false,
            Credentials = new NetworkCredential(_options.Username.Trim(), _options.Password.Trim()),
            Timeout = 15000,
        };

        try
        {
            await client.SendMailAsync(message, cancellationToken);
            _usageTracker.RecordSent();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed to send verification code via SMTP to {Email}", toEmail);
            throw new InvalidOperationException("Failed to send verification code.");
        }
    }

    public async Task SendSuggestionEmailAsync(
        string? senderEmail,
        string? senderName,
        string category,
        string message,
        EmailAttachment? attachment = null,
        CancellationToken cancellationToken = default)
    {
        if (!_options.IsConfigured)
        {
            throw new InvalidOperationException("SMTP is not configured.");
        }

        var adminEmail = string.IsNullOrWhiteSpace(_options.FromEmail)
            ? _options.Username.Trim()
            : _options.FromEmail.Trim();
        var cleanUserEmail = string.IsNullOrWhiteSpace(senderEmail) ? null : senderEmail.Trim();
        var cleanUserName = string.IsNullOrWhiteSpace(senderName) ? "Reader User" : senderName.Trim();

        using var mail = new MailMessage
        {
            From = new MailAddress(adminEmail, _options.FromName),
            Subject = $"[Sankalp Reader Suggestion · {category}] from {cleanUserName}",
            IsBodyHtml = true,
            Body = $"""
                <div style="font-family: Georgia, serif; color: #1f1a17; line-height: 1.6;">
                  <p><strong>Category:</strong> {WebUtility.HtmlEncode(category)}</p>
                  <p><strong>From:</strong> {WebUtility.HtmlEncode(cleanUserName)} ({WebUtility.HtmlEncode(cleanUserEmail ?? "Not provided")})</p>
                  <hr style="border: none; border-top: 1px solid #ddd; margin: 16px 0;" />
                  <p style="white-space: pre-wrap;">{WebUtility.HtmlEncode(message)}</p>
                </div>
                """
        };
        mail.To.Add(adminEmail);
        if (!string.IsNullOrWhiteSpace(cleanUserEmail))
        {
            mail.ReplyToList.Add(new MailAddress(cleanUserEmail, cleanUserName));
        }
        if (attachment is not null && attachment.Content.Length > 0)
        {
            mail.Attachments.Add(new Attachment(
                new MemoryStream(attachment.Content),
                attachment.FileName,
                attachment.ContentType));
        }

        using var client = new SmtpClient(_options.Host, _options.Port)
        {
            EnableSsl = _options.EnableSsl,
            UseDefaultCredentials = false,
            Credentials = new NetworkCredential(_options.Username.Trim(), _options.Password.Trim()),
            Timeout = 15000,
        };

        try
        {
            await client.SendMailAsync(mail, cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed to send suggestion email via SMTP.");
            throw new InvalidOperationException("Failed to send suggestion email.");
        }
    }
}
