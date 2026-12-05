using System.ComponentModel.DataAnnotations;
using CdrAttorneys.Api.Data;
using CdrAttorneys.Api.Models;
using Microsoft.AspNetCore.Mvc;

namespace CdrAttorneys.Api.Controllers;

public record CreateEnquiryRequest(
    [Required, MaxLength(150)] string FullName,
    [Required, EmailAddress, MaxLength(200)] string Email,
    [MaxLength(40)] string? Phone,
    [Required, MaxLength(120)] string MatterType,
    [Required, MinLength(10), MaxLength(4000)] string Message
);

[ApiController]
[Route("api/[controller]")]
public class EnquiriesController(AppDbContext db) : ControllerBase
{
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateEnquiryRequest request)
    {
        if (!ModelState.IsValid)
        {
            return ValidationProblem(ModelState);
        }

        var reference = $"CDR-{DateTime.UtcNow:yyyy}-{Random.Shared.Next(1000, 9999)}";
        var enquiry = new Enquiry
        {
            FullName = request.FullName.Trim(),
            Email = request.Email.Trim(),
            Phone = string.IsNullOrWhiteSpace(request.Phone) ? null : request.Phone.Trim(),
            MatterType = request.MatterType.Trim(),
            Message = request.Message.Trim(),
            ReferenceNumber = reference,
            Status = "Received",
            CreatedAt = DateTime.UtcNow
        };

        db.Enquiries.Add(enquiry);
        await db.SaveChangesAsync();

        return CreatedAtAction(nameof(Create), new { id = enquiry.Id }, new
        {
            enquiry.Id,
            enquiry.ReferenceNumber,
            enquiry.FullName,
            enquiry.Email,
            enquiry.MatterType,
            enquiry.Status,
            enquiry.CreatedAt
        });
    }
}
