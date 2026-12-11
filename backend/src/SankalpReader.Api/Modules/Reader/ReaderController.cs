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

    [HttpGet("state")]
    public async Task<IActionResult> GetState(Guid bookId, CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var bookExists = await _db.Books.AnyAsync(
            b => b.Id == bookId && b.UserId == userId && !b.IsDeleted,
            cancellationToken);
        if (!bookExists) return NotFound();

        var progress = await _db.ReadingProgresses
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.UserId == userId && p.BookId == bookId, cancellationToken);

        var highlights = await _db.Highlights
            .AsNoTracking()
            .Where(h => h.UserId == userId && h.BookId == bookId && !h.IsDeleted)
            .OrderBy(h => h.PageNumber)
            .ThenBy(h => h.CreatedAtUtc)
            .ToListAsync(cancellationToken);

        var notes = await _db.Notes
            .AsNoTracking()
            .Where(n => n.UserId == userId && n.BookId == bookId && !n.IsDeleted)
            .OrderByDescending(n => n.CreatedAtUtc)
            .ToListAsync(cancellationToken);

        var bookmarks = await _db.Bookmarks
            .AsNoTracking()
            .Where(b => b.UserId == userId && b.BookId == bookId)
            .OrderBy(b => b.PageNumber)
            .ToListAsync(cancellationToken);

        return Ok(new { progress, highlights, notes, bookmarks });
    }

    [HttpPut("progress")]
    public async Task<IActionResult> SaveProgress(
        Guid bookId,
        [FromBody] SaveProgressRequest request,
        CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var existing = await _db.ReadingProgresses
            .FirstOrDefaultAsync(p => p.UserId == userId && p.BookId == bookId, cancellationToken);

        var now = DateTimeOffset.UtcNow;
        if (existing is null)
        {
            existing = new ReadingProgress
            {
                Id = Guid.NewGuid(),
                UserId = userId,
                BookId = bookId,
                CurrentPage = request.CurrentPage,
                TotalPages = request.TotalPages,
                UpdatedAtUtc = now
            };
            _db.ReadingProgresses.Add(existing);
        }
        else
        {
            existing.CurrentPage = request.CurrentPage;
            existing.TotalPages = request.TotalPages;
            existing.UpdatedAtUtc = now;
        }

        await _db.SaveChangesAsync(cancellationToken);
        return Ok(existing);
    }

    [HttpPost("highlights")]
    public async Task<IActionResult> CreateHighlight(
        Guid bookId,
        [FromBody] CreateHighlightRequest request,
        CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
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

        Note? note = null;
        if (!string.IsNullOrWhiteSpace(request.NoteContent))
        {
            note = new Note
            {
                Id = Guid.NewGuid(),
                UserId = userId,
                BookId = bookId,
                HighlightId = highlight.Id,
                PageNumber = request.PageNumber,
                Content = request.NoteContent.Trim(),
                CreatedAtUtc = now,
                UpdatedAtUtc = now
            };
            _db.Notes.Add(note);
        }

        await _db.SaveChangesAsync(cancellationToken);
        return Ok(new { highlight, note });
    }

    [HttpDelete("highlights/{highlightId:guid}")]
    public async Task<IActionResult> DeleteHighlight(
        Guid bookId,
        Guid highlightId,
        CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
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

    [HttpPost("bookmarks")]
    public async Task<IActionResult> AddBookmark(
        Guid bookId,
        [FromBody] BookmarkRequest request,
        CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var exists = await _db.Bookmarks.AnyAsync(
            b => b.UserId == userId && b.BookId == bookId && b.PageNumber == request.PageNumber,
            cancellationToken);

        if (!exists)
        {
            _db.Bookmarks.Add(new Bookmark
            {
                Id = Guid.NewGuid(),
                UserId = userId,
                BookId = bookId,
                PageNumber = request.PageNumber,
                Label = request.Label,
                CreatedAtUtc = DateTimeOffset.UtcNow
            });
            await _db.SaveChangesAsync(cancellationToken);
        }

        return Ok();
    }

    [HttpDelete("bookmarks/{pageNumber:int}")]
    public async Task<IActionResult> RemoveBookmark(
        Guid bookId,
        int pageNumber,
        CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var bm = await _db.Bookmarks.FirstOrDefaultAsync(
            b => b.UserId == userId && b.BookId == bookId && b.PageNumber == pageNumber,
            cancellationToken);

        if (bm is not null)
        {
            _db.Bookmarks.Remove(bm);
            await _db.SaveChangesAsync(cancellationToken);
        }

        return NoContent();
    }
}

public sealed record SaveProgressRequest([Range(1, 100000)] int CurrentPage, [Range(1, 100000)] int TotalPages);
public sealed record CreateHighlightRequest(
    [Required] string InkType,
    [Range(1, 100000)] int PageNumber,
    [Required] string SelectedText,
    string? AnchorJson,
    string? NoteContent
);
public sealed record BookmarkRequest([Range(1, 100000)] int PageNumber, string? Label);
