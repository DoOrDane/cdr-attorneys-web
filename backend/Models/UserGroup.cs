namespace CdrAttorneys.Api.Models;

public class UserGroup
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public List<UserGroupMember> Members { get; set; } = [];
    public List<GroupRole> GroupRoles { get; set; } = [];
}

public class UserGroupMember
{
    public int UserGroupId { get; set; }
    public UserGroup UserGroup { get; set; } = null!;
    public int UserId { get; set; }
    public User User { get; set; } = null!;
}

public class GroupRole
{
    public int UserGroupId { get; set; }
    public UserGroup UserGroup { get; set; } = null!;
    public int RoleId { get; set; }
    public Role Role { get; set; } = null!;
}
