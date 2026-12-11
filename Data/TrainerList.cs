using LabQueue.Models;
using Microsoft.Extensions.Options;

namespace LabQueue.Data;

/// <summary>Shape of trainers.json: { "Trainers": ["DOMAIN\\user"] }.</summary>
public class TrainerListOptions
{
    public List<string> Trainers { get; set; } = [];
}

/// <summary>
/// Who is a trainer, from trainers.json. The file is read again when it changes,
/// so adding a trainer needs no restart. Names match in any case.
/// </summary>
public class TrainerList(IOptionsMonitor<TrainerListOptions> options)
{
    public const string FileName = "trainers.json";

    public bool IsTrainer(string? windowsName)
    {
        var userId = UserIds.FromWindowsName(windowsName);
        if (userId == null)
        {
            return false;
        }

        var trainers = options.CurrentValue.Trainers;
        return trainers.Any(trainer => UserIds.FromWindowsName(trainer) == userId);
    }

    /// <summary>The signed-in user, built from the Windows name. Null when the name is blank.</summary>
    public LabUser? GetUser(string? windowsName)
    {
        var userId = UserIds.FromWindowsName(windowsName);
        if (userId == null)
        {
            return null;
        }

        var username = UserIds.Username(userId);
        return new LabUser
        {
            Id = userId,
            Username = username,
            FullName = username,
            LabRole = IsTrainer(userId) ? UserRole.Trainer : UserRole.Trainee,
        };
    }
}
