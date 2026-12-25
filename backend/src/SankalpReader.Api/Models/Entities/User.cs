namespace SankalpReader.Api.Infrastructure.Persistence.Entities;

public sealed class User
{
    public Guid Id { get; set; }
    public string Email { get; set; } = string.Empty;
    public string? PasswordHash { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string? AvatarUrl { get; set; }
    public string Plan { get; set; } = "Free";
    public long UsedStorageBytes { get; set; }
    public bool IsEmailVerified { get; set; }
    public string? EmailVerificationTokenHash { get; set; }
    public DateTimeOffset? EmailVerificationExpiresAtUtc { get; set; }
    public Guid? ActiveSessionId { get; set; }
    public DateTimeOffset? LastLoginAtUtc { get; set; }
    public string? LastLoginIp { get; set; }
    public string? LastLoginUserAgent { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; }
    public bool IsDeleted { get; set; }
    public DateTimeOffset? DeletedAtUtc { get; set; }

    public ICollection<RefreshToken> RefreshTokens { get; set; } = [];
    public ICollection<UserExternalLogin> ExternalLogins { get; set; } = [];
    public ICollection<PaymentOrder> PaymentOrders { get; set; } = [];
    public ICollection<Book> Books { get; set; } = [];
}
