using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SankalpReader.Api.Common.Security;
using SankalpReader.Api.Infrastructure.Persistence;

namespace SankalpReader.Api.Modules.Notes;

[ApiController]
[Authorize]
[Route("api/notes")]
public sealed class NotesController : ControllerBase
{
    private readonly AppDbContext _db;

    public NotesController(AppDbContext db)
    {
        _db = db;
    }

    [HttpGet]
    public async Task<IActionResult> List(
        [FromQuery] string? q,
        [FromQuery] string? ink,
        [FromQuery] Guid? bookId,
        CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();

        var books = await _db.Books
            .AsNoTracking()
            .Where(b => b.UserId == userId && !b.IsDeleted)
            .ToDictionaryAsync(b => b.Id, b => b.Title, cancellationToken);

        var highlightsQuery = _db.Highlights
            .AsNoTracking()
            .Where(h => h.UserId == userId && !h.IsDeleted);

        if (!string.IsNullOrWhiteSpace(ink))
        {
            highlightsQuery = highlightsQuery.Where(h => h.InkType == ink);
        }
        if (bookId.HasValue)
        {
            highlightsQuery = highlightsQuery.Where(h => h.BookId == bookId.Value);
        }

        var highlights = await highlightsQuery
            .OrderByDescending(h => h.CreatedAtUtc)
            .ToListAsync(cancellationToken);

        var notes = await _db.Notes
            .AsNoTracking()
            .Where(n => n.UserId == userId && !n.IsDeleted)
            .ToListAsync(cancellationToken);

        var notesByHighlight = notes
            .Where(n => n.HighlightId.HasValue)
            .GroupBy(n => n.HighlightId!.Value)
            .ToDictionary(g => g.Key, g => g.First());

        var items = highlights.Select(h =>
        {
            notesByHighlight.TryGetValue(h.Id, out var note);
            books.TryGetValue(h.BookId, out var bookTitle);
            return new
            {
                id = h.Id,
                bookId = h.BookId,
                bookTitle = bookTitle ?? "Untitled",
                inkType = h.InkType,
                pageNumber = h.PageNumber,
                selectedText = h.SelectedText,
                noteContent = note?.Content,
                tags = note?.TagsCsv,
                createdAtUtc = h.CreatedAtUtc
            };
        });

        if (!string.IsNullOrWhiteSpace(q))
        {
            var term = q.Trim();
            items = items.Where(i =>
                i.selectedText.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                (i.noteContent != null && i.noteContent.Contains(term, StringComparison.OrdinalIgnoreCase)) ||
                i.bookTitle.Contains(term, StringComparison.OrdinalIgnoreCase));
        }

        return Ok(items.ToList());
    }

    [HttpGet("export/markdown")]
    public async Task<IActionResult> ExportMarkdown(CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();

        var books = await _db.Books
            .AsNoTracking()
            .Where(b => b.UserId == userId && !b.IsDeleted)
            .ToDictionaryAsync(b => b.Id, b => b.Title, cancellationToken);

        var highlights = await _db.Highlights
            .AsNoTracking()
            .Where(h => h.UserId == userId && !h.IsDeleted)
            .OrderBy(h => h.BookId)
            .ThenBy(h => h.PageNumber)
            .ToListAsync(cancellationToken);

        var notes = await _db.Notes
            .AsNoTracking()
            .Where(n => n.UserId == userId && !n.IsDeleted && n.HighlightId.HasValue)
            .ToDictionaryAsync(n => n.HighlightId!.Value, n => n.Content, cancellationToken);

        var sb = new StringBuilder();
        sb.AppendLine("# Sankalp Reader — Notes & Highlights");
        sb.AppendLine();

        foreach (var group in highlights.GroupBy(h => h.BookId))
        {
            books.TryGetValue(group.Key, out var title);
            sb.AppendLine($"## {title ?? "Untitled"}");
            sb.AppendLine();

            foreach (var h in group)
            {
                sb.AppendLine($"- **[{h.InkType.ToUpperInvariant()}]** (p. {h.PageNumber}) > {h.SelectedText}");
                if (notes.TryGetValue(h.Id, out var noteText) && !string.IsNullOrWhiteSpace(noteText))
                {
                    sb.AppendLine($"  - *Note:* {noteText}");
                }
            }
            sb.AppendLine();
        }

        return File(Encoding.UTF8.GetBytes(sb.ToString()), "text/markdown; charset=utf-8", "sankalp-notes.md");
    }
}
