using LabQueue.Data;
using LabQueue.Models;

namespace LabQueue.Tests;

public sealed class QueueStoreTests : IDisposable
{
    private readonly TestDatabase database = TestDatabase.InMemory();
    private readonly string alice;
    private readonly string bob;
    private readonly string carol;
    private readonly string trainer;
    private readonly string otherTrainer;

    public QueueStoreTests()
    {
        alice = TestUsers.Id("Alice Ames");
        bob = TestUsers.Id("Bob Brown");
        carol = TestUsers.Id("Carol Cruz");
        trainer = TestUsers.Id("Tina Trainer");
        otherTrainer = TestUsers.Id("Oscar Other");
    }

    public void Dispose() => database.Dispose();

    private CreateQueueItemResponse Ask(string userId)
    {
        var response = database.Queue().AddToQueue("0", "summary", "steps", userId);
        // Keep RequestedAt values distinct and ordered.
        database.Clock.Advance(TimeSpan.FromSeconds(1));
        return response;
    }

    private QueueItem Load(int questionId) => database.Queue().GetQuestion(questionId, alice)!.Question;

    [Fact]
    public void AddToQueue_ReturnsIdCountAndPosition()
    {
        var first = Ask(alice);
        var second = Ask(bob);

        Assert.True(first.QuestionId > 0);
        Assert.Equal(1, first.TotalUserQuestions);
        Assert.Equal(1, first.PositionInLine);
        Assert.Equal(2, second.PositionInLine);

        var item = Load(first.QuestionId);
        Assert.Equal(QuestionStatus.Waiting, item.Status);
        Assert.True(item.IsActive);
        Assert.Equal(DateTimeKind.Utc, item.RequestedAt.Kind);
    }

    [Fact]
    public void AddToQueue_RefusesSecondActiveQuestion()
    {
        Ask(alice);

        var refused = Assert.Throws<QueueRefusedException>(() => Ask(alice));

        Assert.Equal(RefusalReason.ActiveQuestionExists, refused.Reason);
    }

    [Fact]
    public void AddToQueue_RefusedWhenQuestionsDisabled()
    {
        database.Queue().SetQuestionsEnabled(false);

        var refused = Assert.Throws<QueueRefusedException>(() => Ask(alice));

        Assert.Equal(RefusalReason.QuestionsDisabled, refused.Reason);
        Assert.False(database.Queue().GetQuestionsEnabled().Enabled);
    }

    [Fact]
    public void QuestionsEnabled_DefaultsToTrueAndCanBeTurnedBackOn()
    {
        Assert.True(database.Queue().GetQuestionsEnabled().Enabled);

        database.Queue().SetQuestionsEnabled(false);
        database.Queue().SetQuestionsEnabled(true);

        Assert.True(database.Queue().GetQuestionsEnabled().Enabled);
        Assert.True(Ask(alice).QuestionId > 0);
    }

    [Fact]
    public void Cooldown_StartsWhenAnsweredAndEndsAfterTenMinutes()
    {
        var asked = Ask(alice);
        database.Queue().TakeNextQuestion(trainer);
        var answeredAt = database.Queue().AnswerQuestion(asked.QuestionId, trainer, "answer")!.Value;

        var mine = database.Queue().GetUserQuestions(alice);
        Assert.Equal(answeredAt.AddMinutes(10), mine.CanAskNextQuestionAt);

        var refused = Assert.Throws<QueueRefusedException>(() => Ask(alice));
        Assert.Equal(RefusalReason.CooldownActive, refused.Reason);
        Assert.Equal(answeredAt.AddMinutes(10), refused.CanAskNextQuestionAt);

        database.Clock.Advance(TimeSpan.FromMinutes(10));

        Assert.Null(database.Queue().GetUserQuestions(alice).CanAskNextQuestionAt);
        Assert.True(Ask(alice).QuestionId > 0);
    }

    [Fact]
    public void Dismiss_DoesNotStartCooldown()
    {
        var asked = Ask(alice);
        database.Queue().DismissQuestion(asked.QuestionId, alice);

        Assert.Null(database.Queue().GetUserQuestions(alice).CanAskNextQuestionAt);
        Assert.Equal(2, Ask(alice).TotalUserQuestions);
    }

    [Fact]
    public void UpdateActiveQuestion_KeepsPlaceInLine()
    {
        var aliceQuestion = Ask(alice);
        Ask(bob);
        var before = Load(aliceQuestion.QuestionId);

        var updated = database.Queue().UpdateActiveQuestion("2", "new summary", "new steps", alice);

        Assert.NotNull(updated);
        Assert.Equal(aliceQuestion.QuestionId, updated.Id);
        Assert.Equal("new summary", updated.Summary);
        Assert.Equal("2", updated.Exercise);
        Assert.Equal(before.RequestedAt, updated.RequestedAt);
        Assert.Equal(1, updated.PositionInLine);
    }

    [Fact]
    public void UpdateActiveQuestion_NullWhenNoActiveQuestion()
    {
        Assert.Null(database.Queue().UpdateActiveQuestion("0", "s", "t", alice));
    }

    [Fact]
    public void Dismiss_ByTraineeEndsQuestionWithoutAnswer()
    {
        var asked = Ask(alice);

        var dismissed = database.Queue().DismissQuestion(asked.QuestionId, alice);

        Assert.NotNull(dismissed);
        Assert.False(dismissed.IsActive);
        Assert.Equal(QuestionStatus.Dismissed, dismissed.Status);
        Assert.Equal(database.Clock.GetUtcNow().UtcDateTime, dismissed.CompletedAt);
        Assert.Null(dismissed.Answer);
        Assert.Null(dismissed.Trainer);
        Assert.Null(dismissed.PositionInLine);
    }

    [Fact]
    public void Dismiss_ByTrainerWithReasonKeepsReasonAndRecordsTrainer()
    {
        var asked = Ask(alice);
        database.Queue().TakeNextQuestion(otherTrainer);

        var dismissed = database.Queue().DismissQuestion(asked.QuestionId, trainer, "Ask your team lead");

        Assert.NotNull(dismissed);
        Assert.Equal(QuestionStatus.Dismissed, dismissed.Status);
        Assert.Equal("Ask your team lead", dismissed.Answer);
        Assert.Equal(trainer, dismissed.Trainer);
        Assert.Equal(otherTrainer, dismissed.PreviousTrainer);
    }

    [Fact]
    public void Dismiss_SecondTimeReturnsNull()
    {
        var asked = Ask(alice);
        database.Queue().DismissQuestion(asked.QuestionId, alice);

        Assert.Null(database.Queue().DismissQuestion(asked.QuestionId, alice));
    }

    [Fact]
    public void TakeNext_TakesOldestWaitingFirst()
    {
        var first = Ask(alice);
        var second = Ask(bob);
        var third = Ask(carol);

        var taken = database.Queue().TakeNextQuestion(trainer);

        Assert.NotNull(taken);
        Assert.Equal(first.QuestionId, taken.Id);
        Assert.Equal(QuestionStatus.InProgress, taken.Status);
        Assert.Equal(trainer, taken.Trainer);
        Assert.Equal("tinatrainer", taken.TrainerName);
        Assert.Null(taken.PreviousTrainer);
        Assert.Equal(second.QuestionId, database.Queue().TakeNextQuestion(otherTrainer)!.Id);
        Assert.Equal(1, Load(third.QuestionId).PositionInLine);
    }

    [Fact]
    public void TakeNext_NullWhenNothingWaitingToday()
    {
        var yesterday = database.Clock.GetUtcNow().UtcDateTime.AddDays(-1);
        database.AddRawQuestion(alice, yesterday);

        Assert.Null(database.Queue().TakeNextQuestion(trainer));
    }

    [Fact]
    public void TakeSpecific_OnlyWorksOnWaitingQuestion()
    {
        Ask(alice);
        var bobQuestion = Ask(bob);

        var taken = database.Queue().TakeSpecificQuestion(trainer, bobQuestion.QuestionId);
        var takenAgain = database.Queue().TakeSpecificQuestion(otherTrainer, bobQuestion.QuestionId);

        Assert.NotNull(taken);
        Assert.Equal(bobQuestion.QuestionId, taken.Id);
        Assert.Equal(QuestionStatus.InProgress, taken.Status);
        Assert.Null(takenAgain);
        Assert.Equal(trainer, Load(bobQuestion.QuestionId).Trainer);
    }

    [Fact]
    public void StartAndDelay_SetAndClearStartedAt()
    {
        var asked = Ask(alice);
        Assert.Null(database.Queue().StartQuestion(asked.QuestionId));
        database.Queue().TakeNextQuestion(trainer);

        var startedAt = database.Queue().StartQuestion(asked.QuestionId);
        Assert.Equal(database.Clock.GetUtcNow().UtcDateTime, startedAt);
        Assert.Equal(startedAt, Load(asked.QuestionId).StartedAt);

        Assert.True(database.Queue().DelayQuestion(asked.QuestionId));
        var delayed = Load(asked.QuestionId);
        Assert.Null(delayed.StartedAt);
        Assert.Equal(QuestionStatus.InProgress, delayed.Status);
        Assert.Equal(trainer, delayed.Trainer);
    }

    [Fact]
    public void Delay_FalseWhenQuestionNotInProgress()
    {
        var asked = Ask(alice);

        Assert.False(database.Queue().DelayQuestion(asked.QuestionId));
        Assert.False(database.Queue().DelayQuestion(9999));
    }

    [Fact]
    public void Answer_CompletesQuestion()
    {
        var asked = Ask(alice);
        database.Queue().TakeNextQuestion(trainer);

        var answeredAt = database.Queue().AnswerQuestion(asked.QuestionId, trainer, "Check the log");

        var item = Load(asked.QuestionId);
        Assert.Equal(item.CompletedAt, answeredAt);
        Assert.Equal(QuestionStatus.Completed, item.Status);
        Assert.False(item.IsActive);
        Assert.Equal("Check the log", item.Answer);
        Assert.Equal(trainer, item.Trainer);
    }

    [Fact]
    public void Answer_OnEndedQuestionOnlyUpdatesTextForSameTrainer()
    {
        var asked = Ask(alice);
        database.Queue().TakeNextQuestion(trainer);
        var answeredAt = database.Queue().AnswerQuestion(asked.QuestionId, trainer, "first");
        database.Clock.Advance(TimeSpan.FromMinutes(1));

        Assert.Null(database.Queue().AnswerQuestion(asked.QuestionId, otherTrainer, "hijack"));
        Assert.Equal(answeredAt, database.Queue().AnswerQuestion(asked.QuestionId, trainer, "second"));

        var item = Load(asked.QuestionId);
        Assert.Equal("second", item.Answer);
        Assert.Equal(QuestionStatus.Completed, item.Status);
        Assert.Equal(answeredAt, item.CompletedAt);
    }

    [Fact]
    public void PositionInLine_RanksTodaysWaitingQuestionsByRequestedAt()
    {
        var first = Ask(alice);
        var second = Ask(bob);
        var third = Ask(carol);

        var today = database.Queue().GetAllQuestionsToday().Questions;
        Assert.Equal([first.QuestionId, second.QuestionId, third.QuestionId], today.Select(q => q.Id));
        Assert.Equal([1, 2, 3], today.Select(q => q.PositionInLine ?? 0));

        database.Queue().DismissQuestion(first.QuestionId, alice);

        today = database.Queue().GetAllQuestionsToday().Questions;
        Assert.Equal([null, 1, 2], today.Select(q => q.PositionInLine));
    }

    [Fact]
    public void GetAllQuestionsToday_LeavesOutYesterday()
    {
        database.AddRawQuestion(bob, database.Clock.GetUtcNow().UtcDateTime.AddDays(-1));
        var asked = Ask(alice);

        var today = database.Queue().GetAllQuestionsToday().Questions;

        Assert.Equal([asked.QuestionId], today.Select(q => q.Id));
    }

    [Fact]
    public void GetUserQuestions_NewestFirstWithPositionsAmongEveryone()
    {
        Ask(bob);
        var older = Ask(alice);
        database.Queue().DismissQuestion(older.QuestionId, alice);
        var newer = Ask(alice);

        var mine = database.Queue().GetUserQuestions(alice).Questions;

        Assert.Equal([newer.QuestionId, older.QuestionId], mine.Select(q => q.Id));
        Assert.Equal(2, mine[0].PositionInLine);
    }

    [Fact]
    public void ReturnedItems_CarryTraineeAndTrainerUsernames()
    {
        var asked = Ask(alice);
        database.Queue().TakeNextQuestion(trainer);

        var item = Load(asked.QuestionId);

        Assert.Equal(@"epic\aliceames", item.UserId);
        Assert.Equal("aliceames", item.TraineeName);
        Assert.Equal(@"epic\tinatrainer", item.Trainer);
        Assert.Equal("tinatrainer", item.TrainerName);
    }

    [Fact]
    public void UserIds_StoredLowerCase_AnyCaseFindsTheSameQuestions()
    {
        var asked = database.Queue().AddToQueue("0", "summary", "steps", @"EPIC\Dana");
        database.Queue().TakeNextQuestion(@"Epic\TINATRAINER");

        var item = Load(asked.QuestionId);
        Assert.Equal(@"epic\dana", item.UserId);
        Assert.Equal("dana", item.TraineeName);
        Assert.Equal(trainer, item.Trainer);

        var mine = database.Queue().GetUserQuestions(@"epic\DANA").Questions;
        Assert.Equal([asked.QuestionId], mine.Select(q => q.Id));

        var secondTry = Assert.Throws<QueueRefusedException>(() =>
            database.Queue().AddToQueue("0", "again", "steps", @"epic\dana")
        );
        Assert.Equal(RefusalReason.ActiveQuestionExists, secondTry.Reason);
    }

    [Fact]
    public void BlankUserId_Throws()
    {
        Assert.Throws<ArgumentException>(() => database.Queue().GetUserQuestions("  "));
    }

    [Fact]
    public void Dismiss_NullWhenQuestionMissing()
    {
        Assert.Null(database.Queue().DismissQuestion(9999, alice));
    }

    [Fact]
    public void Dismiss_ByTrainerOfWaitingQuestionWithBlankReasonKeepsNoAnswer()
    {
        var asked = Ask(alice);

        var dismissed = database.Queue().DismissQuestion(asked.QuestionId, trainer, "   ");

        Assert.NotNull(dismissed);
        Assert.Null(dismissed.Answer);
        Assert.Equal(trainer, dismissed.Trainer);
        Assert.Null(dismissed.PreviousTrainer);
    }

    [Fact]
    public void Dismiss_BySameTrainerDoesNotSetPreviousTrainer()
    {
        var asked = Ask(alice);
        database.Queue().TakeNextQuestion(trainer);

        var dismissed = database.Queue().DismissQuestion(asked.QuestionId, trainer, "not today");

        Assert.NotNull(dismissed);
        Assert.Equal(trainer, dismissed.Trainer);
        Assert.Null(dismissed.PreviousTrainer);
    }

    [Fact]
    public void Answer_ByDifferentTrainerTakesOverAndRecordsPreviousTrainer()
    {
        var asked = Ask(alice);
        database.Queue().TakeNextQuestion(trainer);

        Assert.NotNull(database.Queue().AnswerQuestion(asked.QuestionId, otherTrainer, "covered it"));

        var item = Load(asked.QuestionId);
        Assert.Equal(otherTrainer, item.Trainer);
        Assert.Equal(trainer, item.PreviousTrainer);
        Assert.Equal(QuestionStatus.Completed, item.Status);
    }

    [Fact]
    public void Answer_NullWhenQuestionMissing()
    {
        Assert.Null(database.Queue().AnswerQuestion(9999, trainer, "answer"));
    }

    [Fact]
    public void StartAndDelay_RefusedOnceQuestionIsEnded()
    {
        var asked = Ask(alice);
        database.Queue().TakeNextQuestion(trainer);
        database.Queue().StartQuestion(asked.QuestionId);
        database.Queue().AnswerQuestion(asked.QuestionId, trainer, "done");

        Assert.Null(database.Queue().StartQuestion(asked.QuestionId));
        Assert.False(database.Queue().DelayQuestion(asked.QuestionId));
        Assert.NotNull(Load(asked.QuestionId).StartedAt);
    }

    [Fact]
    public void TakeNext_SkipsDismissedAndAlreadyTakenQuestions()
    {
        var first = Ask(alice);
        var second = Ask(bob);
        var third = Ask(carol);
        database.Queue().DismissQuestion(first.QuestionId, alice);
        database.Queue().TakeSpecificQuestion(otherTrainer, second.QuestionId);

        var taken = database.Queue().TakeNextQuestion(trainer);

        Assert.Equal(third.QuestionId, taken!.Id);
        Assert.Null(database.Queue().TakeNextQuestion(trainer));
    }

    [Fact]
    public void TakeSpecific_NullWhenMissingOrDismissed()
    {
        var asked = Ask(alice);
        database.Queue().DismissQuestion(asked.QuestionId, alice);

        Assert.Null(database.Queue().TakeSpecificQuestion(trainer, asked.QuestionId));
        Assert.Null(database.Queue().TakeSpecificQuestion(trainer, 9999));
    }

    [Fact]
    public void AddToQueue_AllowedWhenOnlyActiveQuestionIsFromYesterday()
    {
        var yesterday = database.Clock.GetUtcNow().UtcDateTime.AddDays(-1);
        database.AddRawQuestion(alice, yesterday);

        var asked = Ask(alice);

        Assert.Equal(1, asked.TotalUserQuestions);
        Assert.Null(database.Queue().UpdateActiveQuestion("0", "s", "t", bob));
    }

    [Fact]
    public void GetQuestion_ReportsCallersCooldown()
    {
        var asked = Ask(alice);
        database.Queue().TakeNextQuestion(trainer);
        var answeredAt = database.Queue().AnswerQuestion(asked.QuestionId, trainer, "answer")!.Value;

        var forAlice = database.Queue().GetQuestion(asked.QuestionId, alice)!;
        var forBob = database.Queue().GetQuestion(asked.QuestionId, bob)!;

        Assert.Equal(answeredAt.AddMinutes(10), forAlice.CanAskNextQuestionAt);
        Assert.Null(forBob.CanAskNextQuestionAt);
    }

    [Fact]
    public void GetQuestion_NullWhenMissing()
    {
        Assert.Null(database.Queue().GetQuestion(9999, alice));
    }
}
