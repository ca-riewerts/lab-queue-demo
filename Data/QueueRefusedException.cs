namespace LabQueue.Data;

public enum RefusalReason
{
    QuestionsDisabled,
    ActiveQuestionExists,
    CooldownActive,
}

/// <summary>Thrown by QueueStore.AddToQueue when a trainee may not ask right now.</summary>
public class QueueRefusedException(RefusalReason reason, string message, DateTime? canAskNextQuestionAt = null)
    : InvalidOperationException(message)
{
    public RefusalReason Reason { get; } = reason;

    /// <summary>Set when Reason is CooldownActive.</summary>
    public DateTime? CanAskNextQuestionAt { get; } = canAskNextQuestionAt;
}
