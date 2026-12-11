using System.ComponentModel.DataAnnotations;

namespace SankalpReader.Api.Modules.Books;

public sealed record RequestUploadUrlRequest(
    [Required, MaxLength(300)] string FileName,
    [Required, MaxLength(128)] string MimeType,
    [Range(1, long.MaxValue)] long SizeBytes,
    [MaxLength(300)] string? Title,
    [MaxLength(200)] string? Author,
    [MaxLength(128)] string? ContentHash = null,
    bool AllowDuplicate = false
);

public sealed record RequestUploadUrlResponse(
    Guid BookId,
    string UploadUrl,
    string ObjectKey
);

public sealed record ConfirmUploadRequest(
    [MaxLength(128)] string? ContentHash
);

public sealed record BookDto(
    Guid Id,
    string Title,
    string? Author,
    string Format,
    string OriginalFileName,
    long SizeBytes,
    DateTimeOffset CreatedAtUtc
);

public sealed record DownloadUrlResponse(
    string DownloadUrl,
    DateTimeOffset ExpiresAtUtc
);
