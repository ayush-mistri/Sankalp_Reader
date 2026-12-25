namespace SankalpReader.Api.Infrastructure.Persistence.Entities;

public sealed class Book
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Author { get; set; }
    public string Format { get; set; } = string.Empty; // pdf | epub | txt
    public string MimeType { get; set; } = string.Empty;
    public string OriginalFileName { get; set; } = string.Empty;
    public long SizeBytes { get; set; }
    public string R2ObjectKey { get; set; } = string.Empty;
    public string? ContentHash { get; set; }
    public bool IsUploadConfirmed { get; set; }
    public bool IsDeleted { get; set; }
    public DateTimeOffset? DeletedAtUtc { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; }

    public User User { get; set; } = null!;
}
