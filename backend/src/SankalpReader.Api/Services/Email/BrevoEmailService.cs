using System.Net;
using System.Net.Http.Json;
using Microsoft.Extensions.Options;
using SankalpReader.Api.Common.Configuration;

namespace SankalpReader.Api.Infrastructure.Email;

public sealed class BrevoEmailService : IEmailService
{
    private readonly HttpClient _httpClient;
    private readonly BrevoOptions _options;
    private readonly EmailUsageTracker _usageTracker;
    private readonly ILogger<BrevoEmailService> _logger;

    public BrevoEmailService(
        HttpClient httpClient,
        IOptions<BrevoOptions> options,
        EmailUsageTracker usageTracker,
        ILogger<BrevoEmailService> logger)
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
        if (!_options.IsConfigured)
        {
            throw new InvalidOperationException("Brevo API is not configured.");
        }

        var senderName = string.IsNullOrWhiteSpace(_options.FromName) ? "Sankalp Reader" : _options.FromName.Trim();
        var senderEmail = _options.FromEmail.Trim();

        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.brevo.com/v3/smtp/email");
        request.Headers.Add("api-key", _options.ApiKey.Trim());
        request.Content = JsonContent.Create(new
        {
            sender = new
            {
                name = senderName,
                email = senderEmail,
            },
            replyTo = new
            {
                email = senderEmail,
                name = senderName,
            },
            to = new[]
            {
                new { email = toEmail, name = fullName }
            },
            subject = "Verify your Sankalp Reader account",
            htmlContent = $"""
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
        });

        using var response = await _httpClient.SendAsync(request, cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            var body = await response.Content.ReadAsStringAsync(cancellationToken);
            _logger.LogError("Brevo API returned {StatusCode}: {Body}", (int)response.StatusCode, body);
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
            throw new InvalidOperationException("Brevo API is not configured.");
        }

        var senderName = string.IsNullOrWhiteSpace(_options.FromName) ? "Sankalp Reader" : _options.FromName.Trim();
        var senderEmail = _options.FromEmail.Trim();

        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.brevo.com/v3/smtp/email");
        request.Headers.Add("api-key", _options.ApiKey.Trim());
        request.Content = JsonContent.Create(new
        {
            sender = new { name = senderName, email = senderEmail },
            replyTo = new { email = senderEmail, name = senderName },
            to = new[] { new { email = toEmail, name = fullName } },
            subject = $"Your Sankalp Reader verification code: {code}",
            htmlContent = $"""
                <div style="font-family: Georgia, serif; color: #1f1a17; line-height: 1.6; max-width: 480px;">
                  <p>Hi {WebUtility.HtmlEncode(fullName)},</p>
                  <p>Enter this 6-digit verification code in <strong>Sankalp Reader</strong> to verify your email and create your account:</p>
                  <div style="margin: 20px 0; padding: 16px 24px; background: #faf7f0; border: 1px solid #dfd8c8; border-radius: 10px; text-align: center; font-family: monospace; font-size: 30px; font-weight: 700; letter-spacing: 8px; color: #173c2a;">
                    {WebUtility.HtmlEncode(code)}
                  </div>
                  <p style="font-size: 12px; color: #5c534a;">This code expires in 15 minutes. Your account will not be created until you verify.</p>
                </div>
                """
        });

        using var response = await _httpClient.SendAsync(request, cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            var body = await response.Content.ReadAsStringAsync(cancellationToken);
            _logger.LogError("Brevo API returned {StatusCode}: {Body}", (int)response.StatusCode, body);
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
        if (!_options.IsConfigured)
        {
            throw new InvalidOperationException("Brevo API is not configured.");
        }

        var adminEmail = _options.FromEmail.Trim();
        var adminName = string.IsNullOrWhiteSpace(_options.FromName) ? "Sankalp Reader" : _options.FromName.Trim();
        var cleanUserEmail = string.IsNullOrWhiteSpace(senderEmail) ? null : senderEmail.Trim();
        var cleanUserName = string.IsNullOrWhiteSpace(senderName) ? "Reader User" : senderName.Trim();

        var bodyPayload = new Dictionary<string, object?>
        {
            ["sender"] = new { name = adminName, email = adminEmail },
            ["replyTo"] = new { email = cleanUserEmail ?? adminEmail, name = cleanUserName },
            ["to"] = new[] { new { email = adminEmail, name = adminName } },
            ["subject"] = $"[Sankalp Reader Suggestion · {category}] from {cleanUserName}",
            ["htmlContent"] = $"""
                <div style="font-family: Georgia, serif; color: #1f1a17; line-height: 1.6;">
                  <p><strong>Category:</strong> {WebUtility.HtmlEncode(category)}</p>
                  <p><strong>From:</strong> {WebUtility.HtmlEncode(cleanUserName)} ({WebUtility.HtmlEncode(cleanUserEmail ?? "Not provided")})</p>
                  <hr style="border: none; border-top: 1px solid #ddd; margin: 16px 0;" />
                  <p style="white-space: pre-wrap;">{WebUtility.HtmlEncode(message)}</p>
                </div>
                """
        };

        if (attachment is not null && attachment.Content.Length > 0)
        {
            bodyPayload["attachment"] = new[]
            {
                new
                {
                    name = attachment.FileName,
                    content = Convert.ToBase64String(attachment.Content)
                }
            };
        }

        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.brevo.com/v3/smtp/email");
        request.Headers.Add("api-key", _options.ApiKey.Trim());
        request.Content = JsonContent.Create(bodyPayload);

        using var response = await _httpClient.SendAsync(request, cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            var body = await response.Content.ReadAsStringAsync(cancellationToken);
            _logger.LogError("Brevo API suggestion returned {StatusCode}: {Body}", (int)response.StatusCode, body);
            throw new InvalidOperationException("Failed to send suggestion email.");
        }
    }
}
