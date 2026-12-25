using SankalpReader.Api.Infrastructure.Persistence.Entities;

namespace SankalpReader.Api.Interfaces;

public interface IWorkspaceRepository : IRepository<UserWorkspaceState>
{
    Task<UserWorkspaceState?> GetByUserIdAsync(
        Guid userId,
        bool asNoTracking = true,
        CancellationToken cancellationToken = default);

    Task<UserWorkspaceState> UpsertAsync(
        Guid userId,
        string? readingStatsJson,
        string? foldersJson,
        string? bookMetaJson,
        string? wordGameJson,
        string? preferencesJson,
        CancellationToken cancellationToken = default);
}
