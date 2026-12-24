namespace CdrAttorneys.Api.Models;

public static class Permissions
{
    public const string BlogRead = "blog:read";
    public const string BlogCreate = "blog:create";
    public const string BlogUpdate = "blog:update";
    public const string BlogDelete = "blog:delete";

    public const string ContentRead = "content:read";
    public const string ContentCreate = "content:create";
    public const string ContentUpdate = "content:update";
    public const string ContentDelete = "content:delete";

    public const string UsersRead = "users:read";
    public const string UsersCreate = "users:create";
    public const string UsersUpdate = "users:update";
    public const string UsersDelete = "users:delete";

    public static readonly IReadOnlyList<string> All =
    [
        BlogRead, BlogCreate, BlogUpdate, BlogDelete,
        ContentRead, ContentCreate, ContentUpdate, ContentDelete,
        UsersRead, UsersCreate, UsersUpdate, UsersDelete
    ];
}
