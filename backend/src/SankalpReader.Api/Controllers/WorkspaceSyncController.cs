using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SankalpReader.Api.Common.Security;
using SankalpReader.Api.Interfaces;

namespace SankalpReader.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/workspace")]
public sealed class WorkspaceSyncController : ControllerBase
{
    private readonly IWorkspaceRepository _workspaceRepository;

    public WorkspaceSyncController(IWorkspaceRepository workspaceRepository)
    {
        _workspaceRepository = workspaceRepository;
    }

    [HttpGet]
    public async Task<IActionResult> GetState(CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var state = await _workspaceRepository.GetByUserIdAsync(
            userId,
            asNoTracking: true,
            cancellationToken: cancellationToken);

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
        var state = await _workspaceRepository.UpsertAsync(
            userId,
            request.ReadingStatsJson,
            request.FoldersJson,
            request.BookMetaJson,
            request.WordGameJson,
            request.PreferencesJson,
            cancellationToken);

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
