using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using MilkyVerse.Api.Data;
using MilkyVerse.Api.DTOs;
using MilkyVerse.Api.Models;

namespace MilkyVerse.Api.Services;

public class AuditLogDto
{
    public int Id { get; set; }
    public int? ActorUserId { get; set; }
    public string ActorName { get; set; } = string.Empty;
    public string ActorEmail { get; set; } = string.Empty;
    public string ActorRole { get; set; } = string.Empty;
    public string Action { get; set; } = string.Empty;
    public string EntityType { get; set; } = string.Empty;
    public string EntityId { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string IpAddress { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
}

public interface IAuditLogService
{
    Task LogAsync(
        ClaimsPrincipal? user,
        string action,
        string entityType,
        string? entityId,
        string description,
        string? ipAddress = null);

    Task<ApiResponse<List<AuditLogDto>>> GetLogsAsync(
        string? action = null,
        string? role = null,
        string? search = null,
        int limit = 100);
}

public class AuditLogService : IAuditLogService
{
    private readonly MilkyVerseDbContext _context;

    public AuditLogService(MilkyVerseDbContext context)
    {
        _context = context;
    }

    public async Task LogAsync(
        ClaimsPrincipal? user,
        string action,
        string entityType,
        string? entityId,
        string description,
        string? ipAddress = null)
    {
        try
        {
            int? actorId = null;
            var idStr = user?.FindFirstValue(ClaimTypes.NameIdentifier);
            if (int.TryParse(idStr, out var parsed)) actorId = parsed;

            var entry = new AuditLog
            {
                ActorUserId = actorId,
                ActorName = user?.FindFirstValue(ClaimTypes.Name) ?? "System",
                ActorEmail = user?.FindFirstValue(ClaimTypes.Email) ?? string.Empty,
                ActorRole = user?.FindFirstValue(ClaimTypes.Role) ?? "System",
                Action = action,
                EntityType = entityType,
                EntityId = entityId ?? string.Empty,
                Description = description.Length > 1000 ? description[..1000] : description,
                IpAddress = ipAddress ?? string.Empty,
                CreatedAt = DateTime.UtcNow
            };

            _context.AuditLogs.Add(entry);
            await _context.SaveChangesAsync();
        }
        catch
        {
            // Never let audit logging failure break the main business action
        }
    }

    public async Task<ApiResponse<List<AuditLogDto>>> GetLogsAsync(
        string? action = null,
        string? role = null,
        string? search = null,
        int limit = 100)
    {
        var query = _context.AuditLogs.AsNoTracking().AsQueryable();

        if (!string.IsNullOrWhiteSpace(action))
        {
            var act = action.Trim().ToUpper();
            query = query.Where(x => x.Action.ToUpper() == act);
        }

        if (!string.IsNullOrWhiteSpace(role))
        {
            var r = role.Trim();
            query = query.Where(x => x.ActorRole == r);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            query = query.Where(x =>
                x.ActorName.ToLower().Contains(s) ||
                x.ActorEmail.ToLower().Contains(s) ||
                x.Action.ToLower().Contains(s) ||
                x.EntityType.ToLower().Contains(s) ||
                x.EntityId.ToLower().Contains(s) ||
                x.Description.ToLower().Contains(s));
        }

        var take = Math.Clamp(limit, 1, 500);
        var logs = await query
            .OrderByDescending(x => x.CreatedAt)
            .Take(take)
            .Select(x => new AuditLogDto
            {
                Id = x.Id,
                ActorUserId = x.ActorUserId,
                ActorName = x.ActorName,
                ActorEmail = x.ActorEmail,
                ActorRole = x.ActorRole,
                Action = x.Action,
                EntityType = x.EntityType,
                EntityId = x.EntityId,
                Description = x.Description,
                IpAddress = x.IpAddress,
                CreatedAt = DateTime.SpecifyKind(x.CreatedAt, DateTimeKind.Utc)
            })
            .ToListAsync();

        return ApiResponse<List<AuditLogDto>>.Ok(logs);
    }
}
