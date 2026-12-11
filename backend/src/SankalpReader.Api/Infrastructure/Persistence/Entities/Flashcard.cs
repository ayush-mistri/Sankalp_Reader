namespace SankalpReader.Api.Infrastructure.Persistence.Entities;

public sealed class Flashcard
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public Guid DeckId { get; set; }
    public Guid? HighlightId { get; set; }
    public string Front { get; set; } = string.Empty;
    public string Back { get; set; } = string.Empty;
    public int Repetitions { get; set; }
    public int IntervalDays { get; set; }
    public double EaseFactor { get; set; } = 2.5;
    public DateTimeOffset NextReviewAtUtc { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; }
}
