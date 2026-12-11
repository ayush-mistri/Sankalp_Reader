using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.Extensions.Options;
using SankalpReader.Api.Common.Configuration;

namespace SankalpReader.Api.Infrastructure.Email;

public sealed class ResendEmailService : IEmailService
{
    private readonly HttpClient _httpClient;
    private readonly ResendOptions _options;
    private readonly ILogger<ResendEmailService> _logger;

    public ResendEmailService(
        HttpClient httpClient,
        IOptions<ResendOptions> options,
        ILogger<ResendEmailService> logger)
    {
        _httpClient = httpClient;
        _options = options.Value;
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
}
