using CdrAttorneys.Api.Data;
using CdrAttorneys.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace CdrAttorneys.Api.Filters;

[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method, AllowMultiple = true)]
public sealed class RequirePermissionAttribute(string? permission = null) : Attribute, IAsyncActionFilter
{
    public const string AuthContextKey = "UserAuthContext";

    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var http = context.HttpContext;
        var authHeader = http.Request.Headers.Authorization.FirstOrDefault();

        if (string.IsNullOrWhiteSpace(authHeader) ||
            !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            context.Result = new UnauthorizedObjectResult(new { message = "Authentication required." });
            return;
        }

        var token = authHeader["Bearer ".Length..].Trim();
        var authService = http.RequestServices.GetRequiredService<AuthService>();
        var payload = authService.ValidateToken(token);
        if (payload is null)
        {
            context.Result = new UnauthorizedObjectResult(new { message = "Invalid or expired session token." });
            return;
        }

        var db = http.RequestServices.GetRequiredService<AppDbContext>();
        var userContext = await AuthService.LoadUserContextAsync(db, payload.UserId, payload.Tv);
        if (userContext is null)
        {
            context.Result = new UnauthorizedObjectResult(new { message = "Account is inactive or not found." });
            return;
        }

        http.Items[AuthContextKey] = userContext;

        if (!string.IsNullOrWhiteSpace(permission) && !userContext.Permissions.Contains(permission))
        {
            context.Result = new ObjectResult(new
            {
                message = $"Forbidden: you do not have the '{permission}' permission."
            })
            {
                StatusCode = StatusCodes.Status403Forbidden
            };
            return;
        }

        await next();
    }
}
