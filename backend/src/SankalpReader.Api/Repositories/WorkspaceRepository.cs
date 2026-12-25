using Microsoft.EntityFrameworkCore;
using SankalpReader.Api.Infrastructure.Persistence;
using SankalpReader.Api.Infrastructure.Persistence.Entities;
using SankalpReader.Api.Interfaces;

namespace SankalpReader.Api.Repositories;

public sealed class WorkspaceRepository : Repository<UserWorkspaceState>, IWorkspaceRepository
{
    public WorkspaceRepository(AppDbContext db) : base(db)
    {
    }

    public Task<UserWorkspaceState?> GetByUserIdAsync(
        Guid userId,
        bool asNoTracking = true,
        CancellationToken cancellationToken = default)
    {
        return FirstOrDefaultAsync(s => s.UserId == userId, asNoTracking, cancellationToken);
    }

    public async Task<UserWorkspaceState> UpsertAsync(
        Guid userId,
        string? readingStatsJson,
        string? foldersJson,
        string? bookMetaJson,
        string? wordGameJson,
        string? preferencesJson,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var state = await Set.FirstOrDefaultAsync(s => s.UserId == userId, cancellationToken);

        if (state is null)
        {
            state = new UserWorkspaceState
            {
                UserId = userId,
                ReadingStatsJson = readingStatsJson ?? "{}",
                FoldersJson = foldersJson ?? "[]",
                BookMetaJson = bookMetaJson ?? "{}",
                WordGameJson = wordGameJson ?? "{}",
                PreferencesJson = preferencesJson ?? "{}",
                UpdatedAtUtc = now
            };
            await Set.AddAsync(state, cancellationToken);
        }
        else
        {
            if (readingStatsJson is not null) state.ReadingStatsJson = readingStatsJson;
            if (foldersJson is not null) state.FoldersJson = foldersJson;
            if (bookMetaJson is not null) state.BookMetaJson = bookMetaJson;
            if (wordGameJson is not null) state.WordGameJson = wordGameJson;
            if (preferencesJson is not null) state.PreferencesJson = preferencesJson;
            state.UpdatedAtUtc = now;
        }

        await Db.SaveChangesAsync(cancellationToken);
        return state;
    }
}
