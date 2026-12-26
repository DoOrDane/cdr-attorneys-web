using System.ComponentModel.DataAnnotations;
using CdrAttorneys.Api.Data;
using CdrAttorneys.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace CdrAttorneys.Api.Controllers;

public record CreateSubscriptionRequest(
    [Required, EmailAddress, MaxLength(200)] string Email
);

[ApiController]
[Route("api/[controller]")]
public class SubscriptionsController(AppDbContext db) : ControllerBase
{
    [HttpPost]
    [EnableRateLimiting("public-form")]
    public async Task<IActionResult> Subscribe([FromBody] CreateSubscriptionRequest request)
    {
        if (!ModelState.IsValid)
        {
            return ValidationProblem(ModelState);
        }

        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        var existing = await db.Subscriptions
            .FirstOrDefaultAsync(s => s.Email == normalizedEmail);

        if (existing is not null)
        {
            return Ok(new
            {
                alreadySubscribed = true,
                email = existing.Email,
                subscribedAt = existing.SubscribedAt,
                message = "This email address is already subscribed to CDR Attorneys Inc. updates."
            });
        }

        var subscription = new Subscription
        {
            Email = normalizedEmail,
            SubscribedAt = DateTime.UtcNow
        };

        db.Subscriptions.Add(subscription);
        await db.SaveChangesAsync();

        return Created(string.Empty, new
        {
            alreadySubscribed = false,
            email = subscription.Email,
            subscribedAt = subscription.SubscribedAt,
            message = "Thank you. You are now subscribed to our commercial law updates."
        });
    }
}
