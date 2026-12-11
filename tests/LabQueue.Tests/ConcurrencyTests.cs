using LabQueue.Data;
using LabQueue.Models;

namespace LabQueue.Tests;

/// <summary>Uses a file database so each store has its own connection and SQLite really locks.</summary>
public sealed class ConcurrencyTests : IDisposable
{
    private const int Rounds = 20;

    private readonly TestDatabase database = TestDatabase.OnDisk();

    public void Dispose() => database.Dispose();

    [Fact]
    public async Task TwoTrainersTakeNextOnOneQuestion_ExactlyOneGetsIt()
    {
        var trainerA = TestUsers.Id("Trainer A");
        var trainerB = TestUsers.Id("Trainer B");

        for (var round = 0; round < Rounds; round++)
        {
            var trainee = TestUsers.Id($"Trainee {round}");
            var asked = database.Queue().AddToQueue("0", "s", "t", trainee);

            var results = await RunAtOnce(
                () => database.Queue().TakeNextQuestion(trainerA),
                () => database.Queue().TakeNextQuestion(trainerB)
            );

            var winners = results.Where(item => item != null).ToList();
            Assert.Single(winners);
            Assert.Equal(asked.QuestionId, winners[0]!.Id);

            var stored = database.Queue().GetQuestion(asked.QuestionId, trainee)!.Question;
            Assert.Equal(winners[0]!.Trainer, stored.Trainer);
            Assert.Equal(QuestionStatus.InProgress, stored.Status);
        }
    }

    [Fact]
    public async Task FourTrainersOnTwoQuestions_EachQuestionTakenOnce()
    {
        var trainers = Enumerable.Range(1, 4).Select(n => TestUsers.Id($"Trainer {n}")).ToList();
        var first = database.Queue().AddToQueue("0", "s", "t", TestUsers.Id("Trainee 1"));
        database.Clock.Advance(TimeSpan.FromSeconds(1));
        var second = database.Queue().AddToQueue("0", "s", "t", TestUsers.Id("Trainee 2"));

        var results = await RunAtOnce(
            trainers.Select(trainerId => (Func<QueueItem?>)(() => database.Queue().TakeNextQuestion(trainerId))).ToArray()
        );

        var takenIds = results.Where(item => item != null).Select(item => item!.Id).OrderBy(id => id).ToList();
        Assert.Equal([first.QuestionId, second.QuestionId], takenIds);
    }

    [Fact]
    public async Task SameTraineeAddsTwiceAtOnce_OnlyOneQuestionCreated()
    {
        var trainee = TestUsers.Id("Double Clicker");

        var outcomes = await RunAtOnce(() => TryAsk(trainee), () => TryAsk(trainee), () => TryAsk(trainee));

        Assert.Single(outcomes, outcome => outcome == "added");
        Assert.All(outcomes.Where(outcome => outcome != "added"), outcome => Assert.Equal("ActiveQuestionExists", outcome));
        Assert.Single(database.Queue().GetUserQuestions(trainee).Questions);
    }

    private string TryAsk(string traineeId)
    {
        try
        {
            database.Queue().AddToQueue("0", "s", "t", traineeId);
            return "added";
        }
        catch (QueueRefusedException refused)
        {
            return refused.Reason.ToString();
        }
    }

    /// <summary>Starts every call on its own thread and releases them together.</summary>
    private static async Task<T[]> RunAtOnce<T>(params Func<T>[] calls)
    {
        using var startTogether = new Barrier(calls.Length);
        var tasks = calls
            .Select(call =>
                Task.Factory.StartNew(
                    () =>
                    {
                        startTogether.SignalAndWait();
                        return call();
                    },
                    TaskCreationOptions.LongRunning
                )
            )
            .ToArray();
        return await Task.WhenAll(tasks);
    }
}
