namespace SankalpReader.Api.Infrastructure.Persistence.Entities;

public sealed class ReadingProgress
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public Guid BookId { get; set; }
    public int CurrentPage { get; set; } = 1;
    public int TotalPages { get; set; } = 1;
    public DateTimeOffset UpdatedAtUtc { get; set; }
}
