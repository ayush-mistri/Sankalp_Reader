using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using SankalpReader.Api.Common.Configuration;
using SankalpReader.Api.Common.Security;
using SankalpReader.Api.Infrastructure.Persistence;
using SankalpReader.Api.Infrastructure.Persistence.Entities;
using SankalpReader.Api.Infrastructure.Storage;

namespace SankalpReader.Api.Modules.Books;

[ApiController]
[Authorize]
[Route("api/books")]
public sealed class BooksController : ControllerBase
{
    private static readonly Dictionary<string, (string Format, string[] AllowedMimeTypes)> AllowedFormats =
        new(StringComparer.OrdinalIgnoreCase)
        {
            [".pdf"] = ("pdf", ["application/pdf"]),
            [".epub"] = ("epub", ["application/epub+zip", "application/octet-stream"]),
            [".txt"] = ("txt", ["text/plain"])
        };

    private readonly AppDbContext _db;
    private readonly IR2StorageService _r2;
    private readonly R2Options _r2Options;
    private readonly PlanLimitsOptions _planLimits;

    public BooksController(
        AppDbContext db,
        IR2StorageService r2,
        IOptions<R2Options> r2Options,
        IOptions<PlanLimitsOptions> planLimits)
    {
        _db = db;
        _r2 = r2;
        _r2Options = r2Options.Value;
        _planLimits = planLimits.Value;
    }

    [HttpPost("upload-url")]
    public async Task<ActionResult<RequestUploadUrlResponse>> RequestUploadUrl(
        [FromBody] RequestUploadUrlRequest request,
        CancellationToken cancellationToken)
    {
        var ext = Path.GetExtension(request.FileName).ToLowerInvariant();
        if (!AllowedFormats.TryGetValue(ext, out var formatInfo))
        {
            return BadRequest(new { error = "Unsupported file format. Only PDF, EPUB, and TXT are allowed." });
        }

        var normalizedMime = request.MimeType.Trim().ToLowerInvariant();
        if (!formatInfo.AllowedMimeTypes.Contains(normalizedMime, StringComparer.OrdinalIgnoreCase))
        {
            return BadRequest(new { error = $"Invalid MIME type '{request.MimeType}' for {formatInfo.Format.ToUpperInvariant()}." });
        }

        var userId = User.GetRequiredUserId();
        var user = await _db.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == userId && !u.IsDeleted, cancellationToken);

        if (user is null)
        {
            return Unauthorized();
        }

        var normalizedFileName = Path.GetFileName(request.FileName);
        var normalizedHash = string.IsNullOrWhiteSpace(request.ContentHash)
            ? null
            : request.ContentHash.Trim();

        if (!request.AllowDuplicate)
        {
            var existing = await _db.Books
                .AsNoTracking()
                .Where(b => b.UserId == userId && !b.IsDeleted && b.IsUploadConfirmed)
                .FirstOrDefaultAsync(b =>
                    (normalizedHash != null && b.ContentHash == normalizedHash) ||
                    (b.OriginalFileName == normalizedFileName && b.SizeBytes == request.SizeBytes),
                    cancellationToken);

            if (existing is not null)
            {
                return Conflict(new
                {
                    error = $"\"{existing.Title}\" is already in your library.",
                    existingBook = ToDto(existing)
                });
            }
        }

        if (!_planLimits.HasFullAccess(user.Plan, user.CreatedAtUtc))
        {
            return StatusCode(StatusCodes.Status402PaymentRequired, new
            {
                code = "TRIAL_EXPIRED",
                error = "Your 7-day free trial has ended. Upgrade to Membership to upload new books."
            });
        }

        var limits = _planLimits.GetEffectiveLimits(user.Plan, user.CreatedAtUtc);
        if (limits.MaxFileSizeBytes > 0 && request.SizeBytes > limits.MaxFileSizeBytes)
        {
            return BadRequest(new
            {
                error = $"File exceeds your plan's max file size limit ({limits.MaxFileSizeBytes / (1024 * 1024)} MB)."
            });
        }

        var usedBytes = user.UsedStorageBytes;
        if (usedBytes + request.SizeBytes > limits.MaxStorageBytes)
        {
            return StatusCode(StatusCodes.Status413PayloadTooLarge, new
            {
                error = "Storage quota exceeded. Delete unused books or upgrade your plan."
            });
        }

        var bookId = Guid.NewGuid();
        var objectKey = $"users/{userId}/books/{bookId}{ext}";
        var now = DateTimeOffset.UtcNow;

        var title = string.IsNullOrWhiteSpace(request.Title)
            ? Path.GetFileNameWithoutExtension(request.FileName).Trim()
            : request.Title.Trim();

        var book = new Book
        {
            Id = bookId,
            UserId = userId,
            Title = string.IsNullOrWhiteSpace(title) ? "Untitled" : title,
            Author = string.IsNullOrWhiteSpace(request.Author) ? null : request.Author.Trim(),
            Format = formatInfo.Format,
            MimeType = normalizedMime,
            OriginalFileName = normalizedFileName,
            SizeBytes = request.SizeBytes,
            ContentHash = normalizedHash,
            R2ObjectKey = objectKey,
            IsUploadConfirmed = false,
            IsDeleted = false,
            CreatedAtUtc = now,
            UpdatedAtUtc = now
        };

        _db.Books.Add(book);
        await _db.SaveChangesAsync(cancellationToken);

        var uploadUrl = await _r2.CreatePresignedUploadUrlAsync(
            objectKey,
            normalizedMime,
            TimeSpan.FromMinutes(_r2Options.PresignedUploadMinutes));

        return Ok(new RequestUploadUrlResponse(bookId, uploadUrl, objectKey));
    }

    [HttpPost("{id:guid}/confirm")]
    public async Task<ActionResult<BookDto>> ConfirmUpload(
        Guid id,
        [FromBody] ConfirmUploadRequest? request,
        CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var book = await _db.Books
            .FirstOrDefaultAsync(b => b.Id == id && b.UserId == userId && !b.IsDeleted, cancellationToken);

        if (book is null)
        {
            return NotFound(new { error = "Book upload record not found." });
        }

        if (book.IsUploadConfirmed)
        {
            return Ok(ToDto(book));
        }

        var meta = await _r2.HeadObjectAsync(book.R2ObjectKey, cancellationToken);
        if (meta is null || meta.ContentLength <= 0)
        {
            return BadRequest(new { error = "Uploaded file not found in storage." });
        }

        var user = await _db.Users
            .FirstOrDefaultAsync(u => u.Id == userId && !u.IsDeleted, cancellationToken);

        if (user is null)
        {
            return Unauthorized();
        }

        var limits = _planLimits.GetEffectiveLimits(user.Plan, user.CreatedAtUtc);
        var currentUsed = user.UsedStorageBytes;

        if ((limits.MaxFileSizeBytes > 0 && meta.ContentLength > limits.MaxFileSizeBytes) || currentUsed + meta.ContentLength > limits.MaxStorageBytes)
        {
            await _r2.DeleteObjectAsync(book.R2ObjectKey, cancellationToken);
            _db.Books.Remove(book);
            await _db.SaveChangesAsync(cancellationToken);
            return BadRequest(new { error = "Uploaded file exceeds allowed size or storage quota and was removed." });
        }

        book.SizeBytes = meta.ContentLength;
        book.ContentHash = string.IsNullOrWhiteSpace(request?.ContentHash) ? meta.ETag : request.ContentHash.Trim();
        book.IsUploadConfirmed = true;
        book.UpdatedAtUtc = DateTimeOffset.UtcNow;

        user.UsedStorageBytes += meta.ContentLength;
        user.UpdatedAtUtc = DateTimeOffset.UtcNow;

        await _db.SaveChangesAsync(cancellationToken);

        return Ok(ToDto(book));
    }

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<BookDto>>> List(CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var books = await _db.Books
            .AsNoTracking()
            .Where(b => b.UserId == userId && b.IsUploadConfirmed && !b.IsDeleted)
            .OrderByDescending(b => b.CreatedAtUtc)
            .Select(b => new BookDto(
                b.Id,
                b.Title,
                b.Author,
                b.Format,
                b.OriginalFileName,
                b.SizeBytes,
                b.CreatedAtUtc))
            .ToListAsync(cancellationToken);

        return Ok(books);
    }

    [HttpGet("trash")]
    public async Task<ActionResult<IReadOnlyList<TrashBookDto>>> ListTrash(CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var trashed = await _db.Books
            .AsNoTracking()
            .Where(b => b.UserId == userId && b.IsUploadConfirmed && b.IsDeleted)
            .OrderByDescending(b => b.DeletedAtUtc ?? b.UpdatedAtUtc)
            .Select(b => new TrashBookDto(
                b.Id,
                b.Title,
                b.Author,
                b.Format,
                b.OriginalFileName,
                b.SizeBytes,
                b.CreatedAtUtc,
                b.DeletedAtUtc))
            .ToListAsync(cancellationToken);

        return Ok(trashed);
    }

    [HttpPost("{id:guid}/restore")]
    public async Task<ActionResult<BookDto>> Restore(Guid id, CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var book = await _db.Books
            .FirstOrDefaultAsync(b => b.Id == id && b.UserId == userId && b.IsDeleted, cancellationToken);

        if (book is null)
        {
            return NotFound(new { error = "Book not found in Trash." });
        }

        book.IsDeleted = false;
        book.DeletedAtUtc = null;
        book.UpdatedAtUtc = DateTimeOffset.UtcNow;

        await _db.SaveChangesAsync(cancellationToken);
        return Ok(ToDto(book));
    }

    [HttpDelete("{id:guid}/permanent")]
    public async Task<IActionResult> PermanentDelete(Guid id, CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var book = await _db.Books
            .FirstOrDefaultAsync(b => b.Id == id && b.UserId == userId, cancellationToken);

        if (book is null)
        {
            return NotFound(new { error = "Book not found." });
        }

        if (!string.IsNullOrWhiteSpace(book.R2ObjectKey))
        {
            await _r2.DeleteObjectAsync(book.R2ObjectKey, cancellationToken);
        }

        if (book.IsUploadConfirmed && book.SizeBytes > 0)
        {
            var user = await _db.Users
                .FirstOrDefaultAsync(u => u.Id == userId && !u.IsDeleted, cancellationToken);
            if (user is not null)
            {
                user.UsedStorageBytes = Math.Max(0, user.UsedStorageBytes - book.SizeBytes);
                user.UpdatedAtUtc = DateTimeOffset.UtcNow;
            }
        }

        _db.Books.Remove(book);
        await _db.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    public sealed record TrashBookDto(
        Guid Id,
        string Title,
        string? Author,
        string Format,
        string OriginalFileName,
        long SizeBytes,
        DateTimeOffset CreatedAtUtc,
        DateTimeOffset? DeletedAtUtc);

    [HttpGet("{id:guid}/download-url")]
    public async Task<ActionResult<DownloadUrlResponse>> GetDownloadUrl(Guid id, CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var book = await _db.Books
            .AsNoTracking()
            .FirstOrDefaultAsync(b => b.Id == id && b.UserId == userId && b.IsUploadConfirmed && !b.IsDeleted, cancellationToken);

        if (book is null)
        {
            return NotFound(new { error = "Book not found." });
        }

        var ttl = TimeSpan.FromMinutes(_r2Options.PresignedDownloadMinutes);
        var url = await _r2.CreatePresignedDownloadUrlAsync(book.R2ObjectKey, book.OriginalFileName, ttl);
        return Ok(new DownloadUrlResponse(url, DateTimeOffset.UtcNow.Add(ttl)));
    }

    [HttpPatch("{id:guid}")]
    public async Task<IActionResult> Rename(
        Guid id,
        [FromBody] RenameBookRequest request,
        CancellationToken cancellationToken)
    {
        var title = request.Title?.Trim();
        if (string.IsNullOrWhiteSpace(title))
        {
            return BadRequest(new { error = "Book title cannot be empty." });
        }

        if (title.Length > 200)
        {
            title = title[..200];
        }

        var userId = User.GetRequiredUserId();
        var book = await _db.Books
            .FirstOrDefaultAsync(b => b.Id == id && b.UserId == userId && !b.IsDeleted, cancellationToken);

        if (book is null)
        {
            return NotFound(new { error = "Book not found." });
        }

        book.Title = title;
        if (request.Author is not null)
        {
            var trimmedAuthor = request.Author.Trim();
            book.Author = string.IsNullOrWhiteSpace(trimmedAuthor)
                ? null
                : trimmedAuthor.Length > 200 ? trimmedAuthor[..200] : trimmedAuthor;
        }
        book.UpdatedAtUtc = DateTimeOffset.UtcNow;

        await _db.SaveChangesAsync(cancellationToken);
        return Ok(ToDto(book));
    }

    public sealed record RenameBookRequest(string? Title, string? Author);

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> SoftDelete(Guid id, CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var book = await _db.Books
            .FirstOrDefaultAsync(b => b.Id == id && b.UserId == userId && !b.IsDeleted, cancellationToken);

        if (book is null)
        {
            return NotFound(new { error = "Book not found." });
        }

        book.IsDeleted = true;
        book.DeletedAtUtc = DateTimeOffset.UtcNow;
        book.UpdatedAtUtc = DateTimeOffset.UtcNow;

        await _db.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    private static BookDto ToDto(Book b) =>
        new(b.Id, b.Title, b.Author, b.Format, b.OriginalFileName, b.SizeBytes, b.CreatedAtUtc);
}
