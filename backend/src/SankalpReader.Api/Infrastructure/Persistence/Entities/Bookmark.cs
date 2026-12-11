namespace SankalpReader.Api.Infrastructure.Persistence.Entities;

public sealed class Bookmark
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public Guid BookId { get; set; }
    public int PageNumber { get; set; }
    public string? Label { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; }
}
