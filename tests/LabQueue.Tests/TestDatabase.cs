using LabQueue.Data;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace LabQueue.Tests;

/// <summary>Users are only Windows names, so a test user is just an id.</summary>
public static class TestUsers
{
    /// <summary>"Alice Ames" becomes epic\aliceames, the stored id form.</summary>
    public static string Id(string name) => $@"epic\{name.Replace(" ", "").ToLowerInvariant()}";
}

/// <summary>A clock tests can move. Local time zone is UTC so "today" is predictable.</summary>
public sealed class FakeClock(DateTimeOffset start) : TimeProvider
{
    private DateTimeOffset now = start;

    public override DateTimeOffset GetUtcNow() => now;

    public override TimeZoneInfo LocalTimeZone => TimeZoneInfo.Utc;

    public void Advance(TimeSpan amount) => now = now.Add(amount);
}

/// <summary>
/// A database for one test. In memory by default (one connection kept open so the data lives);
/// file-backed when real locking between connections is needed.
/// </summary>
public sealed class TestDatabase : IDisposable
{
    private readonly SqliteConnection? memoryConnection;
    private readonly string? filePath;
    private readonly string connectionString;
    private readonly List<LabQueueDb> contexts = [];

    public FakeClock Clock { get; } = new(new DateTimeOffset(2026, 12, 8, 15, 0, 0, TimeSpan.Zero));

    private TestDatabase(SqliteConnection? memoryConnection, string? filePath, string connectionString)
    {
        this.memoryConnection = memoryConnection;
        this.filePath = filePath;
        this.connectionString = connectionString;
        DataSetup.PrepareDatabase(NewContext());
    }

    public static TestDatabase InMemory()
    {
        var connection = new SqliteConnection("Data Source=:memory:");
        connection.Open();
        return new TestDatabase(connection, null, connection.ConnectionString);
    }

    public static TestDatabase OnDisk()
    {
        var folder = Path.Combine(AppContext.BaseDirectory, "testdb");
        Directory.CreateDirectory(folder);
        var path = Path.Combine(folder, $"labq-{Guid.NewGuid():N}.db");
        // No pooling so the file can be deleted at the end.
        var configured = $"Data Source={path};Pooling=False";
        return new TestDatabase(null, path, DataSetup.BuildConnectionString(configured, folder));
    }

    public LabQueueDb NewContext()
    {
        var builder = new DbContextOptionsBuilder<LabQueueDb>();
        if (memoryConnection != null)
        {
            builder.UseSqlite(memoryConnection);
        }
        else
        {
            builder.UseSqlite(connectionString);
        }
        var context = new LabQueueDb(builder.Options);
        // Concurrency tests make contexts from several threads.
        lock (contexts)
        {
            contexts.Add(context);
        }
        return context;
    }

    /// <summary>A store on its own context, like one web request.</summary>
    public QueueStore Queue() => new(NewContext(), Clock);

    /// <summary>Adds a question straight into the table, for setups the store won't create (e.g. yesterday).</summary>
    public int AddRawQuestion(string traineeId, DateTime requestedAtUtc, bool isActive = true)
    {
        using var context = NewUntrackedContext();
        var row = new QuestionRow
        {
            TraineeUserId = traineeId,
            Exercise = "0",
            Summary = "old",
            TroubleshootingSteps = "none",
            RequestedAt = requestedAtUtc,
            IsActive = isActive,
        };
        context.Questions.Add(row);
        context.SaveChanges();
        return row.Id;
    }

    public void Dispose()
    {
        foreach (var context in contexts)
        {
            context.Dispose();
        }
        memoryConnection?.Dispose();
        DeleteFiles();
    }

    private LabQueueDb NewUntrackedContext()
    {
        var context = NewContext();
        lock (contexts)
        {
            contexts.Remove(context);
        }
        return context;
    }

    private void DeleteFiles()
    {
        if (filePath == null)
        {
            return;
        }
        foreach (var suffix in new[] { "", "-wal", "-shm" })
        {
            File.Delete(filePath + suffix);
        }
    }
}
