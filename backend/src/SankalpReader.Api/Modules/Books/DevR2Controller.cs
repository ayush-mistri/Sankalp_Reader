using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using SankalpReader.Api.Common.Configuration;
using SankalpReader.Api.Infrastructure.Storage;

namespace SankalpReader.Api.Modules.Books;

/// <summary>
/// Local-only storage endpoint active only when Cloudflare R2 is not configured.
/// </summary>
[ApiController]
[Route("api/dev-r2")]
public sealed class DevR2Controller : ControllerBase
{
    private readonly R2Options _r2Options;

    public DevR2Controller(IOptions<R2Options> r2Options)
    {
        _r2Options = r2Options.Value;
    }

    [HttpPut("object")]
    [RequestSizeLimit(100 * 1024 * 1024)]
    public async Task<IActionResult> PutObject([FromQuery] string key, CancellationToken cancellationToken)
    {
        if (_r2Options.IsConfigured)
        {
            return NotFound();
        }

        var path = LocalDiskR2StorageService.ResolveSafePath(key);
        var dir = Path.GetDirectoryName(path);
        if (!string.IsNullOrEmpty(dir))
        {
            Directory.CreateDirectory(dir);
        }

        await using var fs = System.IO.File.Create(path);
        await Request.Body.CopyToAsync(fs, cancellationToken);
        return Ok();
    }

    [HttpGet("object")]
    public IActionResult GetObject([FromQuery] string key, [FromQuery] string? filename)
    {
        if (_r2Options.IsConfigured)
        {
            return NotFound();
        }

        var path = LocalDiskR2StorageService.ResolveSafePath(key);
        if (!System.IO.File.Exists(path))
        {
            return NotFound();
        }

        var ext = Path.GetExtension(path).ToLowerInvariant();
        var contentType = ext switch
        {
            ".pdf" => "application/pdf",
            ".epub" => "application/epub+zip",
            ".txt" => "text/plain; charset=utf-8",
            _ => "application/octet-stream"
        };

        var stream = System.IO.File.OpenRead(path);
        Response.Headers.ContentDisposition = string.IsNullOrWhiteSpace(filename)
            ? "inline"
            : $"inline; filename*=UTF-8''{Uri.EscapeDataString(filename)}";

        return File(stream, contentType);
    }
}
