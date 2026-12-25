namespace SankalpReader.Api.Infrastructure.Persistence.Entities;

public sealed class SupportSuggestion
{
    public Guid Id { get; set; }
    public Guid? UserId { get; set; }
    public string? SenderEmail { get; set; }
    public string? SenderName { get; set; }
    public string Category { get; set; } = "Feature Idea";
    public string Message { get; set; } = string.Empty;
    public string? AttachmentFileName { get; set; }
    public string? AttachmentDataUrl { get; set; }
    public string Status { get; set; } = "New";
    public DateTimeOffset CreatedAtUtc { get; set; }
}
