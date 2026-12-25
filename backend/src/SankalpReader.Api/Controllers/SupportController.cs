using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using SankalpReader.Api.Infrastructure.Email;

namespace SankalpReader.Api.Controllers;

[ApiController]
[Route("api/support")]
public sealed class SupportController : ControllerBase
{
    private const int MaxAttachmentBytes = 3 * 1024 * 1024; // 3 MB

    private static readonly HashSet<string> AllowedCategories = new(StringComparer.OrdinalIgnoreCase)
    {
        "Feature Idea",
        "Bug Report",
        "UI / Design",
        "Other"
    };

    private static readonly HashSet<string> AllowedImageTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "image/png",
        "image/jpeg",
        "image/jpg",
        "image/webp",
        "image/gif"
    };

    private readonly IEmailService _emailService;

    public SupportController(IEmailService emailService)
    {
        _emailService = emailService;
    }

    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    [HttpPost("suggestion")]
    public async Task<IActionResult> SubmitSuggestion(
        [FromBody] SubmitSuggestionRequest request,
        CancellationToken cancellationToken)
    {
        var message = request.Message?.Trim() ?? string.Empty;
        if (message.Length < 5)
        {
            return BadRequest(new { error = "Please enter at least 5 characters for your suggestion." });
        }
        if (message.Length > 2000)
        {
            return BadRequest(new { error = "Suggestion must be 2,000 characters or fewer." });
        }

        EmailAttachment? attachment = null;
        if (!string.IsNullOrWhiteSpace(request.AttachmentBase64))
        {
            var rawBase64 = request.AttachmentBase64.Trim();
            var commaIdx = rawBase64.IndexOf(',');
            if (rawBase64.StartsWith("data:", StringComparison.OrdinalIgnoreCase) && commaIdx > 0)
            {
                rawBase64 = rawBase64[(commaIdx + 1)..];
            }

            byte[] bytes;
            try
            {
                bytes = Convert.FromBase64String(rawBase64);
            }
            catch (FormatException)
            {
                return BadRequest(new { error = "Invalid image attachment encoding." });
            }

            if (bytes.Length > MaxAttachmentBytes)
            {
                return BadRequest(new { error = "Screenshot image must be 3 MB or smaller." });
            }

            var contentType = string.IsNullOrWhiteSpace(request.AttachmentContentType)
                ? "image/png"
                : request.AttachmentContentType.Trim();
            if (!AllowedImageTypes.Contains(contentType))
            {
                return BadRequest(new { error = "Only PNG, JPG, WEBP, or GIF images are supported." });
            }

            var fileName = Path.GetFileName(request.AttachmentFileName?.Trim() ?? string.Empty);
            if (string.IsNullOrWhiteSpace(fileName))
            {
                fileName = "screenshot.png";
            }

            attachment = new EmailAttachment(fileName, contentType, bytes);
        }

        var category = AllowedCategories.Contains(request.Category?.Trim() ?? string.Empty)
            ? request.Category!.Trim()
            : "Feature Idea";

        var claimEmail = User.FindFirstValue(ClaimTypes.Email);
        var claimName = User.FindFirstValue(ClaimTypes.Name);

        var senderEmail = string.IsNullOrWhiteSpace(request.Email) ? claimEmail : request.Email.Trim();
        var senderName = string.IsNullOrWhiteSpace(request.Name) ? claimName : request.Name.Trim();

        await _emailService.SendSuggestionEmailAsync(
            senderEmail,
            senderName,
            category,
            message,
            attachment,
            cancellationToken);

        return Ok(new { ok = true, message = "Thank you! Your suggestion has been sent." });
    }
}

public sealed record SubmitSuggestionRequest(
    string? Category,
    string? Message,
    string? Email,
    string? Name,
    string? AttachmentBase64,
    string? AttachmentFileName,
    string? AttachmentContentType
);
