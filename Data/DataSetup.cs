using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace LabQueue.Data;

/// <summary>Registers and prepares the SQLite database.</summary>
public static class DataSetup
{
    /// <summary>Wait this long for another writer's lock before failing.</summary>
    private const int BusyTimeoutSeconds = 30;

    public static IServiceCollection AddLabQueueData(
        this IServiceCollection services,
        IConfiguration configuration,
        string contentRootPath
    )
    {
        var configured =
            configuration.GetConnectionString("LabQ")
            ?? throw new InvalidOperationException("ConnectionStrings:LabQ is missing.");
        var connectionString = BuildConnectionString(configured, contentRootPath);

        services.AddDbContext<LabQueueDb>(options => options.UseSqlite(connectionString));
        services.AddSingleton(TimeProvider.System);
        services.AddScoped<QueueStore>();

        // Trainers come from trainers.json (added to configuration in Program.cs).
        services.Configure<TrainerListOptions>(configuration);
        services.AddSingleton<TrainerList>();
        return services;
    }

    /// <summary>Creates the tables if needed and turns on WAL.</summary>
    public static void InitializeLabQueueData(this IServiceProvider services)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<LabQueueDb>();
        PrepareDatabase(db);
    }

    /// <summary>EnsureCreated plus WAL, so readers don't block the one writer.</summary>
    public static void PrepareDatabase(LabQueueDb db)
    {
        db.Database.EnsureCreated();

        var dataSource = new SqliteConnectionStringBuilder(db.Database.GetConnectionString()).DataSource;
        if (!IsInMemory(dataSource))
        {
            // WAL is stored in the file, so this only has to stick once.
            db.Database.ExecuteSqlRaw("PRAGMA journal_mode=WAL;");
        }
    }

    /// <summary>
    /// Makes a relative Data Source absolute under the content root, creates its folder,
    /// and sets a busy timeout unless one is given.
    /// </summary>
    public static string BuildConnectionString(string configured, string contentRootPath)
    {
        var builder = new SqliteConnectionStringBuilder(configured);

        if (!IsInMemory(builder.DataSource))
        {
            if (!Path.IsPathRooted(builder.DataSource))
            {
                builder.DataSource = Path.Combine(contentRootPath, builder.DataSource);
            }
            var folder = Path.GetDirectoryName(builder.DataSource);
            if (!string.IsNullOrEmpty(folder))
            {
                Directory.CreateDirectory(folder);
            }
        }

        // Microsoft.Data.Sqlite retries a locked database until this timeout passes.
        if (!HasTimeout(configured))
        {
            builder.DefaultTimeout = BusyTimeoutSeconds;
        }
        return builder.ToString();
    }

    private static bool HasTimeout(string connectionString)
    {
        // The base builder only knows keys that were actually written; the Sqlite one
        // answers true for every key it supports.
        var given = new System.Data.Common.DbConnectionStringBuilder { ConnectionString = connectionString };
        return given.ContainsKey("Default Timeout") || given.ContainsKey("Command Timeout");
    }

    private static bool IsInMemory(string dataSource) =>
        string.IsNullOrEmpty(dataSource) || dataSource.Equals(":memory:", StringComparison.OrdinalIgnoreCase);
}
