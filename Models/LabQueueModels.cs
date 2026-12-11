using System.ComponentModel.DataAnnotations;

namespace LabQueue.Models;

/// <summary>
/// Provides mapping between exercise database enum values and display text
/// </summary>
public static class ExerciseMapper
{
    /// <summary>
    /// Mapping for a fixed set of exercises to normalized values in the DB.
    /// Maps database enum number (as string) to display text.
    /// </summary>
    private static readonly Dictionary<string, string> ExerciseNumToText = new()
    {
        ["0"] = "C Exercise",
        ["1"] = "C Debug",
        ["2"] = "Hyperspace Configuration",
        ["3"] = "HSWeb Programming",
        ["4"] = "M Lab (H/I/J/K)",
    };

    /// <summary>
    /// Reverse mapping - derived from ExerciseNumToText.
    /// Maps display text to database enum number (as string).
    /// </summary>
    private static readonly Dictionary<string, string> ExerciseTextToNum = ExerciseNumToText.ToDictionary(
        kvp => kvp.Value,
        kvp => kvp.Key
    );

    /// <summary>
    /// Converts exercise enum value from database to display text.
    /// If the value is not a recognized enum, returns it unchanged (for custom "Other" values).
    /// </summary>
    /// <param name="num">The database enum value as a string</param>
    /// <returns>The display text for the exercise</returns>
    public static string FromDb(string num) => ExerciseNumToText.TryGetValue(num, out var text) ? text : num;

    /// <summary>
    /// Converts exercise display text to enum value for database.
    /// If the text is not a recognized option, returns it unchanged (for custom "Other" values).
    /// </summary>
    /// <param name="text">The display text for the exercise</param>
    /// <returns>The database enum value as a string</returns>
    public static string ToDb(string text) => ExerciseTextToNum.TryGetValue(text, out var num) ? num : text;
}

public enum UserRole
{
    Trainee = 0,
    Trainer = 1,
}

/// <summary>
/// Lists the possible question status values
/// </summary>
public enum QuestionStatus
{
    /// <summary>
    /// A question is "Waiting" if it is the user's current question and doesn't have a trainer assigned.
    /// </summary>
    Waiting = 0,

    /// <summary>
    /// A question is "InProgress" if it is the user's current question and has a trainer assigned
    /// assigned.
    /// </summary>
    InProgress = 1,

    /// <summary>
    /// A question is competed if it is no longer the user's current question and has an answer.
    /// </summary>
    Completed = 2,

    /// <summary>
    /// A question is dismissed if it is no longer the user's current question and does not have an answer.
    /// </summary>
    Dismissed = 3,
}

/// <summary>
/// A person using the app: only their Windows name. Nothing about users is stored.
/// JSON names match what the client reads (id, username, fullName, labRole).
/// </summary>
public class LabUser
{
    /// <summary>Windows name in lower case (domain\user). Questions store this.</summary>
    public string Id { get; set; } = string.Empty;

    /// <summary>The part after the backslash.</summary>
    public string Username { get; set; } = string.Empty;

    /// <summary>Same as Username. Kept because the client reads fullName.</summary>
    public string FullName { get; set; } = string.Empty;

    /// <summary>Trainer when the Windows name is in trainers.json.</summary>
    public UserRole LabRole { get; set; }
}

public class QueueItemRequest
{
    [Required]
    public string Exercise { get; set; } = string.Empty;

    [Required]
    public string Summary { get; set; } = string.Empty;

    [Required]
    public string TroubleshootingSteps { get; set; } = string.Empty;
}

/// <summary>Result of adding a question to the queue.</summary>
public class CreateQueueItemResponse
{
    public int QuestionId { get; set; }

    public int TotalUserQuestions { get; set; }

    public int? PositionInLine { get; set; }
}

public class QueueItem : QueueItemRequest
{
    public int Id { get; set; }

    public DateTime RequestedAt { get; set; } = DateTime.UtcNow;

    public bool IsActive { get; set; }

    /// <summary>Trainer's id (lower-case Windows name).</summary>
    public string? Trainer { get; set; }

    /// <summary>Trainer's username (after the backslash).</summary>
    public string? TrainerName { get; set; }

    public string? PreviousTrainer { get; set; }

    public string? Answer { get; set; }

    public QuestionStatus Status { get; set; } = QuestionStatus.Waiting;

    public DateTime? StartedAt { get; set; }

    public DateTime? CompletedAt { get; set; }

    /// <summary>Trainee's username (after the backslash).</summary>
    public string TraineeName { get; set; } = string.Empty;

    /// <summary>Trainee's id (lower-case Windows name).</summary>
    public string UserId { get; set; } = string.Empty;

    public int? PositionInLine { get; set; }
}

public class QueueItems
{
    public List<QueueItem> Questions { get; set; } = [];
}

public class MyQueueItemsResponse
{
    public List<QueueItem> Questions { get; set; } = [];

    public DateTime? CanAskNextQuestionAt { get; set; }
}

public class GetQuestionResponse
{
    public QueueItem Question { get; set; } = new();

    public DateTime? CanAskNextQuestionAt { get; set; }
}

public class UpdateQueueItemStatusRequest
{
    [Required]
    public QuestionStatus Status { get; set; }

    public string? Answer { get; set; }
}

public class QuestionsEnabled
{
    public bool Enabled { get; set; }
}

/// <summary>
/// Notification sent to all trainees when a question is taken or dismissed,
/// containing only the timestamp needed for position calculation
/// </summary>
public class QueuePositionUpdate
{
    /// <summary>
    /// The timestamp when the question was originally requested/entered the queue
    /// </summary>
    [Required]
    public DateTime RequestedAt { get; set; }

    /// <summary>
    /// The type of update - "taken" or "dismissed"
    /// </summary>
    [Required]
    public string UpdateType { get; set; } = string.Empty;
}
