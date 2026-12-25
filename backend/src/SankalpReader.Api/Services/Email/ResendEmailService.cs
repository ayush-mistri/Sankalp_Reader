using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.Extensions.Options;
using SankalpReader.Api.Common.Configuration;

namespace SankalpReader.Api.Infrastructure.Email;

public sealed class ResendEmailService : IEmailService
{
    private readonly HttpClient _httpClient;
    private readonly ResendOptions _options;
    private readonly EmailUsageTracker _usageTracker;
    private readonly ILogger<ResendEmailService> _logger;

    public ResendEmailService(
        HttpClient httpClient,
        IOptions<ResendOptions> options,
        EmailUsageTracker usageTracker,
        ILogger<ResendEmailService> logger)
    {
        _httpClient = httpClient;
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
        if (string.IsNullOrWhiteSpace(_options.ApiKey))
        {
            if (_options.DevConsoleFallback)
            {
                _logger.LogWarning(
                    "Resend API key not configured. Dev verification link for {Email}: {VerificationUrl}",
                    toEmail,
                    verificationUrl);
                return;
            }

            throw new InvalidOperationException("Resend API key is not configured.");
        }

        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.resend.com/emails");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _options.ApiKey);
        request.Content = JsonContent.Create(new
        {
            from = _options.FromEmail,
            to = new[] { toEmail },
            subject = "Verify your Sankalp Reader account",
            html = $"""
                <p>Hi {System.Net.WebUtility.HtmlEncode(fullName)},</p>
                <p>Welcome to <strong>Sankalp Reader</strong>. Click the link below to verify your email address:</p>
                <p><a href="{verificationUrl}">Verify my email</a></p>
                <p>This link expires in 24 hours.</p>
                """
        });

        using var response = await _httpClient.SendAsync(request, cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            var body = await response.Content.ReadAsStringAsync(cancellationToken);
            _logger.LogError("Resend API returned {StatusCode}: {Body}", (int)response.StatusCode, body);
            throw new InvalidOperationException("Failed to send verification email.");
        }
    }

    public async Task SendVerificationCodeAsync(
        string toEmail,
        string fullName,
        string code,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(_options.ApiKey))
        {
            if (_options.DevConsoleFallback)
            {
                _logger.LogWarning(
                    "Resend API key not configured. Dev 6-digit verification code for {Email}: {Code}",
                    toEmail,
                    code);
                return;
            }

            throw new InvalidOperationException("Resend API key is not configured.");
        }

        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.resend.com/emails");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _options.ApiKey);
        request.Content = JsonContent.Create(new
        {
            from = _options.FromEmail,
            to = new[] { toEmail },
            subject = $"Your Sankalp Reader verification code: {code}",
            html = $"""
                <div style="font-family: Georgia, serif; color: #1f1a17; line-height: 1.6; max-width: 480px;">
                  <p>Hi {System.Net.WebUtility.HtmlEncode(fullName)},</p>
                  <p>Enter this 6-digit verification code in <strong>Sankalp Reader</strong> to verify your email and create your account:</p>
                  <div style="margin: 20px 0; padding: 16px 24px; background: #faf7f0; border: 1px solid #dfd8c8; border-radius: 10px; text-align: center; font-family: monospace; font-size: 30px; font-weight: 700; letter-spacing: 8px; color: #173c2a;">
                    {System.Net.WebUtility.HtmlEncode(code)}
                  </div>
                  <p style="font-size: 12px; color: #5c534a;">This code expires in 15 minutes. Your account will not be created until you verify.</p>
                </div>
                """
        });

        using var response = await _httpClient.SendAsync(request, cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            var body = await response.Content.ReadAsStringAsync(cancellationToken);
            _logger.LogError("Resend API returned {StatusCode}: {Body}", (int)response.StatusCode, body);
            throw new InvalidOperationException("Failed to send verification code.");
        }
        _usageTracker.RecordSent();
    }

    public async Task SendSuggestionEmailAsync(
        string? senderEmail,
        string? senderName,
        string category,
        string message,
        EmailAttachment? attachment = null,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(_options.ApiKey))
        {
            if (_options.DevConsoleFallback)
            {
                _logger.LogWarning(
                    "Resend API key not configured. Dev suggestion [{Category}] from {Name} ({Email}) [attachment={Attachment}]: {Message}",
                    category,
                    senderName ?? "Reader User",
                    senderEmail ?? "anonymous",
                    attachment?.FileName ?? "none",
                    message);
                return;
            }

            throw new InvalidOperationException("Resend API key is not configured.");
        }

        var cleanUserName = string.IsNullOrWhiteSpace(senderName) ? "Reader User" : senderName.Trim();
        var cleanUserEmail = string.IsNullOrWhiteSpace(senderEmail) ? null : senderEmail.Trim();

        var payload = new Dictionary<string, object?>
        {
            ["from"] = _options.FromEmail,
            ["to"] = new[] { "sankalpreader03@gmail.com" },
            ["reply_to"] = cleanUserEmail,
            ["subject"] = $"[Sankalp Reader Suggestion · {category}] from {cleanUserName}",
            ["html"] = $"""
                <p><strong>Category:</strong> {System.Net.WebUtility.HtmlEncode(category)}</p>
                <p><strong>From:</strong> {System.Net.WebUtility.HtmlEncode(cleanUserName)} ({System.Net.WebUtility.HtmlEncode(cleanUserEmail ?? "Not provided")})</p>
                <hr />
                <p style="white-space: pre-wrap;">{System.Net.WebUtility.HtmlEncode(message)}</p>
                """
        };

        if (attachment is not null && attachment.Content.Length > 0)
        {
            payload["attachments"] = new[]
            {
                new
                {
                    filename = attachment.FileName,
                    content = Convert.ToBase64String(attachment.Content)
                }
            };
        }

        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.resend.com/emails");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _options.ApiKey);
        request.Content = JsonContent.Create(payload);

        using var response = await _httpClient.SendAsync(request, cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            var body = await response.Content.ReadAsStringAsync(cancellationToken);
            _logger.LogError("Resend API suggestion returned {StatusCode}: {Body}", (int)response.StatusCode, body);
            throw new InvalidOperationException("Failed to send suggestion email.");
        }
    }
}
