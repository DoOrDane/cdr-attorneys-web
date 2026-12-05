using System.ComponentModel.DataAnnotations;

namespace CdrAttorneys.Api.Models;

public class Subscription
{
    public int Id { get; set; }

    [Required, EmailAddress, MaxLength(200)]
    public string Email { get; set; } = string.Empty;

    public DateTime SubscribedAt { get; set; } = DateTime.UtcNow;
}
