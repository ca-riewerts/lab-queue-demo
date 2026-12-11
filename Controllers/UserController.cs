using LabQueue.Data;
using LabQueue.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LabQueue.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class UserController(TrainerList trainers, ILogger<UserController> logger) : ControllerBase
{
    /// <summary>
    /// Gets the current authenticated user information
    /// </summary>
    /// <returns>Current user details</returns>
    [HttpGet("current")]
    public ActionResult<LabUser> GetCurrentUser()
    {
        try
        {
            // The user is only their Windows name; the role comes from trainers.json
            var user = trainers.GetUser(User.Identity?.Name);
            if (user == null)
            {
                return StatusCode(403, "Could not authenticate.");
            }
            return Ok(user);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Error retrieving current user information");
            return StatusCode(500, "Internal server error retrieving user information");
        }
    }
}
