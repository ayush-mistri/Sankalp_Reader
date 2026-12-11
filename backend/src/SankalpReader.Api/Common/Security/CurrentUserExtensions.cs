using System.Security.Claims;

namespace SankalpReader.Api.Common.Security;

public static class CurrentUserExtensions
{
    public static Guid GetRequiredUserId(this ClaimsPrincipal user)
    {
        var value = user.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? user.FindFirstValue("sub");

        if (!Guid.TryParse(value, out var userId))
        {
            throw new UnauthorizedAccessException("Authenticated user ID claim is missing or invalid.");
        }

        return userId;
    }

    public static Guid? GetSessionId(this ClaimsPrincipal user)
    {
        var value = user.FindFirstValue("sid");
        return Guid.TryParse(value, out var sid) ? sid : null;
    }
}
