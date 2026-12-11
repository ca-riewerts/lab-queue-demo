using LabQueue.Hubs;
using Microsoft.AspNetCore.SignalR;
using LabQueue.Data;
using Microsoft.AspNetCore.Authentication.Negotiate;

var builder = WebApplication.CreateBuilder(args);

// Trainer list. Read again when the file changes, so no restart is needed.
// Not optional: a missing file stops startup instead of leaving no trainers.
var trainersPath = Path.Combine(builder.Environment.ContentRootPath, TrainerList.FileName);
if (!File.Exists(trainersPath))
{
    throw new FileNotFoundException(
        $"{TrainerList.FileName} not found. Copy trainers.example.json to {TrainerList.FileName} and add your DOMAIN\\user. Looked in: {trainersPath}");
}
builder.Configuration.AddJsonFile(TrainerList.FileName, optional: false, reloadOnChange: true);

// Add services to the container
builder.Services.AddControllers();

// Add SignalR
builder.Services.AddSignalR();

// SignalR user id = Windows name, so Clients.User(...) can target a trainee
builder.Services.AddSingleton<IUserIdProvider, WindowsNameUserIdProvider>();

// SQLite database and the stores that hold the queue rules
builder.Services.AddLabQueueData(builder.Configuration, builder.Environment.ContentRootPath);

// Add Windows Authentication
builder.Services.AddAuthentication(NegotiateDefaults.AuthenticationScheme).AddNegotiate();

builder.Services.AddAuthorization(options =>
{
    // By default, all incoming requests will be authorized according to the default policy
    options.FallbackPolicy = options.DefaultPolicy;
});

// Add Swagger/OpenAPI
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc(
        "v1",
        new()
        {
            Title = "Lab Queue API",
            Version = "v1",
            Description = "API for managing lab training queues",
        }
    );
});

// Add CORS policy for React development
builder.Services.AddCors(options =>
{
    options.AddPolicy(
        "AllowReactApp",
        policy =>
        {
            policy
                .WithOrigins("http://localhost:3000", "https://localhost:3000")
                .AllowAnyHeader()
                .AllowAnyMethod()
                .AllowCredentials();
        }
    );
});

var app = builder.Build();

// Create tables, turn on WAL
app.Services.InitializeLabQueueData();

// Configure the HTTP request pipeline
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI(c =>
    {
        c.SwaggerEndpoint("/swagger/v1/swagger.json", "Lab Queue API V1");
        c.RoutePrefix = "swagger";
    });
    app.UseCors("AllowReactApp");
}

// Configure static file serving with proper MIME types for source maps
var provider = new Microsoft.AspNetCore.StaticFiles.FileExtensionContentTypeProvider();
provider.Mappings[".map"] = "application/json";

app.UseStaticFiles(new StaticFileOptions { ContentTypeProvider = provider });

app.UseHttpsRedirection();

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

// Map SignalR hubs
app.MapHub<LabQueue.Hubs.QueueHub>("/queueHub");

// Fallback to serve React app
app.MapFallbackToFile("index.html");

app.Run();
