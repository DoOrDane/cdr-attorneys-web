using System.ComponentModel.DataAnnotations;
using CdrAttorneys.Api.Data;
using CdrAttorneys.Api.Models;
using CdrAttorneys.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace CdrAttorneys.Api.Controllers;

public record CreateEnquiryRequest(
    [Required, MaxLength(150)] string FullName,
    [EmailAddress, MaxLength(200)] string? Email,
    [MaxLength(40)] string? Phone,
    [MaxLength(20)] string? PreferredContact,
    [Required, MaxLength(120)] string MatterType,
    [Required, MinLength(10), MaxLength(4000)] string Message
);

[ApiController]
[Route("api/[controller]")]
public class EnquiriesController(
    AppDbContext db,
    EmailService emailService) : ControllerBase
{
    [HttpPost]
    [EnableRateLimiting("public-form")]
    public async Task<IActionResult> Create([FromBody] CreateEnquiryRequest request)
    {
        if (!ModelState.IsValid)
        {
            return ValidationProblem(ModelState);
        }

        if (string.IsNullOrWhiteSpace(request.Email) && string.IsNullOrWhiteSpace(request.Phone))
        {
            return BadRequest(new { message = "Please provide either an email address or a phone number." });
        }

        var reference = $"CDR-{DateTime.UtcNow:yyyy}-{Random.Shared.Next(1000, 9999)}";
        var enquiry = new Enquiry
        {
            FullName = request.FullName.Trim(),
            Email = request.Email?.Trim() ?? string.Empty,
            Phone = string.IsNullOrWhiteSpace(request.Phone) ? null : request.Phone.Trim(),
            MatterType = request.MatterType.Trim(),
            Message = request.Message.Trim(),
            ReferenceNumber = reference,
            Status = "Received",
            CreatedAt = DateTime.UtcNow
        };

        db.Enquiries.Add(enquiry);
        await db.SaveChangesAsync();

        var toEmail = emailService.DefaultRecipient;
        var preferred = request.PreferredContact ?? (string.IsNullOrWhiteSpace(enquiry.Email) ? "phone" : "email");
        var body = $"""
            New Website Enquiry ({reference})
            ----------------------------------------
            Name: {enquiry.FullName}
            Preferred Contact: {preferred}
            Email: {(string.IsNullOrWhiteSpace(enquiry.Email) ? "Not provided" : enquiry.Email)}
            Phone: {enquiry.Phone ?? "Not provided"}
            Matter Type: {enquiry.MatterType}
            Submitted (UTC): {enquiry.CreatedAt:u}

            Message:
            {enquiry.Message}

            --
            Sent by Groundwork Web Company (https://groundworkwebcompany.com)
            """;

        var emailSent = await emailService.SendAsync(
            toEmail,
            $"[De Rose Attorneys] New Enquiry {reference} — {enquiry.MatterType}",
            body,
            replyTo: string.IsNullOrWhiteSpace(enquiry.Email) ? null : enquiry.Email);

        return CreatedAtAction(nameof(Create), new { id = enquiry.Id }, new
        {
            enquiry.Id,
            enquiry.ReferenceNumber,
            enquiry.FullName,
            enquiry.Email,
            enquiry.Phone,
            preferredContact = preferred,
            enquiry.MatterType,
            enquiry.Status,
            enquiry.CreatedAt,
            emailSent,
            targetEmail = toEmail
        });
    }
}
