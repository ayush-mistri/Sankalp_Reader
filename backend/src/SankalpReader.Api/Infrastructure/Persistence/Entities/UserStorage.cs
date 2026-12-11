namespace SankalpReader.Api.Infrastructure.Persistence.Entities;

public sealed class UserStorage
{
    public Guid UserId { get; set; }
    public long UsedBytes { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; }

    public User User { get; set; } = null!;
}
