namespace CdrAttorneys.Api.Models;

public class Article
{
    public int Id { get; set; }
    public string Slug { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string Excerpt { get; set; } = string.Empty;
    public string Content { get; set; } = string.Empty;
    public string Author { get; set; } = "CDR Attorneys Inc.";
    public int ReadTimeMinutes { get; set; }
    public DateTime PublishedAt { get; set; }
    public bool IsFeatured { get; set; }
    public string ImageUrl { get; set; } = string.Empty;
}
