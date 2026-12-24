namespace CdrAttorneys.Api.Models;

public class SiteContent
{
    public int Id { get; set; }
    public string Key { get; set; } = string.Empty;
    public string Page { get; set; } = string.Empty;
    public string Section { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public string Value { get; set; } = string.Empty;
    public int DisplayOrder { get; set; }
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public string UpdatedBy { get; set; } = "System";
}
