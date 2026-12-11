using LabQueue.Data;
using LabQueue.Models;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace LabQueue.Tests;

/// <summary>Reads trainers.json the way the app does: a JSON config file bound to TrainerListOptions.</summary>
public sealed class TrainerListTests : IDisposable
{
    private const string BrenIsTrainerJson = """{ "Trainers": ["EPIC\\Bren"] }""";

    private readonly string folder;
    private readonly string filePath;

    public TrainerListTests()
    {
        folder = Path.Combine(AppContext.BaseDirectory, "trainer-tests", Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(folder);
        filePath = Path.Combine(folder, TrainerList.FileName);
    }

    public void Dispose() => Directory.Delete(folder, recursive: true);

    [Theory]
    [InlineData(@"EPIC\Bren")]
    [InlineData(@"epic\bren")]
    [InlineData(@"Epic\BREN")]
    [InlineData(@"  epic\bren  ")]
    public void IsTrainer_MatchesInAnyCase(string windowsName)
    {
        var trainers = LoadTrainerList(BrenIsTrainerJson).Trainers;

        Assert.True(trainers.IsTrainer(windowsName));
    }

    [Theory]
    [InlineData(@"EPIC\someone")]
    [InlineData(@"OTHER\bren")]
    [InlineData("bren")]
    [InlineData("")]
    [InlineData(null)]
    public void IsTrainer_FalseForAnyoneElse(string? windowsName)
    {
        var trainers = LoadTrainerList(BrenIsTrainerJson).Trainers;

        Assert.False(trainers.IsTrainer(windowsName));
    }

    [Fact]
    public void GetUser_TrainerGetsLowerCaseIdAndUsername()
    {
        var user = LoadTrainerList(BrenIsTrainerJson).Trainers.GetUser(@"EPIC\Bren")!;

        Assert.Equal(@"epic\bren", user.Id);
        Assert.Equal("bren", user.Username);
        Assert.Equal("bren", user.FullName);
        Assert.Equal(UserRole.Trainer, user.LabRole);
    }

    [Fact]
    public void GetUser_NonTrainerIsTrainee()
    {
        var user = LoadTrainerList(BrenIsTrainerJson).Trainers.GetUser(@"EPIC\JSmith")!;

        Assert.Equal(@"epic\jsmith", user.Id);
        Assert.Equal("jsmith", user.Username);
        Assert.Equal(UserRole.Trainee, user.LabRole);
    }

    [Fact]
    public void GetUser_NullWhenNameBlank()
    {
        Assert.Null(LoadTrainerList(BrenIsTrainerJson).Trainers.GetUser(" "));
    }

    [Fact]
    public void ChangedFile_IsUsedAfterReload_WithoutNewServices()
    {
        var (trainers, configuration) = LoadTrainerList(BrenIsTrainerJson);
        Assert.False(trainers.IsTrainer(@"EPIC\newtrainer"));

        // The app reloads on its own (reloadOnChange); here Reload() stands in for the file watcher.
        File.WriteAllText(filePath, """{ "Trainers": ["EPIC\\NewTrainer"] }""");
        configuration.Reload();

        Assert.True(trainers.IsTrainer(@"epic\newtrainer"));
        Assert.False(trainers.IsTrainer(@"EPIC\Bren"));
    }

    private (TrainerList Trainers, IConfigurationRoot Configuration) LoadTrainerList(string json)
    {
        File.WriteAllText(filePath, json);
        var configuration = new ConfigurationBuilder().AddJsonFile(filePath, optional: false, reloadOnChange: false).Build();

        var services = new ServiceCollection();
        services.Configure<TrainerListOptions>(configuration);
        services.AddSingleton<TrainerList>();
        var trainers = services.BuildServiceProvider().GetRequiredService<TrainerList>();
        return (trainers, configuration);
    }
}
