using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SankalpReader.Api.Common.Security;
using SankalpReader.Api.Infrastructure.Persistence;
using SankalpReader.Api.Infrastructure.Persistence.Entities;

namespace SankalpReader.Api.Modules.Flashcards;

[ApiController]
[Authorize]
[Route("api/flashcards")]
public sealed class FlashcardsController : ControllerBase
{
    private readonly AppDbContext _db;

    public FlashcardsController(AppDbContext db)
    {
        _db = db;
    }

    [HttpGet("due")]
    public async Task<IActionResult> GetDue(CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var now = DateTimeOffset.UtcNow;

        var cards = await _db.Flashcards
            .AsNoTracking()
            .Where(c => c.UserId == userId && c.NextReviewAtUtc <= now)
            .OrderBy(c => c.NextReviewAtUtc)
            .Take(50)
            .ToListAsync(cancellationToken);

        return Ok(cards);
    }

    [HttpPost]
    public async Task<IActionResult> Create(
        [FromBody] CreateFlashcardRequest request,
        CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var now = DateTimeOffset.UtcNow;

        var deck = await _db.FlashcardDecks.FirstOrDefaultAsync(
            d => d.UserId == userId && d.Title == request.DeckTitle.Trim(),
            cancellationToken);

        if (deck is null)
        {
            deck = new FlashcardDeck
            {
                Id = Guid.NewGuid(),
                UserId = userId,
                Title = request.DeckTitle.Trim(),
                CreatedAtUtc = now
            };
            _db.FlashcardDecks.Add(deck);
        }

        var card = new Flashcard
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            DeckId = deck.Id,
            HighlightId = request.HighlightId,
            Front = request.Front.Trim(),
            Back = request.Back.Trim(),
            Repetitions = 0,
            IntervalDays = 0,
            EaseFactor = 2.5,
            NextReviewAtUtc = now,
            CreatedAtUtc = now
        };
        _db.Flashcards.Add(card);
        await _db.SaveChangesAsync(cancellationToken);

        return Ok(card);
    }

    [HttpPost("{id:guid}/review")]
    public async Task<IActionResult> Review(
        Guid id,
        [FromBody] ReviewFlashcardRequest request,
        CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var card = await _db.Flashcards.FirstOrDefaultAsync(
            c => c.Id == id && c.UserId == userId,
            cancellationToken);

        if (card is null) return NotFound();

        // SM-2 spaced repetition algorithm
        var q = request.Quality; // 1=Again, 3=Hard, 4=Good, 5=Easy
        if (q < 3)
        {
            card.Repetitions = 0;
            card.IntervalDays = 1;
        }
        else
        {
            card.IntervalDays = card.Repetitions switch
            {
                0 => 1,
                1 => 6,
                _ => (int)Math.Round(card.IntervalDays * card.EaseFactor)
            };
            card.Repetitions += 1;
        }

        card.EaseFactor = Math.Max(
            1.3,
            card.EaseFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
        card.NextReviewAtUtc = DateTimeOffset.UtcNow.AddDays(card.IntervalDays);

        await _db.SaveChangesAsync(cancellationToken);
        return Ok(card);
    }

    [HttpPost("import/kindle")]
    public async Task<IActionResult> ImportKindle(
        [FromBody] KindleImportRequest request,
        CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var now = DateTimeOffset.UtcNow;
        var entries = request.Content
            .Split("==========", StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

        var deck = new FlashcardDeck
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Title = "Kindle Imports",
            CreatedAtUtc = now
        };
        _db.FlashcardDecks.Add(deck);

        var imported = 0;
        foreach (var entry in entries.Take(100))
        {
            var lines = entry.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
            if (lines.Length < 3) continue;

            var bookTitle = lines[0];
            var quote = string.Join(" ", lines.Skip(2));
            if (string.IsNullOrWhiteSpace(quote)) continue;

            _db.Flashcards.Add(new Flashcard
            {
                Id = Guid.NewGuid(),
                UserId = userId,
                DeckId = deck.Id,
                Front = $"From {bookTitle}",
                Back = quote,
                NextReviewAtUtc = now,
                CreatedAtUtc = now
            });
            imported++;
        }

        await _db.SaveChangesAsync(cancellationToken);
        return Ok(new { imported });
    }
}

public sealed record CreateFlashcardRequest(
    [Required] string DeckTitle,
    [Required] string Front,
    [Required] string Back,
    Guid? HighlightId
);

public sealed record ReviewFlashcardRequest([Range(1, 5)] int Quality);
public sealed record KindleImportRequest([Required] string Content);
