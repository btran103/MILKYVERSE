namespace MilkyVerse.Api.Models;

/// <summary>
/// Centralized Policy-Based Authorization policy names for MILKYVERSE RBAC.
/// </summary>
public static class AuthPolicies
{
    public const string AdminOnly = "AdminOnly";
    public const string StaffOrAdmin = "StaffOrAdmin";
    public const string CustomerOnly = "CustomerOnly";
    public const string AuthenticatedUser = "AuthenticatedUser";
}
