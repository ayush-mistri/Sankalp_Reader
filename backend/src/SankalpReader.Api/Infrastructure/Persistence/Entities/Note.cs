namespace SankalpReader.Api.Infrastructure.Persistence.Entities;

public sealed class Note
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public Guid BookId { get; set; }
    public Guid? HighlightId { get; set; }
    public int? PageNumber { get; set; }
    public string Content { get; set; } = string.Empty;
    public string? TagsCsv { get; set; }
    public bool IsDeleted { get; set; }
    public DateTimeOffset? DeletedAtUtc { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; }
}
