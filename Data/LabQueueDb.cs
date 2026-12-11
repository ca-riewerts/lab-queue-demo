using LabQueue.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace LabQueue.Data;

/// <summary>
/// One trainee question. All times are UTC. User ids are lower-case Windows names
/// (domain\user); there is no users table.
/// </summary>
public class QuestionRow
{
    public int Id { get; set; }

    public string TraineeUserId { get; set; } = string.Empty;

    public string Exercise { get; set; } = string.Empty;

    public string Summary { get; set; } = string.Empty;

    public string TroubleshootingSteps { get; set; } = string.Empty;

    public DateTime RequestedAt { get; set; }

    public bool IsActive { get; set; }

    public string? TrainerUserId { get; set; }

    /// <summary>The trainer who held the question before another user ended it.</summary>
    public string? PreviousTrainerUserId { get; set; }

    public string? Answer { get; set; }

    public QuestionStatus Status { get; set; }

    public DateTime? StartedAt { get; set; }

    public DateTime? CompletedAt { get; set; }
}

/// <summary>The single settings row (Id = 1).</summary>
public class SettingsRow
{
    public const int SingleRowId = 1;

    public int Id { get; set; }

    public bool QuestionsEnabled { get; set; } = true;

    public int CooldownMinutes { get; set; } = 10;
}

public class LabQueueDb(DbContextOptions<LabQueueDb> options) : DbContext(options)
{
    public DbSet<QuestionRow> Questions => Set<QuestionRow>();

    public DbSet<SettingsRow> Settings => Set<SettingsRow>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        ConfigureQuestions(modelBuilder);
        ConfigureSettings(modelBuilder);
    }

    private static void ConfigureQuestions(ModelBuilder modelBuilder)
    {
        var questions = modelBuilder.Entity<QuestionRow>();
        questions.ToTable("Questions");

        questions.HasIndex(q => q.RequestedAt);
        questions.HasIndex(q => new { q.TraineeUserId, q.IsActive });

        // SQLite hands back DateTime with Kind = Unspecified; mark it UTC so JSON gets a "Z".
        questions.Property(q => q.RequestedAt).HasConversion(UtcConverter);
        questions.Property(q => q.StartedAt).HasConversion(NullableUtcConverter);
        questions.Property(q => q.CompletedAt).HasConversion(NullableUtcConverter);
    }

    private static void ConfigureSettings(ModelBuilder modelBuilder)
    {
        var settings = modelBuilder.Entity<SettingsRow>();
        settings.ToTable("Settings");
        settings.Property(s => s.Id).ValueGeneratedNever();
        settings.HasData(
            new SettingsRow
            {
                Id = SettingsRow.SingleRowId,
                QuestionsEnabled = true,
                CooldownMinutes = 10,
            }
        );
    }

    private static readonly ValueConverter<DateTime, DateTime> UtcConverter = new(
        value => value,
        value => DateTime.SpecifyKind(value, DateTimeKind.Utc)
    );

    private static readonly ValueConverter<DateTime?, DateTime?> NullableUtcConverter = new(
        value => value,
        value => value.HasValue ? DateTime.SpecifyKind(value.Value, DateTimeKind.Utc) : null
    );
}
