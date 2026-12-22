using System.ComponentModel.DataAnnotations;

namespace SankalpReader.Api.Modules.Auth;

public sealed record RegisterRequest(
    [Required, EmailAddress, MaxLength(320)] string Email,
    [Required, MinLength(8), MaxLength(128)] string Password,
    [Required, MinLength(1), MaxLength(150)] string FullName
);

public sealed record LoginRequest(
    [Required, EmailAddress] string Email,
    [Required] string Password
);

public sealed record UserProfileDto(
    Guid Id,
    string Email,
    string FullName,
    string Plan,
    bool IsEmailVerified,
    long UsedStorageBytes,
    long MaxStorageBytes,
    long MaxFileSizeBytes,
    bool HasPassword = true,
    IReadOnlyList<string>? LinkedProviders = null,
    string? AvatarUrl = null,
    DateTimeOffset? LastLoginAtUtc = null,
    string? CurrentDevice = null,
    bool IsAdmin = false,
    DateTimeOffset? TrialEndsAtUtc = null,
    bool IsTrialActive = false,
    bool TrialExpired = false
);

public sealed record AuthResponse(
    string AccessToken,
    UserProfileDto User
);
