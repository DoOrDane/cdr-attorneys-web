using System.Net;
using System.Net.Mail;

namespace CdrAttorneys.Api.Services;

public class EmailService(IConfiguration config, ILogger<EmailService> logger)
{
    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(config["EmailSettings:SmtpHost"]) &&
        !string.IsNullOrWhiteSpace(config["EmailSettings:SmtpUser"]) &&
        !string.IsNullOrWhiteSpace(config["EmailSettings:SmtpPassword"]);

    public string DefaultRecipient =>
        config["EmailSettings:ToEmail"] ?? "info@deroseattorneys.co.za";

    public async Task<bool> SendAsync(string toEmail, string subject, string body, string? replyTo = null)
    {
        var smtpHost = config["EmailSettings:SmtpHost"];
        var smtpUser = config["EmailSettings:SmtpUser"];
        var smtpPass = config["EmailSettings:SmtpPassword"];
        var smtpPort = int.TryParse(config["EmailSettings:SmtpPort"], out var p) ? p : 587;
        var fromEmail = config["EmailSettings:FromEmail"];
        if (string.IsNullOrWhiteSpace(fromEmail)) fromEmail = smtpUser;

        if (string.IsNullOrWhiteSpace(smtpHost) ||
            string.IsNullOrWhiteSpace(smtpUser) ||
            string.IsNullOrWhiteSpace(smtpPass) ||
            string.IsNullOrWhiteSpace(fromEmail))
        {
            logger.LogWarning("SMTP not configured; skipping email to {ToEmail} ({Subject}).", toEmail, subject);
            return false;
        }

        try
        {
            using var client = new SmtpClient(smtpHost, smtpPort)
            {
                Credentials = new NetworkCredential(smtpUser, smtpPass),
                EnableSsl = true
            };

            using var mail = new MailMessage(fromEmail, toEmail)
            {
                Subject = subject,
                Body = body
            };

            if (!string.IsNullOrWhiteSpace(replyTo))
            {
                mail.ReplyToList.Add(new MailAddress(replyTo));
            }

            await client.SendMailAsync(mail);
            logger.LogInformation("Email sent via {SmtpHost} from {FromEmail} to {ToEmail}: {Subject}", smtpHost, fromEmail, toEmail, subject);
            return true;
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Failed to send email via {SmtpHost} to {ToEmail}: {Subject}", smtpHost, toEmail, subject);
            return false;
        }
    }
}
