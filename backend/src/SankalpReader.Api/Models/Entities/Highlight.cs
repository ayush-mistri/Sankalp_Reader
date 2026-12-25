namespace SankalpReader.Api.Infrastructure.Persistence.Entities;

public sealed class Highlight
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public Guid BookId { get; set; }
    public int SchemaVersion { get; set; } = 1;
    public string InkType { get; set; } = "idea"; // idea | quote | doubt | todo
    public int PageNumber { get; set; }
    public string SelectedText { get; set; } = string.Empty;
    public string? AnchorJson { get; set; } // PDF rects / coordinates
    public bool IsDeleted { get; set; }
    public DateTimeOffset? DeletedAtUtc { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; }
}
