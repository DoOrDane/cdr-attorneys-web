using CdrAttorneys.Api.Data;
using CdrAttorneys.Api.Middleware;
using CdrAttorneys.Api.Services;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.ResponseCompression;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddResponseCompression(options =>
{
    options.EnableForHttps = true;
    options.Providers.Add<BrotliCompressionProvider>();
    options.Providers.Add<GzipCompressionProvider>();
});
builder.Services.AddControllers();
builder.Services.AddSingleton<AuthService>();
builder.Services.AddSingleton<EmailService>();
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlite(builder.Configuration.GetConnectionString("DefaultConnection")
        ?? "Data Source=cdr_attorneys.db"));

builder.Services.AddCors(options =>
{
    options.AddPolicy("AngularDev", policy =>
        policy.WithOrigins("http://localhost:4200")
              .AllowAnyHeader()
              .AllowAnyMethod());
});

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    var authService = scope.ServiceProvider.GetRequiredService<AuthService>();

    // If an older SQLite DB exists without the RBAC tables, recreate it cleanly.
    var canConnect = await db.Database.CanConnectAsync();
    if (canConnect)
    {
        var conn = db.Database.GetDbConnection();
        await conn.OpenAsync();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='Users';";
        var hasUsersTable = Convert.ToInt32(await cmd.ExecuteScalarAsync()) > 0;
        await conn.CloseAsync();
        if (!hasUsersTable)
        {
            await db.Database.EnsureDeletedAsync();
        }
    }

    await db.Database.EnsureCreatedAsync();
    await DbInitializer.SeedAsync(db, authService);
}

app.UseForwardedHeaders(new ForwardedHeadersOptions
{
    ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto
});
app.UseResponseCompression();
app.UseCors("AngularDev");
app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = ctx =>
    {
        var name = ctx.File.Name;
        if (System.Text.RegularExpressions.Regex.IsMatch(name, @"-[A-Za-z0-9]{8}\.(js|css)$"))
        {
            ctx.Context.Response.Headers.CacheControl = "public, max-age=31536000, immutable";
        }
        else if (name.EndsWith(".png", StringComparison.OrdinalIgnoreCase) ||
                 name.EndsWith(".jpg", StringComparison.OrdinalIgnoreCase) ||
                 name.EndsWith(".webp", StringComparison.OrdinalIgnoreCase) ||
                 name.EndsWith(".ico", StringComparison.OrdinalIgnoreCase))
        {
            ctx.Context.Response.Headers.CacheControl = "public, max-age=86400";
        }
    }
});
var uploadsDir = Path.Combine(app.Environment.ContentRootPath, "data", "uploads");
Directory.CreateDirectory(uploadsDir);
app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = new PhysicalFileProvider(uploadsDir),
    RequestPath = "/uploads",
    OnPrepareResponse = ctx =>
    {
        ctx.Context.Response.Headers.CacheControl = "public, max-age=31536000, immutable";
    }
});
app.MapControllers();
app.UseMiddleware<SpaSeoMiddleware>();

app.Run();
