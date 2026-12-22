namespace SankalpReader.Api.Infrastructure.Persistence.Entities;

public sealed class UserWorkspaceState
{
    public Guid UserId { get; set; }
    public string ReadingStatsJson { get; set; } = "{}";
    public string FoldersJson { get; set; } = "[]";
    public string BookMetaJson { get; set; } = "{}";
    public string WordGameJson { get; set; } = "{}";
    public string PreferencesJson { get; set; } = "{}";
    public DateTimeOffset UpdatedAtUtc { get; set; }

    public User User { get; set; } = null!;
}
