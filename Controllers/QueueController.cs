using LabQueue.Data;
using LabQueue.Hubs;
using LabQueue.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;

namespace LabQueue.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class QueueController(
    QueueStore queueStore,
    TrainerList trainers,
    ILogger<QueueController> logger,
    IHubContext<QueueHub> hubContext
) : ControllerBase
{
    private const string TrainerRequiredMessage = "Trainer access required";

    /// <summary>
    /// Gets all questions for today (Trainers only)
    /// </summary>
    [HttpGet("today-questions")]
    public ActionResult<IEnumerable<QueueItem>> GetTodayQuestions()
    {
        try
        {
            var currentUser = GetCurrentUser();
            if (currentUser == null)
            {
                return Unauthorized();
            }
            if (currentUser.LabRole != UserRole.Trainer)
            {
                return StatusCode(403, TrainerRequiredMessage);
            }

            List<QueueItem> queueItems = queueStore.GetAllQuestionsToday().Questions;

            // Map exercise enum values to text
            foreach (var item in queueItems)
            {
                item.Exercise = ExerciseMapper.FromDb(item.Exercise);
            }


            logger.LogInformation(
                "Retrieved {Count} today's queue items for user {UserName}",
                queueItems.Count,
                currentUser.FullName
            );

            // Sort questions according to trainer page requirements:
            // 1. Active questions (Waiting/InProgress) in ascending order by RequestedAt (time asked)
            // 2. Answered questions (Completed) in descending order by CompletedAt (time answered)
            // 3. Dismissed questions (Dismissed) in descending order by CompletedAt (time dismissed)
            var sortedItems = queueItems
                .OrderBy(item =>
                    item.Status == QuestionStatus.Waiting || item.Status == QuestionStatus.InProgress ? 0
                    : item.Status == QuestionStatus.Completed ? 1
                    : 2
                ) // Group by priority
                .ThenBy(item =>
                    item.Status == QuestionStatus.Waiting || item.Status == QuestionStatus.InProgress
                        ? item.RequestedAt
                        : DateTime.MaxValue
                ) // Active questions: ascending by RequestedAt
                .ThenByDescending(item =>
                    item.Status == QuestionStatus.Completed || item.Status == QuestionStatus.Dismissed
                        ? item.CompletedAt ?? DateTime.MinValue
                        : DateTime.MinValue
                ) // Completed/Dismissed: descending by CompletedAt
                .ToList();

            return Ok(sortedItems);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Error retrieving today's queue items");
            return StatusCode(500, "Internal server error retrieving today's queue items");
        }
    }

    /// <summary>
    /// Gets queue items for the current user (trainees see only their own)
    /// </summary>
    [HttpGet("my-requests")]
    public ActionResult<MyQueueItemsResponse> GetMyQueueItems()
    {
        try
        {
            var currentUser = GetCurrentUser();
            if (currentUser == null)
            {
                return Unauthorized();
            }

            MyQueueItemsResponse myQueueItemsResponse = queueStore.GetUserQuestions(currentUser.Id);
            List<QueueItem> queueItems = myQueueItemsResponse.Questions;

            // Map exercise enum values to text
            foreach (var item in queueItems)
            {
                item.Exercise = ExerciseMapper.FromDb(item.Exercise);
            }


            var response = new MyQueueItemsResponse
            {
                Questions = queueItems.OrderByDescending(item => item.RequestedAt).ToList(),
                CanAskNextQuestionAt = myQueueItemsResponse.CanAskNextQuestionAt,
            };

            logger.LogInformation(
                "Retrieved {Count} queue items for user {UserName}",
                queueItems.Count,
                currentUser.FullName
            );
            return Ok(response);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Error retrieving user queue items");
            return StatusCode(500, "Internal server error retrieving queue items");
        }
    }

    /// <summary>
    /// Gets a specific question by ID
    /// </summary>
    [HttpGet("question/{id}")]
    public ActionResult<GetQuestionResponse> GetQuestion(int id)
    {
        try
        {
            var currentUser = GetCurrentUser();
            if (currentUser == null)
            {
                return Unauthorized();
            }

            GetQuestionResponse? getQuestionResponse = queueStore.GetQuestion(id, currentUser.Id);
            if (getQuestionResponse?.Question == null)
            {
                return NotFound($"Question with ID {id} not found");
            }

            QueueItem question = getQuestionResponse.Question;

            // Map exercise enum value to text
            question.Exercise = ExerciseMapper.FromDb(question.Exercise);

            var response = new GetQuestionResponse
            {
                Question = question,
                CanAskNextQuestionAt = getQuestionResponse.CanAskNextQuestionAt,
            };

            logger.LogInformation("Retrieved question {QuestionId} for user {UserName}", id, currentUser.FullName);
            return Ok(response);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Error retrieving question {QuestionId}", id);
            return StatusCode(500, "Internal server error retrieving question");
        }
    }

    /// <summary>
    /// Creates a new queue item request.
    /// The old API had no case for a refused request (it became a 500); here a refusal is 409.
    /// </summary>
    [HttpPost("request")]
    public async Task<ActionResult<QueueItem>> CreateQueueItem([FromBody] QueueItemRequest request)
    {
        try
        {
            var currentUser = GetCurrentUser();
            if (currentUser == null)
            {
                return Unauthorized();
            }

            // Map exercise text to enum value for database
            var exerciseForDb = ExerciseMapper.ToDb(request.Exercise);

            CreateQueueItemResponse response;
            try
            {
                response = queueStore.AddToQueue(
                    exerciseForDb,
                    request.Summary,
                    request.TroubleshootingSteps,
                    currentUser.Id
                );
            }
            catch (QueueRefusedException refused)
            {
                logger.LogInformation(
                    "Question from {UserName} refused: {Reason}",
                    currentUser.FullName,
                    refused.Reason
                );
                return RefusedResult(refused);
            }

            var queueItem = new QueueItem
            {
                Id = response.QuestionId,
                TraineeName = currentUser.FullName,
                UserId = currentUser.Id,
                Exercise = request.Exercise,
                Summary = request.Summary,
                TroubleshootingSteps = request.TroubleshootingSteps,
                RequestedAt = DateTime.Now,
                Status = QuestionStatus.Waiting,
                IsActive = true,
                PositionInLine = response.PositionInLine,
            };


            logger.LogInformation(
                "Created new queue item {ItemId} for user {UserName}",
                queueItem.Id,
                currentUser.FullName
            );

            // Broadcast new question to all trainers
            await hubContext.Clients.Group("Trainers").SendAsync("QuestionSubmitted", queueItem);

            return CreatedAtAction(nameof(CreateQueueItem), new { id = queueItem.Id }, queueItem);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Error creating queue item");
            return StatusCode(500, "Internal server error creating queue item");
        }
    }

    /// <summary>
    /// Updates the active question of a trainee
    /// </summary>
    [HttpPatch("update")]
    public async Task<ActionResult<QueueItem>> UpdateQueueItem([FromBody] QueueItemRequest request)
    {
        try
        {
            var currentUser = GetCurrentUser();
            if (currentUser == null)
            {
                return Unauthorized();
            }

            // Map exercise text to enum value for database
            var exerciseForDb = ExerciseMapper.ToDb(request.Exercise);

            QueueItem? response = queueStore.UpdateActiveQuestion(
                exerciseForDb,
                request.Summary,
                request.TroubleshootingSteps,
                currentUser.Id
            );
            if (response == null)
            {
                return NotFound("No active question to update");
            }

            // Map exercise enum value back to text
            response.Exercise = ExerciseMapper.FromDb(response.Exercise);


            logger.LogInformation("Updated queue item {ItemId} for user {UserName}", response.Id, currentUser.FullName);

            // Broadcast question update to all trainers
            await hubContext.Clients.Group("Trainers").SendAsync("QuestionUpdated", response);

            return Ok(response);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Error updating queue item");
            return StatusCode(500, "Internal server error updating queue item");
        }
    }

    /// <summary>
    /// Dismisses a question with the given ID (the trainee who asked it, or a trainer)
    /// </summary>
    [HttpPatch("dismiss/{id}")]
    public async Task<ActionResult<QueueItem>> DismissQuestion(int id, [FromBody] string? answer = null)
    {
        try
        {
            var currentUser = GetCurrentUser();
            if (currentUser == null)
            {
                return Unauthorized();
            }

            // Get the question's current status before dismissing to determine if position updates are needed
            var currentQuestion = queueStore.GetQuestion(id, currentUser.Id)?.Question;
            if (currentQuestion == null)
            {
                return NotFound($"Question with ID {id} not found");
            }

            var isOwner = currentQuestion.UserId == currentUser.Id;
            if (!isOwner && currentUser.LabRole != UserRole.Trainer)
            {
                return StatusCode(403, "You can only dismiss your own questions");
            }

            var wasWaiting = currentQuestion.Status == QuestionStatus.Waiting;
            var questionRequestedAt = currentQuestion.RequestedAt;

            QueueItem? response = queueStore.DismissQuestion(id, currentUser.Id, answer);
            if (response == null)
            {
                return NotFound($"Question with ID {id} not found or already ended");
            }

            // Map exercise enum value to text
            response.Exercise = ExerciseMapper.FromDb(response.Exercise);

            // Clear trainer if the trainer ID matches the user ID of the person who asked the question
            if (!string.IsNullOrEmpty(response.Trainer) && response.Trainer == currentUser.Id)
            {
                response.Trainer = null;
                response.TrainerName = null;
            }


            logger.LogInformation("Dismissed question {QuestionId} for user {UserName}", id, currentUser.FullName);

            // Broadcast question dismissal to all trainers and the specific trainee with full details
            await hubContext.Clients.Group("Trainers").SendAsync("QuestionDismissed", response);
            var traineeSignalRId = GetSignalRId(response.UserId);
            if (traineeSignalRId != null)
            {
                await hubContext.Clients.User(traineeSignalRId).SendAsync("QuestionDismissed", response);
            }

            // Only send position updates if the question was actually waiting in line
            if (wasWaiting)
            {
                var positionUpdate = new QueuePositionUpdate
                {
                    RequestedAt = questionRequestedAt,
                    UpdateType = "dismissed",
                };
                await SendPositionUpdate(positionUpdate, traineeSignalRId);
            }

            return Ok(response);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Error dismissing question {QuestionId}", id);
            return StatusCode(500, "Internal server error dismissing question");
        }
    }

    /// <summary>
    /// Takes the next question from the queue for the trainer (Trainers only)
    /// </summary>
    [HttpPatch("next-question")]
    public async Task<ActionResult<QueueItem>> TakeNextQuestion()
    {
        try
        {
            var currentUser = GetCurrentUser();
            if (currentUser == null)
            {
                return Unauthorized();
            }
            if (currentUser.LabRole != UserRole.Trainer)
            {
                return StatusCode(403, TrainerRequiredMessage);
            }

            QueueItem? response = queueStore.TakeNextQuestion(currentUser.Id);
            if (response == null)
            {
                return NotFound("No questions available in the queue");
            }

            await FinishTakingQuestion(response, currentUser);
            return Ok(response);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Error taking next question");
            return StatusCode(500, "Internal server error taking next question");
        }
    }

    /// <summary>
    /// Takes a specific question from the queue for the trainer (Trainers only)
    /// Can only be called on active questions with no trainer assigned
    /// </summary>
    [HttpPatch("take-question/{id}")]
    public async Task<ActionResult<QueueItem>> TakeSpecificQuestion(int id)
    {
        try
        {
            var currentUser = GetCurrentUser();
            if (currentUser == null)
            {
                return Unauthorized();
            }
            if (currentUser.LabRole != UserRole.Trainer)
            {
                return StatusCode(403, TrainerRequiredMessage);
            }

            QueueItem? response = queueStore.TakeSpecificQuestion(currentUser.Id, id);
            if (response == null)
            {
                return NotFound($"Question with ID {id} not found or not available to take");
            }

            await FinishTakingQuestion(response, currentUser);
            return Ok(response);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Error taking specific question {QuestionId}", id);
            return StatusCode(500, "Internal server error taking specific question");
        }
    }

    /// <summary>
    /// Starts a question, marking it as having started (Trainers only)
    /// </summary>
    [HttpPatch("start/{id}")]
    public async Task<ActionResult<DateTime>> StartQuestion(int id)
    {
        try
        {
            var currentUser = GetCurrentUser();
            if (currentUser == null)
            {
                return Unauthorized();
            }
            if (currentUser.LabRole != UserRole.Trainer)
            {
                return StatusCode(403, TrainerRequiredMessage);
            }

            DateTime? startedAt = queueStore.StartQuestion(id);
            if (startedAt == null)
            {
                return NotFound($"Question with ID {id} not found or not in progress");
            }

            // Get the updated question for broadcasting
            var updatedQuestion = queueStore.GetQuestion(id, currentUser.Id)?.Question;
            if (updatedQuestion != null)
            {
                updatedQuestion.Exercise = ExerciseMapper.FromDb(updatedQuestion.Exercise);

                // Broadcast question started to all trainers and the specific trainee
                await hubContext.Clients.Group("Trainers").SendAsync("QuestionStarted", updatedQuestion);
                await SendToTrainee(updatedQuestion.UserId, "QuestionStarted", updatedQuestion);
            }

            logger.LogInformation(
                "Trainer {TrainerName} started question {QuestionId} at {StartedAt}",
                currentUser.FullName,
                id,
                startedAt
            );
            return Ok(startedAt.Value);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Error starting question {QuestionId}", id);
            return StatusCode(500, "Internal server error starting question");
        }
    }

    /// <summary>
    /// Answers a trainee question (Trainers only)
    /// </summary>
    [HttpPatch("answer-question/{id}")]
    public async Task<ActionResult<DateTime>> AnswerQuestion(int id, [FromBody] string answer)
    {
        try
        {
            var currentUser = GetCurrentUser();
            if (currentUser == null)
            {
                return Unauthorized();
            }
            if (currentUser.LabRole != UserRole.Trainer)
            {
                return StatusCode(403, TrainerRequiredMessage);
            }

            // Set default answer if none provided
            var answerToSave = string.IsNullOrWhiteSpace(answer) ? "***Answered verbally***" : answer;

            DateTime? completedAt = queueStore.AnswerQuestion(id, currentUser.Id, answerToSave);
            if (completedAt == null)
            {
                return NotFound($"Question with ID {id} not found or already answered by someone else");
            }

            // Get the updated question for broadcasting
            var questionResponse = queueStore.GetQuestion(id, currentUser.Id);
            if (questionResponse?.Question != null)
            {
                var updatedQuestion = questionResponse.Question;
                updatedQuestion.Exercise = ExerciseMapper.FromDb(updatedQuestion.Exercise);

                // Broadcast question completed with full response to all trainers and the specific trainee
                await hubContext.Clients.Group("Trainers").SendAsync("QuestionCompleted", questionResponse);
                await SendToTrainee(updatedQuestion.UserId, "QuestionCompleted", questionResponse);
            }

            logger.LogInformation(
                "Trainer {TrainerName} answered question {QuestionId} at {CompletedAt}",
                currentUser.FullName,
                id,
                completedAt
            );
            return Ok(completedAt.Value);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Error answering question {QuestionId}", id);
            return StatusCode(500, "Internal server error answering question");
        }
    }

    /// <summary>
    /// Updates the answer for a previously answered or dismissed question (Trainers only)
    /// Trainers can only update answers for questions they originally answered or dismissed
    /// </summary>
    [HttpPatch("update-answer/{id}")]
    public async Task<ActionResult<QueueItem>> UpdateAnswer(int id, [FromBody] string answer)
    {
        try
        {
            var currentUser = GetCurrentUser();
            if (currentUser == null)
            {
                return Unauthorized();
            }
            if (currentUser.LabRole != UserRole.Trainer)
            {
                return StatusCode(403, TrainerRequiredMessage);
            }

            // Get the current question to check authorization
            var currentQuestion = queueStore.GetQuestion(id, currentUser.Id)?.Question;
            if (currentQuestion == null)
            {
                return NotFound($"Question with ID {id} not found");
            }

            // Check if the question is in a state that allows answer updates (completed or dismissed)
            if (
                currentQuestion.Status != QuestionStatus.Completed
                && currentQuestion.Status != QuestionStatus.Dismissed
            )
            {
                return BadRequest("Can only update answers for completed or dismissed questions");
            }

            // Check if the current user was the trainer who originally answered/dismissed this question
            if (string.IsNullOrEmpty(currentQuestion.Trainer) || currentQuestion.Trainer != currentUser.Id)
            {
                return StatusCode(403, "You can only update answers for questions you originally answered or dismissed");
            }

            // Set default answer if none provided
            var answerToSave = string.IsNullOrWhiteSpace(answer) ? "***Updated answer***" : answer;

            // On an ended question the store only changes the answer
            queueStore.AnswerQuestion(id, currentUser.Id, answerToSave);

            // Get the updated question for broadcasting
            var updatedQuestion = queueStore.GetQuestion(id, currentUser.Id)?.Question;
            if (updatedQuestion == null)
            {
                return StatusCode(500, "Failed to retrieve updated question");
            }

            updatedQuestion.Exercise = ExerciseMapper.FromDb(updatedQuestion.Exercise);

            // Broadcast question update to all trainers and the specific trainee
            await hubContext.Clients.Group("Trainers").SendAsync("QuestionUpdated", updatedQuestion);
            await SendToTrainee(updatedQuestion.UserId, "QuestionUpdated", updatedQuestion);

            logger.LogInformation(
                "Trainer {TrainerName} updated answer for question {QuestionId}",
                currentUser.FullName,
                id
            );

            return Ok(updatedQuestion);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Error updating answer for question {QuestionId}", id);
            return StatusCode(500, "Internal server error updating answer");
        }
    }

    /// <summary>
    /// Delays a question by clearing its StartedAt time (Trainers only)
    /// </summary>
    [HttpPatch("delay/{id}")]
    public async Task<ActionResult<bool>> DelayQuestion(int id)
    {
        try
        {
            var currentUser = GetCurrentUser();
            if (currentUser == null)
            {
                return Unauthorized();
            }
            if (currentUser.LabRole != UserRole.Trainer)
            {
                return StatusCode(403, TrainerRequiredMessage);
            }

            var isDelayed = queueStore.DelayQuestion(id);
            if (isDelayed)
            {
                // Clients clear their own StartedAt values locally
                var delayNotification = new { QuestionId = id };
                await hubContext.Clients.Group("Trainers").SendAsync("QuestionDelayed", delayNotification);

                // Notify the trainee of this question
                var question = queueStore.GetQuestion(id, currentUser.Id)?.Question;
                if (question != null)
                {
                    await SendToTrainee(question.UserId, "QuestionDelayed", delayNotification);
                }

                logger.LogInformation("Trainer {TrainerName} delayed question {QuestionId}", currentUser.FullName, id);
            }

            return Ok(isDelayed);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Error delaying question {QuestionId}", id);
            return StatusCode(500, "Internal server error delaying question");
        }
    }

    /// <summary>
    /// Gets whether new questions can be added to the queue
    /// </summary>
    [HttpGet("questions-enabled")]
    public ActionResult<QuestionsEnabled> GetQuestionsEnabled()
    {
        try
        {
            var currentUser = GetCurrentUser();
            if (currentUser == null)
            {
                return Unauthorized();
            }

            QuestionsEnabled response = queueStore.GetQuestionsEnabled();

            logger.LogInformation(
                "Checked questions enabled status for user {UserName}: {Enabled}",
                currentUser.FullName,
                response.Enabled
            );
            return Ok(response);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Error checking questions enabled status");
            return StatusCode(500, "Internal server error checking questions enabled status");
        }
    }

    /// <summary>
    /// Sets whether new questions can be added to the queue (Trainers only)
    /// </summary>
    [HttpPut("questions-enabled")]
    public async Task<ActionResult<bool>> SetQuestionsEnabled([FromBody] bool enabled)
    {
        try
        {
            var currentUser = GetCurrentUser();
            if (currentUser == null)
            {
                return Unauthorized();
            }
            if (currentUser.LabRole != UserRole.Trainer)
            {
                return StatusCode(403, TrainerRequiredMessage);
            }

            queueStore.SetQuestionsEnabled(enabled);

            // Broadcast the change to all connected clients via SignalR
            await hubContext.Clients.Group("AllUsers").SendAsync("QuestionsEnabledChanged", enabled);

            logger.LogInformation(
                "Trainer {TrainerName} set questions enabled status to: {Enabled}",
                currentUser.FullName,
                enabled
            );
            return Ok(enabled);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Error setting questions enabled status");
            return StatusCode(500, "Internal server error setting questions enabled status");
        }
    }

    /// <summary>
    /// The signed-in user, from the Windows name; the role comes from trainers.json.
    /// Null when there is no name.
    /// </summary>
    private LabUser? GetCurrentUser() => trainers.GetUser(User.Identity?.Name);

    /// <summary>
    /// A refused request is 409 with a short message. Cooldown also gives CanAskNextQuestionAt.
    /// </summary>
    private ObjectResult RefusedResult(QueueRefusedException refused)
    {
        if (refused.Reason == RefusalReason.CooldownActive)
        {
            return StatusCode(
                409,
                new
                {
                    message = refused.Message,
                    reason = refused.Reason.ToString(),
                    canAskNextQuestionAt = refused.CanAskNextQuestionAt,
                }
            );
        }
        return StatusCode(409, new { message = refused.Message, reason = refused.Reason.ToString() });
    }

    /// <summary>
    /// Shared tail of both "take" actions: tell trainers, the trainee and other trainees.
    /// </summary>
    private async Task FinishTakingQuestion(QueueItem response, LabUser trainer)
    {
        // Map exercise enum value to text
        response.Exercise = ExerciseMapper.FromDb(response.Exercise);

        logger.LogInformation("Trainer {TrainerName} took question {QuestionId}", trainer.FullName, response.Id);

        // Broadcast question taken to all trainers, and to the trainee with full details
        await hubContext.Clients.Group("Trainers").SendAsync("QuestionTaken", response);
        await SendToTrainee(response.UserId, "QuestionTaken", response);

        // Taking only works on waiting questions, so other trainees always need a position update
        var positionUpdate = new QueuePositionUpdate { RequestedAt = response.RequestedAt, UpdateType = "taken" };
        await SendPositionUpdate(positionUpdate, GetSignalRId(response.UserId));
    }

    /// <summary>
    /// Position update to all trainees except the one whose question changed (they got full details).
    /// </summary>
    private async Task SendPositionUpdate(QueuePositionUpdate positionUpdate, string? excludedSignalRId)
    {
        if (excludedSignalRId == null)
        {
            await hubContext.Clients.Group("AllUsers").SendAsync("QueuePositionUpdate", positionUpdate);
            return;
        }

        await hubContext
            .Clients.GroupExcept("AllUsers", excludedSignalRId)
            .SendAsync("QueuePositionUpdate", positionUpdate);
    }

    private async Task SendToTrainee(string traineeUserId, string eventName, object payload)
    {
        var signalRId = GetSignalRId(traineeUserId);
        if (signalRId != null)
        {
            await hubContext.Clients.User(signalRId).SendAsync(eventName, payload);
        }
    }

    /// <summary>
    /// SignalR user id for a stored user id. Both are the lower-case Windows name
    /// (WindowsNameUserIdProvider), so this only guards against a blank id.
    /// </summary>
    private static string? GetSignalRId(string userId) => UserIds.FromWindowsName(userId);
}
