using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SankalpReader.Api.Common.Security;
using SankalpReader.Api.Infrastructure.Persistence;
using SankalpReader.Api.Infrastructure.Persistence.Entities;

namespace SankalpReader.Api.Modules.Reader;

[ApiController]
[Authorize]
[Route("api/reader/{bookId:guid}")]
public sealed class ReaderController : ControllerBase
{
    private readonly AppDbContext _db;

    public ReaderController(AppDbContext db)
    {
        _db = db;
    }

    private Task<bool> IsBookOwnedAsync(Guid bookId, Guid userId, CancellationToken cancellationToken) =>
        _db.Books.AnyAsync(b => b.Id == bookId && b.UserId == userId && !b.IsDeleted, cancellationToken);

    [HttpGet("highlights")]
    public async Task<IActionResult> ListHighlights(Guid bookId, CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        if (!await IsBookOwnedAsync(bookId, userId, cancellationToken)) return NotFound();

        var highlights = await _db.Highlights
            .AsNoTracking()
            .Where(h => h.UserId == userId && h.BookId == bookId && !h.IsDeleted)
            .OrderBy(h => h.PageNumber)
            .ThenBy(h => h.CreatedAtUtc)
            .ToListAsync(cancellationToken);

        return Ok(new { highlights });
    }

    [HttpPost("highlights")]
    public async Task<IActionResult> CreateHighlight(
        Guid bookId,
        [FromBody] CreateHighlightRequest request,
        CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        if (!await IsBookOwnedAsync(bookId, userId, cancellationToken)) return NotFound();
        var now = DateTimeOffset.UtcNow;

        var highlight = new Highlight
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            BookId = bookId,
            SchemaVersion = 1,
            InkType = request.InkType,
            PageNumber = request.PageNumber,
            SelectedText = request.SelectedText.Trim(),
            AnchorJson = request.AnchorJson,
            CreatedAtUtc = now,
            UpdatedAtUtc = now
        };
        _db.Highlights.Add(highlight);

        await _db.SaveChangesAsync(cancellationToken);
        return Ok(new { highlight });
    }

    [HttpDelete("highlights/{highlightId:guid}")]
    public async Task<IActionResult> DeleteHighlight(
        Guid bookId,
        Guid highlightId,
        CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        if (!await IsBookOwnedAsync(bookId, userId, cancellationToken)) return NotFound();
        var highlight = await _db.Highlights.FirstOrDefaultAsync(
            h => h.Id == highlightId && h.BookId == bookId && h.UserId == userId && !h.IsDeleted,
            cancellationToken);

        if (highlight is null) return NotFound();

        highlight.IsDeleted = true;
        highlight.DeletedAtUtc = DateTimeOffset.UtcNow;
        highlight.UpdatedAtUtc = DateTimeOffset.UtcNow;
        await _db.SaveChangesAsync(cancellationToken);
        return NoContent();
    }
}

public sealed record CreateHighlightRequest(
    [Required, MaxLength(16)] string InkType,
    [Range(0, 100000)] int PageNumber,
    [Required, MaxLength(4000)] string SelectedText,
    string? AnchorJson
);
