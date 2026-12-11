namespace LabQueue.Data;

/// <summary>
/// A user is only their Windows name (DOMAIN\user). Their id is that name trimmed and
/// in lower case. Questions store it, and it is also the SignalR user id.
/// </summary>
public static class UserIds
{
    /// <summary>DOMAIN\User becomes domain\user. Null when the name is blank.</summary>
    public static string? FromWindowsName(string? windowsName)
    {
        if (string.IsNullOrWhiteSpace(windowsName))
        {
            return null;
        }
        return windowsName.Trim().ToLowerInvariant();
    }

    /// <summary>domain\user becomes user. A name with no backslash comes back as is.</summary>
    public static string Username(string userId)
    {
        var backslash = userId.LastIndexOf('\\');
        if (backslash < 0)
        {
            return userId;
        }
        return userId[(backslash + 1)..];
    }
}
