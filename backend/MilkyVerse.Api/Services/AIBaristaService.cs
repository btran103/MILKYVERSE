using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using MilkyVerse.Api.Data;
using MilkyVerse.Api.DTOs;
using MilkyVerse.Api.Services.AI;

namespace MilkyVerse.Api.Services;

public interface IAIBaristaService
{
    Task<ApiResponse<AIChatResponse>> ChatAsync(int? userId, AIChatRequest request, string? userRole = null);
    Task<ApiResponse<AIStatusResponse>> GetStatusAsync();
    Task<ApiResponse<AIStatusResponse>> VerifyConnectionAsync();
    Task<ApiResponse<AIStatusResponse>> ConfigureApiKeyAsync(AIConfigRequest request);
}

public class AIBaristaService : IAIBaristaService
{
    private const string DefaultModel = "gemini-4-hydrogen";

    private readonly MilkyVerseDbContext _context;
    private readonly IConfiguration _config;
    private readonly IMilkyAIOrchestrator _orchestrator;
    private readonly IToolRegistry _toolRegistry;
    private readonly IGeminiService _geminiService;

    public AIBaristaService(
        MilkyVerseDbContext context,
        IConfiguration config,
        IMilkyAIOrchestrator orchestrator,
        IToolRegistry toolRegistry,
        IGeminiService geminiService)
    {
        _context = context;
        _config = config;
        _orchestrator = orchestrator;
        _toolRegistry = toolRegistry;
        _geminiService = geminiService;
    }

    private static bool IsPlaceholderKey(string? key)
    {
        if (string.IsNullOrWhiteSpace(key)) return true;
        var k = key.Trim();
        return k.Equals("YOUR_GEMINI_API_KEY_HERE", StringComparison.OrdinalIgnoreCase) ||
               k.Equals("your_gemini_or_groq_or_openai_api_key", StringComparison.OrdinalIgnoreCase);
    }

    private string? ResolveServerApiKey()
    {
        var envKey = Environment.GetEnvironmentVariable("GEMINI_API_KEY");
        if (!IsPlaceholderKey(envKey))
        {
            return envKey!.Trim();
        }

        var cfgKey = _config["Gemini:ApiKey"];
        if (!IsPlaceholderKey(cfgKey))
        {
            return cfgKey!.Trim();
        }

        return null;
    }

    private static string DetectProvider(string? apiKey)
    {
        if (string.IsNullOrWhiteSpace(apiKey)) return "MilkyVerse Local Agent Engine";
        var k = apiKey.Trim();
        if (k.StartsWith("AQ.", StringComparison.OrdinalIgnoreCase)) return "Google Vertex AI Express";
        if (k.StartsWith("gsk_", StringComparison.OrdinalIgnoreCase)) return "Groq Cloud LLM API";
        if (k.StartsWith("sk-or-", StringComparison.OrdinalIgnoreCase)) return "OpenRouter LLM API";
        if (k.StartsWith("sk-", StringComparison.OrdinalIgnoreCase)) return "OpenAI ChatGPT API";
        return "Google Gemini API";
    }

    private static string DetectDefaultModel(string? apiKey)
    {
        if (string.IsNullOrWhiteSpace(apiKey)) return "milky-agent-v3-tools";
        var k = apiKey.Trim();
        if (k.StartsWith("gsk_", StringComparison.OrdinalIgnoreCase)) return "llama-3.3-70b-versatile";
        if (k.StartsWith("sk-or-", StringComparison.OrdinalIgnoreCase)) return "google/gemini-4-hydrogen";
        if (k.StartsWith("sk-", StringComparison.OrdinalIgnoreCase)) return "gpt-4o-mini";
        return DefaultModel;
    }

    private static string MaskKey(string? key)
    {
        if (string.IsNullOrWhiteSpace(key)) return string.Empty;
        if (key.Length <= 8) return "****";
        return $"{key[..4]}...{key[^4..]}";
    }

    private async Task<AIStatusResponse> BuildStatusPayloadAsync(bool runLivePing)
    {
        var activeKey = ResolveServerApiKey();
        var provider = DetectProvider(activeKey);
        var model = DetectDefaultModel(activeKey);
        var menuCount = await _context.Products.CountAsync(p => p.IsActive);
        var toppingCount = await _context.Toppings.CountAsync(t => t.IsAvailable);
        var toolsCount = _toolRegistry.GetAllTools().Count;

        var status = new AIStatusResponse
        {
            IsConfigured = !string.IsNullOrWhiteSpace(activeKey),
            Provider = !string.IsNullOrWhiteSpace(activeKey)
                ? provider
                : "MilkyVerse AI Agent Orchestrator (Local Tool-Calling Engine)",
            ActiveModel = model,
            MaskedApiKey = MaskKey(activeKey),
            EndpointUrl = "/api/ai/chat",
            ActiveMenuCount = menuCount,
            ActiveToppingCount = toppingCount,
            AvailableToolsCount = toolsCount,
            IsLiveVerified = false,
            StatusNote = !string.IsNullOrWhiteSpace(activeKey)
                ? $"Đã cấu hình khóa {provider} ({MaskKey(activeKey)})."
                : "Chưa cấu hình API Key — đang chạy chế độ Local Agent dự phòng."
        };

        if (runLivePing && !string.IsNullOrWhiteSpace(activeKey))
        {
            using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(12));
            var pingRes = await _geminiService.GenerateTurnAsync(new LlmTurnRequest
            {
                ApiKey = activeKey,
                Provider = provider,
                Model = model,
                SystemPrompt = "Trả lời ngắn gọn chữ OK.",
                UserMessage = "Ping kiểm tra kết nối API.",
                UserRole = "Guest",
                DisableTools = true
            }, cts.Token);

            if (pingRes.Success)
            {
                status.IsLiveVerified = true;
                status.ActiveModel = pingRes.UsedModel;
                status.StatusNote = $"Kết nối trực tiếp {provider} ({pingRes.UsedModel}) thành công!";
            }
            else
            {
                status.IsLiveVerified = false;
                status.StatusNote = pingRes.ErrorMessage ?? "Không thể xác thực kết nối tới LLM API.";
            }
        }

        return status;
    }

    public async Task<ApiResponse<AIStatusResponse>> GetStatusAsync()
    {
        var status = await BuildStatusPayloadAsync(runLivePing: false);
        return ApiResponse<AIStatusResponse>.Ok(status);
    }

    public async Task<ApiResponse<AIStatusResponse>> VerifyConnectionAsync()
    {
        var status = await BuildStatusPayloadAsync(runLivePing: true);
        return ApiResponse<AIStatusResponse>.Ok(status);
    }

    private static async Task UpdateRootDotEnvKeyAsync(string cleanKey)
    {
        var dir = new DirectoryInfo(Directory.GetCurrentDirectory());
        for (int i = 0; i < 4 && dir != null; i++, dir = dir.Parent)
        {
            var envFile = Path.Combine(dir.FullName, ".env.local");
            if (!File.Exists(envFile)) continue;

            var lines = (await File.ReadAllLinesAsync(envFile)).ToList();
            bool replaced = false;
            for (int idx = 0; idx < lines.Count; idx++)
            {
                var trimmed = lines[idx].TrimStart();
                if (trimmed.StartsWith("GEMINI_API_KEY=", StringComparison.OrdinalIgnoreCase))
                {
                    lines[idx] = $"GEMINI_API_KEY={cleanKey}";
                    replaced = true;
                    break;
                }
            }

            if (!replaced && !string.IsNullOrWhiteSpace(cleanKey))
            {
                lines.Add($"GEMINI_API_KEY={cleanKey}");
            }

            await File.WriteAllLinesAsync(envFile, lines);
            break;
        }
    }

    public async Task<ApiResponse<AIStatusResponse>> ConfigureApiKeyAsync(AIConfigRequest request)
    {
        var cleanKey = request.ApiKey?.Trim() ?? string.Empty;
        Environment.SetEnvironmentVariable("GEMINI_API_KEY", string.IsNullOrWhiteSpace(cleanKey) ? null : cleanKey);

        try
        {
            var localSettingsPath = Path.Combine(Directory.GetCurrentDirectory(), "appsettings.Local.json");
            Dictionary<string, object> dict = new();
            if (File.Exists(localSettingsPath))
            {
                var raw = await File.ReadAllTextAsync(localSettingsPath);
                dict = JsonSerializer.Deserialize<Dictionary<string, object>>(raw) ?? new();
            }
            dict["Gemini"] = new { ApiKey = cleanKey };
            var updated = JsonSerializer.Serialize(dict, new JsonSerializerOptions { WriteIndented = true });
            await File.WriteAllTextAsync(localSettingsPath, updated);

            await UpdateRootDotEnvKeyAsync(cleanKey);
        }
        catch
        {
            // Ignore in read-only environments
        }

        var verifiedStatus = await BuildStatusPayloadAsync(runLivePing: !string.IsNullOrWhiteSpace(cleanKey));
        return ApiResponse<AIStatusResponse>.Ok(verifiedStatus);
    }

    public async Task<ApiResponse<AIChatResponse>> ChatAsync(int? userId, AIChatRequest request, string? userRole = null)
    {
        if (string.IsNullOrWhiteSpace(request.Message))
        {
            return ApiResponse<AIChatResponse>.Fail("Nội dung tin nhắn không được để trống.");
        }

        var activeKey = ResolveServerApiKey();
        var provider = DetectProvider(activeKey);
        var model = DetectDefaultModel(activeKey);

        var response = await _orchestrator.ProcessChatAsync(
            userId,
            userRole ?? "Guest",
            request,
            activeKey,
            provider,
            model);

        return ApiResponse<AIChatResponse>.Ok(response);
    }
}
