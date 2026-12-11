using LabQueue.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace LabQueue.Hubs;

[Authorize]
public class QueueHub(TrainerList trainers) : Hub
{
    /// <summary>
    /// Called when a client connects to the hub
    /// </summary>
    public override async Task OnConnectedAsync()
    {
        // All authenticated users join a general group for questions enabled updates
        await Groups.AddToGroupAsync(Context.ConnectionId, "AllUsers");
        await base.OnConnectedAsync();
    }

    /// <summary>
    /// Called when a client disconnects from the hub
    /// </summary>
    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        await Groups.RemoveFromGroupAsync(Context.ConnectionId, "AllUsers");
        await Groups.RemoveFromGroupAsync(Context.ConnectionId, "Trainers");
        await base.OnDisconnectedAsync(exception);
    }

    /// <summary>
    /// Allows clients to explicitly join the all users group
    /// (mainly for debugging/explicit group management)
    /// </summary>
    public async Task JoinQuestionsGroup()
    {
        await Groups.AddToGroupAsync(Context.ConnectionId, "AllUsers");
    }

    /// <summary>
    /// Join the trainers group for receiving question updates (trainers only)
    /// </summary>
    public async Task JoinTrainersGroup()
    {
        var windowsName = Context.User?.Identity?.Name;
        if (!trainers.IsTrainer(windowsName))
        {
            throw new HubException("Trainer access required");
        }

        await Groups.AddToGroupAsync(Context.ConnectionId, "Trainers");
    }
}
