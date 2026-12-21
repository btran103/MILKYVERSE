using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using MilkyVerse.Api.DTOs;

namespace MilkyVerse.Api.Services.AI;

public class AgentSkillInfo
{
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string Version { get; set; } = "1.0";
    public string FolderPath { get; set; } = string.Empty;
    public string SkillFilePath { get; set; } = string.Empty;
    public string Instructions { get; set; } = string.Empty;
    public bool HasCli { get; set; }
}

public interface ISkillLoaderService
{
    IReadOnlyList<AgentSkillInfo> GetSkills();
    AgentSkillInfo? GetSkill(string name);
    string BuildSkillsPromptSection(string? userMessage);
}

public class SkillLoaderService : ISkillLoaderService
{
    private readonly List<AgentSkillInfo> _skills = new();
    private readonly ILogger<SkillLoaderService>? _logger;

    private static readonly string[] ArchifyKeywords =
    {
        "archify", "sơ đồ", "so do", "biểu đồ", "bieu do", "kiến trúc", "kien truc",
        "diagram", "architecture", "workflow", "sequence", "dataflow", "erd",
        "flowchart", "mermaid", "timeline", "waterfall", "lifecycle", "class diagram"
    };

    public SkillLoaderService(ILogger<SkillLoaderService>? logger = null)
    {
        _logger = logger;
        LoadAllSkills();
    }

    private string? ResolveSkillsRoot()
    {
        var candidates = new[]
        {
            Path.Combine(Directory.GetCurrentDirectory(), "Skills"),
            Path.Combine(AppContext.BaseDirectory, "Skills"),
            Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "Skills")),
            Path.GetFullPath(Path.Combine(Directory.GetCurrentDirectory(), "backend", "MilkyVerse.Api", "Skills")),
        };

        return candidates.FirstOrDefault(Directory.Exists);
    }

    private void LoadAllSkills()
    {
        _skills.Clear();
        var root = ResolveSkillsRoot();
        if (string.IsNullOrWhiteSpace(root))
        {
            _logger?.LogInformation("[SkillLoader] Chưa tìm thấy thư mục Skills.");
            return;
        }

        foreach (var dir in Directory.GetDirectories(root))
        {
            var skillMdPath = Path.Combine(dir, "SKILL.md");
            if (!File.Exists(skillMdPath)) continue;

            try
            {
                var raw = File.ReadAllText(skillMdPath, Encoding.UTF8);
                var info = ParseSkillMarkdown(dir, skillMdPath, raw);
                _skills.Add(info);
                _logger?.LogInformation("[SkillLoader] Đã nạp skill '{Name}' v{Version} từ {Path}", info.Name, info.Version, skillMdPath);
            }
            catch (Exception ex)
            {
                _logger?.LogWarning(ex, "[SkillLoader] Lỗi đọc skill tại {Path}", skillMdPath);
            }
        }
    }

    private static AgentSkillInfo ParseSkillMarkdown(string dirPath, string filePath, string raw)
    {
        var folderName = Path.GetFileName(dirPath);
        string name = folderName;
        string description = string.Empty;
        string version = "1.0";
        string body = raw;

        if (raw.StartsWith("---"))
        {
            var match = Regex.Match(raw, @"^---\s*\r?\n(.*?)\r?\n---\s*\r?\n(.*)$", RegexOptions.Singleline);
            if (match.Success)
            {
                var frontmatter = match.Groups[1].Value;
                body = match.Groups[2].Value.Trim();

                var nameMatch = Regex.Match(frontmatter, @"^name:\s*(.+)$", RegexOptions.Multiline);
                if (nameMatch.Success) name = nameMatch.Groups[1].Value.Trim().Trim('"', '\'');

                var verMatch = Regex.Match(frontmatter, @"version:\s*[""']?([^""'\r\n]+)[""']?", RegexOptions.Multiline);
                if (verMatch.Success) version = verMatch.Groups[1].Value.Trim();

                var descMatch = Regex.Match(frontmatter, @"description:\s*""([^""]+)""", RegexOptions.Singleline);
                if (descMatch.Success)
                {
                    description = Regex.Replace(descMatch.Groups[1].Value, @"\s+", " ").Trim();
                }
                else
                {
                    var singleDesc = Regex.Match(frontmatter, @"^description:\s*(.+)$", RegexOptions.Multiline);
                    if (singleDesc.Success) description = singleDesc.Groups[1].Value.Trim().Trim('"', '\'');
                }
            }
        }

        return new AgentSkillInfo
        {
            Name = name,
            Description = description,
            Version = version,
            FolderPath = dirPath,
            SkillFilePath = filePath,
            Instructions = body,
            HasCli = Directory.Exists(Path.Combine(dirPath, "bin"))
        };
    }

    public IReadOnlyList<AgentSkillInfo> GetSkills() => _skills;

    public AgentSkillInfo? GetSkill(string name) =>
        _skills.FirstOrDefault(s => string.Equals(s.Name, name?.Trim(), StringComparison.OrdinalIgnoreCase));

    public string BuildSkillsPromptSection(string? userMessage)
    {
        if (_skills.Count == 0) return string.Empty;

        var sb = new StringBuilder();
        sb.AppendLine();
        sb.AppendLine("6. KỸ NĂNG AGENT ĐÃ CÀI ĐẶT (INSTALLED AGENT SKILLS):");
        foreach (var skill in _skills)
        {
            var shortDesc = skill.Description.Length > 260
                ? skill.Description[..260] + "..."
                : skill.Description;
            sb.AppendLine($"   - `{skill.Name}` (v{skill.Version}): {shortDesc}");
        }
        sb.AppendLine("   - Khi người dùng yêu cầu sử dụng một kỹ năng (ví dụ vẽ sơ đồ kiến trúc, workflow, sequence, ERD, timeline...), hãy gọi tool `get_skill_guide(skillName)` hoặc áp dụng hướng dẫn kỹ năng đã nạp bên dưới.");

        if (!string.IsNullOrWhiteSpace(userMessage))
        {
            var lower = VietnameseNlpHelper.NormalizeNfc(userMessage).ToLowerInvariant();
            foreach (var skill in _skills)
            {
                bool matched = lower.Contains(skill.Name.ToLowerInvariant()) ||
                               (string.Equals(skill.Name, "archify", StringComparison.OrdinalIgnoreCase) &&
                                ArchifyKeywords.Any(k => lower.Contains(k)));

                if (matched)
                {
                    var excerpt = skill.Instructions.Length > 3500
                        ? skill.Instructions[..3500] + "\n...(xem thêm trong SKILL.md)"
                        : skill.Instructions;
                    sb.AppendLine();
                    sb.AppendLine($"--- HƯỚNG DẪN KỸ NĂNG ĐANG KÍCH HOẠT: {skill.Name.ToUpperInvariant()} ---");
                    sb.AppendLine(excerpt);
                    sb.AppendLine($"--- HẾT HƯỚNG DẪN KỸ NĂNG {skill.Name.ToUpperInvariant()} ---");
                }
            }
        }

        return sb.ToString();
    }
}

/// <summary>
/// AI Agent Tool cho phép Chatbot chủ động tra cứu hướng dẫn của các Skill đã cài trong thư mục Skills/.
/// </summary>
public class GetSkillGuideTool : IAgentTool
{
    private readonly ISkillLoaderService _skillLoader;

    public GetSkillGuideTool(ISkillLoaderService skillLoader)
    {
        _skillLoader = skillLoader;
    }

    public string Name => "get_skill_guide";
    public string Description => "Đọc danh sách các Agent Skill đã cài đặt (như archify) hoặc lấy hướng dẫn chi tiết SKILL.md của một skill cụ thể.";

    public Dictionary<string, AIToolParameterSchema> Parameters => new()
    {
        ["skillName"] = new AIToolParameterSchema
        {
            Type = "string",
            Description = "Tên skill muốn đọc hướng dẫn (ví dụ: 'archify'). Để trống để liệt kê tất cả skill."
        }
    };

    public List<string> RequiredParameters => new();

    public Task<AgentToolOutput> ExecuteAsync(
        Dictionary<string, JsonElement> args,
        AgentToolContext context,
        CancellationToken ct = default)
    {
        var skillName = AgentToolArgParser.GetString(args, "skillName");
        if (string.IsNullOrWhiteSpace(skillName))
        {
            var list = _skillLoader.GetSkills().Select(s => new
            {
                s.Name,
                s.Version,
                s.Description,
                s.HasCli
            }).ToList();

            return Task.FromResult(AgentToolOutput.Ok(
                new { count = list.Count, skills = list },
                $"Hiện có {list.Count} skill đã cài đặt."));
        }

        var skill = _skillLoader.GetSkill(skillName);
        if (skill == null)
        {
            return Task.FromResult(AgentToolOutput.Fail(
                "SKILL_NOT_FOUND",
                $"Không tìm thấy skill '{skillName}'."));
        }

        var guide = skill.Instructions.Length > 4000
            ? skill.Instructions[..4000] + "\n...(truncated)"
            : skill.Instructions;

        return Task.FromResult(AgentToolOutput.Ok(
            new
            {
                skill.Name,
                skill.Version,
                skill.Description,
                skill.HasCli,
                instructions = guide
            },
            $"Đã tải hướng dẫn skill '{skill.Name}' (v{skill.Version})."));
    }
}
