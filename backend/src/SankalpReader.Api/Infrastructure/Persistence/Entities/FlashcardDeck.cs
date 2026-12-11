namespace SankalpReader.Api.Infrastructure.Persistence.Entities;

public sealed class FlashcardDeck
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public string Title { get; set; } = string.Empty;
    public DateTimeOffset CreatedAtUtc { get; set; }
}
