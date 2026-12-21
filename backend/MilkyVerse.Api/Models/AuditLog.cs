using System.ComponentModel.DataAnnotations;

namespace MilkyVerse.Api.Models;

/// <summary>
/// Persistent audit log recording security-sensitive and operational actions by Staff &amp; Admin.
/// </summary>
public class AuditLog
{
    [Key]
    public int Id { get; set; }

    public int? ActorUserId { get; set; }

    [MaxLength(150)]
    public string ActorName { get; set; } = string.Empty;

    [MaxLength(150)]
    public string ActorEmail { get; set; } = string.Empty;

    [MaxLength(50)]
    public string ActorRole { get; set; } = string.Empty;

    [Required, MaxLength(80)]
    public string Action { get; set; } = string.Empty;

    [MaxLength(80)]
    public string EntityType { get; set; } = string.Empty;

    [MaxLength(80)]
    public string EntityId { get; set; } = string.Empty;

    [MaxLength(1000)]
    public string Description { get; set; } = string.Empty;

    [MaxLength(64)]
    public string IpAddress { get; set; } = string.Empty;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
