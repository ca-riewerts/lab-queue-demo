using LabQueue.Models;
using Microsoft.EntityFrameworkCore;

namespace LabQueue.Data;

/// <summary>
/// Queue rules. One public method per old LabQ.* command.
/// Exercise is stored as given; the controller maps it with ExerciseMapper, as before.
/// User ids are Windows names (domain\user), stored in lower case whatever case is passed.
/// Times are UTC; "today" is the server's local date.
/// </summary>
public class QueueStore(LabQueueDb db, TimeProvider clock)
{
    // Each failed claim means another trainer took that question, so the next try sees a
    // different one. The cap only guards against a flood of new questions.
    private const int MaxTakeAttempts = 50;

    // --- Reads ---

    /// <summary>Old command LabQ.GetAllQuestionsToday. Oldest first.</summary>
    public QueueItems GetAllQuestionsToday()
    {
        var rows = RequestedToday(ReadOnlyQuestions())
            .OrderBy(q => q.RequestedAt)
            .ThenBy(q => q.Id)
            .ToList();
        return new QueueItems { Questions = ToQueueItems(rows) };
    }

    /// <summary>Old command LabQ.GetUserQuestions. Today's questions for one trainee, newest first.</summary>
    public MyQueueItemsResponse GetUserQuestions(string userId)
    {
        var traineeId = RequireUserId(userId);
        var rows = RequestedToday(ReadOnlyQuestions())
            .Where(q => q.TraineeUserId == traineeId)
            .OrderByDescending(q => q.RequestedAt)
            .ThenByDescending(q => q.Id)
            .ToList();
        return new MyQueueItemsResponse
        {
            Questions = ToQueueItems(rows),
            CanAskNextQuestionAt = CanAskNextQuestionAt(traineeId, LoadSettings().CooldownMinutes),
        };
    }

    /// <summary>Old command LabQ.GetQuestion. Null when the question doesn't exist.</summary>
    public GetQuestionResponse? GetQuestion(int questionId, string userId)
    {
        var item = LoadItem(questionId);
        if (item == null)
        {
            return null;
        }

        var callerId = RequireUserId(userId);
        return new GetQuestionResponse
        {
            Question = item,
            CanAskNextQuestionAt = CanAskNextQuestionAt(callerId, LoadSettings().CooldownMinutes),
        };
    }

    // --- Trainee writes ---

    /// <summary>
    /// Old command LabQ.AddToQueue. Throws QueueRefusedException when questions are off,
    /// the trainee already has an active question today, or the cooldown hasn't passed.
    /// </summary>
    public CreateQueueItemResponse AddToQueue(string exercise, string summary, string troubleshootingSteps, string userId)
    {
        var traineeId = RequireUserId(userId);

        // The check and the insert share one write-locked transaction, so two tabs
        // submitting at once can't both get past the one-active-question check.
        return InWriteTransaction(() =>
        {
            EnsureCanAsk(traineeId);

            var row = new QuestionRow
            {
                TraineeUserId = traineeId,
                Exercise = exercise,
                Summary = summary,
                TroubleshootingSteps = troubleshootingSteps,
                RequestedAt = UtcNow(),
                IsActive = true,
                Status = QuestionStatus.Waiting,
            };
            db.Questions.Add(row);
            db.SaveChanges();

            return new CreateQueueItemResponse
            {
                QuestionId = row.Id,
                TotalUserQuestions = CountUserQuestionsToday(traineeId),
                PositionInLine = PositionOf(row.Id, WaitingRanksToday()),
            };
        });
    }

    /// <summary>
    /// Old command LabQ.UpdateActiveQuestion. Changes the text of the trainee's active question;
    /// RequestedAt is untouched so the place in line stays. Null when there is no active question.
    /// </summary>
    public QueueItem? UpdateActiveQuestion(string exercise, string summary, string troubleshootingSteps, string userId)
    {
        var traineeId = RequireUserId(userId);
        var questionId = InWriteTransaction<int?>(() =>
        {
            var row = RequestedToday(db.Questions).FirstOrDefault(q => q.TraineeUserId == traineeId && q.IsActive);
            if (row == null)
            {
                return null;
            }

            row.Exercise = exercise;
            row.Summary = summary;
            row.TroubleshootingSteps = troubleshootingSteps;
            db.SaveChanges();
            return row.Id;
        });

        return questionId == null ? null : LoadItem(questionId.Value);
    }

    /// <summary>
    /// Old command LabQ.DismissQuestion. Ends an active question: inactive, Dismissed, CompletedAt = now.
    /// A given answer is kept (the client shows it as "Reason:"). When someone other than the
    /// trainee dismisses, they become the Trainer so they can edit the reason later.
    /// Null when the question doesn't exist or has already ended.
    /// </summary>
    public QueueItem? DismissQuestion(int questionId, string userId, string? answer = null)
    {
        var actorId = RequireUserId(userId);
        var dismissed = InWriteTransaction(() =>
        {
            var row = db.Questions.FirstOrDefault(q => q.Id == questionId && q.IsActive);
            if (row == null)
            {
                return false;
            }

            row.IsActive = false;
            row.Status = QuestionStatus.Dismissed;
            row.CompletedAt = UtcNow();
            if (!string.IsNullOrWhiteSpace(answer))
            {
                row.Answer = answer;
            }
            if (actorId != row.TraineeUserId)
            {
                AssignEndingTrainer(row, actorId);
            }
            db.SaveChanges();
            return true;
        });

        return dismissed ? LoadItem(questionId) : null;
    }

    // --- Trainer writes ---

    /// <summary>
    /// Old command LabQ.TakeNextQuestion. Claims the oldest waiting question from today.
    /// Null when none is waiting.
    /// </summary>
    public QueueItem? TakeNextQuestion(string trainerId)
    {
        var trainerUserId = RequireUserId(trainerId);
        for (var attempt = 0; attempt < MaxTakeAttempts; attempt++)
        {
            var candidateId = OldestWaitingQuestionIdToday();
            if (candidateId == null)
            {
                return null;
            }
            if (TryClaim(candidateId.Value, trainerUserId))
            {
                return LoadItem(candidateId.Value);
            }
        }
        return null;
    }

    /// <summary>
    /// Old command LabQ.TakeSpecificQuestion. Null when the question is not active and waiting
    /// (already taken, ended, or missing).
    /// </summary>
    public QueueItem? TakeSpecificQuestion(string trainerId, int questionId)
    {
        var trainerUserId = RequireUserId(trainerId);
        return TryClaim(questionId, trainerUserId) ? LoadItem(questionId) : null;
    }

    /// <summary>Old command LabQ.StartQuestion. Returns StartedAt; null unless the question is active and in progress.</summary>
    public DateTime? StartQuestion(int questionId)
    {
        var startedAt = UtcNow();
        var changed = db
            .Questions.Where(q => q.Id == questionId && q.IsActive && q.Status == QuestionStatus.InProgress)
            .ExecuteUpdate(setters => setters.SetProperty(q => q.StartedAt, startedAt));
        return changed == 1 ? startedAt : null;
    }

    /// <summary>
    /// Old command LabQ.AnswerQuestion, also used for update-answer.
    /// Active question: saves the answer, Completed, inactive, CompletedAt = now; the answering
    /// trainer becomes the Trainer. Already ended: only the answer changes, and only when
    /// trainerId is the question's Trainer. Returns the answer time; null when nothing changed.
    /// </summary>
    public DateTime? AnswerQuestion(int questionId, string trainerId, string answer)
    {
        var trainerUserId = RequireUserId(trainerId);
        return InWriteTransaction<DateTime?>(() =>
        {
            var row = db.Questions.FirstOrDefault(q => q.Id == questionId);
            if (row == null)
            {
                return null;
            }
            if (row.IsActive)
            {
                return CompleteWithAnswer(row, trainerUserId, answer);
            }
            if (row.TrainerUserId != trainerUserId)
            {
                return null;
            }

            row.Answer = answer;
            db.SaveChanges();
            return row.CompletedAt;
        });
    }

    /// <summary>
    /// Old command LabQ.DelayQuestion. Clears StartedAt; trainer and status stay. False unless the
    /// question is active and in progress.
    /// </summary>
    public bool DelayQuestion(int questionId)
    {
        var changed = db
            .Questions.Where(q => q.Id == questionId && q.IsActive && q.Status == QuestionStatus.InProgress)
            .ExecuteUpdate(setters => setters.SetProperty(q => q.StartedAt, (DateTime?)null));
        return changed == 1;
    }

    // --- Settings ---

    /// <summary>Old command LabQ.GetAreNewQuestionsEnabled.</summary>
    public QuestionsEnabled GetQuestionsEnabled() => new() { Enabled = LoadSettings().QuestionsEnabled };

    /// <summary>Old command LabQ.SetAreNewQuestionsEnabled.</summary>
    public void SetQuestionsEnabled(bool enabled)
    {
        InWriteTransaction(() =>
        {
            var settings = LoadSettings();
            settings.QuestionsEnabled = enabled;
            db.SaveChanges();
            return true;
        });
    }

    // --- Helpers ---

    private void EnsureCanAsk(string traineeId)
    {
        var settings = LoadSettings();
        if (!settings.QuestionsEnabled)
        {
            throw new QueueRefusedException(RefusalReason.QuestionsDisabled, "New questions are turned off.");
        }

        var hasActiveQuestion = RequestedToday(db.Questions).Any(q => q.TraineeUserId == traineeId && q.IsActive);
        if (hasActiveQuestion)
        {
            throw new QueueRefusedException(
                RefusalReason.ActiveQuestionExists,
                "The trainee already has an active question."
            );
        }

        var canAskAt = CanAskNextQuestionAt(traineeId, settings.CooldownMinutes);
        if (canAskAt != null)
        {
            throw new QueueRefusedException(
                RefusalReason.CooldownActive,
                "The trainee must wait before asking again.",
                canAskAt
            );
        }
    }

    /// <summary>
    /// Last Completed question's CompletedAt + cooldown, or null once that time has passed.
    /// Dismissed questions don't start a cooldown (README: dismiss to ask a new one).
    /// </summary>
    private DateTime? CanAskNextQuestionAt(string traineeId, int cooldownMinutes)
    {
        var lastCompletedAt = db
            .Questions.Where(q =>
                q.TraineeUserId == traineeId && q.Status == QuestionStatus.Completed && q.CompletedAt != null
            )
            .OrderByDescending(q => q.CompletedAt)
            .Select(q => q.CompletedAt)
            .FirstOrDefault();
        if (lastCompletedAt == null)
        {
            return null;
        }

        var canAskAt = lastCompletedAt.Value.AddMinutes(cooldownMinutes);
        return canAskAt > UtcNow() ? canAskAt : null;
    }

    private DateTime CompleteWithAnswer(QuestionRow row, string trainerUserId, string answer)
    {
        var completedAt = UtcNow();
        row.Answer = answer;
        row.Status = QuestionStatus.Completed;
        row.IsActive = false;
        row.CompletedAt = completedAt;
        AssignEndingTrainer(row, trainerUserId);
        db.SaveChanges();
        return completedAt;
    }

    /// <summary>The user ending the question becomes its Trainer; a different earlier trainer moves to PreviousTrainer.</summary>
    private static void AssignEndingTrainer(QuestionRow row, string actorId)
    {
        if (row.TrainerUserId == actorId)
        {
            return;
        }
        if (row.TrainerUserId != null)
        {
            row.PreviousTrainerUserId = row.TrainerUserId;
        }
        row.TrainerUserId = actorId;
    }

    /// <summary>
    /// Sets the trainer only if the question is still active, waiting and unassigned.
    /// SQLite runs one write at a time, so of two trainers racing, exactly one sees 1 row changed.
    /// </summary>
    private bool TryClaim(int questionId, string trainerUserId)
    {
        var changed = db
            .Questions.Where(q =>
                q.Id == questionId && q.IsActive && q.Status == QuestionStatus.Waiting && q.TrainerUserId == null
            )
            .ExecuteUpdate(setters =>
                setters
                    .SetProperty(q => q.TrainerUserId, (string?)trainerUserId)
                    .SetProperty(q => q.Status, QuestionStatus.InProgress)
            );
        return changed == 1;
    }

    private int? OldestWaitingQuestionIdToday() =>
        WaitingToday().OrderBy(q => q.RequestedAt).ThenBy(q => q.Id).Select(q => (int?)q.Id).FirstOrDefault();

    private IQueryable<QuestionRow> WaitingToday() =>
        RequestedToday(db.Questions)
            .Where(q => q.IsActive && q.Status == QuestionStatus.Waiting && q.TrainerUserId == null);

    private IQueryable<QuestionRow> RequestedToday(IQueryable<QuestionRow> source)
    {
        var todayStart = TodayStartUtc();
        return source.Where(q => q.RequestedAt >= todayStart);
    }

    /// <summary>Question id -> 1-based place in line among today's waiting questions, FIFO by RequestedAt.</summary>
    private Dictionary<int, int> WaitingRanksToday()
    {
        var waitingIds = WaitingToday().OrderBy(q => q.RequestedAt).ThenBy(q => q.Id).Select(q => q.Id).ToList();
        var ranks = new Dictionary<int, int>();
        for (var index = 0; index < waitingIds.Count; index++)
        {
            ranks[waitingIds[index]] = index + 1;
        }
        return ranks;
    }

    private static int? PositionOf(int questionId, Dictionary<int, int> ranks) =>
        ranks.TryGetValue(questionId, out var rank) ? rank : null;

    private int CountUserQuestionsToday(string traineeId) =>
        RequestedToday(db.Questions).Count(q => q.TraineeUserId == traineeId);

    private IQueryable<QuestionRow> ReadOnlyQuestions() => db.Questions.AsNoTracking();

    private QueueItem? LoadItem(int questionId)
    {
        var row = ReadOnlyQuestions().FirstOrDefault(q => q.Id == questionId);
        if (row == null)
        {
            return null;
        }
        return ToQueueItem(row, WaitingRanksToday());
    }

    private List<QueueItem> ToQueueItems(List<QuestionRow> rows)
    {
        var ranks = WaitingRanksToday();
        return rows.Select(row => ToQueueItem(row, ranks)).ToList();
    }

    private static QueueItem ToQueueItem(QuestionRow row, Dictionary<int, int> ranks) =>
        new()
        {
            Id = row.Id,
            UserId = row.TraineeUserId,
            Exercise = row.Exercise,
            Summary = row.Summary,
            TroubleshootingSteps = row.TroubleshootingSteps,
            RequestedAt = row.RequestedAt,
            IsActive = row.IsActive,
            Trainer = row.TrainerUserId,
            TrainerName = row.TrainerUserId == null ? null : UserIds.Username(row.TrainerUserId),
            PreviousTrainer = row.PreviousTrainerUserId,
            Answer = row.Answer,
            Status = row.Status,
            StartedAt = row.StartedAt,
            CompletedAt = row.CompletedAt,
            TraineeName = UserIds.Username(row.TraineeUserId),
            PositionInLine = PositionOf(row.Id, ranks),
        };

    private SettingsRow LoadSettings()
    {
        var settings = db.Settings.Find(SettingsRow.SingleRowId);
        if (settings != null)
        {
            return settings;
        }

        // EnsureCreated seeds this row; this covers a row deleted by hand.
        settings = new SettingsRow { Id = SettingsRow.SingleRowId };
        db.Settings.Add(settings);
        db.SaveChanges();
        return settings;
    }

    /// <summary>
    /// Runs work in a transaction that takes SQLite's write lock at the start
    /// (Microsoft.Data.Sqlite issues BEGIN IMMEDIATE), so a read-check-write can't interleave.
    /// </summary>
    private T InWriteTransaction<T>(Func<T> work)
    {
        // Drop rows tracked earlier in this scope; ExecuteUpdate may have changed them since.
        db.ChangeTracker.Clear();
        using var transaction = db.Database.BeginTransaction();
        var result = work();
        transaction.Commit();
        return result;
    }

    private DateTime UtcNow() => clock.GetUtcNow().UtcDateTime;

    private DateTime TodayStartUtc()
    {
        var localMidnight = clock.GetLocalNow().Date;
        return TimeZoneInfo.ConvertTimeToUtc(localMidnight, clock.LocalTimeZone);
    }

    /// <summary>The id in the stored form (lower-case Windows name). Throws when blank.</summary>
    private static string RequireUserId(string userId)
    {
        var normalized = UserIds.FromWindowsName(userId);
        if (normalized != null)
        {
            return normalized;
        }
        throw new ArgumentException("User id is blank.", nameof(userId));
    }
}
