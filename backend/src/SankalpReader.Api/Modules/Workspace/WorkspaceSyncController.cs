using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SankalpReader.Api.Common.Security;
using SankalpReader.Api.Infrastructure.Persistence;
using SankalpReader.Api.Infrastructure.Persistence.Entities;

namespace SankalpReader.Api.Modules.Workspace;

[ApiController]
[Authorize]
[Route("api/workspace")]
public sealed class WorkspaceSyncController : ControllerBase
{
    private readonly AppDbContext _db;

    public WorkspaceSyncController(AppDbContext db)
    {
        _db = db;
    }

    [HttpGet]
    public async Task<IActionResult> GetState(CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var state = await _db.UserWorkspaceStates
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.UserId == userId, cancellationToken);

        if (state is null)
        {
            return Ok(new
            {
                readingStatsJson = "{}",
                foldersJson = "[]",
                bookMetaJson = "{}",
                wordGameJson = "{}",
                preferencesJson = "{}",
                updatedAtUtc = (DateTimeOffset?)null
            });
        }

        return Ok(new
        {
            readingStatsJson = state.ReadingStatsJson,
            foldersJson = state.FoldersJson,
            bookMetaJson = state.BookMetaJson,
            wordGameJson = state.WordGameJson,
            preferencesJson = state.PreferencesJson,
            updatedAtUtc = state.UpdatedAtUtc
        });
    }

    [HttpPut]
    public async Task<IActionResult> SaveState(
        [FromBody] SaveWorkspaceStateRequest request,
        CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var now = DateTimeOffset.UtcNow;

        var state = await _db.UserWorkspaceStates
            .FirstOrDefaultAsync(s => s.UserId == userId, cancellationToken);

        if (state is null)
        {
            state = new UserWorkspaceState
            {
                UserId = userId,
                ReadingStatsJson = request.ReadingStatsJson ?? "{}",
                FoldersJson = request.FoldersJson ?? "[]",
                BookMetaJson = request.BookMetaJson ?? "{}",
                WordGameJson = request.WordGameJson ?? "{}",
                PreferencesJson = request.PreferencesJson ?? "{}",
                UpdatedAtUtc = now
            };
            _db.UserWorkspaceStates.Add(state);
        }
        else
        {
            if (request.ReadingStatsJson is not null) state.ReadingStatsJson = request.ReadingStatsJson;
            if (request.FoldersJson is not null) state.FoldersJson = request.FoldersJson;
            if (request.BookMetaJson is not null) state.BookMetaJson = request.BookMetaJson;
            if (request.WordGameJson is not null) state.WordGameJson = request.WordGameJson;
            if (request.PreferencesJson is not null) state.PreferencesJson = request.PreferencesJson;
            state.UpdatedAtUtc = now;
        }

        await _db.SaveChangesAsync(cancellationToken);

        return Ok(new
        {
            ok = true,
            updatedAtUtc = state.UpdatedAtUtc
        });
    }
}

public sealed record SaveWorkspaceStateRequest(
    string? ReadingStatsJson,
    string? FoldersJson,
    string? BookMetaJson,
    string? WordGameJson,
    string? PreferencesJson
);
