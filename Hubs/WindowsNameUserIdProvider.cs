using LabQueue.Data;
using Microsoft.AspNetCore.SignalR;

namespace LabQueue.Hubs;

/// <summary>
/// SignalR user id = the user id questions store: the Windows name in lower case
/// (<see cref="UserIds.FromWindowsName"/>). Controllers send to that stored id.
/// </summary>
public class WindowsNameUserIdProvider : IUserIdProvider
{
    public string? GetUserId(HubConnectionContext connection) => UserIds.FromWindowsName(connection.User.Identity?.Name);
}
